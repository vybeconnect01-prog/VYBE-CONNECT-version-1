import {
  DEFAULT_ECONOMY_CONFIG,
  calculateGiftCommission,
  roundCurrency2,
  roundCurrency4,
} from '../data/giftCatalogue';
import {
  EconomyConfig,
  GiftTier,
  ReceivedGiftRecord,
} from '../types/vybe';

export interface WeeklyGiftBreakdownItem {
  giftId: string;
  giftName: string;
  category: string;
  rarity: GiftTier['rarity'];
  emoji: string;
  artworkUrl?: string;
  animationLevel?: GiftTier['animationLevel'];
  giftEventsCount: number;
  totalCount: number;
  totalVc: number;
  paidVc: number;
  bonusVc: number;
  estimatedEarningsKes: number;
  estimatedEarningsUsd: number;
  shareOfWeeklyVcPct: number;
  topContext: 'video' | 'live' | 'profile' | 'chat';
}

export interface WeeklyGiftReport {
  windowStartLabel: string;
  windowEndLabel: string;
  generatedAtLabel: string;
  totalGiftEvents: number;
  totalGiftUnits: number;
  uniqueGiftTypes: number;
  totalVcReceived: number;
  paidVcReceived: number;
  bonusVcReceived: number;
  estimatedEarningsKes: number;
  estimatedEarningsUsd: number;
  topGift: WeeklyGiftBreakdownItem | null;
  topContextLabel: string;
  items: WeeklyGiftBreakdownItem[];
}

export function isWithinRollingDays(
  createdAt: string,
  days = 7,
  now: Date = new Date()
): boolean {
  const raw = String(createdAt || '').trim();
  if (!raw) return false;
  const lower = raw.toLowerCase();
  if (lower === 'just now' || lower === 'today') return true;
  if (lower === 'yesterday') return days >= 1;

  const windowMs = days * 86_400_000;
  let parsedMs = Date.parse(raw);

  // Handle Firestore locale timestamps lacking an explicit year (e.g. "Nov 24, 14:30")
  if (Number.isNaN(parsedMs) || !/\d{4}/.test(raw)) {
    const withCurrentYear = Date.parse(`${raw} ${now.getFullYear()}`);
    if (!Number.isNaN(withCurrentYear)) {
      parsedMs =
        withCurrentYear - now.getTime() > 86_400_000
          ? Date.parse(`${raw} ${now.getFullYear() - 1}`)
          : withCurrentYear;
    }
  }

  if (Number.isNaN(parsedMs)) return false;
  const diff = now.getTime() - parsedMs;
  return diff >= -86_400_000 && diff <= windowMs;
}

