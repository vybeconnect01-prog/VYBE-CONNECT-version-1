import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Coins,
  Crown,
  Gem,
  Globe,
  HeartHandshake,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Package,
  PhoneOff,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  User,
  UserCheck,
  UserPlus,
  Video,
  VideoOff,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {
  VISUAL_FILTER_CATEGORIES,
  VISUAL_FILTER_PRESETS,
  VisualFilterCategory,
} from '../data/filterPresets';
import { COMMUNITY_CATEGORIES } from '../data/seedData';
import { formatVc, vcToUsd } from '../data/giftCatalogue';
import {
  AppSection,
  EconomyConfig,
  MatchCandidate,
  UserSubscriptionState,
  WalletState,
} from '../types/vybe';
import { VerifiedBadge } from './VerifiedBadge';
import { isOfficialVybeAccount } from '../utils/verification';

export const CALL_RATE_VC_PER_MIN = 2;
export const DISCOVER_SESSION_COST_VC = CALL_RATE_VC_PER_MIN;
export const LOW_BALANCE_WARNING_VC = 4;
export const DISCOVER_FREE_TRIAL_SECONDS = 30;

interface DiscoverVideoLoungeProps {
  candidates: MatchCandidate[];
  unreadCount?: number;
  pendingFriendRequestsCount?: number;
  userInitials: string;
  giftsVisible?: boolean;
  isSignedIn?: boolean;
  termsAccepted?: boolean;
  userUid?: string;
  availableCoins?: number;
  economyConfig?: EconomyConfig;
  premiumState?: UserSubscriptionState | null;
  getAuthToken?: () => Promise<string | null>;
  onWalletSync?: (wallet: WalletState, options?: { final?: boolean }) => void;
  onConsumeDiscoverBoost?: (opts: {
    sessionId?: string;
    targetFilter?: string;
  }) => Promise<{
    ok: boolean;
    duplicate?: boolean;
    boostType?: 'free' | 'premium';
    quota?: UserSubscriptionState['boostQuota'];
    error?: string;
  }>;
  onOpenPremium?: () => void;
  onSpendDiscoverCoins?: (
    costVc: number,
    meta?: { callSeconds?: number; sessionId?: string }
  ) => Promise<boolean> | boolean;
  onRequestSignIn?: () => void;
  onOpenSection: (section: AppSection) => void;
  onOpenWallet?: () => void;
  onOpenNotifications?: () => void;
  onSendGiftToCreator: (handle: string) => void;
  onMatchConnect: (candidateId: string) => void;
  standalone?: boolean;
}

type LoungeTab = 'video' | 'history';
type GenderOption = 'All' | 'Women' | 'Men' | 'Non-binary';

const GENDER_OPTIONS: GenderOption[] = ['All', 'Women', 'Men', 'Non-binary'];
const COUNTRY_OPTIONS: string[] = [
  'Global',
  'Kenya',
  'Nigeria',
  'South Africa',
  'Ghana',
  'Uganda',
  'Tanzania',
  'Ethiopia',
  'UK',
  'USA',
  'Canada',
  'France',
  'Germany',
  'Brazil',
  'India',
  'UAE',
];

const LANGUAGE_OPTIONS: string[] = [
  'All',
  'English',
  'Swahili',
  'Zulu',
  'Yoruba',
  'Twi',
  'French',
  'Arabic',
  'Spanish',
  'Portuguese',
];

const VIBE_OPTIONS: string[] = [
  'Any Vibe',
  'Creator Collab',
  'Live Music & Jam',
  'Language Exchange',
  'Networking',
  'Chill Hangout',
];

interface LoungeHistoryEntry {
  id: string;
  candidate: MatchCandidate;
  when: string;
  duration: string;
}

