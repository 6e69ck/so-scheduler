import { useCallback, useEffect, useState } from 'react';
import { AppState, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import { safeStorage } from '../lib/storage';
import { colors } from './theme';
import { loadNotifications, remoteNotificationsSupported } from '../lib/notifications';

const week = 7 * 24 * 60 * 60 * 1000;
type Preference = { enabled?: boolean; nextPromptAt?: number; token?: string };

export function NotificationSetup({ currentUserId, registerPushToken, removePushToken, markNotificationRead }: {
  currentUserId: string;
  registerPushToken: (token: string, platform: 'ios' | 'android') => Promise<void>;
  removePushToken: (token: string) => Promise<void>;
  markNotificationRead: (id: string) => Promise<unknown>;
}) {
  const key = `notification-setup-${currentUserId}`;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const readPreference = useCallback(async (): Promise<Preference> => {
    const raw = await safeStorage.getItem(key);
    if (!raw) return {};
    try { return JSON.parse(raw) as Preference; } catch { return {}; }
  }, [key]);
  const savePreference = useCallback(async (value: Preference) => { await safeStorage.setItem(key, JSON.stringify(value)); }, [key]);

  const register = useCallback(async (askPermission: boolean) => {
    if (!remoteNotificationsSupported) {
      throw new Error('Android remote notifications are not supported in Expo Go. Create and install a development build to enable device alerts. In-app notifications still work here.');
    }
    const Notifications = await loadNotifications();
    if (!Notifications) return false;
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Hub alerts', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 250, 150, 250] });
    let permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted' && askPermission) permission = await Notifications.requestPermissionsAsync();
    if (permission.status !== 'granted') return false;
    const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
    if (!projectId) throw new Error('Push setup needs an EAS project ID. Configure EXPO_PUBLIC_EAS_PROJECT_ID before enabling device alerts.');
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await registerPushToken(token, Platform.OS === 'ios' ? 'ios' : 'android');
    await savePreference({ enabled: true, token });
    return true;
  }, [registerPushToken, savePreference]);

  const checkPrompt = useCallback(async () => {
    const preference = await readPreference();
    if (preference.enabled) {
      try {
        const success = await register(false);
        if (success) { setOpen(false); return; }
      } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not register device alerts.'); }
    }
    if (!preference.nextPromptAt || preference.nextPromptAt <= Date.now()) setOpen(true);
    else setOpen(false);
  }, [readPreference, register]);

  useEffect(() => {
    if (!remoteNotificationsSupported) return;
    void checkPrompt();
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void checkPrompt(); });
    let disposed = false;
    let responseListener: { remove(): void } | undefined;
    void (async () => {
      const Notifications = await loadNotifications();
      if (!Notifications || disposed) return;
      responseListener = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data;
        if (typeof data?.notificationId === 'string') void markNotificationRead(data.notificationId).catch(() => {});
        if (typeof data?.url === 'string' && data.url.startsWith('/')) router.push(data.url as Href);
      });
      void Notifications.getLastNotificationResponseAsync().then((response) => {
        if (disposed) return;
        const data = response?.notification.request.content.data;
        if (typeof data?.url === 'string' && data.url.startsWith('/')) router.push(data.url as Href);
      }).catch(() => {});
    })().catch(() => {});
    return () => { disposed = true; subscription.remove(); responseListener?.remove(); };
  }, [checkPrompt, markNotificationRead]);

  async function later() {
    const preference = await readPreference();
    await savePreference({ ...preference, enabled: false, nextPromptAt: Date.now() + week });
    setError(''); setOpen(false);
  }
  async function enable() {
    setBusy(true); setError('');
    try {
      const success = await register(true);
      if (success) setOpen(false);
      else { await savePreference({ enabled: false, nextPromptAt: Date.now() + week }); setError('Notifications are disabled in system settings. You can try again next week.'); }
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not enable notifications.'); }
    finally { setBusy(false); }
  }
  async function disable() {
    const preference = await readPreference();
    if (preference.token) await removePushToken(preference.token).catch(() => {});
    await savePreference({ enabled: false, nextPromptAt: Date.now() + week });
    setError(''); setOpen(false);
  }

  return <Modal visible={open} transparent animationType="fade" onRequestClose={() => { void later(); }}>
    <View style={styles.backdrop}><View style={styles.dialog}>
      <Text style={styles.title}>Turn on Hub alerts</Text>
      <Text style={styles.body}>Get alerts for mentions and new posts. If you choose Not now, we’ll ask again next week.</Text>
      <Text style={styles.note}>In-app notifications work now. Android remote alerts require a development build and Expo push credentials.</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void enable(); }} style={styles.primary}><Text style={styles.primaryText}>{busy ? 'Setting up…' : 'Enable notifications'}</Text></Pressable>
      <View style={styles.actions}><Pressable accessibilityRole="button" onPress={() => { void later(); }} style={styles.secondary}><Text style={styles.secondaryText}>Not now</Text></Pressable>{!error && <Pressable accessibilityRole="button" onPress={() => { void disable(); }} style={styles.secondary}><Text style={styles.secondaryText}>Turn off</Text></Pressable>}</View>
    </View></View>
  </Modal>;
}

const styles = StyleSheet.create({ backdrop: { flex: 1, backgroundColor: '#0009', justifyContent: 'center', padding: 20 }, dialog: { backgroundColor: colors.panel, borderRadius: 8, borderWidth: 1, borderColor: colors.line, padding: 18 }, title: { color: colors.text, fontSize: 19, fontWeight: '700' }, body: { color: colors.text, fontSize: 14, lineHeight: 21, marginTop: 9 }, note: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 9 }, error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginTop: 10 }, primary: { minHeight: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderRadius: 5, marginTop: 16 }, primaryText: { color: colors.accentInk, fontWeight: '700' }, actions: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 8 }, secondary: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 12 }, secondaryText: { color: colors.accent, fontSize: 13, fontWeight: '600' } });
