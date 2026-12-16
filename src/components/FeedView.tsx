import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Flag,
  Heart,
  Lock,
  MessageCircle,
  Music2,
  Play,
  Plus,
  RefreshCw,
  Repeat2,
  Search,
  Share2,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { requestPrivateMediaStreamUrl } from '../lib/mediaUpload';
import { VIBE_THEMES } from '../data/seedData';
import {
  AppSection,
  FeedMode,
  GiftTier,
  LiveChatMessage,
  UserSubscriptionState,
  VybePost,
} from '../types/vybe';
import { LiveStreamView } from './LiveStreamView';
import { MotionCanvas } from './MotionCanvas';
import { VybePremiumBadge } from './VybePremiumBadge';
import { VerifiedBadge } from './VerifiedBadge';
import { isOfficialVybeAccount } from '../utils/verification';

interface HeartBurst {
  id: string;
  x: number;
  y: number;
}

const EMPTY_BURSTS: HeartBurst[] = [];

interface FeedViewProps {
  posts: VybePost[];
  feedMode: FeedMode;
  activePostId: string;
  soundEnabled: boolean;
  unreadCount?: number;
  pendingFriendRequestsCount?: number;
  followedHandles?: string[];
  liveHostUid?: string;
  liveHostHandle: string;
  liveHostInitials: string;
  liveHostVerified?: boolean;
  liveTitle: string;
  liveCategory: string;
  liveAllowGifts: boolean;
  giftsVisible?: boolean;
  giftCatalog?: GiftTier[];
  liveDiamonds: number;
  liveViewerCount: number;
  liveFollowed: boolean;
  coins: number;
  liveMessages: LiveChatMessage[];
  ws?: WebSocket | null;
  userHandle?: string;
  currentUserAvatarUrl?: string;
  dataSaverEnabled?: boolean;
  onTrackWatchSeconds?: (postId: string, seconds: number) => void;
  onCompleteWatch?: (postId: string) => void;
  onNotInterestedPost?: (post: VybePost) => void;
  onHideCreator?: (post: VybePost) => void;
  onBlockAccount?: (post: VybePost) => void;
  onOpenDiscoveryPreferences?: () => void;
  onOpenWatchHistory?: () => void;
  hasMoreForYou?: boolean;
  loadingMoreForYou?: boolean;
  onLoadMoreForYou?: () => void;
  onSwitchFeedMode: (mode: FeedMode) => void;
  onActivePostChange: (postId: string) => void;
  onActivePostPausedChange?: (paused: boolean) => void;
  externalPaused?: boolean;
  onToggleSound: () => void;
  onToggleLike: (postId: string) => void;
  onDoubleTapLike: (postId: string) => void;
  onToggleSave: (postId: string) => void;
  onToggleFollow: (postId: string) => void;
  onOpenCreatorProfile?: (post: VybePost) => void;
  onOpenComments: (postId: string) => void;
  onOpenGiftTray: (recipientHandle: string, isLive: boolean) => void;
  onSendQuickGift: (recipientHandle: string, giftId: string, isLive: boolean) => void;
  onOpenTopUp: () => void;
  onSharePost: (postId: string) => void;
  onToggleRepost?: (postId: string) => void;
  onReportTarget: (targetType: 'video' | 'stream', targetId: string) => void;
  onHashtagClick: (tag: string) => void;
  onOpenDiscover: () => void;
  onOpenFriends?: () => void;
  onOpenNotifications?: () => void;
  onOpenHub: () => void;
  onToggleLiveFollow: () => void;
  onSendLiveChat: (text: string) => void;
  onUploadPhoneMusic?: (file: File) => void;
  onOpenMusicDiscover?: (soundName?: string) => void;
  onRegisterView?: (postId: string) => void;
  onPromoteVideo?: (postId: string) => void;
  premiumState?: UserSubscriptionState | null;
  getAuthToken?: () => Promise<string | null>;
  onOpenPremium?: () => void;
  onNavigateSection?: (section: AppSection) => void;
}

interface ManagedFeedVideoProps {
  postId: string;
  src: string;
  posterUrl?: string;
  themeAccent?: string;
  isActive: boolean;
  isPaused: boolean;
  soundEnabled: boolean;
  videoVolume?: number;
  dataSaverEnabled?: boolean;
  getAuthToken?: () => Promise<string | null>;
  onTrackWatchSeconds?: (postId: string, seconds: number) => void;
  onCompleteWatch?: (postId: string) => void;
  onMediaError: (postId: string) => void;
}

function pauseAllOtherFeedVideos(currentEl: HTMLVideoElement): void {
  if (typeof document === 'undefined') return;
  const nodes = document.querySelectorAll<HTMLVideoElement>('video[data-feed-video="true"]');
  nodes.forEach((node) => {
    if (node !== currentEl && !node.paused) {
      try {
        node.pause();
      } catch {
        // ignore pause errors
      }
    }
  });
}

async function diagnoseVideoLoadError(
  resolvedUrl: string | null,
  rawSrc: string,
  mediaErrorCode?: number
): Promise<string> {
  if (!rawSrc || rawSrc.startsWith('blob:')) {
    return 'This video was saved with an expired temporary link and needs to be re-uploaded.';
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'No internet connection. Tap Retry when you are back online.';
  }
  const probeTarget = resolvedUrl || rawSrc;
  const isSameOriginMedia =
    probeTarget.startsWith('/uploads/') || probeTarget.startsWith('/api/media/');
  if (isSameOriginMedia && typeof fetch === 'function') {
    try {
      const res = await fetch(probeTarget, { method: 'HEAD', cache: 'no-store' });
      if (res.status === 404) {
        return 'Video file is unavailable or was removed from storage.';
      }
      if (res.status === 401 || res.status === 403) {
        return 'Sign in with an authorized account to watch this private video.';
      }
      if (res.status >= 500) {
        return 'Server error loading this video. Tap Retry in a moment.';
      }
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct && !ct.startsWith('video/')) {
        return 'Video file could not be streamed from storage (invalid response type).';
      }
      if (mediaErrorCode === 4) {
        return 'Video format unsupported on this device.';
      }
    } catch {
      return 'Network error while reaching video storage. Tap Retry.';
    }
  }
  if (mediaErrorCode === 2) {
    return 'Network interrupted while streaming video. Tap Retry.';
  }
  if (mediaErrorCode === 3) {
    return 'Video decoding failed on this device. Tap Retry.';
  }
  if (mediaErrorCode === 4) {
    return 'Video format unsupported on this device.';
  }
  return 'Video could not be loaded. Tap Retry.';
}