export function buildWeeklyGiftReport(params: {
  receivedGifts: ReceivedGiftRecord[];
  giftCatalog: GiftTier[];
  config?: EconomyConfig;
  now?: Date;
  days?: number;
}): WeeklyGiftReport {
  const {
    receivedGifts,
    giftCatalog,
    config = DEFAULT_ECONOMY_CONFIG,
    now = new Date(),
    days = 7,
  } = params;

  const catalogById = new Map<string, GiftTier>();
  const catalogByName = new Map<string, GiftTier>();
  for (const g of giftCatalog) {
    catalogById.set(g.id, g);
    catalogByName.set(g.name.toLowerCase(), g);
  }

  const weeklyRecords = receivedGifts.filter((rg) =>
    isWithinRollingDays(rg.createdAt, days, now)
  );

  const grouped = new Map<
    string,
    {
      giftId: string;
      giftName: string;
      category: string;
      rarity: GiftTier['rarity'];
      emoji: string;
      artworkUrl?: string;
      animationLevel?: GiftTier['animationLevel'];
      giftEventsCount: number;
      totalCount: number;
      totalVc: number;
      paidVc: number;
      bonusVc: number;
      estimatedEarningsKes: number;
      contextCounts: Record<'video' | 'live' | 'profile' | 'chat', number>;
    }
  >();

  const globalContextCounts: Record<'video' | 'live' | 'profile' | 'chat', number> = {
    video: 0,
    live: 0,
    profile: 0,
    chat: 0,
  };

  for (const rg of weeklyRecords) {
    const catalogMatch =
      (rg.giftId ? catalogById.get(rg.giftId) : undefined) ||
      catalogByName.get(String(rg.giftName || '').toLowerCase());

    const key = catalogMatch?.id || rg.giftId || rg.giftName.toLowerCase();
    const qty = Math.max(1, Math.round(Number(rg.quantity ?? 1)));
    const vc = Math.max(0, Math.round(Number(rg.costVc ?? 0)));
    const fundingSource = rg.fundingSource === 'bonus' ? 'bonus' : 'purchased';

    const resolvedEarningsKes =
      fundingSource === 'bonus'
        ? 0
        : rg.creatorShareKes > 0
        ? roundCurrency4(rg.creatorShareKes)
        : calculateGiftCommission({
            unitCostVc: vc,
            quantity: 1,
            fundingSource: 'purchased',
            config,
          }).creatorShareKes;

    const existing = grouped.get(key) ?? {
      giftId: catalogMatch?.id || rg.giftId || key,
      giftName: catalogMatch?.name || rg.giftName || 'Virtual Gift',
      category: catalogMatch?.category || 'Love & Romance',
      rarity: catalogMatch?.rarity || 'Starter',
      emoji: catalogMatch?.emoji || rg.emoji || '🎁',
      artworkUrl: catalogMatch?.artworkUrl,
      animationLevel: catalogMatch?.animationLevel,
      giftEventsCount: 0,
      totalCount: 0,
      totalVc: 0,
      paidVc: 0,
      bonusVc: 0,
      estimatedEarningsKes: 0,
      contextCounts: { video: 0, live: 0, profile: 0, chat: 0 },
    };

    existing.giftEventsCount += 1;
    existing.totalCount += qty;
    existing.totalVc += vc;
    if (fundingSource === 'bonus') {
      existing.bonusVc += vc;
    } else {
      existing.paidVc += vc;
    }
    existing.estimatedEarningsKes = roundCurrency4(
      existing.estimatedEarningsKes + resolvedEarningsKes
    );

    const ctx =
      rg.contextType === 'video' || rg.contextType === 'profile' || rg.contextType === 'chat'
        ? rg.contextType
        : 'live';
    existing.contextCounts[ctx] += vc || qty;
    globalContextCounts[ctx] += vc || qty;

    grouped.set(key, existing);
  }

  const totalVcReceived = Array.from(grouped.values()).reduce(
    (sum, item) => sum + item.totalVc,
    0
  );
  const paidVcReceived = Array.from(grouped.values()).reduce(
    (sum, item) => sum + item.paidVc,
    0
  );
  const bonusVcReceived = Array.from(grouped.values()).reduce(
    (sum, item) => sum + item.bonusVc,
    0
  );
  const totalGiftEvents = Array.from(grouped.values()).reduce(
    (sum, item) => sum + item.giftEventsCount,
    0
  );
  const totalGiftUnits = Array.from(grouped.values()).reduce(
    (sum, item) => sum + item.totalCount,
    0
  );
  const estimatedEarningsKes = roundCurrency4(
    Array.from(grouped.values()).reduce(
      (sum, item) => sum + item.estimatedEarningsKes,
      0
    )
  );
  const estimatedEarningsUsd = roundCurrency2(
    estimatedEarningsKes / Math.max(1, config.kesPerUsd)
  );

  const items: WeeklyGiftBreakdownItem[] = Array.from(grouped.values())
    .map((entry) => {
      const topContext = (
        Object.entries(entry.contextCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
        'live'
      ) as 'video' | 'live' | 'profile' | 'chat';
      return {
        giftId: entry.giftId,
        giftName: entry.giftName,
        category: entry.category,
        rarity: entry.rarity,
        emoji: entry.emoji,
        artworkUrl: entry.artworkUrl,
        animationLevel: entry.animationLevel,
        giftEventsCount: entry.giftEventsCount,
        totalCount: entry.totalCount,
        totalVc: entry.totalVc,
        paidVc: entry.paidVc,
        bonusVc: entry.bonusVc,
        estimatedEarningsKes: entry.estimatedEarningsKes,
        estimatedEarningsUsd: roundCurrency2(
          entry.estimatedEarningsKes / Math.max(1, config.kesPerUsd)
        ),
        shareOfWeeklyVcPct:
          totalVcReceived > 0
            ? Math.round((entry.totalVc / totalVcReceived) * 1000) / 10
            : 0,
        topContext,
      };
    })
    .sort((a, b) => b.totalVc - a.totalVc || b.totalCount - a.totalCount);

  const topCtxKey = Object.entries(globalContextCounts).sort(
    (a, b) => b[1] - a[1]
  )[0];
  const topContextLabel =
    !topCtxKey || topCtxKey[1] === 0
      ? 'No active channel yet'
      : topCtxKey[0] === 'live'
      ? 'Live Streams'
      : topCtxKey[0] === 'video'
      ? 'Video Feed'
      : topCtxKey[0] === 'chat'
      ? 'Direct Messages'
      : 'Creator Profile';

  const startDate = new Date(now.getTime() - (days - 1) * 86_400_000);

  return {
    windowStartLabel: startDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    }),
    windowEndLabel: now.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    }),
    generatedAtLabel: now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    totalGiftEvents,
    totalGiftUnits,
    uniqueGiftTypes: items.length,
    totalVcReceived,
    paidVcReceived,
    bonusVcReceived,
    estimatedEarningsKes,
    estimatedEarningsUsd,
    topGift: items[0] ?? null,
    topContextLabel,
    items,
  };
}
