import NetInfo from '@react-native-community/netinfo';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { applyRecurring, getBudgetPeople, syncPendingTransactions, type BudgetPerson } from './api';
import { useAuth } from './auth';
import { firstOfMonth } from './format';
import { getPending } from './offline';
import { supabase } from './supabase';

// Shared app state that every screen can read:
// - which month we're looking at
// - whose budget we're looking at (mine, or one shared with me)
// - online/offline + how many expenses wait to upload
// - "version": goes up when data changes somewhere, so screens reload

export type BudgetOption = { ownerId: string; label: string; fullName: string; isMine: boolean };

type AppState = {
  selfId: string;
  month: Date;
  setMonth: (d: Date) => void;
  ownerId: string;
  setOwnerId: (id: string) => void;
  budgetOptions: BudgetOption[];
  nameFor: (userId: string | null) => string; // "You", or a shared member's name
  people: BudgetPerson[];
  reloadPeople: () => Promise<void>;
  online: boolean;
  pendingCount: number;
  refreshPendingCount: () => Promise<void>;
  version: number;
  bump: () => void;
};

const AppStateContext = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const selfId = session?.user.id ?? '';

  const [month, setMonth] = useState(() => firstOfMonth(new Date()));
  const [chosenOwner, setChosenOwner] = useState<string | null>(null);
  const [people, setPeople] = useState<BudgetPerson[]>([]);
  const [online, setOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [version, setVersion] = useState(0);
  const recurringDone = useRef(new Set<string>());

  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const ownerId = chosenOwner ?? selfId;

  // Reset when a different user logs in
  useEffect(() => {
    setChosenOwner(null);
    setPeople([]);
    recurringDone.current.clear();
  }, [selfId]);

  const reloadPeople = useCallback(async () => {
    if (!selfId) return;
    try {
      setPeople(await getBudgetPeople());
    } catch {
      // the v2 database update may not be installed yet; just skip sharing
    }
  }, [selfId]);

  useEffect(() => {
    reloadPeople();
  }, [reloadPeople]);

  const refreshPendingCount = useCallback(async () => {
    setPendingCount((await getPending()).length);
  }, []);

  // Upload offline expenses, then reload screens
  const sync = useCallback(async () => {
    if (!selfId) return;
    const synced = await syncPendingTransactions().catch(() => 0);
    await refreshPendingCount();
    if (synced > 0) bump();
  }, [selfId, bump, refreshPendingCount]);

  // Watch the internet connection
  useEffect(() => {
    let wasOnline = true;
    const unsubscribe = NetInfo.addEventListener((state) => {
      const isOn = state.isConnected !== false && state.isInternetReachable !== false;
      setOnline(isOn);
      if (isOn && !wasOnline) sync(); // just came back online
      wasOnline = isOn;
    });
    sync();
    return unsubscribe;
  }, [sync]);

  // Add due recurring payments once per session for each budget we open
  useEffect(() => {
    if (!ownerId || recurringDone.current.has(ownerId)) return;
    recurringDone.current.add(ownerId);
    applyRecurring(ownerId)
      .then((added) => {
        if (added > 0) bump();
      })
      .catch(() => {});
  }, [ownerId, bump]);

  // Live updates: when anyone (you or a shared member) changes this budget's transactions, reload
  useEffect(() => {
    if (!ownerId || !online) return;
    const channel = supabase
      .channel(`transactions-${ownerId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter: `user_id=eq.${ownerId}` }, () =>
        bump()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [ownerId, online, bump]);

  const budgetOptions = useMemo<BudgetOption[]>(() => {
    const shared = people
      .filter((p) => p.member_id === selfId)
      .map((p) => {
        const fullName = p.owner_name || p.owner_email.split('@')[0];
        return { ownerId: p.owner_id, label: fullName.split(' ')[0], fullName, isMine: false };
      });
    return [{ ownerId: selfId, label: 'My budget', fullName: 'My budget', isMine: true }, ...shared];
  }, [people, selfId]);

  const nameFor = useCallback(
    (userId: string | null) => {
      if (!userId || userId === selfId) return 'You';
      const p = people.find((x) => x.owner_id === userId || x.member_id === userId);
      if (!p) return 'Someone';
      const full = p.owner_id === userId ? p.owner_name || p.owner_email.split('@')[0] : p.member_name || p.member_email.split('@')[0];
      return full.split(' ')[0];
    },
    [people, selfId]
  );

  // If someone stops sharing with me, go back to my own budget
  useEffect(() => {
    if (chosenOwner && !budgetOptions.some((o) => o.ownerId === chosenOwner)) setChosenOwner(null);
  }, [budgetOptions, chosenOwner]);

  const value: AppState = {
    selfId,
    month,
    setMonth,
    ownerId,
    setOwnerId: (id) => setChosenOwner(id === selfId ? null : id),
    budgetOptions,
    nameFor,
    people,
    reloadPeople,
    online,
    pendingCount,
    refreshPendingCount,
    version,
    bump,
  };

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}
