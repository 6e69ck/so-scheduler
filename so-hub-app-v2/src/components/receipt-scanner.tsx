import { useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { receiptScanDocument } from './receipt-scan-document';
import { colors } from './theme';
import { VectorIcon } from './vector-icon';
export function ReceiptScanner({ base64, onCancel, onScan }: { base64: string; onCancel: () => void; onScan: (dataUrl: string) => void }) {
  const web = useRef<WebView<{}>>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [html] = useState(() => receiptScanDocument(base64));
  return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={() => { if (!busy) onCancel(); }}><SafeAreaView style={styles.screen}>
    <View style={styles.header}><Pressable disabled={busy} accessibilityRole="button" accessibilityLabel="Cancel scan" onPress={onCancel} style={styles.icon}><VectorIcon name="back" color={colors.text} /></Pressable><Text style={styles.title}>Scan receipt</Text><Pressable disabled={busy} accessibilityRole="button" onPress={() => { setBusy(true); setError(''); web.current?.injectJavaScript('setTimeout(window.scanReceipt, 0); true;'); }} style={styles.icon}>{busy ? <ActivityIndicator color={colors.accent} /> : <VectorIcon name="check" color={colors.accent} />}</Pressable></View>
    <Text style={styles.hint}>Drag each corner to the receipt’s edge to crop and straighten it.</Text>
    <WebView<{}> ref={web} source={{ html }} style={{ flex: 1, backgroundColor: colors.background }} originWhitelist={['*']} onShouldStartLoadWithRequest={(request) => request.url === 'about:blank'} onMessage={(event) => { try { const result = JSON.parse(event.nativeEvent.data); setBusy(false); if (result.error) setError(result.error); else if (typeof result.image === 'string' && result.image.startsWith('data:image/jpeg;base64,')) onScan(result.image); } catch { setBusy(false); setError('Could not scan this image. Please try again.'); } }} />
    {error ? <Text style={styles.error}>{error}</Text> : null}
  </SafeAreaView></Modal>;
}
const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.background }, header: { height: 52, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.panel }, icon: { height: 48, width: 48, alignItems: 'center', justifyContent: 'center' }, title: { flex: 1, color: colors.text, fontSize: 18, fontWeight: '600' }, hint: { padding: 12, color: colors.muted, fontSize: 13 }, error: { color: colors.danger, padding: 12 } });
