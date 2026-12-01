import type { VercelRequest, VercelResponse } from '@vercel/node';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const ALLOWED_FOLDERS = new Set([
  'submitted',
  'submitted/_staging',
  'minor-revision',
  'major-revision',
  'accepted',
  'rejected',
  'published',
  'plagiarism-reports',
  'recruitment-cvs',
  'manuscripts',
  'manuscripts/final',
]);

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.doc', '.docx']);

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

  const { fileName, contentType, folder, trackingCode, version, tag } = req.body || {};
  if (!fileName || typeof fileName !== 'string') {
    return res.status(400).json({ error: 'Missing required field: fileName' });
  }

  const safeFolder = typeof folder === 'string' && ALLOWED_FOLDERS.has(folder) ? folder : 'submitted';
  const extMatch = fileName.toLowerCase().match(/\.[a-z0-9]+$/);
  const ext = extMatch ? extMatch[0] : '';
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return res.status(400).json({ error: 'Unsupported file extension. Allowed: .pdf, .doc, .docx' });
  }

  const sanitizedName = fileName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120);

  const safeCode =
    typeof trackingCode === 'string' && trackingCode.trim()
      ? trackingCode
          .split('/')
          .map((seg) => sanitizePathSegment(seg, 60))
          .filter(Boolean)
          .join('/')
      : '';

  const safeVersion = Number.isFinite(Number(version)) && Number(version) > 0 ? Math.floor(Number(version)) : 1;
  const safeTag = typeof tag === 'string' && tag.trim() ? `-${sanitizePathSegment(tag, 20)}` : '';
  const uniqueSuffix = Math.random().toString(36).slice(2, 6);

  const key = `${safeFolder}/${safeCode ? `${safeCode}/` : ''}v${safeVersion}-${Date.now()}-${uniqueSuffix}${safeTag}-${sanitizedName}`;
  const mimeType =
    typeof contentType === 'string' && contentType.trim()
      ? contentType.trim()
      : 'application/octet-stream';

  try {
    const s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });

    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      ContentType: mimeType,
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });
    const publicUrl = `${publicBaseUrl}/${key}`;

    return res.status(200).json({ uploadUrl, publicUrl, key });
  } catch (err: any) {
    console.error('R2 presign error:', err);
    return res.status(500).json({ error: err?.message || 'Failed to generate R2 upload URL' });
  }
}
