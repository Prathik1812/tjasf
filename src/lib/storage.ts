import { supabase } from '@/lib/supabase';

export type UploadFolder =
  | 'manuscripts'
  | 'manuscripts/final'
  | 'plagiarism-reports'
  | 'recruitment-cvs';

export interface UploadedFileResult {
  publicUrl: string;
  key: string;
  provider: 'r2' | 'supabase';
}

/**
 * Uploads a journal file directly to Cloudflare R2 using a Vercel presigned URL.
 * Automatically falls back to Supabase Storage when running locally without R2 API routes.
 */
export async function uploadJournalFile(
  file: File,
  folder: UploadFolder = 'manuscripts'
): Promise<UploadedFileResult> {
  const contentType = file.type || 'application/octet-stream';

  // 1. Request presigned PUT URL from /api/r2-presign
  let presignResponse: Response | null = null;
  let presignJson: any = null;

  try {
    presignResponse = await fetch('/api/r2-presign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        contentType,
        folder,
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

  // Use Cloudflare R2 when the presign endpoint succeeded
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

  // If R2 explicitly rejected the request with a validation/auth error (not missing endpoint/config), surface it
  if (
    presignResponse &&
    presignResponse.status !== 404 &&
    presignResponse.status !== 503 &&
    !presignJson?.fallback
  ) {
    throw new Error(presignJson?.error || `Upload authorization failed (${presignResponse.status})`);
  }

  // 2. Fallback to Supabase Storage (e.g. local Vite dev without `vercel dev`)
  const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `${folder}/${Date.now()}-${sanitizedName}`;
  const { error: upErr } = await supabase.storage.from('manuscripts').upload(filePath, file);
  if (upErr) throw upErr;

  const { data: pubData } = supabase.storage.from('manuscripts').getPublicUrl(filePath);
  return {
    publicUrl: pubData.publicUrl,
    key: filePath,
    provider: 'supabase',
  };
}
