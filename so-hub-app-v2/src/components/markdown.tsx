import { useEffect, useState } from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import { resolveUploadedMedia, isUploadedMedia } from '../lib/media-upload';
import { useHub } from '../lib/hub-context';
import { colors } from './theme';

type InlinePiece = { text: string; kind?: 'strong' | 'emphasis' | 'underline' | 'code' | 'link'; url?: string };
function inlinePieces(value: string): InlinePiece[] {
  const pieces: InlinePiece[] = [];
  const pattern = /\*\*([^*]+)\*\*|__([^_]+)__|\*([^*]+)\*|_([^_]+)_|<u>(.*?)<\/u>|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let last = 0;
  for (const match of value.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) pieces.push({ text: value.slice(last, index) });
    if (match[1] || match[2]) pieces.push({ text: match[1] || match[2]!, kind: 'strong' });
    else if (match[3] || match[4]) pieces.push({ text: match[3] || match[4]!, kind: 'emphasis' });
    else if (match[5] !== undefined) pieces.push({ text: match[5], kind: 'underline' });
    else if (match[6]) pieces.push({ text: match[6], kind: 'code' });
    else if (match[7] && match[8]) pieces.push({ text: match[7], kind: 'link', url: match[8] });
    last = index + match[0].length;
  }
  if (last < value.length) pieces.push({ text: value.slice(last) });
  return pieces.length ? pieces : [{ text: value }];
}

function InlineText({ value, style }: { value: string; style?: object }) {
  return <Text style={style}>{inlinePieces(value).map((piece, index) => <Text key={index} onPress={piece.url ? () => { void Linking.openURL(piece.url!).catch(() => {}); } : undefined} style={piece.kind ? styles[piece.kind] : undefined}>{piece.text}</Text>)}</Text>;
}

export function Markdown({ value, style }: { value: string; style?: object }) {
  const blocks = value.trim().split(/\n\s*\n/).filter(Boolean);
  return <View style={style}>{blocks.map((block, index) => {
    const lines = block.split('\n');
    const image = lines.length === 1 ? lines[0]?.match(/^!\[([^\]]*)\]\(([^\s)]+)\)$/) : null;
    if (image) return <MarkdownImage key={index} alt={image[1] || 'Post image'} source={image[2]!} />;
    const heading = lines[0]?.match(/^(#{1,5})\s+(.+)$/);
    if (heading && lines.length === 1) {
      const headingStyle = [styles.heading1, styles.heading2, styles.heading3, styles.heading4, styles.heading5][heading[1]!.length - 1];
      return <Text key={index} style={[styles.paragraph, styles.heading, headingStyle]}>{heading[2]}</Text>;
    }
    if (lines.every((line) => /^\s*>\s?/.test(line))) return <View key={index} style={styles.quote}><InlineText style={styles.inlineBase} value={lines.map((line) => line.replace(/^\s*>\s?/, '')).join('\n')} /></View>;
    if (lines.every((line) => /^\s*(?:[-*]|\d+\.)\s+/.test(line))) return <View key={index} style={styles.list}>{lines.map((line, row) => <View key={row} style={styles.listRow}><View style={styles.bullet} /><InlineText style={styles.inlineBase} value={line.replace(/^\s*(?:[-*]|\d+\.)\s+/, '')} /></View>)}</View>;
    return <Text key={index} style={styles.paragraph}><InlineText value={block} /></Text>;
  })}</View>;
}

function MarkdownImage({ source, alt }: { source: string; alt: string }) {
  const { token } = useHub();
  const [uri, setUri] = useState(isUploadedMedia(source) ? '' : source);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    if (isUploadedMedia(source)) {
      setUri(''); setFailed(false);
      void resolveUploadedMedia(source, token).then((resolved) => { if (current) setUri(resolved); }).catch(() => { if (current) setFailed(true); });
    } else { setUri(source); setFailed(false); }
    return () => { current = false; };
  }, [source, token]);
  if (failed) return <Text style={styles.imageUnavailable}>Image unavailable: {alt}</Text>;
  if (!uri) return <View accessibilityLabel="Loading image" style={styles.imagePlaceholder} />;
  return <Image accessibilityLabel={alt} resizeMode="contain" source={{ uri }} style={styles.markdownImage} />;
}

export function markdownPreview(value: string) {
  return value.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^\s{0,3}#{1,6}\s+/gm, '').replace(/^\s*>\s?/gm, '').replace(/^\s*(?:[-*]|\d+\.)\s+/gm, '').replace(/[*_`~]/g, '').replace(/\n+/g, ' ').trim();
}

const styles = StyleSheet.create({
  paragraph: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 12 }, heading: { color: colors.text, fontWeight: '700', marginTop: 16 }, heading1: { fontSize: 26, lineHeight: 32 }, heading2: { fontSize: 23, lineHeight: 29 }, heading3: { fontSize: 20, lineHeight: 26 }, heading4: { fontSize: 18, lineHeight: 24 }, heading5: { fontSize: 16, lineHeight: 22 }, markdownImage: { width: '100%', height: 240, backgroundColor: colors.panelAlt, marginTop: 12, borderRadius: 4 }, imagePlaceholder: { width: '100%', height: 180, backgroundColor: colors.panelAlt, marginTop: 12, borderRadius: 4 }, imageUnavailable: { color: colors.muted, marginTop: 12, fontSize: 12 },
  inlineBase: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  strong: { color: colors.text, fontWeight: '700' }, emphasis: { fontStyle: 'italic' }, underline: { textDecorationLine: 'underline' }, code: { fontFamily: 'monospace', color: colors.accent }, link: { color: colors.accent, textDecorationLine: 'underline' },
  quote: { borderLeftWidth: 2, borderLeftColor: colors.accent, paddingLeft: 10, marginTop: 12 }, list: { gap: 5, marginTop: 12 }, listRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' }, bullet: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent, marginTop: 8 },
});
