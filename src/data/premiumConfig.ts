import {
  CommunityItem,
  PremiumPlanConfig,
  PremiumProfileThemeId,
  SubscriptionPlan,
} from '../types/vybe';

export const DEFAULT_PREMIUM_PLAN_CONFIG: PremiumPlanConfig = {
  enabled: true,
  monthlyPriceKes: 300,
  annualPriceKes: 3000,
  additionalDailyBoosts: 5,
  freeDailyBoosts: 1,
  googlePlayMonthlySku: 'vybe_plus_monthly',
  googlePlayAnnualSku: 'vybe_plus_annual',
  benefits: {
    adFree: true,
    discoverBoosts: true,
    profileCustomization: true,
    creatorAnalytics: true,
    connectionPreferences: true,
    communityFeatures: true,
    createStudioTools: true,
  },
};

export function buildOfficialVybePlusPlans(
  config: PremiumPlanConfig = DEFAULT_PREMIUM_PLAN_CONFIG,
  kesPerUsd = 130
): SubscriptionPlan[] {
  const monthlyKes = Math.max(50, Math.round(config.monthlyPriceKes || 300));
  const annualKes = Math.max(100, Math.round(config.annualPriceKes || 3000));
  const rate = Math.max(1, Number(kesPerUsd || 130));
  const annualSavings = Math.max(0, monthlyKes * 12 - annualKes);
  const boosts = Math.max(1, Math.round(config.additionalDailyBoosts ?? 5));

  return [
    {
      id: 'vybe_plus_monthly',
      name: 'VYBE PREMIUM Monthly',
      billingCycle: 'monthly',
      priceKes: monthlyKes,
      priceUsd: Math.max(0.5, Math.round((monthlyKes / rate) * 100) / 100),
      audience: 'Flexible monthly access · Cancel anytime',
      renewalText: `Billed monthly at KES ${monthlyKes.toLocaleString()}. Auto-renews every 30 days until canceled.`,
      features: [
        'Ad-free across Feed, Discover, Match, Chat & Communities',
        `+${boosts} additional Discover boosts daily`,
        'Official VYBE+ profile badge, monochrome themes & effects',
        'Creator analytics, enhanced connection & studio tools',
      ],
    },
    {
      id: 'vybe_plus_annual',
      name: 'VYBE PREMIUM Annual',
      billingCycle: 'annual',
      priceKes: annualKes,
      priceUsd: Math.max(0.5, Math.round((annualKes / rate) * 100) / 100),
      savingsKes: annualSavings,
      highlight: true,
      audience:
        annualSavings > 0
          ? `Best Value · Save KES ${annualSavings.toLocaleString()} per year`
          : 'Full-year membership access',
      renewalText: `Billed annually at KES ${annualKes.toLocaleString()} (saves KES ${annualSavings.toLocaleString()} vs 12 monthly payments). Auto-renews every 365 days until canceled.`,
      features: [
        annualSavings > 0
          ? `Save KES ${annualSavings.toLocaleString()} compared with 12 monthly payments`
          : 'Full 12 months of uninterrupted VYBE+ access',
        'Ad-free across Feed, Discover, Match, Chat & Communities',
        `+${boosts} additional Discover boosts daily`,
        'Exclusive VYBE+ themes, analytics & creator studio presets',
      ],
    },
  ];
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = buildOfficialVybePlusPlans(
  DEFAULT_PREMIUM_PLAN_CONFIG,
  130
);

export const PREMIUM_PROFILE_THEMES: Array<{
  id: PremiumProfileThemeId;
  name: string;
  desc: string;
  bannerClass: string;
  cardBorderClass: string;
  accentHex: string;
}> = [
  {
    id: 'default',
    name: 'Classic Obsidian',
    desc: 'Standard Vybe Connect dark surface',
    bannerClass: 'bg-zinc-950 border-white/10',
    cardBorderClass: 'border-white/10',
    accentHex: '#FFFFFF',
  },
  {
    id: 'obsidian_noir',
    name: 'Noir Monochrome',
    desc: 'Crisp black-and-white editorial contrast',
    bannerClass: 'bg-gradient-to-br from-black via-zinc-950 to-zinc-900 border-white/25',
    cardBorderClass: 'border-white/30',
    accentHex: '#F4F4F5',
  },
  {
    id: 'royal_amethyst',
    name: 'Royal Amethyst',
    desc: 'Deep black with sophisticated purple aura',
    bannerClass: 'bg-gradient-to-br from-black via-[#130820] to-[#1E0A36] border-purple-500/45',
    cardBorderClass: 'border-purple-500/45',
    accentHex: '#A855F7',
  },
  {
    id: 'platinum_monolith',
    name: 'Platinum Monolith',
    desc: 'Minimalist white/silver frame on matte black',
    bannerClass: 'bg-gradient-to-br from-zinc-950 via-zinc-900 to-black border-zinc-300/35',
    cardBorderClass: 'border-zinc-300/35',
    accentHex: '#E4E4E7',
  },
  {
    id: 'velvet_eclipse',
    name: 'Velvet Eclipse',
    desc: 'Subtle violet-noir gradient studio banner',
    bannerClass: 'bg-gradient-to-r from-[#09090B] via-[#1B0B2E] to-[#09090B] border-purple-400/40',
    cardBorderClass: 'border-purple-400/40',
    accentHex: '#C084FC',
  },
];

export const PREMIUM_COMMUNITY_THEMES: Array<{
  id: NonNullable<CommunityItem['premiumTheme']>;
  label: string;
  cardClass: string;
  badgeText: string;
}> = [
  {
    id: 'default',
    label: 'Standard Card',
    cardClass: 'bg-card border-white/10',
    badgeText: 'Community',
  },
  {
    id: 'monochrome_noir',
    label: 'Noir Editorial',
    cardClass: 'bg-zinc-950 border-white/25',
    badgeText: 'VYBE+ Noir',
  },
  {
    id: 'amethyst_club',
    label: 'Amethyst Lounge',
    cardClass: 'bg-gradient-to-br from-black via-[#140923] to-zinc-950 border-purple-500/40',
    badgeText: 'VYBE+ Amethyst',
  },
  {
    id: 'platinum_studio',
    label: 'Platinum Circle',
    cardClass: 'bg-gradient-to-br from-zinc-900/90 to-black border-zinc-300/30',
    badgeText: 'VYBE+ Platinum',
  },
];
