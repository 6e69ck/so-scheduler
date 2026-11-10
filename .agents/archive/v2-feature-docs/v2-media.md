# Website post Markdown and attachments

Status: prototype.

Dependencies: [Home post feed](v2-post-feed.md)

The website renders Markdown descriptions and body text using react-markdown. Link attachments display cards. Image and video attachments open a full-screen preview dialog with close controls. The API accepts attachment metadata for link, image, and video URLs.

## Limits and remaining work

Native cards currently render basic text only. File uploads, automatic link metadata fetching, and native media playback are future work. Bundled website content demonstrates an image; API attachments can supply video.
