import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  EyeOff,
  Film,
  Flag,
  Gift,
  Globe,
  Grid3X3,
  Heart,
  Image as ImageIcon,
  Link2,
  MapPin,
  MessageCircle,
  Play,
  Repeat2,
  ShieldBan,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { VerifiedBadge } from './VerifiedBadge';
import { isOfficialVybeAccount } from '../utils/verification';
import { VIBE_THEMES } from '../data/seedData';
import { CreatorProfileData, VybePost } from '../types/vybe';
import { formatNumber, getInitials } from '../utils/formatters';

function toSafeHttpUrl(raw?: string): { href: string; label: string } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.replace(/^www\./i, '');
    const pathPart = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '';
    return {
      href: parsed.toString(),
      label: `${host}${pathPart}`.slice(0, 36),
    };
  } catch {
    return null;
  }
}

interface CreatorProfileViewProps {
  creator: CreatorProfileData;
  posts: VybePost[];
  followedHandles: string[];
  friendStatus?: 'none' | 'friends' | 'pending_sent' | 'pending_received';
  giftsVisible?: boolean;
  loading?: boolean;
  onBack: () => void;
  onToggleFollowHandle: (handle: string) => void;
  onAddFriend?: (creator: CreatorProfileData) => void;
  onMessageCreator: (creator: {
    uid: string;
    handle: string;
    name: string;
    avatarUrl?: string;
    verified?: boolean;
  }) => void;
  onSendGift?: (handle: string) => void;
  onReportCreator: (handle: string) => void;
  onHideCreator?: (handle: string, name?: string) => void;
  onBlockCreator?: (handle: string, name?: string) => void;
  onJumpToPost: (postId: string) => void;
}

type CreatorContentTab = 'posted' | 'videos' | 'reposts' | 'liked';

