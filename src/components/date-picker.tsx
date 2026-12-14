import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { toISODate } from '../lib/format';
import { radius, space, useColors, useThemedStyles, type ThemeColors } from '../lib/theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parseISO(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// "2026-12-12" -> "Sat, 12 Dec 2026"
export function longDate(iso: string) {
  const d = parseISO(iso);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}

/**
 * A date field that opens a calendar pop-up.
 * value / onChange use "YYYY-MM-DD". Future dates can be blocked with maxDate.
 */
export function DateField({
  value,
  onChange,
  maxDate,
  accent,
}: {
  value: string;
  onChange: (iso: string) => void;
  maxDate?: string;
  accent?: string;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const color = accent ?? colors.primary;
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={({ pressed }) => [styles.field, pressed && { opacity: 0.8 }]}>
        <Text style={styles.fieldIcon}>📅</Text>
        <Text style={styles.fieldText}>{longDate(value)}</Text>
        <Text style={[styles.change, { color }]}>Change</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          {/* Stop taps inside the card from closing the pop-up */}
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Calendar
              value={value}
              maxDate={maxDate}
              accent={color}
              onPick={(iso) => {
                onChange(iso);
                setOpen(false);
              }}
            />
            <View style={styles.footer}>
              <Text
                style={[styles.footerBtn, { color }]}
                onPress={() => {
                  onChange(toISODate(new Date()));
                  setOpen(false);
                }}
              >
                Today
              </Text>
              <Text style={styles.footerBtn} onPress={() => setOpen(false)}>
                Cancel
              </Text>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function Calendar({
  value,
  maxDate,
  accent,
  onPick,
}: {
  value: string;
  maxDate?: string;
  accent: string;
  onPick: (iso: string) => void;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const selected = parseISO(value);
  const [view, setView] = useState(new Date(selected.getFullYear(), selected.getMonth(), 1));
  const today = toISODate(new Date());

  // 6 rows x 7 days; empty cells before the 1st
  const cells = useMemo(() => {
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    const list: (string | null)[] = Array(first.getDay()).fill(null);
    for (let d = 1; d <= days; d++) list.push(toISODate(new Date(view.getFullYear(), view.getMonth(), d)));
    while (list.length % 7) list.push(null);
    return list;
  }, [view]);

  const nextMonth = new Date(view.getFullYear(), view.getMonth() + 1, 1);
  const canGoNext = !maxDate || toISODate(nextMonth) <= maxDate;

  return (
    <View>
      <View style={styles.header}>
        <Pressable style={styles.nav} onPress={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))} hitSlop={8}>
          <Text style={styles.navText}>‹</Text>
        </Pressable>
        <Text style={styles.title}>
          {MONTHS[view.getMonth()]} {view.getFullYear()}
        </Text>
        <Pressable
          style={[styles.nav, !canGoNext && { opacity: 0.3 }]}
          onPress={() => canGoNext && setView(nextMonth)}
          hitSlop={8}
        >
          <Text style={styles.navText}>›</Text>
        </Pressable>
      </View>

      <View style={styles.row}>
        {WEEKDAYS.map((w) => (
          <Text key={w} style={styles.weekday}>
            {w.slice(0, 2)}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((iso, i) => {
          if (!iso) return <View key={`e${i}`} style={styles.cell} />;
          const disabled = !!maxDate && iso > maxDate;
          const isSelected = iso === value;
          const isToday = iso === today;
          return (
            <Pressable key={iso} style={styles.cell} disabled={disabled} onPress={() => onPick(iso)}>
              <View
                style={[
                  styles.day,
                  isToday && !isSelected && { borderWidth: 1, borderColor: accent },
                  isSelected && { backgroundColor: accent },
                ]}
              >
                <Text
                  style={[
                    styles.dayText,
                    disabled && { color: colors.border },
                    isSelected && { color: colors.primaryText, fontWeight: '800' },
                  ]}
                >
                  {Number(iso.slice(8))}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      backgroundColor: colors.inputBg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: space.md,
      height: 50,
    },
    fieldIcon: { fontSize: 18 },
    fieldText: { color: colors.text, fontSize: 16, flex: 1 },
    change: { fontWeight: '700', fontSize: 14 },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: space.lg },
    sheet: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: space.lg,
    },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md },
    nav: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.cardAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    navText: { color: colors.text, fontSize: 20, fontWeight: '700', marginTop: -2 },
    title: { color: colors.text, fontSize: 16, fontWeight: '800' },
    row: { flexDirection: 'row' },
    weekday: { flex: 1, textAlign: 'center', color: colors.textMuted, fontSize: 12, fontWeight: '700', marginBottom: space.xs },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
    day: { width: '84%', height: '84%', borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
    dayText: { color: colors.text, fontSize: 14, fontWeight: '600' },
    footer: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: space.md,
      paddingTop: space.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    footerBtn: { color: colors.textMuted, fontWeight: '700', fontSize: 15, paddingHorizontal: space.sm },
  });
