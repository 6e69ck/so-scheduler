import { Linking, StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';

type InlinePiece = { text: string; kind?: 'strong' | 'emphasis' | 'code' | 'link'; url?: string };
function inlinePieces(value: string): InlinePiece[] {
  const pieces: InlinePiece[] = [];
  const pattern = /\*\*([^*]+)\*\*|__([^_]+)__|\*([^*]+)\*|_([^_]+)_|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let last = 0;
  for (const match of value.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) pieces.push({ text: value.slice(last, index) });
    if (match[1] || match[2]) pieces.push({ text: match[1] || match[2]!, kind: 'strong' });
    else if (match[3] || match[4]) pieces.push({ text: match[3] || match[4]!, kind: 'emphasis' });
    else if (match[5]) pieces.push({ text: match[5], kind: 'code' });
    else if (match[6] && match[7]) pieces.push({ text: match[6], kind: 'link', url: match[7] });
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
    const heading = lines[0]?.match(/^(#{1,3})\s+(.+)$/);
    if (heading && lines.length === 1) return <Text key={index} style={[styles.paragraph, styles.heading]}>{heading[2]}</Text>;
    if (lines.every((line) => /^\s*>\s?/.test(line))) return <View key={index} style={styles.quote}><InlineText style={styles.inlineBase} value={lines.map((line) => line.replace(/^\s*>\s?/, '')).join('\n')} /></View>;
    if (lines.every((line) => /^\s*(?:[-*]|\d+\.)\s+/.test(line))) return <View key={index} style={styles.list}>{lines.map((line, row) => <View key={row} style={styles.listRow}><View style={styles.bullet} /><InlineText style={styles.inlineBase} value={line.replace(/^\s*(?:[-*]|\d+\.)\s+/, '')} /></View>)}</View>;
    return <Text key={index} style={styles.paragraph}><InlineText value={block} /></Text>;
  })}</View>;
}

export function markdownPreview(value: string) {
  return value.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^\s{0,3}#{1,6}\s+/gm, '').replace(/^\s*>\s?/gm, '').replace(/^\s*(?:[-*]|\d+\.)\s+/gm, '').replace(/[*_`~]/g, '').replace(/\n+/g, ' ').trim();
}

const styles = StyleSheet.create({
  paragraph: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 12 }, heading: { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: 16 },
  inlineBase: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  strong: { color: colors.text, fontWeight: '700' }, emphasis: { fontStyle: 'italic' }, code: { fontFamily: 'monospace', color: colors.accent }, link: { color: colors.accent, textDecorationLine: 'underline' },
  quote: { borderLeftWidth: 2, borderLeftColor: colors.accent, paddingLeft: 10, marginTop: 12 }, list: { gap: 5, marginTop: 12 }, listRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' }, bullet: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent, marginTop: 8 },
});
