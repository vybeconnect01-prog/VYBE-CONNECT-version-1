import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BarChart3,
  Bell,
  Check,
  Clock,
  Crown,
  EyeOff,
  Filter,
  Flame,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  buildOfficialVybePlusPlans,
  DEFAULT_PREMIUM_PLAN_CONFIG,
  PREMIUM_PROFILE_THEMES,
} from '../data/premiumConfig';
import {
  PremiumPlanConfig,
  PremiumProfileEffectId,
  PremiumProfileThemeId,
  PremiumUserPreferences,
  SubscriptionPlan,
  SubscriptionPlanId,
  UserProfile,
  UserSubscriptionState,
} from '../types/vybe';
import { VybePremiumBadge } from './VybePremiumBadge';

interface VybePremiumViewProps {
  user: UserProfile;
  premiumState: UserSubscriptionState | null;
  planConfig?: PremiumPlanConfig;
  kesPerUsd?: number;
  paystackConfigured?: boolean;
  paypalConfigured?: boolean;
  googlePlayComingSoon?: boolean;
  loadingStatus?: boolean;
  onSubscribe: (planId: SubscriptionPlanId, provider: 'paystack' | 'paypal') => void;
  onCancelSubscription: (reason?: string) => Promise<{ ok: boolean; error?: string }>;
  onRestoreSubscription: () => Promise<{ ok: boolean; message?: string }>;
  onUpdatePreferences: (
    patch: Partial<PremiumUserPreferences>
  ) => Promise<{ ok: boolean; error?: string }>;
  onMarkNotificationsRead: () => Promise<void>;
  onNavigateSection?: (section: 'discover' | 'insights' | 'match' | 'communities' | 'profile') => void;
}

const PROFILE_EFFECT_OPTIONS: Array<{
  id: PremiumProfileEffectId;
  label: string;
  desc: string;
}> = [
  { id: 'none', label: 'Clean Frame', desc: 'Crisp minimalist border' },
  { id: 'pulse_ring', label: 'Halo Ring', desc: 'Refined violet perimeter aura' },
  { id: 'amethyst_shimmer', label: 'Amethyst Shimmer', desc: 'Deep purple metallic edge' },
  { id: 'obsidian_aura', label: 'Obsidian Aura', desc: 'High-contrast monochrome halo' },
];

