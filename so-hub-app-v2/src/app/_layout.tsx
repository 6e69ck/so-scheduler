import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HubProvider } from '../lib/hub-context';
import { colors } from '../components/theme';
import { StatusBar } from 'expo-status-bar';
import { TopBar } from '../components/top-bar';

export default function RootLayout() {
  return <SafeAreaProvider><StatusBar style="light" /><HubProvider><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
    <Stack.Screen name="(tabs)" />
    <Stack.Screen name="accounting" />
    <Stack.Screen name="profile" options={{ headerShown: true, header: () => <TopBar title="Profile" back /> }} />
    <Stack.Screen name="settings" options={{ headerShown: true, header: () => <TopBar title="Hub Settings" back /> }} />
    <Stack.Screen name="member/[id]" options={{ presentation: 'fullScreenModal', headerShown: true, header: () => <TopBar title="Profile" back /> }} />
    <Stack.Screen name="event/[id]" options={{ presentation: 'fullScreenModal', headerShown: true, header: () => <TopBar title="Show details" back /> }} />
    <Stack.Screen name="post/[id]" options={{ presentation: 'fullScreenModal', headerShown: true, header: () => <TopBar title="Post details" back /> }} />
  </Stack></HubProvider></SafeAreaProvider>;
}
