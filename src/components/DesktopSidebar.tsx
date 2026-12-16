import React from 'react';
import {
  Award,
  Coins,
  Compass,
  Crown,
  Gift,
  HeartHandshake,
  Home,
  Inbox,
  Music2,
  Plus,
  Radio,
  Settings,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatKesAmount } from '../data/giftCatalogue';
import { AppSection, FeedMode, UserProfile } from '../types/vybe';
import { getInitials } from '../utils/formatters';
import { PWAInstallButton } from './PWAInstallBanner';
import { VybePremiumBadge } from './VybePremiumBadge';
import { VerifiedBadge } from './VerifiedBadge';
import { isOfficialVybeAccount } from '../utils/verification';

interface DesktopSidebarProps {
  activeSection: AppSection;
  feedMode: FeedMode;
  unreadCount: number;
  pendingFriendRequestsCount?: number;
  purchasedCoins: number;
  bonusCoins?: number;
  availableEarningsKes: number;
  user: UserProfile;
  isAdmin: boolean;
  giftsVisible?: boolean;
  premiumActive?: boolean;
  showPremiumBadge?: boolean;
  onNavigate: (section: AppSection) => void;
  onSwitchFeedMode: (mode: FeedMode) => void;
  onOpenCreate: () => void;
  onOpenTopUp: () => void;
}

