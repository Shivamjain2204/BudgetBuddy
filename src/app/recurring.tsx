import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Chip, EmptyState } from '../components/common';
import { Button, Card, Input, Loading, SectionTitle } from '../components/ui';
import { confirmAction, showMessage } from '../lib/alert';
import {
  addRecurring,
  applyRecurring,
  deleteRecurring,
  getCategories,
  getRecurring,
  setRecurringActive,
  type Category,
  type RecurringPayment,
} from '../lib/api';
import { useAppState } from '../lib/app-state';
import { formatINR } from '../lib/format';
import { centered, useLayout } from '../lib/layout';
import { space, useColors, useThemedStyles, type ThemeColors } from '../lib/theme';

const SUGGESTIONS = [
  { note: 'Rent', category: 'Rent & Housing' },
  { note: 'Netflix', category: 'Entertainment' },
  { note: 'Gym', category: 'Health' },
  { note: 'Phone bill', category: 'Bills & Utilities' },
  { note: 'Internet', category: 'Bills & Utilities' },
];

function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export default function RecurringScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isWide } = useLayout();
  const { selfId, ownerId, bump } = useAppState();
  const [items, setItems] = useState<RecurringPayment[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [note, setNote] = useState('');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState('1');
  const [categoryId, setCategoryId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, c] = await Promise.all([getRecurring(ownerId), getCategories(ownerId, selfId)]);
      setItems(r);
      setCategories(c);
    } catch (e: any) {
      showMessage('Could not load', e.message);
    } finally {
      setLoading(false);
    }
  }, [ownerId, selfId]);

  useEffect(() => {
    load();
  }, [load]);

  function applySuggestion(s: (typeof SUGGESTIONS)[number]) {
    setNote(s.note);
    const c = categories.find((x) => x.name === s.category);
    if (c) setCategoryId(c.id);
  }

  async function handleAdd() {
    const value = Number(amount);
    const d = Number(day);
    if (!note.trim()) return showMessage('Missing name', 'What is this payment? e.g. Rent');
    if (!value || value <= 0) return showMessage('Enter amount', 'How much is it each month?');
    if (!Number.isInteger(d) || d < 1 || d > 28) return showMessage('Pick a day', 'Choose a day from 1 to 28.');

    setSaving(true);
    try {
      await addRecurring(ownerId, { amount: value, note, dayOfMonth: d, categoryId });
      // If the day has already passed this month, add it now
      const added = await applyRecurring(ownerId);
      if (added > 0) bump();
      setNote('');
      setAmount('');
      setDay('1');
      setCategoryId(null);
      await load();
      showMessage('Added', added > 0 ? "It's due this month, so it's been added to this month too." : `It will be added on the ${ordinal(d)} of every month.`);
    } catch (e: any) {
      showMessage('Could not add', e.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggle(item: RecurringPayment) {
    try {
      await setRecurringActive(item.id, !item.active);
      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, active: !x.active } : x)));
    } catch (e: any) {
      showMessage('Could not update', e.message);
    }
  }

  function remove(item: RecurringPayment) {
    confirmAction('Delete recurring payment?', `"${item.note}" will stop being added. Past expenses stay.`, 'Delete', async () => {
      try {
        await deleteRecurring(item.id);
        setItems((prev) => prev.filter((x) => x.id !== item.id));
      } catch (e: any) {
        showMessage('Could not delete', e.message);
      }
    });
  }

  if (loading) return <Loading />;

  const monthlyTotal = items.filter((i) => i.active).reduce((s, i) => s + i.amount, 0);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={[styles.container, isWide && centered(720)]} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>
          These are added to your expenses automatically every month on their day. Turn one off to pause it.
        </Text>

        {items.length === 0 ? (
          <Card>
            <EmptyState emoji="🔁" title="No recurring payments yet" message="Add things you pay every month, like rent or Netflix." />
          </Card>
        ) : (
          <Card style={{ paddingVertical: space.xs }}>
            {items.map((item, i) => (
              <Pressable key={item.id} onLongPress={() => remove(item)} style={[styles.row, i > 0 && styles.border]}>
                <Text style={{ fontSize: 22 }}>{item.category?.icon ?? '🔁'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.title, !item.active && { color: colors.textMuted }]}>{item.note}</Text>
                  <Text style={styles.sub}>
                    {formatINR(item.amount)} · every {ordinal(item.day_of_month)}
                  </Text>
                </View>
                <Switch
                  value={item.active}
                  onValueChange={() => toggle(item)}
                  trackColor={{ true: colors.primary, false: colors.cardAlt }}
                  thumbColor={colors.text}
                />
              </Pressable>
            ))}
            <Text style={styles.total}>
              Total every month: <Text style={{ color: colors.text }}>{formatINR(monthlyTotal)}</Text> · long-press to delete
            </Text>
          </Card>
        )}

        <SectionTitle>Add a recurring payment</SectionTitle>
        <Card style={{ gap: space.md }}>
          <View style={styles.wrap}>
            {SUGGESTIONS.map((s) => (
              <Chip key={s.note} label={s.note} selected={note === s.note} onPress={() => applySuggestion(s)} />
            ))}
          </View>
          <Input label="Name" placeholder="e.g. Rent" value={note} onChangeText={setNote} />
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 2 }}>
              <Input label="Amount (₹)" placeholder="e.g. 12000" keyboardType="numeric" value={amount} onChangeText={(t) => setAmount(t.replace(/[^0-9.]/g, ''))} />
            </View>
            <View style={{ flex: 1 }}>
              <Input label="Day (1-28)" placeholder="1" keyboardType="numeric" value={day} onChangeText={(t) => setDay(t.replace(/[^0-9]/g, '').slice(0, 2))} />
            </View>
          </View>
          <Text style={styles.label}>Category</Text>
          <View style={styles.wrap}>
            {categories.map((c) => (
              <Chip key={c.id} label={`${c.icon} ${c.name}`} selected={categoryId === c.id} color={c.color} onPress={() => setCategoryId(c.id)} />
            ))}
          </View>
          <Button title="Add recurring payment" onPress={handleAdd} loading={saving} />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: { padding: space.lg, paddingBottom: 60 },
  intro: { color: colors.textMuted, fontSize: 14, marginBottom: space.md, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  sub: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  total: { color: colors.textMuted, fontSize: 12, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
