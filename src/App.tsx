import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User as FirebaseUser,
} from 'firebase/auth';
import { ArrowLeft, Compass, Home, LayoutGrid, MessageCircle, Plus, Search, User, UserPlus } from 'lucide-react';
import { CreatorStudioView } from './components/CreatorStudioView';
import type {
  KycSubmitPayload,
  WithdrawalSubmitPayload,
  WithdrawalSubmitResult,
} from './components/CreatorEarningsWithdrawalPanel';
import { DesktopCompanionPanel } from './components/DesktopCompanionPanel';
import { DesktopSidebar } from './components/DesktopSidebar';
import {
  DiscoveryPreferencesModal,
  WatchHistoryModal,
} from './components/DiscoveryControlsModals';
import { DiscoverView } from './components/DiscoverView';
import { FriendsView } from './components/FriendsView';
import {
  GlobalSearchBar,
  type SearchFilter,
  type SearchUserSelectionMeta,
} from './components/GlobalSearchBar';
import {
  LeaderboardView,
  WalletAndGiftStoreView,
} from './components/EconomyAndCreatorViews';
import { VybePremiumView } from './components/VybePremiumView';
import { FeedView } from './components/FeedView';
import { GiftArtwork } from './components/GiftArtwork';
import type { GiftCelebrationState } from './components/GiftCelebrationOverlay';

const LazyGiftCelebrationOverlay = React.lazy(() =>
  import('./components/GiftCelebrationOverlay').then((m) => ({
    default: m.GiftCelebrationOverlay,
  }))
);
import { InboxView } from './components/InboxView';
import {
  AdminDashboardView,
  HelpAndSafetyView,
  SettingsAndHelpView,
} from './components/LegalSupportAdminViews';
import { CommunitiesView, MatchView } from './components/MatchAndCommunities';
import { CameraCreateStudio, SelectedStudioSound } from './components/CameraCreateStudio';
import {
  AuthOnboardingModal,
  CommentsDrawer,
  EditProfileModal,
  GiftTrayModal,
  MobileHubDrawer,
  ReportModal,
  TopUpModal,
} from './components/Modals';
import { ProfileView, ProfileViewerEntry } from './components/ProfileView';
import { CreatorProfileView } from './components/CreatorProfileView';
import {
  BiometricChallengeModal,
  BiometricSetupModal,
} from './components/BiometricModals';
import {
  BiometricPurpose,
  BiometricSecurityStatus,
  DEFAULT_BIOMETRIC_STATUS,
  fetchBiometricStatus,
} from './lib/biometricAuth';
import {
  decryptDmTextWithKey,
  E2EE_VERSION,
  encryptDmTextWithPeerJwk,
  fetchPeerE2eeKey,
  initUserE2eeKeys,
} from './lib/e2ee';
import { OfflineIndicator } from './components/PWAInstallBanner';
import { SoundsDiscoverView } from './components/SoundsDiscoverView';
import {
  DEFAULT_PREMIUM_PLAN_CONFIG,
} from './data/premiumConfig';
import {
  COIN_PACKAGES,
  DEFAULT_ECONOMY_CONFIG,
  DEFAULT_GIFT_CATEGORY_CONFIGS,
  GIFT_CATEGORIES,
  INITIAL_GIFT_CATALOGUE,
  calculateGiftCommission,
  formatGiftValuation,
  formatKesAmount,
  formatUsdAmount,
  normalizeGiftRarity,
  usdToInternalUnit,
} from './data/giftCatalogue';
import {
  INITIAL_COMMUNITIES,
  INITIAL_MATCH_CANDIDATES,
  INITIAL_MESSAGES,
  INITIAL_NOTIFICATIONS,
  INITIAL_POSTS,
  INITIAL_USER,
  SAMPLE_LIVE_MESSAGES,
  SEED_CREATOR_DIRECTORY,
} from './data/seedData';
import {
  auth,
  clearWorkspaceAccessToken,
  createGoogleSignInProvider,
  ensureAuthPersistence,
  ensureFirestoreAuthTokenReady,
} from './lib/firebase';
import { formatFirebaseAuthError } from './lib/authErrors';
import {
  isOfficialVybeAccount,
  isReservedOfficialHandle,
  setRuntimeOfficialVybeUid,
} from './utils/verification';
import {
  acknowledgeFirestoreMessagesDelivered,
  addCommentIfRemoteVideo,
  adminLogAction,
  adminRemoveVideoInFirestore,
  adminResolveReportInFirestore,
  adminUpdateWithdrawalStatusInFirestore,
  createCommunityInFirestore,
  createReportInFirestore,
  createSupportTicketInFirestore,
  deleteThreadMessagesIfRemote,
  deleteVideoIfRemote,
  endLiveStreamInFirestore,
  ensureUserDocuments,
  fetchPublicCreatorProfileFromFirestore,
  incrementLiveStreamGiftsIfRemote,
  isSeedPostId,
  loadGiftCatalogAndEconomyConfig,
  loadReceivedGiftsForUser,
  loadUserAccountCollections,
  markFirestoreConversationRead,
  persistGiftEventAndWallet,
  persistVerifiedPaystackPurchase,
  publishVideoToFirestore,
  reconcileTransactionInFirestore,
  resolveUserInFirestore,
  saveEconomyConfigToFirestore,
  sendMessageToFirestore,
  spendDiscoverCoinsInFirestore,
  startLiveStreamInFirestore,
  submitWithdrawalToFirestore,
  subscribeToUserMessagesInFirestore,
  subscribeToUserWallet,
  syncAdminDemoCreditsToFirestore,
  updatePrivatePreferencesInFirestore,
  updatePublicProfileInFirestore,
  updateVideoMetricsIfRemote,
  upsertGiftCatalogItemToFirestore,
  upsertMatchInFirestore,
  type FirestoreDirectMessageRecord,
} from './lib/vybeFirestore';
import { createWalletSyncController } from './lib/walletSync';
import {
  ActiveLiveBroadcast,
  AppSection,
  CoinPackage,
  CommunityItem,
  CreatorEarningsDashboardData,
  CreatorGiftDashboardData,
  CreatorProfileData,
  DirectMessageDeliveryStatus,
  DirectMessageItem,
  DirectMessageThread,
  DiscoveryFeedbackAction,
  DiscoveryFeedbackTargetType,
  DiscoveryPreferencesState,
  EarningsSummary,
  EconomyConfig,
  FeedMode,
  GiftCategoryConfig,
  GiftFundingSource,
  GiftTier,
  InboxNotification,
  LedgerTransaction,
  LegacyWithdrawalStatus,
  LiveChatMessage,
  MatchCandidate,
  ModerationReport,
  MonetizationOverview,
  PaymentStatusBannerState,
  PremiumPlanConfig,
  PremiumUserPreferences,
  ProfileTab,
  ReceivedGiftRecord,
  ServerPaymentTransactionRecord,
  ServerWalletTransactionRecord,
  StoredPlatformSound,
  SubscriptionPlanId,
  SupportTicket,
  UserContentFeedbackRecord,
  UserProfile,
  UserSubscriptionState,
  VipLimitRequestRecord,
  VybePost,
  WalletLedgerEntry,
  WalletState,
  WatchHistoryEntry,
  WithdrawalChannelDetails,
  WithdrawalRecord,
  normalizeWithdrawalStatus,
} from './types/vybe';
import { copyTextToClipboard, formatNumber, getInitials } from './utils/formatters';
import { resolveThemeIndexForSound, vybeSoundEngine } from './utils/synthAudio';
import {
  buildDirectConversationId,
  extractPeerUidFromConversationId,
  isGroupConversationId,
  isLikelyFirebaseUid,
  normalizeHandleValue,
} from './utils/conversation';

const EMPTY_WALLET: WalletState = {
  purchasedCoins: 0,
  bonusCoins: 0,
  giftSpendingVc: 0,
  bonusSpendingVc: 0,
  totalEarningsKes: 0,
  pendingEarningsKes: 0,
  availableEarningsKes: 0,
  withdrawnKes: 0,
};

const DEFAULT_LIVE_BROADCAST: ActiveLiveBroadcast = {
  id: 'global-live',
  hostHandle: '@dj_kairo_nbo',
  hostInitials: 'DK',
  title: 'Nairobi Rooftop Afro-Tech Session',
  category: 'Music',
  allowGifts: true,
  isActive: true,
};

const ADMIN_EMAIL = 'vybeconnect01@gmail.com';
const AVATAR_STORAGE_PREFIX = 'vybe_profile_avatar_v1:';

function getSavedProfileAvatar(uid?: string | null): string | undefined {
  try {
    const key = `${AVATAR_STORAGE_PREFIX}${uid || 'guest-preview'}`;
    const stored = localStorage.getItem(key);
    return stored && stored.trim() ? stored : undefined;
  } catch {
    return undefined;
  }
}

function saveProfileAvatar(uid: string | null | undefined, avatarUrl: string): void {
  try {
    const key = `${AVATAR_STORAGE_PREFIX}${uid || 'guest-preview'}`;
    localStorage.setItem(key, avatarUrl);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function encodeAvatarFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.onload = () => {
      const rawResult = typeof reader.result === 'string' ? reader.result : '';
      if (!rawResult) {
        reject(new Error('Empty image data.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 512;
          const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
          const targetW = Math.max(1, Math.round((img.width || maxDim) * scale));
          const targetH = Math.max(1, Math.round((img.height || maxDim) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawResult);
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        } catch {
          resolve(rawResult);
        }
      };
      img.onerror = () => resolve(rawResult);
      img.src = rawResult;
    };
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [guestViewingLegal, setGuestViewingLegal] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authUnauthorizedDomainError, setAuthUnauthorizedDomainError] = useState(false);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [activeSection, setActiveSection] = useState<AppSection>('home');
  const [feedMode, setFeedMode] = useState<FeedMode>('foryou');
  const [profileTab, setProfileTab] = useState<ProfileTab>('posted');
  const [viewedCreator, setViewedCreator] = useState<CreatorProfileData | null>(null);
  const [viewedCreatorLoading, setViewedCreatorLoading] = useState(false);
  const creatorReturnSectionRef = useRef<AppSection>('home');
  const creatorLoadSeqRef = useRef(0);

  useEffect(() => {
    if (activeSection !== 'creator_profile' && viewedCreator) {
      setViewedCreator(null);
      setViewedCreatorLoading(false);
    }
  }, [activeSection, viewedCreator]);

  const [user, setUser] = useState<UserProfile>(() => ({
    ...INITIAL_USER,
    avatarUrl: getSavedProfileAvatar(INITIAL_USER.uid),
  }));
  const [wallet, setWallet] = useState<WalletState>(EMPTY_WALLET);
  const walletSyncRef = useRef(createWalletSyncController());
  const [earningsSummary, setEarningsSummary] = useState<EarningsSummary | null>(null);
  const [paymentTransactions, setPaymentTransactions] = useState<ServerPaymentTransactionRecord[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<ServerWalletTransactionRecord[]>([]);
  const [walletLedger, setWalletLedger] = useState<WalletLedgerEntry[]>([]);
  const [vipLimitRequests, setVipLimitRequests] = useState<VipLimitRequestRecord[]>([]);
  const [vipDepositLimitUsd, setVipDepositLimitUsd] = useState<number>(500);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [paymentStatusBanner, setPaymentStatusBanner] = useState<PaymentStatusBannerState | null>(null);
  const lastNonWalletSectionRef = useRef<AppSection>('home');
  const [economyConfig, setEconomyConfig] = useState<EconomyConfig>(DEFAULT_ECONOMY_CONFIG);
  const [coinPackages, setCoinPackages] = useState<CoinPackage[]>(COIN_PACKAGES);
  const [giftCatalog, setGiftCatalog] = useState<GiftTier[]>(INITIAL_GIFT_CATALOGUE);
  const [giftCategories, setGiftCategories] = useState<GiftCategoryConfig[]>(
    DEFAULT_GIFT_CATEGORY_CONFIGS
  );
  const [creatorGiftDashboard, setCreatorGiftDashboard] =
    useState<CreatorGiftDashboardData | null>(null);
  const [earningsDashboard, setEarningsDashboard] =
    useState<CreatorEarningsDashboardData | null>(null);
  const [favoriteGiftIds, setFavoriteGiftIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('vybe_favorite_gifts');
      return saved ? (JSON.parse(saved) as string[]) : ['lov_velvet_rose', 'cel_champagne_toast', 'lux_diamond_halo'];
    } catch {
      return ['lov_velvet_rose', 'cel_champagne_toast', 'lux_diamond_halo'];
    }
  });
  const [receivedGifts, setReceivedGifts] = useState<ReceivedGiftRecord[]>([]);
  const [dailySpentVc, setDailySpentVc] = useState(0);
  const [monthlySpentVc, setMonthlySpentVc] = useState(0);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<
    { id: string; action: string; targetId: string; time: string }[]
  >([]);

  const [posts, setPosts] = useState<VybePost[]>(INITIAL_POSTS);
  const [communities, setCommunities] = useState<CommunityItem[]>(() => {
    try {
      const raw = localStorage.getItem('vybe_community_themes_v1');
      if (!raw) return INITIAL_COMMUNITIES;
      const savedThemes = JSON.parse(raw) as Record<
        string,
        { premiumTheme?: CommunityItem['premiumTheme']; premiumSpotlight?: string }
      >;
      return INITIAL_COMMUNITIES.map((c) => {
        const override = savedThemes[c.id];
        return override
          ? {
              ...c,
              premiumTheme: override.premiumTheme ?? c.premiumTheme,
              premiumSpotlight: override.premiumSpotlight ?? c.premiumSpotlight,
            }
          : c;
      });
    } catch {
      return INITIAL_COMMUNITIES;
    }
  });
  const [matchCandidates, setMatchCandidates] = useState<MatchCandidate[]>(
    INITIAL_MATCH_CANDIDATES
  );
  const [notifications, setNotifications] = useState<InboxNotification[]>(
    INITIAL_NOTIFICATIONS
  );
  const [threads, setThreads] = useState<DirectMessageThread[]>(INITIAL_MESSAGES);

  const [activePostId, setActivePostId] = useState<string>(INITIAL_POSTS[0]?.id ?? '');
  const [feedActivePostPaused, setFeedActivePostPaused] = useState(false);
  const [discoverQuery, setDiscoverQuery] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [paystackConfigured, setPaystackConfigured] = useState(false);
  const [paypalConfigured, setPaypalConfigured] = useState(false);
  const [googlePlayComingSoon, setGooglePlayComingSoon] = useState(true);
  const [premiumState, setPremiumState] = useState<UserSubscriptionState | null>(null);
  const [premiumPlanConfig, setPremiumPlanConfig] = useState<PremiumPlanConfig>(
    DEFAULT_PREMIUM_PLAN_CONFIG
  );
  const [premiumLoading, setPremiumLoading] = useState(false);
  const [pendingFriendRequestsCount, setPendingFriendRequestsCount] = useState(0);

  // Live Stream state
  const [liveBroadcast, setLiveBroadcast] = useState<ActiveLiveBroadcast>(
    DEFAULT_LIVE_BROADCAST
  );
  const [liveDiamonds, setLiveDiamonds] = useState(0);
  const [liveViewerCount, setLiveViewerCount] = useState(1);
  const [liveFollowed, setLiveFollowed] = useState(false);
  const [liveMessages, setLiveMessages] = useState<LiveChatMessage[]>(() =>
    SAMPLE_LIVE_MESSAGES.slice(0, 3).map((m, idx) => ({
      ...m,
      id: `live-init-${idx}`,
    }))
  );

  // Modals & Drawers
  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [giftTarget, setGiftTarget] = useState<{
    handle: string;
    isLive: boolean;
    contextType?: 'video' | 'live' | 'profile' | 'chat';
    contextId?: string;
  } | null>(null);
  const [confirmGiftPending, setConfirmGiftPending] = useState<{
    gift: GiftTier;
    recipientHandle: string;
    isLive: boolean;
    quantity: number;
    fundingSource: GiftFundingSource;
    contextType?: 'video' | 'live' | 'profile' | 'chat';
    contextId?: string;
  } | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createPrefillTag, setCreatePrefillTag] = useState('');
  const [preselectedStudioSound, setPreselectedStudioSound] = useState<{
    id?: string;
    title: string;
    label: string;
    artist?: string;
    audioUrl?: string;
    durationSec?: number;
  } | null>(null);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [mobileHubOpen, setMobileHubOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [searchInitialFilter, setSearchInitialFilter] = useState<SearchFilter>('all');
  const [selectedCommunityId, setSelectedCommunityId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    type: 'video' | 'user' | 'comment' | 'stream' | 'community' | 'sound';
    id: string;
  } | null>(null);
  const [profileViewHistoryEnabled, setProfileViewHistoryEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('vybe_profile_view_history_v1') !== 'off';
    } catch {
      return true;
    }
  });
  const [profileViewers] = useState<ProfileViewerEntry[]>([]);
  const [followedHandles, setFollowedHandles] = useState<string[]>([]);
  const [followsHydrated, setFollowsHydrated] = useState(false);
  const followedHandlesRef = useRef<Set<string>>(new Set());
  const followsHydratedRef = useRef(false);
  const [followerHandles, setFollowerHandles] = useState<string[]>([]);

  useEffect(() => {
    followedHandlesRef.current = new Set(
      followedHandles.map((h) => h.trim().toLowerCase().replace(/^@+/, ''))
    );
  }, [followedHandles]);

  useEffect(() => {
    followsHydratedRef.current = followsHydrated;
  }, [followsHydrated]);
  const [discoveryPrefs, setDiscoveryPrefs] = useState<DiscoveryPreferencesState>({
    uid: '',
    preferredTopics: [],
    preferredGenres: [],
    preferredLanguages: [],
    preferredCity: '',
    discoveryEnabled: true,
    watchHistoryPaused: false,
    showInMatch: true,
    matchGoal: 'all',
    locationScope: 'global',
    resetEpoch: 0,
    searchHistory: [],
    updatedAt: '',
  });
  const [watchHistory, setWatchHistory] = useState<WatchHistoryEntry[]>([]);
  const [watchHistoryTotal, setWatchHistoryTotal] = useState(0);
  const [watchHistoryModalOpen, setWatchHistoryModalOpen] = useState(false);
  const [watchHistoryLoading, setWatchHistoryLoading] = useState(false);
  const [discoveryPrefsModalOpen, setDiscoveryPrefsModalOpen] = useState(false);
  const [discoveryPrefsBusy, setDiscoveryPrefsBusy] = useState(false);
  const [contentFeedback, setContentFeedback] = useState<UserContentFeedbackRecord[]>([]);
  const [hasMoreForYou, setHasMoreForYou] = useState(true);
  const [loadingMoreForYou, setLoadingMoreForYou] = useState(false);
  const forYouOffsetRef = useRef(0);
  const lastWatchSyncAtRef = useRef<Record<string, number>>({});
  const [biometricStatus, setBiometricStatus] = useState<BiometricSecurityStatus>(
    DEFAULT_BIOMETRIC_STATUS
  );
  const [biometricSetupOpen, setBiometricSetupOpen] = useState(false);
  const [loginBiometricUnlocked, setLoginBiometricUnlocked] = useState(false);
  const [pendingBiometricChallenge, setPendingBiometricChallenge] = useState<{
    purpose: BiometricPurpose;
    title: string;
    description: string;
    resolve: (proof: string | null) => void;
  } | null>(null);
  const prevAuthUidRef = useRef<string | null>(null);
  const authSyncSeqRef = useRef(0);
  const unsubWalletRef = useRef<(() => void) | null>(null);
  const backgroundedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (!fbUser || !biometricStatus.enabled || !biometricStatus.protectLogin) {
      backgroundedAtRef.current = null;
      return;
    }
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        backgroundedAtRef.current = Date.now();
      } else if (document.visibilityState === 'visible') {
        const hiddenAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        if (hiddenAt && Date.now() - hiddenAt >= 15_000) {
          setLoginBiometricUnlocked(false);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [fbUser, biometricStatus.enabled, biometricStatus.protectLogin]);

  useEffect(() => {
    const syncProtectedAdminRoute = () => {
      if (window.location.pathname === '/admin' || window.location.hash === '#admin') {
        setActiveSection('admin');
        return;
      }
      setActiveSection((prev) => {
        if (prev === 'creator_profile' && !window.history.state?.vybeCreatorUid) {
          setViewedCreator(null);
          return creatorReturnSectionRef.current || 'home';
        }
        return prev;
      });
    };
    syncProtectedAdminRoute();
    window.addEventListener('hashchange', syncProtectedAdminRoute);
    window.addEventListener('popstate', syncProtectedAdminRoute);
    return () => {
      window.removeEventListener('hashchange', syncProtectedAdminRoute);
      window.removeEventListener('popstate', syncProtectedAdminRoute);
    };
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`vybe_reposted_v1_${fbUser?.uid || 'guest'}`);
      const repostIds = saved ? (JSON.parse(saved) as string[]) : [];
      if (repostIds.length > 0) {
        const set = new Set(repostIds);
        setPosts((prev) => prev.map((p) => (set.has(p.id) ? { ...p, reposted: true } : p)));
      }
    } catch {
      // ignore storage failure
    }
  }, [fbUser?.uid]);

  // Toast & Celebration overlays
  const [toast, setToast] = useState<{
    visible: boolean;
    text: string;
    icon: string;
  }>({ visible: false, text: '', icon: '✨' });
  const toastTimerRef = useRef<number | null>(null);

  const [celebration, setCelebration] = useState<GiftCelebrationState | null>(null);
  const [queuedCelebrationCount, setQueuedCelebrationCount] = useState(0);
  const celebrationQueueRef = useRef<GiftCelebrationState[]>([]);
  const celebrationActiveRef = useRef<boolean>(false);
  const celebTimerRef = useRef<number | null>(null);
  const clientSessionIdRef = useRef<string>(
    `cli_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );
  const inFlightGiftSendRef = useRef<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const [wsSocket, setWsSocket] = useState<WebSocket | null>(null);
  const verifiedPaystackRefHandled = useRef<string | null>(null);
  const verifiedPayPalOrderHandled = useRef<string | null>(null);
  const processedGiftIdsRef = useRef<Set<string>>(new Set());
  const giftsVisibleRef = useRef<boolean>(economyConfig.giftsVisible);
  const userHandleRef = useRef<string>(user.handle);
  const giftCatalogRef = useRef<GiftTier[]>(giftCatalog);
  useEffect(() => {
    giftsVisibleRef.current = economyConfig.giftsVisible;
  }, [economyConfig.giftsVisible]);
  useEffect(() => {
    userHandleRef.current = user.handle;
  }, [user.handle]);
  useEffect(() => {
    giftCatalogRef.current = giftCatalog;
  }, [giftCatalog]);

  const playNextQueuedCelebration = useCallback(() => {
    const next = celebrationQueueRef.current.shift();
    setQueuedCelebrationCount(celebrationQueueRef.current.length);
    if (!next) {
      celebrationActiveRef.current = false;
      setCelebration(null);
      return;
    }
    celebrationActiveRef.current = true;
    setCelebration(next);
    const duration = next.durationMs ?? 3600;
    if (celebTimerRef.current) window.clearTimeout(celebTimerRef.current);
    celebTimerRef.current = window.setTimeout(() => {
      playNextQueuedCelebration();
    }, duration);
  }, []);

  const enqueueCelebration = useCallback(
    (item: GiftCelebrationState) => {
      if (!celebrationActiveRef.current) {
        celebrationActiveRef.current = true;
        setCelebration(item);
        const duration = item.durationMs ?? 3600;
        if (celebTimerRef.current) window.clearTimeout(celebTimerRef.current);
        celebTimerRef.current = window.setTimeout(() => {
          playNextQueuedCelebration();
        }, duration);
      } else {
        celebrationQueueRef.current = [
          ...celebrationQueueRef.current.slice(-7),
          item,
        ];
        setQueuedCelebrationCount(celebrationQueueRef.current.length);
      }
    },
    [playNextQueuedCelebration]
  );

  const dismissCelebration = useCallback(() => {
    if (celebTimerRef.current) {
      window.clearTimeout(celebTimerRef.current);
      celebTimerRef.current = null;
    }
    playNextQueuedCelebration();
  }, [playNextQueuedCelebration]);

  useEffect(() => {
    return () => {
      if (celebTimerRef.current) window.clearTimeout(celebTimerRef.current);
    };
  }, []);

  const [systemNotifPermission, setSystemNotifPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );
  const [inboxDrawerRequest, setInboxDrawerRequest] = useState<{
    mode: 'none' | 'activity' | 'system';
    seq: number;
  }>({ mode: 'none', seq: 0 });
  const [pendingInboxThread, setPendingInboxThread] = useState<{
    threadId: string;
    seq: number;
  } | null>(null);
  const [activeInboxThreadId, setActiveInboxThreadId] = useState<string | null>(null);
  const activeInboxThreadIdRef = useRef<string | null>(null);
  const activeSectionRef = useRef<AppSection>(activeSection);
  const threadsRef = useRef<DirectMessageThread[]>(threads);
  const unresolvedPeerKeysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    activeInboxThreadIdRef.current = activeSection === 'inbox' ? activeInboxThreadId : null;
  }, [activeInboxThreadId, activeSection]);
  useEffect(() => {
    if (activeSection !== 'inbox') {
      setActiveInboxThreadId(null);
    }
    activeSectionRef.current = activeSection;
  }, [activeSection]);
  useEffect(() => {
    threadsRef.current = threads;
  }, [threads]);
  const [customSounds, setCustomSounds] = useState<string[]>([]);
  const [storedSounds, setStoredSounds] = useState<StoredPlatformSound[]>([]);
  const [monetizationOverview, setMonetizationOverview] = useState<MonetizationOverview | null>(null);
  const [activePhoneAudioUrl, setActivePhoneAudioUrl] = useState<string | null>(null);
  const phoneAudioRef = useRef<HTMLAudioElement | null>(null);
  const uploadedObjectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      uploadedObjectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const isAuthenticated = Boolean(fbUser);
  const isAdmin =
    Boolean(fbUser?.emailVerified) &&
    fbUser?.email?.toLowerCase() === ADMIN_EMAIL;

  const showToast = useCallback((text: string, icon = '✨') => {
    setToast({ visible: true, text, icon });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, 3200);
  }, []);

  const requestBiometricProof = useCallback(
    (purpose: BiometricPurpose, title: string, description: string): Promise<string | null> => {
      return new Promise((resolve) => {
        setPendingBiometricChallenge({ purpose, title, description, resolve });
      });
    },
    []
  );

  const pushSystemOsNotification = useCallback(
    (title: string, body: string, tag?: string) => {
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;
      try {
        new Notification(title, { body, tag });
      } catch {
        // Ignore browsers blocking direct Notification constructor inside restricted contexts
      }
    },
    []
  );

  const syncSystemNotifications = useCallback(
    async (requestPermissionPrompt = false) => {
      let permission: NotificationPermission | 'unsupported' =
        typeof window !== 'undefined' && 'Notification' in window
          ? Notification.permission
          : 'unsupported';

      if (
        requestPermissionPrompt &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'default'
      ) {
        try {
          permission = await Notification.requestPermission();
        } catch {
          permission = Notification.permission;
        }
      }
      setSystemNotifPermission(permission);

      try {
        const res = await fetch('/api/system-notifications');
        if (res.ok) {
          const data = (await res.json()) as {
            notifications?: InboxNotification[];
          };
          if (Array.isArray(data.notifications) && data.notifications.length > 0) {
            const incoming = data.notifications;
            setNotifications((prev) => {
              const existingIds = new Set(prev.map((n) => n.id));
              const fresh = incoming.filter((n) => !existingIds.has(n.id));
              return fresh.length > 0 ? [...fresh, ...prev] : prev;
            });
            const topAlert = incoming[0];
            if (permission === 'granted' && topAlert) {
              pushSystemOsNotification(
                'VYBE CONNECT · System Notification',
                topAlert.text,
                String(topAlert.id)
              );
            }
          }
        }
      } catch {
        // Keep existing local system notifications on offline fallback
      }

      if (permission === 'granted') {
        showToast('Receiving live notifications from the system', '🔔');
      } else if (permission === 'denied') {
        showToast('System notifications opened (allow alerts in browser settings)', '🔔');
      } else {
        showToast('System notifications synced', '🔔');
      }
    },
    [pushSystemOsNotification, showToast]
  );

  const handleOpenSystemNotifications = useCallback(() => {
    void syncSystemNotifications(true);
    setPendingInboxThread(null);
    setInboxDrawerRequest({ mode: 'system', seq: Date.now() });
    setActiveSection('inbox');
  }, [syncSystemNotifications]);

  const handleOpenChatInbox = useCallback((targetThreadId?: string) => {
    if (targetThreadId) {
      setPendingInboxThread({ threadId: targetThreadId, seq: Date.now() });
    } else {
      setPendingInboxThread(null);
      setInboxDrawerRequest({ mode: 'none', seq: Date.now() });
    }
    setActiveSection('inbox');
  }, []);

  type IncomingSyncDirectMessage = {
    id: string;
    threadId: string;
    conversationId?: string;
    senderUid: string;
    senderHandle: string;
    recipientUid?: string;
    recipientHandle: string;
    text: string;
    messageType?: DirectMessageItem['messageType'];
    deliveryStatus?: DirectMessageDeliveryStatus;
    readStatus?: boolean;
    deliveredAt?: string;
    readAt?: string;
    mediaUrl?: string;
    mimeType?: string;
    fileName?: string;
    fileSize?: number;
    durationSec?: number;
    clientRequestId?: string;
    e2eeEncrypted?: boolean;
    e2eeVersion?: string;
    e2eeSenderPubJwk?: string;
    e2eeIv?: string;
    e2eeMac?: string;
    e2eeDecryptFailed?: boolean;
    createdAt?: string;
    createdAtMs?: number;
  };

  const dmStatusRank = (s?: DirectMessageDeliveryStatus): number =>
    s === 'read' ? 3 : s === 'delivered' ? 2 : s === 'sent' ? 1 : 0;

  const maxDmStatus = (
    a?: DirectMessageDeliveryStatus,
    b?: DirectMessageDeliveryStatus
  ): DirectMessageDeliveryStatus | undefined => {
    if (!a && !b) return undefined;
    return dmStatusRank(a) >= dmStatusRank(b) ? a : b;
  };

  const buildDmPreviewLabel = (
    mType: DirectMessageItem['messageType'],
    labelText: string,
    fileName?: string,
    durationSec?: number
  ) =>
    mType === 'voice'
      ? `🎤 Voice note${durationSec ? ` (${Math.floor(durationSec / 60)}:${String(Math.round(durationSec % 60)).padStart(2, '0')})` : ''}`
      : mType === 'image'
      ? labelText && labelText !== '[image]' ? `📷 ${labelText}` : '📷 Photo'
      : mType === 'video'
      ? labelText && labelText !== '[video]' ? `🎬 ${labelText}` : '🎬 Video'
      : mType === 'file'
      ? `📎 ${fileName || labelText || 'Document'}`
      : labelText;

  const formatDmTimeLabel = (iso?: string, ms?: number): string => {
    const parsedMs =
      typeof ms === 'number' && Number.isFinite(ms)
        ? ms
        : iso
        ? Date.parse(iso)
        : NaN;
    if (!Number.isFinite(parsedMs)) return 'Just now';
    return new Date(parsedMs).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const mergeDirectMessagesIntoThreads = useCallback(
    (
      records: IncomingSyncDirectMessage[],
      myUid: string,
      myHandle: string
    ) => {
      if (records.length === 0) return;
      const myNormHandle = normalizeHandleValue(myHandle);
      const upgradedThreadMap = new Map<string, string>();

      setThreads((prev) => {
        const next: DirectMessageThread[] = prev.map((t) => ({
          ...t,
          messages: [...t.messages],
        }));

        for (const r of records) {
          const rawThreadId = String(r.conversationId || r.threadId || '').trim();
          if (!rawThreadId) continue;
          const isGroup = isGroupConversationId(rawThreadId);
          const isFromSelf = Boolean(
            (isLikelyFirebaseUid(myUid) && r.senderUid === myUid) ||
              (myNormHandle && normalizeHandleValue(r.senderHandle) === myNormHandle)
          );

          const peerUid = !isGroup
            ? isFromSelf
              ? isLikelyFirebaseUid(r.recipientUid)
                ? r.recipientUid!.trim()
                : extractPeerUidFromConversationId(rawThreadId, myUid)
              : isLikelyFirebaseUid(r.senderUid)
              ? r.senderUid.trim()
              : extractPeerUidFromConversationId(rawThreadId, myUid)
            : undefined;

          const canonicalId =
            !isGroup && isLikelyFirebaseUid(myUid) && isLikelyFirebaseUid(peerUid)
              ? buildDirectConversationId(myUid, peerUid!)
              : rawThreadId;

          const peerHandleRaw = isFromSelf ? r.recipientHandle || '@member' : r.senderHandle || '@member';
          const peerNormHandle = normalizeHandleValue(peerHandleRaw);

          let thread = next.find((t) => t.id === canonicalId);
          if (!thread && !isGroup) {
            thread = next.find(
              (t) =>
                !t.isGroup &&
                ((peerUid && t.peerUid === peerUid) ||
                  (peerNormHandle && normalizeHandleValue(t.handle) === peerNormHandle) ||
                  t.id === rawThreadId)
            );
          }

          if (!thread) {
            const cleanDisplay = peerHandleRaw.replace(/^@/, '') || 'Member';
            const isOfficial = Boolean(
              isLikelyFirebaseUid(peerUid) && isOfficialVybeAccount({ uid: peerUid })
            );
            thread = {
              id: canonicalId,
              peerUid,
              handle: peerHandleRaw.startsWith('@') ? peerHandleRaw : `@${peerHandleRaw}`,
              name: cleanDisplay,
              initials: getInitials(cleanDisplay || 'VC'),
              isGroup,
              verified: isOfficial,
              isOfficialAccount: isOfficial,
              preview: '',
              time: 'Saved',
              unread: false,
              lastActivityMs: 0,
              messages: [],
            };
            next.unshift(thread);
          } else {
            if (thread.id !== canonicalId && isLikelyFirebaseUid(peerUid)) {
              upgradedThreadMap.set(thread.id, canonicalId);
              thread.id = canonicalId;
            }
            if (peerUid && !isLikelyFirebaseUid(thread.peerUid)) {
              thread.peerUid = peerUid;
            }
            if (peerUid && isOfficialVybeAccount({ uid: peerUid })) {
              thread.verified = true;
              thread.isOfficialAccount = true;
            }
            if (
              peerHandleRaw &&
              peerHandleRaw !== '@member' &&
              (!thread.handle || thread.handle === '@member')
            ) {
              thread.handle = peerHandleRaw.startsWith('@') ? peerHandleRaw : `@${peerHandleRaw}`;
            }
          }

          const createdMs =
            typeof r.createdAtMs === 'number' && Number.isFinite(r.createdAtMs)
              ? r.createdAtMs
              : r.createdAt && Number.isFinite(Date.parse(r.createdAt))
              ? Date.parse(r.createdAt)
              : Date.now();
          const createdIso = r.createdAt || new Date(createdMs).toISOString();
          const mType = r.messageType || 'text';
          const normalizedStatus: DirectMessageDeliveryStatus =
            r.readStatus || r.deliveryStatus === 'read'
              ? 'read'
              : r.deliveryStatus === 'delivered'
              ? 'delivered'
              : 'sent';

          const existingIdx = thread.messages.findIndex(
            (existing) =>
              existing.id === r.id ||
              Boolean(r.clientRequestId && existing.clientRequestId === r.clientRequestId)
          );

          if (existingIdx >= 0) {
            const existing = thread.messages[existingIdx];
            const bestStatus =
              maxDmStatus(existing.deliveryStatus, normalizedStatus) || normalizedStatus;
            const isRead = Boolean(existing.readStatus || r.readStatus || bestStatus === 'read');
            const shouldReplaceText =
              existing.text === 'Decrypting message...' ||
              Boolean(existing.e2eeDecryptFailed && !r.e2eeDecryptFailed && r.text !== 'Decrypting message...');

            thread.messages[existingIdx] = {
              ...existing,
              id: r.id.startsWith('ws-dm-') ? existing.id : r.id,
              conversationId: canonicalId,
              recipientUid: r.recipientUid || existing.recipientUid,
              text: shouldReplaceText ? r.text : existing.text,
              e2eeDecryptFailed: shouldReplaceText
                ? Boolean(r.e2eeDecryptFailed)
                : existing.e2eeDecryptFailed,
              e2eeEncrypted: Boolean(existing.e2eeEncrypted || r.e2eeEncrypted || r.e2eeVersion),
              mediaUrl: r.mediaUrl || existing.mediaUrl,
              uploadStatus: 'sent',
              deliveryStatus: isRead ? 'read' : bestStatus,
              readStatus: isRead,
              deliveredAt: r.deliveredAt || existing.deliveredAt,
              readAt: r.readAt || existing.readAt,
              createdAtIso: existing.createdAtIso || createdIso,
              createdAtMs: Math.min(existing.createdAtMs ?? createdMs, createdMs),
              time: existing.time === 'Just now' ? formatDmTimeLabel(createdIso, createdMs) : existing.time,
            };
          } else {
            thread.messages.push({
              id: r.id,
              conversationId: canonicalId,
              sender: r.senderHandle,
              recipientUid: r.recipientUid,
              text: r.text,
              time: formatDmTimeLabel(createdIso, createdMs),
              isMe: isFromSelf,
              messageType: mType,
              mediaUrl: r.mediaUrl,
              mimeType: r.mimeType,
              fileName: r.fileName,
              fileSize: r.fileSize,
              durationSec: r.durationSec,
              clientRequestId: r.clientRequestId,
              uploadStatus: 'sent',
              deliveryStatus: normalizedStatus,
              readStatus: normalizedStatus === 'read',
              deliveredAt: r.deliveredAt,
              readAt: r.readAt,
              createdAtIso: createdIso,
              createdAtMs: createdMs,
              e2eeEncrypted: Boolean(r.e2eeEncrypted || r.e2eeVersion),
              e2eeVersion: r.e2eeVersion,
              e2eeSenderPubJwk: r.e2eeSenderPubJwk,
              e2eeIv: r.e2eeIv,
              e2eeMac: r.e2eeMac,
              e2eeDecryptFailed: r.e2eeDecryptFailed,
            });
          }
        }

        // Collapse any accidental duplicate threads that share the same canonical ID
        const dedupedById = new Map<string, DirectMessageThread>();
        for (const t of next) {
          const prevEntry = dedupedById.get(t.id);
          if (!prevEntry) {
            dedupedById.set(t.id, t);
            continue;
          }
          const seenMsgKeys = new Set<string>();
          const combinedMessages: DirectMessageItem[] = [];
          for (const m of [...prevEntry.messages, ...t.messages]) {
            const key = m.clientRequestId || m.id;
            if (seenMsgKeys.has(key)) continue;
            seenMsgKeys.add(key);
            combinedMessages.push(m);
          }
          dedupedById.set(t.id, {
            ...prevEntry,
            peerUid: prevEntry.peerUid || t.peerUid,
            avatarUrl: prevEntry.avatarUrl || t.avatarUrl,
            verified: Boolean(prevEntry.verified || t.verified),
            isOfficialAccount: Boolean(prevEntry.isOfficialAccount || t.isOfficialAccount),
            messages: combinedMessages,
          });
        }

        const finalized = Array.from(dedupedById.values()).map((t) => {
          if (t.messages.length === 0) return t;
          const sortedMsgs = [...t.messages].sort(
            (a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0)
          );
          const last = sortedMsgs[sortedMsgs.length - 1];
          const lastMs = last.createdAtMs ?? t.lastActivityMs ?? 0;
          const hasUnreadIncoming = !t.isGroup
            ? sortedMsgs.some((m) => !m.isMe && !m.readStatus && m.deliveryStatus !== 'read')
            : t.unread;
          return {
            ...t,
            messages: sortedMsgs,
            preview: buildDmPreviewLabel(
              last.messageType,
              last.text,
              last.fileName,
              last.durationSec
            ),
            time: last.time || t.time,
            lastActivityMs: lastMs,
            needsWave: false,
            unread: hasUnreadIncoming,
          };
        });

        finalized.sort((a, b) => (b.lastActivityMs ?? 0) - (a.lastActivityMs ?? 0));
        return finalized;
      });

      if (upgradedThreadMap.size > 0) {
        const currentActive = activeInboxThreadIdRef.current;
        if (currentActive && upgradedThreadMap.has(currentActive)) {
          const nextId = upgradedThreadMap.get(currentActive)!;
          setActiveInboxThreadId(nextId);
          setPendingInboxThread({ threadId: nextId, seq: Date.now() });
        }
      }
    },
    []
  );

  const resolvePublicUserAccount = useCallback(
    async (params: {
      uid?: string;
      handle?: string;
    }): Promise<SearchUserSelectionMeta | null> => {
      const uidParam = isLikelyFirebaseUid(params.uid) ? params.uid!.trim() : '';
      const cleanHandle = params.handle
        ? params.handle.startsWith('@')
          ? params.handle.trim()
          : `@${params.handle.trim()}`
        : '';
      if (!uidParam && !cleanHandle) return null;

      try {
        const qs = new URLSearchParams();
        if (uidParam) qs.set('uid', uidParam);
        if (cleanHandle) qs.set('handle', cleanHandle);
        const srv = await fetch(`/api/users/resolve?${qs.toString()}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        const u = (srv as {
          user?: {
            uid?: string;
            handle?: string;
            name?: string;
            avatarUrl?: string;
            verified?: boolean;
            isOfficialAccount?: boolean;
          } | null;
        } | null)?.user;
        if (u?.uid && isLikelyFirebaseUid(u.uid)) {
          return {
            uid: u.uid,
            handle: u.handle || cleanHandle,
            name: u.name || cleanHandle.replace(/^@/, ''),
            avatarUrl: u.avatarUrl,
            verified: Boolean(u.verified || u.isOfficialAccount),
            isOfficialAccount: Boolean(
              u.isOfficialAccount || isOfficialVybeAccount({ uid: u.uid })
            ),
          };
        }
      } catch {
        // Fall through to Firestore user lookup
      }

      try {
        const fsUser = await resolveUserInFirestore({
          uid: uidParam || undefined,
          handle: cleanHandle || undefined,
        });
        if (fsUser && isLikelyFirebaseUid(fsUser.uid)) {
          return {
            uid: fsUser.uid,
            handle: fsUser.handle,
            name: fsUser.name,
            verified: Boolean(fsUser.verified || fsUser.isOfficialAccount),
            isOfficialAccount: Boolean(fsUser.isOfficialAccount),
          };
        }
      } catch {
        // ignore offline Firestore error
      }
      return null;
    },
    []
  );

  const enrichMissingThreadProfiles = useCallback(
    async (records: Array<{ peerUid?: string; handle?: string }>) => {
      for (const item of records) {
        const key = item.peerUid || normalizeHandleValue(item.handle);
        if (!key || unresolvedPeerKeysRef.current.has(key)) continue;
        unresolvedPeerKeysRef.current.add(key);

        try {
          let resolved = await resolvePublicUserAccount({
            uid: item.peerUid,
            handle: item.handle,
          });
          if (!resolved && isLikelyFirebaseUid(item.peerUid)) {
            const fsProfile = await resolveUserInFirestore({ uid: item.peerUid });
            if (fsProfile) {
              resolved = {
                uid: fsProfile.uid,
                handle: fsProfile.handle,
                name: fsProfile.name,
                verified: fsProfile.verified,
                isOfficialAccount: fsProfile.isOfficialAccount,
              };
            }
          }
          if (!resolved) continue;
          const targetNormHandle = normalizeHandleValue(resolved.handle);
          setThreads((prev) =>
            prev.map((t) => {
              if (t.isGroup) return t;
              const matchesUid = isLikelyFirebaseUid(resolved!.uid) && t.peerUid === resolved!.uid;
              const matchesHandle =
                targetNormHandle && normalizeHandleValue(t.handle) === targetNormHandle;
              if (!matchesUid && !matchesHandle) return t;
              const isOff = Boolean(
                resolved!.isOfficialAccount || isOfficialVybeAccount({ uid: resolved!.uid })
              );
              return {
                ...t,
                peerUid: resolved!.uid || t.peerUid,
                handle: resolved!.handle || t.handle,
                name: resolved!.name || t.name,
                initials: getInitials(resolved!.name || resolved!.handle || 'VC'),
                avatarUrl: resolved!.avatarUrl || t.avatarUrl,
                verified: Boolean(resolved!.verified || isOff || t.verified),
                isOfficialAccount: Boolean(isOff || t.isOfficialAccount),
              };
            })
          );
        } catch {
          // ignore offline profile enrichment
        }
      }
    },
    [resolvePublicUserAccount]
  );

  const acknowledgeIncomingMessages = useCallback(
    async (authUser: FirebaseUser, incoming: IncomingSyncDirectMessage[]) => {
      const myUid = authUser.uid;
      const toReadByThread = new Map<string, string[]>();
      const toDeliverIds: string[] = [];

      for (const m of incoming) {
        if (!m.id || m.senderUid === myUid) continue;
        const isGroup = isGroupConversationId(m.conversationId || m.threadId);
        const peerUid = isLikelyFirebaseUid(m.senderUid) ? m.senderUid : undefined;
        const canonicalId =
          !isGroup && peerUid
            ? buildDirectConversationId(myUid, peerUid)
            : m.conversationId || m.threadId;

        const isActiveOpen =
          activeSectionRef.current === 'inbox' &&
          activeInboxThreadIdRef.current === canonicalId;

        if (isActiveOpen && m.deliveryStatus !== 'read' && !m.readStatus) {
          const arr = toReadByThread.get(canonicalId) ?? [];
          arr.push(m.id);
          toReadByThread.set(canonicalId, arr);
        } else if (m.deliveryStatus === 'sent' && !m.readStatus) {
          toDeliverIds.push(m.id);
        }
      }

      if (toDeliverIds.length === 0 && toReadByThread.size === 0) return;

      const token = await authUser.getIdToken().catch(() => null);
      if (toDeliverIds.length > 0) {
        if (token) {
          void fetch('/api/social/messages/ack-delivered', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ messageIds: toDeliverIds }),
          }).catch(() => {});
        }
        if (authUser.emailVerified) {
          void acknowledgeFirestoreMessagesDelivered(myUid, toDeliverIds);
        }
      }

      for (const [threadId, messageIds] of toReadByThread.entries()) {
        if (token) {
          void fetch('/api/social/messages/mark-read', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ threadId, messageIds }),
          }).catch(() => {});
        }
        if (authUser.emailVerified) {
          void markFirestoreConversationRead(myUid, messageIds);
        }
      }
    },
    []
  );

  const syncMessagesFromServer = useCallback(
    async (authUser: FirebaseUser) => {
      try {
        const token = await authUser.getIdToken();
        const msgRes = await fetch('/api/social/messages', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!msgRes.ok) return;
        const mData = (await msgRes.json()) as {
          messages?: Array<{
            id: string;
            threadId: string;
            conversationId?: string;
            senderUid: string;
            senderHandle: string;
            recipientUid?: string;
            recipientHandle: string;
            text: string;
            messageType?: DirectMessageItem['messageType'];
            deliveryStatus?: DirectMessageDeliveryStatus;
            readStatus?: boolean;
            deliveredAt?: string;
            readAt?: string;
            mediaUrl?: string;
            mimeType?: string;
            fileName?: string;
            fileSize?: number;
            durationSec?: number;
            clientRequestId?: string;
            e2eeVersion?: string;
            e2eeSenderPubJwk?: string;
            e2eeIv?: string;
            e2eeMac?: string;
            createdAt: string;
          }>;
        };
        if (!Array.isArray(mData.messages) || mData.messages.length === 0) return;

        const ordered = [...mData.messages].reverse();
        const resolvedTexts = new Map<
          string,
          { text: string; encrypted: boolean; failed?: boolean }
        >();
        await Promise.all(
          ordered.map(async (m) => {
            const isEnc = Boolean(m.e2eeVersion && m.text.startsWith('vybe:e2ee:'));
            if (!isEnc) return;
            const isMe = m.senderUid === authUser.uid;
            const peerHandle = isMe ? m.recipientHandle : m.senderHandle;
            const peerUid = isMe ? m.recipientUid : m.senderUid;
            const peerBundle = isMe
              ? await fetchPeerE2eeKey(
                  peerHandle,
                  async () => authUser.getIdToken(),
                  false,
                  peerUid
                )
              : null;
            const dec = await decryptDmTextWithKey({
              myUid: authUser.uid,
              cipherText: m.text,
              isMe,
              e2eeSenderPubJwk: m.e2eeSenderPubJwk,
              e2eeIv: m.e2eeIv,
              peerPublicKeyJwk: peerBundle?.publicKeyJwk,
            });
            resolvedTexts.set(m.id, {
              text: dec.text,
              encrypted: true,
              failed: dec.failed,
            });
          })
        );

        const normalizedRecords: IncomingSyncDirectMessage[] = ordered.map((m) => {
          const decInfo = resolvedTexts.get(m.id);
          return {
            id: m.id,
            threadId: m.threadId,
            conversationId: m.conversationId || m.threadId,
            senderUid: m.senderUid,
            senderHandle: m.senderHandle,
            recipientUid: m.recipientUid,
            recipientHandle: m.recipientHandle,
            text: decInfo ? decInfo.text : m.text,
            messageType: m.messageType,
            deliveryStatus: m.deliveryStatus,
            readStatus: m.readStatus,
            deliveredAt: m.deliveredAt,
            readAt: m.readAt,
            mediaUrl: m.mediaUrl,
            mimeType: m.mimeType,
            fileName: m.fileName,
            fileSize: m.fileSize,
            durationSec: m.durationSec,
            clientRequestId: m.clientRequestId,
            e2eeEncrypted: Boolean(decInfo?.encrypted || m.e2eeVersion),
            e2eeVersion: m.e2eeVersion,
            e2eeSenderPubJwk: m.e2eeSenderPubJwk,
            e2eeIv: m.e2eeIv,
            e2eeMac: m.e2eeMac,
            e2eeDecryptFailed: decInfo?.failed,
            createdAt: m.createdAt,
            createdAtMs: Date.parse(m.createdAt) || Date.now(),
          };
        });

        mergeDirectMessagesIntoThreads(
          normalizedRecords,
          authUser.uid,
          userHandleRef.current
        );
        void enrichMissingThreadProfiles(
          normalizedRecords.map((m) => ({
            peerUid: m.senderUid === authUser.uid ? m.recipientUid : m.senderUid,
            handle: m.senderUid === authUser.uid ? m.recipientHandle : m.senderHandle,
          }))
        );
        void acknowledgeIncomingMessages(authUser, normalizedRecords);
      } catch {
        // Server sync optional offline
      }
    },
    [
      acknowledgeIncomingMessages,
      enrichMissingThreadProfiles,
      mergeDirectMessagesIntoThreads,
    ]
  );

  const openOrCreateDirectThread = useCallback(
    async (target: {
      uid?: string;
      handle: string;
      name?: string;
      avatarUrl?: string;
      verified?: boolean;
      isOfficialAccount?: boolean;
    }) => {
      const cleanHandle = target.handle.startsWith('@')
        ? target.handle.trim()
        : `@${target.handle.trim()}`;
      const normHandle = normalizeHandleValue(cleanHandle);
      const myUid = auth.currentUser?.uid || '';

      let peerUid = isLikelyFirebaseUid(target.uid) ? target.uid!.trim() : undefined;
      let resolvedName = target.name || cleanHandle.replace(/^@/, '');
      let resolvedAvatar = target.avatarUrl;
      let resolvedVerified = Boolean(target.verified || target.isOfficialAccount);
      let resolvedOfficial = Boolean(
        target.isOfficialAccount || (peerUid && isOfficialVybeAccount({ uid: peerUid }))
      );

      if (!peerUid) {
        const existingThread = threadsRef.current.find(
          (t) => !t.isGroup && normalizeHandleValue(t.handle) === normHandle
        );
        if (existingThread?.peerUid && isLikelyFirebaseUid(existingThread.peerUid)) {
          peerUid = existingThread.peerUid;
        }
      }

      if (!peerUid) {
        const resolved = await resolvePublicUserAccount({
          uid: target.uid,
          handle: cleanHandle,
        });
        if (resolved?.uid && isLikelyFirebaseUid(resolved.uid)) {
          peerUid = resolved.uid;
          resolvedName = resolved.name || resolvedName;
          resolvedAvatar = resolved.avatarUrl || resolvedAvatar;
          resolvedVerified = Boolean(resolved.verified || resolvedVerified);
          resolvedOfficial = Boolean(resolved.isOfficialAccount || resolvedOfficial);
        }
      }

      const seedMatch = SEED_CREATOR_DIRECTORY.find(
        (c) => normalizeHandleValue(c.handle) === normHandle
      );
      if (seedMatch) {
        resolvedName = target.name || seedMatch.name || resolvedName;
        resolvedAvatar = resolvedAvatar || seedMatch.avatarUrl;
        resolvedVerified = Boolean(resolvedVerified || seedMatch.verified);
        resolvedOfficial = Boolean(
          resolvedOfficial ||
            seedMatch.isOfficialAccount ||
            isOfficialVybeAccount({ uid: peerUid })
        );
      }

      const canonicalId =
        isLikelyFirebaseUid(myUid) && isLikelyFirebaseUid(peerUid)
          ? buildDirectConversationId(myUid, peerUid!)
          : `dm-${cleanHandle.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}`;

      setThreads((prev) => {
        const existing = prev.find(
          (t) =>
            !t.isGroup &&
            (t.id === canonicalId ||
              (peerUid && t.peerUid === peerUid) ||
              normalizeHandleValue(t.handle) === normHandle)
        );
        if (existing) {
          return prev.map((t) =>
            t === existing
              ? {
                  ...t,
                  id: isLikelyFirebaseUid(myUid) && isLikelyFirebaseUid(peerUid) ? canonicalId : t.id,
                  peerUid: peerUid || t.peerUid,
                  name: resolvedName || t.name,
                  avatarUrl: resolvedAvatar || t.avatarUrl,
                  verified: Boolean(t.verified || resolvedVerified),
                  isOfficialAccount: Boolean(t.isOfficialAccount || resolvedOfficial),
                }
              : t
          );
        }
        return [
          {
            id: canonicalId,
            peerUid,
            handle: cleanHandle,
            name: resolvedName || cleanHandle.replace(/^@/, ''),
            initials: getInitials(resolvedName || cleanHandle.replace(/^@/, '') || 'VC'),
            avatarUrl: resolvedAvatar,
            verified: resolvedVerified,
            isOfficialAccount: resolvedOfficial,
            needsWave: true,
            preview: `Say hi to ${cleanHandle}`,
            time: 'Just now',
            unread: false,
            lastActivityMs: Date.now(),
            messages: [],
          },
          ...prev,
        ];
      });

      handleOpenChatInbox(canonicalId);
    },
    [handleOpenChatInbox, resolvePublicUserAccount]
  );

  const getAuthToken = useCallback(async (): Promise<string | null> => {
    if (!fbUser) return null;
    try {
      return await fbUser.getIdToken();
    } catch {
      return null;
    }
  }, [fbUser]);

  const refreshPremiumStatus = useCallback(
    async (authUser: FirebaseUser | null = fbUser) => {
      if (!authUser) {
        setPremiumState(null);
        return;
      }
      setPremiumLoading(true);
      try {
        const token = await authUser.getIdToken();
        const res = await fetch('/api/premium/status', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          subscription?: UserSubscriptionState;
        };
        if (data.subscription) {
          setPremiumState(data.subscription);
          const nextTier: UserProfile['subscriptionTier'] =
            data.subscription.entitlements.isActive && data.subscription.planId
              ? data.subscription.planId
              : 'free';
          setUser((prev) => ({
            ...prev,
            subscriptionTier: nextTier,
          }));
        }
      } catch {
        // Keep cached premium state offline
      } finally {
        setPremiumLoading(false);
      }
    },
    [fbUser]
  );

  const refreshPendingFriendRequests = useCallback(
    async (authUser: FirebaseUser | null = fbUser, preferredHandle?: string) => {
      if (!authUser) {
        setPendingFriendRequestsCount(0);
        return;
      }
      try {
        const token = await authUser.getIdToken();
        const targetHandle = preferredHandle || userHandleRef.current;
        const res = await fetch(
          `/api/friends/overview?handle=${encodeURIComponent(targetHandle)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!res.ok) return;
        const data = (await res.json()) as { incomingRequests?: unknown[] };
        setPendingFriendRequestsCount(
          Array.isArray(data.incomingRequests) ? data.incomingRequests.length : 0
        );
      } catch {
        // Keep current pending friend request count offline
      }
    },
    [fbUser]
  );

  const refreshMonetizationOverview = useCallback(async (authUser: FirebaseUser | null = fbUser) => {
    try {
      const headers: Record<string, string> = {};
      if (authUser) {
        const token = await authUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch('/api/monetization/overview', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as MonetizationOverview;
      setMonetizationOverview(data);
      if (Array.isArray(data.promotedPosts) && data.promotedPosts.length > 0) {
        const promoSet = new Set(data.promotedPosts.map((p) => p.postId));
        setPosts((prev) =>
          prev.map((p) => (promoSet.has(p.id) ? { ...p, isPromoted: true } : p))
        );
      }
    } catch {
      // Keep cached monetization overview offline
    }
  }, [fbUser]);

  const applyAuthoritativeServerWallet = useCallback(
    (uid: string | null | undefined, nextWallet: WalletState, serverSeq?: number) => {
      if (!uid || auth.currentUser?.uid !== uid) return;
      const res = walletSyncRef.current.applyUpdate({
        uid,
        source: 'server',
        wallet: nextWallet,
        serverSeq,
      });
      if (res.accepted) {
        setWallet(res.wallet);
      }
    },
    []
  );

  const applyFirestoreWalletSnapshot = useCallback(
    (uid: string | null | undefined, nextWallet: WalletState) => {
      if (!uid || auth.currentUser?.uid !== uid) return;
      const res = walletSyncRef.current.applyUpdate({
        uid,
        source: 'firestore',
        wallet: nextWallet,
      });
      if (res.accepted) {
        setWallet(res.wallet);
      }
    },
    []
  );

  const refreshServerWallet = useCallback(
    async (authUser: FirebaseUser | null = fbUser, preferredHandle?: string) => {
      if (!authUser) return;
      const ticket = walletSyncRef.current.allocateServerSeq();
      try {
        const token = await authUser.getIdToken();
        const res = await fetch('/api/economy/wallet', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          wallet?: WalletState;
          accountStatus?: 'active' | 'suspended';
          vipDepositLimitUsd?: number;
          paymentTransactions?: ServerPaymentTransactionRecord[];
          walletTransactions?: ServerWalletTransactionRecord[];
          walletLedger?: WalletLedgerEntry[];
          vipLimitRequests?: VipLimitRequestRecord[];
          giftTransactions?: Array<{
            id: string;
            senderHandle: string;
            recipientHandle: string;
            giftId: string;
            giftName: string;
            emoji: string;
            quantity?: number;
            totalVc: number;
            grossKes: number;
            creatorShareKes: number;
            platformShareKes: number;
            fundingSource?: GiftFundingSource;
            contextType?: 'video' | 'live' | 'profile';
            createdAt: string;
          }>;
          payoutReceipts?: Array<{
            id: string;
            amountKes: number;
            feeKes?: number;
            netAmountKes?: number;
            channel: 'mpesa' | 'bank' | 'paypal';
            destination: string;
            channelDetails?: WithdrawalChannelDetails;
            status: string;
            reference: string;
            providerMode?: string;
            providerReference?: string;
            providerStatus?: string;
            fraudFlags?: string[];
            failureReason?: string;
            createdAt: string;
            updatedAt?: string;
          }>;
          earningsSummary?: EarningsSummary;
        };

        if (
          auth.currentUser?.uid !== authUser.uid ||
          walletSyncRef.current.getSnapshot().epoch !== ticket.epoch
        ) {
          return;
        }

        if (data.wallet) {
          applyAuthoritativeServerWallet(authUser.uid, data.wallet, ticket.seq);
        }
        if (data.accountStatus) {
          setUser((prev) => ({ ...prev, accountStatus: data.accountStatus }));
        }
        if (typeof data.vipDepositLimitUsd === 'number') {
          setVipDepositLimitUsd(data.vipDepositLimitUsd);
        }
        if (data.earningsSummary) {
          setEarningsSummary(data.earningsSummary);
        }
        const srvPayments = Array.isArray(data.paymentTransactions)
          ? data.paymentTransactions
          : [];
        const srvWalletTxs = Array.isArray(data.walletTransactions)
          ? data.walletTransactions
          : [];
        setPaymentTransactions(srvPayments);
        setWalletTransactions(srvWalletTxs);
        if (Array.isArray(data.walletLedger)) {
          setWalletLedger(data.walletLedger);
        }
        if (Array.isArray(data.vipLimitRequests)) {
          setVipLimitRequests(data.vipLimitRequests);
        }

        if (
          authUser.emailVerified &&
          authUser.email?.toLowerCase() === ADMIN_EMAIL
        ) {
          const demoGrants = srvWalletTxs.filter(
            (wt) =>
              wt.provider === 'admin_demo' &&
              wt.status === 'successful' &&
              (wt.coinAmount > 0 || wt.bonusCoinAmount > 0)
          );
          if (demoGrants.length > 0) {
            void syncAdminDemoCreditsToFirestore(
              authUser.uid,
              demoGrants
            ).catch(() => {});
          }
        }

        // Map authoritative DB wallet + payment rows into unified LedgerTransaction[]
        const seenRefs = new Set<string>();
        const mappedLedger: LedgerTransaction[] = [];
        for (const wt of srvWalletTxs) {
          const txType =
            wt.transactionType === 'refund'
              ? 'refund'
              : (wt.transactionType as LedgerTransaction['txType']);
          const usdAmount =
            wt.currency === 'USD'
              ? wt.amount
              : Math.round((wt.amount / Math.max(1, economyConfig.kesPerUsd)) * 100) / 100;
          const kesAmount =
            wt.currency === 'KES'
              ? wt.amount
              : Math.round(wt.amount * Math.max(1, economyConfig.kesPerUsd));
          seenRefs.add(wt.reference);
          mappedLedger.push({
            id: wt.id,
            txType,
            amountVc: wt.coinAmount,
            bonusVc: wt.bonusCoinAmount,
            amountKes: kesAmount,
            usdAmount,
            reference: wt.reference,
            provider: wt.provider,
            status: wt.status,
            createdAt: wt.createdAt,
            description: wt.description,
          });
        }
        for (const pt of srvPayments) {
          if (seenRefs.has(pt.reference)) continue;
          seenRefs.add(pt.reference);
          mappedLedger.push({
            id: pt.id,
            txType: pt.kind === 'subscription' ? 'subscription' : 'coin_purchase',
            amountVc: pt.baseCoins,
            bonusVc: pt.bonusCoins,
            amountKes: pt.amountKes,
            usdAmount: pt.usdAmount,
            reference: pt.reference,
            provider: pt.provider,
            status: pt.paymentStatus,
            createdAt: pt.createdAt,
            description:
              pt.kind === 'subscription'
                ? `VIP Subscription (${pt.packageId || 'VIP'})`
                : `Coin Purchase (${pt.coinsPurchased.toLocaleString()} VC)`,
          });
        }
        if (mappedLedger.length > 0) {
          setTransactions((prev) => {
            const extraLocal = prev.filter((item) => !seenRefs.has(item.reference));
            return [...mappedLedger, ...extraLocal];
          });
        }

        if (Array.isArray(data.payoutReceipts) && data.payoutReceipts.length > 0) {
          const mappedPayouts: WithdrawalRecord[] = data.payoutReceipts.map((p) => ({
            id: p.id,
            amountKes: p.amountKes,
            feeKes: p.feeKes,
            netAmountKes: p.netAmountKes,
            amountUsd:
              Math.round((p.amountKes / Math.max(1, economyConfig.kesPerUsd)) * 100) / 100,
            channel: p.channel,
            destination: p.destination,
            channelDetails: p.channelDetails,
            status: normalizeWithdrawalStatus(p.status),
            reference: p.reference,
            providerMode: p.providerMode,
            providerReference: p.providerReference,
            providerStatus: p.providerStatus,
            fraudFlags: p.fraudFlags,
            failureReason: p.failureReason,
            createdAt: p.createdAt,
            updatedAt: p.updatedAt,
          }));
          setWithdrawals(mappedPayouts);
        }

        if (Array.isArray(data.giftTransactions)) {
          const handleNorm = (preferredHandle || userHandleRef.current || '').toLowerCase();
          const received = data.giftTransactions
            .filter((g) => !handleNorm || g.recipientHandle.toLowerCase() === handleNorm)
            .map((g) => ({
              id: g.id,
              senderHandle: g.senderHandle,
              recipientHandle: g.recipientHandle,
              giftId: g.giftId,
              giftName: g.giftName,
              emoji: g.emoji,
              quantity: g.quantity,
              costVc: g.totalVc,
              grossKes: g.grossKes,
              creatorShareKes: g.creatorShareKes,
              platformShareKes: g.platformShareKes,
              fundingSource: g.fundingSource,
              contextType: g.contextType || 'video',
              createdAt: g.createdAt,
            }));
          if (received.length > 0) {
            setReceivedGifts(received);
          }
        }
      } catch {
        // Offline / server temporarily unavailable
      }
    },
    [fbUser, economyConfig.kesPerUsd, applyAuthoritativeServerWallet]
  );

  const refreshCreatorGiftDashboard = useCallback(
    async (authUser: FirebaseUser | null = fbUser) => {
      if (!authUser) {
        setCreatorGiftDashboard(null);
        return;
      }
      try {
        const token = await authUser.getIdToken();
        const res = await fetch('/api/creator/gift-dashboard', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as CreatorGiftDashboardData;
        setCreatorGiftDashboard(data);
      } catch {
        // Keep cached creator gift stats offline
      }
    },
    [fbUser]
  );

  const refreshEarningsDashboard = useCallback(
    async (authUser: FirebaseUser | null = fbUser) => {
      if (!authUser) {
        setEarningsDashboard(null);
        return;
      }
      const ticket = walletSyncRef.current.allocateServerSeq();
      try {
        const token = await authUser.getIdToken();
        const res = await fetch('/api/earnings/dashboard', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { dashboard?: CreatorEarningsDashboardData };
        if (
          auth.currentUser?.uid !== authUser.uid ||
          walletSyncRef.current.getSnapshot().epoch !== ticket.epoch
        ) {
          return;
        }
        if (data.dashboard) {
          setEarningsDashboard(data.dashboard);
          if (data.dashboard.wallet) {
            applyAuthoritativeServerWallet(authUser.uid, data.dashboard.wallet, ticket.seq);
          }
          if (Array.isArray(data.dashboard.withdrawals)) {
            setWithdrawals(
              data.dashboard.withdrawals.map((w) => ({
                ...w,
                status: normalizeWithdrawalStatus(w.status),
              }))
            );
          }
        }
      } catch {
        // Keep cached earnings dashboard offline
      }
    },
    [fbUser, applyAuthoritativeServerWallet]
  );

  const handleUploadPhoneMusic = useCallback(
    (
      file: File,
      onResolved?: (sound: SelectedStudioSound) => void,
      attachToActiveFeedPost = false
    ): string => {
      const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      const trackLabel = `${baseName || 'Uploaded Track'} — Phone Upload`;
      const objectUrl = URL.createObjectURL(file);
      uploadedObjectUrlsRef.current.push(objectUrl);

      setCustomSounds((prev) => [trackLabel, ...prev.filter((s) => s !== trackLabel)]);
      if (attachToActiveFeedPost) {
        setActivePhoneAudioUrl(objectUrl);
        setSoundEnabled(true);
        setPosts((prev) =>
          prev.map((p) =>
            p.id === activePostId
              ? { ...p, sound: trackLabel, soundUrl: objectUrl }
              : p
          )
        );
      }

      onResolved?.({
        title: baseName || file.name || 'Uploaded Track',
        label: trackLabel,
        artist: 'Phone Upload',
        audioUrl: objectUrl,
      });

      if (!fbUser) {
        showToast(`Playing "${baseName || file.name}" locally. Sign in to save to platform library!`, '🎵');
        return trackLabel;
      }

      showToast(`Saving "${baseName || file.name}" to Vybe Sound Library...`, '🎵');
      void (async () => {
        try {
          const token = await fbUser.getIdToken();
          const safeFileName = file.name.replace(/[^\x20-\x7E]/g, '_') || 'upload.mp3';
          const res = await fetch('/api/sounds/upload', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': file.type || 'audio/mpeg',
              'X-File-Name': safeFileName,
            },
            body: file,
          });
          if (!res.ok) {
            const errJson = (await res.json().catch(() => ({}))) as { error?: string };
            showToast(errJson.error || 'Could not persist uploaded track to server.', '⚠️');
            return;
          }
          const data = (await res.json()) as { sound?: StoredPlatformSound };
          if (data.sound) {
            const savedSound = data.sound;
            setStoredSounds((prev) => [
              savedSound,
              ...prev.filter((s) => s.id !== savedSound.id && s.label !== savedSound.label),
            ]);
            setCustomSounds((prev) => [
              savedSound.label,
              ...prev.filter((s) => s !== savedSound.label && s !== trackLabel),
            ]);
            onResolved?.({
              id: savedSound.id,
              title: savedSound.title,
              label: savedSound.label,
              artist: savedSound.artist || savedSound.uploaderHandle,
              audioUrl: savedSound.audioUrl,
              durationSec: savedSound.durationSec,
            });
            if (attachToActiveFeedPost) {
              setActivePhoneAudioUrl(savedSound.audioUrl);
              setPosts((prev) =>
                prev.map((p) =>
                  p.id === activePostId
                    ? {
                        ...p,
                        sound: savedSound.label,
                        soundId: savedSound.id,
                        soundUrl: savedSound.audioUrl,
                      }
                    : p
                )
              );
            }
            showToast(`"${savedSound.title}" stored in Vybe Music Library`, '✅');
          }
        } catch {
          showToast(`Playing "${baseName || file.name}" locally (server offline).`, '🎵');
        }
      })();

      return trackLabel;
    },
    [activePostId, fbUser, showToast]
  );

  const handleUploadProfileAvatar = useCallback(
    async (file: File): Promise<void> => {
      const isImage =
        file.type.startsWith('image/') ||
        /\.(png|jpe?g|webp|gif|heic|heif)$/i.test(file.name);
      if (!isImage) {
        showToast('Please select a valid image from your gallery.', '⚠️');
        return;
      }

      try {
        const dataUrl = await encodeAvatarFileToDataUrl(file);
        const targetUid = fbUser?.uid || user.uid || 'guest-preview';
        saveProfileAvatar(targetUid, dataUrl);
        setUser((prev) => ({ ...prev, avatarUrl: dataUrl }));
        setPosts((prev) =>
          prev.map((p) =>
            p.isMine || p.authorUid === targetUid
              ? { ...p, authorAvatarUrl: dataUrl }
              : p
          )
        );
        showToast('Profile photo updated!', '📸');

        if (fbUser) {
          try {
            const token = await fbUser.getIdToken();
            const safeFileName = file.name.replace(/[^\x20-\x7E]/g, '_') || 'avatar.jpg';
            const res = await fetch('/api/media/upload', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': file.type || 'image/jpeg',
                'X-File-Name': safeFileName,
              },
              body: file,
            });
            let resolvedUrl = dataUrl;
            if (res.ok) {
              const data = (await res.json()) as { url?: string };
              if (data.url) {
                resolvedUrl = data.url;
                saveProfileAvatar(targetUid, data.url);
                setUser((prev) => ({ ...prev, avatarUrl: data.url }));
                setPosts((prev) =>
                  prev.map((p) =>
                    p.isMine || p.authorUid === targetUid
                      ? { ...p, authorAvatarUrl: data.url }
                      : p
                  )
                );
              }
            }
            void fetch('/api/economy/profile-sync', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                handle: user.handle,
                displayName: user.name,
                avatarUrl: resolvedUrl,
              }),
            }).catch(() => {
              // ignore non-fatal avatar sync error
            });
          } catch {
            // Keep local data URL avatar when server upload is unavailable
          }
        }
      } catch {
        showToast('Unable to load that photo. Please try another image.', '⚠️');
      }
    },
    [fbUser, showToast, user.handle, user.name, user.uid]
  );

  // 1. Check server health, load catalog/economy config & recommendation ranking
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then(
        (data: {
          paystackConfigured?: boolean;
          paypalConfigured?: boolean;
          googlePlayBillingComingSoon?: boolean;
        }) => {
          setPaystackConfigured(Boolean(data.paystackConfigured));
          setPaypalConfigured(Boolean(data.paypalConfigured));
          setGooglePlayComingSoon(data.googlePlayBillingComingSoon !== false);
        }
      )
      .catch(() => {
        setPaystackConfigured(false);
        setPaypalConfigured(false);
        setGooglePlayComingSoon(true);
      });

    fetch('/api/premium/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { planConfig?: PremiumPlanConfig } | null) => {
        if (data?.planConfig) {
          setPremiumPlanConfig(data.planConfig);
        }
      })
      .catch(() => {
        // Keep official default VYBE+ plan config
      });

    fetch('/api/catalog/economy')
      .then((r) => r.json())
      .then(
        (data: {
          coinPackages?: CoinPackage[];
          giftCategories?: GiftCategoryConfig[];
          gifts?: GiftTier[];
        }) => {
          if (Array.isArray(data.coinPackages) && data.coinPackages.length > 0) {
            setCoinPackages(data.coinPackages);
          }
          if (Array.isArray(data.giftCategories) && data.giftCategories.length > 0) {
            setGiftCategories(data.giftCategories);
          }
          if (Array.isArray(data.gifts) && data.gifts.length > 0) {
            const overrideMap = new Map(data.gifts.map((g) => [g.id, g]));
            const baseIds = new Set(INITIAL_GIFT_CATALOGUE.map((g) => g.id));
            const merged = INITIAL_GIFT_CATALOGUE.map((g) => overrideMap.get(g.id) ?? g);
            for (const custom of data.gifts) {
              if (!baseIds.has(custom.id)) merged.unshift(custom);
            }
            setGiftCatalog(merged);
          }
        }
      )
      .catch(() => {
        // Keep official default coin packages & gift universe
      });

    fetch('/api/sounds')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { sounds?: StoredPlatformSound[] } | null) => {
        if (data && Array.isArray(data.sounds)) {
          setStoredSounds(data.sounds);
          const labels = data.sounds.map((s) => s.label).filter(Boolean);
          if (labels.length > 0) {
            setCustomSounds((prev) => Array.from(new Set([...labels, ...prev])));
          }
        }
      })
      .catch(() => {
        // Keep default sounds offline
      });

    void refreshMonetizationOverview(null);

    loadGiftCatalogAndEconomyConfig()
      .then(({ economyConfig: remoteCfg, giftOverrides }) => {
        if (remoteCfg) {
          setEconomyConfig({
            ...DEFAULT_ECONOMY_CONFIG,
            ...remoteCfg,
            minGiftVc: Math.max(100, Math.min(50000, remoteCfg.minGiftVc ?? 100)),
            maxGiftUsd: Math.min(500, Math.max(100, remoteCfg.maxGiftUsd ?? 500)),
            highValueConfirmVc: Math.max(100, remoteCfg.highValueConfirmVc ?? 100),
          });
        }
        if (giftOverrides.length > 0) {
          const validOverrides = giftOverrides.filter(
            (g) => g.costVc >= 100 && g.costVc <= 50000 && GIFT_CATEGORIES.includes(g.category)
          );
          if (validOverrides.length > 0) {
            const overrideMap = new Map(
              validOverrides.map((g) => [g.id, { ...g, rarity: normalizeGiftRarity(g.rarity) }])
            );
            const baseIds = new Set(INITIAL_GIFT_CATALOGUE.map((g) => g.id));
            const merged = INITIAL_GIFT_CATALOGUE.map((g) => overrideMap.get(g.id) ?? g);
            for (const custom of validOverrides) {
              if (!baseIds.has(custom.id)) merged.unshift({ ...custom, rarity: normalizeGiftRarity(custom.rarity) });
            }
            setGiftCatalog(merged);
          }
        }
      })
      .catch(() => {
        // Keep default master catalogue & config
      });
  }, []);

  const feedHydrationSeqRef = useRef(0);

  const hydrateServerFeed = useCallback(
    async (
      activeUser: { uid: string; getIdToken: () => Promise<string> } | null,
      options?: { rankWithRecs?: boolean; resetPrivateState?: boolean }
    ) => {
      const seq = ++feedHydrationSeqRef.current;
      const activeUid = activeUser?.uid ?? null;
      const rankWithRecs = options?.rankWithRecs ?? false;
      const seedIds = new Set(INITIAL_POSTS.map((p) => p.id));

      if (options?.resetPrivateState) {
        setPosts((prev) =>
          prev
            .filter((p) => !p.isPrivate && !p.mediaUrl?.startsWith('blob:'))
            .map((p) => ({
              ...p,
              isMine: Boolean(activeUid && p.authorUid === activeUid),
            }))
        );
      }

      let currentPool: VybePost[] = [...INITIAL_POSTS];
      try {
        void fetch('/api/verification/official')
          .then((r) => (r.ok ? r.json() : null))
          .then((reg: { officialUid?: string } | null) => {
            if (reg?.officialUid) setRuntimeOfficialVybeUid(reg.officialUid);
          })
          .catch(() => {});

        const headers: Record<string, string> = {};
        if (activeUser) {
          try {
            const token = await activeUser.getIdToken();
            if (token) headers.Authorization = `Bearer ${token}`;
          } catch {
            // Fall back to public feed query if token temporarily unavailable
          }
        }

        const postsRes = await fetch('/api/social/posts', {
          headers,
          cache: 'no-store',
        });
        if (seq !== feedHydrationSeqRef.current) return;

        if (postsRes.ok) {
          const data = (await postsRes.json()) as {
            posts?: Array<{
              id: string;
              authorUid: string;
              authorHandle: string;
              authorName?: string;
              authorAvatarUrl?: string;
              authorVerified?: boolean;
              authorIsOfficial?: boolean;
              caption: string;
              sound?: string;
              soundId?: string;
              soundStartSec?: number;
              soundEndSec?: number;
              videoVolume?: number;
              musicVolume?: number;
              visualTag?: string;
              themeIndex?: number;
              mediaUrl?: string;
              posterUrl?: string;
              mediaType?: 'image' | 'video';
              mediaId?: string;
              storagePath?: string;
              originalStoragePath?: string;
              mimeType?: string;
              videoCodec?: string;
              audioCodec?: string;
              durationSec?: number;
              fileSizeBytes?: number;
              videoStatus?: 'processing' | 'ready' | 'failed';
              isPrivate?: boolean;
              category: string;
              hashtags: string[];
              likes: number;
              views: number;
              reposts?: number;
              comments: Array<{
                id: string;
                userHandle: string;
                text: string;
                createdAt: string;
              }>;
              createdAt: string;
            }>;
          };

          const serverRows = Array.isArray(data?.posts) ? data.posts : [];
          const hydrated: VybePost[] = serverRows
            .filter((sp) => !sp.mediaUrl?.startsWith('blob:'))
            .filter((sp) => !sp.isPrivate || Boolean(activeUid && sp.authorUid === activeUid))
            .map((sp) => {
              const seedCreator = SEED_CREATOR_DIRECTORY.find(
                (c) =>
                  c.uid === sp.authorUid ||
                  c.handle.toLowerCase() === (sp.authorHandle || '').toLowerCase()
              );
              const handleLower = (sp.authorHandle || '').trim().toLowerCase();
              const isSeedSameUid = Boolean(seedCreator && seedCreator.uid === sp.authorUid);
              return {
                id: sp.id,
                authorUid: sp.authorUid,
                authorName: sp.authorName || seedCreator?.name || 'Vybe Creator',
                handle: sp.authorHandle,
                avatarInitials: getInitials(sp.authorName || sp.authorHandle),
                authorAvatarUrl: sp.authorAvatarUrl || seedCreator?.avatarUrl,
                verified: Boolean(
                  sp.authorVerified ||
                    sp.authorIsOfficial ||
                    isOfficialVybeAccount({ uid: sp.authorUid }) ||
                    (isSeedSameUid && seedCreator?.verified)
                ),
                followed: followsHydratedRef.current
                  ? followedHandlesRef.current.has(handleLower)
                  : false,
                isMine: Boolean(activeUid && sp.authorUid === activeUid),
                caption: sp.caption,
                sound: sp.sound || 'Original Sound · Vybe Studio',
                soundId: sp.soundId,
                soundStartSec:
                  typeof sp.soundStartSec === 'number' ? sp.soundStartSec : undefined,
                soundEndSec:
                  typeof sp.soundEndSec === 'number' ? sp.soundEndSec : undefined,
                videoVolume:
                  typeof sp.videoVolume === 'number' ? sp.videoVolume : undefined,
                musicVolume:
                  typeof sp.musicVolume === 'number' ? sp.musicVolume : undefined,
                category: sp.category || 'Creators',
                hashtags:
                  Array.isArray(sp.hashtags) && sp.hashtags.length > 0
                    ? sp.hashtags
                    : ['#VybeConnect'],
                mediaUrl: sp.mediaUrl,
                posterUrl: sp.posterUrl,
                mediaType: sp.mediaType,
                mediaId: sp.mediaId,
                storagePath: sp.storagePath,
                originalStoragePath: sp.originalStoragePath,
                mimeType: sp.mimeType,
                videoCodec: sp.videoCodec,
                audioCodec: sp.audioCodec,
                durationSec: sp.durationSec,
                fileSizeBytes: sp.fileSizeBytes,
                videoStatus: sp.videoStatus ?? 'ready',
                isPrivate: Boolean(sp.isPrivate),
                visualTag: sp.visualTag || `${sp.category || 'Creators'} · Community`,
                themeIndex: typeof sp.themeIndex === 'number' ? sp.themeIndex : 0,
                likes: sp.likes ?? 0,
                liked: false,
                saved: false,
                saves: 0,
                shares: 0,
                reposts: sp.reposts ?? 0,
                views: sp.views ?? 0,
                watchTimeScore: 90,
                watchTimeMinutes: 1,
                publishedAt: sp.createdAt,
                status: 'published',
                comments: Array.isArray(sp.comments)
                  ? sp.comments.map((c) => ({
                      id: c.id,
                      user: c.userHandle,
                      text: c.text,
                      time: 'Saved',
                    }))
                  : [],
              };
            });

          const uniqueServer = hydrated.filter((p) => !seedIds.has(p.id));
          const serverById = new Map(uniqueServer.map((p) => [p.id, p]));
          currentPool = [...uniqueServer, ...INITIAL_POSTS];

          setPosts((prev) => {
            const prevById = new Map(prev.map((p) => [p.id, p]));
            const mergedServer = uniqueServer.map((srv) => {
              const prior = prevById.get(srv.id);
              return prior
                ? {
                    ...srv,
                    liked: prior.liked,
                    saved: prior.saved,
                    reposted: prior.reposted,
                    likes: Math.max(srv.likes, prior.likes),
                  }
                : srv;
            });
            const preservedFirestoreOnly = prev
              .filter(
                (p) =>
                  !seedIds.has(p.id) &&
                  !serverById.has(p.id) &&
                  !p.isPrivate &&
                  !p.mediaUrl?.startsWith('blob:') &&
                  Boolean(p.mediaUrl?.startsWith('https://'))
              )
              .map((p) => ({
                ...p,
                isMine: Boolean(activeUid && p.authorUid === activeUid),
              }));
            const refreshedSeeds = INITIAL_POSTS.map((seed) => {
              const prior = prevById.get(seed.id);
              return prior
                ? { ...seed, liked: prior.liked, saved: prior.saved, likes: prior.likes, comments: prior.comments, isMine: false }
                : { ...seed, isMine: false };
            });
            return [...mergedServer, ...preservedFirestoreOnly, ...refreshedSeeds];
          });
        }
      } catch {
        // Keep available feed if server social posts endpoint is temporarily unreachable
      }

      if (!rankWithRecs || seq !== feedHydrationSeqRef.current) return;

      try {
        const recRes = await fetch('/api/recommendations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userInterests: INITIAL_USER.interests,
            followedHandles: Array.from(followedHandlesRef.current),
            videos: currentPool.map((p) => ({
              id: p.id,
              category: p.category,
              handle: p.handle,
              sound: p.sound,
              soundId: p.soundId,
              hashtags: p.hashtags,
              watchTimeScore: p.watchTimeScore,
              likes: p.likes,
              shares: p.shares,
              commentsCount: p.comments.length,
              saves: p.saves,
              reposts: p.reposts ?? 0,
              views: p.views ?? 0,
              publishedAt: p.publishedAt,
            })),
          }),
        });
        if (!recRes.ok || seq !== feedHydrationSeqRef.current) return;
        const data = (await recRes.json()) as { ranked?: { id: string }[] };
        if (!Array.isArray(data.ranked) || data.ranked.length === 0) return;
        const order = new Map<string, number>();
        data.ranked.forEach((item, idx) => order.set(item.id, idx));
        setPosts((prev) =>
          [...prev].sort((a, b) => {
            const aIsFreshUpload = !seedIds.has(a.id) && Boolean(a.mediaUrl);
            const bIsFreshUpload = !seedIds.has(b.id) && Boolean(b.mediaUrl);
            const aRank = order.get(a.id) ?? (aIsFreshUpload ? -1 : 999);
            const bRank = order.get(b.id) ?? (bIsFreshUpload ? -1 : 999);
            if (aRank !== bRank) return aRank - bRank;
            return (b.publishedAt || '').localeCompare(a.publishedAt || '');
          })
        );
      } catch {
        // Keep default chronological + seed feed order if recommendation service is unreachable
      }
    },
    []
  );

  useEffect(() => {
    void hydrateServerFeed(auth.currentUser, { rankWithRecs: true });
  }, [hydrateServerFeed]);

  // Ensure auth persistence is configured on startup so sessions survive page reloads & restarts
  useEffect(() => {
    void ensureAuthPersistence();
  }, []);

  // 2. Firebase Auth state & Firestore account hydration
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      const syncSeq = ++authSyncSeqRef.current;
      const nextUid = currentUser?.uid ?? null;
      if (prevAuthUidRef.current !== nextUid) {
        prevAuthUidRef.current = nextUid;
        walletSyncRef.current.setActiveAccount(nextUid);
        setWallet(EMPTY_WALLET);
        setLoginBiometricUnlocked(false);
        setThreads(INITIAL_MESSAGES);
        setPendingInboxThread(null);
        setActiveInboxThreadId(null);
        unresolvedPeerKeysRef.current.clear();
      }
      unsubWalletRef.current?.();
      unsubWalletRef.current = null;
      setFbUser(currentUser);
      setAuthInitialized(true);
      if (currentUser) {
        setGuestViewingLegal(false);
      }

      if (!currentUser) {
        walletSyncRef.current.reset();
        setNeedsEmailVerification(false);
        setBiometricStatus(DEFAULT_BIOMETRIC_STATUS);
        setBiometricSetupOpen(false);
        setLoginBiometricUnlocked(false);
        setUser({
          ...INITIAL_USER,
          avatarUrl: getSavedProfileAvatar(INITIAL_USER.uid),
        });
        setThreads(INITIAL_MESSAGES);
        setPendingInboxThread(null);
        setActiveInboxThreadId(null);
        unresolvedPeerKeysRef.current.clear();
        setWallet(EMPTY_WALLET);
        setEarningsSummary(null);
        setPaymentTransactions([]);
        setWalletTransactions([]);
        setPaymentStatusBanner(null);
        setReceivedGifts([]);
        setCreatorGiftDashboard(null);
        setEarningsDashboard(null);
        setTransactions([]);
        setWithdrawals([]);
        setReports([]);
        setTickets([]);
        setPremiumState(null);
        setPendingFriendRequestsCount(0);
        setFollowedHandles([]);
        setFollowsHydrated(false);
        setWatchHistory([]);
        setWatchHistoryTotal(0);
        setContentFeedback([]);
        setDiscoveryPrefs({
          uid: '',
          preferredTopics: [],
          preferredGenres: [],
          preferredLanguages: [],
          preferredCity: '',
          discoveryEnabled: true,
          watchHistoryPaused: false,
          showInMatch: true,
          matchGoal: 'all',
          locationScope: 'global',
          resetEpoch: 0,
          searchHistory: [],
          updatedAt: '',
        });
        void hydrateServerFeed(null, { resetPrivateState: true });
        return;
      }

      // Immediately refresh public + owner's private posts and recompute ownership for the signed-in account
      void hydrateServerFeed(currentUser, { resetPrivateState: true });

      if (!currentUser.emailVerified) {
        setNeedsEmailVerification(true);
        const displayName = (currentUser.displayName || 'Vybe Creator').slice(0, 60);
        const rawBase =
          (currentUser.email ? currentUser.email.split('@')[0] : displayName)
            .toLowerCase()
            .replace(/[^a-z0-9_]/g, '')
            .slice(0, 24) || 'vybecreator';
        const fallbackHandle = `@${rawBase}`;
        setUser((prev) => ({
          ...prev,
          uid: currentUser.uid,
          name: displayName,
          handle: fallbackHandle,
          avatarUrl: getSavedProfileAvatar(currentUser.uid) || prev.avatarUrl,
        }));
        try {
          const token = await currentUser.getIdToken();
          await fetch('/api/economy/profile-sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              handle: fallbackHandle,
              displayName,
              ageVerified: true,
            }),
          });
          const [followRes, bioStat] = await Promise.all([
            fetch('/api/social/follows', {
              headers: { Authorization: `Bearer ${token}` },
            }),
            fetchBiometricStatus(token),
          ]);
          setBiometricStatus(bioStat);
          void initUserE2eeKeys({
            uid: currentUser.uid,
            handle: fallbackHandle,
            getIdToken: async () => currentUser.getIdToken(),
          });
          if (followRes.ok) {
            const fData = (await followRes.json()) as {
              followedHandles?: string[];
              followerHandles?: string[];
              followingCount?: number;
              followersCount?: number;
            };
            if (Array.isArray(fData.followedHandles)) {
              setFollowedHandles(fData.followedHandles);
              setFollowsHydrated(true);
              const followedSet = new Set(fData.followedHandles.map((h) => h.toLowerCase()));
              setPosts((prev) =>
                prev.map((p) => ({
                  ...p,
                  followed: followedSet.has(p.handle.toLowerCase()),
                }))
              );
              setUser((prev) => ({
                ...prev,
                followingCount: fData.followedHandles?.length ?? prev.followingCount,
              }));
            }
            if (Array.isArray(fData.followerHandles)) {
              setFollowerHandles(fData.followerHandles);
            }
            if (typeof fData.followersCount === 'number' && fData.followersCount > 0) {
              setUser((prev) => ({
                ...prev,
                followersCount: formatNumber(fData.followersCount!),
              }));
            }
          }
          await syncMessagesFromServer(currentUser);
        } catch {
          // Server sync optional offline
        }
        await refreshServerWallet(currentUser, fallbackHandle);
        void refreshPremiumStatus(currentUser);
        void refreshPendingFriendRequests(currentUser, fallbackHandle);
        void refreshCreatorGiftDashboard(currentUser);
        void refreshEarningsDashboard(currentUser);
        void (async () => {
          try {
            const t = await currentUser.getIdToken();
            const h = { Authorization: `Bearer ${t}` };
            const [pRes, fbRes, whRes] = await Promise.all([
              fetch('/api/discovery/preferences', { headers: h }),
              fetch('/api/discovery/feedback', { headers: h }),
              fetch('/api/watch-history?limit=40', { headers: h }),
            ]);
            if (pRes.ok) {
              const pd = (await pRes.json()) as { preferences?: DiscoveryPreferencesState };
              if (pd.preferences) setDiscoveryPrefs(pd.preferences);
            }
            if (fbRes.ok) {
              const fbd = (await fbRes.json()) as { feedback?: UserContentFeedbackRecord[] };
              if (Array.isArray(fbd.feedback)) setContentFeedback(fbd.feedback);
            }
            if (whRes.ok) {
              const whd = (await whRes.json()) as { entries?: WatchHistoryEntry[]; total?: number };
              if (Array.isArray(whd.entries)) {
                setWatchHistory(whd.entries);
                setWatchHistoryTotal(whd.total ?? whd.entries.length);
              }
            }
          } catch {
            // optional offline
          }
        })();
        return;
      }

      setNeedsEmailVerification(false);

      const fallbackDisplayName = (currentUser.displayName || 'Vybe Creator').slice(0, 60);
      const fallbackRawBase =
        (currentUser.email ? currentUser.email.split('@')[0] : fallbackDisplayName)
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, '')
          .slice(0, 24) || 'vybecreator';
      const fallbackVerifiedHandle = `@${fallbackRawBase}`;

      setUser((prev) => ({
        ...prev,
        uid: currentUser.uid,
        name: fallbackDisplayName,
        handle: fallbackVerifiedHandle,
        avatarUrl: getSavedProfileAvatar(currentUser.uid) || prev.avatarUrl,
      }));

      try {
        let resolvedHandle = fallbackVerifiedHandle;
        let profilePatch: Partial<UserProfile> = {
          uid: currentUser.uid,
          name: fallbackDisplayName,
          handle: fallbackVerifiedHandle,
        };

        const canSyncFirestore = await ensureFirestoreAuthTokenReady(currentUser);
        if (authSyncSeqRef.current !== syncSeq || auth.currentUser?.uid !== currentUser.uid) {
          return;
        }
        if (canSyncFirestore) {
          try {
            const ensured = await ensureUserDocuments(currentUser, '1.0');
            if (authSyncSeqRef.current !== syncSeq || auth.currentUser?.uid !== currentUser.uid) {
              return;
            }
            profilePatch = ensured.profilePatch;
            resolvedHandle = profilePatch.handle || fallbackVerifiedHandle;
            setUser((prev) => ({
              ...prev,
              ...profilePatch,
              uid: currentUser.uid,
              avatarUrl:
                profilePatch.avatarUrl ||
                getSavedProfileAvatar(currentUser.uid) ||
                prev.avatarUrl,
            }));
            applyFirestoreWalletSnapshot(currentUser.uid, ensured.wallet);

            const adminUser =
              Boolean(currentUser.emailVerified) &&
              currentUser.email?.toLowerCase() === ADMIN_EMAIL;
            const [collections, recv] = await Promise.all([
              loadUserAccountCollections(currentUser.uid, adminUser),
              loadReceivedGiftsForUser(currentUser.uid, resolvedHandle),
            ]);
            if (authSyncSeqRef.current !== syncSeq || auth.currentUser?.uid !== currentUser.uid) {
              return;
            }
            setTransactions(collections.transactions);
            setWithdrawals(collections.withdrawals);
            setReports(collections.reports);
            setTickets(collections.tickets);
            setReceivedGifts(recv);

          if (Object.keys(collections.remoteMatches).length > 0) {
            setMatchCandidates((prev) =>
              prev.map((m) => {
                const rm = collections.remoteMatches[m.handle];
                const mapped: typeof m.status =
                  rm === 'declined' ? 'none' : rm ?? m.status;
                return { ...m, status: mapped };
              })
            );
          }

          if (collections.remoteVideos.length > 0) {
            setPosts((prev) => {
              const existingIds = new Set(prev.map((p) => p.id));
              const merged = [...prev];
              for (const rv of collections.remoteVideos) {
                if (rv.mediaUrl?.startsWith('blob:')) continue;
                if (!existingIds.has(rv.id)) {
                  merged.unshift({ ...rv, isMine: rv.authorUid === currentUser.uid });
                }
              }
              return merged;
            });
          }

          if (collections.remoteCommunities.length > 0) {
            setCommunities((prev) => {
              const existingIds = new Set(prev.map((c) => c.id));
              const merged = [...prev];
              for (const rc of collections.remoteCommunities) {
                if (!existingIds.has(rc.id)) merged.push(rc);
              }
              return merged;
            });
          }
          } catch (fsErr) {
            console.warn('Firestore profile/collections sync skipped offline:', fsErr);
          }
        }

        try {
          const token = await currentUser.getIdToken();
          const syncRes = await fetch('/api/economy/profile-sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              handle: resolvedHandle,
              displayName: profilePatch.name || currentUser.displayName,
              ageVerified: profilePatch.ageVerified !== false,
            }),
          });
          if (syncRes.ok) {
            const syncData = (await syncRes.json()) as {
              account?: {
                accountStatus?: 'active' | 'suspended';
                handle?: string;
                displayName?: string;
                avatarUrl?: string;
                bio?: string;
                interests?: string[];
                verified?: boolean;
                isOfficialAccount?: boolean;
              };
            };
            if (syncData.account) {
              const serverVerified =
                typeof syncData.account.verified === 'boolean'
                  ? syncData.account.verified
                  : undefined;
              const serverOfficial = Boolean(syncData.account.isOfficialAccount);
              if (serverOfficial && currentUser.uid) {
                setRuntimeOfficialVybeUid(currentUser.uid);
              }
              setUser((prev) => ({
                ...prev,
                handle: serverOfficial && syncData.account?.handle ? syncData.account.handle : prev.handle,
                name: serverOfficial && syncData.account?.displayName ? syncData.account.displayName : prev.name,
                accountStatus: syncData.account?.accountStatus ?? prev.accountStatus,
                avatarUrl: syncData.account?.avatarUrl || prev.avatarUrl,
                bio: syncData.account?.bio || prev.bio,
                verified: serverVerified !== undefined ? serverVerified : prev.verified,
                interests:
                  Array.isArray(syncData.account?.interests) &&
                  syncData.account.interests.length > 0
                    ? syncData.account.interests
                    : prev.interests,
              }));
            }
          }
          const [followRes, bioStat] = await Promise.all([
            fetch('/api/social/follows', {
              headers: { Authorization: `Bearer ${token}` },
            }),
            fetchBiometricStatus(token),
          ]);
          setBiometricStatus(bioStat);
          void initUserE2eeKeys({
            uid: currentUser.uid,
            handle: resolvedHandle,
            getIdToken: async () => currentUser.getIdToken(),
          });
          if (followRes.ok) {
            const fData = (await followRes.json()) as {
              followedHandles?: string[];
              followerHandles?: string[];
              followingCount?: number;
              followersCount?: number;
            };
            if (Array.isArray(fData.followedHandles)) {
              setFollowedHandles(fData.followedHandles);
              setFollowsHydrated(true);
              const followedSet = new Set(fData.followedHandles.map((h) => h.toLowerCase()));
              setPosts((prev) =>
                prev.map((p) => ({
                  ...p,
                  followed: followedSet.has(p.handle.toLowerCase()),
                }))
              );
              setUser((prev) => ({
                ...prev,
                followingCount: fData.followedHandles?.length ?? prev.followingCount,
              }));
            }
            if (Array.isArray(fData.followerHandles)) {
              setFollowerHandles(fData.followerHandles);
            }
            if (typeof fData.followersCount === 'number' && fData.followersCount > 0) {
              setUser((prev) => ({
                ...prev,
                followersCount: formatNumber(fData.followersCount!),
              }));
            }
          }
          await syncMessagesFromServer(currentUser);
        } catch {
          // Server profile sync optional offline
        }
        await refreshServerWallet(currentUser, resolvedHandle);
        void refreshPremiumStatus(currentUser);
        void refreshPendingFriendRequests(currentUser, resolvedHandle);
        void refreshCreatorGiftDashboard(currentUser);
        void refreshEarningsDashboard(currentUser);
        void (async () => {
          try {
            const t = await currentUser.getIdToken();
            const h = { Authorization: `Bearer ${t}` };
            const [pRes, fbRes, whRes] = await Promise.all([
              fetch('/api/discovery/preferences', { headers: h }),
              fetch('/api/discovery/feedback', { headers: h }),
              fetch('/api/watch-history?limit=40', { headers: h }),
            ]);
            if (pRes.ok) {
              const pd = (await pRes.json()) as { preferences?: DiscoveryPreferencesState };
              if (pd.preferences) setDiscoveryPrefs(pd.preferences);
            }
            if (fbRes.ok) {
              const fbd = (await fbRes.json()) as { feedback?: UserContentFeedbackRecord[] };
              if (Array.isArray(fbd.feedback)) setContentFeedback(fbd.feedback);
            }
            if (whRes.ok) {
              const whd = (await whRes.json()) as { entries?: WatchHistoryEntry[]; total?: number };
              if (Array.isArray(whd.entries)) {
                setWatchHistory(whd.entries);
                setWatchHistoryTotal(whd.total ?? whd.entries.length);
              }
            }
          } catch {
            // optional offline
          }
        })();
      } catch (err) {
        console.error('Failed to sync authenticated profile:', err);
      }
    });

    return () => {
      unsubAuth();
      unsubWalletRef.current?.();
      unsubWalletRef.current = null;
    };
  }, [
    refreshServerWallet,
    refreshPremiumStatus,
    refreshPendingFriendRequests,
    refreshCreatorGiftDashboard,
    refreshEarningsDashboard,
    syncMessagesFromServer,
  ]);

  // 2a. Auth-gated Firestore Wallet real-time listener (cleanly detached before logout/account switch)
  useEffect(() => {
    unsubWalletRef.current?.();
    unsubWalletRef.current = null;
    if (
      !authInitialized ||
      !fbUser ||
      !fbUser.emailVerified ||
      auth.currentUser?.uid !== fbUser.uid
    ) {
      return;
    }
    let active = true;
    const targetUid = fbUser.uid;
    void (async () => {
      const ready = await ensureFirestoreAuthTokenReady(fbUser);
      if (!active || !ready || auth.currentUser?.uid !== targetUid) return;
      unsubWalletRef.current?.();
      unsubWalletRef.current = subscribeToUserWallet(targetUid, (nextWallet) => {
        if (active && auth.currentUser?.uid === targetUid) {
          applyFirestoreWalletSnapshot(targetUid, nextWallet);
        }
      });
    })();
    return () => {
      active = false;
      unsubWalletRef.current?.();
      unsubWalletRef.current = null;
    };
  }, [authInitialized, fbUser?.uid, fbUser?.emailVerified, applyFirestoreWalletSnapshot]);

  // 2b. Real-time Firestore Direct Message Inbox listener + window focus resync
  useEffect(() => {
    if (!fbUser) return;
    let active = true;

    const handleFocusResync = () => {
      if (!active || document.visibilityState === 'hidden') return;
      void syncMessagesFromServer(fbUser);
    };
    window.addEventListener('focus', handleFocusResync);
    document.addEventListener('visibilitychange', handleFocusResync);

    let unsubFsMessages: (() => void) | undefined;
    if (fbUser.emailVerified) {
      unsubFsMessages = subscribeToUserMessagesInFirestore(
        fbUser.uid,
        (fsMessages: FirestoreDirectMessageRecord[]) => {
          if (!active || fsMessages.length === 0) return;
          void (async () => {
            const resolvedTexts = new Map<
              string,
              { text: string; encrypted: boolean; failed?: boolean }
            >();
            await Promise.all(
              fsMessages.map(async (m) => {
                const isEnc = Boolean(m.e2eeVersion && m.text.startsWith('vybe:e2ee:'));
                if (!isEnc) return;
                const isMe = m.senderUid === fbUser.uid;
                const peerHandle = isMe ? m.recipientHandle : m.senderHandle;
                const peerUid = isMe ? m.recipientUid : m.senderUid;
                const peerBundle = isMe
                  ? await fetchPeerE2eeKey(
                      peerHandle,
                      async () => fbUser.getIdToken(),
                      false,
                      peerUid
                    )
                  : null;
                const dec = await decryptDmTextWithKey({
                  myUid: fbUser.uid,
                  cipherText: m.text,
                  isMe,
                  e2eeSenderPubJwk: m.e2eeSenderPubJwk,
                  e2eeIv: m.e2eeIv,
                  peerPublicKeyJwk: peerBundle?.publicKeyJwk,
                });
                resolvedTexts.set(m.id, {
                  text: dec.text,
                  encrypted: true,
                  failed: dec.failed,
                });
              })
            );

            if (!active) return;
            const normalized: IncomingSyncDirectMessage[] = fsMessages.map((m) => {
              const decInfo = resolvedTexts.get(m.id);
              return {
                id: m.id,
                threadId: m.threadId,
                conversationId: m.conversationId,
                senderUid: m.senderUid,
                senderHandle: m.senderHandle,
                recipientUid: m.recipientUid,
                recipientHandle: m.recipientHandle,
                text: decInfo ? decInfo.text : m.text,
                messageType: m.messageType,
                deliveryStatus: m.deliveryStatus,
                readStatus: m.readStatus,
                deliveredAt: m.deliveredAt,
                readAt: m.readAt,
                mediaUrl: m.mediaUrl,
                mimeType: m.mimeType,
                fileName: m.fileName,
                fileSize: m.fileSize,
                durationSec: m.durationSec,
                clientRequestId: m.clientRequestId,
                e2eeEncrypted: Boolean(decInfo?.encrypted || m.e2eeVersion),
                e2eeVersion: m.e2eeVersion,
                e2eeSenderPubJwk: m.e2eeSenderPubJwk,
                e2eeIv: m.e2eeIv,
                e2eeMac: m.e2eeMac,
                e2eeDecryptFailed: decInfo?.failed,
                createdAt: m.createdAt,
                createdAtMs: m.createdAtMs,
              };
            });

            mergeDirectMessagesIntoThreads(
              normalized,
              fbUser.uid,
              userHandleRef.current
            );
            void enrichMissingThreadProfiles(
              normalized.map((m) => ({
                peerUid: m.senderUid === fbUser.uid ? m.recipientUid : m.senderUid,
                handle: m.senderUid === fbUser.uid ? m.recipientHandle : m.senderHandle,
              }))
            );
            void acknowledgeIncomingMessages(fbUser, normalized);
          })();
        }
      );
    }

    return () => {
      active = false;
      window.removeEventListener('focus', handleFocusResync);
      document.removeEventListener('visibilitychange', handleFocusResync);
      if (unsubFsMessages) unsubFsMessages();
    };
  }, [
    fbUser,
    acknowledgeIncomingMessages,
    enrichMissingThreadProfiles,
    mergeDirectMessagesIntoThreads,
    syncMessagesFromServer,
  ]);

  useEffect(() => {
    if (activeSection !== 'wallet' && activeSection !== 'giftstore') {
      lastNonWalletSectionRef.current = activeSection;
    }
  }, [activeSection]);

  useEffect(() => {
    void refreshMonetizationOverview(fbUser);
  }, [fbUser, refreshMonetizationOverview]);

  // 3. Paystack Callback Verification (?paystack_ref=..., ?reference=..., ?trxref=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isPayPalCallback =
      params.get('paypal_order') === '1' || params.get('paypal_cancel') === '1';
    const isSubCallback = params.get('vybe_kind') === 'sub';
    const ref = isPayPalCallback
      ? null
      : params.get('paystack_ref') || params.get('reference') || params.get('trxref');
    if (!ref || !fbUser || verifiedPaystackRefHandled.current === ref) return;
    verifiedPaystackRefHandled.current = ref;

    setActiveSection(isSubCallback ? 'premium' : 'wallet');
    setPaymentStatusBanner({
      status: 'verifying',
      provider: 'paystack',
      reference: ref,
      title: isSubCallback ? 'Verifying VYBE+ Payment' : 'Verifying Paystack Payment',
      message: `Confirming transaction ${ref} directly with Paystack...`,
    });

    (async () => {
      try {
        const token = await fbUser.getIdToken();
        const res = await fetch(
          `/api/payments/paystack/verify/${encodeURIComponent(ref)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        const rawText = await res.text();
        let data: {
          verified?: boolean;
          alreadyCredited?: boolean;
          pendingReview?: boolean;
          requiresReview?: boolean;
          pendingVc?: number;
          status?: 'pending' | 'successful' | 'failed' | 'cancelled';
          paymentStatus?: 'pending' | 'successful' | 'failed' | 'cancelled';
          amountKes?: number;
          usdAmount?: number;
          purchasedVc?: number;
          bonusVc?: number;
          reference?: string;
          message?: string;
          error?: string;
          premiumState?: UserSubscriptionState;
          metadata?: {
            kind?: string;
            coinsVc?: number;
            bonusVc?: number;
            planId?: UserProfile['subscriptionTier'];
          };
        } = {};
        try {
          data = rawText ? (JSON.parse(rawText) as typeof data) : {};
        } catch {
          data = { error: `Unexpected verification response (HTTP ${res.status}).` };
        }

        const resolvedStatus = data.paymentStatus || data.status;

        if (res.status === 202 || resolvedStatus === 'pending') {
          setPaymentStatusBanner({
            status: 'pending',
            provider: 'paystack',
            reference: data.reference || ref,
            title: 'Payment Pending Confirmation',
            message:
              data.error ||
              data.message ||
              'Paystack has not finalized this charge yet. Tap Retry Verification in a few seconds.',
          });
          await refreshServerWallet(fbUser);
          if (isSubCallback) await refreshPremiumStatus(fbUser);
          window.history.replaceState({}, '', window.location.pathname);
          return;
        }

        if (!res.ok || !data.verified) {
          const isCancelled = resolvedStatus === 'cancelled';
          const msg =
            data.error ||
            data.message ||
            (isCancelled
              ? 'Paystack checkout was cancelled. No charge was applied.'
              : 'Paystack could not confirm payment.');
          setPaymentStatusBanner({
            status: isCancelled ? 'cancelled' : 'failed',
            provider: 'paystack',
            reference: data.reference || ref,
            title: isCancelled ? 'Payment Cancelled' : 'Payment Verification Failed',
            message: msg,
          });
          showToast(msg, '⚠️');
          await refreshServerWallet(fbUser);
          if (isSubCallback) await refreshPremiumStatus(fbUser);
          window.history.replaceState({}, '', window.location.pathname);
          return;
        }

        const meta = data.metadata ?? {};
        const isSubscription = meta.kind === 'subscription' || isSubCallback || Boolean(data.premiumState);
        const verifiedKes = Number(data.amountKes ?? 0);
        const verifiedUsd =
          typeof data.usdAmount === 'number'
            ? data.usdAmount
            : Math.round((verifiedKes / economyConfig.kesPerUsd) * 100) / 100;

        if (data.alreadyCredited) {
          if (data.premiumState) {
            setPremiumState(data.premiumState);
          }
          setPaymentStatusBanner({
            status: 'successful',
            provider: 'paystack',
            reference: data.reference || ref,
            title: isSubscription ? 'VYBE+ Already Verified' : 'Payment Already Verified',
            message: isSubscription
              ? 'This VYBE+ payment reference was already verified and activated.'
              : 'This Paystack reference was already verified and credited earlier. Duplicate credit blocked.',
            coinsCredited: isSubscription ? 0 : Number(data.purchasedVc ?? meta.coinsVc ?? 0),
            bonusCredited: isSubscription ? 0 : Number(data.bonusVc ?? meta.bonusVc ?? 0),
            amountKes: verifiedKes,
          });
          showToast('Duplicate payment reference ignored.', '🛡️');
          await refreshServerWallet(fbUser);
          if (isSubscription) await refreshPremiumStatus(fbUser);
          window.history.replaceState({}, '', window.location.pathname);
          return;
        }

        if (isSubscription) {
          const planId = (meta.planId || data.premiumState?.planId || 'vybe_plus_monthly') as UserProfile['subscriptionTier'];
          if (fbUser.emailVerified) {
            await persistVerifiedPaystackPurchase({
              uid: fbUser.uid,
              txType: 'subscription',
              amountVc: 0,
              bonusVc: 0,
              amountKes: verifiedKes,
              usdAmount: verifiedUsd,
              reference: data.reference || ref,
              subscriptionTier: planId,
            });
          }
          if (data.premiumState) {
            setPremiumState(data.premiumState);
          }
          setActiveSection('premium');
          setUser((prev) => ({ ...prev, subscriptionTier: planId }));
          setPaymentStatusBanner({
            status: 'successful',
            provider: 'paystack',
            reference: data.reference || ref,
            title: 'VYBE+ Membership Activated',
            message: `Paystack verified KES ${verifiedKes.toLocaleString()} and activated VYBE+ (${planId === 'vybe_plus_annual' ? 'Annual' : 'Monthly'}). Zero coins credited.`,
            amountKes: verifiedKes,
          });
          showToast('Welcome to VYBE+ Premium! All 7 benefits are now active.', '👑');
        } else if (data.pendingReview || data.requiresReview) {
          const heldVc = Number(data.pendingVc ?? 0);
          setPaymentStatusBanner({
            status: 'pending',
            provider: 'paystack',
            reference: data.reference || ref,
            title: 'High-Value Deposit Under Security Review',
            message: `Payment of $${verifiedUsd.toFixed(2)} USD confirmed. Your ${heldVc.toLocaleString()} VC credit is held pending Admin review.`,
            amountKes: verifiedKes,
          });
          showToast('Deposit confirmed — held pending Admin review for high-value protection.', '🛡️');
        } else {
          const coinsToCredit = Number(data.purchasedVc ?? meta.coinsVc ?? 0);
          const bonusToCredit = Number(data.bonusVc ?? meta.bonusVc ?? 0);
          if (fbUser.emailVerified) {
            await persistVerifiedPaystackPurchase({
              uid: fbUser.uid,
              txType: 'coin_purchase',
              amountVc: coinsToCredit,
              bonusVc: bonusToCredit,
              amountKes: verifiedKes,
              usdAmount: verifiedUsd,
              reference: data.reference || ref,
            });
          }
          setPaymentStatusBanner({
            status: 'successful',
            provider: 'paystack',
            reference: data.reference || ref,
            title: 'Payment Confirmed & Coins Credited',
            message: `${coinsToCredit.toLocaleString()} Paid Coins${
              bonusToCredit > 0 ? ` + ${bonusToCredit.toLocaleString()} Bonus Coins` : ''
            } credited to your wallet.`,
            coinsCredited: coinsToCredit,
            bonusCredited: bonusToCredit,
            amountKes: verifiedKes,
          });
          showToast(
            `Verified +${coinsToCredit.toLocaleString()} VC${
              bonusToCredit > 0 ? ` (+${bonusToCredit.toLocaleString()} Bonus VC)` : ''
            } added!`,
            '🪙'
          );
        }

        await refreshServerWallet(fbUser);
        if (isSubscription) {
          await refreshPremiumStatus(fbUser);
        }
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        setPaymentStatusBanner({
          status: 'pending',
          provider: 'paystack',
          reference: ref,
          title: 'Verification Interrupted',
          message:
            'Network hiccup while verifying Paystack payment. Tap Retry Verification to re-check status.',
        });
        showToast('Unable to verify Paystack transaction.', '⚠️');
      }
    })();
  }, [fbUser, economyConfig.kesPerUsd, showToast, refreshServerWallet, refreshPremiumStatus]);

  // 3b. PayPal Callback Capture (?paypal_order=1&token=<ORDER_ID> or ?paypal_cancel=1)
  useEffect(() => {
    if (!authInitialized) return;
    const params = new URLSearchParams(window.location.search);
    const isSubCallback = params.get('vybe_kind') === 'sub';
    if (params.get('paypal_cancel') === '1') {
      const vybeRef = params.get('vybe_ref') || undefined;
      const orderToken = params.get('token') || undefined;
      setActiveSection(isSubCallback ? 'premium' : 'wallet');
      setPaymentStatusBanner({
        status: 'cancelled',
        provider: 'paypal',
        reference: vybeRef,
        gatewayOrderId: orderToken,
        title: isSubCallback ? 'VYBE+ PayPal Checkout Cancelled' : 'PayPal Checkout Cancelled',
        message: 'Checkout was cancelled before payment approval. No charge or activation occurred.',
      });
      showToast('PayPal checkout cancelled.', 'ℹ️');
      if (fbUser && (vybeRef || orderToken)) {
        void (async () => {
          try {
            const token = await fbUser.getIdToken();
            await fetch('/api/payments/cancel', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                reference: vybeRef,
                gatewayOrderId: orderToken,
                provider: 'paypal',
              }),
            });
            await refreshServerWallet(fbUser);
            if (isSubCallback) await refreshPremiumStatus(fbUser);
          } catch {
            // ignore network error
          }
        })();
      }
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    const orderId = params.get('token');
    const vybeRef = params.get('vybe_ref') || undefined;
    if (params.get('paypal_order') !== '1' || !orderId) {
      return;
    }
    if (!fbUser) {
      setAuthModalOpen(true);
      showToast('Sign in to complete PayPal payment verification.', '🔐');
      return;
    }
    if (verifiedPayPalOrderHandled.current === orderId) {
      return;
    }
    verifiedPayPalOrderHandled.current = orderId;
    setActiveSection(isSubCallback ? 'premium' : 'wallet');
    setPaymentStatusBanner({
      status: 'verifying',
      provider: 'paypal',
      reference: vybeRef,
      gatewayOrderId: orderId,
      title: isSubCallback ? 'Confirming VYBE+ PayPal Payment' : 'Confirming PayPal Payment',
      message: 'Capturing and verifying your PayPal order on the server...',
    });

    (async () => {
      try {
        const token = await fbUser.getIdToken();
        const res = await fetch(
          `/api/payments/paypal/capture-order/${encodeURIComponent(orderId)}`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        const rawCaptureText = await res.text();
        let data: {
          verified?: boolean;
          alreadyCredited?: boolean;
          pendingReview?: boolean;
          requiresReview?: boolean;
          pendingVc?: number;
          status?: 'pending' | 'successful' | 'failed' | 'cancelled';
          paymentStatus?: 'pending' | 'successful' | 'failed' | 'cancelled';
          amountKes?: number;
          usdAmount?: number;
          purchasedVc?: number;
          bonusVc?: number;
          reference?: string;
          message?: string;
          error?: string;
          premiumState?: UserSubscriptionState;
          metadata?: {
            kind?: string;
            k?: string;
            p?: string;
            coinsVc?: number;
            bonusVc?: number;
            planId?: UserProfile['subscriptionTier'];
          };
        } = {};
        try {
          data = rawCaptureText ? (JSON.parse(rawCaptureText) as typeof data) : {};
        } catch {
          data = {
            verified: false,
            error: `Unexpected server response (HTTP ${res.status}) while verifying PayPal capture.`,
          };
        }

        const resolvedStatus = data.paymentStatus || data.status;

        if (res.status === 202 || resolvedStatus === 'pending') {
          setPaymentStatusBanner({
            status: 'pending',
            provider: 'paypal',
            reference: data.reference || vybeRef,
            gatewayOrderId: orderId,
            title: 'PayPal Order Pending',
            message:
              data.message ||
              'PayPal capture is still pending settlement. Tap Retry Verification in a moment.',
          });
          await refreshServerWallet(fbUser);
          if (isSubCallback) await refreshPremiumStatus(fbUser);
          window.history.replaceState({}, '', window.location.pathname);
          return;
        }

        if (!res.ok || !data.verified) {
          const msg = data.error || 'PayPal capture could not confirm payment.';
          setPaymentStatusBanner({
            status: resolvedStatus === 'cancelled' ? 'cancelled' : 'failed',
            provider: 'paypal',
            reference: data.reference || vybeRef,
            gatewayOrderId: orderId,
            title: 'PayPal Payment Failed',
            message: msg,
          });
          showToast(msg, '⚠️');
          await refreshServerWallet(fbUser);
          if (isSubCallback) await refreshPremiumStatus(fbUser);
          window.history.replaceState({}, '', window.location.pathname);
          return;
        }

        const meta = data.metadata ?? {};
        const isSubscription =
          meta.kind === 'subscription' ||
          meta.k === 's' ||
          isSubCallback ||
          Boolean(data.premiumState);
        const verifiedKes = Number(data.amountKes ?? 0);
        const verifiedUsd =
          typeof data.usdAmount === 'number'
            ? data.usdAmount
            : Math.round((verifiedKes / economyConfig.kesPerUsd) * 100) / 100;

        if (data.alreadyCredited) {
          if (data.premiumState) {
            setPremiumState(data.premiumState);
          }
          setPaymentStatusBanner({
            status: 'successful',
            provider: 'paypal',
            reference: data.reference || vybeRef || `PP_${orderId}`,
            gatewayOrderId: orderId,
            title: isSubscription ? 'VYBE+ Order Already Confirmed' : 'PayPal Payment Already Credited',
            message: isSubscription
              ? 'This PayPal VYBE+ order was already verified and activated.'
              : 'This PayPal order was already verified and credited. Duplicate credit blocked.',
            coinsCredited: isSubscription ? 0 : Number(data.purchasedVc ?? meta.coinsVc ?? 0),
            bonusCredited: isSubscription ? 0 : Number(data.bonusVc ?? meta.bonusVc ?? 0),
            amountKes: verifiedKes,
          });
          showToast('Duplicate PayPal order ignored.', '🛡️');
          await refreshServerWallet(fbUser);
          if (isSubscription) await refreshPremiumStatus(fbUser);
          window.history.replaceState({}, '', window.location.pathname);
          return;
        }

        if (isSubscription) {
          const planId = (meta.planId ||
            meta.p ||
            data.premiumState?.planId ||
            'vybe_plus_monthly') as UserProfile['subscriptionTier'];
          if (fbUser.emailVerified) {
            await persistVerifiedPaystackPurchase({
              uid: fbUser.uid,
              txType: 'subscription',
              amountVc: 0,
              bonusVc: 0,
              amountKes: verifiedKes,
              usdAmount: verifiedUsd,
              reference: data.reference || `PP_${orderId}`,
              subscriptionTier: planId,
              provider: 'paypal',
            });
          }
          if (data.premiumState) {
            setPremiumState(data.premiumState);
          }
          setActiveSection('premium');
          setUser((prev) => ({ ...prev, subscriptionTier: planId }));
          setPaymentStatusBanner({
            status: 'successful',
            provider: 'paypal',
            reference: data.reference || `PP_${orderId}`,
            gatewayOrderId: orderId,
            title: 'VYBE+ Membership Activated',
            message: `PayPal confirmed your VYBE+ ${planId === 'vybe_plus_annual' ? 'Annual' : 'Monthly'} membership. Zero coins credited.`,
            amountKes: verifiedKes,
          });
          showToast('Welcome to VYBE+ Premium! All 7 benefits are active.', '👑');
        } else if (data.pendingReview || data.requiresReview) {
          const heldVc = Number(data.pendingVc ?? 0);
          setPaymentStatusBanner({
            status: 'pending',
            provider: 'paypal',
            reference: data.reference || `PP_${orderId}`,
            gatewayOrderId: orderId,
            title: 'High-Value Deposit Under Security Review',
            message: `PayPal confirmed $${verifiedUsd.toFixed(2)} USD. Your ${heldVc.toLocaleString()} VC credit is held pending Admin security review.`,
            amountKes: verifiedKes,
          });
          showToast('PayPal deposit confirmed — held pending Admin review.', '🛡️');
        } else {
          const coinsToCredit = Number(data.purchasedVc ?? meta.coinsVc ?? 0);
          const bonusToCredit = Number(data.bonusVc ?? meta.bonusVc ?? 0);
          if (fbUser.emailVerified) {
            await persistVerifiedPaystackPurchase({
              uid: fbUser.uid,
              txType: 'coin_purchase',
              amountVc: coinsToCredit,
              bonusVc: bonusToCredit,
              amountKes: verifiedKes,
              usdAmount: verifiedUsd,
              reference: data.reference || `PP_${orderId}`,
              provider: 'paypal',
            });
          }
          setPaymentStatusBanner({
            status: 'successful',
            provider: 'paypal',
            reference: data.reference || `PP_${orderId}`,
            gatewayOrderId: orderId,
            title: 'PayPal Payment Confirmed!',
            message: `${coinsToCredit.toLocaleString()} Paid Coins${
              bonusToCredit > 0 ? ` + ${bonusToCredit.toLocaleString()} Bonus Coins` : ''
            } credited to your wallet.`,
            coinsCredited: coinsToCredit,
            bonusCredited: bonusToCredit,
            amountKes: verifiedKes,
          });
          showToast(
            `PayPal verified +${coinsToCredit.toLocaleString()} VC${
              bonusToCredit > 0 ? ` (+${bonusToCredit.toLocaleString()} Bonus VC)` : ''
            } added!`,
            '🪙'
          );
        }

        await refreshServerWallet(fbUser);
        if (isSubscription) {
          await refreshPremiumStatus(fbUser);
        }
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        setPaymentStatusBanner({
          status: 'pending',
          provider: 'paypal',
          reference: vybeRef,
          gatewayOrderId: orderId,
          title: 'PayPal Verification Interrupted',
          message:
            'Network hiccup while verifying PayPal capture. Tap Retry Verification to confirm.',
        });
        showToast('Unable to verify PayPal transaction.', '⚠️');
      }
    })();
  }, [authInitialized, fbUser, economyConfig.kesPerUsd, showToast, refreshServerWallet, refreshPremiumStatus]);

  const handleRetryPaymentVerification = useCallback(
    async (reference: string) => {
      if (!fbUser || !reference) return;
      const currentProvider = paymentStatusBanner?.provider || 'paypal';
      setPaymentStatusBanner({
        status: 'verifying',
        provider: currentProvider,
        reference,
        title: 'Re-Checking Payment Status',
        message: `Querying gateway status for ${reference}...`,
      });
      try {
        const token = await fbUser.getIdToken();
        const res = await fetch(
          `/api/payments/verify-retry/${encodeURIComponent(reference)}`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        const rawText = await res.text();
        let data: {
          verified?: boolean;
          alreadyCredited?: boolean;
          status?: 'pending' | 'successful' | 'failed' | 'cancelled';
          paymentStatus?: 'pending' | 'successful' | 'failed' | 'cancelled';
          provider?: 'paystack' | 'paypal';
          amountKes?: number;
          purchasedVc?: number;
          bonusVc?: number;
          reference?: string;
          message?: string;
          error?: string;
        } = {};
        try {
          data = rawText ? (JSON.parse(rawText) as typeof data) : {};
        } catch {
          data = { error: `Unexpected verification response (HTTP ${res.status}).` };
        }
        const resolvedStatus = data.paymentStatus || data.status;
        if (res.status === 202 || resolvedStatus === 'pending') {
          setPaymentStatusBanner({
            status: 'pending',
            provider: data.provider || currentProvider,
            reference: data.reference || reference,
            title: 'Still Pending Confirmation',
            message:
              data.error ||
              data.message ||
              'Gateway reports this transaction is still pending. Try again shortly.',
          });
        } else if (res.ok && data.verified) {
          setPaymentStatusBanner({
            status: 'successful',
            provider: data.provider || currentProvider,
            reference: data.reference || reference,
            title: data.alreadyCredited ? 'Payment Already Credited' : 'Payment Verified!',
            message: data.alreadyCredited
              ? 'This payment was already verified and synced.'
              : (data.purchasedVc ?? 0) === 0
              ? 'VYBE+ membership payment confirmed!'
              : `${(data.purchasedVc ?? 0).toLocaleString()} Paid Coins${
                  (data.bonusVc ?? 0) > 0
                    ? ` + ${(data.bonusVc ?? 0).toLocaleString()} Bonus Coins`
                    : ''
                } credited!`,
            coinsCredited: data.purchasedVc,
            bonusCredited: data.bonusVc,
            amountKes: data.amountKes,
          });
          showToast('Payment verified and account synced!', '✅');
        } else {
          setPaymentStatusBanner({
            status: resolvedStatus === 'cancelled' ? 'cancelled' : 'failed',
            provider: data.provider || currentProvider,
            reference: data.reference || reference,
            title: resolvedStatus === 'cancelled' ? 'Payment Cancelled' : 'Payment Failed',
            message: data.error || 'Payment was not completed.',
          });
        }
        await refreshServerWallet(fbUser);
        await refreshPremiumStatus(fbUser);
      } catch {
        setPaymentStatusBanner({
          status: 'pending',
          provider: currentProvider,
          reference,
          title: 'Retry Failed',
          message: 'Unable to reach verification server. Please try again.',
        });
      }
    },
    [fbUser, paymentStatusBanner?.provider, refreshServerWallet, refreshPremiumStatus, showToast]
  );

  // 4. Real-time WebSocket Connection (/ws) for Live Streams & Chat
  useEffect(() => {
    let closedByCleanup = false;
    let reconnectTimer: number | null = null;

    const connectWs = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = socket;

      socket.onopen = () => {
        setWsSocket(socket);
        socket.send(
          JSON.stringify({
            type: 'room:join',
            roomId: 'global-live',
          })
        );
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type?: string;
            viewerCount?: number;
            payload?: Record<string, unknown>;
          };

          if (msg.type === 'live:presence' && typeof msg.viewerCount === 'number') {
            setLiveViewerCount(Math.max(1, msg.viewerCount));
          } else if (msg.type === 'live:comment' && msg.payload) {
            const sender = String(msg.payload.user || '@viewer');
            const text = String(msg.payload.text || '');
            if (!text) return;
            setLiveMessages((prev) => [
              ...prev.slice(-30),
              {
                id: `ws-cmt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                user: sender,
                text,
              },
            ]);
          } else if (msg.type === 'gift:delivered' && msg.payload) {
            if (!giftsVisibleRef.current) return;
            const eventId = String(msg.payload.id || '');
            const clientReqId = String(msg.payload.clientRequestId || '');
            if (
              (eventId && processedGiftIdsRef.current.has(eventId)) ||
              (clientReqId && processedGiftIdsRef.current.has(clientReqId))
            ) {
              return;
            }
            if (eventId) processedGiftIdsRef.current.add(eventId);
            if (clientReqId) processedGiftIdsRef.current.add(clientReqId);

            const sender = String(msg.payload.senderHandle || '@supporter');
            const recipientHandle = String(msg.payload.recipientHandle || '@creator');
            const giftId = String(msg.payload.giftId || '');
            const giftName = String(msg.payload.giftName || '3D Virtual Gift');
            const emoji = String(msg.payload.emoji || '🎁');
            const costVc = Number(msg.payload.totalVc ?? 0);
            const quantity = Math.max(1, Number(msg.payload.quantity ?? 1));
            const contextType = String(msg.payload.contextType || 'video');

            if (contextType === 'live' && costVc > 0) {
              setLiveDiamonds((d) => d + costVc);
              setLiveMessages((prev) => [
                ...prev.slice(-30),
                {
                  id: `ws-gift-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  user: sender,
                  text: `sent ${quantity > 1 ? `${quantity}x ` : ''}${emoji} ${giftName}! (${costVc.toLocaleString()} VC)`,
                  highlight: true,
                },
              ]);
            }

            if (
              recipientHandle.toLowerCase() === userHandleRef.current.toLowerCase()
            ) {
              void refreshServerWallet(auth.currentUser, userHandleRef.current);
              void refreshCreatorGiftDashboard(auth.currentUser);
            }

            const matchedGift = giftCatalogRef.current.find((g) => g.id === giftId);
            const animLevel =
              matchedGift?.animationLevel ??
              ((Number(msg.payload.animationLevel) ||
                (costVc >= 50000 ? 5 : costVc >= 5000 ? 4 : costVc >= 1000 ? 3 : 2)) as
                | 1
                | 2
                | 3
                | 4
                | 5);
            const animType =
              matchedGift?.animationType ??
              ((typeof msg.payload.animationType === 'string'
                ? msg.payload.animationType
                : animLevel >= 5
                ? 'ultra_fullscreen'
                : animLevel >= 4
                ? 'cinematic'
                : 'vip_effects') as GiftTier['animationType']);
            const soundEff =
              matchedGift?.soundEffect ??
              ((typeof msg.payload.soundEffect === 'string'
                ? msg.payload.soundEffect
                : 'fanfare') as GiftTier['soundEffect']);
            const model3dUrl =
              (typeof msg.payload.model3dUrl === 'string' && msg.payload.model3dUrl) ||
              matchedGift?.model3dUrl;
            const duration = animLevel >= 4 ? 4600 : 3600;

            vybeSoundEngine.playGiftEffect(soundEff);
            enqueueCelebration({
              id: `delivered-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              emoji,
              title: matchedGift?.name || giftName,
              sub: `${costVc.toLocaleString()} VC 3D Gift`,
              senderHandle: sender,
              recipientHandle,
              rarity:
                matchedGift?.rarity ??
                normalizeGiftRarity(
                  typeof msg.payload.rarity === 'string' ? msg.payload.rarity : undefined
                ),
              animationType: animType,
              animationLevel: animLevel,
              quantity,
              artworkUrl:
                (typeof msg.payload.artworkUrl === 'string' && msg.payload.artworkUrl) ||
                matchedGift?.artworkUrl,
              model3dUrl,
              category:
                matchedGift?.category ||
                String(msg.payload.category || 'Love & Romance'),
              durationMs: duration,
            });
          } else if (msg.type === 'live:gift' && msg.payload) {
            if (!giftsVisibleRef.current) return;
            const clientReqId = String(msg.payload.clientRequestId || '');
            if (clientReqId && processedGiftIdsRef.current.has(clientReqId)) return;
            if (clientReqId) processedGiftIdsRef.current.add(clientReqId);

            const sender = String(msg.payload.user || '@supporter');
            const senderClientId = String(msg.payload.senderClientId || '');
            const recipientHandle = String(msg.payload.recipientHandle || '@creator');
            const giftId = String(msg.payload.giftId || '');
            const giftName = String(msg.payload.giftName || 'Gift');
            const emoji = String(msg.payload.emoji || '🎁');
            const costVc = Number(msg.payload.costVc ?? 0);
            const quantity = Math.max(1, Number(msg.payload.quantity ?? 1));

            // Avoid double-applying diamonds/chat/3D overlay on the sender's own tab
            if (senderClientId !== clientSessionIdRef.current) {
              if (costVc > 0) {
                setLiveDiamonds((d) => d + costVc);
              }
              setLiveMessages((prev) => [
                ...prev.slice(-30),
                {
                  id: `ws-gift-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  user: sender,
                  text: `sent ${emoji} ${giftName}! (${costVc.toLocaleString()} VC)`,
                  highlight: true,
                },
              ]);

              const matchedGift = giftCatalogRef.current.find((g) => g.id === giftId);
              const animLevel =
                matchedGift?.animationLevel ??
                ((Number(msg.payload.animationLevel) || (costVc >= 5000 ? 5 : costVc >= 1000 ? 4 : costVc >= 200 ? 3 : 2)) as
                  | 1
                  | 2
                  | 3
                  | 4
                  | 5);
              const animType =
                matchedGift?.animationType ??
                ((typeof msg.payload.animationType === 'string'
                  ? msg.payload.animationType
                  : animLevel >= 5
                  ? 'ultra_fullscreen'
                  : animLevel >= 4
                  ? 'cinematic'
                  : 'vip_effects') as GiftTier['animationType']);
              const soundEff =
                matchedGift?.soundEffect ??
                ((typeof msg.payload.soundEffect === 'string'
                  ? msg.payload.soundEffect
                  : 'fanfare') as GiftTier['soundEffect']);
              const duration = animLevel >= 4 ? 4600 : 3600;

              vybeSoundEngine.playGiftEffect(soundEff);
              enqueueCelebration({
                id: `recv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                emoji,
                title: matchedGift?.name || giftName,
                sub: `${costVc.toLocaleString()} VC Live Gift`,
                senderHandle: sender,
                recipientHandle,
                rarity:
                  matchedGift?.rarity ??
                  normalizeGiftRarity(
                    typeof msg.payload.rarity === 'string' ? msg.payload.rarity : undefined
                  ),
                animationType: animType,
                animationLevel: animLevel,
                quantity,
                artworkUrl: matchedGift?.artworkUrl,
                model3dUrl: matchedGift?.model3dUrl,
                category: matchedGift?.category || String(msg.payload.category || 'Love & Romance'),
                durationMs: duration,
              });
            }
          } else if (msg.type === 'live:start' && msg.payload) {
            const hostHandle = String(msg.payload.hostHandle || '@creator');
            const streamTitle = String(msg.payload.title || 'Live Creator Broadcast');
            setLiveBroadcast({
              id: String(msg.payload.streamId || `live_${Date.now()}`),
              hostHandle,
              hostInitials: String(
                msg.payload.hostInitials || hostHandle.replace('@', '').slice(0, 2).toUpperCase()
              ),
              title: streamTitle,
              category: String(msg.payload.category || 'Music'),
              allowGifts: Boolean(msg.payload.allowGifts ?? true),
              isActive: true,
            });
            setLiveDiamonds(0);
            setLiveMessages((prev) => [
              ...prev.slice(-25),
              {
                id: `ws-live-start-${Date.now()}`,
                user: hostHandle,
                text: `is now LIVE: ${String(msg.payload?.title || 'Creator Stream')}`,
              },
            ]);
            const sysText = `${hostHandle} just went LIVE: ${streamTitle}`;
            setNotifications((prev) => [
              {
                id: Date.now(),
                text: sysText,
                time: 'Just now',
                unread: true,
                category: 'system',
              },
              ...prev,
            ]);
            pushSystemOsNotification('VYBE CONNECT · Live Alert', sysText);
          } else if (msg.type === 'system:notification' && msg.payload) {
            const sysText = String(msg.payload.text || 'New system update on VYBE CONNECT');
            setNotifications((prev) => [
              {
                id: Date.now() + 1,
                text: sysText,
                time: 'Just now',
                unread: true,
                category: 'system',
              },
              ...prev,
            ]);
            pushSystemOsNotification('VYBE CONNECT · System Alert', sysText);
          } else if (msg.type === 'live:end') {
            setLiveBroadcast(DEFAULT_LIVE_BROADCAST);
          } else if (msg.type === 'live:system' && msg.payload) {
            const sysMsg = String(msg.payload.message || '');
            if (sysMsg) showToast(sysMsg, '🛡️');
          } else if (msg.type === 'live:moderate' && msg.payload) {
            const action = String(msg.payload.action || '');
            const targetHandle = String(msg.payload.targetHandle || '').toLowerCase();
            if (action === 'kick' && targetHandle && targetHandle === userHandleRef.current.toLowerCase()) {
              setFeedMode('foryou');
              showToast('You were removed from the current live room by the host.', '🛡️');
            }
          } else if (msg.type === 'chat:status' && msg.payload) {
            const updates = Array.isArray(msg.payload.updates)
              ? (msg.payload.updates as Array<{
                  messageId?: string;
                  threadId?: string;
                  conversationId?: string;
                  deliveryStatus?: DirectMessageDeliveryStatus;
                  readStatus?: boolean;
                  deliveredAt?: string;
                  readAt?: string;
                }>)
              : [];
            if (updates.length > 0) {
              const updateMap = new Map(
                updates
                  .filter((u) => typeof u.messageId === 'string' && u.messageId)
                  .map((u) => [u.messageId!, u])
              );
              setThreads((prev) =>
                prev.map((t) => {
                  let changed = false;
                  const nextMessages = t.messages.map((m) => {
                    const u = updateMap.get(m.id);
                    if (!u) return m;
                    const best =
                      maxDmStatus(m.deliveryStatus, u.deliveryStatus) || u.deliveryStatus;
                    const isRead = Boolean(m.readStatus || u.readStatus || best === 'read');
                    changed = true;
                    return {
                      ...m,
                      deliveryStatus: isRead ? 'read' : best,
                      readStatus: isRead,
                      deliveredAt: u.deliveredAt || m.deliveredAt,
                      readAt: u.readAt || m.readAt,
                    };
                  });
                  if (!changed) return t;
                  const hasUnreadIncoming = !t.isGroup
                    ? nextMessages.some(
                        (m) => !m.isMe && !m.readStatus && m.deliveryStatus !== 'read'
                      )
                    : t.unread;
                  return { ...t, messages: nextMessages, unread: hasUnreadIncoming };
                })
              );
            }
          } else if (msg.type === 'chat:message' && msg.payload) {
            const p = msg.payload;
            const threadId = String(p.conversationId || p.threadId || '');
            if (!threadId) return;
            const msgId = String(p.id || `ws-dm-${Date.now()}`);
            const clientReqId = typeof p.clientRequestId === 'string' ? p.clientRequestId : undefined;
            const senderUid = typeof p.senderUid === 'string' ? p.senderUid : '';
            const senderHandle = String(p.senderHandle || p.sender || '@member');
            const recipientUid = typeof p.recipientUid === 'string' ? p.recipientUid : undefined;
            const recipientHandle = String(p.recipientHandle || '');
            const rawText = String(p.text || '');
            const rawDelivery = p.deliveryStatus;
            const deliveryStatus: DirectMessageDeliveryStatus =
              rawDelivery === 'read' || p.readStatus === true
                ? 'read'
                : rawDelivery === 'delivered'
                ? 'delivered'
                : 'sent';
            const e2eeVersion = typeof p.e2eeVersion === 'string' ? p.e2eeVersion : undefined;
            const e2eeSenderPubJwk =
              typeof p.e2eeSenderPubJwk === 'string' ? p.e2eeSenderPubJwk : undefined;
            const e2eeIv = typeof p.e2eeIv === 'string' ? p.e2eeIv : undefined;
            const e2eeMac = typeof p.e2eeMac === 'string' ? p.e2eeMac : undefined;
            const rawType = p.messageType;
            const mType: DirectMessageItem['messageType'] =
              rawType === 'voice' || rawType === 'image' || rawType === 'video' || rawType === 'file'
                ? rawType
                : 'text';
            const mediaUrl = typeof p.mediaUrl === 'string' ? p.mediaUrl : undefined;
            const mimeType = typeof p.mimeType === 'string' ? p.mimeType : undefined;
            const fileName = typeof p.fileName === 'string' ? p.fileName : undefined;
            const fileSize = typeof p.fileSize === 'number' ? p.fileSize : undefined;
            const durationSec = typeof p.durationSec === 'number' ? p.durationSec : undefined;
            const createdAtIso = p.createdAt ? String(p.createdAt) : new Date().toISOString();
            const createdAtMs = Date.parse(createdAtIso) || Date.now();
            const authUser = auth.currentUser;
            const myUid = authUser?.uid || '';
            const isFromSelf =
              (myUid && senderUid === myUid) ||
              normalizeHandleValue(senderHandle) === normalizeHandleValue(userHandleRef.current);

            const isEncryptedEnvelope = Boolean(e2eeVersion && rawText.startsWith('vybe:e2ee:'));
            const initialDisplayText = isEncryptedEnvelope ? 'Decrypting message...' : rawText;

            const wsRecord: IncomingSyncDirectMessage = {
              id: msgId,
              threadId,
              conversationId: threadId,
              senderUid,
              senderHandle,
              recipientUid,
              recipientHandle,
              text: initialDisplayText,
              messageType: mType,
              deliveryStatus,
              readStatus: deliveryStatus === 'read',
              deliveredAt: typeof p.deliveredAt === 'string' ? p.deliveredAt : undefined,
              readAt: typeof p.readAt === 'string' ? p.readAt : undefined,
              mediaUrl,
              mimeType,
              fileName,
              fileSize,
              durationSec,
              clientRequestId: clientReqId,
              e2eeEncrypted: Boolean(e2eeVersion),
              e2eeVersion,
              e2eeSenderPubJwk,
              e2eeIv,
              e2eeMac,
              createdAt: createdAtIso,
              createdAtMs,
            };

            mergeDirectMessagesIntoThreads([wsRecord], myUid, userHandleRef.current);
            void enrichMissingThreadProfiles([
              {
                peerUid: isFromSelf ? recipientUid : senderUid,
                handle: isFromSelf ? recipientHandle : senderHandle,
              },
            ]);
            if (authUser && !isFromSelf) {
              void acknowledgeIncomingMessages(authUser, [wsRecord]);
            }

            if (isEncryptedEnvelope && myUid && authUser) {
              void (async () => {
                const peerHandle = isFromSelf ? recipientHandle : senderHandle;
                const peerUid = isFromSelf ? recipientUid : senderUid;
                const peerBundle = isFromSelf
                  ? await fetchPeerE2eeKey(
                      peerHandle,
                      async () => authUser.getIdToken(),
                      false,
                      peerUid
                    )
                  : null;
                const dec = await decryptDmTextWithKey({
                  myUid,
                  cipherText: rawText,
                  isMe: isFromSelf,
                  e2eeSenderPubJwk,
                  e2eeIv,
                  peerPublicKeyJwk: peerBundle?.publicKeyJwk,
                });
                mergeDirectMessagesIntoThreads(
                  [
                    {
                      ...wsRecord,
                      text: dec.text,
                      e2eeEncrypted: true,
                      e2eeDecryptFailed: dec.failed,
                    },
                  ],
                  myUid,
                  userHandleRef.current
                );
              })();
            }
          }
        } catch {
          // Ignore malformed WS events
        }
      };

      socket.onclose = () => {
        setWsSocket((prev) => (prev === socket ? null : prev));
        if (!closedByCleanup) {
          reconnectTimer = window.setTimeout(connectWs, 3500);
        }
      };
    };

    connectWs();
    return () => {
      closedByCleanup = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      setWsSocket(null);
    };
  }, [pushSystemOsNotification, showToast]);

  const registeredThreadKey = threads.map((t) => t.id).join(',');

  useEffect(() => {
    if (!wsSocket || wsSocket.readyState !== WebSocket.OPEN || !fbUser) return;
    let active = true;
    const registerChat = async () => {
      const token = await fbUser.getIdToken().catch(() => null);
      if (!active || !token || wsSocket.readyState !== WebSocket.OPEN) return;
      wsSocket.send(
        JSON.stringify({
          type: 'chat:register',
          payload: {
            threadIds: threadsRef.current.map((t) => t.id),
            token,
          },
        })
      );
    };
    void registerChat();
    return () => {
      active = false;
    };
  }, [wsSocket, fbUser, user.handle, registeredThreadKey]);

  // 5. Web Audio Synth Engine & Uploaded Phone Music Sync
  const activePost = useMemo(
    () => posts.find((p) => p.id === activePostId) ?? posts[0],
    [posts, activePostId]
  );
  const lastAudioPostIdRef = useRef<string | null>(null);

  useEffect(() => {
    setActivePhoneAudioUrl(null);
  }, [activePostId]);

  useEffect(() => {
    const audioEl = phoneAudioRef.current;
    const postSwitched = lastAudioPostIdRef.current !== activePost?.id;
    lastAudioPostIdRef.current = activePost?.id ?? null;

    if (postSwitched && audioEl) {
      audioEl.pause();
      try {
        audioEl.currentTime = 0;
      } catch {
        // ignore before metadata
      }
      vybeSoundEngine.stop();
    }

    const isTabVisible =
      typeof document === 'undefined' || document.visibilityState === 'visible';
    const shouldPlayOnHome =
      activeSection === 'home' &&
      soundEnabled &&
      feedMode !== 'live' &&
      !feedActivePostPaused &&
      !createModalOpen &&
      !globalSearchOpen &&
      isTabVisible;

    if (!shouldPlayOnHome) {
      if (audioEl) {
        audioEl.pause();
      }
      vybeSoundEngine.stop();
      return;
    }

    const matchedStoredSound = storedSounds.find(
      (s) =>
        s.moderationStatus !== 'removed' &&
        ((activePost?.soundId && s.id === activePost.soundId) ||
          s.label === activePost?.sound ||
          s.title === activePost?.sound)
    );
    const resolvedAudioUrl =
      activePhoneAudioUrl ||
      activePost?.soundUrl ||
      matchedStoredSound?.audioUrl ||
      (activePost?.soundId ? `/api/sounds/file/${activePost.soundId}` : null) ||
      null;

    const musicVol = Math.max(
      0,
      Math.min(1, typeof activePost?.musicVolume === 'number' ? activePost.musicVolume : 0.85)
    );

    if (resolvedAudioUrl && audioEl) {
      vybeSoundEngine.stop();
      const switchedTrack =
        audioEl.src !== resolvedAudioUrl &&
        (!resolvedAudioUrl.startsWith('blob:') ? !audioEl.src.endsWith(resolvedAudioUrl) : true);
      if (switchedTrack) {
        audioEl.src = resolvedAudioUrl;
      }
      if ((switchedTrack || postSwitched) && typeof activePost?.soundStartSec === 'number' && activePost.soundStartSec > 0) {
        try {
          audioEl.currentTime = activePost.soundStartSec;
        } catch {
          // ignore before metadata
        }
      }
      audioEl.volume = musicVol;
      if (musicVol === 0) {
        audioEl.pause();
      } else {
        void audioEl.play().catch(() => {
          // Playback waiting for user gesture
        });
      }
      return;
    }

    if (audioEl) {
      audioEl.pause();
    }

    if (musicVol === 0) {
      vybeSoundEngine.stop();
      return;
    }

    const themeIdx = resolveThemeIndexForSound(
      activePost?.sound,
      activePost?.themeIndex ?? 0
    );
    vybeSoundEngine.setVolume(musicVol);
    vybeSoundEngine.start(themeIdx, musicVol);
  }, [
    soundEnabled,
    activeSection,
    feedMode,
    feedActivePostPaused,
    createModalOpen,
    globalSearchOpen,
    activePost?.id,
    activePost?.themeIndex,
    activePost?.sound,
    activePost?.soundId,
    activePost?.soundUrl,
    activePost?.soundStartSec,
    activePost?.musicVolume,
    activePhoneAudioUrl,
    storedSounds,
  ]);

  // Strict lifecycle cleanup on tab hide / close / unmount
  useEffect(() => {
    const stopAllHomeAudio = () => {
      if (phoneAudioRef.current) {
        phoneAudioRef.current.pause();
      }
      vybeSoundEngine.stop();
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        stopAllHomeAudio();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', stopAllHomeAudio);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', stopAllHomeAudio);
      stopAllHomeAudio();
    };
  }, []);

  // 5b. Track active video watch time in minutes while watching Home Feed
  useEffect(() => {
    if (activeSection !== 'home' || feedMode === 'live' || !activePostId) return;
    const timer = window.setInterval(() => {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === activePostId
            ? { ...p, watchTimeMinutes: (p.watchTimeMinutes ?? 0) + 0.25 }
            : p
        )
      );
    }, 15000);
    return () => window.clearInterval(timer);
  }, [activeSection, feedMode, activePostId]);

  const blockedHandles = useMemo(() => {
    const out = new Set<string>();
    for (const f of contentFeedback) {
      const h = (f.targetHandle || f.targetId || '').trim().toLowerCase();
      if (f.action === 'block' && h) {
        out.add(h);
      }
    }
    for (const m of matchCandidates) {
      if (m.status === 'blocked' && m.handle) {
        out.add(m.handle.trim().toLowerCase());
      }
    }
    return Array.from(out);
  }, [contentFeedback, matchCandidates]);

  const hiddenCreatorHandles = useMemo(() => {
    const out = new Set<string>();
    for (const f of contentFeedback) {
      const h = (f.targetHandle || f.targetId || '').trim().toLowerCase();
      if (f.action === 'hide_creator' && h) {
        out.add(h);
      }
    }
    return Array.from(out);
  }, [contentFeedback]);

  const notInterestedVideoIds = useMemo(() => {
    const out = new Set<string>();
    for (const f of contentFeedback) {
      if (f.action === 'not_interested' && f.targetType === 'video' && f.targetId) {
        out.add(f.targetId);
      }
    }
    return out;
  }, [contentFeedback]);

  const skippedCandidateIds = useMemo(() => {
    const out = new Set<string>();
    for (const f of contentFeedback) {
      if (f.action === 'skip' && f.targetId) {
        out.add(f.targetId);
      }
    }
    return out;
  }, [contentFeedback]);

  const visibleFeedPosts = useMemo(() => {
    const blockedSet = new Set(blockedHandles.map((h) => h.trim().toLowerCase().replace(/^@+/, '')));
    const hiddenSet = new Set(hiddenCreatorHandles.map((h) => h.trim().toLowerCase().replace(/^@+/, '')));
    const followedSet = new Set(
      followedHandles.map((h) => h.trim().toLowerCase().replace(/^@+/, ''))
    );
    const seenIds = new Set<string>();
    const filtered: VybePost[] = [];

    for (const p of posts) {
      if (p.status !== 'published' || !p.id || seenIds.has(p.id)) continue;
      if (p.isPrivate && !p.isMine) continue;
      const h = p.handle.trim().toLowerCase().replace(/^@+/, '');
      if (blockedSet.has(h) || hiddenSet.has(h)) continue;
      if (notInterestedVideoIds.has(p.id)) continue;
      seenIds.add(p.id);
      filtered.push(
        followsHydrated ? { ...p, followed: followedSet.has(h) } : p
      );
    }

    return filtered;
  }, [
    posts,
    blockedHandles,
    hiddenCreatorHandles,
    notInterestedVideoIds,
    followsHydrated,
    followedHandles,
  ]);

  const visibleMatchCandidates = useMemo(() => {
    const blockedSet = new Set(blockedHandles);
    const hiddenSet = new Set(hiddenCreatorHandles);
    return matchCandidates.filter((c) => {
      if (c.status === 'blocked') return false;
      const h = c.handle.trim().toLowerCase();
      if (blockedSet.has(h) || hiddenSet.has(h)) return false;
      if (skippedCandidateIds.has(c.id)) return false;
      return true;
    });
  }, [matchCandidates, blockedHandles, hiddenCreatorHandles, skippedCandidateIds]);

  const emitRecommendationEvent = useCallback(
    (
      surface: 'foryou' | 'discover_creators' | 'match' | 'music' | 'search',
      itemType: 'video' | 'creator' | 'match' | 'sound',
      eventType:
        | 'impression'
        | 'click'
        | 'watch_complete'
        | 'like'
        | 'save'
        | 'follow'
        | 'connect'
        | 'not_interested'
        | 'hide_creator'
        | 'skip',
      itemId: string,
      category?: string
    ) => {
      if (!itemId) return;
      void (async () => {
        try {
          const token = fbUser ? await fbUser.getIdToken().catch(() => null) : null;
          await fetch('/api/recommendations/event', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ surface, itemType, eventType, itemId, category }),
          });
        } catch {
          // telemetry must never interrupt UI
        }
      })();
    },
    [fbUser]
  );

  const syncWatchHistoryServer = useCallback(
    (post: VybePost, watchedSeconds: number, completed: boolean) => {
      if (!fbUser || discoveryPrefs.watchHistoryPaused) return;
      const now = Date.now();
      const prevSync = lastWatchSyncAtRef.current[post.id] || 0;
      if (!completed && now - prevSync < 3500) return;
      lastWatchSyncAtRef.current[post.id] = now;

      void (async () => {
        try {
          const token = await fbUser.getIdToken();
          const res = await fetch('/api/watch-history', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              postId: post.id,
              creatorUid: post.authorUid,
              creatorHandle: post.handle,
              creatorName: post.authorName,
              caption: post.caption,
              category: post.category,
              sound: post.sound,
              soundId: post.soundId,
              posterUrl: post.posterUrl || (post.mediaType === 'image' ? post.mediaUrl : ''),
              mediaUrl: post.mediaUrl,
              mediaType: post.mediaType,
              durationSec: watchedSeconds,
              completed,
            }),
          });
          if (!res.ok) return;
          const data = (await res.json()) as { entry?: WatchHistoryEntry };
          if (data.entry) {
            setWatchHistory((prev) => [
              data.entry!,
              ...prev.filter((w) => w.id !== data.entry!.id && w.postId !== data.entry!.postId),
            ].slice(0, 60));
            setWatchHistoryTotal((t) => Math.max(t, 1));
          }
        } catch {
          // keep non-blocking
        }
      })();
    },
    [fbUser, discoveryPrefs.watchHistoryPaused]
  );

  const handleTrackWatchSeconds = useCallback(
    (postId: string, seconds: number) => {
      if (!postId || seconds <= 0) return;
      let targetPost: VybePost | undefined;
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          targetPost = p;
          return {
            ...p,
            watchTimeMinutes:
              Math.round(((p.watchTimeMinutes ?? 0) + seconds / 60) * 100) / 100,
            watchTimeScore: Math.min(
              100,
              Math.round((p.watchTimeScore ?? 80) + seconds * 0.2)
            ),
          };
        })
      );
      if (targetPost) {
        syncWatchHistoryServer(targetPost, seconds, false);
      }
    },
    [syncWatchHistoryServer]
  );

  const handleCompleteWatch = useCallback(
    (postId: string, watchedSeconds = 15) => {
      const target = posts.find((p) => p.id === postId);
      if (!target) return;
      syncWatchHistoryServer(target, Math.max(watchedSeconds, 5), true);
      emitRecommendationEvent('foryou', 'video', 'watch_complete', postId, target.category);
    },
    [posts, syncWatchHistoryServer, emitRecommendationEvent]
  );

  const handleRecordSearchQuery = useCallback(
    (queryText: string) => {
      const clean = queryText.trim();
      if (!clean || !fbUser) return;
      void fbUser
        .getIdToken()
        .then((token) =>
          fetch('/api/discovery/search-signal', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ query: clean }),
          })
        )
        .catch(() => {
          // non-blocking search signal
        });
    },
    [fbUser]
  );

  const handleSubmitDiscoveryFeedback = useCallback(
    async (payload: {
      targetType: DiscoveryFeedbackTargetType;
      targetId: string;
      targetHandle?: string;
      action: DiscoveryFeedbackAction;
      reason?: string;
    }) => {
      const resolvedHandle =
        payload.targetHandle ||
        (payload.targetType === 'creator' ? payload.targetId : '');
      const syntheticId = `fb_local_${payload.action}_${payload.targetId}`;
      const localRec: UserContentFeedbackRecord = {
        id: syntheticId,
        uid: fbUser?.uid || 'guest',
        targetType: payload.targetType,
        targetId: payload.targetId,
        targetHandle: resolvedHandle,
        action: payload.action,
        reason: payload.reason,
        createdAt: new Date().toISOString(),
      };
      setContentFeedback((prev) => [
        localRec,
        ...prev.filter(
          (f) => !(f.targetId.toLowerCase() === payload.targetId.toLowerCase() && f.action === payload.action)
        ),
      ]);

      if (!fbUser) return;
      try {
        const token = await fbUser.getIdToken();
        const res = await fetch('/api/discovery/feedback', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ ...payload, targetHandle: resolvedHandle }),
        });
        if (res.ok) {
          const data = (await res.json()) as { record?: UserContentFeedbackRecord };
          if (data.record) {
            setContentFeedback((prev) => [
              data.record!,
              ...prev.filter((f) => f.id !== syntheticId && f.id !== data.record!.id),
            ]);
          }
        }
      } catch {
        // optimistic state retained
      }
    },
    [fbUser]
  );

  const handleRemoveDiscoveryFeedback = useCallback(
    async (item: {
      id?: string;
      targetHandle?: string;
      action: DiscoveryFeedbackAction;
    }) => {
      const handleLower = (item.targetHandle || '').trim().toLowerCase();
      setContentFeedback((prev) =>
        prev.filter((f) => {
          if (item.id && f.id === item.id) return false;
          const fHandle = (f.targetHandle || f.targetId || '').trim().toLowerCase();
          return !(handleLower && fHandle === handleLower && f.action === item.action);
        })
      );
      if (item.action === 'block' && handleLower) {
        setMatchCandidates((prev) =>
          prev.map((m) =>
            m.handle.toLowerCase() === handleLower && m.status === 'blocked'
              ? { ...m, status: 'none' }
              : m
          )
        );
      }
      if (!fbUser) return;
      try {
        const token = await fbUser.getIdToken();
        await fetch('/api/discovery/feedback', {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(item),
        });
        showToast(`Restored ${item.targetHandle || 'item'}`, '✓');
      } catch {
        // ignore network error
      }
    },
    [fbUser, showToast]
  );

  const handleNotInterestedPost = useCallback(
    (post: VybePost) => {
      void handleSubmitDiscoveryFeedback({
        targetType: 'video',
        targetId: post.id,
        targetHandle: post.handle,
        action: 'not_interested',
        reason: post.category,
      });
      emitRecommendationEvent('foryou', 'video', 'not_interested', post.id, post.category);
      showToast('Got it — we will show fewer videos like this', '👎');
    },
    [handleSubmitDiscoveryFeedback, emitRecommendationEvent, showToast]
  );

  const handleHideCreator = useCallback(
    (rawHandle: string, displayName?: string) => {
      const cleanHandle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;
      void handleSubmitDiscoveryFeedback({
        targetType: 'creator',
        targetId: cleanHandle,
        targetHandle: cleanHandle,
        action: 'hide_creator',
        reason: displayName || cleanHandle,
      });
      emitRecommendationEvent('discover_creators', 'creator', 'hide_creator', cleanHandle);
      showToast(`Hid ${cleanHandle} from your discovery feeds`, '🙈');
    },
    [handleSubmitDiscoveryFeedback, emitRecommendationEvent, showToast]
  );

  const handleBlockAccount = useCallback(
    (rawHandle: string, displayName?: string) => {
      const cleanHandle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;
      void handleSubmitDiscoveryFeedback({
        targetType: 'creator',
        targetId: cleanHandle,
        targetHandle: cleanHandle,
        action: 'block',
        reason: displayName || cleanHandle,
      });
      setMatchCandidates((prev) =>
        prev.map((m) =>
          m.handle.toLowerCase() === cleanHandle.toLowerCase() ? { ...m, status: 'blocked' } : m
        )
      );
      setThreads((prev) =>
        prev.filter((t) => t.handle.toLowerCase() !== cleanHandle.toLowerCase())
      );
      emitRecommendationEvent('discover_creators', 'creator', 'hide_creator', cleanHandle);
      showToast(`Blocked ${cleanHandle}`, '🛡️');
    },
    [handleSubmitDiscoveryFeedback, emitRecommendationEvent, showToast]
  );

  const handleSkipMatchCandidate = useCallback(
    (candidate: MatchCandidate) => {
      void handleSubmitDiscoveryFeedback({
        targetType: 'match',
        targetId: candidate.id,
        targetHandle: candidate.handle,
        action: 'skip',
        reason: candidate.handle,
      });
      emitRecommendationEvent('match', 'match', 'skip', candidate.id);
      showToast(`Skipped ${candidate.handle}`, '⏭️');
    },
    [handleSubmitDiscoveryFeedback, emitRecommendationEvent, showToast]
  );

  const handleOpenWatchHistoryModal = useCallback(() => {
    setWatchHistoryModalOpen(true);
    if (!fbUser) return;
    setWatchHistoryLoading(true);
    void fbUser
      .getIdToken()
      .then((token) =>
        fetch('/api/watch-history?limit=50', {
          headers: { Authorization: `Bearer ${token}` },
        })
      )
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { entries?: WatchHistoryEntry[]; total?: number } | null) => {
        if (data && Array.isArray(data.entries)) {
          setWatchHistory(data.entries);
          setWatchHistoryTotal(data.total ?? data.entries.length);
        }
      })
      .finally(() => setWatchHistoryLoading(false));
  }, [fbUser]);

  const handleDeleteWatchHistoryEntry = useCallback(
    async (entryId: string) => {
      setWatchHistory((prev) => prev.filter((e) => e.id !== entryId));
      setWatchHistoryTotal((t) => Math.max(0, t - 1));
      if (!fbUser) return;
      try {
        const token = await fbUser.getIdToken();
        await fetch(`/api/watch-history/${encodeURIComponent(entryId)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // ignore network error
      }
    },
    [fbUser]
  );

  const handleClearWatchHistory = useCallback(async () => {
    setWatchHistory([]);
    setWatchHistoryTotal(0);
    if (!fbUser) {
      showToast('Watch history cleared', '🗑️');
      return;
    }
    try {
      const token = await fbUser.getIdToken();
      await fetch('/api/watch-history', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      showToast('Private watch history cleared', '🗑️');
    } catch {
      showToast('Could not clear watch history right now', '⚠️');
    }
  }, [fbUser]);

  const handleUpdateDiscoveryPrefs = useCallback(
    async (patch: Partial<DiscoveryPreferencesState>) => {
      setDiscoveryPrefs((prev) => ({ ...prev, ...patch }));
      if (!fbUser) {
        showToast('Discovery preferences updated', '✓');
        return;
      }
      setDiscoveryPrefsBusy(true);
      try {
        const token = await fbUser.getIdToken();
        const res = await fetch('/api/discovery/preferences', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(patch),
        });
        if (res.ok) {
          const data = (await res.json()) as { preferences?: DiscoveryPreferencesState };
          if (data.preferences) setDiscoveryPrefs(data.preferences);
        }
        showToast('Discovery preferences saved', '✓');
      } finally {
        setDiscoveryPrefsBusy(false);
      }
    },
    [fbUser]
  );

  const handleResetRecommendations = useCallback(async () => {
    setContentFeedback((prev) => prev.filter((f) => f.action === 'block'));
    forYouOffsetRef.current = 0;
    if (fbUser) {
      setDiscoveryPrefsBusy(true);
      try {
        const token = await fbUser.getIdToken();
        await fetch('/api/discovery/reset', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ keepBlocked: true }),
        });
      } finally {
        setDiscoveryPrefsBusy(false);
      }
    }
    showToast('Recommendations reset cleanly', '✨');
  }, [fbUser]);

  const handleLoadMoreForYou = useCallback(async () => {
    if (loadingMoreForYou) return;
    setLoadingMoreForYou(true);
    try {
      const token = fbUser ? await fbUser.getIdToken().catch(() => null) : null;
      const nextOffset = forYouOffsetRef.current + 12;
      const res = await fetch('/api/recommendations/feed', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          userInterests: user.interests,
          followedHandles,
          blockedHandles,
          offset: nextOffset,
          limit: 12,
          videos: visibleFeedPosts.map((p) => ({
            id: p.id,
            category: p.category,
            handle: p.handle,
            sound: p.sound,
            soundId: p.soundId,
            hashtags: p.hashtags,
            watchTimeScore: p.watchTimeScore,
            likes: p.likes,
            shares: p.shares,
            commentsCount: p.comments.length,
            saves: p.saves,
            liked: p.liked,
            saved: p.saved,
            reposted: p.reposted,
            followed: p.followed,
            publishedAt: p.publishedAt,
          })),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          ranked?: { id: string }[];
          hasMore?: boolean;
        };
        forYouOffsetRef.current = nextOffset;
        setHasMoreForYou(Boolean(data.hasMore));
      } else {
        setHasMoreForYou(false);
      }
    } catch {
      setHasMoreForYou(false);
    } finally {
      setLoadingMoreForYou(false);
    }
  }, [
    loadingMoreForYou,
    fbUser,
    user.interests,
    followedHandles,
    blockedHandles,
    visibleFeedPosts,
  ]);

  const handleRegisterView = useCallback(
    (postId: string) => {
      if (!postId) return;
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          const nextViews = (p.views ?? 0) + 1;
          if (fbUser?.emailVerified && !isSeedPostId(postId)) {
            void updateVideoMetricsIfRemote(postId, { viewsCount: nextViews });
          }
          return { ...p, views: nextViews };
        })
      );
      void fetch(`/api/social/posts/${encodeURIComponent(postId)}/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'view' }),
      }).catch(() => {
        // Seed posts may not live on server store
      });
    },
    [fbUser]
  );

  const handleToggleFavoriteGift = useCallback((giftId: string) => {
    setFavoriteGiftIds((prev) => {
      const next = prev.includes(giftId)
        ? prev.filter((id) => id !== giftId)
        : [giftId, ...prev];
      try {
        localStorage.setItem('vybe_favorite_gifts', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleAuthErrorDisplay = (
    err: unknown,
    mode: 'signin' | 'signup' | 'reset' | 'google'
  ): string => {
    const formatted = formatFirebaseAuthError(err, { mode });
    setAuthUnauthorizedDomainError(formatted.isUnauthorizedDomain);
    setAuthError(formatted.message);
    return formatted.message;
  };

  // Auth Actions
  const handlePhoneEmailAuth = async (emailHint?: string) => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthUnauthorizedDomainError(false);
    try {
      await ensureAuthPersistence();
      const provider = createGoogleSignInProvider(emailHint);
      await signInWithPopup(auth, provider);
      try {
        localStorage.setItem('vybe_terms_accepted_v1', 'true');
      } catch {
        // ignore storage restrictions
      }
      setUser((prev) => ({ ...prev, ageVerified: true }));
      setAuthModalOpen(false);
      showToast('Signed in with Google!', '🎉');
    } catch (err) {
      handleAuthErrorDisplay(err, 'google');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailLogin = async (email: string, password: string) => {
    const cleanEmail = email.trim();
    setAuthLoading(true);
    setAuthError(null);
    setAuthUnauthorizedDomainError(false);
    try {
      await ensureAuthPersistence();
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      try {
        localStorage.setItem('vybe_terms_accepted_v1', 'true');
      } catch {
        // ignore storage restrictions
      }
      setUser((prev) => ({ ...prev, ageVerified: true }));
      setAuthModalOpen(false);
      if (!cred.user.emailVerified) {
        showToast('Signed in! Verify your email to unlock full cloud sync.', '✉️');
      } else {
        showToast('Welcome back to VYBE CONNECT!', '🎉');
      }
    } catch (err) {
      handleAuthErrorDisplay(err, 'signin');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailRegister = async (
    email: string,
    password: string,
    displayName?: string
  ) => {
    const cleanEmail = email.trim();
    const cleanDisplayName = displayName?.trim().slice(0, 60) || '';
    setAuthLoading(true);
    setAuthError(null);
    setAuthUnauthorizedDomainError(false);
    try {
      await ensureAuthPersistence();
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      if (cleanDisplayName) {
        try {
          await updateProfile(cred.user, { displayName: cleanDisplayName });
          await cred.user.reload();
        } catch {
          // Non-fatal if profile name update fails
        }
      }
      let verificationSent = false;
      try {
        await sendEmailVerification(cred.user);
        verificationSent = true;
      } catch {
        // Non-fatal if verification email throttled
      }
      try {
        localStorage.setItem('vybe_terms_accepted_v1', 'true');
      } catch {
        // ignore storage restrictions
      }
      const syncedUser = auth.currentUser || cred.user;
      setFbUser(syncedUser);
      if (cleanDisplayName) {
        setUser((prev) => ({
          ...prev,
          name: cleanDisplayName,
          ageVerified: true,
        }));
      } else {
        setUser((prev) => ({ ...prev, ageVerified: true }));
      }
      setAuthModalOpen(false);
      showToast(
        verificationSent
          ? 'Account created! Check your inbox to verify your email.'
          : 'Account created! Tap Resend Email in the top banner to verify.',
        '✉️'
      );
    } catch (err) {
      handleAuthErrorDisplay(err, 'signup');
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePasswordReset = async (
    email: string
  ): Promise<{ ok: boolean; message: string }> => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { ok: false, message: 'Please enter a valid email address.' };
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      const msg = `Password reset link sent to ${cleanEmail}. Check your inbox and spam folder.`;
      showToast('Password reset link sent!', '✉️');
      return { ok: true, message: msg };
    } catch (err) {
      const formatted = formatFirebaseAuthError(err, { mode: 'reset' });
      if (formatted.code === 'auth/user-not-found') {
        const msg = `If an account exists for ${cleanEmail}, a password reset link has been sent.`;
        return { ok: true, message: msg };
      }
      return { ok: false, message: formatted.message };
    }
  };

  const handleResendEmailVerification = async () => {
    const current = auth.currentUser || fbUser;
    if (!current) return;
    try {
      await sendEmailVerification(current);
      showToast(`Verification link sent to ${current.email || 'your email'}!`, '✉️');
    } catch (err) {
      const formatted = formatFirebaseAuthError(err, { mode: 'signin' });
      showToast(formatted.message, '⏳');
    }
  };

  const handleCheckEmailVerification = useCallback(
    async (silent = false) => {
      const current = auth.currentUser || fbUser;
      if (!current) return;
      try {
        await current.reload();
        const refreshed = auth.currentUser || current;
        if (refreshed.emailVerified) {
          await refreshed.getIdToken(true);
          setNeedsEmailVerification(false);
          setFbUser(refreshed);
          try {
            const ensured = await ensureUserDocuments(refreshed, '1.0');
            setUser((prev) => ({
              ...prev,
              ...ensured.profilePatch,
              uid: refreshed.uid,
              avatarUrl:
                ensured.profilePatch.avatarUrl ||
                getSavedProfileAvatar(refreshed.uid) ||
                prev.avatarUrl,
            }));
            applyFirestoreWalletSnapshot(refreshed.uid, ensured.wallet);
          } catch {
            // Firestore sync best-effort if offline
          }
          await refreshServerWallet(refreshed);
          showToast('Email verified! Your cloud account is synced.', '✅');
        } else if (!silent) {
          showToast('Not verified yet—check your inbox or spam folder.', '📩');
        }
      } catch {
        if (!silent) {
          showToast('Unable to check verification status right now. Try again.', '⚠️');
        }
      }
    },
    [fbUser, applyFirestoreWalletSnapshot, refreshServerWallet, showToast]
  );

  // Automatically re-check email verification when the user switches back from their inbox
  const lastVerificationCheckRef = useRef(0);
  useEffect(() => {
    if (!needsEmailVerification || !fbUser) return;
    const onFocusCheck = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastVerificationCheckRef.current < 10_000) return;
      lastVerificationCheckRef.current = now;
      void handleCheckEmailVerification(true);
    };
    window.addEventListener('focus', onFocusCheck);
    document.addEventListener('visibilitychange', onFocusCheck);
    return () => {
      window.removeEventListener('focus', onFocusCheck);
      document.removeEventListener('visibilitychange', onFocusCheck);
    };
  }, [needsEmailVerification, fbUser, handleCheckEmailVerification]);

  const handleSignOut = async () => {
    authSyncSeqRef.current += 1;
    unsubWalletRef.current?.();
    unsubWalletRef.current = null;
    walletSyncRef.current.reset();
    setAuthError(null);
    setAuthUnauthorizedDomainError(false);
    setNeedsEmailVerification(false);
    setFbUser(null);
    clearWorkspaceAccessToken();
    setBiometricStatus(DEFAULT_BIOMETRIC_STATUS);
    setLoginBiometricUnlocked(false);
    setBiometricSetupOpen(false);
    setGuestViewingLegal(false);
    await signOut(auth);
    showToast('Signed out safely', '👋');
  };

  // PayPal (Preferred) & Paystack Checkout Starter (Strict backend verification, zero fake credits)
  const handleStartCheckout = async (
    packageId: string,
    kind: 'coin_package' | 'subscription',
    provider: 'paystack' | 'paypal' = 'paypal',
    options?: { customAmountUsd?: number; customAmountKes?: number }
  ) => {
    if (!fbUser) {
      setTopUpOpen(false);
      setAuthModalOpen(true);
      showToast(
        `Please sign in first to proceed with ${
          provider === 'paypal' ? 'PayPal' : 'Paystack'
        } checkout.`,
        '🔐'
      );
      return;
    }

    setCheckoutLoading(true);
    try {
      const token = await fbUser.getIdToken();
      let biometricProof: string | null = null;
      if (biometricStatus.enabled && biometricStatus.protectDeposit) {
        biometricProof = await requestBiometricProof(
          'deposit',
          'Authorize Wallet Deposit',
          `Confirm biometrics or Security PIN before launching ${
            provider === 'paypal' ? 'PayPal' : 'Paystack'
          } checkout.`
        );
        if (!biometricProof) {
          showToast('Deposit cancelled — biometric confirmation required.', '🛡️');
          return;
        }
      }

      const checkoutBody = {
        packageId,
        kind,
        ...(options?.customAmountUsd !== undefined
          ? { customAmountUsd: options.customAmountUsd }
          : {}),
        ...(options?.customAmountKes !== undefined
          ? { customAmountKes: options.customAmountKes }
          : {}),
      };

      const runCheckoutRequest = async (proofToken: string | null) => {
        const endpoint =
          provider === 'paypal'
            ? '/api/payments/paypal/initialize'
            : '/api/payments/paystack/initialize';
        const res = await fetch(endpoint, {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            ...(proofToken ? { 'X-Biometric-Proof': proofToken } : {}),
          },
          body: JSON.stringify(checkoutBody),
        });
        const rawText = await res.text();
        const contentType = res.headers.get('content-type') || '';
        let data: {
          success?: boolean;
          orderId?: string;
          approvalUrl?: string;
          approveUrl?: string;
          authorizationUrl?: string;
          authorization_url?: string;
          reference?: string;
          error?: string;
          code?: string;
        } = {};
        try {
          data = rawText ? (JSON.parse(rawText) as typeof data) : {};
        } catch {
          const looksLikeHtml =
            contentType.includes('text/html') || /^\s*</.test(rawText);
          const titleMatch = rawText.match(/<title>([^<]{1,80})<\/title>/i);
          const pageTitle = titleMatch?.[1]?.trim();
          data = {
            success: false,
            error: looksLikeHtml
              ? res.url.includes('__cookie_check') || res.url.includes('applet-auth-bridge')
                ? 'Preview session cookie expired before reaching the backend. Please reload the page and try PayPal again.'
                : `Checkout endpoint returned HTML (${pageTitle || 'unexpected page'}, HTTP ${res.status}). Refresh the page or verify backend configuration.`
              : `Unexpected server response (HTTP ${res.status}) while initializing checkout.`,
          };
        }
        return { res, data };
      };

      let { res, data } = await runCheckoutRequest(biometricProof);
      if ((res.status === 403 || res.status === 428) && data.code === 'BIOMETRIC_REQUIRED') {
        const latestBio = await fetchBiometricStatus(token);
        setBiometricStatus(latestBio);
        const retryProof = await requestBiometricProof(
          'deposit',
          'Authorize Wallet Deposit',
          `Biometric confirmation is required by your security settings before ${
            provider === 'paypal' ? 'PayPal' : 'Paystack'
          } checkout.`
        );
        if (!retryProof) {
          showToast('Deposit cancelled — biometric confirmation required.', '🛡️');
          return;
        }
        ({ res, data } = await runCheckoutRequest(retryProof));
      }

      const redirectUrl =
        provider === 'paypal'
          ? data.approvalUrl || data.approveUrl
          : data.authorization_url || data.authorizationUrl;
      let hasValidRedirect = Boolean(redirectUrl && /^https:\/\//i.test(redirectUrl));
      if (hasValidRedirect && redirectUrl && provider === 'paypal') {
        try {
          const parsedHost = new URL(redirectUrl).hostname.toLowerCase();
          hasValidRedirect =
            parsedHost === 'paypal.com' || parsedHost.endsWith('.paypal.com');
        } catch {
          hasValidRedirect = false;
        }
      }
      if (
        !res.ok ||
        (provider === 'paypal' && data.success === false) ||
        !hasValidRedirect ||
        !redirectUrl
      ) {
        const errMsg =
          data.error ||
          (provider === 'paypal'
            ? 'PayPal checkout is temporarily unavailable. Check credentials or use Paystack.'
            : 'Paystack checkout is temporarily unavailable. Check credentials or use PayPal.');
        setPaymentStatusBanner({
          status: 'failed',
          provider,
          reference: data.reference,
          title: `${provider === 'paypal' ? 'PayPal' : 'Paystack'} Initialization Failed`,
          message: errMsg,
        });
        showToast(errMsg, '💳');
        await refreshServerWallet(fbUser);
        return;
      }

      if (provider === 'paypal' && window.top && window.top !== window.self) {
        try {
          window.top.location.href = redirectUrl;
          return;
        } catch {
          // Fall back to current frame navigation when top-frame access is restricted
        }
      }
      window.location.href = redirectUrl;
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Network error';
      console.error(`[Checkout] ${provider} initialization error:`, reason);
      const fallbackMsg = `Unable to initialize ${
        provider === 'paypal' ? 'PayPal' : 'Paystack'
      } checkout right now.`;
      setPaymentStatusBanner({
        status: 'failed',
        provider,
        title: `${provider === 'paypal' ? 'PayPal' : 'Paystack'} Initialization Failed`,
        message: fallbackMsg,
      });
      showToast(fallbackMsg, '⚠️');
    } finally {
      setCheckoutLoading(false);
    }
  };

  // VYBE+ (Vybe Premium) Benefit & Lifecycle Handlers
  const handleCancelPremium = useCallback(
    async (reason?: string): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser) {
        setAuthModalOpen(true);
        return { ok: false, error: 'Please sign in first.' };
      }
      try {
        const token = await fbUser.getIdToken();
        const res = await fetch('/api/premium/cancel', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ reason }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          subscription?: UserSubscriptionState;
        };
        if (!res.ok || !data.ok) {
          const err = data.error || 'Unable to cancel auto-renewal.';
          showToast(err, '⚠️');
          return { ok: false, error: err };
        }
        if (data.subscription) {
          setPremiumState(data.subscription);
        }
        showToast('Auto-renewal canceled. Benefits remain active until period end.', '🛡️');
        return { ok: true };
      } catch {
        showToast('Network error canceling subscription.', '⚠️');
        return { ok: false, error: 'Network error canceling subscription.' };
      }
    },
    [fbUser, showToast]
  );

  const handleRestorePremium = useCallback(async (): Promise<{
    ok: boolean;
    message?: string;
  }> => {
    if (!fbUser) {
      setAuthModalOpen(true);
      return { ok: false, message: 'Sign in to restore VYBE+ purchases.' };
    }
    try {
      const token = await fbUser.getIdToken();
      const res = await fetch('/api/premium/restore', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        restored?: boolean;
        message?: string;
        subscription?: UserSubscriptionState;
      };
      if (data.subscription) {
        setPremiumState(data.subscription);
        setUser((prev) => ({
          ...prev,
          subscriptionTier:
            data.subscription!.entitlements.isActive && data.subscription!.planId
              ? data.subscription!.planId
              : 'free',
        }));
      }
      const msg = data.message || 'Membership status synced from verified receipts.';
      showToast(msg, data.restored ? '👑' : 'ℹ️');
      return { ok: Boolean(data.restored), message: msg };
    } catch {
      showToast('Unable to restore purchases right now.', '⚠️');
      return { ok: false, message: 'Unable to reach restore endpoint.' };
    }
  }, [fbUser, showToast]);

  const handleUpdatePremiumPreferences = useCallback(
    async (patch: Partial<PremiumUserPreferences>): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser) {
        setAuthModalOpen(true);
        return { ok: false, error: 'Please sign in first.' };
      }
      try {
        const token = await fbUser.getIdToken();
        const res = await fetch('/api/premium/preferences', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(patch),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          subscription?: UserSubscriptionState;
        };
        if (!res.ok || !data.ok) {
          const err = data.error || 'VYBE+ membership required to update customization.';
          showToast(err, '👑');
          return { ok: false, error: err };
        }
        if (data.subscription) {
          setPremiumState(data.subscription);
        }
        showToast('VYBE+ customization saved', '✨');
        return { ok: true };
      } catch {
        showToast('Unable to save VYBE+ preferences.', '⚠️');
        return { ok: false, error: 'Network error saving preferences.' };
      }
    },
    [fbUser, showToast]
  );

  const handleMarkPremiumNotificationsRead = useCallback(async () => {
    if (!fbUser) return;
    try {
      const token = await fbUser.getIdToken();
      const res = await fetch('/api/premium/notifications/read', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { subscription?: UserSubscriptionState };
      if (data.subscription) {
        setPremiumState(data.subscription);
      }
    } catch {
      // ignore non-critical notification read error
    }
  }, [fbUser]);

  const handleConsumeDiscoverBoost = useCallback(
    async (opts: { sessionId?: string; targetFilter?: string }) => {
      if (!fbUser) {
        setAuthModalOpen(true);
        return { ok: false, error: 'Please sign in to boost Discover.' };
      }
      try {
        const token = await fbUser.getIdToken();
        const clientRequestId = `boost_${fbUser.uid.slice(0, 6)}_${Date.now()}_${Math.random()
          .toString(36)
          .slice(2, 7)}`;
        const res = await fetch('/api/premium/discover-boost', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            clientRequestId,
            sessionId: opts.sessionId,
            targetFilter: opts.targetFilter,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          duplicate?: boolean;
          boostType?: 'free' | 'premium';
          quota?: UserSubscriptionState['boostQuota'];
          subscription?: UserSubscriptionState;
          error?: string;
        };
        if (data.subscription) {
          setPremiumState(data.subscription);
        } else if (data.quota) {
          setPremiumState((prev) => (prev ? { ...prev, boostQuota: data.quota! } : prev));
        }
        if (!res.ok || !data.ok) {
          const err = data.error || 'Daily Discover boost limit reached.';
          showToast(err, '⚡');
          return { ok: false, error: err, quota: data.quota };
        }
        showToast(
          data.boostType === 'premium'
            ? `VYBE+ Discover Boost applied (${data.quota?.remainingToday ?? 0} left today)`
            : `Free daily Discover Boost used (${data.quota?.remainingToday ?? 0} left today)`,
          '⚡'
        );
        return {
          ok: true,
          duplicate: Boolean(data.duplicate),
          boostType: data.boostType,
          quota: data.quota,
        };
      } catch {
        showToast('Unable to apply Discover boost right now.', '⚠️');
        return { ok: false, error: 'Network error applying Discover boost.' };
      }
    },
    [fbUser, showToast]
  );

  const handleUpdateCommunityTheme = useCallback(
    (
      communityId: string,
      theme: NonNullable<CommunityItem['premiumTheme']>,
      spotlight?: string
    ) => {
      if (!premiumState?.entitlements.communityPremium) {
        showToast('Upgrade to VYBE+ to customize community organizer themes.', '👑');
        return;
      }
      setCommunities((prev) => {
        const next = prev.map((c) =>
          c.id === communityId
            ? {
                ...c,
                premiumTheme: theme,
                ...(spotlight !== undefined ? { premiumSpotlight: spotlight } : {}),
              }
            : c
        );
        try {
          const map: Record<
            string,
            { premiumTheme?: CommunityItem['premiumTheme']; premiumSpotlight?: string }
          > = {};
          for (const item of next) {
            if (item.premiumTheme || item.premiumSpotlight) {
              map[item.id] = {
                premiumTheme: item.premiumTheme,
                premiumSpotlight: item.premiumSpotlight,
              };
            }
          }
          localStorage.setItem('vybe_community_themes_v1', JSON.stringify(map));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
      showToast('Community VYBE+ organizer theme updated!', '🎨');
    },
    [premiumState?.entitlements.communityPremium, showToast]
  );

  // Feed Interactions
  const handleToggleLike = (postId: string) => {
    let shouldSyncLike = false;
    let deltaForOwnPost = 0;
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const nextLiked = !p.liked;
        shouldSyncLike = nextLiked;
        const delta = nextLiked ? 1 : -1;
        if (p.isMine || (fbUser?.uid && p.authorUid === fbUser.uid)) {
          deltaForOwnPost = delta;
        }
        const nextLikes = Math.max(0, p.likes + delta);
        if (fbUser?.emailVerified && !isSeedPostId(postId)) {
          void updateVideoMetricsIfRemote(postId, { likesCount: nextLikes });
        }
        return { ...p, liked: nextLiked, likes: nextLikes };
      })
    );
    if (deltaForOwnPost !== 0) {
      setUser((prev) => {
        const currentNumeric = Number(prev.likesCount);
        if (!Number.isNaN(currentNumeric)) {
          return {
            ...prev,
            likesCount: formatNumber(Math.max(0, currentNumeric + deltaForOwnPost)),
          };
        }
        return prev;
      });
    }
    if (shouldSyncLike) {
      void fetch(`/api/social/posts/${encodeURIComponent(postId)}/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'like' }),
      }).catch(() => {
        // ignore if seed post
      });
    }
  };

  const handleDoubleTapLike = (postId: string) => {
    let shouldSyncLike = false;
    let isOwnPost = false;
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId || p.liked) return p;
        shouldSyncLike = true;
        if (p.isMine || (fbUser?.uid && p.authorUid === fbUser.uid)) {
          isOwnPost = true;
        }
        const nextLikes = p.likes + 1;
        if (fbUser?.emailVerified && !isSeedPostId(postId)) {
          void updateVideoMetricsIfRemote(postId, { likesCount: nextLikes });
        }
        return { ...p, liked: true, likes: nextLikes };
      })
    );
    if (isOwnPost) {
      setUser((prev) => {
        const currentNumeric = Number(prev.likesCount);
        if (!Number.isNaN(currentNumeric)) {
          return {
            ...prev,
            likesCount: formatNumber(Math.max(0, currentNumeric + 1)),
          };
        }
        return prev;
      });
    }
    if (shouldSyncLike) {
      void fetch(`/api/social/posts/${encodeURIComponent(postId)}/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'like' }),
      }).catch(() => {
        // ignore if seed post
      });
    }
  };

  const handleToggleSave = (postId: string) => {
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const nextSaved = !p.saved;
        const nextSaves = p.saves + (nextSaved ? 1 : -1);
        if (fbUser?.emailVerified && !isSeedPostId(postId)) {
          void updateVideoMetricsIfRemote(postId, { savesCount: nextSaves });
        }
        showToast(nextSaved ? 'Saved to Profile bookmarks' : 'Removed from Saved', '🔖');
        return { ...p, saved: nextSaved, saves: nextSaves };
      })
    );
  };

  const handleToggleRepost = (postId: string) => {
    let addedRepost = false;
    setPosts((prev) => {
      const nextPosts = prev.map((p) => {
        if (p.id !== postId) return p;
        const nextReposted = !p.reposted;
        addedRepost = nextReposted;
        const nextReposts = Math.max(0, (p.reposts ?? 0) + (nextReposted ? 1 : -1));
        return { ...p, reposted: nextReposted, reposts: nextReposts };
      });
      try {
        const ids = nextPosts.filter((p) => p.reposted).map((p) => p.id);
        localStorage.setItem(
          `vybe_reposted_v1_${fbUser?.uid || 'guest'}`,
          JSON.stringify(ids)
        );
      } catch {
        // ignore storage error
      }
      return nextPosts;
    });
    showToast(
      addedRepost ? 'Reposted to your Profile' : 'Removed from Profile Reposts',
      '🔁'
    );
    if (addedRepost) {
      void fetch(`/api/social/posts/${encodeURIComponent(postId)}/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'repost' }),
      }).catch(() => {
        // ignore if seed post
      });
    }
  };

  const handleToggleFollowByHandle = (rawHandle: string, explicitDesired?: boolean) => {
    const trimmedHandle = rawHandle.trim();
    if (!trimmedHandle) return;
    const cleanHandle = trimmedHandle.startsWith('@') ? trimmedHandle : `@${trimmedHandle}`;
    const targetNorm = cleanHandle.toLowerCase().replace(/^@+/, '');
    const currentlyFollowed =
      followedHandles.some((h) => h.trim().toLowerCase().replace(/^@+/, '') === targetNorm) ||
      posts.some((p) => p.handle.trim().toLowerCase().replace(/^@+/, '') === targetNorm && p.followed);
    const nextFollowed =
      typeof explicitDesired === 'boolean' ? explicitDesired : !currentlyFollowed;
    const delta = nextFollowed === currentlyFollowed ? 0 : nextFollowed ? 1 : -1;

    setPosts((prev) =>
      prev.map((p) =>
        p.handle.trim().toLowerCase().replace(/^@+/, '') === targetNorm
          ? { ...p, followed: nextFollowed }
          : p
      )
    );
    setFollowedHandles((prev) => {
      const filtered = prev.filter(
        (h) => h.trim().toLowerCase().replace(/^@+/, '') !== targetNorm
      );
      return nextFollowed ? [...filtered, cleanHandle] : filtered;
    });
    if (delta !== 0) {
      setUser((prev) => ({
        ...prev,
        followingCount: Math.max(0, (prev.followingCount || 0) + delta),
      }));
    }
    showToast(
      nextFollowed ? `Following ${cleanHandle}` : `Unfollowed ${cleanHandle}`,
      nextFollowed ? '🔥' : '👋'
    );
    if (fbUser) {
      void fbUser
        .getIdToken()
        .then((token) =>
          fetch('/api/social/follows/toggle', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              targetHandle: cleanHandle,
              desiredFollowing: nextFollowed,
            }),
          })
        )
        .then(async (res) => {
          if (!res.ok) return;
          const payload = (await res.json()) as {
            followedHandles?: string[];
            followingCount?: number;
          };
          if (Array.isArray(payload.followedHandles)) {
            setFollowedHandles(payload.followedHandles);
            setUser((prev) => ({
              ...prev,
              followingCount: payload.followingCount ?? payload.followedHandles?.length ?? prev.followingCount,
            }));
          }
        })
        .catch(() => {
          // keep optimistic state
        });
    }
  };

  const handleToggleFollow = (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    if (!target) return;
    handleToggleFollowByHandle(target.handle, !target.followed);
  };

  const handleSharePost = async (postId: string) => {
    const post = posts.find((p) => p.id === postId);
    if (!post) return;
    const nextShares = post.shares + 1;
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, shares: nextShares } : p))
    );
    if (fbUser?.emailVerified && !isSeedPostId(postId)) {
      void updateVideoMetricsIfRemote(postId, { sharesCount: nextShares });
    }
    const shareUrl = `${window.location.origin}/?v=${post.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `VYBE CONNECT — ${post.handle}`,
          text: post.caption,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    await copyTextToClipboard(shareUrl);
    showToast('Vybe link copied to clipboard!', '🔗');
  };

  const handleAddComment = (postId: string, text: string) => {
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const isCurrentOfficial = isOfficialVybeAccount({
          uid: user.uid,
          email: fbUser?.email,
          emailVerified: fbUser?.emailVerified,
        });
        const nextComments = [
          {
            id: `c-${Date.now()}`,
            uid: user.uid,
            user: user.handle,
            verified: Boolean(user.verified || isCurrentOfficial),
            isOfficialAccount: isCurrentOfficial,
            text,
            time: 'Just now',
          },
          ...p.comments,
        ];
        if (fbUser?.emailVerified && !isSeedPostId(postId)) {
          void addCommentIfRemoteVideo(postId, fbUser.uid, user.handle, text);
          void updateVideoMetricsIfRemote(postId, {
            commentsCount: nextComments.length,
          });
        }
        return { ...p, comments: nextComments };
      })
    );
    void fetch(`/api/social/posts/${encodeURIComponent(postId)}/interact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'comment',
        userHandle: user.handle,
        text,
      }),
    }).catch(() => {
      // ignore if seed post
    });
  };

  // Virtual Gifting (Multi-qty, Bonus vs Paid, 70/30 Ledger, Anti-duplicate)
  const executeSendGift = async (
    recipientHandle: string,
    giftId: string,
    isLive: boolean,
    bypassConfirm = false,
    options?: {
      quantity?: number;
      fundingSource?: GiftFundingSource;
      contextType?: 'video' | 'live' | 'profile' | 'chat';
      contextId?: string;
    }
  ) => {
    if (!economyConfig.giftsVisible && !isLive) return;
    if (user.accountStatus === 'suspended') {
      showToast('This account is suspended from sending virtual gifts.', '🛡️');
      return;
    }

    const gift = giftCatalog.find((g) => g.id === giftId);
    if (!gift || !gift.active) {
      showToast('This virtual gift is currently unavailable.', '⚠️');
      return;
    }

    const quantity = Math.max(1, Math.min(99, Math.floor(options?.quantity ?? 1)));
    const fundingSource: GiftFundingSource =
      options?.fundingSource === 'bonus' ? 'bonus' : 'purchased';
    const totalCostVc = Math.round(gift.costVc * quantity);
    const resolvedContextType: 'video' | 'live' | 'profile' | 'chat' =
      options?.contextType ?? (isLive ? 'live' : 'video');
    const resolvedContextId =
      options?.contextId ?? (isLive ? liveBroadcast.id : activePost?.id || 'profile');

    const maxAllowedVc = Math.round(
      (economyConfig.maxGiftUsd * economyConfig.kesPerUsd) /
        Math.max(0.01, economyConfig.coinToKesRate)
    );
    if (gift.costVc < economyConfig.minGiftVc || gift.costVc > maxAllowedVc) {
      showToast('Gift amount falls outside configured $1–$500 platform limits.', '⚠️');
      return;
    }

    const availableSourceBalance =
      fundingSource === 'bonus' ? wallet.bonusCoins ?? 0 : wallet.purchasedCoins;
    if (availableSourceBalance < totalCostVc) {
      setGiftTarget(null);
      showToast(
        fundingSource === 'bonus'
          ? 'Insufficient Promotional Bonus Coins for this gift.'
          : 'Insufficient Purchased Vybe Coins (VC). Top up via Paystack or PayPal.',
        '🪙'
      );
      if (fundingSource === 'purchased') setTopUpOpen(true);
      return;
    }

    if (dailySpentVc + totalCostVc > economyConfig.dailySpendingLimitVc) {
      showToast('Daily gift spending safety limit reached. Try again later.', '🛡️');
      return;
    }
    const monthlyLimit = economyConfig.monthlySpendingLimitVc ?? 100000000;
    if (monthlySpentVc + totalCostVc > monthlyLimit) {
      showToast('Monthly gift spending safety limit reached.', '🛡️');
      return;
    }

    if (!bypassConfirm && totalCostVc >= economyConfig.highValueConfirmVc) {
      setGiftTarget(null);
      setConfirmGiftPending({
        gift,
        recipientHandle,
        isLive,
        quantity,
        fundingSource,
        contextType: resolvedContextType,
        contextId: resolvedContextId,
      });
      return;
    }

    const lockKey = `${recipientHandle.toLowerCase()}:${gift.id}:${quantity}`;
    if (inFlightGiftSendRef.current === lockKey) {
      return;
    }
    inFlightGiftSendRef.current = lockKey;

    const split = calculateGiftCommission({
      unitCostVc: gift.costVc,
      quantity,
      fundingSource,
      config: economyConfig,
    });
    const val = formatGiftValuation(totalCostVc, economyConfig);

    setGiftTarget(null);
    setConfirmGiftPending(null);

    const clientRequestId = `gift_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    processedGiftIdsRef.current.add(clientRequestId);
    let txRef = `DEMO_${Date.now().toString().slice(-6)}`;
    try {
      if (fbUser) {
        // Authoritative backend gift validation, 70/30 credit, minor check, and leaderboard sync
        try {
          const token = await fbUser.getIdToken();
          const srvRes = await fetch('/api/economy/gift/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              clientRequestId,
              senderHandle: user.handle,
              recipientHandle,
              giftId: gift.id,
              quantity,
              fundingSource,
              contextType: resolvedContextType,
              contextId: resolvedContextId,
            }),
          });
          if (!srvRes.ok) {
            const errJson = (await srvRes.json().catch(() => ({}))) as { error?: string };
            showToast(errJson.error || 'Gift blocked by server validation.', '🛡️');
            return;
          }
          const srvJson = (await srvRes.json().catch(() => ({}))) as {
            senderWallet?: WalletState;
            giftEvent?: { id?: string; reference?: string };
          };
          if (srvJson.giftEvent?.id) {
            processedGiftIdsRef.current.add(srvJson.giftEvent.id);
          }
          if (srvJson.giftEvent?.reference) {
            txRef = srvJson.giftEvent.reference;
          }
          if (srvJson.senderWallet) {
            applyAuthoritativeServerWallet(fbUser.uid, srvJson.senderWallet);
          }
        } catch {
          showToast('Unable to verify gift with server. Please check connection and retry.', '⚠️');
          return;
        }

        if (fbUser.emailVerified) {
          // Best-effort Firestore audit mirror only; SQLite holds authoritative wallet balance.
          void persistGiftEventAndWallet({
            senderUid: fbUser.uid,
            senderHandle: user.handle,
            recipientHandle,
            gift,
            quantity,
            fundingSource,
            contextType: resolvedContextType,
            contextId: resolvedContextId,
            config: economyConfig,
          }).catch(() => {});
        }
        void refreshServerWallet(fbUser);
        void refreshCreatorGiftDashboard(fbUser);
      } else {
      setWallet((prev) => ({
        ...prev,
        purchasedCoins:
          fundingSource === 'purchased'
            ? Math.max(0, prev.purchasedCoins - totalCostVc)
            : prev.purchasedCoins,
        bonusCoins:
          fundingSource === 'bonus'
            ? Math.max(0, (prev.bonusCoins ?? 0) - totalCostVc)
            : prev.bonusCoins ?? 0,
        giftSpendingVc:
          fundingSource === 'purchased'
            ? prev.giftSpendingVc + totalCostVc
            : prev.giftSpendingVc,
        bonusSpendingVc:
          fundingSource === 'bonus'
            ? (prev.bonusSpendingVc ?? 0) + totalCostVc
            : prev.bonusSpendingVc ?? 0,
      }));
    }
    setDailySpentVc((prev) => prev + totalCostVc);
    setMonthlySpentVc((prev) => prev + totalCostVc);

    const newTx: LedgerTransaction = {
      id: `tx_${Date.now()}`,
      txType: 'gift_sent',
      amountVc: totalCostVc,
      amountKes: split.grossKes,
      usdAmount: split.usdValue,
      creatorEarningsKes: split.creatorShareKes,
      platformCommissionKes: split.platformShareKes,
      fundingSource,
      quantity,
      recipientHandle,
      reference: txRef,
      provider: fundingSource === 'bonus' ? 'vybe_bonus_wallet' : 'vybe_wallet',
      status: 'completed',
      createdAt: 'Just now',
      description: `Sent ${quantity}x ${gift.emoji} ${gift.name} to ${recipientHandle}${
        fundingSource === 'bonus' ? ' (Bonus VC)' : ''
      }`,
    };
    setTransactions((prev) => [newTx, ...prev]);

    if (isLive) {
      const nextDiamonds = liveDiamonds + totalCostVc;
      setLiveDiamonds(nextDiamonds);
      setLiveMessages((prev) => [
        ...prev.slice(-30),
        {
          id: `gift-${Date.now()}`,
          user: user.handle,
          text: `sent ${quantity}x ${gift.emoji} ${gift.name}! (${totalCostVc.toLocaleString()} VC)`,
          highlight: true,
        },
      ]);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'live:gift',
            roomId: 'global-live',
            payload: {
              clientRequestId,
              senderClientId: clientSessionIdRef.current,
              streamId: liveBroadcast.id,
              recipientHandle,
              user: user.handle,
              giftId: gift.id,
              giftName: gift.name,
              emoji: gift.emoji,
              quantity,
              costVc: totalCostVc,
              rarity: gift.rarity,
              animationType: gift.animationType,
              animationLevel: gift.animationLevel,
              category: gift.category,
              soundEffect: gift.soundEffect,
              model3dUrl: gift.model3dUrl,
            },
          })
        );
      }
      if (liveBroadcast.id !== 'global-live') {
        void incrementLiveStreamGiftsIfRemote(
          liveBroadcast.id,
          nextDiamonds,
          liveViewerCount
        );
      }
    }

    vybeSoundEngine.playGiftEffect(gift.soundEffect);
    const duration = gift.animationLevel === 5 || gift.animationLevel === 4 ? 4600 : 3600;
    enqueueCelebration({
      id: `celeb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      emoji: gift.emoji,
      title: gift.name,
      sub:
        fundingSource === 'bonus'
          ? `${totalCostVc.toLocaleString()} Bonus VC · Non-cashable promotional gift`
          : `${totalCostVc.toLocaleString()} VC (${val.formattedUsd} USD) · Creator ${formatKesAmount(
              split.creatorShareKes
            )}`,
      senderHandle: user.handle,
      recipientHandle,
      rarity: gift.rarity,
      animationType: gift.animationType,
      animationLevel: gift.animationLevel,
      quantity,
      artworkUrl: gift.artworkUrl,
      model3dUrl: gift.model3dUrl,
      category: gift.category,
      durationMs: duration,
    });
    } finally {
      inFlightGiftSendRef.current = null;
    }
  };

  // Create Vybe (verified persistent publish flow)
  const handlePublishVybe = async ({
    caption,
    sound,
    soundId,
    soundUrl,
    soundStartSec,
    soundEndSec,
    videoVolume,
    musicVolume,
    category,
    themeIndex,
    mediaUrl,
    posterUrl,
    mediaType,
    mediaId,
    storagePath,
    originalStoragePath,
    mimeType,
    videoCodec,
    audioCodec,
    durationSec,
    fileSizeBytes,
    videoStatus,
    isPrivate,
    clientRequestId,
    asDraft,
  }: {
    caption: string;
    sound: string;
    soundId?: string;
    soundUrl?: string;
    soundStartSec?: number;
    soundEndSec?: number;
    videoVolume?: number;
    musicVolume?: number;
    category: string;
    themeIndex: number;
    mediaUrl?: string;
    posterUrl?: string;
    mediaType?: 'image' | 'video';
    mediaId?: string;
    storagePath?: string;
    originalStoragePath?: string;
    mimeType?: string;
    videoCodec?: string;
    audioCodec?: string;
    durationSec?: number;
    fileSizeBytes?: number;
    videoStatus?: 'processing' | 'ready' | 'failed';
    isPrivate?: boolean;
    clientRequestId?: string;
    asDraft?: boolean;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (asDraft) {
      setCreateModalOpen(false);
      setCreatePrefillTag('');
      setPreselectedStudioSound(null);
      showToast('Vybe draft saved locally in Studio', '💾');
      return { ok: true };
    }

    const hashtags = caption
      .split(/\s+/)
      .filter((w) => w.startsWith('#') && w.length > 1)
      .slice(0, 6);

    const hasMedia = mediaType === 'video' || mediaType === 'image';
    if (hasMedia && (!mediaUrl || mediaUrl.startsWith('blob:'))) {
      const msg = 'Upload has not been verified in persistent storage yet. Please retry upload before publishing.';
      showToast(msg, '⚠️');
      return { ok: false, error: msg };
    }

    if (!fbUser) {
      setAuthModalOpen(true);
      const msg = 'Please sign in to publish posts permanently to VYBE CONNECT.';
      showToast(msg, '🔐');
      return { ok: false, error: msg };
    }

    let token: string;
    try {
      token = await fbUser.getIdToken();
      if (!token) throw new Error('Missing auth token');
    } catch {
      const msg = 'Session expired. Please sign in again before publishing.';
      showToast(msg, '🔐');
      return { ok: false, error: msg };
    }

    const postId = `v_${Date.now()}`;
    const safePosterUrl =
      posterUrl && !posterUrl.startsWith('blob:') && posterUrl.length < 250_000
        ? posterUrl
        : undefined;
    const safeAuthorAvatarUrl =
      user.avatarUrl && !user.avatarUrl.startsWith('blob:') && user.avatarUrl.length < 250_000
        ? user.avatarUrl
        : undefined;

    // Step 5: Persist post & verified video metadata in backend SQLite database
    type SavedServerPostDto = {
      id: string;
      authorUid: string;
      authorHandle: string;
      authorName?: string;
      authorAvatarUrl?: string;
      authorVerified?: boolean;
      authorIsOfficial?: boolean;
      mediaUrl?: string;
      posterUrl?: string;
      mediaType?: 'image' | 'video';
      mediaId?: string;
      storagePath?: string;
      originalStoragePath?: string;
      mimeType?: string;
      videoCodec?: string;
      audioCodec?: string;
      durationSec?: number;
      fileSizeBytes?: number;
      videoStatus?: 'processing' | 'ready' | 'failed';
      isPrivate?: boolean;
      createdAt?: string;
    };
    let savedServerPost: SavedServerPostDto | null = null;

    try {
      const saveRes = await fetch('/api/social/posts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: postId,
          authorHandle: user.handle,
          authorName: user.name,
          authorAvatarUrl: safeAuthorAvatarUrl,
          caption,
          sound,
          soundId,
          soundStartSec,
          soundEndSec,
          videoVolume,
          musicVolume,
          visualTag: `${category} · New Release`,
          themeIndex,
          mediaUrl,
          posterUrl: safePosterUrl,
          mediaType,
          mediaId,
          storagePath,
          originalStoragePath,
          mimeType,
          videoCodec,
          audioCodec,
          durationSec,
          fileSizeBytes,
          videoStatus: videoStatus ?? 'ready',
          isPrivate: Boolean(isPrivate),
          clientRequestId,
          category,
          hashtags: hashtags.length > 0 ? hashtags : ['#VybeConnect'],
        }),
      });
      if (!saveRes.ok) {
        let serverError = `Could not save post to database (HTTP ${saveRes.status}).`;
        try {
          const errBody = (await saveRes.json()) as { error?: string };
          if (errBody?.error) serverError = errBody.error;
        } catch {
          // ignore
        }
        showToast(serverError, '⚠️');
        return { ok: false, error: serverError };
      }
      const savedData = (await saveRes.json()) as { post?: SavedServerPostDto };
      if (!savedData?.post?.id) {
        const msg = 'Server did not return a saved post confirmation. Please retry.';
        showToast(msg, '⚠️');
        return { ok: false, error: msg };
      }
      savedServerPost = savedData.post;
    } catch {
      const msg = 'Network error saving post. Your video upload was preserved — please tap Publish again.';
      showToast(msg, '⚠️');
      return { ok: false, error: msg };
    }

    // Step 6: Re-fetch saved post record from database to confirm permanent linkage before announcing success
    try {
      const verifyRes = await fetch(`/api/social/posts/${encodeURIComponent(savedServerPost.id)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!verifyRes.ok) {
        const msg = 'Post verification check failed after saving. Please refresh or retry.';
        showToast(msg, '⚠️');
        return { ok: false, error: msg };
      }
      const verifiedJson = (await verifyRes.json()) as { post?: SavedServerPostDto };
      const confirmed = verifiedJson?.post;
      if (!confirmed || (mediaType === 'video' && (!confirmed.mediaUrl || confirmed.mediaUrl.startsWith('blob:')))) {
        const msg = 'Saved post is missing its permanent video reference. Please retry upload.';
        showToast(msg, '⚠️');
        return { ok: false, error: msg };
      }
      savedServerPost = confirmed;
    } catch {
      const msg = 'Could not verify saved post from server. Check your connection and retry.';
      showToast(msg, '⚠️');
      return { ok: false, error: msg };
    }

    const newPost: VybePost = {
      id: savedServerPost.id,
      authorUid: fbUser.uid,
      authorName: savedServerPost.authorName || user.name,
      handle: savedServerPost.authorHandle || user.handle,
      avatarInitials: getInitials(savedServerPost.authorName || user.name),
      authorAvatarUrl: savedServerPost.authorAvatarUrl || user.avatarUrl,
      verified: Boolean(savedServerPost.authorVerified || savedServerPost.authorIsOfficial || user.verified),
      followed: false,
      isMine: true,
      caption,
      sound,
      soundId,
      soundUrl,
      soundStartSec,
      soundEndSec,
      videoVolume,
      musicVolume,
      category,
      hashtags: hashtags.length > 0 ? hashtags : ['#VybeConnect'],
      mediaUrl: savedServerPost.mediaUrl,
      posterUrl: savedServerPost.posterUrl || safePosterUrl,
      mediaType: savedServerPost.mediaType || mediaType,
      mediaId: savedServerPost.mediaId || mediaId,
      storagePath: savedServerPost.storagePath || storagePath,
      originalStoragePath: savedServerPost.originalStoragePath || originalStoragePath,
      mimeType: savedServerPost.mimeType || mimeType,
      videoCodec: savedServerPost.videoCodec || videoCodec,
      audioCodec: savedServerPost.audioCodec || audioCodec,
      durationSec: savedServerPost.durationSec ?? durationSec,
      fileSizeBytes: savedServerPost.fileSizeBytes ?? fileSizeBytes,
      videoStatus: savedServerPost.videoStatus ?? 'ready',
      isPrivate: Boolean(savedServerPost.isPrivate),
      visualTag: `${category} · New Release`,
      themeIndex,
      likes: 1,
      liked: true,
      saved: false,
      saves: 0,
      shares: 0,
      watchTimeScore: 90,
      watchTimeMinutes: 1,
      publishedAt: savedServerPost.createdAt || new Date().toISOString(),
      status: 'published',
      comments: [],
    };

    // Mirror public posts only to Firestore (never leak private videos into public Firestore docs)
    if (fbUser.emailVerified && !newPost.isPrivate) {
      void publishVideoToFirestore(fbUser.uid, newPost).catch(() => {});
    }

    setPosts((prev) => [newPost, ...prev.filter((p) => p.id !== newPost.id)]);
    setFeedActivePostPaused(false);
    setActivePostId(newPost.id);
    if (sound || soundId || soundUrl) {
      setSoundEnabled(true);
    }
    setCreateModalOpen(false);
    setCreatePrefillTag('');
    setPreselectedStudioSound(null);
    setActiveSection('home');
    setFeedMode('foryou');
    showToast(
      newPost.isPrivate
        ? 'Private video saved permanently (visible only to you).'
        : 'Your Vybe is saved & published to For You!',
      newPost.isPrivate ? '🔒' : '🚀'
    );

    if (newPost.soundId) {
      void fetch('/api/sounds')
        .then((r) => (r.ok ? r.json() : null))
        .then((sd: { sounds?: StoredPlatformSound[] } | null) => {
          if (Array.isArray(sd?.sounds)) setStoredSounds(sd.sounds);
        })
        .catch(() => {});
    }
    return { ok: true };
  };

  const handleSpendDiscoverCoins = async (
    costVc: number,
    meta?: { callSeconds?: number; sessionId?: string }
  ): Promise<boolean> => {
    if (!fbUser) {
      setAuthModalOpen(true);
      showToast(
        `Sign in and top up coins for Discovery video calls (${economyConfig.discoverVideoRateVcPerMin ?? 2} VC/min after 30s free).`,
        '🔐'
      );
      return false;
    }

    const totalAvailable = wallet.purchasedCoins + (wallet.bonusCoins ?? 0);
    if (totalAvailable < costVc) {
      showToast(`Need ${costVc} VC to continue video call. Deposit coins in Wallet.`, '🪙');
      return false;
    }

    try {
      const token = await fbUser.getIdToken();
      const res = await fetch('/api/economy/video-call/charge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          costVc,
          callSeconds: meta?.callSeconds ?? 0,
          sessionId: meta?.sessionId,
        }),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(errJson.error || 'Insufficient coins for Discovery video call.', '🪙');
        return false;
      }
      const data = (await res.json()) as {
        wallet?: WalletState;
        reference?: string;
        deductedVc?: number;
      };
      if (data.wallet) {
        applyAuthoritativeServerWallet(fbUser.uid, data.wallet);
      }
      void refreshServerWallet(fbUser);
      setTransactions((prev) => [
        {
          id: `vcall_${Date.now()}`,
          txType: 'video_call',
          amountVc: data.deductedVc ?? costVc,
          amountKes: data.deductedVc ?? costVc,
          usdAmount:
            Math.round(((data.deductedVc ?? costVc) / Math.max(1, economyConfig.kesPerUsd)) * 100) /
            100,
          reference: data.reference || `VCALL_${Date.now()}`,
          provider: 'vybe_wallet',
          status: 'completed',
          createdAt: 'Just now',
          description: `Discovery Video Call (${costVc} VC · 5 VC/min)`,
        },
        ...prev,
      ]);
      return true;
    } catch {
      if (fbUser.emailVerified) {
        const persisted = await spendDiscoverCoinsInFirestore({
          uid: fbUser.uid,
          costVc,
        });
        if (!persisted.ok) {
          showToast(persisted.error || 'Insufficient coins for Discovery.', '🪙');
          return false;
        }
        if (persisted.wallet) {
          applyFirestoreWalletSnapshot(fbUser.uid, persisted.wallet);
        }
        return true;
      }
      showToast('Unable to verify video call balance with server.', '⚠️');
      return false;
    }
  };

  // Match & Communities Handlers
  const handleMatchConnect = async (candidateId: string) => {
    if (!fbUser) {
      setAuthModalOpen(true);
      showToast('Sign in to send mutual connection requests.', '🔐');
      return;
    }
    const target = matchCandidates.find((c) => c.id === candidateId);
    if (!target) return;
    const nextStatus = target.status === 'none' ? 'pending' : target.status;
    setMatchCandidates((prev) =>
      prev.map((c) => (c.id === candidateId ? { ...c, status: nextStatus } : c))
    );
    showToast(`Mutual connect request sent to ${target.handle}`, '🤝');
    await upsertMatchInFirestore(fbUser.uid, target, nextStatus);
  };

  const handleMatchBlock = async (candidateId: string) => {
    const target = matchCandidates.find((c) => c.id === candidateId);
    if (!target) return;
    handleBlockAccount(target.handle, target.name);
    if (fbUser) {
      await upsertMatchInFirestore(fbUser.uid, target, 'blocked');
    }
  };

  const handleCreateCommunity = async (payload: {
    name: string;
    category: string;
    description: string;
    visibility: 'public' | 'private';
  }) => {
    const newComm: CommunityItem = {
      id: `comm_${Date.now()}`,
      name: payload.name,
      category: payload.category,
      description: payload.description,
      visibility: payload.visibility,
      membersCount: 1,
      joined: true,
      announcement: `Welcome to ${payload.name}! Keep conversations respectful.`,
      posts: [],
    };
    setCommunities((prev) => [newComm, ...prev]);
    showToast(`${payload.name} launched!`, '🌐');
    if (fbUser) {
      await createCommunityInFirestore(fbUser.uid, newComm);
    }
  };

  const handleToggleCommunityJoin = (communityId: string) => {
    setCommunities((prev) =>
      prev.map((c) => {
        if (c.id !== communityId) return c;
        const nextJoined = !c.joined;
        return {
          ...c,
          joined: nextJoined,
          membersCount: c.membersCount + (nextJoined ? 1 : -1),
        };
      })
    );
  };

  const handlePostInCommunity = (communityId: string, text: string) => {
    setCommunities((prev) =>
      prev.map((c) =>
        c.id === communityId
          ? {
              ...c,
              posts: [
                ...c.posts,
                {
                  id: `cp_${Date.now()}`,
                  author: user.handle,
                  text,
                  time: 'Just now',
                },
              ],
            }
          : c
      )
    );
    showToast('Posted to community discussion', '💬');
  };

  // Inbox Handlers
  const visibleNotifications = useMemo(
    () =>
      economyConfig.giftsVisible
        ? notifications
        : notifications.filter((n) => n.category !== 'gift'),
    [notifications, economyConfig.giftsVisible]
  );

  const unreadNotificationsCount =
    visibleNotifications.filter((n) => n.unread).length +
    threads.filter((t) => t.unread).length;

  const handleMarkAllRead = () => {
    const authUser = fbUser;
    const nowIso = new Date().toISOString();
    const allUnreadIds: string[] = [];
    for (const t of threadsRef.current) {
      for (const m of t.messages) {
        if (!m.isMe && (!m.readStatus || m.deliveryStatus !== 'read')) {
          allUnreadIds.push(m.id);
        }
      }
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    setThreads((prev) =>
      prev.map((t) => ({
        ...t,
        unread: false,
        messages: t.messages.map((m) =>
          !m.isMe
            ? {
                ...m,
                deliveryStatus: 'read',
                readStatus: true,
                readAt: m.readAt || nowIso,
              }
            : m
        ),
      }))
    );
    if (authUser && allUnreadIds.length > 0) {
      void (async () => {
        const token = await authUser.getIdToken().catch(() => null);
        if (token) {
          void fetch('/api/social/messages/mark-read', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ messageIds: allUnreadIds }),
          }).catch(() => {});
        }
        if (authUser.emailVerified) {
          void markFirestoreConversationRead(authUser.uid, allUnreadIds);
        }
      })();
    }
    showToast('All notifications marked as read', '✓');
  };

  const handleMarkThreadRead = useCallback(
    (threadId: string) => {
      const targetThread = threadsRef.current.find((t) => t.id === threadId);
      const unreadMsgIds = targetThread
        ? targetThread.messages
            .filter((m) => !m.isMe && (!m.readStatus || m.deliveryStatus !== 'read'))
            .map((m) => m.id)
        : [];
      const nowIso = new Date().toISOString();

      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? {
                ...t,
                unread: false,
                messages: t.messages.map((m) =>
                  !m.isMe
                    ? {
                        ...m,
                        deliveryStatus: 'read',
                        readStatus: true,
                        readAt: m.readAt || nowIso,
                      }
                    : m
                ),
              }
            : t
        )
      );

      if (fbUser && (unreadMsgIds.length > 0 || targetThread?.peerUid)) {
        void (async () => {
          const token = await fbUser.getIdToken().catch(() => null);
          if (token) {
            void fetch('/api/social/messages/mark-read', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                threadId,
                senderUid: targetThread?.peerUid,
                messageIds: unreadMsgIds,
              }),
            }).catch(() => {});
          }
          if (fbUser.emailVerified && unreadMsgIds.length > 0) {
            void markFirestoreConversationRead(fbUser.uid, unreadMsgIds);
          }
        })();
      }
    },
    [fbUser]
  );

  const handleSendDirectMessage = async (
    threadId: string,
    text: string,
    messageType: DirectMessageItem['messageType'] = 'text',
    meta?: {
      mediaUrl?: string;
      mimeType?: string;
      fileName?: string;
      fileSize?: number;
      durationSec?: number;
      clientRequestId?: string;
      e2eeVersion?: string;
      e2eeSenderPubJwk?: string;
      e2eeIv?: string;
      e2eeMac?: string;
    }
  ): Promise<void> => {
    const thread =
      threadsRef.current.find((t) => t.id === threadId) ||
      threads.find((t) => t.id === threadId);
    if (!thread) return;

    const cleanText = text.trim();
    const resolvedType: NonNullable<DirectMessageItem['messageType']> = messageType || 'text';
    if (!cleanText && !meta?.mediaUrl) return;

    const isGroup = thread.isGroup || isGroupConversationId(threadId);
    let recipientUid = isLikelyFirebaseUid(thread.peerUid)
      ? thread.peerUid!.trim()
      : fbUser && !isGroup
      ? extractPeerUidFromConversationId(threadId, fbUser.uid)
      : undefined;

    if (!isGroup && !recipientUid) {
      const resolved = await resolvePublicUserAccount({ handle: thread.handle });
      if (resolved?.uid && isLikelyFirebaseUid(resolved.uid)) {
        recipientUid = resolved.uid;
      }
    }

    const canonicalThreadId =
      fbUser && !isGroup && isLikelyFirebaseUid(recipientUid)
        ? buildDirectConversationId(fbUser.uid, recipientUid!)
        : threadId;

    const clientRequestId =
      meta?.clientRequestId ||
      `creq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const localId = `dm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const previewLabel = buildDmPreviewLabel(
      resolvedType,
      cleanText,
      meta?.fileName,
      meta?.durationSec
    );

    const displayText =
      cleanText || (meta?.fileName ? meta.fileName : `[${resolvedType}]`);

    let wireText = displayText;
    let e2eeVersion = meta?.e2eeVersion;
    let e2eeSenderPubJwk = meta?.e2eeSenderPubJwk;
    let e2eeIv = meta?.e2eeIv;
    let e2eeMac = meta?.e2eeMac;

    if (fbUser && !isGroup) {
      try {
        const peerBundle = await fetchPeerE2eeKey(
          thread.handle,
          async () => fbUser.getIdToken(),
          false,
          recipientUid
        );
        if (peerBundle?.publicKeyJwk) {
          const enc = await encryptDmTextWithPeerJwk({
            myUid: fbUser.uid,
            peerPublicKeyJwk: peerBundle.publicKeyJwk,
            plaintext: displayText,
          });
          wireText = enc.cipherText;
          e2eeVersion = enc.e2eeVersion;
          e2eeSenderPubJwk = enc.e2eeSenderPubJwk;
          e2eeIv = enc.e2eeIv;
          e2eeMac = enc.e2eeMac;
        }
      } catch {
        // Fallback to server-authenticated transport if E2EE key unavailable
      }
    }

    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== threadId && t.id !== canonicalThreadId) return t;
        const exists = t.messages.some((m) => m.clientRequestId === clientRequestId);
        if (exists) return t;
        return {
          ...t,
          id: canonicalThreadId,
          peerUid: recipientUid || t.peerUid,
          preview: previewLabel,
          time: 'Just now',
          unread: false,
          needsWave: false,
          lastActivityMs: nowMs,
          messages: [
            ...t.messages,
            {
              id: localId,
              conversationId: canonicalThreadId,
              sender: user.handle,
              recipientUid,
              text: displayText,
              time: 'Just now',
              isMe: true,
              messageType: resolvedType,
              mediaUrl: meta?.mediaUrl,
              mimeType: meta?.mimeType,
              fileName: meta?.fileName,
              fileSize: meta?.fileSize,
              durationSec: meta?.durationSec,
              clientRequestId,
              uploadStatus: 'sent',
              deliveryStatus: 'sent',
              readStatus: false,
              createdAtIso: nowIso,
              createdAtMs: nowMs,
              e2eeEncrypted: Boolean(e2eeVersion),
              e2eeVersion,
              e2eeSenderPubJwk,
              e2eeIv,
              e2eeMac,
            },
          ],
        };
      })
    );

    if (canonicalThreadId !== threadId && activeInboxThreadIdRef.current === threadId) {
      setActiveInboxThreadId(canonicalThreadId);
      setPendingInboxThread({ threadId: canonicalThreadId, seq: Date.now() });
    }

    let persistedOnServer = false;
    let finalMessageId = localId;
    if (fbUser) {
      try {
        const token = await fbUser.getIdToken();
        const serverSafeMediaUrl =
          meta?.mediaUrl &&
          (meta.mediaUrl.startsWith('/uploads/') ||
            meta.mediaUrl.startsWith('/api/media/private/') ||
            meta.mediaUrl.startsWith('https://'))
            ? meta.mediaUrl
            : undefined;
        const res = await fetch('/api/social/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            threadId: canonicalThreadId,
            conversationId: canonicalThreadId,
            senderHandle: user.handle,
            recipientUid,
            recipientHandle: thread.handle,
            text: wireText,
            messageType: resolvedType,
            mediaUrl: serverSafeMediaUrl,
            mimeType: meta?.mimeType,
            fileName: meta?.fileName,
            fileSize: meta?.fileSize,
            durationSec: meta?.durationSec,
            clientRequestId,
            ...(e2eeVersion ? { e2eeVersion } : {}),
            ...(e2eeSenderPubJwk ? { e2eeSenderPubJwk } : {}),
            ...(e2eeIv ? { e2eeIv } : {}),
            ...(e2eeMac ? { e2eeMac } : {}),
          }),
        });
        if (res.ok) {
          persistedOnServer = true;
          const data = (await res.json()) as {
            message?: {
              id?: string;
              conversationId?: string;
              recipientUid?: string;
              deliveryStatus?: DirectMessageDeliveryStatus;
            };
          };
          if (data?.message?.id) {
            finalMessageId = data.message.id;
            const resolvedServerConvId = data.message.conversationId || canonicalThreadId;
            const resolvedServerPeerUid = data.message.recipientUid || recipientUid;
            if (resolvedServerPeerUid) recipientUid = resolvedServerPeerUid;
            setThreads((prev) =>
              prev.map((t) =>
                t.id === canonicalThreadId || t.id === resolvedServerConvId
                  ? {
                      ...t,
                      id: resolvedServerConvId,
                      peerUid: resolvedServerPeerUid || t.peerUid,
                      messages: t.messages.map((m) =>
                        m.clientRequestId === clientRequestId
                          ? {
                              ...m,
                              id: finalMessageId,
                              conversationId: resolvedServerConvId,
                              recipientUid: resolvedServerPeerUid || m.recipientUid,
                              deliveryStatus:
                                maxDmStatus(m.deliveryStatus, data.message?.deliveryStatus) ||
                                'sent',
                            }
                          : m
                      ),
                    }
                  : t
              )
            );
          }
        }
      } catch {
        // Server DM fallback handled below
      }
      if (fbUser.emailVerified) {
        await sendMessageToFirestore({
          messageId: finalMessageId,
          senderUid: fbUser.uid,
          threadId: canonicalThreadId,
          conversationId: canonicalThreadId,
          senderHandle: user.handle,
          recipientUid,
          recipientHandle: thread.handle,
          text: wireText,
          messageType: resolvedType,
          mediaUrl: meta?.mediaUrl,
          mimeType: meta?.mimeType,
          fileName: meta?.fileName,
          fileSize: meta?.fileSize,
          durationSec: meta?.durationSec,
          clientRequestId,
          e2eeVersion,
          e2eeSenderPubJwk,
          e2eeIv,
          e2eeMac,
        });
      }
    }

    if (!persistedOnServer && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'chat:message',
          roomId: canonicalThreadId,
          payload: {
            id: finalMessageId,
            threadId: canonicalThreadId,
            conversationId: canonicalThreadId,
            senderUid: fbUser?.uid,
            sender: user.handle,
            senderHandle: user.handle,
            recipientUid,
            recipientHandle: thread.handle,
            text: wireText,
            messageType: resolvedType,
            mediaUrl: meta?.mediaUrl,
            mimeType: meta?.mimeType,
            fileName: meta?.fileName,
            fileSize: meta?.fileSize,
            durationSec: meta?.durationSec,
            clientRequestId,
            deliveryStatus: 'sent',
            createdAt: nowIso,
            ...(e2eeVersion ? { e2eeVersion } : {}),
            ...(e2eeSenderPubJwk ? { e2eeSenderPubJwk } : {}),
            ...(e2eeIv ? { e2eeIv } : {}),
            ...(e2eeMac ? { e2eeMac } : {}),
          },
        })
      );
    }
  };

  const handleDeleteThread = async (threadId: string) => {
    setThreads((prev) => prev.filter((t) => t.id !== threadId));
    showToast('Chat deleted from Inbox', '🗑️');
    if (fbUser) {
      await deleteThreadMessagesIfRemote(fbUser.uid, threadId);
    }
  };

  const handleDeletePost = async (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    if (target?.mediaUrl && target.mediaUrl.startsWith('blob:')) {
      URL.revokeObjectURL(target.mediaUrl);
    }
    setPosts((prev) => {
      const next = prev.filter((p) => p.id !== postId);
      if (activePostId === postId) {
        const nextPublished = next.find((p) => p.status === 'published');
        setActivePostId(nextPublished?.id ?? '');
      }
      return next;
    });
    showToast('Uploaded content deleted', '🗑️');
    if (fbUser) {
      await deleteVideoIfRemote(postId);
    }
  };

  // TikTok-Style Creator Monetization Actions (USD Income Without Changing Vybe Coin Scale)
  const handleClaimCreatorRewards = async (): Promise<boolean> => {
    if (!fbUser) {
      setAuthModalOpen(true);
      showToast('Sign in to claim Creator Rewards Program USD earnings.', '🔐');
      return false;
    }
    try {
      const token = await fbUser.getIdToken();
      const clientTotalViews = posts.reduce((sum, p) => sum + (p.views ?? 0), 0);
      const res = await fetch('/api/monetization/claim-rewards', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ clientTotalViews, handle: user.handle }),
      });
      const json = (await res.json()) as {
        error?: string;
        claimedUsd?: number;
        claimedInternalUnits?: number;
        overview?: MonetizationOverview;
      };
      if (!res.ok) {
        showToast(json.error || 'No new qualified views ready to claim yet.', '📊');
        return false;
      }
      if (json.overview) setMonetizationOverview(json.overview);
      const deltaUnits =
        json.claimedInternalUnits ??
        usdToInternalUnit(json.claimedUsd ?? 0, economyConfig);
      if (deltaUnits > 0) {
        setWallet((prev) => ({
          ...prev,
          totalEarningsKes: (prev.totalEarningsKes ?? 0) + deltaUnits,
          availableEarningsKes: prev.availableEarningsKes + deltaUnits,
        }));
      }
      void refreshServerWallet(fbUser);
      showToast(
        `+${formatUsdAmount(json.claimedUsd ?? 0)} USD claimed from Creator Rewards!`,
        '💵'
      );
      return true;
    } catch {
      showToast('Unable to claim Creator Rewards right now.', '⚠️');
      return false;
    }
  };

  const handlePromotePost = async (postId: string, tierId: string): Promise<boolean> => {
    if (!fbUser) {
      setAuthModalOpen(true);
      showToast('Sign in to promote videos with Vybe Coins.', '🔐');
      return false;
    }
    try {
      const token = await fbUser.getIdToken();
      const res = await fetch('/api/monetization/promote', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ postId, tierId }),
      });
      const json = (await res.json()) as {
        error?: string;
        costVc?: number;
        estimatedViews?: number;
        overview?: MonetizationOverview;
      };
      if (!res.ok) {
        showToast(json.error || 'Could not launch video promotion.', '⚠️');
        return false;
      }
      const spentVc = json.costVc ?? 0;
      const boostViews = json.estimatedViews ?? 0;
      if (spentVc > 0) {
        setWallet((prev) => ({
          ...prev,
          purchasedCoins: Math.max(0, prev.purchasedCoins - spentVc),
        }));
      }
      void refreshServerWallet(fbUser);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, isPromoted: true, promotedViewsBoost: (p.promotedViewsBoost ?? 0) + boostViews }
            : p
        )
      );
      if (json.overview) setMonetizationOverview(json.overview);
      showToast(`Video Boost active! +${boostViews.toLocaleString()} estimated For You views.`, '🚀');
      return true;
    } catch {
      showToast('Unable to promote video right now.', '⚠️');
      return false;
    }
  };

  const handleCreateShopItem = async (payload: {
    title: string;
    category: string;
    priceUsd: number;
    mediaEmoji: string;
  }): Promise<boolean> => {
    if (!fbUser) {
      setAuthModalOpen(true);
      showToast('Sign in to publish products in Creator Shop.', '🔐');
      return false;
    }
    try {
      const token = await fbUser.getIdToken();
      const res = await fetch('/api/monetization/shop/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string; overview?: MonetizationOverview };
      if (!res.ok) {
        showToast(json.error || 'Unable to list shop product.', '⚠️');
        return false;
      }
      if (json.overview) setMonetizationOverview(json.overview);
      showToast(`Listed "${payload.title}" in Vybe Creator Shop!`, '🛍️');
      return true;
    } catch {
      showToast('Unable to publish shop item right now.', '⚠️');
      return false;
    }
  };

  const handlePurchaseShopItem = async (itemId: string): Promise<boolean> => {
    if (!fbUser) {
      setAuthModalOpen(true);
      showToast('Sign in to buy Creator Shop items with Vybe Coins.', '🔐');
      return false;
    }
    try {
      const token = await fbUser.getIdToken();
      const res = await fetch('/api/monetization/shop/buy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ itemId }),
      });
      const json = (await res.json()) as {
        error?: string;
        spentVc?: number;
        itemTitle?: string;
        overview?: MonetizationOverview;
      };
      if (!res.ok) {
        showToast(json.error || 'Could not complete Creator Shop purchase.', '⚠️');
        return false;
      }
      if (json.spentVc) {
        setWallet((prev) => ({
          ...prev,
          purchasedCoins: Math.max(0, prev.purchasedCoins - (json.spentVc ?? 0)),
        }));
      }
      void refreshServerWallet(fbUser);
      if (json.overview) setMonetizationOverview(json.overview);
      showToast(`Purchased "${json.itemTitle || 'Shop Item'}"! Creator received 80% USD share.`, '🛍️');
      return true;
    } catch {
      showToast('Unable to purchase shop item right now.', '⚠️');
      return false;
    }
  };

  const handleSubscribeFanClub = async (creatorHandle: string): Promise<boolean> => {
    if (!fbUser) {
      setAuthModalOpen(true);
      showToast('Sign in to join Creator Fan Clubs.', '🔐');
      return false;
    }
    try {
      const token = await fbUser.getIdToken();
      const res = await fetch('/api/monetization/fan-subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ creatorHandle }),
      });
      const json = (await res.json()) as {
        error?: string;
        spentVc?: number;
        overview?: MonetizationOverview;
      };
      if (!res.ok) {
        showToast(json.error || 'Unable to join Fan Club.', '⚠️');
        return false;
      }
      if (json.spentVc) {
        setWallet((prev) => ({
          ...prev,
          purchasedCoins: Math.max(0, prev.purchasedCoins - (json.spentVc ?? 0)),
        }));
      }
      void refreshServerWallet(fbUser);
      if (json.overview) setMonetizationOverview(json.overview);
      showToast(`Subscribed to ${creatorHandle} Fan Club ($3.99 USD/mo)!`, '👑');
      return true;
    } catch {
      showToast('Unable to join Fan Club right now.', '⚠️');
      return false;
    }
  };

  const handleSubmitBrandDeal = async (campaignId: string, postId: string): Promise<boolean> => {
    if (!fbUser) {
      setAuthModalOpen(true);
      showToast('Sign in to submit branded content deliverables.', '🔐');
      return false;
    }
    try {
      const token = await fbUser.getIdToken();
      const res = await fetch('/api/monetization/brand-submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ campaignId, postId }),
      });
      const json = (await res.json()) as {
        error?: string;
        creatorNetUsd?: number;
        creatorNetInternalUnits?: number;
        overview?: MonetizationOverview;
      };
      if (!res.ok) {
        showToast(json.error || 'Unable to submit brand campaign deliverable.', '⚠️');
        return false;
      }
      if (json.overview) setMonetizationOverview(json.overview);
      const deltaUnits =
        json.creatorNetInternalUnits ??
        usdToInternalUnit(json.creatorNetUsd ?? 0, economyConfig);
      if (deltaUnits > 0) {
        setWallet((prev) => ({
          ...prev,
          totalEarningsKes: (prev.totalEarningsKes ?? 0) + deltaUnits,
          availableEarningsKes: prev.availableEarningsKes + deltaUnits,
        }));
      }
      void refreshServerWallet(fbUser);
      showToast(
        `Brand deal approved! +${formatUsdAmount(json.creatorNetUsd ?? 0)} USD added to earnings.`,
        '🤝'
      );
      return true;
    } catch {
      showToast('Unable to submit brand deal right now.', '⚠️');
      return false;
    }
  };

  const handleSubmitKyc = async (
    payload: KycSubmitPayload
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!fbUser) {
      setAuthModalOpen(true);
      showToast('Sign in to submit creator KYC verification.', '🔐');
      return { ok: false, error: 'Sign in required.' };
    }
    try {
      const token = await fbUser.getIdToken();
      const res = await fetch('/api/creator/kyc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        return { ok: false, error: json.error || 'KYC submission failed.' };
      }
      await refreshEarningsDashboard(fbUser);
      showToast('KYC verification details submitted for compliance review', '🛡️');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to reach KYC verification service.' };
    }
  };

  const handleReconcileWithdrawal = async (reference: string) => {
    if (!fbUser) return;
    try {
      const token = await fbUser.getIdToken();
      const res = await fetch(`/api/payouts/reconcile/${encodeURIComponent(reference)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as {
        reconciled?: boolean;
        message?: string;
        error?: string;
        receipt?: WithdrawalRecord;
      };
      if (!res.ok) {
        showToast(json.error || 'Payout reconciliation check failed.', '⚠️');
        return;
      }
      if (json.receipt) {
        showToast(
          `Payout ${reference}: ${normalizeWithdrawalStatus(json.receipt.status).replace('_', ' ').toUpperCase()}`,
          '🔄'
        );
      } else if (json.message) {
        showToast(json.message, 'ℹ️');
      }
      await Promise.all([refreshServerWallet(fbUser), refreshEarningsDashboard(fbUser)]);
    } catch {
      showToast('Unable to reconcile payout right now.', '⚠️');
    }
  };

  // Withdrawal Handler (KES primary — M-Pesa, Kenyan Bank & PayPal)
  const handleRequestWithdrawal = async ({
    amountKes,
    amountUsd,
    channel,
    destination,
    bankCode,
    bankName,
    accountName,
    clientRequestId,
  }: WithdrawalSubmitPayload): Promise<WithdrawalSubmitResult> => {
    if (!fbUser) {
      setAuthModalOpen(true);
      const error = 'Sign in to submit creator withdrawal requests.';
      showToast(error, '🔐');
      return { ok: false, error };
    }

    const effectiveKes = Math.round(amountKes * 100) / 100;
    const effectiveUsd =
      typeof amountUsd === 'number' && amountUsd > 0
        ? Math.round(amountUsd * 100) / 100
        : Math.round((effectiveKes / Math.max(1, economyConfig.kesPerUsd)) * 100) / 100;

    const liveAvailableKes = Math.max(
      wallet.availableEarningsKes,
      earningsDashboard?.wallet?.availableEarningsKes ?? 0
    );
    if (effectiveKes > liveAvailableKes + 0.001) {
      const error = 'Insufficient available creator earnings (KES) for this withdrawal request.';
      showToast(error, '⚠️');
      return { ok: false, error };
    }

    let createdReceipt: WithdrawalRecord | null = null;
    let serverWallet: WalletState | null = null;
    let serverDispatchNote: string | undefined;
    let resolvedRef = `WD_${Date.now().toString().slice(-6)}`;
    let resolvedDestination = destination.trim();
    try {
      const token = await fbUser.getIdToken();
      let biometricProof: string | null = null;
      if (biometricStatus.enabled && biometricStatus.protectWithdrawal) {
        biometricProof = await requestBiometricProof(
          'withdrawal',
          'Authorize Creator Withdrawal',
          `Verify biometrics or Security PIN before requesting KES ${effectiveKes.toLocaleString()} payout via ${channel.toUpperCase()}.`
        );
        if (!biometricProof) {
          const error = 'Withdrawal cancelled — biometric verification required.';
          showToast(error, '🛡️');
          return { ok: false, error };
        }
      }

      const runWithdrawRequest = async (proofToken: string | null) => {
        const res = await fetch('/api/payouts/withdraw', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            ...(proofToken ? { 'X-Biometric-Proof': proofToken } : {}),
          },
          body: JSON.stringify({
            amountKes: effectiveKes,
            amountUsd: effectiveUsd,
            channel,
            destination,
            bankCode,
            bankName,
            accountName,
            clientRequestId,
            ageVerified: user.ageVerified,
            fullName: user.name,
          }),
        });
        const json = (await res.json()) as {
          error?: string;
          code?: string;
          duplicate?: boolean;
          dispatchNote?: string;
          wallet?: WalletState;
          receipt?: WithdrawalRecord;
        };
        return { res, json };
      };

      let { res, json } = await runWithdrawRequest(biometricProof);
      if (res.status === 403 && json.code === 'BIOMETRIC_REQUIRED') {
        const latestBio = await fetchBiometricStatus(token);
        setBiometricStatus(latestBio);
        const retryProof = await requestBiometricProof(
          'withdrawal',
          'Authorize Creator Withdrawal',
          `Biometric verification is required before requesting KES ${effectiveKes.toLocaleString()} via ${channel.toUpperCase()}.`
        );
        if (!retryProof) {
          const error = 'Withdrawal cancelled — biometric verification required.';
          showToast(error, '🛡️');
          return { ok: false, error };
        }
        ({ res, json } = await runWithdrawRequest(retryProof));
      }

      if (!res.ok) {
        const error = json.error || 'Payout validation failed.';
        showToast(error, '⚠️');
        return { ok: false, error };
      }
      if (json.receipt) {
        createdReceipt = {
          ...json.receipt,
          status: normalizeWithdrawalStatus(json.receipt.status),
        };
        resolvedRef = json.receipt.reference || resolvedRef;
        resolvedDestination = json.receipt.destination || resolvedDestination;
      }
      if (json.wallet) {
        serverWallet = json.wallet;
      }
      if (json.duplicate) {
        showToast(`Existing withdrawal ${resolvedRef} preserved (duplicate blocked).`, '🛡️');
        await Promise.all([refreshServerWallet(fbUser), refreshEarningsDashboard(fbUser)]);
        return {
          ok: true,
          duplicate: true,
          reference: resolvedRef,
          status: createdReceipt?.status ?? 'pending',
          amountKes: createdReceipt?.amountKes ?? effectiveKes,
          feeKes: createdReceipt?.feeKes,
          netAmountKes: createdReceipt?.netAmountKes,
          dispatchNote: json.dispatchNote,
        };
      }
      if (json.dispatchNote) {
        serverDispatchNote = json.dispatchNote;
      }
    } catch {
      const error = 'Unable to reach payout verification service. Try again shortly.';
      showToast(error, '⚠️');
      return { ok: false, error };
    }

    const nextWallet: WalletState = serverWallet ?? {
      ...wallet,
      availableEarningsKes: Math.max(0, wallet.availableEarningsKes - effectiveKes),
      pendingEarningsKes: wallet.pendingEarningsKes + effectiveKes,
    };
    applyAuthoritativeServerWallet(fbUser.uid, nextWallet);
    const receiptToInsert: WithdrawalRecord = createdReceipt ?? {
      id: `wd_${Date.now()}`,
      amountKes: effectiveKes,
      amountUsd: effectiveUsd,
      channel,
      destination: resolvedDestination,
      status: 'pending',
      reference: resolvedRef,
      createdAt: 'Just now',
    };
    setWithdrawals((prev) => [
      receiptToInsert,
      ...prev.filter((w) => w.reference !== receiptToInsert.reference),
    ]);
    showToast(
      `Withdrawal ${resolvedRef} (KES ${effectiveKes.toLocaleString()}) · ${receiptToInsert.status.replace('_', ' ')}`,
      '🏦'
    );
    await submitWithdrawalToFirestore({
      uid: fbUser.uid,
      amountKes: effectiveKes,
      channel,
      destination: resolvedDestination,
      reference: resolvedRef,
      nextWallet,
    });
    await Promise.all([refreshServerWallet(fbUser), refreshEarningsDashboard(fbUser)]);
    return {
      ok: true,
      reference: resolvedRef,
      status: receiptToInsert.status,
      amountKes: receiptToInsert.amountKes,
      feeKes: receiptToInsert.feeKes,
      netAmountKes: receiptToInsert.netAmountKes,
      dispatchNote: serverDispatchNote,
    };
  };

  // Safety Reports & Support Tickets
  const handleSubmitReport = async (reason: string) => {
    if (!reportTarget) return;
    if (!fbUser) {
      setReportTarget(null);
      setAuthModalOpen(true);
      showToast('Sign in to file an official moderation report.', '🔐');
      return;
    }

    const newReport: ModerationReport = {
      id: `rep_${Date.now()}`,
      targetType: reportTarget.type,
      targetId: reportTarget.id,
      reason,
      status: 'open',
      createdAt: 'Just now',
    };
    setReports((prev) => [newReport, ...prev]);
    setReportTarget(null);
    showToast('Safety report submitted for moderation review.', '🛡️');
    try {
      const token = await fbUser.getIdToken();
      await fetch('/api/moderation/reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          targetType: reportTarget.type,
          targetId: reportTarget.id,
          reason,
          reporterHandle: user.handle,
        }),
      });
    } catch {
      // Offline/fallback continues to Firestore write
    }
    await createReportInFirestore({
      reporterUid: fbUser.uid,
      targetType: reportTarget.type,
      targetId: reportTarget.id,
      reason,
    });
  };

  const handleSubmitTicket = async (payload: {
    category: string;
    subject: string;
    message: string;
  }) => {
    if (!fbUser) {
      setAuthModalOpen(true);
      showToast('Sign in to create a reference-tracked support ticket.', '🔐');
      return;
    }

    const referenceCode = `VYBE-SUP-${Math.floor(100000 + Math.random() * 900000)}`;
    setTickets((prev) => [
      {
        id: `tkt_${Date.now()}`,
        referenceCode,
        category: payload.category,
        subject: payload.subject,
        message: payload.message,
        status: 'open',
        createdAt: 'Just now',
      },
      ...prev,
    ]);
    showToast(`Support ticket ${referenceCode} created`, '📩');
    await createSupportTicketInFirestore({
      uid: fbUser.uid,
      referenceCode,
      ...payload,
    });
  };

  // Admin Handlers
  const handleAdminResolveReport = async (reportId: string) => {
    setReports((prev) =>
      prev.map((r) => (r.id === reportId ? { ...r, status: 'resolved' } : r))
    );
    setAuditLogs((prev) => [
      { id: `log_${Date.now()}`, action: 'Resolved Report', targetId: reportId, time: 'Just now' },
      ...prev,
    ]);
    showToast('Report marked resolved', '✓');
    if (fbUser && isAdmin) {
      await adminResolveReportInFirestore(reportId);
      await adminLogAction(fbUser.uid, fbUser.email || ADMIN_EMAIL, 'resolve_report', reportId);
    }
  };

  const handleAdminRemoveVideo = async (videoId: string) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === videoId ? { ...p, status: 'removed' } : p))
    );
    setAuditLogs((prev) => [
      { id: `log_${Date.now()}`, action: 'Removed Video', targetId: videoId, time: 'Just now' },
      ...prev,
    ]);
    showToast('Video removed from public feed', '🛡️');
    if (fbUser && isAdmin) {
      await adminRemoveVideoInFirestore(videoId);
      await adminLogAction(fbUser.uid, fbUser.email || ADMIN_EMAIL, 'remove_video', videoId);
    }
  };

  const handleAdminUpdateWithdrawalStatus = async (
    withdrawalId: string,
    status: LegacyWithdrawalStatus
  ) => {
    const normalized = normalizeWithdrawalStatus(status);
    const targetWd = withdrawals.find((w) => w.id === withdrawalId);
    setWithdrawals((prev) =>
      prev.map((w) => (w.id === withdrawalId ? { ...w, status: normalized } : w))
    );
    setAuditLogs((prev) => [
      { id: `log_${Date.now()}`, action: `Withdrawal ${normalized}`, targetId: withdrawalId, time: 'Just now' },
      ...prev,
    ]);
    showToast(`Withdrawal marked ${normalized.replace('_', ' ')}`, '💸');
    if (fbUser && isAdmin) {
      if (targetWd?.reference) {
        const token = await fbUser.getIdToken();
        void fetch(`/api/admin/payouts/${encodeURIComponent(targetWd.reference)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: normalized }),
        });
      }
      await adminUpdateWithdrawalStatusInFirestore(withdrawalId, normalized);
      await adminLogAction(fbUser.uid, fbUser.email || ADMIN_EMAIL, `withdrawal_${normalized}`, withdrawalId);
      void refreshEarningsDashboard(fbUser);
    }
  };

  const handleAdminSaveEconomyConfig = async (nextConfig: EconomyConfig) => {
    setEconomyConfig(nextConfig);
    setAuditLogs((prev) => [
      { id: `log_${Date.now()}`, action: 'Updated Economy Config', targetId: 'economyConfig/global', time: 'Just now' },
      ...prev,
    ]);
    showToast('Global economy & fraud settings saved', '⚙️');
    if (fbUser && isAdmin) {
      const token = await fbUser.getIdToken();
      void fetch('/api/admin/economy-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(nextConfig),
      });
      await saveEconomyConfigToFirestore(nextConfig);
      await adminLogAction(fbUser.uid, fbUser.email || ADMIN_EMAIL, 'save_economy_config', 'economyConfig/global');
    }
  };

  const handleAdminUpsertGift = async (gift: GiftTier, isNew = false) => {
    setGiftCatalog((prev) => {
      const exists = prev.some((g) => g.id === gift.id);
      if (exists) return prev.map((g) => (g.id === gift.id ? gift : g));
      return [gift, ...prev];
    });
    setAuditLogs((prev) => [
      {
        id: `log_${Date.now()}`,
        action: isNew ? 'Created Gift' : 'Updated Gift',
        targetId: gift.id,
        time: 'Just now',
      },
      ...prev,
    ]);
    showToast(isNew ? `Created ${gift.name}` : `Updated ${gift.name}`, '🎁');
    if (fbUser && isAdmin) {
      const token = await fbUser.getIdToken();
      void fetch('/api/admin/gift-catalog', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ gift }),
      });
      await upsertGiftCatalogItemToFirestore(gift);
      await adminLogAction(
        fbUser.uid,
        fbUser.email || ADMIN_EMAIL,
        isNew ? 'create_gift' : 'update_gift',
        gift.id
      );
    }
  };

  const handleAdminSaveGiftCategory = async (category: GiftCategoryConfig) => {
    setGiftCategories((prev) => {
      const exists = prev.some((c) => c.id === category.id);
      const next = exists
        ? prev.map((c) => (c.id === category.id ? category : c))
        : [...prev, category];
      return [...next].sort((a, b) => a.sortOrder - b.sortOrder);
    });
    setAuditLogs((prev) => [
      { id: `log_${Date.now()}`, action: 'Saved Gift Category', targetId: category.name, time: 'Just now' },
      ...prev,
    ]);
    showToast(`Collection "${category.name}" saved`, '✨');
    if (fbUser && isAdmin) {
      try {
        const token = await fbUser.getIdToken();
        const res = await fetch('/api/admin/gift-categories', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ category }),
        });
        if (res.ok) {
          const data = (await res.json()) as { categories?: GiftCategoryConfig[] };
          if (Array.isArray(data.categories)) setGiftCategories(data.categories);
        }
      } catch {
        // Keep local optimistic update
      }
    }
  };

  const handleAdminDeleteGiftCategory = async (categoryId: string) => {
    setGiftCategories((prev) => prev.filter((c) => c.id !== categoryId));
    setAuditLogs((prev) => [
      { id: `log_${Date.now()}`, action: 'Deleted Gift Category', targetId: categoryId, time: 'Just now' },
      ...prev,
    ]);
    showToast('Gift collection removed', '🗑️');
    if (fbUser && isAdmin) {
      try {
        const token = await fbUser.getIdToken();
        const res = await fetch(
          `/api/admin/gift-categories/${encodeURIComponent(categoryId)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (res.ok) {
          const data = (await res.json()) as { categories?: GiftCategoryConfig[] };
          if (Array.isArray(data.categories)) setGiftCategories(data.categories);
        }
      } catch {
        // Ignore offline fallback
      }
    }
  };

  const handleAdminReconcileTransaction = async (
    txId: string,
    status: 'refunded' | 'chargeback'
  ) => {
    const targetTx = transactions.find((t) => t.id === txId);
    setTransactions((prev) =>
      prev.map((t) => (t.id === txId ? { ...t, status } : t))
    );
    setAuditLogs((prev) => [
      { id: `log_${Date.now()}`, action: `Reconciled ${status}`, targetId: txId, time: 'Just now' },
      ...prev,
    ]);
    showToast(`Transaction marked ${status}`, '🧾');
    if (fbUser && isAdmin) {
      if (targetTx?.reference) {
        const token = await fbUser.getIdToken();
        void fetch('/api/payments/reconcile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            reference: targetTx.reference,
            action: status,
          }),
        });
      }
      await reconcileTransactionInFirestore(txId, status);
      await adminLogAction(fbUser.uid, fbUser.email || ADMIN_EMAIL, `reconcile_${status}`, txId);
    }
  };

  const handleOpenCreatorProfile = useCallback(
    async (post: VybePost) => {
      const currentUid = fbUser?.uid || user.uid;
      const isSelf = Boolean(
        post.isMine || (currentUid && post.authorUid && post.authorUid === currentUid)
      );
      if (isSelf) {
        setActiveSection('profile');
        return;
      }

      const reqSeq = ++creatorLoadSeqRef.current;
      const cleanHandle = post.handle.startsWith('@') ? post.handle : `@${post.handle}`;
      const handleLower = cleanHandle.toLowerCase();

      if (activeSection !== 'creator_profile') {
        creatorReturnSectionRef.current = activeSection;
      }
      setActivePostId(post.id);

      const seedMeta = SEED_CREATOR_DIRECTORY.find(
        (c) =>
          (post.authorUid && c.uid === post.authorUid) ||
          c.handle.toLowerCase() === handleLower
      );
      const matchCandidate = matchCandidates.find(
        (m) => m.handle.toLowerCase() === handleLower
      );
      const threadAvatar = threads.find(
        (t) => t.handle.toLowerCase() === handleLower
      )?.avatarUrl;

      const localPosts = posts.filter(
        (p) =>
          ((post.authorUid && p.authorUid === post.authorUid) ||
            p.handle.toLowerCase() === handleLower) &&
          p.status === 'published' &&
          !p.isPrivate
      );
      const localLikes = localPosts.reduce(
        (sum, p) => sum + Math.max(0, Number(p.likes) || 0),
        0
      );
      const initialAvatar =
        post.authorAvatarUrl || seedMeta?.avatarUrl || threadAvatar || undefined;
      const initialName =
        post.authorName || seedMeta?.name || matchCandidate?.name || cleanHandle.replace(/^@/, '');
      const initialFollowed =
        followedHandles.some((h) => h.toLowerCase() === handleLower) ||
        localPosts.some((p) => p.followed) ||
        Boolean(post.followed);

      const knownUid = isLikelyFirebaseUid(post.authorUid)
        ? post.authorUid.trim()
        : isLikelyFirebaseUid(seedMeta?.uid)
        ? seedMeta!.uid
        : '';

      const initialProfile: CreatorProfileData = {
        uid: knownUid,
        handle: cleanHandle,
        name: initialName,
        bio:
          seedMeta?.bio ||
          matchCandidate?.bio ||
          `${initialName} is creating on Vybe Connect.`,
        avatarUrl: initialAvatar,
        avatarInitials:
          post.avatarInitials || seedMeta?.avatarInitials || getInitials(initialName),
        verified: Boolean(post.verified || seedMeta?.verified),
        city: seedMeta?.city || matchCandidate?.city,
        country: seedMeta?.country || matchCandidate?.country,
        specialty: seedMeta?.specialty || post.category,
        interests:
          seedMeta?.interests ||
          matchCandidate?.interests ||
          (post.category ? [post.category] : []),
        followersCount: seedMeta?.followersCount || '1',
        followingCount: seedMeta?.followingCount ?? 0,
        likesCount: seedMeta?.likesCount || formatNumber(localLikes),
        isFollowed: initialFollowed,
        posts: localPosts.length > 0 ? localPosts : [post],
      };

      setViewedCreator(initialProfile);
      setViewedCreatorLoading(true);
      setActiveSection('creator_profile');

      try {
        if (typeof window !== 'undefined' && window.history?.pushState) {
          if (!window.history.state?.vybeCreatorUid) {
            window.history.pushState(
              { ...(window.history.state || {}), vybeCreatorUid: initialProfile.uid || cleanHandle },
              ''
            );
          } else {
            window.history.replaceState(
              { ...(window.history.state || {}), vybeCreatorUid: initialProfile.uid || cleanHandle },
              ''
            );
          }
        }
      } catch {
        // ignore history API errors in restricted sandbox
      }

      try {
        const token = fbUser ? await fbUser.getIdToken().catch(() => null) : null;
        const resolvedDirectoryUser = knownUid
          ? null
          : await resolvePublicUserAccount({ handle: cleanHandle });
        const lookupUid = knownUid || resolvedDirectoryUser?.uid || '';

        const [srvRes, fsCreator] = await Promise.all([
          fetch(
            `/api/creators/profile?uid=${encodeURIComponent(
              lookupUid
            )}&handle=${encodeURIComponent(cleanHandle)}`,
            token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
          )
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          lookupUid
            ? fetchPublicCreatorProfileFromFirestore(lookupUid)
            : Promise.resolve(null),
        ]);

        if (creatorLoadSeqRef.current !== reqSeq) return;

        const srvProfile = (srvRes as {
          found?: boolean;
          profile?: {
            uid: string;
            handle: string;
            displayName: string;
            bio: string;
            avatarUrl?: string;
            verified: boolean;
            interests: string[];
            followersCount: number;
            followingCount: number;
            likesCount: number;
            isFollowed: boolean;
            posts: Array<{
              id: string;
              authorUid: string;
              authorHandle: string;
              authorName: string;
              authorAvatarUrl?: string;
              caption: string;
              sound?: string;
              visualTag?: string;
              themeIndex?: number;
              mediaUrl?: string;
              posterUrl?: string;
              mediaType?: 'image' | 'video';
              category: string;
              hashtags: string[];
              likes: number;
              views: number;
              reposts?: number;
              comments: Array<{
                id: string;
                userHandle: string;
                text: string;
                createdAt: string;
              }>;
              createdAt: string;
            }>;
          } | null;
        } | null)?.profile;

        setViewedCreator((prev) => {
          if (!prev || creatorLoadSeqRef.current !== reqSeq) return prev;
          const mappedSrvPosts: VybePost[] = Array.isArray(srvProfile?.posts)
            ? srvProfile.posts.map((sp) => ({
                id: sp.id,
                authorUid: sp.authorUid,
                authorName: sp.authorName || srvProfile.displayName || prev.name,
                handle: sp.authorHandle || prev.handle,
                avatarInitials: getInitials(sp.authorName || prev.name),
                authorAvatarUrl: sp.authorAvatarUrl || srvProfile.avatarUrl || prev.avatarUrl,
                verified: Boolean(srvProfile.verified || prev.verified),
                followed: Boolean(srvProfile.isFollowed || prev.isFollowed),
                isMine: false,
                caption: sp.caption,
                sound: sp.sound || 'Original Sound · Vybe Studio',
                category: sp.category || 'Creators',
                hashtags: Array.isArray(sp.hashtags) ? sp.hashtags : [],
                mediaUrl: sp.mediaUrl,
                posterUrl: sp.posterUrl,
                mediaType: sp.mediaType,
                visualTag: sp.visualTag || `${sp.category || 'Creators'} · Community`,
                themeIndex: typeof sp.themeIndex === 'number' ? sp.themeIndex : 0,
                likes: sp.likes ?? 0,
                liked: false,
                saved: false,
                saves: 0,
                shares: 0,
                views: sp.views ?? 0,
                watchTimeScore: 90,
                publishedAt: sp.createdAt,
                status: 'published',
                comments: Array.isArray(sp.comments)
                  ? sp.comments.map((c) => ({
                      id: c.id,
                      user: c.userHandle,
                      text: c.text,
                      time: 'Saved',
                    }))
                  : [],
              }))
            : [];

          const mergedPostsMap = new Map<string, VybePost>();
          for (const lp of prev.posts) mergedPostsMap.set(lp.id, lp);
          for (const sp of mappedSrvPosts) {
            if (!mergedPostsMap.has(sp.id)) mergedPostsMap.set(sp.id, sp);
          }

          const finalUid =
            fsCreator?.uid || srvProfile?.uid || lookupUid || prev.uid;
          const resolvedName =
            fsCreator?.name || srvProfile?.displayName || resolvedDirectoryUser?.name || prev.name;
          const resolvedHandle =
            fsCreator?.handle || srvProfile?.handle || resolvedDirectoryUser?.handle || prev.handle;
          const resolvedBio =
            fsCreator?.bio || srvProfile?.bio || prev.bio;
          const resolvedAvatar =
            srvProfile?.avatarUrl || resolvedDirectoryUser?.avatarUrl || prev.avatarUrl;
          const resolvedInterests =
            fsCreator?.interests && fsCreator.interests.length > 0
              ? fsCreator.interests
              : srvProfile?.interests && srvProfile.interests.length > 0
              ? srvProfile.interests
              : prev.interests;

          return {
            ...prev,
            uid: finalUid,
            handle: resolvedHandle,
            name: resolvedName,
            bio: resolvedBio,
            avatarUrl: resolvedAvatar,
            avatarInitials:
              fsCreator?.avatarInitials || getInitials(resolvedName) || prev.avatarInitials,
            verified:
              srvProfile && typeof srvProfile.verified === 'boolean'
                ? Boolean(
                    srvProfile.verified ||
                      fsCreator?.verified ||
                      resolvedDirectoryUser?.verified ||
                      isOfficialVybeAccount({ uid: finalUid })
                  )
                : Boolean(
                    fsCreator?.verified ||
                      resolvedDirectoryUser?.verified ||
                      prev.verified ||
                      isOfficialVybeAccount({ uid: finalUid })
                  ),
            interests: resolvedInterests,
            followersCount:
              typeof fsCreator?.followersCount === 'number' && fsCreator.followersCount > 0
                ? formatNumber(fsCreator.followersCount)
                : srvProfile && srvProfile.followersCount > 0 && !seedMeta
                ? formatNumber(srvProfile.followersCount)
                : prev.followersCount,
            followingCount:
              typeof fsCreator?.followingCount === 'number'
                ? fsCreator.followingCount
                : srvProfile && srvProfile.followingCount > 0
                ? srvProfile.followingCount
                : prev.followingCount,
            likesCount:
              typeof fsCreator?.likesCount === 'number' && fsCreator.likesCount > 0
                ? formatNumber(fsCreator.likesCount)
                : srvProfile && srvProfile.likesCount > 0 && !seedMeta
                ? formatNumber(srvProfile.likesCount)
                : prev.likesCount,
            isFollowed: Boolean(srvProfile?.isFollowed || prev.isFollowed),
            posts: Array.from(mergedPostsMap.values()),
          };
        });
      } finally {
        if (creatorLoadSeqRef.current === reqSeq) {
          setViewedCreatorLoading(false);
        }
      }
    },
    [
      activeSection,
      fbUser,
      followedHandles,
      matchCandidates,
      posts,
      resolvePublicUserAccount,
      threads,
      user.uid,
    ]
  );

  const openCreatorProfileByHandle = useCallback(
    (rawHandle: string, userMeta?: Partial<SearchUserSelectionMeta>) => {
      const cleanHandle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;
      const matchingPost = posts.find(
        (p) =>
          (userMeta?.uid && isLikelyFirebaseUid(userMeta.uid) && p.authorUid === userMeta.uid) ||
          p.handle.toLowerCase() === cleanHandle.toLowerCase()
      );
      if (matchingPost) {
        void handleOpenCreatorProfile(
          userMeta?.uid && isLikelyFirebaseUid(userMeta.uid) && !matchingPost.authorUid
            ? { ...matchingPost, authorUid: userMeta.uid }
            : matchingPost
        );
        return;
      }
      const seedCreator = SEED_CREATOR_DIRECTORY.find(
        (c) => c.handle.toLowerCase() === cleanHandle.toLowerCase()
      );
      const matchCand = matchCandidates.find(
        (m) => m.handle.toLowerCase() === cleanHandle.toLowerCase()
      );
      void handleOpenCreatorProfile({
        id: `profile_${cleanHandle}`,
        authorUid:
          (userMeta?.uid && isLikelyFirebaseUid(userMeta.uid) ? userMeta.uid : '') ||
          seedCreator?.uid ||
          '',
        authorName:
          userMeta?.name ||
          seedCreator?.name ||
          matchCand?.name ||
          cleanHandle.replace(/^@/, ''),
        handle: cleanHandle,
        avatarInitials: getInitials(
          userMeta?.name || seedCreator?.name || matchCand?.name || cleanHandle
        ),
        authorAvatarUrl:
          userMeta?.avatarUrl ||
          seedCreator?.avatarUrl ||
          (matchCand as (MatchCandidate & { avatarUrl?: string }) | undefined)?.avatarUrl,
        verified: Boolean(
          userMeta?.verified || userMeta?.isOfficialAccount || seedCreator?.verified
        ),
        followed: followedHandles.some(
          (h) => h.toLowerCase() === cleanHandle.toLowerCase()
        ),
        isMine: false,
        caption: '',
        sound: '',
        category: seedCreator?.specialty || 'Creators',
        hashtags: [],
        visualTag: 'Creator',
        themeIndex: 0,
        likes: 0,
        liked: false,
        saved: false,
        saves: 0,
        shares: 0,
        watchTimeScore: 90,
        status: 'published',
        comments: [],
      });
    },
    [followedHandles, handleOpenCreatorProfile, matchCandidates, posts]
  );

  const handleCloseCreatorProfile = useCallback(() => {
    setViewedCreator(null);
    setViewedCreatorLoading(false);
    const returnTarget = creatorReturnSectionRef.current || 'home';
    setActiveSection(returnTarget);
    try {
      if (typeof window !== 'undefined' && window.history?.state?.vybeCreatorUid) {
        window.history.back();
      }
    } catch {
      // ignore history errors
    }
  }, []);

  const handleHashtagClick = (tag: string) => {
    setDiscoverQuery(tag);
    setActiveSection('sounds');
  };

  const activeCommentPost = posts.find((p) => p.id === commentPostId) ?? null;

  const sectionLabel: Record<AppSection, string> = {
    home: 'Feed',
    discover: 'Discover',
    friends: 'Friends',
    sounds: 'Music',
    recommendations: 'Discover',
    match: 'Match',
    communities: 'Communities',
    inbox: 'Chat & Inbox',
    profile: 'Profile',
    creator_profile: viewedCreator?.handle || 'Creator Profile',
    wallet: 'Wallet & Ledger',
    giftstore: 'Gift Store',
    creator: 'Creator Studio',
    insights: 'Creator Studio',
    leaderboard: 'Leaderboard',
    premium: 'VYBE+ Premium',
    settings: 'Settings',
    help: 'Help & Safety',
    legal: 'Help & Safety',
    admin: 'Admin Dashboard',
    calendar: 'Discover',
    meet: 'Match',
    contacts: 'Discover',
    google_search: 'Discover',
  };

  if (!authInitialized) {
    return (
      <div className="relative flex h-[100dvh] w-screen items-center justify-center bg-[#10101B] text-white overflow-hidden">
        <div className="flex flex-col items-center gap-3 animate-pulse">
          <div className="flex items-center gap-1.5">
            <span className="font-display font-extrabold italic text-2xl text-white">
              VYBE
            </span>
            <span className="font-display font-extrabold text-xl text-vybeCyan">
              CONNECT
            </span>
          </div>
          <p className="text-xs text-zinc-400 tracking-wide">
            Preparing your session...
          </p>
        </div>
      </div>
    );
  }

  if (!fbUser) {
    return (
      <div className="relative flex flex-col h-[100dvh] w-screen bg-[#10101B] text-white overflow-hidden">
        {/* Toast Notification Banner */}
        <div
          aria-live="polite"
          className={`fixed top-5 left-1/2 -translate-x-1/2 z-[90] pointer-events-none transition-all duration-300 ${
            toast.visible
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 -translate-y-3'
          }`}
        >
          <div className="glass px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-2.5 border border-vybeCyan/35 max-w-[90vw]">
            <span aria-hidden="true" className="text-base shrink-0">
              {toast.icon}
            </span>
            <span className="text-xs font-semibold text-white tracking-wide">
              {toast.text}
            </span>
          </div>
        </div>
        <OfflineIndicator />

        {guestViewingLegal ? (
          <div className="flex flex-col h-full w-full overflow-hidden">
            <header className="shrink-0 h-13 bg-[#10101B] border-b border-white/10 px-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setGuestViewingLegal(false)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-vybeCyan" />
                <span>Back to Sign In</span>
              </button>
              <div className="flex items-center gap-1.5">
                <span className="font-display font-extrabold italic text-sm text-white">
                  VYBE
                </span>
                <span className="font-display font-extrabold text-xs text-vybeCyan">
                  LEGAL &amp; SAFETY
                </span>
              </div>
            </header>
            <div className="flex-1 overflow-hidden">
              <HelpAndSafetyView
                initialTab="legal"
                tickets={[]}
                onSubmitTicket={() => {
                  showToast('Please sign in first to submit a support ticket.', '🔐');
                  setGuestViewingLegal(false);
                }}
              />
            </div>
          </div>
        ) : (
          <AuthOnboardingModal
            open
            required
            loading={authLoading}
            errorMsg={authError}
            isUnauthorizedDomainError={authUnauthorizedDomainError}
            onClose={() => {}}
            onClearError={() => {
              setAuthError(null);
              setAuthUnauthorizedDomainError(false);
            }}
            onEmailLogin={(email, password) => handleEmailLogin(email, password)}
            onEmailRegister={(email, password, displayName) =>
              handleEmailRegister(email, password, displayName)
            }
            onPasswordReset={(email) => handlePasswordReset(email)}
            onPhoneEmailAuth={(emailHint) => void handlePhoneEmailAuth(emailHint)}
            onOpenLegalPortal={() => setGuestViewingLegal(true)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="relative flex h-[100dvh] w-screen bg-[#10101B] text-white overflow-hidden">
      {/* Toast Notification Banner */}
      <div
        aria-live="polite"
        className={`fixed top-5 left-1/2 -translate-x-1/2 z-[90] pointer-events-none transition-all duration-300 ${
          toast.visible
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 -translate-y-3'
        }`}
      >
        <div className="glass px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-2.5 border border-vybeCyan/35 max-w-[90vw]">
          <span aria-hidden="true" className="text-base shrink-0">
            {toast.icon}
          </span>
          <span className="text-xs font-semibold text-white tracking-wide">
            {toast.text}
          </span>
        </div>
      </div>

      {/* Tiered 3D Video-Style Gift Celebration Overlay (Starter -> Legendary) */}
      {celebration && (
        <Suspense fallback={null}>
          <LazyGiftCelebrationOverlay
            celebration={celebration}
            queueCount={queuedCelebrationCount}
            onDismiss={dismissCelebration}
          />
        </Suspense>
      )}
      <OfflineIndicator />

      {/* Hidden HTML5 Audio Player for Direct Phone Music Uploads */}
      <audio
        ref={phoneAudioRef}
        loop
        preload="auto"
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          const startSec = activePost?.soundStartSec ?? 0;
          const endSec = activePost?.soundEndSec ?? 0;
          if (startSec > 0 && el.currentTime < startSec) {
            el.currentTime = startSec;
          } else if (endSec > startSec && el.currentTime >= endSec) {
            el.currentTime = startSec;
          }
        }}
        className="hidden"
      />

      {/* Desktop Left Navigation Rail */}
      <DesktopSidebar
        activeSection={activeSection}
        feedMode={feedMode}
        unreadCount={unreadNotificationsCount}
        pendingFriendRequestsCount={pendingFriendRequestsCount}
        purchasedCoins={wallet.purchasedCoins}
        bonusCoins={wallet.bonusCoins ?? 0}
        availableEarningsKes={wallet.availableEarningsKes}
        user={user}
        isAdmin={isAdmin}
        giftsVisible={economyConfig.giftsVisible}
        premiumActive={Boolean(premiumState?.entitlements.isActive)}
        showPremiumBadge={premiumState?.preferences.showBadge !== false}
        onNavigate={(sec) => {
          if (sec === 'inbox') {
            handleOpenChatInbox();
          } else {
            setActiveSection(sec);
          }
        }}
        onSwitchFeedMode={setFeedMode}
        onOpenCreate={() => {
          setCreatePrefillTag('');
          setCreateModalOpen(true);
        }}
        onOpenTopUp={() => setTopUpOpen(true)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Persistent Desktop Top Navigation Bar with Search Toggle */}
        <header className="hidden lg:flex shrink-0 h-13 bg-[#10101B] border-b border-white/10 px-6 items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-display font-extrabold text-sm text-white truncate">
              {sectionLabel[activeSection]}
            </span>
            <span className="text-xs text-zinc-500">·</span>
            <span className="text-[11px] font-semibold text-zinc-400 truncate">
              WATCH + MATCH + CHAT + CREATE + EARN
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSearchInitialFilter('all');
                setGlobalSearchOpen((s) => !s);
              }}
              aria-label="Toggle platform search"
              aria-expanded={globalSearchOpen}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer ${
                globalSearchOpen
                  ? 'bg-vybePurple/20 border-vybePurple text-white'
                  : 'bg-[#1C1C2B] border-white/10 hover:border-vybePurple/60 text-zinc-300 hover:text-white'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search users, #hashtags, communities...</span>
            </button>

            {activeSection !== 'giftstore' && activeSection !== 'discover' && (
              <button
                type="button"
                onClick={() => setActiveSection('friends')}
                aria-label={
                  pendingFriendRequestsCount > 0
                    ? `Open Friends (${pendingFriendRequestsCount} pending friend requests)`
                    : 'Open Friends'
                }
                title="Friends"
                className={`relative w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer ${
                  activeSection === 'friends'
                    ? 'bg-vybeCyan/15 border-vybeCyan/50 text-vybeCyan'
                    : 'bg-[#1C1C2B] border-white/10 hover:border-vybeCyan/50 text-zinc-200 hover:text-vybeCyan'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                {pendingFriendRequestsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-vybePink text-white text-[10px] font-extrabold flex items-center justify-center leading-none border-2 border-[#10101B] font-mono tabular-nums">
                    {pendingFriendRequestsCount > 9 ? '9+' : pendingFriendRequestsCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </header>

        {needsEmailVerification && fbUser && (
          <div className="shrink-0 bg-vybeCyan/10 border-b border-vybeCyan/25 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-100">
            <span>
              Verify <strong className="text-vybeCyan">{fbUser.email}</strong> to enable full Firestore cloud sync across devices.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleResendEmailVerification()}
                className="px-2.5 py-1 rounded-lg bg-vybeCyan/20 hover:bg-vybeCyan/30 text-vybeCyan font-bold cursor-pointer"
              >
                Resend Email
              </button>
              <button
                type="button"
                onClick={() => void handleCheckEmailVerification(false)}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
              >
                I Verified, Refresh
              </button>
            </div>
          </div>
        )}

        {/* Compact Mobile Top Bar on Secondary Sections */}
        {activeSection !== 'home' &&
          activeSection !== 'inbox' &&
          activeSection !== 'profile' &&
          activeSection !== 'creator_profile' &&
          activeSection !== 'discover' &&
          activeSection !== 'sounds' && (
          <div className="lg:hidden shrink-0 h-12 bg-[#10101B] border-b border-white/10 px-4 flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setActiveSection(lastNonWalletSectionRef.current || 'home')}
                aria-label="Go back"
                className="w-8 h-8 -ml-1 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-200 hover:text-vybeCyan cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <span className="font-display font-extrabold italic text-sm text-white">
                VYBE
              </span>
              <span className="text-xs text-zinc-500">·</span>
              <span className="text-xs font-bold text-vybeCyan truncate">
                {sectionLabel[activeSection]}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setSearchInitialFilter('all');
                  setGlobalSearchOpen((s) => !s);
                }}
                aria-label="Toggle platform search"
                aria-expanded={globalSearchOpen}
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-200 hover:text-vybeCyan cursor-pointer"
              >
                <Search className="w-4.5 h-4.5" />
              </button>
              {activeSection !== 'giftstore' && (
                <>
                  <button
                    type="button"
                    onClick={() => setMobileHubOpen(true)}
                    aria-label="Open platform sections menu"
                    className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-200 hover:text-vybeCyan cursor-pointer"
                  >
                    <LayoutGrid className="w-4.5 h-4.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('friends')}
                    aria-label={
                      pendingFriendRequestsCount > 0
                        ? `Open Friends (${pendingFriendRequestsCount} pending friend requests)`
                        : 'Open Friends'
                    }
                    title="Friends"
                    className={`relative w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer transition ${
                      activeSection === 'friends'
                        ? 'text-vybeCyan'
                        : 'text-zinc-200 hover:text-vybeCyan'
                    }`}
                  >
                    <UserPlus className="w-4.5 h-4.5" />
                    {pendingFriendRequestsCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-vybePink text-white text-[9px] font-extrabold flex items-center justify-center leading-none border-2 border-[#10101B] font-mono tabular-nums">
                        {pendingFriendRequestsCount > 9 ? '9+' : pendingFriendRequestsCount}
                      </span>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        <main className="relative flex-1 w-full overflow-hidden flex items-center justify-center">
          {activeSection === 'home' && (
            <div className="w-full h-full lg:flex lg:items-center lg:justify-center">
              <div className="w-full h-full lg:max-w-[540px] lg:border-x lg:border-white/8 overflow-hidden">
                <FeedView
                  posts={visibleFeedPosts}
                  feedMode={feedMode}
                  activePostId={activePostId}
                  soundEnabled={soundEnabled}
                  unreadCount={unreadNotificationsCount}
                  pendingFriendRequestsCount={pendingFriendRequestsCount}
                  followedHandles={followedHandles}
                  liveHostUid={liveBroadcast.hostUid}
                  liveHostHandle={liveBroadcast.hostHandle}
                  liveHostInitials={liveBroadcast.hostInitials}
                  liveHostVerified={Boolean(
                    liveBroadcast.hostVerified ||
                      isOfficialVybeAccount({ uid: liveBroadcast.hostUid })
                  )}
                  liveTitle={liveBroadcast.title}
                  liveCategory={liveBroadcast.category}
                  liveAllowGifts={liveBroadcast.allowGifts}
                  giftsVisible={economyConfig.giftsVisible}
                  giftCatalog={giftCatalog}
                  liveDiamonds={liveDiamonds}
                  liveViewerCount={liveViewerCount}
                  liveFollowed={liveFollowed}
                  coins={wallet.purchasedCoins}
                  liveMessages={liveMessages}
                  ws={wsSocket}
                  userHandle={user.handle}
                  currentUserAvatarUrl={user.avatarUrl}
                  onTrackWatchSeconds={handleTrackWatchSeconds}
                  onCompleteWatch={handleCompleteWatch}
                  onRegisterView={handleRegisterView}
                  onSwitchFeedMode={setFeedMode}
                  onActivePostChange={setActivePostId}
                  onActivePostPausedChange={setFeedActivePostPaused}
                  externalPaused={createModalOpen || globalSearchOpen}
                  onToggleSound={() => setSoundEnabled((s) => !s)}
                  onToggleLike={handleToggleLike}
                  onDoubleTapLike={handleDoubleTapLike}
                  onToggleSave={handleToggleSave}
                  onToggleFollow={handleToggleFollow}
                  onOpenCreatorProfile={(post) => void handleOpenCreatorProfile(post)}
                  onOpenComments={(id) => setCommentPostId(id)}
                  onOpenGiftTray={(handle, isLive) => {
                    if (economyConfig.giftsVisible || isLive) setGiftTarget({ handle, isLive });
                  }}
                  onSendQuickGift={(handle, giftId, isLive) =>
                    void executeSendGift(handle, giftId, isLive)
                  }
                  onOpenTopUp={() => setTopUpOpen(true)}
                  onSharePost={handleSharePost}
                  onToggleRepost={handleToggleRepost}
                  onReportTarget={(targetType, targetId) =>
                    setReportTarget({ type: targetType, id: targetId })
                  }
                  onNotInterestedPost={handleNotInterestedPost}
                  onHideCreator={(post) => handleHideCreator(post.handle, post.authorName)}
                  onBlockAccount={(post) => handleBlockAccount(post.handle, post.authorName)}
                  onOpenWatchHistory={handleOpenWatchHistoryModal}
                  onOpenDiscoveryPreferences={() => setDiscoveryPrefsModalOpen(true)}
                  hasMoreForYou={hasMoreForYou}
                  loadingMoreForYou={loadingMoreForYou}
                  onLoadMoreForYou={() => void handleLoadMoreForYou()}
                  onHashtagClick={handleHashtagClick}
                  onOpenDiscover={() => {
                    setSearchInitialFilter('users');
                    setGlobalSearchOpen(true);
                  }}
                  onOpenFriends={() => setActiveSection('friends')}
                  onOpenNotifications={handleOpenSystemNotifications}
                  onOpenHub={() => setMobileHubOpen(true)}
                  onToggleLiveFollow={() => setLiveFollowed((f) => !f)}
                  onUploadPhoneMusic={(file) => {
                    void handleUploadPhoneMusic(file, undefined, true);
                  }}
                  onPromoteVideo={() => setActiveSection('creator')}
                  onOpenMusicDiscover={() => {
                    setDiscoverQuery('');
                    setActiveSection('sounds');
                  }}
                  onSendLiveChat={(text) => {
                    setLiveMessages((prev) => [
                      ...prev.slice(-30),
                      {
                        id: `live-me-${Date.now()}`,
                        user: user.handle,
                        text,
                      },
                    ]);
                    if (wsRef.current?.readyState === WebSocket.OPEN) {
                      wsRef.current.send(
                        JSON.stringify({
                          type: 'live:comment',
                          roomId: 'global-live',
                          payload: { user: user.handle, text },
                        })
                      );
                    }
                  }}
                  premiumState={premiumState}
                  getAuthToken={getAuthToken}
                  onOpenPremium={() => setActiveSection('premium')}
                  onNavigateSection={setActiveSection}
                />
              </div>
            </div>
          )}

          {(activeSection === 'discover' || activeSection === 'recommendations') && (
            <DiscoverView
              initialTab={activeSection === 'recommendations' ? 'recommendations' : 'lounge'}
              user={user}
              posts={visibleFeedPosts}
              communities={communities}
              matchCandidates={visibleMatchCandidates}
              unreadCount={unreadNotificationsCount}
              pendingFriendRequestsCount={pendingFriendRequestsCount}
              userInitials={getInitials(user.name)}
              giftsVisible={economyConfig.giftsVisible}
              isSignedIn={Boolean(fbUser)}
              termsAccepted={Boolean(fbUser && user.ageVerified)}
              userUid={fbUser?.uid}
              availableCoins={fbUser ? wallet.purchasedCoins + (wallet.bonusCoins ?? 0) : 0}
              economyConfig={economyConfig}
              premiumState={premiumState}
              initialSearchQuery={discoverQuery}
              followedHandles={followedHandles}
              blockedHandles={blockedHandles}
              hiddenHandles={hiddenCreatorHandles}
              getAuthToken={getAuthToken}
              onWalletSync={(w, opts) => {
                if (fbUser?.uid) {
                  applyAuthoritativeServerWallet(fbUser.uid, w);
                }
                if (opts?.final && fbUser) {
                  void refreshServerWallet(fbUser);
                  void refreshEarningsDashboard(fbUser);
                }
              }}
              onConsumeDiscoverBoost={handleConsumeDiscoverBoost}
              onOpenPremium={() => setActiveSection('premium')}
              onSpendDiscoverCoins={handleSpendDiscoverCoins}
              onRequestSignIn={() => setAuthModalOpen(true)}
              onSendGiftToCreator={(handle) => {
                if (economyConfig.giftsVisible) setGiftTarget({ handle, isLive: false });
              }}
              onOpenSection={setActiveSection}
              onMatchConnect={handleMatchConnect}
              onOpenNotifications={handleOpenSystemNotifications}
              onJumpToPost={(postId) => {
                setActivePostId(postId);
                setActiveSection('home');
                setFeedMode('foryou');
              }}
              onToggleFollowPost={handleToggleFollow}
              onToggleFollowByHandle={handleToggleFollowByHandle}
              onToggleJoinCommunity={handleToggleCommunityJoin}
              onOpenCommunity={(communityId) => {
                setSelectedCommunityId(communityId);
                setActiveSection('communities');
              }}
              onJoinChallenge={(tag) => {
                setCreatePrefillTag(tag);
                setCreateModalOpen(true);
              }}
              onTuneInterests={() => setEditProfileOpen(true)}
              onSearchCreator={openCreatorProfileByHandle}
              onNotInterestedPost={handleNotInterestedPost}
              onHideCreatorHandle={handleHideCreator}
              onBlockHandle={handleBlockAccount}
              onOpenWatchHistory={handleOpenWatchHistoryModal}
              onOpenDiscoveryPreferences={() => setDiscoveryPrefsModalOpen(true)}
              onRecordSearchQuery={handleRecordSearchQuery}
            />
          )}

          {activeSection === 'friends' && (
            <FriendsView
              user={user}
              userPhoneNumber={fbUser?.phoneNumber ?? undefined}
              followedHandles={followedHandles}
              premiumState={premiumState}
              getAuthToken={getAuthToken}
              onUpdatePremiumPreferences={(patch) =>
                handleUpdatePremiumPreferences(patch).then((r) => r.ok)
              }
              onOpenPremium={() => setActiveSection('premium')}
              onShowToast={showToast}
              onPendingRequestsChange={setPendingFriendRequestsCount}
              onToggleFollowHandle={(handle) => handleToggleFollowByHandle(handle)}
              onOpenCreatorProfileByHandle={openCreatorProfileByHandle}
              onReportUser={(handle) => setReportTarget({ type: 'user', id: handle })}
              onOpenChatWithUser={(target) => {
                void openOrCreateDirectThread(target);
              }}
            />
          )}

          {activeSection === 'sounds' && (
            <SoundsDiscoverView
              searchQuery={discoverQuery}
              posts={visibleFeedPosts}
              user={user}
              storedSounds={storedSounds}
              followedHandles={followedHandles}
              blockedHandles={blockedHandles}
              hiddenHandles={hiddenCreatorHandles}
              discoveryPreferences={discoveryPrefs}
              getAuthToken={getAuthToken}
              onSearchChange={setDiscoverQuery}
              onBackToFeed={() => setActiveSection('home')}
              onJumpToPost={(postId) => {
                setActivePostId(postId);
                setActiveSection('home');
                setFeedMode('foryou');
              }}
              onOpenCreatorProfileByHandle={openCreatorProfileByHandle}
              onToggleFollowHandle={(handle) => handleToggleFollowByHandle(handle)}
              onNotInterestedTrack={(trackId, _uploaderHandle, genre) => {
                void handleSubmitDiscoveryFeedback({
                  targetType: 'sound',
                  targetId: trackId,
                  action: 'not_interested',
                  reason: genre,
                });
              }}
              onOpenDiscoveryPreferences={() => setDiscoveryPrefsModalOpen(true)}
              onUseSound={(track) => {
                setPreselectedStudioSound(track);
                setCreateModalOpen(true);
                showToast(`Using "${track.title}" in Vybe Studio`, '🎵');
              }}
              onSoundUploaded={(savedSound) => {
                setStoredSounds((prev) => [
                  savedSound,
                  ...prev.filter((s) => s.id !== savedSound.id),
                ]);
                setCustomSounds((prev) => [
                  savedSound.label,
                  ...prev.filter((s) => s !== savedSound.label),
                ]);
              }}
              onSoundUpdated={(updated) => {
                setStoredSounds((prev) =>
                  prev.map((s) => (s.id === updated.id ? updated : s))
                );
              }}
              onShowToast={showToast}
            />
          )}

          {activeSection === 'match' && (
            <MatchView
              candidates={visibleMatchCandidates}
              userInterests={user.interests}
              userCountry={user.country}
              userLanguage={user.language}
              followedHandles={followedHandles}
              blockedHandles={blockedHandles}
              joinedCommunityCategories={communities
                .filter((c) => c.joined)
                .map((c) => c.category)}
              discoveryPreferences={discoveryPrefs}
              premiumState={premiumState}
              getAuthToken={getAuthToken}
              onUpdatePremiumPreferences={(patch) =>
                handleUpdatePremiumPreferences(patch).then((r) => r.ok)
              }
              onOpenPremium={() => setActiveSection('premium')}
              onOpenSection={setActiveSection}
              onConnect={handleMatchConnect}
              onBlock={handleMatchBlock}
              onSkip={handleSkipMatchCandidate}
              onHideCreator={handleHideCreator}
              onToggleFollowHandle={(handle) => handleToggleFollowByHandle(handle)}
              onOpenCreatorProfileByHandle={openCreatorProfileByHandle}
              onReport={(handle) => setReportTarget({ type: 'user', id: handle })}
              onOpenPrivacySettings={() => setActiveSection('settings')}
              onOpenDiscoveryPreferences={() => setDiscoveryPrefsModalOpen(true)}
            />
          )}

          {activeSection === 'communities' && (
            <CommunitiesView
              communities={communities}
              initialCommunityId={selectedCommunityId}
              premiumState={premiumState}
              getAuthToken={getAuthToken}
              onOpenPremium={() => setActiveSection('premium')}
              onOpenSection={setActiveSection}
              onUpdateCommunityTheme={handleUpdateCommunityTheme}
              onToggleJoin={handleToggleCommunityJoin}
              onCreateCommunity={handleCreateCommunity}
              onPostInCommunity={handlePostInCommunity}
              onReportCommunity={(id) =>
                setReportTarget({ type: 'community', id })
              }
            />
          )}

          {activeSection === 'inbox' && (
            <InboxView
              user={user}
              uid={fbUser?.uid ?? null}
              notifications={visibleNotifications}
              threads={threads}
              giftsVisible={economyConfig.giftsVisible}
              wallet={wallet}
              economyConfig={economyConfig}
              premiumState={premiumState}
              getAuthToken={getAuthToken}
              onWalletSync={(w, opts) => {
                if (fbUser?.uid) {
                  applyAuthoritativeServerWallet(fbUser.uid, w);
                }
                if (opts?.final && fbUser) {
                  void refreshServerWallet(fbUser);
                  void refreshEarningsDashboard(fbUser);
                }
              }}
              onOpenWallet={() => setActiveSection('wallet')}
              onShowToast={showToast}
              onOpenPremium={() => setActiveSection('premium')}
              onNavigateSection={setActiveSection}
              onMarkAllRead={handleMarkAllRead}
              onSendDirectMessage={handleSendDirectMessage}
              onMarkThreadRead={handleMarkThreadRead}
              onActiveThreadChange={setActiveInboxThreadId}
              onBlockThread={(threadId) => {
                setThreads((prev) => prev.filter((t) => t.id !== threadId));
                showToast('Conversation blocked and removed', '🛡️');
              }}
              onDeleteThread={(threadId) => void handleDeleteThread(threadId)}
              onReportThread={(handle) =>
                setReportTarget({ type: 'user', id: handle })
              }
              onOpenCreate={() => {
                setCreatePrefillTag('');
                setCreateModalOpen(true);
              }}
              onOpenMatch={() => setActiveSection('match')}
              requestedDrawerMode={inboxDrawerRequest}
              requestedThreadTarget={pendingInboxThread}
              onSendGiftToUser={(recipient) => {
                if (!economyConfig.giftsVisible) return;
                const matchedThreadId =
                  threadsRef.current.find(
                    (t) =>
                      normalizeHandleValue(t.handle) ===
                      normalizeHandleValue(recipient.handle)
                  )?.id ||
                  `dm-${recipient.handle.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}`;
                setGiftTarget({
                  handle: recipient.handle,
                  isLive: false,
                  contextType: 'chat',
                  contextId: matchedThreadId,
                });
              }}
              systemPermission={systemNotifPermission}
              onSyncSystemNotifications={() => void syncSystemNotifications(true)}
            />
          )}

          {activeSection === 'profile' && (
            <ProfileView
              user={user}
              posts={posts}
              profileTab={profileTab}
              profileViewers={profileViewers}
              profileViewHistoryEnabled={profileViewHistoryEnabled}
              followedHandles={followedHandles}
              followerHandles={followerHandles}
              premiumState={premiumState}
              getAuthToken={getAuthToken}
              onOpenPremium={() => setActiveSection('premium')}
              onToggleFollowHandle={(handle) => handleToggleFollowByHandle(handle)}
              onToggleLikePost={handleToggleLike}
              onToggleProfileViewHistory={(enabled) => {
                setProfileViewHistoryEnabled(enabled);
                try {
                  localStorage.setItem(
                    'vybe_profile_view_history_v1',
                    enabled ? 'on' : 'off'
                  );
                } catch {
                  // ignore
                }
                showToast(
                  enabled
                    ? 'Profile view history turned on'
                    : 'Profile view history turned off',
                  '👣'
                );
              }}
              onSwitchProfileTab={setProfileTab}
              onOpenEditProfile={() => setEditProfileOpen(true)}
              onOpenWatchHistory={handleOpenWatchHistoryModal}
              watchHistoryCount={watchHistoryTotal}
              onOpenHub={() => setMobileHubOpen(true)}
              onOpenSearch={() => {
                setSearchInitialFilter('all');
                setGlobalSearchOpen((s) => !s);
              }}
              onJumpToPost={(postId) => {
                setActivePostId(postId);
                setActiveSection('home');
                setFeedMode('foryou');
              }}
              onDeletePost={(postId) => void handleDeletePost(postId)}
              onUploadAvatar={(file) => void handleUploadProfileAvatar(file)}
            />
          )}

          {activeSection === 'creator_profile' && viewedCreator && (
            <CreatorProfileView
              creator={viewedCreator}
              posts={posts}
              followedHandles={followedHandles}
              giftsVisible={economyConfig.giftsVisible}
              loading={viewedCreatorLoading}
              onBack={handleCloseCreatorProfile}
              onToggleFollowHandle={(handle) => handleToggleFollowByHandle(handle)}
              onMessageCreator={(target) => {
                const resolvedUid = isLikelyFirebaseUid(target.uid)
                  ? target.uid
                  : viewedCreator?.uid;
                void openOrCreateDirectThread({
                  uid: resolvedUid,
                  handle: target.handle,
                  name: target.name,
                  avatarUrl: target.avatarUrl || viewedCreator?.avatarUrl,
                  verified: Boolean(target.verified || viewedCreator?.verified),
                  isOfficialAccount: Boolean(
                    resolvedUid && isOfficialVybeAccount({ uid: resolvedUid })
                  ),
                });
              }}
              onSendGift={(handle) => {
                if (economyConfig.giftsVisible) {
                  setGiftTarget({
                    handle,
                    isLive: false,
                    contextType: 'profile',
                    contextId: viewedCreator.uid || handle,
                  });
                }
              }}
              onReportCreator={(handle) => setReportTarget({ type: 'user', id: handle })}
              onHideCreator={(handle, name) => {
                handleHideCreator(handle, name);
                handleCloseCreatorProfile();
              }}
              onBlockCreator={(handle, name) => {
                handleBlockAccount(handle, name);
                handleCloseCreatorProfile();
              }}
              onJumpToPost={(postId) => {
                setActivePostId(postId);
                setViewedCreator(null);
                setActiveSection('home');
                setFeedMode('foryou');
              }}
            />
          )}

          {(activeSection === 'wallet' || activeSection === 'giftstore') && (
            <WalletAndGiftStoreView
              mode={activeSection}
              user={user}
              wallet={wallet}
              earningsSummary={earningsSummary}
              earningsDashboard={earningsDashboard}
              paymentTransactions={paymentTransactions}
              walletTransactions={walletTransactions}
              walletLedger={walletLedger}
              vipLimitRequests={vipLimitRequests}
              vipDepositLimitUsd={vipDepositLimitUsd}
              transactions={transactions}
              withdrawals={withdrawals}
              receivedGifts={receivedGifts}
              giftCatalog={giftCatalog}
              giftCategories={giftCategories}
              coinPackages={coinPackages}
              favoriteGiftIds={favoriteGiftIds}
              config={economyConfig}
              paystackConfigured={paystackConfigured}
              paypalConfigured={paypalConfigured}
              checkoutLoading={checkoutLoading}
              paymentStatusBanner={paymentStatusBanner}
              getAuthToken={getAuthToken}
              onRetryPaymentVerification={(ref) => void handleRetryPaymentVerification(ref)}
              onDismissPaymentBanner={() => setPaymentStatusBanner(null)}
              onRequestVipLimit={async (requestedMaxUsd, reason) => {
                if (!fbUser) return { ok: false, error: 'Sign in required.' };
                try {
                  const token = await fbUser.getIdToken();
                  const res = await fetch('/api/wallet/vip-limit-request', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ requestedMaxUsd, reason }),
                  });
                  const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
                  if (!res.ok) return { ok: false, error: d.error || 'Request failed.' };
                  await refreshServerWallet(fbUser);
                  return { ok: true };
                } catch {
                  return { ok: false, error: 'Network error submitting request.' };
                }
              }}
              onBack={() => setActiveSection(lastNonWalletSectionRef.current || 'home')}
              onStartCheckout={(pkgId, kind, provider, opts) =>
                void handleStartCheckout(pkgId, kind, provider, opts)
              }
              onRequestWithdrawal={handleRequestWithdrawal}
              onSubmitKyc={handleSubmitKyc}
              onReconcileWithdrawal={handleReconcileWithdrawal}
              onToggleFavorite={handleToggleFavoriteGift}
              onSendGiftFromStore={(giftId, recipient, options) =>
                void executeSendGift(recipient, giftId, false, false, options)
              }
              onOpenCreatorCentre={() => setActiveSection('creator')}
              onOpenInsights={() => setActiveSection('insights')}
              onOpenLeaderboard={() => setActiveSection('leaderboard')}
              onOpenPremium={() => setActiveSection('premium')}
            />
          )}

          {(activeSection === 'creator' || activeSection === 'insights') && (
            <CreatorStudioView
              initialTab={activeSection === 'insights' ? 'insights' : 'studio'}
              user={user}
              wallet={wallet}
              posts={posts}
              withdrawals={withdrawals}
              receivedGifts={receivedGifts}
              giftCatalog={giftCatalog}
              economyConfig={economyConfig}
              monetizationOverview={monetizationOverview}
              creatorGiftDashboard={creatorGiftDashboard}
              earningsDashboard={earningsDashboard}
              premiumState={premiumState}
              getAuthToken={getAuthToken}
              onOpenPremium={() => setActiveSection('premium')}
              onClaimRewards={handleClaimCreatorRewards}
              onPromotePost={handlePromotePost}
              onCreateShopItem={handleCreateShopItem}
              onPurchaseShopItem={handlePurchaseShopItem}
              onSubscribeFanClub={handleSubscribeFanClub}
              onSubmitBrandDeal={handleSubmitBrandDeal}
              onRequestWithdrawal={handleRequestWithdrawal}
              onSubmitKyc={handleSubmitKyc}
              onReconcileWithdrawal={handleReconcileWithdrawal}
              onOpenCreate={() => {
                setCreatePrefillTag('');
                setCreateModalOpen(true);
              }}
              onJumpToPost={(postId) => {
                setActivePostId(postId);
                setActiveSection('home');
                setFeedMode('foryou');
              }}
            />
          )}

          {activeSection === 'leaderboard' && (
            <LeaderboardView giftsVisible={economyConfig.giftsVisible} />
          )}

          {activeSection === 'premium' && (
            <VybePremiumView
              user={user}
              premiumState={premiumState}
              planConfig={premiumPlanConfig}
              kesPerUsd={economyConfig.kesPerUsd}
              paystackConfigured={paystackConfigured}
              paypalConfigured={paypalConfigured}
              googlePlayComingSoon={googlePlayComingSoon}
              loadingStatus={premiumLoading || checkoutLoading}
              onSubscribe={(planId: SubscriptionPlanId, provider: 'paystack' | 'paypal') =>
                void handleStartCheckout(planId, 'subscription', provider)
              }
              onCancelSubscription={handleCancelPremium}
              onRestoreSubscription={handleRestorePremium}
              onUpdatePreferences={handleUpdatePremiumPreferences}
              onMarkNotificationsRead={handleMarkPremiumNotificationsRead}
              onNavigateSection={(sec) => setActiveSection(sec)}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsAndHelpView
              mode="settings"
              user={user}
              isAuthenticated={isAuthenticated}
              userEmail={fbUser?.email ?? null}
              emailVerified={Boolean(fbUser?.emailVerified)}
              onResendEmailVerification={handleResendEmailVerification}
              onCheckEmailVerification={() => handleCheckEmailVerification(false)}
              onSendPasswordReset={handlePasswordReset}
              tickets={tickets}
              premiumState={premiumState}
              onOpenPremium={() => setActiveSection('premium')}
              gatewayHealth={{
                paystackConfigured,
                paypalConfigured,
                googlePlayComingSoon,
              }}
              onUpdatePrivacy={async (patch) => {
                setUser((prev) => ({ ...prev, ...patch }));
                showToast('Privacy & language preferences saved', '✓');
                if (fbUser) {
                  await updatePrivatePreferencesInFirestore(fbUser.uid, {
                    allowMessagesFrom: patch.allowMessagesFrom,
                    profileVisibility: patch.profileVisibility,
                  });
                }
              }}
              onSubmitTicket={handleSubmitTicket}
              onOpenLegal={() => setActiveSection('legal')}
              onOpenHelpAndSafety={() => setActiveSection('help')}
              onOpenWatchHistory={handleOpenWatchHistoryModal}
              onOpenDiscoveryPreferences={() => setDiscoveryPrefsModalOpen(true)}
              onClearWatchHistory={() => void handleClearWatchHistory()}
              onResetRecommendations={() => void handleResetRecommendations()}
              watchHistoryPaused={discoveryPrefs.watchHistoryPaused}
              blockedAccountsCount={blockedHandles.length + hiddenCreatorHandles.length}
              onExportPrivacyData={async () => {
                if (!fbUser) return;
                try {
                  const token = await fbUser.getIdToken();
                  const res = await fetch('/api/account/privacy-export', {
                    headers: { Authorization: `Bearer ${token}` },
                  });
                  if (!res.ok) throw new Error('Unable to export privacy archive.');
                  const payload = await res.json();
                  const blob = new Blob([JSON.stringify(payload.exportData, null, 2)], {
                    type: 'application/json',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `vybe-privacy-export-${Date.now()}.json`;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(url);
                  showToast('Account privacy data exported', '📦');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Export failed.', '⚠️');
                }
              }}
              onDeleteAccount={async () => {
                if (!fbUser) return;
                try {
                  let proof: string | null = null;
                  if (biometricStatus.enabled) {
                    proof = await requestBiometricProof(
                      'manage',
                      'Confirm Account Deletion',
                      'Verify your passkey, PIN, or 2FA before deleting your account.'
                    );
                    if (!proof) return;
                  }
                  const token = await fbUser.getIdToken();
                  const res = await fetch('/api/account', {
                    method: 'DELETE',
                    headers: {
                      Authorization: `Bearer ${token}`,
                      ...(proof ? { 'X-Biometric-Proof': proof } : {}),
                    },
                  });
                  const data = (await res.json()) as { error?: string };
                  if (!res.ok) throw new Error(data.error || 'Account deletion failed.');
                  authSyncSeqRef.current += 1;
                  unsubWalletRef.current?.();
                  unsubWalletRef.current = null;
                  try {
                    await deleteUser(fbUser);
                  } catch {
                    // Server account already deleted/anonymized; proceed to sign out client
                  }
                  await handleSignOut();
                  showToast('Account & personal data permanently deleted.', '🗑️');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Deletion failed.', '⚠️');
                }
              }}
              onOpenAuth={() => setAuthModalOpen(true)}
              onSignOut={() => void handleSignOut()}
            />
          )}

          {(activeSection === 'help' || activeSection === 'legal') && (
            <HelpAndSafetyView
              initialTab={activeSection === 'legal' ? 'legal' : 'support'}
              tickets={tickets}
              onSubmitTicket={handleSubmitTicket}
            />
          )}

          {activeSection === 'admin' && (
            <AdminDashboardView
              isAdmin={isAdmin}
              uid={fbUser?.uid ?? null}
              getAuthToken={async () => (fbUser ? fbUser.getIdToken() : null)}
              posts={posts}
              reports={reports}
              withdrawals={withdrawals}
              transactions={transactions}
              giftCatalog={giftCatalog}
              giftCategories={giftCategories}
              coinPackages={coinPackages}
              economyConfig={economyConfig}
              auditLogs={auditLogs}
              onResolveReport={handleAdminResolveReport}
              onRemoveVideo={handleAdminRemoveVideo}
              onUpdateWithdrawalStatus={(id, status) =>
                void handleAdminUpdateWithdrawalStatus(id, status)
              }
              onSaveEconomyConfig={(cfg) => void handleAdminSaveEconomyConfig(cfg)}
              onSaveCoinPackages={(pkgs) => {
                setCoinPackages(pkgs);
                showToast('Promotional coin packages updated', '🪙');
              }}
              onUpsertGift={(gift, isNew) => void handleAdminUpsertGift(gift, isNew)}
              onSaveGiftCategory={(cat) => void handleAdminSaveGiftCategory(cat)}
              onDeleteGiftCategory={(id) => void handleAdminDeleteGiftCategory(id)}
              onReconcileTransaction={(txId, status) =>
                void handleAdminReconcileTransaction(txId, status)
              }
            />
          )}
        </main>

        {/* Compact 5-Destination Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden relative z-40 min-h-[58px] pt-1 pb-[max(4px,env(safe-area-inset-bottom))] bg-[#10101B]/95 backdrop-blur-xl border-t border-white/8 px-1 sm:px-2 grid grid-cols-5 items-center shrink-0"
        >
          <button
            type="button"
            onClick={() => setActiveSection('home')}
            className={`flex flex-col items-center justify-center gap-0.5 min-w-0 w-full min-h-[44px] transition cursor-pointer ${
              activeSection === 'home'
                ? 'text-vybeCyan'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Home className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-bold leading-tight truncate">Feed</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('discover')}
            className={`flex flex-col items-center justify-center gap-0.5 min-w-0 w-full min-h-[44px] transition cursor-pointer ${
              activeSection === 'discover' || activeSection === 'recommendations'
                ? 'text-vybeCyan'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Compass className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-semibold leading-tight truncate">Discover</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCreatePrefillTag('');
              setCreateModalOpen(true);
            }}
            aria-label="Create Vybe"
            className="group flex items-center justify-center w-full min-h-[44px] cursor-pointer"
          >
            <div className="flex items-center justify-center w-10 sm:w-12 h-8 rounded-xl vybe-gradient-bg active:scale-90 transition shadow-md">
              <div className="w-[34px] sm:w-[44px] h-[26px] sm:h-[28px] rounded-[9px] bg-obsidian flex items-center justify-center group-hover:bg-obsidian/80 transition">
                <Plus className="w-4.5 h-4.5 text-white stroke-[2.8]" />
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleOpenChatInbox()}
            className={`relative flex flex-col items-center justify-center gap-0.5 min-w-0 w-full min-h-[44px] transition cursor-pointer ${
              activeSection === 'inbox'
                ? 'text-vybeCyan'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-vybePink" />
            )}
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-semibold leading-tight truncate">Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('profile')}
            className={`flex flex-col items-center justify-center gap-0.5 min-w-0 w-full min-h-[44px] transition cursor-pointer ${
              activeSection === 'profile'
                ? 'text-vybeCyan'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <User className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-semibold leading-tight truncate">Profile</span>
          </button>
        </nav>
      </div>

      {/* Desktop Right Companion Panel on Home Feed */}
      {activeSection === 'home' && (
        <DesktopCompanionPanel
          feedMode={feedMode}
          liveHostHandle={liveBroadcast.hostHandle}
          activePost={activePost}
          coins={wallet.purchasedCoins}
          giftsVisible={economyConfig.giftsVisible}
          giftCatalog={giftCatalog}
          onAddComment={handleAddComment}
          onSendGiftDirect={(recipient, giftId, isLive) =>
            void executeSendGift(recipient, giftId, isLive)
          }
          onOpenTopUp={() => setTopUpOpen(true)}
          onHashtagClick={handleHashtagClick}
        />
      )}

      {/* MODALS & DRAWERS */}
      <CommentsDrawer
        post={activeCommentPost}
        userName={user.name}
        onClose={() => setCommentPostId(null)}
        onSubmitComment={handleAddComment}
      />

      <GiftTrayModal
        open={giftTarget !== null}
        isLive={Boolean(giftTarget?.isLive)}
        recipientHandle={giftTarget?.handle ?? '@creator'}
        coins={wallet.purchasedCoins}
        bonusCoins={wallet.bonusCoins ?? 0}
        giftCatalog={giftCatalog}
        giftCategories={giftCategories}
        ageVerified={Boolean(user.ageVerified)}
        favoriteGiftIds={favoriteGiftIds}
        config={economyConfig}
        onClose={() => setGiftTarget(null)}
        onToggleFavorite={handleToggleFavoriteGift}
        onSendGift={(giftId, options) => {
          if (giftTarget) {
            void executeSendGift(
              giftTarget.handle,
              giftId,
              giftTarget.isLive,
              true,
              {
                ...options,
                contextType: giftTarget.contextType,
                contextId: giftTarget.contextId,
              }
            );
          }
        }}
        onOpenTopUp={() => {
          setGiftTarget(null);
          setTopUpOpen(true);
        }}
      />

      {/* High-Value Gift Security Confirmation Modal */}
      {confirmGiftPending && (
        <div
          className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-sm flex items-center justify-center p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm High Value Virtual Gift"
        >
          <div className="w-full max-w-md bg-surface border border-vybeCyan/40 rounded-3xl p-6 shadow-2xl space-y-4 text-center animate-slide-up">
            <div className="mx-auto flex justify-center">
              <GiftArtwork gift={confirmGiftPending.gift} size="lg" showTierBadge />
            </div>
            <div>
              <h3 className="font-display font-extrabold text-lg text-white">
                Confirm High-Value Gift
              </h3>
              <p className="text-xs text-zinc-300 mt-1">
                Sending{' '}
                <span className="font-bold text-white">
                  {confirmGiftPending.quantity}x {confirmGiftPending.gift.name}
                </span>{' '}
                ({confirmGiftPending.gift.rarity}) to{' '}
                <span className="font-bold text-vybeCyan">{confirmGiftPending.recipientHandle}</span>
                {confirmGiftPending.fundingSource === 'bonus' ? ' using Bonus Coins' : ''}.
              </p>
            </div>
            <div className="bg-card border border-white/10 rounded-2xl p-3 font-mono tabular-nums space-y-1">
              <div className="text-base font-extrabold text-vybeCyan">
                {(confirmGiftPending.gift.costVc * confirmGiftPending.quantity).toLocaleString()} VC
              </div>
              <div className="text-xs text-zinc-300">
                {
                  formatGiftValuation(
                    confirmGiftPending.gift.costVc * confirmGiftPending.quantity,
                    economyConfig
                  ).formattedUsd
                }{' '}
                USD
              </div>
            </div>
            <p className="text-[11px] text-zinc-400">
              High-value gifts require explicit confirmation before your Vybe Coins balance is debited.
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmGiftPending(null)}
                className="flex-1 py-2.5 min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void executeSendGift(
                    confirmGiftPending.recipientHandle,
                    confirmGiftPending.gift.id,
                    confirmGiftPending.isLive,
                    true,
                    {
                      quantity: confirmGiftPending.quantity,
                      fundingSource: confirmGiftPending.fundingSource,
                      contextType: confirmGiftPending.contextType,
                      contextId: confirmGiftPending.contextId,
                    }
                  )
                }
                className="flex-1 py-2.5 min-h-[44px] rounded-xl bg-vybePurple text-white text-xs font-extrabold hover:brightness-110 cursor-pointer"
              >
                Confirm &amp; Send
              </button>
            </div>
          </div>
        </div>
      )}

      <CameraCreateStudio
        open={createModalOpen}
        canAutoActivateCamera={Boolean(fbUser && user.ageVerified)}
        prefillTag={createPrefillTag}
        uid={fbUser?.uid ?? null}
        getAuthToken={getAuthToken}
        userHandle={user.handle}
        coins={wallet.purchasedCoins}
        giftsVisible={economyConfig.giftsVisible}
        giftCatalog={giftCatalog}
        liveViewerCount={liveViewerCount}
        liveDiamonds={liveDiamonds}
        liveMessages={liveMessages}
        ws={wsSocket}
        createPremiumTools={Boolean(premiumState?.entitlements.createPremiumTools)}
        onOpenPremium={() => {
          setCreateModalOpen(false);
          setActiveSection('premium');
        }}
        onModerateLiveUser={(action, targetHandle) => {
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(
              JSON.stringify({
                type: 'live:moderate',
                roomId: 'global-live',
                payload: { action, targetHandle },
              })
            );
          }
          showToast(
            action === 'kick'
              ? `Removed ${targetHandle} from Live`
              : `Muted ${targetHandle} in Live chat`,
            '🛡️'
          );
        }}
        onOpenGiftTray={(handle, isLive) => {
          if (economyConfig.giftsVisible) setGiftTarget({ handle, isLive });
        }}
        onSendQuickGift={(handle, giftId, isLive) =>
          void executeSendGift(handle, giftId, isLive)
        }
        onOpenTopUp={() => setTopUpOpen(true)}
        onUploadPhoneMusic={(file, onResolved) =>
          handleUploadPhoneMusic(file, onResolved, false)
        }
        customSounds={customSounds}
        preselectedSound={preselectedStudioSound}
        storedSounds={storedSounds}
        onSendLiveChat={(text) => {
          setLiveMessages((prev) => [
            ...prev.slice(-30),
            {
              id: `live-host-${Date.now()}`,
              user: user.handle,
              text,
            },
          ]);
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(
              JSON.stringify({
                type: 'live:comment',
                roomId: 'global-live',
                payload: { user: user.handle, text },
              })
            );
          }
        }}
        onGoLiveStart={(title, cat, allowGifts) => {
          const streamId = `live_${Date.now()}`;
          const hostInitials = getInitials(user.name);
          const isHostOfficial = isOfficialVybeAccount({
            uid: user.uid,
            email: fbUser?.email,
            emailVerified: fbUser?.emailVerified,
          });
          setLiveBroadcast({
            id: streamId,
            hostUid: user.uid,
            hostHandle: user.handle,
            hostInitials,
            hostVerified: Boolean(user.verified || isHostOfficial),
            isOfficialAccount: isHostOfficial,
            title,
            category: cat,
            allowGifts,
            isActive: true,
          });
          setLiveDiamonds(0);
          setLiveMessages((prev) => [
            ...prev.slice(-25),
            {
              id: `live-start-${Date.now()}`,
              uid: user.uid,
              user: user.handle,
              verified: Boolean(user.verified || isHostOfficial),
              isOfficialAccount: isHostOfficial,
              text: `started a LIVE ${cat} stream: ${title}`,
            },
          ]);
          showToast(
            `You are LIVE: ${title}${economyConfig.giftsVisible && allowGifts ? ' · Gifts Enabled' : ''}`,
            '🔴'
          );
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(
              JSON.stringify({
                type: 'live:start',
                roomId: 'global-live',
                payload: {
                  streamId,
                  hostHandle: user.handle,
                  hostInitials,
                  title,
                  category: cat,
                  allowGifts,
                },
              })
            );
          }
          if (fbUser) {
            void startLiveStreamInFirestore({
              streamId,
              hostUid: fbUser.uid,
              hostHandle: user.handle,
              title,
            });
          }
        }}
        onGoLiveEnd={() => {
          const endedStreamId = liveBroadcast.id;
          setLiveBroadcast(DEFAULT_LIVE_BROADCAST);
          showToast('Live broadcast ended', '🎬');
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(
              JSON.stringify({
                type: 'live:end',
                roomId: 'global-live',
                payload: { streamId: endedStreamId },
              })
            );
          }
          if (fbUser && endedStreamId !== 'global-live') {
            void endLiveStreamInFirestore(
              endedStreamId,
              liveDiamonds,
              liveViewerCount
            );
          }
        }}
        onClose={() => {
          setCreateModalOpen(false);
          setCreatePrefillTag('');
          setPreselectedStudioSound(null);
        }}
        onPublish={(payload) => handlePublishVybe(payload)}
      />

      <EditProfileModal
        open={editProfileOpen}
        user={user}
        onClose={() => setEditProfileOpen(false)}
        onSave={async (payload) => {
          const nextName = payload.name.trim() || user.name;
          const nextHandle = payload.handle.startsWith('@')
            ? payload.handle
            : `@${payload.handle}`;
          const isCurrentOfficial = isOfficialVybeAccount({
            uid: fbUser?.uid || user.uid,
            email: fbUser?.email,
            emailVerified: fbUser?.emailVerified,
          });
          if (isReservedOfficialHandle(nextHandle) && !isCurrentOfficial) {
            return {
              ok: false,
              error: 'That username is reserved for the official Vybe Connect account.',
            };
          }
          let nextAvatarUrl = user.avatarUrl;
          let nextCoverUrl = payload.coverRemoved ? undefined : user.coverUrl;
          if (payload.avatarFile) {
            try {
              nextAvatarUrl = await encodeAvatarFileToDataUrl(payload.avatarFile);
              saveProfileAvatar(fbUser?.uid || user.uid || 'guest-preview', nextAvatarUrl);
            } catch {
              // ignore avatar encode error
            }
          }
          if (payload.coverFile) {
            try {
              nextCoverUrl = await encodeAvatarFileToDataUrl(payload.coverFile);
            } catch {
              // ignore cover encode error
            }
          }
          setUser((prev) => ({
            ...prev,
            name: nextName,
            handle: nextHandle,
            bio: payload.bio,
            location: payload.location,
            websiteUrl: payload.websiteUrl,
            socialLink: payload.socialLink,
            interests: payload.interests,
            avatarUrl: nextAvatarUrl,
            coverUrl: nextCoverUrl,
          }));
          setPosts((prev) =>
            prev.map((p) =>
              p.isMine || p.authorUid === (fbUser?.uid || user.uid)
                ? {
                    ...p,
                    authorName: nextName,
                    handle: nextHandle,
                    authorAvatarUrl: nextAvatarUrl,
                  }
                : p
            )
          );
          setEditProfileOpen(false);
          showToast('Profile updated!', '✨');
          if (fbUser) {
            await updatePublicProfileInFirestore(fbUser.uid, {
              displayName: nextName,
              username: nextHandle,
              bio: payload.bio,
              interests: payload.interests,
              avatarInitials: getInitials(nextName),
            });
            try {
              const token = await fbUser.getIdToken();
              const syncRes = await fetch('/api/economy/profile-sync', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  handle: nextHandle,
                  explicitUsernameUpdate: nextHandle.toLowerCase() !== user.handle.toLowerCase(),
                  displayName: nextName,
                  bio: payload.bio,
                  interests: payload.interests,
                  avatarUrl: nextAvatarUrl,
                }),
              });
              if (syncRes.ok) {
                const syncData = (await syncRes.json()) as {
                  account?: { verified?: boolean; handle?: string };
                };
                if (syncData.account) {
                  setUser((prev) => ({
                    ...prev,
                    handle: syncData.account?.handle || prev.handle,
                    verified:
                      typeof syncData.account?.verified === 'boolean'
                        ? syncData.account.verified
                        : prev.verified,
                  }));
                }
              }
            } catch {
              // Non-blocking backend profile metadata sync
            }
          }
          return { ok: true };
        }}
      />

      <TopUpModal
        open={topUpOpen}
        loading={checkoutLoading}
        paystackConfigured={paystackConfigured}
        paypalConfigured={paypalConfigured}
        coinPackages={coinPackages}
        config={economyConfig}
        onClose={() => setTopUpOpen(false)}
        onSelectPackage={(pkgId, provider) =>
          void handleStartCheckout(pkgId, 'coin_package', provider)
        }
      />

      <AuthOnboardingModal
        open={authModalOpen}
        loading={authLoading}
        errorMsg={authError}
        isUnauthorizedDomainError={authUnauthorizedDomainError}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthError(null);
          setAuthUnauthorizedDomainError(false);
        }}
        onClearError={() => {
          setAuthError(null);
          setAuthUnauthorizedDomainError(false);
        }}
        onEmailLogin={(email, password) => handleEmailLogin(email, password)}
        onEmailRegister={(email, password, displayName) =>
          handleEmailRegister(email, password, displayName)
        }
        onPasswordReset={(email) => handlePasswordReset(email)}
        onPhoneEmailAuth={(emailHint) => void handlePhoneEmailAuth(emailHint)}
        onOpenLegalPortal={() => {
          setAuthModalOpen(false);
          setActiveSection('legal');
        }}
      />

      <MobileHubDrawer
        open={mobileHubOpen}
        isAdmin={isAdmin}
        giftsVisible={economyConfig.giftsVisible}
        onClose={() => setMobileHubOpen(false)}
        onSelectSection={(section) => setActiveSection(section)}
      />

      <WatchHistoryModal
        open={watchHistoryModalOpen}
        entries={watchHistory}
        total={watchHistoryTotal}
        paused={discoveryPrefs.watchHistoryPaused}
        loading={watchHistoryLoading}
        isAuthenticated={Boolean(fbUser)}
        onClose={() => setWatchHistoryModalOpen(false)}
        onJumpToPost={(postId) => {
          setWatchHistoryModalOpen(false);
          setActivePostId(postId);
          setActiveSection('home');
          setFeedMode('foryou');
        }}
        onOpenCreatorByHandle={(handle) => {
          setWatchHistoryModalOpen(false);
          openCreatorProfileByHandle(handle);
        }}
        onDeleteEntry={(entryId) => void handleDeleteWatchHistoryEntry(entryId)}
        onClearAll={() => void handleClearWatchHistory()}
        onTogglePaused={(paused) => void handleUpdateDiscoveryPrefs({ watchHistoryPaused: paused })}
        onOpenAuth={() => {
          setWatchHistoryModalOpen(false);
          setAuthModalOpen(true);
        }}
      />

      <DiscoveryPreferencesModal
        open={discoveryPrefsModalOpen}
        preferences={discoveryPrefs}
        feedbackList={contentFeedback}
        busy={discoveryPrefsBusy}
        onClose={() => setDiscoveryPrefsModalOpen(false)}
        onSavePreferences={(patch) => void handleUpdateDiscoveryPrefs(patch)}
        onRemoveFeedback={(item) => void handleRemoveDiscoveryFeedback(item)}
        onResetRecommendations={() => void handleResetRecommendations()}
        onClearWatchHistory={() => void handleClearWatchHistory()}
      />

      <GlobalSearchBar
        open={globalSearchOpen}
        query={discoverQuery}
        initialFilter={searchInitialFilter}
        currentUserUid={fbUser?.uid ?? null}
        onQueryChange={setDiscoverQuery}
        onClose={() => setGlobalSearchOpen(false)}
        posts={visibleFeedPosts}
        communities={communities}
        candidates={visibleMatchCandidates}
        storedSounds={storedSounds}
        blockedHandles={blockedHandles}
        followedHandles={followedHandles}
        getAuthToken={getAuthToken}
        onRecordSearchQuery={handleRecordSearchQuery}
        onSelectMusic={(musicQuery) => {
          setDiscoverQuery(musicQuery);
          setActiveSection('sounds');
        }}
        onSelectUser={(handle, userMeta) => {
          openCreatorProfileByHandle(handle, userMeta);
        }}
        onToggleFollowHandle={(handle) => handleToggleFollowByHandle(handle)}
        onOpenChatWithUser={(target) => {
          void openOrCreateDirectThread(target);
        }}
        onSelectHashtag={(tag) => {
          setDiscoverQuery(tag);
          setActiveSection('recommendations');
        }}
        onSelectCommunity={(communityId) => {
          setSelectedCommunityId(communityId);
          setActiveSection('communities');
        }}
        onOpenDiscover={(qText) => {
          setDiscoverQuery(qText);
          setActiveSection('recommendations');
        }}
      />

      <ReportModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmit={(reason) => void handleSubmitReport(reason)}
      />

      <BiometricSetupModal
        open={biometricSetupOpen && Boolean(fbUser)}
        uid={fbUser?.uid || ''}
        email={fbUser?.email || ''}
        displayName={user.name}
        status={biometricStatus}
        getIdToken={async () => (fbUser ? fbUser.getIdToken() : null)}
        onStatusChange={(nextStatus) => {
          setBiometricStatus(nextStatus);
          if (nextStatus.enabled) {
            setLoginBiometricUnlocked(true);
          }
        }}
        onRequestManageProof={(reason) =>
          requestBiometricProof('manage', 'Verify Biometric Security', reason)
        }
        onClose={() => setBiometricSetupOpen(false)}
        onShowToast={showToast}
      />

      {pendingBiometricChallenge ? (
        <BiometricChallengeModal
          open
          purpose={pendingBiometricChallenge.purpose}
          title={pendingBiometricChallenge.title}
          description={pendingBiometricChallenge.description}
          status={biometricStatus}
          getIdToken={async () => (fbUser ? fbUser.getIdToken() : null)}
          onVerified={(proofToken) => {
            const resolve = pendingBiometricChallenge.resolve;
            setPendingBiometricChallenge(null);
            resolve(proofToken);
          }}
          onCancel={() => {
            const resolve = pendingBiometricChallenge.resolve;
            setPendingBiometricChallenge(null);
            resolve(null);
          }}
        />
      ) : (
        <BiometricChallengeModal
          open={Boolean(
            fbUser &&
              biometricStatus.enabled &&
              biometricStatus.protectLogin &&
              !loginBiometricUnlocked
          )}
          purpose="login"
          title="Unlock VYBE CONNECT"
          description="Biometric Login Lock is enabled for your account. Verify Fingerprint / Face ID or enter your 6-digit Security PIN to continue."
          status={biometricStatus}
          getIdToken={async () => (fbUser ? fbUser.getIdToken() : null)}
          blocking
          onVerified={() => {
            setLoginBiometricUnlocked(true);
            showToast('Biometric login verified', '🔓');
          }}
          onSignOutFallback={() => void handleSignOut()}
        />
      )}
    </div>
  );
}
