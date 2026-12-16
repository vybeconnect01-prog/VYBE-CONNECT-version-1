import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  Gift,
  HelpCircle,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import {
  DEFAULT_ECONOMY_CONFIG,
  calculateWithdrawalFeeKes,
  formatKesCurrency,
  formatUsdAmount,
  internalUnitToUsd,
} from '../data/giftCatalogue';
import { SUPPORT_EMAILS } from '../data/legalDocuments';
import {
  CreatorEarningsDashboardData,
  EconomyConfig,
  UserProfile,
  WalletState,
  WithdrawalChannel,
  WithdrawalRecord,
  WithdrawalStatus,
  normalizeWithdrawalStatus,
} from '../types/vybe';

export interface KenyaBankOption {
  name: string;
  code: string;
}

const FALLBACK_KENYA_BANKS: KenyaBankOption[] = [
  { name: 'Kenya Commercial Bank (KCB)', code: '01' },
  { name: 'Equity Bank Kenya', code: '68' },
  { name: 'Co-operative Bank of Kenya', code: '11' },
  { name: 'NCBA Bank Kenya', code: '07' },
  { name: 'Absa Bank Kenya', code: '03' },
  { name: 'Standard Chartered Kenya', code: '02' },
  { name: 'Stanbic Bank Kenya', code: '31' },
  { name: 'I&M Bank Kenya', code: '57' },
  { name: 'DTB (Diamond Trust Bank)', code: '63' },
  { name: 'Family Bank', code: '70' },
];

export interface WithdrawalSubmitPayload {
  amountKes: number;
  amountUsd?: number;
  channel: WithdrawalChannel;
  destination: string;
  bankCode?: string;
  bankName?: string;
  accountName?: string;
  clientRequestId?: string;
}

export interface WithdrawalSubmitResult {
  ok: boolean;
  reference?: string;
  status?: WithdrawalStatus;
  amountKes?: number;
  feeKes?: number;
  netAmountKes?: number;
  duplicate?: boolean;
  dispatchNote?: string;
  error?: string;
}

interface PendingWithdrawalConfirmation {
  payload: WithdrawalSubmitPayload;
  channelLabel: string;
  displayDestination: string;
  grossKes: number;
  grossUsd: number;
  feeKes: number;
  netKes: number;
  netUsd: number;
  availableBeforeKes: number;
  availableAfterKes: number;
  expectedInitialStatus: 'pending' | 'under_review';
  providerReady: boolean;
}

export interface KycSubmitPayload {
  legalName: string;
  idNumber: string;
  phone: string;
  country: string;
  ageVerifiedConfirmed: boolean;
}

interface CreatorEarningsWithdrawalPanelProps {
  user?: UserProfile;
  wallet: WalletState;
  withdrawals: WithdrawalRecord[];
  config?: EconomyConfig;
  earningsDashboard?: CreatorEarningsDashboardData | null;
  getAuthToken?: () => Promise<string | null>;
  onRequestWithdrawal?: (
    payload: WithdrawalSubmitPayload
  ) => Promise<WithdrawalSubmitResult | boolean | void> | void;
  onSubmitKyc?: (
    payload: KycSubmitPayload
  ) => Promise<{ ok: boolean; error?: string } | void>;
  onReconcileWithdrawal?: (reference: string) => Promise<void> | void;
  onOpenRevenueSplit?: () => void;
  compactHeader?: boolean;
}

export function getWithdrawalStatusMeta(rawStatus: string): {
  status: WithdrawalStatus;
  label: string;
  badgeClass: string;
} {
  const status = normalizeWithdrawalStatus(rawStatus);
  switch (status) {
    case 'completed':
      return {
        status,
        label: 'Completed',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
      };
    case 'processing':
      return {
        status,
        label: 'Processing',
        badgeClass: 'bg-vybeCyan/15 text-vybeCyan border-vybeCyan/35',
      };
    case 'under_review':
      return {
        status,
        label: 'Under Review',
        badgeClass: 'bg-vybePurple/20 text-purple-200 border-vybePurple/40',
      };
    case 'failed':
      return {
        status,
        label: 'Failed',
        badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
      };
    case 'reversed':
      return {
        status,
        label: 'Reversed',
        badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
      };
    default:
      return {
        status: 'pending',
        label: 'Pending',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      };
  }
}

