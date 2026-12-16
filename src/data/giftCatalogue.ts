import {
  CoinPackage,
  EconomyConfig,
  GiftAnimationLevel,
  GiftAnimationType,
  GiftFundingSource,
  GiftRarity,
  GiftSoundEffect,
  GiftTier,
} from '../types/vybe';

export const DEFAULT_ECONOMY_CONFIG: EconomyConfig = {
  kesPerUsd: 130, // 1 USD = 130 KES
  vcPerUsd: 100, // Official Vybe Coin Standard: 100 VC = $1.00 USD (1 VC = $0.01 USD)
  coinToKesRate: 1.3, // 1 VC = KES 1.30 (since 100 VC = $1.00 USD = KES 130)
  creatorSharePercent: 70, // Official 70% Creator
  platformSharePercent: 30, // Official 30% Vybe Connect Commission
  minGiftVc: 100, // Minimum gift price: 100 VC ($1.00 USD)
  maxGiftUsd: 500, // Maximum single gift price: $500.00 USD (50,000 VC)
  highValueConfirmVc: 100, // Explicit confirmation before coins are deducted
  dailySpendingLimitVc: 20000000,
  monthlySpendingLimitVc: 100000000,
  giftsVisible: true,
  minWithdrawalKes: 500, // Admin-configurable minimum payout in KES
  maxWithdrawalKes: 500000, // Per-transaction safety cap in KES
  mpesaFeeKes: 25, // M-Pesa B2C gateway fee in KES
  bankFeeKes: 100, // Kenyan Bank transfer settlement fee in KES
  paypalFeePercent: 2.5, // PayPal Payouts percentage fee
  autoPayoutsEnabled: false,
  requireAdminApprovalAboveKes: 10000,
  requireKycForWithdrawal: true,
  // Discover & Voice/Video Call Rates
  voiceCallRateVcPerMin: 0.5, // Voice Call: 0.5 VC / min ($0.005/min)
  discoverVideoRateVcPerMin: 2, // Discover Connection Video: 2 VC / min ($0.02/min) after 30s free
  discoverFreeSeconds: 30, // Discover Free Introduction: 30 seconds
  standardVideoRateVcPerMin: 2,
  premiumVideoRateVcPerMin: 3,
  vipVideoRateVcPerMin: 5,
  // USD Coin Deposit Rules
  minDepositUsd: 1,
  standardMaxDepositUsd: 500,
  highValueDepositReviewUsd: 500,
};

/**
 * Official 8 USD Coin Purchase Packages (100 VC = $1.00 USD, zero automatic bonus coins).
 * Editable by Admin from the Dashboard.
 */
export const COIN_PACKAGES: CoinPackage[] = [
  { id: 'pkg_usd_1', no: 1, name: 'Starter', kes: 130, vc: 100, bonusVc: 0, totalVc: 100, usd: 1, label: '$1 · 100 VC (KES 130)' },
  { id: 'pkg_usd_5', no: 2, name: 'Bronze', kes: 650, vc: 500, bonusVc: 0, totalVc: 500, usd: 5, label: '$5 · 500 VC (KES 650)' },
  { id: 'pkg_usd_10', no: 3, name: 'Silver', kes: 1300, vc: 1000, bonusVc: 0, totalVc: 1000, usd: 10, label: '$10 · 1,000 VC (KES 1,300)' },
  { id: 'pkg_usd_20', no: 4, name: 'Gold', kes: 2600, vc: 2000, bonusVc: 0, totalVc: 2000, usd: 20, label: '$20 · 2,000 VC · Popular', popular: true },
  { id: 'pkg_usd_50', no: 5, name: 'Platinum', kes: 6500, vc: 5000, bonusVc: 0, totalVc: 5000, usd: 50, label: '$50 · 5,000 VC (KES 6,500)' },
  { id: 'pkg_usd_100', no: 6, name: 'Diamond', kes: 13000, vc: 10000, bonusVc: 0, totalVc: 10000, usd: 100, label: '$100 · 10,000 VC · Best Value', popular: true },
  { id: 'pkg_usd_200', no: 7, name: 'Elite', kes: 26000, vc: 20000, bonusVc: 0, totalVc: 20000, usd: 200, label: '$200 · 20,000 VC (KES 26,000)' },
  { id: 'pkg_usd_500', no: 8, name: 'VIP', kes: 65000, vc: 50000, bonusVc: 0, totalVc: 50000, usd: 500, label: '$500 · 50,000 VC (KES 65,000)' },
];

