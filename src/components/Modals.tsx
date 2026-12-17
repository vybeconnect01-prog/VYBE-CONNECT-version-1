import React, { Suspense, useEffect, useState } from 'react';
import {
  AlertTriangle,
  AtSign,
  Award,
  Camera,
  Check,
  Coins,
  Crown,
  Disc3,
  Eye,
  EyeOff,
  Fingerprint,
  Gem,
  Globe,
  Link2,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';
import { VerifiedBadge } from './VerifiedBadge';
import {
  getCurrentAuthHostname,
  isLocalIpAliasHost,
  validateEmailInput,
  validatePasswordForLogin,
  validatePasswordForRegistration,
} from '../lib/authErrors';
import { isOfficialVybeAccount } from '../utils/verification';
import { SUPPORT_EMAILS } from '../data/legalDocuments';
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
  getVcPerUsd,
} from '../data/giftCatalogue';
import {
  COIN_PACKAGES,
  COMMUNITY_CATEGORIES,
  SOUNDTRACK_OPTIONS,
  VIBE_THEMES,
} from '../data/seedData';
import {
  AppSection,
  CoinPackage,
  EconomyConfig,
  GiftCategoryConfig,
  GiftFundingSource,
  GiftRarity,
  GiftTier,
  UserProfile,
  VybePost,
} from '../types/vybe';
import { getInitials } from '../utils/formatters';
import { GiftArtwork } from './GiftArtwork';
import { PWAInstallButton } from './PWAInstallBanner';

const LazyGift3DPreview = React.lazy(() =>
  import('./Gift3DPreview').then((m) => ({ default: m.Gift3DPreview }))
);

/* 1. COMMENTS DRAWER */
interface CommentsDrawerProps {
  post: VybePost | null;
  userName: string;
  onClose: () => void;
  onSubmitComment: (postId: string, text: string) => void;
}