export function CreatorEarningsWithdrawalPanel({
  user,
  wallet,
  withdrawals,
  config = DEFAULT_ECONOMY_CONFIG,
  earningsDashboard = null,
  getAuthToken,
  onRequestWithdrawal,
  onSubmitKyc,
  onReconcileWithdrawal,
  onOpenRevenueSplit,
  compactHeader = false,
}: CreatorEarningsWithdrawalPanelProps) {
  const wConfig = earningsDashboard?.withdrawalConfig;
  const minWithdrawalKes = Math.max(
    500,
    Number(wConfig?.minWithdrawalKes ?? config.minWithdrawalKes ?? 500)
  );
  const maxWithdrawalKes = Math.min(
    500000,
    Math.max(minWithdrawalKes, Number(wConfig?.maxWithdrawalKes ?? config.maxWithdrawalKes ?? 500000))
  );
  const requireAdminApprovalAboveKes = Number(
    wConfig?.requireAdminApprovalAboveKes ?? config.requireAdminApprovalAboveKes ?? 10000
  );
  const requireKyc = Boolean(
    wConfig?.requireKycForWithdrawal ?? config.requireKycForWithdrawal ?? true
  );
  const paystackTransfersReady = Boolean(wConfig?.paystackTransfersReady);
  const paypalPayoutsReady = Boolean(wConfig?.paypalPayoutsReady);

  const liveWallet = earningsDashboard?.wallet ?? wallet;
  const totalEarningsKes =
    liveWallet.totalEarningsKes ??
    liveWallet.availableEarningsKes + liveWallet.pendingEarningsKes + liveWallet.withdrawnKes;
  const availableEarningsKes = liveWallet.availableEarningsKes ?? 0;
  const pendingEarningsKes = liveWallet.pendingEarningsKes ?? 0;
  const withdrawnKes = liveWallet.withdrawnKes ?? 0;

  const kyc = earningsDashboard?.kyc;
  const kycStatus = kyc?.kycStatus ?? 'unverified';
  const isAgeEligible = Boolean(kyc?.ageVerified ?? user?.ageVerified ?? false);
  // Strictly match backend KYC approval requirement (never bypass via profile verified badge)
  const isKycCleared = !requireKyc || kycStatus === 'verified';

  const [channel, setChannel] = useState<WithdrawalChannel>('mpesa');
  const [amountKesInput, setAmountKesInput] = useState(String(minWithdrawalKes));
  const [mpesaPhone, setMpesaPhone] = useState(kyc?.phone || '');
  const [bankCode, setBankCode] = useState(FALLBACK_KENYA_BANKS[0].code);
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [accountHolderName, setAccountHolderName] = useState(
    kyc?.legalName || user?.name || ''
  );
  const [paypalEmail, setPaypalEmail] = useState('');
  const [kenyaBanks, setKenyaBanks] = useState<KenyaBankOption[]>(FALLBACK_KENYA_BANKS);
  const [loadingBanks, setLoadingBanks] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingWithdrawalConfirmation | null>(null);
  const [confirmModalError, setConfirmModalError] = useState<string | null>(null);
  const [reconcilingRef, setReconcilingRef] = useState<string | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawSuccessNote, setWithdrawSuccessNote] = useState<string | null>(null);
  const [clientRequestId, setClientRequestId] = useState(
    () => `wdreq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );
  const kycSectionRef = useRef<HTMLDivElement | null>(null);
  const kycLegalNameInputRef = useRef<HTMLInputElement | null>(null);
  const submitLockRef = useRef(false);

  // KYC form state
  const [kycFormOpen, setKycFormOpen] = useState(
    requireKyc && kycStatus !== 'verified'
  );
  const [kycLegalName, setKycLegalName] = useState(kyc?.legalName || user?.name || '');
  const [kycIdNumber, setKycIdNumber] = useState('');
  const [kycPhone, setKycPhone] = useState(kyc?.phone || '');
  const [kycCountry, setKycCountry] = useState(kyc?.country || user?.country || 'Kenya');
  const [kycAgeConfirmed, setKycAgeConfirmed] = useState(Boolean(user?.ageVerified ?? true));
  const [kycBusy, setKycBusy] = useState(false);
  const [kycError, setKycError] = useState<string | null>(null);
  const [kycSavedNote, setKycSavedNote] = useState<string | null>(null);

  useEffect(() => {
    if (kyc?.legalName && !kycLegalName) setKycLegalName(kyc.legalName);
    if (kyc?.legalName && !accountHolderName) setAccountHolderName(kyc.legalName);
    if (kyc?.phone && !kycPhone) setKycPhone(kyc.phone);
    if (kyc?.phone && !mpesaPhone) setMpesaPhone(kyc.phone);
    if (kyc?.kycStatus === 'verified') {
      setKycFormOpen(false);
    }
  }, [kyc, kycLegalName, accountHolderName, kycPhone, mpesaPhone]);

  useEffect(() => {
    if (!pendingConfirmation) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitLockRef.current) {
        setPendingConfirmation(null);
        setConfirmModalError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingConfirmation]);

  const handleOpenKycSection = (reasonMessage?: string) => {
    setKycFormOpen(true);
    if (reasonMessage) {
      setWithdrawError(reasonMessage);
    }
    kycSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      kycLegalNameInputRef.current?.focus();
    }, 260);
  };

  // Fetch Kenyan bank codes from backend Paystack integration
  useEffect(() => {
    if (!getAuthToken || channel !== 'bank') return;
    let cancelled = false;
    setLoadingBanks(true);
    (async () => {
      try {
        const token = await getAuthToken();
        if (!token) return;
        const res = await fetch('/api/payouts/banks/kenya', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { banks?: KenyaBankOption[] };
        if (!cancelled && Array.isArray(data.banks) && data.banks.length > 0) {
          setKenyaBanks(data.banks);
          if (!data.banks.some((b) => b.code === bankCode)) {
            setBankCode(data.banks[0].code);
          }
        }
      } catch {
        // Retain Kenya banks fallback cleanly
      } finally {
        if (!cancelled) setLoadingBanks(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [channel, getAuthToken, bankCode]);

  const parsedAmountKes = Math.round((Number(amountKesInput) || 0) * 100) / 100;
  const feeBreakdown = useMemo(
    () =>
      calculateWithdrawalFeeKes(parsedAmountKes, channel, {
        ...config,
        mpesaFeeKes: wConfig?.mpesaFeeKes ?? config.mpesaFeeKes,
        bankFeeKes: wConfig?.bankFeeKes ?? config.bankFeeKes,
        paypalFeePercent: wConfig?.paypalFeePercent ?? config.paypalFeePercent,
      }),
    [parsedAmountKes, channel, config, wConfig]
  );

  const rotateRequestId = () => {
    setClientRequestId(`wdreq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  };

  const historyList = useMemo(() => {
    const dashList = earningsDashboard?.withdrawals ?? [];
    if (dashList.length === 0) return withdrawals;
    const byRef = new Map<string, WithdrawalRecord>();
    for (const item of dashList) byRef.set(item.reference, item);
    for (const item of withdrawals) {
      if (!byRef.has(item.reference)) byRef.set(item.reference, item);
    }
    return Array.from(byRef.values());
  }, [earningsDashboard?.withdrawals, withdrawals]);

  const earningsByGift = earningsDashboard?.earningsByGift ?? [];
  const complianceChecklist = earningsDashboard?.complianceChecklist ?? [];
  const paidCallEntries = useMemo(
    () => (earningsDashboard?.ledger ?? []).filter((e) => e.sourceType === 'paid_call'),
    [earningsDashboard?.ledger]
  );
  const paidCallIncomeKes = useMemo(
    () =>
      paidCallEntries.reduce(
        (sum, e) => sum + Number(e.creatorShareKes ?? 0),
        0
      ),
    [paidCallEntries]
  );
  const giftIncomeKes = useMemo(
    () =>
      earningsByGift.reduce(
        (sum, g) => sum + Number(g.creatorShareKes ?? 0),
        0
      ),
    [earningsByGift]
  );

  const handleKycFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitKyc) return;
    setKycError(null);
    setKycSavedNote(null);

    if (kycLegalName.trim().length < 3) {
      setKycError('Enter your full legal name matching your national ID or bank account.');
      return;
    }
    if (kycIdNumber.trim().length < 5) {
      setKycError('Enter a valid Kenyan National ID or Passport number.');
      return;
    }
    if (kycPhone.trim().length < 9) {
      setKycError('Enter a valid Kenyan mobile phone number.');
      return;
    }
    if (!kycAgeConfirmed) {
      setKycError('You must confirm you are 18 years or older to withdraw creator earnings.');
      return;
    }

    setKycBusy(true);
    try {
      const res = await onSubmitKyc({
        legalName: kycLegalName.trim(),
        idNumber: kycIdNumber.trim(),
        phone: kycPhone.trim(),
        country: kycCountry.trim() || 'Kenya',
        ageVerifiedConfirmed: kycAgeConfirmed,
      });
      if (res && !res.ok) {
        setKycError(res.error || 'KYC submission failed.');
      } else {
        setKycIdNumber('');
        setKycSavedNote(
          'KYC verification details saved! Admins verify submissions against compliance guidelines.'
        );
      }
    } finally {
      setKycBusy(false);
    }
  };

  const channelDisplayLabel =
    channel === 'mpesa' ? 'M-Pesa' : channel === 'bank' ? 'Kenyan Bank' : 'PayPal';

  const withdrawButtonState:
    | 'processing'
    | 'verify_identity'
    | 'insufficient_balance'
    | 'eligible' = submitting
    ? 'processing'
    : !isAgeEligible || !isKycCleared
    ? 'verify_identity'
    : availableEarningsKes < minWithdrawalKes
    ? 'insufficient_balance'
    : 'eligible';

  const buildValidatedConfirmation = ():
    | { ok: true; confirmation: PendingWithdrawalConfirmation }
    | { ok: false; error: string; needsKyc?: boolean } => {
    if (!onRequestWithdrawal) {
      return {
        ok: false,
        error: 'Withdrawal service is currently unavailable. Please refresh and try again.',
      };
    }

    if (!isAgeEligible) {
      return {
        ok: false,
        needsKyc: true,
        error: '18+ age verification is required before withdrawing creator earnings.',
      };
    }
    if (!isKycCleared) {
      return {
        ok: false,
        needsKyc: true,
        error:
          kycStatus === 'pending'
            ? 'Your Creator KYC verification is currently pending Admin approval before withdrawals can be submitted.'
            : kycStatus === 'rejected'
            ? 'Your previous KYC submission was rejected. Please update and resubmit your identity details above.'
            : 'Complete 18+ Creator KYC identity verification before withdrawing creator earnings.',
      };
    }
    if (availableEarningsKes < minWithdrawalKes) {
      return {
        ok: false,
        error: `Insufficient balance. Minimum withdrawal is ${formatKesCurrency(
          minWithdrawalKes
        )}, and your available Creator Cash Earnings are ${formatKesCurrency(
          availableEarningsKes
        )}.`,
      };
    }
    if (!amountKesInput.trim() || !Number.isFinite(parsedAmountKes) || parsedAmountKes <= 0) {
      return {
        ok: false,
        error: 'Enter a valid withdrawal amount in KES.',
      };
    }
    if (parsedAmountKes < minWithdrawalKes) {
      return {
        ok: false,
        error: `Minimum withdrawal requirement is ${formatKesCurrency(minWithdrawalKes)}.`,
      };
    }
    if (parsedAmountKes > maxWithdrawalKes) {
      return {
        ok: false,
        error: `Maximum single withdrawal limit is ${formatKesCurrency(maxWithdrawalKes)}.`,
      };
    }
    if (parsedAmountKes > availableEarningsKes + 0.001) {
      return {
        ok: false,
        error: `Insufficient withdrawable Creator Cash Earnings (Available: ${formatKesCurrency(
          availableEarningsKes
        )}). Purchased VC and Bonus VC cannot be withdrawn.`,
      };
    }
    if (feeBreakdown.netKes <= 0) {
      return {
        ok: false,
        error: 'Net settlement amount after transaction fees must be greater than KES 0.',
      };
    }

    let destination = '';
    let displayDestination = '';
    let selectedBankName: string | undefined;
    if (channel === 'mpesa') {
      const digits = mpesaPhone.replace(/[\s\-()]/g, '');
      if (!/^(\+?254|0)[17]\d{8}$/.test(digits)) {
        return {
          ok: false,
          error:
            'Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678 or 254712345678).',
        };
      }
      const normalizedMsisdn = digits.startsWith('+254')
        ? digits.slice(1)
        : digits.startsWith('0')
        ? `254${digits.slice(1)}`
        : digits;
      destination = normalizedMsisdn;
      displayDestination = `+${normalizedMsisdn}`;
    } else if (channel === 'bank') {
      const acctClean = bankAccountNumber.replace(/\s+/g, '');
      const bankMatch = kenyaBanks.find((b) => b.code === bankCode);
      if (!bankCode || !bankMatch) {
        return {
          ok: false,
          error: 'Select a valid Kenyan bank for your payout.',
        };
      }
      if (acctClean.length < 6 || acctClean.length > 32) {
        return {
          ok: false,
          error: 'Enter a valid Kenyan bank account number (6 to 32 characters).',
        };
      }
      if (accountHolderName.trim().length < 3) {
        return {
          ok: false,
          error: 'Enter the full account holder name matching your bank account.',
        };
      }
      selectedBankName = bankMatch.name;
      destination = acctClean;
      displayDestination = `${selectedBankName} · ${acctClean}`;
    } else {
      const emailClean = paypalEmail.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailClean)) {
        return {
          ok: false,
          error: 'Enter a valid PayPal email address.',
        };
      }
      destination = emailClean;
      displayDestination = emailClean;
    }

    const grossUsd = internalUnitToUsd(feeBreakdown.grossKes, config);
    const netUsd = internalUnitToUsd(feeBreakdown.netKes, config);
    const openCount = historyList.filter((w) => {
      const s = normalizeWithdrawalStatus(w.status);
      return s === 'pending' || s === 'under_review' || s === 'processing';
    }).length;
    const expectedInitialStatus: 'pending' | 'under_review' =
      feeBreakdown.grossKes >= requireAdminApprovalAboveKes || openCount >= 3
        ? 'under_review'
        : 'pending';

    return {
      ok: true,
      confirmation: {
        payload: {
          amountKes: feeBreakdown.grossKes,
          amountUsd: grossUsd,
          channel,
          destination,
          bankCode: channel === 'bank' ? bankCode : undefined,
          bankName: channel === 'bank' ? selectedBankName : undefined,
          accountName:
            channel === 'bank'
              ? accountHolderName.trim()
              : channel === 'mpesa'
              ? accountHolderName.trim() || undefined
              : undefined,
          clientRequestId,
        },
        channelLabel:
          channel === 'mpesa'
            ? 'M-Pesa Mobile Money'
            : channel === 'bank'
            ? 'Kenyan Bank Transfer'
            : 'PayPal Payout',
        displayDestination,
        grossKes: feeBreakdown.grossKes,
        grossUsd,
        feeKes: feeBreakdown.feeKes,
        netKes: feeBreakdown.netKes,
        netUsd,
        availableBeforeKes: availableEarningsKes,
        availableAfterKes: Math.max(0, Math.round((availableEarningsKes - feeBreakdown.grossKes) * 100) / 100),
        expectedInitialStatus,
        providerReady: channel === 'paypal' ? paypalPayoutsReady : paystackTransfersReady,
      },
    };
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    setWithdrawError(null);
    setWithdrawSuccessNote(null);
    setConfirmModalError(null);

    const validation = buildValidatedConfirmation();
    if (!validation.ok) {
      if (validation.needsKyc) {
        handleOpenKycSection(validation.error);
      } else {
        setWithdrawError(validation.error);
      }
      return;
    }

    setPendingConfirmation(validation.confirmation);
  };

  const handleConfirmWithdrawal = async () => {
    if (!pendingConfirmation || !onRequestWithdrawal) return;
    if (submitLockRef.current || submitting) return;

    submitLockRef.current = true;
    setSubmitting(true);
    setConfirmModalError(null);
    setWithdrawError(null);

    const snapshot = pendingConfirmation;
    try {
      const rawResult = await onRequestWithdrawal(snapshot.payload);
      const isObjectResult = typeof rawResult === 'object' && rawResult !== null;
      const succeeded = isObjectResult ? rawResult.ok : rawResult !== false;

      if (!succeeded) {
        const errMsg =
          (isObjectResult && rawResult.error) ||
          'Withdrawal could not be submitted. Please check your details and try again.';
        setConfirmModalError(errMsg);
        setWithdrawError(errMsg);
        return;
      }

      const reference = isObjectResult ? rawResult.reference : undefined;
      const statusLabel = isObjectResult && rawResult.status
        ? getWithdrawalStatusMeta(rawResult.status).label
        : snapshot.expectedInitialStatus === 'under_review'
        ? 'Under Review'
        : 'Pending';
      const isDuplicate = isObjectResult ? Boolean(rawResult.duplicate) : false;
      const dispatchNote = isObjectResult ? rawResult.dispatchNote : undefined;

      setPendingConfirmation(null);
      setBankAccountNumber('');
      rotateRequestId();
      setWithdrawSuccessNote(
        isDuplicate && reference
          ? `Duplicate submission prevented — your existing withdrawal ${reference} remains recorded (${statusLabel}).`
          : `Withdrawal${reference ? ` ${reference}` : ''} of ${formatKesCurrency(
              snapshot.grossKes
            )} (Fee: ${formatKesCurrency(snapshot.feeKes)} · Net: ${formatKesCurrency(
              snapshot.netKes
            )}) submitted via ${snapshot.channelLabel}. Status: ${statusLabel} — funds are reserved until verified payment settlement.${
              dispatchNote ? ` ${dispatchNote}` : ''
            }`
      );
    } catch {
      const errMsg = 'Unable to reach the withdrawal service. Please try again safely.';
      setConfirmModalError(errMsg);
      setWithdrawError(errMsg);
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Wallet Separation Guard Banner */}
      <div className="rounded-xl p-3.5 bg-[#090D16] border border-vybeCyan/30 flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <Wallet className="w-4 h-4 text-vybeCyan shrink-0 mt-0.5" />
          <div className="text-[11px] text-zinc-300 leading-relaxed">
            <strong className="text-white">Strict 3-Wallet Separation:</strong>{' '}
            <span>Purchased VC ({liveWallet.purchasedCoins.toLocaleString()} VC)</span> &amp;{' '}
            <span>Bonus VC ({(liveWallet.bonusCoins ?? 0).toLocaleString()} VC)</span> are{' '}
            <strong className="text-amber-300">non-withdrawable</strong> virtual coins for in-app
            gifting &amp; calls only. Only verified{' '}
            <strong className="text-emerald-300">Creator Cash Earnings</strong> from 70% gift and
            paid Voice/Video call revenue share may be withdrawn.
          </div>
        </div>
        {onOpenRevenueSplit && (
          <button
            type="button"
            onClick={onOpenRevenueSplit}
            className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-vybeCyan cursor-pointer shrink-0 transition"
          >
            70/30 Split Calculator →
          </button>
        )}
      </div>

      {/* 4 Creator Earnings USD + KES KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums">
        <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/10">
          <div className="text-[11px] font-sans text-zinc-400">Total Lifetime Earnings</div>
          <div className="text-base sm:text-lg font-extrabold text-white mt-0.5">
            {formatUsdAmount(internalUnitToUsd(totalEarningsKes, config))} USD
          </div>
          <div className="text-[10px] text-zinc-500">
            {formatKesCurrency(totalEarningsKes)} · Gifts &amp; Paid Calls (70%)
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#090B10] border border-emerald-500/35">
          <div className="text-[11px] font-sans text-emerald-300">Available Earnings</div>
          <div className="text-base sm:text-lg font-extrabold text-emerald-400 mt-0.5">
            {formatUsdAmount(internalUnitToUsd(availableEarningsKes, config))} USD
          </div>
          <div className="text-[10px] text-zinc-400">
            {formatKesCurrency(availableEarningsKes)} withdrawable
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#090B10] border border-amber-400/25">
          <div className="text-[11px] font-sans text-zinc-400">Pending / In Review</div>
          <div className="text-base sm:text-lg font-extrabold text-amber-300 mt-0.5">
            {formatUsdAmount(internalUnitToUsd(pendingEarningsKes, config))} USD
          </div>
          <div className="text-[10px] text-zinc-500">
            {formatKesCurrency(pendingEarningsKes)} during settlement
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#090B10] border border-white/10">
          <div className="text-[11px] font-sans text-zinc-400">Total Withdrawn</div>
          <div className="text-base sm:text-lg font-extrabold text-vybeCyan mt-0.5">
            {formatUsdAmount(internalUnitToUsd(withdrawnKes, config))} USD
          </div>
          <div className="text-[10px] text-zinc-500">
            {formatKesCurrency(withdrawnKes)} ·{' '}
            {historyList.filter((w) => normalizeWithdrawalStatus(w.status) === 'completed').length}{' '}
            settled payout(s)
          </div>
        </div>
      </div>

      {/* Revenue Stream Summary: Gifts vs Paid Voice & Video Calls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono tabular-nums">
        <div className="p-3.5 rounded-xl bg-surface border border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Gift className="w-4 h-4 text-vybePink shrink-0" />
            <div className="min-w-0 font-sans">
              <div className="text-xs font-bold text-white">Gifts Income ({config.creatorSharePercent}%)</div>
              <div className="text-[10px] text-zinc-400">
                {earningsByGift.reduce((s, g) => s + g.totalUnits, 0)} gift(s) credited
              </div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs font-extrabold text-emerald-300">
              {formatUsdAmount(internalUnitToUsd(giftIncomeKes, config))} USD
            </div>
            <div className="text-[10px] text-zinc-400">{formatKesCurrency(giftIncomeKes)}</div>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-surface border border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Video className="w-4 h-4 text-vybeCyan shrink-0" />
            <div className="min-w-0 font-sans">
              <div className="text-xs font-bold text-white">Paid Calls Income ({config.creatorSharePercent}%)</div>
              <div className="text-[10px] text-zinc-400">
                Voice, Discover &amp; Video tiers · {paidCallEntries.length} call session(s)
              </div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs font-extrabold text-vybeCyan">
              {formatUsdAmount(internalUnitToUsd(paidCallIncomeKes, config))} USD
            </div>
            <div className="text-[10px] text-zinc-400">{formatKesCurrency(paidCallIncomeKes)}</div>
          </div>
        </div>
      </div>

      {/* Identity Verification (KYC) & Kenyan Financial Compliance */}
      <div
        ref={kycSectionRef}
        className="rounded-xl bg-card border border-white/10 p-4 space-y-3 scroll-mt-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {kycStatus === 'verified' ? (
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
            )}
            <div>
              <h3 className="font-display font-bold text-xs sm:text-sm text-white">
                Identity &amp; Payout Eligibility (18+ KYC &amp; Kenyan Compliance)
              </h3>
              <p className="text-[11px] text-zinc-400">
                KYC Status:{' '}
                <strong
                  className={
                    kycStatus === 'verified'
                      ? 'text-emerald-300'
                      : kycStatus === 'rejected'
                      ? 'text-rose-300'
                      : 'text-amber-300'
                  }
                >
                  {kycStatus.toUpperCase()}
                </strong>
                {kyc?.idLast4 ? ` · ID ****${kyc.idLast4}` : ''}
                {kyc?.legalName ? ` · ${kyc.legalName}` : ''}
              </p>
            </div>
          </div>

          {onSubmitKyc && (
            <button
              type="button"
              onClick={() => setKycFormOpen((v) => !v)}
              className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/12 border border-white/10 text-[11px] font-bold text-zinc-200 cursor-pointer transition"
            >
              {kycFormOpen
                ? 'Hide KYC Form'
                : kycStatus === 'verified'
                ? 'Update KYC Details'
                : 'Complete KYC Verification'}
            </button>
          )}
        </div>

        {complianceChecklist.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {complianceChecklist.map((item) => (
              <div
                key={item.id}
                className={`p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
                  item.met
                    ? 'bg-emerald-500/8 border-emerald-500/25 text-zinc-200'
                    : 'bg-amber-500/8 border-amber-500/25 text-zinc-300'
                }`}
              >
                {item.met ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-bold text-white">{item.label}</div>
                  <div className="text-[10px] text-zinc-400">{item.detail}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {kyc?.rejectionReason && kycStatus === 'rejected' && (
          <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-[11px] text-rose-200">
            <strong>KYC Review Note:</strong> {kyc.rejectionReason}
          </div>
        )}

        {kycFormOpen && onSubmitKyc && (
          <form
            onSubmit={(e) => void handleKycFormSubmit(e)}
            className="pt-3 border-t border-white/10 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                ref={kycLegalNameInputRef}
                type="text"
                required
                value={kycLegalName}
                onChange={(e) => setKycLegalName(e.target.value)}
                placeholder="Full Legal Name (as on National ID / Bank)"
                className="min-h-[40px] bg-obsidian border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              />
              <input
                type="text"
                required
                value={kycIdNumber}
                onChange={(e) => setKycIdNumber(e.target.value)}
                placeholder="Kenyan National ID or Passport No."
                className="min-h-[40px] bg-obsidian border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              />
              <input
                type="tel"
                required
                value={kycPhone}
                onChange={(e) => setKycPhone(e.target.value)}
                placeholder="M-Pesa / Contact Phone (07XX XXX XXX)"
                className="min-h-[40px] bg-obsidian border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              />
              <input
                type="text"
                value={kycCountry}
                onChange={(e) => setKycCountry(e.target.value)}
                placeholder="Country (e.g. Kenya)"
                className="min-h-[40px] bg-obsidian border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              />
            </div>

            <label className="flex items-start gap-2 text-[11px] text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={kycAgeConfirmed}
                onChange={(e) => setKycAgeConfirmed(e.target.checked)}
                className="mt-0.5 accent-vybeCyan"
              />
              <span>
                I confirm that I am at least 18 years old and that my payout details comply with
                Kenyan AML/KYC and applicable KRA tax reporting obligations.
              </span>
            </label>

            {kycError && (
              <div className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-[11px] text-rose-200">
                {kycError}
              </div>
            )}
            {kycSavedNote && (
              <div className="p-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[11px] text-emerald-200">
                {kycSavedNote}
              </div>
            )}

            <button
              type="submit"
              disabled={kycBusy}
              className="px-4 py-2 min-h-[38px] rounded-xl bg-vybeCyan text-obsidian font-extrabold text-xs hover:brightness-110 disabled:opacity-60 cursor-pointer transition"
            >
              {kycBusy ? 'Submitting KYC...' : 'Submit Verification Details'}
            </button>
          </form>
        )}

        <p className="text-[10px] text-zinc-400 leading-relaxed">
          Real-money disbursements require approved payment-provider business activation (Paystack
          Transfers Kenya / PayPal Payouts), 18+ KYC identity verification, and adherence to
          applicable Kenyan financial regulations. Withdrawals are never marked Completed without
          verified settlement confirmation.
        </p>
      </div>

      {/* Main Split: KES Withdrawal Form + Earnings by Gifts Received */}
      <div className={compactHeader ? 'space-y-5' : 'grid grid-cols-1 lg:grid-cols-2 gap-5'}>
        {/* KES Withdrawal Request Form */}
        <form
          noValidate
          onSubmit={handleWithdrawSubmit}
          className="rounded-xl bg-card border border-white/10 p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-sm text-white">
                Withdraw Creator Earnings (KES)
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Min {formatKesCurrency(minWithdrawalKes)} · Max{' '}
                {formatKesCurrency(maxWithdrawalKes)}
              </p>
            </div>
            <span
              className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                isKycCleared
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              }`}
            >
              {isKycCleared ? 'KYC Verified' : requireKyc ? 'KYC Review Active' : '18+ Eligible'}
            </span>
          </div>

          {/* 3 Payout Rails: M-Pesa, Kenyan Bank, PayPal */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              {
                id: 'mpesa' as const,
                title: 'M-Pesa',
                sub: `Fee: ${formatKesCurrency(wConfig?.mpesaFeeKes ?? config.mpesaFeeKes ?? 25)}`,
                badge: paystackTransfersReady ? 'Paystack B2C' : 'M-Pesa Rail',
                icon: Smartphone,
              },
              {
                id: 'bank' as const,
                title: 'Kenyan Bank',
                sub: `Fee: ${formatKesCurrency(wConfig?.bankFeeKes ?? config.bankFeeKes ?? 100)}`,
                badge: paystackTransfersReady ? 'Paystack EFT' : 'KE Bank',
                icon: Building2,
              },
              {
                id: 'paypal' as const,
                title: 'PayPal',
                sub: `Fee: ${wConfig?.paypalFeePercent ?? config.paypalFeePercent ?? 2.5}%`,
                badge: paypalPayoutsReady ? 'Approved' : 'Approval Req.',
                icon: Wallet,
              },
            ].map((rail) => {
              const Icon = rail.icon;
              const active = channel === rail.id;
              return (
                <button
                  key={rail.id}
                  type="button"
                  onClick={() => {
                    setChannel(rail.id);
                    setWithdrawError(null);
                    setWithdrawSuccessNote(null);
                    rotateRequestId();
                  }}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    active
                      ? 'bg-vybeCyan/12 border-vybeCyan'
                      : 'bg-surface border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-vybeCyan' : 'text-zinc-400'}`} />
                      <span>{rail.title}</span>
                    </div>
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-1">{rail.sub}</div>
                  <div className="text-[9px] font-mono text-vybeCyan mt-0.5">{rail.badge}</div>
                </button>
              );
            })}
          </div>

          {/* Amount (KES) + Quick Presets */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="creator-withdraw-kes-input"
                className="text-xs font-bold text-white"
              >
                Withdrawal Amount (KES)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: `KES ${minWithdrawalKes}`, val: minWithdrawalKes },
                  { label: 'KES 1,000', val: 1000 },
                  {
                    label: '50%',
                    val: Math.max(minWithdrawalKes, Math.floor(availableEarningsKes * 0.5)),
                  },
                  {
                    label: 'Max',
                    val: Math.floor(Math.min(maxWithdrawalKes, availableEarningsKes)),
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={preset.val < minWithdrawalKes || preset.val > availableEarningsKes}
                    onClick={() => {
                      setAmountKesInput(String(preset.val));
                      setWithdrawError(null);
                      rotateRequestId();
                    }}
                    className="px-2 py-1 rounded-lg bg-surface border border-white/10 hover:border-vybeCyan/50 disabled:opacity-40 text-[10px] font-mono font-bold text-zinc-200 cursor-pointer transition"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <input
              id="creator-withdraw-kes-input"
              type="number"
              min={minWithdrawalKes}
              max={maxWithdrawalKes}
              step="1"
              value={amountKesInput}
              onChange={(e) => {
                setAmountKesInput(e.target.value);
                setWithdrawError(null);
                rotateRequestId();
              }}
              placeholder={`Enter KES amount (min ${minWithdrawalKes})`}
              className="w-full min-h-[42px] bg-obsidian border border-white/15 rounded-xl px-3.5 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-vybeCyan"
            />
          </div>

          {/* Channel-Specific Destination Fields */}
          {channel === 'mpesa' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="tel"
                required
                value={mpesaPhone}
                onChange={(e) => {
                  setMpesaPhone(e.target.value);
                  setWithdrawError(null);
                  rotateRequestId();
                }}
                placeholder="M-Pesa Mobile (e.g. 0712345678)"
                className="min-h-[42px] bg-obsidian border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              />
              <input
                type="text"
                value={accountHolderName}
                onChange={(e) => {
                  setAccountHolderName(e.target.value);
                  rotateRequestId();
                }}
                placeholder="Registered M-Pesa Name (optional)"
                className="min-h-[42px] bg-obsidian border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              />
            </div>
          ) : channel === 'bank' ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Kenyan Bank"
                  value={bankCode}
                  onChange={(e) => {
                    setBankCode(e.target.value);
                    setWithdrawError(null);
                    rotateRequestId();
                  }}
                  className="w-full min-h-[42px] bg-obsidian border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
                >
                  {kenyaBanks.map((bank) => (
                    <option key={bank.code} value={bank.code}>
                      {bank.name}
                    </option>
                  ))}
                </select>
                {loadingBanks && <Loader2 className="w-4 h-4 text-vybeCyan animate-spin shrink-0" />}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={bankAccountNumber}
                  onChange={(e) => {
                    setBankAccountNumber(e.target.value);
                    setWithdrawError(null);
                    rotateRequestId();
                  }}
                  placeholder="Kenyan Bank Account Number"
                  className="min-h-[42px] bg-obsidian border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
                />
                <input
                  type="text"
                  required
                  value={accountHolderName}
                  onChange={(e) => {
                    setAccountHolderName(e.target.value);
                    setWithdrawError(null);
                    rotateRequestId();
                  }}
                  placeholder="Account Holder Full Name"
                  className="min-h-[42px] bg-obsidian border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <input
                type="email"
                required
                value={paypalEmail}
                onChange={(e) => {
                  setPaypalEmail(e.target.value);
                  setWithdrawError(null);
                  rotateRequestId();
                }}
                placeholder="Verified PayPal Email Address"
                className="w-full min-h-[42px] bg-obsidian border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              />
              {!paypalPayoutsReady && (
                <p className="text-[10px] text-amber-300">
                  PayPal Payouts automatic disbursement is currently pending merchant approval —
                  requests are logged for verified manual finance review.
                </p>
              )}
            </div>
          )}

          {/* Fee & Net Payout Transparency Breakdown */}
          <div className="p-3 rounded-xl bg-obsidian border border-white/10 space-y-1.5 text-[11px] font-mono tabular-nums">
            <div className="flex items-center justify-between text-zinc-300">
              <span className="font-sans text-zinc-400">Gross Withdrawal:</span>
              <span>{formatKesCurrency(feeBreakdown.grossKes)}</span>
            </div>
            <div className="flex items-center justify-between text-zinc-300">
              <span className="font-sans text-zinc-400">
                Transaction Fee ({channel.toUpperCase()}):
              </span>
              <span className="text-amber-300">- {formatKesCurrency(feeBreakdown.feeKes)}</span>
            </div>
            <div className="flex items-center justify-between pt-1.5 border-t border-white/10 font-bold">
              <span className="font-sans text-white">Net Settlement Amount:</span>
              <span className="text-emerald-400">
                {formatKesCurrency(feeBreakdown.netKes)} (~
                {formatUsdAmount(internalUnitToUsd(feeBreakdown.netKes, config))})
              </span>
            </div>
          </div>

          {withdrawError && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-[11px] text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{withdrawError}</span>
            </div>
          )}

          {withdrawSuccessNote && (
            <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-[11px] text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{withdrawSuccessNote}</span>
            </div>
          )}

          <div className="space-y-2 pt-1">
            <button
              type={withdrawButtonState === 'verify_identity' ? 'button' : 'submit'}
              data-testid="withdraw-earnings-btn"
              disabled={
                withdrawButtonState === 'processing' ||
                withdrawButtonState === 'insufficient_balance'
              }
              onClick={
                withdrawButtonState === 'verify_identity'
                  ? () =>
                      handleOpenKycSection(
                        !isAgeEligible
                          ? 'Confirm 18+ age eligibility in the KYC verification section above before withdrawing.'
                          : kycStatus === 'pending'
                          ? 'Your KYC submission is pending Admin approval. You can review your details above.'
                          : kycStatus === 'rejected'
                          ? 'Update and resubmit your KYC identity details above to unlock withdrawals.'
                          : 'Complete your Creator KYC identity verification above to unlock withdrawals.'
                      )
                  : undefined
              }
              className={`w-full min-h-[50px] py-3 px-5 rounded-xl font-display font-extrabold text-sm tracking-wider uppercase flex items-center justify-center gap-2 transition ${
                withdrawButtonState === 'eligible'
                  ? 'bg-gradient-to-r from-vybePurple via-vybePink to-vybePurple text-white border border-white/25 shadow-lg shadow-vybePurple/35 hover:brightness-110 active:scale-[0.99] cursor-pointer'
                  : withdrawButtonState === 'verify_identity'
                  ? 'bg-amber-400 text-obsidian border border-amber-200/70 shadow-lg shadow-amber-500/20 hover:bg-amber-300 active:scale-[0.99] cursor-pointer'
                  : withdrawButtonState === 'processing'
                  ? 'bg-vybePurple/75 text-white border border-vybeCyan/40 cursor-wait'
                  : 'bg-rose-950/60 text-rose-100 border border-rose-400/50 cursor-not-allowed'
              }`}
            >
              {withdrawButtonState === 'processing' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>PROCESSING</span>
                </>
              ) : withdrawButtonState === 'verify_identity' ? (
                <>
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>VERIFY IDENTITY</span>
                </>
              ) : withdrawButtonState === 'insufficient_balance' ? (
                <>
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
                  <span>INSUFFICIENT BALANCE</span>
                </>
              ) : (
                <>
                  <span>WITHDRAW EARNINGS</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </>
              )}
            </button>

            <p className="text-[11px] text-center text-zinc-400">
              {withdrawButtonState === 'processing'
                ? 'Reserving funds atomically and generating your transaction reference...'
                : withdrawButtonState === 'verify_identity'
                ? !isAgeEligible
                  ? '18+ age verification is required before initiating payouts.'
                  : kycStatus === 'pending'
                  ? 'Identity verification submitted — awaiting Admin approval to enable payouts.'
                  : kycStatus === 'rejected'
                  ? 'KYC requires updates. Click VERIFY IDENTITY to resubmit.'
                  : 'Complete approved Creator KYC verification to withdraw cash earnings.'
                : withdrawButtonState === 'insufficient_balance'
                ? `Available Creator Cash Earnings: ${formatKesCurrency(
                    availableEarningsKes
                  )} · Minimum required: ${formatKesCurrency(minWithdrawalKes)}.`
                : `${channelDisplayLabel} · Net settlement ${formatKesCurrency(
                    feeBreakdown.netKes
                  )} — you will review and confirm before submitting.`}
            </p>
          </div>

          <div className="flex items-start gap-2 text-[11px] text-zinc-400 pt-1 border-t border-white/8">
            <Mail className="w-3.5 h-3.5 text-vybeCyan shrink-0 mt-0.5" />
            <span>
              Withdrawal or payment issue? Contact Vybe Payments Support:{' '}
              <a
                href={`mailto:${SUPPORT_EMAILS.payments}?subject=Vybe%20Connect%20Creator%20Withdrawal%20Support`}
                className="text-vybeCyan font-semibold underline hover:text-white"
              >
                {SUPPORT_EMAILS.payments}
              </a>
            </span>
          </div>
        </form>

        {/* Earnings by Gifts Received Breakdown */}
        <div className="rounded-xl bg-card border border-white/10 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-vybeCyan shrink-0" />
              <div>
                <h3 className="font-display font-bold text-sm text-white">
                  Earnings by Gifts Received ({config.creatorSharePercent}% Share)
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Calculated from each gift&apos;s published KES valuation in an immutable ledger
                </p>
              </div>
            </div>
          </div>

          {earningsByGift.length === 0 && paidCallEntries.length === 0 ? (
            <div className="py-8 px-4 text-center rounded-xl bg-surface border border-white/8 space-y-1.5">
              <p className="text-xs font-semibold text-zinc-300">
                No eligible gift or paid call earnings recorded yet.
              </p>
              <p className="text-[11px] text-zinc-500">
                When viewers send eligible gifts or book paid Voice/Video calls, 70% of the
                published value is credited to your Creator Cash Earnings ledger.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/8 max-h-[340px] overflow-y-auto no-scrollbar">
              {earningsByGift.map((row) => (
                <div
                  key={row.giftId || row.giftName}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-surface border border-white/10 flex items-center justify-center text-base shrink-0">
                      {row.emoji || '🎁'}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{row.giftName}</div>
                      <div className="text-[10px] text-zinc-400 font-mono">
                        {row.totalUnits}x · {row.totalCoinsVc.toLocaleString()} VC · Gross{' '}
                        {formatUsdAmount(internalUnitToUsd(row.publishedGrossKes, config))}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="text-xs font-extrabold text-emerald-400">
                      + {formatUsdAmount(internalUnitToUsd(row.creatorShareKes, config))} ({formatKesCurrency(row.creatorShareKes)})
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      Platform: {formatUsdAmount(internalUnitToUsd(row.platformShareKes, config))}
                    </div>
                  </div>
                </div>
              ))}
              {paidCallEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-vybeCyan/15 border border-vybeCyan/30 flex items-center justify-center text-base shrink-0">
                      📞
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {entry.giftName || 'Paid Voice/Video Call'}
                      </div>
                      <div className="text-[10px] text-zinc-400 font-mono">
                        Ref: {entry.sourceRefId.slice(0, 14)} · Gross{' '}
                        {formatUsdAmount(internalUnitToUsd(entry.grossKes, config))}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="text-xs font-extrabold text-vybeCyan">
                      + {formatUsdAmount(internalUnitToUsd(entry.creatorShareKes, config))} ({formatKesCurrency(entry.creatorShareKes)})
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      Platform: {formatUsdAmount(internalUnitToUsd(entry.platformShareKes, config))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Withdrawal History & 6-Status Reconciliation */}
      <div className="rounded-xl bg-card border border-white/10 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ArrowDownRight className="w-4 h-4 text-emerald-400" />
            <div>
              <h3 className="font-display font-bold text-sm text-white">
                Withdrawal History &amp; Settlement Tracking ({historyList.length})
              </h3>
              <p className="text-[11px] text-zinc-400">
                Statuses: Pending · Under Review · Processing · Completed · Failed · Reversed
              </p>
            </div>
          </div>
        </div>

        {historyList.length === 0 ? (
          <p className="text-xs text-zinc-500 py-3">
            No withdrawal requests submitted yet.
          </p>
        ) : (
          <div className="divide-y divide-white/8">
            {historyList.map((w) => {
              const meta = getWithdrawalStatusMeta(w.status);
              const canReconcile =
                onReconcileWithdrawal &&
                (meta.status === 'pending' ||
                  meta.status === 'under_review' ||
                  meta.status === 'processing');
              return (
                <div
                  key={w.id || w.reference}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-white">
                        {w.channel.toUpperCase()} · {w.destination}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-bold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 font-mono break-all">
                      Ref: {w.reference} · {w.createdAt}
                      {w.providerReference ? ` · Provider Ref: ${w.providerReference}` : ''}
                    </div>
                    {typeof w.feeKes === 'number' && typeof w.netAmountKes === 'number' && (
                      <div className="text-[10px] text-zinc-400 font-mono">
                        Fee: {formatKesCurrency(w.feeKes)} · Net Payout:{' '}
                        <span className="text-emerald-300">
                          {formatKesCurrency(w.netAmountKes)}
                        </span>
                      </div>
                    )}
                    {Array.isArray(w.fraudFlags) && w.fraudFlags.length > 0 && (
                      <div className="text-[10px] text-purple-200 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 text-amber-300 shrink-0" />
                        <span>Security review check: {w.fraudFlags.join(', ')}</span>
                      </div>
                    )}
                    {w.failureReason && (
                      <div className="text-[10px] text-rose-300">
                        Reason: {w.failureReason}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-xs font-extrabold text-emerald-400">
                        {formatKesCurrency(w.amountKes)}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        ~{formatUsdAmount(w.amountUsd ?? internalUnitToUsd(w.amountKes, config))}
                      </div>
                    </div>
                    {canReconcile && (
                      <button
                        type="button"
                        disabled={reconcilingRef === w.reference}
                        onClick={async () => {
                          setReconcilingRef(w.reference);
                          try {
                            await onReconcileWithdrawal(w.reference);
                          } finally {
                            setReconcilingRef(null);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/12 border border-white/12 text-[10px] font-bold text-vybeCyan inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${
                            reconcilingRef === w.reference ? 'animate-spin' : ''
                          }`}
                        />
                        <span>Reconcile</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="pt-2 border-t border-white/8 flex items-start gap-2 text-[11px] text-zinc-400">
          <HelpCircle className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
          <span>
            For delayed payouts, failed/reversed disbursements, or bank/M-Pesa reference checks,
            email{' '}
            <a
              href={`mailto:${SUPPORT_EMAILS.payments}?subject=Creator%20Payout%20Inquiry`}
              className="text-vybeCyan font-semibold underline hover:text-white"
            >
              {SUPPORT_EMAILS.payments}
            </a>{' '}
            with your Transaction Reference.
          </span>
        </div>
      </div>

      {/* Withdrawal Confirmation Modal */}
      {pendingConfirmation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-withdrawal-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => {
            if (!submitLockRef.current && !submitting) {
              setPendingConfirmation(null);
              setConfirmModalError(null);
            }
          }}
        >
          <div
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-card border border-white/15 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-vybePurple/20 border border-vybePurple/40 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4 text-vybeCyan" />
                </div>
                <div>
                  <h4
                    id="confirm-withdrawal-title"
                    className="font-display font-extrabold text-base text-white"
                  >
                    Confirm Withdrawal
                  </h4>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Review every detail below before reserving your earnings.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close confirmation dialog"
                disabled={submitting}
                onClick={() => {
                  setPendingConfirmation(null);
                  setConfirmModalError(null);
                }}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 disabled:opacity-40 cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-obsidian border border-emerald-500/30 text-center space-y-1">
              <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">
                Net Settlement Amount
              </div>
              <div className="font-mono tabular-nums text-2xl font-extrabold text-emerald-400">
                {formatKesCurrency(pendingConfirmation.netKes)}
              </div>
              <div className="text-[11px] font-mono text-zinc-400">
                ~{formatUsdAmount(pendingConfirmation.netUsd)} USD via{' '}
                <span className="text-vybeCyan font-semibold">
                  {pendingConfirmation.channelLabel}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-obsidian border border-white/10 divide-y divide-white/8 text-xs">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-zinc-400">Payout Method</span>
                <span className="font-bold text-white text-right">
                  {pendingConfirmation.channelLabel}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                <span className="text-zinc-400 shrink-0">Destination</span>
                <span className="font-mono font-semibold text-white text-right break-all">
                  {pendingConfirmation.displayDestination}
                </span>
              </div>
              {pendingConfirmation.payload.accountName && (
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-zinc-400">Account Holder</span>
                  <span className="font-semibold text-white text-right">
                    {pendingConfirmation.payload.accountName}
                  </span>
                </div>
              )}
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3 font-mono tabular-nums">
                <span className="font-sans text-zinc-400">Gross Amount</span>
                <span className="text-white font-semibold">
                  {formatKesCurrency(pendingConfirmation.grossKes)} (~
                  {formatUsdAmount(pendingConfirmation.grossUsd)})
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3 font-mono tabular-nums">
                <span className="font-sans text-zinc-400">Transaction Fee</span>
                <span className="text-amber-300 font-semibold">
                  - {formatKesCurrency(pendingConfirmation.feeKes)}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3 font-mono tabular-nums">
                <span className="font-sans text-zinc-400">Remaining Available</span>
                <span className="text-zinc-200 font-semibold">
                  {formatKesCurrency(pendingConfirmation.availableAfterKes)}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-zinc-400">Initial Status</span>
                <span
                  className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                    pendingConfirmation.expectedInitialStatus === 'under_review'
                      ? 'bg-vybePurple/20 text-purple-200 border-vybePurple/40'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                  }`}
                >
                  {pendingConfirmation.expectedInitialStatus === 'under_review'
                    ? 'Under Review'
                    : 'Pending'}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-surface border border-white/10 text-[11px] text-zinc-300 leading-relaxed flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-vybeCyan shrink-0 mt-0.5" />
              <span>
                The gross amount of{' '}
                <strong className="text-white">
                  {formatKesCurrency(pendingConfirmation.grossKes)}
                </strong>{' '}
                will be reserved from your Available Creator Cash Earnings with a unique
                transaction reference. Status will not be marked Completed until verified payment
                settlement.
                {!pendingConfirmation.providerReady
                  ? ' Automated disbursement is not active on this rail, so this request will queue for verified settlement.'
                  : ''}
              </span>
            </div>

            {confirmModalError && (
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-[11px] text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{confirmModalError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setPendingConfirmation(null);
                  setConfirmModalError(null);
                }}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/15 text-xs font-bold text-zinc-200 disabled:opacity-45 cursor-pointer transition"
              >
                Edit Details
              </button>
              <button
                type="button"
                data-testid="confirm-withdrawal-btn"
                disabled={submitting}
                onClick={() => void handleConfirmWithdrawal()}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-vybePurple via-vybePink to-vybePurple text-white border border-white/25 font-display font-extrabold text-xs tracking-wider uppercase flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-75 disabled:cursor-wait cursor-pointer transition"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>PROCESSING</span>
                  </>
                ) : (
                  <span>CONFIRM WITHDRAWAL</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
