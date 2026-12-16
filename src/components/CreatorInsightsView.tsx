import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  BarChart3,
  Clock,
  Coins,
  Crown,
  Download,
  Eye,
  Gift,
  Heart,
  Lock,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  TrendingUp,
  Users,
  Video,
} from 'lucide-react';
import {
  DEFAULT_ECONOMY_CONFIG,
  INITIAL_GIFT_CATALOGUE,
  formatKesAmount,
} from '../data/giftCatalogue';
import {
  CreatorAnalyticsPayload,
  EconomyConfig,
  GiftTier,
  ReceivedGiftRecord,
  UserProfile,
  UserSubscriptionState,
  VybePost,
} from '../types/vybe';
import { buildWeeklyGiftReport } from '../utils/weeklyGiftReport';
import { GiftArtwork } from './GiftArtwork';

interface CreatorInsightsViewProps {
  embedded?: boolean;
  user: UserProfile;
  posts: VybePost[];
  receivedGifts?: ReceivedGiftRecord[];
  giftCatalog?: GiftTier[];
  economyConfig?: EconomyConfig;
  premiumState?: UserSubscriptionState | null;
  getAuthToken?: () => Promise<string | null>;
  onOpenPremium?: () => void;
  onOpenCreate: () => void;
  onJumpToPost: (postId: string) => void;
}

interface DailyMetricPoint {
  dateIso: string;
  label: string;
  likes: number;
  shares: number;
  watchTimeMins: number;
}

interface VideoAnalyticsSummary {
  post: VybePost;
  shortTitle: string;
  publishedLabel: string;
  totalLikes: number;
  totalShares: number;
  totalWatchMins: number;
  dailySeries: DailyMetricPoint[];
}

type MetricFocus = 'all' | 'likes' | 'shares' | 'watchTime';
type ChartKind = 'area' | 'bar';

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function getLast30DaysCalendar(): { dateIso: string; label: string }[] {
  const days: { dateIso: string; label: string }[] = [];
  const now = new Date();
  for (let offset = 29; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    days.push({
      dateIso: `${yyyy}-${mm}-${dd}`,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    });
  }
  return days;
}