export function CreatorProfileView({
  creator,
  posts,
  followedHandles,
  friendStatus = 'none',
  giftsVisible = false,
  loading = false,
  onBack,
  onToggleFollowHandle,
  onAddFriend,
  onMessageCreator,
  onSendGift,
  onReportCreator,
  onHideCreator,
  onBlockCreator,
  onJumpToPost,
}: CreatorProfileViewProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [contentTab, setContentTab] = useState<CreatorContentTab>('posted');

  useEffect(() => {
    setAvatarFailed(false);
    setContentTab('posted');
  }, [creator.uid, creator.avatarUrl]);

  const cleanHandleLower = creator.handle.trim().toLowerCase();

  const isFollowed = useMemo(() => {
    if (followedHandles.some((h) => h.trim().toLowerCase() === cleanHandleLower)) {
      return true;
    }
    const feedMatch = posts.find(
      (p) =>
        p.authorUid === creator.uid ||
        p.handle.trim().toLowerCase() === cleanHandleLower
    );
    if (feedMatch) {
      return Boolean(feedMatch.followed);
    }
    return Boolean(creator.isFollowed);
  }, [followedHandles, posts, creator.uid, creator.isFollowed, cleanHandleLower]);

  const creatorPosts = useMemo(() => {
    const map = new Map<string, VybePost>();
    for (const p of posts) {
      if (
        (p.authorUid === creator.uid ||
          p.handle.trim().toLowerCase() === cleanHandleLower) &&
        p.status === 'published' &&
        !p.isPrivate
      ) {
        map.set(p.id, p);
      }
    }
    for (const p of creator.posts) {
      if (!map.has(p.id) && p.status === 'published' && !p.isPrivate) {
        map.set(p.id, p);
      }
    }
    return Array.from(map.values());
  }, [posts, creator.posts, creator.uid, cleanHandleLower]);

  const creatorVideos = useMemo(
    () => creatorPosts.filter((p) => p.mediaType === 'video' || !p.mediaUrl),
    [creatorPosts]
  );
  const creatorReposts = useMemo(
    () => creatorPosts.filter((p) => Boolean(p.reposted)),
    [creatorPosts]
  );
  const creatorLiked = useMemo(
    () => creatorPosts.filter((p) => Boolean(p.liked)),
    [creatorPosts]
  );

  const visiblePosts =
    contentTab === 'posted'
      ? creatorPosts
      : contentTab === 'videos'
      ? creatorVideos
      : contentTab === 'reposts'
      ? creatorReposts
      : creatorLiked;

  const displayInitials =
    creator.avatarInitials || getInitials(creator.name || creator.handle);
  const showAvatarImg = Boolean(creator.avatarUrl) && !avatarFailed;

  const liveLikesSum = creatorPosts.reduce(
    (sum, p) => sum + Math.max(0, Number(p.likes) || 0),
    0
  );
  const numericLikes = Number(String(creator.likesCount).replace(/[^0-9.]/g, ''));
  const hasSuffixLikes = /[KMB]/i.test(String(creator.likesCount));
  const displayLikes =
    !hasSuffixLikes && !Number.isNaN(numericLikes) && liveLikesSum > numericLikes
      ? formatNumber(liveLikesSum)
      : creator.likesCount || formatNumber(liveLikesSum);

  const locationText = [creator.city, creator.country]
    .filter((v, idx, arr) => Boolean(v && v.trim()) && arr.indexOf(v) === idx)
    .join(' · ');
  const safeWebsite = toSafeHttpUrl(creator.websiteUrl);
  const safeSocial = toSafeHttpUrl(creator.socialLink);

  return (
    <section
      data-testid="creator-profile-view"
      data-creator-uid={creator.uid}
      className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pb-24 lg:pb-8"
    >
      {/* Top Back Navigation Header */}
      <header className="sticky top-0 z-20 bg-[#10101B]/95 backdrop-blur-md border-b border-white/10 px-4 lg:px-8 h-13 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to previous view"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 -ml-1.5 rounded-xl hover:bg-white/10 text-zinc-200 hover:text-vybeCyan transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-xs font-bold">Back</span>
          </button>
          <span className="text-zinc-600">·</span>
          <span className="font-display font-extrabold text-sm text-white truncate">
            {creator.name}
          </span>
          {creator.verified && (
            <VerifiedBadge
              size="sm"
              isOfficial={isOfficialVybeAccount({ uid: creator.uid })}
            />
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onHideCreator && (
            <button
              type="button"
              onClick={() => onHideCreator(creator.handle, creator.name)}
              aria-label={`Hide ${creator.handle}`}
              title="Hide creator from feeds"
              className="w-9 h-9 rounded-xl glass border border-white/10 hover:border-amber-400/50 flex items-center justify-center text-zinc-300 hover:text-amber-300 transition cursor-pointer shrink-0"
            >
              <EyeOff className="w-4 h-4" />
            </button>
          )}
          {onBlockCreator && (
            <button
              type="button"
              onClick={() => onBlockCreator(creator.handle, creator.name)}
              aria-label={`Block ${creator.handle}`}
              title="Block user"
              className="w-9 h-9 rounded-xl glass border border-white/10 hover:border-rose-400/50 flex items-center justify-center text-zinc-300 hover:text-rose-400 transition cursor-pointer shrink-0"
            >
              <ShieldBan className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onReportCreator(creator.handle)}
            aria-label={`Report ${creator.handle}`}
            title="Report creator"
            className="w-9 h-9 rounded-xl glass border border-white/10 hover:border-rose-400/50 flex items-center justify-center text-zinc-300 hover:text-rose-400 transition cursor-pointer shrink-0"
          >
            <Flag className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto">
        {/* Cover Banner */}
        <div className="relative h-36 sm:h-48 w-full overflow-hidden border-b border-white/10 bg-[#151524]">
          {creator.coverUrl ? (
            <img
              src={creator.coverUrl}
              alt={`${creator.name} cover`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-[radial-gradient(circle_at_22%_25%,rgba(160,32,240,0.45),transparent_52%),radial-gradient(circle_at_82%_70%,rgba(0,240,255,0.28),transparent_52%),linear-gradient(145deg,#18122B_0%,#10101B_100%)]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#10101B] via-[#10101B]/25 to-black/20" />
        </div>

        <div className="px-4 lg:px-8">
          {/* Overlapping Circular Avatar & Action Row */}
          <div className="relative -mt-12 sm:-mt-14 flex flex-wrap items-end justify-between gap-3">
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full vybe-gradient-bg p-1 ring-4 ring-[#10101B] shadow-[0_0_24px_rgba(160,32,240,0.3)] shrink-0">
              <div className="w-full h-full rounded-full bg-zinc-900 overflow-hidden flex items-center justify-center font-display font-extrabold text-2xl sm:text-3xl text-white">
                {showAvatarImg ? (
                  <img
                    src={creator.avatarUrl}
                    alt={creator.name}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  displayInitials
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pb-1">
              <button
                type="button"
                onClick={() => onToggleFollowHandle(creator.handle)}
                className={`min-h-[38px] px-5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  isFollowed
                    ? 'bg-white/12 hover:bg-rose-500/20 border border-white/15 hover:border-rose-400/40 text-white'
                    : 'vybe-gradient-bg text-white hover:brightness-110 shadow-md'
                }`}
              >
                {isFollowed ? (
                  <>
                    <UserCheck className="w-3.5 h-3.5 text-vybeCyan" />
                    <span>Following</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Follow</span>
                  </>
                )}
              </button>

              {onAddFriend && (
                <button
                  type="button"
                  disabled={friendStatus === 'friends' || friendStatus === 'pending_sent'}
                  onClick={() => onAddFriend(creator)}
                  className={`min-h-[38px] px-4 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${
                    friendStatus === 'friends'
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300 cursor-default'
                      : friendStatus === 'pending_sent'
                      ? 'bg-white/8 border-white/15 text-zinc-300 cursor-default'
                      : 'glass border-white/15 hover:border-vybeCyan/50 text-white hover:text-vybeCyan cursor-pointer'
                  }`}
                >
                  {friendStatus === 'friends' ? (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Friends</span>
                    </>
                  ) : friendStatus === 'pending_sent' ? (
                    <>
                      <Clock className="w-3.5 h-3.5" />
                      <span>Requested</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5 text-vybeCyan" />
                      <span>Add Friends</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  onMessageCreator({
                    uid: creator.uid,
                    handle: creator.handle,
                    name: creator.name,
                    avatarUrl: creator.avatarUrl,
                    verified: Boolean(creator.verified),
                  })
                }
                className="min-h-[38px] px-4 py-1.5 rounded-xl glass border border-white/12 hover:border-vybeCyan/50 text-xs font-bold text-zinc-100 hover:text-vybeCyan inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Message</span>
              </button>

              {giftsVisible && onSendGift && (
                <button
                  type="button"
                  onClick={() => onSendGift(creator.handle)}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-vybePurple/20 hover:bg-vybePurple/35 border border-vybePurple/40 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Gift className="w-3.5 h-3.5 text-vybePink" />
                  <span>Send Gift</span>
                </button>
              )}
            </div>
          </div>

          {/* Creator Details */}
          <div className="mt-3 space-y-2">
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="font-display font-extrabold text-xl sm:text-2xl text-white">
                  {creator.name}
                </h1>
                {creator.verified && (
                  <VerifiedBadge
                    size="lg"
                    isOfficial={isOfficialVybeAccount({ uid: creator.uid })}
                  />
                )}
              </div>
              <div className="inline-flex items-center gap-1 text-xs font-bold text-vybeCyan mt-0.5">
                <span>{creator.handle}</span>
                {creator.verified && isOfficialVybeAccount({ uid: creator.uid }) && (
                  <VerifiedBadge size="xs" isOfficial />
                )}
              </div>
            </div>

            {creator.bio && (
              <p className="text-xs sm:text-[13px] text-zinc-200 max-w-xl leading-relaxed">
                {creator.bio}
              </p>
            )}

            {(locationText || creator.specialty || safeWebsite || safeSocial) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-400">
                {locationText && (
                  <span className="inline-flex items-center gap-1.5 text-zinc-300">
                    <MapPin className="w-3.5 h-3.5 text-vybePink shrink-0" />
                    <span>{locationText}</span>
                  </span>
                )}
                {creator.specialty && (
                  <span className="inline-flex items-center gap-1.5 text-zinc-300">
                    <Sparkles className="w-3.5 h-3.5 text-vybeCyan shrink-0" />
                    <span>{creator.specialty}</span>
                  </span>
                )}
                {safeWebsite && (
                  <a
                    href={safeWebsite.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-vybeCyan hover:text-white underline-offset-2 hover:underline transition"
                  >
                    <Globe className="w-3.5 h-3.5 shrink-0" />
                    <span>{safeWebsite.label}</span>
                    <ExternalLink className="w-3 h-3 opacity-75 shrink-0" />
                  </a>
                )}
                {safeSocial && (
                  <a
                    href={safeSocial.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-purple-300 hover:text-white underline-offset-2 hover:underline transition"
                  >
                    <Link2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{safeSocial.label}</span>
                    <ExternalLink className="w-3 h-3 opacity-75 shrink-0" />
                  </a>
                )}
              </div>
            )}

            {creator.interests.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {creator.interests.map((interest) => (
                  <span
                    key={interest}
                    className="text-[11px] font-medium text-zinc-300 bg-white/5 border border-white/10 rounded-lg px-2.5 py-0.5"
                  >
                    {interest}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Stats Row (Followers / Following / Likes) */}
          <div className="grid grid-cols-3 gap-2 mt-4 py-2.5 border-y border-white/10">
            <div className="text-center py-1.5">
              <div className="font-display font-extrabold text-base sm:text-lg text-white font-mono tabular-nums">
                {creator.followersCount || '0'}
              </div>
              <div className="text-[11px] text-zinc-400">Followers</div>
            </div>
            <div className="text-center py-1.5 border-x border-white/10">
              <div className="font-display font-extrabold text-base sm:text-lg text-white font-mono tabular-nums">
                {formatNumber(creator.followingCount || 0)}
              </div>
              <div className="text-[11px] text-zinc-400">Following</div>
            </div>
            <div className="text-center py-1.5">
              <div className="font-display font-extrabold text-base sm:text-lg text-white font-mono tabular-nums inline-flex items-center justify-center gap-1">
                <span>{displayLikes}</span>
                <Heart className="w-3.5 h-3.5 text-vybePink fill-vybePink" />
              </div>
              <div className="text-[11px] text-zinc-400">Likes</div>
            </div>
          </div>

          {/* Content Tabs: Posts, Videos, Reposts, Likes */}
          <div className="flex items-center justify-between border-b border-white/10 mt-1">
            <div
              role="tablist"
              aria-label="Creator content tabs"
              className="flex items-center flex-1 overflow-x-auto no-scrollbar"
            >
              {(
                [
                  {
                    id: 'posted' as const,
                    label: 'Posts',
                    count: creatorPosts.length,
                    icon: <Grid3X3 className="w-4 h-4 shrink-0" />,
                  },
                  {
                    id: 'videos' as const,
                    label: 'Videos',
                    count: creatorVideos.length,
                    icon: <Film className="w-4 h-4 shrink-0" />,
                  },
                  {
                    id: 'reposts' as const,
                    label: 'Reposts',
                    count: creatorReposts.length,
                    icon: <Repeat2 className="w-4 h-4 shrink-0" />,
                  },
                  {
                    id: 'liked' as const,
                    label: 'Likes',
                    count: creatorLiked.length,
                    icon: <Heart className="w-4 h-4 shrink-0" />,
                  },
                ] as const
              ).map((t) => {
                const active = contentTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setContentTab(t.id)}
                    className={`relative flex-1 min-w-[74px] py-3 px-2 flex items-center justify-center gap-1.5 text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                      active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                    {t.count > 0 && (
                      <span className="text-[10px] font-mono tabular-nums text-zinc-400">
                        {t.count}
                      </span>
                    )}
                    {active && (
                      <span className="absolute bottom-0 left-3 right-3 h-[2.5px] rounded-full bg-vybeCyan" />
                    )}
                  </button>
                );
              })}
            </div>
            {loading && (
              <span className="text-[11px] text-zinc-400 pl-2 shrink-0">Loading…</span>
            )}
          </div>

          {/* Creator Posts Section */}
          <div className="mt-3">
            {visiblePosts.length === 0 ? (
              <div className="py-12 text-center rounded-2xl bg-card/40 border border-white/10">
                <div className="text-xs font-semibold text-zinc-400">
                  {contentTab === 'reposts'
                    ? 'No reposted Vybes from this creator yet'
                    : contentTab === 'liked'
                    ? 'No public liked Vybes visible here'
                    : contentTab === 'videos'
                    ? 'No public videos posted yet'
                    : 'No public Vybes posted yet'}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                {visiblePosts.map((post) => {
                  const theme = VIBE_THEMES[post.themeIndex % VIBE_THEMES.length];
                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => onJumpToPost(post.id)}
                      className="relative aspect-[3/4] rounded-xl overflow-hidden border border-white/10 hover:border-vybeCyan/60 p-2.5 flex flex-col justify-between text-left cursor-pointer group transition select-none"
                      style={{ background: theme.gradient }}
                    >
                      {post.mediaUrl &&
                        (post.mediaType === 'video' ? (
                          <video
                            src={post.mediaUrl}
                            poster={post.posterUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-500"
                          />
                        ) : (
                          <img
                            src={post.mediaUrl}
                            alt={post.visualTag}
                            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-500"
                          />
                        ))}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/25" />

                      <div className="relative z-10 flex items-start justify-between gap-1 w-full">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-white/90 truncate">
                          {post.mediaType === 'image' ? (
                            <ImageIcon className="w-3 h-3 text-vybeCyan shrink-0" />
                          ) : (
                            <Film className="w-3 h-3 text-vybePink shrink-0" />
                          )}
                          <span className="truncate">
                            {post.visualTag.split('·')[0].trim()}
                          </span>
                        </span>
                      </div>

                      <div className="relative z-10 w-full">
                        <p className="text-[11px] text-white font-medium line-clamp-2 leading-snug mb-1.5">
                          {post.caption}
                        </p>
                        <div className="flex items-center justify-between text-[11px] font-bold font-mono tabular-nums">
                          <span className="text-vybeCyan flex items-center gap-1">
                            <Play className="w-3 h-3 fill-vybeCyan" />
                            <span>{formatNumber(post.views || post.likes)}</span>
                          </span>
                          <span className="text-zinc-300 flex items-center gap-1">
                            <Heart className="w-3 h-3 text-vybePink fill-vybePink" />
                            <span>{formatNumber(post.likes)}</span>
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
