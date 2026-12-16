import React, { useEffect, useState } from 'react';
import { BarChart3, TrendingUp } from 'lucide-react';
import {
  CreatorEarningsDashboardData,
  CreatorGiftDashboardData,
  EconomyConfig,
  GiftTier,
  MonetizationOverview,
  ReceivedGiftRecord,
  UserProfile,
  UserSubscriptionState,
  VybePost,
  WalletState,
  WithdrawalRecord,
} from '../types/vybe';
import { CreatorInsightsView } from './CreatorInsightsView';
import {
  KycSubmitPayload,
  WithdrawalSubmitPayload,
  WithdrawalSubmitResult,
} from './CreatorEarningsWithdrawalPanel';
import { CreatorCentreView } from './EconomyAndCreatorViews';

interface CreatorStudioViewProps {
  initialTab?: 'studio' | 'insights';
  user: UserProfile;
  wallet: WalletState;
  posts: VybePost[];
  withdrawals: WithdrawalRecord[];
  receivedGifts?: ReceivedGiftRecord[];
  giftCatalog?: GiftTier[];
  economyConfig: EconomyConfig;
  monetizationOverview?: MonetizationOverview | null;
  creatorGiftDashboard?: CreatorGiftDashboardData | null;
  earningsDashboard?: CreatorEarningsDashboardData | null;
  premiumState?: UserSubscriptionState | null;
  getAuthToken?: () => Promise<string | null>;
  onOpenPremium?: () => void;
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
  onOpenCreate: () => void;
  onJumpToPost: (postId: string) => void;
}

export function CreatorStudioView({
  initialTab = 'studio',
  user,
  wallet,
  posts,
  withdrawals,
  receivedGifts,
  giftCatalog,
  economyConfig,
  monetizationOverview = null,
  creatorGiftDashboard = null,
  earningsDashboard = null,
  premiumState = null,
  getAuthToken,
  onOpenPremium,
  onClaimRewards,
  onPromotePost,
  onCreateShopItem,
  onPurchaseShopItem,
  onSubscribeFanClub,
  onSubmitBrandDeal,
  onRequestWithdrawal,
  onSubmitKyc,
  onReconcileWithdrawal,
  onOpenCreate,
  onJumpToPost,
}: CreatorStudioViewProps) {
  const [tab, setTab] = useState<'studio' | 'insights'>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-5 pb-24 lg:pb-8 px-4 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="min-w-0">
            <h1 className="font-display font-extrabold text-xl lg:text-2xl text-white">
              Creator Studio
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              USD monetization streams, creator payouts, and 30-day performance insights for {user.handle}
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-card border border-white/10 shrink-0"
            role="tablist"
            aria-label="Creator Studio sections"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'studio'}
              onClick={() => setTab('studio')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                tab === 'studio'
                  ? 'bg-vybePurple text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span>Monetisation &amp; Payouts</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'insights'}
              onClick={() => setTab('insights')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                tab === 'insights'
                  ? 'bg-vybePurple text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              <span>Analytics &amp; Insights</span>
            </button>
          </div>
        </div>

        {tab === 'studio' ? (
          <CreatorCentreView
            embedded
            user={user}
            wallet={wallet}
            posts={posts}
            withdrawals={withdrawals}
            config={economyConfig}
            monetizationOverview={monetizationOverview}
            creatorGiftDashboard={creatorGiftDashboard}
            earningsDashboard={earningsDashboard}
            getAuthToken={getAuthToken}
            onClaimRewards={onClaimRewards}
            onPromotePost={onPromotePost}
            onCreateShopItem={onCreateShopItem}
            onPurchaseShopItem={onPurchaseShopItem}
            onSubscribeFanClub={onSubscribeFanClub}
            onSubmitBrandDeal={onSubmitBrandDeal}
            onRequestWithdrawal={onRequestWithdrawal}
            onSubmitKyc={onSubmitKyc}
            onReconcileWithdrawal={onReconcileWithdrawal}
            onOpenInsights={() => setTab('insights')}
          />
        ) : (
          <CreatorInsightsView
            embedded
            user={user}
            posts={posts}
            receivedGifts={receivedGifts}
            giftCatalog={giftCatalog}
            economyConfig={economyConfig}
            premiumState={premiumState}
            getAuthToken={getAuthToken}
            onOpenPremium={onOpenPremium}
            onOpenCreate={onOpenCreate}
            onJumpToPost={onJumpToPost}
          />
        )}
      </div>
    </section>
  );
}
