# Post composer and video embeds

[stated] (2026-11-10) Post attachments can be links, images, or videos, and YouTube URLs render as embeds.
[observed] (2026-11-10) The native composer supports up to 20 attachment URLs. Feed and detail views embed YouTube URLs, play direct video URLs inline, render images inline, and open link attachments externally. Media players mount lazily when tapped.
[stated] (2026-11-10) The post composer top bar matches the other app top bars in height and respects the device safe area.
[observed] (2026-11-10) YouTube is labeled with the provider and attachment label; its WebView uses the deployed Hub origin as base URL/referrer.
[observed] (2026-11-10) Add attachment opens a type chooser; selecting Link, Image, or Video creates an attachment row whose type remains separate from other rows.
[observed] (2026-11-10) Event-type posts link to an existing scheduling show using a custom app-styled selector positioned above the location fields. A draft Hub show linked to that scheduling show is published before the post is attached.

Depends on [post details and active show](post-details-and-active-show.md), [markdown and attachments](markdown-and-attachments.md), and [API posts](../so-api-v2/post-editing-and-profile.md).
