# Shared environment

The monorepo root `.env` is the shared environment source for all six projects. Keep credentials there rather than maintaining project-specific copies. Start/build scripts load it before launching their framework or API, regardless of the app's working directory. Explicit shell/service environment variables retain their normal precedence over file values.

Use `.env.example` as an empty reference; do not overwrite an existing `.env` with it. All real environment files and migration backups remain ignored by Git.

`pnpm env:link` consolidates missing values from existing project `.env` files, retains backups as `.env.before-root-link`, and replaces each project `.env` with a link to the root file. It stops before changing files if it finds an unrecognized conflict, without printing values. A distinct legacy viewer Mongo connection is preserved as `VIEWER_MONGODB_URI`; otherwise it falls back to the shared `MONGODB_URI`. The API supports `V2_MONGODB_URI` and always uses the V2 database.

`pnpm dev:v2` keeps the Expo tunnel and existing API relay. `SO_V2_API_PORT` configures both the API and relay. The site uses `PUBLIC_API_BASE_URL` from root/shell configuration, or a localhost development fallback. Leave `EXPO_PUBLIC_API_URL` blank when using Expo's tunnel relay; set it to the real API origin for a deployed native build.

Only deliberate client configuration uses public prefixes such as `EXPO_PUBLIC_`, `NEXT_PUBLIC_`, and `PUBLIC_`. R2 access keys, Mongo credentials, JWT secrets, and AI keys must not use those prefixes or be added to app config `extra` / client bundles.

## R2

Configure `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME` in the root `.env`. Use a private bucket and S3 credentials scoped to Object Read & Write for that bucket. A Wrangler login grants CLI access; it is not a replacement for the API's S3 Access Key ID/Secret Access Key pair. See [Cloudflare R2 authentication](https://developers.cloudflare.com/r2/api/tokens/).

- `pnpm r2:check`: confirm configuration and access to the named bucket.
- `pnpm r2:check -- --probe`: verify a signed upload and signed download of a tiny PNG, then delete the temporary object. No credential values or signed URLs are logged.

After changing credentials, restart the API process; if it is running under `pnpm dev:v2`, restart that whole command to refresh the parent environment. See [media storage](so-api-v2/R2_SETUP.md) and [receipt storage](so-api-v2/RECEIPTS.md). File attachments use R2; pasted image/video URLs and YouTube embeds stay externally hosted. Profile pictures currently use embedded image data in user records.

Bucket selection is shared by the API and `r2:check`: `NODE_ENV=production` uses `R2_BUCKET_NAME` (`soaringeagles`); other modes use `R2_DEV_BUCKET_NAME` (`soaringeagles-dev`), falling back to `R2_BUCKET_NAME` only for older configurations without a dev bucket setting. Use credentials scoped to the bucket for each deployment; a dev-only token should not access production.