export const GIFT_CATEGORIES: string[] = [
  'Love & Romance',
  'Celebration & Party',
  'Luxury & Premium',
  'Music & Entertainment',
  'Achievement & Status',
  'Special Animals',
];

export const DEFAULT_GIFT_CATEGORY_CONFIGS = [
  {
    id: 'cat_love',
    name: 'Love & Romance',
    description: 'Velvet roses, crystal hearts, love serenade & romantic gestures',
    icon: '💖',
    sortOrder: 1,
    active: true,
  },
  {
    id: 'cat_celebration',
    name: 'Celebration & Party',
    description: 'Sparklers, champagne toasts, confetti blasts & milestone fireworks',
    icon: '🎉',
    sortOrder: 2,
    active: true,
  },
  {
    id: 'cat_luxury',
    name: 'Luxury & Premium',
    description: 'Diamonds, chronographs, hypercars, yachts & executive private jets',
    icon: '💎',
    sortOrder: 3,
    active: true,
  },
  {
    id: 'cat_music',
    name: 'Music & Entertainment',
    description: 'Studio mics, gold vinyl, DJ decks, festival stages & world tours',
    icon: '🎵',
    sortOrder: 4,
    active: true,
  },
  {
    id: 'cat_achievement',
    name: 'Achievement & Status',
    description: 'Verified stars, champion trophies, imperial crowns & hall of fame honors',
    icon: '🏆',
    sortOrder: 5,
    active: true,
  },
  {
    id: 'cat_animals',
    name: 'Special Animals',
    description: 'Curated 3D signature wildlife & mythical companion gifts',
    icon: '🦁',
    sortOrder: 6,
    active: true,
  },
];

export interface GiftValueTierSpec {
  tier: GiftRarity;
  minUsd: number;
  maxUsd: number;
  minVc: number;
  maxVc: number;
  label: string;
}

export const GIFT_VALUE_TIERS: GiftValueTierSpec[] = [
  { tier: 'Starter', minUsd: 1, maxUsd: 5, minVc: 100, maxVc: 500, label: 'Starter ($1–$5)' },
  { tier: 'Silver', minUsd: 6, maxUsd: 15, minVc: 600, maxVc: 1500, label: 'Silver ($6–$15)' },
  { tier: 'Gold', minUsd: 16, maxUsd: 30, minVc: 1600, maxVc: 3000, label: 'Gold ($16–$30)' },
  { tier: 'Premium', minUsd: 31, maxUsd: 75, minVc: 3100, maxVc: 7500, label: 'Premium ($31–$75)' },
  { tier: 'Elite', minUsd: 76, maxUsd: 150, minVc: 7600, maxVc: 15000, label: 'Elite ($76–$150)' },
  { tier: 'Royal', minUsd: 151, maxUsd: 300, minVc: 15100, maxVc: 30000, label: 'Royal ($151–$300)' },
  { tier: 'Legendary', minUsd: 301, maxUsd: 500, minVc: 30100, maxVc: 50000, label: 'Legendary ($301–$500)' },
];

export interface GiftBundlePreset {
  id: string;
  label: string;
  giftId: string;
  quantity: number;
  tagline: string;
}

export const GIFT_BUNDLE_PRESETS: GiftBundlePreset[] = [
  { id: 'bundle_5_roses', label: '5 Roses', giftId: 'lov_velvet_rose', quantity: 5, tagline: 'Romantic bouquet' },
  { id: 'bundle_10_hearts', label: '10 Hearts', giftId: 'lov_neon_heart', quantity: 10, tagline: 'Love wave' },
  { id: 'bundle_5_crowns', label: '5 Crowns', giftId: 'ach_gold_crown', quantity: 5, tagline: 'Royal salute' },
  { id: 'bundle_3_cars', label: '3 Luxury Cars', giftId: 'lux_hypercar', quantity: 3, tagline: 'Supercar convoy' },
  { id: 'bundle_2_legendary', label: '2 Legendary', giftId: 'lux_sovereign_jet', quantity: 2, tagline: 'Ultimate showcase' },
];

