const test = require('node:test');
const assert = require('node:assert/strict');
const { r2BucketName, r2UploadCollection } = require('./r2-config.cjs');
test('development and production select their configured buckets independently', () => {
  const env = { R2_BUCKET_NAME: 'soaringeagles', R2_DEV_BUCKET_NAME: 'soaringeagles-dev' };
  assert.equal(r2BucketName(env), 'soaringeagles-dev');
  assert.equal(r2BucketName({ ...env, NODE_ENV: 'development' }), 'soaringeagles-dev');
  assert.equal(r2BucketName({ ...env, NODE_ENV: 'test' }), 'soaringeagles-dev');
  assert.equal(r2BucketName({ ...env, NODE_ENV: 'production' }), 'soaringeagles');
  assert.equal(r2BucketName({ R2_BUCKET_NAME: 'existing-bucket' }), 'existing-bucket');
  assert.equal(r2BucketName({ NODE_ENV: 'production', R2_DEV_BUCKET_NAME: 'dev-only' }), undefined);
});

test('dev upload metadata stays separate from production bookkeeping', () => {
  const env = { R2_DEV_BUCKET_NAME: 'soaringeagles-dev' };
  assert.equal(r2UploadCollection('mediaUploads', env), 'mediaUploads_dev');
  assert.equal(r2UploadCollection('receiptUploads', env), 'receiptUploads_dev');
  assert.equal(r2UploadCollection('mediaUploads', { ...env, NODE_ENV: 'production' }), 'mediaUploads');
  assert.equal(r2UploadCollection('mediaUploads', {}), 'mediaUploads');
});
