import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/context/SettingsContext';

/** Circular countdown (design screen 6: "minuteur circulaire"). */
export function TimerRing({ remainingMs, totalMs, color, size = 64 }: { remainingMs: number; totalMs: number; color: string; size?: number }) {
  const { colors } = useTheme();
  const stroke = 6;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const ratio = Math.max(0, Math.min(1, remainingMs / totalMs));
  const seconds = Math.ceil(remainingMs / 1000);
  const ringColor = seconds <= 5 ? colors.danger : color;

  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessibilityRole="timer"
      accessibilityLabel={`${seconds} secondes restantes`}
    >
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surfaceAlt} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={ringColor}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          strokeLinecap="round"
        />
      </Svg>
      <Text style={{ fontSize: 20, fontWeight: '800', color: ringColor }}>{seconds}</Text>
    </View>
  );
}
