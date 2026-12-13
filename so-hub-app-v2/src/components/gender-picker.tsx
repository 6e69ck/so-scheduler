import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';

export const GENDER_OPTIONS = ['Male', 'Female', 'Other'] as const;
export type GenderOption = (typeof GENDER_OPTIONS)[number];

export function formatGender(value?: string | null): string {
  if (!value) return '';
  const lower = value.trim().toLowerCase();
  if (lower === 'male') return 'Male';
  if (lower === 'female') return 'Female';
  if (lower === 'other') return 'Other';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

interface GenderPickerProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}

export function GenderPicker({ label = 'Gender', value, onChange, required = false }: GenderPickerProps) {
  const currentLower = (value || '').trim().toLowerCase();

  return (
    <View style={styles.container}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? ' *' : ''}
        </Text>
      ) : null}
      <View style={styles.row}>
        {GENDER_OPTIONS.map((opt) => {
          const optLower = opt.toLowerCase();
          const isSelected =
            currentLower === optLower ||
            (opt === 'Other' && currentLower !== '' && currentLower !== 'male' && currentLower !== 'female');
          return (
            <Pressable
              key={opt}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              onPress={() => onChange(optLower)}
              style={[styles.chip, isSelected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                {opt}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 14,
  },
  label: {
    color: colors.muted,
    fontSize: 12,
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.panelAlt,
  },
  chipText: {
    fontSize: 13,
    color: colors.muted,
  },
  chipTextSelected: {
    color: colors.accent,
    fontWeight: '700',
  },
});
