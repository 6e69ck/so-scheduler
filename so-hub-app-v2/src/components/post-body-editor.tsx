import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PostAttachment, RosterMember } from '../lib/data';
import { useHub } from '../lib/hub-context';
import { pickAndUpload, resolveUploadedMedia } from '../lib/media-upload';
import { WebView } from 'react-native-webview';
import { visualPostDocument } from './visual-post-document';
import { MarkdownToolbar, type ActiveFormats } from './markdown-toolbar';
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
  const web = useRef<WebView<{}>>(null);
  const [activeFormats, setActiveFormats] = useState<ActiveFormats>({});
  const [selectedText, setSelectedText] = useState('');
  const [documentHtml, setDocumentHtml] = useState('');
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
  useEffect(() => { if (visible) { setDocumentHtml(visualPostDocument(value, users)); setError(''); } }, [visible]);
  function command(name: string, payload?: unknown) {
    web.current?.injectJavaScript(`window.editorCommand(${JSON.stringify(name)}, ${JSON.stringify(payload ?? null)}); true;`);
  }
  function close() { if (!busy) command('flush'); }
  async function resolveImages() {
    const sources = [...new Set(Array.from(value.matchAll(/!\[[^\]]*\]\((r2:\/\/[^)]+)\)/g), (match) => match[1]!))];
    await Promise.allSettled(sources.map(async (source) => {
      const url = await resolveUploadedMedia(source, token);
      command('resolve', { source, url });
    }));
  }
  async function image() {
    if (busy) return;
    if (attachments.length >= 20) { setError('A post can have up to 20 attachments.'); return; }
    const abort = new AbortController(); controller.current = abort;
    setBusy(true); setError('');
    try {
      const url = await pickAndUpload('image', token, abort.signal);
      if (!url) return;
      const resolved = await resolveUploadedMedia(url, token);
      command('image', { source: url, url: resolved });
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
        {visible && documentHtml ? <WebView<{}> ref={web} style={{ flex: 1, backgroundColor: colors.background }} source={{ html: documentHtml }} originWhitelist={['*']} javaScriptEnabled hideKeyboardAccessoryView keyboardDisplayRequiresUserAction={false} onShouldStartLoadWithRequest={(request) => request.url === 'about:blank'} onMessage={(event) => {
          try {
            const message = JSON.parse(event.nativeEvent.data);
            if (message.type === 'change') onChange(message.markdown);
            if (message.type === 'selection') { setSelectedText(message.text); setActiveFormats(message.formats || {}); }
            if (message.type === 'ready') void resolveImages();
            if (message.type === 'done') { onChange(message.markdown); Keyboard.dismiss(); onClose(); }
          } catch { setError('Could not read the editor content.'); }
        }} /> : <View style={{ flex: 1 }} />}
        {busy ? <View style={styles.status}><ActivityIndicator color={colors.accent} /><Text style={styles.note}>Uploading image…</Text></View> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <View style={{ paddingBottom: keyboardOpen ? 0 : insets.bottom }}>
          <MarkdownToolbar visible activeFormats={activeFormats} selectedText={selectedText} onFormat={(action) => { if (!busy) command('format', action); }} onInsertLink={(label, url) => { if (!busy) command('link', { label, url: /^https?:\/\//i.test(url) ? url : `https://${url}` }); }} onInsertImage={() => { void image(); }} />
        </View>
      </SafeAreaView>
    </View>
  </Modal>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, screen: { flex: 1 }, header: { height: 52, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.panel, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line }, back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, title: { flex: 1, color: colors.text, fontSize: 18, fontWeight: '600' }, done: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }, doneText: { color: colors.accent, fontWeight: '700' }, content: { flexGrow: 1, padding: 16 }, input: { minHeight: 300, color: colors.text, fontSize: 16, lineHeight: 25, textAlignVertical: 'top' }, status: { flexDirection: 'row', gap: 10, padding: 12, alignItems: 'center' }, note: { color: colors.muted }, error: { color: colors.danger, padding: 12 } });
