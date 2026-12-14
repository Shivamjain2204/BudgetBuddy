import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { formatShortINR } from '../lib/format';
import { space, useColors, useThemedStyles, type ThemeColors } from '../lib/theme';

export type Slice = { label: string; value: number; color: string; icon?: string };

// Donut chart: spending split by category
export function DonutChart({ data, size = 170, thickness = 22 }: { data: Slice[]; size?: number; thickness?: number }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const total = data.reduce((s, d) => s + d.value, 0);
  const r = (size - thickness) / 2;
  const circumference = 2 * Math.PI * r;

  let offset = 0;
  const top = [...data].sort((a, b) => b.value - a.value);

  return (
    <View style={styles.donutRow}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
            <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.cardAlt} strokeWidth={thickness} fill="none" />
            {total > 0 &&
              top.map((d) => {
                const length = (d.value / total) * circumference;
                const gap = top.length > 1 ? 2 : 0;
                const el = (
                  <Circle
                    key={d.label}
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    stroke={d.color}
                    strokeWidth={thickness}
                    fill="none"
                    strokeDasharray={`${Math.max(length - gap, 0)} ${circumference}`}
                    strokeDashoffset={-offset}
                  />
                );
                offset += length;
                return el;
              })}
          </G>
        </Svg>
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <Text style={styles.centerLabel}>Spent</Text>
          <Text style={styles.centerValue}>{formatShortINR(total)}</Text>
        </View>
      </View>

      <View style={styles.legend}>
        {top.slice(0, 5).map((d) => (
          <View key={d.label} style={styles.legendRow}>
            <View style={[styles.dot, { backgroundColor: d.color }]} />
            <Text style={styles.legendText} numberOfLines={1}>
              {d.icon} {d.label}
            </Text>
            <Text style={styles.legendPct}>{total ? Math.round((d.value / total) * 100) : 0}%</Text>
          </View>
        ))}
        {top.length > 5 ? <Text style={styles.more}>+{top.length - 5} more</Text> : null}
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  donutRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg, flexWrap: 'wrap' },
  center: { alignItems: 'center', justifyContent: 'center' },
  centerLabel: { color: colors.textMuted, fontSize: 12 },
  centerValue: { color: colors.text, fontSize: 20, fontWeight: '800' },
  legend: { flex: 1, minWidth: 140, gap: space.sm },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { color: colors.text, fontSize: 13, flex: 1 },
  legendPct: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  more: { color: colors.textMuted, fontSize: 12 },
});
