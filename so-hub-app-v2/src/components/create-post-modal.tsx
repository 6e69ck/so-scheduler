import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from './theme';
import { parseTorontoDateTime } from '../lib/date-time';
import { VectorIcon } from './vector-icon';
import { MaterialDateField, MaterialTimeField } from './material-date-time-picker';
import { MentionTextInput } from './mention-text-input';
import type { PostAttachment, RosterMember } from '../lib/data';

interface CreatePostModalProps {
  visible: boolean;
  onClose: () => void;
  users: RosterMember[];
  onSubmit: (params: {
    type: 'info' | 'event';
    title: string;
    description?: string;
    body: string;
    attachments: PostAttachment[];
    event?: {
      startsAt: string;
      endsAt: string;
      location: string;
      capacity?: number | null;
    };
  }) => Promise<void>;
}

export function CreatePostModal({ visible, onClose, onSubmit, users }: CreatePostModalProps) {
  const [type, setType] = useState<'info' | 'event'>('info');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [body, setBody] = useState('');
  const [attachments, setAttachments] = useState<PostAttachment[]>([]);
  const [attachmentDialogVisible, setAttachmentDialogVisible] = useState(false);
  const [newAttachmentType, setNewAttachmentType] = useState<PostAttachment['type']>('link');
  const [newAttachmentUrl, setNewAttachmentUrl] = useState('');
  const [newAttachmentTitle, setNewAttachmentTitle] = useState('');
  const [attachmentError, setAttachmentError] = useState('');

  // Event specific fields
  const [location, setLocation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('14:00');
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState('17:00');
  const [capacity, setCapacity] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function reset() {
    setTitle('');
    setDescription('');
    setBody('');
    setAttachments([]);
    setLocation('');
    setStartDate('');
    setStartTime('14:00');
    setEndDate('');
    setEndTime('17:00');
    setCapacity('');
    setError('');
  }

  async function handlePublish() {
    if (!title.trim()) {
      setError('Title is required.');
      return;
    }
    if (!body.trim()) {
      setError('Post body is required.');
      return;
    }
    if (attachments.some((item) => !/^https?:\/\//i.test(item.url.trim()))) {
      setError('Each attachment needs a valid http or https URL.');
      return;
    }

    let eventPayload: { startsAt: string; endsAt: string; location: string; capacity?: number | null } | undefined;

    if (type === 'event') {
      if (!startDate.trim() || !location.trim()) {
        setError('Location and start date are required for events.');
        return;
      }
      const actualEndDate = endDate.trim() || startDate.trim();
      const startsAt = parseTorontoDateTime(startDate.trim(), startTime.trim());
      const endsAt = parseTorontoDateTime(actualEndDate, endTime.trim());

      if (!startsAt || !endsAt || endsAt <= startsAt) {
        setError('Use valid Toronto local date and time; end must follow start.');
        return;
      }

      eventPayload = {
        startsAt,
        endsAt,
        location: location.trim(),
        capacity: capacity.trim() ? parseInt(capacity.trim(), 10) : null,
      };
    }

    setError('');
    setLoading(true);
    try {
      await onSubmit({
        type,
        title: title.trim(),
        description: description.trim(),
        body: body.trim(),
        attachments: attachments.map((item) => ({ ...item, url: item.url.trim(), title: item.title?.trim() })).filter((item) => item.url),
        event: eventPayload,
      });
      reset();
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Failed to publish post.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <SafeAreaView edges={['top', 'left', 'right']} style={styles.topSafeArea}><View style={styles.topBar}>
          <Text style={styles.topBarTitle}>New Post</Text>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
            <VectorIcon name="close" color={colors.text} />
          </Pressable>
        </View></SafeAreaView>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Post Type Selector */}
          <View style={styles.typeSelector}>
            <Pressable
              onPress={() => setType('info')}
              style={[styles.typeOption, type === 'info' && styles.typeOptionActive]}
            >
              <Text style={[styles.typeText, type === 'info' && styles.typeTextActive]}>Info Post</Text>
            </Pressable>
            <Pressable
              onPress={() => setType('event')}
              style={[styles.typeOption, type === 'event' && styles.typeOptionActive]}
            >
              <Text style={[styles.typeText, type === 'event' && styles.typeTextActive]}>Event Post</Text>
            </Pressable>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Text style={styles.label}>Title *</Text>
          <TextInput
            style={styles.input}
            placeholder={type === 'event' ? 'e.g. Waterfront Show & Performance' : 'e.g. Important Team Announcement'}
            placeholderTextColor={colors.muted}
            value={title}
            onChangeText={setTitle}
          />

          <Text style={styles.label}>Short Description (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Brief preview of this post"
            placeholderTextColor={colors.muted}
            value={description}
            onChangeText={setDescription}
          />

          <Text style={styles.label}>Body * (type @ to mention a user)</Text>
          <MentionTextInput style={[styles.input, styles.textArea]} placeholder="Write the full post contents..." value={body} onChangeText={setBody} users={users} multiline numberOfLines={4} />

          <Text style={styles.label}>Attachments</Text>
          {attachments.map((item, index) => <View key={`attachment-${index}`} style={styles.attachmentRow}>
            <View style={styles.attachmentTypes}>{(['link', 'image', 'video'] as const).map((attachmentType) => <Pressable key={attachmentType} accessibilityRole="button" onPress={() => setAttachments((current) => current.map((entry, position) => position === index ? { ...entry, type: attachmentType } : entry))} style={[styles.attachmentType, item.type === attachmentType && styles.attachmentTypeActive]}><Text style={[styles.attachmentTypeText, item.type === attachmentType && styles.attachmentTypeTextActive]}>{attachmentType === 'link' ? 'Link' : attachmentType === 'image' ? 'Image' : 'Video'}</Text></Pressable>)}</View>
            <TextInput value={item.url} onChangeText={(url) => setAttachments((current) => current.map((entry, position) => position === index ? { ...entry, url } : entry))} placeholder={item.type === 'video' ? 'Video URL or YouTube link' : item.type === 'image' ? 'Image URL' : 'Link URL (YouTube links embed automatically)'} placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={styles.input} />
            <TextInput value={item.title || ''} onChangeText={(title) => setAttachments((current) => current.map((entry, position) => position === index ? { ...entry, title } : entry))} placeholder="Label (optional)" placeholderTextColor={colors.muted} style={styles.input} />
            <Pressable accessibilityRole="button" onPress={() => setAttachments((current) => current.filter((_, position) => position !== index))} style={styles.removeAttachment}><Text style={styles.removeAttachmentText}>Remove attachment</Text></Pressable>
          </View>)}
          {attachments.length < 20 ? <Pressable accessibilityRole="button" onPress={() => { setNewAttachmentType('link'); setNewAttachmentUrl(''); setNewAttachmentTitle(''); setAttachmentError(''); setAttachmentDialogVisible(true); }} style={styles.addAttachment}><VectorIcon name="plus" color={colors.accent} size={16} /><Text style={styles.addAttachmentText}>Add attachment</Text></Pressable> : null}

          {type === 'event' ? (
            <View style={styles.eventSection}>
              <Text style={styles.sectionHeader}>Event Details</Text>

              <Text style={styles.label}>Location *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Harbourfront Centre, Toronto"
                placeholderTextColor={colors.muted}
                value={location}
                onChangeText={setLocation}
              />

              <View style={styles.row}><MaterialDateField label="Start date *" value={startDate} onChange={setStartDate} /><MaterialTimeField label="Start time" value={startTime} dateValue={startDate} onChange={setStartTime} /></View>

              <View style={styles.row}><MaterialDateField label="End date (optional)" value={endDate} onChange={setEndDate} /><MaterialTimeField label="End time" value={endTime} dateValue={endDate || startDate} onChange={setEndTime} /></View>

              <Text style={styles.label}>Capacity (Max attendees, optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Leave blank for unlimited"
                placeholderTextColor={colors.muted}
                value={capacity}
                onChangeText={setCapacity}
                keyboardType="numeric"
              />
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            disabled={loading}
            onPress={handlePublish}
            style={[styles.publishButton, loading && styles.buttonDisabled]}
          >
            <Text style={styles.publishText}>{loading ? 'Publishing...' : 'Publish to Feed'}</Text>
          </Pressable>
        </ScrollView>
        <Modal visible={attachmentDialogVisible} transparent animationType="fade" onRequestClose={() => setAttachmentDialogVisible(false)}>
          <View style={styles.attachmentBackdrop}><View style={styles.attachmentDialog}>
            <Text style={styles.dialogTitle}>Add attachment</Text>
            <View style={styles.attachmentTypes}>{(['link', 'image', 'video'] as const).map((attachmentType) => <Pressable key={attachmentType} accessibilityRole="button" onPress={() => setNewAttachmentType(attachmentType)} style={[styles.attachmentType, newAttachmentType === attachmentType && styles.attachmentTypeActive]}><Text style={[styles.attachmentTypeText, newAttachmentType === attachmentType && styles.attachmentTypeTextActive]}>{attachmentType === 'link' ? 'Link' : attachmentType === 'image' ? 'Image' : 'Video'}</Text></Pressable>)}</View>
            <Text style={styles.label}>{newAttachmentType === 'image' ? 'Image URL' : newAttachmentType === 'video' ? 'Video URL or YouTube link' : 'Link URL (YouTube links embed automatically)'}</Text>
            <TextInput value={newAttachmentUrl} onChangeText={setNewAttachmentUrl} placeholder="https://…" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={styles.input} />
            <Text style={styles.label}>Display name (optional)</Text>
            <TextInput value={newAttachmentTitle} onChangeText={setNewAttachmentTitle} placeholder="Attachment name" placeholderTextColor={colors.muted} style={styles.input} />
            {attachmentError ? <Text accessibilityRole="alert" style={styles.errorText}>{attachmentError}</Text> : null}
            <View style={styles.dialogActions}><Pressable accessibilityRole="button" onPress={() => setAttachmentDialogVisible(false)} style={styles.dialogSecondary}><Text style={styles.dialogSecondaryText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" onPress={() => {
              const url = newAttachmentUrl.trim();
              if (!/^https?:\/\//i.test(url)) { setAttachmentError('Enter a valid http or https attachment URL.'); return; }
              setAttachments((current) => [...current, { type: newAttachmentType, url, ...(newAttachmentTitle.trim() ? { title: newAttachmentTitle.trim() } : {}) }]);
              setError(''); setAttachmentError(''); setAttachmentDialogVisible(false);
            }} style={styles.dialogPrimary}><Text style={styles.dialogPrimaryText}>Add</Text></Pressable></View>
          </View></View>
        </Modal>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topSafeArea: { backgroundColor: colors.panel },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    minHeight: 52,
    paddingVertical: 4,
    backgroundColor: colors.panel,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  topBarTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.panelAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  typeSelector: {
    flexDirection: 'row',
    backgroundColor: colors.panel,
    borderRadius: 6,
    padding: 4,
    marginBottom: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  typeOption: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 4,
  },
  typeOptionActive: {
    backgroundColor: colors.accent,
  },
  typeText: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '500',
  },
  typeTextActive: {
    color: colors.accentInk,
    fontWeight: '700',
  },
  errorBox: {
    backgroundColor: '#351b24',
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: 6,
    padding: 10,
    marginBottom: 16,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
  },
  label: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: colors.panel,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 12,
    height: 44,
    color: colors.text,
    fontSize: 14,
  },
  textArea: {
    height: 100,
    paddingTop: 10,
  },
  attachmentRow: { backgroundColor: colors.panel, borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: 5, padding: 10, marginBottom: 8 },
  attachmentTypes: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  attachmentType: { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: colors.panelAlt, borderRadius: 4 },
  attachmentTypeActive: { backgroundColor: colors.accent },
  attachmentTypeText: { color: colors.text, fontSize: 12 },
  attachmentTypeTextActive: { color: colors.accentInk, fontWeight: '700' },
  removeAttachment: { alignSelf: 'flex-start', paddingVertical: 8 },
  removeAttachmentText: { color: colors.danger, fontSize: 12 },
  addAttachment: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: colors.accent, borderRadius: 4, marginTop: 2 },
  addAttachmentText: { color: colors.accent, fontWeight: '600', fontSize: 13 },
  attachmentBackdrop: { flex: 1, backgroundColor: '#0009', justifyContent: 'center', padding: 20 },
  attachmentDialog: { backgroundColor: colors.panel, padding: 16, borderWidth: 1, borderColor: colors.line, borderRadius: 6 },
  dialogTitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 8 },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  dialogSecondary: { minWidth: 76, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  dialogSecondaryText: { color: colors.muted, fontSize: 13 },
  dialogPrimary: { minWidth: 76, minHeight: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderRadius: 4 },
  dialogPrimaryText: { color: colors.accentInk, fontSize: 13, fontWeight: '700' },
  eventSection: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  sectionHeader: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  half: {
    flex: 1,
  },
  publishButton: {
    backgroundColor: colors.accent,
    borderRadius: 6,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },
  publishText: {
    color: colors.accentInk,
    fontWeight: '700',
    fontSize: 15,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
