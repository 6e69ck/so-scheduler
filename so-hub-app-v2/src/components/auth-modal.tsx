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

interface AuthModalProps {
  visible: boolean;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (params: {
    email: string;
    password: string;
    username: string;
    fullName: string;
    gender: string;
    birthdate: string;
  }) => Promise<void>;
  notice?: string;
}

const GENDER_OPTIONS = ['Female', 'Male', 'Non-Binary', 'Prefer not to say'];

function formatBirthdateInput(raw: string, previous: string): string {
  if (raw.length < previous.length) {
    if (previous.endsWith('-') && !raw.endsWith('-')) {
      return raw.slice(0, -1);
    }
    return raw;
  }
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length >= 6) {
    const p1 = digits.slice(0, 4);
    const p2 = digits.slice(4, 6);
    const p3 = digits.slice(6);
    return digits.length > 6 ? `${p1}-${p2}-${p3}` : `${p1}-${p2}-`;
  }
  if (digits.length >= 4) {
    const p1 = digits.slice(0, 4);
    const p2 = digits.slice(4);
    return digits.length > 4 ? `${p1}-${p2}` : `${p1}-`;
  }
  return digits;
}

export function AuthModal({ visible, onLogin, onRegister, notice }: AuthModalProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login');

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register form state
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [gender, setGender] = useState('Female');
  const [birthdate, setBirthdate] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin() {
    if (!loginEmail.trim() || !loginPassword) {
      setError('Please provide both email and password.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await onLogin(loginEmail.trim(), loginPassword);
    } catch (err) {
      setError((err as Error).message || 'Unable to log in. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister() {
    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    const normalizedUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(normalizedUsername)) {
      setError('Username must be 3–24 characters using letters, numbers, or underscores.');
      return;
    }
    if (!registerEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registerEmail.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!registerPassword || registerPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (!birthdate.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(birthdate.trim())) {
      setError('Please enter date of birth as YYYY-MM-DD (e.g. 2000-05-15).');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await onRegister({
        email: registerEmail.trim(),
        password: registerPassword,
        username: normalizedUsername,
        fullName: fullName.trim(),
        gender,
        birthdate: birthdate.trim(),
      });
    } catch (err) {
      setError((err as Error).message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal visible={visible} animationType="fade" transparent={false}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <View style={styles.brandIcon}>
              <Text style={styles.brandLetter}>🦅</Text>
            </View>
            <Text style={styles.brandTitle}>Soaring Eagles Hub</Text>
            <Text style={styles.brandSubtitle}>
              {tab === 'login' ? 'Sign in to access team events & announcements' : 'Register for team membership'}
            </Text>
          </View>

          <View style={styles.tabBar}>
            <Pressable
              accessibilityRole="tab"
              onPress={() => { setTab('login'); setError(''); }}
              style={[styles.tabItem, tab === 'login' && styles.tabActive]}
            >
              <Text style={[styles.tabText, tab === 'login' && styles.tabTextActive]}>Log In</Text>
            </Pressable>
            <Pressable
              accessibilityRole="tab"
              onPress={() => { setTab('register'); setError(''); }}
              style={[styles.tabItem, tab === 'register' && styles.tabActive]}
            >
              <Text style={[styles.tabText, tab === 'register' && styles.tabTextActive]}>Register</Text>
            </Pressable>
          </View>

          {notice ? <Text accessibilityRole="alert" style={styles.errorText}>{notice}</Text> : null}

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {tab === 'login' ? (
            <View style={styles.form}>
              <Text style={styles.label}>Email Address</Text>
              <TextInput
                style={styles.input}
                placeholder="you@soaringeagles.ca"
                placeholderTextColor={colors.muted}
                value={loginEmail}
                onChangeText={setLoginEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
              />

              <Text style={styles.label}>Password</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter your password"
                placeholderTextColor={colors.muted}
                value={loginPassword}
                onChangeText={setLoginPassword}
                secureTextEntry={true}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
              />

              <Pressable
                accessibilityRole="button"
                disabled={loading}
                onPress={handleLogin}
                style={[styles.submitButton, loading && styles.buttonDisabled]}
              >
                <Text style={styles.submitButtonText}>{loading ? 'Signing In...' : 'Sign In'}</Text>
              </Pressable>


            </View>
          ) : (
            <View style={styles.form}>
              <Text style={styles.label}>Full Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="Name"
                placeholderTextColor={colors.muted}
                value={fullName}
                onChangeText={setFullName}
                autoCapitalize="words"
              />

              <Text style={styles.label}>Username *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. nickly88"
                placeholderTextColor={colors.muted}
                value={username}
                onChangeText={(value) => setUsername(value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username-new"
                maxLength={24}
              />
              <Text style={styles.fieldHint}>3–24 letters, numbers, or underscores. Others can mention you as @{username || 'username'}.</Text>

              <Text style={styles.label}>Email Address *</Text>
              <TextInput
                style={styles.input}
                placeholder="you@example.com"
                placeholderTextColor={colors.muted}
                value={registerEmail}
                onChangeText={setRegisterEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
              />

              <Text style={styles.label}>Gender *</Text>
              <View style={styles.genderRow}>
                {GENDER_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt}
                    onPress={() => setGender(opt.toLowerCase())}
                    style={[
                      styles.genderChip,
                      gender.toLowerCase() === opt.toLowerCase() && styles.genderChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.genderChipText,
                        gender.toLowerCase() === opt.toLowerCase() && styles.genderChipTextActive,
                      ]}
                    >
                      {opt}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Date of Birth (YYYY-MM-DD) *</Text>
              <TextInput
                style={styles.input}
                placeholder="2000-05-15"
                placeholderTextColor={colors.muted}
                value={birthdate}
                onChangeText={(text) => setBirthdate((prev) => formatBirthdateInput(text, prev))}
                keyboardType="numbers-and-punctuation"
                maxLength={10}
              />

              <Text style={styles.label}>Password (minimum 6 characters) *</Text>
              <TextInput
                style={styles.input}
                placeholder="Create a password"
                placeholderTextColor={colors.muted}
                value={registerPassword}
                onChangeText={setRegisterPassword}
                secureTextEntry={true}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="newPassword"
              />

              <Pressable
                accessibilityRole="button"
                disabled={loading}
                onPress={handleRegister}
                style={[styles.submitButton, loading && styles.buttonDisabled]}
              >
                <Text style={styles.submitButtonText}>{loading ? 'Creating Account...' : 'Complete Registration'}</Text>
              </Pressable>
            </View>
          )}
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
  scrollContent: {
    padding: 24,
    paddingTop: 56,
    paddingBottom: 40,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  brandIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  brandLetter: {
    fontSize: 32,
  },
  brandTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 4,
  },
  brandSubtitle: {
    color: colors.muted,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.panel,
    borderRadius: 6,
    padding: 4,
    marginBottom: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 4,
  },
  tabActive: {
    backgroundColor: colors.panelAlt,
  },
  tabText: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '500',
  },
  tabTextActive: {
    color: colors.accent,
    fontWeight: '600',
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
    textAlign: 'center',
  },
  form: {
    backgroundColor: colors.panel,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 16,
  },
  label: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 10,
  },
  fieldHint: { color: colors.muted, fontSize: 11, marginTop: 5, lineHeight: 16 },
  input: {
    backgroundColor: colors.panelAlt,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 12,
    height: 44,
    color: colors.text,
    fontSize: 14,
  },
  genderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  genderChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 4,
    backgroundColor: colors.panelAlt,
    borderWidth: 1,
    borderColor: colors.line,
  },
  genderChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  genderChipText: {
    color: colors.text,
    fontSize: 12,
  },
  genderChipTextActive: {
    color: colors.accentInk,
    fontWeight: '600',
  },
  submitButton: {
    backgroundColor: colors.accent,
    borderRadius: 6,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  submitButtonText: {
    color: colors.accentInk,
    fontWeight: '700',
    fontSize: 15,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
