import { monthStart, nextMonthStart, toISODate } from './format';
import { addPending, getPending, isNetworkError, isOnline, removePending, withCache } from './offline';
import { supabase } from './supabase';

// "ownerId" = whose budget we are looking at.
// Usually it's the logged-in user, but it can be someone who shared their budget with you.

export type Category = {
  id: string;
  name: string;
  icon: string;
  color: string;
  monthly_limit: number | null;
  is_default: boolean;
};

export type TransactionKind = 'expense' | 'income';

export type Transaction = {
  id: string;
  amount: number;
  note: string | null;
  spent_on: string;
  created_at: string;
  kind: TransactionKind;
  category_id: string | null;
  added_by: string | null;
  category: Pick<Category, 'name' | 'icon' | 'color'> | null;
  pending?: boolean; // added offline, not uploaded yet
};

export type RecurringPayment = {
  id: string;
  amount: number;
  note: string;
  day_of_month: number;
  active: boolean;
  category_id: string | null;
  category: Pick<Category, 'name' | 'icon' | 'color'> | null;
};

export type BudgetPerson = {
  owner_id: string;
  owner_name?: string; // name from sign up (needs migration-v3.sql)
  owner_email: string;
  member_id: string;
  member_name?: string;
  member_email: string;
};

// Same list as in supabase/schema.sql. Used as a backup if the
// sign-up trigger did not create them (e.g. users made before the trigger).
const DEFAULT_CATEGORIES = [
  { name: 'Food & Dining', icon: '🍔', color: '#F97316' },
  { name: 'Groceries', icon: '🛒', color: '#22C55E' },
  { name: 'Rent & Housing', icon: '🏠', color: '#3B82F6' },
  { name: 'Transport', icon: '🚗', color: '#EAB308' },
  { name: 'Bills & Utilities', icon: '💡', color: '#06B6D4' },
  { name: 'Shopping', icon: '🛍️', color: '#EC4899' },
  { name: 'Entertainment', icon: '🎬', color: '#A855F7' },
  { name: 'Health', icon: '💊', color: '#EF4444' },
  { name: 'Education', icon: '📚', color: '#14B8A6' },
  { name: 'Other', icon: '📦', color: '#94A3B8' },
];

const CUSTOM_COLORS = ['#F59E0B', '#10B981', '#6366F1', '#F43F5E', '#0EA5E9', '#84CC16'];

// numeric columns can come back as strings, so turn them into numbers
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
// a joined row can come back as an object or a 1-item array
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? v[0] ?? null : v);

// ---------- Budget ----------

export function getMonthBudget(ownerId: string, month: Date): Promise<number | null> {
  return withCache(`budget:${ownerId}:${monthStart(month)}`, async () => {
    const { data, error } = await supabase
      .from('budgets')
      .select('amount')
      .eq('user_id', ownerId)
      .eq('month', monthStart(month))
      .maybeSingle();
    if (error) throw error;
    return data ? Number(data.amount) : null;
  });
}

export async function saveMonthBudget(ownerId: string, amount: number, month: Date) {
  const { error } = await supabase
    .from('budgets')
    .upsert({ user_id: ownerId, month: monthStart(month), amount }, { onConflict: 'user_id,month' });
  if (error) throw error;
}

// ---------- Categories ----------

export function getCategories(ownerId: string, selfId: string): Promise<Category[]> {
  return withCache(`categories:${ownerId}`, async () => {
    const load = async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('id, name, icon, color, monthly_limit, is_default')
        .eq('user_id', ownerId)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data;
    };

    let data = await load();
    if (data.length === 0 && ownerId === selfId) {
      await createDefaultCategories(ownerId);
      data = await load();
    }
    return data.map((c) => ({ ...c, monthly_limit: num(c.monthly_limit) }));
  });
}

async function createDefaultCategories(ownerId: string) {
  const rows = DEFAULT_CATEGORIES.map((c) => ({ ...c, user_id: ownerId, is_default: true }));
  const { error } = await supabase.from('categories').upsert(rows, {
    onConflict: 'user_id,name',
    ignoreDuplicates: true,
  });
  if (error) throw error;
}

export async function addCategory(ownerId: string, name: string, icon: string) {
  const color = CUSTOM_COLORS[Math.floor(Math.random() * CUSTOM_COLORS.length)];
  const { error } = await supabase
    .from('categories')
    .insert({ user_id: ownerId, name: name.trim(), icon: icon.trim() || '📦', color });
  if (error) throw error;
}

