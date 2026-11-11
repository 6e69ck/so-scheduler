import { MediaAttachmentInput } from './media-attachment-input';
import { AddAttachmentButton } from './add-attachment-button';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Post, PostAttachment, RosterMember } from '../lib/data';
import { colors } from './theme';
import { VectorIcon } from './vector-icon';
import { MentionTextInput } from './mention-text-input';
import { useHub } from '../lib/hub-context';
import { pickAndUpload } from '../lib/media-upload';
import { MarkdownToolbar, formatMarkdown, insertMarkdownLink, type MarkdownAction, type MarkdownSelection } from './markdown-toolbar';

const inlineImageTitle = '__inline_markdown_image__';

export function EditPostModal({ post, visible, onClose, onSave, onDelete, users }: { post: Post; visible: boolean; onClose: () => void; onDelete: () => Promise<void>; onSave: (patch: Pick<Post, 'title' | 'description' | 'body'> & { attachments: PostAttachment[] }) => Promise<void>; users: RosterMember[] }) {
  const { token } = useHub();
  const [title, setTitle] = useState(post.title);
  const [description, setDescription] = useState(post.description);
  const [body, setBody] = useState(post.body);
  const [bodySelection, setBodySelection] = useState<MarkdownSelection>({ start: post.body.length, end: post.body.length });
  const [bodyFocused, setBodyFocused] = useState(false);
  const [uploadCount, setUploadCount] = useState(0);
  const uploadBusy = (busy: boolean) => setUploadCount((count) => Math.max(0, count + (busy ? 1 : -1)));
  const [attachments, setAttachments] = useState<PostAttachment[]>(post.attachments);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  useEffect(() => { if (visible) { setTitle(post.title); setDescription(post.description); setBody(post.body); setBodySelection({ start: post.body.length, end: post.body.length }); setAttachments(post.attachments); setError(''); } }, [post, visible]);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => { setKeyboardVisible(false); setBodyFocused(false); });
    return () => { show.remove(); hide.remove(); };
  }, []);
  function formatBody(action: MarkdownAction) {
    const result = formatMarkdown(body, bodySelection, action);
    setBody(result.value); setBodySelection(result.selection);
  }
  function addBodyLink(label: string, url: string) {
    const result = insertMarkdownLink(body, bodySelection, label, url);
    setBody(result.value); setBodySelection(result.selection);
  }
  async function insertImage() {
    if (attachments.length >= 20) { setError('A post can have up to 20 attachments.'); return; }
    uploadBusy(true); setError('');
    try {
      const url = await pickAndUpload('image', token, new AbortController().signal);
      if (!url) return;
      const before = body.slice(0, bodySelection.start);
      const after = body.slice(bodySelection.end);
      const prefix = before && !before.endsWith('\n') ? '\n\n' : '';
      const suffix = after && !after.startsWith('\n') ? '\n\n' : '';
      const markdown = `![Image](${url})`;
      const insertion = `${prefix}${markdown}${suffix}`;
      const start = bodySelection.start + prefix.length;
      setBody(`${before}${insertion}${after}`);
      setBodySelection({ start: start + markdown.length, end: start + markdown.length });
      setAttachments((all) => [...all, { type: 'image', url, title: inlineImageTitle }]);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not upload image.'); }
    finally { uploadBusy(false); }
  }
  async function save() {
    if (uploadCount) { setError('Wait for uploads to finish.'); return; }
    if (!title.trim() || !body.trim()) { setError('Title and body are required.'); return; }
    if (attachments.some((item) => !item.url.trim())) { setError('Each attachment needs a URL.'); return; }
    setBusy(true); setError('');
    try { await onSave({ title: title.trim(), description: description.trim(), body: body.trim(), attachments: attachments.filter((item) => item.title !== inlineImageTitle || body.includes(`](${item.url})`)).map((item) => ({ ...item, url: item.url.trim(), title: item.title?.trim() })).filter((item) => item.url) }); onClose(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save post.'); }
    finally { setBusy(false); }
  }
  function confirmDelete() {
    Alert.alert('Delete post?', 'This permanently deletes the post and its notifications. Any linked show will remain.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete post', style: 'destructive', onPress: () => {
        setBusy(true); setError('');
        void onDelete().catch((caught) => setError(caught instanceof Error ? caught.message : 'Could not delete post.')).finally(() => setBusy(false));
      } },
    ]);
  }
  return <Modal visible={visible} animationType="slide" onRequestClose={() => { if (!uploadCount) onClose(); }}>
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}><KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}><Text style={styles.headerTitle}>Edit post</Text><Pressable accessibilityRole="button" accessibilityLabel="Close editor" onPress={() => { if (!uploadCount) onClose(); }} style={styles.close}><VectorIcon name="close" color={colors.text} /></Pressable></View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Field label="Title" value={title} onChangeText={setTitle} placeholder="Post title" />
        <Text style={styles.label}>Short description</Text><MentionTextInput style={styles.input} value={description} onChangeText={setDescription} placeholder="Optional summary" users={users} />
        <Text style={styles.label}>Body</Text><MentionTextInput style={[styles.input, styles.multiline]} value={body} onChangeText={setBody} placeholder="Write the post" users={users} multiline cursorSelection={bodySelection} onCursorSelectionChange={setBodySelection} onFocus={() => setBodyFocused(true)} onBlur={() => setBodyFocused(false)} />
        <Text style={styles.label}>Attachments</Text>
        {attachments.map((item, index) => ({ item, index })).filter(({ item }) => item.title !== inlineImageTitle).map(({ item, index }) => <View key={`${index}-${item.type}`} style={styles.attachmentRow}>
          <Text style={styles.label}>{item.type === 'link' ? 'Link attachment' : item.type === 'image' ? 'Image attachment' : 'Video attachment'}</Text>
          <MediaAttachmentInput attachment={item} disabled={busy || uploadCount > 0} onBusyChange={uploadBusy} onChange={(url) => setAttachments((all) => all.map((attachment, current) => current === index ? { ...attachment, url } : attachment))} />
          <Field label="Display name (optional)" value={item.title || ''} onChangeText={(title) => setAttachments((all) => all.map((attachment, current) => current === index ? { ...attachment, title } : attachment))} placeholder="Attachment name" />
          <Pressable accessibilityRole="button" disabled={busy || uploadCount > 0} onPress={() => setAttachments((all) => all.filter((_, current) => current !== index))} style={styles.removeAttachment}><Text style={styles.removeText}>Remove attachment</Text></Pressable>
        </View>)}
        {attachments.length < 20 ? <AddAttachmentButton disabled={busy || uploadCount > 0} onAdd={(type) => setAttachments((all) => [...all, { type, url: '' }])} /> : null}
        <Pressable accessibilityRole="button" disabled={busy || uploadCount > 0} onPress={confirmDelete} style={[styles.deleteButton, busy && styles.disabled]}><Text style={styles.removeText}>Delete post</Text></Pressable>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      </ScrollView>
      <MarkdownToolbar visible={keyboardVisible && bodyFocused} selectedText={body.slice(Math.min(bodySelection.start, bodySelection.end), Math.max(bodySelection.start, bodySelection.end))} onFormat={formatBody} onInsertLink={addBodyLink} onInsertImage={() => { void insertImage(); }} />
      <Pressable accessibilityRole="button" accessibilityLabel="Save post" disabled={busy || uploadCount > 0} onPress={() => { void save(); }} style={[styles.saveFab, keyboardVisible && styles.saveFabCompact, busy && styles.disabled]}>
        {busy ? <ActivityIndicator color={colors.accentInk} size="small" /> : <VectorIcon name="save" color={colors.accentInk} size={keyboardVisible ? 19 : 22} />}
      </Pressable>
    </KeyboardAvoidingView></SafeAreaView>
  </Modal>;
}

