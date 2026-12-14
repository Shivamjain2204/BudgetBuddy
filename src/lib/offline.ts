import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';

// ---------- Is the phone online? ----------
export async function isOnline(): Promise<boolean> {
  const state = await NetInfo.fetch();
  // isInternetReachable can be null while checking; treat that as online
  return state.isConnected !== false && state.isInternetReachable !== false;
}

export function isNetworkError(e: unknown): boolean {
  const msg = String((e as { message?: string })?.message ?? e).toLowerCase();
  return (
    msg.includes('network request failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('fetch failed') ||
    msg.includes('network error') ||
    msg.includes('load failed')
  );
}

// ---------- Cache: remember the last data we loaded ----------
// If loading fails because there's no internet, show the saved copy instead.
export async function withCache<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  try {
    const data = await fetcher();
    AsyncStorage.setItem(`cache:${key}`, JSON.stringify(data)).catch(() => {});
    return data;
  } catch (e) {
    if (isNetworkError(e)) {
      const raw = await AsyncStorage.getItem(`cache:${key}`);
      if (raw) return JSON.parse(raw) as T;
    }
    throw e;
  }
}

// ---------- Queue: expenses added while offline ----------
export type PendingTransaction = {
  localId: string;
  user_id: string;
  category_id: string | null;
  amount: number;
  note: string | null;
  spent_on: string;
  kind: 'expense' | 'income';
  created_at: string;
};

const QUEUE_KEY = 'pending-transactions';

export async function getPending(): Promise<PendingTransaction[]> {
  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  return raw ? (JSON.parse(raw) as PendingTransaction[]) : [];
}

export async function addPending(tx: Omit<PendingTransaction, 'localId' | 'created_at'>) {
  const list = await getPending();
  list.push({
    ...tx,
    localId: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    created_at: new Date().toISOString(),
  });
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(list));
}

export async function removePending(localId: string) {
  const list = await getPending();
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(list.filter((t) => t.localId !== localId)));
}
