import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { ColorValue } from 'react-native';

type IconName = 'back' | 'next' | 'previous' | 'up' | 'down' | 'plus' | 'check' | 'close' | 'edit' | 'play' | 'save' | 'home' | 'notifications' | 'calendar' | 'management' | 'eye' | 'receipt' | 'ledger' | 'settings' | 'key' | 'trash';

const paths: Record<Exclude<IconName, 'home' | 'notifications' | 'calendar' | 'management'>, string> = {
  receipt: 'M5 3h14v18l-3-2-4 2-4-2-3 2V3Zm3 5h8M8 12h8M8 16h4',
  ledger: 'M4 3h16v18H4V3Zm4 0v18M11 8h6M11 12h6M11 16h6',
  back: 'M19 12H5m0 0 7-7m-7 7 7 7',
  previous: 'M19 12H5m0 0 7-7m-7 7 7 7',
  next: 'M5 12h14m0 0-7-7m7 7-7 7',
  up: 'M12 19V5m0 0-7 7m7-7 7 7',
  down: 'M12 5v14m0 0 7-7m-7 7-7-7',
  plus: 'M12 5v14M5 12h14',
  check: 'm5 12 4 4L19 6',
  close: 'm6 6 12 12M18 6 6 18',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z',
  play: 'M8 5v14l11-7Z',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  save: 'M5 3h12l4 4v14H3V3h2Zm2 0v6h10V3M7 21v-8h10v8',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-2.5a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z',
  key: 'm21 2-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8Zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4',
  trash: 'M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V6h12ZM10 11v6M14 11v6',
};

export function VectorIcon({ name, color, size = 20 }: { name: IconName; color: ColorValue; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden>
    {name === 'home' ? <Path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /> : null}
    {name === 'notifications' ? <Path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /> : null}
    {name === 'calendar' ? <><Rect x={3} y={5} width={18} height={16} rx={2} stroke={color} strokeWidth={1.8} /><Path d="M16 3v4M8 3v4M3 10h18" stroke={color} strokeWidth={1.8} strokeLinecap="round" /><Circle cx={8} cy={14} r={1} fill={color} /><Circle cx={12} cy={14} r={1} fill={color} /><Circle cx={16} cy={14} r={1} fill={color} /></> : null}
    {name === 'management' ? <><Circle cx={9} cy={8} r={3.5} stroke={color} strokeWidth={1.8} /><Path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M17 5.5a3 3 0 0 1 0 5.8m1 3.1c2 .6 3 2.1 3 4.1" stroke={color} strokeWidth={1.8} strokeLinecap="round" /></> : null}
    {name !== 'home' && name !== 'notifications' && name !== 'calendar' && name !== 'management' ? <Path d={paths[name]} fill={name === 'play' ? color : 'none'} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /> : null}
  </Svg>;
}