function distributeIntegerOverWeights(total: number, weights: number[]): number[] {
  if (total <= 0 || weights.length === 0) {
    return weights.map(() => 0);
  }
  const sumWeights = weights.reduce((acc, w) => acc + w, 0);
  if (sumWeights <= 0) {
    return weights.map((_, i) => (i === weights.length - 1 ? total : 0));
  }
  const raw = weights.map((w) => (total * w) / sumWeights);
  const floored = raw.map((v) => Math.floor(v));
  let remainder = total - floored.reduce((acc, v) => acc + v, 0);
  const indexed = raw
    .map((v, idx) => ({ idx, frac: v - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < indexed.length && remainder > 0; i += 1) {
    floored[indexed[i].idx] += 1;
    remainder -= 1;
  }
  return floored;
}

function formatWatchDuration(totalMins: number): string {
  if (totalMins < 60) return `${Math.round(totalMins).toLocaleString()} mins`;
  const hrs = totalMins / 60;
  return `${hrs.toFixed(hrs >= 100 ? 0 : 1)} hrs`;
}

function build30DayVideoSeries(
  post: VybePost,
  calendar: { dateIso: string; label: string }[]
): { series: DailyMetricPoint[]; publishedLabel: string } {
  const seed = hashString(post.id);
  const now = new Date();
  let activeDaysCount = 30;
  let publishedLabel = '30+ days ago';

  if (post.publishedAt) {
    const parsed = new Date(post.publishedAt);
    if (!Number.isNaN(parsed.getTime())) {
      const diffDays = Math.max(
        0,
        Math.floor(
          (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
            new Date(
              parsed.getFullYear(),
              parsed.getMonth(),
              parsed.getDate()
            ).getTime()) /
            86400000
        )
      );
      activeDaysCount = Math.min(30, diffDays + 1);
      publishedLabel =
        diffDays === 0
          ? 'Today'
          : diffDays === 1
          ? 'Yesterday'
          : `${diffDays}d ago`;
    }
  } else {
    const simulatedAgeDays = 14 + (seed % 16);
    activeDaysCount = Math.min(30, simulatedAgeDays);
    publishedLabel = `${simulatedAgeDays}d ago`;
  }

  const startIdx = Math.max(0, 30 - activeDaysCount);
  const phase = (seed % 360) * (Math.PI / 180);
  const weights: number[] = [];

  for (let i = 0; i < 30; i += 1) {
    if (i < startIdx) {
      weights.push(0);
    } else {
      const ageFromLaunch = i - startIdx;
      const launchBoost = Math.exp(-ageFromLaunch / 5.5) * 1.45;
      const organicWave =
        0.75 +
        0.35 * Math.sin(ageFromLaunch * 0.55 + phase) +
        0.18 * Math.cos(ageFromLaunch * 1.1 + phase * 0.5);
      const recencyMomentum = i >= 26 ? 0.25 : 0;
      weights.push(Math.max(0.15, launchBoost + organicWave + recencyMomentum));
    }
  }

  const dailyLikes = distributeIntegerOverWeights(Math.max(0, post.likes), weights);
  const shareWeights = weights.map((w, idx) =>
    w === 0 ? 0 : w * (0.9 + 0.2 * Math.sin(idx * 0.8 + phase))
  );
  const dailyShares = distributeIntegerOverWeights(
    Math.max(0, post.shares),
    shareWeights
  );

  // Average watch time multiplier grounded in post engagement & retention score
  const retentionRatio = Math.max(0.45, Math.min(1.0, (post.watchTimeScore || 85) / 100));
  const avgWatchMinsPerInteraction = 0.24 * retentionRatio + 0.14;
  const liveBonusMins = Math.round(post.watchTimeMinutes ?? 0);

  const series: DailyMetricPoint[] = calendar.map((day, idx) => {
    if (idx < startIdx) {
      return {
        dateIso: day.dateIso,
        label: day.label,
        likes: 0,
        shares: 0,
        watchTimeMins: 0,
      };
    }
    const baseWatch =
      dailyLikes[idx] * avgWatchMinsPerInteraction +
      dailyShares[idx] * (avgWatchMinsPerInteraction * 1.8) +
      Math.round(weights[idx] * 6 * retentionRatio);
    const isToday = idx === 29;
    return {
      dateIso: day.dateIso,
      label: day.label,
      likes: dailyLikes[idx],
      shares: dailyShares[idx],
      watchTimeMins: Math.max(
        dailyLikes[idx] > 0 || dailyShares[idx] > 0 || isToday ? 1 : 0,
        Math.round(baseWatch) + (isToday ? liveBonusMins : 0)
      ),
    };
  });

  return { series, publishedLabel };
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number | string;
    color?: string;
    dataKey?: string;
  }>;
  label?: string;
}

function InsightsChartTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="bg-[#0F111A] border border-white/15 rounded-xl px-3.5 py-2.5 shadow-2xl text-xs min-w-[170px]">
      <div className="font-display font-bold text-white mb-2 pb-1.5 border-b border-white/10">
        {label}
      </div>
      <div className="space-y-1.5">
        {payload.map((entry) => {
          const val = Number(entry.value ?? 0);
          const isWatch =
            entry.dataKey === 'watchTimeMins' ||
            String(entry.name || '').toLowerCase().includes('watch');
          return (
            <div
              key={String(entry.dataKey || entry.name)}
              className="flex items-center justify-between gap-4"
            >
              <span className="flex items-center gap-2 text-zinc-300">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: entry.color || '#A020F0' }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-mono tabular-nums font-bold text-white">
                {isWatch ? `${val.toLocaleString()} min` : val.toLocaleString()}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CreatorInsightsView({
  embedded = false,
  user,
  posts,
  receivedGifts = [],
  giftCatalog = INITIAL_GIFT_CATALOGUE,
  economyConfig = DEFAULT_ECONOMY_CONFIG,
  premiumState = null,
  getAuthToken,
  onOpenPremium,
  onOpenCreate,
  onJumpToPost,
}: CreatorInsightsViewProps) {
  const [selectedVideoId, setSelectedVideoId] = useState<string>('all');
  const [metricFocus, setMetricFocus] = useState<MetricFocus>('all');
  const [chartKind, setChartKind] = useState<ChartKind>('area');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [previewSampleMode, setPreviewSampleMode] = useState(false);
  const [serverReceivedGifts, setServerReceivedGifts] = useState<ReceivedGiftRecord[]>([]);
  const [generatingGiftReport, setGeneratingGiftReport] = useState(false);
  const [reportGeneratedNonce, setReportGeneratedNonce] = useState<number>(0);
  const [previewWeeklySample, setPreviewWeeklySample] = useState(false);
  const [analyticsRange, setAnalyticsRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [serverAnalytics, setServerAnalytics] = useState<CreatorAnalyticsPayload | null>(null);
  const [loadingServerAnalytics, setLoadingServerAnalytics] = useState(false);

  const isCreatorAnalyticsEntitled = Boolean(premiumState?.entitlements?.creatorAnalytics);

  const loadCreatorAnalytics = useCallback(async () => {
    if (!getAuthToken) return;
    setLoadingServerAnalytics(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(`/api/creator/analytics?range=${analyticsRange}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { analytics?: CreatorAnalyticsPayload };
      if (data.analytics) {
        setServerAnalytics(data.analytics);
      }
    } catch {
      // keep fallback offline
    } finally {
      setLoadingServerAnalytics(false);
    }
  }, [analyticsRange, getAuthToken]);

  useEffect(() => {
    void loadCreatorAnalytics();
  }, [loadCreatorAnalytics, isCreatorAnalyticsEntitled]);

  const syncServerReceivedGifts = useCallback(async () => {
    if (!getAuthToken) return;
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch('/api/economy/wallet', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        giftTransactions?: Array<{
          id: string;
          senderHandle: string;
          recipientUid: string;
          recipientHandle: string;
          giftId: string;
          giftName: string;
          emoji?: string;
          quantity?: number;
          costVc: number;
          grossKes: number;
          creatorShareKes: number;
          platformShareKes: number;
          fundingSource?: 'purchased' | 'bonus';
          contextType?: 'video' | 'live' | 'profile';
          status?: string;
          createdAt: string;
        }>;
      };
      const normalizedHandle = user.handle.toLowerCase();
      const inbound = (data.giftTransactions || [])
        .filter(
          (g) =>
            g.status !== 'reversed' &&
            (g.recipientUid === user.uid ||
              g.recipientHandle.toLowerCase() === normalizedHandle)
        )
        .map<ReceivedGiftRecord>((g) => ({
          id: g.id,
          senderHandle: g.senderHandle,
          recipientHandle: g.recipientHandle,
          giftId: g.giftId,
          giftName: g.giftName,
          emoji: g.emoji || '🎁',
          quantity: g.quantity ?? 1,
          costVc: g.costVc,
          grossKes: g.grossKes,
          creatorShareKes: g.creatorShareKes,
          platformShareKes: g.platformShareKes,
          fundingSource: g.fundingSource === 'bonus' ? 'bonus' : 'purchased',
          contextType:
            g.contextType === 'video' || g.contextType === 'profile'
              ? g.contextType
              : 'live',
          createdAt: g.createdAt,
        }));
      setServerReceivedGifts(inbound);
    } catch {
      // Offline / optional server sync fallback
    }
  }, [getAuthToken, user.handle, user.uid]);

  useEffect(() => {
    void syncServerReceivedGifts();
  }, [syncServerReceivedGifts]);

  const mergedReceivedGifts = useMemo(() => {
    const byId = new Map<string, ReceivedGiftRecord>();
    for (const item of receivedGifts) {
      byId.set(item.id, item);
    }
    for (const srv of serverReceivedGifts) {
      byId.set(srv.id, srv);
    }
    return Array.from(byId.values());
  }, [receivedGifts, serverReceivedGifts]);

  const sampleBenchmarkGifts = useMemo<ReceivedGiftRecord[]>(() => {
    if (!previewWeeklySample || mergedReceivedGifts.length > 0) return [];
    const now = Date.now();
    return [
      {
        id: 'sample_watch_1',
        senderHandle: '@amani_vibes',
        recipientHandle: user.handle,
        giftId: 'lux_emerald_watch',
        giftName: 'Emerald Chronograph',
        emoji: '⌚',
        quantity: 2,
        costVc: 12000,
        grossKes: 15600,
        creatorShareKes: 10920,
        platformShareKes: 4680,
        fundingSource: 'purchased',
        contextType: 'live',
        createdAt: new Date(now - 1 * 86_400_000).toISOString(),
      },
      {
        id: 'sample_champagne_2',
        senderHandle: '@zuri_beats',
        recipientHandle: user.handle,
        giftId: 'cel_champagne_toast',
        giftName: 'Champagne Toast',
        emoji: '🍾',
        quantity: 3,
        costVc: 6000,
        grossKes: 7800,
        creatorShareKes: 5460,
        platformShareKes: 2340,
        fundingSource: 'purchased',
        contextType: 'video',
        createdAt: new Date(now - 2 * 86_400_000).toISOString(),
      },
      {
        id: 'sample_lion_3',
        senderHandle: '@kairo_nbo',
        recipientHandle: user.handle,
        giftId: 'ani_savanna_lion',
        giftName: 'Savanna Crown Lion',
        emoji: '🦁',
        quantity: 1,
        costVc: 26000,
        grossKes: 33800,
        creatorShareKes: 23660,
        platformShareKes: 10140,
        fundingSource: 'purchased',
        contextType: 'live',
        createdAt: new Date(now - 3 * 86_400_000).toISOString(),
      },
      {
        id: 'sample_rose_4',
        senderHandle: '@mombasa_wave',
        recipientHandle: user.handle,
        giftId: 'lov_velvet_rose',
        giftName: 'Velvet Rose',
        emoji: '🌹',
        quantity: 10,
        costVc: 1000,
        grossKes: 1300,
        creatorShareKes: 910,
        platformShareKes: 390,
        fundingSource: 'purchased',
        contextType: 'chat',
        createdAt: new Date(now - 4 * 86_400_000).toISOString(),
      },
    ];
  }, [mergedReceivedGifts.length, previewWeeklySample, user.handle]);

  const activeWeeklyGiftSource =
    mergedReceivedGifts.length > 0 ? mergedReceivedGifts : sampleBenchmarkGifts;

  const weeklyGiftReport = useMemo(
    () =>
      buildWeeklyGiftReport({
        receivedGifts: activeWeeklyGiftSource,
        giftCatalog,
        config: economyConfig,
      }),
    // reportGeneratedNonce refreshes generatedAt timestamp when creator clicks Generate Weekly Report
    [activeWeeklyGiftSource, economyConfig, giftCatalog, reportGeneratedNonce]
  );

  const handleGenerateWeeklyGiftReport = async () => {
    setGeneratingGiftReport(true);
    await syncServerReceivedGifts();
    setReportGeneratedNonce((n) => n + 1);
    setGeneratingGiftReport(false);
  };

  const handleExportWeeklyGiftsCsv = () => {
    const headers = [
      'Rank',
      'Gift ID',
      'Virtual Gift',
      'Category',
      'Rarity',
      'Events Count',
      'Total Units Received',
      'Total VC Received',
      'Paid VC',
      'Bonus VC',
      'Estimated Creator Earnings (USD)',
      'Share of Weekly VC (%)',
      'Top Channel',
    ];
    const rows = weeklyGiftReport.items.map((item, idx) => [
      String(idx + 1),
      item.giftId,
      item.giftName,
      item.category,
      item.rarity,
      String(item.giftEventsCount),
      String(item.totalCount),
      String(item.totalVc),
      String(item.paidVc),
      String(item.bonusVc),
      String(item.estimatedEarningsUsd),
      `${item.shareOfWeeklyVcPct}%`,
      item.topContext,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vybe_weekly_top_gifts_report_${user.handle.replace(/[^a-zA-Z0-9_]/g, '') || 'creator'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const userPublishedPosts = useMemo(
    () =>
      posts.filter(
        (p) => (p.isMine || p.authorUid === user.uid) && p.status !== 'removed'
      ),
    [posts, user.uid]
  );

  const showingSampleBenchmark =
    userPublishedPosts.length === 0 && previewSampleMode;

  const sourcePosts = useMemo(() => {
    if (userPublishedPosts.length > 0) return userPublishedPosts;
    if (previewSampleMode) {
      return posts.filter((p) => p.status === 'published');
    }
    return [];
  }, [posts, previewSampleMode, userPublishedPosts]);

  const calendar = useMemo(() => getLast30DaysCalendar(), []);

  const videoSummaries: VideoAnalyticsSummary[] = useMemo(() => {
    return sourcePosts.map((post) => {
      const { series, publishedLabel } = build30DayVideoSeries(post, calendar);
      const totalWatchMins = series.reduce((sum, pt) => sum + pt.watchTimeMins, 0);
      const rawTitle = post.caption.trim() || post.visualTag || 'Untitled Video';
      const shortTitle =
        rawTitle.length > 26 ? `${rawTitle.slice(0, 24)}…` : rawTitle;
      return {
        post,
        shortTitle,
        publishedLabel,
        totalLikes: post.likes,
        totalShares: post.shares,
        totalWatchMins,
        dailySeries: series,
      };
    });
  }, [sourcePosts, calendar]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(videoSummaries.map((v) => v.post.category)));
    return ['All', ...unique];
  }, [videoSummaries]);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return videoSummaries.filter((v) => {
      const catOk = categoryFilter === 'All' || v.post.category === categoryFilter;
      const qOk =
        !q ||
        v.post.caption.toLowerCase().includes(q) ||
        v.post.category.toLowerCase().includes(q) ||
        v.post.sound.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [categoryFilter, searchQuery, videoSummaries]);

  const activeSelection = useMemo(() => {
    if (selectedVideoId === 'all') return null;
    return (
      filteredSummaries.find((v) => v.post.id === selectedVideoId) ??
      videoSummaries.find((v) => v.post.id === selectedVideoId) ??
      null
    );
  }, [filteredSummaries, selectedVideoId, videoSummaries]);

  const activeTimeSeries: DailyMetricPoint[] = useMemo(() => {
    if (activeSelection) return activeSelection.dailySeries;
    return calendar.map((day, idx) => {
      let likes = 0;
      let shares = 0;
      let watchTimeMins = 0;
      for (const summary of filteredSummaries) {
        const pt = summary.dailySeries[idx];
        if (pt) {
          likes += pt.likes;
          shares += pt.shares;
          watchTimeMins += pt.watchTimeMins;
        }
      }
      return {
        dateIso: day.dateIso,
        label: day.label,
        likes,
        shares,
        watchTimeMins,
      };
    });
  }, [activeSelection, calendar, filteredSummaries]);

  const kpiTotals = useMemo(() => {
    const totalLikes = activeTimeSeries.reduce((s, d) => s + d.likes, 0);
    const totalShares = activeTimeSeries.reduce((s, d) => s + d.shares, 0);
    const totalWatchMins = activeTimeSeries.reduce(
      (s, d) => s + d.watchTimeMins,
      0
    );

    const last7Likes = activeTimeSeries
      .slice(23)
      .reduce((s, d) => s + d.likes, 0);
    const prev7Likes = activeTimeSeries
      .slice(16, 23)
      .reduce((s, d) => s + d.likes, 0);
    const likesDeltaPct =
      prev7Likes > 0
        ? Math.round(((last7Likes - prev7Likes) / prev7Likes) * 100)
        : last7Likes > 0
        ? 100
        : 0;

    const avgRetention = activeSelection
      ? activeSelection.post.watchTimeScore
      : filteredSummaries.length > 0
      ? Math.round(
          filteredSummaries.reduce((s, v) => s + v.post.watchTimeScore, 0) /
            filteredSummaries.length
        )
      : 0;

    return {
      totalLikes,
      totalShares,
      totalWatchMins,
      likesDeltaPct,
      avgRetention,
      shareRatioPct:
        totalLikes > 0 ? ((totalShares / totalLikes) * 100).toFixed(1) : '0.0',
    };
  }, [activeSelection, activeTimeSeries, filteredSummaries]);

  const comparisonChartData = useMemo(
    () =>
      filteredSummaries.map((v) => ({
        id: v.post.id,
        name: v.shortTitle,
        likes: v.totalLikes,
        shares: v.totalShares,
        watchTimeMins: v.totalWatchMins,
      })),
    [filteredSummaries]
  );

  const handleExportCsv = () => {
    const scopeName = activeSelection
      ? activeSelection.post.id
      : 'all_published_videos';
    const headers = [
      'Date',
      'Video Scope',
      'Likes',
      'Shares',
      'Watch Time (Minutes)',
    ];
    const rows = activeTimeSeries.map((pt) => [
      pt.dateIso,
      activeSelection ? activeSelection.shortTitle : 'All My Published Videos',
      String(pt.likes),
      String(pt.shares),
      String(pt.watchTimeMins),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vybe_creator_insights_30d_${scopeName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const showDualAxis = metricFocus === 'all';

  const content = (
    <div className={embedded ? 'space-y-6' : 'max-w-6xl mx-auto space-y-6'}>
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          {!embedded ? (
            <h1 className="font-display font-extrabold text-xl lg:text-2xl text-white flex items-center gap-2.5">
              <BarChart3 className="w-5 h-5 text-vybeCyan shrink-0" />
              <span>Analytics &amp; Insights</span>
            </h1>
          ) : (
            <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-vybeCyan shrink-0" />
              <span>Performance &amp; Gift Insights</span>
            </h2>
          )}
          <p className="text-xs text-zinc-400 mt-1">
            Last 30 days · Likes, shares &amp; watch time per published video ·{' '}
            {user.handle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {sourcePosts.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-card border border-white/10 hover:border-white/25 text-xs font-semibold text-zinc-200 hover:text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap transition"
            >
              <Download className="w-3.5 h-3.5 text-vybeCyan" />
              <span>Download 30d CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenCreate}
            className="min-h-[40px] px-4 py-2 rounded-xl vybe-gradient-bg text-white font-display font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap hover:brightness-110 transition"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Publish Video</span>
          </button>
        </div>
      </div>

      {/* VYBE+ Real Server Creator Analytics & Profile Visitors */}
      {!isCreatorAnalyticsEntitled || serverAnalytics?.entitled === false ? (
        <div className="rounded-2xl border border-[#A020F0]/40 bg-[#121218] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#A020F0]/15 border border-[#A020F0]/40 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5 text-[#C084FC]" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display font-extrabold text-base text-white">
                    VYBE+ Creator Analytics
                  </h2>
                  <span className="px-2 py-0.5 rounded-md bg-black border border-[#A020F0]/50 text-[10px] font-bold text-[#D8B4FE]">
                    VYBE+ Benefit
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-1 max-w-xl leading-relaxed">
                  Unlock real-time Daily, Weekly &amp; Monthly post views, engagement rates, follower growth, top performing posts, gift conversion revenue, and verified profile visitors.
                </p>
              </div>
            </div>
            {onOpenPremium && (
              <button
                type="button"
                onClick={onOpenPremium}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#A020F0] hover:bg-[#8E1BD8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Crown className="w-4 h-4" />
                <span>Unlock VYBE+ Analytics</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="bg-black/60 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-zinc-400">Your Published Posts</div>
              <div className="font-mono tabular-nums font-extrabold text-lg text-white mt-1">
                {userPublishedPosts.length}
              </div>
            </div>
            <div className="bg-black/60 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-zinc-400">Likes Summary</div>
              <div className="font-mono tabular-nums font-extrabold text-lg text-white mt-1">
                {userPublishedPosts.reduce((s, p) => s + (p.likes || 0), 0).toLocaleString()}
              </div>
            </div>
            <div className="bg-black/60 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-zinc-400">Detailed Trends &amp; Visitors</div>
              <div className="font-mono tabular-nums font-extrabold text-sm text-[#D8B4FE] mt-1.5">
                Locked · VYBE+
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#A020F0]/40 bg-[#121218] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display font-extrabold text-base lg:text-lg text-white flex items-center gap-2">
                  <Crown className="w-4 h-4 text-[#C084FC]" />
                  <span>VYBE+ Real Creator Analytics</span>
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-[#A020F0]/20 border border-[#A020F0]/45 text-[10px] font-bold text-[#D8B4FE]">
                  Active
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Authoritative server metrics from posts, gifts, live arcade games, and profile visits
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-black border border-white/10">
              {(['daily', 'weekly', 'monthly'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setAnalyticsRange(r)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold capitalize cursor-pointer transition ${
                    analyticsRange === r
                      ? 'bg-[#A020F0] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {loadingServerAnalytics && !serverAnalytics ? (
            <div className="py-6 text-center text-xs text-zinc-400">
              Loading creator analytics...
            </div>
          ) : serverAnalytics ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
                <div className="bg-black/60 border border-white/10 rounded-xl p-3">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Views</span>
                    <Eye className="w-3.5 h-3.5 text-[#C084FC]" />
                  </div>
                  <div className="font-mono tabular-nums font-extrabold text-lg text-white mt-1">
                    {serverAnalytics.summary.totalViews.toLocaleString()}
                  </div>
                  <div className="text-[10px] font-mono text-[#D8B4FE]">
                    {serverAnalytics.summary.viewsDeltaPct >= 0 ? '+' : ''}
                    {serverAnalytics.summary.viewsDeltaPct}% period
                  </div>
                </div>

                <div className="bg-black/60 border border-white/10 rounded-xl p-3">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Engagement Rate</span>
                    <TrendingUp className="w-3.5 h-3.5 text-[#C084FC]" />
                  </div>
                  <div className="font-mono tabular-nums font-extrabold text-lg text-white mt-1">
                    {serverAnalytics.summary.engagementRatePct}%
                  </div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    {serverAnalytics.summary.engagementDeltaPct >= 0 ? '+' : ''}
                    {serverAnalytics.summary.engagementDeltaPct}% vs prior
                  </div>
                </div>

                <div className="bg-black/60 border border-white/10 rounded-xl p-3">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Interactions</span>
                    <MessageSquare className="w-3.5 h-3.5 text-white" />
                  </div>
                  <div className="font-mono tabular-nums font-extrabold text-lg text-white mt-1">
                    {(
                      serverAnalytics.summary.totalLikes +
                      serverAnalytics.summary.totalComments +
                      serverAnalytics.summary.totalShares
                    ).toLocaleString()}
                  </div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    {serverAnalytics.summary.totalLikes} likes · {serverAnalytics.summary.totalShares} shares
                  </div>
                </div>

                <div className="bg-black/60 border border-white/10 rounded-xl p-3">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Followers</span>
                    <Users className="w-3.5 h-3.5 text-[#C084FC]" />
                  </div>
                  <div className="font-mono tabular-nums font-extrabold text-lg text-white mt-1">
                    {serverAnalytics.summary.followersCount.toLocaleString()}
                  </div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    {serverAnalytics.summary.followingCount.toLocaleString()} following
                  </div>
                </div>

                <div className="bg-black/60 border border-white/10 rounded-xl p-3">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Gift Revenue</span>
                    <Coins className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <div className="font-mono tabular-nums font-extrabold text-lg text-emerald-400 mt-1">
                    {formatKesAmount(serverAnalytics.summary.totalGiftEarningsKes)}
                  </div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    {serverAnalytics.summary.totalGiftsReceived} gifts
                  </div>
                </div>

                <div className="bg-black/60 border border-white/10 rounded-xl p-3">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Profile Views</span>
                    <Sparkles className="w-3.5 h-3.5 text-[#C084FC]" />
                  </div>
                  <div className="font-mono tabular-nums font-extrabold text-lg text-white mt-1">
                    {serverAnalytics.summary.profileVisitorsCount.toLocaleString()}
                  </div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    {serverAnalytics.summary.liveGamesHosted} live games
                  </div>
                </div>
              </div>

              {serverAnalytics.series.length > 0 && (
                <div className="h-52 w-full bg-black/50 border border-white/8 rounded-xl p-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={serverAnalytics.series}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                      <XAxis dataKey="label" stroke="#9CA3AF" fontSize={11} />
                      <YAxis stroke="#9CA3AF" fontSize={11} />
                      <Tooltip content={<InsightsChartTooltip />} />
                      <Area
                        type="monotone"
                        dataKey="views"
                        name="Views"
                        stroke="#A020F0"
                        fill="#A020F0"
                        fillOpacity={0.22}
                      />
                      <Area
                        type="monotone"
                        dataKey="likes"
                        name="Likes"
                        stroke="#FFFFFF"
                        fill="#FFFFFF"
                        fillOpacity={0.08}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-black/50 border border-white/10 rounded-xl p-4 space-y-2.5">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
                    Top Posts ({serverAnalytics.topPosts.length})
                  </div>
                  {serverAnalytics.topPosts.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      Publish posts to populate top post rankings.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {serverAnalytics.topPosts.slice(0, 5).map((tp) => (
                        <button
                          key={tp.id}
                          type="button"
                          onClick={() => onJumpToPost(tp.id)}
                          className="w-full text-left p-2.5 rounded-lg bg-[#121218] border border-white/8 hover:border-[#A020F0]/50 flex items-center justify-between gap-2 cursor-pointer transition"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {tp.caption}
                            </div>
                            <div className="text-[10px] text-zinc-400">
                              {tp.category} · {tp.views} views · {tp.likes} likes
                            </div>
                          </div>
                          <span className="font-mono text-[11px] font-bold text-[#D8B4FE] shrink-0">
                            {tp.engagementScore.toLocaleString()} pts
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-black/50 border border-white/10 rounded-xl p-4 space-y-2.5">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
                    Recent Profile Visitors ({serverAnalytics.recentProfileVisitors.length})
                  </div>
                  {serverAnalytics.recentProfileVisitors.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      Profile visits from members will appear here in real time.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto no-scrollbar">
                      {serverAnalytics.recentProfileVisitors.slice(0, 8).map((v) => (
                        <div
                          key={`${v.handle}-${v.viewedAt}`}
                          className="p-2.5 rounded-lg bg-[#121218] border border-white/8 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {v.name}
                            </div>
                            <div className="text-[11px] text-[#D8B4FE] truncate">
                              {v.handle}
                            </div>
                          </div>
                          <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                            {new Date(v.viewedAt).toLocaleDateString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

        {/* Weekly Top-Performing Virtual Gifts Summary Section */}
        <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display font-extrabold text-base lg:text-lg text-white flex items-center gap-2">
                  <Gift className="w-4 h-4 text-vybeCyan shrink-0" />
                  <span>Weekly Top-Performing Virtual Gifts Report</span>
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-vybeCyan/15 border border-vybeCyan/30 text-[10px] font-bold text-vybeCyan font-mono">
                  {weeklyGiftReport.windowStartLabel} – {weeklyGiftReport.windowEndLabel} (7d)
                </span>
                {previewWeeklySample && mergedReceivedGifts.length === 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-vybeCyan/15 border border-vybeCyan/30 text-[10px] font-bold text-vybeCyan">
                    Sample Benchmark Preview
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400 mt-1">
                Rolling 7-day gift counts, total VC received, and estimated creator earnings at{' '}
                {economyConfig.creatorSharePercent}% creator share · Generated at{' '}
                {weeklyGiftReport.generatedAtLabel}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleGenerateWeeklyGiftReport()}
                disabled={generatingGiftReport}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-surface border border-white/15 hover:border-vybeCyan/60 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-vybeCyan ${
                    generatingGiftReport ? 'animate-spin' : ''
                  }`}
                />
                <span>
                  {generatingGiftReport ? 'Generating...' : 'Generate Weekly Report'}
                </span>
              </button>
              {weeklyGiftReport.items.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportWeeklyGiftsCsv}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-surface border border-white/10 hover:border-white/25 text-xs font-semibold text-zinc-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Download className="w-3.5 h-3.5 text-vybeCyan" />
                  <span>Export 7d Gift CSV</span>
                </button>
              )}
            </div>
          </div>

          {weeklyGiftReport.items.length === 0 ? (
            <div className="bg-surface border border-white/8 rounded-xl p-6 text-center space-y-3">
              <div className="w-10 h-10 rounded-xl bg-card border border-white/10 flex items-center justify-center mx-auto text-vybeCyan">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="max-w-md mx-auto space-y-1">
                <div className="text-sm font-bold text-white">
                  No virtual gifts received in the last 7 days
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Host live streams or publish clips on VYBE CONNECT to generate weekly gift performance counts, VC volume, and {economyConfig.creatorSharePercent}% creator earnings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewWeeklySample(true)}
                className="min-h-[36px] px-4 py-1.5 rounded-xl bg-card border border-white/15 hover:border-vybeCyan/50 text-xs font-semibold text-zinc-200 hover:text-white cursor-pointer transition"
              >
                Preview Sample Weekly Report
              </button>
            </div>
          ) : (
            <>
              {previewWeeklySample && mergedReceivedGifts.length === 0 && (
                <div className="bg-surface border border-amber-400/25 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-amber-200">
                    Showing illustrative sample gift data while your 7-day gift ledger has 0 entries.
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewWeeklySample(false)}
                    className="font-bold text-vybeCyan hover:underline cursor-pointer"
                  >
                    Hide Sample
                  </button>
                </div>
              )}

              {/* 4-Card Weekly Gift KPI Summary */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-surface border border-white/8 rounded-xl p-3.5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Gifts Received (7d)</span>
                    <Gift className="w-3.5 h-3.5 text-vybeCyan" />
                  </div>
                  <div className="font-display font-extrabold text-lg lg:text-xl text-white font-mono tabular-nums mt-1">
                    {weeklyGiftReport.totalGiftUnits.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 font-mono tabular-nums">
                    {weeklyGiftReport.uniqueGiftTypes} unique gift{weeklyGiftReport.uniqueGiftTypes === 1 ? '' : 's'} · {weeklyGiftReport.totalGiftEvents} tx
                  </div>
                </div>

                <div className="bg-surface border border-white/8 rounded-xl p-3.5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Total VC Received (7d)</span>
                    <Coins className="w-3.5 h-3.5 text-vybeCyan" />
                  </div>
                  <div className="font-display font-extrabold text-lg lg:text-xl text-vybeCyan font-mono tabular-nums mt-1">
                    {weeklyGiftReport.totalVcReceived.toLocaleString()} VC
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 font-mono tabular-nums">
                    {weeklyGiftReport.paidVcReceived.toLocaleString()} paid ·{' '}
                    {weeklyGiftReport.bonusVcReceived.toLocaleString()} bonus
                  </div>
                </div>

                <div className="bg-surface border border-white/8 rounded-xl p-3.5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Est. Earnings (7d)</span>
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <div className="font-display font-extrabold text-lg lg:text-xl text-emerald-400 font-mono tabular-nums mt-1">
                    {formatKesAmount(weeklyGiftReport.estimatedEarningsKes)}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 font-mono tabular-nums">
                    ~${weeklyGiftReport.estimatedEarningsUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD ({economyConfig.creatorSharePercent}% paid)
                  </div>
                </div>

                <div className="bg-surface border border-white/8 rounded-xl p-3.5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>#1 Top Gift (7d)</span>
                    <Award className="w-3.5 h-3.5 text-amber-300" />
                  </div>
                  <div className="font-display font-extrabold text-base lg:text-lg text-white truncate mt-1">
                    {weeklyGiftReport.topGift
                      ? `${weeklyGiftReport.topGift.emoji} ${weeklyGiftReport.topGift.giftName}`
                      : '—'}
                  </div>
                  <div className="text-[11px] text-amber-300 mt-0.5 font-mono tabular-nums truncate">
                    {weeklyGiftReport.topGift
                      ? `${weeklyGiftReport.topGift.totalCount}x · ${weeklyGiftReport.topGift.shareOfWeeklyVcPct}% of VC`
                      : 'No leader yet'}
                  </div>
                </div>
              </div>

              {/* Executive Text Summary */}
              {weeklyGiftReport.topGift && (
                <div className="bg-surface/80 border border-vybeCyan/20 rounded-xl px-4 py-3 text-xs text-zinc-200 leading-relaxed">
                  <span className="font-bold text-vybeCyan">Weekly Executive Summary:</span>{' '}
                  Over the past 7 days ({weeklyGiftReport.windowStartLabel} – {weeklyGiftReport.windowEndLabel}),{' '}
                  <strong className="text-white">{weeklyGiftReport.topGift.giftName}</strong> was your #1 top-performing virtual gift with{' '}
                  <strong className="text-white">{weeklyGiftReport.topGift.totalCount}</strong> unit{weeklyGiftReport.topGift.totalCount === 1 ? '' : 's'} received ({weeklyGiftReport.topGift.totalVc.toLocaleString()} VC, generating{' '}
                  <strong className="text-emerald-400">{formatKesAmount(weeklyGiftReport.topGift.estimatedEarningsKes)}</strong>).{' '}
                  Top gifting channel: <strong className="text-white">{weeklyGiftReport.topContextLabel}</strong>.{' '}
                  {weeklyGiftReport.bonusVcReceived > 0
                    ? `${weeklyGiftReport.bonusVcReceived.toLocaleString()} VC came from promotional bonus coins (non-cashable, $0.00 USD cashout).`
                    : '100% of weekly gift volume was funded by eligible paid Vybe Coins.'}
                </div>
              )}

              {/* Ranked Top-Performing Gifts Table */}
              <div className="overflow-x-auto border border-white/8 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-semibold text-zinc-400 bg-surface/60">
                      <th className="py-2.5 px-4">Rank</th>
                      <th className="py-2.5 px-3">Virtual Gift</th>
                      <th className="py-2.5 px-3 text-right">Count</th>
                      <th className="py-2.5 px-3 text-right">Total VC Received</th>
                      <th className="py-2.5 px-4 text-right">Est. Earnings ({economyConfig.creatorSharePercent}%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8 text-xs">
                    {weeklyGiftReport.items.slice(0, 10).map((item, idx) => (
                      <tr key={item.giftId} className="hover:bg-white/[0.03] transition">
                        <td className="py-2.5 px-4 font-mono font-extrabold text-amber-300 whitespace-nowrap">
                          #{idx + 1}
                        </td>
                        <td className="py-2.5 px-3 min-w-[200px]">
                          <div className="flex items-center gap-2.5">
                            <GiftArtwork
                              gift={{
                                name: item.giftName,
                                emoji: item.emoji,
                                artworkUrl: item.artworkUrl,
                                rarity: item.rarity,
                                category: item.category,
                                animationLevel: item.animationLevel,
                              }}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">
                                {item.giftName}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate">
                                {item.category} · {item.rarity}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-bold text-white">
                            {item.totalCount.toLocaleString()}x
                          </div>
                          <div className="text-[10px] text-zinc-500">
                            {item.giftEventsCount} gift{item.giftEventsCount === 1 ? '' : 's'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-bold text-vybeCyan">
                            {item.totalVc.toLocaleString()} VC
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            {item.shareOfWeeklyVcPct}% share
                            {item.bonusVc > 0 ? ` · ${item.bonusVc} bonus` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-bold text-emerald-400">
                            {formatKesAmount(item.estimatedEarningsKes)}
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            ~${item.estimatedEarningsUsd.toFixed(2)} USD
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Empty State when creator has not published any videos yet */}
        {!isCreatorAnalyticsEntitled ? null : sourcePosts.length === 0 ? (
          <div className="bg-card border border-white/10 rounded-2xl p-8 lg:p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-surface border border-white/10 flex items-center justify-center mx-auto text-vybeCyan">
              <Video className="w-6 h-6" />
            </div>
            <div className="max-w-md mx-auto space-y-1.5">
              <h2 className="font-display font-bold text-base text-white">
                No published videos yet
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Publish your first video from Create Studio to track its daily Likes, Shares, and Watch Time over a rolling 30-day window.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onOpenCreate}
                className="min-h-[42px] px-5 py-2.5 rounded-xl vybe-gradient-bg text-white font-display font-extrabold text-xs inline-flex items-center gap-2 cursor-pointer hover:brightness-110 transition"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Publish First Video</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewSampleMode(true)}
                className="min-h-[42px] px-4 py-2.5 rounded-xl bg-surface border border-white/10 hover:border-vybeCyan/50 text-xs font-semibold text-zinc-200 hover:text-white cursor-pointer transition"
              >
                Preview Benchmark Data
              </button>
            </div>
          </div>
        ) : (
          <>
            {showingSampleBenchmark && (
              <div className="bg-card border border-white/10 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-zinc-300">
                  Showing platform creator benchmarks while your channel has 0 uploads · Publish a video to view your personal stats.
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewSampleMode(false)}
                  className="text-xs font-semibold text-vybeCyan hover:underline cursor-pointer whitespace-nowrap"
                >
                  Exit Benchmark View
                </button>
              </div>
            )}

            {/* Video Filter & Selector Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter published videos..."
                    aria-label="Filter published videos"
                    className="w-full bg-card border border-white/10 rounded-xl py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
                  />
                </div>

                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-vybeCyan min-h-[36px]"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'All' ? 'All Categories' : cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <label
                  htmlFor="video-insights-select"
                  className="text-xs text-zinc-400 whitespace-nowrap"
                >
                  Video:
                </label>
                <select
                  id="video-insights-select"
                  value={selectedVideoId}
                  onChange={(e) => setSelectedVideoId(e.target.value)}
                  className="bg-card border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-vybeCyan min-h-[36px] max-w-[260px] truncate"
                >
                  <option value="all">
                    All Videos ({filteredSummaries.length})
                  </option>
                  {filteredSummaries.map((v) => (
                    <option key={v.post.id} value={v.post.id}>
                      {v.shortTitle} ({v.publishedLabel})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 4-Column KPI Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-card border border-white/10 rounded-2xl p-4">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Likes (30d)</span>
                  <Heart className="w-3.5 h-3.5 text-vybeCyan" />
                </div>
                <div className="font-display font-extrabold text-xl lg:text-2xl text-white font-mono tabular-nums mt-1.5">
                  {kpiTotals.totalLikes.toLocaleString()}
                </div>
                <div className="text-[11px] text-zinc-400 mt-1 font-mono tabular-nums">
                  Avg {Math.round(kpiTotals.totalLikes / 30).toLocaleString()}/day ·{' '}
                  <span
                    className={
                      kpiTotals.likesDeltaPct >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }
                  >
                    {kpiTotals.likesDeltaPct >= 0 ? '+' : ''}
                    {kpiTotals.likesDeltaPct}% 7d
                  </span>
                </div>
              </div>

              <div className="bg-card border border-white/10 rounded-2xl p-4">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Shares (30d)</span>
                  <Share2 className="w-3.5 h-3.5 text-vybeCyan" />
                </div>
                <div className="font-display font-extrabold text-xl lg:text-2xl text-white font-mono tabular-nums mt-1.5">
                  {kpiTotals.totalShares.toLocaleString()}
                </div>
                <div className="text-[11px] text-zinc-400 mt-1 font-mono tabular-nums">
                  {kpiTotals.shareRatioPct}% share-to-like ratio
                </div>
              </div>

              <div className="bg-card border border-white/10 rounded-2xl p-4">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Watch Time (30d)</span>
                  <Clock className="w-3.5 h-3.5 text-vybeCyan" />
                </div>
                <div className="font-display font-extrabold text-xl lg:text-2xl text-amber-300 font-mono tabular-nums mt-1.5">
                  {formatWatchDuration(kpiTotals.totalWatchMins)}
                </div>
                <div className="text-[11px] text-zinc-400 mt-1 font-mono tabular-nums">
                  {kpiTotals.totalWatchMins.toLocaleString()} total mins
                </div>
              </div>

              <div className="bg-card border border-white/10 rounded-2xl p-4">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Avg Retention</span>
                  <Play className="w-3.5 h-3.5 text-zinc-300" />
                </div>
                <div className="font-display font-extrabold text-xl lg:text-2xl text-white font-mono tabular-nums mt-1.5">
                  {kpiTotals.avgRetention}%
                </div>
                <div className="text-[11px] text-zinc-400 mt-1 truncate">
                  {activeSelection
                    ? `${activeSelection.post.category} · ${activeSelection.publishedLabel}`
                    : `${filteredSummaries.length} published video${
                        filteredSummaries.length === 1 ? '' : 's'
                      }`}
                </div>
              </div>
            </div>

            {/* Primary 30-Day Recharts Time-Series Panel */}
            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-sm lg:text-base text-white truncate">
                    {activeSelection
                      ? `30-Day Performance: ${activeSelection.shortTitle}`
                      : '30-Day Combined Video Performance'}
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {activeSelection
                      ? `${activeSelection.post.category} · Published ${activeSelection.publishedLabel} · ${activeSelection.post.comments.length} comments`
                      : `Daily totals across ${filteredSummaries.length} published video${
                          filteredSummaries.length === 1 ? '' : 's'
                        } (${calendar[0].label} – ${calendar[29].label})`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Metric Focus Segmented Control */}
                  <div
                    role="group"
                    aria-label="Metric focus"
                    className="flex items-center gap-1 p-1 bg-surface border border-white/10 rounded-xl"
                  >
                    {(
                      [
                        { id: 'all', label: 'All Metrics' },
                        { id: 'likes', label: 'Likes' },
                        { id: 'shares', label: 'Shares' },
                        { id: 'watchTime', label: 'Watch Time' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMetricFocus(m.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition ${
                          metricFocus === m.id
                            ? 'bg-vybePurple text-white font-bold'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {/* Chart Type Switch */}
                  <div
                    role="group"
                    aria-label="Chart style"
                    className="flex items-center gap-1 p-1 bg-surface border border-white/10 rounded-xl"
                  >
                    <button
                      type="button"
                      onClick={() => setChartKind('area')}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                        chartKind === 'area'
                          ? 'bg-white/15 text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Trend
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartKind('bar')}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                        chartKind === 'bar'
                          ? 'bg-white/15 text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Daily Bars
                    </button>
                  </div>
                </div>
              </div>

              {/* Legend Row */}
              <div className="flex flex-wrap items-center gap-5 text-xs text-zinc-300">
                {(metricFocus === 'all' || metricFocus === 'likes') && (
                  <span className="inline-flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#A020F0]" />
                    <span>Likes</span>
                  </span>
                )}
                {(metricFocus === 'all' || metricFocus === 'shares') && (
                  <span className="inline-flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#FF2A85]" />
                    <span>Shares</span>
                  </span>
                )}
                {(metricFocus === 'all' || metricFocus === 'watchTime') && (
                  <span className="inline-flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#00F0FF]" />
                    <span>Watch Time (mins)</span>
                  </span>
                )}
              </div>

              {/* 30-Day Chart Canvas */}
              <div className="w-full h-[310px] min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  {chartKind === 'area' ? (
                    <AreaChart
                      data={activeTimeSeries}
                      margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
                    >
                      <defs>
                        <linearGradient id="vybeLikesGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#A020F0" stopOpacity={0.34} />
                          <stop offset="95%" stopColor="#A020F0" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="vybeSharesGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#FF2A85" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#FF2A85" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="vybeWatchGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#00F0FF" stopOpacity={0.24} />
                          <stop offset="95%" stopColor="#00F0FF" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        stroke="rgba(255,255,255,0.08)"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        stroke="#71717A"
                        tick={{ fill: '#A1A1AA', fontSize: 11 }}
                        interval={4}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        yAxisId="left"
                        stroke="#71717A"
                        tick={{ fill: '#A1A1AA', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={46}
                      />
                      {showDualAxis && (
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          stroke="#DDD6FE"
                          tick={{ fill: '#DDD6FE', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          width={48}
                        />
                      )}
                      <Tooltip content={<InsightsChartTooltip />} />
                      {(metricFocus === 'all' || metricFocus === 'likes') && (
                        <Area
                          yAxisId="left"
                          type="monotone"
                          dataKey="likes"
                          name="Likes"
                          stroke="#A020F0"
                          strokeWidth={2}
                          fill="url(#vybeLikesGrad)"
                          dot={{ r: 2, fill: '#A020F0', strokeWidth: 0 }}
                          activeDot={{ r: 5 }}
                        />
                      )}
                      {(metricFocus === 'all' || metricFocus === 'shares') && (
                        <Area
                          yAxisId="left"
                          type="monotone"
                          dataKey="shares"
                          name="Shares"
                          stroke="#FF2A85"
                          strokeWidth={2}
                          fill="url(#vybeSharesGrad)"
                          dot={{ r: 2, fill: '#FF2A85', strokeWidth: 0 }}
                          activeDot={{ r: 5 }}
                        />
                      )}
                      {(metricFocus === 'all' || metricFocus === 'watchTime') && (
                        <Area
                          yAxisId={showDualAxis ? 'right' : 'left'}
                          type="monotone"
                          dataKey="watchTimeMins"
                          name="Watch Time (mins)"
                          stroke="#00F0FF"
                          strokeWidth={2}
                          fill="url(#vybeWatchGrad)"
                          dot={{ r: 2, fill: '#00F0FF', strokeWidth: 0 }}
                          activeDot={{ r: 5 }}
                        />
                      )}
                    </AreaChart>
                  ) : (
                    <BarChart
                      data={activeTimeSeries}
                      margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid
                        stroke="rgba(255,255,255,0.08)"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        stroke="#71717A"
                        tick={{ fill: '#A1A1AA', fontSize: 11 }}
                        interval={4}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        yAxisId="left"
                        stroke="#71717A"
                        tick={{ fill: '#A1A1AA', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={46}
                      />
                      {showDualAxis && (
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          stroke="#DDD6FE"
                          tick={{ fill: '#DDD6FE', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          width={48}
                        />
                      )}
                      <Tooltip content={<InsightsChartTooltip />} />
                      {(metricFocus === 'all' || metricFocus === 'likes') && (
                        <Bar
                          yAxisId="left"
                          dataKey="likes"
                          name="Likes"
                          fill="#A020F0"
                          radius={[3, 3, 0, 0]}
                        />
                      )}
                      {(metricFocus === 'all' || metricFocus === 'shares') && (
                        <Bar
                          yAxisId="left"
                          dataKey="shares"
                          name="Shares"
                          fill="#FF2A85"
                          radius={[3, 3, 0, 0]}
                        />
                      )}
                      {(metricFocus === 'all' || metricFocus === 'watchTime') && (
                        <Bar
                          yAxisId={showDualAxis ? 'right' : 'left'}
                          dataKey="watchTimeMins"
                          name="Watch Time (mins)"
                          fill="#00F0FF"
                          radius={[3, 3, 0, 0]}
                        />
                      )}
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>

            {/* Per-Video Side-by-Side Comparison Chart */}
            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-sm lg:text-base text-white">
                    Per-Video 30-Day Engagement Comparison
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Compare Likes, Shares &amp; Watch Time across each published video · Click any bar or row below to inspect its 30-day curve
                  </p>
                </div>
                {activeSelection && (
                  <button
                    type="button"
                    onClick={() => setSelectedVideoId('all')}
                    className="text-xs font-semibold text-vybeCyan hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Reset to All Videos
                  </button>
                )}
              </div>

              <div className="w-full h-[260px] min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={comparisonChartData}
                    margin={{ top: 8, right: 8, left: 0, bottom: 8 }}
                    onClick={(state) => {
                      const activeIdx =
                        typeof state?.activeTooltipIndex === 'number'
                          ? state.activeTooltipIndex
                          : -1;
                      const clicked = comparisonChartData[activeIdx];
                      if (clicked?.id) {
                        setSelectedVideoId(clicked.id);
                      }
                    }}
                  >
                    <CartesianGrid
                      stroke="rgba(255,255,255,0.08)"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      stroke="#71717A"
                      tick={{ fill: '#D4D4D8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="left"
                      stroke="#71717A"
                      tick={{ fill: '#A1A1AA', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={48}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      stroke="#DDD6FE"
                      tick={{ fill: '#DDD6FE', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={48}
                    />
                    <Tooltip content={<InsightsChartTooltip />} />
                    <Bar
                      yAxisId="left"
                      dataKey="likes"
                      name="Likes"
                      fill="#A020F0"
                      radius={[4, 4, 0, 0]}
                      className="cursor-pointer"
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="shares"
                      name="Shares"
                      fill="#FF2A85"
                      radius={[4, 4, 0, 0]}
                      className="cursor-pointer"
                    />
                    <Bar
                      yAxisId="right"
                      dataKey="watchTimeMins"
                      name="Watch Time (mins)"
                      fill="#00F0FF"
                      radius={[4, 4, 0, 0]}
                      className="cursor-pointer"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Published Video Breakdown Table */}
            <div className="bg-card border border-white/10 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm text-white">
                  Published Video Metrics ({filteredSummaries.length})
                </h2>
                <span className="text-[11px] text-zinc-400">
                  Select a video row to isolate its 30-day trend
                </span>
              </div>

              {filteredSummaries.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500">
                  No videos match the current search or category filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 text-[11px] font-semibold text-zinc-400">
                        <th className="py-3 px-5">Video</th>
                        <th className="py-3 px-3">Published</th>
                        <th className="py-3 px-3 text-right">Likes</th>
                        <th className="py-3 px-3 text-right">Shares</th>
                        <th className="py-3 px-3 text-right">Watch Time</th>
                        <th className="py-3 px-3 text-right">Retention</th>
                        <th className="py-3 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8 text-xs">
                      {filteredSummaries.map((item) => {
                        const isSelected = selectedVideoId === item.post.id;
                        return (
                          <tr
                            key={item.post.id}
                            onClick={() => setSelectedVideoId(item.post.id)}
                            className={`transition cursor-pointer ${
                              isSelected
                                ? 'bg-white/[0.07]'
                                : 'hover:bg-white/[0.03]'
                            }`}
                          >
                            <td className="py-3 px-5 min-w-[220px]">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-14 rounded-lg bg-surface border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                                  {item.post.mediaUrl ? (
                                    item.post.mediaType === 'video' ? (
                                      <video
                                        src={item.post.mediaUrl}
                                        muted
                                        playsInline
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <img
                                        src={item.post.mediaUrl}
                                        alt={item.post.visualTag}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    )
                                  ) : (
                                    <Play className="w-4 h-4 text-zinc-500" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-semibold text-white line-clamp-1">
                                    {item.post.caption}
                                  </div>
                                  <div className="text-[11px] text-zinc-400 mt-0.5 truncate">
                                    {item.post.category} · {item.post.comments.length} comments
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-zinc-400 whitespace-nowrap font-mono tabular-nums">
                              {item.publishedLabel}
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-vybeCyan font-mono tabular-nums whitespace-nowrap">
                              {item.totalLikes.toLocaleString()}
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-zinc-200 font-mono tabular-nums whitespace-nowrap">
                              {item.totalShares.toLocaleString()}
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-vybeCyan font-mono tabular-nums whitespace-nowrap">
                              {formatWatchDuration(item.totalWatchMins)}
                            </td>
                            <td className="py-3 px-3 text-right text-zinc-200 font-mono tabular-nums whitespace-nowrap">
                              {item.post.watchTimeScore}%
                            </td>
                            <td className="py-3 px-5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedVideoId(item.post.id);
                                  }}
                                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                                    isSelected
                                      ? 'bg-vybePurple text-white font-bold'
                                      : 'bg-surface border border-white/10 text-zinc-200 hover:border-vybeCyan/50'
                                  }`}
                                >
                                  {isSelected ? 'Selected' : 'Inspect 30d'}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onJumpToPost(item.post.id);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-surface border border-white/10 hover:border-white/25 text-[11px] font-semibold text-zinc-300 hover:text-white cursor-pointer transition"
                                >
                                  Open Feed
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
    </div>
  );

  if (embedded) return content;

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-5 pb-24 lg:pb-8 px-4 lg:px-8">
      {content}
    </section>
  );
}
