import React from 'react';
import {
  AppSection,
  CommunityItem,
  EconomyConfig,
  MatchCandidate,
  UserProfile,
  UserSubscriptionState,
  VybePost,
  WalletState,
} from '../types/vybe';
import { DiscoverVideoLounge } from './DiscoverVideoLounge';
import { RecommendationsView } from './RecommendationsView';

interface DiscoverViewProps {
  initialTab?: 'lounge' | 'recommendations';
  user: UserProfile;
  posts: VybePost[];
  communities: CommunityItem[];
  matchCandidates: MatchCandidate[];
  unreadCount: number;
  pendingFriendRequestsCount?: number;
  userInitials: string;
  giftsVisible?: boolean;
  isSignedIn?: boolean;
  termsAccepted?: boolean;
  userUid?: string;
  availableCoins?: number;
  economyConfig?: EconomyConfig;
  premiumState?: UserSubscriptionState | null;
  initialSearchQuery?: string;
  followedHandles?: string[];
  blockedHandles?: string[];
  hiddenHandles?: string[];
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
  onSendGiftToCreator: (handle: string) => void;
  onOpenSection: (section: AppSection) => void;
  onMatchConnect: (candidateId: string) => void;
  onOpenNotifications?: () => void;
  onJumpToPost: (postId: string) => void;
  onToggleFollowPost: (postId: string) => void;
  onToggleFollowByHandle?: (handle: string) => void;
  onToggleJoinCommunity: (communityId: string) => void;
  onOpenCommunity: (communityId: string) => void;
  onJoinChallenge: (tag: string) => void;
  onTuneInterests: () => void;
  onSearchCreator: (handle: string) => void;
  onNotInterestedPost?: (post: VybePost) => void;
  onHideCreatorHandle?: (handle: string, name?: string) => void;
  onBlockHandle?: (handle: string, name?: string) => void;
  onOpenWatchHistory?: () => void;
  onOpenDiscoveryPreferences?: () => void;
  onRecordSearchQuery?: (query: string) => void;
}

export function DiscoverView({
  initialTab = 'lounge',
  user,
  posts,
  communities,
  matchCandidates,
  unreadCount,
  pendingFriendRequestsCount = 0,
  userInitials,
  giftsVisible = false,
  isSignedIn = false,
  termsAccepted = false,
  userUid,
  availableCoins = 0,
  economyConfig,
  premiumState = null,
  initialSearchQuery = '',
  followedHandles = [],
  blockedHandles = [],
  hiddenHandles = [],
  getAuthToken,
  onWalletSync,
  onConsumeDiscoverBoost,
  onOpenPremium,
  onSpendDiscoverCoins,
  onRequestSignIn,
  onSendGiftToCreator,
  onOpenSection,
  onMatchConnect,
  onOpenNotifications,
  onJumpToPost,
  onToggleFollowPost,
  onToggleFollowByHandle,
  onToggleJoinCommunity,
  onOpenCommunity,
  onJoinChallenge,
  onTuneInterests,
  onSearchCreator,
  onNotInterestedPost,
  onHideCreatorHandle,
  onBlockHandle,
  onOpenWatchHistory,
  onOpenDiscoveryPreferences,
  onRecordSearchQuery,
}: DiscoverViewProps) {
  return (
    <section
      className={`w-full h-full overflow-y-auto no-scrollbar bg-obsidian flex flex-col ${
        initialTab === 'recommendations' ? 'p-3 lg:p-5' : 'p-0'
      }`}
    >
      {initialTab === 'recommendations' ? (
        <RecommendationsView
          embedded
          user={user}
          posts={posts}
          matchCandidates={matchCandidates}
          communities={communities}
          giftsVisible={giftsVisible}
          initialSearchQuery={initialSearchQuery}
          followedHandles={followedHandles}
          blockedHandles={blockedHandles}
          hiddenHandles={hiddenHandles}
          getAuthToken={getAuthToken}
          onJumpToPost={onJumpToPost}
          onToggleFollowPost={onToggleFollowPost}
          onToggleFollowByHandle={onToggleFollowByHandle}
          onMatchConnect={onMatchConnect}
          onToggleJoinCommunity={onToggleJoinCommunity}
          onOpenCommunity={onOpenCommunity}
          onJoinChallenge={onJoinChallenge}
          onTuneInterests={onTuneInterests}
          onSearchCreator={onSearchCreator}
          onNotInterestedPost={onNotInterestedPost}
          onHideCreatorHandle={onHideCreatorHandle}
          onBlockHandle={onBlockHandle}
          onOpenWatchHistory={onOpenWatchHistory}
          onOpenDiscoveryPreferences={onOpenDiscoveryPreferences}
          onRecordSearchQuery={onRecordSearchQuery}
        />
      ) : (
        <DiscoverVideoLounge
          standalone
          candidates={matchCandidates}
          unreadCount={unreadCount}
          pendingFriendRequestsCount={pendingFriendRequestsCount}
          userInitials={userInitials}
          giftsVisible={giftsVisible}
          isSignedIn={isSignedIn}
          termsAccepted={termsAccepted}
          userUid={userUid}
          availableCoins={availableCoins}
          economyConfig={economyConfig}
          premiumState={premiumState}
          getAuthToken={getAuthToken}
          onWalletSync={onWalletSync}
          onConsumeDiscoverBoost={onConsumeDiscoverBoost}
          onOpenPremium={onOpenPremium}
          onSpendDiscoverCoins={onSpendDiscoverCoins}
          onRequestSignIn={onRequestSignIn}
          onOpenSection={onOpenSection}
          onOpenWallet={() => onOpenSection('wallet')}
          onOpenNotifications={onOpenNotifications}
          onSendGiftToCreator={onSendGiftToCreator}
          onMatchConnect={onMatchConnect}
        />
      )}
    </section>
  );
}
