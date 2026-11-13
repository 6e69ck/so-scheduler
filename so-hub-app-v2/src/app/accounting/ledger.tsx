import { Text, View } from 'react-native';
import { colors } from '../../components/theme';
export default function LedgerScreen() { return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><Text style={{ color: colors.muted }}>The ledger will be available here.</Text></View>; }