export async function updateCategoryLimit(id: string, limit: number | null) {
  const { error } = await supabase.from('categories').update({ monthly_limit: limit }).eq('id', id);
  if (error) throw error;
}

export async function deleteCategory(id: string) {
  const { error } = await supabase.from('categories').delete().eq('id', id);
  if (error) throw error;
}

// ---------- Transactions ----------

const TX_FIELDS = 'id, amount, note, spent_on, created_at, kind, category_id, added_by, category:categories(name, icon, color)';

function mapTransaction(t: any): Transaction {
  return { ...t, amount: Number(t.amount), kind: t.kind ?? 'expense', category: one(t.category) };
}

export async function getMonthTransactions(ownerId: string, month: Date, categories: Category[] = []): Promise<Transaction[]> {
  const from = monthStart(month);
  const to = nextMonthStart(month);

  const saved = await withCache(`tx:${ownerId}:${from}`, async () => {
    const { data, error } = await supabase
      .from('transactions')
      .select(TX_FIELDS)
      .eq('user_id', ownerId)
      .gte('spent_on', from)
      .lt('spent_on', to)
      .order('spent_on', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapTransaction);
  });

  // Add expenses that were saved offline and are waiting to upload
  const pending = (await getPending())
    .filter((p) => p.user_id === ownerId && p.spent_on >= from && p.spent_on < to)
    .map<Transaction>((p) => {
      const c = categories.find((x) => x.id === p.category_id);
      return {
        id: p.localId,
        amount: p.amount,
        note: p.note,
        spent_on: p.spent_on,
        created_at: p.created_at,
        kind: p.kind,
        category_id: p.category_id,
        added_by: null,
        category: c ? { name: c.name, icon: c.icon, color: c.color } : null,
        pending: true,
      };
    });

  return [...pending, ...saved].sort((a, b) =>
    a.spent_on === b.spent_on ? b.created_at.localeCompare(a.created_at) : b.spent_on.localeCompare(a.spent_on)
  );
}

export async function getTransaction(id: string): Promise<Transaction | null> {
  const { data, error } = await supabase.from('transactions').select(TX_FIELDS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? mapTransaction(data) : null;
}

export type TransactionInput = {
  ownerId: string;
  amount: number;
  categoryId: string | null;
  note: string;
  spentOn: string;
  kind: TransactionKind;
};

// Returns "saved" or "queued" (queued = no internet, will upload later)
export async function addTransaction(input: TransactionInput): Promise<'saved' | 'queued'> {
  const row = {
    user_id: input.ownerId,
    amount: input.amount,
    category_id: input.categoryId,
    note: input.note.trim() || null,
    spent_on: input.spentOn,
    kind: input.kind,
  };

  if (!(await isOnline())) {
    await addPending(row);
    return 'queued';
  }

  const { error } = await supabase.from('transactions').insert(row);
  if (error) {
    if (isNetworkError(error)) {
      await addPending(row);
      return 'queued';
    }
    throw error;
  }
  return 'saved';
}

export async function updateTransaction(id: string, input: Omit<TransactionInput, 'ownerId'>) {
  const { error } = await supabase
    .from('transactions')
    .update({
      amount: input.amount,
      category_id: input.categoryId,
      note: input.note.trim() || null,
      spent_on: input.spentOn,
      kind: input.kind,
    })
    .eq('id', id);
  if (error) throw error;
}

export async function deleteTransaction(id: string) {
  if (id.startsWith('local-')) {
    await removePending(id); // an offline item that was never uploaded
    return;
  }
  const { error } = await supabase.from('transactions').delete().eq('id', id);
  if (error) throw error;
}

// Upload expenses that were added while offline. Returns how many were uploaded.
export async function syncPendingTransactions(): Promise<number> {
  const list = await getPending();
  let synced = 0;
  for (const p of list) {
    const { localId, created_at, ...row } = p;
    const { error } = await supabase.from('transactions').insert(row);
    if (error) {
      if (isNetworkError(error)) break; // still offline, try later
      console.warn('Could not upload offline expense', error.message);
      continue;
    }
    await removePending(localId);
    synced++;
  }
  return synced;
}

// ---------- Limit alerts ----------

// After adding an expense, check if it pushed a category or the whole budget over 80% / 100%
export async function checkLimitWarnings(ownerId: string, selfId: string, categoryId: string | null, spentOn: string, added: number) {
  const [y, m] = spentOn.split('-').map(Number);
  const month = new Date(y, m - 1, 1);
  const [budget, categories] = await Promise.all([getMonthBudget(ownerId, month), getCategories(ownerId, selfId)]);
  const transactions = await getMonthTransactions(ownerId, month, categories);
  const expenses = transactions.filter((t) => t.kind === 'expense');

  const warnings: string[] = [];
  const check = (label: string, after: number, limit: number) => {
    const before = after - added;
    if (before <= limit && after > limit) {
      warnings.push(`🚨 ${label} is over the limit: ${Math.round((after / limit) * 100)}% used.`);
    } else if (before < limit * 0.8 && after >= limit * 0.8) {
      warnings.push(`⚠️ ${label} has reached ${Math.round((after / limit) * 100)}% of its limit.`);
    }
  };

  const category = categories.find((c) => c.id === categoryId);
  if (category?.monthly_limit) {
    const spent = expenses.filter((t) => t.category_id === category.id).reduce((s, t) => s + t.amount, 0);
    check(`${category.icon} ${category.name}`, spent, category.monthly_limit);
  }
  if (budget) {
    const total = expenses.reduce((s, t) => s + t.amount, 0);
    check('Your monthly budget', total, budget);
  }
  return warnings;
}

// ---------- Recurring payments ----------

export async function getRecurring(ownerId: string): Promise<RecurringPayment[]> {
  const { data, error } = await supabase
    .from('recurring_payments')
    .select('id, amount, note, day_of_month, active, category_id, category:categories(name, icon, color)')
    .eq('user_id', ownerId)
    .order('day_of_month', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ ...r, amount: Number(r.amount), category: one(r.category) }));
}

