import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PostAttachment } from '../lib/data';
import { colors } from './theme';
import { VectorIcon } from './vector-icon';

export function AddAttachmentButton({ onAdd, disabled = false }: { onAdd: (type: PostAttachment['type']) => void; disabled?: boolean }) {
  const button = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<{ top: number; left: number } | null>(null);
  const insets = useSafeAreaInsets();
  return <View ref={button} collapsable={false}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: !!anchor, disabled }} disabled={disabled} onPress={() => button.current?.measureInWindow((x, y, width) => setAnchor({ top: Math.max(insets.top + 4, y - 148), left: x + Math.max(0, (width - 180) / 2) }))} style={styles.button}>
      <VectorIcon name="plus" color={colors.accent} size={16} /><Text style={styles.label}>Add attachment</Text>
    </Pressable>
    <Modal visible={!!anchor} transparent animationType="fade" onRequestClose={() => setAnchor(null)}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss attachment menu" onPress={() => setAnchor(null)} style={StyleSheet.absoluteFill} />
        {anchor ? <View accessibilityViewIsModal style={[styles.menu, anchor]}>
          {(['link', 'image', 'video'] as const).map((type) => <Pressable key={type} accessibilityRole="button" accessibilityLabel={`Add ${type} attachment`} onPress={() => { setAnchor(null); onAdd(type); }} style={styles.option}><Text style={styles.optionText}>{type === 'link' ? 'Link' : type === 'image' ? 'Image' : 'Video'}</Text></Pressable>)}
        </View> : null}
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  button: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: colors.accent, borderRadius: 4, marginTop: 2, marginBottom: 12 },
  label: { color: colors.accent, fontWeight: '600', fontSize: 13 },
  overlay: { flex: 1 },
  menu: { position: 'absolute', width: 180, paddingVertical: 4, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line, borderRadius: 5, elevation: 8, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  option: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  optionText: { color: colors.text, fontSize: 14 },
});
