import AsyncStorage from '@react-native-async-storage/async-storage';

import { DAILY_CHEST_REWARDS, DEFAULT_MISSIONS } from '@/constants/catalog';
import type {
  AppNotification,
  AppSettings,
  CoupleInfo,
  DailyChestState,
  EntranceEffectId,
  FrameId,
  Mission,
  PublicUser,
  Transaction,
  UserProfile,
  VipTier,
  Wallet,
} from '@/types';
import { todayKey, uid } from '@/utils';

import { createStore, useStore } from './createStore';

const STORAGE_KEY = 'lcr.app-state.v1';

export interface AppState {
  hydrated: boolean;
  user: UserProfile | null;
  wallet: Wallet;
  transactions: Transaction[];
  settings: AppSettings;
  blockedIds: string[];
  /** Usuarios reportados: se ocultan para quien denunció (chat, asientos, momentos). */
  hiddenIds: string[];
  followingIds: string[];
  vipExpiresAt: string | null;
  ownedFrames: FrameId[];
  ownedEntrances: EntranceEffectId[];
  /** Temas de asiento comprados: id → fecha ISO de caducidad. */
  ownedSeatThemes: Record<string, string>;
  missions: Mission[];
  missionsDate: string;
  dailyChest: DailyChestState;
  notifications: AppNotification[];
  couple: CoupleInfo | null;
  pendingCoupleFrom: PublicUser | null;
  familyId: string | null;
  agencyApplication: { agencyId: string; status: 'pending' | 'approved' } | null;
  recentSearches: string[];
}

const initialState: AppState = {
  hydrated: false,
  user: null,
  wallet: { coins: 500, diamonds: 0, totalRecharged: 0 },
  transactions: [],
  settings: {
    autoTranslate: false,
    translateTarget: 'es',
    showGiftEffects: true,
    notificationsEnabled: true,
    allowDirectMessages: 'everyone',
    hideOnlineStatus: false,
    lowDataMode: false,
    beautyLevel: 2,
  },
  blockedIds: [],
  hiddenIds: [],
  followingIds: [],
  vipExpiresAt: null,
  ownedFrames: ['none', 'gold'],
  ownedEntrances: ['none'],
  ownedSeatThemes: {},
  missions: DEFAULT_MISSIONS,
  missionsDate: todayKey(),
  dailyChest: { streak: 0, lastClaimDate: null, rewards: DAILY_CHEST_REWARDS },
  notifications: [],
  couple: null,
  pendingCoupleFrom: null,
  familyId: null,
  agencyApplication: null,
  recentSearches: [],
};

export const appStore = createStore<AppState>(initialState);

export const useApp = <T,>(selector: (state: AppState) => T): T => useStore(appStore, selector);

// ---------- Persistencia ----------

const PERSISTED_KEYS: (keyof AppState)[] = [
  'user', 'wallet', 'transactions', 'settings', 'blockedIds', 'hiddenIds', 'followingIds',
  'vipExpiresAt', 'ownedFrames', 'ownedEntrances', 'ownedSeatThemes', 'missions', 'missionsDate', 'dailyChest',
  'notifications', 'couple', 'familyId', 'agencyApplication', 'recentSearches',
];

let persistTimer: ReturnType<typeof setTimeout> | null = null;

const persist = (): void => {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    const state = appStore.getState();
    const snapshot: Partial<AppState> = {};
    PERSISTED_KEYS.forEach((key) => {
      (snapshot as Record<string, unknown>)[key] = state[key];
    });
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot)).catch((error) =>
      console.warn('[appStore] no se pudo guardar el estado', error),
    );
  }, 400);
};

export const hydrateAppStore = async (): Promise<void> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<AppState>) : {};
    appStore.setState({ ...saved, hydrated: true });
  } catch (error) {
    console.warn('[appStore] estado corrupto, se reinicia', error);
    appStore.setState({ hydrated: true });
  }
  resetMissionsIfNewDay();
  appStore.subscribe(persist);
};

// ---------- Acciones ----------

export const setUser = (user: UserProfile): void => appStore.setState({ user });

export const updateUser = (patch: Partial<UserProfile>): void =>
  appStore.setState((s) => (s.user ? { user: { ...s.user, ...patch } } : {}));

export const updateSettings = (patch: Partial<AppSettings>): void =>
  appStore.setState((s) => ({ settings: { ...s.settings, ...patch } }));

const addTransaction = (tx: Omit<Transaction, 'id' | 'createdAt'>): Transaction[] => [
  { ...tx, id: uid('tx'), createdAt: new Date().toISOString() },
  ...appStore.getState().transactions,
].slice(0, 200);

export const creditCoins = (amount: number, type: Transaction['type'], description: string): void =>
  appStore.setState((s) => ({
    wallet: {
      ...s.wallet,
      coins: s.wallet.coins + amount,
      totalRecharged: type === 'recharge' ? s.wallet.totalRecharged + amount : s.wallet.totalRecharged,
    },
    transactions: addTransaction({ type, amount, currency: 'coins', description }),
  }));

