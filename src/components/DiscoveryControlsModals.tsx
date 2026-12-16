import React, { useEffect, useState } from 'react';
import {
  Clock,
  EyeOff,
  Film,
  History,
  Lock,
  Music2,
  PauseCircle,
  Play,
  PlayCircle,
  RotateCcw,
  ShieldBan,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { COMMUNITY_CATEGORIES } from '../data/seedData';
import {
  DiscoveryFeedbackAction,
  DiscoveryPreferencesState,
  UserContentFeedbackRecord,
  WatchHistoryEntry,
} from '../types/vybe';

const DISCOVERY_MUSIC_GENRES = [
  'Afrobeats',
  'Amapiano',
  'Gengetone',
  'Afro-Pop',
  'Hip-Hop',
  'R&B',
  'Gospel',
  'Kizomba',
  'Acoustic',
  'Electronic',
];

function formatWatchDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${rem}s`;
}

function formatWatchedTimestamp(iso: string): string {
  if (!iso) return 'Recently';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recently';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/* ================= 1. PRIVATE WATCH HISTORY MODAL ================= */

interface WatchHistoryModalProps {
  open: boolean;
  entries: WatchHistoryEntry[];
  total: number;
  loading?: boolean;
  paused: boolean;
  isAuthenticated: boolean;
  onClose: () => void;
  onTogglePaused: (paused: boolean) => void;
  onJumpToPost: (postId: string, entry?: WatchHistoryEntry) => void;
  onOpenCreatorByHandle?: (handle: string) => void;
  onDeleteEntry: (entryId: string) => void;
  onClearAll: () => void;
  onOpenAuth?: () => void;
}

export function WatchHistoryModal({
  open,
  entries,
  total,
  loading = false,
  paused,
  isAuthenticated,
  onClose,
  onTogglePaused,
  onJumpToPost,
  onOpenCreatorByHandle,
  onDeleteEntry,
  onClearAll,
  onOpenAuth,
}: WatchHistoryModalProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!open) setConfirmClear(false);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Private Watch History"
    >
      <div className="w-full sm:max-w-xl max-h-[88vh] bg-[#11111B] border border-white/15 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-vybeCyan/15 border border-vybeCyan/30 flex items-center justify-center shrink-0">
              <History className="w-4.5 h-4.5 text-vybeCyan" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display font-extrabold text-sm sm:text-base text-white truncate">
                  Watch History
                </h2>
                <span className="text-[10px] font-mono text-vybeCyan tabular-nums">
                  {total}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 flex items-center gap-1 truncate">
                <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>Private to your account · Never visible to others</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Watch History"
            className="w-9 h-9 min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Tracking Toggle + Clear All Strip */}
        <div className="px-4 py-2.5 bg-white/[0.02] border-b border-white/8 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={!paused}
              aria-label="Toggle Watch History tracking"
              onClick={() => onTogglePaused(!paused)}
              className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                !paused ? 'bg-vybeCyan' : 'bg-white/15'
              }`}
            >
              <span
                className={`block w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                  !paused ? 'translate-x-5.5' : 'translate-x-1'
                }`}
              />
            </button>
            <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
              {paused ? (
                <>
                  <PauseCircle className="w-3.5 h-3.5 text-amber-300" />
                  <span>Watch history paused</span>
                </>
              ) : (
                <>
                  <PlayCircle className="w-3.5 h-3.5 text-vybeCyan" />
                  <span>Recording watch history</span>
                </>
              )}
            </span>
          </div>

          {entries.length > 0 && (
            confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-200 text-[11px] font-bold cursor-pointer"
                >
                  Confirm Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-1.5 min-h-[34px] rounded-lg bg-white/8 text-zinc-300 text-[11px] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-white/[0.06] hover:bg-rose-500/15 text-zinc-200 hover:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear History</span>
              </button>
            )
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-2.5">
          {!isAuthenticated && entries.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <History className="w-8 h-8 text-vybeCyan mx-auto" />
              <div className="text-sm font-bold text-white">Sign in to sync Watch History</div>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                Your watched videos, completion signals, and resume history stay strictly private to your account across devices.
              </p>
              {onOpenAuth && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth();
                  }}
                  className="px-4 py-2 min-h-[40px] rounded-xl bg-vybePurple text-white text-xs font-extrabold cursor-pointer"
                >
                  Sign In
                </button>
              )}
            </div>
          ) : loading ? (
            <div className="py-12 text-center text-xs text-zinc-400">
              Loading your private watch history...
            </div>
          ) : entries.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Film className="w-8 h-8 text-zinc-500 mx-auto" />
              <div className="text-sm font-bold text-white">No watched videos yet</div>
              <p className="text-xs text-zinc-400 max-w-xs mx-auto">
                {paused
                  ? 'Watch history is paused. Toggle tracking on above to record videos you watch.'
                  : 'Videos you watch on the For You feed will appear here for easy replay.'}
              </p>
            </div>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-2xl bg-white/[0.03] border border-white/8 hover:border-vybeCyan/35 p-2.5 flex items-center gap-3 transition"
              >
                <button
                  type="button"
                  onClick={() => {
                    onJumpToPost(entry.postId, entry);
                    onClose();
                  }}
                  aria-label={`Watch ${entry.caption || entry.creatorHandle} again`}
                  className="relative w-16 h-20 rounded-xl overflow-hidden bg-gradient-to-br from-[#23143F] via-[#121224] to-[#0B0B14] shrink-0 group cursor-pointer"
                >
                  {entry.posterUrl || (entry.mediaType === 'image' && entry.mediaUrl) ? (
                    <img
                      src={entry.posterUrl || entry.mediaUrl}
                      alt={entry.caption || entry.creatorHandle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Play className="w-5 h-5 text-white/80" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/25 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                    <Play className="w-5 h-5 text-white fill-white" />
                  </div>
                </button>

                <div className="min-w-0 flex-1 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToPost(entry.postId, entry);
                      onClose();
                    }}
                    className="text-left w-full cursor-pointer group"
                  >
                    <p className="text-xs font-semibold text-white group-hover:text-vybeCyan line-clamp-2 leading-snug">
                      {entry.caption || 'Watched Vybe video'}
                    </p>
                  </button>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenCreatorByHandle?.(entry.creatorHandle);
                        onClose();
                      }}
                      className="font-bold text-vybeCyan hover:underline cursor-pointer"
                    >
                      {entry.creatorHandle}
                    </button>
                    <span className="text-zinc-500">·</span>
                    <span className="text-zinc-400">{entry.category}</span>
                    {entry.completed && (
                      <>
                        <span className="text-zinc-500">·</span>
                        <span className="text-emerald-400 font-semibold">Watched full</span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[10px] text-zinc-400 font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatWatchedTimestamp(entry.watchedAt)}
                    </span>
                    {entry.durationSec > 0 && (
                      <>
                        <span>·</span>
                        <span>{formatWatchDuration(entry.durationSec)}</span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteEntry(entry.id)}
                  aria-label={`Remove ${entry.caption || entry.creatorHandle} from watch history`}
                  title="Remove from watch history"
                  className="w-9 h-9 min-h-[44px] min-w-[44px] rounded-xl hover:bg-rose-500/15 flex items-center justify-center text-zinc-400 hover:text-rose-300 cursor-pointer transition shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ================= 2. DISCOVERY PREFERENCES & FEEDBACK MODAL ================= */

interface DiscoveryPreferencesModalProps {
  open: boolean;
  preferences: DiscoveryPreferencesState;
  feedbackList: UserContentFeedbackRecord[];
  busy?: boolean;
  onClose: () => void;
  onSavePreferences: (patch: Partial<DiscoveryPreferencesState>) => Promise<void> | void;
  onResetRecommendations: () => Promise<void> | void;
  onClearWatchHistory: () => Promise<void> | void;
  onRemoveFeedback: (item: {
    id?: string;
    targetHandle?: string;
    action: DiscoveryFeedbackAction;
  }) => Promise<void> | void;
}

export function DiscoveryPreferencesModal({
  open,
  preferences,
  feedbackList,
  busy = false,
  onClose,
  onSavePreferences,
  onResetRecommendations,
  onClearWatchHistory,
  onRemoveFeedback,
}: DiscoveryPreferencesModalProps) {
  const [topics, setTopics] = useState<string[]>(preferences.preferredTopics);
  const [genres, setGenres] = useState<string[]>(preferences.preferredGenres);
  const [city, setCity] = useState<string>(preferences.preferredCity);
  const [discoveryEnabled, setDiscoveryEnabled] = useState<boolean>(
    preferences.discoveryEnabled
  );
  const [watchHistoryPaused, setWatchHistoryPaused] = useState<boolean>(
    preferences.watchHistoryPaused
  );
  const [showInMatch, setShowInMatch] = useState<boolean>(preferences.showInMatch);
  const [matchGoal, setMatchGoal] = useState<DiscoveryPreferencesState['matchGoal']>(
    preferences.matchGoal
  );
  const [locationScope, setLocationScope] = useState<
    DiscoveryPreferencesState['locationScope']
  >(preferences.locationScope);

  useEffect(() => {
    if (!open) return;
    setTopics(preferences.preferredTopics);
    setGenres(preferences.preferredGenres);
    setCity(preferences.preferredCity);
    setDiscoveryEnabled(preferences.discoveryEnabled);
    setWatchHistoryPaused(preferences.watchHistoryPaused);
    setShowInMatch(preferences.showInMatch);
    setMatchGoal(preferences.matchGoal);
    setLocationScope(preferences.locationScope);
  }, [open, preferences]);

  if (!open) return null;

  const toggleItem = (list: string[], value: string): string[] =>
    list.includes(value) ? list.filter((i) => i !== value) : [...list, value];

  const hiddenAndBlocked = feedbackList.filter(
    (f) => f.action === 'hide_creator' || f.action === 'block'
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSavePreferences({
      preferredTopics: topics,
      preferredGenres: genres,
      preferredCity: city.trim(),
      discoveryEnabled,
      watchHistoryPaused,
      showInMatch,
      matchGoal,
      locationScope,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Manage Discovery Preferences"
    >
      <form
        onSubmit={(e) => void handleSave(e)}
        className="w-full sm:max-w-2xl max-h-[90vh] bg-[#11111B] border border-white/15 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-vybePurple/20 border border-vybePurple/40 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4.5 h-4.5 text-vybeCyan" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-sm sm:text-base text-white">
                Manage Discovery Preferences
              </h2>
              <p className="text-[11px] text-zinc-400">
                Tune For You topics, music genres, match goals, and privacy controls
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Discovery Preferences"
            className="w-9 h-9 min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-5">
          {/* Privacy & Personalization Switches */}
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 divide-y divide-white/8">
            <div className="p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-vybeCyan" />
                  <span>Personalized Recommendations</span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Use interests, watch signals, and music preferences to rank For You &amp; Discover
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={discoveryEnabled}
                aria-label="Toggle Personalized Recommendations"
                onClick={() => setDiscoveryEnabled((v) => !v)}
                className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                  discoveryEnabled ? 'bg-vybeCyan' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                    discoveryEnabled ? 'translate-x-5.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-white">Record Watch History</div>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Keep a private history of videos you watch and improve feed relevance
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={!watchHistoryPaused}
                aria-label="Toggle Record Watch History"
                onClick={() => setWatchHistoryPaused((v) => !v)}
                className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                  !watchHistoryPaused ? 'bg-vybeCyan' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                    !watchHistoryPaused ? 'translate-x-5.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-white">Appear in Match Discovery</div>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Allow other creators with shared interests to discover your public Match card
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={showInMatch}
                aria-label="Toggle Appear in Match Discovery"
                onClick={() => setShowInMatch((v) => !v)}
                className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                  showInMatch ? 'bg-vybeCyan' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                    showInMatch ? 'translate-x-5.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Match Goal & Location Scope */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="disc-match-goal"
                className="block text-[11px] font-bold text-zinc-300 mb-1"
              >
                Match Focus
              </label>
              <select
                id="disc-match-goal"
                value={matchGoal}
                onChange={(e) =>
                  setMatchGoal(e.target.value as DiscoveryPreferencesState['matchGoal'])
                }
                className="w-full bg-white/[0.04] border border-white/12 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              >
                <option value="all">Creators &amp; Friends</option>
                <option value="creators">Creators</option>
                <option value="friends">Friends</option>
                <option value="collab">Collaborations</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="disc-location-scope"
                className="block text-[11px] font-bold text-zinc-300 mb-1"
              >
                Location Scope
              </label>
              <select
                id="disc-location-scope"
                value={locationScope}
                onChange={(e) =>
                  setLocationScope(
                    e.target.value as DiscoveryPreferencesState['locationScope']
                  )
                }
                className="w-full bg-white/[0.04] border border-white/12 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              >
                <option value="global">Global Discovery</option>
                <option value="country">Prioritize My Country</option>
                <option value="city">Prioritize Preferred City</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="disc-pref-city"
                className="block text-[11px] font-bold text-zinc-300 mb-1"
              >
                Preferred City
              </label>
              <input
                id="disc-pref-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Nairobi, Lagos"
                className="w-full bg-white/[0.04] border border-white/12 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
              />
            </div>
          </div>

          {/* Preferred Video & Community Topics */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-white">Preferred Topics</div>
            <div className="flex flex-wrap gap-1.5">
              {COMMUNITY_CATEGORIES.map((cat) => {
                const selected = topics.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setTopics((prev) => toggleItem(prev, cat))}
                    className={`px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-semibold border cursor-pointer transition ${
                      selected
                        ? 'bg-vybePurple text-white border-vybePurple'
                        : 'bg-white/[0.03] text-zinc-300 border-white/10 hover:border-white/25'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Preferred Music Genres */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Music2 className="w-3.5 h-3.5 text-vybeCyan" />
              <span>Preferred Music Genres</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DISCOVERY_MUSIC_GENRES.map((genre) => {
                const selected = genres.includes(genre);
                return (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => setGenres((prev) => toggleItem(prev, genre))}
                    className={`px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-semibold border cursor-pointer transition ${
                      selected
                        ? 'bg-vybeCyan/20 text-vybeCyan border-vybeCyan/50'
                        : 'bg-white/[0.03] text-zinc-300 border-white/10 hover:border-white/25'
                    }`}
                  >
                    {genre}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hidden Creators & Blocked Accounts */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <ShieldBan className="w-3.5 h-3.5 text-rose-400" />
              <span>Hidden Creators &amp; Blocked Accounts ({hiddenAndBlocked.length})</span>
            </div>
            {hiddenAndBlocked.length === 0 ? (
              <p className="text-[11px] text-zinc-500">
                No hidden creators or blocked accounts.
              </p>
            ) : (
              <div className="rounded-2xl bg-white/[0.03] border border-white/10 divide-y divide-white/8">
                {hiddenAndBlocked.map((item) => (
                  <div
                    key={item.id}
                    className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {item.action === 'block' ? (
                        <ShieldBan className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      )}
                      <span className="font-bold text-white truncate">
                        {item.targetHandle || item.targetId}
                      </span>
                      <span className="text-[10px] text-zinc-400 shrink-0">
                        {item.action === 'block' ? 'Blocked' : 'Hidden'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void onRemoveFeedback({
                          id: item.id,
                          targetHandle: item.targetHandle,
                          action: item.action,
                        })
                      }
                      className="px-2.5 py-1 min-h-[30px] rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-bold text-vybeCyan inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <UserCheck className="w-3 h-3" />
                      <span>{item.action === 'block' ? 'Unblock' : 'Unhide'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Data Reset Controls */}
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-white">Reset Discovery Signals</div>
              <p className="text-[11px] text-zinc-400">
                Clear Watch History or refresh your personalized recommendation model (blocked accounts stay blocked).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onClearWatchHistory()}
                className="px-3 py-1.5 min-h-[36px] rounded-xl bg-white/6 hover:bg-rose-500/15 text-xs font-semibold text-zinc-200 hover:text-rose-300 inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Watch History</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onResetRecommendations()}
                className="px-3 py-1.5 min-h-[36px] rounded-xl bg-white/6 hover:bg-vybeCyan/15 text-xs font-semibold text-vybeCyan inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Recommendations</span>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-white/10 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[40px] rounded-xl bg-white/6 hover:bg-white/12 text-xs font-bold text-zinc-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2 min-h-[40px] rounded-xl vybe-gradient-bg text-white text-xs font-extrabold hover:brightness-110 cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>
    </div>
  );
}
