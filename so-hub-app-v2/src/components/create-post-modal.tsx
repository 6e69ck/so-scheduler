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
import { colors } from './theme';
import { parseTorontoDateTime } from '../lib/date-time';
import { VectorIcon } from './vector-icon';

interface CreatePostModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (params: {
    type: 'info' | 'event';
    title: string;
    description?: string;
    body: string;
    event?: {
      startsAt: string;
      endsAt: string;
      location: string;
      capacity?: number | null;
    };
  }) => Promise<void>;
}

export function CreatePostModal({ visible, onClose, onSubmit }: CreatePostModalProps) {
  const [type, setType] = useState<'info' | 'event'>('info');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [body, setBody] = useState('');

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
        <View style={styles.topBar}>
          <Text style={styles.topBarTitle}>New Post</Text>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
            <VectorIcon name="close" color={colors.text} />
          </Pressable>
        </View>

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

          <Text style={styles.label}>Body * (Mentions like @everyone supported)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Write the full post contents..."
            placeholderTextColor={colors.muted}
            value={body}
            onChangeText={setBody}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />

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

              <View style={styles.row}>
                <View style={styles.half}>
                  <Text style={styles.label}>Start Date * (YYYY-MM-DD)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="2026-11-20"
                    placeholderTextColor={colors.muted}
                    value={startDate}
                    onChangeText={setStartDate}
                  />
                </View>
                <View style={styles.half}>
                  <Text style={styles.label}>Start Time (HH:MM, Toronto)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="14:00"
                    placeholderTextColor={colors.muted}
                    value={startTime}
                    onChangeText={setStartTime}
                  />
                </View>
              </View>

              <View style={styles.row}>
                <View style={styles.half}>
                  <Text style={styles.label}>End Date (Optional)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="2026-11-20"
                    placeholderTextColor={colors.muted}
                    value={endDate}
                    onChangeText={setEndDate}
                  />
                </View>
                <View style={styles.half}>
                  <Text style={styles.label}>End Time (HH:MM, Toronto)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="17:00"
                    placeholderTextColor={colors.muted}
                    value={endTime}
                    onChangeText={setEndTime}
                  />
                </View>
              </View>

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
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 52 : 36,
    paddingBottom: 12,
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
