function r2BucketName(env = process.env) {
  return env.NODE_ENV === 'production' ? env.R2_BUCKET_NAME : (env.R2_DEV_BUCKET_NAME || env.R2_BUCKET_NAME);
}
function r2UploadCollection(base, env = process.env) {
  return env.NODE_ENV !== 'production' && env.R2_DEV_BUCKET_NAME ? `${base}_dev` : base;
}
module.exports = { r2BucketName, r2UploadCollection };