export function DesktopSidebar({
  activeSection,
  feedMode,
  unreadCount,
  pendingFriendRequestsCount = 0,
  purchasedCoins,
  bonusCoins = 0,
  availableEarningsKes,
  user,
  isAdmin,
  giftsVisible = false,
  premiumActive = false,
  showPremiumBadge = true,
  onNavigate,
  onSwitchFeedMode,
  onOpenCreate,
  onOpenTopUp,
}: DesktopSidebarProps) {
  const navBtnClass = (isActive: boolean) =>
    `w-full flex items-center gap-2.5 px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
      isActive
        ? 'bg-vybePurple/20 text-white border border-vybePurple/40'
        : 'text-zinc-400 hover:text-white hover:bg-white/5 border border-transparent'
    }`;

  return (
    <aside className="hidden lg:flex flex-col justify-between w-56 shrink-0 border-r border-white/8 bg-[#10101B] p-3 overflow-y-auto no-scrollbar">
      <div>
        {/* Wordmark */}
        <button
          type="button"
          onClick={() => {
            onNavigate('home');
            onSwitchFeedMode('foryou');
          }}
          className="text-left mb-3 px-1 cursor-pointer flex items-center gap-1"
        >
          <span className="font-display font-extrabold italic text-base tracking-tight text-white">
            VYBE
          </span>
          <span className="font-display font-extrabold text-sm tracking-wide text-vybeCyan">
            CONNECT
          </span>
        </button>

        {/* Core Social Navigation */}
        <nav className="space-y-1" aria-label="Primary navigation">
          <button
            type="button"
            onClick={() => {
              onNavigate('home');
              onSwitchFeedMode('foryou');
            }}
            className={navBtnClass(activeSection === 'home' && feedMode !== 'live')}
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>Feed</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigate('home');
              onSwitchFeedMode('live');
            }}
            className={navBtnClass(activeSection === 'home' && feedMode === 'live')}
          >
            <Radio className="w-4 h-4 shrink-0 text-vybeCyan" />
            <span>Live</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('discover')}
            className={navBtnClass(
              activeSection === 'discover' || activeSection === 'recommendations'
            )}
          >
            <Compass className="w-4 h-4 shrink-0" />
            <span>Discover</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('friends')}
            className={navBtnClass(activeSection === 'friends')}
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span className="flex-1 text-left">Friends</span>
            {pendingFriendRequestsCount > 0 && (
              <span className="text-[11px] font-bold text-vybePink font-mono tabular-nums">
                {pendingFriendRequestsCount > 9 ? '9+' : pendingFriendRequestsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('match')}
            className={navBtnClass(activeSection === 'match')}
          >
            <HeartHandshake className="w-4 h-4 shrink-0" />
            <span>Match</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('communities')}
            className={navBtnClass(activeSection === 'communities')}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>Communities</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('inbox')}
            className={navBtnClass(activeSection === 'inbox')}
          >
            <Inbox className="w-4 h-4 shrink-0" />
            <span className="flex-1 text-left">Chat &amp; Inbox</span>
            {unreadCount > 0 && (
              <span className="text-[11px] font-bold text-vybeCyan font-mono tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className={navBtnClass(activeSection === 'profile')}
          >
            <User className="w-4 h-4 shrink-0" />
            <span>Profile</span>
          </button>
        </nav>

        {/* Create CTA */}
        <button
          type="button"
          onClick={onOpenCreate}
          className="mt-2.5 w-full py-2 min-h-[36px] rounded-xl vybe-gradient-bg text-white font-display font-extrabold text-xs flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 stroke-[3]" />
          <span>Create Vybe</span>
        </button>

        {/* Monetization & Discovery */}
        <div className="mt-3 pt-2.5 border-t border-white/8 space-y-0.5">
          <div className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Explore
          </div>
          <button
            type="button"
            onClick={() => onNavigate('giftstore')}
            className={navBtnClass(activeSection === 'giftstore')}
          >
            {giftsVisible ? (
              <Gift className="w-4 h-4 shrink-0 text-vybeCyan" />
            ) : (
              <Coins className="w-4 h-4 shrink-0 text-vybeCyan" />
            )}
            <span>Gift Store</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('wallet')}
            className={navBtnClass(activeSection === 'wallet')}
          >
            <Coins className="w-4 h-4 shrink-0 text-vybeCyan" />
            <span>Wallet &amp; Ledger</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('premium')}
            className={navBtnClass(activeSection === 'premium')}
          >
            <Crown className="w-4 h-4 shrink-0 text-[#C084FC]" />
            <span className="flex-1 text-left">VYBE+ Premium</span>
            {premiumActive && <VybePremiumBadge active size="xs" />}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sounds')}
            className={navBtnClass(activeSection === 'sounds')}
          >
            <Music2 className="w-4 h-4 shrink-0 text-vybeCyan" />
            <span>Music</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('leaderboard')}
            className={navBtnClass(activeSection === 'leaderboard')}
          >
            <Award className="w-4 h-4 shrink-0 text-vybeCyan" />
            <span>Leaderboard</span>
          </button>
        </div>

        {/* Creator & Account */}
        <div className="mt-3 pt-2.5 border-t border-white/8 space-y-0.5">
          <div className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Creator
          </div>
          <button
            type="button"
            onClick={() => onNavigate('creator')}
            className={navBtnClass(
              activeSection === 'creator' || activeSection === 'insights'
            )}
          >
            <TrendingUp className="w-4 h-4 shrink-0 text-vybeCyan" />
            <span>Creator Studio</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className={navBtnClass(activeSection === 'settings')}
          >
            <Settings className="w-4 h-4 shrink-0 text-vybeCyan" />
            <span>Settings</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('help')}
            className={navBtnClass(activeSection === 'help' || activeSection === 'legal')}
          >
            <ShieldCheck className="w-4 h-4 shrink-0 text-vybeCyan" />
            <span>Help &amp; Safety</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={navBtnClass(activeSection === 'admin')}
            >
              <ShieldAlert className="w-4 h-4 shrink-0 text-vybeCyan" />
              <span>Admin Dashboard</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Wallet & Account */}
      <div className="space-y-2.5 pt-2.5 mt-3 border-t border-white/8">
        <div className="px-1 space-y-1">
          <div className="flex items-baseline justify-between gap-2 text-[11px]">
            <span className="text-zinc-400">Coins</span>
            <span className="font-bold text-vybeCyan font-mono tabular-nums">
              {(purchasedCoins + bonusCoins).toLocaleString()} VC
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 text-[11px]">
            <span className="text-zinc-400">Earnings</span>
            <span className="font-bold text-vybeCyan font-mono tabular-nums">
              {formatKesAmount(availableEarningsKes)} USD
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenTopUp}
            className="mt-1.5 w-full py-1.5 min-h-[30px] rounded-lg bg-white/8 hover:bg-white/14 text-[11px] font-bold text-white transition cursor-pointer"
          >
            Buy Vybe Coins
          </button>
        </div>

        <PWAInstallButton />

        <div className="flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full vybe-gradient-bg p-0.5 shrink-0">
              <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center text-[11px] font-bold text-white">
                {getInitials(user.name)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <div className="text-xs font-bold text-white truncate">{user.name}</div>
                {user.verified && (
                  <VerifiedBadge
                    size="xs"
                    isOfficial={isOfficialVybeAccount({ uid: user.uid })}
                  />
                )}
                {premiumActive && showPremiumBadge && (
                  <VybePremiumBadge active size="xs" />
                )}
              </div>
              <div className="text-[10px] text-zinc-400 truncate">{user.handle}</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            aria-label="Open settings"
            title="Settings (Account & Privacy)"
            className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer shrink-0"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
