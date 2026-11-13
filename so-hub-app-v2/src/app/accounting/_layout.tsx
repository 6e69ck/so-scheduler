import { Redirect, Tabs, router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHub } from '../../lib/hub-context';
import { colors } from '../../components/theme';
import { TopBar } from '../../components/top-bar';
import { VectorIcon } from '../../components/vector-icon';
export default function AccountingLayout() {
  const { currentUser } = useHub(); const insets = useSafeAreaInsets();
  if (currentUser.role !== 'admin') return <Redirect href={'/(tabs)/receipts' as Href} />;
  return <Tabs screenOptions={({ route }) => ({ header: () => <TopBar title={route.name === 'ledger' ? 'Ledger' : 'Accounting'} back onBack={() => router.replace('/(tabs)' as Href)} />, tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.muted, tabBarStyle: { backgroundColor: colors.panel, borderTopColor: colors.line, height: 52 + Math.max(insets.bottom, 8), paddingBottom: Math.max(insets.bottom, 8), paddingTop: 5 }, tabBarLabelStyle: { fontSize: 11, fontWeight: '700' }, tabBarIcon: ({ color }) => <VectorIcon name={route.name === 'ledger' ? 'ledger' : 'receipt'} color={color} size={21} /> })}>
    <Tabs.Screen name="index" options={{ title: 'Reimbursements' }} /><Tabs.Screen name="ledger" options={{ title: 'Ledger' }} />
  </Tabs>;
}
