import { Tabs } from 'expo-router';
import { colors } from '../../components/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TopBar } from '../../components/top-bar';
import { VectorIcon } from '../../components/vector-icon';

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  return <Tabs screenOptions={({ route }) => ({
    headerShown: true,
    header: () => <TopBar title={route.name === 'index' ? 'Team Hub' : route.name === 'notifications' ? 'Notifications' : 'Events'} profile={route.name === 'index'} />,
    tabBarActiveTintColor: colors.accent,
    tabBarInactiveTintColor: colors.muted,
    tabBarStyle: { backgroundColor: colors.panel, borderTopColor: colors.line, height: 52 + Math.max(insets.bottom, 8), paddingTop: 5, paddingBottom: Math.max(insets.bottom, 8) },
    tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
    tabBarIcon: ({ color }) => <VectorIcon name={route.name === 'index' ? 'home' : route.name === 'notifications' ? 'notifications' : 'calendar'} color={color} size={21} />,
  })}>
    <Tabs.Screen name="index" options={{ title: 'Home' }} />
    <Tabs.Screen name="notifications" options={{ title: 'Notifications' }} />
    <Tabs.Screen name="events" options={{ title: 'Events' }} />
  </Tabs>;
}