export async function addRecurring(ownerId: string, input: { amount: number; note: string; dayOfMonth: number; categoryId: string | null }) {
  const { error } = await supabase.from('recurring_payments').insert({
    user_id: ownerId,
    amount: input.amount,
    note: input.note.trim(),
    day_of_month: input.dayOfMonth,
    category_id: input.categoryId,
  });
  if (error) throw error;
}

export async function setRecurringActive(id: string, active: boolean) {
  const { error } = await supabase.from('recurring_payments').update({ active }).eq('id', id);
  if (error) throw error;
}

export async function deleteRecurring(id: string) {
  const { error } = await supabase.from('recurring_payments').delete().eq('id', id);
  if (error) throw error;
}

// Adds this month's recurring payments that are due. Returns how many were added.
export async function applyRecurring(ownerId: string): Promise<number> {
  const { data, error } = await supabase.rpc('apply_recurring', { p_owner: ownerId });
  if (error) throw error;
  return Number(data ?? 0);
}

// ---------- Shared budgets ----------

export async function getBudgetPeople(): Promise<BudgetPerson[]> {
  const { data, error } = await supabase.rpc('budget_people');
  if (error) throw error;
  return (data ?? []) as BudgetPerson[];
}

export async function shareBudget(email: string) {
  const { error } = await supabase.rpc('share_budget', { member_email: email.trim() });
  if (error) throw error;
}

export async function removeBudgetMember(ownerId: string, memberId: string) {
  const { error } = await supabase.from('budget_members').delete().eq('owner_id', ownerId).eq('member_id', memberId);
  if (error) throw error;
}

// ---------- AI (Supabase Edge Function "ai-assistant") ----------

async function callAI<T>(body: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke('ai-assistant', { body });
  if (error) {
    // Try to show the real message from the function
    let message = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') {
        const j = await ctx.json();
        if (j?.error) message = j.error;
      }
    } catch {}
    if (/not found|404/i.test(message)) {
      message = 'The AI function is not deployed yet. See the setup steps in README.md.';
    }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export type ScanResult = { amount: number; category: string; note: string; date: string | null };

export function scanReceipt(imageBase64: string, categoryNames: string[]): Promise<ScanResult> {
  return callAI<ScanResult>({
    action: 'scan',
    imageBase64,
    mediaType: 'image/jpeg',
    categories: categoryNames,
    today: toISODate(new Date()),
  });
}

export async function getAiSummary(data: object): Promise<string> {
  const res = await callAI<{ summary: string }>({ action: 'summary', data });
  return res.summary;
}