function formatDateLabel(iso?: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getStatusDisplay(state: UserSubscriptionState | null): {
  label: string;
  detail: string;
  toneClass: string;
} {
  if (!state) {
    return {
      label: 'Free Member',
      detail: 'Standard access · 1 free Discover boost daily',
      toneClass: 'bg-zinc-900 text-zinc-200 border-white/15',
    };
  }
  switch (state.status) {
    case 'active':
      return {
        label: 'VYBE+ Active',
        detail: state.renewalDate
          ? `Auto-renews on ${formatDateLabel(state.renewalDate)}`
          : 'All 7 VYBE+ benefits active',
        toneClass: 'bg-[#1D0B33] text-[#E9D5FF] border-[#A020F0]/60',
      };
    case 'canceled':
      return {
        label: state.entitlements.isActive ? 'Canceled · Active Until Period End' : 'Canceled',
        detail: state.expirationDate
          ? `Benefits remain active until ${formatDateLabel(state.expirationDate)}`
          : 'Auto-renewal disabled',
        toneClass: 'bg-amber-950/60 text-amber-200 border-amber-500/40',
      };
    case 'pending':
      return {
        label: 'Payment Pending',
        detail: 'Awaiting verified gateway confirmation before activating VYBE+',
        toneClass: 'bg-zinc-900 text-zinc-200 border-white/20',
      };
    case 'payment_failed':
      return {
        label: 'Payment Failed',
        detail: 'Last checkout did not complete. Retry with PayPal or Paystack.',
        toneClass: 'bg-rose-950/60 text-rose-200 border-rose-500/40',
      };
    case 'expired':
      return {
        label: 'Membership Expired',
        detail: 'Standard ads & limits restored. Renew anytime to reactivate VYBE+.',
        toneClass: 'bg-zinc-900 text-zinc-300 border-white/15',
      };
    case 'refunded':
      return {
        label: 'Refunded · Revoked',
        detail: 'This subscription was refunded and VYBE+ privileges were revoked.',
        toneClass: 'bg-rose-950/60 text-rose-200 border-rose-500/40',
      };
    default:
      return {
        label: 'Free Member',
        detail: 'Upgrade to VYBE+ for ad-free streaming, +5 daily boosts & creator analytics',
        toneClass: 'bg-zinc-900 text-zinc-200 border-white/15',
      };
  }
}

export function VybePremiumView({
  user,
  premiumState,
  planConfig,
  kesPerUsd = 130,
  paystackConfigured = false,
  paypalConfigured = false,
  googlePlayComingSoon = true,
  loadingStatus = false,
  onSubscribe,
  onCancelSubscription,
  onRestoreSubscription,
  onUpdatePreferences,
  onMarkNotificationsRead,
  onNavigateSection,
}: VybePremiumViewProps) {
  const effectiveConfig = premiumState?.planConfig || planConfig || DEFAULT_PREMIUM_PLAN_CONFIG;
  const plans = useMemo(
    () => buildOfficialVybePlusPlans(effectiveConfig, kesPerUsd),
    [effectiveConfig, kesPerUsd]
  );
  const annualSavingsKes = Math.max(
    0,
    effectiveConfig.monthlyPriceKes * 12 - effectiveConfig.annualPriceKes
  );

  // PayPal is default & preferred gateway per project policy
  const [selectedGateway, setSelectedGateway] = useState<'paypal' | 'paystack'>('paypal');
  const [confirmPlan, setConfirmPlan] = useState<SubscriptionPlan | null>(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Customization draft synced with server preferences
  const [showBadge, setShowBadge] = useState<boolean>(
    premiumState?.preferences?.showBadge ?? true
  );
  const [profileTheme, setProfileTheme] = useState<PremiumProfileThemeId>(
    premiumState?.preferences?.profileTheme ?? 'royal_amethyst'
  );
  const [profileEffect, setProfileEffect] = useState<PremiumProfileEffectId>(
    premiumState?.preferences?.profileEffect ?? 'pulse_ring'
  );
  const [customTagline, setCustomTagline] = useState<string>(
    premiumState?.preferences?.customTagline ?? ''
  );

  useEffect(() => {
    if (!premiumState?.preferences) return;
    setShowBadge(premiumState.preferences.showBadge);
    setProfileTheme(premiumState.preferences.profileTheme);
    setProfileEffect(premiumState.preferences.profileEffect);
    setCustomTagline(premiumState.preferences.customTagline);
  }, [premiumState?.preferences]);

  const isEntitled = Boolean(premiumState?.entitlements?.isActive);
  const statusDisplay = getStatusDisplay(premiumState);
  const unreadNotifications = (premiumState?.notifications || []).filter((n) => !n.read);
  const boostQuota = premiumState?.boostQuota;
  const totalDailyLimit = boostQuota?.totalDailyLimit ?? (isEntitled ? 6 : 1);
  const remainingToday = boostQuota?.remainingToday ?? (isEntitled ? 6 : 1);
  const usedToday = boostQuota?.usedToday ?? 0;

  const activePlanLabel =
    premiumState?.planId === 'vybe_plus_annual'
      ? `VYBE PREMIUM Annual (KES ${effectiveConfig.annualPriceKes.toLocaleString()}/yr)`
      : premiumState?.planId === 'vybe_plus_monthly'
      ? `VYBE PREMIUM Monthly (KES ${effectiveConfig.monthlyPriceKes.toLocaleString()}/mo)`
      : 'Free Plan';

  const handleConfirmCheckout = () => {
    if (!confirmPlan) return;
    const planId = confirmPlan.id as SubscriptionPlanId;
    setConfirmPlan(null);
    onSubscribe(planId, selectedGateway);
  };

  const handleCancelConfirmed = async () => {
    setBusyAction('cancel');
    setFeedback(null);
    const res = await onCancelSubscription(cancelReason.trim() || undefined);
    setBusyAction(null);
    setCancelModalOpen(false);
    setCancelReason('');
    if (res.ok) {
      setFeedback({
        type: 'ok',
        text: 'Auto-renewal canceled. Your VYBE+ access remains active until your current billing period ends.',
      });
    } else {
      setFeedback({
        type: 'err',
        text: res.error || 'Unable to cancel subscription.',
      });
    }
  };

  const handleRestore = async () => {
    setBusyAction('restore');
    setFeedback(null);
    const res = await onRestoreSubscription();
    setBusyAction(null);
    setFeedback({
      type: res.ok ? 'ok' : 'err',
      text: res.message || (res.ok ? 'Subscription status synchronized.' : 'No active subscription found to restore.'),
    });
  };

  const handleSavePreferences = async () => {
    if (!isEntitled) {
      setFeedback({
        type: 'err',
        text: 'Activate VYBE+ Monthly or Annual to customize your profile theme and badge.',
      });
      return;
    }
    setBusyAction('prefs');
    setFeedback(null);
    const res = await onUpdatePreferences({
      showBadge,
      profileTheme,
      profileEffect,
      customTagline: customTagline.trim().slice(0, 60),
    });
    setBusyAction(null);
    if (res.ok) {
      setFeedback({
        type: 'ok',
        text: 'VYBE+ profile styling and badge preferences saved.',
      });
    } else {
      setFeedback({
        type: 'err',
        text: res.error || 'Could not update VYBE+ preferences.',
      });
    }
  };

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-black pt-5 pb-28 lg:pb-10 px-4 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Monochrome + Amethyst Hero Header */}
        <header className="rounded-2xl bg-gradient-to-br from-black via-[#120720] to-zinc-950 border border-[#A020F0]/40 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#C084FC]">
                <Crown className="w-3.5 h-3.5" />
                <span>VYBE PREMIUM · VYBE+</span>
              </span>
              <VybePremiumBadge
                active={isEntitled}
                showBadge={premiumState?.preferences?.showBadge !== false}
                size="sm"
              />
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-white">
              Elevate Every Frame, Stream &amp; Connection
            </h1>
            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
              Experience Vybe Connect completely ad-free, boost your Discover presence with +5 daily
              slots, unlock real creator analytics, and style your profile in monochrome &amp; amethyst.
            </p>
          </div>

          <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
            <div className={`px-3.5 py-2 rounded-xl border text-xs font-bold ${statusDisplay.toneClass}`}>
              {loadingStatus ? 'Checking membership...' : statusDisplay.label}
            </div>
            <button
              type="button"
              onClick={handleRestore}
              disabled={busyAction === 'restore'}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'restore' ? 'animate-spin' : ''}`} />
              <span>Restore Subscription</span>
            </button>
          </div>
        </header>

        {/* Feedback Banner */}
        {feedback && (
          <div
            role="status"
            className={`rounded-xl px-4 py-3 border text-xs font-semibold flex items-center justify-between gap-3 ${
              feedback.type === 'ok'
                ? 'bg-[#170928] border-[#A020F0]/50 text-[#E9D5FF]'
                : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss notice"
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Unread Subscription Lifecycle Notifications */}
        {unreadNotifications.length > 0 && (
          <div className="rounded-2xl bg-zinc-950 border border-[#A020F0]/45 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Bell className="w-4 h-4 text-[#C084FC]" />
                <span>Membership Updates ({unreadNotifications.length})</span>
              </div>
              <button
                type="button"
                onClick={() => void onMarkNotificationsRead()}
                className="text-[11px] font-bold text-[#C084FC] hover:underline cursor-pointer"
              >
                Mark all read
              </button>
            </div>
            <div className="space-y-2">
              {unreadNotifications.slice(0, 3).map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl bg-black/70 border border-white/10 px-3 py-2 flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-bold text-white">{n.title}</div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">{n.message}</p>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500 whitespace-nowrap">
                    {formatDateLabel(n.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Current Membership & Live Discover Boost Quota Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-2xl bg-zinc-950 border border-white/12 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Current Membership Status
                </div>
                <div className="font-display font-extrabold text-lg text-white mt-0.5 flex items-center gap-2">
                  <span>{activePlanLabel}</span>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">{statusDisplay.detail}</p>
              </div>
              {premiumState?.status === 'active' && premiumState.autoRenew && (
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(true)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-rose-950/60 border border-white/15 hover:border-rose-500/40 text-xs font-bold text-zinc-200 hover:text-rose-200 cursor-pointer transition"
                >
                  Cancel Subscription
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/10">
              <div>
                <div className="text-[11px] text-zinc-400">Start Date</div>
                <div className="text-xs font-mono font-bold text-white mt-0.5 tabular-nums">
                  {formatDateLabel(premiumState?.startDate)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">
                  {premiumState?.status === 'canceled' ? 'Access Ends' : 'Next Renewal'}
                </div>
                <div className="text-xs font-mono font-bold text-white mt-0.5 tabular-nums">
                  {formatDateLabel(premiumState?.expirationDate || premiumState?.renewalDate)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Auto-Renewal</div>
                <div className="text-xs font-bold text-white mt-0.5">
                  {premiumState?.autoRenew ? 'Enabled' : 'Off'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Payment Gateway</div>
                <div className="text-xs font-bold text-white mt-0.5 uppercase">
                  {premiumState?.provider || '—'}
                </div>
              </div>
            </div>
          </div>

          {/* Daily Discover Boost Quota */}
          <div className="rounded-2xl bg-zinc-950 border border-white/12 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Daily Discover Boosts
                </span>
                <Flame className="w-4 h-4 text-[#C084FC]" />
              </div>
              <div className="font-mono font-extrabold text-2xl text-white tabular-nums">
                {remainingToday} <span className="text-sm text-zinc-400 font-normal">/ {totalDailyLimit} left today</span>
              </div>
              <p className="text-[11px] text-zinc-400">
                {isEntitled
                  ? `${effectiveConfig.freeDailyBoosts} Free + ${effectiveConfig.additionalDailyBoosts} VYBE+ Boosts every day (UTC).`
                  : `${effectiveConfig.freeDailyBoosts} free boost daily · Upgrade for +${effectiveConfig.additionalDailyBoosts} extra boosts.`}
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-full h-2 rounded-full bg-zinc-900 overflow-hidden">
                <div
                  className="h-full bg-[#A020F0] transition-all"
                  style={{
                    width: `${Math.min(100, Math.round(((totalDailyLimit - usedToday) / Math.max(1, totalDailyLimit)) * 100))}%`,
                  }}
                />
              </div>
              {onNavigateSection && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('discover')}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-extrabold cursor-pointer transition"
                >
                  Use Boost in Discover
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Payment Gateway Selection (PayPal Preferred · Paystack · Google Play Coming Soon) */}
        <div className="rounded-2xl bg-zinc-950 border border-white/12 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-white">
                Choose Official Plan &amp; Payment Method
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Instant verified activation upon payment confirmation · No hidden coin bundles · Cancel anytime
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedGateway('paypal')}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                  selectedGateway === 'paypal'
                    ? 'bg-white text-black border-white'
                    : 'bg-zinc-900 text-zinc-200 border-white/15 hover:border-white/35'
                }`}
              >
                <span>PayPal</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold ${
                    selectedGateway === 'paypal'
                      ? 'bg-[#A020F0] text-white'
                      : 'bg-[#A020F0]/25 text-[#D8B4FE]'
                  }`}
                >
                  Preferred
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedGateway('paystack')}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  selectedGateway === 'paystack'
                    ? 'bg-white text-black border-white'
                    : 'bg-zinc-900 text-zinc-200 border-white/15 hover:border-white/35'
                }`}
              >
                Paystack (KES M-Pesa / Card)
              </button>

              {googlePlayComingSoon && (
                <button
                  type="button"
                  disabled
                  title="Google Play Billing integration is coming soon"
                  className="min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-zinc-900/50 text-zinc-500 border border-white/10 cursor-not-allowed inline-flex items-center gap-1.5"
                >
                  <span>Google Play Billing</span>
                  <span className="text-[10px] uppercase tracking-wider text-zinc-400 bg-zinc-800 px-1.5 py-0.5 rounded">
                    Coming Soon
                  </span>
                </button>
              )}
            </div>
          </div>

          {!paypalConfigured && selectedGateway === 'paypal' && (
            <div className="rounded-xl bg-zinc-900/80 border border-white/10 px-3.5 py-2.5 text-[11px] text-zinc-300">
              PayPal is selected as the preferred checkout method. If live PayPal keys are pending on this host, checkout will inform you safely without charging.
            </div>
          )}
          {!paystackConfigured && selectedGateway === 'paystack' && (
            <div className="rounded-xl bg-zinc-900/80 border border-white/10 px-3.5 py-2.5 text-[11px] text-zinc-300">
              Paystack KES M-Pesa/Card checkout requires configured server Paystack keys; PayPal remains the preferred gateway.
            </div>
          )}

          {/* Official Monthly & Annual Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {plans.map((plan) => {
              const isCurrentPlan =
                isEntitled && premiumState?.planId === plan.id && premiumState?.status === 'active';
              const isAnnual = plan.billingCycle === 'annual';
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl p-5 border flex flex-col justify-between gap-5 ${
                    isAnnual
                      ? 'bg-gradient-to-br from-[#140724] via-black to-zinc-950 border-[#A020F0]/65'
                      : 'bg-black border-white/15'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#C084FC]">
                        {isAnnual ? 'Annual Billing' : 'Monthly Billing'}
                      </span>
                      {isAnnual && annualSavingsKes > 0 && (
                        <span className="px-2.5 py-1 rounded bg-[#A020F0] text-white text-[11px] font-extrabold font-mono tabular-nums">
                          Save KES {annualSavingsKes.toLocaleString()}
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="font-display font-extrabold text-xl text-white">
                        {plan.name}
                      </h3>
                      <p className="text-xs text-zinc-400 mt-0.5">{plan.audience}</p>
                    </div>

                    <div className="pt-1">
                      <div className="font-mono font-extrabold text-3xl text-white tabular-nums">
                        KES {plan.priceKes.toLocaleString()}
                        <span className="text-xs font-sans font-normal text-zinc-400">
                          {' '}/ {isAnnual ? 'year' : 'month'}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-zinc-400 tabular-nums mt-0.5">
                        Approx. ${plan.priceUsd.toFixed(2)} USD via PayPal
                      </div>
                    </div>

                    <ul className="space-y-2 pt-2 border-t border-white/10">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-xs text-zinc-200">
                          <Check className="w-4 h-4 text-[#C084FC] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>

                    {plan.renewalText && (
                      <p className="text-[11px] text-zinc-400 leading-relaxed pt-1">
                        {plan.renewalText}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={isCurrentPlan}
                    onClick={() => setConfirmPlan(plan)}
                    className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl text-xs font-extrabold transition ${
                      isCurrentPlan
                        ? 'bg-[#1D0B33] text-[#E9D5FF] border border-[#A020F0]/50 cursor-default'
                        : isAnnual
                        ? 'bg-[#A020F0] hover:bg-[#8E18D8] text-white cursor-pointer'
                        : 'bg-white hover:bg-zinc-200 text-black cursor-pointer'
                    }`}
                  >
                    {isCurrentPlan
                      ? 'Current Active Plan'
                      : `Subscribe ${isAnnual ? 'Annual' : 'Monthly'} via ${
                          selectedGateway === 'paypal' ? 'PayPal' : 'Paystack'
                        }`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* 7 Connected Benefits Live Hub & Plan Comparison */}
        <div className="rounded-2xl bg-zinc-950 border border-white/12 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-white">
                Plan Comparison &amp; Live App Privileges
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Every VYBE+ privilege is enforced server-side across Home Feed, Discover, Match, Friends, Chat, Communities &amp; Studio.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/12 text-zinc-400 uppercase text-[10px] tracking-wider">
                  <th className="py-2.5 pr-4">Benefit</th>
                  <th className="py-2.5 px-3">Free</th>
                  <th className="py-2.5 px-3 text-white">Monthly (KES {effectiveConfig.monthlyPriceKes.toLocaleString()})</th>
                  <th className="py-2.5 pl-3 text-[#C084FC]">Annual (KES {effectiveConfig.annualPriceKes.toLocaleString()})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-zinc-200">
                <tr>
                  <td className="py-3 pr-4 font-semibold flex items-center gap-2">
                    <Ban className="w-3.5 h-3.5 text-[#C084FC]" />
                    <span>Ad-Free Feed, Discover, Match, Chat &amp; Communities</span>
                  </td>
                  <td className="py-3 px-3 text-zinc-500">Sponsored cards shown</td>
                  <td className="py-3 px-3 font-semibold text-white">100% Ad-Free</td>
                  <td className="py-3 pl-3 font-semibold text-[#E9D5FF]">100% Ad-Free</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-semibold flex items-center gap-2">
                    <Flame className="w-3.5 h-3.5 text-[#C084FC]" />
                    <span>Daily Discover Boosts</span>
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-zinc-400">{effectiveConfig.freeDailyBoosts} / day</td>
                  <td className="py-3 px-3 font-mono tabular-nums font-bold text-white">
                    {effectiveConfig.freeDailyBoosts + effectiveConfig.additionalDailyBoosts} / day (+{effectiveConfig.additionalDailyBoosts})
                  </td>
                  <td className="py-3 pl-3 font-mono tabular-nums font-bold text-[#E9D5FF]">
                    {effectiveConfig.freeDailyBoosts + effectiveConfig.additionalDailyBoosts} / day (+{effectiveConfig.additionalDailyBoosts})
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-semibold flex items-center gap-2">
                    <Palette className="w-3.5 h-3.5 text-[#C084FC]" />
                    <span>VYBE+ Badge, 5 Profile Themes &amp; Avatar Halo Effects</span>
                  </td>
                  <td className="py-3 px-3 text-zinc-500">Standard look</td>
                  <td className="py-3 px-3 text-white">Included</td>
                  <td className="py-3 pl-3 text-[#E9D5FF]">Included</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-semibold flex items-center gap-2">
                    <BarChart3 className="w-3.5 h-3.5 text-[#C084FC]" />
                    <span>Real Creator Analytics &amp; Recent Profile Visitors</span>
                  </td>
                  <td className="py-3 px-3 text-zinc-500">Locked</td>
                  <td className="py-3 px-3 text-white">Full Insights</td>
                  <td className="py-3 pl-3 text-[#E9D5FF]">Full Insights</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-semibold flex items-center gap-2">
                    <Filter className="w-3.5 h-3.5 text-[#C084FC]" />
                    <span>Discovery Filters &amp; Friend Circle Categories</span>
                  </td>
                  <td className="py-3 px-3 text-zinc-500">Basic list</td>
                  <td className="py-3 px-3 text-white">Included</td>
                  <td className="py-3 pl-3 text-[#E9D5FF]">Included</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-semibold flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-[#C084FC]" />
                    <span>Exclusive Community Themes &amp; Organizer Spotlights</span>
                  </td>
                  <td className="py-3 px-3 text-zinc-500">Standard card</td>
                  <td className="py-3 px-3 text-white">Included</td>
                  <td className="py-3 pl-3 text-[#E9D5FF]">Included</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-semibold flex items-center gap-2">
                    <Wand2 className="w-3.5 h-3.5 text-[#C084FC]" />
                    <span>Create Studio Monochrome/Amethyst Filters &amp; Frames</span>
                  </td>
                  <td className="py-3 px-3 text-zinc-500">Standard camera</td>
                  <td className="py-3 px-3 text-white">Included</td>
                  <td className="py-3 pl-3 text-[#E9D5FF]">Included</td>
                </tr>
              </tbody>
            </table>
          </div>

          {onNavigateSection && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => onNavigateSection('discover')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-[11px] font-bold text-zinc-200 cursor-pointer"
              >
                Open Discover Boosts
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('insights')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-[11px] font-bold text-zinc-200 cursor-pointer"
              >
                Open Creator Analytics
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('match')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-[11px] font-bold text-zinc-200 cursor-pointer"
              >
                Open Match Filters
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('communities')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-[11px] font-bold text-zinc-200 cursor-pointer"
              >
                Open Community Themes
              </button>
            </div>
          )}
        </div>

        {/* VYBE+ Profile Customization Studio */}
        <div className="rounded-2xl bg-zinc-950 border border-white/12 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C084FC]" />
                <span>Profile Premium Studio</span>
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Preview and save your monochrome &amp; purple profile theme, avatar halo effect, and tagline for {user.handle}.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSavePreferences}
              disabled={!isEntitled || busyAction === 'prefs'}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#A020F0] hover:bg-[#8E18D8] disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-xs font-extrabold cursor-pointer disabled:cursor-not-allowed transition"
            >
              {busyAction === 'prefs' ? 'Saving...' : isEntitled ? 'Save Profile Style' : 'Requires VYBE+'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-xl bg-black border border-white/10">
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-2">
                    <span>Display VYBE+ Badge on Profile &amp; Posts</span>
                    {!showBadge && <EyeOff className="w-3.5 h-3.5 text-zinc-400" />}
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Toggle visibility of your monochrome &amp; purple VYBE+ crown badge
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!isEntitled}
                  onClick={() => setShowBadge((v) => !v)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-bold border transition cursor-pointer disabled:opacity-50 ${
                    showBadge
                      ? 'bg-[#A020F0] text-white border-[#A020F0]'
                      : 'bg-zinc-900 text-zinc-300 border-white/15'
                  }`}
                >
                  {showBadge ? 'Visible' : 'Hidden'}
                </button>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="vybe-premium-tagline"
                  className="text-[11px] font-bold uppercase tracking-wider text-zinc-400"
                >
                  Custom Profile Tagline (max 60 chars)
                </label>
                <input
                  id="vybe-premium-tagline"
                  type="text"
                  maxLength={60}
                  disabled={!isEntitled}
                  value={customTagline}
                  onChange={(e) => setCustomTagline(e.target.value)}
                  placeholder="e.g. Nairobi Nightlife & Sound Director"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-black border border-white/15 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#A020F0] disabled:opacity-50"
                />
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Avatar Halo Effect
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {PROFILE_EFFECT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!isEntitled}
                      onClick={() => setProfileEffect(opt.id)}
                      className={`min-h-[44px] p-2.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-50 ${
                        profileEffect === opt.id
                          ? 'bg-[#1D0B33] border-[#A020F0] text-white'
                          : 'bg-black border-white/10 text-zinc-300 hover:border-white/30'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="text-[10px] text-zinc-400">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Profile Banner &amp; Surface Theme
              </div>
              <div className="space-y-2">
                {PREMIUM_PROFILE_THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    disabled={!isEntitled}
                    onClick={() => setProfileTheme(theme.id)}
                    className={`w-full min-h-[46px] p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition cursor-pointer disabled:opacity-50 ${
                      profileTheme === theme.id
                        ? 'bg-[#170928] border-[#A020F0] text-white'
                        : 'bg-black border-white/10 text-zinc-300 hover:border-white/30'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold">{theme.name}</div>
                      <div className="text-[11px] text-zinc-400">{theme.desc}</div>
                    </div>
                    <span
                      className="w-5 h-5 rounded-full border border-white/30 shrink-0"
                      style={{ backgroundColor: theme.accentHex }}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Subscription Payment & Billing History */}
        <div className="rounded-2xl bg-zinc-950 border border-white/12 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-base text-white">
                Subscription Billing History
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Server-verified membership charges, renewals, cancellations, and refunds
              </p>
            </div>
            <ShieldCheck className="w-4 h-4 text-[#C084FC]" />
          </div>

          {(!premiumState?.transactions || premiumState.transactions.length === 0) ? (
            <div className="py-8 text-center text-xs text-zinc-500 border border-dashed border-white/10 rounded-xl">
              No subscription transactions recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {premiumState.transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-white flex items-center gap-2">
                      <span>
                        {tx.planId === 'vybe_plus_annual'
                          ? 'VYBE PREMIUM Annual'
                          : 'VYBE PREMIUM Monthly'}
                      </span>
                      <span className="text-[10px] uppercase font-mono text-zinc-400">
                        · {tx.eventType.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 font-mono tabular-nums">
                      Ref: {tx.reference} · {tx.provider.toUpperCase()} · {formatDateLabel(tx.createdAt)}
                    </div>
                    {tx.failureReason && (
                      <div className="text-[11px] text-rose-300">{tx.failureReason}</div>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-bold text-white">
                        KES {tx.amountKes.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-zinc-400">${tx.usdAmount.toFixed(2)} USD</div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded text-[10px] font-extrabold uppercase ${
                        tx.status === 'successful'
                          ? 'bg-[#1D0B33] text-[#E9D5FF] border border-[#A020F0]/50'
                          : tx.status === 'refunded' || tx.status === 'failed'
                          ? 'bg-rose-950 text-rose-200 border border-rose-500/40'
                          : 'bg-zinc-900 text-zinc-300 border border-white/15'
                      }`}
                    >
                      {tx.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pre-Checkout Subscription Confirmation Modal */}
      {confirmPlan && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm VYBE+ Subscription"
          onClick={() => setConfirmPlan(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-zinc-950 border border-[#A020F0]/50 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#C084FC]">
                  Subscription Confirmation
                </div>
                <h3 className="font-display font-extrabold text-lg text-white mt-0.5">
                  {confirmPlan.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmPlan(null)}
                aria-label="Close confirmation"
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-black border border-white/10 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Official Price</span>
                <span className="font-mono font-bold text-white tabular-nums">
                  KES {confirmPlan.priceKes.toLocaleString()} (~${confirmPlan.priceUsd.toFixed(2)} USD)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Billing Frequency</span>
                <span className="font-semibold text-white">
                  {confirmPlan.billingCycle === 'annual' ? 'Every 365 days (Annual)' : 'Every 30 days (Monthly)'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Payment Gateway</span>
                <span className="font-semibold text-white">
                  {selectedGateway === 'paypal' ? 'PayPal (Preferred)' : 'Paystack (KES)'}
                </span>
              </div>
              {confirmPlan.billingCycle === 'annual' && annualSavingsKes > 0 && (
                <div className="flex items-center justify-between text-[#C084FC] font-bold">
                  <span>Annual Savings</span>
                  <span className="font-mono tabular-nums">KES {annualSavingsKes.toLocaleString()}</span>
                </div>
              )}
            </div>

            <div className="text-[11px] text-zinc-400 space-y-1 leading-relaxed">
              <div className="flex items-start gap-2">
                <Clock className="w-3.5 h-3.5 text-[#C084FC] shrink-0 mt-0.5" />
                <span>
                  Auto-renewal keeps VYBE+ active uninterrupted. You can cancel anytime from your VYBE+ dashboard and retain benefits until your paid period ends.
                </span>
              </div>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmPlan(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-xs font-bold text-zinc-200 cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleConfirmCheckout}
                className="flex-1 min-h-[44px] rounded-xl bg-[#A020F0] hover:bg-[#8E18D8] text-xs font-extrabold text-white cursor-pointer"
              >
                Proceed to {selectedGateway === 'paypal' ? 'PayPal' : 'Paystack'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Subscription Confirmation Modal */}
      {cancelModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cancel VYBE+ Subscription"
          onClick={() => setCancelModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-zinc-950 border border-white/15 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-950 border border-rose-500/40 flex items-center justify-center text-rose-300 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-extrabold text-base text-white">
                  Cancel Auto-Renewal?
                </h3>
                <p className="text-xs text-zinc-400 mt-1">
                  Your VYBE+ membership benefits stay active until{' '}
                  <strong className="text-white">
                    {formatDateLabel(premiumState?.expirationDate || premiumState?.renewalDate)}
                  </strong>
                  , after which your account returns to Free without further billing.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="vybe-cancel-reason"
                className="text-[11px] font-bold uppercase tracking-wider text-zinc-400"
              >
                Optional Reason
              </label>
              <input
                id="vybe-cancel-reason"
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Taking a break, switching plans, etc."
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-black border border-white/15 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/40"
              />
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-white text-black text-xs font-extrabold cursor-pointer"
              >
                Keep VYBE+
              </button>
              <button
                type="button"
                disabled={busyAction === 'cancel'}
                onClick={handleCancelConfirmed}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {busyAction === 'cancel' ? 'Canceling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
