import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useHub } from '../lib/hub-context';
import { isUploadedMedia, resolveUploadedMedia } from '../lib/media-upload';
import { VideoView, useVideoPlayer } from 'expo-video';
import { WebView } from 'react-native-webview';
import type { PostAttachment } from '../lib/data';
import { colors } from './theme';
import { VectorIcon } from './vector-icon';

export function youtubeVideoId(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    let id = '';
    if (host === 'youtu.be') id = url.pathname.split('/').filter(Boolean)[0] || '';
    else if (['youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
      if (url.pathname === '/watch') id = url.searchParams.get('v') || '';
      else id = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] || '';
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}

const appOrigin = 'https://hub.thesoaringeagles.ca';
function youtubeEmbedHtml(videoId: string) {
  const params = new URLSearchParams({ playsinline: '1', rel: '0', origin: appOrigin, widget_referrer: appOrigin });
  const src = `https://www.youtube.com/embed/${videoId}?${params.toString()}`.replace(/&/g, '&amp;');
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#000}iframe{position:absolute;inset:0;width:100%;height:100%;border:0}</style></head><body><iframe src="${src}" title="YouTube video player" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></body></html>`;
}

export function PostAttachmentPreview({ attachment, onImagePress, onLinkPress, onUnavailable, compact = false }: {
  attachment: PostAttachment;
  onImagePress?: (uri: string) => void;
  onLinkPress?: (url: string) => void;
  compact?: boolean;
  onUnavailable?: () => void;
}) {
  const [imageMissing, setImageMissing] = useState(false);
  useEffect(() => { setImageMissing(false); }, [attachment.url]);
  const [youtubePlaying, setYoutubePlaying] = useState(false);
  if (isUploadedMedia(attachment.url)) return <UploadedAttachment attachment={attachment} onImagePress={onImagePress} compact={compact} />;
  const youtubeId = youtubeVideoId(attachment.url);
  if (attachment.type === 'image' && imageMissing) return <Pressable accessibilityRole="button" onPress={() => setImageMissing(false)} style={styles.linkBox}><Text style={styles.linkTitle}>Image unavailable. Tap to retry.</Text></Pressable>;
  if (attachment.type === 'image') return <Pressable accessibilityRole="button" accessibilityLabel={`Open image ${attachment.title || ''}`} onPress={() => onImagePress?.(attachment.url)} style={[styles.imageBox, compact && styles.compact]}>
    <Image onError={() => { setImageMissing(true); onUnavailable?.(); }} source={{ uri: attachment.url }} style={styles.media} resizeMode="cover" />
    {attachment.title ? <Text numberOfLines={1} style={styles.caption}>{attachment.title}</Text> : null}
  </Pressable>;
  if (youtubeId) return <View style={[styles.mediaWrap, compact && styles.compact]}>
    <View style={styles.mediaFrame}>{youtubePlaying ? <WebView source={{ html: youtubeEmbedHtml(youtubeId), baseUrl: `${appOrigin}/` }} style={styles.webview} allowsFullscreenVideo allowsInlineMediaPlayback mediaPlaybackRequiresUserAction originWhitelist={['*']} javaScriptEnabled domStorageEnabled /> : <Pressable accessibilityRole="button" accessibilityLabel={`Play YouTube video ${attachment.title || ''}`} onPress={() => setYoutubePlaying(true)} style={styles.youtubePoster}>
      <Image source={{ uri: `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg` }} style={styles.posterImage} resizeMode="cover" />
      <View style={styles.playButton}><VectorIcon name="play" color="#fff" size={24} /></View>
    </Pressable>}</View>
    <Text numberOfLines={1} style={styles.caption}><Text style={styles.youtubeBrand}>YouTube</Text><Text> · {attachment.title || 'Video'}</Text></Text>
  </View>;
  if (attachment.type === 'video') return <InlineVideo attachment={attachment} compact={compact} onUnavailable={onUnavailable} />;
  return <Pressable accessibilityRole="link" onPress={() => { if (onLinkPress) onLinkPress(attachment.url); else void Linking.openURL(attachment.url).catch(() => {}); }} style={[styles.linkBox, compact && styles.compact]}>
    <Text style={styles.kind}>LINK</Text><Text numberOfLines={2} style={styles.linkTitle}>{attachment.title || attachment.url}</Text>
  </Pressable>;
}

function UploadedAttachment({ attachment, onImagePress, compact }: { attachment: PostAttachment; onImagePress?: (uri: string) => void; compact: boolean }) {
  const { token } = useHub();
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    setError(''); setUrl('');
    void resolveUploadedMedia(attachment.url, token).then((value) => { if (active) setUrl(value); }).catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Could not load media.'); });
    return () => { active = false; };
  }, [attachment.url, token, attempt]));
  if (url) return <PostAttachmentPreview attachment={{ ...attachment, url }} onImagePress={onImagePress} compact={compact} onUnavailable={() => { setUrl(''); setError('This attachment is unavailable. Tap to retry.'); }} />;
  return <Pressable accessibilityRole="button" accessibilityLabel="Retry loading attachment" onPress={() => setAttempt((value) => value + 1)} style={styles.linkBox}><Text style={styles.linkTitle}>{error || 'Loading media…'}</Text></Pressable>;
}

