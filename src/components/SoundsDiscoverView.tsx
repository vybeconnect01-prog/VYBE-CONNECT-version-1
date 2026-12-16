import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bookmark,
  Check,
  Disc3,
  Film,
  Flag,
  Headphones,
  ImagePlus,
  Loader2,
  Music2,
  Pause,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  ThumbsDown,
  TrendingUp,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CREATOR_MEDIA } from '../assets/creatorMedia';
import { TOP_CREATORS, TRENDING_SOUNDS, VIBE_THEMES } from '../data/seedData';
import { uploadMediaWithFallback } from '../lib/mediaUpload';
import {
  DiscoveryPreferencesState,
  MusicCreatorDashboardSummary,
  MusicRecommendationItem,
  StoredPlatformSound,
  UserProfile,
  VybePost,
} from '../types/vybe';
import { formatNumber } from '../utils/formatters';
import { vybeSoundEngine } from '../utils/synthAudio';

interface SoundsDiscoverViewProps {
  searchQuery: string;
  posts?: VybePost[];
  user?: UserProfile;
  storedSounds?: StoredPlatformSound[];
  followedHandles?: string[];
  blockedHandles?: string[];
  hiddenHandles?: string[];
  discoveryPreferences?: DiscoveryPreferencesState | null;
  getAuthToken?: () => Promise<string | null>;
  onSearchChange: (q: string) => void;
  onBackToFeed: () => void;
  onJumpToPost?: (postId: string) => void;
  onOpenCreatorProfileByHandle?: (handle: string) => void;
  onToggleFollowHandle?: (handle: string) => void;
  onNotInterestedTrack?: (trackId: string, uploaderHandle: string, genre: string) => void;
  onOpenDiscoveryPreferences?: () => void;
  onUseSound?: (track: {
    id?: string;
    title: string;
    label: string;
    artist?: string;
    audioUrl?: string;
    durationSec?: number;
    allowReuse?: boolean;
  }) => void;
  onSoundUploaded?: (sound: StoredPlatformSound) => void;
  onSoundUpdated?: (sound: StoredPlatformSound) => void;
  onShowToast?: (text: string, icon?: string) => void;
}

interface UnifiedMusicTrack {
  id: string;
  title: string;
  label: string;
  artist: string;
  album?: string;
  coverUrl?: string;
  description?: string;
  genre: string;
  tags: string[];
  durationSec: number;
  allowReuse: boolean;
  playsCount: number;
  uniqueListenersCount: number;
  savesCount: number;
  isSavedByMe: boolean;
  usesCount: number;
  usesDisplay: string;
  uploaderUid?: string;
  uploaderHandle: string;
  audioUrl?: string;
  themeIndex: number;
  isServerTrack: boolean;
  moderationStatus: 'active' | 'restricted' | 'removed';
  createdAt?: string;
}

