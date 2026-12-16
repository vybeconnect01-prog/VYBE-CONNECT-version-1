export type AppSection =
  | 'home'
  | 'discover'
  | 'friends'
  | 'sounds'
  | 'recommendations'
  | 'match'
  | 'communities'
  | 'inbox'
  | 'profile'
  | 'creator_profile'
  | 'wallet'
  | 'giftstore'
  | 'creator'
  | 'insights'
  | 'leaderboard'
  | 'premium'
  | 'settings'
  | 'help'
  | 'legal'
  | 'admin'
  | 'calendar'
  | 'meet'
  | 'contacts'
  | 'google_search';

export type FeedMode = 'foryou' | 'following' | 'trending' | 'live';
export type ProfileTab = 'posted' | 'videos' | 'private' | 'reposts' | 'saved' | 'liked';

export interface VybeComment {
  id: string;
  uid?: string;
  user: string;
  verified?: boolean;
  isOfficialAccount?: boolean;
  text: string;
  time: string;
}

export interface VybePost {
  id: string;
  authorUid: string;
  authorName: string;
  handle: string;
  avatarInitials: string;
  authorAvatarUrl?: string;
  verified: boolean;
  followed: boolean;
  isMine: boolean;
  caption: string;
  sound: string;
  soundId?: string;
  soundUrl?: string;
  soundStartSec?: number;
  soundEndSec?: number;
  videoVolume?: number;
  musicVolume?: number;
  category: string;
  hashtags: string[];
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
  visualTag: string;
  themeIndex: number;
  likes: number;
  liked: boolean;
  saved: boolean;
  saves: number;
  shares: number;
  views?: number;
  watchTimeScore: number;
  watchTimeMinutes?: number;
  publishedAt?: string;
  isSponsored?: boolean;
  sponsorBrand?: string;
  isPrivate?: boolean;
  isPromoted?: boolean;
  promotedViewsBoost?: number;
  reposted?: boolean;
  reposts?: number;
  status: 'published' | 'flagged' | 'removed';
  comments: VybeComment[];
}

export type SoundModerationStatus = 'active' | 'restricted' | 'removed';

