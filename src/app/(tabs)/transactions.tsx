import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { BudgetSwitcher, Chip, EmptyState, MonthSwitcher, OfflineBanner } from '../../components/common';
import { Loading } from '../../components/ui';
import { confirmAction, showMessage } from '../../lib/alert';
import { deleteTransaction, getCategories, getMonthBudget, getMonthTransactions, type Category, type Transaction } from '../../lib/api';
import { useAppState } from '../../lib/app-state';
import { exportCSV, exportPDF } from '../../lib/export';
import { formatINR, friendlyDate } from '../../lib/format';
import { centered, useLayout } from '../../lib/layout';
import { radius, space, useColors, useThemedStyles, type ThemeColors } from '../../lib/theme';

type Filter = 'all' | 'expense' | 'income' | string; // string = category id

export default function TransactionsScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isWide } = useLayout();
  const { selfId, ownerId, month, version, refreshPendingCount, nameFor } = useAppState();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);

  const load = useCallback(async () => {
    if (!ownerId) return;
    try {
      const c = await getCategories(ownerId, selfId);
      setCategories(c);
      setTransactions(await getMonthTransactions(ownerId, month, c));
    } catch (e: any) {
      showMessage('Could not load transactions', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerId, selfId, month, version]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Apply search + filter
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (filter === 'expense' && t.kind !== 'expense') return false;
      if (filter === 'income' && t.kind !== 'income') return false;
      if (filter !== 'all' && filter !== 'expense' && filter !== 'income' && t.category_id !== filter) return false;
      if (!q) return true;
      return (
        (t.note ?? '').toLowerCase().includes(q) ||
        (t.category?.name ?? '').toLowerCase().includes(q) ||
        String(t.amount).includes(q)
      );
    });
  }, [transactions, search, filter]);

  // Group by date: [{ title: 'Today', total, data: [...] }, ...]
  const sections = useMemo(() => {
    const groups = new Map<string, Transaction[]>();
    for (const t of visible) {
      groups.set(t.spent_on, [...(groups.get(t.spent_on) ?? []), t]);
    }
    return [...groups.entries()].map(([date, data]) => ({
      title: friendlyDate(date),
      total: data.reduce((s, t) => s + (t.kind === 'income' ? t.amount : -t.amount), 0),
      data,
    }));
  }, [visible]);

  const spent = visible.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0);
  const income = visible.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0);

  function confirmDelete(t: Transaction) {
    confirmAction('Delete this entry?', `${t.note || t.category?.name || 'Entry'} — ${formatINR(t.amount)}`, 'Delete', async () => {
      try {
        await deleteTransaction(t.id);
        setTransactions((prev) => prev.filter((x) => x.id !== t.id));
        if (t.pending) refreshPendingCount();
      } catch (e: any) {
        showMessage('Could not delete', e.message);
      }
    });
  }

  async function handleExport(type: 'csv' | 'pdf') {
    if (transactions.length === 0) {
      showMessage('Nothing to export', 'There are no entries for this month yet.');
      return;
    }
    setExporting(type);
    try {
      const budget = await getMonthBudget(ownerId, month).catch(() => null);
      if (type === 'csv') await exportCSV(transactions, month);
      else await exportPDF(transactions, month, budget);
    } catch (e: any) {
      showMessage('Export failed', e.message);
    } finally {
      setExporting(null);
    }
  }

  if (loading) return <Loading />;

  const filterChips: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'expense', label: '💸 Expenses' },
    { id: 'income', label: '💰 Income' },
    ...categories.map((c) => ({ id: c.id, label: `${c.icon} ${c.name}` })),
  ];

  return (
    <SectionList
      sections={sections}
      keyExtractor={(t) => t.id}
      contentContainerStyle={[styles.container, isWide && centered(900)]}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load();
      }}
      keyboardShouldPersistTaps="handled"
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <View style={{ gap: space.sm }}>
          <BudgetSwitcher />
          <MonthSwitcher />
          <OfflineBanner />

          <View style={styles.summary}>
            <View>
              <Text style={styles.muted}>Spent</Text>
              <Text style={styles.total}>{formatINR(spent)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.muted}>Income</Text>
              <Text style={[styles.total, { color: colors.income }]}>{formatINR(income)}</Text>
            </View>
          </View>

          <View style={styles.exportRow}>
            <ExportButton label="📄 Export Excel (CSV)" loading={exporting === 'csv'} onPress={() => handleExport('csv')} />
            <ExportButton label="🧾 Export PDF" loading={exporting === 'pdf'} onPress={() => handleExport('pdf')} />
          </View>

          <TextInput
            style={styles.search}
            placeholder="🔍  Search by note, category or amount"
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
            {filterChips.map((f) => (
              <Chip key={f.id} label={f.label} selected={filter === f.id} onPress={() => setFilter(f.id)} />
            ))}
          </ScrollView>
          <Text style={styles.hint}>Tap an entry to edit it · long-press to delete</Text>
        </View>
      }
      ListEmptyComponent={
        transactions.length === 0 ? (
          <EmptyState emoji="🧾" title="No entries this month" message="Add an expense or income from the Home tab." />
        ) : (
          <EmptyState emoji="🔍" title="No matches" message="Try a different search or filter." />
        )
      }
      renderSectionHeader={({ section }) => (
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          <Text style={styles.sectionTotal}>{formatINR(section.total)}</Text>
        </View>
      )}
      renderItem={({ item }) => (
        <Pressable
          onPress={() => {
            if (item.pending) {
              showMessage('Waiting to upload', 'This entry was added offline. You can edit it once it has uploaded.');
              return;
            }
            router.push({ pathname: '/add-expense', params: { id: item.id } });
          }}
          onLongPress={() => confirmDelete(item)}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
        >
          <View style={[styles.iconWrap, { backgroundColor: (item.kind === 'income' ? colors.income : item.category?.color ?? '#94A3B8') + '33' }]}>
            <Text style={{ fontSize: 20 }}>{item.kind === 'income' ? '💰' : item.category?.icon ?? '📦'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{item.note || item.category?.name || (item.kind === 'income' ? 'Income' : 'Expense')}</Text>
            <Text style={styles.sub}>
              {item.kind === 'income' ? 'Income' : item.category?.name ?? 'Uncategorized'}
              {item.pending ? ' · ⏳ waiting to upload' : ''}
              {item.added_by && item.added_by !== selfId ? ` · added by ${nameFor(item.added_by)}` : ''}
            </Text>
          </View>
          <Text style={[styles.amount, item.kind === 'income' && { color: colors.income }]}>
            {item.kind === 'income' ? '+' : '-'}
            {formatINR(item.amount)}
          </Text>
        </Pressable>
      )}
    />
  );
}

function ExportButton({ label, loading, onPress }: { label: string; loading: boolean; onPress: () => void }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable onPress={onPress} disabled={loading} style={styles.exportBtn}>
      {loading ? <ActivityIndicator color={colors.text} size="small" /> : <Text style={styles.exportText}>{label}</Text>}
    </Pressable>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: { padding: space.lg, paddingBottom: 40 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xs },
  total: { color: colors.text, fontSize: 24, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 13 },
  hint: { color: colors.textMuted, fontSize: 12 },
  exportRow: { flexDirection: 'row', gap: space.sm },
  exportBtn: {
    flex: 1,
    height: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  search: {
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    height: 46,
    color: colors.text,
    fontSize: 15,
  },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.lg, marginBottom: space.sm },
  sectionTitle: { color: colors.textMuted, fontWeight: '700', fontSize: 13, textTransform: 'uppercase' },
  sectionTotal: { color: colors.textMuted, fontWeight: '700', fontSize: 13 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.card,
    padding: space.md,
    borderRadius: 14,
    marginBottom: space.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconWrap: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 15, fontWeight: '600' },
  sub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  amount: { color: colors.text, fontSize: 15, fontWeight: '700' },
});
