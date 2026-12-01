import { supabase } from '@/lib/supabase';

export type UploadFolder =
  | 'submitted'
  | 'submitted/_staging'
  | 'minor-revision'
  | 'major-revision'
  | 'accepted'
  | 'rejected'
  | 'published'
  | 'plagiarism-reports'
  | 'recruitment-cvs'
  | 'manuscripts'
  | 'manuscripts/final';

export type R2Category =
  | 'submitted'
  | 'minor-revision'
  | 'major-revision'
  | 'accepted'
  | 'rejected'
  | 'published'
  | 'plagiarism-reports';

export interface UploadJournalFileOptions {
  folder: UploadFolder;
  trackingCode?: string;
  version?: number;
  tag?: string;
}

export interface UploadedFileResult {
  publicUrl: string;
  key: string;
  provider: 'r2' | 'supabase';
}

/**
 * Uploads a journal file directly to Cloudflare R2 under a non-overwriting categorized key.
 * Automatically falls back to Supabase Storage when running locally without R2 API routes.
 */
export async function uploadJournalFile(
  file: File,
  folderOrOptions: UploadFolder | UploadJournalFileOptions = 'submitted'
): Promise<UploadedFileResult> {
  const opts: UploadJournalFileOptions =
    typeof folderOrOptions === 'string' ? { folder: folderOrOptions } : folderOrOptions;
  const contentType = file.type || 'application/octet-stream';

  let presignResponse: Response | null = null;
  let presignJson: any = null;

  try {
    presignResponse = await fetch('/api/r2-presign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        contentType,
        folder: opts.folder,
        trackingCode: opts.trackingCode,
        version: opts.version,
        tag: opts.tag,
      }),
    });

    const rawText = await presignResponse.text();
    try {
      presignJson = JSON.parse(rawText);
    } catch {
      presignJson = null;
    }
  } catch {
    presignResponse = null;
  }

  if (presignResponse && presignResponse.ok && presignJson?.uploadUrl && presignJson?.publicUrl) {
    const putRes = await fetch(presignJson.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: file,
    });

    if (!putRes.ok) {
      throw new Error(`Cloudflare R2 upload failed (${putRes.status} ${putRes.statusText})`);
    }

    return {
      publicUrl: presignJson.publicUrl,
      key: presignJson.key,
      provider: 'r2',
    };
  }

  if (
    presignResponse &&
    presignResponse.status !== 404 &&
    presignResponse.status !== 503 &&
    !presignJson?.fallback
  ) {
    throw new Error(presignJson?.error || `Upload authorization failed (${presignResponse.status})`);
  }

  // Fallback to Supabase Storage (e.g. local Vite dev without Vercel functions)
  const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const ver = opts.version ? `v${opts.version}-` : '';
  const code = opts.trackingCode ? `${opts.trackingCode.replace(/[^a-zA-Z0-9._/-]/g, '_')}/` : '';
  const filePath = `${opts.folder}/${code}${ver}${Date.now()}-${sanitizedName}`;
  const { error: upErr } = await supabase.storage.from('manuscripts').upload(filePath, file);
  if (upErr) throw upErr;

  const { data: pubData } = supabase.storage.from('manuscripts').getPublicUrl(filePath);
  return {
    publicUrl: pubData.publicUrl,
    key: filePath,
    provider: 'supabase',
  };
}

/**
 * Copies a manuscript file into a clean status folder in Cloudflare R2
 * (submitted/, minor-revision/, major-revision/, accepted/, rejected/, published/)
 * without ever overwriting existing files or prior versions.
 */
export async function categorizeFileInR2(params: {
  sourceUrl: string;
  category: R2Category;
  trackingCode: string;
  version?: number;
  fileName?: string;
  tag?: string;
  deleteStagingSource?: boolean;
}): Promise<{ publicUrl: string; key: string } | null> {
  if (!params.sourceUrl) return null;

  try {
    const res = await fetch('/api/r2-categorize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.publicUrl && data?.key) {
      return { publicUrl: data.publicUrl, key: data.key };
    }
    return null;
  } catch (err) {
    console.warn('R2 categorize skipped:', err);
    return null;
  }
}
