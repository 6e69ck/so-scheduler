# Native attachment uploads

[stated] (2026-11-10) Image/video attachments support uploads to R2, files up to 5 GB, same-hash reuse, automatic deletion of unused uploads after one hour, and visible handling for missing files.

[observed] (2026-11-10) Create/edit post attachment rows offer uploading or an external URL. Uploads stream directly to private R2 storage, compute SHA-256 in bounded chunks, use multipart transfers for large files, display progress/cancellation, and prevent publishing while transfers are pending.

[observed] (2026-11-10) Uploaded media is resolved through authenticated temporary read links. Image, video, and fullscreen image views handle missing objects; uploaded-media placeholders offer retry. Server credentials are never bundled into the app.

[observed] (2026-11-10) Depends on [R2 backend and configuration](../so-api-v2/r2-media-uploads.md), [attachment type menu](attachment-type-menu.md), [post composer](post-composer-and-video-embeds.md), and [post editing](edit-posts.md).
