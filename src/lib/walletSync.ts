import type { WalletState } from '../types/vybe';

export const ZERO_WALLET_STATE: WalletState = {
  purchasedCoins: 0,
  bonusCoins: 0,
  giftSpendingVc: 0,
  bonusSpendingVc: 0,
  totalEarningsKes: 0,
  pendingEarningsKes: 0,
  availableEarningsKes: 0,
  withdrawnKes: 0,
};

export type WalletUpdateSource = 'server' | 'firestore' | 'local_fallback';

export interface WalletSyncInput {
  uid: string | null | undefined;
  source: WalletUpdateSource;
  wallet: WalletState;
  serverSeq?: number;
}

export interface WalletSyncResult {
  accepted: boolean;
  reason:
    | 'applied_server'
    | 'applied_firestore_initial'
    | 'applied_local_fallback'
    | 'ignored_uid_mismatch'
    | 'ignored_stale_server_seq'
    | 'ignored_stale_firestore_snapshot'
    | 'ignored_non_authoritative_downgrade';
  wallet: WalletState;
}

export interface WalletSyncSnapshot {
  activeUid: string | null;
  epoch: number;
  authoritativeHydrated: boolean;
  lastServerSeq: number;
  wallet: WalletState;
}

function toSafeInt(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num);
}

function toSafeCurrency(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 10000) / 10000;
}

export function normalizeWalletState(wallet?: Partial<WalletState> | null): WalletState {
  if (!wallet) return { ...ZERO_WALLET_STATE };
  const availableEarningsKes = toSafeCurrency(wallet.availableEarningsKes);
  const totalEarningsKes = toSafeCurrency(
    wallet.totalEarningsKes ?? availableEarningsKes
  );
  return {
    purchasedCoins: toSafeInt(wallet.purchasedCoins),
    bonusCoins: toSafeInt(wallet.bonusCoins),
    giftSpendingVc: toSafeInt(wallet.giftSpendingVc),
    bonusSpendingVc: toSafeInt(wallet.bonusSpendingVc),
    totalEarningsKes,
    pendingEarningsKes: toSafeCurrency(wallet.pendingEarningsKes),
    availableEarningsKes,
    withdrawnKes: toSafeCurrency(wallet.withdrawnKes),
  };
}

/**
 * Pure monotonic state-reconciliation controller ensuring:
 * 1. Account switches & logouts immediately discard in-flight updates for prior UIDs.
 * 2. Server-verified SQLite balances are always authoritative over Firestore wallet snapshots.
 * 3. Stale or out-of-order server GET responses cannot overwrite newer server mutations.
 */
export function createWalletSyncController(initialUid: string | null = null) {
  let state: WalletSyncSnapshot = {
    activeUid: initialUid,
    epoch: 1,
    authoritativeHydrated: false,
    lastServerSeq: 0,
    wallet: { ...ZERO_WALLET_STATE },
  };
  let nextServerSeq = 0;

  const setActiveAccount = (nextUid: string | null): WalletSyncSnapshot => {
    const normalized = nextUid ? nextUid.trim() : null;
    if (normalized === state.activeUid) {
      return { ...state, wallet: { ...state.wallet } };
    }
    state = {
      activeUid: normalized,
      epoch: state.epoch + 1,
      authoritativeHydrated: false,
      lastServerSeq: 0,
      wallet: { ...ZERO_WALLET_STATE },
    };
    return { ...state, wallet: { ...state.wallet } };
  };

  const reset = (): WalletSyncSnapshot => {
    state = {
      activeUid: null,
      epoch: state.epoch + 1,
      authoritativeHydrated: false,
      lastServerSeq: 0,
      wallet: { ...ZERO_WALLET_STATE },
    };
    return { ...state, wallet: { ...state.wallet } };
  };

  const allocateServerSeq = (): { uid: string | null; epoch: number; seq: number } => {
    nextServerSeq += 1;
    return {
      uid: state.activeUid,
      epoch: state.epoch,
      seq: nextServerSeq,
    };
  };

  const applyUpdate = (input: WalletSyncInput): WalletSyncResult => {
    const targetUid = input.uid ? input.uid.trim() : null;
    if (!targetUid || targetUid !== state.activeUid) {
      return {
        accepted: false,
        reason: 'ignored_uid_mismatch',
        wallet: { ...state.wallet },
      };
    }

    const incoming = normalizeWalletState(input.wallet);

    if (input.source === 'server') {
      const incomingSeq =
        typeof input.serverSeq === 'number' && Number.isFinite(input.serverSeq)
          ? input.serverSeq
          : ++nextServerSeq;
      if (incomingSeq > nextServerSeq) {
        nextServerSeq = incomingSeq;
      }
      if (incomingSeq < state.lastServerSeq) {
        return {
          accepted: false,
          reason: 'ignored_stale_server_seq',
          wallet: { ...state.wallet },
        };
      }
      state = {
        ...state,
        authoritativeHydrated: true,
        lastServerSeq: incomingSeq,
        wallet: incoming,
      };
      return {
        accepted: true,
        reason: 'applied_server',
        wallet: { ...incoming },
      };
    }

    if (input.source === 'firestore') {
      if (state.authoritativeHydrated) {
        // Server-verified SQLite balances are authoritative for purchased VC,
        // bonus VC, and creator cash earnings; never overwrite with Firestore snapshots.
        return {
          accepted: false,
          reason: 'ignored_stale_firestore_snapshot',
          wallet: { ...state.wallet },
        };
      }
      state = {
        ...state,
        wallet: incoming,
      };
      return {
        accepted: true,
        reason: 'applied_firestore_initial',
        wallet: { ...incoming },
      };
    }

    // local_fallback (offline/unverified only)
    if (state.authoritativeHydrated) {
      return {
        accepted: false,
        reason: 'ignored_non_authoritative_downgrade',
        wallet: { ...state.wallet },
      };
    }
    state = {
      ...state,
      wallet: incoming,
    };
    return {
      accepted: true,
      reason: 'applied_local_fallback',
      wallet: { ...incoming },
    };
  };

  const getSnapshot = (): WalletSyncSnapshot => ({
    ...state,
    wallet: { ...state.wallet },
  });

  return {
    setActiveAccount,
    reset,
    allocateServerSeq,
    applyUpdate,
    getSnapshot,
  };
}
