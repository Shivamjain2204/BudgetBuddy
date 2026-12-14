import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { formatINR, formatShortINR, isCurrentMonth } from '../lib/format';
import { radius, space, useColors, useThemedStyles, type ThemeColors } from '../lib/theme';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type Mode = 'daily' | 'total';

const H = 170; // chart height
// Same font as the rest of the app (browsers default chart text to a serif font)
const FONT = Platform.OS === 'web' ? 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' : undefined;
const PAD = { left: 44, right: 10, top: 14, bottom: 24 };

/**
 * Daily spending chart with two views:
 *  - Daily: a bar for each day + a dashed "daily limit" line (budget ÷ days)
 *  - Running total: total spent so far vs. where you "should" be if you spend evenly
 * Tap any day to see its details.
 */
export function SpendingTrend({
  daily,
  counts,
  budget,
  month,
}: {
  daily: number[]; // amount spent each day (index 0 = day 1)
  counts: number[]; // number of expenses each day
  budget: number | null;
  month: Date;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const [mode, setMode] = useState<Mode>('daily');
  const [width, setWidth] = useState(0);

  const n = daily.length;
  const current = isCurrentMonth(month);
  const isFuture = month > new Date();
  const daysElapsed = current ? new Date().getDate() : isFuture ? 0 : n;
  const spent = daily.reduce((s, v) => s + v, 0);
  const dailyLimit = budget ? budget / n : null;

  const highest = useMemo(() => daily.reduce((best, v, i) => (v > daily[best] ? i : best), 0), [daily]);
  const [selected, setSelected] = useState<number | null>(null);
  const sel = selected ?? (current ? daysElapsed - 1 : highest);

  const cumulative = useMemo(() => {
    let run = 0;
    return daily.map((v) => (run += v));
  }, [daily]);

  const avg = daysElapsed ? spent / daysElapsed : 0;
  const noSpendDays = daily.slice(0, daysElapsed).filter((v) => v === 0).length;

  // Budget pace: how much you'd have spent by today if you spread the budget evenly
  const expectedByNow = budget ? (budget * daysElapsed) / n : null;
  const paceDiff = expectedByNow !== null ? expectedByNow - spent : null;

  // ---------- geometry ----------
  const plotW = Math.max(width - PAD.left - PAD.right, 10);
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / n;
  const maxY =
    mode === 'daily'
      ? Math.max(...daily, dailyLimit ?? 0, 1) * 1.15
      : Math.max(spent, budget ?? 0, 1) * 1.1;
  const y = (v: number) => PAD.top + plotH - (v / maxY) * plotH;

  const barColor = (v: number) => {
    if (!dailyLimit) return colors.primary;
    if (v > dailyLimit * 2) return colors.danger;
    if (v > dailyLimit) return colors.warning;
    return colors.primary;
  };

  const lineColor = paceDiff !== null && paceDiff < 0 ? colors.warning : colors.primary;
  const visibleDays = Math.max(daysElapsed, 1);
  const totalPoints = cumulative.slice(0, visibleDays).map((v, i) => [PAD.left + (i + 1) * slot, y(v)] as const);
  const linePath = `M ${PAD.left} ${y(0)} ` + totalPoints.map(([px, py]) => `L ${px} ${py}`).join(' ');
  const areaPath = totalPoints.length
    ? `${linePath} L ${totalPoints[totalPoints.length - 1][0]} ${y(0)} Z`
    : '';

  const xLabels = [1, 8, 15, 22, n].filter((d, i, arr) => arr.indexOf(d) === i && d <= n);
  const dayDate = new Date(month.getFullYear(), month.getMonth(), sel + 1);
  const dayLabel = `${WEEKDAYS[dayDate.getDay()]}, ${sel + 1} ${SHORT_MONTHS[month.getMonth()]}`;

  // Text for the selected-day box
  const notYet = current && sel + 1 > daysElapsed;
  const paceForDay = budget ? Math.round((budget * (sel + 1)) / n) : null;
  let mainText: string;
  let mainColor: string | undefined;
  let detail: { label: string; value: string } | null = null;
  if (mode === 'daily') {
    if (notYet) mainText = 'Not here yet';
    else if (daily[sel] > 0) {
      mainText = formatINR(daily[sel]);
      mainColor = dailyLimit && daily[sel] > dailyLimit ? colors.warning : undefined;
      detail = { label: counts[sel] === 1 ? 'Expense' : 'Expenses', value: String(counts[sel]) };
    } else mainText = 'No spending 🎉';
  } else {
    if (notYet) mainText = 'Not here yet';
    else {
      mainText = `${formatINR(cumulative[sel])} spent`;
      if (paceForDay !== null) {
        mainColor = cumulative[sel] > paceForDay ? colors.warning : undefined;
        detail = { label: 'Budget pace', value: formatINR(paceForDay) };
      }
    }
  }

  return (
    <View style={{ gap: space.md }}>
      {/* View switch */}
      <View style={styles.toggle}>
        {(
          [
            ['daily', 'Daily'],
            ['total', 'Running total'],
          ] as const
        ).map(([m, label]) => (
          <Pressable key={m} onPress={() => setMode(m)} style={[styles.toggleItem, mode === m && { backgroundColor: colors.cardAlt }]}>
            <Text style={[styles.toggleText, mode === m && { color: colors.text }]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Chart */}
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: H }}>
        {width > 0 ? (
          <>
            <Svg width={width} height={H}>
              {/* grid lines + y labels */}
              {[0, 0.5, 1].map((f) => {
                const v = (maxY / (mode === 'daily' ? 1.15 : 1.1)) * f;
                return (
                  <GridLine key={f} y={y(v)} x1={PAD.left} x2={width - PAD.right} label={formatShortINR(v)} colors={colors} />
                );
              })}

              {mode === 'daily' ? (
                <>
                  {daily.map((v, i) => {
                    const future = current && i + 1 > daysElapsed;
                    const bw = Math.max(slot * 0.62, 2);
                    const bx = PAD.left + i * slot + (slot - bw) / 2;
                    const h = v > 0 ? Math.max(((v / maxY) * plotH), 3) : 2;
                    return (
                      <Rect
                        key={i}
                        x={bx}
                        y={PAD.top + plotH - h}
                        width={bw}
                        height={h}
                        rx={Math.min(3, bw / 2)}
                        fill={v === 0 || future ? colors.cardAlt : barColor(v)}
                        opacity={i === sel ? 1 : v === 0 ? 1 : 0.7}
                        stroke={i === sel && v > 0 ? colors.text : 'none'}
                        strokeWidth={i === sel ? 1.5 : 0}
                      />
                    );
                  })}
                  {dailyLimit ? (
                    <>
                      <Line x1={PAD.left} x2={width - PAD.right} y1={y(dailyLimit)} y2={y(dailyLimit)} stroke={colors.warning} strokeWidth={1.5} strokeDasharray="5 4" />
                      <SvgText fontFamily={FONT} x={width - PAD.right} y={y(dailyLimit) - 5} fill={colors.warning} fontSize={11} fontWeight="700" textAnchor="end">
                        {`Daily limit ${formatShortINR(dailyLimit)}`}
                      </SvgText>
                    </>
                  ) : null}
                </>
              ) : (
                <>
                  {budget ? (
                    <>
                      {/* even-spending pace line from 0 to the budget at month end */}
                      <Line x1={PAD.left} y1={y(0)} x2={PAD.left + plotW} y2={y(budget)} stroke={colors.textMuted} strokeWidth={1.5} strokeDasharray="5 4" />
                      <Line x1={PAD.left} x2={PAD.left + plotW} y1={y(budget)} y2={y(budget)} stroke={colors.danger} strokeWidth={1} opacity={0.6} />
                      <SvgText fontFamily={FONT} x={PAD.left + 4} y={y(budget) - 5} fill={colors.danger} fontSize={11} fontWeight="700">
                        {`Budget ${formatShortINR(budget)}`}
                      </SvgText>
                    </>
                  ) : null}
                  {daysElapsed > 0 ? (
                    <>
                      <Path d={areaPath} fill={lineColor} opacity={0.15} />
                      <Path d={linePath} stroke={lineColor} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
                      {sel < visibleDays ? (
                        <Circle cx={PAD.left + (sel + 1) * slot} cy={y(cumulative[sel])} r={5} fill={lineColor} stroke={colors.card} strokeWidth={2} />
                      ) : null}
                    </>
                  ) : null}
                </>
              )}

              {/* x labels */}
              {xLabels.map((d) => (
                <SvgText fontFamily={FONT} key={d} x={PAD.left + (d - 0.5) * slot} y={H - 6} fill={colors.textMuted} fontSize={11} textAnchor="middle">
                  {String(d)}
                </SvgText>
              ))}
            </Svg>

            {/* invisible tap areas, one per day */}
            <View style={[StyleSheet.absoluteFill, { left: PAD.left, right: PAD.right, flexDirection: 'row' }]}>
              {daily.map((_, i) => (
                <Pressable key={i} style={{ flex: 1 }} onPress={() => setSelected(i)} onHoverIn={() => setSelected(i)} />
              ))}
            </View>
          </>
        ) : null}
      </View>

      {/* Selected day: date + amount on the left, extra detail on the right */}
      <View style={styles.selected}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.selectedDay}>{dayLabel}</Text>
          <Text style={[styles.selectedValue, mainColor ? { color: mainColor } : null]} numberOfLines={1}>
            {mainText}
          </Text>
        </View>
        {detail ? (
          <View style={styles.detail}>
            <Text style={styles.detailLabel}>{detail.label}</Text>
            <Text style={styles.detailValue}>{detail.value}</Text>
          </View>
        ) : null}
      </View>

      {/* Pace message */}
      {paceDiff !== null && daysElapsed > 0 && current ? (
        <Text style={[styles.pace, { color: paceDiff >= 0 ? colors.primary : colors.warning }]}>
          {paceDiff >= 0
            ? `👍 You're ${formatINR(Math.round(paceDiff))} under your budget pace`
            : `⚠️ You're ${formatINR(Math.round(-paceDiff))} over your budget pace`}
        </Text>
      ) : null}

      {/* Quick stats */}
      <View style={styles.stats}>
        <Stat label="Avg / day" value={formatINR(Math.round(avg))} styles={styles} />
        <Stat
          label="Highest day"
          value={daily[highest] > 0 ? formatINR(daily[highest]) : '—'}
          sub={daily[highest] > 0 ? `${highest + 1} ${SHORT_MONTHS[month.getMonth()]}` : undefined}
          styles={styles}
        />
        <Stat label="No-spend" value={`${noSpendDays}`} sub={`of ${daysElapsed}`} styles={styles} />
      </View>
    </View>
  );
}

function GridLine({ y, x1, x2, label, colors }: { y: number; x1: number; x2: number; label: string; colors: ThemeColors }) {
  return (
    <>
      <Line x1={x1} x2={x2} y1={y} y2={y} stroke={colors.border} strokeWidth={1} />
      <SvgText fontFamily={FONT} x={x1 - 6} y={y + 4} fill={colors.textMuted} fontSize={10} textAnchor="end">
        {label}
      </SvgText>
    </>
  );
}

function Stat({ label, value, sub, styles }: { label: string; value: string; sub?: string; styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      {sub ? <Text style={styles.statSub}>{sub}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    toggle: {
      flexDirection: 'row',
      alignSelf: 'flex-start',
      backgroundColor: colors.bg,
      borderRadius: radius.md,
      padding: 3,
      borderWidth: 1,
      borderColor: colors.border,
    },
    toggleItem: { paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.sm },
    toggleText: { color: colors.textMuted, fontWeight: '700', fontSize: 13 },
    selected: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.cardAlt,
      borderRadius: radius.md,
      paddingHorizontal: space.md,
      paddingVertical: space.sm + 2,
      gap: space.md,
    },
    selectedDay: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
    selectedValue: { color: colors.text, fontSize: 17, fontWeight: '800', marginTop: 2 },
    detail: { alignItems: 'flex-end' },
    detailLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
    detailValue: { color: colors.text, fontSize: 14, fontWeight: '700', marginTop: 2 },
    pace: { fontSize: 13, fontWeight: '700' },
    stats: { flexDirection: 'row', gap: space.sm },
    stat: {
      flex: 1,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: space.sm + 2,
    },
    statLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
    statValue: { color: colors.text, fontSize: 15, fontWeight: '800', marginTop: 2 },
    statSub: { color: colors.textMuted, fontSize: 11, marginTop: 1 },
  });