export function DiscoverVideoLounge({
  candidates,
  pendingFriendRequestsCount = 0,
  userInitials,
  giftsVisible = false,
  isSignedIn = false,
  termsAccepted = false,
  userUid,
  availableCoins = 0,
  economyConfig,
  premiumState = null,
  getAuthToken,
  onWalletSync,
  onConsumeDiscoverBoost,
  onOpenPremium,
  onSpendDiscoverCoins,
  onRequestSignIn,
  onOpenSection,
  onOpenWallet,
  onSendGiftToCreator,
  onMatchConnect,
  standalone = false,
}: DiscoverVideoLoungeProps) {
  const [loungeTab, setLoungeTab] = useState<LoungeTab>('video');

  // Matching Filters
  const [genderFilter, setGenderFilter] = useState<GenderOption>('All');
  const [countryFilter, setCountryFilter] = useState<string>('Global');
  const [languageFilter, setLanguageFilter] = useState<string>('All');
  const [interestFilter, setInterestFilter] = useState<string>('All');
  const [vibeFilter, setVibeFilter] = useState<string>('Any Vibe');
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(false);

  // Visual Effects Filters
  const [effectCategory, setEffectCategory] = useState<VisualFilterCategory>('All');
  const [effectId, setEffectId] = useState<string>(VISUAL_FILTER_PRESETS[0].id);

  const [pickerOpen, setPickerOpen] = useState<
    'gender' | 'country' | 'effects' | 'allFilters' | null
  >(null);

  const [expandedStage, setExpandedStage] = useState<boolean>(false);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [userPausedCamera, setUserPausedCamera] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState<boolean>(false);

  const [sessionState, setSessionState] = useState<'idle' | 'searching' | 'connected'>('idle');
  const [activeMatch, setActiveMatch] = useState<MatchCandidate | null>(null);
  const [matchCursor, setMatchCursor] = useState<number>(0);
  const [callSeconds, setCallSeconds] = useState<number>(0);
  const [connectedSeconds, setConnectedSeconds] = useState<number>(0);
  const [sessionVcSpent, setSessionVcSpent] = useState<number>(0);
  const [liveMatchesCount, setLiveMatchesCount] = useState<number>(159552);
  const [boostActive, setBoostActive] = useState<boolean>(false);
  const [boostInFlight, setBoostInFlight] = useState<boolean>(false);
  const [boostNotice, setBoostNotice] = useState<string | null>(null);
  const [consentPromptOpen, setConsentPromptOpen] = useState<boolean>(false);
  const [consentConfirmed, setConsentConfirmed] = useState<boolean>(false);
  const [consentBusy, setConsentBusy] = useState<boolean>(false);

  const discoverRateVcPerMin =
    Number(economyConfig?.discoverVideoRateVcPerMin ?? CALL_RATE_VC_PER_MIN) || CALL_RATE_VC_PER_MIN;
  const discoverFreeSeconds =
    Math.max(0, Number(economyConfig?.discoverFreeSeconds ?? DISCOVER_FREE_TRIAL_SECONDS) || DISCOVER_FREE_TRIAL_SECONDS);
  const discoverRateUsdPerMin = vcToUsd(discoverRateVcPerMin, economyConfig);

  const isDiscoverPremium = Boolean(premiumState?.entitlements?.discoverPremium);
  const boostRemaining = premiumState?.boostQuota?.remainingToday ?? (isDiscoverPremium ? 6 : 1);
  const boostLimit = premiumState?.boostQuota?.totalDailyLimit ?? (isDiscoverPremium ? 6 : 1);

  const trialStorageKey = `vybe_discover_trial_v1_${userUid || 'guest'}`;
  const [trialSecondsLeft, setTrialSecondsLeft] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(`vybe_discover_trial_v1_${userUid || 'guest'}`);
      if (saved === null) return discoverFreeSeconds;
      const num = Number(saved);
      if (!Number.isFinite(num)) return discoverFreeSeconds;
      return Math.max(0, Math.min(discoverFreeSeconds, Math.floor(num)));
    } catch {
      return discoverFreeSeconds;
    }
  });
  const [sessionPaid, setSessionPaid] = useState<boolean>(false);
  const [discoverEndedNotice, setDiscoverEndedNotice] = useState<string | null>(null);
  const [topUpOverlayDismissed, setTopUpOverlayDismissed] = useState<boolean>(false);

  const hasCoinsForDiscover =
    Boolean(isSignedIn) && availableCoins > 0;
  const discoverLockedNoCoins =
    Boolean(isSignedIn) && availableCoins <= 0 && !sessionPaid && trialSecondsLeft <= 0;
  const isLowBalanceWarning =
    Boolean(isSignedIn) && sessionPaid && availableCoins < Math.max(LOW_BALANCE_WARNING_VC, discoverRateVcPerMin);
  const openWallet = onOpenWallet ?? (() => onOpenSection('wallet'));

  const [historyEntries, setHistoryEntries] = useState<LoungeHistoryEntry[]>(() =>
    candidates.slice(0, 3).map((c, idx) => ({
      id: `hist-init-${c.id}`,
      candidate: c,
      when: idx === 0 ? '2h ago' : idx === 1 ? 'Yesterday' : '2d ago',
      duration: idx === 0 ? '04:18' : idx === 1 ? '02:45' : '06:02',
    }))
  );

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const searchTimerRef = useRef<number | null>(null);
  const billedMinutesRef = useRef<number>(-1);
  const lastHeartbeatSecondRef = useRef<number>(0);
  const billingInFlightRef = useRef<boolean>(false);
  const callSessionIdRef = useRef<string>('');
  const filterBarRef = useRef<HTMLDivElement | null>(null);
  const effectsBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const onPointerDown = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (filterBarRef.current?.contains(target)) return;
      if (effectsBarRef.current?.contains(target)) return;
      setPickerOpen(null);
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setPickerOpen(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [pickerOpen]);

  useEffect(() => {
    if (!discoverLockedNoCoins && !discoverEndedNotice) {
      setTopUpOverlayDismissed(false);
    }
  }, [discoverLockedNoCoins, discoverEndedNotice]);

  const activeEffect =
    VISUAL_FILTER_PRESETS.find((e) => e.id === effectId) ?? VISUAL_FILTER_PRESETS[0];

  const visibleEffects = useMemo(
    () =>
      effectCategory === 'All'
        ? VISUAL_FILTER_PRESETS
        : VISUAL_FILTER_PRESETS.filter((f) => f.category === effectCategory),
    [effectCategory]
  );

  const activeFilterCount =
    (genderFilter !== 'All' ? 1 : 0) +
    (countryFilter !== 'Global' ? 1 : 0) +
    (languageFilter !== 'All' ? 1 : 0) +
    (interestFilter !== 'All' ? 1 : 0) +
    (vibeFilter !== 'Any Vibe' ? 1 : 0) +
    (verifiedOnly ? 1 : 0);

  const resetAllFilters = () => {
    setGenderFilter('All');
    setCountryFilter('Global');
    setLanguageFilter('All');
    setInterestFilter('All');
    setVibeFilter('Any Vibe');
    setVerifiedOnly(false);
    setEffectId(VISUAL_FILTER_PRESETS[0].id);
    setEffectCategory('All');
  };

  const matchingPool = useMemo(() => {
    const filtered = candidates.filter((c) => {
      if (c.status === 'blocked') return false;
      const genderOk = genderFilter === 'All' || c.gender === genderFilter;
      const countryOk =
        countryFilter === 'Global' ||
        c.country === countryFilter ||
        c.city.toLowerCase().includes(countryFilter.toLowerCase());
      const languageOk =
        languageFilter === 'All' ||
        c.language.toLowerCase().includes(languageFilter.toLowerCase());
      const interestOk =
        interestFilter === 'All' || c.interests.includes(interestFilter);
      const verifiedOk = !verifiedOnly || c.status === 'accepted';
      return genderOk && countryOk && languageOk && interestOk && verifiedOk;
    });
    return filtered.length > 0
      ? filtered
      : candidates.filter((c) => c.status !== 'blocked');
  }, [
    candidates,
    genderFilter,
    countryFilter,
    languageFilter,
    interestFilter,
    verifiedOnly,
  ]);

  const stopCameraStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (cameraActive && localVideoRef.current && mediaStreamRef.current) {
      localVideoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [cameraActive, sessionState, loungeTab]);

  // Always auto-activate camera without extra prompts when logged in & agreed to Terms & Conditions
  useEffect(() => {
    if (
      !isSignedIn ||
      !termsAccepted ||
      loungeTab !== 'video' ||
      discoverLockedNoCoins ||
      userPausedCamera ||
      cameraActive ||
      mediaStreamRef.current
    ) {
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) return;

    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        setCameraError(null);
        setCameraActive(true);
      })
      .catch(() => {
        // Keep studio backdrop smoothly active if hardware camera is unavailable
      });

    return () => {
      cancelled = true;
    };
  }, [
    isSignedIn,
    termsAccepted,
    loungeTab,
    discoverLockedNoCoins,
    userPausedCamera,
    cameraActive,
  ]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(trialStorageKey);
      if (saved === null) {
        setTrialSecondsLeft(DISCOVER_FREE_TRIAL_SECONDS);
      } else {
        const num = Number(saved);
        setTrialSecondsLeft(
          Number.isFinite(num)
            ? Math.max(0, Math.min(DISCOVER_FREE_TRIAL_SECONDS, Math.floor(num)))
            : DISCOVER_FREE_TRIAL_SECONDS
        );
      }
    } catch {
      setTrialSecondsLeft(DISCOVER_FREE_TRIAL_SECONDS);
    }
  }, [trialStorageKey]);

  useEffect(() => {
    if (hasCoinsForDiscover) {
      setDiscoverEndedNotice(null);
    }
  }, [hasCoinsForDiscover]);

  useEffect(() => {
    if (sessionState !== 'connected') {
      setCallSeconds(0);
      if (sessionState === 'idle') {
        setConnectedSeconds(0);
        setSessionVcSpent(0);
        setConsentPromptOpen(false);
        setConsentConfirmed(false);
        billedMinutesRef.current = -1;
        lastHeartbeatSecondRef.current = 0;
        billingInFlightRef.current = false;
        callSessionIdRef.current = '';
      }
      return;
    }
    if (consentPromptOpen) return;
    const timer = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
      setConnectedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sessionState, consentPromptOpen]);

  const sendDiscoverEndCall = async (
    status: 'ended' | 'unanswered' | 'rejected' | 'failed' = 'ended',
    elapsedOverride?: number
  ) => {
    const sid = callSessionIdRef.current;
    if (!sid || !isSignedIn || !getAuthToken) return;
    callSessionIdRef.current = '';
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(`/api/calls/${encodeURIComponent(sid)}/end`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status,
          elapsedSeconds: elapsedOverride ?? connectedSeconds,
          idempotencyKey: `${sid}_end_${status}_${elapsedOverride ?? connectedSeconds}`,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { wallet?: WalletState };
        if (data.wallet && onWalletSync) {
          onWalletSync(data.wallet, { final: true });
        }
      }
    } catch {
      // ignore background cleanup network failure
    }
  };

  // Explicit 30-second free intro boundary + progressive server-authoritative billing
  useEffect(() => {
    if (sessionState !== 'connected') return;
    if (consentPromptOpen) return;

    // Gate right at end of 30s free intro before any paid billing occurs
    if (!consentConfirmed && connectedSeconds >= discoverFreeSeconds) {
      if (!isSignedIn) {
        setSessionState('idle');
        setActiveMatch(null);
        setDiscoverEndedNotice(
          `Your ${discoverFreeSeconds}s free Discover preview ended. Sign in and top up coins to continue at ${discoverRateVcPerMin} VC/min ($${discoverRateUsdPerMin.toFixed(2)}/min).`
        );
        return;
      }
      setConsentPromptOpen(true);
      return;
    }

    if (!isSignedIn) return;

    // Server-authoritative progressive billing via /api/calls/:id/heartbeat every 5s after consent
    if (getAuthToken && callSessionIdRef.current && consentConfirmed && connectedSeconds > discoverFreeSeconds) {
      if (
        connectedSeconds - lastHeartbeatSecondRef.current >= 5 &&
        !billingInFlightRef.current
      ) {
        billingInFlightRef.current = true;
        const targetElapsed = connectedSeconds;
        const sid = callSessionIdRef.current;
        void getAuthToken()
          .then(async (token) => {
            if (!token || callSessionIdRef.current !== sid) return;
            const res = await fetch(`/api/calls/${encodeURIComponent(sid)}/heartbeat`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                elapsedSeconds: targetElapsed,
                idempotencyKey: `${sid}_hb_${targetElapsed}`,
              }),
            });
            const data = (await res.json().catch(() => ({}))) as {
              ok?: boolean;
              consentRequired?: boolean;
              insufficientBalance?: boolean;
              vcChargedNow?: number;
              session?: { totalChargedVc?: number };
              wallet?: WalletState;
              error?: string;
            };
            if (data.wallet && onWalletSync) {
              onWalletSync(data.wallet, {
                final: Boolean(!res.ok || data.insufficientBalance),
              });
            }
            if (data.consentRequired) {
              setConsentConfirmed(false);
              setConsentPromptOpen(true);
              return;
            }
            if (!res.ok || data.insufficientBalance) {
              setSessionState('idle');
              setActiveMatch(null);
              setSessionPaid(false);
              setConsentPromptOpen(false);
              callSessionIdRef.current = '';
              setDiscoverEndedNotice(
                data.error ||
                  `Call automatically ended at 0 VC balance (${discoverRateVcPerMin} VC/min). Top up coins in Wallet to continue.`
              );
              return;
            }
            lastHeartbeatSecondRef.current = targetElapsed;
            setSessionPaid(true);
            if (typeof data.session?.totalChargedVc === 'number') {
              setSessionVcSpent(data.session.totalChargedVc);
            } else if (typeof data.vcChargedNow === 'number') {
              setSessionVcSpent((prev) => prev + data.vcChargedNow!);
            }
          })
          .finally(() => {
            billingInFlightRef.current = false;
          });
      }
      return;
    }

    // Legacy fallback if getAuthToken isn't wired
    if (!getAuthToken && onSpendDiscoverCoins && consentConfirmed && connectedSeconds > discoverFreeSeconds) {
      const paidElapsed = connectedSeconds - discoverFreeSeconds;
      const currentMinuteIndex = Math.floor(paidElapsed / 60);
      if (currentMinuteIndex <= billedMinutesRef.current || billingInFlightRef.current) {
        return;
      }
      if (availableCoins < discoverRateVcPerMin) {
        setSessionState('idle');
        setActiveMatch(null);
        setSessionPaid(false);
        setDiscoverEndedNotice(
          `Call ended at 0 VC (${discoverRateVcPerMin} VC/min). Deposit Vybe Coins in Wallet to continue.`
        );
        return;
      }
      billingInFlightRef.current = true;
      void Promise.resolve(
        onSpendDiscoverCoins(discoverRateVcPerMin, {
          callSeconds: connectedSeconds,
          sessionId: callSessionIdRef.current || `vcall_${Date.now()}`,
        })
      )
        .then((ok) => {
          if (!ok) {
            setSessionState('idle');
            setActiveMatch(null);
            setSessionPaid(false);
            return;
          }
          billedMinutesRef.current = currentMinuteIndex;
          setSessionPaid(true);
          setSessionVcSpent((prev) => prev + discoverRateVcPerMin);
        })
        .finally(() => {
          billingInFlightRef.current = false;
        });
    }
  }, [
    sessionState,
    connectedSeconds,
    consentConfirmed,
    consentPromptOpen,
    discoverFreeSeconds,
    discoverRateVcPerMin,
    discoverRateUsdPerMin,
    isSignedIn,
    availableCoins,
    getAuthToken,
    onWalletSync,
    onSpendDiscoverCoins,
  ]);

  // Guest / 0-balance local preview countdown during free 30s intro
  useEffect(() => {
    if (sessionState !== 'connected' || consentConfirmed || connectedSeconds >= discoverFreeSeconds) return;
    if (availableCoins > 0) return;
    const rem = Math.max(0, discoverFreeSeconds - connectedSeconds);
    setTrialSecondsLeft(rem);
    try {
      localStorage.setItem(trialStorageKey, String(rem));
    } catch {
      // ignore
    }
  }, [sessionState, consentConfirmed, connectedSeconds, discoverFreeSeconds, availableCoins, trialStorageKey]);

  const handleToggleCamera = async () => {
    setCameraError(null);
    if (discoverLockedNoCoins) {
      setDiscoverEndedNotice(
        'Coins required to use Discover. Your 30-second free preview has ended.'
      );
      return;
    }
    if (cameraActive) {
      setUserPausedCamera(true);
      stopCameraStream();
      setCameraActive(false);
      return;
    }
    setUserPausedCamera(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera preview is unavailable in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setCameraActive(true);
    } catch {
      setCameraError('Studio backdrop active — camera device unavailable.');
      setCameraActive(false);
    }
  };

  const formatDuration = (secs: number) => {
    const mins = Math.floor(secs / 60)
      .toString()
      .padStart(2, '0');
    const rem = (secs % 60).toString().padStart(2, '0');
    return `${mins}:${rem}`;
  };

  const beginSearchingPool = (nextOffset = 0) => {
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    if (callSessionIdRef.current) {
      void sendDiscoverEndCall(sessionState === 'searching' ? 'unanswered' : 'ended', connectedSeconds);
    }
    setLoungeTab('video');
    setPickerOpen(null);
    setSessionState('searching');
    setCallSeconds(0);
    setConnectedSeconds(0);
    setSessionVcSpent(0);
    setConsentPromptOpen(false);
    setConsentConfirmed(false);
    setSessionPaid(false);
    lastHeartbeatSecondRef.current = 0;

    searchTimerRef.current = window.setTimeout(() => {
      const pool = matchingPool;
      if (pool.length === 0) {
        setSessionState('idle');
        return;
      }
      const idx = (matchCursor + nextOffset) % pool.length;
      const chosen = pool[idx];
      setMatchCursor(idx + 1);
      setActiveMatch(chosen);
      setSessionState('connected');
      setLiveMatchesCount((c) => c + 1);
      setHistoryEntries((prev) => [
        {
          id: `hist-${Date.now()}`,
          candidate: chosen,
          when: 'Just now',
          duration: 'Live',
        },
        ...prev.filter((h) => h.candidate.id !== chosen.id).slice(0, 7),
      ]);

      if (isSignedIn && getAuthToken) {
        void getAuthToken().then(async (token) => {
          if (!token) return;
          try {
            const res = await fetch('/api/calls/start', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                callType: 'discover_video',
                recipientUid: chosen.id,
                recipientHandle: chosen.handle,
                autoConnect: true,
                consentConfirmed: false,
              }),
            });
            if (res.ok) {
              const data = (await res.json()) as {
                session?: { id: string };
                wallet?: WalletState;
              };
              if (data.session?.id) {
                callSessionIdRef.current = data.session.id;
              }
              if (data.wallet && onWalletSync) {
                onWalletSync(data.wallet);
              }
            }
          } catch {
            // graceful local fallback
          }
        });
      }
    }, 900);
  };

  const launchMatchSearch = async (nextOffset = 0) => {
    setDiscoverEndedNotice(null);
    if (!hasCoinsForDiscover && trialSecondsLeft <= 0 && isSignedIn) {
      setDiscoverEndedNotice(
        `Your ${discoverFreeSeconds}s free Discover intro ended. Deposit Vybe Coins in Wallet to continue at ${discoverRateVcPerMin} VC/min ($${discoverRateUsdPerMin.toFixed(2)}/min).`
      );
      return;
    }
    beginSearchingPool(nextOffset);
  };

  const handleAcceptPaidConsent = async () => {
    if (consentBusy) return;
    if (!isSignedIn) {
      onRequestSignIn?.();
      return;
    }
    if (availableCoins <= 0) {
      setDiscoverEndedNotice(
        `Your balance is 0 VC. Deposit Vybe Coins in Wallet to continue Discover calls at ${discoverRateVcPerMin} VC/min.`
      );
      setConsentPromptOpen(false);
      await sendDiscoverEndCall('ended', connectedSeconds);
      setSessionState('idle');
      setActiveMatch(null);
      return;
    }
    setConsentBusy(true);
    try {
      const sid = callSessionIdRef.current;
      if (sid && getAuthToken) {
        const token = await getAuthToken();
        if (token) {
          await fetch(`/api/calls/${encodeURIComponent(sid)}/consent`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ consentConfirmed: true }),
          });
        }
      }
      setConsentConfirmed(true);
      setConsentPromptOpen(false);
      setSessionPaid(true);
    } finally {
      setConsentBusy(false);
    }
  };

  const handleEndSession = () => {
    const prevState = sessionState;
    const prevElapsed = connectedSeconds;
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    void sendDiscoverEndCall(prevState === 'searching' ? 'unanswered' : 'ended', prevElapsed);
    if (activeMatch && callSeconds > 0) {
      const recorded = formatDuration(callSeconds);
      setHistoryEntries((prev) =>
        prev.map((entry, idx) =>
          idx === 0 && entry.candidate.id === activeMatch.id
            ? { ...entry, duration: recorded }
            : entry
        )
      );
    }
    setSessionState('idle');
    setActiveMatch(null);
    setCallSeconds(0);
    setConnectedSeconds(0);
    setSessionVcSpent(0);
    setSessionPaid(false);
    setConsentPromptOpen(false);
    setConsentConfirmed(false);
    billedMinutesRef.current = -1;
    lastHeartbeatSecondRef.current = 0;
    callSessionIdRef.current = '';
    setBoostActive(false);
  };

  const handleTriggerDiscoverBoost = async () => {
    if (!isSignedIn) {
      onRequestSignIn?.();
      return;
    }
    if (!onConsumeDiscoverBoost) {
      setBoostNotice('Discover Boost requires an active signed-in session.');
      return;
    }
    if (boostInFlight) return;
    setBoostInFlight(true);
    setBoostNotice(null);
    const res = await onConsumeDiscoverBoost({
      sessionId: callSessionIdRef.current || undefined,
      targetFilter: `${genderFilter}|${countryFilter}|${languageFilter}|${vibeFilter}`,
    });
    setBoostInFlight(false);
    if (res.ok) {
      setBoostActive(true);
      const left = res.quota?.remainingToday ?? Math.max(0, boostRemaining - 1);
      setBoostNotice(
        `${res.boostType === 'premium' ? 'VYBE+ Bonus' : 'Free Daily'} Boost active · ${left} boost${left === 1 ? '' : 's'} left today.`
      );
    } else {
      setBoostNotice(
        res.error || 'Daily Discover Boost limit reached for today.'
      );
    }
  };

  return (
    <div
      className={`relative flex flex-col justify-between transition-all ${
        standalone
          ? 'flex-1 h-full min-h-[460px] bg-obsidian'
          : expandedStage
          ? 'rounded-2xl bg-card border border-white/10 mb-5 min-h-[560px]'
          : 'rounded-2xl bg-card border border-white/10 mb-5 min-h-[460px]'
      }`}
      style={
        cameraActive || effectId !== 'natural'
          ? { background: activeEffect.backdrop }
          : undefined
      }
    >
      <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none">
        {/* Optional User Camera Feed ONLY when user explicitly activates camera (with selected visual filter applied) */}
        {cameraActive && loungeTab === 'video' && (
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-cover opacity-85 scale-x-[-1]"
            style={{ filter: activeEffect.css }}
          />
        )}

        {/* Subtle Ambient Visual Scrim matching VYBE obsidian */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none bg-gradient-to-b from-obsidian/50 via-transparent to-obsidian/85"
        />
      </div>

      {/* Compact Top Row inside Stage */}
      <div className="relative z-20 flex items-center justify-between px-3 pt-2.5">
        <button
          type="button"
          onClick={() => onOpenSection('profile')}
          aria-label="Open Profile"
          title="My Profile"
          className="w-9 h-9 rounded-full vybe-gradient-bg p-0.5 flex items-center justify-center transition cursor-pointer"
        >
          <span className="w-full h-full rounded-full bg-surface flex items-center justify-center font-display font-bold text-[11px] text-white">
            {userInitials || <User className="w-4 h-4" />}
          </span>
        </button>

        <div className="flex items-center gap-2">
          {/* Live Balance & 2 VC/min ($0.02/min) Connected Rate Indicator */}
          {sessionState === 'connected' && !consentConfirmed ? (
            <div className="min-h-[36px] px-3 py-1 rounded-xl bg-vybePurple text-white font-mono tabular-nums font-extrabold text-xs inline-flex items-center gap-1.5 shadow-lg">
              <Clock className="w-3.5 h-3.5" />
              <span>
                00:{String(Math.max(0, discoverFreeSeconds - connectedSeconds)).padStart(2, '0')} Free Intro
              </span>
            </div>
          ) : isSignedIn && (hasCoinsForDiscover || sessionPaid) ? (
            <button
              type="button"
              onClick={openWallet}
              className={`min-h-[36px] px-3 py-1 rounded-xl border font-mono tabular-nums font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition ${
                isLowBalanceWarning
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                  : 'bg-surface/90 border-vybeCyan/35 text-vybeCyan hover:border-vybeCyan'
              }`}
            >
              <Coins className="w-3.5 h-3.5 shrink-0" />
              <span>
                {sessionState === 'connected' && sessionPaid
                  ? `${formatVc(availableCoins)} VC · -${formatVc(sessionVcSpent)} VC`
                  : `${formatVc(availableCoins)} VC · ${discoverRateVcPerMin} VC/min`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={openWallet}
              className={`min-h-[36px] px-3 py-1 rounded-xl border font-mono tabular-nums font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition ${
                trialSecondsLeft <= 0
                  ? 'bg-vybeCyan/15 border-vybeCyan/45 text-vybeCyan'
                  : 'bg-surface/90 border-white/15 text-vybeCyan hover:border-vybeCyan/45'
              }`}
            >
              {trialSecondsLeft <= 0 ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>0 VC · Intro Used</span>
                </>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  <span>{discoverFreeSeconds}s Free · {discoverRateVcPerMin} VC/min</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenSection('giftstore')}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-surface/90 border border-white/10 hover:border-vybeCyan/50 text-white font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            {giftsVisible ? (
              <Gem className="w-3.5 h-3.5 text-vybeCyan" />
            ) : (
              <Coins className="w-3.5 h-3.5 text-vybeCyan" />
            )}
            <span>Gift Store</span>
          </button>
        </div>
      </div>

      {/* Middle Area: Left Vertical Tool Dock + Center Stage + Right Matches Counter */}
      {loungeTab === 'video' ? (
        <div className="relative z-20 flex-1 flex items-center justify-between px-3 py-2 gap-2.5">
          {/* Compact Floating Vertical Controls Dock */}
          <div className="flex flex-col items-center gap-1 bg-black/45 backdrop-blur-md rounded-xl py-1.5 px-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                setPickerOpen((p) => (p === 'effects' ? null : 'effects'))
              }
              aria-label="Visual studio effects and camera filters"
              title="All Visual Filters"
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
                pickerOpen === 'effects' || effectId !== 'natural'
                  ? 'bg-vybePurple text-white'
                  : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Wand2 className="w-4.5 h-4.5" />
            </button>

            <button
              type="button"
              onClick={() => void handleToggleCamera()}
              aria-label={cameraActive ? 'Turn off camera' : 'Turn on camera'}
              title={cameraActive ? 'Camera On (Click to hide)' : 'Camera Off (Studio mode)'}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
                cameraActive
                  ? 'bg-vybePurple text-white'
                  : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              {cameraActive ? (
                <Video className="w-4.5 h-4.5" />
              ) : (
                <VideoOff className="w-4.5 h-4.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setExpandedStage((s) => !s)}
              aria-label={expandedStage ? 'Compact stage size' : 'Expand stage size'}
              title={expandedStage ? 'Compact view' : 'Expanded view'}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
                expandedStage
                  ? 'bg-white text-obsidian'
                  : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              {expandedStage ? (
                <Minimize2 className="w-4.5 h-4.5" />
              ) : (
                <Maximize2 className="w-4.5 h-4.5" />
              )}
            </button>

            {giftsVisible && (
              <>
                <div className="w-5 h-px bg-white/15 my-0.5" />

                <button
                  type="button"
                  onClick={() =>
                    onSendGiftToCreator(
                      activeMatch?.handle || matchingPool[0]?.handle || '@zuri_decks'
                    )
                  }
                  aria-label="Open gift box"
                  title="Gifts & Rewards"
                  className="w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-white/15 hover:text-amber-300 transition cursor-pointer"
                >
                  <Package className="w-4.5 h-4.5" />
                </button>
              </>
            )}
          </div>

          {/* Center Stage Canvas (Stylized Match Avatar / Radar — Never Displays User Photo) */}
          <div className="flex-1 flex flex-col items-center justify-center text-center px-2 min-w-0">
            {cameraError && (
              <div className="mb-2 px-3 py-1 rounded-xl bg-black/70 border border-white/15 text-[11px] text-amber-300 max-w-xs">
                {cameraError}
              </div>
            )}

            {sessionState === 'searching' && (
              <div className="flex flex-col items-center gap-3 animate-slide-up">
                <div className="w-20 h-20 rounded-full border-2 border-vybeCyan bg-vybeCyan/15 flex items-center justify-center animate-pulse">
                  <Radio className="w-8 h-8 text-vybeCyan" />
                </div>
                <div>
                  <h2 className="font-display font-extrabold text-lg text-white">
                    Finding your next Vybe match...
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    {genderFilter} · {countryFilter} · {languageFilter}
                  </p>
                </div>
              </div>
            )}

            {sessionState === 'connected' && activeMatch && (
              <div className="w-full max-w-sm bg-surface/95 backdrop-blur-md border border-white/10 rounded-2xl p-4 text-left animate-slide-up">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-11 h-11 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                      <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center font-display font-bold text-xs text-white">
                        {activeMatch.initials}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="font-display font-bold text-sm text-white truncate">
                          {activeMatch.name}
                        </span>
                        {(activeMatch.verified ||
                          activeMatch.isOfficialAccount ||
                          isOfficialVybeAccount({ uid: activeMatch.uid })) && (
                          <VerifiedBadge
                            size="xs"
                            isOfficial={Boolean(
                              activeMatch.isOfficialAccount ||
                                isOfficialVybeAccount({ uid: activeMatch.uid })
                            )}
                          />
                        )}
                      </div>
                      <div className="text-[11px] text-vybeCyan truncate">
                        {activeMatch.handle} · {activeMatch.city}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[11px] font-mono tabular-nums font-bold text-vybeCyan">
                      {formatDuration(callSeconds)}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-400">
                      {consentConfirmed
                        ? `${discoverRateVcPerMin} VC/min ($${discoverRateUsdPerMin.toFixed(2)}/m) · ${formatVc(availableCoins)} VC left`
                        : `Free Intro (${Math.max(0, discoverFreeSeconds - connectedSeconds)}s left)`}
                    </div>
                  </div>
                </div>

                {consentPromptOpen && (
                  <div className="mb-3 p-3 rounded-xl bg-vybePurple/20 border border-vybePurple/50 space-y-2.5">
                    <div className="text-xs font-extrabold text-white">
                      Free {discoverFreeSeconds}s Intro Complete · Confirm Paid Billing
                    </div>
                    <p className="text-[11px] text-zinc-200 leading-relaxed">
                      Continuing costs{' '}
                      <strong className="text-vybeCyan">
                        {discoverRateVcPerMin} VC/min (${discoverRateUsdPerMin.toFixed(2)}/min)
                      </strong>
                      . 70% goes to your match; calls auto-stop at 0 VC. Your balance:{' '}
                      <strong className="font-mono">{formatVc(availableCoins)} VC</strong>.
                    </p>
                    <div className="flex items-center gap-2">
                      {availableCoins > 0 ? (
                        <button
                          type="button"
                          disabled={consentBusy}
                          onClick={() => void handleAcceptPaidConsent()}
                          className="flex-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-vybeCyan text-obsidian font-extrabold text-xs cursor-pointer hover:brightness-110 disabled:opacity-60"
                        >
                          {consentBusy
                            ? 'Confirming...'
                            : `Agree & Continue (${discoverRateVcPerMin} VC/min)`}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            handleEndSession();
                            openWallet();
                          }}
                          className="flex-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-400 text-obsidian font-extrabold text-xs cursor-pointer"
                        >
                          Top Up Wallet (0 VC)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleEndSession()}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs cursor-pointer"
                      >
                        End Free
                      </button>
                    </div>
                  </div>
                )}

                {isLowBalanceWarning && !consentPromptOpen && (
                  <div className="mb-2.5 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/45 flex items-center justify-between gap-2 text-[11px] text-amber-200">
                    <span>
                      Low balance ({formatVc(availableCoins)} VC · auto-stops at 0 VC)
                    </span>
                    <button
                      type="button"
                      onClick={openWallet}
                      className="px-2 py-1 rounded-lg bg-amber-400 text-obsidian font-extrabold text-[10px] cursor-pointer shrink-0"
                    >
                      Top Up
                    </button>
                  </div>
                )}

                <p className="text-xs text-zinc-200 line-clamp-2 leading-relaxed">
                  {activeMatch.bio}
                </p>

                <div className="flex flex-wrap items-center gap-1.5 mt-3">
                  <button
                    type="button"
                    onClick={() => onMatchConnect(activeMatch.id)}
                    className={`flex-1 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      activeMatch.status === 'accepted'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : activeMatch.status === 'pending'
                        ? 'bg-white/10 text-zinc-200'
                        : 'bg-vybePurple text-white'
                    }`}
                  >
                    {activeMatch.status === 'accepted' ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Connected</span>
                      </>
                    ) : activeMatch.status === 'pending' ? (
                      <span>Requested</span>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Connect</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setMicMuted((m) => !m)}
                    aria-label={micMuted ? 'Unmute mic' : 'Mute mic'}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer transition ${
                      micMuted
                        ? 'bg-red-500/25 text-red-300 border border-red-400/40'
                        : 'bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    {micMuted ? (
                      <MicOff className="w-4 h-4" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleEndSession()}
                    aria-label="End video chat"
                    className="w-9 h-9 rounded-xl bg-red-500 hover:bg-red-400 text-white flex items-center justify-center cursor-pointer transition"
                  >
                    <PhoneOff className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {sessionState === 'idle' &&
              (discoverLockedNoCoins || discoverEndedNotice) &&
              !topUpOverlayDismissed && (
                <div className="relative w-full max-w-[300px] rounded-2xl bg-black/65 backdrop-blur-xl border border-amber-400/35 p-3.5 text-center space-y-2 animate-slide-up shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setTopUpOverlayDismissed(true);
                      setDiscoverEndedNotice(null);
                    }}
                    aria-label="Dismiss top-up notice"
                    className="absolute top-2 right-2 w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <div className="w-9 h-9 mx-auto rounded-xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center">
                    <Lock className="w-4 h-4 text-amber-300" />
                  </div>
                  <div className="space-y-0.5 px-2">
                    <h2 className="font-display font-extrabold text-sm text-white">
                      {discoverLockedNoCoins ? 'Discover Top-Up Needed' : 'Discover Session Notice'}
                    </h2>
                    <p className="text-[11px] text-zinc-300 leading-snug">
                      {discoverEndedNotice ||
                        `${discoverFreeSeconds}s free per match, then ${discoverRateVcPerMin} VC/min ($${discoverRateUsdPerMin.toFixed(2)}/min) with consent.`}
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={openWallet}
                      className="flex-1 min-h-[36px] px-3 py-1.5 rounded-xl vybe-gradient-bg text-white font-extrabold text-[11px] cursor-pointer hover:brightness-110 transition"
                    >
                      Deposit Coins
                    </button>
                    {!isSignedIn && onRequestSignIn && (
                      <button
                        type="button"
                        onClick={onRequestSignIn}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-[11px] cursor-pointer transition"
                      >
                        Sign In
                      </button>
                    )}
                  </div>
                </div>
              )}

            {sessionState === 'idle' &&
              ((!discoverLockedNoCoins && !discoverEndedNotice) || topUpOverlayDismissed) && (
              <div className="flex flex-col items-center gap-2.5 max-w-xs">
                <div className="w-16 h-16 rounded-2xl bg-surface border border-white/10 flex items-center justify-center">
                  <HeartHandshake className="w-8 h-8 text-vybeCyan" />
                </div>
                <h2 className="font-display font-extrabold text-lg sm:text-xl text-white text-balance">
                  Live Video Match Lounge
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  {activeEffect.name} · {genderFilter} · {countryFilter}
                  {languageFilter !== 'All' ? ` · ${languageFilter}` : ''}
                  {interestFilter !== 'All' ? ` · ${interestFilter}` : ''}
                  {vibeFilter !== 'Any Vibe' ? ` · ${vibeFilter}` : ''}
                </p>
                <div className="px-3 py-1 rounded-xl bg-surface border border-white/10 text-[11px] font-semibold text-zinc-300">
                  {discoverFreeSeconds}s free intro, then {discoverRateVcPerMin} VC/min (${discoverRateUsdPerMin.toFixed(2)}/min) · Charged only when connected &amp; confirmed
                </div>
              </div>
            )}
          </div>

          {/* Right Live Matches Counter */}
          <div className="shrink-0 text-right select-none">
            <div className="inline-flex items-center gap-1.5 text-sm sm:text-base font-extrabold text-white font-mono tabular-nums">
              <span className="w-2 h-2 rounded-full bg-vybeCyan shrink-0" />
              <span>{liveMatchesCount.toLocaleString()}</span>
            </div>
            <div className="text-xs font-semibold text-zinc-400 leading-tight">
              matches
            </div>
          </div>
        </div>
      ) : (
        <div className="relative z-20 flex-1 overflow-y-auto no-scrollbar px-4 py-4">
          <div className="max-w-xl mx-auto space-y-2.5">
            <div className="flex items-center justify-between mb-1">
              <h2 className="font-display font-bold text-sm text-white">
                Recent Match History
              </h2>
              <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                {historyEntries.length} sessions
              </span>
            </div>
            {historyEntries.map((item) => (
              <div
                key={item.id}
                className="bg-surface border border-white/10 rounded-2xl p-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                    <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center font-bold text-xs text-white">
                      {item.candidate.initials}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-xs font-bold text-white truncate">
                        {item.candidate.name}
                      </span>
                      {(item.candidate.verified ||
                        item.candidate.isOfficialAccount ||
                        isOfficialVybeAccount({ uid: item.candidate.uid })) && (
                        <VerifiedBadge
                          size="xs"
                          isOfficial={Boolean(
                            item.candidate.isOfficialAccount ||
                              isOfficialVybeAccount({ uid: item.candidate.uid })
                          )}
                        />
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate">
                      {item.candidate.city} · {item.when} · {item.duration}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onMatchConnect(item.candidate.id)}
                    className="px-3 py-1.5 min-h-[34px] rounded-xl bg-vybePurple text-white font-bold text-[11px] cursor-pointer"
                  >
                    {item.candidate.status === 'accepted' ? 'Connected' : 'Connect'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Visual Camera Filters Sheet (anchored strictly for left Effects button) */}
      {pickerOpen === 'effects' && (
        <div
          ref={effectsBarRef}
          className="relative z-40 mx-4 mb-2 rounded-2xl bg-[#1C1C2B]/95 backdrop-blur-xl border border-white/15 p-3.5 max-h-60 overflow-y-auto no-scrollbar animate-slide-up"
        >
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Wand2 className="w-3.5 h-3.5 text-vybeCyan" />
              <span>Visual &amp; Camera Filters ({VISUAL_FILTER_PRESETS.length})</span>
            </span>
            <button
              type="button"
              onClick={() => setPickerOpen(null)}
              aria-label="Close visual filters"
              className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-3">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {VISUAL_FILTER_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setEffectCategory(cat)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                    effectCategory === cat
                      ? 'bg-vybePurple text-white'
                      : 'bg-white/8 text-zinc-300 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {visibleEffects.map((eff) => {
                const selected = effectId === eff.id;
                return (
                  <button
                    key={eff.id}
                    type="button"
                    onClick={() => setEffectId(eff.id)}
                    className={`px-2.5 py-2 min-h-[38px] rounded-xl border text-left flex items-center gap-2 cursor-pointer transition ${
                      selected
                        ? 'bg-vybeCyan/15 border-vybeCyan text-white font-bold'
                        : 'bg-white/5 border-white/10 text-zinc-200 hover:border-white/25'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-4 h-4 rounded-full bg-gradient-to-br ${eff.ring} shrink-0`}
                    />
                    <span className="text-[11px] truncate">{eff.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Controls Cluster: Gender | Country | All Filters + Start Video Chat CTA + 2 Tabs */}
      <div className="relative z-30 px-3 pb-1.5 space-y-2">
        <div className="max-w-md mx-auto w-full space-y-1.5">
          {/* Anchored Gender | Country | Filters Bar (each popover anchored inside its button's relative wrapper) */}
          <div
            ref={filterBarRef}
            className="relative z-40 flex items-center rounded-xl bg-surface/90 backdrop-blur-md border border-white/10"
          >
            {/* Gender Trigger + Anchored Dropdown */}
            <div className="relative flex-1 min-w-0">
              <button
                type="button"
                aria-expanded={pickerOpen === 'gender'}
                aria-haspopup="listbox"
                onClick={() =>
                  setPickerOpen((p) => (p === 'gender' ? null : 'gender'))
                }
                className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-l-xl flex items-center justify-center gap-1 text-xs font-bold transition cursor-pointer ${
                  pickerOpen === 'gender'
                    ? 'bg-white/10 text-white'
                    : 'text-zinc-200 hover:text-white hover:bg-white/5'
                }`}
              >
                <span aria-hidden="true" className="text-vybeCyan font-extrabold text-sm">
                  ⚥
                </span>
                <span className="truncate">
                  {genderFilter === 'All' ? 'Gender' : genderFilter}
                </span>
              </button>

              {pickerOpen === 'gender' && (
                <div
                  role="listbox"
                  aria-label="Select preferred gender"
                  className="absolute left-0 bottom-full mb-1.5 z-50 w-44 rounded-2xl bg-[#1C1C2B]/98 backdrop-blur-xl border border-white/15 shadow-2xl p-2 space-y-1 animate-slide-up"
                >
                  {GENDER_OPTIONS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      role="option"
                      aria-selected={genderFilter === g}
                      onClick={() => {
                        setGenderFilter(g);
                        setPickerOpen(null);
                      }}
                      className={`w-full px-3 py-2 min-h-[34px] rounded-xl text-left text-xs font-bold cursor-pointer transition ${
                        genderFilter === g
                          ? 'bg-vybePurple text-white'
                          : 'text-zinc-200 hover:bg-white/10'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="w-px h-5 bg-white/10 shrink-0" />

            {/* Country Trigger + Anchored Dropdown */}
            <div className="relative flex-1 min-w-0">
              <button
                type="button"
                aria-expanded={pickerOpen === 'country'}
                aria-haspopup="listbox"
                onClick={() =>
                  setPickerOpen((p) => (p === 'country' ? null : 'country'))
                }
                className={`w-full min-h-[38px] px-2.5 py-1.5 flex items-center justify-center gap-1 text-xs font-bold transition cursor-pointer ${
                  pickerOpen === 'country'
                    ? 'bg-white/10 text-white'
                    : 'text-zinc-200 hover:text-white hover:bg-white/5'
                }`}
              >
                <Globe className="w-3.5 h-3.5 text-vybeCyan shrink-0" />
                <span className="truncate">
                  {countryFilter === 'Global' ? 'Country' : countryFilter}
                </span>
              </button>

              {pickerOpen === 'country' && (
                <div
                  role="listbox"
                  aria-label="Select country or region"
                  className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 z-50 w-[min(264px,calc(100vw-2rem))] max-h-52 overflow-y-auto no-scrollbar rounded-2xl bg-[#1C1C2B]/98 backdrop-blur-xl border border-white/15 shadow-2xl p-2 grid grid-cols-2 gap-1.5 animate-slide-up"
                >
                  {COUNTRY_OPTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="option"
                      aria-selected={countryFilter === c}
                      onClick={() => {
                        setCountryFilter(c);
                        setPickerOpen(null);
                      }}
                      className={`px-2.5 py-1.5 min-h-[32px] rounded-xl text-left text-[11px] font-bold truncate cursor-pointer transition ${
                        countryFilter === c
                          ? 'bg-vybePurple text-white'
                          : 'bg-white/5 text-zinc-200 hover:bg-white/15'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="w-px h-5 bg-white/10 shrink-0" />

            {/* Filters Trigger + Anchored Dropdown */}
            <div className="relative shrink-0">
              <button
                type="button"
                aria-expanded={pickerOpen === 'allFilters'}
                aria-haspopup="dialog"
                onClick={() =>
                  setPickerOpen((p) => (p === 'allFilters' ? null : 'allFilters'))
                }
                aria-label="Open all discovery filters"
                className={`px-3 min-h-[38px] rounded-r-xl flex items-center justify-center gap-1 text-xs font-bold transition cursor-pointer ${
                  pickerOpen === 'allFilters' || activeFilterCount > 0
                    ? 'bg-vybeCyan/15 text-vybeCyan'
                    : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="min-w-[16px] h-4 px-1 rounded-full bg-vybePurple text-white text-[10px] font-extrabold flex items-center justify-center font-mono tabular-nums">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {pickerOpen === 'allFilters' && (
                <div
                  role="dialog"
                  aria-label="Discovery filters"
                  className="absolute right-0 bottom-full mb-1.5 z-50 w-[min(312px,calc(100vw-2rem))] max-h-64 overflow-y-auto no-scrollbar rounded-2xl bg-[#1C1C2B]/98 backdrop-blur-xl border border-white/15 shadow-2xl p-3 space-y-2.5 text-left animate-slide-up"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-white">Discovery Filters</span>
                    <div className="flex items-center gap-1.5">
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-vybeCyan inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          <span>Reset</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPickerOpen(null)}
                        aria-label="Close filters"
                        className="w-6 h-6 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-semibold text-zinc-400 mb-1">Language</div>
                    <div className="flex flex-wrap gap-1">
                      {LANGUAGE_OPTIONS.map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => setLanguageFilter(lang)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                            languageFilter === lang
                              ? 'bg-vybePurple text-white'
                              : 'bg-white/8 text-zinc-200 hover:bg-white/15'
                          }`}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-semibold text-zinc-400 mb-1">
                      Interest Category
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {['All', ...COMMUNITY_CATEGORIES].map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setInterestFilter(cat)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                            interestFilter === cat
                              ? 'bg-vybePurple text-white'
                              : 'bg-white/8 text-zinc-200 hover:bg-white/15'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-semibold text-zinc-400 mb-1">
                      Connection Vibe
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {VIBE_OPTIONS.map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setVibeFilter(v)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                            vibeFilter === v
                              ? 'bg-vybePurple text-white'
                              : 'bg-white/8 text-zinc-200 hover:bg-white/15'
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-1 border-t border-white/10 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setVerifiedOnly((v) => !v)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                        verifiedOnly
                          ? 'bg-vybeCyan/15 text-vybeCyan border border-vybeCyan/40'
                          : 'bg-white/8 text-zinc-300 hover:bg-white/15'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span>Trusted Only</span>
                    </button>
                    <span className="text-[10px] text-zinc-400 font-mono tabular-nums">
                      {matchingPool.length} available
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Daily Discover Boost Bar (Free 1/day + VYBE+ +5/day = 6/day) */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface/90 backdrop-blur-md border border-white/10 px-3 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <Zap
                className={`w-3.5 h-3.5 shrink-0 ${
                  boostActive ? 'text-[#C084FC]' : 'text-zinc-300'
                }`}
              />
              <span className="text-[11px] font-bold text-white truncate">
                {boostActive ? 'Priority Boost Active' : 'Discover Boost'}
              </span>
              <span className="text-[10px] font-mono tabular-nums text-[#D8B4FE] bg-[#A020F0]/15 border border-[#A020F0]/35 px-1.5 py-0.5 rounded-md shrink-0">
                {boostRemaining}/{boostLimit} left
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {!isDiscoverPremium && boostRemaining <= 0 && onOpenPremium && (
                <button
                  type="button"
                  onClick={onOpenPremium}
                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#A020F0]/20 border border-[#A020F0]/50 text-[#D8B4FE] text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Crown className="w-3 h-3" />
                  <span>+5 Daily</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleTriggerDiscoverBoost()}
                disabled={boostInFlight || boostRemaining <= 0}
                className="min-h-[30px] px-3 py-1 rounded-lg bg-[#A020F0] hover:bg-[#8E1BD8] disabled:opacity-45 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition"
              >
                <Zap className="w-3 h-3" />
                <span>{boostInFlight ? 'Boosting...' : boostActive ? 'Boost Again' : 'Boost'}</span>
              </button>
            </div>
          </div>

          {boostNotice && (
            <div className="rounded-xl bg-black/80 border border-[#A020F0]/40 px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-zinc-200">
              <span>{boostNotice}</span>
              {!isDiscoverPremium && onOpenPremium && (
                <button
                  type="button"
                  onClick={onOpenPremium}
                  className="text-[#D8B4FE] font-bold hover:underline shrink-0 cursor-pointer"
                >
                  VYBE+
                </button>
              )}
            </div>
          )}

          {/* Primary VYBE Gradient Start Video Chat / Next Match / Coin Lock CTA */}
          {sessionState === 'connected' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void launchMatchSearch(0)}
                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl vybe-gradient-bg text-white font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(124,58,237,0.3)] hover:brightness-110 active:scale-[0.99] transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 stroke-[2.5]" />
                <span>
                  {consentConfirmed
                    ? 'Next Video Match'
                    : `Next Match (${Math.max(0, discoverFreeSeconds - connectedSeconds)}s free left)`}
                </span>
              </button>
            </div>
          ) : discoverLockedNoCoins ? (
            <button
              type="button"
              onClick={openWallet}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl vybe-gradient-bg text-white font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(124,58,237,0.3)] hover:brightness-110 active:scale-[0.99] transition cursor-pointer"
            >
              <Coins className="w-4 h-4" />
              <span>
                Deposit Coins to Continue ({discoverRateVcPerMin} VC/min · ${discoverRateUsdPerMin.toFixed(2)}/min)
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void launchMatchSearch(0)}
              disabled={sessionState === 'searching'}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl vybe-gradient-bg disabled:opacity-75 text-white font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(124,58,237,0.3)] hover:brightness-110 active:scale-[0.99] transition cursor-pointer"
            >
              <Video className="w-4 h-4 fill-white" />
              <span>
                {sessionState === 'searching'
                  ? 'Matching (0 VC until connected)...'
                  : `Start Video Chat (${discoverFreeSeconds}s free, then ${discoverRateVcPerMin} VC/min)`}
              </span>
            </button>
          )}
        </div>

        {/* Bottom Sub-Navigation Bar: Video Chat | History */}
        <div className="grid grid-cols-2 border-t border-white/10 pt-1">
          <button
            type="button"
            onClick={() => setLoungeTab('video')}
            className={`min-h-[38px] flex items-center justify-center gap-1.5 text-[11px] font-bold transition cursor-pointer ${
              loungeTab === 'video'
                ? 'text-vybeCyan'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Globe className="w-4 h-4" />
            <span>Video Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setLoungeTab('history')}
            className={`min-h-[38px] flex items-center justify-center gap-1.5 text-[11px] font-bold transition cursor-pointer ${
              loungeTab === 'history'
                ? 'text-vybeCyan'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>History</span>
          </button>
        </div>
      </div>
    </div>
  );
}