function Field({ label, ...props }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; multiline?: boolean }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput {...props} placeholderTextColor={colors.muted} style={[styles.input, props.multiline && styles.multiline]} textAlignVertical={props.multiline ? 'top' : 'center'} /></View>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, header: { height: 52, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.panel, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, headerTitle: { color: colors.text, fontSize: 18, fontWeight: '600', flex: 1 }, close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, deleteButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.danger, borderRadius: 4, marginVertical: 12 }, content: { padding: 14, paddingBottom: 90 }, field: { marginBottom: 12 }, label: { color: colors.text, fontSize: 12, fontWeight: '600', marginBottom: 6 }, input: { minHeight: 46, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel, color: colors.text, borderRadius: 5, paddingHorizontal: 11, fontSize: 14 }, multiline: { minHeight: 190, paddingTop: 10, textAlignVertical: 'top' }, error: { color: colors.danger, fontSize: 13, marginBottom: 8 }, saveFab: { position: 'absolute', right: 20, bottom: 16, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', elevation: 7, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } }, saveFabCompact: { width: 44, height: 44, borderRadius: 22, right: 18, bottom: 10 }, disabled: { opacity: 0.55 }, attachmentRow: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel, padding: 10, marginBottom: 10, borderRadius: 5 }, attachmentType: { flexDirection: 'row', gap: 8, marginBottom: 10 }, typeChoice: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 4, backgroundColor: colors.background }, typeSelected: { backgroundColor: colors.accent }, typeText: { color: colors.text, fontSize: 12 }, typeSelectedText: { color: colors.accentInk, fontWeight: '700' }, removeAttachment: { alignSelf: 'flex-start', paddingVertical: 8 }, removeText: { color: colors.danger, fontSize: 12 }, addAttachment: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.accent, marginBottom: 12, borderRadius: 4 }, addText: { color: colors.accent, fontWeight: '600' } });
