import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle } from 'react-native';
import type { RosterMember } from '../lib/data';
import { colors } from './theme';

type Selection = { start: number; end: number };
type Suggestion = { id: string; username: string; displayName: string };

export function MentionTextInput({ value, onChangeText, users, placeholder, multiline = false, numberOfLines, style, cursorSelection, onCursorSelectionChange, onFocus, onBlur, autoFocus, editable }: {
  value: string;
  onChangeText: (value: string) => void;
  users: RosterMember[];
  placeholder: string;
  multiline?: boolean;
  numberOfLines?: number;
  style: StyleProp<TextStyle>;
  cursorSelection?: Selection;
  onCursorSelectionChange?: (selection: Selection) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  autoFocus?: boolean;
  editable?: boolean;
}) {
  const [selection, setSelection] = useState<Selection>({ start: value.length, end: value.length });
  const query = useMemo(() => {
    const beforeCursor = value.slice(0, selection.end);
    const match = /(?:^|[^a-zA-Z0-9_])@([a-zA-Z0-9_]*)$/.exec(beforeCursor);
    if (!match) return null;
    return { text: match[1].toLowerCase(), start: (match.index || 0) + match[0].lastIndexOf('@'), end: selection.end };
  }, [selection.end, value]);
  const suggestions = useMemo<Suggestion[]>(() => {
    if (!query) return [];
    const matched = users
      .filter((user) => user.username.toLowerCase().includes(query.text) || user.displayName.toLowerCase().includes(query.text))
      .sort((a, b) => Number(b.username.toLowerCase().startsWith(query.text)) - Number(a.username.toLowerCase().startsWith(query.text)))
      .slice(0, 5)
      .map((user) => ({ id: user.id, username: user.username, displayName: user.displayName }));
    if ('everyone'.includes(query.text)) matched.unshift({ id: 'everyone', username: 'everyone', displayName: 'Everyone' });
    return matched.slice(0, 6);
  }, [query, users]);

  function choose(item: Suggestion) {
    if (!query) return;
    const token = `@${item.username} `;
    const next = `${value.slice(0, query.start)}${token}${value.slice(query.end)}`;
    const caret = query.start + token.length;
    onChangeText(next);
    setSelection({ start: caret, end: caret });
    onCursorSelectionChange?.({ start: caret, end: caret });
  }

  const activeSelection = cursorSelection ?? selection;
  return <View style={styles.field}>
    {query && suggestions.length ? <View accessibilityRole="list" style={styles.suggestions}>
      {suggestions.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Mention ${item.displayName}, username ${item.username}`} onPress={() => choose(item)} style={styles.suggestion}>
        <Text numberOfLines={1} style={styles.name}>{item.displayName}</Text><Text style={styles.username}>@{item.username}</Text>
      </Pressable>)}
    </View> : null}
    <TextInput editable={editable} autoFocus={autoFocus} value={value} onChangeText={(text) => { onChangeText(text); }} onSelectionChange={(event) => { setSelection(event.nativeEvent.selection); onCursorSelectionChange?.(event.nativeEvent.selection); }} selection={activeSelection} onFocus={onFocus} onBlur={onBlur} placeholder={placeholder} placeholderTextColor={colors.muted} multiline={multiline} numberOfLines={numberOfLines} style={style} textAlignVertical={multiline ? 'top' : 'center'} autoCapitalize="none" autoCorrect={false} />
  </View>;
}

const styles = StyleSheet.create({
  field: { position: 'relative', zIndex: 2 },
  suggestions: { position: 'absolute', zIndex: 20, bottom: '100%', left: 0, right: 0, maxHeight: 240, backgroundColor: colors.panel, borderColor: colors.line, borderWidth: 1, borderRadius: 5, elevation: 12, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, overflow: 'hidden' },
  suggestion: { minHeight: 46, paddingHorizontal: 12, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  name: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '600' },
  username: { color: colors.accent, fontSize: 12 },
});
