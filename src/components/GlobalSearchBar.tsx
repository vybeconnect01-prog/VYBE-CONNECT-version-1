import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Hash,
  MessageCircle,
  Music2,
  Search,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { VerifiedBadge } from './VerifiedBadge';
import { isOfficialVybeAccount } from '../utils/verification';
import { isLikelyFirebaseUid } from '../utils/conversation';
import { searchUsersInFirestore } from '../lib/vybeFirestore';
import { TOP_CREATORS, TRENDING_HASHTAGS, TRENDING_SOUNDS } from '../data/seedData';
import {
  CommunityItem,
  FriendUserSummary,
  MatchCandidate,
  StoredPlatformSound,
  VybePost,
} from '../types/vybe';

export type SearchFilter = 'all' | 'music' | 'users' | 'hashtags' | 'communities';

export interface SearchUserSelectionMeta {
  uid?: string;
  handle: string;
  name: string;
  avatarUrl?: string;
  verified?: boolean;
  isOfficialAccount?: boolean;
}

interface GlobalSearchBarProps {
  open: boolean;
  query: string;
  initialFilter?: SearchFilter;
  currentUserUid?: string | null;
  onQueryChange: (q: string) => void;
  onClose: () => void;
  posts: VybePost[];
  communities: CommunityItem[];
  candidates: MatchCandidate[];
  storedSounds?: StoredPlatformSound[];
  blockedHandles?: string[];
  followedHandles?: string[];
  getAuthToken?: () => Promise<string | null>;
  onRecordSearchQuery?: (q: string) => void;
  onSelectUser: (handle: string, userMeta?: SearchUserSelectionMeta) => void;
  onToggleFollowHandle?: (handle: string) => void;
  onOpenChatWithUser?: (target: SearchUserSelectionMeta) => void;
  onSelectHashtag: (tag: string) => void;
  onSelectCommunity: (communityId: string) => void;
  onSelectMusic?: (query: string) => void;
  onOpenDiscover: (query: string) => void;
}

interface UnifiedUserItem {
  uid?: string;
  handle: string;
  name: string;
  initials: string;
  avatarUrl?: string;
  subtitle: string;
  verified?: boolean;
  isOfficialAccount?: boolean;
  isFollowed?: boolean;
  allowChat?: boolean;
}

interface UnifiedHashtagItem {
  tag: string;
  meta: string;
  desc: string;
}