export type GiftCollectionArchetypeKey =
  | 'love'
  | 'celebration'
  | 'luxury'
  | 'music'
  | 'achievement'
  | 'animal';

export function normalizeGiftRarity(raw?: string | null): GiftRarity {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'legendary' || s === 'ultra-exclusive') return 'Legendary';
  if (s === 'royal' || s === 'luxury') return 'Royal';
  if (s === 'elite') return 'Elite';
  if (s === 'premium' || s === 'vip') return 'Premium';
  if (s === 'gold') return 'Gold';
  if (s === 'silver') return 'Silver';
  return 'Starter';
}

export function resolveGiftCollectionKey(category: string): GiftCollectionArchetypeKey {
  const c = category.toLowerCase();
  if (c.includes('love') || c.includes('romance') || c.includes('emotion')) return 'love';
  if (c.includes('celebration') || c.includes('party')) return 'celebration';
  if (c.includes('luxury')) return 'luxury';
  if (c.includes('music') || c.includes('entertainment') || c.includes('stage')) return 'music';
  if (c.includes('achievement') || c.includes('status') || c.includes('royal') || c.includes('trophy')) return 'achievement';
  return 'animal';
}

export function roundCurrency4(val: number): number {
  return Math.round(val * 10000) / 10000;
}

export function roundCurrency2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function roundVc(val: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10000) / 10000;
}

export function formatVc(val: number): string {
  const clean = roundVc(val);
  if (Math.abs(clean - Math.round(clean)) < 0.0005) {
    return Math.round(clean).toLocaleString('en-US');
  }
  return clean.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
}

export function getVcPerUsd(config: EconomyConfig = DEFAULT_ECONOMY_CONFIG): number {
  if (typeof config.vcPerUsd === 'number' && Number.isFinite(config.vcPerUsd) && config.vcPerUsd > 0) {
    return config.vcPerUsd;
  }
  return Math.max(1, config.kesPerUsd / Math.max(0.01, config.coinToKesRate || 1.3));
}

export function vcToUsd(vc: number, config: EconomyConfig = DEFAULT_ECONOMY_CONFIG): number {
  return roundCurrency4(vc / getVcPerUsd(config));
}

export function usdToVc(usdAmount: number, config: EconomyConfig = DEFAULT_ECONOMY_CONFIG): number {
  return roundVc(Math.max(0, Number(usdAmount) || 0) * getVcPerUsd(config));
}

export function internalUnitToUsd(
  internalAmount: number,
  config: EconomyConfig = DEFAULT_ECONOMY_CONFIG
): number {
  return roundCurrency2(internalAmount / Math.max(1, config.kesPerUsd || 130));
}

export function usdToInternalUnit(
  usdAmount: number,
  config: EconomyConfig = DEFAULT_ECONOMY_CONFIG
): number {
  return roundCurrency4(usdAmount * Math.max(1, config.kesPerUsd || 130));
}