const ManagedFeedVideo = React.memo(function ManagedFeedVideo({
  postId,
  src,
  posterUrl,
  themeAccent = '#A020F0',
  isActive,
  isPaused,
  soundEnabled,
  videoVolume = 1,
  dataSaverEnabled = false,
  getAuthToken,
  onTrackWatchSeconds,
  onCompleteWatch,
  onMediaError,
}: ManagedFeedVideoProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const errorSeqRef = useRef(0);
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() =>
    src && !src.startsWith('/api/media/private/') ? src : null
  );
  const [resolvedPoster, setResolvedPoster] = useState<string | undefined>(() =>
    posterUrl && !posterUrl.startsWith('/api/media/private/') ? posterUrl : undefined
  );
  const [retryNonce, setRetryNonce] = useState(0);
  const [hasFirstFrame, setHasFirstFrame] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const watchRef = useRef<{ lastTime: number; pendingSec: number; totalSec: number; completed: boolean }>({
    lastTime: 0,
    pendingSec: 0,
    totalSec: 0,
    completed: false,
  });

  // Set inline playback vendor attributes for older Android WebViews / mobile browsers
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.setAttribute('webkit-playsinline', 'true');
    el.setAttribute('x5-playsinline', 'true');
    el.setAttribute('x5-video-player-type', 'h5');
  }, []);

  // Resolve playback URL (including short-lived signed stream tokens for private encrypted videos)
  useEffect(() => {
    let cancelled = false;
    setVideoError(null);
    setHasFirstFrame(false);
    setIsBuffering(Boolean(isActive && !isPaused));

    if (!src) {
      setResolvedSrc(null);
      setIsBuffering(false);
      return;
    }
    if (src.startsWith('blob:')) {
      setResolvedSrc(null);
      setIsBuffering(false);
      setVideoError('This video was stored temporarily and is no longer available. Please re-upload.');
      return;
    }
    if (src.startsWith('/api/media/private/')) {
      setResolvedSrc(null);
      void requestPrivateMediaStreamUrl(src, getAuthToken).then((signedUrl) => {
        if (cancelled) return;
        if (!signedUrl) {
          setIsBuffering(false);
          setVideoError('Sign in with an authorized account to watch this private video.');
          return;
        }
        const finalUrl = retryNonce > 0 ? `${signedUrl}&_r=${retryNonce}` : signedUrl;
        setResolvedSrc(finalUrl);
      });
      return () => {
        cancelled = true;
      };
    }

    if (retryNonce > 0 && src.startsWith('/uploads/')) {
      const sep = src.includes('?') ? '&' : '?';
      setResolvedSrc(`${src}${sep}_r=${Date.now()}_${retryNonce}`);
    } else {
      setResolvedSrc(src);
    }

    return () => {
      cancelled = true;
    };
  }, [src, postId, retryNonce, getAuthToken]);

  // Resolve poster URL when private
  useEffect(() => {
    let cancelled = false;
    if (!posterUrl || posterUrl.startsWith('blob:')) {
      setResolvedPoster(undefined);
      return;
    }
    if (!posterUrl.startsWith('/api/media/private/')) {
      setResolvedPoster(posterUrl);
      return;
    }
    setResolvedPoster(undefined);
    void requestPrivateMediaStreamUrl(posterUrl, getAuthToken).then((signedUrl) => {
      if (!cancelled && signedUrl) setResolvedPoster(signedUrl);
    });
    return () => {
      cancelled = true;
    };
  }, [posterUrl, getAuthToken, retryNonce]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const clampedVol = Math.max(0, Math.min(1, Number.isFinite(videoVolume) ? videoVolume : 1));
    const shouldMute = !soundEnabled || !isActive || clampedVol === 0;
    el.volume = shouldMute ? 0 : clampedVol;
    el.muted = shouldMute;
  }, [soundEnabled, isActive, videoVolume]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (isActive && !isPaused && resolvedSrc && !videoError) {
      pauseAllOtherFeedVideos(el);
      const clampedVol = Math.max(0, Math.min(1, Number.isFinite(videoVolume) ? videoVolume : 1));
      const shouldMute = !soundEnabled || clampedVol === 0;
      el.muted = shouldMute;
      el.volume = shouldMute ? 0 : clampedVol;
      if (el.readyState >= 2) {
        setHasFirstFrame(true);
        setIsBuffering(false);
      }
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // If unmuted autoplay was blocked before user gesture, retry muted so video never freezes
          if (!el.muted) {
            el.muted = true;
            void el.play().catch(() => {});
          }
        });
      }
    } else {
      setIsBuffering(false);
      if (!el.paused) {
        el.pause();
      }
    }
  }, [isActive, isPaused, resolvedSrc, soundEnabled, videoVolume, videoError]);

  // Pause playback immediately if browser tab or mobile app moves to the background
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVis = () => {
      const el = videoRef.current;
      if (!el) return;
      if (document.hidden && !el.paused) {
        el.pause();
      }
    };
    document.addEventListener('visibilitychange', handleVis);
    return () => document.removeEventListener('visibilitychange', handleVis);
  }, []);

  // Release hardware video decoder buffers immediately when this slide leaves the active window
  useEffect(() => {
    const el = videoRef.current;
    return () => {
      if (!el) return;
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  return (
    <>
      {/* Underlying gradient or poster frame prevents blank/black flashes before first decoded frame */}
      {!hasFirstFrame && (
        resolvedPoster ? (
          <img
            src={resolvedPoster}
            alt=""
            aria-hidden="true"
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none touch-pan-y"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none select-none"
            style={{
              background: `linear-gradient(160deg, #0D0D16 0%, ${themeAccent}38 52%, #090910 100%)`,
            }}
          />
        )
      )}
      {resolvedSrc && (
        <video
          ref={videoRef}
          data-feed-video="true"
          src={resolvedSrc}
          poster={resolvedPoster}
          preload={dataSaverEnabled ? (isActive ? 'metadata' : 'none') : isActive ? 'auto' : 'metadata'}
          loop
          playsInline
          disablePictureInPicture
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          muted={!soundEnabled || !isActive || (videoVolume ?? 1) === 0}
          onLoadStart={() => {
            if (isActive && !isPaused) setIsBuffering(true);
          }}
          onLoadedData={() => {
            setHasFirstFrame(true);
            setIsBuffering(false);
            setVideoError(null);
          }}
          onCanPlay={() => {
            setIsBuffering(false);
          }}
          onWaiting={() => {
            if (isActive && !isPaused) setIsBuffering(true);
          }}
          onPlaying={() => {
            setHasFirstFrame(true);
            setIsBuffering(false);
            setVideoError(null);
          }}
          onTimeUpdate={(e) => {
            if (isPaused || !isActive) return;
            const cur = e.currentTarget.currentTime;
            const dur = e.currentTarget.duration;
            if (!hasFirstFrame && cur > 0) setHasFirstFrame(true);
            const rec = watchRef.current;
            const delta = cur - rec.lastTime;
            if (delta > 0 && delta < 3) {
              rec.pendingSec += delta;
              rec.totalSec += delta;
            }
            rec.lastTime = cur;
            if (onTrackWatchSeconds && rec.pendingSec >= 5) {
              const flush = Math.floor(rec.pendingSec);
              rec.pendingSec -= flush;
              onTrackWatchSeconds(postId, flush);
            }
            if (
              !rec.completed &&
              onCompleteWatch &&
              ((Number.isFinite(dur) && dur > 0 && cur / dur >= 0.8) || rec.totalSec >= 12)
            ) {
              rec.completed = true;
              onCompleteWatch(postId);
            }
          }}
          onError={(e) => {
            setIsBuffering(false);
            const code = e.currentTarget.error?.code;
            const seq = ++errorSeqRef.current;
            void diagnoseVideoLoadError(resolvedSrc, src, code).then((friendlyMsg) => {
              if (errorSeqRef.current === seq) {
                setVideoError(friendlyMsg);
              }
            });
            if (!src) {
              onMediaError(postId);
            }
          }}
          className={`absolute inset-0 w-full h-full object-cover pointer-events-none select-none touch-pan-y transition-opacity duration-150 ${
            hasFirstFrame ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
      {isActive && !isPaused && (!hasFirstFrame || isBuffering) && !videoError && (
        <div
          aria-hidden="true"
          data-testid="feed-video-buffering"
          className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none"
        >
          <div className="w-9 h-9 rounded-full border-2 border-vybeCyan border-t-transparent animate-spin bg-black/35" />
        </div>
      )}
      {isActive && videoError && (
        <div
          data-testid="feed-video-error"
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 z-15 flex flex-col items-center justify-center bg-black/75 p-6 text-center"
        >
          <p className="text-xs font-bold text-white max-w-[260px] mb-3 leading-relaxed">
            {videoError}
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              errorSeqRef.current += 1;
              setVideoError(null);
              setHasFirstFrame(false);
              setIsBuffering(true);
              setRetryNonce((n) => n + 1);
            }}
            className="px-4 py-2 rounded-full bg-vybeCyan text-black text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 hover:brightness-110 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Video
          </button>
        </div>
      )}
    </>
  );
});

interface FeedPostSlideProps {
  post: VybePost;
  idx: number;
  distanceFromActive: number;
  isPaused: boolean;
  soundEnabled: boolean;
  bursts: HeartBurst[];
  imageFailed: boolean;
  avatarFailed: boolean;
  currentUserAvatarUrl?: string;
  dataSaverEnabled?: boolean;
  onSingleClick: (e: React.MouseEvent<HTMLElement>, postId: string) => void;
  onDoubleClick: (e: React.MouseEvent<HTMLElement>, postId: string) => void;
  onMediaError: (postId: string) => void;
  onAvatarError: (postId: string) => void;
  onTrackWatchSeconds?: (postId: string, seconds: number) => void;
  onCompleteWatch?: (postId: string) => void;
  onToggleFollow: (postId: string) => void;
  onOpenCreatorProfile?: (post: VybePost) => void;
  onToggleLike: (postId: string) => void;
  onOpenComments: (postId: string) => void;
  onSharePost: (postId: string) => void;
  onToggleRepost?: (postId: string) => void;
  onToggleSave: (postId: string) => void;
  onOpenMusic: (soundName?: string) => void;
  onReportVideo: (postId: string) => void;
  onNotInterestedPost?: (post: VybePost) => void;
  onHideCreator?: (post: VybePost) => void;
  onBlockAccount?: (post: VybePost) => void;
  onOpenDiscoveryPreferences?: () => void;
  onOpenWatchHistory?: () => void;
  onHashtagClick: (tag: string) => void;
  onPromoteVideo?: (postId: string) => void;
  getAuthToken?: () => Promise<string | null>;
  showOwnPremiumBadge?: boolean;
}

const FeedPostSlide = React.memo(function FeedPostSlide({
  post,
  idx,
  distanceFromActive,
  isPaused,
  soundEnabled,
  bursts,
  imageFailed,
  avatarFailed,
  currentUserAvatarUrl,
  dataSaverEnabled = false,
  onSingleClick,
  onDoubleClick,
  onMediaError,
  onAvatarError,
  onTrackWatchSeconds,
  onCompleteWatch,
  onToggleFollow,
  onOpenCreatorProfile,
  onToggleLike,
  onOpenComments,
  onSharePost,
  onToggleRepost,
  onToggleSave,
  onOpenMusic,
  onReportVideo,
  onHashtagClick,
  onPromoteVideo,
  getAuthToken,
  showOwnPremiumBadge = false,
}: FeedPostSlideProps) {
  const isActive = distanceFromActive === 0;
  const inMediaWindow = distanceFromActive <= 1;
  const showPhoto = Boolean(post.mediaUrl) && !imageFailed;
  const resolvedCreatorAvatarUrl =
    post.authorAvatarUrl || (post.isMine ? currentUserAvatarUrl : undefined);
  const showCreatorAvatar = Boolean(resolvedCreatorAvatarUrl) && !avatarFailed;
  const theme = VIBE_THEMES[post.themeIndex % VIBE_THEMES.length];

  return (
    <article
      data-post-id={post.id}
      onClick={(e) => onSingleClick(e, post.id)}
      onDoubleClick={(e) => onDoubleClick(e, post.id)}
      className="feed-snap-item flex flex-col justify-end overflow-hidden select-none cursor-pointer bg-obsidian"
    >
      {/* Visual Backdrop: Windowed Video, Async-Decoded Image, or Windowed MotionCanvas */}
      {showPhoto ? (
        post.mediaType === 'video' ? (
          inMediaWindow && post.mediaUrl ? (
            <ManagedFeedVideo
              postId={post.id}
              src={post.mediaUrl}
              posterUrl={post.posterUrl}
              themeAccent={theme.accent}
              isActive={isActive}
              isPaused={isPaused}
              soundEnabled={soundEnabled}
              videoVolume={post.videoVolume}
              dataSaverEnabled={dataSaverEnabled}
              getAuthToken={getAuthToken}
              onTrackWatchSeconds={onTrackWatchSeconds}
              onCompleteWatch={onCompleteWatch}
              onMediaError={onMediaError}
            />
          ) : post.posterUrl && !post.posterUrl.startsWith('/api/media/private/') ? (
            <img
              src={post.posterUrl}
              alt={`${post.authorName} — ${post.visualTag}`}
              loading="lazy"
              decoding="async"
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none touch-pan-y"
            />
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0 w-full h-full pointer-events-none select-none"
              style={{
                background: `linear-gradient(160deg, #10101B 0%, ${theme.accent}33 50%, #10101B 100%)`,
              }}
            />
          )
        ) : (
          <img
            src={post.mediaUrl}
            alt={`${post.authorName} — ${post.visualTag}`}
            referrerPolicy="no-referrer"
            loading={distanceFromActive <= 2 ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={isActive ? 'high' : 'low'}
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            onError={() => onMediaError(post.id)}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none touch-pan-y"
          />
        )
      ) : inMediaWindow ? (
        <MotionCanvas
          mode="feed"
          themeIndex={post.themeIndex}
          seedOffset={idx}
          paused={isPaused}
          active={isActive}
          className="absolute inset-0 w-full h-full"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 w-full h-full"
          style={{
            background: `linear-gradient(160deg, #10101B 0%, ${theme.accent}2E 50%, #10101B 100%)`,
          }}
        />
      )}

      {/* Top & Bottom Contrast Scrim */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/75 via-transparent to-black/25"
      />

      {/* Promoted / Private Badges */}
      {(post.isPromoted || post.isPrivate) && (
        <div className="absolute top-[max(84px,calc(env(safe-area-inset-top)+78px))] left-3 z-20 flex items-center gap-1.5 pointer-events-none">
          {post.isPromoted && (
            <div className="px-2 py-0.5 rounded bg-black/60 text-[10px] font-semibold text-vybeCyan inline-flex items-center gap-1">
              <Sparkles className="w-2.5 h-2.5 text-vybeCyan" />
              <span>Promoted</span>
            </div>
          )}
          {post.isPrivate && (
            <div className="px-2 py-0.5 rounded bg-black/65 border border-white/15 text-[10px] font-semibold text-zinc-100 inline-flex items-center gap-1">
              <Lock className="w-2.5 h-2.5 text-vybeCyan" />
              <span>Private · Only You</span>
            </div>
          )}
        </div>
      )}

      {/* Double-tap heart bursts */}
      {bursts.map((b) => (
        <div
          key={b.id}
          className="heart-burst absolute z-40 text-6xl drop-shadow-[0_0_20px_rgba(255,42,133,0.9)]"
          style={{ left: `${b.x}px`, top: `${b.y}px` }}
        >
          💖
        </div>
      ))}

      {/* Subtle Paused Play Indicator (no dark overlay or dimming) */}
      {isPaused && (
        <div
          aria-hidden="true"
          data-testid="feed-paused-indicator"
          className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none select-none"
        >
          <Play className="w-10 h-10 text-white/85 fill-white/75 ml-0.5 transition-opacity duration-150" />
        </div>
      )}

      {/* Compact Right Vertical Action Rail */}
      <div className="absolute right-2.5 bottom-[max(14px,env(safe-area-inset-bottom))] z-20 flex flex-col items-center gap-1.5">
        {/* Creator Avatar + Follow Badge */}
        <div className="relative mb-1">
          <button
            type="button"
            data-creator-trigger="true"
            onClick={(e) => {
              e.stopPropagation();
              onOpenCreatorProfile?.(post);
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            aria-label={`Open ${post.handle} profile`}
            title={`View ${post.handle} profile`}
            className="w-10 h-10 rounded-full vybe-gradient-bg p-0.5 shadow-lg block cursor-pointer transition hover:scale-105 active:scale-95"
          >
            <div className="w-full h-full rounded-full bg-zinc-900 overflow-hidden flex items-center justify-center font-display font-extrabold text-[11px] text-white">
              {showCreatorAvatar ? (
                <img
                  src={resolvedCreatorAvatarUrl}
                  alt={post.authorName || post.handle}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  onError={() => onAvatarError(post.id)}
                  className="w-full h-full object-cover"
                />
              ) : (
                post.avatarInitials
              )}
            </div>
          </button>
          {!post.isMine && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFollow(post.id);
              }}
              onDoubleClick={(e) => e.stopPropagation()}
              aria-label={
                post.followed ? `Unfollow ${post.handle}` : `Follow ${post.handle}`
              }
              className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-4.5 h-4.5 rounded-full flex items-center justify-center shadow-md transition active:scale-90 cursor-pointer ${
                post.followed ? 'bg-white text-obsidian' : 'bg-vybePurple text-white'
              }`}
            >
              {post.followed ? (
                <Check className="w-2.5 h-2.5 stroke-[3]" />
              ) : (
                <Plus className="w-2.5 h-2.5 stroke-[3]" />
              )}
            </button>
          )}
        </div>

        {/* Like */}
        <button
          type="button"
          onClick={() => onToggleLike(post.id)}
          aria-label={post.liked ? 'Unlike Vybe' : 'Like Vybe'}
          className="flex flex-col items-center gap-0.5 cursor-pointer group"
        >
          <div
            className={`w-9 h-9 rounded-full bg-black/45 flex items-center justify-center transition active:scale-75 ${
              post.liked ? 'text-vybePink' : 'text-white group-hover:text-vybePink'
            }`}
          >
            <Heart className={`w-5 h-5 drop-shadow ${post.liked ? 'fill-vybePink' : ''}`} />
          </div>
          <span className="text-[10px] font-bold text-white drop-shadow font-mono tabular-nums">
            {post.likes.toLocaleString()}
          </span>
        </button>

        {/* Comment */}
        <button
          type="button"
          onClick={() => onOpenComments(post.id)}
          aria-label="Open comments"
          className="flex flex-col items-center gap-0.5 cursor-pointer group"
        >
          <div className="w-9 h-9 rounded-full bg-black/45 flex items-center justify-center text-white group-hover:text-vybeCyan active:scale-90 transition">
            <MessageCircle className="w-5 h-5 drop-shadow" />
          </div>
          <span className="text-[10px] font-bold text-white drop-shadow font-mono tabular-nums">
            {post.comments.length}
          </span>
        </button>

        {/* Share */}
        <button
          type="button"
          onClick={() => onSharePost(post.id)}
          aria-label="Share Vybe"
          className="flex flex-col items-center gap-0.5 cursor-pointer group"
        >
          <div className="w-9 h-9 rounded-full bg-black/45 flex items-center justify-center text-white group-hover:text-vybeCyan active:scale-90 transition">
            <Share2 className="w-4.5 h-4.5 drop-shadow" />
          </div>
          <span className="text-[10px] font-bold text-white drop-shadow font-mono tabular-nums">
            {post.shares.toLocaleString()}
          </span>
        </button>

        {/* Repost */}
        {onToggleRepost && (
          <button
            type="button"
            onClick={() => onToggleRepost(post.id)}
            aria-label={post.reposted ? 'Undo Repost' : 'Repost Vybe'}
            className="flex flex-col items-center gap-0.5 cursor-pointer group"
          >
            <div
              className={`w-9 h-9 rounded-full bg-black/45 flex items-center justify-center transition active:scale-90 ${
                post.reposted ? 'text-emerald-400' : 'text-white group-hover:text-emerald-400'
              }`}
            >
              <Repeat2 className="w-4.5 h-4.5 drop-shadow" />
            </div>
            <span className="text-[10px] font-bold text-white drop-shadow font-mono tabular-nums">
              {(post.reposts ?? 0).toLocaleString()}
            </span>
          </button>
        )}

        {/* Save */}
        <button
          type="button"
          onClick={() => onToggleSave(post.id)}
          aria-label={post.saved ? 'Unsave Vybe' : 'Save Vybe'}
          className="flex flex-col items-center gap-0.5 cursor-pointer group"
        >
          <div
            className={`w-9 h-9 rounded-full bg-black/45 flex items-center justify-center transition active:scale-90 ${
              post.saved ? 'text-vybeCyan' : 'text-white'
            }`}
          >
            <Bookmark
              className={`w-4.5 h-4.5 drop-shadow ${post.saved ? 'fill-vybeCyan' : ''}`}
            />
          </div>
          <span className="text-[10px] font-bold text-white drop-shadow">
            {post.saved ? 'Saved' : 'Save'}
          </span>
        </button>

        {/* Open Discover Trending Sounds & Audio Library */}
        <button
          type="button"
          onClick={() => onOpenMusic(post.sound)}
          aria-label="Open Trending Sounds & Music Discover"
          title="Explore Trending Sounds & Music"
          className="flex flex-col items-center gap-0.5 cursor-pointer group"
        >
          <div
            className={`w-9 h-9 rounded-full bg-black/45 flex items-center justify-center transition active:scale-90 ${
              soundEnabled ? 'text-vybeCyan' : 'text-white hover:text-vybeCyan'
            }`}
          >
            <Music2 className="w-4.5 h-4.5 drop-shadow" />
          </div>
          <span className="text-[10px] font-bold text-white drop-shadow">Music</span>
        </button>
      </div>

      {/* Unobtrusive Bottom-Left Creator Metadata, Caption & Sound */}
      <div className="relative z-10 pl-3.5 pr-16 pb-[max(14px,env(safe-area-inset-bottom))] pt-6">
        <div className="flex items-center gap-1.5 mb-0.5">
          <button
            type="button"
            data-creator-trigger="true"
            onClick={(e) => {
              e.stopPropagation();
              onOpenCreatorProfile?.(post);
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            aria-label={`Open ${post.handle} profile`}
            className="font-display font-extrabold text-sm text-white hover:text-vybeCyan transition drop-shadow cursor-pointer text-left"
          >
            {post.handle}
          </button>
          {post.verified && (
            <VerifiedBadge
              size="sm"
              isOfficial={isOfficialVybeAccount({ uid: post.authorUid })}
            />
          )}
          {post.isMine && showOwnPremiumBadge && (
            <VybePremiumBadge active showBadge size="xs" />
          )}
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-300/90 tabular-nums drop-shadow">
            <Eye className="w-3 h-3 text-vybeCyan" />
            {(post.views ?? 0).toLocaleString()}
          </span>
          <button
            type="button"
            onClick={() => onReportVideo(post.id)}
            aria-label={`Report ${post.handle} video`}
            title="Report content"
            className="p-0.5 text-zinc-400/80 hover:text-vybePink transition cursor-pointer"
          >
            <Flag className="w-3 h-3" />
          </button>
        </div>

        <p className="text-[11px] text-zinc-100 leading-snug mb-1.5 line-clamp-2 max-w-[310px] drop-shadow">
          {post.caption}
        </p>

        {/* Lightweight Sound & Hashtag Links */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 max-w-[310px]">
          <button
            type="button"
            onClick={() => onOpenMusic(post.sound)}
            title="Explore Trending Sounds & Music"
            className="flex items-center gap-1 bg-black/45 px-2 py-0.5 rounded-full text-[10px] font-medium text-white hover:text-vybeCyan transition cursor-pointer max-w-[175px]"
          >
            <Music2 className="w-3 h-3 text-vybeCyan shrink-0" />
            <span className="truncate">{post.sound}</span>
          </button>

          {post.hashtags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onHashtagClick(tag)}
              className="text-[11px] font-semibold text-zinc-200 hover:text-vybeCyan transition cursor-pointer drop-shadow"
            >
              {tag}
            </button>
          ))}
          {post.isMine && onPromoteVideo && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPromoteVideo(post.id);
              }}
              className="px-2 py-0.5 rounded-full bg-vybeCyan/20 text-[10px] font-bold text-vybeCyan hover:bg-vybeCyan/30 transition cursor-pointer inline-flex items-center gap-1"
            >
              <Sparkles className="w-2.5 h-2.5" />
              <span>Promote</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
});

export function FeedView({
  posts,
  feedMode,
  activePostId,
  soundEnabled,
  pendingFriendRequestsCount = 0,
  followedHandles = [],
  liveHostUid,
  liveHostHandle,
  liveHostInitials,
  liveHostVerified = false,
  liveTitle,
  liveCategory,
  liveAllowGifts,
  giftsVisible = false,
  giftCatalog,
  liveDiamonds,
  liveViewerCount,
  liveFollowed,
  coins,
  liveMessages,
  ws,
  userHandle,
  currentUserAvatarUrl,
  dataSaverEnabled = false,
  onTrackWatchSeconds,
  onCompleteWatch,
  hasMoreForYou = false,
  loadingMoreForYou = false,
  onLoadMoreForYou,
  onSwitchFeedMode,
  onActivePostChange,
  onActivePostPausedChange,
  externalPaused = false,
  onToggleSound,
  onToggleLike,
  onDoubleTapLike,
  onToggleSave,
  onToggleFollow,
  onOpenCreatorProfile,
  onOpenComments,
  onOpenGiftTray,
  onSendQuickGift,
  onOpenTopUp,
  onSharePost,
  onToggleRepost,
  onReportTarget,
  onHashtagClick,
  onOpenDiscover,
  onOpenFriends,
  onToggleLiveFollow,
  onSendLiveChat,
  onUploadPhoneMusic,
  onOpenMusicDiscover,
  onRegisterView,
  onPromoteVideo,
  premiumState = null,
  getAuthToken,
  onNavigateSection,
}: FeedViewProps) {
  const showOwnPremiumBadge = Boolean(
    premiumState?.entitlements?.isActive && premiumState?.preferences?.showBadge !== false
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const musicUploadInputRef = useRef<HTMLInputElement | null>(null);
  const viewedPostsRef = useRef<Set<string>>(new Set());
  const lastObservedPostIdRef = useRef<string | null>(null);
  const tapTimerRef = useRef<number | null>(null);

  const [bursts, setBursts] = useState<Record<string, HeartBurst[]>>({});
  const [pausedPosts, setPausedPosts] = useState<Record<string, boolean>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (feedMode === 'live' || externalPaused) {
      onActivePostPausedChange?.(true);
    } else {
      onActivePostPausedChange?.(Boolean(pausedPosts[activePostId]));
    }
  }, [feedMode, externalPaused, activePostId, pausedPosts, onActivePostPausedChange]);

  useEffect(() => {
    if (feedMode === 'live' || !activePostId || !onRegisterView) return;
    if (viewedPostsRef.current.has(activePostId)) return;
    viewedPostsRef.current.add(activePostId);
    onRegisterView(activePostId);
  }, [activePostId, feedMode, onRegisterView]);

  const handleTriggerPhoneMusicUpload = useCallback(() => {
    if (musicUploadInputRef.current) {
      musicUploadInputRef.current.value = '';
      musicUploadInputRef.current.click();
    } else {
      onToggleSound();
    }
  }, [onToggleSound]);

  const handlePhoneMusicFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadPhoneMusic?.(file);
    }
  };

  const prevFeedModeRef = useRef<FeedMode>(feedMode);

  const normalizedFollowedSet = useMemo(() => {
    const out = new Set<string>();
    for (const h of followedHandles) {
      const clean = h.trim().toLowerCase().replace(/^@+/, '');
      if (clean) out.add(clean);
    }
    return out;
  }, [followedHandles]);

  const visiblePosts = useMemo(() => {
    const seenIds = new Set<string>();
    const deduped = posts.filter((p) => {
      if (!p?.id || seenIds.has(p.id)) return false;
      seenIds.add(p.id);
      return true;
    });

    if (feedMode === 'following') {
      return deduped.filter((p) => {
        if (p.isMine) return false;
        const cleanHandle = p.handle.trim().toLowerCase().replace(/^@+/, '');
        return Boolean(p.followed || normalizedFollowedSet.has(cleanHandle));
      });
    }

    if (feedMode === 'trending') {
      const now = Date.now();
      const scoreTrending = (p: VybePost): number => {
        const baseEngagement =
          (p.views ?? 0) * 0.15 +
          p.likes * 3 +
          p.shares * 5 +
          p.comments.length * 4 +
          (p.reposts ?? 0) * 4 +
          p.saves * 2;
        let recencyMultiplier = 1;
        if (p.publishedAt) {
          const ageHours = Math.max(0, (now - new Date(p.publishedAt).getTime()) / 3_600_000);
          if (Number.isFinite(ageHours)) {
            recencyMultiplier = 1 + 0.5 / (1 + ageHours / 48);
          }
        }
        return baseEngagement * recencyMultiplier;
      };
      return [...deduped].sort((a, b) => scoreTrending(b) - scoreTrending(a));
    }

    return deduped;
  }, [posts, feedMode, normalizedFollowedSet]);

  const activeIndex = useMemo(() => {
    const idx = visiblePosts.findIndex((p) => p.id === activePostId);
    return idx === -1 ? 0 : idx;
  }, [visiblePosts, activePostId]);

  // Reset scroll cleanly to the first post when switching feed modes or when active post leaves view
  useEffect(() => {
    const modeChanged = prevFeedModeRef.current !== feedMode;
    prevFeedModeRef.current = feedMode;
    if (feedMode === 'live' || visiblePosts.length === 0) return;
    const stillVisible = visiblePosts.some((p) => p.id === activePostId);
    if (modeChanged || !stillVisible) {
      const firstId = visiblePosts[0].id;
      lastObservedPostIdRef.current = firstId;
      if (activePostId !== firstId) {
        onActivePostChange(firstId);
      }
      containerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [feedMode, visiblePosts, activePostId, onActivePostChange]);

  // Auto-load next For You recommendation page as viewer nears bottom
  useEffect(() => {
    if (
      feedMode === 'foryou' &&
      hasMoreForYou &&
      !loadingMoreForYou &&
      onLoadMoreForYou &&
      visiblePosts.length > 0 &&
      activeIndex >= visiblePosts.length - 2
    ) {
      onLoadMoreForYou();
    }
  }, [feedMode, hasMoreForYou, loadingMoreForYou, onLoadMoreForYou, visiblePosts.length, activeIndex]);

  // Programmatically scroll ONLY when activePostId changed outside touch/scroll IntersectionObserver
  // (e.g., jumping to a post from Discover/Profile or changing feedMode), preventing scroll-fight lag.
  useEffect(() => {
    if (feedMode === 'live' || !activePostId) return;
    if (lastObservedPostIdRef.current === activePostId) return;
    const container = containerRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(
      `[data-post-id="${activePostId}"]`
    );
    if (target) {
      target.scrollIntoView({ behavior: 'auto' });
    }
  }, [activePostId, feedMode]);

  useEffect(() => {
    if (feedMode === 'live') return;
    const container = containerRef.current;
    if (!container) return;

    const items = container.querySelectorAll<HTMLElement>('[data-post-id]');
    if (items.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const id = entry.target.getAttribute('data-post-id');
            if (id && id !== lastObservedPostIdRef.current) {
              lastObservedPostIdRef.current = id;
              setPausedPosts({});
              onActivePostChange(id);
            }
          }
        }
      },
      { root: container, threshold: 0.6 }
    );

    items.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [feedMode, visiblePosts.length, onActivePostChange]);

  const scrollByStep = useCallback(
    (direction: -1 | 1) => {
      const container = containerRef.current;
      if (!container) return;
      const currentIndex = visiblePosts.findIndex((p) => p.id === activePostId);
      const nextIndex = Math.max(
        0,
        Math.min(
          visiblePosts.length - 1,
          (currentIndex === -1 ? 0 : currentIndex) + direction
        )
      );
      const nextPost = visiblePosts[nextIndex];
      if (nextPost) {
        const target = container.querySelector<HTMLElement>(
          `[data-post-id="${nextPost.id}"]`
        );
        target?.scrollIntoView({ behavior: 'smooth' });
      }
    },
    [visiblePosts, activePostId]
  );

  useEffect(() => {
    if (feedMode === 'live') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollByStep(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollByStep(-1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [feedMode, scrollByStep]);

  const handleStageDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLElement>, postId: string) => {
      if ((e.target as HTMLElement).closest('button, a, [data-creator-trigger="true"]')) return;
      if (tapTimerRef.current) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const burstId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      setBursts((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] ?? []), { id: burstId, x, y }],
      }));
      onDoubleTapLike(postId);

      window.setTimeout(() => {
        setBursts((prev) => ({
          ...prev,
          [postId]: (prev[postId] ?? []).filter((b) => b.id !== burstId),
        }));
      }, 900);
    },
    [onDoubleTapLike]
  );

  const handleStageSingleClick = useCallback(
    (e: React.MouseEvent<HTMLElement>, postId: string) => {
      if ((e.target as HTMLElement).closest('button, a, [data-creator-trigger="true"]')) return;
      if (tapTimerRef.current) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
        return;
      }
      tapTimerRef.current = window.setTimeout(() => {
        setPausedPosts((prev) => ({ ...prev, [postId]: !prev[postId] }));
        tapTimerRef.current = null;
      }, 220);
    },
    []
  );

  const handleMediaError = useCallback((postId: string) => {
    setFailedImages((prev) => (prev[postId] ? prev : { ...prev, [postId]: true }));
  }, []);

  const handleAvatarError = useCallback((postId: string) => {
    setFailedAvatars((prev) => (prev[postId] ? prev : { ...prev, [postId]: true }));
  }, []);

  const handleOpenMusic = useCallback(
    (soundName?: string) => {
      if (onOpenMusicDiscover) {
        onOpenMusicDiscover(soundName);
      } else {
        handleTriggerPhoneMusicUpload();
      }
    },
    [onOpenMusicDiscover, handleTriggerPhoneMusicUpload]
  );

  const handleReportVideo = useCallback(
    (postId: string) => {
      onReportTarget('video', postId);
    },
    [onReportTarget]
  );

  const handleSwitchFeedMode = useCallback(
    (mode: FeedMode) => {
      setPausedPosts({});
      onSwitchFeedMode(mode);
    },
    [onSwitchFeedMode]
  );

  const tabs: { id: FeedMode; label: string }[] = [
    { id: 'foryou', label: 'For You' },
    { id: 'following', label: 'Following' },
    { id: 'trending', label: 'Trending' },
    { id: 'live', label: 'Live Now' },
  ];

  return (
    <section className="relative w-full h-full bg-obsidian overflow-hidden">
      <input
        ref={musicUploadInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac"
        onChange={handlePhoneMusicFileChange}
        className="hidden"
        aria-label="Upload music from your phone"
      />
      {/* Floating Transparent Home Feed Header (no dark container backdrop) */}
      <header className="absolute top-0 inset-x-0 z-30 bg-transparent px-3.5 pt-[max(10px,env(safe-area-inset-top))] pb-1 pointer-events-none">
        {/* Row 1: VYBE CONNECT wordmark (non-clickable) + Search & Friends */}
        <div className="flex items-center justify-between gap-2 pb-1">
          <div className="flex items-center gap-1 whitespace-nowrap shrink-0 select-none pointer-events-none drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
            <span className="font-display font-extrabold italic text-sm tracking-tight text-white">
              VYBE
            </span>
            <span className="font-display font-extrabold text-xs tracking-wide text-vybeCyan">
              CONNECT
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 pointer-events-auto">
            <button
              type="button"
              onClick={onOpenDiscover}
              aria-label="Search users"
              title="Search users"
              className="w-10 h-10 rounded-full hover:bg-white/15 flex items-center justify-center text-white hover:text-vybeCyan transition cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
            >
              <Search className="w-4.5 h-4.5" />
            </button>

            <button
              type="button"
              onClick={() => (onOpenFriends ? onOpenFriends() : onNavigateSection?.('friends'))}
              aria-label={
                pendingFriendRequestsCount > 0
                  ? `Open Friends (${pendingFriendRequestsCount} pending friend requests)`
                  : 'Open Friends'
              }
              title="Friends"
              className="relative w-10 h-10 rounded-full hover:bg-white/15 flex items-center justify-center text-white hover:text-vybeCyan transition cursor-pointer shrink-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
            >
              <UserPlus className="w-4.5 h-4.5" />
              {pendingFriendRequestsCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-vybePink text-white text-[9px] font-extrabold flex items-center justify-center leading-none border border-black/40 font-mono tabular-nums">
                  {pendingFriendRequestsCount > 9 ? '9+' : pendingFriendRequestsCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Row 2: For You | Following | Trending | Live Now */}
        <div className="flex items-center justify-between gap-1 pointer-events-auto">
          {tabs.map((tab) => {
            const active = feedMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSwitchFeedMode(tab.id)}
                className={`relative flex-1 min-h-[36px] py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap text-center drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] ${
                  active ? 'text-white' : 'text-zinc-200/85 hover:text-white'
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-8 h-[2.5px] rounded-full bg-vybeCyan shadow-[0_0_8px_rgba(0,240,255,0.65)]" />
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Full-Screen Stage Area */}
      <div className="relative w-full h-full overflow-hidden">
        {/* Desktop Up/Down Quick Stepper */}
        {feedMode !== 'live' && visiblePosts.length > 1 && (
          <div className="hidden lg:flex flex-col gap-2 absolute left-3 top-1/2 -translate-y-1/2 z-30">
            <button
              type="button"
              onClick={() => scrollByStep(-1)}
              aria-label="Previous Vybe"
              className="w-10 h-10 rounded-full glass flex items-center justify-center text-zinc-200 hover:text-vybeCyan transition cursor-pointer"
            >
              <ChevronUp className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => scrollByStep(1)}
              aria-label="Next Vybe"
              className="w-10 h-10 rounded-full glass flex items-center justify-center text-zinc-200 hover:text-vybeCyan transition cursor-pointer"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
          </div>
        )}

        {feedMode === 'live' ? (
          <LiveStreamView
            ws={ws}
            roomId="global-live"
            userHandle={userHandle}
            liveHostUid={liveHostUid}
            liveHostHandle={liveHostHandle}
            liveHostInitials={liveHostInitials}
            liveHostVerified={liveHostVerified}
            liveTitle={liveTitle}
            liveCategory={liveCategory}
            liveAllowGifts={liveAllowGifts}
            giftsVisible={giftsVisible}
            giftCatalog={giftCatalog}
            liveDiamonds={liveDiamonds}
            liveViewerCount={liveViewerCount}
            liveFollowed={liveFollowed}
            coins={coins}
            messages={liveMessages}
            onToggleFollow={onToggleLiveFollow}
            onExitLive={() => handleSwitchFeedMode('foryou')}
            onOpenGiftTray={onOpenGiftTray}
            onSendQuickGift={onSendQuickGift}
            onOpenTopUp={onOpenTopUp}
            onSendChat={onSendLiveChat}
            onReportStream={() => onReportTarget('stream', liveHostHandle)}
          />
        ) : (
          <div ref={containerRef} className="feed-snap-container no-scrollbar">
            {visiblePosts.length === 0 ? (
              <div className="h-full w-full flex flex-col items-center justify-center p-8 text-center">
                <div className="text-4xl mb-3" aria-hidden="true">
                  {feedMode === 'following' ? '👥' : feedMode === 'trending' ? '🔥' : '🔭'}
                </div>
                <h3 className="font-display font-bold text-base text-white">
                  {feedMode === 'following'
                    ? 'No followed creator videos yet'
                    : feedMode === 'trending'
                    ? 'No trending videos right now'
                    : 'No Vybes here yet'}
                </h3>
                <p className="text-xs text-zinc-400 mt-1 max-w-[260px]">
                  {feedMode === 'following'
                    ? 'Follow creators from For You or Search to see their videos appear here.'
                    : feedMode === 'trending'
                    ? 'Check back shortly or browse For You for fresh creator videos.'
                    : 'Check back soon or create your own Vybe to get started.'}
                </p>
                {feedMode !== 'foryou' && (
                  <button
                    type="button"
                    onClick={() => handleSwitchFeedMode('foryou')}
                    className="mt-4 px-5 py-2.5 min-h-[44px] rounded-full bg-vybePurple text-white font-bold text-xs cursor-pointer hover:brightness-110 transition"
                  >
                    Explore For You
                  </button>
                )}
              </div>
            ) : (
              visiblePosts.map((post, idx) => (
                <FeedPostSlide
                  key={post.id}
                  post={post}
                  idx={idx}
                  distanceFromActive={Math.abs(idx - activeIndex)}
                  isPaused={externalPaused || Boolean(pausedPosts[post.id])}
                  soundEnabled={soundEnabled}
                  bursts={bursts[post.id] ?? EMPTY_BURSTS}
                  imageFailed={Boolean(failedImages[post.id])}
                  avatarFailed={Boolean(failedAvatars[post.id])}
                  currentUserAvatarUrl={currentUserAvatarUrl}
                  dataSaverEnabled={dataSaverEnabled}
                  getAuthToken={getAuthToken}
                  onSingleClick={handleStageSingleClick}
                  onDoubleClick={handleStageDoubleClick}
                  onMediaError={handleMediaError}
                  onAvatarError={handleAvatarError}
                  onTrackWatchSeconds={onTrackWatchSeconds}
                  onCompleteWatch={onCompleteWatch}
                  onToggleFollow={onToggleFollow}
                  onOpenCreatorProfile={onOpenCreatorProfile}
                  onToggleLike={onToggleLike}
                  onOpenComments={onOpenComments}
                  onSharePost={onSharePost}
                  onToggleRepost={onToggleRepost}
                  onToggleSave={onToggleSave}
                  onOpenMusic={handleOpenMusic}
                  onReportVideo={handleReportVideo}
                  onHashtagClick={onHashtagClick}
                  onPromoteVideo={onPromoteVideo}
                  showOwnPremiumBadge={showOwnPremiumBadge}
                />
              ))
            )}
            {feedMode === 'foryou' && visiblePosts.length > 0 && hasMoreForYou && onLoadMoreForYou && (
              <div className="feed-snap-item flex flex-col items-center justify-center p-6 text-center bg-obsidian">
                <Sparkles className="w-8 h-8 text-vybeCyan mb-2" />
                <h3 className="font-display font-bold text-base text-white">
                  Load More Personalized Vybes
                </h3>
                <p className="text-xs text-zinc-400 mt-1 max-w-xs">
                  Fetch the next ranked page of videos based on your watch signals and interests.
                </p>
                <button
                  type="button"
                  disabled={loadingMoreForYou}
                  onClick={onLoadMoreForYou}
                  className="mt-4 px-5 py-2.5 min-h-[44px] rounded-full bg-vybePurple text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 transition disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingMoreForYou ? 'animate-spin' : ''}`} />
                  <span>{loadingMoreForYou ? 'Loading...' : 'Load More For You'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
