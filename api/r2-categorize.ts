import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  S3Client,
  CopyObjectCommand,
  DeleteObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';

const ALLOWED_CATEGORIES = new Set([
  'submitted',
  'minor-revision',
  'major-revision',
  'accepted',
  'rejected',
  'published',
  'plagiarism-reports',
]);

function sanitizePathSegment(value: string, maxLen = 80): string {
  return value
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_.-]+|[_.-]+$/g, '')
    .slice(0, maxLen);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucketName = process.env.R2_BUCKET_NAME?.trim();
  const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName || !publicBaseUrl) {
    return res.status(503).json({
      error: 'Cloudflare R2 environment variables are not configured.',
      fallback: true,
    });
  }

  const { sourceUrl, category, trackingCode, version, fileName, tag, deleteStagingSource } = req.body || {};
  if (!sourceUrl || typeof sourceUrl !== 'string') {
    return res.status(400).json({ error: 'Missing required field: sourceUrl' });
  }
  if (!category || typeof category !== 'string' || !ALLOWED_CATEGORIES.has(category)) {
    return res.status(400).json({ error: 'Invalid category folder.' });
  }

  const safeCode =
    typeof trackingCode === 'string' && trackingCode.trim()
      ? trackingCode
          .split('/')
          .map((seg) => sanitizePathSegment(seg, 60))
          .filter(Boolean)
          .join('/')
      : 'UNASSIGNED';

  const safeVersion = Number.isFinite(Number(version)) && Number(version) > 0 ? Math.floor(Number(version)) : 1;
  const safeTag = typeof tag === 'string' && tag.trim() ? `-${sanitizePathSegment(tag, 20)}` : '';
  const uniqueSuffix = Math.random().toString(36).slice(2, 6);

  const rawName =
    typeof fileName === 'string' && fileName.trim()
      ? fileName
      : decodeURIComponent(sourceUrl.split('/').pop() || 'manuscript.pdf');
  const sanitizedName = rawName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120);

  const destKey = `${category}/${safeCode}/v${safeVersion}-${Date.now()}-${uniqueSuffix}${safeTag}-${sanitizedName}`;

  try {
    const s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });

    if (sourceUrl.startsWith(`${publicBaseUrl}/`)) {
      const sourceKey = decodeURIComponent(sourceUrl.slice(publicBaseUrl.length + 1));
      const encodedCopySource = `${bucketName}/${sourceKey
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/')}`;

      await s3.send(
        new CopyObjectCommand({
          Bucket: bucketName,
          CopySource: encodedCopySource,
          Key: destKey,
        })
      );

      // Only remove temporary _staging files when promoted to submitted/<trackingCode>/; never overwrite or delete saved versions
      if (deleteStagingSource === true && sourceKey.startsWith('submitted/_staging/')) {
        await s3.send(
          new DeleteObjectCommand({
            Bucket: bucketName,
            Key: sourceKey,
          })
        );
      }
    } else {
      // Legacy non-R2 URL (e.g. older Supabase Storage file): mirror non-destructively into R2 category folder
      const fetchRes = await fetch(sourceUrl);
      if (!fetchRes.ok) {
        return res.status(400).json({ error: `Could not fetch source file (${fetchRes.status})` });
      }
      const arrayBuf = await fetchRes.arrayBuffer();
      const contentType = fetchRes.headers.get('content-type') || 'application/octet-stream';

      await s3.send(
        new PutObjectCommand({
          Bucket: bucketName,
          Key: destKey,
          Body: Buffer.from(arrayBuf),
          ContentType: contentType,
        })
      );
    }

    const publicUrl = `${publicBaseUrl}/${destKey}`;
    return res.status(200).json({ publicUrl, key: destKey });
  } catch (err: any) {
    console.error('R2 categorize error:', err);
    return res.status(500).json({ error: err?.message || 'Failed to categorize file in R2' });
  }
}
