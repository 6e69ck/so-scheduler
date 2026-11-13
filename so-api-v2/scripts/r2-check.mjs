import { createRequire } from 'node:module';
import { randomUUID, createHash } from 'node:crypto';
import { S3Client, HeadBucketCommand, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
const { loadRootEnv } = createRequire(import.meta.url)('../../scripts/root-env.cjs');
loadRootEnv();
const { r2BucketName } = createRequire(import.meta.url)('../../scripts/r2-config.cjs');
const bucket = r2BucketName();
const names = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'];
console.log(`R2 target: ${bucket || 'not configured'} (${process.env.NODE_ENV || 'development'})`);
const missing = names.filter((name) => !process.env[name]?.trim());
if (!bucket?.trim()) missing.push(process.env.NODE_ENV === 'production' ? 'R2_BUCKET_NAME' : 'R2_DEV_BUCKET_NAME (or R2_BUCKET_NAME)');
if (missing.length) { console.error(`R2 is not configured. Add these variables to the monorepo root .env: ${missing.join(', ')}`); process.exitCode = 1; }
else {
  const client = new S3Client({ region: 'auto', forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED', endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY } });
  const key = `_checks/${randomUUID()}.png`;
  let cleanupNeeded = false;
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }), { abortSignal: AbortSignal.timeout(15000) });
    console.log(`R2 bucket accessible: ${bucket}`);
    if (process.argv.includes('--probe')) {
      const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=', 'base64');
      const uploadUrl = await getSignedUrl(client, new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: 'image/png', ContentLength: bytes.length }), { expiresIn: 60, signableHeaders: new Set(['content-type', 'content-length']) });
      cleanupNeeded = true;
      const upload = await fetch(uploadUrl, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: bytes, signal: AbortSignal.timeout(15000) });
      if (!upload.ok) throw Object.assign(new Error('Signed upload failed'), { name: `SignedUploadHTTP${upload.status}` });
      const readUrl = await getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 60 });
      const read = await fetch(readUrl, { signal: AbortSignal.timeout(15000) });
      if (!read.ok) throw Object.assign(new Error('Signed read failed'), { name: `SignedReadHTTP${read.status}` });
      const downloaded = Buffer.from(await read.arrayBuffer());
      if (createHash('sha256').update(downloaded).digest('hex') !== createHash('sha256').update(bytes).digest('hex')) throw new Error('Probe content mismatch');
      console.log('Signed image upload and read passed.');
    }
  } catch (error) {
    console.error(`R2 check failed: ${error.name || 'StorageError'}${error.$metadata?.httpStatusCode ? ` (HTTP ${error.$metadata.httpStatusCode})` : ''}. Check account, bucket, token scope, and connectivity. No credentials or signed URLs were printed.`);
    process.exitCode = 1;
  } finally {
    if (cleanupNeeded) try { await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), { abortSignal: AbortSignal.timeout(15000) }); console.log('Temporary probe object removed.'); }
    catch { console.error(`Could not remove the temporary probe object ${key}. Remove it from the bucket manually.`); process.exitCode = 1; }
    client.destroy();
  }
}