export function formatUsdAmount(val: number): string {
  const fixed = roundCurrency2(Number(val) || 0);
  return `$${fixed.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatKesCurrency(val: number): string {
  const rounded = Math.round(Number(val) || 0);
  return `KES ${rounded.toLocaleString('en-US')}`;
}

export function formatKesAmount(
  val: number,
  config: EconomyConfig = DEFAULT_ECONOMY_CONFIG
): string {
  return formatUsdAmount(internalUnitToUsd(val, config));
}

export function formatGiftValuation(
  costVc: number,
  config: EconomyConfig = DEFAULT_ECONOMY_CONFIG
) {
  const vcPerUsd = getVcPerUsd(config);
  const kesPerUsd = Math.max(1, config.kesPerUsd || 130);
  const coinToKes = roundCurrency4(kesPerUsd / vcPerUsd);
  const usd = roundCurrency2(costVc / vcPerUsd);
  const kes = roundCurrency2(costVc * coinToKes);
  const formattedUsd = formatUsdAmount(usd);
  const formattedKes = formatKesCurrency(kes);
  return { kes, usd, formattedKes, formattedUsd };
}

export function calculateCallBilling(params: {
  chargedVc: number;
  paidVcDeducted: number;
  config?: EconomyConfig;
}) {
  const cfg = params.config || DEFAULT_ECONOMY_CONFIG;
  const kesPerUsd = Math.max(1, cfg.kesPerUsd || 130);
  const vcPerUsd = getVcPerUsd(cfg);
  const coinToKes = kesPerUsd / vcPerUsd;
  const paidVc = roundVc(Math.max(0, params.paidVcDeducted));
  const grossKes = roundCurrency4(paidVc * coinToKes);
  const grossUsd = roundCurrency4(paidVc / vcPerUsd);
  const creatorPct = Math.max(10, Math.min(90, cfg.creatorSharePercent ?? 70));
  const creatorShareKes = roundCurrency4(grossKes * (creatorPct / 100));
  const platformShareKes = roundCurrency4(grossKes - creatorShareKes);
  const creatorShareVc = roundVc(params.chargedVc * (creatorPct / 100));
  const platformShareVc = roundVc(params.chargedVc - creatorShareVc);
  return {
    grossKes,
    grossUsd,
    creatorShareKes,
    platformShareKes,
    creatorShareVc,
    platformShareVc,
  };
}

export function calculateGiftCommission(params: {
  unitCostVc: number;
  publishedValuationKes?: number;
  quantity?: number;
  fundingSource?: GiftFundingSource;
  config?: EconomyConfig;
}) {
  const {
    unitCostVc,
    publishedValuationKes,
    quantity = 1,
    fundingSource = 'purchased',
    config = DEFAULT_ECONOMY_CONFIG,
  } = params;
  const qty = Math.max(1, Math.min(999, Math.floor(quantity)));
  const totalVc = Math.round(unitCostVc * qty);
  const unitValuationKes =
    typeof publishedValuationKes === 'number' && Number.isFinite(publishedValuationKes) && publishedValuationKes > 0
      ? publishedValuationKes
      : unitCostVc * config.coinToKesRate;
  const grossKes = roundCurrency4(unitValuationKes * qty);
  const usdValue = roundCurrency2(grossKes / Math.max(1, config.kesPerUsd));

  // Promotional bonus coins are tracked separately and do NOT generate redeemable cash earnings
  if (fundingSource === 'bonus') {
    return {
      quantity: qty,
      totalVc,
      grossKes,
      eligibleKes: 0,
      usdValue,
      creatorShareKes: 0,
      platformShareKes: 0,
      creatorShareUsd: 0,
      platformShareUsd: 0,
      fundingSource: 'bonus' as GiftFundingSource,
    };
  }

  const creatorShareKes = roundCurrency4(grossKes * (config.creatorSharePercent / 100));
  const platformShareKes = roundCurrency4(grossKes - creatorShareKes);
  const creatorShareUsd = roundCurrency2(creatorShareKes / Math.max(1, config.kesPerUsd));
  const platformShareUsd = roundCurrency2(usdValue - creatorShareUsd);
  return {
    quantity: qty,
    totalVc,
    grossKes,
    eligibleKes: grossKes,
    usdValue,
    creatorShareKes,
    platformShareKes,
    creatorShareUsd,
    platformShareUsd,
    fundingSource: 'purchased' as GiftFundingSource,
  };
}

export function calculateWithdrawalFeeKes(
  amountKes: number,
  channel: 'mpesa' | 'bank' | 'paypal',
  config: EconomyConfig = DEFAULT_ECONOMY_CONFIG
) {
  const grossKes = roundCurrency2(Math.max(0, Number(amountKes) || 0));
  let rawFee = 0;
  if (channel === 'mpesa') {
    rawFee = Math.max(0, Number(config.mpesaFeeKes ?? DEFAULT_ECONOMY_CONFIG.mpesaFeeKes ?? 25));
  } else if (channel === 'bank') {
    rawFee = Math.max(0, Number(config.bankFeeKes ?? DEFAULT_ECONOMY_CONFIG.bankFeeKes ?? 100));
  } else {
    const pct = Math.max(0, Number(config.paypalFeePercent ?? DEFAULT_ECONOMY_CONFIG.paypalFeePercent ?? 2.5));
    rawFee = (grossKes * pct) / 100;
  }
  const feeKes = roundCurrency2(Math.min(grossKes, rawFee));
  const netKes = roundCurrency2(Math.max(0, grossKes - feeKes));
  return { grossKes, feeKes, netKes, channel };
}

export function getTierSpecForCost(costVc: number, id: string): {
  rarity: GiftRarity;
  animationLevel: GiftAnimationLevel;
  animationType: GiftAnimationType;
  animationAsset: string;
  soundEffect: GiftSoundEffect;
} {
  if (costVc >= 30100) {
    return {
      rarity: 'Legendary',
      animationLevel: 5,
      animationType: 'ultra_fullscreen',
      animationAsset: `vybe-legendary-lvl5-${id}`,
      soundEffect: 'cosmic_anthem',
    };
  }
  if (costVc >= 15100) {
    return {
      rarity: 'Royal',
      animationLevel: 4,
      animationType: 'cinematic',
      animationAsset: `vybe-royal-lvl4-${id}`,
      soundEffect: 'cinematic_boom',
    };
  }
  if (costVc >= 7600) {
    return {
      rarity: 'Elite',
      animationLevel: 3,
      animationType: 'vip_effects',
      animationAsset: `vybe-elite-lvl3-${id}`,
      soundEffect: 'fanfare',
    };
  }
  if (costVc >= 3100) {
    return {
      rarity: 'Premium',
      animationLevel: 3,
      animationType: 'vip_effects',
      animationAsset: `vybe-premium-lvl3-${id}`,
      soundEffect: 'fanfare',
    };
  }
  if (costVc >= 1600) {
    return {
      rarity: 'Gold',
      animationLevel: 2,
      animationType: 'animated_sound',
      animationAsset: `vybe-gold-lvl2-${id}`,
      soundEffect: 'sparkle',
    };
  }
  if (costVc >= 600) {
    return {
      rarity: 'Silver',
      animationLevel: 2,
      animationType: 'animated_sound',
      animationAsset: `vybe-silver-lvl2-${id}`,
      soundEffect: 'sparkle',
    };
  }
  return {
    rarity: 'Starter',
    animationLevel: 1,
    animationType: 'lightweight',
    animationAsset: `vybe-starter-lvl1-${id}`,
    soundEffect: 'chime',
  };
}

type GiftSeedTuple = [
  id: string,
  name: string,
  category: string,
  emoji: string,
  costVc: number,
  description?: string,
];

function makeGiftTier([
  id,
  name,
  category,
  emoji,
  costVc,
  description,
]: GiftSeedTuple): GiftTier {
  const resolvedCategory = GIFT_CATEGORIES.includes(category) ? category : 'Special Animals';
  const tier = getTierSpecForCost(costVc, id);
  const kesValue = roundCurrency2(costVc * DEFAULT_ECONOMY_CONFIG.coinToKesRate);
  const usdValue = roundCurrency2(kesValue / DEFAULT_ECONOMY_CONFIG.kesPerUsd);
  const creatorEarningsKes = roundCurrency4(
    kesValue * (DEFAULT_ECONOMY_CONFIG.creatorSharePercent / 100)
  );
  const platformCommissionKes = roundCurrency4(kesValue - creatorEarningsKes);

  return {
    id,
    name,
    category: resolvedCategory,
    emoji,
    minorRestricted: costVc > 500 || resolvedCategory === 'Luxury & Premium',
    costVc,
    kesValue,
    usdValue,
    creatorEarningsKes,
    platformCommissionKes,
    rarity: tier.rarity,
    animationLevel: tier.animationLevel,
    animationType: tier.animationType,
    animationAsset: tier.animationAsset,
    soundEffect: tier.soundEffect,
    active: true,
    description:
      description ||
      `${resolvedCategory} · ${tier.rarity} tier · Creator earns ${formatKesAmount(creatorEarningsKes)}`,
  };
}

// Curated Premium Gift Catalogue strictly priced US$1 (100 VC) to US$500 (50,000 VC)
// across all 6 categories and all 7 value tiers (Starter -> Legendary).
const GIFT_SEEDS: GiftSeedTuple[] = [
  // 1. LOVE & ROMANCE (8 gifts: $1 to $420)
  ['lov_velvet_rose', 'Velvet Rose', 'Love & Romance', '🌹', 100, 'Blooming crimson 3D rosebud salute ($1)'],
  ['lov_neon_heart', 'Neon Pulse Heart', 'Love & Romance', '💖', 200, 'Floating iridescent glow heart ($2)'],
  ['lov_starlight_kiss', 'Starlight Kiss', 'Love & Romance', '💋', 800, 'Sparkling magenta kiss shimmer ($8)'],
  ['lov_rose_bouquet', 'Midnight Rose Bouquet', 'Love & Romance', '💐', 1500, 'Swirling velvet petal bouquet ($15)'],
  ['lov_cupid_arrow', 'Golden Cupid Arrow', 'Love & Romance', '💘', 2500, 'Halo heart-pierce radiance ($25)'],
  ['lov_crystal_heart', 'Crystal Heart', 'Love & Romance', '🩷', 5000, 'Refractive diamond heart core ($50)'],
  ['lov_promise_ring', 'Solitaire Promise Ring', 'Love & Romance', '💍', 18000, 'Floating diamond solitaire halo ($180)'],
  ['lov_eternal_aurora', 'Eternal Diamond Heart', 'Love & Romance', '💝', 42000, 'Full-stage crystal heart symphony ($420)'],

  // 2. CELEBRATION & PARTY (8 gifts: $1 to $380)
  ['cel_sparkler_pop', 'Party Sparkler', 'Celebration & Party', '✨', 100, 'Crisp golden sparkler burst ($1)'],
  ['cel_confetti_cannon', 'Confetti Pop', 'Celebration & Party', '🎉', 300, '3D prismatic confetti shower ($3)'],
  ['cel_birthday_cake', 'Glow Celebration Cake', 'Celebration & Party', '🎂', 1000, 'Candlelit milestone toast ($10)'],
  ['cel_champagne_toast', 'Champagne Toast', 'Celebration & Party', '🍾', 2000, 'Golden crystal bubbly salute ($20)'],
  ['cel_neon_lanterns', 'Sky Lantern Release', 'Celebration & Party', '🏮', 4500, 'Rising glowing festival lanterns ($45)'],
  ['cel_vip_bottle_parade', 'VIP Bottle Parade', 'Celebration & Party', '🥂', 10000, 'Sparkler bottle showcase ($100)'],
  ['cel_masquerade_gala', 'Royal Gala Masquerade', 'Celebration & Party', '🎭', 22000, 'Gold masquerade confetti drop ($220)'],
  ['cel_grand_fireworks', 'Grand Skyline Fireworks', 'Celebration & Party', '🎆', 38000, 'Full-stage festival sky finale ($380)'],

  // 3. LUXURY & PREMIUM (9 gifts: $4 to $500)
  ['lux_espresso_gold', 'Gold Foil Espresso', 'Luxury & Premium', '☕', 400, 'Obsidian gold-dusted studio sip ($4)'],
  ['lux_chrome_shades', 'Runway Mirror Shades', 'Luxury & Premium', '🕶️', 900, 'Platinum runway eyewear drop ($9)'],
  ['lux_silk_watch', 'Chronograph Watch', 'Luxury & Premium', '⌚', 2800, '24k tourbillon bezel orbit ($28)'],
  ['lux_sapphire_gem', 'Sapphire Diamond Prism', 'Luxury & Premium', '💎', 6500, 'Multi-faceted neon sapphire cut ($65)'],
  ['lux_gold_bars', '24K Bullion Stack', 'Luxury & Premium', '🪙', 12000, 'Solid 24k bullion vault gleam ($120)'],
  ['lux_hypercar', 'Obsidian Hypercar', 'Luxury & Premium', '🏎️', 15000, 'Midnight street drift grand entrance ($150)'],
  ['lux_superyacht', 'Emerald Coast Superyacht', 'Luxury & Premium', '🛥️', 28000, 'Harbor fireworks deck arrival ($280)'],
  ['lux_sovereign_jet', 'Vybe Sovereign Jet', 'Luxury & Premium', '🛩️', 40000, 'Gilded supersonic flyover ($400)'],
  ['lux_penthouse_skyline', 'Gold Skyline Penthouse', 'Luxury & Premium', '🏙️', 50000, 'Maximum prestige panoramic skyline ($500)'],

  // 4. MUSIC & ENTERTAINMENT (8 gifts: $2 to $450)
  ['mus_encore_clap', 'Studio Encore Applause', 'Music & Entertainment', '👏', 200, 'Instant crowd hype cheer ($2)'],
  ['mus_gold_mic', 'Gold Stage Microphone', 'Music & Entertainment', '🎤', 700, 'Live vocal spotlight drop ($7)'],
  ['mus_vinyl_spin', 'Amapiano Gold Vinyl', 'Music & Entertainment', '💿', 1800, 'Spinning holographic turntable ($18)'],
  ['mus_dj_booth', 'Neon DJ Headphones', 'Music & Entertainment', '🎧', 3500, 'Bass-reactive laser booth pulse ($35)'],
  ['mus_disco_ball', 'Chrome Disco Sphere', 'Music & Entertainment', '🪩', 8000, 'Club strobe prism reflection ($80)'],
  ['mus_laser_deck', 'Mainstage Laser Show', 'Music & Entertainment', '🎛️', 16000, 'Concert pyrotechnics drop ($160)'],
  ['mus_festival_stage', 'Headliner Festival Stage', 'Music & Entertainment', '🎸', 26000, 'Full spotlight concert encore ($260)'],
  ['mus_world_tour', 'Stadium World Tour', 'Music & Entertainment', '🏟️', 45000, 'Arena pyro world tour finale ($450)'],

  // 5. ACHIEVEMENT & STATUS (8 gifts: $3 to $500)
  ['ach_creator_pin', 'Creator Streak Pin', 'Achievement & Status', '🎖️', 300, 'Daily hustle milestone salute ($3)'],
  ['ach_verified_star', 'Verified Gold Star', 'Achievement & Status', '🌟', 1200, 'Spotlight rising creator crest ($12)'],
  ['ach_gold_crown', 'Sovereign Gold Crown', 'Achievement & Status', '👑', 3000, '24-karat golden crown illumination ($30)'],
  ['ach_champion_cup', 'Platinum Champion Cup', 'Achievement & Status', '🏆', 7500, 'Sculpted tournament trophy chalice ($75)'],
  ['ach_diamond_plaque', '1M Views Diamond Plaque', 'Achievement & Status', '💠', 12500, 'Milestone creator award reveal ($125)'],
  ['ach_imperial_shield', 'Imperial Vanguard Crest', 'Achievement & Status', '🛡️', 20000, 'Gilded heraldic honor monument ($200)'],
  ['ach_hall_of_fame', 'Hall of Fame Monument', 'Achievement & Status', '🏛️', 35000, 'Eternal creator citadel pedestal ($350)'],
  ['ach_apex_monarch', 'Apex Monarch Regalia', 'Achievement & Status', '🔱', 50000, 'Ultimate sovereign status coronation ($500)'],

  // 6. SPECIAL ANIMALS (6 curated signature gifts: $2 to $480)
  ['ani_golden_cat', 'Lucky Gold Cat', 'Special Animals', '🐈', 200, 'Playful golden whisker salute ($2)'],
  ['ani_emerald_peacock', 'Emerald Peacock', 'Special Animals', '🦚', 1400, 'Iridescent tail-fan shimmer ($14)'],
  ['ani_black_panther', 'Obsidian Panther', 'Special Animals', '🐆', 5500, 'Midnight stealth aurora leap ($55)'],
  ['ani_coastal_dolphin', 'Crystal Dolphin Duo', 'Special Animals', '🐬', 11000, 'Moonlit ocean wave leap ($110)'],
  ['ani_royal_lion', 'Royal Savannah Lion', 'Special Animals', '🦁', 25000, 'Golden savannah monarch roar ($250)'],
  ['ani_celestial_phoenix', 'Celestial Gold Phoenix', 'Special Animals', '🦅', 48000, 'Solar rebirth winged storm ($480)'],
];

export const INITIAL_GIFT_CATALOGUE: GiftTier[] = GIFT_SEEDS.map(makeGiftTier);
