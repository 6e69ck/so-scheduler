import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { safeStorage } from './storage';
import { API_URL, type ActiveShow, type Bootstrap, type CreateEventInput, type Event, type EventDetails, type Invoice, type McpConfigResponse, type McpScope, type McpTokenRecord, type MemberProfile, type Post, type PostAttachment, type Show, type Transaction } from './data';
import { ApiClient } from './api-client';
import { HubSession, type NewPost, type Registration } from './session';
import { AuthModal } from '../components/auth-modal';
import { colors } from '../components/theme';
import { NotificationSetup } from '../components/notification-setup';

type ManagedUserDetails = Partial<Pick<Bootstrap['currentUser'], 'email' | 'username' | 'displayName' | 'fullName' | 'description' | 'birthdate' | 'gender' | 'phone' | 'pfp'>>;
type ManagedUserAccess = { role: Bootstrap['currentUser']['role']; status: Bootstrap['currentUser']['status']; expectedRole: Bootstrap['currentUser']['role']; expectedStatus: Bootstrap['currentUser']['status'] };

type HubContextValue = Bootstrap & {
  mode: 'api'; token: string; isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (params: Registration) => Promise<void>;
  logout: () => Promise<void>; promptAuth: () => void;
  rsvp: (eventId: string, response: 'going' | 'no') => Promise<void>;
  createPost: (params: NewPost) => Promise<void>;
  deletePost: (postId: string) => Promise<void>;
  postDetails: (postId: string) => Promise<Post>;
  memberProfile: (memberId: string) => Promise<MemberProfile>;
  updatePost: (postId: string, patch: Pick<Post, 'title' | 'description' | 'body'> & { attachments?: PostAttachment[] }) => Promise<Post>;
  updateProfile: (patch: Pick<Bootstrap['currentUser'], 'displayName' | 'fullName' | 'description' | 'birthdate' | 'gender' | 'phone' | 'pfp'>) => Promise<Bootstrap['currentUser']>;
  getActiveShow: () => Promise<ActiveShow | null>;
  listShows: () => Promise<Show[]>;
  refresh: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<Bootstrap['notifications'][number]>;
  registerPushToken: (token: string, platform: 'ios' | 'android') => Promise<void>;
  removePushToken: (token: string) => Promise<void>;
  eventDetails: (eventId: string) => Promise<EventDetails>;
  createShow: (params: Partial<Show>) => Promise<Show>;
  createEvent: (params: CreateEventInput) => Promise<Event>;
  updateEvent: (eventId: string, patch: Partial<Event>) => Promise<Event>;
  deleteEvent: (eventId: string) => Promise<void>;
  reNotifyEvent: (eventId: string, options?: { title?: string; body?: string }) => Promise<{ success: boolean; notifiedCount: number; inAppCount: number; title: string; body: string }>;
  updateShow: (showId: string, patch: Partial<Show>) => Promise<Show>;
  createTransaction: (params: Omit<Transaction, '_id'>) => Promise<Transaction>;
  updateTransaction: (id: string, patch: Partial<Transaction>) => Promise<Transaction>;
  deleteTransaction: (id: string) => Promise<void>;
  createInvoice: (params: { eventId: string; type: string; customLineItems?: { description: string; amount: number }[]; customTotal?: number }) => Promise<Invoice>;
  deleteInvoice: (id: string) => Promise<void>;
  managementUsers: () => Promise<Bootstrap['currentUser'][]>;
  updateManagedUser: (id: string, patch: ManagedUserDetails) => Promise<Bootstrap['currentUser']>;
  updateManagedAccess: (id: string, patch: ManagedUserAccess) => Promise<Bootstrap['currentUser']>;
  mcpConfig: () => Promise<McpConfigResponse>;
  createMcpToken: (params: { name: string; scopes: McpScope[]; expiresInDays?: number | null }) => Promise<{ token: string; record: McpTokenRecord }>;
  revokeMcpToken: (id: string) => Promise<McpTokenRecord>;
};
const HubContext = createContext<HubContextValue | null>(null);

