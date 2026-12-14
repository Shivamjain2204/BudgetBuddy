import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DonutChart } from '../../components/charts';
import { SpendingTrend } from '../../components/spending-trend';
import { BudgetSwitcher, EmptyState, MonthSwitcher, OfflineBanner } from '../../components/common';
import { Button, Card, Loading, ProgressBar, SectionTitle } from '../../components/ui';
import { showMessage } from '../../lib/alert';
import {
  getAiSummary,
  getCategories,
  getMonthBudget,
  getMonthTransactions,
  type Category,
  type Transaction,
} from '../../lib/api';
import { useAppState } from '../../lib/app-state';
import { useAuth } from '../../lib/auth';
import { centered, useLayout } from '../../lib/layout';
import { daysInMonth, daysLeftInMonth, formatINR, friendlyDate, isCurrentMonth, monthLabel } from '../../lib/format';
import { radius, space, useColors, useThemedStyles, type ThemeColors } from '../../lib/theme';

export default function HomeScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { session } = useAuth();
  const { selfId, ownerId, month, version } = useAppState();
  const { isWide, width } = useLayout();
  const compact = width < 480; // small phones: put the budget switcher under the greeting
  const [budget, setBudget] = useState<number | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [aiText, setAiText] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const load = useCallback(async () => {
    if (!ownerId) return;
    try {
      const [b, c] = await Promise.all([getMonthBudget(ownerId, month), getCategories(ownerId, selfId)]);
      const t = await getMonthTransactions(ownerId, month, c);
      setBudget(b);
      setCategories(c);
      setTransactions(t);
    } catch (e: any) {
      showMessage('Could not load data', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // version: reload when data changes (live updates, offline sync, recurring)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerId, selfId, month, version]);

  // Reload every time this tab comes into view (e.g. after adding an expense)
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Clear old AI tips when switching month or budget
  const key = `${ownerId}-${month.getTime()}`;
  const [aiKey, setAiKey] = useState(key);
  if (aiKey !== key) {
    setAiKey(key);
    setAiText(null);
  }

  const expenses = useMemo(() => transactions.filter((t) => t.kind === 'expense'), [transactions]);
  const spent = useMemo(() => expenses.reduce((sum, t) => sum + t.amount, 0), [expenses]);
  const income = useMemo(
    () => transactions.filter((t) => t.kind === 'income').reduce((sum, t) => sum + t.amount, 0),
    [transactions]
  );

  // Spent per category, highest first
  const byCategory = useMemo(() => {
    const rows = categories.map((c) => ({
      ...c,
      spent: expenses.filter((t) => t.category_id === c.id).reduce((s, t) => s + t.amount, 0),
    }));
    const uncategorized = expenses.filter((t) => !t.category_id).reduce((s, t) => s + t.amount, 0);
    if (uncategorized > 0) {
      rows.push({ id: 'none', name: 'Uncategorized', icon: '❔', color: '#64748B', monthly_limit: null, is_default: false, spent: uncategorized });
    }
    return rows.filter((c) => c.spent > 0 || c.monthly_limit).sort((a, b) => b.spent - a.spent);
  }, [categories, expenses]);

  const limitAlerts = byCategory.filter((c) => c.monthly_limit && c.spent >= c.monthly_limit * 0.8);

  // Amount spent and number of expenses for each day of the month
  const { daily, dailyCounts } = useMemo(() => {
    const amounts = new Array(daysInMonth(month)).fill(0) as number[];
    const counts = new Array(daysInMonth(month)).fill(0) as number[];
    for (const t of expenses) {
      const day = Number(t.spent_on.split('-')[2]);
      amounts[day - 1] += t.amount;
      counts[day - 1] += 1;
    }
    return { daily: amounts, dailyCounts: counts };
  }, [expenses, month]);

  async function handleAiTips() {
    setAiLoading(true);
    try {
      const text = await getAiSummary({
        month: monthLabel(month),
        isCurrentMonth: isCurrentMonth(month),
        daysLeft: isCurrentMonth(month) ? daysLeftInMonth() : 0,
        budget,
        spent,
        income,
        categories: byCategory.map((c) => ({ name: c.name, spent: c.spent, limit: c.monthly_limit })),
      });
      setAiText(text);
    } catch (e: any) {
      showMessage('AI tips not available', e.message);
    } finally {
      setAiLoading(false);
    }
  }

  if (loading) return <Loading />;

  const name = (session?.user.user_metadata?.full_name as string | undefined)?.split(' ')[0] ?? 'there';
  const current = isCurrentMonth(month);
  const remaining = (budget ?? 0) - spent;
  const days = current ? daysLeftInMonth() : 0;
  const perDay = current && remaining > 0 ? remaining / days : 0;
  const usedRatio = budget ? spent / budget : 0;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={[styles.container, isWide && centered(1200)]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <View style={[styles.headerRow, compact && styles.headerCompact]}>
          <Text style={[styles.greeting, !compact && { flex: 1 }]} numberOfLines={1}>
            Hi {name} 👋
          </Text>
          <BudgetSwitcher />
          {isWide ? (
            <Pressable style={styles.addButtonWide} onPress={() => router.push('/add-expense')}>
              <Text style={styles.fabText}>+ Add expense</Text>
            </Pressable>
          ) : null}
        </View>
        <MonthSwitcher />
        <OfflineBanner />

        {isWide ? (
          <View style={styles.columns}>
            <View style={styles.column}>
              {/* ---------- Budget summary ---------- */}
              {budget === null ? (
                <Card style={{ gap: space.md }}>
                  <Text style={styles.cardTitle}>Set a budget for {monthLabel(month)}</Text>
                  <Text style={styles.muted}>
                    Tell us how much you want to spend this month. We'll show how much is left and warn you when you get close.
                  </Text>
                  <Button title="Set budget" onPress={() => router.navigate('/budget')} />
                </Card>
              ) : (
                <Card style={{ gap: space.md }}>
                  <Text style={styles.muted}>{current ? 'Left to spend' : 'Left at month end'}</Text>
                  <Text style={[styles.bigAmount, remaining < 0 && { color: colors.danger }]}>{formatINR(remaining)}</Text>
                  <ProgressBar value={usedRatio} />
                  <View style={styles.row}>
                    <Stat label="Budget" value={formatINR(budget)} />
                    <Stat label="Spent" value={formatINR(spent)} />
                    {current ? <Stat label="Per day" value={formatINR(Math.floor(perDay))} /> : <Stat label="Used" value={`${Math.round(usedRatio * 100)}%`} />}
                  </View>
                  {remaining < 0 ? (
                    <Text style={[styles.hint, { color: colors.danger }]}>{formatINR(-remaining)} over budget this month.</Text>
                  ) : usedRatio >= 0.8 ? (
                    <Text style={[styles.hint, { color: colors.warning }]}>Careful: {Math.round(usedRatio * 100)}% of the budget is used.</Text>
                  ) : current ? (
                    <Text style={styles.hint}>
                      You can spend about {formatINR(Math.floor(perDay))} a day for the next {days} days.
                    </Text>
                  ) : null}
                </Card>
              )}

              {/* ---------- Income & savings ---------- */}
              <View style={styles.twoCol}>
                <Card style={styles.half}>
                  <Text style={styles.muted}>💰 Income</Text>
                  <Text style={[styles.midAmount, { color: colors.income }]}>{formatINR(income)}</Text>
                </Card>
                <Card style={styles.half}>
                  <Text style={styles.muted}>🏦 Savings</Text>
                  <Text style={[styles.midAmount, { color: income - spent >= 0 ? colors.primary : colors.danger }]}>
                    {formatINR(income - spent)}
                  </Text>
                </Card>
              </View>

              {/* ---------- Limit alerts ---------- */}
              {limitAlerts.length > 0 ? (
                <Card style={styles.alertCard}>
                  {limitAlerts.map((c) => {
                    const over = c.spent > (c.monthly_limit ?? 0);
                    return (
                      <Text key={c.id} style={[styles.alertText, { color: over ? colors.danger : colors.warning }]}>
                        {over ? '🚨' : '⚠️'} {c.icon} {c.name}: {formatINR(c.spent)} of {formatINR(c.monthly_limit!)} (
                        {Math.round((c.spent / c.monthly_limit!) * 100)}%)
                      </Text>
                    );
                  })}
                </Card>
              ) : null}

              {/* ---------- AI tips ---------- */}
              <Card style={[styles.aiCard, { marginTop: space.md }]}>
                <View style={styles.row}>
                  <Text style={styles.aiTitle}>✨ AI money tips</Text>
                  {aiLoading ? <ActivityIndicator color={colors.ai} /> : null}
                </View>
                {aiText ? (
                  <Text style={styles.aiText}>{aiText}</Text>
                ) : (
                  <Text style={styles.muted}>Get a quick summary of this month and tips to save more.</Text>
                )}
                <Pressable onPress={handleAiTips} disabled={aiLoading || expenses.length === 0} style={[styles.aiButton, expenses.length === 0 && { opacity: 0.4 }]}>
                  <Text style={styles.aiButtonText}>{aiText ? 'Refresh tips' : 'Get AI tips'}</Text>
                </Pressable>
              </Card>

              {/* ---------- Recent ---------- */}
              <SectionTitle>Recent</SectionTitle>
              {transactions.length === 0 ? (
                <Card>
                  <EmptyState emoji="🧾" title="Nothing here yet" message='Tap "+ Add" to add your first expense or income.' />
                </Card>
              ) : (
                <Card style={{ paddingVertical: space.sm }}>
                  {transactions.slice(0, 5).map((t, i) => (
                    <Pressable
                      key={t.id}
                      onPress={() => !t.pending && router.push({ pathname: '/add-expense', params: { id: t.id } })}
                      style={[styles.txRow, i > 0 && styles.txBorder]}
                    >
                      <Text style={styles.txIcon}>{t.kind === 'income' ? '💰' : t.category?.icon ?? '📦'}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.txTitle}>{t.note || t.category?.name || (t.kind === 'income' ? 'Income' : 'Expense')}</Text>
                        <Text style={styles.txSub}>
                          {friendlyDate(t.spent_on)}
                          {t.pending ? ' · ⏳ waiting to upload' : ''}
                        </Text>
                      </View>
                      <Text style={[styles.txAmount, t.kind === 'income' && { color: colors.income }]}>
                        {t.kind === 'income' ? '+' : '-'}
                        {formatINR(t.amount)}
                      </Text>
                    </Pressable>
                  ))}
                </Card>
              )}
            </View>
            <View style={styles.column}>
              {/* ---------- Charts ---------- */}
              <SectionTitle>Spending by category</SectionTitle>
              {expenses.length === 0 ? (
                <Card>
                  <EmptyState emoji="📊" title="No spending yet" message={`Add an expense and your charts for ${monthLabel(month)} will show up here.`} />
                </Card>
              ) : (
                <>
                  <Card>
                    <DonutChart data={byCategory.filter((c) => c.spent > 0).map((c) => ({ label: c.name, value: c.spent, color: c.color, icon: c.icon }))} />
                  </Card>

                  <Card style={{ gap: space.lg, marginTop: space.md }}>
                    {byCategory.map((c) => (
                      <View key={c.id} style={{ gap: space.xs + 2 }}>
                        <View style={styles.row}>
                          <Text style={styles.catName}>
                            {c.icon} {c.name}
                          </Text>
                          <Text style={styles.catAmount}>
                            {formatINR(c.spent)}
                            {c.monthly_limit ? <Text style={styles.muted}> / {formatINR(c.monthly_limit)}</Text> : null}
                          </Text>
                        </View>
                        <ProgressBar
                          value={c.monthly_limit ? c.spent / c.monthly_limit : spent ? c.spent / spent : 0}
                          color={c.monthly_limit && c.spent > c.monthly_limit ? colors.danger : c.color}
                        />
                      </View>
                    ))}
                  </Card>

                  <SectionTitle>Daily spending</SectionTitle>
                  <Card>
                    <SpendingTrend key={`${ownerId}-${month.getTime()}`} daily={daily} counts={dailyCounts} budget={budget} month={month} />
                  </Card>
                </>
              )}

            </View>
          </View>
        ) : (
          <>
            {/* ---------- Budget summary ---------- */}
            {budget === null ? (
              <Card style={{ gap: space.md }}>
                <Text style={styles.cardTitle}>Set a budget for {monthLabel(month)}</Text>
                <Text style={styles.muted}>
                  Tell us how much you want to spend this month. We'll show how much is left and warn you when you get close.
                </Text>
                <Button title="Set budget" onPress={() => router.navigate('/budget')} />
              </Card>
            ) : (
              <Card style={{ gap: space.md }}>
                <Text style={styles.muted}>{current ? 'Left to spend' : 'Left at month end'}</Text>
                <Text style={[styles.bigAmount, remaining < 0 && { color: colors.danger }]}>{formatINR(remaining)}</Text>
                <ProgressBar value={usedRatio} />
                <View style={styles.row}>
                  <Stat label="Budget" value={formatINR(budget)} />
                  <Stat label="Spent" value={formatINR(spent)} />
                  {current ? <Stat label="Per day" value={formatINR(Math.floor(perDay))} /> : <Stat label="Used" value={`${Math.round(usedRatio * 100)}%`} />}
                </View>
                {remaining < 0 ? (
                  <Text style={[styles.hint, { color: colors.danger }]}>{formatINR(-remaining)} over budget this month.</Text>
                ) : usedRatio >= 0.8 ? (
                  <Text style={[styles.hint, { color: colors.warning }]}>Careful: {Math.round(usedRatio * 100)}% of the budget is used.</Text>
                ) : current ? (
                  <Text style={styles.hint}>
                    You can spend about {formatINR(Math.floor(perDay))} a day for the next {days} days.
                  </Text>
                ) : null}
              </Card>
            )}

            {/* ---------- Income & savings ---------- */}
            <View style={styles.twoCol}>
              <Card style={styles.half}>
                <Text style={styles.muted}>💰 Income</Text>
                <Text style={[styles.midAmount, { color: colors.income }]}>{formatINR(income)}</Text>
              </Card>
              <Card style={styles.half}>
                <Text style={styles.muted}>🏦 Savings</Text>
                <Text style={[styles.midAmount, { color: income - spent >= 0 ? colors.primary : colors.danger }]}>
                  {formatINR(income - spent)}
                </Text>
              </Card>
            </View>

            {/* ---------- Limit alerts ---------- */}
            {limitAlerts.length > 0 ? (
              <Card style={styles.alertCard}>
                {limitAlerts.map((c) => {
                  const over = c.spent > (c.monthly_limit ?? 0);
                  return (
                    <Text key={c.id} style={[styles.alertText, { color: over ? colors.danger : colors.warning }]}>
                      {over ? '🚨' : '⚠️'} {c.icon} {c.name}: {formatINR(c.spent)} of {formatINR(c.monthly_limit!)} (
                      {Math.round((c.spent / c.monthly_limit!) * 100)}%)
                    </Text>
                  );
                })}
              </Card>
            ) : null}

            {/* ---------- AI tips ---------- */}
            <Card style={[styles.aiCard, { marginTop: space.md }]}>
              <View style={styles.row}>
                <Text style={styles.aiTitle}>✨ AI money tips</Text>
                {aiLoading ? <ActivityIndicator color={colors.ai} /> : null}
              </View>
              {aiText ? (
                <Text style={styles.aiText}>{aiText}</Text>
              ) : (
                <Text style={styles.muted}>Get a quick summary of this month and tips to save more.</Text>
              )}
              <Pressable onPress={handleAiTips} disabled={aiLoading || expenses.length === 0} style={[styles.aiButton, expenses.length === 0 && { opacity: 0.4 }]}>
                <Text style={styles.aiButtonText}>{aiText ? 'Refresh tips' : 'Get AI tips'}</Text>
              </Pressable>
            </Card>

            {/* ---------- Charts ---------- */}
            <SectionTitle>Spending by category</SectionTitle>
            {expenses.length === 0 ? (
              <Card>
                <EmptyState emoji="📊" title="No spending yet" message={`Add an expense and your charts for ${monthLabel(month)} will show up here.`} />
              </Card>
            ) : (
              <>
                <Card>
                  <DonutChart data={byCategory.filter((c) => c.spent > 0).map((c) => ({ label: c.name, value: c.spent, color: c.color, icon: c.icon }))} />
                </Card>

                <Card style={{ gap: space.lg, marginTop: space.md }}>
                  {byCategory.map((c) => (
                    <View key={c.id} style={{ gap: space.xs + 2 }}>
                      <View style={styles.row}>
                        <Text style={styles.catName}>
                          {c.icon} {c.name}
                        </Text>
                        <Text style={styles.catAmount}>
                          {formatINR(c.spent)}
                          {c.monthly_limit ? <Text style={styles.muted}> / {formatINR(c.monthly_limit)}</Text> : null}
                        </Text>
                      </View>
                      <ProgressBar
                        value={c.monthly_limit ? c.spent / c.monthly_limit : spent ? c.spent / spent : 0}
                        color={c.monthly_limit && c.spent > c.monthly_limit ? colors.danger : c.color}
                      />
                    </View>
                  ))}
                </Card>

                <SectionTitle>Daily spending</SectionTitle>
                <Card>
                  <SpendingTrend key={`${ownerId}-${month.getTime()}`} daily={daily} counts={dailyCounts} budget={budget} month={month} />
                </Card>
              </>
            )}

            {/* ---------- Recent ---------- */}
            <SectionTitle>Recent</SectionTitle>
            {transactions.length === 0 ? (
              <Card>
                <EmptyState emoji="🧾" title="Nothing here yet" message='Tap "+ Add" to add your first expense or income.' />
              </Card>
            ) : (
              <Card style={{ paddingVertical: space.sm }}>
                {transactions.slice(0, 5).map((t, i) => (
                  <Pressable
                    key={t.id}
                    onPress={() => !t.pending && router.push({ pathname: '/add-expense', params: { id: t.id } })}
                    style={[styles.txRow, i > 0 && styles.txBorder]}
                  >
                    <Text style={styles.txIcon}>{t.kind === 'income' ? '💰' : t.category?.icon ?? '📦'}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.txTitle}>{t.note || t.category?.name || (t.kind === 'income' ? 'Income' : 'Expense')}</Text>
                      <Text style={styles.txSub}>
                        {friendlyDate(t.spent_on)}
                        {t.pending ? ' · ⏳ waiting to upload' : ''}
                      </Text>
                    </View>
                    <Text style={[styles.txAmount, t.kind === 'income' && { color: colors.income }]}>
                      {t.kind === 'income' ? '+' : '-'}
                      {formatINR(t.amount)}
                    </Text>
                  </Pressable>
                ))}
              </Card>
            )}
          </>
        )}
      </ScrollView>

      {!isWide ? (
        <Pressable style={styles.fab} onPress={() => router.push('/add-expense')}>
          <Text style={styles.fabText}>+ Add</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: { padding: space.lg, paddingBottom: 120 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headerCompact: { flexDirection: 'column', alignItems: 'flex-start', gap: space.sm },
  addButtonWide: { backgroundColor: colors.primary, paddingHorizontal: space.xl, height: 46, borderRadius: radius.md, justifyContent: 'center' },
  columns: { flexDirection: 'row', gap: space.xl, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
  greeting: { color: colors.text, fontSize: 24, fontWeight: '800', flexShrink: 1 },
  cardTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 14 },
  bigAmount: { color: colors.text, fontSize: 36, fontWeight: '800' },
  midAmount: { fontSize: 20, fontWeight: '800', marginTop: space.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  twoCol: { flexDirection: 'row', gap: space.md, marginTop: space.md },
  half: { flex: 1, padding: space.md },
  statLabel: { color: colors.textMuted, fontSize: 12 },
  statValue: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 2 },
  hint: { color: colors.textMuted, fontSize: 13 },
  alertCard: { marginTop: space.md, gap: space.sm, borderColor: colors.warning + '88' },
  alertText: { fontSize: 13, fontWeight: '600' },
  aiCard: { gap: space.md, borderColor: colors.ai + '66' },
  aiTitle: { color: colors.ai, fontSize: 16, fontWeight: '800' },
  aiText: { color: colors.text, fontSize: 14, lineHeight: 21 },
  aiButton: {
    borderWidth: 1,
    borderColor: colors.ai,
    borderRadius: radius.md,
    paddingVertical: space.sm + 2,
    alignItems: 'center',
  },
  aiButtonText: { color: colors.ai, fontWeight: '700', fontSize: 14 },
  catName: { color: colors.text, fontSize: 15, fontWeight: '600' },
  catAmount: { color: colors.text, fontSize: 14, fontWeight: '700' },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  txBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  txIcon: { fontSize: 24 },
  txTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  txSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  txAmount: { color: colors.text, fontSize: 15, fontWeight: '700' },
  fab: {
    position: 'absolute',
    right: space.lg,
    bottom: space.lg,
    backgroundColor: colors.primary,
    paddingHorizontal: space.xl,
    height: 54,
    borderRadius: radius.lg,
    justifyContent: 'center',
    elevation: 6,
  },
  fabText: { color: colors.primaryText, fontSize: 16, fontWeight: '800' },
});
