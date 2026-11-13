# Hub attachment storage

R2 credentials are configured in the **monorepo root `.env`**, shared by all projects. The API uses them server-side; there is no separate API environment file:

```dotenv
R2_ACCOUNT_ID=your-cloudflare-account-id
R2_ACCESS_KEY_ID=your-r2-access-key-id
R2_SECRET_ACCESS_KEY=your-r2-secret-access-key
R2_BUCKET_NAME=soaringeagles
R2_DEV_BUCKET_NAME=soaringeagles-dev
```

Create a dedicated private bucket and an R2 API token scoped to Object Read & Write on that bucket. Do not put these values in Expo's `EXPO_PUBLIC_*` variables or commit the environment file. Restart the API after configuring it. See Cloudflare's [R2 credentials](https://developers.cloudflare.com/r2/api/tokens/) and [presigned URL documentation](https://developers.cloudflare.com/r2/api/s3/presigned-urls/).

The native app uploads image/video bytes directly to R2 using short-lived signed PUT URLs. Files up to 5 GiB are supported, with multipart uploads for large files and SHA-256 fingerprints computed incrementally on the device. Ready objects with the same SHA-256, size, and content type are reused after checking that the object still exists; the hash is client supplied, rather than an independent server verification of file contents.

Upload metadata lives in the V2 `mediaUploads` collection. Unused uploads expire after one hour. A background sweep checks Mongo post references before deleting expired objects or aborting unfinished multipart uploads; referenced files remain available. Cleanup runs on API startup and periodically while the API is running. Database metadata must be preserved alongside posts. Do not add a blanket one-hour R2 lifecycle deletion rule: it would also delete published attachments.

Stored post attachments use stable `r2://` references. Approved members request temporary read URLs through the API, so the bucket does not need public access. Missing objects produce an unavailable-media message with retry in the app. External media and YouTube URLs continue to work.

Native uploads do not need browser CORS configuration. Before enabling browser uploads in the future site, configure bucket CORS for the site's exact origins, `PUT`/`GET`/`HEAD`, upload headers, and expose `ETag` for multipart uploads.

## API routes

- `POST /api/v2/uploads`: validate media and create an upload ticket, or reuse an existing ready object.
- `POST /api/v2/uploads/part`: sign a multipart chunk upload.
- `POST /api/v2/uploads/complete`: finalize and verify the uploaded object.
- `POST /api/v2/uploads/abort`: cancel an upload.
- `GET /api/v2/uploads/read?key=...`: check availability and sign a temporary read URL for approved members.

Creation, completion, part signing, and cancellation require an active administrator. Post creation/editing claim uploaded media before saving; deleting a post allows later cleanup only once no other posts reference the object.

Validate the setup from the monorepo root with `pnpm r2:check`, or `pnpm r2:check -- --probe` to test signed upload/read and remove the temporary image. See [shared environment setup](../ENVIRONMENT.md).

Bucket selection is shared by the API and `r2:check`: `NODE_ENV=production` uses `R2_BUCKET_NAME` (`soaringeagles`); other modes use `R2_DEV_BUCKET_NAME` (`soaringeagles-dev`), falling back to `R2_BUCKET_NAME` only for older configurations without a dev bucket setting. Use credentials scoped to the bucket for each deployment; a dev-only token should not access production.

With a dev bucket configured, development upload bookkeeping uses `mediaUploads_dev` / `receiptUploads_dev`, so deduplication and cleanup cannot change production upload state. Production keeps the original collection names. `pnpm --dir so-api-v2 start` sets production mode; development uses the `dev` command.

After editing the root `.env` during a root `dev:v2` session, restart the whole `pnpm dev:v2` command so its child processes inherit fresh values.