export interface StoredPlatformSound {
  id: string;
  title: string;
  label: string;
  artist?: string;
  album?: string;
  coverUrl?: string;
  description?: string;
  genre?: string;
  tags?: string[];
  durationSec?: number;
  allowReuse?: boolean;
  rightsDeclared?: boolean;
  playsCount?: number;
  uniqueListenersCount?: number;
  savesCount?: number;
  isSavedByMe?: boolean;
  moderationStatus?: SoundModerationStatus;
  copyrightReported?: boolean;
  audioUrl: string;
  uploaderUid?: string;
  uploaderHandle: string;
  usesCount: number;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface MusicCreatorDashboardSummary {
  totalTracks: number;
  totalPlays: number;
  totalUniqueListeners: number;
  totalVideosCreated: number;
  totalSaves: number;
  tracks: StoredPlatformSound[];
}

export interface VibeTheme {
  name: string;
  gradient: string;
  accent: string;
  secondary: string;
}

export type GiftRarity =
  | 'Starter'
  | 'Silver'
  | 'Gold'
  | 'Premium'
  | 'Elite'
  | 'Royal'
  | 'Legendary';

export type GiftAnimationType =
  | 'lightweight'
  | 'animated_sound'
  | 'vip_effects'
  | 'cinematic'
  | 'ultra_fullscreen';

export type GiftSoundEffect =
  | 'none'
  | 'chime'
  | 'sparkle'
  | 'fanfare'
  | 'cinematic_boom'
  | 'cosmic_anthem';

export type GiftFundingSource = 'purchased' | 'bonus';
export type GiftAnimationLevel = 1 | 2 | 3 | 4 | 5;

export interface GiftTier {
  id: string;
  name: string;
  category: string;
  emoji: string;
  artworkUrl?: string;
  model3dUrl?: string;
  minorRestricted?: boolean;
  costVc: number;
  kesValue: number;
  usdValue: number;
  creatorEarningsKes?: number;
  platformCommissionKes?: number;
  rarity: GiftRarity;
  animationLevel?: GiftAnimationLevel;
  animationType: GiftAnimationType;
  animationAsset: string;
  soundEffect: GiftSoundEffect;
  active: boolean;
  description: string;
}

export interface GiftCategoryConfig {
  id: string;
  name: string;
  description: string;
  icon: string;
  sortOrder: number;
  active: boolean;
  updatedAt?: string;
}

export interface GiftPeriodStats {
  giftsCount: number;
  coinsEarned: number;
  paidCoinsEarned: number;
  bonusCoinsEarned: number;
  creatorShareKes: number;
  creatorShareUsd: number;
  transactionsCount: number;
}

export interface CreatorGiftDashboardData {
  totalGiftsReceived: number;
  totalGiftEvents: number;
  totalCoinsEarned: number;
  paidCoinsEarned: number;
  bonusCoinsEarned: number;
  pendingEarningsKes: number;
  availableEarningsKes: number;
  totalEarningsKes: number;
  withdrawnKes: number;
  pendingEarningsUsd: number;
  availableEarningsUsd: number;
  totalEarningsUsd: number;
  withdrawnUsd: number;
  stats: {
    daily: GiftPeriodStats;
    weekly: GiftPeriodStats;
    monthly: GiftPeriodStats;
  };
  giftHistory: ReceivedGiftRecord[];
}

export interface CoinPackage {
  id: string;
  no: number;
  name: string;
  kes: number;
  vc: number;
  bonusVc: number;
  totalVc: number;
  usd: number;
  label: string;
  popular?: boolean;
}

export interface EconomyConfig {
  kesPerUsd: number;
  vcPerUsd?: number;
  coinToKesRate: number;
  creatorSharePercent: number;
  platformSharePercent: number;
  minGiftVc: number;
  maxGiftUsd: number;
  highValueConfirmVc: number;
  dailySpendingLimitVc: number;
  monthlySpendingLimitVc?: number;
  giftsVisible: boolean;
  minWithdrawalKes?: number;
  maxWithdrawalKes?: number;
  mpesaFeeKes?: number;
  bankFeeKes?: number;
  paypalFeePercent?: number;
  autoPayoutsEnabled?: boolean;
  requireAdminApprovalAboveKes?: number;
  requireKycForWithdrawal?: boolean;
  // Discover & Voice/Video Call Monetization
  voiceCallRateVcPerMin?: number;
  discoverVideoRateVcPerMin?: number;
  discoverFreeSeconds?: number;
  standardVideoRateVcPerMin?: number;
  premiumVideoRateVcPerMin?: number;
  vipVideoRateVcPerMin?: number;
  // USD Deposit Rules & VIP Limits
  minDepositUsd?: number;
  standardMaxDepositUsd?: number;
  highValueDepositReviewUsd?: number;
}

export interface ReceivedGiftRecord {
  id: string;
  senderHandle: string;
  recipientHandle: string;
  giftId: string;
  giftName: string;
  emoji: string;
  quantity?: number;
  costVc: number;
  grossKes: number;
  creatorShareKes: number;
  platformShareKes: number;
  fundingSource?: GiftFundingSource;
  contextType: 'video' | 'live' | 'profile' | 'chat';
  createdAt: string;
}

export interface GiftLeaderboardEntry {
  rank: number;
  handle: string;
  displayName?: string;
  totalVc: number;
  totalKes?: number;
  topGiftName?: string;
  giftsCount: number;
  badge?: string;
  period: 'live' | 'weekly' | 'monthly';
}

export type SubscriptionPlanId = 'vybe_plus_monthly' | 'vybe_plus_annual';

export type SubscriptionStatus =
  | 'free'
  | 'pending'
  | 'active'
  | 'payment_failed'
  | 'canceled'
  | 'expired'
  | 'refunded';

export type PremiumProfileThemeId =
  | 'default'
  | 'obsidian_noir'
  | 'royal_amethyst'
  | 'platinum_monolith'
  | 'velvet_eclipse';

export type PremiumProfileEffectId = 'none' | 'pulse_ring' | 'amethyst_shimmer' | 'obsidian_aura';

export interface PremiumBenefitsConfig {
  adFree: boolean;
  discoverBoosts: boolean;
  profileCustomization: boolean;
  creatorAnalytics: boolean;
  connectionPreferences: boolean;
  communityFeatures: boolean;
  createStudioTools: boolean;
}

export interface PremiumPlanConfig {
  enabled: boolean;
  monthlyPriceKes: number;
  annualPriceKes: number;
  additionalDailyBoosts: number;
  freeDailyBoosts: number;
  paystackMonthlyPlanCode?: string;
  paystackAnnualPlanCode?: string;
  googlePlayMonthlySku: string;
  googlePlayAnnualSku: string;
  benefits: PremiumBenefitsConfig;
  updatedAt?: string;
  updatedBy?: string;
}

export interface PremiumEntitlements {
  isActive: boolean;
  adFree: boolean;
  discoverPremium: boolean;
  profilePremium: boolean;
  creatorAnalytics: boolean;
  connectionPremium: boolean;
  communityPremium: boolean;
  createPremiumTools: boolean;
}

export interface DiscoverBoostHistoryEntry {
  id: string;
  usageDate: string;
  boostType: 'free' | 'premium';
  sessionId?: string;
  targetFilter?: string;
  createdAt: string;
}

export interface DiscoverBoostStatus {
  usageDate: string;
  freeDailyLimit: number;
  premiumAdditionalDaily: number;
  totalDailyLimit: number;
  usedToday: number;
  remainingToday: number;
  resetAtIso: string;
  history: DiscoverBoostHistoryEntry[];
}

export interface PremiumUserPreferences {
  showBadge: boolean;
  profileTheme: PremiumProfileThemeId;
  profileEffect: PremiumProfileEffectId;
  customTagline: string;
  connectionCategories: Record<string, string>;
  discoveryPreferences: {
    preferredCity?: string;
    preferredInterests?: string[];
    verifiedOnly?: boolean;
    sortMode?: 'relevance' | 'shared_interests' | 'recent_active';
  };
}

export interface SubscriptionTransactionRecord {
  id: string;
  uid: string;
  subscriptionId: string;
  planId: SubscriptionPlanId;
  billingCycle: 'monthly' | 'annual';
  amountKes: number;
  usdAmount: number;
  currency: string;
  provider: 'paystack' | 'paypal' | 'google_play';
  reference: string;
  gatewayOrderId?: string;
  playPurchaseToken?: string;
  eventType:
    | 'initial_purchase'
    | 'renewal'
    | 'payment_failed'
    | 'canceled'
    | 'expired'
    | 'refunded'
    | 'restored';
  status: 'pending' | 'successful' | 'failed' | 'canceled' | 'refunded';
  failureReason?: string;
  verifiedAt?: string;
  createdAt: string;
}

export interface SubscriptionNotification {
  id: string;
  uid: string;
  kind: 'activation' | 'renewal' | 'payment_failed' | 'canceled' | 'expired' | 'refunded' | 'restored';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface UserSubscriptionState {
  uid: string;
  subscriptionId: string;
  planId: SubscriptionPlanId | null;
  billingCycle: 'monthly' | 'annual' | null;
  priceKes: number;
  currency: string;
  provider: 'paystack' | 'paypal' | 'google_play' | null;
  providerReference?: string;
  startDate?: string;
  renewalDate?: string;
  expirationDate?: string;
  status: SubscriptionStatus;
  canceledAt?: string;
  autoRenew: boolean;
  entitlements: PremiumEntitlements;
  boostQuota: DiscoverBoostStatus;
  preferences: PremiumUserPreferences;
  planConfig: PremiumPlanConfig;
  transactions: SubscriptionTransactionRecord[];
  notifications: SubscriptionNotification[];
}

export interface CreatorAnalyticsPoint {
  label: string;
  views: number;
  likes: number;
  comments: number;
  profileViews: number;
  giftsKes: number;
}

export interface CreatorAnalyticsPayload {
  range: 'daily' | 'weekly' | 'monthly';
  entitled: boolean;
  summary: {
    totalViews: number;
    totalLikes: number;
    totalComments: number;
    totalShares: number;
    followersCount: number;
    followingCount: number;
    profileVisitorsCount: number;
    engagementRatePct: number;
    totalGiftsReceived: number;
    totalGiftEarningsKes: number;
    liveGamesHosted: number;
    postsCount: number;
    viewsDeltaPct: number;
    engagementDeltaPct: number;
  };
  series: CreatorAnalyticsPoint[];
  topPosts: Array<{
    id: string;
    caption: string;
    category: string;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    engagementScore: number;
  }>;
  recentProfileVisitors: Array<{
    handle: string;
    name: string;
    viewedAt: string;
  }>;
}

export interface AdminPremiumOverview {
  metrics: {
    totalActiveMembers: number;
    monthlySubscribers: number;
    annualSubscribers: number;
    totalRevenueKes: number;
    totalRevenueUsd: number;
    renewalsCount: number;
    failedPaymentsCount: number;
    canceledMembershipsCount: number;
    expiredMembershipsCount: number;
    refundRecordsCount: number;
    totalUsersCount: number;
    conversionRatePct: number;
  };
  planConfig: PremiumPlanConfig;
  subscribers: Array<{
    uid: string;
    handle: string;
    displayName: string;
    email: string;
    planId: SubscriptionPlanId | null;
    billingCycle: 'monthly' | 'annual' | null;
    status: SubscriptionStatus;
    provider: string | null;
    priceKes: number;
    autoRenew: boolean;
    startDate?: string;
    renewalDate?: string;
    expirationDate?: string;
    updatedAt: string;
  }>;
  transactions: SubscriptionTransactionRecord[];
  auditLogs: Array<{
    id: string;
    actorUid: string;
    actorRole: string;
    targetUid?: string;
    action: string;
    details: Record<string, unknown>;
    createdAt: string;
  }>;
}

export interface SubscriptionPlan {
  id: 'vybe_plus_monthly' | 'vybe_plus_annual' | 'basic' | 'pro' | 'ultimate';
  name: string;
  billingCycle?: 'monthly' | 'annual';
  priceKes: number;
  priceUsd: number;
  savingsKes?: number;
  audience: string;
  renewalText?: string;
  features: string[];
  highlight?: boolean;
}

export interface CreatorSummary {
  uid?: string;
  name: string;
  handle: string;
  diamonds: string;
  initials: string;
  specialty: string;
  views: string;
  engagementRate: string;
  verified?: boolean;
  isOfficialAccount?: boolean;
}

export interface CreatorProfileData {
  uid: string;
  handle: string;
  name: string;
  bio: string;
  avatarUrl?: string;
  coverUrl?: string;
  avatarInitials: string;
  verified: boolean;
  city?: string;
  country?: string;
  websiteUrl?: string;
  socialLink?: string;
  specialty?: string;
  interests: string[];
  followersCount: string;
  followingCount: number;
  likesCount: string;
  isFollowed: boolean;
  posts: VybePost[];
}

export interface TrendingHashtag {
  tag: string;
  views: string;
  desc: string;
  category: string;
}

export interface MatchCandidate {
  id: string;
  uid?: string;
  name: string;
  handle: string;
  initials: string;
  city: string;
  country?: string;
  gender?: 'Women' | 'Men' | 'Non-binary';
  language: string;
  bio: string;
  interests: string[];
  verified?: boolean;
  isOfficialAccount?: boolean;
  status: 'none' | 'pending' | 'accepted' | 'blocked';
}

export interface CommunityItem {
  id: string;
  name: string;
  category: string;
  description: string;
  visibility: 'public' | 'private';
  membersCount: number;
  joined: boolean;
  posts: { id: string; author: string; text: string; time: string }[];
  announcement: string;
  upcomingEvent?: string;
  premiumTheme?: 'default' | 'monochrome_noir' | 'amethyst_club' | 'platinum_studio';
  premiumSpotlight?: string;
}

export interface InboxNotification {
  id: number;
  category: 'social' | 'gift' | 'system' | 'security';
  text: string;
  time: string;
  unread: boolean;
}

export type DirectMessageDeliveryStatus = 'sent' | 'delivered' | 'read';

export interface DirectMessageItem {
  id: string;
  conversationId?: string;
  senderUid?: string;
  recipientUid?: string;
  sender: string;
  senderVerified?: boolean;
  text: string;
  time: string;
  createdAtIso?: string;
  createdAtMs?: number;
  isMe: boolean;
  messageType?: 'text' | 'voice' | 'image' | 'video' | 'file';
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
  uploadStatus?: 'uploading' | 'sent' | 'failed';
  uploadProgress?: number;
  e2eeEncrypted?: boolean;
  e2eeVersion?: string;
  e2eeSenderPubJwk?: string;
  e2eeIv?: string;
  e2eeMac?: string;
  e2eeDecryptFailed?: boolean;
}

export interface DirectMessageThread {
  id: string;
  peerUid?: string;
  handle: string;
  name: string;
  initials: string;
  avatarUrl?: string;
  verified?: boolean;
  isOfficialAccount?: boolean;
  isGroup?: boolean;
  isOnline?: boolean;
  needsWave?: boolean;
  preview: string;
  time: string;
  lastActivityMs?: number;
  unread: boolean;
  isRequest?: boolean;
  e2eeActive?: boolean;
  e2eeSafetyNumber?: string;
  messages: DirectMessageItem[];
}

export interface LiveChatMessage {
  id: string;
  uid?: string;
  user: string;
  verified?: boolean;
  isOfficialAccount?: boolean;
  text: string;
  highlight?: boolean;
}

export interface ActiveLiveBroadcast {
  id: string;
  hostUid?: string;
  hostHandle: string;
  hostInitials: string;
  hostVerified?: boolean;
  isOfficialAccount?: boolean;
  title: string;
  category: string;
  allowGifts: boolean;
  isActive: boolean;
}

export type LiveGameType = 'tap' | 'trivia' | 'rps' | 'guess' | 'pk' | 'wheel';

export interface LiveGamePlayerScore {
  handle: string;
  score: number;
  team?: 'A' | 'B';
}

export interface LiveGameTriviaQuestion {
  index: number;
  total: number;
  question: string;
  answers: string[];
}

export interface LiveGamePublicState {
  roomId: string;
  roundId: string;
  active: boolean;
  gameType: LiveGameType;
  gameTitle: string;
  hostHandle: string;
  startedAt: number;
  endsAt: number;
  durationSec: number;
  triviaQuestion?: LiveGameTriviaQuestion | null;
  pkTeams?: {
    teamAName: string;
    teamBName: string;
    teamAScore: number;
    teamBScore: number;
  };
  wheelChallenge?: {
    spunBy: string;
    label: string;
    bonusPoints: number;
    spinSeq: number;
  } | null;
  leaderboard: LiveGamePlayerScore[];
  playersCount: number;
  totalPoints: number;
  giftBoostsCount: number;
}

export interface LiveGameHistoryRecord {
  id: string;
  roomId: string;
  gameType: LiveGameType;
  gameTitle: string;
  hostHandle: string;
  winnerHandle: string;
  winnerScore: number;
  playersCount: number;
  totalPoints: number;
  endedAt: string;
}

export interface LivePollOption {
  id: string;
  text: string;
  votes: number;
}

export interface LivePoll {
  id: string;
  roomId: string;
  question: string;
  hostHandle: string;
  active: boolean;
  options: LivePollOption[];
  totalVotes: number;
  createdAt: number;
}

export interface WalletState {
  purchasedCoins: number;
  bonusCoins: number;
  giftSpendingVc: number;
  bonusSpendingVc?: number;
  totalEarningsKes?: number;
  pendingEarningsKes: number;
  availableEarningsKes: number;
  withdrawnKes: number;
}

export interface LedgerTransaction {
  id: string;
  txType:
    | 'coin_purchase'
    | 'bonus_credit'
    | 'gift_sent'
    | 'gift_received'
    | 'creator_earning'
    | 'withdrawal'
    | 'subscription'
    | 'promote_boost'
    | 'shop_sale'
    | 'brand_deal'
    | 'fan_subscription'
    | 'video_call'
    | 'refund'
    | 'chargeback';
  amountVc: number;
  bonusVc?: number;
  amountKes: number;
  usdAmount?: number;
  creatorEarningsKes?: number;
  platformCommissionKes?: number;
  fundingSource?: GiftFundingSource;
  quantity?: number;
  recipientHandle?: string;
  reference: string;
  provider: string;
  status:
    | 'pending'
    | 'verified'
    | 'completed'
    | 'successful'
    | 'failed'
    | 'cancelled'
    | 'refunded'
    | 'chargeback';
  createdAt: string;
  description: string;
}

export interface ServerPaymentTransactionRecord {
  id: string;
  uid: string;
  provider: 'paystack' | 'paypal';
  reference: string;
  gatewayOrderId?: string;
  kind: 'coin_package' | 'subscription';
  packageId?: string;
  amount: number;
  currency: string;
  baseCoins: number;
  bonusCoins: number;
  coinsPurchased: number;
  amountKes: number;
  usdAmount: number;
  paymentStatus: 'pending' | 'successful' | 'failed' | 'cancelled';
  verificationStatus: 'unverified' | 'verified' | 'failed' | 'cancelled';
  processed: boolean;
  requiresReview?: boolean;
  reviewStatus?: 'none' | 'pending_review' | 'approved' | 'rejected';
  reviewedByUid?: string;
  reviewedAt?: string;
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServerWalletTransactionRecord {
  id: string;
  uid: string;
  transactionType:
    | 'coin_purchase'
    | 'bonus_credit'
    | 'gift_sent'
    | 'gift_received'
    | 'creator_earning'
    | 'withdrawal'
    | 'subscription'
    | 'video_call'
    | 'refund';
  amount: number;
  currency: string;
  coinAmount: number;
  bonusCoinAmount: number;
  reference: string;
  provider: string;
  status: 'successful' | 'pending' | 'failed' | 'cancelled';
  description: string;
  createdAt: string;
}

export interface EarningsSummary {
  totalEarningsKes: number;
  availableEarningsKes: number;
  pendingEarningsKes: number;
  withdrawnKes: number;
  giftIncomeKes: number;
  paidCallIncomeKes?: number;
  totalEarningsUsd: number;
  availableEarningsUsd: number;
  pendingEarningsUsd: number;
  withdrawnUsd: number;
  giftIncomeUsd: number;
  paidCallIncomeUsd?: number;
  giftsReceivedCount: number;
  paidCallMinutes?: number;
  pendingWithdrawalsCount: number;
}

export interface PaymentStatusBannerState {
  status: 'verifying' | 'successful' | 'pending' | 'failed' | 'cancelled';
  provider: 'paystack' | 'paypal';
  reference?: string;
  gatewayOrderId?: string;
  title: string;
  message: string;
  coinsCredited?: number;
  bonusCredited?: number;
  amountKes?: number;
}

export type WithdrawalChannel = 'mpesa' | 'bank' | 'paypal';

export type WithdrawalStatus =
  | 'pending'
  | 'under_review'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'reversed';

export type LegacyWithdrawalStatus = WithdrawalStatus | 'approved' | 'paid' | 'rejected';

export function normalizeWithdrawalStatus(raw?: string | null): WithdrawalStatus {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'under_review') return 'under_review';
  if (s === 'processing' || s === 'approved') return 'processing';
  if (s === 'completed' || s === 'paid') return 'completed';
  if (s === 'failed' || s === 'rejected') return 'failed';
  if (s === 'reversed') return 'reversed';
  return 'pending';
}

export interface WithdrawalChannelDetails {
  bankCode?: string;
  bankName?: string;
  accountName?: string;
  accountNumberLast4?: string;
  phone?: string;
  paypalEmail?: string;
}

export interface WithdrawalRecord {
  id: string;
  uid?: string;
  amountKes: number;
  feeKes?: number;
  netAmountKes?: number;
  amountUsd?: number;
  channel: WithdrawalChannel;
  destination: string;
  channelDetails?: WithdrawalChannelDetails;
  status: WithdrawalStatus;
  reference: string;
  providerMode?: string;
  providerReference?: string;
  providerStatus?: string;
  fraudFlags?: string[];
  reviewedByHandle?: string;
  reviewedAt?: string;
  failureReason?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CreatorKycProfile {
  uid: string;
  kycStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
  legalName: string;
  idLast4: string;
  phone: string;
  country: string;
  ageVerified: boolean;
  submittedAt?: string;
  verifiedAt?: string;
  rejectionReason?: string;
}

export interface CreatorEarningsLedgerEntry {
  id: string;
  uid: string;
  handle: string;
  sourceType: 'gift' | 'paid_call' | 'creator_reward' | 'shop_sale' | 'fan_subscription' | 'brand_deal';
  sourceRefId: string;
  giftId?: string;
  giftName?: string;
  quantity: number;
  publishedValuationKes: number;
  grossKes: number;
  creatorShareKes: number;
  platformShareKes: number;
  status: 'credited' | 'reversed';
  createdAt: string;
}

export interface EarningsByGiftBreakdown {
  giftId: string;
  giftName: string;
  emoji: string;
  giftsCount: number;
  totalUnits: number;
  totalCoinsVc: number;
  publishedGrossKes: number;
  creatorShareKes: number;
  platformShareKes: number;
}

export interface WithdrawalAuditLog {
  id: string;
  withdrawalId: string;
  reference: string;
  uid: string;
  actorUid: string;
  actorRole: string;
  fromStatus: string;
  toStatus: string;
  note: string;
  createdAt: string;
}

export interface WithdrawalFeeBreakdown {
  grossKes: number;
  feeKes: number;
  netKes: number;
  channel: WithdrawalChannel;
}

export interface ComplianceRequirementItem {
  id: string;
  label: string;
  met: boolean;
  detail: string;
}

export interface CreatorEarningsDashboardData {
  wallet: WalletState;
  kyc: CreatorKycProfile;
  earningsByGift: EarningsByGiftBreakdown[];
  ledger: CreatorEarningsLedgerEntry[];
  withdrawals: WithdrawalRecord[];
  auditLogs: WithdrawalAuditLog[];
  withdrawalConfig: {
    minWithdrawalKes: number;
    maxWithdrawalKes: number;
    mpesaFeeKes: number;
    bankFeeKes: number;
    paypalFeePercent: number;
    autoPayoutsEnabled: boolean;
    requireAdminApprovalAboveKes: number;
    requireKycForWithdrawal: boolean;
    kesPerUsd: number;
    paystackTransfersReady: boolean;
    paypalPayoutsReady: boolean;
  };
  complianceChecklist: ComplianceRequirementItem[];
}

export interface CreatorShopItem {
  id: string;
  creatorUid: string;
  creatorHandle: string;
  title: string;
  category: string;
  priceUsd: number;
  commissionPct: number;
  salesCount: number;
  mediaEmoji: string;
  active: boolean;
  createdAt: string;
}

export interface BrandCampaign {
  id: string;
  brandName: string;
  title: string;
  category: string;
  payoutUsd: number;
  minViews: number;
  status: 'open' | 'completed';
}

export interface PromotedPostRecord {
  id: string;
  postId: string;
  uid: string;
  handle: string;
  tierId: string;
  budgetUsd: number;
  coinsVc: number;
  estViews: number;
  impressionsAdded: number;
  status: 'active' | 'completed';
  createdAt: string;
}

export interface MonetizationOverview {
  rpmUsdPer1k: number;
  totalViews: number;
  claimedViews: number;
  unclaimedViews: number;
  claimableRewardsUsd: number;
  streamsUsd: {
    gifts: number;
    creatorRewards: number;
    fanSubscriptions: number;
    shopAffiliate: number;
    brandDeals: number;
    totalEarned: number;
  };
  platformRevenueUsd: {
    giftCommission: number;
    promoteAds: number;
    subscriptions: number;
    shopFees: number;
    brandFees: number;
    totalPlatform: number;
  };
  fanClubPriceUsd: number;
  activeSubscribersCount: number;
  shopItems: CreatorShopItem[];
  brandCampaigns: BrandCampaign[];
  promotedPosts: PromotedPostRecord[];
  completedCampaignIds: string[];
}

export interface ModerationReport {
  id: string;
  targetType: 'video' | 'user' | 'comment' | 'stream' | 'community' | 'sound';
  targetId: string;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved';
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  referenceCode: string;
  category: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  handle: string;
  bio: string;
  avatarUrl?: string;
  coverUrl?: string;
  location?: string;
  websiteUrl?: string;
  socialLink?: string;
  interests: string[];
  language: string;
  country: string;
  followingCount: number;
  followersCount: string;
  likesCount: string;
  verified: boolean;
  ageVerified: boolean;
  accountStatus?: 'active' | 'suspended';
  subscriptionTier:
    | 'free'
    | 'vybe_plus_monthly'
    | 'vybe_plus_annual'
    | 'vybe_plus'
    | 'basic'
    | 'pro'
    | 'ultimate';
  isPremiumActive?: boolean;
  premiumShowBadge?: boolean;
  premiumTheme?: PremiumProfileThemeId;
  premiumEffect?: PremiumProfileEffectId;
  premiumTagline?: string;
  allowMessagesFrom: 'everyone' | 'followers' | 'nobody';
  profileVisibility: 'public' | 'followers';
}

export interface AdminUserRecord {
  uid: string;
  handle: string;
  displayName: string;
  email: string;
  role: 'user' | 'creator' | 'admin';
  accountStatus: 'active' | 'suspended';
  verified?: boolean;
  isOfficialAccount?: boolean;
  ageVerified?: boolean;
  kycStatus?: 'unverified' | 'pending' | 'verified' | 'rejected';
  kycLegalName?: string;
  kycIdLast4?: string;
  kycPhone?: string;
  purchasedCoins: number;
  bonusCoins: number;
  availableEarningsKes: number;
  vipDepositLimitUsd?: number;
  suspiciousFlags?: string[];
  lastSeenAt?: string;
}

export type FriendRelationStatus =
  | 'none'
  | 'friends'
  | 'pending_sent'
  | 'pending_received';

export interface FriendUserSummary {
  uid: string;
  handle: string;
  name: string;
  initials: string;
  avatarUrl?: string;
  city?: string;
  bio?: string;
  interests?: string[];
  mutualCount?: number;
  followersCount?: number;
  verified?: boolean;
  isOfficialAccount?: boolean;
  isFollowed?: boolean;
  relationStatus: FriendRelationStatus;
  requestId?: string;
  reasonTag?: string;
  connectedAt?: string;
}

export interface FriendRequestRecord {
  id: string;
  direction: 'incoming' | 'outgoing';
  uid: string;
  handle: string;
  name: string;
  initials: string;
  avatarUrl?: string;
  city?: string;
  bio?: string;
  mutualCount?: number;
  verified?: boolean;
  isOfficialAccount?: boolean;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

export interface SyncedContactMatch {
  contactId: string;
  displayName: string;
  matchedUser: FriendUserSummary | null;
}

export interface FriendsOverviewPayload {
  friends: FriendUserSummary[];
  incomingRequests: FriendRequestRecord[];
  sentRequests: FriendRequestRecord[];
  suggestedFriends: FriendUserSummary[];
  peopleYouMayKnow: FriendUserSummary[];
}

/* ================= PHASE 2: INTELLIGENT DISCOVERY & MATCH ENGINE ================= */

export interface WatchHistoryEntry {
  id: string;
  uid: string;
  postId: string;
  creatorUid: string;
  creatorHandle: string;
  creatorName: string;
  caption: string;
  category: string;
  sound?: string;
  soundId?: string;
  mediaUrl?: string;
  posterUrl?: string;
  mediaType?: 'image' | 'video';
  durationSec: number;
  completed: boolean;
  watchedAt: string;
}

export type DiscoveryFeedbackAction =
  | 'not_interested'
  | 'hide_creator'
  | 'skip'
  | 'block';

export type DiscoveryFeedbackTargetType = 'video' | 'creator' | 'sound' | 'match' | 'topic';

export interface UserContentFeedbackRecord {
  id: string;
  uid: string;
  targetType: DiscoveryFeedbackTargetType;
  targetId: string;
  targetHandle: string;
  action: DiscoveryFeedbackAction;
  reason?: string;
  createdAt: string;
}

export interface DiscoveryPreferencesState {
  uid: string;
  preferredTopics: string[];
  preferredGenres: string[];
  preferredLanguages: string[];
  preferredCity: string;
  discoveryEnabled: boolean;
  watchHistoryPaused: boolean;
  showInMatch: boolean;
  matchGoal: 'all' | 'creators' | 'friends' | 'collab';
  locationScope: 'global' | 'country' | 'city';
  resetEpoch: number;
  searchHistory: string[];
  updatedAt: string;
}

export interface DiscoverCreatorCard {
  uid: string;
  handle: string;
  name: string;
  initials: string;
  avatarUrl?: string;
  bio: string;
  specialty?: string;
  category?: string;
  interests: string[];
  followersCount: number;
  followersDisplay: string;
  viewsCount: number;
  postsCount: number;
  tracksCount: number;
  verified: boolean;
  isFollowed: boolean;
  isNewCreator: boolean;
  isMusicCreator: boolean;
  score: number;
  reason: string;
  sections: Array<'trending' | 'new' | 'popular' | 'interests' | 'music' | 'recommended'>;
}

export interface DiscoverCreatorsResponse {
  trending: DiscoverCreatorCard[];
  newCreators: DiscoverCreatorCard[];
  popular: DiscoverCreatorCard[];
  byInterests: DiscoverCreatorCard[];
  musicCreators: DiscoverCreatorCard[];
  recommended: DiscoverCreatorCard[];
  totalCount: number;
}

export interface RankedFeedRecommendation {
  id: string;
  score: number;
  reason: string;
  interestMatch: boolean;
  creatorHandle: string;
}

export interface MatchRecommendationItem {
  candidate: MatchCandidate;
  score: number;
  sharedInterests: string[];
  sharedCommunitiesCount: number;
  reason: string;
  isFollowed: boolean;
}

export interface MusicRecommendationItem {
  id: string;
  score: number;
  reason: string;
  genre: string;
  title: string;
  artist: string;
}

export type RecommendationSurface =
  | 'foryou'
  | 'discover_creators'
  | 'match'
  | 'music'
  | 'search';

export type RecommendationEventType =
  | 'impression'
  | 'click'
  | 'watch_complete'
  | 'like'
  | 'save'
  | 'follow'
  | 'connect'
  | 'not_interested'
  | 'hide_creator'
  | 'skip';

export interface AdminDiscoveryAnalytics {
  generatedAt: string;
  mostWatchedVideos: Array<{
    postId: string;
    caption: string;
    authorHandle: string;
    category: string;
    views: number;
    likes: number;
    watchEventsCount: number;
    totalWatchSec: number;
    completionsCount: number;
  }>;
  trendingTopics: Array<{
    topic: string;
    kind: 'category' | 'hashtag';
    postsCount: number;
    totalViews: number;
    totalLikes: number;
    watchEventsCount: number;
  }>;
  trendingCreators: Array<{
    handle: string;
    name: string;
    postsCount: number;
    followersCount: number;
    totalViews: number;
    totalLikes: number;
    watchSeconds: number;
  }>;
  popularMusicTracks: Array<{
    id: string;
    title: string;
    artist: string;
    genre: string;
    playsCount: number;
    uniqueListenersCount: number;
    savesCount: number;
    usesCount: number;
  }>;
  recommendationEngagement: Array<{
    surface: string;
    impressions: number;
    clicks: number;
    positiveActions: number;
    negativeActions: number;
    ctrPct: number;
  }>;
  recommendationPerformance: {
    totalImpressions: number;
    totalClicks: number;
    totalPositiveSignals: number;
    totalNegativeFeedback: number;
    overallCtrPct: number;
    positiveRatePct: number;
    negativeRatePct: number;
    activeWatchHistoryUsers: number;
    totalWatchEntries: number;
  };
  contentReportsSummary: {
    openCount: number;
    reviewedCount: number;
    resolvedCount: number;
    byTargetType: Array<{ targetType: string; count: number }>;
    recentReports: Array<{
      id: string;
      targetType: string;
      targetId: string;
      reason: string;
      status: string;
      createdAt: string;
    }>;
  };
}

export type CallMode =
  | 'discover_video'
  | 'voice'
  | 'video_standard'
  | 'video_premium'
  | 'video_vip';

export type CallSessionStatus =
  | 'ringing'
  | 'active'
  | 'ended'
  | 'rejected'
  | 'unanswered'
  | 'failed';

export interface CallSessionRecord {
  id: string;
  callerUid: string;
  callerHandle: string;
  recipientUid: string;
  recipientHandle: string;
  callType: CallMode;
  rateVcPerMin: number;
  freeTrialSec: number;
  consentConfirmed: boolean;
  status: CallSessionStatus;
  startedAt: string;
  connectedAt?: string;
  lastBilledAt?: string;
  endedAt?: string;
  billedSeconds: number;
  totalChargedVc: number;
  creatorShareVc: number;
  platformShareVc: number;
  endReason?: string;
}

export interface WalletLedgerEntry {
  id: string;
  uid: string;
  walletBucket: 'purchased_vc' | 'bonus_vc' | 'creator_earnings';
  entryType: string;
  deltaAmount: number;
  balanceAfter: number;
  usdEquivalent: number;
  reference: string;
  idempotencyKey: string;
  createdAt: string;
}

export interface VipLimitRequestRecord {
  id: string;
  uid: string;
  handle: string;
  requestedMaxUsd: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedByUid?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditLogRecord {
  id: string;
  actorUid: string;
  actorHandle: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export type AdminFinancialRangePreset = 'today' | 'yesterday' | '7d' | '30d' | 'custom';

export interface AdminFinancialReport {
  range: AdminFinancialRangePreset;
  fromIso: string;
  toIso: string;
  kpis: {
    grossRevenueUsd: number;
    grossRevenueKes: number;
    platformShareUsd: number;
    platformShareKes: number;
    creatorShareUsd: number;
    creatorShareKes: number;
    creatorPayoutsUsd: number;
    creatorPayoutsKes: number;
    vcPurchasedTotal: number;
    vcSpentTotal: number;
    vcSpentGifts: number;
    vcSpentCalls: number;
    dailyActiveUsers: number;
    dailyPayingUsers: number;
    discoverConnectionsCount: number;
    paidCallMinutes: number;
    refundsAndChargebacksCount: number;
    refundsAndChargebacksUsd: number;
    suspiciousAlertsCount: number;
    pendingHighValueDepositsCount: number;
    pendingVipRequestsCount: number;
  };
  pendingDepositReviews: ServerPaymentTransactionRecord[];
  vipLimitRequests: VipLimitRequestRecord[];
  auditLogs: AdminAuditLogRecord[];
}


