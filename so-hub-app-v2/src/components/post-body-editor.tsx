import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PostAttachment, RosterMember } from '../lib/data';
import { useHub } from '../lib/hub-context';
import { pickAndUpload } from '../lib/media-upload';
import { MentionTextInput } from './mention-text-input';
import { MarkdownToolbar, formatMarkdown, insertMarkdownLink, type MarkdownSelection } from './markdown-toolbar';
import { colors } from './theme';
import { VectorIcon } from './vector-icon';

export function PostBodyEditor({ visible, value, onChange, users, attachments, onImage, onClose }: {
  visible: boolean; value: string; onChange: (value: string) => void; users: RosterMember[];
  attachments: PostAttachment[]; onImage: (attachment: PostAttachment) => void; onClose: () => void;
}) {
  const { token } = useHub();
  const insets = useSafeAreaInsets();
  const root = useRef<ComponentRef<typeof View>>(null);
  const keyboardTop = useRef<number | null>(null);
  const controller = useRef<AbortController | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [overlap, setOverlap] = useState(0);
  const [selection, setSelection] = useState<MarkdownSelection>({ start: value.length, end: value.length });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const measureKeyboard = () => root.current?.measureInWindow((_x, y, _width, height) => {
    setOverlap(keyboardTop.current === null ? 0 : Math.max(0, y + height - keyboardTop.current));
  });
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) => { keyboardTop.current = event.endCoordinates.screenY; setKeyboardOpen(true); measureKeyboard(); });
    const hide = Keyboard.addListener('keyboardDidHide', () => { keyboardTop.current = null; setKeyboardOpen(false); setOverlap(0); });
    return () => { show.remove(); hide.remove(); controller.current?.abort(); };
  }, []);
  useEffect(() => { if (visible) { setSelection({ start: value.length, end: value.length }); setError(''); } }, [visible]);
  function close() { if (!busy) { Keyboard.dismiss(); onClose(); } }
  function apply(result: { value: string; selection: MarkdownSelection }) { if (busy) return; onChange(result.value); setSelection(result.selection); }
  async function image() {
    if (busy) return;
    if (attachments.length >= 20) { setError('A post can have up to 20 attachments.'); return; }
    const abort = new AbortController(); controller.current = abort;
    setBusy(true); setError('');
    try {
      const url = await pickAndUpload('image', token, abort.signal);
      if (!url) return;
      const start = Math.min(selection.start, selection.end), end = Math.max(selection.start, selection.end);
      const insertion = `\n\n![Image](${url})\n\n`;
      onChange(value.slice(0, start) + insertion + value.slice(end));
      setSelection({ start: start + insertion.length, end: start + insertion.length });
      onImage({ type: 'image', url, title: '__inline_markdown_image__' });
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not upload image.'); }
    finally { controller.current = null; setBusy(false); }
  }
  return <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={close}>
    <View ref={root} collapsable={false} onLayout={measureKeyboard} style={styles.root}>
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { paddingBottom: overlap }]}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to post" onPress={close} disabled={busy} style={styles.back}><VectorIcon name="back" color={colors.text} /></Pressable>
          <Text style={styles.title}>Post body</Text>
          <Pressable accessibilityRole="button" onPress={close} disabled={busy} style={styles.done}><Text style={styles.doneText}>Done</Text></Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="always" contentContainerStyle={styles.content}>
          <MentionTextInput editable={!busy} autoFocus value={value} onChangeText={onChange} users={users} placeholder="Write your post…" multiline style={styles.input} cursorSelection={selection} onCursorSelectionChange={setSelection} />
        </ScrollView>
        {busy ? <View style={styles.status}><ActivityIndicator color={colors.accent} /><Text style={styles.note}>Uploading image…</Text></View> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <View style={{ paddingBottom: keyboardOpen ? 0 : insets.bottom }}>
          <MarkdownToolbar visible selectedText={value.slice(selection.start, selection.end)} onFormat={(action) => apply(formatMarkdown(value, selection, action))} onInsertLink={(label, url) => apply(insertMarkdownLink(value, selection, label, url))} onInsertImage={() => { void image(); }} />
        </View>
      </SafeAreaView>
    </View>
  </Modal>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, screen: { flex: 1 }, header: { height: 52, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.panel, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line }, back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, title: { flex: 1, color: colors.text, fontSize: 18, fontWeight: '600' }, done: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }, doneText: { color: colors.accent, fontWeight: '700' }, content: { flexGrow: 1, padding: 16 }, input: { minHeight: 300, color: colors.text, fontSize: 16, lineHeight: 25, textAlignVertical: 'top' }, status: { flexDirection: 'row', gap: 10, padding: 12, alignItems: 'center' }, note: { color: colors.muted }, error: { color: colors.danger, padding: 12 } });
