# R2 attachment uploads

[stated] (2026-11-10) Image/video attachments upload to Cloudflare R2, support files up to 5 GB, reuse already-uploaded files with matching SHA hashes, and handle missing files gracefully.

[stated] (2026-11-10) Uploads that never become post attachments should be deleted after one hour.

[observed] (2026-11-10) Implementation uses private R2 objects, signed upload/read URLs, a 5 GiB per-file limit, SHA-256 fingerprints supplied by the client, persistent upload metadata, and multipart uploads beginning at 64 MiB. Reuse requires matching hash, size, and media type plus an object availability check.

[observed] (2026-11-10) The one-hour unused-upload deadline is renewed by active multipart progress and completion. A startup/periodic cleanup checks actual post references before deleting abandoned objects, preserving shared files while any post uses them. Pending-upload expiry is separate from the temporary read URL expiry.

[observed] (2026-11-10) Configuration and credentials remain server-side; see [R2 setup](../../../../so-api-v2/R2_SETUP.md). At implementation time, no R2 configuration was found in the workspace environment files, so live transfers remain unverified.

[observed] (2026-11-10) Depends on [API foundation](api-foundation.md), [post editing](post-editing-and-profile.md), and [users/RBAC](users-and-rbac.md).
