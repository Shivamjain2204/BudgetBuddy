import { Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useColors } from '../lib/theme';

// Budget Buddy logo: a green rounded square with a wallet
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id="bb-bg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#4ADE80" />
          <Stop offset="1" stopColor="#15803D" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="64" height="64" rx="18" fill="url(#bb-bg)" />
      {/* card peeking out of the wallet */}
      <Rect x="17" y="13" width="28" height="12" rx="4" fill="#FFFFFF" opacity={0.55} />
      {/* wallet body */}
      <Rect x="11" y="20" width="42" height="30" rx="7" fill="#FFFFFF" />
      {/* clasp */}
      <Rect x="37" y="29" width="16" height="12" rx="6" fill="#16A34A" />
      <Circle cx="44" cy="35" r="2.6" fill="#FFFFFF" />
    </Svg>
  );
}

// Logo + app name, used in the Home header and on the login screen
export function LogoWordmark({ size = 30, fontSize = 18 }: { size?: number; fontSize?: number }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Logo size={size} />
      <Text style={{ color: colors.text, fontSize, fontWeight: '800', letterSpacing: -0.3 }}>
        Budget <Text style={{ color: colors.primary }}>Buddy</Text>
      </Text>
    </View>
  );
}
