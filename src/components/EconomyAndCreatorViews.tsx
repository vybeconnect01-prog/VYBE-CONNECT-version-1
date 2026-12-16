import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Coins,
  Crown,
  Download,
  Gift,
  HeartHandshake,
  HelpCircle,
  Info,
  Loader2,
  Lock,
  Mail,
  Megaphone,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  TrendingUp,
  Trophy,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_ECONOMY_CONFIG,
  DEFAULT_GIFT_CATEGORY_CONFIGS,
  GIFT_BUNDLE_PRESETS,
  GIFT_VALUE_TIERS,
  calculateGiftCommission,
  formatGiftValuation,
  formatKesAmount,
  formatKesCurrency,
  formatUsdAmount,
  formatVc,
  getVcPerUsd,
  internalUnitToUsd,
  usdToVc,
  vcToUsd,
} from '../data/giftCatalogue';
import { SUPPORT_EMAILS } from '../data/legalDocuments';
import {
  COIN_PACKAGES,
  SUBSCRIPTION_PLANS,
  TOP_CREATORS,
} from '../data/seedData';
import { VerifiedBadge } from './VerifiedBadge';
import { isOfficialVybeAccount } from '../utils/verification';
import {
  CoinPackage,
  CreatorEarningsDashboardData,
  CreatorGiftDashboardData,
  EarningsSummary,
  EconomyConfig,
  GiftAnimationLevel,
  GiftCategoryConfig,
  GiftFundingSource,
  GiftLeaderboardEntry,
  GiftRarity,
  GiftTier,
  LedgerTransaction,
  MonetizationOverview,
  PaymentStatusBannerState,
  ReceivedGiftRecord,
  ServerPaymentTransactionRecord,
  ServerWalletTransactionRecord,
  UserProfile,
  VipLimitRequestRecord,
  VybePost,
  WalletLedgerEntry,
  WalletState,
  WithdrawalRecord,
} from '../types/vybe';
import {
  CreatorEarningsWithdrawalPanel,
  KycSubmitPayload,
  WithdrawalSubmitPayload,
  WithdrawalSubmitResult,
} from './CreatorEarningsWithdrawalPanel';
import { GiftArtwork } from './GiftArtwork';

const LazyGift3DPreview = React.lazy(() =>
  import('./Gift3DPreview').then((m) => ({ default: m.Gift3DPreview }))
);

/* ================= 1. WALLET & SHOP / GIFT STORE VIEW ================= */
interface WalletAndGiftStoreViewProps {
  mode: 'wallet' | 'giftstore';
  user?: UserProfile;
  wallet: WalletState;
  earningsSummary?: EarningsSummary | null;
  earningsDashboard?: CreatorEarningsDashboardData | null;
  paymentTransactions?: ServerPaymentTransactionRecord[];
  walletTransactions?: ServerWalletTransactionRecord[];
  walletLedger?: WalletLedgerEntry[];
  vipLimitRequests?: VipLimitRequestRecord[];
  vipDepositLimitUsd?: number;
  transactions: LedgerTransaction[];
  withdrawals: WithdrawalRecord[];
  receivedGifts: ReceivedGiftRecord[];
  giftCatalog: GiftTier[];
  giftCategories?: GiftCategoryConfig[];
  coinPackages?: CoinPackage[];
  favoriteGiftIds?: string[];
  config?: EconomyConfig;
  paystackConfigured: boolean;
  paypalConfigured?: boolean;
  checkoutLoading?: boolean;
  paymentStatusBanner?: PaymentStatusBannerState | null;
  getAuthToken?: () => Promise<string | null>;
  onRetryPaymentVerification?: (reference: string) => void;
  onDismissPaymentBanner?: () => void;
  onRequestVipLimit?: (
    requestedMaxUsd: number,
    reason: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onBack?: () => void;
  onStartCheckout: (
    packageId: string,
    kind: 'coin_package' | 'subscription',
    provider: 'paystack' | 'paypal',
    options?: { customAmountUsd?: number; customAmountKes?: number }
  ) => void;
  onRequestWithdrawal?: (
    payload: WithdrawalSubmitPayload
  ) => Promise<WithdrawalSubmitResult | boolean | void> | void;
  onSubmitKyc?: (payload: KycSubmitPayload) => Promise<{ ok: boolean; error?: string } | void>;
  onReconcileWithdrawal?: (reference: string) => Promise<void> | void;
  onToggleFavorite?: (giftId: string) => void;
  onSendGiftFromStore: (
    giftId: string,
    recipientHandle: string,
    options?: { quantity?: number; fundingSource?: GiftFundingSource }
  ) => void;
  onOpenCreatorCentre?: () => void;
  onOpenInsights?: () => void;
  onOpenLeaderboard?: () => void;
  onOpenPremium?: () => void;
}

function PaystackBrandBadges() {
  return (
    <div className="flex items-center gap-1.5 mt-2">
      {/* Visa Mark */}
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-white text-[#1A1F71] text-[10px] font-black italic tracking-tight">
        VISA
      </span>
      {/* Mastercard Circles Mark */}
      <span
        className="inline-flex items-center px-1.5 py-0.5 rounded bg-white/10"
        aria-label="Mastercard"
      >
        <svg viewBox="0 0 28 18" className="w-5 h-3.5" aria-hidden="true">
          <circle cx="10" cy="9" r="7" fill="#EB001B" />
          <circle cx="18" cy="9" r="7" fill="#F79E1B" fillOpacity="0.88" />
        </svg>
      </span>
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-white/10 border border-white/15 text-[10px] font-semibold text-zinc-200">
        USD Cards
      </span>
    </div>
  );
}

function PayPalBrandBadges() {
  return (
    <div className="flex items-center gap-1.5 mt-2">
      <span className="inline-flex items-center justify-center w-6 h-5 rounded bg-white">
        <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
          <path
            d="M7.5 19H5l2-13h5.6c2.6 0 4.2 1.3 3.9 3.7-.4 2.8-2.4 4.3-5.2 4.3H9.1L8.3 19H7.5z"
            fill="#003087"
          />
          <path
            d="M9.6 21H7.4l1.7-10.5h4.7c2.1 0 3.5 1.1 3.2 3.1-.3 2.3-2 3.6-4.4 3.6h-1.8L9.6 21z"
            fill="#0079C1"
          />
        </svg>
      </span>
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#0070BA] text-white text-[10px] font-extrabold">
        PayPal
      </span>
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 border border-white/15 text-[10px] font-semibold text-zinc-200">
        Cards
      </span>
    </div>
  );
}

export function WalletAndGiftStoreView({
  mode,
  user,
  wallet,
  earningsSummary = null,
  earningsDashboard = null,
  paymentTransactions = [],
  walletLedger = [],
  vipLimitRequests = [],
  vipDepositLimitUsd = 500,
  transactions,
  withdrawals,
  receivedGifts,
  giftCatalog,
  giftCategories = DEFAULT_GIFT_CATEGORY_CONFIGS,
  coinPackages = COIN_PACKAGES,
  favoriteGiftIds = [],
  config = DEFAULT_ECONOMY_CONFIG,
  paystackConfigured,
  paypalConfigured = false,
  checkoutLoading = false,
  paymentStatusBanner = null,
  getAuthToken,
  onRetryPaymentVerification,
  onDismissPaymentBanner,
  onRequestVipLimit,
  onBack,
  onStartCheckout,
  onRequestWithdrawal,
  onSubmitKyc,
  onReconcileWithdrawal,
  onToggleFavorite,
  onSendGiftFromStore,
  onOpenCreatorCentre,
  onOpenInsights,
  onOpenLeaderboard,
  onOpenPremium,
}: WalletAndGiftStoreViewProps) {
  const [recipientHandle, setRecipientHandle] = useState('@zuri_decks');
  const [walletActionTab, setWalletActionTab] = useState<
    'deposit' | 'withdraw' | 'vip' | 'history' | 'split' | null
  >(null);
  const [converterMode, setConverterMode] = useState<'coins_to_cash' | 'cash_to_coins'>(
    'coins_to_cash'
  );
  const [converterInput, setConverterInput] = useState('1000');
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [helpAccordionOpen, setHelpAccordionOpen] = useState(false);
  const [showAllEarners, setShowAllEarners] = useState(false);
  const [weeklyLeaders, setWeeklyLeaders] = useState<GiftLeaderboardEntry[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'paystack' | 'paypal'>(
    paypalConfigured || !paystackConfigured ? 'paypal' : 'paystack'
  );
  const [selectedPkgId, setSelectedPkgId] = useState<string>(
    coinPackages[2]?.id || coinPackages[0]?.id || 'pkg_usd_10'
  );
  const [customUsdInput, setCustomUsdInput] = useState('');
  const [customTopUpError, setCustomTopUpError] = useState<string | null>(null);
  const [vipFormOpen, setVipFormOpen] = useState(false);
  const [vipRequestedMaxUsd, setVipRequestedMaxUsd] = useState('2500');
  const [vipReason, setVipReason] = useState('');
  const [vipRequestFeedback, setVipRequestFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [vipSubmitting, setVipSubmitting] = useState(false);
  const [giftCategory, setGiftCategory] = useState<string>('All');
  const [rarityFilter, setRarityFilter] = useState<'All' | GiftRarity>('All');
  const [levelFilter, setLevelFilter] = useState<'All' | GiftAnimationLevel>('All');
  const [giftSearch, setGiftSearch] = useState('');
  const [fundingSource, setFundingSource] = useState<GiftFundingSource>('purchased');
  const [quantity, setQuantity] = useState<number>(1);
  const [previewGift, setPreviewGift] = useState<GiftTier | null>(null);
  const [ledgerTab, setLedgerTab] = useState<
    'all' | 'purchases' | 'gifts' | 'payouts' | 'ledger' | 'issues'
  >('all');
  const [ledgerSearch, setLedgerSearch] = useState('');

  useEffect(() => {
    if (coinPackages.length > 0 && !coinPackages.some((p) => p.id === selectedPkgId)) {
      setSelectedPkgId(coinPackages[0].id);
    }
  }, [coinPackages, selectedPkgId]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/gifts/leaderboard?period=weekly')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { topCreators?: GiftLeaderboardEntry[] } | null) => {
        if (cancelled || !data || !Array.isArray(data.topCreators)) return;
        setWeeklyLeaders(data.topCreators);
      })
      .catch(() => {
        // Keep fallback creator earners list
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const vcPerUsd = getVcPerUsd(config);
  const minDepositUsd = Math.max(1, Number(config.minDepositUsd ?? 1));
  const standardMaxUsd = Math.max(minDepositUsd, Number(config.standardMaxDepositUsd ?? 500));
  const effectiveMaxDepositUsd = Math.max(standardMaxUsd, Number(vipDepositLimitUsd || 500));
  const highValueReviewThresholdUsd = Math.max(1, Number(config.highValueDepositReviewUsd ?? 500));

  const selectedPackage = useMemo(
    () => coinPackages.find((p) => p.id === selectedPkgId) || coinPackages[0],
    [coinPackages, selectedPkgId]
  );

  const parsedCustomUsd = Math.round((Number(customUsdInput) || 0) * 100) / 100;
  const isCustomUsdValid =
    Number.isFinite(parsedCustomUsd) &&
    parsedCustomUsd >= minDepositUsd &&
    parsedCustomUsd <= effectiveMaxDepositUsd;
  const customCreditsVc = isCustomUsdValid ? usdToVc(parsedCustomUsd, config) : 0;
  const customApproxKes = isCustomUsdValid
    ? Math.max(1, Math.round(parsedCustomUsd * Math.max(1, config.kesPerUsd || 130)))
    : 0;
  const isPayoutEligible = Boolean(user?.ageVerified ?? true);

  const totalEarningsKes = earningsSummary?.totalEarningsKes ?? (wallet.totalEarningsKes ?? 0);
  const availableEarningsKes = earningsSummary?.availableEarningsKes ?? wallet.availableEarningsKes;
  const pendingEarningsKes = earningsSummary?.pendingEarningsKes ?? wallet.pendingEarningsKes;
  const withdrawnKes = earningsSummary?.withdrawnKes ?? wallet.withdrawnKes;
  const giftIncomeKes = earningsSummary?.giftIncomeKes ?? totalEarningsKes;
  const availableEarningsUsd = internalUnitToUsd(availableEarningsKes, config);

  const handleCustomTopUpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomTopUpError(null);
    if (!customUsdInput.trim()) {
      setCustomTopUpError(`Enter a USD deposit amount (minimum $${minDepositUsd.toFixed(2)} USD).`);
      return;
    }
    if (!Number.isFinite(parsedCustomUsd) || parsedCustomUsd < minDepositUsd) {
      setCustomTopUpError(`Minimum deposit is $${minDepositUsd.toFixed(2)} USD.`);
      return;
    }
    if (parsedCustomUsd > effectiveMaxDepositUsd) {
      setCustomTopUpError(
        `Maximum deposit is $${effectiveMaxDepositUsd.toFixed(2)} USD. Request a VIP Higher Limit below to deposit more.`
      );
      setVipFormOpen(true);
      return;
    }
    onStartCheckout('custom', 'coin_package', paymentMethod, {
      customAmountUsd: parsedCustomUsd,
      customAmountKes: customApproxKes,
    });
  };

  const handleSubmitVipLimitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRequestVipLimit) return;
    const reqMax = Math.round((Number(vipRequestedMaxUsd) || 0) * 100) / 100;
    if (reqMax <= standardMaxUsd || reqMax > 500000) {
      setVipRequestFeedback({
        ok: false,
        msg: `Enter a limit between $${(standardMaxUsd + 1).toLocaleString()} and $500,000 USD.`,
      });
      return;
    }
    setVipSubmitting(true);
    setVipRequestFeedback(null);
    try {
      const res = await onRequestVipLimit(reqMax, vipReason.trim());
      if (res.ok) {
        setVipRequestFeedback({
          ok: true,
          msg: `VIP deposit limit request ($${reqMax.toLocaleString()} USD) submitted for Admin review.`,
        });
        setVipReason('');
      } else {
        setVipRequestFeedback({ ok: false, msg: res.error || 'Could not submit VIP limit request.' });
      }
    } finally {
      setVipSubmitting(false);
    }
  };

  const maxGiftVc = Math.round(
    (config.maxGiftUsd * config.kesPerUsd) / Math.max(0.01, config.coinToKesRate)
  );
  const favSet = useMemo(() => new Set(favoriteGiftIds), [favoriteGiftIds]);

  const activeCategories = useMemo(
    () =>
      [...giftCategories]
        .filter((c) => c.active !== false)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [giftCategories]
  );
  const activeCategoryNames = useMemo(
    () => new Set(activeCategories.map((c) => c.name)),
    [activeCategories]
  );

  const visibleGifts = useMemo(() => {
    if (!config.giftsVisible) return [];
    const q = giftSearch.trim().toLowerCase();
    return giftCatalog.filter((g) => {
      if (!g.active) return false;
      if (activeCategoryNames.size > 0 && !activeCategoryNames.has(g.category)) return false;
      if (g.costVc < config.minGiftVc || g.costVc > maxGiftVc) return false;
      const catOk =
        giftCategory === 'All'
          ? true
          : giftCategory === 'Favorites'
          ? favSet.has(g.id)
          : g.category === giftCategory;
      const rarOk = rarityFilter === 'All' || g.rarity === rarityFilter;
      const lvlOk =
        levelFilter === 'All' || Number(g.animationLevel || 1) === Number(levelFilter);
      const qOk =
        !q ||
        g.name.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q);
      return catOk && rarOk && lvlOk && qOk;
    });
  }, [
    config.giftsVisible,
    config.minGiftVc,
    maxGiftVc,
    giftCatalog,
    activeCategoryNames,
    giftCategory,
    rarityFilter,
    levelFilter,
    giftSearch,
    favSet,
  ]);

  const filteredTransactions = useMemo(() => {
    let base = transactions;
    if (ledgerTab === 'purchases') {
      base = transactions.filter(
        (t) =>
          t.txType === 'coin_purchase' ||
          t.txType === 'subscription' ||
          t.txType === 'bonus_credit'
      );
    } else if (ledgerTab === 'gifts') {
      base = transactions.filter(
        (t) =>
          t.txType === 'gift_sent' ||
          t.txType === 'gift_received' ||
          t.txType === 'creator_earning'
      );
    } else if (ledgerTab === 'payouts') {
      base = transactions.filter(
        (t) => t.txType === 'withdrawal' || t.txType === 'creator_earning'
      );
    } else if (ledgerTab === 'issues') {
      base = transactions.filter(
        (t) =>
          t.status === 'failed' ||
          t.status === 'cancelled' ||
          t.status === 'pending' ||
          t.status === 'refunded' ||
          t.status === 'chargeback'
      );
    } else if (!config.giftsVisible) {
      base = transactions.filter(
        (t) =>
          t.txType !== 'gift_sent' &&
          t.txType !== 'gift_received' &&
          t.txType !== 'creator_earning'
      );
    }
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (t) =>
        t.description.toLowerCase().includes(q) ||
        t.reference.toLowerCase().includes(q) ||
        t.provider.toLowerCase().includes(q) ||
        t.status.toLowerCase().includes(q)
    );
  }, [transactions, ledgerTab, ledgerSearch, config.giftsVisible]);