function InlineVideo({ attachment, compact, onUnavailable }: { attachment: PostAttachment; compact: boolean; onUnavailable?: () => void }) {
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const player = useVideoPlayer(null);
  useEffect(() => {
    const subscription = player.addListener('statusChange', (event) => { if (event.status === 'error') { setError('This video is unavailable.'); setPlaying(false); onUnavailable?.(); } });
    return () => subscription.remove();
  }, [player, onUnavailable]);
  async function start() {
    setError('');
    try {
      await player.replaceAsync(attachment.url);
      player.play();
      setPlaying(true);
    } catch {
      setError('This video could not be played.'); onUnavailable?.();
    }
  }
  return <View style={[styles.mediaWrap, compact && styles.compact]}>
    <View style={styles.mediaFrame}>{playing ? <VideoView player={player} style={styles.video} nativeControls contentFit="contain" fullscreenOptions={{ enable: true }} allowsPictureInPicture /> : <Pressable accessibilityRole="button" accessibilityLabel={`Play video ${attachment.title || ''}`} onPress={() => { void start(); }} style={styles.videoPoster}><View style={styles.playButton}><VectorIcon name="play" color="#fff" size={24} /></View><Text style={styles.playHint}>Tap to play</Text></Pressable>}</View>
    {attachment.title ? <Text numberOfLines={1} style={styles.caption}>{attachment.title}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={styles.videoError}>{error}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  imageBox: { marginTop: 7, overflow: 'hidden', backgroundColor: colors.panelAlt, borderRadius: 4 },
  mediaWrap: { marginTop: 7, width: '100%' },
  mediaFrame: { width: '100%', aspectRatio: 16 / 9, overflow: 'hidden', backgroundColor: '#000', borderRadius: 4 },
  media: { width: '100%', height: 190, backgroundColor: colors.panelAlt },
  webview: { flex: 1, backgroundColor: '#000' },
  youtubePoster: { flex: 1, position: 'relative', alignItems: 'center', justifyContent: 'center' },
  videoPoster: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  playHint: { color: '#fff', fontSize: 11, marginTop: 6 },
  posterImage: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  playButton: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#000b', alignItems: 'center', justifyContent: 'center' },
  videoError: { color: '#fff', fontSize: 11, position: 'absolute', bottom: 5, left: 8, right: 8, textAlign: 'center' },
  video: { width: '100%', height: '100%' },
  compact: { marginTop: 5 },
  caption: { color: colors.muted, fontSize: 12, paddingHorizontal: 8, paddingVertical: 5 },
  youtubeBrand: { color: colors.danger, fontWeight: '700' },
  linkBox: { backgroundColor: colors.panelAlt, paddingHorizontal: 10, paddingVertical: 9, marginTop: 6, borderLeftColor: colors.accent, borderLeftWidth: 2 },
  kind: { color: colors.accent, fontSize: 10, fontWeight: '700' },
  linkTitle: { color: colors.text, fontSize: 12, marginTop: 3 },
});