/** Descuenta monedas; devuelve false si no hay saldo suficiente. */
export const spendCoins = (amount: number, type: Transaction['type'], description: string): boolean => {
  const { wallet } = appStore.getState();
  if (wallet.coins < amount) return false;
  appStore.setState((s) => ({
    wallet: { ...s.wallet, coins: s.wallet.coins - amount },
    transactions: addTransaction({ type, amount: -amount, currency: 'coins', description }),
  }));
  return true;
};

export const creditDiamonds = (amount: number, description: string): void =>
  appStore.setState((s) => ({
    wallet: { ...s.wallet, diamonds: s.wallet.diamonds + amount },
    transactions: addTransaction({ type: 'gift_received', amount, currency: 'diamonds', description }),
  }));

/** Cambia diamantes por monedas (tasa 1:1 menos 10% comisión). */
export const exchangeDiamonds = (diamonds: number): boolean => {
  const { wallet } = appStore.getState();
  if (diamonds <= 0 || wallet.diamonds < diamonds) return false;
  const coins = Math.floor(diamonds * 0.9);
  appStore.setState((s) => ({
    wallet: { ...s.wallet, diamonds: s.wallet.diamonds - diamonds, coins: s.wallet.coins + coins },
    transactions: addTransaction({ type: 'exchange', amount: coins, currency: 'coins', description: `Cambio de ${diamonds} diamantes` }),
  }));
  return true;
};

export const setVip = (tier: VipTier, days: number): void => {
  const expires = new Date(Date.now() + days * 86_400_000).toISOString();
  appStore.setState((s) => ({
    vipExpiresAt: expires,
    user: s.user ? { ...s.user, vipTier: tier } : s.user,
  }));
};

export const blockUser = (id: string): void =>
  appStore.setState((s) => (s.blockedIds.includes(id) ? {} : { blockedIds: [...s.blockedIds, id] }));

export const unblockUser = (id: string): void =>
  appStore.setState((s) => ({ blockedIds: s.blockedIds.filter((x) => x !== id) }));

export const hideUser = (id: string): void =>
  appStore.setState((s) => (s.hiddenIds.includes(id) ? {} : { hiddenIds: [...s.hiddenIds, id] }));

export const unhideUser = (id: string): void =>
  appStore.setState((s) => ({ hiddenIds: s.hiddenIds.filter((x) => x !== id) }));

export const toggleFollow = (id: string): void =>
  appStore.setState((s) => {
    const following = s.followingIds.includes(id);
    return {
      followingIds: following ? s.followingIds.filter((x) => x !== id) : [...s.followingIds, id],
      user: s.user ? { ...s.user, following: Math.max(0, s.user.following + (following ? -1 : 1)) } : s.user,
    };
  });

export const isHiddenOrBlocked = (id: string | undefined | null): boolean => {
  if (!id) return false;
  const { hiddenIds, blockedIds } = appStore.getState();
  return hiddenIds.includes(id) || blockedIds.includes(id);
};

export const resetMissionsIfNewDay = (): void => {
  const today = todayKey();
  const { missionsDate, missions } = appStore.getState();
  if (missionsDate === today) return;
  appStore.setState({
    missionsDate: today,
    missions: missions.map((m) => (m.type === 'daily' ? { ...m, progress: 0, claimed: false } : m)),
  });
};

export const trackMission = (missionId: string, amount = 1): void =>
  appStore.setState((s) => ({
    missions: s.missions.map((m) =>
      m.id === missionId && !m.claimed ? { ...m, progress: Math.min(m.target, m.progress + amount) } : m,
    ),
  }));

export const claimMission = (missionId: string): number => {
  const mission = appStore.getState().missions.find((m) => m.id === missionId);
  if (!mission || mission.claimed || mission.progress < mission.target) return 0;
  appStore.setState((s) => ({
    missions: s.missions.map((m) => (m.id === missionId ? { ...m, claimed: true } : m)),
  }));
  creditCoins(mission.reward, 'mission', `Misión: ${mission.title}`);
  return mission.reward;
};

export const addNotification = (n: Omit<AppNotification, 'id' | 'createdAt' | 'read'>): void =>
  appStore.setState((s) => ({
    notifications: [{ ...n, id: uid('ntf'), createdAt: new Date().toISOString(), read: false }, ...s.notifications].slice(0, 100),
  }));

export const markNotificationsRead = (): void =>
  appStore.setState((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) }));

export const addRecentSearch = (query: string): void =>
  appStore.setState((s) => ({
    recentSearches: [query, ...s.recentSearches.filter((q) => q !== query)].slice(0, 10),
  }));

export const clearRecentSearches = (): void => appStore.setState({ recentSearches: [] });

export const resetAppState = async (): Promise<void> => {
  await AsyncStorage.removeItem(STORAGE_KEY);
  appStore.setState({ ...initialState, hydrated: true });
};