const MUSIC_GENRES = [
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

const CREATOR_AVATAR_BY_HANDLE: Record<string, string> = {
  '@zuri_decks': CREATOR_MEDIA.zuriRooftop,
  '@dj_kairo_nbo': CREATOR_MEDIA.nairobiSkyline,
  '@tobiwaves': CREATOR_MEDIA.tobiStudio,
  '@milasolaire': CREATOR_MEDIA.milaArtStudio,
};

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function SoundsDiscoverView({
  searchQuery,
  posts = [],
  user,
  storedSounds = [],
  followedHandles = [],
  blockedHandles = [],
  hiddenHandles = [],
  discoveryPreferences = null,
  getAuthToken,
  onSearchChange,
  onBackToFeed,
  onJumpToPost,
  onOpenCreatorProfileByHandle,
  onToggleFollowHandle,
  onNotInterestedTrack,
  onOpenDiscoveryPreferences,
  onUseSound,
  onSoundUploaded,
  onSoundUpdated,
  onShowToast,
}: SoundsDiscoverViewProps) {
  const [musicTab, setMusicTab] = useState<'explore' | 'saved' | 'dashboard'>('explore');
  const [followedCreators, setFollowedCreators] = useState<Record<string, boolean>>({});
  const [localSavedIds, setLocalSavedIds] = useState<Record<string, boolean>>({});
  const [trackOverrides, setTrackOverrides] = useState<Record<string, Partial<UnifiedMusicTrack>>>({});
  const [dismissedTrackIds, setDismissedTrackIds] = useState<Record<string, boolean>>({});
  const [musicRecsById, setMusicRecsById] = useState<Record<string, MusicRecommendationItem>>({});

  // Embedded Scoped Audio Player State (NEVER auto-plays on mount or return)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const usingSynthRef = useRef(false);
  const recordedPlayIdsRef = useRef<Set<string>>(new Set());
  const [activeTrack, setActiveTrack] = useState<UnifiedMusicTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [audioDurationSec, setAudioDurationSec] = useState(0);

  // Track Detail View State
  const [detailTrack, setDetailTrack] = useState<UnifiedMusicTrack | null>(null);
  const [detailServerVideos, setDetailServerVideos] = useState<VybePost[] | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(
    'Unauthorized copyright / unlicensed recording'
  );
  const [reportSubmitting, setReportSubmitting] = useState(false);

  // Upload Music Modal State
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadAudioFile, setUploadAudioFile] = useState<File | null>(null);
  const [uploadCoverFile, setUploadCoverFile] = useState<File | null>(null);
  const [uploadCoverPreview, setUploadCoverPreview] = useState<string>('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadArtist, setUploadArtist] = useState(user?.name || '');
  const [uploadAlbum, setUploadAlbum] = useState('');
  const [uploadGenre, setUploadGenre] = useState('Afrobeats');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadTagsInput, setUploadTagsInput] = useState('');
  const [uploadDurationSec, setUploadDurationSec] = useState(0);
  const [uploadAllowReuse, setUploadAllowReuse] = useState(true);
  const [uploadRightsChecked, setUploadRightsChecked] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadProgressPct, setUploadProgressPct] = useState<number | null>(null);

  // Music Creator Dashboard State
  const [creatorDashboard, setCreatorDashboard] = useState<MusicCreatorDashboardSummary | null>(
    null
  );
  const [dashboardLoading, setDashboardLoading] = useState(false);

  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  // Hard Stop & Resource Release — triggered on unmount, leaving screen, tab hidden, pagehide
  const stopPlaybackAndRelease = useCallback(() => {
    vybeSoundEngine.stop();
    usingSynthRef.current = false;
    const el = audioRef.current;
    if (el) {
      try {
        el.pause();
        el.currentTime = 0;
        el.removeAttribute('src');
        el.load();
      } catch {
        // Ignore cleanup errors
      }
    }
    setIsPlaying(false);
    setActiveTrack(null);
    setCurrentTimeSec(0);
    setAudioDurationSec(0);
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopPlaybackAndRelease();
      }
    };
    const onPageHide = () => {
      stopPlaybackAndRelease();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      stopPlaybackAndRelease();
    };
  }, [stopPlaybackAndRelease]);

  useEffect(() => {
    return () => {
      if (uploadCoverPreview.startsWith('blob:')) {
        URL.revokeObjectURL(uploadCoverPreview);
      }
    };
  }, [uploadCoverPreview]);

  useEffect(() => {
    if (musicTab !== 'dashboard' || !getAuthToken) return;
    let cancelled = false;
    setDashboardLoading(true);
    void getAuthToken().then(async (token) => {
      if (!token || cancelled) {
        if (!cancelled) setDashboardLoading(false);
        return;
      }
      try {
        const res = await fetch('/api/sounds/creator/dashboard', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && !cancelled) {
          const data = (await res.json()) as { dashboard?: MusicCreatorDashboardSummary };
          if (data.dashboard) setCreatorDashboard(data.dashboard);
        }
      } catch {
        // fallback computed from storedSounds
      } finally {
        if (!cancelled) setDashboardLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [musicTab, getAuthToken, storedSounds.length]);

  const allTracks = useMemo<UnifiedMusicTrack[]>(() => {
    const serverMapped: UnifiedMusicTrack[] = storedSounds
      .filter((s) => s.moderationStatus !== 'removed')
      .map((s, idx) => {
        const ov = trackOverrides[s.id];
        const uses = ov?.usesCount ?? s.usesCount ?? 0;
        return {
          id: s.id,
          title: s.title,
          label: s.label,
          artist: s.artist || s.uploaderHandle.replace(/^@/, ''),
          album: s.album,
          coverUrl: s.coverUrl,
          description: s.description,
          genre: s.genre || 'Music',
          tags: s.tags ?? [],
          durationSec: s.durationSec ?? 0,
          allowReuse: s.allowReuse !== false && s.moderationStatus !== 'restricted',
          playsCount: ov?.playsCount ?? s.playsCount ?? 0,
          uniqueListenersCount: ov?.uniqueListenersCount ?? s.uniqueListenersCount ?? 0,
          savesCount: ov?.savesCount ?? s.savesCount ?? 0,
          isSavedByMe:
            s.id in localSavedIds ? localSavedIds[s.id] : Boolean(s.isSavedByMe),
          usesCount: uses,
          usesDisplay: `${formatNumber(uses)} video${uses === 1 ? '' : 's'}`,
          uploaderUid: s.uploaderUid,
          uploaderHandle: s.uploaderHandle,
          audioUrl: s.audioUrl,
          themeIndex: idx % VIBE_THEMES.length,
          isServerTrack: true,
          moderationStatus: s.moderationStatus || 'active',
          createdAt: s.createdAt,
        };
      });

    const curatedMapped: UnifiedMusicTrack[] = TRENDING_SOUNDS.map((s, idx) => {
      const ov = trackOverrides[s.id];
      const numericUses = parseInt(s.uses.replace(/[^0-9]/g, ''), 10) || 10;
      const estimatedUses = s.uses.includes('K') ? numericUses * 1000 : numericUses;
      return {
        id: s.id,
        title: s.title,
        label: `${s.title} — ${s.artist}`,
        artist: s.artist,
        album: 'Vybe Curated Sessions',
        coverUrl: undefined,
        description: `Featured Vybe Connect ${s.genre} soundtrack ready for video creation.`,
        genre: s.genre,
        tags: ['Music', s.genre],
        durationSec: s.durationSec,
        allowReuse: true,
        playsCount: ov?.playsCount ?? estimatedUses * 2,
        uniqueListenersCount: Math.round(estimatedUses * 1.4),
        savesCount: ov?.savesCount ?? Math.round(estimatedUses * 0.25),
        isSavedByMe: Boolean(localSavedIds[s.id]),
        usesCount: estimatedUses,
        usesDisplay: s.uses,
        uploaderHandle: idx % 2 === 0 ? '@zuri_decks' : '@dj_kairo_nbo',
        audioUrl: undefined,
        themeIndex: s.themeIndex,
        isServerTrack: false,
        moderationStatus: 'active',
      };
    });

    return [...serverMapped, ...curatedMapped];
  }, [storedSounds, trackOverrides, localSavedIds]);

  const excludedHandleSet = useMemo(() => {
    const s = new Set<string>();
    for (const h of blockedHandles) s.add(h.trim().toLowerCase());
    for (const h of hiddenHandles) s.add(h.trim().toLowerCase());
    return s;
  }, [blockedHandles, hiddenHandles]);

  const followedHandleSet = useMemo(() => {
    const s = new Set<string>(followedHandles.map((h) => h.trim().toLowerCase()));
    for (const [h, flag] of Object.entries(followedCreators)) {
      if (flag) s.add(h.trim().toLowerCase());
    }
    return s;
  }, [followedHandles, followedCreators]);

  useEffect(() => {
    let cancelled = false;
    if (allTracks.length === 0) return;
    (async () => {
      try {
        const token = await getAuthToken?.();
        const res = await fetch('/api/recommendations/music', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            userInterests: user?.interests || [],
            followedHandles,
            blockedHandles,
            sounds: allTracks.map((t) => ({
              id: t.id,
              title: t.title,
              artist: t.artist,
              genre: t.genre,
              tags: t.tags,
              uploaderHandle: t.uploaderHandle,
              playsCount: t.playsCount,
              savesCount: t.savesCount,
              usesCount: t.usesCount,
              isSavedByMe: t.isSavedByMe,
            })),
          }),
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          recommendations?: MusicRecommendationItem[];
          tracks?: MusicRecommendationItem[];
        };
        const recList = Array.isArray(data.recommendations)
          ? data.recommendations
          : data.tracks;
        if (Array.isArray(recList) && !cancelled) {
          const map: Record<string, MusicRecommendationItem> = {};
          for (const rec of recList) {
            map[rec.id] = rec;
          }
          setMusicRecsById(map);
        }
      } catch {
        // fallback handled below
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [allTracks, user?.interests, followedHandles, blockedHandles, getAuthToken]);

  const q = searchQuery.trim().toLowerCase();

  const filteredTracks = useMemo(() => {
    const visibleAll = allTracks.filter(
      (t) =>
        !dismissedTrackIds[t.id] &&
        !excludedHandleSet.has(t.uploaderHandle.trim().toLowerCase())
    );
    const base =
      musicTab === 'saved' ? visibleAll.filter((t) => t.isSavedByMe) : visibleAll;
    if (!q) return base;
    return base.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.album || '').toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        t.uploaderHandle.toLowerCase().includes(q) ||
        t.tags.some((tg) => tg.toLowerCase().includes(q))
    );
  }, [allTracks, dismissedTrackIds, excludedHandleSet, musicTab, q]);

  const trendingMusic = useMemo(
    () =>
      [...filteredTracks]
        .sort((a, b) => b.usesCount * 3 + b.playsCount - (a.usesCount * 3 + a.playsCount))
        .slice(0, 8),
    [filteredTracks]
  );

  const popularSongs = useMemo(
    () =>
      [...filteredTracks]
        .sort(
          (a, b) => b.playsCount + b.savesCount * 2 - (a.playsCount + a.savesCount * 2)
        )
        .slice(0, 8),
    [filteredTracks]
  );

  const recentlyUploaded = useMemo(
    () =>
      filteredTracks
        .filter((t) => t.isServerTrack)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 8),
    [filteredTracks]
  );

  const recommendedMusic = useMemo(() => {
    const prefGenres = new Set(
      (discoveryPreferences?.preferredGenres || []).map((g: string) => g.toLowerCase())
    );
    const interestSet = new Set((user?.interests || []).map((i) => i.toLowerCase()));
    return [...filteredTracks]
      .sort((a, b) => {
        const aSrv = musicRecsById[a.id]?.score;
        const bSrv = musicRecsById[b.id]?.score;
        if (typeof aSrv === 'number' && typeof bSrv === 'number' && aSrv !== bSrv) {
          return bSrv - aSrv;
        }
        const aBoost =
          (prefGenres.has(a.genre.toLowerCase()) ? 80000 : 0) +
          (interestSet.has(a.genre.toLowerCase()) ? 50000 : 0) +
          (followedHandleSet.has(a.uploaderHandle.toLowerCase()) ? 30000 : 0) +
          (a.isSavedByMe ? 25000 : 0);
        const bBoost =
          (prefGenres.has(b.genre.toLowerCase()) ? 80000 : 0) +
          (interestSet.has(b.genre.toLowerCase()) ? 50000 : 0) +
          (followedHandleSet.has(b.uploaderHandle.toLowerCase()) ? 30000 : 0) +
          (b.isSavedByMe ? 25000 : 0);
        return bBoost + b.playsCount - (aBoost + a.playsCount);
      })
      .slice(0, 6);
  }, [
    filteredTracks,
    discoveryPreferences?.preferredGenres,
    user?.interests,
    musicRecsById,
    followedHandleSet,
  ]);

  const musicCreators = useMemo(() => {
    const map = new Map<
      string,
      { name: string; handle: string; tracksCount: number; totalPlays: number; coverUrl?: string }
    >();
    for (const track of allTracks) {
      const key = track.uploaderHandle.toLowerCase();
      if (excludedHandleSet.has(key)) continue;
      const cur = map.get(key);
      if (cur) {
        cur.tracksCount += 1;
        cur.totalPlays += track.playsCount;
      } else {
        map.set(key, {
          name: track.artist || track.uploaderHandle.replace(/^@/, ''),
          handle: track.uploaderHandle,
          tracksCount: 1,
          totalPlays: track.playsCount,
          coverUrl: CREATOR_AVATAR_BY_HANDLE[key] || track.coverUrl,
        });
      }
    }
    const list = Array.from(map.values());
    if (!q) return list.slice(0, 8);
    return list.filter(
      (c) => c.name.toLowerCase().includes(q) || c.handle.toLowerCase().includes(q)
    );
  }, [allTracks, excludedHandleSet, q]);

  const filteredCreators = TOP_CREATORS.filter(
    (c) =>
      !excludedHandleSet.has(c.handle.trim().toLowerCase()) &&
      (!q ||
        c.name.toLowerCase().includes(q) ||
        c.handle.toLowerCase().includes(q) ||
        c.specialty.toLowerCase().includes(q))
  );

  const recordTrackPlayIfNeeded = useCallback(
    (track: UnifiedMusicTrack) => {
      if (!track.isServerTrack || recordedPlayIdsRef.current.has(track.id)) return;
      recordedPlayIdsRef.current.add(track.id);
      void (async () => {
        try {
          const token = await getAuthToken?.();
          const res = await fetch(`/api/sounds/${encodeURIComponent(track.id)}/play`, {
            method: 'POST',
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          });
          if (!res.ok) return;
          const data = (await res.json()) as {
            playsCount?: number;
            uniqueListenersCount?: number;
          };
          setTrackOverrides((prev) => ({
            ...prev,
            [track.id]: {
              ...prev[track.id],
              playsCount: data.playsCount ?? track.playsCount + 1,
              uniqueListenersCount:
                data.uniqueListenersCount ?? track.uniqueListenersCount + 1,
            },
          }));
        } catch {
          // ignore network telemetry error
        }
      })();
    },
    [getAuthToken]
  );

  const handleTogglePlayTrack = useCallback(
    (track: UnifiedMusicTrack) => {
      const el = audioRef.current;
      const sameTrack = activeTrack?.id === track.id;

      if (sameTrack) {
        if (isPlaying) {
          el?.pause();
          vybeSoundEngine.stop();
          usingSynthRef.current = false;
          setIsPlaying(false);
        } else {
          if (track.audioUrl && el) {
            vybeSoundEngine.stop();
            usingSynthRef.current = false;
            void el.play().catch(() => {
              onShowToast?.('Tap play again to start audio.', '🎵');
            });
            setIsPlaying(true);
          } else {
            vybeSoundEngine.start(track.themeIndex);
            usingSynthRef.current = true;
            setIsPlaying(true);
          }
        }
        return;
      }

      // Starting a different track cleanly resets any prior audio source
      vybeSoundEngine.stop();
      usingSynthRef.current = false;
      setActiveTrack(track);
      setCurrentTimeSec(0);
      setAudioDurationSec(track.durationSec || 0);

      if (track.audioUrl && el) {
        el.pause();
        el.src = track.audioUrl;
        el.currentTime = 0;
        void el.play().catch(() => {
          onShowToast?.('Tap play to start audio playback.', '🎵');
        });
        setIsPlaying(true);
      } else {
        if (el) {
          el.pause();
          el.removeAttribute('src');
        }
        vybeSoundEngine.start(track.themeIndex);
        usingSynthRef.current = true;
        setIsPlaying(true);
      }

      recordTrackPlayIfNeeded(track);
    },
    [activeTrack?.id, isPlaying, onShowToast, recordTrackPlayIfNeeded]
  );

  const handleOpenTrackDetail = useCallback(
    (track: UnifiedMusicTrack) => {
      setDetailTrack(track);
      setDetailServerVideos(null);
      setReportOpen(false);
      if (!track.isServerTrack) return;
      setDetailLoading(true);
      void (async () => {
        try {
          const token = await getAuthToken?.();
          const res = await fetch(`/api/sounds/${encodeURIComponent(track.id)}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          });
          if (!res.ok) return;
          const data = (await res.json()) as {
            sound?: StoredPlatformSound;
            videos?: Array<{
              id: string;
              authorUid: string;
              authorHandle: string;
              authorName: string;
              authorAvatarUrl?: string;
              caption: string;
              sound?: string;
              soundId?: string;
              visualTag?: string;
              themeIndex?: number;
              mediaUrl?: string;
              posterUrl?: string;
              mediaType?: 'image' | 'video';
              category: string;
              hashtags: string[];
              likes: number;
              views: number;
              createdAt: string;
            }>;
          };
          if (data.sound) {
            onSoundUpdated?.(data.sound);
            setTrackOverrides((prev) => ({
              ...prev,
              [track.id]: {
                playsCount: data.sound?.playsCount,
                savesCount: data.sound?.savesCount,
                usesCount: data.sound?.usesCount,
                isSavedByMe: data.sound?.isSavedByMe,
              },
            }));
          }
          if (Array.isArray(data.videos)) {
            setDetailServerVideos(
              data.videos.map((v) => ({
                id: v.id,
                authorUid: v.authorUid,
                authorName: v.authorName,
                handle: v.authorHandle,
                avatarInitials: (v.authorName || v.authorHandle).slice(0, 2).toUpperCase(),
                authorAvatarUrl: v.authorAvatarUrl,
                verified: false,
                followed: false,
                isMine: false,
                caption: v.caption,
                sound: v.sound || track.label,
                soundId: v.soundId,
                category: v.category,
                hashtags: v.hashtags || [],
                mediaUrl: v.mediaUrl,
                posterUrl: v.posterUrl,
                mediaType: v.mediaType,
                visualTag: v.visualTag || 'Music Video',
                themeIndex: v.themeIndex ?? 0,
                likes: v.likes,
                liked: false,
                saved: false,
                saves: 0,
                shares: 0,
                views: v.views,
                watchTimeScore: 85,
                publishedAt: v.createdAt,
                status: 'published',
                comments: [],
              }))
            );
          }
        } finally {
          setDetailLoading(false);
        }
      })();
    },
    [getAuthToken, onSoundUpdated]
  );

  const handleToggleSaveTrack = useCallback(
    async (track: UnifiedMusicTrack) => {
      if (!track.isServerTrack) {
        const nextSaved = !track.isSavedByMe;
        setLocalSavedIds((prev) => ({ ...prev, [track.id]: nextSaved }));
        setTrackOverrides((prev) => ({
          ...prev,
          [track.id]: {
            ...prev[track.id],
            savesCount: Math.max(0, track.savesCount + (nextSaved ? 1 : -1)),
          },
        }));
        onShowToast?.(nextSaved ? 'Saved to Music Library' : 'Removed from Saved Music', '🔖');
        return;
      }

      const token = await getAuthToken?.();
      if (!token) {
        onShowToast?.('Sign in to save tracks to your Music Library.', '🔐');
        return;
      }

      try {
        const res = await fetch(`/api/sounds/${encodeURIComponent(track.id)}/save`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json()) as {
          ok?: boolean;
          saved?: boolean;
          savesCount?: number;
          error?: string;
        };
        if (!res.ok) {
          onShowToast?.(data.error || 'Could not save track.', '⚠️');
          return;
        }
        const saved = Boolean(data.saved);
        setLocalSavedIds((prev) => ({ ...prev, [track.id]: saved }));
        setTrackOverrides((prev) => ({
          ...prev,
          [track.id]: {
            ...prev[track.id],
            isSavedByMe: saved,
            savesCount: data.savesCount ?? track.savesCount,
          },
        }));
        onShowToast?.(saved ? 'Saved to Music Library' : 'Removed from Saved Music', '🔖');
      } catch {
        onShowToast?.('Failed to update saved track.', '⚠️');
      }
    },
    [getAuthToken, onShowToast]
  );

  const handleTriggerUseSound = useCallback(
    (track: UnifiedMusicTrack) => {
      if (!track.allowReuse || track.moderationStatus !== 'active') {
        onShowToast?.('Reuse is disabled for this track.', '⚠️');
        return;
      }
      stopPlaybackAndRelease();
      setDetailTrack(null);
      onUseSound?.({
        id: track.isServerTrack ? track.id : undefined,
        title: track.title,
        label: track.label,
        artist: track.artist,
        audioUrl: track.audioUrl,
        durationSec: track.durationSec,
        allowReuse: track.allowReuse,
      });
    },
    [onShowToast, onUseSound, stopPlaybackAndRelease]
  );

  const handleSelectAudioFileForModal = (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    setUploadAudioFile(file);
    if (!uploadTitle.trim()) {
      const cleaned = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setUploadTitle(cleaned || 'Untitled Track');
    }
    const probeUrl = URL.createObjectURL(file);
    const probeAudio = new Audio();
    probeAudio.preload = 'metadata';
    probeAudio.onloadedmetadata = () => {
      if (Number.isFinite(probeAudio.duration)) {
        setUploadDurationSec(Math.round(probeAudio.duration));
      }
      URL.revokeObjectURL(probeUrl);
    };
    probeAudio.onerror = () => {
      URL.revokeObjectURL(probeUrl);
    };
    probeAudio.src = probeUrl;
  };

  const handleSelectCoverFileForModal = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Cover artwork must be an image file (JPG, PNG, or WebP).');
      return;
    }
    setUploadError(null);
    setUploadCoverFile(file);
    if (uploadCoverPreview.startsWith('blob:')) {
      URL.revokeObjectURL(uploadCoverPreview);
    }
    setUploadCoverPreview(URL.createObjectURL(file));
  };

  const handleSubmitMusicUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    if (!uploadAudioFile) {
      setUploadError('Please select an audio file from your phone or device.');
      return;
    }
    if (!uploadTitle.trim()) {
      setUploadError('Track title is required.');
      return;
    }
    if (!uploadArtist.trim()) {
      setUploadError('Artist name is required.');
      return;
    }
    if (!uploadRightsChecked) {
      setUploadError('Please confirm you own or have permission to share this track.');
      return;
    }
    if (uploadAudioFile.size > 25 * 1024 * 1024) {
      setUploadError('Audio file exceeds the 25 MB upload limit.');
      return;
    }

    const token = await getAuthToken?.();
    if (!token) {
      setUploadError('Sign in to upload music to the Vybe Music Library.');
      return;
    }

    setUploadBusy(true);
    setUploadProgressPct(15);

    try {
      let resolvedCoverUrl = '';
      if (uploadCoverFile) {
        const uploadedCover = await uploadMediaWithFallback({
          file: uploadCoverFile,
          folder: 'images',
          uid: user?.uid ?? null,
          getAuthToken,
          fileName: uploadCoverFile.name,
        });
        if (uploadedCover.url.startsWith('/uploads/') || uploadedCover.url.startsWith('https://')) {
          resolvedCoverUrl = uploadedCover.url;
        }
      }
      setUploadProgressPct(55);

      const safeFileName = uploadAudioFile.name.replace(/[^\x20-\x7E]/g, '_') || 'track.mp3';
      const parsedTags = uploadTagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10);

      const res = await fetch('/api/sounds/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': uploadAudioFile.type || 'audio/mpeg',
          'X-File-Name': safeFileName,
          'X-Sound-Title': encodeURIComponent(uploadTitle.trim()),
          'X-Sound-Artist': encodeURIComponent(uploadArtist.trim()),
          'X-Sound-Album': encodeURIComponent(uploadAlbum.trim()),
          'X-Sound-Genre': encodeURIComponent(uploadGenre),
          'X-Sound-Description': encodeURIComponent(uploadDescription.trim()),
          'X-Sound-Tags': encodeURIComponent(JSON.stringify(parsedTags)),
          'X-Sound-Cover-Url': encodeURIComponent(resolvedCoverUrl),
          'X-Sound-Duration-Sec': String(uploadDurationSec || 0),
          'X-Sound-Allow-Reuse': uploadAllowReuse ? '1' : '0',
          'X-Sound-Rights-Declared': '1',
        },
        body: uploadAudioFile,
      });

      setUploadProgressPct(95);
      const data = (await res.json().catch(() => ({}))) as {
        sound?: StoredPlatformSound;
        error?: string;
      };
      if (!res.ok || !data.sound) {
        setUploadError(data.error || 'Music upload failed. Check audio format and try again.');
        return;
      }

      onSoundUploaded?.(data.sound);
      setUploadOpen(false);
      setUploadAudioFile(null);
      setUploadCoverFile(null);
      setUploadCoverPreview('');
      setUploadTitle('');
      setUploadAlbum('');
      setUploadDescription('');
      setUploadTagsInput('');
      setUploadDurationSec(0);
      setUploadRightsChecked(false);
      onShowToast?.(`"${data.sound.title}" published to Music Library`, '🎵');
    } catch {
      setUploadError('Network error while uploading music.');
    } finally {
      setUploadBusy(false);
      setUploadProgressPct(null);
    }
  };

  const handleSubmitCopyrightReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTrack) return;
    const token = await getAuthToken?.();
    if (!token) {
      onShowToast?.('Sign in to submit a copyright report.', '🔐');
      return;
    }
    setReportSubmitting(true);
    try {
      const endpoint = detailTrack.isServerTrack
        ? `/api/sounds/${encodeURIComponent(detailTrack.id)}/report`
        : '/api/moderation/reports';
      const body = detailTrack.isServerTrack
        ? { reason: reportReason }
        : {
            targetType: 'sound',
            targetId: detailTrack.id,
            reason: reportReason,
            reporterHandle: user?.handle || '@member',
          };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        setReportOpen(false);
        onShowToast?.('Copyright / audio report submitted to Admin review.', '🛡️');
      } else {
        onShowToast?.('Could not submit report right now.', '⚠️');
      }
    } finally {
      setReportSubmitting(false);
    }
  };

  const detailVideos = useMemo(() => {
    if (!detailTrack) return [];
    if (detailServerVideos && detailServerVideos.length > 0) return detailServerVideos;
    return posts.filter(
      (p) =>
        p.status === 'published' &&
        (p.soundId === detailTrack.id ||
          p.sound.toLowerCase() === detailTrack.label.toLowerCase() ||
          p.sound.toLowerCase() === detailTrack.title.toLowerCase())
    );
  }, [detailTrack, detailServerVideos, posts]);

  const effectiveDetailTrack = detailTrack
    ? allTracks.find((t) => t.id === detailTrack.id) ?? detailTrack
    : null;

  const fallbackDashboard: MusicCreatorDashboardSummary = useMemo(() => {
    const mine = allTracks.filter(
      (t) =>
        t.isServerTrack &&
        ((user?.uid && t.uploaderUid === user.uid) ||
          (user?.handle && t.uploaderHandle.toLowerCase() === user.handle.toLowerCase()))
    );
    return {
      totalTracks: mine.length,
      totalPlays: mine.reduce((s, t) => s + t.playsCount, 0),
      totalUniqueListeners: mine.reduce((s, t) => s + t.uniqueListenersCount, 0),
      totalVideosCreated: mine.reduce((s, t) => s + t.usesCount, 0),
      totalSaves: mine.reduce((s, t) => s + t.savesCount, 0),
      tracks: [],
    };
  }, [allTracks, user?.handle, user?.uid]);

  const activeDashboard = creatorDashboard ?? fallbackDashboard;

  const renderTrackCard = (
    track: UnifiedMusicTrack,
    badgeText?: string,
    allowDismiss?: boolean
  ) => {
    const playingThis = activeTrack?.id === track.id && isPlaying;
    const selectedThis = activeTrack?.id === track.id;
    const theme = VIBE_THEMES[track.themeIndex % VIBE_THEMES.length];

    return (
      <div
        key={track.id}
        className={`rounded-2xl bg-[#161623] border transition overflow-hidden flex flex-col ${
          selectedThis
            ? 'border-vybeCyan shadow-[0_0_18px_rgba(0,240,255,0.2)]'
            : 'border-white/10 hover:border-white/25'
        }`}
      >
        <div
          onClick={() => handleOpenTrackDetail(track)}
          className="relative aspect-square w-full overflow-hidden cursor-pointer group"
          style={{ background: theme.gradient }}
        >
          {track.coverUrl ? (
            <img
              src={track.coverUrl}
              alt={`${track.title} cover art`}
              className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Disc3
                className={`w-12 h-12 text-white/85 drop-shadow-lg ${
                  playingThis ? 'animate-spin' : 'group-hover:scale-110 transition'
                }`}
              />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />

          {badgeText && (
            <span className="absolute top-2 left-2 right-10 px-2 py-0.5 rounded bg-black/65 text-[10px] font-bold text-vybeCyan truncate">
              {badgeText}
            </span>
          )}

          {allowDismiss && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDismissedTrackIds((prev) => ({ ...prev, [track.id]: true }));
                onNotInterestedTrack?.(track.id, track.uploaderHandle, track.genre);
                onShowToast?.('Music recommendations tuned', '🎵');
              }}
              aria-label={`Not interested in ${track.title}`}
              title="Not Interested"
              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/75 hover:bg-black text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <ThumbsDown className="w-3.5 h-3.5" />
            </button>
          )}

          {track.durationSec > 0 && (
            <span className="absolute bottom-2 left-2 text-[10px] font-mono tabular-nums font-bold text-white/90">
              {formatDuration(track.durationSec)}
            </span>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleTogglePlayTrack(track);
            }}
            aria-label={playingThis ? `Pause ${track.title}` : `Play ${track.title}`}
            className={`absolute bottom-2 right-2 w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition cursor-pointer ${
              playingThis
                ? 'bg-vybePink text-white'
                : 'bg-black/75 hover:bg-vybeCyan hover:text-black text-white border border-white/20'
            }`}
          >
            {playingThis ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
        </div>

        <div className="p-2.5 space-y-1 flex-1 flex flex-col justify-between">
          <button
            type="button"
            onClick={() => handleOpenTrackDetail(track)}
            className="text-left w-full cursor-pointer group"
          >
            <div className="font-display font-bold text-xs text-white group-hover:text-vybeCyan truncate">
              {track.title}
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              {track.artist} · {track.genre}
            </div>
          </button>

          <div className="flex items-center justify-between gap-1.5 pt-1 text-[10px] text-zinc-400 font-mono tabular-nums">
            <span className="truncate">
              {formatNumber(track.playsCount)} plays · {track.usesDisplay}
            </span>
            <button
              type="button"
              onClick={() => handleTriggerUseSound(track)}
              disabled={!track.allowReuse}
              className="px-2 py-1 min-h-[28px] rounded-lg bg-vybePurple/25 hover:bg-vybePurple text-white font-sans font-bold text-[10px] cursor-pointer disabled:opacity-40 shrink-0 transition"
            >
              Use
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section className="w-full h-full flex flex-col bg-obsidian overflow-hidden">
      {/* Strictly Scoped Embedded HTML5 Audio Element */}
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTimeSec(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) {
            setAudioDurationSec(e.currentTarget.duration);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTimeSec(0);
        }}
        onError={() => {
          setIsPlaying(false);
          onShowToast?.('Audio file could not be streamed.', '⚠️');
        }}
        className="hidden"
      />

      {/* Dedicated MUSIC Top Header */}
      <header className="shrink-0 bg-[#10101B]/95 border-b border-white/10 px-3 lg:px-6 py-2.5 space-y-2.5">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopPlaybackAndRelease();
                onBackToFeed();
              }}
              aria-label="Back to Feed"
              className="w-10 h-10 rounded-full bg-white/8 hover:bg-white/15 flex items-center justify-center text-zinc-200 hover:text-white cursor-pointer transition shrink-0"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display font-extrabold text-lg tracking-tight text-white">
                  Music
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-wider text-vybeCyan">
                  MUSIC ONLY
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 hidden sm:block">
                Stream songs, upload original audio, and reuse sounds in Vybe videos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-md">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search songs, artists, albums, tags..."
                aria-label="Search music library"
                className="w-full bg-white/[0.05] border border-white/12 rounded-xl py-2 pl-8 pr-8 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear music search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setUploadError(null);
                setUploadArtist(user?.name || '');
                setUploadOpen(true);
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl vybe-gradient-bg hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition shrink-0 shadow-md"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Music</span>
            </button>
          </div>
        </div>

        {/* Clean Music View Switcher (No non-music category pills) */}
        <div className="max-w-5xl mx-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMusicTab('explore')}
            className={`px-3.5 py-1.5 min-h-[36px] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
              musicTab === 'explore'
                ? 'bg-vybePurple text-white'
                : 'bg-white/[0.04] text-zinc-400 hover:text-white'
            }`}
          >
            <Music2 className="w-3.5 h-3.5" />
            <span>Explore Music</span>
          </button>
          <button
            type="button"
            onClick={() => setMusicTab('saved')}
            className={`px-3.5 py-1.5 min-h-[36px] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
              musicTab === 'saved'
                ? 'bg-vybePurple text-white'
                : 'bg-white/[0.04] text-zinc-400 hover:text-white'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Saved Music</span>
          </button>
          <button
            type="button"
            onClick={() => setMusicTab('dashboard')}
            className={`px-3.5 py-1.5 min-h-[36px] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
              musicTab === 'dashboard'
                ? 'bg-vybePurple text-white'
                : 'bg-white/[0.04] text-zinc-400 hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Creator Dashboard</span>
          </button>
        </div>
      </header>

      {/* Main Scrollable Music Body */}
      <div className={`flex-1 overflow-y-auto no-scrollbar px-3 lg:px-6 py-4 ${activeTrack ? 'pb-36 lg:pb-24' : 'pb-24 lg:pb-10'}`}>
        <div className="max-w-5xl mx-auto space-y-6">
          {musicTab === 'dashboard' ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-extrabold text-base text-white flex items-center gap-2">
                    <Headphones className="w-4.5 h-4.5 text-vybeCyan" />
                    <span>Music Creator Analytics</span>
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Dedicated audio analytics — song plays, unique listeners, saves, and video reuses (separate from video views)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-vybeCyan/15 border border-vybeCyan/40 text-vybeCyan text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Upload New Song</span>
                </button>
              </div>

              {dashboardLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-400">
                  <Loader2 className="w-4 h-4 animate-spin text-vybeCyan" />
                  <span>Loading your music analytics...</span>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {[
                      { label: 'Uploaded Songs', val: activeDashboard.totalTracks },
                      { label: 'Total Song Plays', val: formatNumber(activeDashboard.totalPlays) },
                      {
                        label: 'Unique Listeners',
                        val: formatNumber(activeDashboard.totalUniqueListeners),
                      },
                      {
                        label: 'Videos Created',
                        val: formatNumber(activeDashboard.totalVideosCreated),
                      },
                      { label: 'Library Saves', val: formatNumber(activeDashboard.totalSaves) },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-2xl bg-card border border-white/10 p-3.5"
                      >
                        <div className="text-[11px] text-zinc-400">{stat.label}</div>
                        <div className="font-display font-extrabold text-xl text-white font-mono tabular-nums mt-1">
                          {stat.val}
                        </div>
                      </div>
                    ))}
                  </div>

                  {activeDashboard.tracks.length === 0 ? (
                    <div className="rounded-2xl bg-card border border-white/10 p-8 text-center space-y-3">
                      <Music2 className="w-8 h-8 text-vybeCyan mx-auto" />
                      <div className="text-sm font-bold text-white">No uploaded music yet</div>
                      <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                        Upload original audio tracks from your phone to track plays, listeners, saves, and video creation growth.
                      </p>
                      <button
                        type="button"
                        onClick={() => setUploadOpen(true)}
                        className="min-h-[44px] px-5 py-2 rounded-xl vybe-gradient-bg text-white text-xs font-extrabold cursor-pointer"
                      >
                        Upload Your First Track
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-card border border-white/10 divide-y divide-white/8 overflow-hidden">
                      {activeDashboard.tracks.map((s) => (
                        <div
                          key={s.id}
                          className="p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-white/[0.02]"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-vybePurple/25 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                              {s.coverUrl ? (
                                <img
                                  src={s.coverUrl}
                                  alt={s.title}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Disc3 className="w-5 h-5 text-vybeCyan" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {s.title}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate">
                                {s.artist || s.uploaderHandle} · {s.genre || 'Music'} ·{' '}
                                {s.moderationStatus === 'restricted'
                                  ? 'Restricted'
                                  : s.allowReuse === false
                                  ? 'Reuse Disabled'
                                  : 'Reuse Enabled'}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-4 text-[11px] font-mono tabular-nums text-zinc-200">
                            <span>{formatNumber(s.playsCount ?? 0)} plays</span>
                            <span>{formatNumber(s.uniqueListenersCount ?? 0)} listeners</span>
                            <span className="text-vybeCyan">
                              {formatNumber(s.usesCount)} videos
                            </span>
                            <span>{formatNumber(s.savesCount ?? 0)} saves</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : musicTab === 'saved' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300">
                  Saved Music ({filteredTracks.length})
                </h2>
              </div>
              {filteredTracks.length === 0 ? (
                <div className="rounded-2xl bg-card border border-white/10 p-8 text-center space-y-2">
                  <Bookmark className="w-7 h-7 text-vybeCyan mx-auto" />
                  <div className="text-sm font-bold text-white">No saved tracks yet</div>
                  <p className="text-xs text-zinc-400">
                    Open any song from Music and tap Save to keep it ready for listening or videos.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {filteredTracks.map((t) => renderTrackCard(t, 'Saved'))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Creators to Follow */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5 text-vybeCyan" />
                    <span>Creators to Follow</span>
                  </h2>
                </div>
                {filteredCreators.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No creators match &ldquo;{searchQuery}&rdquo;.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {filteredCreators.map((c) => {
                      const avatarSrc = CREATOR_AVATAR_BY_HANDLE[c.handle];
                      const isFollowing = followedHandleSet.has(c.handle.trim().toLowerCase());
                      return (
                        <div
                          key={c.handle}
                          className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-white/[0.03] border border-white/8 hover:border-vybeCyan/40 transition"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenCreatorProfileByHandle?.(c.handle)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="w-11 h-11 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                              <div className="w-full h-full rounded-full overflow-hidden bg-zinc-900 flex items-center justify-center font-bold text-xs text-white">
                                {avatarSrc ? (
                                  <img
                                    src={avatarSrc}
                                    alt={c.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  c.initials
                                )}
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {c.name}
                              </div>
                              <div className="text-[10px] text-vybeCyan truncate">{c.handle}</div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (onToggleFollowHandle) {
                                onToggleFollowHandle(c.handle);
                              } else {
                                setFollowedCreators((prev) => ({
                                  ...prev,
                                  [c.handle]: !prev[c.handle],
                                }));
                              }
                            }}
                            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer shrink-0 transition ${
                              isFollowing
                                ? 'bg-white/10 text-zinc-200'
                                : 'bg-vybePurple text-white hover:brightness-110'
                            }`}
                          >
                            {isFollowing ? 'Following' : 'Follow'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Trending Music */}
              <div className="pt-2 border-t border-white/8">
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-vybeCyan" />
                    <span>Trending Music</span>
                  </h2>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {trendingMusic.map((t, i) =>
                    renderTrackCard(t, i < 3 ? `#${i + 1} Trending` : undefined)
                  )}
                </div>
              </div>

              {/* Popular Songs */}
              <div className="pt-2 border-t border-white/8">
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                    <Headphones className="w-3.5 h-3.5 text-vybePink" />
                    <span>Popular Songs</span>
                  </h2>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {popularSongs.map((t) => renderTrackCard(t))}
                </div>
              </div>

              {/* Recently Uploaded */}
              <div className="pt-2 border-t border-white/8">
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-vybeCyan" />
                    <span>Recently Uploaded</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setUploadOpen(true)}
                    className="text-[11px] font-bold text-vybeCyan hover:underline cursor-pointer"
                  >
                    + Upload Track
                  </button>
                </div>
                {recentlyUploaded.length === 0 ? (
                  <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-zinc-300">
                      No custom songs uploaded yet — upload an MP3, M4A, or WAV track from your phone to publish here.
                    </div>
                    <button
                      type="button"
                      onClick={() => setUploadOpen(true)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-vybePurple text-white text-xs font-bold cursor-pointer"
                    >
                      Upload Song
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {recentlyUploaded.map((t) => renderTrackCard(t, 'New Upload'))}
                  </div>
                )}
              </div>

              {/* Music Creators */}
              <div className="pt-2 border-t border-white/8">
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-purple-300" />
                    <span>Music Creators</span>
                  </h2>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {musicCreators.map((mc) => (
                    <button
                      key={mc.handle}
                      type="button"
                      onClick={() => onOpenCreatorProfileByHandle?.(mc.handle)}
                      className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-white/[0.03] border border-white/8 hover:border-vybePurple/60 text-left cursor-pointer transition"
                    >
                      <div className="w-10 h-10 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                        <div className="w-full h-full rounded-full overflow-hidden bg-zinc-900 flex items-center justify-center text-xs font-bold text-white">
                          {mc.coverUrl ? (
                            <img
                              src={mc.coverUrl}
                              alt={mc.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            mc.name.slice(0, 2).toUpperCase()
                          )}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{mc.name}</div>
                        <div className="text-[10px] text-zinc-400 font-mono truncate">
                          {mc.tracksCount} track{mc.tracksCount === 1 ? '' : 's'} ·{' '}
                          {formatNumber(mc.totalPlays)} plays
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Recommended Music */}
              <div className="pt-2 border-t border-white/8">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-vybeCyan" />
                    <span>Recommended Music</span>
                  </h2>
                  {onOpenDiscoveryPreferences && (
                    <button
                      type="button"
                      onClick={onOpenDiscoveryPreferences}
                      className="text-[11px] font-bold text-vybeCyan hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>Music Preferences</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {recommendedMusic.map((t) =>
                    renderTrackCard(t, musicRecsById[t.id]?.reason, true)
                  )}
                </div>
              </div>

              {/* Full Searchable Music Library */}
              <div className="pt-2 border-t border-white/8">
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300">
                    Music Library ({filteredTracks.length})
                  </h2>
                </div>
                {filteredTracks.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-4">
                    No music tracks match &ldquo;{searchQuery}&rdquo;.
                  </p>
                ) : (
                  <div className="rounded-2xl bg-card border border-white/10 divide-y divide-white/8 overflow-hidden">
                    {filteredTracks.map((track) => {
                      const playingThis = activeTrack?.id === track.id && isPlaying;
                      return (
                        <div
                          key={`lib-${track.id}`}
                          className="p-3 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => handleTogglePlayTrack(track)}
                              aria-label={playingThis ? `Pause ${track.title}` : `Play ${track.title}`}
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition ${
                                playingThis
                                  ? 'bg-vybePink text-white'
                                  : 'bg-white/8 hover:bg-vybeCyan hover:text-black text-white'
                              }`}
                            >
                              {playingThis ? (
                                <Pause className="w-4 h-4" />
                              ) : (
                                <Play className="w-4 h-4 ml-0.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenTrackDetail(track)}
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="text-xs font-bold text-white hover:text-vybeCyan truncate">
                                {track.title}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate">
                                {track.artist} · {track.genre} · {track.usesDisplay}
                              </div>
                            </button>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleToggleSaveTrack(track)}
                              aria-label={track.isSavedByMe ? 'Remove saved song' : 'Save song'}
                              className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition ${
                                track.isSavedByMe
                                  ? 'bg-vybeCyan/15 border-vybeCyan/50 text-vybeCyan'
                                  : 'bg-white/5 border-white/10 text-zinc-300 hover:text-white'
                              }`}
                            >
                              <Bookmark
                                className={`w-3.5 h-3.5 ${track.isSavedByMe ? 'fill-vybeCyan' : ''}`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTriggerUseSound(track)}
                              disabled={!track.allowReuse}
                              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-vybePurple hover:brightness-110 disabled:opacity-40 text-white text-[11px] font-extrabold cursor-pointer transition"
                            >
                              USE SOUND
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Strictly In-App Embedded Music Player Bar */}
      {activeTrack && (
        <div className="shrink-0 z-30 bg-[#141422]/98 backdrop-blur-xl border-t border-vybeCyan/35 px-3 lg:px-6 py-2.5">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => handleTogglePlayTrack(activeTrack)}
                aria-label={isPlaying ? 'Pause music' : 'Resume music'}
                className="w-11 h-11 rounded-full vybe-gradient-bg flex items-center justify-center text-white shrink-0 cursor-pointer shadow-md"
              >
                {isPlaying ? <Pause className="w-4.5 h-4.5" /> : <Play className="w-4.5 h-4.5 ml-0.5" />}
              </button>

              <button
                type="button"
                onClick={() => handleOpenTrackDetail(activeTrack)}
                className="min-w-0 text-left cursor-pointer"
              >
                <div className="text-xs font-bold text-white truncate hover:text-vybeCyan">
                  {activeTrack.title}
                </div>
                <div className="text-[11px] text-zinc-400 truncate">
                  {activeTrack.artist} · {activeTrack.genre}
                </div>
              </button>
            </div>

            {activeTrack.audioUrl ? (
              <div className="flex items-center gap-2 flex-1 min-w-[180px] max-w-md">
                <span className="text-[10px] font-mono tabular-nums text-zinc-400 shrink-0">
                  {formatDuration(currentTimeSec)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, audioDurationSec || activeTrack.durationSec || 30)}
                  step={0.5}
                  value={Math.min(
                    currentTimeSec,
                    Math.max(1, audioDurationSec || activeTrack.durationSec || 30)
                  )}
                  onChange={(e) => {
                    const t = Number(e.target.value);
                    setCurrentTimeSec(t);
                    if (audioRef.current) {
                      audioRef.current.currentTime = t;
                    }
                  }}
                  aria-label="Seek music playback position"
                  className="flex-1 accent-vybeCyan cursor-pointer"
                />
                <span className="text-[10px] font-mono tabular-nums text-zinc-400 shrink-0">
                  {formatDuration(audioDurationSec || activeTrack.durationSec)}
                </span>
              </div>
            ) : (
              <span className="text-[11px] font-semibold text-vybeCyan">
                In-App Preview · {isPlaying ? 'Playing' : 'Paused'}
              </span>
            )}

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleTriggerUseSound(activeTrack)}
                disabled={!activeTrack.allowReuse}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-vybePurple hover:brightness-110 disabled:opacity-40 text-white text-[11px] font-extrabold cursor-pointer"
              >
                USE SOUND
              </button>
              <button
                type="button"
                onClick={stopPlaybackAndRelease}
                aria-label="Stop music player"
                title="Stop and release audio"
                className="w-9 h-9 rounded-xl bg-white/8 hover:bg-white/15 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Track / Sound Detail Modal */}
      {effectiveDetailTrack && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Track details"
          onClick={() => setDetailTrack(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto no-scrollbar rounded-t-3xl sm:rounded-3xl bg-[#12121C] border border-white/15 p-5 space-y-5 animate-slide-up"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="w-20 h-20 rounded-2xl overflow-hidden border border-white/15 flex items-center justify-center shrink-0"
                  style={{
                    background:
                      VIBE_THEMES[effectiveDetailTrack.themeIndex % VIBE_THEMES.length]
                        .gradient,
                  }}
                >
                  {effectiveDetailTrack.coverUrl ? (
                    <img
                      src={effectiveDetailTrack.coverUrl}
                      alt={effectiveDetailTrack.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Disc3 className="w-9 h-9 text-white/85" />
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-vybeCyan">
                    {effectiveDetailTrack.genre}
                    {effectiveDetailTrack.album ? ` · ${effectiveDetailTrack.album}` : ''}
                  </div>
                  <h3 className="font-display font-extrabold text-lg text-white truncate">
                    {effectiveDetailTrack.title}
                  </h3>
                  <div className="text-xs text-zinc-300">
                    Artist: <strong className="text-white">{effectiveDetailTrack.artist}</strong>{' '}
                    · Uploaded by{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setDetailTrack(null);
                        onOpenCreatorProfileByHandle?.(effectiveDetailTrack.uploaderHandle);
                      }}
                      className="text-vybeCyan font-bold hover:underline cursor-pointer"
                    >
                      {effectiveDetailTrack.uploaderHandle}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDetailTrack(null)}
                aria-label="Close track details"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-zinc-300 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {effectiveDetailTrack.description && (
              <p className="text-xs text-zinc-300 leading-relaxed">
                {effectiveDetailTrack.description}
              </p>
            )}

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-white/[0.04] p-2.5">
                <div className="text-xs font-extrabold text-white font-mono tabular-nums">
                  {effectiveDetailTrack.durationSec > 0
                    ? formatDuration(effectiveDetailTrack.durationSec)
                    : '0:30'}
                </div>
                <div className="text-[10px] text-zinc-400">Duration</div>
              </div>
              <div className="rounded-xl bg-white/[0.04] p-2.5">
                <div className="text-xs font-extrabold text-white font-mono tabular-nums">
                  {formatNumber(effectiveDetailTrack.playsCount)}
                </div>
                <div className="text-[10px] text-zinc-400">Plays</div>
              </div>
              <div className="rounded-xl bg-white/[0.04] p-2.5">
                <div className="text-xs font-extrabold text-vybeCyan font-mono tabular-nums">
                  {formatNumber(effectiveDetailTrack.usesCount)}
                </div>
                <div className="text-[10px] text-zinc-400">Videos</div>
              </div>
              <div className="rounded-xl bg-white/[0.04] p-2.5">
                <div className="text-xs font-extrabold text-white font-mono tabular-nums">
                  {formatNumber(effectiveDetailTrack.savesCount)}
                </div>
                <div className="text-[10px] text-zinc-400">Saves</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleTogglePlayTrack(effectiveDetailTrack)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                {activeTrack?.id === effectiveDetailTrack.id && isPlaying ? (
                  <>
                    <Pause className="w-4 h-4 text-vybePink" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 text-vybeCyan" />
                    <span>Play Track</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleToggleSaveTrack(effectiveDetailTrack)}
                className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
                  effectiveDetailTrack.isSavedByMe
                    ? 'bg-vybeCyan/15 border-vybeCyan text-vybeCyan'
                    : 'bg-white/5 border-white/15 text-zinc-200 hover:text-white'
                }`}
              >
                <Bookmark
                  className={`w-4 h-4 ${
                    effectiveDetailTrack.isSavedByMe ? 'fill-vybeCyan' : ''
                  }`}
                />
                <span>{effectiveDetailTrack.isSavedByMe ? 'Saved' : 'Save'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleTriggerUseSound(effectiveDetailTrack)}
                disabled={!effectiveDetailTrack.allowReuse}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl vybe-gradient-bg hover:brightness-110 disabled:opacity-45 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
              >
                <Film className="w-4 h-4" />
                <span>
                  {effectiveDetailTrack.moderationStatus === 'restricted'
                    ? 'Restricted by Moderation'
                    : effectiveDetailTrack.allowReuse
                    ? 'USE SOUND'
                    : 'Reuse Disabled'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setReportOpen((r) => !r)}
                aria-label="Report copyright or audio issue"
                title="Report copyright infringement"
                className="w-11 h-11 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/10 text-zinc-300 hover:text-rose-300 flex items-center justify-center cursor-pointer"
              >
                <Flag className="w-4 h-4" />
              </button>
            </div>

            {reportOpen && (
              <form
                onSubmit={(e) => void handleSubmitCopyrightReport(e)}
                className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 space-y-2.5"
              >
                <div className="text-xs font-bold text-rose-200">
                  Report Copyright or Audio Policy Violation
                </div>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full bg-[#10101B] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="Unauthorized copyright / unlicensed recording">
                    Unauthorized copyright / unlicensed recording
                  </option>
                  <option value="Impersonating artist or incorrect attribution">
                    Impersonating artist or incorrect attribution
                  </option>
                  <option value="Inappropriate or abusive audio content">
                    Inappropriate or abusive audio content
                  </option>
                </select>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="px-3 py-1.5 rounded-lg bg-white/10 text-xs text-zinc-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={reportSubmitting}
                    className="px-3.5 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {reportSubmitting ? 'Submitting...' : 'Submit Report'}
                  </button>
                </div>
              </form>
            )}

            {/* Videos Using This Sound */}
            <div className="pt-2 border-t border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300">
                  Videos Using This Sound ({detailVideos.length})
                </h4>
                {detailLoading && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-vybeCyan" />
                )}
              </div>

              {detailVideos.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">
                  No videos created with this sound yet — tap USE SOUND to be first!
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {detailVideos.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        stopPlaybackAndRelease();
                        setDetailTrack(null);
                        onJumpToPost?.(v.id);
                      }}
                      className="relative aspect-[3/4] rounded-xl overflow-hidden border border-white/10 hover:border-vybeCyan text-left p-2 flex flex-col justify-end cursor-pointer group"
                      style={{
                        background:
                          VIBE_THEMES[v.themeIndex % VIBE_THEMES.length].gradient,
                      }}
                    >
                      {v.mediaUrl && v.mediaType !== 'video' && (
                        <img
                          src={v.mediaUrl}
                          alt={v.caption}
                          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition"
                        />
                      )}
                      {v.posterUrl && v.mediaType === 'video' && (
                        <img
                          src={v.posterUrl}
                          alt={v.caption}
                          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                      <div className="relative z-10 text-[10px] font-bold text-white truncate">
                        {v.handle}
                      </div>
                      <div className="relative z-10 text-[10px] text-zinc-300 line-clamp-1">
                        {v.caption}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Upload Music Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Upload Music"
          onClick={() => !uploadBusy && setUploadOpen(false)}
        >
          <form
            onSubmit={(e) => void handleSubmitMusicUpload(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto no-scrollbar rounded-t-3xl sm:rounded-3xl bg-[#12121C] border border-white/15 p-5 space-y-3.5 animate-slide-up"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-extrabold text-base text-white">
                  Upload Music to Library
                </h3>
                <p className="text-[11px] text-zinc-400">
                  MP3, M4A, WAV, AAC, OGG, or FLAC up to 25 MB
                </p>
              </div>
              <button
                type="button"
                disabled={uploadBusy}
                onClick={() => setUploadOpen(false)}
                aria-label="Close upload music modal"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              ref={audioFileInputRef}
              type="file"
              accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac"
              onChange={(e) => handleSelectAudioFileForModal(e.target.files?.[0])}
              className="hidden"
            />
            <input
              ref={coverFileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleSelectCoverFileForModal(e.target.files?.[0])}
              className="hidden"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => audioFileInputRef.current?.click()}
                className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-vybeCyan/12 border border-vybeCyan/40 hover:bg-vybeCyan/20 text-left flex items-center gap-2.5 cursor-pointer transition"
              >
                <Music2 className="w-5 h-5 text-vybeCyan shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    {uploadAudioFile ? uploadAudioFile.name : 'Select Audio File *'}
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    {uploadAudioFile
                      ? `${(uploadAudioFile.size / (1024 * 1024)).toFixed(2)} MB${
                          uploadDurationSec > 0 ? ` · ${formatDuration(uploadDurationSec)}` : ''
                        }`
                      : 'Choose song from phone'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => coverFileInputRef.current?.click()}
                className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/15 hover:border-white/30 text-left flex items-center gap-2.5 cursor-pointer transition"
              >
                {uploadCoverPreview ? (
                  <img
                    src={uploadCoverPreview}
                    alt="Cover preview"
                    className="w-9 h-9 rounded-lg object-cover shrink-0"
                  />
                ) : (
                  <ImagePlus className="w-5 h-5 text-vybePink shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    {uploadCoverFile ? 'Cover Art Selected' : 'Cover Artwork (Optional)'}
                  </div>
                  <div className="text-[10px] text-zinc-400">JPG, PNG, WebP</div>
                </div>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                  Track Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={72}
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="e.g. Nairobi Sunset"
                  className="w-full bg-white/[0.05] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                  Artist Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={uploadArtist}
                  onChange={(e) => setUploadArtist(e.target.value)}
                  placeholder="Artist or Producer"
                  className="w-full bg-white/[0.05] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                  Album (Optional)
                </label>
                <input
                  type="text"
                  maxLength={72}
                  value={uploadAlbum}
                  onChange={(e) => setUploadAlbum(e.target.value)}
                  placeholder="EP / Single / Album"
                  className="w-full bg-white/[0.05] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                  Music Genre
                </label>
                <select
                  value={uploadGenre}
                  onChange={(e) => setUploadGenre(e.target.value)}
                  className="w-full bg-[#191926] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
                >
                  {MUSIC_GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                Tags (comma separated)
              </label>
              <input
                type="text"
                value={uploadTagsInput}
                onChange={(e) => setUploadTagsInput(e.target.value)}
                placeholder="afrobeats, instrumental, workout"
                className="w-full bg-white/[0.05] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                Description (Optional)
              </label>
              <textarea
                rows={2}
                maxLength={400}
                value={uploadDescription}
                onChange={(e) => setUploadDescription(e.target.value)}
                placeholder="Notes, BPM, credits, or mood..."
                className="w-full bg-white/[0.05] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan resize-none"
              />
            </div>

            <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={uploadAllowReuse}
                onChange={(e) => setUploadAllowReuse(e.target.checked)}
                className="w-4 h-4 accent-vybeCyan shrink-0"
              />
              <span>Allow creators to reuse this sound in Vybe Connect videos</span>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={uploadRightsChecked}
                onChange={(e) => setUploadRightsChecked(e.target.checked)}
                className="w-4 h-4 accent-vybePurple shrink-0 mt-0.5"
              />
              <span>
                I confirm that I own the rights or have permission to upload and share this track on Vybe Connect. *
              </span>
            </label>

            {uploadError && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3 py-2 text-xs text-rose-200">
                {uploadError}
              </div>
            )}

            {uploadProgressPct !== null && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono text-vybeCyan">
                  <span>Uploading music track...</span>
                  <span>{uploadProgressPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-vybeCyan transition-all duration-200"
                    style={{ width: `${uploadProgressPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={uploadBusy}
                onClick={() => setUploadOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white/8 text-xs font-bold text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploadBusy}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl vybe-gradient-bg hover:brightness-110 disabled:opacity-55 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {uploadBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Publishing...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Publish Music Track</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