export function CommentsDrawer({
  post,
  userName,
  onClose,
  onSubmitComment,
}: CommentsDrawerProps) {
  const [text, setText] = useState('');

  if (!post) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSubmitComment(post.id, trimmed);
    setText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end lg:items-center lg:justify-center bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Comments"
    >
      <div className="flex-1 lg:hidden" onClick={onClose} />
      <div className="glass-strong rounded-t-3xl lg:rounded-3xl w-full lg:max-w-md h-[68vh] lg:h-[540px] flex flex-col p-5 animate-slide-up border border-white/10">
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-3 lg:hidden" />
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <h3 className="font-display font-bold text-sm text-white font-mono tabular-nums">
            {post.comments.length} Comments
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar py-3 space-y-3.5">
          {post.comments.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-10">
              No comments yet — start the conversation!
            </p>
          ) : (
            post.comments.map((c) => (
              <div key={c.id} className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-full bg-card border border-white/10 flex items-center justify-center text-xs font-bold text-vybeCyan shrink-0">
                  {c.user.replace('@', '').slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="inline-flex items-center gap-1 min-w-0">
                      <span className="text-xs font-bold text-zinc-300 truncate">{c.user}</span>
                      {(c.verified || isOfficialVybeAccount({ uid: c.uid })) && (
                        <VerifiedBadge
                          size="xs"
                          isOfficial={Boolean(
                            c.isOfficialAccount || isOfficialVybeAccount({ uid: c.uid })
                          )}
                        />
                      )}
                    </span>
                    <span className="text-[10px] text-zinc-500 shrink-0">{c.time}</span>
                  </div>
                  <p className="text-xs text-white mt-0.5 leading-relaxed">{c.text}</p>
                </div>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="pt-3 border-t border-white/10 flex items-center gap-2"
        >
          <div className="w-8 h-8 rounded-full vybe-gradient-bg flex items-center justify-center text-xs font-bold text-white shrink-0">
            {getInitials(userName)}
          </div>
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Add a comment to this Vybe..."
            className="flex-1 bg-card border border-white/10 rounded-full px-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
          />
          <button
            type="submit"
            className="min-h-[40px] px-4 py-2 rounded-full bg-vybePurple text-white font-extrabold text-xs hover:brightness-110 transition cursor-pointer"
          >
            Post
          </button>
        </form>
      </div>
    </div>
  );
}

/* 2. THE VYBE ANIMAL KINGDOM VIRTUAL GIFTING TRAY */
interface GiftTrayModalProps {
  open: boolean;
  isLive?: boolean;
  recipientHandle: string;
  coins: number;
  bonusCoins?: number;
  giftCatalog: GiftTier[];
  giftCategories?: GiftCategoryConfig[];
  ageVerified?: boolean;
  favoriteGiftIds?: string[];
  config?: EconomyConfig;
  onClose: () => void;
  onToggleFavorite?: (giftId: string) => void;
  onSendGift: (
    giftId: string,
    options?: { quantity?: number; fundingSource?: GiftFundingSource }
  ) => void;
  onOpenTopUp: () => void;
}

export function GiftTrayModal({
  open,
  isLive = false,
  recipientHandle,
  coins,
  bonusCoins = 0,
  giftCatalog,
  giftCategories = DEFAULT_GIFT_CATEGORY_CONFIGS,
  ageVerified = true,
  favoriteGiftIds = [],
  config = DEFAULT_ECONOMY_CONFIG,
  onClose,
  onToggleFavorite,
  onSendGift,
  onOpenTopUp,
}: GiftTrayModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedTier, setSelectedTier] = useState<'All' | GiftRarity>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [fundingSource, setFundingSource] = useState<GiftFundingSource>('purchased');
  const [quantity, setQuantity] = useState<number>(1);
  const [previewGift, setPreviewGift] = useState<GiftTier | null>(null);
  const [sendingLock, setSendingLock] = useState(false);

  useEffect(() => {
    if (!open) {
      setSendingLock(false);
    }
  }, [open]);

  if (!open || (!config.giftsVisible && !isLive)) return null;

  const activeCategories = [...giftCategories]
    .filter((c) => c.active !== false)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const activeCategorySet = new Set(activeCategories.map((c) => c.name));
  const q = searchQuery.trim().toLowerCase();
  const maxVc = Math.round((config.maxGiftUsd * config.kesPerUsd) / Math.max(0.01, config.coinToKesRate));
  const favSet = new Set(favoriteGiftIds);
  const filteredGifts = giftCatalog.filter((g) => {
    if (!g.active) return false;
    if (activeCategorySet.size > 0 && !activeCategorySet.has(g.category)) return false;
    if (g.costVc < config.minGiftVc || g.costVc > maxVc) return false;
    const catMatch =
      selectedCategory === 'All'
        ? true
        : selectedCategory === 'Favorites'
        ? favSet.has(g.id)
        : g.category === selectedCategory;
    const tierMatch = selectedTier === 'All' || g.rarity === selectedTier;
    const qMatch =
      !q ||
      g.name.toLowerCase().includes(q) ||
      g.category.toLowerCase().includes(q) ||
      g.rarity.toLowerCase().includes(q) ||
      (g.animationLevel ? `l${g.animationLevel}` : '').includes(q);
    return catMatch && tierMatch && qMatch;
  });

  const activeBundles = GIFT_BUNDLE_PRESETS.map((bundle) => {
    const gift = giftCatalog.find(
      (g) => g.id === bundle.giftId && g.active && g.costVc >= config.minGiftVc && g.costVc <= maxVc
    );
    return gift ? { ...bundle, gift } : null;
  }).filter((b): b is NonNullable<typeof b> => Boolean(b));

  const activeBalance = fundingSource === 'bonus' ? bonusCoins : coins;
  const previewSplit = previewGift
    ? calculateGiftCommission({
        unitCostVc: previewGift.costVc,
        quantity,
        fundingSource,
        config,
      })
    : null;
  const isPreviewMinorBlocked = Boolean(
    previewGift &&
      !ageVerified &&
      (previewGift.minorRestricted ||
        previewGift.costVc > 500 ||
        (previewSplit?.totalVc ?? 0) > 500 ||
        previewGift.category.toLowerCase().includes('luxury'))
  );

  return (
    <div
      className="fixed inset-0 z-[65] flex flex-col justify-end lg:items-center lg:justify-center bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Send 3D virtual gift"
    >
      <div className="flex-1 lg:hidden" onClick={onClose} />
      <div className="glass-strong rounded-t-3xl lg:rounded-3xl w-full lg:max-w-2xl max-h-[88vh] flex flex-col p-5 border border-vybeCyan/30 animate-slide-up">
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-3 lg:hidden" />
        <div className="flex items-center justify-between mb-2.5 gap-2">
          <div className="min-w-0">
            <h3 className="font-display font-extrabold text-base text-white truncate">
              Premium Virtual Gifts ({filteredGifts.length})
            </h3>
            <p className="text-xs text-zinc-400 truncate">
              Send to <span className="text-vybeCyan font-semibold">{recipientHandle}</span> ·{' '}
              $1–$500 · {config.creatorSharePercent}% Creator / {config.platformSharePercent}% Platform
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenTopUp}
              className="min-h-[34px] flex items-center gap-1.5 px-3 py-1 rounded-full bg-vybeCyan/15 border border-vybeCyan/30 text-xs font-bold text-vybeCyan cursor-pointer font-mono tabular-nums"
            >
              <span>{coins.toLocaleString()} VC</span>
              <span className="text-[10px] underline ml-0.5">+Buy</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close gift tray"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Funding Source (Purchased vs Bonus) + Quantity Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
          <div className="grid grid-cols-2 gap-1.5 bg-card p-1 rounded-xl border border-white/10">
            <button
              type="button"
              onClick={() => setFundingSource('purchased')}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                fundingSource === 'purchased'
                  ? 'bg-vybePurple text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              Paid: {coins.toLocaleString()} VC
            </button>
            <button
              type="button"
              onClick={() => setFundingSource('bonus')}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                fundingSource === 'bonus'
                  ? 'bg-vybePurple text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              Bonus: {bonusCoins.toLocaleString()} VC
            </button>
          </div>

          <div className="flex items-center justify-between gap-1 bg-card px-2.5 py-1 rounded-xl border border-white/10">
            <span className="text-[11px] text-zinc-400 font-semibold shrink-0">Qty:</span>
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {[1, 2, 3, 5, 10].map((qOpt) => (
                <button
                  key={qOpt}
                  type="button"
                  onClick={() => setQuantity(qOpt)}
                  className={`px-2 py-1 rounded-md text-[11px] font-mono font-bold cursor-pointer shrink-0 ${
                    quantity === qOpt
                      ? 'bg-vybePurple text-white'
                      : 'bg-surface text-zinc-300 hover:text-white'
                  }`}
                >
                  {qOpt}x
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={99}
                aria-label="Custom gift quantity"
                value={quantity}
                onChange={(e) =>
                  setQuantity(Math.max(1, Math.min(99, Math.floor(Number(e.target.value) || 1))))
                }
                className="w-11 bg-surface border border-white/15 rounded-md px-1 py-0.5 text-[11px] text-white font-mono text-center shrink-0"
              />
            </div>
          </div>
        </div>

        {/* Quick Multi-Gift Bundles */}
        {activeBundles.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1.5 mb-1.5 shrink-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 shrink-0">
              Bundles:
            </span>
            {activeBundles.map((bundle) => (
              <button
                key={bundle.id}
                type="button"
                onClick={() => {
                  setQuantity(bundle.quantity);
                  setPreviewGift(bundle.gift);
                }}
                className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-vybePurple/25 border border-white/10 hover:border-vybeCyan/50 text-[11px] font-semibold text-zinc-100 whitespace-nowrap inline-flex items-center gap-1 cursor-pointer transition shrink-0"
              >
                <span>{bundle.gift.emoji}</span>
                <span>{bundle.label}</span>
                <span className="text-[10px] font-mono text-vybeCyan">
                  ({(bundle.gift.costVc * bundle.quantity).toLocaleString()} VC)
                </span>
              </button>
            ))}
          </div>
        )}

        {fundingSource === 'bonus' && (
          <p className="text-[10px] text-vybeCyan/90 mb-2">
            Promotional Bonus VC is tracked separately and does not generate redeemable cash commissions.
          </p>
        )}

        <div className="flex items-center gap-2 mb-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search gifts, categories, tiers..."
              className="w-full bg-card border border-white/10 rounded-xl py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
            />
          </div>
          <select
            aria-label="Filter by gift value tier"
            value={selectedTier}
            onChange={(e) => setSelectedTier(e.target.value as 'All' | GiftRarity)}
            className="bg-card border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan cursor-pointer shrink-0"
          >
            <option value="All">All Tiers</option>
            {GIFT_VALUE_TIERS.map((t) => (
              <option key={t.tier} value={t.tier}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-2 mb-2 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition shrink-0 ${
              selectedCategory === 'All'
                ? 'bg-vybePurple text-white font-bold'
                : 'bg-card border border-white/10 text-zinc-300 hover:text-white'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('Favorites')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition shrink-0 ${
              selectedCategory === 'Favorites'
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
              onClick={() => setSelectedCategory(c.name)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition shrink-0 ${
                selectedCategory === c.name
                  ? 'bg-vybePurple text-white font-bold'
                  : 'bg-card border border-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              {c.icon} {c.name}
            </button>
          ))}
        </div>

        {/* Interactive 3D Gift Preview Before Sending */}
        {previewGift && previewSplit && (
          <div className="mb-3 p-3 rounded-2xl bg-surface/90 border border-vybeCyan/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-[132px] shrink-0">
                <Suspense fallback={<GiftArtwork gift={previewGift} size="md" showTierBadge />}>
                  <LazyGift3DPreview gift={previewGift} height={132} />
                </Suspense>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold text-white truncate">
                  {previewGift.name} (L{previewGift.animationLevel || 1} · {previewGift.soundEffect})
                </div>
                <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                  {previewGift.category} · {quantity}x × {previewGift.costVc.toLocaleString()} VC ={' '}
                  <span className="text-amber-300 font-mono font-bold">
                    {previewSplit.totalVc.toLocaleString()} VC
                  </span>
                </div>
                <div className="text-[10px] text-emerald-300 font-mono mt-0.5">
                  {fundingSource === 'bonus'
                    ? 'Bonus Funded · $0.00 USD Cash Commission'
                    : `Creator (${config.creatorSharePercent}%): ${formatUsdAmount(previewSplit.usdValue * (config.creatorSharePercent / 100))} (${formatKesAmount(previewSplit.creatorShareKes)}) · Vybe (${config.platformSharePercent}%): ${formatUsdAmount(previewSplit.usdValue * (config.platformSharePercent / 100))}`}
                </div>
                {isPreviewMinorBlocked && (
                  <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-rose-300">
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>18+ Age Verification Required for gifts over 500 VC or Luxury items</span>
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 justify-end">
              <button
                type="button"
                onClick={() => setPreviewGift(null)}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-zinc-300 cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                disabled={sendingLock || isPreviewMinorBlocked || activeBalance < previewSplit.totalVc}
                onClick={() => {
                  if (sendingLock) return;
                  setSendingLock(true);
                  const chosen = previewGift.id;
                  setPreviewGift(null);
                  onSendGift(chosen, { quantity, fundingSource });
                }}
                className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                  !sendingLock && !isPreviewMinorBlocked && activeBalance >= previewSplit.totalVc
                    ? 'vybe-gradient-bg text-white cursor-pointer hover:brightness-110'
                    : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                }`}
              >
                {sendingLock
                  ? 'Sending...'
                  : isPreviewMinorBlocked
                  ? '18+ Required'
                  : activeBalance >= previewSplit.totalVc
                  ? `Confirm & Send (${formatUsdAmount(previewSplit.usdValue)})`
                  : 'Insufficient Balance'}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 overflow-y-auto no-scrollbar py-1 mb-4 flex-1">
          {filteredGifts.map((g) => {
            const val = formatGiftValuation(g.costVc * quantity, config);
            const isFav = favSet.has(g.id);
            const isSelected = previewGift?.id === g.id;
            return (
              <div
                key={g.id}
                className={`relative flex flex-col items-center p-2.5 rounded-2xl bg-card border transition text-center ${
                  isSelected
                    ? 'border-vybeCyan ring-1 ring-vybeCyan/40'
                    : 'border-white/10 hover:border-vybeCyan/60'
                }`}
              >
                {onToggleFavorite && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(g.id);
                    }}
                    aria-label={isFav ? `Remove ${g.name} from favorites` : `Favorite ${g.name}`}
                    className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/50 flex items-center justify-center cursor-pointer hover:scale-110 transition z-10"
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        isFav ? 'text-vybeCyan fill-vybeCyan' : 'text-zinc-400'
                      }`}
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewGift(g)}
                  className="w-full flex flex-col items-center cursor-pointer active:scale-95 transition"
                >
                  <GiftArtwork gift={g} size="sm" showTierBadge />
                  <span className="text-[11px] font-bold text-white leading-tight mt-1.5 line-clamp-1">
                    {g.name}
                  </span>
                  <span className="text-[10px] text-zinc-400 line-clamp-1">
                    {g.rarity} · L{g.animationLevel || 1}
                  </span>
                  <span className="text-[11px] font-extrabold text-vybeCyan mt-1 font-mono tabular-nums">
                    {(g.costVc * quantity).toLocaleString()} VC
                  </span>
                  <span className="text-[10px] text-zinc-400 font-mono tabular-nums">
                    {val.formattedUsd} USD
                  </span>
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer transition"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

/* 3. CREATE VYBE STUDIO MODAL (With Trim, Category & Draft support) */
interface CreateVybeModalProps {
  open: boolean;
  prefillTag: string;
  userHandle: string;
  onClose: () => void;
  onPublish: (payload: {
    caption: string;
    sound: string;
    category: string;
    themeIndex: number;
    asDraft?: boolean;
  }) => void;
}

export function CreateVybeModal({
  open,
  prefillTag,
  userHandle,
  onClose,
  onPublish,
}: CreateVybeModalProps) {
  const [selectedTheme, setSelectedTheme] = useState(0);
  const [sound, setSound] = useState(SOUNDTRACK_OPTIONS[0]);
  const [category, setCategory] = useState(COMMUNITY_CATEGORIES[0]);
  const [trimRange, setTrimRange] = useState(30);
  const [caption, setCaption] = useState(
    'Late night studio session & rooftop energy in Nairobi #VybeConnect #Amapiano'
  );

  useEffect(() => {
    if (open && prefillTag) {
      setCaption(`Joining ${prefillTag} on VYBE CONNECT! #VybeConnect`);
    }
  }, [open, prefillTag]);

  if (!open) return null;

  const theme = VIBE_THEMES[selectedTheme];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Vybe Studio"
    >
      <div className="w-full h-full lg:h-auto lg:max-h-[92vh] lg:max-w-lg bg-obsidian lg:bg-surface lg:border lg:border-white/15 lg:rounded-3xl flex flex-col justify-between p-5 animate-slide-up">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Vybe Studio"
            className="w-10 h-10 rounded-full glass flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <span className="font-display font-extrabold text-sm tracking-wide text-vybeCyan">
            Create Vybe Studio
          </span>
          <div className="w-10" />
        </div>

        <div className="my-auto space-y-3.5 overflow-y-auto no-scrollbar py-3">
          {/* Live Preview */}
          <div
            className="relative w-full h-44 rounded-3xl overflow-hidden border border-white/15 flex flex-col justify-between p-4 shadow-2xl"
            style={{ background: theme.gradient }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-white/90 font-mono">
                {trimRange}s Clip · {category}
              </span>
              <span className="text-[11px] font-semibold text-vybeCyan truncate max-w-[60%]">
                🎵 {sound.split('—')[0].trim()}
              </span>
            </div>

            <div className="bg-black/45 backdrop-blur-md p-3 rounded-2xl border border-white/10">
              <div className="text-xs font-bold text-white">{userHandle}</div>
              <p className="text-xs text-zinc-200 mt-0.5 line-clamp-2">
                {caption || 'New Vybe'}
              </p>
            </div>
          </div>

          {/* Visual Filters */}
          <div>
            <label className="block text-xs font-bold text-zinc-400 mb-1.5">
              1. Visual Filter &amp; Effect
            </label>
            <div className="grid grid-cols-4 gap-2">
              {VIBE_THEMES.map((t, idx) => (
                <button
                  key={t.name}
                  type="button"
                  onClick={() => setSelectedTheme(idx)}
                  className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition cursor-pointer ${
                    selectedTheme === idx
                      ? 'border-vybeCyan bg-white/10'
                      : 'border-white/10 bg-card hover:border-white/25'
                  }`}
                >
                  <div
                    className="w-full h-6 rounded-lg"
                    style={{ background: t.gradient }}
                  />
                  <span className="text-[10px] font-bold text-zinc-200">
                    {t.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Category & Trim Duration */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="studio-cat"
                className="block text-xs font-bold text-zinc-400 mb-1"
              >
                2. Category
              </label>
              <select
                id="studio-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              >
                {COMMUNITY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="studio-trim"
                className="block text-xs font-bold text-zinc-400 mb-1 font-mono tabular-nums"
              >
                3. Clip Trim ({trimRange}s)
              </label>
              <input
                id="studio-trim"
                type="range"
                min={10}
                max={60}
                step={5}
                value={trimRange}
                onChange={(e) => setTrimRange(Number(e.target.value))}
                className="w-full accent-vybeCyan mt-2"
              />
            </div>
          </div>

          {/* Soundtrack */}
          <div>
            <label
              htmlFor="studio-sound"
              className="block text-xs font-bold text-zinc-400 mb-1"
            >
              4. Permitted Sound
            </label>
            <select
              id="studio-sound"
              value={sound}
              onChange={(e) => setSound(e.target.value)}
              className="w-full bg-card border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
            >
              {SOUNDTRACK_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {/* Caption */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="studio-caption"
                className="text-xs font-bold text-zinc-400"
              >
                5. Caption &amp; Hashtags
              </label>
              <span className="text-[11px] text-zinc-500 font-mono tabular-nums">
                {caption.length}/200
              </span>
            </div>
            <textarea
              id="studio-caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={2}
              maxLength={200}
              placeholder="Write a catchy caption with #hashtags..."
              className="w-full bg-card border border-white/10 rounded-xl p-3 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan resize-none"
            />
          </div>
        </div>

        <div className="flex gap-2.5 pt-2">
          <button
            type="button"
            onClick={() =>
              onPublish({
                caption: caption.trim() || 'Draft Vybe',
                sound,
                category,
                themeIndex: selectedTheme,
                asDraft: true,
              })
            }
            className="px-4 py-3 min-h-[46px] rounded-2xl bg-card border border-white/15 text-xs font-bold text-zinc-200 hover:text-white cursor-pointer"
          >
            Save Draft
          </button>
          <button
            type="button"
            onClick={() =>
              onPublish({
                caption: caption.trim() || 'Fresh Vybe on VYBE CONNECT #VybeConnect',
                sound,
                category,
                themeIndex: selectedTheme,
                asDraft: false,
              })
            }
            className="flex-1 py-3 min-h-[46px] rounded-2xl vybe-gradient-bg text-white font-display font-extrabold text-sm shadow-[0_0_25px_rgba(124,58,237,0.35)] hover:brightness-110 transition cursor-pointer"
          >
            Publish to Feed
          </button>
        </div>
      </div>
    </div>
  );
}

/* 4. EDIT PROFILE MODAL */
export interface EditProfileSavePayload {
  name: string;
  handle: string;
  bio: string;
  location: string;
  websiteUrl: string;
  socialLink: string;
  interests: string[];
  avatarFile?: File | null;
  coverFile?: File | null;
  coverRemoved?: boolean;
}

interface EditProfileModalProps {
  open: boolean;
  user: UserProfile;
  onClose: () => void;
  onSave: (
    payload: EditProfileSavePayload
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
}

function validateUsernameFormat(raw: string): string | null {
  const cleaned = raw.trim().replace(/^@+/, '');
  if (cleaned.length < 3 || cleaned.length > 24) {
    return 'Username must be 3 to 24 characters.';
  }
  if (!/^[a-zA-Z0-9_.]+$/.test(cleaned)) {
    return 'Use only letters, numbers, underscores, and dots.';
  }
  if (cleaned.startsWith('.') || cleaned.endsWith('.') || cleaned.includes('..')) {
    return 'Username cannot start/end with a dot or use double dots.';
  }
  return null;
}

function validateOptionalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return 'Link must use https:// or http://.';
    }
    return null;
  } catch {
    return 'Enter a valid URL (e.g. https://vybeconnect.app).';
  }
}

export function EditProfileModal({
  open,
  user,
  onClose,
  onSave,
}: EditProfileModalProps) {
  const [name, setName] = useState(user.name);
  const [usernameInput, setUsernameInput] = useState(user.handle.replace(/^@/, ''));
  const [bio, setBio] = useState(user.bio);
  const [location, setLocation] = useState(user.location || user.country || '');
  const [websiteUrl, setWebsiteUrl] = useState(user.websiteUrl || '');
  const [socialLink, setSocialLink] = useState(user.socialLink || '');
  const [interests, setInterests] = useState<string[]>(user.interests);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverRemoved, setCoverRemoved] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | undefined>(user.avatarUrl);
  const [coverPreview, setCoverPreview] = useState<string | undefined>(user.coverUrl);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(user.name);
      setUsernameInput(user.handle.replace(/^@/, ''));
      setBio(user.bio);
      setLocation(user.location || user.country || '');
      setWebsiteUrl(user.websiteUrl || '');
      setSocialLink(user.socialLink || '');
      setInterests(user.interests);
      setAvatarFile(null);
      setCoverFile(null);
      setCoverRemoved(false);
      setAvatarPreview(user.avatarUrl);
      setCoverPreview(user.coverUrl);
      setSaving(false);
      setErrorMsg(null);
    }
  }, [open, user]);

  useEffect(() => {
    return () => {
      if (avatarPreview && avatarPreview.startsWith('blob:')) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  useEffect(() => {
    return () => {
      if (coverPreview && coverPreview.startsWith('blob:')) {
        URL.revokeObjectURL(coverPreview);
      }
    };
  }, [coverPreview]);

  if (!open) return null;

  const usernameError = validateUsernameFormat(usernameInput);
  const websiteError = validateOptionalUrl(websiteUrl);
  const socialError = validateOptionalUrl(socialLink);

  const toggleInterest = (cat: string) => {
    setInterests((prev) =>
      prev.includes(cat)
        ? prev.filter((c) => c !== cat)
        : prev.length < 6
        ? [...prev, cat]
        : prev
    );
  };

  const handleSelectAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|heic|heif)$/i.test(file.name)) {
      setErrorMsg('Please select a valid photo for your profile picture.');
      return;
    }
    setErrorMsg(null);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSelectCover = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|heic|heif)$/i.test(file.name)) {
      setErrorMsg('Please select a valid photo for your cover banner.');
      return;
    }
    setErrorMsg(null);
    setCoverRemoved(false);
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async () => {
    if (saving) return;
    if (usernameError) {
      setErrorMsg(usernameError);
      return;
    }
    if (websiteError) {
      setErrorMsg(`Website: ${websiteError}`);
      return;
    }
    if (socialError) {
      setErrorMsg(`Social link: ${socialError}`);
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      const cleanHandle = `@${usernameInput.trim().replace(/^@+/, '')}`;
      const result = await onSave({
        name: name.trim() || user.name,
        handle: cleanHandle,
        bio: bio.trim(),
        location: location.trim(),
        websiteUrl: websiteUrl.trim(),
        socialLink: socialLink.trim(),
        interests,
        avatarFile,
        coverFile,
        coverRemoved,
      });
      if (result && !result.ok) {
        setErrorMsg(result.error || 'Could not update profile.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const initials = (name.trim() || user.name || 'VC')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Edit Profile"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] bg-[#12121B] border border-white/15 rounded-t-3xl sm:rounded-3xl shadow-2xl animate-slide-up flex flex-col overflow-hidden">
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h3 className="font-display font-extrabold text-base text-white">
            Edit Profile
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-5 py-4 space-y-4">
          {/* Cover Photo + Overlapping Avatar Live Preview */}
          <div>
            <div className="relative h-28 sm:h-32 w-full rounded-2xl overflow-hidden border border-white/10 bg-gradient-to-br from-[#2A0845] via-[#17172A] to-[#005B6E]">
              {coverPreview ? (
                <img
                  src={coverPreview}
                  alt="Cover preview"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-[radial-gradient(circle_at_20%_25%,rgba(160,32,240,0.45),transparent_55%),radial-gradient(circle_at_85%_75%,rgba(0,240,255,0.28),transparent_55%)]" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/20" />
              <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                <label className="relative px-2.5 py-1.5 rounded-xl bg-black/70 hover:bg-black/85 border border-white/15 text-[11px] font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition">
                  <Camera className="w-3.5 h-3.5 text-vybeCyan" />
                  <span>{coverPreview ? 'Change cover' : 'Add cover'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    aria-label="Select cover photo from phone"
                    onChange={handleSelectCover}
                    className="sr-only"
                  />
                </label>
                {coverPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      setCoverFile(null);
                      setCoverPreview(undefined);
                      setCoverRemoved(true);
                    }}
                    aria-label="Remove cover photo"
                    title="Remove cover photo"
                    className="w-8 h-8 rounded-xl bg-black/70 hover:bg-rose-500/80 border border-white/15 flex items-center justify-center text-white cursor-pointer transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="px-3 -mt-10 relative z-10 flex items-end justify-between">
              <label className="relative block w-20 h-20 rounded-full p-0.5 bg-gradient-to-tr from-[#A020F0] to-[#00F0FF] ring-4 ring-[#12121B] cursor-pointer group">
                <div className="w-full h-full rounded-full bg-zinc-900 overflow-hidden flex items-center justify-center font-display font-extrabold text-xl text-white">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt="Profile avatar preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-vybePurple border-2 border-[#12121B] flex items-center justify-center text-white shadow group-hover:scale-105 transition">
                  <Camera className="w-3.5 h-3.5" />
                </span>
                <input
                  type="file"
                  accept="image/*"
                  aria-label="Select profile photo from phone"
                  onChange={handleSelectAvatar}
                  className="sr-only"
                />
              </label>
              <span className="text-[11px] text-zinc-400 pb-1">
                Tap photos to choose from gallery
              </span>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="edit-name"
                className="block text-xs font-semibold text-zinc-400 mb-1"
              >
                Display Name
              </label>
              <input
                id="edit-name"
                type="text"
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full bg-card border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-vybeCyan"
              />
            </div>

            <div>
              <label
                htmlFor="edit-username"
                className="block text-xs font-semibold text-zinc-400 mb-1"
              >
                Username
              </label>
              <div className="relative">
                <AtSign className="w-3.5 h-3.5 text-vybeCyan absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="edit-username"
                  type="text"
                  maxLength={24}
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value.replace(/^@+/, ''))}
                  placeholder="username"
                  className={`w-full bg-card border rounded-xl pl-8 pr-3.5 py-2.5 text-xs text-white focus:outline-none ${
                    usernameError
                      ? 'border-rose-500/60 focus:border-rose-400'
                      : 'border-white/10 focus:border-vybeCyan'
                  }`}
                />
              </div>
              {usernameError && (
                <p className="text-[11px] text-rose-300 mt-1">{usernameError}</p>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="edit-bio"
                className="text-xs font-semibold text-zinc-400"
              >
                Bio
              </label>
              <span
                className={`text-[11px] font-bold font-mono tabular-nums ${
                  bio.length >= 145 ? 'text-vybePink' : 'text-vybeCyan'
                }`}
              >
                {bio.length} / 160
              </span>
            </div>
            <textarea
              id="edit-bio"
              rows={3}
              maxLength={160}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell creators and friends what you create..."
              className="w-full bg-card border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-vybeCyan resize-none"
            />
          </div>

          <div>
            <label
              htmlFor="edit-location"
              className="block text-xs font-semibold text-zinc-400 mb-1"
            >
              Location
            </label>
            <div className="relative">
              <MapPin className="w-3.5 h-3.5 text-vybePink absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="edit-location"
                type="text"
                maxLength={80}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="City, Country (e.g. Nairobi, Kenya)"
                className="w-full bg-card border border-white/10 rounded-xl pl-8 pr-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-vybeCyan"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="edit-website"
                className="block text-xs font-semibold text-zinc-400 mb-1"
              >
                Website
              </label>
              <div className="relative">
                <Globe className="w-3.5 h-3.5 text-vybeCyan absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="edit-website"
                  type="url"
                  maxLength={240}
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://yoursite.com"
                  className="w-full bg-card border border-white/10 rounded-xl pl-8 pr-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-vybeCyan"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-social"
                className="block text-xs font-semibold text-zinc-400 mb-1"
              >
                Social Link
              </label>
              <div className="relative">
                <Link2 className="w-3.5 h-3.5 text-purple-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="edit-social"
                  type="url"
                  maxLength={240}
                  value={socialLink}
                  onChange={(e) => setSocialLink(e.target.value)}
                  placeholder="https://instagram.com/handle"
                  className="w-full bg-card border border-white/10 rounded-xl pl-8 pr-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-vybeCyan"
                />
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-zinc-400 mb-1.5">
              Interests (up to 6)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {COMMUNITY_CATEGORIES.map((cat) => {
                const active = interests.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleInterest(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                      active
                        ? 'bg-vybePurple text-white font-bold'
                        : 'bg-card border border-white/10 text-zinc-300'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="shrink-0 flex gap-2.5 px-5 py-4 border-t border-white/10 bg-[#12121B]">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="flex-1 py-2.5 min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-zinc-300 cursor-pointer transition disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || Boolean(usernameError)}
            onClick={() => void handleSubmit()}
            className="flex-1 py-2.5 min-h-[44px] rounded-xl bg-vybePurple text-white text-xs font-extrabold hover:brightness-110 cursor-pointer transition inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <span>Save Changes</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

/* 5. COIN TOP-UP MODAL (Official KES Coin Packages with Separate Promotional Bonus via Paystack & PayPal) */
interface TopUpModalProps {
  open: boolean;
  loading?: boolean;
  paystackConfigured: boolean;
  paypalConfigured?: boolean;
  coinPackages?: CoinPackage[];
  config?: EconomyConfig;
  onClose: () => void;
  onSelectPackage: (packageId: string, provider: 'paystack' | 'paypal') => void;
}

export function TopUpModal({
  open,
  loading = false,
  paystackConfigured,
  paypalConfigured = false,
  coinPackages = COIN_PACKAGES,
  config = DEFAULT_ECONOMY_CONFIG,
  onClose,
  onSelectPackage,
}: TopUpModalProps) {
  const [paymentMethod, setPaymentMethod] = useState<'paystack' | 'paypal'>(
    paypalConfigured || !paystackConfigured ? 'paypal' : 'paystack'
  );
  const [selectedPkgId, setSelectedPkgId] = useState<string>(
    coinPackages[2]?.id || coinPackages[0]?.id || 'pkg_usd_10'
  );

  useEffect(() => {
    if (coinPackages.length > 0 && !coinPackages.some((p) => p.id === selectedPkgId)) {
      setSelectedPkgId(coinPackages[0].id);
    }
  }, [coinPackages, selectedPkgId]);

  if (!open) return null;

  const selectedPkg =
    coinPackages.find((p) => p.id === selectedPkgId) || coinPackages[0];
  const selectedBonus = selectedPkg?.bonusVc ?? 0;
  const selectedTotalVc = selectedPkg ? selectedPkg.totalVc ?? selectedPkg.vc + selectedBonus : 0;
  const selectedUsd =
    selectedPkg && selectedPkg.usd > 0
      ? Math.round(selectedPkg.usd * 100) / 100
      : Math.round(((selectedPkg?.kes ?? 0) / Math.max(1, config.kesPerUsd)) * 100) / 100;
  const selectedKes =
    selectedPkg && selectedPkg.kes > 0
      ? selectedPkg.kes
      : Math.round(selectedUsd * Math.max(1, config.kesPerUsd));

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Purchase Vybe Coins"
    >
      <div className="w-full max-w-2xl bg-surface border border-vybeCyan/30 rounded-3xl p-5 shadow-2xl animate-slide-up max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-display font-extrabold text-base text-white flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-vybeCyan" />
            <span>Buy Vybe Coins (100 VC = $1.00 USD)</span>
          </h3>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full hover:bg-white/10 disabled:opacity-40 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. Official 8 USD Coin Deposit Packages */}
        <div className="text-[11px] font-semibold text-zinc-400 mb-2">
          1. Select Official USD Deposit Package ($1 – $500 · Zero Hidden Fees)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-3.5 overflow-y-auto no-scrollbar pr-1">
          {coinPackages.map((pkg) => {
            const bonusVc = pkg.bonusVc ?? 0;
            const totalVc = pkg.totalVc ?? pkg.vc + bonusVc;
            const pkgUsd =
              pkg.usd > 0
                ? Math.round(pkg.usd * 100) / 100
                : Math.round((pkg.kes / Math.max(1, config.kesPerUsd)) * 100) / 100;
            const isSelected = selectedPkg?.id === pkg.id;
            return (
              <button
                key={pkg.id}
                type="button"
                disabled={loading}
                onClick={() => setSelectedPkgId(pkg.id)}
                className={`p-3 rounded-2xl bg-card border text-left transition cursor-pointer disabled:opacity-60 ${
                  isSelected
                    ? 'border-vybeCyan ring-1 ring-vybeCyan/50 bg-[#0D1E22]'
                    : pkg.popular
                    ? 'border-vybeCyan/45 hover:border-vybeCyan'
                    : 'border-white/10 hover:border-white/30'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] text-zinc-400 mb-0.5">
                  <span className="truncate font-semibold">{pkg.name}</span>
                  {pkg.popular && <span className="text-vybeCyan font-bold shrink-0">Best Value</span>}
                </div>
                <div className="text-sm font-extrabold text-white font-mono tabular-nums">
                  {totalVc.toLocaleString()} VC
                </div>
                <div className="text-xs font-extrabold text-vybeCyan mt-1 font-mono tabular-nums">
                  {formatUsdAmount(pkgUsd)} USD
                </div>
                <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
                  ~{formatKesCurrency(pkg.kes)}
                </div>
              </button>
            );
          })}
        </div>

        {/* 2. Payment Provider Selector: Paystack | PayPal */}
        <div className="text-[11px] font-semibold text-zinc-400 mb-1.5">
          2. Select Payment Provider
        </div>
        <div className="grid grid-cols-2 gap-2 mb-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => setPaymentMethod('paypal')}
            className={`p-2.5 rounded-2xl border text-left transition cursor-pointer disabled:opacity-60 ${
              paymentMethod === 'paypal'
                ? 'bg-vybeCyan/12 border-vybeCyan text-white'
                : 'bg-card border-white/10 text-zinc-300 hover:border-white/25'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-display font-bold text-xs">PayPal</span>
              <span className="text-[10px] font-bold text-vybeCyan">
                {paypalConfigured ? 'Preferred · USD' : 'Preferred'}
              </span>
            </div>
            <div className="text-[10px] text-zinc-400 mt-0.5 truncate">
              PayPal Balance · Global Cards
            </div>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => setPaymentMethod('paystack')}
            className={`p-2.5 rounded-2xl border text-left transition cursor-pointer disabled:opacity-60 ${
              paymentMethod === 'paystack'
                ? 'bg-vybeCyan/12 border-vybeCyan text-white'
                : 'bg-card border-white/10 text-zinc-300 hover:border-white/25'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-display font-bold text-xs">Paystack</span>
              <span className="text-[10px] font-bold text-vybeCyan">
                {paystackConfigured ? 'Ready · KES' : 'KES / M-Pesa'}
              </span>
            </div>
            <div className="text-[10px] text-zinc-400 mt-0.5 truncate">
              M-Pesa · Visa · Mastercard
            </div>
          </button>
        </div>

        {/* 3. Total Payable Summary */}
        {selectedPkg && (
          <div className="p-3 rounded-2xl bg-card border border-white/10 mb-3 space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Selected Package</span>
              <span className="font-bold text-white">
                {selectedPkg.vc.toLocaleString()} Base
                {selectedBonus > 0 ? ` + ${selectedBonus.toLocaleString()} Bonus` : ''} ={' '}
                <strong className="text-vybeCyan">{selectedTotalVc.toLocaleString()} Coins</strong>
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Total Payable</span>
              <span className="font-mono font-extrabold text-sm text-vybeCyan tabular-nums">
                {formatKesCurrency(selectedKes)}
                {paymentMethod === 'paypal' && (
                  <span className="text-[11px] text-zinc-400 font-normal ml-1.5">
                    (~{formatUsdAmount(selectedUsd)} USD)
                  </span>
                )}
              </span>
            </div>
          </div>
        )}

        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="px-4 py-2.5 min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 text-xs font-semibold text-zinc-300 cursor-pointer transition"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading || !selectedPkg}
            onClick={() => selectedPkg && onSelectPackage(selectedPkg.id, paymentMethod)}
            className={`flex-1 py-2.5 px-4 min-h-[44px] rounded-xl text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-60 cursor-pointer transition ${
              paymentMethod === 'paypal' ? 'bg-[#0070BA] hover:bg-[#005EA6]' : 'vybe-gradient-bg'
            }`}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Redirecting to {paymentMethod === 'paypal' ? 'PayPal' : 'Paystack'}...</span>
              </>
            ) : (
              <span>
                {paymentMethod === 'paypal'
                  ? `Pay Now with PayPal · ${formatUsdAmount(selectedUsd)}`
                  : `Pay Now with Paystack · ${formatKesCurrency(selectedKes)}`}
              </span>
            )}
          </button>
        </div>
        <div className="pt-2.5 text-center text-[11px] text-zinc-400">
          Coin purchase or payment issue? Contact{' '}
          <a
            href={`mailto:${SUPPORT_EMAILS.payments}`}
            className="text-vybeCyan font-semibold underline hover:text-white"
          >
            {SUPPORT_EMAILS.payments}
          </a>
        </div>
      </div>
    </div>
  );
}

/* 6. AUTH & 18+ TERMS ACCEPTANCE MODAL */
interface AuthOnboardingModalProps {
  open: boolean;
  required?: boolean;
  loading: boolean;
  errorMsg: string | null;
  isUnauthorizedDomainError?: boolean;
  onClose: () => void;
  onClearError?: () => void;
  onEmailLogin?: (email: string, password: string) => Promise<void> | void;
  onEmailRegister?: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<void> | void;
  onPasswordReset?: (email: string) => Promise<{ ok: boolean; message: string }>;
  onEmailAuth?: (email: string, password: string) => void;
  onPhoneEmailAuth?: (emailHint?: string) => void;
  onOpenLegalPortal: () => void;
}

export function AuthOnboardingModal({
  open,
  required = false,
  loading,
  errorMsg,
  isUnauthorizedDomainError = false,
  onClose,
  onClearError,
  onEmailLogin,
  onEmailRegister,
  onPasswordReset,
  onEmailAuth,
  onPhoneEmailAuth,
  onOpenLegalPortal,
}: AuthOnboardingModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [agreed, setAgreed] = useState(true);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<'google' | 'email' | null>(null);

  useEffect(() => {
    if (!open) {
      setLocalError(null);
      setResetSuccessMsg(null);
      setActiveAction(null);
    }
  }, [open]);

  useEffect(() => {
    if (!loading) {
      setActiveAction(null);
    }
  }, [loading]);

  if (!open) return null;

  const switchMode = (nextMode: 'signin' | 'signup' | 'reset') => {
    setMode(nextMode);
    setLocalError(null);
    setResetSuccessMsg(null);
    onClearError?.();
  };

  const handleGoogleSignInClick = () => {
    setLocalError(null);
    setResetSuccessMsg(null);
    onClearError?.();
    if (!agreed) {
      setLocalError('Please accept the Terms & confirm you are 18 or older.');
      return;
    }
    const cleanEmail = email.trim();
    setActiveAction('google');
    onPhoneEmailAuth?.(cleanEmail.includes('@') ? cleanEmail : undefined);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setResetSuccessMsg(null);
    onClearError?.();

    const cleanEmail = email.trim();
    const emailErr = validateEmailInput(cleanEmail);
    if (emailErr) {
      setLocalError(emailErr);
      return;
    }

    if (mode === 'reset') {
      if (!onPasswordReset) {
        setLocalError('Password reset is unavailable right now.');
        return;
      }
      setResetBusy(true);
      try {
        const res = await onPasswordReset(cleanEmail);
        if (res.ok) {
          setResetSuccessMsg(res.message);
        } else {
          setLocalError(res.message);
        }
      } finally {
        setResetBusy(false);
      }
      return;
    }

    if (!agreed) {
      setLocalError('Please accept the Terms & confirm you are 18 or older.');
      return;
    }

    if (mode === 'signup') {
      const cleanName = displayName.trim();
      if (cleanName && cleanName.length < 2) {
        setLocalError('Display name must be at least 2 characters.');
        return;
      }
      const passErr = validatePasswordForRegistration(password, confirmPassword);
      if (passErr) {
        setLocalError(passErr);
        return;
      }
      setActiveAction('email');
      if (onEmailRegister) {
        await onEmailRegister(cleanEmail, password, cleanName || undefined);
      } else {
        onEmailAuth?.(cleanEmail, password);
      }
      return;
    }

    const loginPassErr = validatePasswordForLogin(password);
    if (loginPassErr) {
      setLocalError(loginPassErr);
      return;
    }
    setActiveAction('email');
    if (onEmailLogin) {
      await onEmailLogin(cleanEmail, password);
    } else {
      onEmailAuth?.(cleanEmail, password);
    }
  };

  const activeError = localError || errorMsg;
  const hostname = getCurrentAuthHostname();
  const showLocalhostHelper =
    (isUnauthorizedDomainError || (activeError || '').toLowerCase().includes('unauthorized')) &&
    isLocalIpAliasHost(hostname) &&
    typeof window !== 'undefined';

  return (
    <div
      className={`fixed inset-0 z-[65] flex items-center justify-center p-4 overflow-y-auto ${
        required
          ? 'bg-[#10101B] bg-[radial-gradient(circle_at_top_right,rgba(160,32,240,0.18),transparent_44%),radial-gradient(circle_at_bottom_left,rgba(255,42,133,0.14),transparent_44%)]'
          : 'bg-black/85 backdrop-blur-md'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to Vybe Connect"
    >
      <div className="w-full max-w-md bg-[#1C1C2B] border border-white/15 rounded-3xl p-6 shadow-2xl animate-slide-up space-y-4 my-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="font-display font-extrabold italic text-lg text-white">
              VYBE
            </span>
            <span className="font-display font-extrabold text-base text-vybeCyan">
              CONNECT
            </span>
          </div>
          {!required && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign in"
              className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div>
          <h2 className="font-display font-extrabold text-xl text-white">
            {mode === 'signup'
              ? 'Create your VYBE CONNECT account'
              : mode === 'reset'
              ? 'Reset your password'
              : 'Sign in to VYBE CONNECT'}
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            {mode === 'reset'
              ? 'Enter your account email and we will send you a secure reset link.'
              : 'WATCH + MATCH + CHAT + CREATE + EARN'}
          </p>
        </div>

        {/* Google Sign-In */}
        {mode !== 'reset' && onPhoneEmailAuth && (
          <div className="space-y-3">
            <GoogleSignInButton
              label="Continue with Google"
              loading={loading && activeAction === 'google'}
              disabled={!agreed || loading || resetBusy}
              onClick={handleGoogleSignInClick}
              className="w-full"
            />
            <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-zinc-500">
              <div className="h-px flex-1 bg-white/10" />
              <span>or continue with email</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>
          </div>
        )}

        {/* Mode Tabs (Sign In / Create Account) */}
        {mode !== 'reset' && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-black/35 border border-white/10">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                mode === 'signin'
                  ? 'bg-vybePurple text-white shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                mode === 'signup'
                  ? 'bg-vybePurple text-white shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {/* Email Form */}
        {(onEmailLogin || onEmailRegister || onEmailAuth || onPasswordReset) && (
          <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-2.5">
            {mode === 'signup' && (
              <input
                type="text"
                autoComplete="name"
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Display name (e.g. Amina Vibe)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-vybeCyan"
              />
            )}

            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-vybeCyan"
            />

            {mode !== 'reset' && (
              <div className="space-y-1">
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'signup'
                        ? 'Create password (8+ chars, letter & number)'
                        : 'Password'
                    }
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-vybeCyan"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {mode === 'signin' && onPasswordReset && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-[11px] font-semibold text-vybeCyan hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}
              </div>
            )}

            {mode === 'signup' && (
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-vybeCyan"
              />
            )}

            <button
              type="submit"
              disabled={(mode !== 'reset' && !agreed) || loading || resetBusy}
              className={`w-full py-3 min-h-[44px] rounded-2xl font-display font-extrabold text-sm transition shadow-[0_0_24px_rgba(124,58,237,0.35)] ${
                (mode === 'reset' || agreed) && !loading && !resetBusy
                  ? 'bg-vybePurple text-white hover:brightness-110 cursor-pointer'
                  : 'bg-zinc-800 text-zinc-500 cursor-not-allowed shadow-none'
              }`}
            >
              {mode === 'reset'
                ? resetBusy
                  ? 'Sending Reset Link...'
                  : 'Send Password Reset Link'
                : mode === 'signup'
                ? loading && activeAction === 'email'
                  ? 'Creating Account...'
                  : 'Create Account'
                : loading && activeAction === 'email'
                ? 'Signing In...'
                : 'Sign In'}
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="w-full py-2 text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
              >
                Back to Sign In
              </button>
            )}
          </form>
        )}

        {/* Circular Checkbox */}
        {mode !== 'reset' && (
          <div className="flex items-start gap-3">
            <button
              type="button"
              role="checkbox"
              aria-checked={agreed}
              onClick={() => setAgreed((a) => !a)}
              className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition cursor-pointer ${
                agreed
                  ? 'bg-vybePurple text-white shadow-[0_0_15px_rgba(124,58,237,0.45)]'
                  : 'border-2 border-zinc-600 bg-transparent text-transparent'
              }`}
            >
              <Check className="w-3.5 h-3.5 stroke-[3]" />
            </button>

            <p className="text-xs text-zinc-300 leading-relaxed">
              I agree to VYBE CONNECT&apos;s{' '}
              <button
                type="button"
                onClick={onOpenLegalPortal}
                className="text-vybeCyan font-semibold hover:underline cursor-pointer"
              >
                Terms of Service
              </button>
              ,{' '}
              <button
                type="button"
                onClick={onOpenLegalPortal}
                className="text-vybeCyan font-semibold hover:underline cursor-pointer"
              >
                Privacy Policy
              </button>{' '}
              &amp;{' '}
              <button
                type="button"
                onClick={onOpenLegalPortal}
                className="text-vybeCyan font-semibold hover:underline cursor-pointer"
              >
                Community Guidelines
              </button>
              . I confirm I am 18 or older.
            </p>
          </div>
        )}

        {resetSuccessMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200 leading-relaxed">
            {resetSuccessMsg}
          </div>
        )}

        {activeError && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-200 space-y-2 leading-relaxed">
            <div>{activeError}</div>
            {showLocalhostHelper && (
              <a
                href={window.location.href.replace(hostname, 'localhost')}
                className="block w-full text-center py-2 px-3 rounded-lg bg-vybeCyan/15 hover:bg-vybeCyan/25 border border-vybeCyan/35 text-vybeCyan font-bold text-xs transition"
              >
                Open on http://localhost for Google Sign-In
              </a>
            )}
          </div>
        )}

        {/* Footer Legal & Safety Portal Link */}
        <div className="pt-1 flex flex-col items-center gap-1.5 text-center">
          <div className="inline-flex items-center gap-1.5 text-[11px] text-vybeCyan/90">
            <Fingerprint className="w-3.5 h-3.5 text-vybeCyan" />
            <span>Supports Biometric App Lock (Fingerprint / Face ID / PIN) after sign-in</span>
          </div>
          <button
            type="button"
            onClick={onOpenLegalPortal}
            className="text-xs font-medium text-zinc-300 hover:text-vybeCyan inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-vybeCyan" />
            <span>Legal &amp; Safety Portal</span>
          </button>
          <p className="text-[11px] text-zinc-500">
            © 2026 VYBE CONNECT · Login &amp; general support:{' '}
            <a
              href={`mailto:${SUPPORT_EMAILS.general}`}
              className="text-vybeCyan hover:underline font-medium"
            >
              {SUPPORT_EMAILS.general}
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}

/* 7. MOBILE HUB DRAWER (Focused 3x3 9-tile hub layout) */
interface MobileHubDrawerProps {
  open: boolean;
  isAdmin?: boolean;
  giftsVisible?: boolean;
  onClose: () => void;
  onSelectSection: (section: AppSection) => void;
}

export function MobileHubDrawer({
  open,
  giftsVisible = false,
  onClose,
  onSelectSection,
}: MobileHubDrawerProps) {
  if (!open) return null;

  const items: { id: AppSection; label: string; icon: React.ReactNode }[] = [
    // Row 1: Monetization & Value
    {
      id: 'giftstore',
      label: 'Gift Store',
      icon: giftsVisible ? (
        <Gem className="w-5 h-5 text-vybeCyan fill-vybeCyan/20" />
      ) : (
        <Coins className="w-5 h-5 text-vybeCyan" />
      ),
    },
    { id: 'wallet', label: 'Wallet & Ledger', icon: <Coins className="w-5 h-5 text-vybeCyan" /> },
    { id: 'premium', label: 'VYBE+ Premium', icon: <Crown className="w-5 h-5 text-vybePurple" /> },
    // Row 2: Social & Discovery
    { id: 'friends', label: 'Friends', icon: <UserPlus className="w-5 h-5 text-vybeCyan" /> },
    { id: 'sounds', label: 'Music', icon: <Disc3 className="w-5 h-5 text-vybePink" /> },
    { id: 'communities', label: 'Communities', icon: <Users className="w-5 h-5 text-vybeCyan" /> },
    // Row 3: Creator & Account
    { id: 'leaderboard', label: 'Leaderboard', icon: <Award className="w-5 h-5 text-vybeCyan" /> },
    { id: 'creator', label: 'Creator Studio', icon: <TrendingUp className="w-5 h-5 text-vybeCyan" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5 text-vybeCyan" /> },
    { id: 'help', label: 'Help & Safety', icon: <ShieldCheck className="w-5 h-5 text-vybeCyan" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end lg:items-center lg:justify-center bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Platform sections"
    >
      <div className="flex-1 lg:hidden" onClick={onClose} />
      <div className="glass-strong rounded-t-3xl lg:rounded-3xl lg:w-full lg:max-w-md p-5 animate-slide-up border-t lg:border border-white/15">
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-3" />
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display font-extrabold text-sm text-white">
            VYBE CONNECT Hub
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="w-9 h-9 min-h-[44px] min-w-[44px] -mr-1.5 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-zinc-300 cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5 mb-3">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onClose();
              }}
              className="px-2 py-3 rounded-2xl bg-card border border-white/10 hover:border-white/25 flex flex-col items-center justify-center gap-1.5 text-center min-h-[76px] active:scale-95 transition cursor-pointer"
            >
              {item.icon}
              <span className="text-[11px] font-semibold text-zinc-200 leading-tight whitespace-nowrap truncate max-w-full">
                {item.label}
              </span>
            </button>
          ))}
        </div>

        <PWAInstallButton />
      </div>
    </div>
  );
}

/* 8. MODERATION REPORT MODAL */
interface ReportModalProps {
  target: { type: 'video' | 'user' | 'comment' | 'stream' | 'community' | 'sound'; id: string } | null;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}

export function ReportModal({ target, onClose, onSubmit }: ReportModalProps) {
  const [reason, setReason] = useState('Harassment or abusive behaviour');

  if (!target) return null;

  const reasons = [
    'Harassment or abusive behaviour',
    'Fraud, scam, or payment manipulation',
    'Copyright or intellectual property infringement',
    'Underage / unsafe content violation',
    'Spam or artificial engagement',
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Report Content"
    >
      <div className="w-full max-w-md bg-surface border border-white/15 rounded-3xl p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-extrabold text-base text-white">
            Report {target.type}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          {reasons.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setReason(r)}
              className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs transition cursor-pointer ${
                reason === r
                  ? 'bg-vybeCyan/15 border-vybeCyan text-white font-semibold'
                  : 'bg-card border-white/10 text-zinc-300'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        {(() => {
          const isPaymentComplaint = reason.toLowerCase().includes('payment');
          const supportAddr = isPaymentComplaint
            ? SUPPORT_EMAILS.payments
            : SUPPORT_EMAILS.general;
          return (
            <div className="p-3 rounded-xl bg-card border border-white/10 text-[11px] text-zinc-300 flex items-start gap-2">
              <Mail className="w-3.5 h-3.5 text-vybeCyan shrink-0 mt-0.5" />
              <span>
                {isPaymentComplaint
                  ? 'Need urgent payment, refund, or wallet dispute assistance? Email '
                  : 'Need direct harassment, abuse, copyright, or safety support? Email '}
                <a
                  href={`mailto:${supportAddr}?subject=${encodeURIComponent(
                    `Vybe Connect Report (${target.type}): ${reason}`
                  )}`}
                  className="text-vybeCyan font-bold underline hover:text-white"
                >
                  {supportAddr}
                </a>
                .
              </span>
            </div>
          );
        })()}

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-white/5 text-xs font-bold text-zinc-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSubmit(reason)}
            className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-vybePurple text-white text-xs font-extrabold cursor-pointer"
          >
            Submit Report
          </button>
        </div>
      </div>
    </div>
  );
}
