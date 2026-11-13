import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { ColorValue } from 'react-native';

type IconName = 'back' | 'next' | 'previous' | 'up' | 'down' | 'plus' | 'check' | 'close' | 'edit' | 'play' | 'save' | 'home' | 'notifications' | 'calendar' | 'management' | 'eye' | 'receipt' | 'ledger';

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
