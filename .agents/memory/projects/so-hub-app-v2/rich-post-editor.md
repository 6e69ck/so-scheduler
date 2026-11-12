# Mobile rich post editor

[stated] (2026-11-11) Post creation and editing provide a keyboard toolbar for bold, italic, underline, H1–H5, hyperlinks, and inline image insertion while storing the body as Markdown.

[observed] (2026-11-11) Inline images upload to R2, remain registered as post attachments for media retention, and render inside post details. The image attachment marker is hidden from the separate attachment list to avoid duplicate display.

[observed] (2026-11-11) Depends on [Markdown and post attachments](markdown-and-attachments.md), [post composer and video embeds](post-composer-and-video-embeds.md), and [R2 media uploads](../so-api-v2/r2-media-uploads.md).

[stated] (2026-11-11) Tapping the body opens a shared full-screen editor for more space. The formatting toolbar stays visible above the keyboard; Done returns the draft to the post form without publishing.

[stated] (2026-11-11) Editing must display formatted rich text directly; Markdown is the internal storage format and must not appear as editing syntax.

[stated] (2026-11-12) Use compact line spacing; Enter inserts a single line break, while a toolbar action inserts paragraphs. Consolidate headings into an H menu above the toolbar.

[stated] (2026-11-12) Highlight each toolbar style only when it applies throughout the selected text; mixed selections are not active.
