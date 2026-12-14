import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useAppState } from '../lib/app-state';
import { useAuth } from '../lib/auth';
import { addMonths, isFutureMonth, monthLabel } from '../lib/format';
import { radius, space, useColors, useThemedStyles, type ThemeColors } from '../lib/theme';

// ‹ December 2026 ›
export function MonthSwitcher() {
  const styles = useThemedStyles(makeStyles);
  const { month, setMonth } = useAppState();
  const canGoNext = !isFutureMonth(addMonths(month, 1));

  return (
    <View style={styles.monthRow}>
      <Pressable onPress={() => setMonth(addMonths(month, -1))} style={styles.arrow} hitSlop={10}>
        <Text style={styles.arrowText}>‹</Text>
      </Pressable>
      <Text style={styles.monthText}>{monthLabel(month)}</Text>
      <Pressable
        onPress={() => canGoNext && setMonth(addMonths(month, 1))}
        style={[styles.arrow, !canGoNext && { opacity: 0.25 }]}
        hitSlop={10}
      >
        <Text style={styles.arrowText}>›</Text>
      </Pressable>
    </View>
  );
}

// Avatar circle with the first letter of a name
export function Avatar({ name, color, size = 28 }: { name: string; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color + '33', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color, fontWeight: '800', fontSize: size * 0.45 }}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

// One small button showing whose budget you're viewing. Tap it to switch.
// Only shows when someone has shared a budget with you.
export function BudgetSwitcher() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { budgetOptions, ownerId, setOwnerId } = useAppState();
  const [open, setOpen] = useState(false);
  if (budgetOptions.length < 2) return null;

  const myName = (session?.user.user_metadata?.full_name as string | undefined) || 'Me';
  const current = budgetOptions.find((o) => o.ownerId === ownerId) ?? budgetOptions[0];
  const tint = current.isMine ? colors.primary : colors.income;

  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={({ pressed }) => [styles.switcher, { borderColor: tint + '88' }, pressed && { opacity: 0.8 }]}>
        <Avatar name={current.isMine ? myName : current.fullName} color={tint} size={26} />
        <Text style={styles.switcherText} numberOfLines={1}>
          {current.isMine ? 'My budget' : `${current.label}'s budget`}
        </Text>
        <Text style={[styles.switcherChevron, { color: tint }]}>▾</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>Switch budget</Text>
            {budgetOptions.map((o) => {
              const selected = o.ownerId === ownerId;
              const c = o.isMine ? colors.primary : colors.income;
              return (
                <Pressable
                  key={o.ownerId}
                  onPress={() => {
                    setOwnerId(o.ownerId);
                    setOpen(false);
                  }}
                  style={({ pressed }) => [styles.option, selected && { backgroundColor: c + '1A', borderColor: c }, pressed && { opacity: 0.8 }]}
                >
                  <Avatar name={o.isMine ? myName : o.fullName} color={c} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.optionTitle}>{o.isMine ? 'My budget' : `${o.fullName}'s budget`}</Text>
                    <Text style={styles.optionSub}>{o.isMine ? 'Your own money' : 'Shared with you'}</Text>
                  </View>
                  {selected ? <Text style={{ color: c, fontSize: 18, fontWeight: '800' }}>✓</Text> : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export function OfflineBanner() {
  const styles = useThemedStyles(makeStyles);
  const { online, pendingCount } = useAppState();
  if (online && pendingCount === 0) return null;

  return (
    <View style={styles.banner}>
      <Text style={styles.bannerText}>
        {online
          ? `⏳ Uploading ${pendingCount} saved expense${pendingCount === 1 ? '' : 's'}…`
          : `📴 You're offline. Showing saved data.${pendingCount ? ` ${pendingCount} expense${pendingCount === 1 ? '' : 's'} will upload when you're back online.` : ''}`}
      </Text>
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  color: chosenColor,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
}) {
  const colors = useColors();
  const color = chosenColor ?? colors.primary;
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: color + '26', borderColor: color }]}
    >
      <Text style={[styles.chipText, selected && { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

export function EmptyState({
  emoji,
  title,
  message,
  style,
}: {
  emoji: string;
  title: string;
  message?: string;
  style?: ViewStyle;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.empty, style]}>
      <Text style={styles.emptyEmoji}>{emoji}</Text>
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyMessage}>{message}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.lg, marginVertical: space.sm },
  arrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowText: { color: colors.text, fontSize: 22, fontWeight: '700', marginTop: -2 },
  monthText: { color: colors.text, fontSize: 17, fontWeight: '700', minWidth: 150, textAlign: 'center' },
  switcher: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.sm,
    paddingLeft: 4,
    paddingRight: space.md,
    height: 36,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: colors.card,
    maxWidth: 260,
  },
  switcherText: { color: colors.text, fontWeight: '700', fontSize: 14, flexShrink: 1 },
  switcherChevron: { fontSize: 12, fontWeight: '800' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: space.lg },
  sheet: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.sm,
  },
  sheetTitle: { color: colors.text, fontSize: 17, fontWeight: '800', marginBottom: space.xs },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  optionSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  banner: {
    backgroundColor: colors.warning + '22',
    borderColor: colors.warning,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space.md,
    marginBottom: space.md,
  },
  bannerText: { color: colors.warning, fontSize: 13, fontWeight: '600' },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  empty: { alignItems: 'center', paddingVertical: space.xl * 1.5, paddingHorizontal: space.lg, gap: space.sm },
  emptyEmoji: { fontSize: 44 },
  emptyTitle: { color: colors.text, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  emptyMessage: { color: colors.textMuted, fontSize: 14, textAlign: 'center', lineHeight: 20 },
});
