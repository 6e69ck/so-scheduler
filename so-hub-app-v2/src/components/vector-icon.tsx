import { StyleSheet, View, type ColorValue } from 'react-native';

type IconName = 'back' | 'next' | 'previous' | 'up' | 'down' | 'plus' | 'check' | 'close' | 'home' | 'notifications' | 'calendar';

export function VectorIcon({ name, color, size = 20 }: { name: IconName; color: ColorValue; size?: number }) {
  const scale = size / 20;
  if (name === 'plus') return <View accessibilityElementsHidden style={[styles.box, { width: size, height: size }]}><View style={[styles.plusBar, { backgroundColor: color, width: size * 0.8, height: 2 * scale }]} /><View style={[styles.plusBar, { backgroundColor: color, width: size * 0.8, height: 2 * scale, transform: [{ rotate: '90deg' }] }]} /></View>;
  if (name === 'check') return <View accessibilityElementsHidden style={[styles.box, { width: size, height: size }]}><View style={[styles.checkShort, { backgroundColor: color, width: size * 0.34, height: 2 * scale, left: size * 0.12, top: size * 0.52, transform: [{ rotate: '45deg' }] }]} /><View style={[styles.checkLong, { backgroundColor: color, width: size * 0.58, height: 2 * scale, left: size * 0.33, top: size * 0.43, transform: [{ rotate: '-48deg' }] }]} /></View>;
  if (name === 'close') return <View accessibilityElementsHidden style={[styles.box, { width: size, height: size }]}><View style={[styles.closeBar, { backgroundColor: color, width: size * 0.7, height: 2 * scale, transform: [{ rotate: '45deg' }] }]} /><View style={[styles.closeBar, { backgroundColor: color, width: size * 0.7, height: 2 * scale, transform: [{ rotate: '-45deg' }] }]} /></View>;
  if (name === 'home') return <View accessibilityElementsHidden style={[styles.box, { width: size, height: size }]}><View style={[styles.houseRoofLeft, { borderBottomColor: color, transform: [{ rotate: '-45deg' }] }]} /><View style={[styles.houseRoofRight, { borderBottomColor: color, transform: [{ rotate: '45deg' }] }]} /><View style={[styles.houseBody, { borderColor: color, width: size * 0.55, height: size * 0.43, top: size * 0.43 }]} /><View style={[styles.houseDoor, { backgroundColor: color, top: size * 0.6 }]} /></View>;
  if (name === 'notifications') return <View accessibilityElementsHidden style={[styles.box, { width: size, height: size }]}><View style={[styles.bell, { borderColor: color, width: size * 0.56, height: size * 0.56, borderTopLeftRadius: size * 0.3, borderTopRightRadius: size * 0.3, borderBottomWidth: 0, top: size * 0.18 }]} /><View style={[styles.bellBase, { backgroundColor: color, width: size * 0.72, height: 2 * scale, top: size * 0.76 }]} /><View style={[styles.bellClapper, { backgroundColor: color, width: size * 0.18, height: 2 * scale, top: size * 0.88 }]} /></View>;
  if (name === 'calendar') return <View accessibilityElementsHidden style={[styles.box, { width: size, height: size }]}><View style={[styles.calendar, { borderColor: color, width: size * 0.76, height: size * 0.7, top: size * 0.18, borderRadius: 2 * scale }]} /><View style={[styles.calendarTop, { backgroundColor: color, width: size * 0.76, height: 2 * scale, top: size * 0.4 }]} /><View style={[styles.calendarDot, { backgroundColor: color, left: size * 0.31, top: size * 0.55 }]} /><View style={[styles.calendarDot, { backgroundColor: color, left: size * 0.56, top: size * 0.55 }]} /></View>;
  const rotation = name === 'back' ? '135deg' : name === 'next' || name === 'previous' ? '-45deg' : name === 'up' ? '-135deg' : '45deg';
  return <View accessibilityElementsHidden style={[styles.box, { width: size, height: size }]}><View style={[styles.chevron, { borderColor: color, width: size * 0.42, height: size * 0.42, borderLeftWidth: 2 * scale, borderBottomWidth: 2 * scale, transform: [{ rotate: rotation }] }]} /></View>;
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', position: 'relative' },
  plusBar: { position: 'absolute', borderRadius: 2 },
  closeBar: { position: 'absolute', borderRadius: 2 },
  checkShort: { position: 'absolute', borderRadius: 2 }, checkLong: { position: 'absolute', borderRadius: 2 },
  chevron: { borderTopWidth: 0, borderRightWidth: 0 },
  houseRoofLeft: { position: 'absolute', width: 0, height: 0, borderLeftWidth: 1, borderRightWidth: 1, borderBottomWidth: 2, left: '23%', top: '28%' },
  houseRoofRight: { position: 'absolute', width: 0, height: 0, borderLeftWidth: 1, borderRightWidth: 1, borderBottomWidth: 2, right: '23%', top: '28%' },
  houseBody: { position: 'absolute', borderWidth: 1.7, borderBottomWidth: 0 }, houseDoor: { position: 'absolute', width: 3, height: '25%', left: '44%' },
  bell: { position: 'absolute', borderWidth: 1.7, borderBottomWidth: 0 }, bellBase: { position: 'absolute', borderRadius: 2 }, bellClapper: { position: 'absolute', borderRadius: 1 },
  calendar: { position: 'absolute', borderWidth: 1.5 }, calendarTop: { position: 'absolute' }, calendarDot: { position: 'absolute', width: 2.5, height: 2.5, borderRadius: 2 },
});