function getUserInitials(nameOrHandle: string): string {
  const clean = String(nameOrHandle || '').replace(/^@/, '').trim();
  if (!clean) return 'VC';
  const parts = clean.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

export function GlobalSearchBar({
  open,
  query,
  initialFilter = 'all',
  currentUserUid = null,
  onQueryChange,
  onClose,
  posts,
  communities,
  candidates,
  storedSounds = [],
  blockedHandles = [],
  followedHandles = [],
  getAuthToken,
  onRecordSearchQuery,
  onSelectUser,
  onToggleFollowHandle,
  onOpenChatWithUser,
  onSelectHashtag,
  onSelectCommunity,
  onSelectMusic,
  onOpenDiscover,
}: GlobalSearchBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);
  const [filter, setFilter] = useState<SearchFilter>(initialFilter);
  const [remoteUsers, setRemoteUsers] = useState<FriendUserSummary[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setFilter(initialFilter);
      setSearchError(null);
      const id = window.setTimeout(() => inputRef.current?.focus(), 40);
      wasOpenRef.current = true;
      return () => window.clearTimeout(id);
    }
    wasOpenRef.current = open;
  }, [open, initialFilter]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const trimmed = query.trim();
    setSearchingUsers(true);
    setSearchError(null);
    const timer = window.setTimeout(async () => {
      try {
        const token = getAuthToken ? await getAuthToken().catch(() => null) : null;
        const [srvOutcome, fsOutcome] = await Promise.allSettled([
          fetch(
            `/api/users/search?q=${encodeURIComponent(trimmed)}&limit=24`,
            token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
          ).then(async (res) => (res.ok ? ((await res.json()) as { users?: FriendUserSummary[] }).users ?? [] : null)),
          currentUserUid ? searchUsersInFirestore(trimmed, currentUserUid) : Promise.resolve([]),
        ]);
        if (!cancelled) {
          const srvList = srvOutcome.status === 'fulfilled' ? srvOutcome.value : null;
          const fsList = fsOutcome.status === 'fulfilled' ? fsOutcome.value : [];
          if (srvList === null && fsList.length === 0) {
            setRemoteUsers([]);
            setSearchError('Could not load user directory. Check your connection and retry.');
          } else {
            const byKey = new Map<string, FriendUserSummary>();
            for (const item of [...(srvList ?? []), ...fsList]) {
              const handleKey = item.handle.trim().toLowerCase().replace(/^@+/, '');
              const uidKey = isLikelyFirebaseUid(item.uid) ? `uid:${item.uid}` : '';
              const mapKey = uidKey || `h:${handleKey}`;
              const prev = byKey.get(mapKey);
              if (!prev) {
                byKey.set(mapKey, item);
              } else {
                byKey.set(mapKey, {
                  ...prev,
                  ...item,
                  uid: isLikelyFirebaseUid(prev.uid) ? prev.uid : item.uid,
                  avatarUrl: prev.avatarUrl || item.avatarUrl,
                  verified: Boolean(prev.verified || item.verified),
                  isOfficialAccount: Boolean(prev.isOfficialAccount || item.isOfficialAccount),
                });
              }
            }
            setRemoteUsers(Array.from(byKey.values()));
            setSearchError(null);
          }
        }
      } catch {
        if (!cancelled) {
          setRemoteUsers([]);
          setSearchError('Unable to search users right now. Please try again.');
        }
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, currentUserUid, getAuthToken, retryNonce]);

  const blockedSet = useMemo(
    () => new Set(blockedHandles.map((h) => h.trim().toLowerCase().replace(/^@+/, ''))),
    [blockedHandles]
  );

  const followedSet = useMemo(
    () => new Set(followedHandles.map((h) => h.trim().toLowerCase().replace(/^@+/, ''))),
    [followedHandles]
  );

  const allUsers = useMemo<UnifiedUserItem[]>(() => {
    const map = new Map<string, UnifiedUserItem>();

    for (const u of remoteUsers) {
      const key = u.handle.trim().toLowerCase().replace(/^@+/, '');
      if (!key || blockedSet.has(key)) continue;
      const allowMessages =
        (u as FriendUserSummary & { allowMessagesFrom?: string }).allowMessagesFrom !== 'nobody';
      map.set(key, {
        uid: u.uid,
        handle: u.handle,
        name: u.name,
        initials: u.initials || getUserInitials(u.name || u.handle),
        avatarUrl: u.avatarUrl,
        subtitle: u.bio || u.city || 'Vybe Connect user',
        verified: Boolean(u.verified),
        isOfficialAccount: Boolean(u.isOfficialAccount || isOfficialVybeAccount({ uid: u.uid })),
        isFollowed: followedSet.has(key) || Boolean(u.isFollowed),
        allowChat: allowMessages,
      });
    }

    for (const c of TOP_CREATORS) {
      const key = c.handle.toLowerCase().replace(/^@+/, '');
      if (blockedSet.has(key)) continue;
      const prev = map.get(key);
      const resolvedUid = prev?.uid || c.uid;
      map.set(key, {
        uid: resolvedUid,
        handle: prev?.handle || c.handle,
        name: prev?.name || c.name,
        initials: prev?.initials || c.initials,
        avatarUrl: prev?.avatarUrl,
        subtitle: prev?.subtitle || `${c.specialty} · 💎 ${c.diamonds}`,
        verified: prev !== undefined ? Boolean(prev.verified) : Boolean(c.verified),
        isOfficialAccount: Boolean(
          prev?.isOfficialAccount || c.isOfficialAccount || isOfficialVybeAccount({ uid: resolvedUid })
        ),
        isFollowed: followedSet.has(key) || prev?.isFollowed,
        allowChat: prev?.allowChat ?? true,
      });
    }

    for (const m of candidates) {
      const key = m.handle.toLowerCase().replace(/^@+/, '');
      if (m.status === 'blocked' || blockedSet.has(key)) continue;
      const candAvatar = (m as MatchCandidate & { avatarUrl?: string }).avatarUrl;
      if (!map.has(key)) {
        map.set(key, {
          uid: m.uid,
          handle: m.handle,
          name: m.name,
          initials: m.initials,
          avatarUrl: candAvatar,
          subtitle: `${m.city} · ${m.interests.slice(0, 2).join(', ')}`,
          verified: Boolean(m.verified),
          isOfficialAccount: Boolean(m.isOfficialAccount || isOfficialVybeAccount({ uid: m.uid })),
          isFollowed: followedSet.has(key),
          allowChat: true,
        });
      } else if (candAvatar && !map.get(key)?.avatarUrl) {
        const prev = map.get(key)!;
        map.set(key, { ...prev, avatarUrl: candAvatar });
      }
    }

    for (const p of posts) {
      const key = p.handle.toLowerCase().replace(/^@+/, '');
      if (p.status !== 'published' || blockedSet.has(key)) continue;
      if (!map.has(key)) {
        map.set(key, {
          uid: p.authorUid,
          handle: p.handle,
          name: p.authorName,
          initials: p.avatarInitials,
          avatarUrl: p.authorAvatarUrl,
          subtitle: `${p.category} creator`,
          verified: Boolean(p.verified),
          isOfficialAccount: isOfficialVybeAccount({ uid: p.authorUid }),
          isFollowed: followedSet.has(key) || p.followed,
          allowChat: true,
        });
      } else if (p.authorAvatarUrl && !map.get(key)?.avatarUrl) {
        const prev = map.get(key)!;
        const sameUid = !prev.uid || !p.authorUid || prev.uid === p.authorUid;
        map.set(key, {
          ...prev,
          avatarUrl: p.authorAvatarUrl,
          verified: sameUid ? Boolean(prev.verified || p.verified) : Boolean(prev.verified),
          isFollowed: followedSet.has(key) || p.followed || prev.isFollowed,
        });
      }
    }

    return Array.from(map.values());
  }, [remoteUsers, candidates, posts, blockedSet, followedSet]);

  const allHashtags = useMemo<UnifiedHashtagItem[]>(() => {
    const map = new Map<string, UnifiedHashtagItem>();

    for (const t of TRENDING_HASHTAGS) {
      map.set(t.tag.toLowerCase(), {
        tag: t.tag,
        meta: t.views,
        desc: t.desc,
      });
    }

    for (const p of posts) {
      if (p.status !== 'published') continue;
      for (const tag of p.hashtags) {
        const key = tag.toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            tag,
            meta: p.category,
            desc: `Featured in ${p.handle}'s Vybe`,
          });
        }
      }
    }

    return Array.from(map.values());
  }, [posts]);

  const q = query.trim().toLowerCase();
  const qNoAt = q.replace(/^@/, '');

  const matchedUsers = useMemo(
    () =>
      allUsers.filter((u) => {
        if (!q) return true;
        const hLower = u.handle.toLowerCase();
        const hNoAt = hLower.replace(/^@/, '');
        return (
          u.name.toLowerCase().includes(q) ||
          u.name.toLowerCase().includes(qNoAt) ||
          hLower.includes(q) ||
          hNoAt.includes(qNoAt) ||
          u.subtitle.toLowerCase().includes(q)
        );
      }),
    [allUsers, q, qNoAt]
  );

  const matchedHashtags = useMemo(
    () =>
      allHashtags.filter(
        (h) =>
          !q ||
          h.tag.toLowerCase().includes(q) ||
          h.desc.toLowerCase().includes(q)
      ),
    [allHashtags, q]
  );

  const matchedCommunities = useMemo(
    () =>
      communities.filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
      ),
    [communities, q]
  );

  const matchedMusic = useMemo(() => {
    const items = [
      ...storedSounds
        .filter((s) => s.moderationStatus !== 'removed')
        .map((s) => ({
          id: s.id,
          title: s.title,
          artist: s.artist || s.uploaderHandle,
          genre: s.genre || 'Music',
        })),
      ...TRENDING_SOUNDS.map((s) => ({
        id: s.id,
        title: s.title,
        artist: s.artist || 'Vybe Creator',
        genre: s.genre || 'Music',
      })),
    ];
    return items.filter(
      (m) =>
        !q ||
        m.title.toLowerCase().includes(q) ||
        m.artist.toLowerCase().includes(q) ||
        m.genre.toLowerCase().includes(q)
    );
  }, [storedSounds, q]);

  if (!open) return null;

  const showMusic = filter === 'all' || filter === 'music';
  const showUsers = filter === 'all' || filter === 'users';
  const showHashtags = filter === 'all' || filter === 'hashtags';
  const showCommunities = filter === 'all' || filter === 'communities';

  const totalVisible =
    (showMusic ? matchedMusic.length : 0) +
    (showUsers ? matchedUsers.length : 0) +
    (showHashtags ? matchedHashtags.length : 0) +
    (showCommunities ? matchedCommunities.length : 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) return;
    onRecordSearchQuery?.(cleaned);
    // Keep search results in view cleanly instead of redirecting to an unrelated page.
    // If the user explicitly typed an exact @handle match, open that profile directly.
    const normalized = cleaned.replace(/^@/, '').toLowerCase();
    const exactUser = matchedUsers.find(
      (u) => u.handle.replace(/^@/, '').toLowerCase() === normalized
    );
    if (exactUser) {
      onSelectUser(exactUser.handle, {
        uid: exactUser.uid,
        handle: exactUser.handle,
        name: exactUser.name,
        avatarUrl: exactUser.avatarUrl,
        verified: exactUser.verified,
        isOfficialAccount: exactUser.isOfficialAccount,
      });
      onClose();
      return;
    }
    if (matchedUsers.length > 0 && filter === 'all') {
      setFilter('users');
    }
    inputRef.current?.blur();
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Top Search Bar + Results Dropdown */}
      <div
        className="fixed top-0 left-0 right-0 lg:left-56 z-50 bg-[#0B0B0F] border-b border-white/15 shadow-2xl pt-[env(safe-area-inset-top)]"
        role="dialog"
        aria-modal="true"
        aria-label="Platform search"
      >
        <div className="max-w-3xl mx-auto px-4 py-3 space-y-2.5">
          {/* Toggleable Search Input Field */}
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-vybeCyan absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                enterKeyHint="search"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder={
                  filter === 'users'
                    ? 'Search users by @username or display name...'
                    : 'Search users by @username or name, #hashtags, music...'
                }
                className="w-full bg-[#15151D] border border-white/15 focus:border-vybeCyan rounded-xl py-2.5 pl-10 pr-9 text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none transition"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    onQueryChange('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search query"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="submit"
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-vybePurple text-white font-extrabold text-xs hover:brightness-110 transition cursor-pointer shrink-0"
            >
              Search
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </form>

          {/* Category Tabs: All | Users | Music | Hashtags | Communities */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'users', label: `Users (${matchedUsers.length})` },
                { id: 'music', label: `Music (${matchedMusic.length})` },
                { id: 'hashtags', label: `Hashtags (${matchedHashtags.length})` },
                {
                  id: 'communities',
                  label: `Communities (${matchedCommunities.length})`,
                },
              ] as { id: SearchFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                  filter === tab.id
                    ? 'bg-vybePurple text-white'
                    : 'bg-white/5 text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {searchError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 flex items-center justify-between gap-2 text-xs text-rose-200">
              <span>{searchError}</span>
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-[11px] font-bold text-white cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* Categorized Results */}
          <div className="max-h-[60vh] overflow-y-auto no-scrollbar divide-y divide-white/8 pt-1">
            {totalVisible === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-400">
                {searchingUsers
                  ? 'Searching registered users...'
                  : filter === 'users'
                  ? `No registered users match "${query}".`
                  : `No users, music, hashtags, or communities match "${query}".`}
              </div>
            ) : (
              <>
                {showUsers && matchedUsers.length > 0 && (
                  <div className="py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold text-zinc-400 uppercase tracking-wider px-1">
                      <span className="inline-flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-vybeCyan" />
                        <span>Users &amp; Creators</span>
                      </span>
                      {searchingUsers && (
                        <span className="text-[10px] font-normal text-zinc-500 normal-case">
                          Refreshing directory...
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {matchedUsers.slice(0, filter === 'users' ? 24 : 6).map((u) => {
                        const showAvatar =
                          Boolean(u.avatarUrl) && !failedAvatars[u.handle.toLowerCase()];
                        return (
                          <div
                            key={u.handle}
                            className="w-full p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 hover:border-vybeCyan/40 flex items-center gap-2 transition"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onRecordSearchQuery?.(u.handle);
                                onSelectUser(u.handle, {
                                  uid: u.uid,
                                  handle: u.handle,
                                  name: u.name,
                                  avatarUrl: u.avatarUrl,
                                  verified: u.verified,
                                  isOfficialAccount: u.isOfficialAccount,
                                });
                                onClose();
                              }}
                              className="min-w-0 flex-1 flex items-center gap-2.5 text-left cursor-pointer"
                            >
                              <div className="w-10 h-10 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                                <div className="w-full h-full rounded-full bg-zinc-900 overflow-hidden flex items-center justify-center text-[11px] font-bold text-white">
                                  {showAvatar ? (
                                    <img
                                      src={u.avatarUrl}
                                      alt={u.name}
                                      referrerPolicy="no-referrer"
                                      onError={() =>
                                        setFailedAvatars((prev) => ({
                                          ...prev,
                                          [u.handle.toLowerCase()]: true,
                                        }))
                                      }
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    u.initials
                                  )}
                                </div>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="text-xs font-bold text-white truncate">
                                    {u.name}
                                  </span>
                                  {u.verified && (
                                    <VerifiedBadge size="xs" isOfficial={Boolean(u.isOfficialAccount)} />
                                  )}
                                </div>
                                <div className="text-[11px] text-vybeCyan truncate">
                                  {u.handle}
                                </div>
                                <div className="text-[10px] text-zinc-400 truncate">
                                  {u.subtitle}
                                </div>
                              </div>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              {onToggleFollowHandle && (
                                <button
                                  type="button"
                                  onClick={() => onToggleFollowHandle(u.handle)}
                                  aria-label={
                                    u.isFollowed ? `Unfollow ${u.handle}` : `Follow ${u.handle}`
                                  }
                                  className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                                    u.isFollowed
                                      ? 'bg-white/10 text-zinc-200 hover:bg-white/15'
                                      : 'bg-vybePurple text-white hover:brightness-110'
                                  }`}
                                >
                                  {u.isFollowed ? (
                                    <>
                                      <Check className="w-3 h-3 text-vybeCyan" />
                                      <span>Following</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserPlus className="w-3 h-3" />
                                      <span>Follow</span>
                                    </>
                                  )}
                                </button>
                              )}
                              {onOpenChatWithUser && u.allowChat && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onOpenChatWithUser({
                                      uid: u.uid,
                                      handle: u.handle,
                                      name: u.name,
                                      avatarUrl: u.avatarUrl,
                                      verified: u.verified,
                                      isOfficialAccount: u.isOfficialAccount,
                                    });
                                    onClose();
                                  }}
                                  aria-label={`Message ${u.handle}`}
                                  title={`Message ${u.handle}`}
                                  className="w-7 h-7 rounded-lg bg-white/8 hover:bg-vybeCyan/20 text-zinc-300 hover:text-vybeCyan flex items-center justify-center cursor-pointer transition"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {showMusic && matchedMusic.length > 0 && (
                  <div className="py-2.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-400 uppercase tracking-wider px-1">
                      <Music2 className="w-3.5 h-3.5 text-vybePink" />
                      <span>Music &amp; Sounds</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {matchedMusic.slice(0, filter === 'music' ? 12 : 4).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (query.trim()) onRecordSearchQuery?.(query.trim());
                            if (onSelectMusic) {
                              onSelectMusic(m.title);
                            } else {
                              onOpenDiscover(m.title);
                            }
                            onClose();
                          }}
                          className="w-full text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 hover:border-vybeCyan/40 flex items-center justify-between gap-2 transition cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {m.title}
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                              {m.artist}
                            </div>
                          </div>
                          <span className="text-[10px] font-semibold text-vybePink shrink-0">
                            {m.genre}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {showHashtags && matchedHashtags.length > 0 && (
                  <div className="py-2.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-400 uppercase tracking-wider px-1">
                      <Hash className="w-3.5 h-3.5 text-vybeCyan" />
                      <span>Hashtags</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {matchedHashtags
                        .slice(0, filter === 'hashtags' ? 12 : 4)
                        .map((h) => (
                          <button
                            key={h.tag}
                            type="button"
                            onClick={() => {
                              onRecordSearchQuery?.(h.tag);
                              onSelectHashtag(h.tag);
                              onClose();
                            }}
                            className="w-full text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 hover:border-vybeCyan/40 flex items-center justify-between gap-2 transition cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-vybeCyan truncate">
                                {h.tag}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                                {h.desc}
                              </div>
                            </div>
                            <span className="text-[10px] font-mono text-zinc-300 shrink-0">
                              {h.meta}
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                {showCommunities && matchedCommunities.length > 0 && (
                  <div className="py-2.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-400 uppercase tracking-wider px-1">
                      <Users className="w-3.5 h-3.5 text-vybeCyan" />
                      <span>Communities</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {matchedCommunities
                        .slice(0, filter === 'communities' ? 12 : 4)
                        .map((comm) => (
                          <button
                            key={comm.id}
                            type="button"
                            onClick={() => {
                              onRecordSearchQuery?.(comm.name);
                              onSelectCommunity(comm.id);
                              onClose();
                            }}
                            className="w-full text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 hover:border-vybeCyan/40 flex items-center justify-between gap-2 transition cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {comm.name}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                                {comm.category} · {comm.membersCount.toLocaleString()}{' '}
                                members
                              </div>
                            </div>
                            <span className="text-[10px] font-semibold text-vybeCyan capitalize shrink-0">
                              {comm.visibility}
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer Quick Discover Link */}
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-zinc-500">
              Press <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">Esc</kbd> to close
            </span>
            <button
              type="button"
              onClick={() => {
                if (query.trim()) onRecordSearchQuery?.(query.trim());
                onOpenDiscover(query.trim());
                onClose();
              }}
              className="text-vybeCyan font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>View all results in Discover →</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
