import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Chip } from '../components/common';
import { DateField } from '../components/date-picker';
import { Button, Input, Loading } from '../components/ui';
import { confirmAction, showMessage } from '../lib/alert';
import {
  addTransaction,
  checkLimitWarnings,
  deleteTransaction,
  getCategories,
  getTransaction,
  scanReceipt,
  updateTransaction,
  type Category,
  type TransactionKind,
} from '../lib/api';
import { useAppState } from '../lib/app-state';
import { isValidISODate, toISODate } from '../lib/format';
import { centered, useLayout } from '../lib/layout';
import { radius, space, useColors, useThemedStyles, type ThemeColors } from '../lib/theme';

const INCOME_SOURCES = ['Salary', 'Freelance', 'Business', 'Gift', 'Refund', 'Other'];

function daysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toISODate(d);
}

export default function AddExpenseScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isWide } = useLayout();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEdit = !!id;
  const navigation = useNavigation();
  const { selfId, ownerId, refreshPendingCount, bump } = useAppState();

  const [categories, setCategories] = useState<Category[]>([]);
  const [kind, setKind] = useState<TransactionKind>('expense');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState(daysAgo(0));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [txOwner, setTxOwner] = useState(ownerId);

  useEffect(() => {
    navigation.setOptions({ title: isEdit ? 'Edit entry' : 'Add entry' });
  }, [isEdit, navigation]);

  useEffect(() => {
    (async () => {
      try {
        const cats = await getCategories(ownerId, selfId);
        setCategories(cats);
        if (id) {
          const t = await getTransaction(id);
          if (!t) {
            showMessage('Not found', 'This entry no longer exists.');
            router.back();
            return;
          }
          setKind(t.kind);
          setAmount(String(t.amount));
          setCategoryId(t.category_id);
          setNote(t.note ?? '');
          setDate(t.spent_on);
        }
      } catch (e: any) {
        showMessage('Could not load', e.message);
      } finally {
        setLoading(false);
      }
    })();
    setTxOwner(ownerId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // ---------- AI bill scan ----------
  async function handleScan(fromCamera: boolean) {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          showMessage('Camera permission needed', 'Allow camera access to scan bills.');
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
      const result = fromCamera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets?.[0]) return;

      setScanning(true);
      // Make the photo smaller so it uploads fast
      const context = ImageManipulator.manipulate(result.assets[0].uri);
      context.resize({ width: 1200 });
      const image = await context.renderAsync();
      const small = await image.saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
      if (!small.base64) throw new Error('Could not read the image.');

      const scan = await scanReceipt(small.base64, categories.map((c) => c.name));
      if (!scan.amount) {
        showMessage('No bill found', 'Try a clearer photo of the bill.');
        return;
      }
      setKind('expense');
      setAmount(String(scan.amount));
      const match = categories.find((c) => c.name.toLowerCase() === String(scan.category).toLowerCase());
      if (match) setCategoryId(match.id);
      if (scan.note) setNote(scan.note);
      if (scan.date && isValidISODate(scan.date) && scan.date <= toISODate(new Date())) setDate(scan.date);
      showMessage('Bill scanned ✨', 'Check the details below, then tap Save.');
    } catch (e: any) {
      showMessage('Scan failed', e.message);
    } finally {
      setScanning(false);
    }
  }

  async function handleSave() {
    const value = Number(amount);
    if (!value || value <= 0) {
      showMessage('Enter amount', 'Please enter the amount.');
      return;
    }
    if (kind === 'expense' && !categoryId) {
      showMessage('Pick a category', 'Choose what this expense was for.');
      return;
    }
    if (!isValidISODate(date)) {
      showMessage('Invalid date', 'Please pick a date.');
      return;
    }

    const input = {
      amount: value,
      categoryId: kind === 'expense' ? categoryId : null,
      note,
      spentOn: date,
      kind,
    };

    setSaving(true);
    try {
      if (isEdit) {
        await updateTransaction(id!, input);
        bump();
        router.back();
        return;
      }

      const status = await addTransaction({ ...input, ownerId: txOwner });
      if (status === 'queued') {
        await refreshPendingCount();
        showMessage('Saved offline 📴', "No internet right now. We'll upload it when you're back online.");
        router.back();
        return;
      }

      bump();
      // Limit alerts
      if (kind === 'expense') {
        const warnings = await checkLimitWarnings(txOwner, selfId, categoryId, date, value).catch(() => []);
        if (warnings.length) showMessage('Heads up', warnings.join('\n'));
      }
      router.back();
    } catch (e: any) {
      showMessage('Could not save', e.message);
      setSaving(false);
    }
  }

  function handleDelete() {
    confirmAction('Delete this entry?', 'This cannot be undone.', 'Delete', async () => {
      try {
        await deleteTransaction(id!);
        bump();
        router.back();
      } catch (e: any) {
        showMessage('Could not delete', e.message);
      }
    });
  }

  if (loading) return <Loading />;

  const dateOptions = [
    { label: 'Today', value: daysAgo(0) },
    { label: 'Yesterday', value: daysAgo(1) },
    { label: '2 days ago', value: daysAgo(2) },
  ];
  const accent = kind === 'income' ? colors.income : colors.primary;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={[styles.container, isWide && centered(640)]} keyboardShouldPersistTaps="handled">
        {/* Expense / Income switch */}
        <View style={styles.toggle}>
          {(['expense', 'income'] as const).map((k) => (
            <Pressable
              key={k}
              onPress={() => setKind(k)}
              style={[styles.toggleItem, kind === k && { backgroundColor: k === 'income' ? colors.income : colors.primary }]}
            >
              <Text style={[styles.toggleText, kind === k && { color: colors.primaryText }]}>
                {k === 'expense' ? '💸 Expense' : '💰 Income'}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* AI bill scan */}
        {kind === 'expense' && !isEdit ? (
          <View style={styles.scanRow}>
            {Platform.OS !== 'web' ? (
              <Pressable style={styles.scanBtn} onPress={() => handleScan(true)} disabled={scanning}>
                <Text style={styles.scanText}>📷 Scan bill</Text>
              </Pressable>
            ) : null}
            <Pressable style={styles.scanBtn} onPress={() => handleScan(false)} disabled={scanning}>
              <Text style={styles.scanText}>🖼️ Bill from gallery</Text>
            </Pressable>
          </View>
        ) : null}
        {scanning ? (
          <View style={styles.scanning}>
            <ActivityIndicator color={colors.ai} />
            <Text style={{ color: colors.ai }}>Reading your bill with AI…</Text>
          </View>
        ) : null}

        {/* Amount */}
        <View style={styles.amountWrap}>
          <Text style={[styles.rupee, { color: accent }]}>₹</Text>
          <TextInput
            style={styles.amountInput}
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            keyboardType="numeric"
            autoFocus={!isEdit}
            value={amount}
            onChangeText={(t) => setAmount(t.replace(/[^0-9.]/g, ''))}
          />
        </View>

        {kind === 'expense' ? (
          <>
            <Text style={styles.label}>Category</Text>
            <View style={styles.grid}>
              {categories.map((c) => {
                const selected = c.id === categoryId;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setCategoryId(c.id)}
                    style={[styles.catChip, selected && { borderColor: c.color, backgroundColor: c.color + '26' }]}
                  >
                    <Text style={{ fontSize: 22 }}>{c.icon}</Text>
                    <Text style={[styles.catText, selected && { color: colors.text }]} numberOfLines={1}>
                      {c.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : (
          <>
            <Text style={styles.label}>Source</Text>
            <View style={styles.sourceRow}>
              {INCOME_SOURCES.map((s) => (
                <Chip key={s} label={s} selected={note === s} color={colors.income} onPress={() => setNote(s)} />
              ))}
            </View>
          </>
        )}

        {/* Date */}
        <Text style={styles.label}>Date</Text>
        <View style={styles.dateRow}>
          {dateOptions.map((d) => (
            <Chip key={d.label} label={d.label} selected={date === d.value} color={accent} onPress={() => setDate(d.value)} />
          ))}
        </View>
        <DateField value={date} onChange={setDate} maxDate={daysAgo(0)} accent={accent} />

        {/* Note */}
        <View style={{ marginTop: space.lg }}>
          <Input
            label="Note (optional)"
            placeholder={kind === 'expense' ? 'e.g. Dinner with friends' : 'e.g. December salary'}
            value={note}
            onChangeText={setNote}
          />
        </View>

        <Button title={isEdit ? 'Save changes' : 'Save'} onPress={handleSave} loading={saving} style={{ marginTop: space.xl }} />
        {isEdit ? <Button title="Delete" variant="danger" onPress={handleDelete} style={{ marginTop: space.md }} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: { padding: space.lg, paddingBottom: 60 },
  toggle: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  toggleItem: { flex: 1, paddingVertical: space.sm + 2, borderRadius: radius.sm, alignItems: 'center' },
  toggleText: { color: colors.textMuted, fontWeight: '700', fontSize: 15 },
  scanRow: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  scanBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.ai,
    borderRadius: radius.md,
    paddingVertical: space.sm + 2,
    alignItems: 'center',
    backgroundColor: colors.ai + '14',
  },
  scanText: { color: colors.ai, fontWeight: '700' },
  scanning: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, marginTop: space.md },
  amountWrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: space.lg },
  rupee: { fontSize: 40, fontWeight: '700', marginRight: space.xs },
  amountInput: { color: colors.text, fontSize: 48, fontWeight: '800', minWidth: 80, textAlign: 'center' },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600', marginTop: space.lg, marginBottom: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  catChip: {
    width: '31.5%',
    alignItems: 'center',
    paddingVertical: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    gap: 4,
  },
  catText: { color: colors.textMuted, fontSize: 12, fontWeight: '600', paddingHorizontal: 4 },
  sourceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  dateRow: { flexDirection: 'row', gap: space.sm, marginBottom: space.sm },
});
