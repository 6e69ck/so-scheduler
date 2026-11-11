import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from './theme';

export type MarkdownAction = 'bold' | 'italic' | 'underline' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5';
export type MarkdownSelection = { start: number; end: number };

export function formatMarkdown(value: string, selection: MarkdownSelection, action: MarkdownAction) {
  const start = Math.min(selection.start, selection.end);
  const end = Math.max(selection.start, selection.end);
  if (action.startsWith('h')) {
    const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const lineEndIndex = value.indexOf('\n', start);
    const lineEnd = lineEndIndex < 0 ? value.length : lineEndIndex;
    const line = value.slice(lineStart, lineEnd);
    const content = line.replace(/^#{1,5}\s+/, '');
    const prefix = `${'#'.repeat(Number(action[1]))} `;
    const next = `${value.slice(0, lineStart)}${prefix}${content}${value.slice(lineEnd)}`;
    const cursor = lineStart + prefix.length + Math.max(0, start - lineStart - (line.length - content.length));
    return { value: next, selection: { start: cursor, end: cursor } };
  }
  const wrap = action === 'bold' ? ['**', '**'] : action === 'italic' ? ['*', '*'] : ['<u>', '</u>'];
  const selected = value.slice(start, end);
  const placeholder = selected || (action === 'bold' ? 'bold text' : action === 'italic' ? 'italic text' : 'underlined text');
  const token = `${wrap[0]}${placeholder}${wrap[1]}`;
  const next = `${value.slice(0, start)}${token}${value.slice(end)}`;
  const cursor = start + token.length - (selected ? 0 : wrap[1].length);
  return { value: next, selection: { start: cursor, end: cursor } };
}

export function insertMarkdownLink(value: string, selection: MarkdownSelection, label: string, url: string) {
  const start = Math.min(selection.start, selection.end);
  const end = Math.max(selection.start, selection.end);
  const safeUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  const token = `[${label}](${safeUrl})`;
  const next = `${value.slice(0, start)}${token}${value.slice(end)}`;
  const cursor = start + token.length;
  return { value: next, selection: { start: cursor, end: cursor } };
}

export function MarkdownToolbar({ visible, selectedText, onFormat, onInsertLink, onInsertImage }: {
  visible: boolean;
  selectedText: string;
  onFormat: (action: MarkdownAction) => void;
  onInsertLink: (label: string, url: string) => void;
  onInsertImage: () => void;
}) {
  const [linkDialog, setLinkDialog] = useState(false);
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  if (!visible) return null;
  const openLink = () => { setLabel(selectedText); setUrl(''); setLinkDialog(true); };
  const addLink = () => {
    if (!url.trim()) return;
    onInsertLink(label.trim() || url.trim(), url.trim());
    setLinkDialog(false);
  };

  return <>
    <View style={styles.dock}>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actions}>
        <Tool label="B" accessibilityLabel="Bold" onPress={() => onFormat('bold')} textStyle={styles.bold} />
        <Tool label="I" accessibilityLabel="Italic" onPress={() => onFormat('italic')} textStyle={styles.italic} />
        <Tool label="U" accessibilityLabel="Underline" onPress={() => onFormat('underline')} textStyle={styles.underline} />
        {(['h1', 'h2', 'h3', 'h4', 'h5'] as const).map((heading) => <Tool key={heading} label={heading.toUpperCase()} accessibilityLabel={`Heading ${heading[1]}`} onPress={() => onFormat(heading)} />)}
        <Tool label="Link" accessibilityLabel="Insert hyperlink" onPress={openLink} />
        <Tool label="Image" accessibilityLabel="Insert image" onPress={onInsertImage} />
      </ScrollView>
    </View>
    <Modal visible={linkDialog} transparent animationType="fade" onRequestClose={() => setLinkDialog(false)}>
      <View style={styles.backdrop}><View style={styles.dialog}>
        <Text style={styles.title}>Insert link</Text>
        <TextInput accessibilityLabel="Link text" placeholder="Link text" placeholderTextColor={colors.muted} value={label} onChangeText={setLabel} style={styles.input} />
        <TextInput accessibilityLabel="Link URL" placeholder="https://example.com" placeholderTextColor={colors.muted} value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={styles.input} />
        <View style={styles.dialogActions}>
          <Pressable accessibilityRole="button" onPress={() => setLinkDialog(false)} style={styles.dialogButton}><Text style={styles.cancel}>Cancel</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={!url.trim()} onPress={addLink} style={[styles.dialogButton, styles.insertButton, !url.trim() && styles.disabled]}><Text style={styles.insert}>Insert</Text></Pressable>
        </View>
      </View></View>
    </Modal>
  </>;
}

function Tool({ label, accessibilityLabel, onPress, textStyle }: { label: string; accessibilityLabel: string; onPress: () => void; textStyle?: object }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={styles.tool}><Text style={[styles.toolText, textStyle]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  dock: { minHeight: 46, backgroundColor: colors.panel, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  actions: { alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5 },
  tool: { height: 34, minWidth: 38, paddingHorizontal: 8, borderRadius: 4, backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center' },
  toolText: { color: colors.text, fontSize: 13, fontWeight: '600' }, bold: { fontWeight: '900' }, italic: { fontStyle: 'italic' }, underline: { textDecorationLine: 'underline' },
  backdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#0009' },
  dialog: { backgroundColor: colors.panel, borderRadius: 8, padding: 16, gap: 10 }, title: { color: colors.text, fontWeight: '700', fontSize: 17, marginBottom: 2 },
  input: { minHeight: 46, paddingHorizontal: 11, borderWidth: 1, borderColor: colors.line, borderRadius: 5, color: colors.text, backgroundColor: colors.background },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 2 }, dialogButton: { minHeight: 40, minWidth: 76, paddingHorizontal: 12, borderRadius: 4, alignItems: 'center', justifyContent: 'center' }, insertButton: { backgroundColor: colors.accent }, cancel: { color: colors.muted, fontWeight: '600' }, insert: { color: colors.accentInk, fontWeight: '700' }, disabled: { opacity: 0.5 },
});
