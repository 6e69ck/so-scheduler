import { Tabs, router, type Href } from 'expo-router';
import { colors } from '../../components/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TopBar } from '../../components/top-bar';
import { VectorIcon } from '../../components/vector-icon';
import { useHub } from '../../lib/hub-context';

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { currentUser } = useHub();
  return <Tabs screenOptions={({ route, navigation }) => ({
    headerShown: true,
    header: () => <TopBar title={route.name === 'index' ? 'Team Hub' : route.name === 'notifications' ? 'Notifications' : route.name === 'management' ? 'Management' : route.name === 'receipts' ? 'Receipts' : 'Shows'} profile={route.name === 'index'} history={route.name === 'events' ? { active: (route.params as { history?: string } | undefined)?.history === '1', onToggle: () => navigation.setParams({ history: (route.params as { history?: string } | undefined)?.history === '1' ? '0' : '1' }) } : undefined} />,
    tabBarActiveTintColor: colors.accent,
    tabBarInactiveTintColor: colors.muted,
    tabBarStyle: { backgroundColor: colors.panel, borderTopColor: colors.line, height: 52 + Math.max(insets.bottom, 8), paddingTop: 5, paddingBottom: Math.max(insets.bottom, 8) },
    tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
    tabBarIcon: ({ color }) => <VectorIcon name={route.name === 'index' ? 'home' : route.name === 'notifications' ? 'notifications' : route.name === 'management' ? 'management' : route.name === 'receipts' ? 'receipt' : 'calendar'} color={color} size={21} />,
  })}>
    <Tabs.Screen name="index" options={{ title: 'Home' }} />
    <Tabs.Screen name="notifications" options={{ title: 'Notifications' }} />
    <Tabs.Screen name="events" options={{ title: 'Shows' }} />
    <Tabs.Screen name="receipts" options={{ title: currentUser.role === 'admin' ? 'Accounting' : 'Receipts' }} listeners={{ tabPress: (event) => { if (currentUser.role === 'admin') { event.preventDefault(); router.push('/accounting' as Href); } } }} />
    <Tabs.Screen name="management" options={{ title: 'Management', href: currentUser.role === 'admin' ? undefined : null }} />
  </Tabs>;
}
