import React, { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  EyeOff,
  Hash,
  Heart,
  HeartHandshake,
  History,
  Play,
  Search,
  ShieldBan,
  SlidersHorizontal,
  Sparkles,
  ThumbsDown,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { TOP_CREATORS, TRENDING_HASHTAGS } from '../data/seedData';
import {
  CommunityItem,
  DiscoverCreatorCard,
  DiscoverCreatorsResponse,
  MatchCandidate,
  UserProfile,
  VybePost,
} from '../types/vybe';
import { formatNumber, getInitials } from '../utils/formatters';
import { VerifiedBadge } from './VerifiedBadge';
import { isOfficialVybeAccount } from '../utils/verification';

interface RecommendationsViewProps {
  user: UserProfile;
  posts: VybePost[];
  matchCandidates: MatchCandidate[];
  communities: CommunityItem[];
  giftsVisible?: boolean;
  embedded?: boolean;
  initialSearchQuery?: string;
  followedHandles?: string[];
  blockedHandles?: string[];
  hiddenHandles?: string[];
  getAuthToken?: () => Promise<string | null>;
  onJumpToPost: (postId: string) => void;
  onToggleFollowPost: (postId: string) => void;
  onToggleFollowByHandle?: (handle: string) => void;
  onMatchConnect: (candidateId: string) => void;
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

type RecTab =
  | 'all'
  | 'videos'
  | 'creators'
  | 'matches'
  | 'communities'
  | 'challenges';

interface RankedVideoMeta {
  id: string;
  score: number;
  reason: string;
}

function CreatorAvatarThumb({
  name,
  initials,
  avatarUrl,
}: {
  name: string;
  initials: string;
  avatarUrl?: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="w-10 h-10 rounded-full vybe-gradient-bg p-0.5 shrink-0">
      <div className="w-full h-full rounded-full overflow-hidden bg-zinc-900 flex items-center justify-center font-bold text-xs text-white">
        {avatarUrl && !failed ? (
          <img
            src={avatarUrl}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials || getInitials(name)}</span>
        )}
      </div>
    </div>
  );
}

export function RecommendationsView({
  user,
  posts,
  matchCandidates,
  communities,
  giftsVisible = false,
  embedded = false,
  initialSearchQuery = '',
  followedHandles = [],
  blockedHandles = [],
  hiddenHandles = [],
  getAuthToken,
  onJumpToPost,
  onToggleFollowPost,
  onToggleFollowByHandle,
  onMatchConnect,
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
}: RecommendationsViewProps) {
  const [activeTab, setActiveTab] = useState<RecTab>('all');
  const [query, setQuery] = useState(initialSearchQuery);
  const [serverRanking, setServerRanking] = useState<Record<string, RankedVideoMeta>>({});
  const [serverCreators, setServerCreators] = useState<DiscoverCreatorsResponse | null>(null);
  const [creatorSubCategory, setCreatorSubCategory] = useState<
    'all' | 'trending' | 'new' | 'popular' | 'interests' | 'music' | 'recommended'
  >('all');

  useEffect(() => {
    if (initialSearchQuery && initialSearchQuery !== query) {
      setQuery(initialSearchQuery);
    }
  }, [initialSearchQuery]);

  const excludedHandleSet = useMemo(() => {
    const s = new Set<string>();
    for (const h of blockedHandles) s.add(h.trim().toLowerCase());
    for (const h of hiddenHandles) s.add(h.trim().toLowerCase());
    return s;
  }, [blockedHandles, hiddenHandles]);

  const followedHandleSet = useMemo(() => {
    const s = new Set<string>(followedHandles.map((h) => h.trim().toLowerCase()));
    for (const p of posts) {
      if (p.followed) s.add(p.handle.trim().toLowerCase());
    }
    return s;
  }, [followedHandles, posts]);

  const publishedPosts = useMemo(
    () =>
      posts.filter(
        (p) =>
          p.status === 'published' &&
          !excludedHandleSet.has(p.handle.trim().toLowerCase())
      ),
    [posts, excludedHandleSet]
  );

  // Sync personalized multi-signal feed & creator discovery from backend
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getAuthToken?.();
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        };

        if (publishedPosts.length > 0) {
          fetch('/api/recommendations', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              userInterests: user.interests,
              followedHandles,
              blockedHandles,
              videos: publishedPosts.map((p) => ({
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
          })
            .then((r) => r.json())
            .then((data: { ranked?: RankedVideoMeta[] }) => {
              if (cancelled || !Array.isArray(data.ranked)) return;
              const map: Record<string, RankedVideoMeta> = {};
              for (const row of data.ranked) {
                map[row.id] = row;
              }
              setServerRanking(map);
            })
            .catch(() => {
              // fallback handled client-side
            });
        }

        fetch('/api/recommendations/creators', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            query: query.trim(),
            userInterests: user.interests,
            followedHandles,
            blockedHandles,
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data: DiscoverCreatorsResponse | null) => {
            if (!cancelled && data && Array.isArray(data.recommended)) {
              setServerCreators(data);
            }
          })
          .catch(() => {
            // fallback creators below
          });
      } catch {
        // ignore network issues
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [publishedPosts, user.interests, followedHandles, blockedHandles, query, getAuthToken]);

  const q = query.trim().toLowerCase();
  const normalizedInterests = useMemo(
    () => user.interests.map((i) => i.toLowerCase()),
    [user.interests]
  );

  const recommendedVideos = useMemo(() => {
    return publishedPosts
      .filter((p) => {
        if (!q) return true;
        return (
          p.caption.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.handle.toLowerCase().includes(q) ||
          p.hashtags.some((h) => h.toLowerCase().includes(q))
        );
      })
      .map((p) => {
        const srv = serverRanking[p.id];
        const interestMatch = normalizedInterests.some(
          (i) =>
            p.category.toLowerCase().includes(i) ||
            i.includes(p.category.toLowerCase())
        );
        const fallbackScore =
          p.watchTimeScore * 0.35 +
          Math.min(100, Math.log10(Math.max(1, p.likes)) * 22) * 0.2 +
          Math.min(100, Math.log10(Math.max(1, p.shares)) * 26) * 0.2 +
          (interestMatch ? 12 : 0);

        const reason =
          srv?.reason ||
          (interestMatch
            ? `Matches your ${p.category} interest`
            : p.watchTimeScore >= 90
            ? `${p.watchTimeScore}% watch retention`
            : 'Trending on VYBE CONNECT');

        return {
          post: p,
          score: srv?.score ?? Math.round(fallbackScore * 10) / 10,
          reason,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [publishedPosts, q, serverRanking, normalizedInterests]);

  const fallbackCreatorCards = useMemo<DiscoverCreatorCard[]>(() => {
    return TOP_CREATORS.filter(
      (c) => !excludedHandleSet.has(c.handle.trim().toLowerCase())
    )
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.handle.toLowerCase().includes(q) ||
          c.specialty.toLowerCase().includes(q)
        );
      })
      .map((c) => {
        const matchedInterest = user.interests.find((i) =>
          c.specialty.toLowerCase().includes(i.toLowerCase())
        );
        const isMusic = c.specialty.toLowerCase().includes('music') || c.handle.includes('dj');
        const followersNum = parseInt(c.views.replace(/[^0-9]/g, ''), 10) * 10 || 1200;
        const sections: DiscoverCreatorCard['sections'] = ['trending', 'popular', 'recommended'];
        if (matchedInterest) sections.push('interests');
        if (isMusic) sections.push('music');
        return {
          uid: c.uid || c.handle,
          handle: c.handle,
          name: c.name,
          initials: c.initials,
          bio: `${c.specialty} creator · ${c.views} views`,
          specialty: c.specialty,
          interests: matchedInterest ? [matchedInterest] : [],
          followersCount: followersNum,
          followersDisplay: formatNumber(followersNum),
          viewsCount: followersNum,
          postsCount: 1,
          tracksCount: isMusic ? 1 : 0,
          isFollowed: followedHandleSet.has(c.handle.toLowerCase()),
          isMusicCreator: isMusic,
          isNewCreator: false,
          verified: Boolean(c.verified),
          score: (parseFloat(c.engagementRate) || 8) + (matchedInterest ? 8 : 0),
          reason: matchedInterest
            ? `Matches ${matchedInterest}`
            : `${c.engagementRate} engagement`,
          sections,
        };
      });
  }, [excludedHandleSet, followedHandleSet, q, user.interests]);

  const creatorSections = useMemo(() => {
    const filterValid = (items: DiscoverCreatorCard[] | undefined) =>
      (items || []).filter((c) => {
        const handleLower = c.handle.trim().toLowerCase();
        if (excludedHandleSet.has(handleLower)) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          handleLower.includes(q) ||
          c.bio.toLowerCase().includes(q) ||
          (c.specialty || '').toLowerCase().includes(q)
        );
      });

    const mergeFollow = (items: DiscoverCreatorCard[]) =>
      items.map((c) => ({
        ...c,
        isFollowed: followedHandleSet.has(c.handle.trim().toLowerCase()) || c.isFollowed,
      }));

    if (serverCreators) {
      const mergedAllMap = new Map<string, DiscoverCreatorCard>();
      for (const list of [
        serverCreators.recommended,
        serverCreators.trending,
        serverCreators.popular,
        serverCreators.byInterests,
        serverCreators.musicCreators,
        serverCreators.newCreators,
      ]) {
        for (const item of mergeFollow(filterValid(list))) {
          if (!mergedAllMap.has(item.handle.toLowerCase())) {
            mergedAllMap.set(item.handle.toLowerCase(), item);
          }
        }
      }
      return {
        trending: mergeFollow(filterValid(serverCreators.trending)),
        newCreators: mergeFollow(filterValid(serverCreators.newCreators)),
        popular: mergeFollow(filterValid(serverCreators.popular)),
        followedInterests: mergeFollow(filterValid(serverCreators.byInterests)),
        musicCreators: mergeFollow(filterValid(serverCreators.musicCreators)),
        recommended: mergeFollow(filterValid(serverCreators.recommended)),
        all: Array.from(mergedAllMap.values()),
      };
    }

    return {
      trending: fallbackCreatorCards.slice(0, 6),
      newCreators: [],
      popular: fallbackCreatorCards.slice(0, 6),
      followedInterests: fallbackCreatorCards.filter((c) => c.sections.includes('interests')),
      musicCreators: fallbackCreatorCards.filter((c) => c.isMusicCreator),
      recommended: fallbackCreatorCards,
      all: fallbackCreatorCards,
    };
  }, [serverCreators, fallbackCreatorCards, excludedHandleSet, followedHandleSet, q]);

  const recommendedMatches = useMemo(() => {
    const userLangTokens = user.language
      .toLowerCase()
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);

    return matchCandidates
      .filter(
        (c) =>
          c.status !== 'blocked' &&
          !excludedHandleSet.has(c.handle.trim().toLowerCase())
      )
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.handle.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q) ||
          c.interests.some((i) => i.toLowerCase().includes(q))
        );
      })
      .map((c) => {
        const shared = c.interests.filter((i) =>
          normalizedInterests.includes(i.toLowerCase())
        );
        const langMatch = userLangTokens.some((l) =>
          c.language.toLowerCase().includes(l)
        );
        const sameCountry =
          c.country?.toLowerCase() === user.country.toLowerCase();
        const score = shared.length * 10 + (langMatch ? 4 : 0) + (sameCountry ? 3 : 0);
        const reasonParts: string[] = [];
        if (shared.length > 0) {
          reasonParts.push(
            `${shared.length} shared interest${shared.length > 1 ? 's' : ''}`
          );
        }
        if (sameCountry) reasonParts.push(`In ${user.country}`);
        else if (langMatch) reasonParts.push(c.language);
        return {
          candidate: c,
          shared,
          score,
          reason: reasonParts.join(' · ') || `${c.city} creator`,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [matchCandidates, excludedHandleSet, normalizedInterests, q, user.country, user.language]);

  const recommendedCommunities = useMemo(() => {
    return communities
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
        );
      })
      .map((c) => {
        const matchesInterest = normalizedInterests.some(
          (i) =>
            c.category.toLowerCase().includes(i) ||
            i.includes(c.category.toLowerCase())
        );
        const score =
          (matchesInterest ? 20 : 0) +
          (c.joined ? 0 : 8) +
          Math.log10(Math.max(1, c.membersCount));
        return {
          community: c,
          reason: matchesInterest
            ? `Matches your ${c.category} interest`
            : `${formatNumber(c.membersCount)} active members`,
          score,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [communities, normalizedInterests, q]);

  const recommendedChallenges = useMemo(() => {
    return TRENDING_HASHTAGS.filter((t) => {
      if (!q) return true;
      return (
        t.tag.toLowerCase().includes(q) ||
        t.desc.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    })
      .map((t) => {
        const matchesInterest = normalizedInterests.some(
          (i) =>
            t.category.toLowerCase().includes(i) ||
            i.includes(t.category.toLowerCase())
        );
        return {
          tag: t,
          score: (matchesInterest ? 10 : 0) + (parseFloat(t.views) || 1),
          reason: matchesInterest ? `Fits ${t.category}` : `${t.views} views`,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [normalizedInterests, q]);

  const showSection = (tab: Exclude<RecTab, 'all'>) =>
    activeTab === 'all' || activeTab === tab;

  const renderCreatorCard = (creator: DiscoverCreatorCard) => (
    <div
      key={creator.handle}
      className="rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/8 p-3 flex flex-col justify-between gap-2.5 transition"
    >
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => onSearchCreator(creator.handle)}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
        >
          <CreatorAvatarThumb
            name={creator.name}
            initials={creator.initials}
            avatarUrl={creator.avatarUrl}
          />
          <div className="min-w-0">
            <div className="text-xs font-bold text-white group-hover:text-vybeCyan truncate flex items-center gap-1 transition">
              <span className="truncate">{creator.name}</span>
              {creator.verified && (
                <VerifiedBadge
                  size="xs"
                  isOfficial={isOfficialVybeAccount({ uid: creator.uid })}
                />
              )}
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              {creator.handle}
            </div>
          </div>
        </button>

        {onHideCreatorHandle && (
          <button
            type="button"
            onClick={() => onHideCreatorHandle(creator.handle, creator.name)}
            title="Hide creator"
            aria-label={`Hide ${creator.handle}`}
            className="w-7 h-7 rounded-lg hover:bg-white/10 text-zinc-500 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <p className="text-[11px] text-zinc-300 line-clamp-2 leading-snug">
        {creator.bio}
      </p>

      <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-400 font-mono tabular-nums">
        <span className="text-vybeCyan truncate">{creator.reason}</span>
        <span className="shrink-0">
          {formatNumber(creator.followersCount)} followers
        </span>
      </div>

      <div className="flex items-center gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={() => {
            if (onToggleFollowByHandle) {
              onToggleFollowByHandle(creator.handle);
            } else {
              const p = posts.find(
                (post) => post.handle.toLowerCase() === creator.handle.toLowerCase()
              );
              if (p) onToggleFollowPost(p.id);
              else onSearchCreator(creator.handle);
            }
          }}
          className={`flex-1 py-1.5 min-h-[34px] rounded-lg text-[11px] font-bold cursor-pointer transition ${
            creator.isFollowed
              ? 'bg-white/10 text-zinc-200 hover:bg-white/15'
              : 'bg-vybePurple text-white hover:brightness-110'
          }`}
        >
          {creator.isFollowed ? 'Following' : 'Follow'}
        </button>
        <button
          type="button"
          onClick={() => onSearchCreator(creator.handle)}
          className="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-white/[0.07] hover:bg-white/15 text-[11px] font-semibold text-white cursor-pointer transition shrink-0"
        >
          View Profile
        </button>
      </div>
    </div>
  );

  return (
    <section
      className={
        embedded
          ? 'w-full'
          : 'w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-3 pb-20 lg:pb-6 px-3 lg:px-6'
      }
    >
      <div className={embedded ? 'space-y-4' : 'max-w-6xl mx-auto space-y-4'}>
        {/* Compact Header + Controls Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/8">
          <div className="min-w-0">
            {!embedded && (
              <h1 className="font-display font-extrabold text-base lg:text-lg text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-vybeCyan" />
                <span>Discover &amp; Recommendations</span>
              </h1>
            )}
            <p className="text-[11px] text-zinc-400 truncate">
              For {user.handle}: {user.interests.length > 0 ? user.interests.join(' · ') : 'All Categories'} ·{' '}
              {user.country} · {user.language}
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {onOpenWatchHistory && (
              <button
                type="button"
                onClick={onOpenWatchHistory}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/12 text-[11px] font-semibold text-zinc-200 hover:text-white inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
              >
                <History className="w-3 h-3 text-vybeCyan" />
                <span>Watch History</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenDiscoveryPreferences || onTuneInterests}
              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/12 text-[11px] font-semibold text-vybeCyan inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Discovery Preferences</span>
            </button>
          </div>
        </div>

        {/* Search & Top Category Filter Row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (query.trim()) onRecordSearchQuery?.(query.trim());
            }}
            className="relative sm:w-72 shrink-0"
          >
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search creators, topics, #tags..."
              aria-label="Filter all recommendations"
              className="w-full bg-white/[0.04] border border-white/10 rounded-lg py-1.5 pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
            />
          </form>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'creators', label: `Creators (${creatorSections.all.length})` },
                { id: 'videos', label: `Videos (${recommendedVideos.length})` },
                { id: 'matches', label: `Matches (${recommendedMatches.length})` },
                { id: 'communities', label: `Groups (${recommendedCommunities.length})` },
                { id: 'challenges', label: `Tags (${recommendedChallenges.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-2.5 py-1 min-h-[30px] rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition ${
                  activeTab === tab.id
                    ? 'bg-vybePurple text-white font-bold'
                    : 'bg-white/[0.04] text-zinc-300 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1. Discover Creators (Categorized) */}
        {showSection('creators') && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-vybeCyan" />
                <span>Discover Creators</span>
              </h2>
              <div className="flex gap-1 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: 'All Sections' },
                    { id: 'trending', label: 'Trending' },
                    { id: 'new', label: 'New' },
                    { id: 'popular', label: 'Popular' },
                    { id: 'interests', label: 'Your Interests' },
                    { id: 'music', label: 'Music Creators' },
                    { id: 'recommended', label: 'Recommended' },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setCreatorSubCategory(sub.id)}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap cursor-pointer transition ${
                      creatorSubCategory === sub.id
                        ? 'bg-vybeCyan/20 text-vybeCyan'
                        : 'bg-white/[0.04] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            </div>

            {creatorSections.all.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                No creators match your filter.
              </p>
            ) : creatorSubCategory === 'all' ? (
              <div className="space-y-4">
                {[
                  { key: 'trending', title: 'Trending Creators', items: creatorSections.trending },
                  { key: 'interests', title: 'From Followed Interest Categories', items: creatorSections.followedInterests },
                  { key: 'music', title: 'Music Creators', items: creatorSections.musicCreators },
                  { key: 'new', title: 'New Creators', items: creatorSections.newCreators },
                  { key: 'popular', title: 'Popular Creators', items: creatorSections.popular },
                  { key: 'recommended', title: 'Recommended Accounts', items: creatorSections.recommended },
                ]
                  .filter((grp) => grp.items.length > 0)
                  .slice(0, activeTab === 'creators' ? 6 : 3)
                  .map((grp) => (
                    <div key={grp.key} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-zinc-300">
                          {grp.title}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-mono tabular-nums">
                          {grp.items.length}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {grp.items.slice(0, activeTab === 'creators' ? 8 : 4).map(renderCreatorCard)}
                      </div>
                    </div>
                  ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {(creatorSubCategory === 'trending'
                  ? creatorSections.trending
                  : creatorSubCategory === 'new'
                  ? creatorSections.newCreators
                  : creatorSubCategory === 'popular'
                  ? creatorSections.popular
                  : creatorSubCategory === 'interests'
                  ? creatorSections.followedInterests
                  : creatorSubCategory === 'music'
                  ? creatorSections.musicCreators
                  : creatorSections.recommended
                ).map(renderCreatorCard)}
              </div>
            )}
          </div>
        )}

        {/* 2. Recommended Videos For You */}
        {showSection('videos') && (
          <div className="space-y-2 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5 text-vybeCyan" />
                <span>Recommended Videos</span>
              </h2>
              <span className="text-[10px] text-zinc-500">
                By watch history, interests &amp; interactions
              </span>
            </div>

            {recommendedVideos.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                No recommended videos match your current filter.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
                {recommendedVideos.map(({ post, reason }) => (
                  <div
                    key={post.id}
                    className="rounded-xl overflow-hidden bg-white/[0.03] hover:bg-white/[0.06] flex flex-col justify-between transition"
                  >
                    <div className="relative aspect-[4/5] w-full bg-surface overflow-hidden group">
                      <button
                        type="button"
                        onClick={() => onJumpToPost(post.id)}
                        className="w-full h-full text-left cursor-pointer"
                      >
                        {post.mediaUrl ? (
                          post.mediaType === 'video' ? (
                            <video
                              src={post.mediaUrl}
                              muted
                              playsInline
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                            />
                          ) : (
                            <img
                              src={post.mediaUrl}
                              alt={post.visualTag}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                            />
                          )
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#1C1C2B] via-[#310A3F] to-[#10101B]" />
                        )}
                      </button>
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent pointer-events-none" />
                      {onNotInterestedPost && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onNotInterestedPost(post);
                          }}
                          title="Not Interested"
                          aria-label={`Not interested in ${post.handle}'s video`}
                          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 hover:bg-black text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-1.5 text-[10px] text-white font-mono tabular-nums">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSearchCreator(post.handle);
                          }}
                          className="truncate font-bold hover:text-vybeCyan cursor-pointer"
                        >
                          {post.handle}
                        </button>
                        <span className="inline-flex items-center gap-0.5 text-vybeCyan shrink-0">
                          <Heart className="w-3 h-3" />
                          {formatNumber(post.likes)}
                        </span>
                      </div>
                    </div>

                    <div className="p-2 space-y-1.5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="text-[10px] font-semibold text-vybeCyan truncate">
                          {reason}
                        </div>
                        <p className="text-[11px] text-zinc-200 line-clamp-2 mt-0.5 leading-snug">
                          {post.caption}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onJumpToPost(post.id)}
                          className="flex-1 py-1.5 min-h-[30px] rounded-lg bg-vybePurple text-white text-[11px] font-bold cursor-pointer hover:brightness-110 transition"
                        >
                          Watch
                        </button>
                        {!post.isMine && (
                          <button
                            type="button"
                            onClick={() => onToggleFollowPost(post.id)}
                            className={`px-2 py-1.5 min-h-[30px] rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                              post.followed
                                ? 'bg-white/10 text-zinc-200'
                                : 'bg-white/[0.06] hover:bg-white/12 text-white'
                            }`}
                          >
                            {post.followed ? 'Following' : 'Follow'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 3. Recommended People to Match */}
        {showSection('matches') && (
          <div className="space-y-2 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <HeartHandshake className="w-3.5 h-3.5 text-vybeCyan" />
                <span>People &amp; Matches</span>
              </h2>
              <span className="text-[10px] text-zinc-500">
                Shared interests · 18+ mutual consent
              </span>
            </div>

            {recommendedMatches.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                No suggested matches available right now.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {recommendedMatches.map(({ candidate, reason }) => (
                  <div
                    key={candidate.id}
                    className="rounded-xl bg-white/[0.03] p-2.5 flex items-center justify-between gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onSearchCreator(candidate.handle)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <CreatorAvatarThumb
                        name={candidate.name}
                        initials={candidate.initials}
                        avatarUrl={(candidate as MatchCandidate & { avatarUrl?: string }).avatarUrl}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white group-hover:text-vybeCyan truncate transition">
                          {candidate.name}{' '}
                          <span className="text-zinc-400 font-normal text-[10px]">
                            {candidate.handle}
                          </span>
                        </div>
                        <div className="text-[10px] text-vybeCyan truncate">
                          {reason}
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate">
                          {candidate.interests.slice(0, 2).join(' · ')}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {onBlockHandle && (
                        <button
                          type="button"
                          onClick={() => onBlockHandle(candidate.handle, candidate.name)}
                          aria-label={`Block ${candidate.handle}`}
                          title="Block account"
                          className="w-7 h-7 rounded-lg hover:bg-white/10 text-zinc-500 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                        >
                          <ShieldBan className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onMatchConnect(candidate.id)}
                        className={`px-2.5 py-1.5 min-h-[30px] rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition ${
                          candidate.status === 'accepted'
                            ? 'bg-vybeCyan/15 text-vybeCyan'
                            : candidate.status === 'pending'
                            ? 'bg-white/10 text-zinc-200'
                            : 'bg-vybePurple text-white hover:brightness-110'
                        }`}
                      >
                        {candidate.status === 'accepted' ? (
                          <>
                            <UserCheck className="w-3 h-3" />
                            <span>Connected</span>
                          </>
                        ) : candidate.status === 'pending' ? (
                          <span>Sent</span>
                        ) : (
                          <>
                            <UserPlus className="w-3 h-3" />
                            <span>Connect</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. Recommended Communities */}
        {showSection('communities') && (
          <div className="space-y-2 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-vybeCyan" />
                <span>Communities</span>
              </h2>
              <span className="text-[10px] text-zinc-500">
                Aligned with your topics
              </span>
            </div>

            {recommendedCommunities.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                No communities match your filter.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {recommendedCommunities.map(({ community, reason }) => (
                  <div
                    key={community.id}
                    className="rounded-xl bg-white/[0.03] p-3 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold text-vybeCyan truncate">
                          {community.category} · {reason}
                        </span>
                        <span className="text-[10px] text-zinc-400 font-mono tabular-nums shrink-0">
                          {formatNumber(community.membersCount)}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-xs text-white mt-0.5 truncate">
                        {community.name}
                      </h3>
                      <p className="text-[11px] text-zinc-400 mt-0.5 line-clamp-1">
                        {community.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleJoinCommunity(community.id)}
                        className={`flex-1 py-1.5 min-h-[30px] rounded-lg text-[11px] font-bold cursor-pointer transition ${
                          community.joined
                            ? 'bg-white/10 text-zinc-200 hover:bg-white/15'
                            : 'bg-vybePurple text-white hover:brightness-110'
                        }`}
                      >
                        {community.joined ? 'Joined' : 'Join'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenCommunity(community.id)}
                        className="px-2.5 py-1.5 min-h-[30px] rounded-lg bg-white/[0.06] hover:bg-white/12 text-[11px] font-semibold text-white cursor-pointer transition"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 5. Recommended Challenges & Hashtags */}
        {showSection('challenges') && (
          <div className="space-y-2 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-vybeCyan" />
                <span>Trending Challenges &amp; Tags</span>
              </h2>
              <span className="text-[10px] text-zinc-500">
                Join in Studio
              </span>
            </div>

            {recommendedChallenges.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                No challenges match your filter.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {recommendedChallenges.map(({ tag, reason }) => (
                  <button
                    key={tag.tag}
                    type="button"
                    onClick={() => onJoinChallenge(tag.tag)}
                    className="rounded-xl bg-white/[0.03] hover:bg-white/[0.07] p-2.5 flex flex-col justify-between gap-1.5 text-left cursor-pointer transition group"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <span className="font-semibold text-vybeCyan truncate">
                          {tag.category}
                        </span>
                        <span className="text-zinc-400 font-mono tabular-nums shrink-0">
                          {reason}
                        </span>
                      </div>
                      <div className="font-display font-bold text-xs text-white group-hover:text-vybeCyan mt-0.5 truncate">
                        {tag.tag}
                      </div>
                      <p className="text-[10px] text-zinc-400 mt-0.5 line-clamp-1">{tag.desc}</p>
                    </div>
                    <span className="text-[10px] font-semibold text-zinc-300 inline-flex items-center gap-1">
                      <Compass className="w-3 h-3 text-vybeCyan" />
                      <span>Join challenge</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
