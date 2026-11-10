import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { PostAttachment } from '../lib/data';
import { useHub } from '../lib/hub-context';
import { isUploadedMedia, pickAndUpload } from '../lib/media-upload';
import { colors } from './theme';

export function MediaAttachmentInput({ attachment, onChange, onBusyChange, disabled = false }: {
  attachment: PostAttachment; onChange: (url: string) => void; onBusyChange: (busy: boolean) => void; disabled?: boolean;
}) {
  const { token } = useHub();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('Preparing…');
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function upload() {
    if (controller.current || attachment.type === 'link') return;
    const abort = new AbortController(); controller.current = abort;
    setBusy(true); setError(''); setProgress('Preparing…'); onBusyChange(true);
    const timeout = setTimeout(() => abort.abort(), 2 * 60 * 60 * 1000);
    try { const url = await pickAndUpload(attachment.type, token, abort.signal, (value) => setProgress(`${value.stage === 'hashing' ? 'Checking file' : 'Uploading'}… ${Math.round(value.progress * 100)}%`)); if (url && !abort.signal.aborted) onChange(url); }
    catch (caught) { setError(abort.signal.aborted ? 'Upload cancelled or timed out. Please try again.' : caught instanceof Error ? caught.message : 'Could not upload media.'); }
    finally { clearTimeout(timeout); controller.current = null; setBusy(false); onBusyChange(false); }
  }
  return <View>
    {attachment.type !== 'link' ? <Pressable accessibilityRole="button" disabled={busy || disabled} onPress={() => { void upload(); }} style={styles.upload}>{busy ? <View style={styles.progress}><ActivityIndicator color={colors.accent} /><Text style={styles.text}>{progress}</Text></View> : <Text style={styles.text}>{isUploadedMedia(attachment.url) ? 'Replace uploaded' : 'Upload'} {attachment.type === 'image' ? 'image' : 'video'}</Text>}</Pressable> : null}
    {busy ? <Pressable accessibilityRole="button" onPress={() => controller.current?.abort()} style={styles.upload}><Text style={styles.text}>Cancel upload</Text></Pressable> : null}
    {isUploadedMedia(attachment.url) ? <Text style={styles.note}>Uploaded and ready</Text> : <TextInput accessibilityLabel={attachment.type === 'link' ? 'Link URL' : `${attachment.type} URL (or upload above)`} editable={!busy && !disabled} value={attachment.url} onChangeText={onChange} placeholder={attachment.type === 'link' ? 'https://…' : 'Or paste a media URL'} placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={styles.input} />}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
  </View>;
}
const styles = StyleSheet.create({ progress: { flexDirection: 'row', alignItems: 'center', gap: 8 }, upload: { minHeight: 44, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.panelAlt, borderRadius: 4, marginBottom: 8 }, text: { color: colors.accent, fontWeight: '600' }, note: { color: colors.muted, fontSize: 12, marginBottom: 8 }, input: { minHeight: 46, borderWidth: 1, borderColor: colors.line, borderRadius: 5, paddingHorizontal: 11, color: colors.text, marginBottom: 8 }, error: { color: colors.danger, fontSize: 12, marginBottom: 8 } });