export function HubProvider({ children }: { children: React.ReactNode }) {
  const [session] = useState(() => new HubSession(new ApiClient(API_URL), safeStorage));
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  useEffect(() => { void session.restore(); }, [session]);

  // Protected routes are never mounted until bootstrap confirms approved API access.
  if (state.status === 'authenticated') {
    return <HubContext.Provider value={{
      ...state.data, mode: 'api', token: state.token, isAuthenticated: true,
      login: session.login, register: session.register, logout: session.logout,
      promptAuth: () => { void session.logout(); }, rsvp: session.rsvp, createPost: session.createPost,
      deletePost: session.deletePost, postDetails: session.postDetails, memberProfile: session.memberProfile, updatePost: session.updatePost, updateProfile: session.updateProfile,
      getActiveShow: session.getActiveShow, listShows: session.listShows, refresh: session.refresh, markNotificationRead: session.markNotificationRead,
      registerPushToken: session.registerPushToken, removePushToken: session.removePushToken,
      eventDetails: session.eventDetails, createShow: session.createShow, createEvent: session.createEvent, updateEvent: session.updateEvent,
      deleteEvent: session.deleteEvent, reNotifyEvent: session.reNotifyEvent, updateShow: session.updateShow,
      createTransaction: session.createTransaction, updateTransaction: session.updateTransaction,
      deleteTransaction: session.deleteTransaction, createInvoice: session.createInvoice, deleteInvoice: session.deleteInvoice,
      managementUsers: session.managementUsers, updateManagedUser: session.updateManagedUser,
      updateManagedAccess: session.updateManagedAccess,
      mcpConfig: session.mcpConfig, createMcpToken: session.createMcpToken, revokeMcpToken: session.revokeMcpToken,
    }}>{children}<NotificationSetup currentUserId={state.data.currentUser.id} registerPushToken={session.registerPushToken} removePushToken={session.removePushToken} markNotificationRead={session.markNotificationRead} /></HubContext.Provider>;
  }
  if (state.status === 'restricted') {
    const message = ['suspended', 'rejected'].includes(state.currentUser.status)
      ? 'Your account has been suspended, please contact an admin if you believe this is incorrect.'
      : 'Please wait for admin approval';
    return <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>{message}</Text>
      <Text style={styles.text}>You can sign in again later to check your account status.</Text>
      <Pressable accessibilityRole="button" onPress={() => { void session.restore(); }} style={styles.button}><Text style={styles.buttonText}>Check again</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => { void session.logout(); }} style={styles.button}><Text style={styles.buttonText}>Sign out</Text></Pressable>
    </View>;
  }
  if (state.status === 'signedOut') return <View style={styles.screen}><AuthModal visible onLogin={session.login} onRegister={session.register} notice={state.message} /></View>;
  if (state.status === 'loading') return <View style={styles.screen}><ActivityIndicator color={colors.accent} /><Text style={styles.text}>Checking your session…</Text></View>;
  if (state.status === 'offline') return <View style={styles.screen}>
    <Text accessibilityRole="header" style={styles.title}>Can't reach server</Text>
    <Text style={styles.text}>Your sign-in is saved. Try again when the connection is back.</Text>
    <Pressable accessibilityRole="button" onPress={() => { void session.restore(); }} style={styles.button}><Text style={styles.buttonText}>Try again</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={() => { void session.logout(); }} style={styles.button}><Text style={styles.buttonText}>Sign out</Text></Pressable>
  </View>;
  return <View style={styles.screen}>
    <Text accessibilityRole="header" style={styles.title}>Unable to verify access</Text>
    <Text accessibilityRole="alert" style={styles.text}>{state.message}</Text>
    <Pressable accessibilityRole="button" onPress={() => { void session.restore(); }} style={styles.button}><Text style={styles.buttonText}>Retry</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={() => { void session.logout(); }} style={styles.button}><Text style={styles.buttonText}>Back to sign in</Text></Pressable>
  </View>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, padding: 24, justifyContent: 'center', alignItems: 'center' },
  title: { color: colors.text, fontSize: 18, fontWeight: '600' },
  text: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 12 },
  button: { minHeight: 44, minWidth: 160, padding: 12, marginTop: 12, backgroundColor: colors.panelAlt, borderRadius: 4, alignItems: 'center' },
  buttonText: { color: colors.accent, fontSize: 14 },
});
export function useHub() {
  const value = useContext(HubContext);
  if (!value) throw new Error('Authenticated HubProvider is missing');
  return value;
}