  const filteredWithdrawals = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return withdrawals;
    return withdrawals.filter(
      (w) =>
        w.channel.toLowerCase().includes(q) ||
        w.destination.toLowerCase().includes(q) ||
        w.reference.toLowerCase().includes(q) ||
        w.status.toLowerCase().includes(q)
    );
  }, [withdrawals, ledgerSearch]);

  const ledgerMetrics = useMemo(() => {
    let topUpKes = 0;
    let topUpVc = 0;
    for (const tx of transactions) {
      const s = tx.status.toLowerCase();
      if (
        (tx.txType === 'coin_purchase' || tx.txType === 'subscription') &&
        (s === 'successful' || s === 'verified' || s === 'completed')
      ) {
        topUpKes += Number(tx.amountKes || 0);
        topUpVc += Number(tx.amountVc || 0) + Number(tx.bonusVc || 0);
      }
    }
    const totalPayoutKes = withdrawals.reduce((acc, w) => acc + Number(w.amountKes || 0), 0);
    return { topUpKes, topUpVc, totalPayoutKes };
  }, [transactions, withdrawals]);

  const escapeCsvCell = (val: string | number | undefined) => {
    const str = String(val ?? '');
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const handleExportLedgerCsv = () => {
    const headers = ['Date', 'Type', 'Description', 'Reference', 'Provider', 'Status', 'Coins (VC)', 'Amount (KES)'];
    const rows: string[][] = [];

    if (ledgerTab === 'payouts' && filteredWithdrawals.length > 0 && filteredTransactions.length === 0) {
      for (const w of filteredWithdrawals) {
        rows.push([
          w.createdAt,
          'withdrawal',
          `Payout to ${w.destination}`,
          w.reference,
          w.channel,
          w.status,
          '0',
          String(w.amountKes),
        ]);
      }
    } else {
      for (const tx of filteredTransactions) {
        const desc = config.giftsVisible
          ? tx.description
          : tx.txType === 'gift_sent' || tx.txType === 'gift_received'
          ? 'Platform transaction'
          : tx.description;
        rows.push([
          tx.createdAt,
          tx.txType,
          desc,
          tx.reference,
          tx.provider,
          tx.status,
          String(tx.amountVc),
          String(tx.amountKes),
        ]);
      }
    }

    const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vybe-wallet-history-${ledgerTab}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const bonusCoins = wallet.bonusCoins ?? 0;
  const activeFundingBalance = fundingSource === 'bonus' ? bonusCoins : wallet.purchasedCoins;
  const storePreviewSplit = previewGift
    ? calculateGiftCommission({
        unitCostVc: previewGift.costVc,
        quantity,
        fundingSource,
        config,
      })
    : null;
  const isStorePreviewMinorBlocked = Boolean(
    previewGift &&
      !isPayoutEligible &&
      (previewGift.minorRestricted ||
        previewGift.costVc > 500 ||
        (storePreviewSplit?.totalVc ?? 0) > 500 ||
        previewGift.category.toLowerCase().includes('luxury'))
  );

  const formatClearStatus = (status: string): string => {
    const s = status.toLowerCase();
    if (s === 'successful' || s === 'verified' || s === 'completed' || s === 'paid') {
      return s === 'completed' ? 'Completed' : 'Successful';
    }
    if (s === 'under_review') return 'Under Review';
    if (s === 'processing' || s === 'approved') return 'Processing';
    if (s === 'reversed') return 'Reversed';
    if (s === 'cancelled') return 'Cancelled';
    if (s === 'failed' || s === 'rejected') return 'Failed';
    if (s === 'refunded' || s === 'chargeback') return s.toUpperCase();
    return 'Pending';
  };

  const statusToneClass = (status: string) => {
    const s = status.toLowerCase();
    if (s.includes('paid') || s.includes('completed') || s.includes('success') || s.includes('verified')) {
      return 'text-emerald-400';
    }
    if (s === 'processing' || s === 'approved') return 'text-vybeCyan';
    if (s === 'under_review') return 'text-purple-300';
    if (s === 'reversed') return 'text-orange-300';
    if (s.includes('fail') || s.includes('reject') || s.includes('cancel')) {
      return 'text-rose-400';
    }
    return 'text-amber-300';
  };

  const statusBadgeClass = (status: string) => {
    const s = status.toLowerCase();
    if (s.includes('paid') || s.includes('completed') || s.includes('success') || s.includes('verified')) {
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    }
    if (s === 'processing' || s === 'approved') {
      return 'bg-vybeCyan/15 text-vybeCyan border-vybeCyan/30';
    }
    if (s === 'under_review') {
      return 'bg-vybePurple/20 text-purple-200 border-vybePurple/40';
    }
    if (s === 'reversed') {
      return 'bg-orange-500/15 text-orange-300 border-orange-500/30';
    }
    if (s.includes('fail') || s.includes('reject') || s.includes('cancel')) {
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    }
    return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  };

  const latestPayment = paymentTransactions[0] ?? null;

  const totalCoinsBalance = wallet.purchasedCoins + bonusCoins;
  const coinToKesRate = Math.max(0.01, config.coinToKesRate || 1);
  const usdRateKes = Math.max(1, config.kesPerUsd || 130);
  const rawConverterNum = Math.max(0, Number(converterInput) || 0);
  const converterCoins =
    converterMode === 'coins_to_cash'
      ? Math.round(rawConverterNum)
      : Math.round(rawConverterNum / coinToKesRate);
  const converterCashKes =
    converterMode === 'coins_to_cash'
      ? Math.round(converterCoins * coinToKesRate * 100) / 100
      : Math.round(rawConverterNum * 100) / 100;
  const converterCashUsd = Math.round((converterCashKes / usdRateKes) * 100) / 100;
  const splitCreatorKes =
    Math.round(converterCashKes * (config.creatorSharePercent / 100) * 100) / 100;
  const splitPlatformKes = Math.max(
    0,
    Math.round((converterCashKes - splitCreatorKes) * 100) / 100
  );
  const splitCreatorUsd = Math.round((splitCreatorKes / usdRateKes) * 100) / 100;
  const splitPlatformUsd = Math.round((splitPlatformKes / usdRateKes) * 100) / 100;
  const estimatedPlatformGiftRevenueKes =
    giftIncomeKes > 0
      ? Math.round(
          (giftIncomeKes / Math.max(1, config.creatorSharePercent)) *
            config.platformSharePercent *
            100
        ) / 100
      : 0;

  const topEarnersList = useMemo(() => {
    const parseCoinCount = (str: string) => {
      const upper = str.trim().toUpperCase();
      if (upper.endsWith('K')) return Math.round(parseFloat(upper.slice(0, -1)) * 1000);
      if (upper.endsWith('M')) return Math.round(parseFloat(upper.slice(0, -1)) * 1_000_000);
      return Math.round(parseFloat(upper.replace(/,/g, '')) || 0);
    };

    const toCreatorCashKes = (vc: number) =>
      Math.round(vc * config.coinToKesRate * (config.creatorSharePercent / 100));

    if (weeklyLeaders.length > 0) {
      const liveRows = weeklyLeaders.map((entry, idx) => {
        const coinsCount = Math.max(1, Math.round(entry.totalVc));
        return {
          rank: entry.rank || idx + 1,
          name: entry.handle.replace(/^@/, ''),
          handle: entry.handle,
          initials: entry.handle.replace(/^@/, '').slice(0, 2).toUpperCase(),
          coinsCount,
          cashKes: toCreatorCashKes(coinsCount),
        };
      });
      const seen = new Set(liveRows.map((r) => r.handle.toLowerCase()));
      const fallbackRows = TOP_CREATORS.filter((c) => !seen.has(c.handle.toLowerCase())).map(
        (c, i) => {
          const coinsCount = parseCoinCount(c.diamonds);
          return {
            rank: liveRows.length + i + 1,
            name: c.name,
            handle: c.handle,
            initials: c.initials,
            coinsCount,
            cashKes: toCreatorCashKes(coinsCount),
          };
        }
      );
      return [...liveRows, ...fallbackRows];
    }

    return TOP_CREATORS.map((c, idx) => {
      const coinsCount = parseCoinCount(c.diamonds);
      return {
        rank: idx + 1,
        name: c.name,
        handle: c.handle,
        initials: c.initials,
        coinsCount,
        cashKes: toCreatorCashKes(coinsCount),
      };
    });
  }, [weeklyLeaders, config.coinToKesRate, config.creatorSharePercent]);

  const selectWalletAction = (tab: 'deposit' | 'withdraw' | 'vip' | 'history' | 'split') => {
    setWalletActionTab(tab);
    window.setTimeout(() => {
      document.getElementById('vybe-wallet-view')?.scrollTo({
        top: 0,
        behavior: 'smooth',
      });
    }, 20);
  };

  const activeConsoleTitle =
    walletActionTab === 'deposit'
      ? 'Buy Coins'
      : walletActionTab === 'withdraw'
      ? 'Creator Earnings & Withdraw'
      : walletActionTab === 'vip'
      ? 'Unlock VIP Membership'
      : walletActionTab === 'split'
      ? 'Revenue Split & Coin Converter'
      : 'Transaction History';

  const renderDepositWithdrawConsole = () => (
    <div
      id="vybe-deposit-withdraw-hub"
      className="rounded-2xl bg-surface border border-white/10 overflow-hidden"
    >
      <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-obsidian/70 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {walletActionTab === 'deposit' && <Coins className="w-4 h-4 text-vybeCyan" />}
          {walletActionTab === 'withdraw' && <Download className="w-4 h-4 text-vybeCyan" />}
          {walletActionTab === 'vip' && <Crown className="w-4 h-4 text-vybeCyan" />}
          {walletActionTab === 'split' && <ArrowLeftRight className="w-4 h-4 text-vybeCyan" />}
          {walletActionTab === 'history' && <Clock className="w-4 h-4 text-vybeCyan" />}
          <h2 className="font-display font-bold text-sm sm:text-base text-white">
            {activeConsoleTitle}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setWalletActionTab(null)}
          className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/12 border border-white/10 text-[11px] font-bold text-zinc-200 inline-flex items-center gap-1 cursor-pointer transition"
        >
          <ArrowLeft className="w-3 h-3" />
          <span>Back to Wallet</span>
        </button>
      </div>
      <div className="p-4 sm:p-5">
        {walletActionTab === 'deposit' ? (
          <div id="vybe-coin-packages" className="space-y-5">
            {/* Step 1: 8 Official USD Coin Deposit Packages (100 VC = $1.00 USD) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">
                  1. Select Coin Deposit Package (USD)
                </span>
                <span className="text-[11px] text-vybeCyan font-mono">
                  {vcPerUsd} VC = $1.00 USD · Zero Auto Bonus
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {coinPackages.map((pkg) => {
                  const pkgBonus = pkg.bonusVc ?? 0;
                  const pkgTotal = pkg.totalVc ?? pkg.vc + pkgBonus;
                  const pkgUsd =
                    pkg.usd > 0
                      ? Math.round(pkg.usd * 100) / 100
                      : Math.round((pkg.kes / Math.max(1, config.kesPerUsd)) * 100) / 100;
                  const isSelected = selectedPackage?.id === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      disabled={checkoutLoading}
                      onClick={() => setSelectedPkgId(pkg.id)}
                      className={`p-3.5 rounded-xl bg-card border text-left transition cursor-pointer flex flex-col justify-between disabled:opacity-60 ${
                        isSelected
                          ? 'border-vybeCyan ring-1 ring-vybeCyan/50 bg-vybeCyan/10'
                          : pkg.popular
                          ? 'border-vybeCyan/40 hover:border-vybeCyan/70'
                          : 'border-white/10 hover:border-white/30'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 text-[11px] mb-1">
                          <span className="text-zinc-300 font-semibold truncate">{pkg.name}</span>
                          {pkg.popular && (
                            <span className="text-[10px] text-vybeCyan font-bold shrink-0">
                              Best Value
                            </span>
                          )}
                        </div>
                        <div className="font-display font-extrabold text-base text-white font-mono tabular-nums">
                          {pkgTotal.toLocaleString()} VC
                        </div>
                        <div className="text-[10px] text-zinc-400 font-mono tabular-nums mt-0.5">
                          {pkgBonus > 0 ? `${pkg.vc.toLocaleString()} + ${pkgBonus.toLocaleString()} bonus` : 'Standard Balance'}
                        </div>
                      </div>

                      <div className="mt-3 pt-2 border-t border-white/8 flex items-center justify-between gap-1 font-mono tabular-nums">
                        <span className="text-xs font-extrabold text-vybeCyan">
                          {formatUsdAmount(pkgUsd)}
                        </span>
                        <span className="text-[10px] text-zinc-400">
                          ~{formatKesCurrency(pkg.kes)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Payment Provider Selection (Paystack | PayPal) */}
            <div className="pt-4 border-t border-white/10">
              <div className="text-xs font-bold text-white mb-2">
                2. Select Payment Provider
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={checkoutLoading}
                  onClick={() => setPaymentMethod('paystack')}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-60 ${
                    paymentMethod === 'paystack'
                      ? 'bg-vybeCyan/10 border-vybeCyan'
                      : 'bg-card border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display font-bold text-sm text-white">
                        Paystack
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        M-Pesa · Visa · Mastercard (KES)
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-vybeCyan font-mono">
                      KES
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <PaystackBrandBadges />
                    <span className="text-[10px] text-zinc-400 mt-2">
                      {paystackConfigured ? 'Verified Gateway' : 'Server Checked'}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={checkoutLoading}
                  onClick={() => setPaymentMethod('paypal')}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-60 ${
                    paymentMethod === 'paypal'
                      ? 'bg-vybeCyan/10 border-vybeCyan'
                      : 'bg-card border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display font-bold text-sm text-white">
                        PayPal
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        PayPal Balance · Global Cards (USD eq.)
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-vybeCyan font-mono">
                      USD
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <PayPalBrandBadges />
                    <span className="text-[10px] text-zinc-400 mt-2">
                      {paypalConfigured ? 'Verified Alternative' : 'Alternative Rail'}
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Step 3: Total Payable Confirmation & Secure Redirect CTA */}
            {selectedPackage && (
              <div className="p-4 rounded-xl bg-[#0A0E16] border border-vybeCyan/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-zinc-400">Package Breakdown</span>
                  <span className="font-bold text-white font-mono">
                    {selectedPackage.vc.toLocaleString()} Base Coins
                    {(selectedPackage.bonusVc ?? 0) > 0
                      ? ` + ${(selectedPackage.bonusVc ?? 0).toLocaleString()} Bonus Coins`
                      : ''}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-zinc-400">Total Amount Payable</span>
                  <div className="text-right font-mono tabular-nums">
                    <span className="text-base font-extrabold text-vybeCyan">
                      {formatKesCurrency(selectedPackage.kes)}
                    </span>
                    {paymentMethod === 'paypal' && (
                      <span className="block text-[10px] text-zinc-400">
                        Charged as{' '}
                        {formatUsdAmount(
                          selectedPackage.usd > 0
                            ? Math.max(0.5, Math.round(selectedPackage.usd * 100) / 100)
                            : Math.max(
                                0.5,
                                Math.round((selectedPackage.kes / Math.max(1, config.kesPerUsd)) * 100) / 100
                              )
                        )}{' '}
                        USD via PayPal
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={checkoutLoading}
                  onClick={() =>
                    onStartCheckout(selectedPackage.id, 'coin_package', paymentMethod)
                  }
                  className={`w-full min-h-[46px] px-5 py-2.5 rounded-xl text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-60 cursor-pointer transition ${
                    paymentMethod === 'paypal'
                      ? 'bg-[#0070BA] hover:bg-[#005EA6] shadow-md shadow-[#0070BA]/25'
                      : 'vybe-gradient-bg'
                  }`}
                >
                  {checkoutLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        Redirecting to {paymentMethod === 'paypal' ? 'PayPal' : 'Paystack'} Checkout...
                      </span>
                    </>
                  ) : (
                    <span>
                      {paymentMethod === 'paypal'
                        ? `Pay Now with PayPal · ${formatUsdAmount(
                            selectedPackage.usd > 0
                              ? Math.max(0.5, Math.round(selectedPackage.usd * 100) / 100)
                              : Math.max(
                                  0.5,
                                  Math.round((selectedPackage.kes / Math.max(1, config.kesPerUsd)) * 100) / 100
                                )
                          )} USD →`
                        : `Pay Now with Paystack · ${formatKesCurrency(selectedPackage.kes)} →`}
                    </span>
                  )}
                </button>
              </div>
            )}

            {/* Custom USD Top-Up Amount + VIP Limit Request */}
            <form
              onSubmit={handleCustomTopUpSubmit}
              className="pt-4 border-t border-white/10 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="wallet-custom-topup-usd"
                  className="text-xs font-bold text-white"
                >
                  Or Enter Custom USD Deposit ($1 – ${effectiveMaxDepositUsd.toLocaleString()} USD)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[5, 15, 75, 250].map((presetUsd) => (
                    <button
                      key={presetUsd}
                      type="button"
                      disabled={checkoutLoading}
                      onClick={() => {
                        setCustomUsdInput(String(presetUsd));
                        setCustomTopUpError(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#141824] border border-white/10 hover:border-vybeCyan/50 text-[11px] font-mono font-bold text-zinc-200 cursor-pointer transition tabular-nums"
                    >
                      ${presetUsd} ({(presetUsd * vcPerUsd).toLocaleString()} VC)
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="wallet-custom-topup-usd"
                  type="number"
                  min={minDepositUsd}
                  max={effectiveMaxDepositUsd}
                  step="0.01"
                  value={customUsdInput}
                  onChange={(e) => {
                    setCustomUsdInput(e.target.value);
                    setCustomTopUpError(null);
                  }}
                  placeholder={`Enter USD ($${minDepositUsd} – $${effectiveMaxDepositUsd.toLocaleString()})`}
                  className="flex-1 min-h-[44px] bg-[#080A10] border border-white/15 rounded-xl px-3.5 py-2 text-sm text-white placeholder-zinc-500 font-mono tabular-nums focus:outline-none focus:border-vybeCyan"
                />
                <button
                  type="submit"
                  disabled={checkoutLoading}
                  className={`min-h-[44px] px-5 py-2 rounded-xl text-white font-extrabold text-xs sm:text-sm whitespace-nowrap cursor-pointer hover:brightness-110 disabled:opacity-60 transition shrink-0 ${
                    paymentMethod === 'paypal' ? 'bg-[#0070BA] hover:bg-[#005EA6]' : 'vybe-gradient-bg'
                  }`}
                >
                  {isCustomUsdValid
                    ? paymentMethod === 'paypal'
                      ? `Pay ${formatUsdAmount(parsedCustomUsd)} USD`
                      : `Pay ${formatKesCurrency(customApproxKes)} (${formatUsdAmount(parsedCustomUsd)})`
                    : 'Deposit Custom USD'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 font-mono tabular-nums">
                <span>
                  {isCustomUsdValid
                    ? `Credits ${customCreditsVc.toLocaleString()} VC · ~${formatKesCurrency(customApproxKes)}${
                        parsedCustomUsd > highValueReviewThresholdUsd
                          ? ' · Held for Admin Security Review'
                          : ''
                      }`
                    : `Min $${minDepositUsd.toFixed(2)} USD · Standard Max $${standardMaxUsd.toLocaleString()} USD (${vcPerUsd} VC/$1)`}
                </span>
                {onRequestVipLimit && (
                  <button
                    type="button"
                    onClick={() => setVipFormOpen((prev) => !prev)}
                    className="text-vybeCyan font-sans font-bold hover:underline cursor-pointer"
                  >
                    {effectiveMaxDepositUsd > standardMaxUsd
                      ? `VIP Limit Active: $${effectiveMaxDepositUsd.toLocaleString()}`
                      : 'Need >$500? Request VIP Limit'}
                  </button>
                )}
              </div>

              {customTopUpError && (
                <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/35 text-[11px] text-red-200">
                  {customTopUpError}
                </div>
              )}

              {vipFormOpen && onRequestVipLimit && (
                <div className="p-3.5 rounded-xl bg-[#0B0F19] border border-vybeCyan/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-vybeCyan" />
                      <span>VIP Higher Deposit Limit Request</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setVipFormOpen(false)}
                      className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="number"
                      min={standardMaxUsd + 1}
                      max={500000}
                      value={vipRequestedMaxUsd}
                      onChange={(e) => setVipRequestedMaxUsd(e.target.value)}
                      placeholder="Requested Max USD"
                      className="bg-obsidian border border-white/15 rounded-xl px-3 py-2 text-xs text-white font-mono"
                    />
                    <input
                      type="text"
                      value={vipReason}
                      onChange={(e) => setVipReason(e.target.value)}
                      placeholder="Reason (e.g. Live tournament gifting)"
                      className="sm:col-span-2 bg-obsidian border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] text-zinc-400">
                      Deposits above ${highValueReviewThresholdUsd.toLocaleString()} USD undergo Admin review before VC credit.
                    </span>
                    <button
                      type="button"
                      disabled={vipSubmitting}
                      onClick={handleSubmitVipLimitRequest}
                      className="px-3.5 py-1.5 rounded-xl bg-vybeCyan text-obsidian font-extrabold text-xs cursor-pointer disabled:opacity-50"
                    >
                      {vipSubmitting ? 'Submitting...' : 'Submit VIP Limit Request'}
                    </button>
                  </div>
                  {vipRequestFeedback && (
                    <div
                      className={`p-2 rounded-lg text-[11px] ${
                        vipRequestFeedback.ok
                          ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/30'
                          : 'bg-rose-500/15 text-rose-200 border border-rose-500/30'
                      }`}
                    >
                      {vipRequestFeedback.msg}
                    </div>
                  )}
                  {vipLimitRequests.length > 0 && (
                    <div className="pt-2 border-t border-white/10 space-y-1">
                      {vipLimitRequests.slice(0, 3).map((vr) => (
                        <div key={vr.id} className="flex items-center justify-between text-[11px] font-mono">
                          <span className="text-zinc-300">
                            Max ${vr.requestedMaxUsd.toLocaleString()} USD
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-bold capitalize ${
                              vr.status === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : vr.status === 'rejected'
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {vr.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="pt-2 border-t border-white/10 flex items-start gap-2 text-[11px] text-zinc-400">
                <Mail className="w-3.5 h-3.5 text-vybeCyan shrink-0 mt-0.5" />
                <span>
                  Purchased VC and Bonus VC are non-withdrawable virtual items. Payment or missing
                  coin issue? Email{' '}
                  <a
                    href={`mailto:${SUPPORT_EMAILS.payments}?subject=Vybe%20Connect%20Coin%20Purchase%20Support`}
                    className="text-vybeCyan font-semibold underline hover:text-white"
                  >
                    {SUPPORT_EMAILS.payments}
                  </a>
                </span>
              </div>
            </form>
          </div>
        ) : walletActionTab === 'withdraw' ? (
          /* CREATOR EARNINGS & WITHDRAW TAB (KES — M-Pesa, Kenyan Bank & PayPal) */
          <CreatorEarningsWithdrawalPanel
            compactHeader
            user={user}
            wallet={wallet}
            withdrawals={withdrawals}
            config={config}
            earningsDashboard={earningsDashboard}
            getAuthToken={getAuthToken}
            onRequestWithdrawal={onRequestWithdrawal}
            onSubmitKyc={onSubmitKyc}
            onReconcileWithdrawal={onReconcileWithdrawal}
            onOpenRevenueSplit={() => selectWalletAction('split')}
          />
        ) : walletActionTab === 'split' ? (
          /* REVENUE SPLIT & GIFT VALUATION ESTIMATOR TAB */
          <div className="space-y-5">
            {/* Live Recorded Creator Revenue Split Totals */}
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/10 rounded-xl border border-white/10 bg-[#090B10]">
              <div className="p-3">
                <div className="text-[11px] text-zinc-400">Your Creator Share ({config.creatorSharePercent}%)</div>
                <div className="font-mono font-bold text-sm text-vybeCyan tabular-nums mt-0.5">
                  {formatKesCurrency(giftIncomeKes)}
                </div>
                <div className="text-[10px] text-zinc-500 font-mono">
                  ~{formatUsdAmount(giftIncomeKes / usdRateKes)} USD
                </div>
              </div>
              <div className="p-3">
                <div className="text-[11px] text-zinc-400">Available Earnings</div>
                <div className="font-mono font-bold text-sm text-white tabular-nums mt-0.5">
                  {formatKesCurrency(availableEarningsKes)}
                </div>
                <div className="text-[10px] text-zinc-500 font-mono">
                  ~{formatUsdAmount(availableEarningsUsd)} USD
                </div>
              </div>
              <div className="p-3">
                <div className="text-[11px] text-zinc-400">Vybe Share ({config.platformSharePercent}%)</div>
                <div className="font-mono font-bold text-sm text-zinc-200 tabular-nums mt-0.5">
                  {formatKesCurrency(estimatedPlatformGiftRevenueKes)}
                </div>
                <div className="text-[10px] text-zinc-500 font-mono">
                  Platform fee on gifts
                </div>
              </div>
              <div className="p-3">
                <div className="text-[11px] text-zinc-400">Gift Reference Valuation</div>
                <div className="font-mono font-bold text-sm text-vybeCyan tabular-nums mt-0.5">
                  1 VC = {formatKesCurrency(coinToKesRate)}
                </div>
                <div className="text-[10px] text-zinc-500 font-mono">
                  $1 USD = {formatKesCurrency(usdRateKes)}
                </div>
              </div>
            </div>

            {/* Interactive Gift Valuation & 70/30 Split Estimator */}
            <div className="rounded-xl bg-card border border-white/10 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                    <ArrowLeftRight className="w-4 h-4 text-vybeCyan" />
                    <span>Gift Valuation &amp; {config.creatorSharePercent}/{config.platformSharePercent} Revenue Split Estimator</span>
                  </h3>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Preview exact {config.creatorSharePercent}% Creator / {config.platformSharePercent}% Vybe Connect KES splits from published gift valuations. Purchased VC &amp; Bonus VC cannot be converted directly into cash.
                  </p>
                </div>
                <div className="inline-flex items-center p-1 rounded-xl bg-obsidian border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setConverterMode('coins_to_cash');
                      setConverterInput(String(converterCoins || 1000));
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                      converterMode === 'coins_to_cash'
                        ? 'bg-vybePurple text-white'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    Gift VC → Valuation
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConverterMode('cash_to_coins');
                      setConverterInput(String(Math.round(converterCashKes || 1000)));
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                      converterMode === 'cash_to_coins'
                        ? 'bg-vybePurple text-white'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    Value (KES) → Gift VC
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[100, 500, 1000, 5000].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setConverterInput(String(val))}
                    className="px-2.5 py-1 rounded-lg bg-surface border border-white/10 hover:border-vybeCyan/50 text-[11px] font-mono font-bold text-zinc-200 cursor-pointer transition"
                  >
                    {converterMode === 'coins_to_cash' ? `${val.toLocaleString()} VC` : formatKesCurrency(val)}
                  </button>
                ))}
                {totalCoinsBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setConverterMode('coins_to_cash');
                      setConverterInput(String(totalCoinsBalance));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-vybeCyan/15 border border-vybeCyan/40 text-[11px] font-mono font-bold text-vybeCyan cursor-pointer transition"
                  >
                    Simulate Gift ({totalCoinsBalance.toLocaleString()} VC)
                  </button>
                )}
              </div>

              <div>
                <label
                  htmlFor="wallet-converter-input"
                  className="block text-[11px] font-semibold text-zinc-300 mb-1.5"
                >
                  {converterMode === 'coins_to_cash'
                    ? 'Enter Eligible Gift Amount (VC) to estimate creator earnings'
                    : 'Enter Gift Gross Valuation (KES) to see VC equivalent'}
                </label>
                <input
                  id="wallet-converter-input"
                  type="number"
                  min={0}
                  step="any"
                  value={converterInput}
                  onChange={(e) => setConverterInput(e.target.value)}
                  placeholder={converterMode === 'coins_to_cash' ? 'e.g. 1000 Coins' : 'e.g. 1000 KES'}
                  className="w-full min-h-[44px] bg-obsidian border border-white/15 rounded-xl px-3.5 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-vybeCyan"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-obsidian border border-white/10">
                  <div className="text-[11px] text-zinc-400">
                    {converterMode === 'coins_to_cash' ? 'Published Gift Value' : 'Equivalent Gift Coins'}
                  </div>
                  <div className="font-display font-extrabold text-xl text-white font-mono tabular-nums mt-0.5">
                    {converterMode === 'coins_to_cash'
                      ? formatKesCurrency(converterCashKes)
                      : `${converterCoins.toLocaleString()} Coins`}
                  </div>
                  <div className="text-[11px] text-vybeCyan font-mono mt-0.5">
                    {converterMode === 'coins_to_cash'
                      ? `~${formatUsdAmount(converterCashUsd)} USD · ${converterCoins.toLocaleString()} VC`
                      : `${formatKesCurrency(converterCashKes)} · ~${formatUsdAmount(converterCashUsd)} USD`}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-obsidian border border-vybeCyan/25 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-vybeCyan font-bold">
                      Creator ({config.creatorSharePercent}%)
                    </span>
                    <span className="text-zinc-400 font-bold">
                      Vybe ({config.platformSharePercent}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-800 overflow-hidden flex">
                    <div
                      className="h-full bg-vybeCyan"
                      style={{ width: `${config.creatorSharePercent}%` }}
                    />
                    <div
                      className="h-full bg-zinc-600"
                      style={{ width: `${config.platformSharePercent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono text-xs font-bold tabular-nums">
                    <span className="text-vybeCyan">
                      {formatKesCurrency(splitCreatorKes)} (~{formatUsdAmount(splitCreatorUsd)})
                    </span>
                    <span className="text-zinc-300">
                      {formatKesCurrency(splitPlatformKes)} (~{formatUsdAmount(splitPlatformUsd)})
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => selectWalletAction('withdraw')}
                  className="px-4 py-2 rounded-xl bg-vybePurple text-white font-extrabold text-xs cursor-pointer hover:brightness-110 transition"
                >
                  Withdraw Creator Earnings →
                </button>
                {onOpenCreatorCentre && (
                  <button
                    type="button"
                    onClick={onOpenCreatorCentre}
                    className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-bold text-zinc-200 cursor-pointer transition"
                  >
                    Open Full Creator Studio →
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : walletActionTab === 'vip' ? (
          /* VYBE PREMIUM (VYBE+) SUBSCRIPTIONS TAB */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-[#C084FC]" />
                  <span>VYBE PREMIUM (VYBE+)</span>
                </h3>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Ad-free experience, +5 daily Discover boosts, profile badge &amp; creator analytics · No coin bundles
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center p-1 rounded-xl bg-obsidian border border-white/10">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('paypal')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                      paymentMethod === 'paypal'
                        ? 'bg-[#A020F0] text-white'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    PayPal (Preferred)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('paystack')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                      paymentMethod === 'paystack'
                        ? 'bg-[#A020F0] text-white'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    Paystack (KES)
                  </button>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-white/10 text-[10px] font-semibold text-zinc-400">
                  Google Play Billing: Coming Soon
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {SUBSCRIPTION_PLANS.map((plan) => {
                const isActivePlan = user?.subscriptionTier === plan.id;
                const isAnnual = plan.billingCycle === 'annual';
                const usdPrice =
                  plan.priceUsd ?? Math.max(0.5, Math.round((plan.priceKes / 130) * 100) / 100);
                return (
                  <div
                    key={plan.id}
                    className={`rounded-xl p-4 border flex flex-col justify-between gap-4 ${
                      isAnnual
                        ? 'bg-[#120720] border-[#A020F0]/55'
                        : 'bg-card border-white/15'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] text-[#C084FC] font-semibold">
                          {plan.audience}
                        </div>
                        {isAnnual && plan.savingsKes ? (
                          <span className="px-2 py-0.5 rounded bg-[#A020F0] text-white text-[10px] font-extrabold font-mono tabular-nums">
                            Save KES {plan.savingsKes.toLocaleString()}
                          </span>
                        ) : null}
                      </div>
                      <div className="font-display font-bold text-base text-white mt-0.5">
                        {plan.name}
                      </div>
                      <div className="font-mono font-extrabold text-xl text-white mt-1.5 tabular-nums">
                        KES {plan.priceKes.toLocaleString()}
                        <span className="text-[11px] font-sans font-normal text-zinc-400">
                          {' '}/ {isAnnual ? 'year' : 'month'} (~${usdPrice.toFixed(2)} USD)
                        </span>
                      </div>
                      <ul className="space-y-1.5 mt-3">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-1.5 text-[11px] text-zinc-300">
                            <Check className="w-3.5 h-3.5 text-[#C084FC] shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={isActivePlan}
                      onClick={() => onStartCheckout(plan.id, 'subscription', paymentMethod)}
                      className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold transition ${
                        isActivePlan
                          ? 'bg-[#1D0B33] text-[#E9D5FF] border border-[#A020F0]/40 cursor-default'
                          : isAnnual
                          ? 'bg-[#A020F0] text-white cursor-pointer hover:bg-[#8E18D8]'
                          : 'bg-white text-black cursor-pointer hover:bg-zinc-200'
                      }`}
                    >
                      {isActivePlan
                        ? 'Current VYBE+ Plan'
                        : `Subscribe via ${paymentMethod === 'paypal' ? 'PayPal' : 'Paystack'}`}
                    </button>
                  </div>
                );
              })}
            </div>

            {onOpenPremium && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onOpenPremium}
                  className="text-xs font-bold text-[#C084FC] hover:underline cursor-pointer"
                >
                  Open Full VYBE+ Membership &amp; Theme Studio →
                </button>
              </div>
            )}
          </div>
        ) : (
          /* HISTORY TAB */
          renderLedgerPanel(true)
        )}
      </div>
    </div>
  );

  const renderLedgerPanel = (compact: boolean) => {
    const emptyReset = () => {
      setLedgerSearch('');
      setLedgerTab('all');
    };

    return (
      <div className="rounded-2xl bg-[#0D1018] border border-white/10 overflow-hidden">
        {/* Ledger Header & CSV Export */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#0A0D14] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-sm text-white">
              Transaction History
            </h2>
            <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
              {transactions.length} transactions · {withdrawals.length} withdrawals
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportLedgerCsv}
            className="px-3 py-1.5 min-h-[34px] rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/10 text-[11px] font-bold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-vybeCyan" />
            <span>Export CSV</span>
          </button>
        </div>

        {/* 2-Cell Cashflow Summary */}
        <div className="grid grid-cols-2 divide-x divide-white/10 border-b border-white/10 bg-[#090B10]">
          <div className="px-4 py-3">
            <div className="text-[11px] text-zinc-400">Successful Purchases</div>
            <div className="font-mono font-bold text-sm text-amber-300 tabular-nums mt-0.5">
              {ledgerMetrics.topUpVc.toLocaleString()} Coins
            </div>
            <div className="text-[10px] text-zinc-500 font-mono tabular-nums">
              {formatKesCurrency(ledgerMetrics.topUpKes)}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] text-zinc-400">Withdrawals</div>
            <div className="font-mono font-bold text-sm text-emerald-400 tabular-nums mt-0.5">
              {formatKesCurrency(ledgerMetrics.totalPayoutKes)}
            </div>
            <div className="text-[10px] text-zinc-500 font-mono tabular-nums">
              {withdrawals.length} request{withdrawals.length === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        {/* Search & Filter Tabs */}
        <div className="p-3.5 sm:px-5 border-b border-white/10 space-y-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={ledgerSearch}
              onChange={(e) => setLedgerSearch(e.target.value)}
              placeholder="Search reference, provider, status..."
              aria-label="Search transaction history"
              className="w-full min-h-[38px] bg-[#080A10] border border-white/12 rounded-xl py-1.5 pl-9 pr-8 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
            />
            {ledgerSearch && (
              <button
                type="button"
                onClick={() => setLedgerSearch('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'purchases', label: 'Coin Deposits' },
                ...(config.giftsVisible
                  ? [{ id: 'gifts' as const, label: 'Gifts & Earnings' }]
                  : []),
                { id: 'payouts', label: 'Withdrawals' },
                { id: 'ledger', label: `Audit Ledger (${walletLedger.length})` },
                { id: 'issues', label: 'Failed / Pending' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setLedgerTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                  ledgerTab === t.id
                    ? 'bg-vybePurple text-white'
                    : 'bg-card text-zinc-300 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Ledger Rows */}
        {ledgerTab === 'ledger' ? (
          walletLedger.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-zinc-400">
              No immutable wallet ledger entries recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-white/8 max-h-[540px] overflow-y-auto no-scrollbar">
              {walletLedger.map((entry) => (
                <div
                  key={entry.id}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.02] transition"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {entry.entryType.replace(/_/g, ' ')} ·{' '}
                      <span className="text-vybeCyan">{entry.walletBucket.replace('_', ' ')}</span>
                    </div>
                    <div className="text-[11px] text-zinc-400 font-mono truncate">
                      {entry.reference || entry.id} · {entry.createdAt}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div
                      className={`text-xs font-bold ${
                        entry.deltaAmount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {entry.deltaAmount >= 0 ? '+' : ''}
                      {entry.walletBucket === 'creator_earnings'
                        ? formatKesCurrency(entry.deltaAmount)
                        : `${formatVc(entry.deltaAmount)} VC`}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      Bal:{' '}
                      {entry.walletBucket === 'creator_earnings'
                        ? formatKesCurrency(entry.balanceAfter)
                        : `${formatVc(entry.balanceAfter)} VC`}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : ledgerTab === 'payouts' && filteredTransactions.length === 0 ? (
          filteredWithdrawals.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2">
              <p className="text-xs text-zinc-400">
                {ledgerSearch
                  ? 'No withdrawal requests match your search.'
                  : 'No withdrawal requests yet.'}
              </p>
              <button
                type="button"
                onClick={() => selectWalletAction('withdraw')}
                className="text-[11px] font-bold text-emerald-400 hover:underline cursor-pointer"
              >
                Open Withdraw Form →
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/8 max-h-[540px] overflow-y-auto no-scrollbar">
              {filteredWithdrawals.map((w) => (
                <div
                  key={w.id}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.02] transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/12 text-emerald-400 flex items-center justify-center shrink-0">
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        Withdrawal · {w.channel.toUpperCase()} ({w.destination})
                      </div>
                      <div className="text-[11px] text-zinc-400 font-mono truncate">
                        {w.reference} · {w.createdAt}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-emerald-400 font-mono tabular-nums">
                      {formatKesCurrency(w.amountKes)}
                    </div>
                    <span
                      className={`inline-block mt-0.5 px-2 py-0.5 rounded border text-[10px] font-bold ${statusBadgeClass(
                        w.status
                      )}`}
                    >
                      {formatClearStatus(w.status)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : filteredTransactions.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-2">
            <p className="text-xs text-zinc-400">
              {ledgerSearch
                ? 'No transactions match your search.'
                : 'No transactions recorded yet. Buy coins or receive creator gifts to get started.'}
            </p>
            {(ledgerSearch || ledgerTab !== 'all') && (
              <button
                type="button"
                onClick={emptyReset}
                className="text-[11px] font-bold text-vybeCyan hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : compact ? (
          <div className="divide-y divide-white/8 max-h-[540px] overflow-y-auto no-scrollbar">
            {filteredTransactions.map((tx) => {
              const desc = config.giftsVisible
                ? tx.description
                : tx.txType === 'gift_sent' || tx.txType === 'gift_received'
                ? 'Platform transaction'
                : tx.description;
              const isCredit =
                tx.txType === 'coin_purchase' ||
                tx.txType === 'gift_received' ||
                tx.txType === 'creator_earning' ||
                tx.txType === 'bonus_credit';
              const displayCoins = (tx.amountVc || 0) + (tx.bonusVc || 0);
              return (
                <div
                  key={tx.id}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.02] transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        tx.status === 'failed' || tx.status === 'cancelled'
                          ? 'bg-rose-500/15 text-rose-400'
                          : isCredit
                          ? 'bg-vybeCyan/12 text-vybeCyan'
                          : 'bg-white/[0.05] text-zinc-300'
                      }`}
                    >
                      {tx.status === 'failed' || tx.status === 'cancelled' ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : isCredit ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{desc}</div>
                      <div className="text-[11px] text-zinc-400 font-mono truncate">
                        {tx.reference} · {tx.provider} · {tx.createdAt}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="text-xs font-bold text-white">
                      {tx.amountKes > 0
                        ? formatKesCurrency(tx.amountKes)
                        : `${displayCoins.toLocaleString()} Coins`}
                    </div>
                    <div className="flex items-center justify-end gap-1.5 mt-0.5">
                      {displayCoins > 0 && tx.amountKes > 0 && (
                        <span className="text-[10px] text-amber-300">
                          {displayCoins.toLocaleString()} VC
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[9px] font-sans font-bold ${statusBadgeClass(
                          tx.status
                        )}`}
                      >
                        {formatClearStatus(tx.status)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Full-Width Desktop Tabular Statement for Stacked View */
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[11px] font-semibold text-zinc-400 bg-[#0A0D14]">
                  <th className="py-2.5 px-4">Transaction</th>
                  <th className="py-2.5 px-3">Reference</th>
                  <th className="py-2.5 px-3">Rail</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-xs">
                {filteredTransactions.map((tx) => {
                  const desc = config.giftsVisible
                    ? tx.description
                    : tx.txType === 'gift_sent' || tx.txType === 'gift_received'
                    ? 'Platform transaction'
                    : tx.description;
                  return (
                    <tr key={tx.id} className="hover:bg-white/[0.02] transition">
                      <td className="py-3 px-4 font-semibold text-white max-w-[260px] truncate">
                        {desc}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                        {tx.reference}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-zinc-300 capitalize whitespace-nowrap">
                        {tx.provider}
                      </td>
                      <td className={`py-3 px-3 text-[11px] font-semibold capitalize whitespace-nowrap ${statusToneClass(tx.status)}`}>
                        {tx.status}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                        {tx.createdAt}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="font-bold text-vybeCyan">
                          {tx.amountVc > 0
                            ? `${tx.amountVc.toLocaleString()} VC`
                            : `${formatUsdAmount(tx.usdAmount ?? internalUnitToUsd(tx.amountKes, config))} USD`}
                        </span>
                        {tx.usdAmount !== undefined && tx.usdAmount > 0 && tx.amountVc > 0 && (
                          <span className="block text-[10px] text-zinc-500">
                            {formatUsdAmount(tx.usdAmount)} USD
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  const renderGiftMarketplace = () => {
    if (!config.giftsVisible) return null;
    return (
      <div className="rounded-2xl bg-[#0D1018] border border-white/10 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 text-vybeCyan" />
            <div>
              <h2 className="font-display font-bold text-sm text-white">
                VYBE PREMIUM GIFT STORE ({visibleGifts.length} Active Gifts · {activeCategories.length} Categories)
              </h2>
              <p className="text-[11px] text-zinc-400">
                100 VC to 50,000 VC ($1.00 – $500.00 USD) · {config.creatorSharePercent}% Creator Share / {config.platformSharePercent}% Platform Share
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="gift-recipient-select" className="text-xs text-zinc-400">
              Recipient:
            </label>
            <select
              id="gift-recipient-select"
              value={recipientHandle}
              onChange={(e) => setRecipientHandle(e.target.value)}
              className="bg-obsidian border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-vybeCyan"
            >
              {TOP_CREATORS.map((c) => (
                <option key={c.handle} value={c.handle}>
                  {c.handle}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Funding Source + Quantity Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="grid grid-cols-2 gap-1.5 bg-obsidian p-1 rounded-xl border border-white/10">
            <button
              type="button"
              onClick={() => setFundingSource('purchased')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                fundingSource === 'purchased'
                  ? 'bg-vybePurple text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              Paid: {wallet.purchasedCoins.toLocaleString()} VC
            </button>
            <button
              type="button"
              onClick={() => setFundingSource('bonus')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                fundingSource === 'bonus'
                  ? 'bg-vybePurple text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              Bonus: {bonusCoins.toLocaleString()} VC
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 bg-obsidian px-3 py-1.5 rounded-xl border border-white/10">
            <span className="text-xs text-zinc-400 font-semibold">Quantity:</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 5, 10].map((qOpt) => (
                <button
                  key={qOpt}
                  type="button"
                  onClick={() => setQuantity(qOpt)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer ${
                    quantity === qOpt
                      ? 'bg-vybePurple text-white'
                      : 'bg-card text-zinc-300 hover:text-white'
                  }`}
                >
                  {qOpt}x
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={99}
                aria-label="Gift quantity"
                value={quantity}
                onChange={(e) =>
                  setQuantity(Math.max(1, Math.min(99, Math.floor(Number(e.target.value) || 1))))
                }
                className="w-12 bg-[#141824] border border-white/10 rounded-lg px-1.5 py-1 text-xs text-white font-mono text-center"
              />
            </div>
          </div>
        </div>

        {/* Quick Bundles */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <span className="text-[11px] font-bold text-zinc-400 shrink-0">Quick Bundles:</span>
          {GIFT_BUNDLE_PRESETS.map((bundle) => {
            const matched = giftCatalog.find((g) => g.id === bundle.giftId && g.active);
            if (!matched) return null;
            return (
              <button
                key={bundle.id}
                type="button"
                onClick={() => {
                  setQuantity(bundle.quantity);
                  setPreviewGift(matched);
                }}
                className="px-2.5 py-1 rounded-xl bg-surface border border-white/10 hover:border-vybeCyan/50 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition shrink-0"
              >
                <span>{matched.emoji}</span>
                <span>{bundle.label}</span>
                <span className="text-vybeCyan font-mono text-[10px]">
                  {(matched.costVc * bundle.quantity).toLocaleString()} VC
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={giftSearch}
              onChange={(e) => setGiftSearch(e.target.value)}
              placeholder="Search love, party, luxury, music, achievements..."
              className="w-full bg-[#080A10] border border-white/10 rounded-xl py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
            />
          </div>

          <select
            aria-label="Filter by rarity"
            value={rarityFilter}
            onChange={(e) => setRarityFilter(e.target.value as 'All' | GiftRarity)}
            className="bg-[#080A10] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan cursor-pointer"
          >
            <option value="All">All Value Tiers</option>
            {GIFT_VALUE_TIERS.map((t) => (
              <option key={t.tier} value={t.tier}>
                {t.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by animation level"
            value={levelFilter}
            onChange={(e) => {
              const v = e.target.value;
              setLevelFilter(v === 'All' ? 'All' : (Number(v) as GiftAnimationLevel));
            }}
            className="bg-[#080A10] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan cursor-pointer"
          >
            <option value="All">All Levels (L1–L5)</option>
            <option value="1">Level 1 · Floating</option>
            <option value="2">Level 2 · Animated</option>
            <option value="3">Level 3 · Sound FX</option>
            <option value="4">Level 4 · Full-Screen</option>
            <option value="5">Level 5 · Cosmic</option>
          </select>
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setGiftCategory('All')}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer transition shrink-0 ${
              giftCategory === 'All'
                ? 'bg-vybePurple text-white font-bold'
                : 'bg-card border border-white/10 text-zinc-300 hover:text-white'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setGiftCategory('Favorites')}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer transition shrink-0 ${
              giftCategory === 'Favorites'
                ? 'bg-vybePurple text-white font-bold'
                : 'bg-card border border-white/10 text-zinc-300 hover:text-white'
            }`}
          >
            ★ Favorites ({favoriteGiftIds.length})
          </button>
          {activeCategories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setGiftCategory(c.name)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer transition shrink-0 ${
                giftCategory === c.name
                  ? 'bg-vybePurple text-white font-bold'
                  : 'bg-card border border-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              {c.icon} {c.name}
            </button>
          ))}
        </div>

        {/* Interactive 3D Gift Preview Card Before Sending */}
        {previewGift && storePreviewSplit && (
          <div className="p-4 rounded-xl bg-card border border-vybeCyan/45 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <div className="w-[140px] shrink-0">
                <Suspense fallback={<GiftArtwork gift={previewGift} size="md" showTierBadge />}>
                  <LazyGift3DPreview gift={previewGift} height={140} />
                </Suspense>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold text-white truncate">
                  {previewGift.name} · L{previewGift.animationLevel || 1} ({previewGift.soundEffect})
                </div>
                <div className="text-xs text-zinc-300 mt-0.5">
                  To <span className="text-vybeCyan font-bold">{recipientHandle}</span> ·{' '}
                  {quantity}x × {previewGift.costVc.toLocaleString()} VC ={' '}
                  <span className="text-vybeCyan font-mono font-bold">
                    {storePreviewSplit.totalVc.toLocaleString()} VC
                  </span>
                </div>
                <div className="text-[11px] text-zinc-300 font-mono mt-0.5">
                  {fundingSource === 'bonus'
                    ? 'Bonus Coin Send · Non-cashable ($0.00 USD Commission)'
                    : `Creator (${config.creatorSharePercent}%): ${formatKesAmount(storePreviewSplit.creatorShareKes, config)} · Vybe Connect (${config.platformSharePercent}%): ${formatKesAmount(storePreviewSplit.platformShareKes, config)}`}
                </div>
                {isStorePreviewMinorBlocked && (
                  <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-rose-300">
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>18+ Age Verification Required for Luxury gifts or sends over 500 VC</span>
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 justify-end">
              <button
                type="button"
                onClick={() => setPreviewGift(null)}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-zinc-300 cursor-pointer"
              >
                Dismiss
              </button>
              <button
                type="button"
                disabled={isStorePreviewMinorBlocked || activeFundingBalance < storePreviewSplit.totalVc}
                onClick={() => {
                  const gid = previewGift.id;
                  setPreviewGift(null);
                  onSendGiftFromStore(gid, recipientHandle, { quantity, fundingSource });
                }}
                className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                  !isStorePreviewMinorBlocked && activeFundingBalance >= storePreviewSplit.totalVc
                    ? 'vybe-gradient-bg text-white cursor-pointer hover:brightness-110'
                    : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                }`}
              >
                {isStorePreviewMinorBlocked
                  ? '18+ Required'
                  : activeFundingBalance >= storePreviewSplit.totalVc
                  ? `Send ${quantity}x to ${recipientHandle}`
                  : 'Insufficient Balance'}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[500px] overflow-y-auto no-scrollbar pr-1">
          {visibleGifts.map((g) => {
            const val = formatGiftValuation(g.costVc * quantity, config);
            const needsConfirm = g.costVc * quantity >= config.highValueConfirmVc;
            const isFav = favSet.has(g.id);
            const isSelected = previewGift?.id === g.id;
            return (
              <div
                key={g.id}
                className={`relative p-3.5 rounded-xl bg-card border flex flex-col items-center text-center transition ${
                  isSelected
                    ? 'border-vybeCyan ring-1 ring-vybeCyan/40'
                    : 'border-white/10 hover:border-vybeCyan/60'
                }`}
              >
                {onToggleFavorite && (
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(g.id)}
                    aria-label={isFav ? `Unfavorite ${g.name}` : `Favorite ${g.name}`}
                    className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/50 flex items-center justify-center cursor-pointer hover:scale-110 transition z-10"
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        isFav ? 'text-amber-300 fill-amber-300' : 'text-zinc-400'
                      }`}
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewGift(g)}
                  className="w-full flex flex-col items-center cursor-pointer active:scale-95 transition"
                >
                  <GiftArtwork gift={g} size="md" showTierBadge />
                  <span className="text-xs font-bold text-white mt-2 line-clamp-1">
                    {g.name}
                  </span>
                  <span className="text-[10px] text-zinc-400 line-clamp-1">
                    {g.rarity} · L{g.animationLevel || 1}
                  </span>
                  <span className="text-xs font-extrabold text-amber-300 mt-1.5 font-mono tabular-nums">
                    {(g.costVc * quantity).toLocaleString()} VC
                  </span>
                  <span className="text-[10px] text-zinc-300 font-mono tabular-nums">
                    {val.formattedUsd} USD
                  </span>
                  {needsConfirm && (
                    <span className="text-[10px] text-vybeCyan mt-1">
                      Extra Confirmation
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <section
      id="vybe-wallet-view"
      className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-4 pb-24 lg:pb-8 px-4 lg:px-8"
    >
      <div
        className={`mx-auto space-y-5 ${
          mode === 'wallet' && walletActionTab === null
            ? 'max-w-2xl'
            : mode === 'wallet'
            ? 'max-w-3xl'
            : 'max-w-6xl'
        }`}
      >
        {/* Back button + Section Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {(onBack || (mode === 'wallet' && walletActionTab !== null)) && (
              <button
                type="button"
                onClick={() => {
                  if (mode === 'wallet' && walletActionTab !== null) {
                    setWalletActionTab(null);
                  } else {
                    onBack?.();
                  }
                }}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs font-bold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{mode === 'wallet' && walletActionTab !== null ? 'Wallet' : 'Back'}</span>
              </button>
            )}
            <div>
              <h1 className="font-display font-extrabold text-lg lg:text-2xl text-white">
                {mode === 'giftstore' && config.giftsVisible
                  ? 'THE VYBE ANIMAL KINGDOM & Coin Shop'
                  : mode === 'wallet' && walletActionTab !== null
                  ? activeConsoleTitle
                  : 'VYBE CONNECT Wallet'}
              </h1>
              <p className="text-[11px] text-zinc-400 mt-0.5 font-mono tabular-nums">
                {user?.uid
                  ? 'Live Database Wallet · Server-Verified Payments'
                  : 'Sign in to sync your live coin balance & payments'}
              </p>
            </div>
          </div>
        </div>

        {/* Real-Time Payment Status Banner (Paystack / PayPal return & retry) */}
        {paymentStatusBanner && (
          <div
            className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
              paymentStatusBanner.status === 'successful'
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-100'
                : paymentStatusBanner.status === 'pending' || paymentStatusBanner.status === 'verifying'
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-100'
                : 'bg-rose-500/10 border-rose-500/40 text-rose-100'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              {paymentStatusBanner.status === 'verifying' ? (
                <Loader2 className="w-5 h-5 text-vybeCyan animate-spin shrink-0 mt-0.5" />
              ) : paymentStatusBanner.status === 'successful' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : paymentStatusBanner.status === 'pending' ? (
                <Clock className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-white">
                  {paymentStatusBanner.title}
                </div>
                <p className="text-xs text-zinc-200 mt-0.5">{paymentStatusBanner.message}</p>
                {paymentStatusBanner.reference && (
                  <div className="text-[11px] font-mono text-zinc-400 mt-1">
                    Ref: {paymentStatusBanner.reference} · Provider:{' '}
                    {paymentStatusBanner.provider.toUpperCase()}
                  </div>
                )}
                {(paymentStatusBanner.status === 'pending' ||
                  paymentStatusBanner.status === 'failed' ||
                  paymentStatusBanner.status === 'cancelled') && (
                  <div className="text-[11px] text-zinc-300 mt-1">
                    Payment support:{' '}
                    <a
                      href={`mailto:${SUPPORT_EMAILS.payments}?subject=Vybe%20Connect%20Payment%20Support%20(${encodeURIComponent(
                        paymentStatusBanner.reference || 'Checkout'
                      )})`}
                      className="text-vybeCyan font-semibold underline hover:text-white"
                    >
                      {SUPPORT_EMAILS.payments}
                    </a>
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {paymentStatusBanner.status === 'pending' &&
                paymentStatusBanner.reference &&
                onRetryPaymentVerification && (
                  <button
                    type="button"
                    onClick={() => onRetryPaymentVerification(paymentStatusBanner.reference!)}
                    className="px-3 py-1.5 rounded-xl bg-amber-400 text-obsidian font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Verification</span>
                  </button>
                )}
              {onDismissPaymentBanner && (
                <button
                  type="button"
                  onClick={onDismissPaymentBanner}
                  aria-label="Dismiss payment notification"
                  className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {mode === 'giftstore' && config.giftsVisible ? (
          <div className="space-y-5">
            {walletActionTab !== null && renderDepositWithdrawConsole()}
            {renderGiftMarketplace()}
          </div>
        ) : walletActionTab !== null ? (
          /* DEDICATED ACTION SCREEN (Buy Coins / Withdraw / Go VIP / History) */
          <div className="space-y-4">
            {renderDepositWithdrawConsole()}
          </div>
        ) : (
          /* CLEAN WALLET DASHBOARD (Coins stay inside the Buy Coins button on top) */
          <div className="space-y-4">
            {/* 1. VYBE CONNECT Wallet Hero Card */}
            <div className="rounded-2xl p-5 border border-vybeCyan/25 bg-gradient-to-br from-card via-surface to-obsidian shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-semibold text-sm text-zinc-200">
                  VYBE CONNECT Wallet
                </span>
                <button
                  type="button"
                  onClick={() => setHowItWorksOpen((prev) => !prev)}
                  aria-expanded={howItWorksOpen}
                  aria-label="Toggle wallet exchange rules"
                  className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white transition cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              </div>

              {howItWorksOpen && (
                <div className="mt-3 p-3 rounded-xl bg-black/35 border border-white/10 text-[11px] text-zinc-300 space-y-1">
                  <div>
                    • Official Exchange Rate: {vcPerUsd} VC = $1.00 USD ($0.01/VC · ~{formatKesCurrency(config.coinToKesRate)}/VC)
                  </div>
                  <div>
                    • Purchased VC: {formatVc(wallet.purchasedCoins)} VC ({formatUsdAmount(vcToUsd(wallet.purchasedCoins, config))} USD · Non-withdrawable)
                  </div>
                  <div>
                    • Bonus VC: {formatVc(bonusCoins)} VC ({formatUsdAmount(vcToUsd(bonusCoins, config))} USD · Promo · Non-withdrawable)
                  </div>
                  <div>
                    • Creator Earnings: {formatUsdAmount(availableEarningsUsd)} USD ({formatKesCurrency(availableEarningsKes)}) · Withdrawable via M-Pesa, Kenyan Bank &amp; PayPal
                  </div>
                  <div>
                    • Creator Revenue Share: {config.creatorSharePercent}% Creator / {config.platformSharePercent}% Vybe Connect (Gifts &amp; Paid Calls)
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
                <div className="p-3 rounded-xl bg-black/25 border border-white/8">
                  <div className="text-[11px] text-zinc-400">Purchased VC</div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <Coins className="w-4 h-4 text-vybeCyan shrink-0" />
                    <span className="font-display font-extrabold text-xl text-white font-mono tabular-nums leading-none">
                      {formatVc(wallet.purchasedCoins)}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-400 font-mono mt-1">
                    {formatUsdAmount(vcToUsd(wallet.purchasedCoins, config))} USD · Non-withdrawable
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-black/25 border border-white/8">
                  <div className="text-[11px] text-zinc-400">Bonus VC</div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="font-display font-extrabold text-xl text-amber-300 font-mono tabular-nums leading-none">
                      {formatVc(bonusCoins)}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-400 font-mono mt-1">
                    {formatUsdAmount(vcToUsd(bonusCoins, config))} USD · Promo · Non-withdrawable
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-black/25 border border-emerald-500/25">
                  <div className="text-[11px] text-emerald-300">Creator Cash Earnings</div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <Wallet className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="font-display font-extrabold text-xl text-emerald-400 font-mono tabular-nums leading-none">
                      {formatUsdAmount(availableEarningsUsd)}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-1 font-mono tabular-nums">
                    {formatKesCurrency(availableEarningsKes)} · Withdrawable
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-zinc-300">Payment status</span>
                {latestPayment ? (
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-bold ${statusBadgeClass(
                      latestPayment.paymentStatus
                    )}`}
                  >
                    {formatClearStatus(latestPayment.paymentStatus)} ·{' '}
                    {latestPayment.provider.toUpperCase()} ({formatKesCurrency(latestPayment.amountKes)})
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-zinc-400">
                    No recent gateway checkouts
                  </span>
                )}
              </div>
            </div>

            {/* 2. Top 4 Quick Action Tiles (Only One Buy Coins — opens all coins when tapped) */}
            <div className="grid grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => selectWalletAction('deposit')}
                className="min-h-[84px] rounded-2xl p-2.5 border bg-card border-white/10 hover:border-vybeCyan/60 hover:bg-surface flex flex-col items-center justify-center gap-2 transition cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-vybeCyan/15 flex items-center justify-center text-vybeCyan">
                  <Coins className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-semibold text-zinc-100 whitespace-nowrap">
                  Buy Coins
                </span>
              </button>

              <button
                type="button"
                onClick={() => selectWalletAction('withdraw')}
                className="min-h-[84px] rounded-2xl p-2.5 border bg-card border-white/10 hover:border-vybeCyan/60 hover:bg-surface flex flex-col items-center justify-center gap-2 transition cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-vybeCyan/15 flex items-center justify-center text-vybeCyan">
                  <Download className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-semibold text-zinc-100 whitespace-nowrap">
                  Withdraw
                </span>
              </button>

              <button
                type="button"
                onClick={() => selectWalletAction('vip')}
                className="min-h-[84px] rounded-2xl p-2.5 border bg-card border-white/10 hover:border-vybeCyan/60 hover:bg-surface flex flex-col items-center justify-center gap-2 transition cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-vybeCyan/15 flex items-center justify-center text-vybeCyan">
                  <Crown className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-semibold text-zinc-100 whitespace-nowrap">
                  Go VIP
                </span>
              </button>

              <button
                type="button"
                onClick={() => selectWalletAction('history')}
                className="min-h-[84px] rounded-2xl p-2.5 border bg-card border-white/10 hover:border-vybeCyan/60 hover:bg-surface flex flex-col items-center justify-center gap-2 transition cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-vybeCyan/15 flex items-center justify-center text-vybeCyan">
                  <Clock className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-semibold text-zinc-100 whitespace-nowrap">
                  History
                </span>
              </button>
            </div>

            {/* 3. Gift Valuation & 70/30 Revenue Split Estimator */}
            <div className="rounded-2xl bg-surface border border-white/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-vybeCyan shrink-0" />
                  <div>
                    <h2 className="font-display font-bold text-sm text-white">
                      Gift Valuation &amp; {config.creatorSharePercent}/{config.platformSharePercent} Split Estimator
                    </h2>
                    <p className="text-[10px] text-zinc-400">
                      1 VC = {formatKesCurrency(coinToKesRate)} published gift ref · Purchased &amp; Bonus VC cannot convert to cash
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => selectWalletAction('split')}
                  className="text-xs font-semibold text-vybeCyan hover:underline cursor-pointer"
                >
                  Revenue Split →
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  step="any"
                  aria-label="Coins to convert to real money"
                  value={converterInput}
                  onChange={(e) => {
                    setConverterMode('coins_to_cash');
                    setConverterInput(e.target.value);
                  }}
                  placeholder="Enter Coins (VC)"
                  className="flex-1 min-h-[40px] bg-[#080A10] border border-white/15 rounded-xl px-3 py-1.5 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-vybeCyan"
                />
                {totalCoinsBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setConverterMode('coins_to_cash');
                      setConverterInput(String(totalCoinsBalance));
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-amber-400/15 border border-amber-400/40 text-[11px] font-mono font-bold text-amber-300 whitespace-nowrap cursor-pointer"
                  >
                    My Coins
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
                <div className="p-2.5 rounded-xl bg-[#080A10] border border-white/10">
                  <div className="text-[10px] text-zinc-400">Real Money</div>
                  <div className="text-xs font-extrabold text-white mt-0.5">
                    {formatKesCurrency(converterCashKes)}
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    ~{formatUsdAmount(converterCashUsd)} USD
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#080A10] border border-emerald-500/25">
                  <div className="text-[10px] text-emerald-300">
                    Creator ({config.creatorSharePercent}%)
                  </div>
                  <div className="text-xs font-extrabold text-emerald-400 mt-0.5">
                    {formatKesCurrency(splitCreatorKes)}
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    ~{formatUsdAmount(splitCreatorUsd)} USD
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#080A10] border border-vybeCyan/25">
                  <div className="text-[10px] text-vybeCyan">
                    Vybe ({config.platformSharePercent}%)
                  </div>
                  <div className="text-xs font-extrabold text-vybeCyan mt-0.5">
                    {formatKesCurrency(splitPlatformKes)}
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    ~{formatUsdAmount(splitPlatformUsd)} USD
                  </div>
                </div>
              </div>
            </div>

            {/* 4. VYBE+ Premium Membership Banner */}
            <button
              type="button"
              onClick={() => (onOpenPremium ? onOpenPremium() : selectWalletAction('vip'))}
              className="w-full rounded-2xl p-3.5 sm:p-4 bg-gradient-to-r from-black via-[#160828] to-zinc-950 border border-[#A020F0]/40 hover:border-[#A020F0]/75 flex items-center justify-between gap-3 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-[#A020F0]/15 border border-[#A020F0]/40 flex items-center justify-center shrink-0">
                  <Crown className="w-5 h-5 text-[#C084FC]" />
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-white truncate">
                    {user?.subscriptionTier && user.subscriptionTier !== 'free'
                      ? `VYBE+ Active · ${
                          user.subscriptionTier === 'vybe_plus_annual'
                            ? 'Annual'
                            : user.subscriptionTier === 'vybe_plus_monthly'
                            ? 'Monthly'
                            : user.subscriptionTier.toUpperCase()
                        }`
                      : 'VYBE PREMIUM (VYBE+)'}
                  </div>
                  <div className="text-xs text-zinc-400 truncate mt-0.5">
                    Ad-free feeds, +5 daily Discover boosts &amp; analytics · KES 300/mo or KES 3,000/yr
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#C084FC] shrink-0" />
            </button>

            {/* 4. Recent Transactions Preview Card */}
            <div className="rounded-2xl bg-surface border border-white/10 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm text-white">
                  Recent Transactions
                </h2>
                <button
                  type="button"
                  onClick={() => selectWalletAction('history')}
                  className="text-xs font-semibold text-vybeCyan hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>
              {transactions.length === 0 ? (
                <p className="text-xs text-zinc-400 py-2">
                  No recent wallet transactions yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {transactions.slice(0, 4).map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-2 py-1.5 border-b border-white/5 last:border-b-0"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {tx.description}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-400 truncate">
                          {tx.reference} · {tx.createdAt}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-white font-mono">
                          {tx.amountKes > 0
                            ? formatKesCurrency(tx.amountKes)
                            : `${((tx.amountVc || 0) + (tx.bonusVc || 0)).toLocaleString()} VC`}
                        </div>
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusBadgeClass(
                            tx.status
                          )}`}
                        >
                          {formatClearStatus(tx.status)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 5. Top Earners This Week */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-vybeCyan shrink-0" />
                  <h2 className="font-display font-bold text-sm text-white">
                    Top Earners This Week
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenLeaderboard) {
                      onOpenLeaderboard();
                    } else {
                      setShowAllEarners((prev) => !prev);
                    }
                  }}
                  className="text-xs font-semibold text-vybeCyan hover:underline cursor-pointer whitespace-nowrap"
                >
                  {onOpenLeaderboard ? 'See all' : showAllEarners ? 'Show less' : 'See all'}
                </button>
              </div>

              <div className="space-y-2">
                {(showAllEarners ? topEarnersList : topEarnersList.slice(0, 3)).map((earner) => (
                  <div
                    key={earner.handle}
                    className="rounded-2xl bg-surface border border-white/10 px-3.5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-4 text-center text-xs font-bold text-vybeCyan font-mono tabular-nums shrink-0">
                        {earner.rank}
                      </span>
                      <div className="w-9 h-9 rounded-full bg-card border border-white/10 flex items-center justify-center text-xs font-bold text-vybeCyan shrink-0">
                        {earner.initials}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {earner.name}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <div className="flex items-center justify-end gap-1 text-xs font-bold text-white">
                        <Coins className="w-3.5 h-3.5 text-vybeCyan" />
                        <span>{earner.coinsCount.toLocaleString()} Coins</span>
                      </div>
                      <div className="text-[10px] text-vybeCyan mt-0.5">
                        {formatKesCurrency(earner.cashKes)} cash
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 6. Wallet Information & Help Section */}
            <div className="rounded-2xl bg-surface border border-white/10 overflow-hidden">
              <button
                type="button"
                onClick={() => setHelpAccordionOpen((prev) => !prev)}
                aria-expanded={helpAccordionOpen}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-white/[0.02]"
              >
                <div className="flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-vybeCyan shrink-0" />
                  <span className="font-display font-bold text-xs text-white">
                    Wallet Information &amp; Help
                  </span>
                </div>
                {helpAccordionOpen ? (
                  <ChevronUp className="w-4 h-4 text-zinc-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-zinc-400" />
                )}
              </button>
              {helpAccordionOpen && (
                <div className="px-4 pb-4 pt-1 border-t border-white/10 text-[11px] text-zinc-300 space-y-2 leading-relaxed">
                  <div>
                    <strong className="text-white">Verified Payments Only:</strong> Paystack (KES)
                    and PayPal checkouts are verified directly with the payment provider on our
                    server before any coins are added. Duplicate payment references are rejected
                    automatically.
                  </div>
                  <div>
                    <strong className="text-white">3 Separate Balances:</strong> Purchased VC and
                    promotional Bonus VC are non-withdrawable virtual items. Only Creator Earnings
                    (in KES) earned from eligible gifts and creator programs can be withdrawn via
                    M-Pesa, Kenyan Bank, or approved PayPal accounts.
                  </div>
                  <div>
                    <strong className="text-white">70/30 Creator Revenue Split:</strong> Creators
                    earn 70% of published paid gift value directly into their withdrawable Creator
                    Earnings (KES), and Vybe Connect receives 30%.
                  </div>
                  <div>
                    <strong className="text-white">Need Payment Support?</strong> If a completed
                    payment still shows Pending, wait a few seconds and click{' '}
                    <em>Retry Verification</em> or email{' '}
                    <a
                      href={`mailto:${SUPPORT_EMAILS.payments}?subject=Vybe%20Connect%20Payment%20Support`}
                      className="text-vybeCyan font-semibold underline hover:text-white"
                    >
                      {SUPPORT_EMAILS.payments}
                    </a>{' '}
                    with your transaction reference.
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/* ================= 2. CREATOR CENTRE VIEW (TIKTOK MULTI-STREAM USD) ================= */
interface CreatorCentreViewProps {
  embedded?: boolean;
  user: UserProfile;
  wallet: WalletState;
  posts: VybePost[];
  withdrawals: WithdrawalRecord[];
  config?: EconomyConfig;
  monetizationOverview?: MonetizationOverview | null;
  creatorGiftDashboard?: CreatorGiftDashboardData | null;
  earningsDashboard?: CreatorEarningsDashboardData | null;
  getAuthToken?: () => Promise<string | null>;
  onClaimRewards?: () => Promise<boolean | void> | void;
  onPromotePost?: (postId: string, tierId: string) => Promise<boolean | void> | void;
  onCreateShopItem?: (payload: {
    title: string;
    category: string;
    priceUsd: number;
    mediaEmoji: string;
  }) => Promise<boolean | void> | void;
  onPurchaseShopItem?: (itemId: string) => Promise<boolean | void> | void;
  onSubscribeFanClub?: (creatorHandle: string) => Promise<boolean | void> | void;
  onSubmitBrandDeal?: (campaignId: string, postId: string) => Promise<boolean | void> | void;
  onRequestWithdrawal: (
    payload: WithdrawalSubmitPayload
  ) => Promise<WithdrawalSubmitResult | boolean | void> | void;
  onSubmitKyc?: (payload: KycSubmitPayload) => Promise<{ ok: boolean; error?: string } | void>;
  onReconcileWithdrawal?: (reference: string) => Promise<void> | void;
  onOpenInsights?: () => void;
}

const PROMOTE_BOOST_OPTIONS = [
  { id: 'boost_starter', name: 'Starter Boost', vc: 650, usd: 5, estViews: 2500 },
  { id: 'boost_growth', name: 'Growth Boost', vc: 1950, usd: 15, estViews: 8500 },
  { id: 'boost_viral', name: 'Viral Surge', vc: 5200, usd: 40, estViews: 25000 },
] as const;

export function CreatorCentreView({
  embedded = false,
  user,
  wallet,
  posts,
  withdrawals,
  config = DEFAULT_ECONOMY_CONFIG,
  monetizationOverview = null,
  creatorGiftDashboard = null,
  earningsDashboard = null,
  getAuthToken,
  onClaimRewards,
  onPromotePost,
  onCreateShopItem,
  onPurchaseShopItem,
  onSubscribeFanClub,
  onSubmitBrandDeal,
  onRequestWithdrawal,
  onSubmitKyc,
  onReconcileWithdrawal,
  onOpenInsights,
}: CreatorCentreViewProps) {
  const myPosts = posts.filter((p) => p.isMine && p.status === 'published');
  const promotablePosts = myPosts.length > 0 ? myPosts : posts.filter((p) => p.status === 'published');

  const [grossExampleUsd, setGrossExampleUsd] = useState(100);
  const [streamTab, setStreamTab] = useState<'rewards' | 'promote' | 'shop' | 'brands'>('rewards');
  const [selectedPromoPostId, setSelectedPromoPostId] = useState(promotablePosts[0]?.id ?? '');
  const [selectedPromoTierId, setSelectedPromoTierId] = useState<string>('boost_starter');
  const [shopTitle, setShopTitle] = useState('');
  const [shopCategory, setShopCategory] = useState('Digital Kit');
  const [shopPriceUsd, setShopPriceUsd] = useState('9.99');
  const [selectedBrandPostId, setSelectedBrandPostId] = useState(promotablePosts[0]?.id ?? '');
  const [actionBusy, setActionBusy] = useState(false);

  const creatorShareUsd =
    Math.round(grossExampleUsd * (config.creatorSharePercent / 100) * 100) / 100;
  const platformFeeUsd =
    Math.round(grossExampleUsd * (config.platformSharePercent / 100) * 100) / 100;

  const isPayoutEligible = Boolean(user.ageVerified);
  const availableUsd = internalUnitToUsd(wallet.availableEarningsKes, config);
  const pendingUsd = internalUnitToUsd(wallet.pendingEarningsKes, config);
  const paidUsd = internalUnitToUsd(wallet.withdrawnKes, config);
  const totalMultiStreamUsd =
    monetizationOverview?.streamsUsd.totalEarned ??
    Math.round((availableUsd + pendingUsd + paidUsd) * 100) / 100;

  const activePromoPostId = selectedPromoPostId || promotablePosts[0]?.id || '';
  const activeBrandPostId = selectedBrandPostId || promotablePosts[0]?.id || '';

  const innerContent = (
    <div className={embedded ? 'space-y-6' : 'max-w-5xl mx-auto space-y-6'}>
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-display font-extrabold text-xl lg:text-2xl text-white">
              Creator Studio
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Multi-stream USD revenue engine (Gifts, RPM Views, Promote, Shop, Brand Deals &amp; Fan Club) for {user.handle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {onOpenInsights && (
              <button
                type="button"
                onClick={onOpenInsights}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-card border border-white/10 hover:border-vybeCyan/50 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <BarChart3 className="w-3.5 h-3.5 text-vybeCyan" />
                <span>Analytics &amp; Insights</span>
              </button>
            )}
            <span className="text-xs font-semibold text-vybeCyan">
              {user.ageVerified && user.verified
                ? '18+ Verified Payout Eligible'
                : user.ageVerified
                ? '18+ Monetisation Eligible'
                : 'Verification Pending'}
            </span>
          </div>
        </div>
      )}

        {/* Analytics & USD Multi-Stream Earnings Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-card border border-white/10 rounded-2xl p-4">
            <div className="text-xs text-zinc-400">Followers</div>
            <div className="font-display font-extrabold text-xl text-white mt-1 font-mono tabular-nums">
              {user.followersCount}
            </div>
          </div>
          <div className="bg-card border border-white/10 rounded-2xl p-4">
            <div className="text-xs text-zinc-400">Published Videos</div>
            <div className="font-display font-extrabold text-xl text-white mt-1 font-mono tabular-nums">
              {myPosts.length}
            </div>
          </div>
          <div className="bg-card border border-white/10 rounded-2xl p-4">
            <div className="text-xs text-zinc-400">Total Earned</div>
            <div className="font-display font-extrabold text-xl text-vybeCyan mt-1 font-mono tabular-nums">
              {formatUsdAmount(totalMultiStreamUsd)}
            </div>
          </div>
          <div className="bg-card border border-white/10 rounded-2xl p-4">
            <div className="text-xs text-zinc-400">Available USD</div>
            <div className="font-display font-extrabold text-xl text-emerald-400 mt-1 font-mono tabular-nums">
              {formatUsdAmount(availableUsd)}
            </div>
          </div>
          <div className="bg-card border border-white/10 rounded-2xl p-4 col-span-2 lg:col-span-1">
            <div className="text-xs text-zinc-400">Paid Earnings</div>
            <div className="font-display font-extrabold text-xl text-zinc-200 mt-1 font-mono tabular-nums">
              {formatUsdAmount(paidUsd)}
            </div>
          </div>
        </div>

        {/* Virtual Gift Performance & History */}
        <div className="border-y border-white/10 py-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-vybeCyan" />
              <div>
                <h2 className="font-display font-bold text-sm lg:text-base text-white">
                  Virtual Gift Performance &amp; History
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Real-time 3D gift receipts, 70% creator share, and 24h / 7d / 30d breakdown
                </p>
              </div>
            </div>
            <span className="text-[11px] font-mono text-zinc-400">
              {creatorGiftDashboard?.totalGiftEvents ?? 0} gift events
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums">
            <div className="bg-card/80 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-zinc-400 font-sans">Gifts Received</div>
              <div className="text-lg font-extrabold text-white mt-0.5">
                {(creatorGiftDashboard?.totalGiftsReceived ?? 0).toLocaleString()}
              </div>
              <div className="text-[10px] text-zinc-400">
                {(creatorGiftDashboard?.totalGiftEvents ?? 0).toLocaleString()} transactions
              </div>
            </div>
            <div className="bg-card/80 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-zinc-400 font-sans">Total Gift Value</div>
              <div className="text-lg font-extrabold text-amber-300 mt-0.5">
                {formatUsdAmount(
                  ((creatorGiftDashboard?.paidCoinsEarned ?? 0) +
                    (creatorGiftDashboard?.bonusCoinsEarned ?? 0)) /
                    Math.max(1, config.vcPerUsd ?? 100)
                )}
              </div>
              <div className="text-[10px] text-zinc-400">
                {(creatorGiftDashboard?.totalCoinsEarned ?? 0).toLocaleString()} VC received
              </div>
            </div>
            <div className="bg-card/80 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-zinc-400 font-sans">
                Creator Earnings ({config.creatorSharePercent}%)
              </div>
              <div className="text-lg font-extrabold text-emerald-400 mt-0.5">
                {formatUsdAmount(
                  creatorGiftDashboard?.totalEarningsUsd ??
                    availableUsd + pendingUsd + paidUsd
                )}
              </div>
              <div className="text-[10px] text-zinc-400">
                Avail: {formatUsdAmount(creatorGiftDashboard?.availableEarningsUsd ?? availableUsd)} · Pending:{' '}
                {formatUsdAmount(creatorGiftDashboard?.pendingEarningsUsd ?? pendingUsd)}
              </div>
            </div>
            <div className="bg-card/80 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-zinc-400 font-sans">
                Platform Share ({config.platformSharePercent}%)
              </div>
              <div className="text-lg font-extrabold text-vybeCyan mt-0.5">
                {formatUsdAmount(
                  ((creatorGiftDashboard?.paidCoinsEarned ?? 0) /
                    Math.max(1, config.vcPerUsd ?? 100)) *
                    (config.platformSharePercent / 100)
                )}
              </div>
              <div className="text-[10px] text-zinc-400">
                {config.creatorSharePercent}/{config.platformSharePercent} revenue split
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono tabular-nums">
            {[
              { label: 'Daily (24h)', stats: creatorGiftDashboard?.stats.daily },
              { label: 'Weekly (7d)', stats: creatorGiftDashboard?.stats.weekly },
              { label: 'Monthly (30d)', stats: creatorGiftDashboard?.stats.monthly },
            ].map((period) => (
              <div
                key={period.label}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-surface/70 border border-white/8"
              >
                <div>
                  <div className="text-[11px] font-sans font-bold text-zinc-300">{period.label}</div>
                  <div className="text-xs font-extrabold text-white mt-0.5">
                    {(period.stats?.giftsCount ?? 0).toLocaleString()} gifts ·{' '}
                    <span className="text-vybeCyan">
                      {(period.stats?.coinsEarned ?? 0).toLocaleString()} VC
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-sans text-zinc-400">70% Share</div>
                  <div className="text-xs font-bold text-emerald-400">
                    {formatUsdAmount(period.stats?.creatorShareUsd ?? 0)}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-zinc-300">Recent Gift History</div>
            {!creatorGiftDashboard || creatorGiftDashboard.giftHistory.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                No virtual gifts received yet. Gifts sent to {user.handle} on Feed, Live, or Gift Store appear here in real time.
              </p>
            ) : (
              <div className="divide-y divide-white/8 max-h-[240px] overflow-y-auto no-scrollbar">
                {creatorGiftDashboard.giftHistory.slice(0, 20).map((item) => {
                  const qty = item.quantity ?? 1;
                  const shareUsd = internalUnitToUsd(item.creatorShareKes, config);
                  return (
                    <div
                      key={item.id}
                      className="py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-lg shrink-0" aria-hidden="true">
                          {item.emoji}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            {qty > 1 ? `${qty}x ` : ''}
                            {item.giftName} ·{' '}
                            <span className="text-vybeCyan">{item.senderHandle}</span>
                          </div>
                          <div className="text-[10px] text-zinc-400 font-mono truncate">
                            {item.contextType.toUpperCase()} · {item.fundingSource ?? 'purchased'} ·{' '}
                            {new Date(item.createdAt).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="font-bold text-amber-300">
                          +{item.costVc.toLocaleString()} VC
                        </div>
                        <div className="text-[10px] text-emerald-400">
                          {item.fundingSource === 'bonus'
                            ? 'Bonus VC'
                            : `+${formatUsdAmount(shareUsd)}`}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* TikTok-Style Multi-Stream Income Engine */}
        <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-sm lg:text-base text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-vybeCyan" />
                <span>TikTok-Style Income Streams (USD)</span>
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Earn &amp; grow with Creator Rewards RPM, Promote Boosts, Creator Shop, Brand Deals, and Fan Club Subscriptions.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-surface border border-white/10">
              {[
                { id: 'rewards' as const, label: 'Rewards & Fan Club', icon: Coins },
                { id: 'promote' as const, label: 'Promote Boosts', icon: Megaphone },
                { id: 'shop' as const, label: 'Creator Shop', icon: ShoppingBag },
                { id: 'brands' as const, label: 'Brand Deals', icon: Briefcase },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setStreamTab(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                      streamTab === t.id
                        ? 'bg-vybePurple text-white'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {streamTab === 'rewards' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Creator Rewards RPM */}
              <div className="p-4 rounded-xl bg-surface border border-white/10 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-vybeCyan uppercase tracking-wide">
                      Creator Rewards Program
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-400">
                      ${(monetizationOverview?.rpmUsdPer1k ?? 0.65).toFixed(2)} / 1K views
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center font-mono">
                    <div className="p-2 rounded-lg bg-card border border-white/8">
                      <div className="text-[10px] text-zinc-400">Total Views</div>
                      <div className="text-xs font-bold text-white mt-0.5">
                        {(monetizationOverview?.totalViews ?? 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-card border border-white/8">
                      <div className="text-[10px] text-zinc-400">Unclaimed</div>
                      <div className="text-xs font-bold text-amber-300 mt-0.5">
                        {(monetizationOverview?.unclaimedViews ?? 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-card border border-white/8">
                      <div className="text-[10px] text-zinc-400">Earned RPM</div>
                      <div className="text-xs font-bold text-emerald-400 mt-0.5">
                        {formatUsdAmount(monetizationOverview?.streamsUsd.creatorRewards ?? 0)}
                      </div>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={actionBusy || !onClaimRewards}
                  onClick={async () => {
                    if (!onClaimRewards) return;
                    setActionBusy(true);
                    try {
                      await onClaimRewards();
                    } finally {
                      setActionBusy(false);
                    }
                  }}
                  className="w-full py-2.5 min-h-[42px] rounded-xl bg-vybePurple text-white font-extrabold text-xs hover:brightness-110 disabled:opacity-50 cursor-pointer transition"
                >
                  Claim View Rewards ({formatUsdAmount(monetizationOverview?.claimableRewardsUsd ?? 0)} Est.)
                </button>
              </div>

              {/* Fan Club Subscriptions */}
              <div className="p-4 rounded-xl bg-surface border border-white/10 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-vybeCyan uppercase tracking-wide flex items-center gap-1.5">
                      <HeartHandshake className="w-3.5 h-3.5" />
                      <span>Creator Fan Club</span>
                    </span>
                    <span className="text-xs font-mono font-bold text-white">
                      ${(monetizationOverview?.fanClubPriceUsd ?? 3.99).toFixed(2)}/mo · 70/30 Split
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Offer monthly Fan Club badges, exclusive live subscriber chat, and recurring USD revenue settled directly to your creator balance.
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-center font-mono">
                    <div className="p-2 rounded-lg bg-card border border-white/8">
                      <div className="text-[10px] text-zinc-400">Active Members</div>
                      <div className="text-xs font-bold text-white mt-0.5">
                        {monetizationOverview?.activeSubscribersCount ?? 0}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-card border border-white/8">
                      <div className="text-[10px] text-zinc-400">Fan Club Earned</div>
                      <div className="text-xs font-bold text-vybeCyan mt-0.5">
                        {formatUsdAmount(monetizationOverview?.streamsUsd.fanSubscriptions ?? 0)}
                      </div>
                    </div>
                  </div>
                </div>
                {onSubscribeFanClub && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={async () => {
                      setActionBusy(true);
                      try {
                        await onSubscribeFanClub('@zuri_decks');
                      } finally {
                        setActionBusy(false);
                      }
                    }}
                    className="w-full py-2.5 min-h-[42px] rounded-xl bg-vybeCyan/15 border border-vybeCyan/40 text-vybeCyan font-extrabold text-xs hover:bg-vybeCyan/25 disabled:opacity-50 cursor-pointer transition"
                  >
                    Join @zuri_decks Fan Club ({Math.round((monetizationOverview?.fanClubPriceUsd ?? 3.99) * getVcPerUsd(config)).toLocaleString()} Paid VC)
                  </button>
                )}
              </div>
            </div>
          )}

          {streamTab === 'promote' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex-1 min-w-[220px]">
                  <label htmlFor="promo-post-select" className="block text-[11px] font-bold text-zinc-400 mb-1">
                    Select Video to Boost
                  </label>
                  <select
                    id="promo-post-select"
                    value={activePromoPostId}
                    onChange={(e) => setSelectedPromoPostId(e.target.value)}
                    className="w-full bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    {promotablePosts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.handle}: {p.caption.slice(0, 48)} ({(p.views ?? 0).toLocaleString()} views)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="text-xs text-zinc-400 font-mono">
                  Paid Balance: <strong className="text-amber-300">{wallet.purchasedCoins.toLocaleString()} VC</strong>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {PROMOTE_BOOST_OPTIONS.map((tier) => {
                  const chosen = selectedPromoTierId === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setSelectedPromoTierId(tier.id)}
                      className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                        chosen
                          ? 'bg-vybeCyan/12 border-vybeCyan'
                          : 'bg-surface border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-white">
                        <span>{tier.name}</span>
                        <span className="text-amber-300 font-mono">{tier.vc.toLocaleString()} VC</span>
                      </div>
                      <div className="text-[11px] text-emerald-400 font-mono mt-1">
                        +{tier.estViews.toLocaleString()} est. views · ${tier.usd}.00 USD budget
                      </div>
                    </button>
                  );
                })}
              </div>

              {onPromotePost && (
                <button
                  type="button"
                  disabled={actionBusy || !activePromoPostId}
                  onClick={async () => {
                    if (!activePromoPostId) return;
                    setActionBusy(true);
                    try {
                      await onPromotePost(activePromoPostId, selectedPromoTierId);
                    } finally {
                      setActionBusy(false);
                    }
                  }}
                  className="px-5 py-2.5 min-h-[42px] rounded-xl vybe-gradient-bg text-white font-extrabold text-xs hover:brightness-110 disabled:opacity-50 cursor-pointer transition"
                >
                  Launch Video Promotion Boost
                </button>
              )}
            </div>
          )}

          {streamTab === 'shop' && (
            <div className="space-y-4">
              {onCreateShopItem && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const p = Math.round((Number(shopPriceUsd) || 0) * 100) / 100;
                    if (!shopTitle.trim() || p < 1) return;
                    setActionBusy(true);
                    try {
                      const ok = await onCreateShopItem({
                        title: shopTitle.trim(),
                        category: shopCategory,
                        priceUsd: p,
                        mediaEmoji: '🛍️',
                      });
                      if (ok !== false) setShopTitle('');
                    } finally {
                      setActionBusy(false);
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-3.5 rounded-xl bg-surface border border-white/10"
                >
                  <input
                    type="text"
                    required
                    value={shopTitle}
                    onChange={(e) => setShopTitle(e.target.value)}
                    placeholder="Product / Digital Kit Title..."
                    className="sm:col-span-2 bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    max={500}
                    step="0.01"
                    required
                    value={shopPriceUsd}
                    onChange={(e) => setShopPriceUsd(e.target.value)}
                    placeholder="Price (USD)"
                    className="bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                  <button
                    type="submit"
                    disabled={actionBusy}
                    className="py-2 rounded-xl bg-vybePurple text-white font-extrabold text-xs cursor-pointer hover:brightness-110"
                  >
                    + List Item (80/20 Split)
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(monetizationOverview?.shopItems ?? []).map((item) => {
                  const itemVc = Math.round(item.priceUsd * getVcPerUsd(config));
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-surface border border-white/10 flex flex-col justify-between gap-2.5"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-400">{item.category}</span>
                          <span className="font-mono font-bold text-emerald-400">
                            {formatUsdAmount(item.priceUsd)}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-white mt-1 line-clamp-1">
                          {item.mediaEmoji} {item.title}
                        </div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">
                          {item.creatorHandle} · {item.salesCount} sold
                        </div>
                      </div>
                      {onPurchaseShopItem && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={async () => {
                            setActionBusy(true);
                            try {
                              await onPurchaseShopItem(item.id);
                            } finally {
                              setActionBusy(false);
                            }
                          }}
                          className="w-full py-2 rounded-lg bg-white/10 hover:bg-vybePurple hover:text-white text-white font-bold text-[11px] cursor-pointer transition"
                        >
                          Buy with {itemVc.toLocaleString()} Paid VC
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {streamTab === 'brands' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="brand-post-select" className="text-xs font-bold text-zinc-300">
                  Attach Video for Brand Submission:
                </label>
                <select
                  id="brand-post-select"
                  value={activeBrandPostId}
                  onChange={(e) => setSelectedBrandPostId(e.target.value)}
                  className="bg-surface border border-white/10 rounded-xl px-3 py-2 text-xs text-white max-w-sm"
                >
                  {promotablePosts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.handle}: {p.caption.slice(0, 44)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(monetizationOverview?.brandCampaigns ?? []).map((camp) => {
                  const completed = monetizationOverview?.completedCampaignIds?.includes(camp.id);
                  return (
                    <div
                      key={camp.id}
                      className="p-4 rounded-xl bg-surface border border-white/10 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-vybeCyan">{camp.brandName}</span>
                          <span className="font-mono font-extrabold text-emerald-400">
                            ${camp.payoutUsd.toFixed(2)} USD
                          </span>
                        </div>
                        <div className="text-sm font-bold text-white mt-1">{camp.title}</div>
                        <div className="text-[11px] text-zinc-400 mt-1">
                          {camp.category} · Min {camp.minViews.toLocaleString()} views · 15% platform fee
                        </div>
                      </div>
                      {onSubmitBrandDeal && (
                        <button
                          type="button"
                          disabled={actionBusy || completed || !activeBrandPostId}
                          onClick={async () => {
                            if (!activeBrandPostId) return;
                            setActionBusy(true);
                            try {
                              await onSubmitBrandDeal(camp.id, activeBrandPostId);
                            } finally {
                              setActionBusy(false);
                            }
                          }}
                          className={`w-full py-2 rounded-lg text-xs font-extrabold transition ${
                            completed
                              ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                              : 'bg-vybePurple text-white hover:brightness-110 cursor-pointer'
                          }`}
                        >
                          {completed ? 'Completed ✓' : 'Submit Video & Earn'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Commission Split & Gift Valuation Estimator (KES + USD) */}
        <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-sm text-white">
                {config.creatorSharePercent} / {config.platformSharePercent} Gift Revenue Split &amp; Valuation Estimator
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed mt-0.5">
                Estimate Creator ({config.creatorSharePercent}%) and Vybe Connect ({config.platformSharePercent}%) KES earnings from published gift valuations ({config.coinToKesRate} KES/VC · {config.kesPerUsd} KES/$1 USD). Purchased VC &amp; Bonus VC are non-withdrawable and cannot be converted directly into cash.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="creator-coins-calc"
                className="block text-xs font-semibold text-zinc-300 mb-1.5"
              >
                Eligible Gift Coins (VC)
              </label>
              <input
                id="creator-coins-calc"
                type="number"
                min={0}
                step="1"
                value={Math.round((grossExampleUsd * config.kesPerUsd) / Math.max(0.01, config.coinToKesRate))}
                onChange={(e) => {
                  const coins = Math.max(0, Number(e.target.value) || 0);
                  const kes = coins * config.coinToKesRate;
                  setGrossExampleUsd(Math.round((kes / Math.max(1, config.kesPerUsd)) * 100) / 100);
                }}
                className="w-full bg-surface border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-amber-300 font-mono tabular-nums focus:outline-none focus:border-vybeCyan"
              />
            </div>
            <div>
              <label
                htmlFor="gross-usd-calc"
                className="block text-xs font-semibold text-zinc-300 mb-1.5"
              >
                Gross Valuation (USD eq.)
              </label>
              <input
                id="gross-usd-calc"
                type="number"
                min={0}
                step="0.50"
                value={grossExampleUsd}
                onChange={(e) => setGrossExampleUsd(Math.max(0, Number(e.target.value) || 0))}
                className="w-full bg-surface border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-vybeCyan"
              />
            </div>
            <div className="bg-surface border border-emerald-500/25 rounded-xl p-3">
              <div className="text-[11px] text-zinc-400">
                Creator ({config.creatorSharePercent}%)
              </div>
              <div className="font-display font-extrabold text-base text-emerald-400 font-mono tabular-nums mt-0.5">
                {formatKesCurrency(Math.round(creatorShareUsd * config.kesPerUsd * 100) / 100)}
              </div>
              <div className="text-[10px] text-zinc-400 font-mono">
                {formatUsdAmount(creatorShareUsd)} USD
              </div>
            </div>
            <div className="bg-surface border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-zinc-400">
                Vybe Connect ({config.platformSharePercent}%)
              </div>
              <div className="font-display font-extrabold text-base text-zinc-200 font-mono tabular-nums mt-0.5">
                {formatKesCurrency(Math.round(platformFeeUsd * config.kesPerUsd * 100) / 100)}
              </div>
              <div className="text-[10px] text-zinc-400 font-mono">
                {formatUsdAmount(platformFeeUsd)} USD
              </div>
            </div>
          </div>
        </div>

        {/* Full Creator Earnings & KES Withdrawal System (M-Pesa, Kenyan Bank, PayPal) */}
        <CreatorEarningsWithdrawalPanel
          user={user}
          wallet={wallet}
          withdrawals={withdrawals}
          config={config}
          earningsDashboard={earningsDashboard}
          getAuthToken={getAuthToken}
          onRequestWithdrawal={onRequestWithdrawal}
          onSubmitKyc={onSubmitKyc}
          onReconcileWithdrawal={onReconcileWithdrawal}
        />

    </div>
  );

  if (embedded) return innerContent;

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-5 pb-24 lg:pb-8 px-4 lg:px-8">
      {innerContent}
    </section>
  );
}

/* ================= 3. LEADERBOARD VIEW ================= */
export function LeaderboardView({ giftsVisible = false }: { giftsVisible?: boolean }) {
  const [category, setCategory] = useState<
    'live' | 'weekly' | 'monthly' | 'supporters' | 'views'
  >('weekly');
  const [giftLeaders, setGiftLeaders] = useState<{
    topCreators: GiftLeaderboardEntry[];
    topSupporters: GiftLeaderboardEntry[];
  }>({ topCreators: [], topSupporters: [] });

  useEffect(() => {
    let cancelled = false;
    const period =
      category === 'live' ? 'live' : category === 'monthly' ? 'monthly' : 'weekly';
    fetch(`/api/gifts/leaderboard?period=${period}`)
      .then((r) => r.json())
      .then((data: { topCreators?: GiftLeaderboardEntry[]; topSupporters?: GiftLeaderboardEntry[] }) => {
        if (cancelled) return;
        setGiftLeaders({
          topCreators: Array.isArray(data.topCreators) ? data.topCreators : [],
          topSupporters: Array.isArray(data.topSupporters) ? data.topSupporters : [],
        });
      })
      .catch(() => {
        // Fallback smoothly to local creator directory
      });
    return () => {
      cancelled = true;
    };
  }, [category]);

  const categories = [
    { id: 'live' as const, label: 'Live Gifting' },
    { id: 'weekly' as const, label: 'Weekly Creators' },
    { id: 'monthly' as const, label: 'Monthly Creators' },
    { id: 'supporters' as const, label: 'Top Supporters' },
    { id: 'views' as const, label: 'Most Viewed' },
  ];

  const list =
    category === 'live'
      ? [...TOP_CREATORS].reverse()
      : category === 'views'
      ? [...TOP_CREATORS].sort((a, b) => parseFloat(b.views) - parseFloat(a.views))
      : TOP_CREATORS;

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-5 pb-24 lg:pb-8 px-4 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-5">
        <div>
          <h1 className="font-display font-extrabold text-xl lg:text-2xl text-white flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-300" />
            <span>Vybe Premium Gifting &amp; Creator Leaderboard</span>
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Live, weekly, monthly verified rankings &amp; Top Supporter badges across VYBE CONNECT
          </p>
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`px-3.5 py-2 min-h-[36px] rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                category === c.id
                  ? 'bg-vybePurple text-white'
                  : 'bg-card border border-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {category === 'supporters' ? (
          <div className="bg-card border border-white/10 rounded-2xl divide-y divide-white/8">
            {giftLeaders.topSupporters.length === 0 ? (
              <p className="text-xs text-zinc-400 p-6 text-center">
                Send your first virtual gift to claim the #1 Top Supporter Crown!
              </p>
            ) : (
              giftLeaders.topSupporters.map((sup) => (
                <div key={sup.handle} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="w-7 text-center font-display font-extrabold text-sm text-amber-300 font-mono">
                      #{sup.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white flex items-center gap-2">
                        <span>{sup.handle}</span>
                        {sup.badge && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/35 text-[10px] font-bold text-amber-300">
                            {sup.badge}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-400">
                        {sup.giftsCount} gifts sent · Top: {sup.topGiftName || 'Premium Gift'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="text-xs font-bold text-vybeCyan">
                      {sup.totalVc.toLocaleString()} VC
                    </div>
                    <div className="text-[11px] text-emerald-400">
                      Creator Value: {formatKesAmount((sup.totalKes ?? sup.totalVc) * 0.7)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="bg-card border border-white/10 rounded-2xl divide-y divide-white/8">
            {giftLeaders.topCreators.length > 0 &&
              giftLeaders.topCreators.map((cr) => (
                <div key={`live-${cr.handle}`} className="p-4 flex items-center justify-between gap-4 bg-vybeCyan/5">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="w-7 text-center font-display font-extrabold text-sm text-amber-300 font-mono">
                      #{cr.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white flex items-center gap-1.5">
                        <span>{cr.handle}</span>
                        {cr.badge && (
                          <span className="px-2 py-0.5 rounded-md bg-vybeCyan/15 text-[10px] font-bold text-vybeCyan">
                            {cr.badge}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-400">
                        {cr.giftsCount} real-time virtual gifts received
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="text-xs font-bold text-emerald-400">
                      {formatKesAmount(cr.totalKes ?? cr.totalVc * 0.7)}
                    </div>
                    <div className="text-[11px] text-amber-300">{cr.totalVc.toLocaleString()} VC</div>
                  </div>
                </div>
              ))}

            {list.map((creator, idx) => (
              <div
                key={creator.handle}
                className="p-4 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span
                    className={`w-7 text-center font-display font-extrabold text-sm font-mono tabular-nums ${
                      idx === 0
                        ? 'text-amber-300'
                        : idx === 1
                        ? 'text-zinc-200'
                        : 'text-zinc-400'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <div className="w-10 h-10 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                    <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center text-xs font-bold text-white">
                      {creator.initials}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                      <span className="truncate">{creator.name}</span>
                      {(creator.verified ||
                        creator.isOfficialAccount ||
                        isOfficialVybeAccount({ uid: creator.uid })) && (
                        <VerifiedBadge
                          size="sm"
                          isOfficial={Boolean(
                            creator.isOfficialAccount ||
                              isOfficialVybeAccount({ uid: creator.uid })
                          )}
                        />
                      )}
                    </div>
                    <div className="text-xs text-zinc-400 truncate">
                      {creator.handle} · {creator.specialty}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 font-mono tabular-nums">
                  <div className="text-xs font-bold text-vybeCyan flex items-center justify-end gap-1">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>{creator.views} views</span>
                  </div>
                  <div className="text-[11px] text-amber-300 mt-0.5">
                    {giftsVisible ? `${creator.diamonds} Coins` : `${creator.engagementRate} eng.`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* ================= 4. PREMIUM SUBSCRIPTIONS VIEW (COMPAT EXPORT) ================= */
interface PremiumViewProps {
  currentTier: UserProfile['subscriptionTier'];
  onSubscribe: (
    planId: 'vybe_plus_monthly' | 'vybe_plus_annual' | 'basic' | 'pro' | 'ultimate',
    provider: 'paystack' | 'paypal'
  ) => void;
}

export function PremiumView({ currentTier, onSubscribe }: PremiumViewProps) {
  const [paymentMethod, setPaymentMethod] = useState<'paystack' | 'paypal'>('paypal');

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-black pt-5 pb-24 lg:pb-8 px-4 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-extrabold text-xl lg:text-2xl text-white flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#C084FC]" />
              <span>VYBE PREMIUM (VYBE+)</span>
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Official plans: KES 300/month or KES 3,000/year (save KES 600). PayPal preferred · Google Play Billing coming soon.
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-zinc-950 border border-white/10">
            <button
              type="button"
              onClick={() => setPaymentMethod('paypal')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                paymentMethod === 'paypal'
                  ? 'bg-[#A020F0] text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              PayPal (Preferred)
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('paystack')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                paymentMethod === 'paystack'
                  ? 'bg-[#A020F0] text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              Paystack (KES)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isActive = currentTier === plan.id;
            const isAnnual = plan.billingCycle === 'annual';
            const usdPrice = plan.priceUsd ?? Math.max(0.5, Math.round((plan.priceKes / 130) * 100) / 100);
            return (
              <div
                key={plan.id}
                className={`rounded-2xl p-5 border flex flex-col justify-between gap-5 ${
                  isAnnual
                    ? 'bg-[#120720] border-[#A020F0]/55'
                    : 'bg-zinc-950 border-white/12'
                }`}
              >
                <div>
                  <div className="text-xs text-[#C084FC] font-semibold">
                    {plan.audience}
                  </div>
                  <h2 className="font-display font-extrabold text-lg text-white mt-1">
                    {plan.name}
                  </h2>
                  <div className="font-display font-extrabold text-2xl text-white mt-2 font-mono tabular-nums">
                    KES {plan.priceKes.toLocaleString()}
                    <span className="text-xs font-sans font-normal text-zinc-400">
                      {' '}/ {isAnnual ? 'year' : 'month'} (~${usdPrice.toFixed(2)} USD)
                    </span>
                  </div>

                  <ul className="space-y-2.5 mt-5">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-xs text-zinc-200">
                        <Check className="w-4 h-4 text-[#C084FC] shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isActive}
                  onClick={() => onSubscribe(plan.id, paymentMethod)}
                  className={`w-full py-3 min-h-[44px] rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    isActive
                      ? 'bg-[#1D0B33] text-[#E9D5FF] border border-[#A020F0]/40 cursor-default'
                      : isAnnual
                      ? 'bg-[#A020F0] text-white hover:bg-[#8E18D8]'
                      : 'bg-white text-black hover:bg-zinc-200'
                  }`}
                >
                  {isActive
                    ? 'Current Plan'
                    : paymentMethod === 'paypal'
                    ? `Subscribe via PayPal · KES ${plan.priceKes.toLocaleString()}`
                    : `Subscribe via Paystack · KES ${plan.priceKes.toLocaleString()}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
