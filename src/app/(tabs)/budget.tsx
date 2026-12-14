import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BudgetSwitcher, MonthSwitcher, OfflineBanner } from '../../components/common';
import { Button, Card, Input, Loading, SectionTitle } from '../../components/ui';
import { confirmAction, showMessage } from '../../lib/alert';
import {
  addCategory,
  deleteCategory,
  getCategories,
  getMonthBudget,
  saveMonthBudget,
  updateCategoryLimit,
  type Category,
} from '../../lib/api';
import { useAppState } from '../../lib/app-state';
import { centered, useLayout } from '../../lib/layout';
import { addMonths, formatINR, monthLabel } from '../../lib/format';
import { radius, space, useColors, useThemedStyles, type ThemeColors } from '../../lib/theme';

const QUICK_AMOUNTS = [10000, 20000, 30000, 50000];


export default function BudgetScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { selfId, ownerId, month, version } = useAppState();
  const { isWide } = useLayout();
  const [budgetText, setBudgetText] = useState('');
  const [savedBudget, setSavedBudget] = useState<number | null>(null);
  const [lastMonthBudget, setLastMonthBudget] = useState<number | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [limits, setLimits] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const isMine = ownerId === selfId;

  const load = useCallback(async () => {
    if (!ownerId) return;
    try {
      const [b, prev, c] = await Promise.all([
        getMonthBudget(ownerId, month),
        getMonthBudget(ownerId, addMonths(month, -1)).catch(() => null),
        getCategories(ownerId, selfId),
      ]);
      setSavedBudget(b);
      setLastMonthBudget(prev);
      setBudgetText(b ? String(b) : '');
      setCategories(c);
      setLimits(Object.fromEntries(c.map((x) => [x.id, x.monthly_limit ? String(x.monthly_limit) : ''])));
    } catch (e: any) {
      showMessage('Could not load', e.message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerId, selfId, month, version]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function handleSaveBudget() {
    const amount = Number(budgetText);
    if (!amount || amount <= 0) {
      showMessage('Invalid amount', 'Please enter a budget greater than 0.');
      return;
    }
    setSaving(true);
    try {
      await saveMonthBudget(ownerId, amount, month);
      setSavedBudget(amount);
      showMessage('Saved', `The budget for ${monthLabel(month)} is ${formatINR(amount)}.`);
    } catch (e: any) {
      showMessage('Could not save', e.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleLimitBlur(c: Category) {
    const text = limits[c.id]?.trim() ?? '';
    const value = text === '' ? null : Number(text);
    if (value !== null && (isNaN(value) || value < 0)) return;
    if (value === c.monthly_limit) return; // nothing changed
    try {
      await updateCategoryLimit(c.id, value);
      setCategories((prev) => prev.map((x) => (x.id === c.id ? { ...x, monthly_limit: value } : x)));
    } catch (e: any) {
      showMessage('Could not save limit', e.message);
    }
  }

  async function handleAddCategory() {
    if (!newName.trim()) {
      showMessage('Missing name', 'Give your category a name.');
      return;
    }
    try {
      await addCategory(ownerId, newName, newIcon);
      setNewName('');
      setNewIcon('');
      load();
    } catch (e: any) {
      showMessage('Could not add category', e.message);
    }
  }

  function confirmDeleteCategory(c: Category) {
    confirmAction('Delete category?', `"${c.name}" will be removed. Its old expenses will show as Uncategorized.`, 'Delete', async () => {
      try {
        await deleteCategory(c.id);
        setCategories((prev) => prev.filter((x) => x.id !== c.id));
      } catch (e: any) {
        showMessage('Could not delete', e.message);
      }
    });
  }

  if (loading) return <Loading />;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[styles.container, isWide && centered(1100)]} keyboardShouldPersistTaps="handled">
        <BudgetSwitcher />
        <MonthSwitcher />
        <OfflineBanner />

        <View style={isWide ? styles.columns : undefined}>
          <View style={isWide ? styles.column : undefined}>
            {/* Monthly budget */}
            <Card style={{ gap: space.md }}>
              <Text style={styles.cardTitle}>Budget for {monthLabel(month)}</Text>
              {savedBudget ? <Text style={styles.muted}>Current: {formatINR(savedBudget)}</Text> : null}
              <Input
                placeholder="e.g. 25000"
                keyboardType="numeric"
                value={budgetText}
                onChangeText={(t) => setBudgetText(t.replace(/[^0-9.]/g, ''))}
              />
              <View style={styles.chips}>
                {QUICK_AMOUNTS.map((a) => (
                  <Text key={a} style={styles.chip} onPress={() => setBudgetText(String(a))}>
                    {formatINR(a)}
                  </Text>
                ))}
                {lastMonthBudget && !savedBudget ? (
                  <Text style={[styles.chip, { color: colors.primary }]} onPress={() => setBudgetText(String(lastMonthBudget))}>
                    Same as last month ({formatINR(lastMonthBudget)})
                  </Text>
                ) : null}
              </View>
              <Button title="Save budget" onPress={handleSaveBudget} loading={saving} />
            </Card>

            {/* Quick links */}
            <SectionTitle>Tools</SectionTitle>
            <Card style={{ paddingVertical: space.xs }}>
              <LinkRow emoji="🔁" title="Recurring payments" subtitle="Rent, Netflix, gym… added every month automatically" onPress={() => router.push('/recurring')} />
              {isMine ? (
                <LinkRow emoji="👥" title="Share budget" subtitle="Manage one budget together with a partner or roommate" onPress={() => router.push('/share')} border />
              ) : null}
            </Card>
          </View>
          <View style={isWide ? styles.column : undefined}>
            {/* Category limits */}
            <SectionTitle>Category limits (optional)</SectionTitle>
            <Text style={[styles.muted, { marginBottom: space.md }]}>
              Set a monthly limit for any category. You'll get a warning at 80% and when you go over. Long-press a custom category to delete it.
            </Text>
            <Card style={{ paddingVertical: space.sm }}>
              {categories.map((c, i) => (
                <View key={c.id} style={[styles.catRow, i > 0 && styles.catBorder]}>
                  <Text style={styles.catName} onLongPress={c.is_default ? undefined : () => confirmDeleteCategory(c)}>
                    {c.icon} {c.name}
                  </Text>
                  <TextInput
                    style={styles.limitInput}
                    placeholder="No limit"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                    value={limits[c.id] ?? ''}
                    onChangeText={(t) => setLimits((prev) => ({ ...prev, [c.id]: t.replace(/[^0-9.]/g, '') }))}
                    onBlur={() => handleLimitBlur(c)}
                  />
                </View>
              ))}
            </Card>

            {/* Add category */}
            <SectionTitle>Add your own category</SectionTitle>
            <Card style={{ gap: space.md }}>
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <View style={{ width: 70 }}>
                  <Input placeholder="🙂" value={newIcon} onChangeText={setNewIcon} maxLength={4} style={{ textAlign: 'center' }} />
                </View>
                <View style={{ flex: 1 }}>
                  <Input placeholder="e.g. Gym, Pets, Travel" value={newName} onChangeText={setNewName} />
                </View>
              </View>
              <Button title="Add category" variant="outline" onPress={handleAddCategory} />
            </Card>

          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function LinkRow({ emoji, title, subtitle, onPress, border }: { emoji: string; title: string; subtitle: string; onPress: () => void; border?: boolean }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.linkRow, border && styles.catBorder, pressed && { opacity: 0.7 }]}>
      <Text style={{ fontSize: 22 }}>{emoji}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.linkTitle}>{title}</Text>
        <Text style={styles.muted}>{subtitle}</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: { padding: space.lg, paddingBottom: 60 },
  columns: { flexDirection: 'row', gap: space.xl, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
  cardTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    color: colors.text,
    backgroundColor: colors.cardAlt,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.sm,
    overflow: 'hidden',
    fontWeight: '600',
  },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  linkTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  chevron: { color: colors.textMuted, fontSize: 24 },
  catRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.sm },
  catBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  catName: { color: colors.text, fontSize: 15, flex: 1 },
  limitInput: {
    width: 110,
    height: 40,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: space.sm,
    color: colors.text,
    textAlign: 'right',
  },
});
