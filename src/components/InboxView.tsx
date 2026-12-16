import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Film,
  Flag,
  FolderOpen,
  Gift,
  Image as ImageIcon,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Pause,
  Phone,
  PhoneOff,
  Play,
  Plus,
  Search,
  Send,
  ShieldBan,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
  Zap,
  Coins,
  Crown,
  Sparkles,
} from 'lucide-react';
import { VerifiedBadge } from './VerifiedBadge';
import { isOfficialVybeAccount } from '../utils/verification';
import { DEFAULT_ECONOMY_CONFIG, formatVc, vcToUsd } from '../data/giftCatalogue';
import {
  AppSection,
  CallMode,
  DirectMessageItem,
  DirectMessageThread,
  EconomyConfig,
  InboxNotification,
  UserProfile,
  UserSubscriptionState,
  WalletState,
} from '../types/vybe';
import { getInitials } from '../utils/formatters';
import { CREATOR_MEDIA } from '../assets/creatorMedia';
import {
  classifyChatAttachment,
  formatFileSize,
  uploadMediaWithFallback,
} from '../lib/mediaUpload';
import {
  computeSharedSafetyNumber,
  decryptDmBinaryAttachment,
  E2EE_VERSION,
  encryptDmBinaryAttachment,
  fetchPeerE2eeKey,
  PeerE2eeKeyBundle,
} from '../lib/e2ee';
import { VybePremiumBadge } from './VybePremiumBadge';
import { StatusCreator, WhatsAppStatusRow } from './WhatsAppStatusRow';

export interface ChatMessageAttachmentMeta {
  mediaUrl?: string;
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
  durationSec?: number;
  clientRequestId?: string;
  e2eeVersion?: string;
  e2eeSenderPubJwk?: string;
  e2eeIv?: string;
  e2eeMac?: string;
}

interface PendingChatAttachment {
  id: string;
  file: File;
  kind: 'image' | 'video' | 'voice' | 'file';
  previewUrl: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
}

interface VoiceNoteDraft {
  blob: Blob;
  url: string;
  mimeType: string;
  durationSec: number;
}

function getSafeMediaHref(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/api/media/private/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('data:audio/') ||
    trimmed.startsWith('data:video/')
  ) {
    return trimmed;
  }
  return null;
}

function useResolvedPrivateMedia(params: {
  mediaUrl?: string;
  uid?: string | null;
  isMe: boolean;
  e2eeSenderPubJwk?: string;
  peerPublicKeyJwk?: string;
  getAuthToken?: () => Promise<string | null>;
}): { resolvedUrl: string | null; loading: boolean; error: boolean } {
  const { mediaUrl, uid, isMe, e2eeSenderPubJwk, peerPublicKeyJwk, getAuthToken } = params;
  const safeHref = getSafeMediaHref(mediaUrl);
  const isPrivateApi = Boolean(safeHref && safeHref.startsWith('/api/media/private/'));
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(isPrivateApi);
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    if (!isPrivateApi || !safeHref) {
      setObjectUrl(null);
      setLoading(false);
      setError(false);
      return;
    }
    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);
    setError(false);

    void (async () => {
      try {
        const token = getAuthToken ? await getAuthToken() : null;
        if (!token) throw new Error('Auth required');
        const res = await fetch(safeHref, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Access denied');
        const isE2ee = res.headers.get('x-e2ee-encrypted') === '1';
        const rawBuf = await res.arrayBuffer();
        let finalBlob: Blob;
        if (isE2ee && uid) {
          const dec = await decryptDmBinaryAttachment({
            myUid: uid,
            encryptedBytes: rawBuf,
            isMe,
            e2eeSenderPubJwk,
            peerPublicKeyJwk,
          });
          finalBlob = new Blob([dec.bytes as unknown as BlobPart], { type: dec.mimeType });
        } else {
          finalBlob = new Blob([rawBuf], {
            type: res.headers.get('content-type') || 'application/octet-stream',
          });
        }
        createdUrl = URL.createObjectURL(finalBlob);
        if (active) {
          setObjectUrl(createdUrl);
          setLoading(false);
        } else {
          URL.revokeObjectURL(createdUrl);
        }
      } catch {
        if (active) {
          setError(true);
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [isPrivateApi, safeHref, uid, isMe, e2eeSenderPubJwk, peerPublicKeyJwk, getAuthToken]);

  return {
    resolvedUrl: isPrivateApi ? objectUrl : safeHref,
    loading,
    error,
  };
}

function ResolvedMediaContent({
  msg,
  uid,
  peerPublicKeyJwk,
  getAuthToken,
  onOpenImage,
}: {
  msg: DirectMessageItem;
  uid?: string | null;
  peerPublicKeyJwk?: string;
  getAuthToken?: () => Promise<string | null>;
  onOpenImage: (info: { url: string; caption?: string }) => void;
}) {
  const { resolvedUrl, loading, error } = useResolvedPrivateMedia({
    mediaUrl: msg.mediaUrl,
    uid,
    isMe: msg.isMe,
    e2eeSenderPubJwk: msg.e2eeSenderPubJwk,
    peerPublicKeyJwk,
    getAuthToken,
  });

  if (msg.messageType === 'voice') {
    if (loading) {
      return (
        <div className="flex items-center gap-2 text-xs opacity-80">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Decrypting voice note...</span>
        </div>
      );
    }
    return (
      <VoiceMessagePlayer
        mediaUrl={resolvedUrl || undefined}
        durationSec={msg.durationSec}
        fallbackText={error ? 'Encrypted voice note (key unavailable)' : msg.text}
        isMe={msg.isMe}
      />
    );
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs opacity-80 py-1">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span>Decrypting media...</span>
      </div>
    );
  }

  if (error || !resolvedUrl) {
    return (
      <div className="text-xs opacity-80">
        {error ? '[Encrypted attachment — peer key changed]' : msg.fileName || msg.text}
      </div>
    );
  }

  if (msg.messageType === 'image') {
    return (
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() =>
            onOpenImage({
              url: resolvedUrl,
              caption: msg.text && msg.text !== '[image]' ? msg.text : undefined,
            })
          }
          aria-label="View full image"
          className="block rounded-xl overflow-hidden bg-black/30 cursor-pointer hover:opacity-95 transition"
        >
          <img
            src={resolvedUrl}
            alt={msg.fileName || 'Shared photo'}
            loading="lazy"
            className="max-h-64 w-full object-cover rounded-xl"
          />
        </button>
        {msg.text && msg.text !== '[image]' && (
          <p className="text-xs leading-snug">{msg.text}</p>
        )}
      </div>
    );
  }

  if (msg.messageType === 'video') {
    return (
      <div className="space-y-1.5">
        <video
          src={resolvedUrl}
          controls
          playsInline
          preload="metadata"
          className="rounded-xl max-h-64 w-full bg-black"
        />
        {msg.text && msg.text !== '[video]' && (
          <p className="text-xs leading-snug">{msg.text}</p>
        )}
      </div>
    );
  }

  const extBadge = (msg.fileName || msg.text || '')
    .split('.')
    .pop()
    ?.toUpperCase()
    .slice(0, 6);

  return (
    <div className="space-y-1.5">
      <a
        href={resolvedUrl}
        target="_blank"
        rel="noopener noreferrer"
        download={msg.fileName || 'attachment'}
        className={`flex items-center gap-2.5 p-2 rounded-xl transition ${
          msg.isMe
            ? 'bg-black/25 hover:bg-black/35 text-white'
            : 'bg-surface hover:bg-white/10 text-zinc-100'
        }`}
      >
        <div className="w-9 h-9 rounded-lg bg-vybePink/20 text-vybePink flex items-center justify-center shrink-0">
          <FileText className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold truncate">{msg.fileName || msg.text}</div>
          <div className="text-[10px] opacity-80 flex items-center gap-1.5">
            {extBadge && <span>{extBadge}</span>}
            {msg.fileSize ? <span>· {formatFileSize(msg.fileSize)}</span> : null}
          </div>
        </div>
        <Download className="w-4 h-4 shrink-0 opacity-80" />
      </a>
      {msg.text && msg.fileName && msg.text !== msg.fileName && (
        <p className="text-xs leading-snug">{msg.text}</p>
      )}
    </div>
  );
}

function formatDurationClock(sec?: number): string {
  const safe = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function VoiceMessagePlayer({
  mediaUrl,
  durationSec,
  fallbackText,
  isMe,
}: {
  mediaUrl?: string;
  durationSec?: number;
  fallbackText: string;
  isMe: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [total, setTotal] = useState(durationSec ?? 0);
  const [audioFailed, setAudioFailed] = useState(false);

  const safeUrl = getSafeMediaHref(mediaUrl);

  useEffect(() => {
    setTotal(durationSec ?? 0);
  }, [durationSec]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onTime = () => setElapsed(el.currentTime || 0);
    const onMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setTotal(el.duration);
      }
    };
    const onEnd = () => {
      setPlaying(false);
      setElapsed(0);
    };
    const onErr = () => {
      setPlaying(false);
      setAudioFailed(true);
    };
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('ended', onEnd);
    el.addEventListener('error', onErr);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('ended', onEnd);
      el.removeEventListener('error', onErr);
    };
  }, [safeUrl]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || !safeUrl) return;
    try {
      if (playing) {
        el.pause();
        setPlaying(false);
      } else {
        await el.play();
        setPlaying(true);
      }
    } catch {
      setPlaying(false);
      setAudioFailed(true);
    }
  };

  const pct = total > 0 ? Math.min(100, Math.round((elapsed / total) * 100)) : 0;

  if (!safeUrl || audioFailed) {
    return (
      <div className="flex items-center gap-2 min-w-[170px]">
        <div
          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
            isMe ? 'bg-white/20 text-white' : 'bg-vybePink/20 text-vybePink'
          }`}
        >
          <Mic className="w-3.5 h-3.5" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold truncate">{fallbackText || 'Voice note'}</div>
          {durationSec ? (
            <div className="text-[10px] opacity-80 font-mono tabular-nums">
              {formatDurationClock(durationSec)}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 min-w-[195px] max-w-[260px]">
      <audio ref={audioRef} src={safeUrl} preload="metadata" className="hidden" />
      <button
        type="button"
        onClick={() => void togglePlay()}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition ${
          isMe
            ? 'bg-white text-vybePurple hover:scale-105'
            : 'bg-vybePink text-white hover:brightness-110'
        }`}
      >
        {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
      </button>
      <div className="flex-1 min-w-0 space-y-1">
        <div className="h-1.5 w-full rounded-full bg-black/30 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              isMe ? 'bg-white' : 'bg-vybePink'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] opacity-85 font-mono tabular-nums">
          <span>{playing ? formatDurationClock(elapsed) : 'Voice note'}</span>
          <span>{formatDurationClock(total)}</span>
        </div>
      </div>
    </div>
  );
}

interface InboxViewProps {
  user: UserProfile;
  uid?: string | null;
  notifications: InboxNotification[];
  threads: DirectMessageThread[];
  giftsVisible?: boolean;
  wallet?: WalletState;
  economyConfig?: EconomyConfig;
  premiumState?: UserSubscriptionState | null;
  getAuthToken?: () => Promise<string | null>;
  onWalletSync?: (wallet: WalletState, options?: { final?: boolean }) => void;
  onOpenWallet?: () => void;
  onShowToast?: (message: string, icon?: string) => void;
  onOpenPremium?: () => void;
  onNavigateSection?: (section: AppSection) => void;
  onMarkAllRead: () => void;
  onSendDirectMessage: (
    threadId: string,
    text: string,
    messageType: DirectMessageItem['messageType'],
    meta?: ChatMessageAttachmentMeta
  ) => void | Promise<void>;
  onMarkThreadRead: (threadId: string) => void;
  onActiveThreadChange?: (threadId: string | null) => void;
  onBlockThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onReportThread: (handle: string) => void;
  onOpenCreate: () => void;
  onOpenMatch: () => void;
  requestedDrawerMode?: { mode: 'none' | 'activity' | 'system'; seq: number };
  requestedThreadTarget?: { threadId: string; seq: number } | null;
  onSendGiftToUser?: (target: { handle: string; name?: string }) => void;
  systemPermission?: NotificationPermission | 'unsupported';
  onSyncSystemNotifications?: () => void;
}

const INITIAL_STATUS_CREATORS: StatusCreator[] = [
  {
    id: 'story-zuri',
    threadId: 'dm-zuri',
    name: 'Zuri Decks',
    handle: '@zuri_decks',
    avatar: CREATOR_MEDIA.zuriRooftop,
    verified: true,
    slides: [
      {
        id: 'slide-zuri-1',
        url: CREATOR_MEDIA.zuriRooftop,
        type: 'image',
        caption: 'Dropping 114 BPM Maboneng log-drum set tonight!',
        createdAt: Date.now() - 45 * 60 * 1000,
        viewed: false,
      },
    ],
  },
  {
    id: 'story-kairo',
    threadId: 'dm-kairo',
    name: 'DJ Kairo',
    handle: '@dj_kairo_nbo',
    avatar: CREATOR_MEDIA.nairobiSkyline,
    verified: true,
    slides: [
      {
        id: 'slide-kairo-1',
        url: CREATOR_MEDIA.nairobiSkyline,
        type: 'image',
        caption: 'Nairobi skyline rooftop stream live soon.',
        createdAt: Date.now() - 90 * 60 * 1000,
        viewed: false,
      },
    ],
  },
  {
    id: 'story-tobi',
    threadId: 'dm-tobi',
    name: 'Tobi Waves',
    handle: '@tobiwaves',
    avatar: CREATOR_MEDIA.tobiStudio,
    verified: true,
    slides: [
      {
        id: 'slide-tobi-1',
        url: CREATOR_MEDIA.tobiStudio,
        type: 'image',
        caption: 'Cooked a fresh Afro-synth bounce in the studio 🎹',
        createdAt: Date.now() - 2 * 60 * 60 * 1000,
        viewed: false,
      },
    ],
  },
  {
    id: 'story-mila',
    threadId: 'dm-mila',
    name: 'Mila Solaire',
    handle: '@milasolaire',
    avatar: CREATOR_MEDIA.milaArtStudio,
    slides: [
      {
        id: 'slide-mila-1',
        url: CREATOR_MEDIA.milaArtStudio,
        type: 'image',
        caption: 'Speedpainting Afrofuturist portraits all afternoon.',
        createdAt: Date.now() - 3 * 60 * 60 * 1000,
        viewed: false,
      },
    ],
  },
];

export function InboxView({
  user,
  uid = null,
  notifications,
  threads,
  giftsVisible = false,
  wallet,
  economyConfig = DEFAULT_ECONOMY_CONFIG,
  premiumState = null,
  getAuthToken,
  onWalletSync,
  onOpenWallet,
  onShowToast,
  onOpenPremium,
  onNavigateSection,
  onMarkAllRead,
  onSendDirectMessage,
  onMarkThreadRead,
  onActiveThreadChange,
  onBlockThread,
  onDeleteThread,
  onReportThread,
  onOpenCreate,
  onOpenMatch,
  requestedDrawerMode,
  requestedThreadTarget = null,
  onSendGiftToUser,
  systemPermission = 'default',
  onSyncSystemNotifications,
}: InboxViewProps) {
  const isPremiumActive = Boolean(premiumState?.entitlements?.isActive);
  const showPremiumBadge =
    isPremiumActive && premiumState?.preferences?.showBadge !== false;
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(
    () => requestedThreadTarget?.threadId ?? null
  );
  const [deleteTargetThread, setDeleteTargetThread] =
    useState<DirectMessageThread | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const [drawerMode, setDrawerMode] = useState<'none' | 'activity' | 'system'>(() =>
    requestedThreadTarget?.threadId ? 'none' : requestedDrawerMode?.mode ?? 'none'
  );

  useEffect(() => {
    if (!requestedDrawerMode) return;
    if (requestedThreadTarget?.threadId && requestedDrawerMode.mode === 'none') {
      return;
    }
    setSelectedThreadId(null);
    setDrawerMode(requestedDrawerMode.mode);
  }, [requestedDrawerMode?.seq, requestedDrawerMode?.mode, requestedThreadTarget?.threadId]);

  useEffect(() => {
    onActiveThreadChange?.(selectedThreadId);
  }, [selectedThreadId, onActiveThreadChange]);

  useEffect(() => {
    if (!requestedThreadTarget?.threadId) return;
    setDrawerMode('none');
    setSelectedThreadId(requestedThreadTarget.threadId);
    onMarkThreadRead(requestedThreadTarget.threadId);
  }, [requestedThreadTarget?.seq, requestedThreadTarget?.threadId]);

  const [threadFilter, setThreadFilter] = useState<'all' | 'groups' | 'requests'>(
    'all'
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFeedback, setSearchFeedback] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [activeStatusOnline, setActiveStatusOnline] = useState(true);
  const [replyText, setReplyText] = useState('');

  // Media / Document Picker & Upload State
  const [attachmentSheetOpen, setAttachmentSheetOpen] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<PendingChatAttachment[]>([]);
  const pendingAttachmentsRef = useRef<PendingChatAttachment[]>([]);
  pendingAttachmentsRef.current = pendingAttachments;
  const [composerError, setComposerError] = useState<string | null>(null);
  const [uploadingState, setUploadingState] = useState<{
    active: boolean;
    progress: number;
    label: string;
  }>({ active: false, progress: 0, label: '' });
  const isSendingRef = useRef(false);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; caption?: string } | null>(
    null
  );

  const mediaLibraryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const videoRecordInputRef = useRef<HTMLInputElement | null>(null);
  const documentPickerInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!selectedThreadId) return;
    const timer = window.setTimeout(() => {
      messageInputRef.current?.focus();
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [selectedThreadId]);

  // Voice Note Long-Press Recording & Preview State
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const isRecordingVoiceRef = useRef(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recordingStartMsRef = useRef<number>(0);
  const recordingTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceCancelledRef = useRef(false);
  const sendHoldTimerRef = useRef<number | null>(null);
  const sendPressActiveRef = useRef(false);
  const sendLongPressTriggeredRef = useRef(false);
  const suppressNextSendClickRef = useRef(false);

  const [voiceDraft, setVoiceDraft] = useState<VoiceNoteDraft | null>(null);
  const voiceDraftRef = useRef<VoiceNoteDraft | null>(null);
  voiceDraftRef.current = voiceDraft;
  const [isPlayingDraft, setIsPlayingDraft] = useState(false);
  const [draftPlayTime, setDraftPlayTime] = useState(0);
  const draftAudioRef = useRef<HTMLAudioElement | null>(null);

  const [callMenuOpen, setCallMenuOpen] = useState(false);
  const [pendingCallConsent, setPendingCallConsent] = useState<{
    callType: Exclude<CallMode, 'discover_video'>;
    label: string;
    rateVcPerMin: number;
    thread: DirectMessageThread;
  } | null>(null);
  const [callStarting, setCallStarting] = useState(false);
  const [activeCall, setActiveCall] = useState<{
    mode: 'audio' | 'video';
    callType: Exclude<CallMode, 'discover_video'>;
    label: string;
    rateVcPerMin: number;
    sessionId: string | null;
    vcCharged: number;
    thread: DirectMessageThread;
    status: 'calling' | 'connected';
    durationSec: number;
  } | null>(null);
  const [callMuted, setCallMuted] = useState(false);
  const [callCameraOn, setCallCameraOn] = useState(true);
  const [callSpeakerOn, setCallSpeakerOn] = useState(true);
  const [callHasVideoStream, setCallHasVideoStream] = useState(false);
  const callStreamRef = useRef<MediaStream | null>(null);
  const localCallVideoRef = useRef<HTMLVideoElement | null>(null);
  const callSessionIdRef = useRef<string | null>(null);
  const lastCallHeartbeatSecRef = useRef<number>(0);
  const callHeartbeatInFlightRef = useRef<boolean>(false);

  const availableBalanceVc = wallet
    ? wallet.purchasedCoins + (wallet.bonusCoins ?? 0)
    : 0;

  const inboxCallTiers: {
    callType: Exclude<CallMode, 'discover_video'>;
    mode: 'audio' | 'video';
    label: string;
    subtitle: string;
    rateVcPerMin: number;
  }[] = [
    {
      callType: 'voice',
      mode: 'audio',
      label: 'Voice Call',
      subtitle: 'Crystal audio · 70% creator share',
      rateVcPerMin: economyConfig.voiceCallRateVcPerMin ?? 0.5,
    },
    {
      callType: 'video_standard',
      mode: 'video',
      label: 'Standard Video',
      subtitle: '720p HD 1-on-1 · 70% creator share',
      rateVcPerMin: economyConfig.standardVideoRateVcPerMin ?? 2,
    },
    {
      callType: 'video_premium',
      mode: 'video',
      label: 'Premium Video (HD)',
      subtitle: '1080p Studio · 70% creator share',
      rateVcPerMin: economyConfig.premiumVideoRateVcPerMin ?? 3,
    },
    {
      callType: 'video_vip',
      mode: 'video',
      label: 'VIP Video (Ultra HD)',
      subtitle: 'Priority 4K link · 70% creator share',
      rateVcPerMin: economyConfig.vipVideoRateVcPerMin ?? 5,
    },
  ];

  const stopCallMedia = () => {
    if (callStreamRef.current) {
      callStreamRef.current.getTracks().forEach((t) => t.stop());
      callStreamRef.current = null;
    }
    if (localCallVideoRef.current) {
      localCallVideoRef.current.srcObject = null;
    }
    setCallHasVideoStream(false);
  };

  useEffect(() => {
    return () => {
      stopCallMedia();
      if (sendHoldTimerRef.current) window.clearTimeout(sendHoldTimerRef.current);
      if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
      if (voiceStreamRef.current) {
        voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      for (const att of pendingAttachmentsRef.current) {
        if (att.previewUrl.startsWith('blob:')) URL.revokeObjectURL(att.previewUrl);
      }
      if (voiceDraftRef.current?.url.startsWith('blob:')) {
        URL.revokeObjectURL(voiceDraftRef.current.url);
      }
    };
  }, []);

  useEffect(() => {
    if (!activeCall || activeCall.status !== 'calling') return;
    const sid = activeCall.sessionId;
    const connectTimer = window.setTimeout(() => {
      if (sid && getAuthToken) {
        void getAuthToken().then(async (token) => {
          if (!token) return;
          await fetch(`/api/calls/${encodeURIComponent(sid)}/accept`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
          }).catch(() => {});
        });
      }
      setActiveCall((prev) =>
        prev ? { ...prev, status: 'connected' } : prev
      );
    }, 1600);
    return () => window.clearTimeout(connectTimer);
  }, [activeCall?.thread.id, activeCall?.callType, activeCall?.status, activeCall?.sessionId, getAuthToken]);

  useEffect(() => {
    if (!activeCall || activeCall.status !== 'connected') return;
    const interval = window.setInterval(() => {
      setActiveCall((prev) =>
        prev && prev.status === 'connected'
          ? { ...prev, durationSec: prev.durationSec + 1 }
          : prev
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeCall?.status]);

  // Progressive server-authoritative heartbeat billing every 5s when connected
  useEffect(() => {
    if (!activeCall || activeCall.status !== 'connected') return;
    const sid = activeCall.sessionId;
    if (!sid || !getAuthToken) return;
    const elapsed = activeCall.durationSec;
    if (elapsed <= 0 || elapsed - lastCallHeartbeatSecRef.current < 5 || callHeartbeatInFlightRef.current) {
      return;
    }
    callHeartbeatInFlightRef.current = true;
    void getAuthToken()
      .then(async (token) => {
        if (!token || callSessionIdRef.current !== sid) return;
        const res = await fetch(`/api/calls/${encodeURIComponent(sid)}/heartbeat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            elapsedSeconds: elapsed,
            idempotencyKey: `${sid}_hb_${elapsed}`,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          insufficientBalance?: boolean;
          session?: { totalChargedVc?: number };
          wallet?: WalletState;
          error?: string;
        };
        if (data.wallet && onWalletSync) {
          onWalletSync(data.wallet);
        }
        lastCallHeartbeatSecRef.current = elapsed;
        if (!res.ok || data.insufficientBalance) {
          stopCallMedia();
          callSessionIdRef.current = null;
          setActiveCall(null);
          onShowToast?.(
            data.error || 'Call automatically ended at 0 VC balance.',
            '🪙'
          );
          return;
        }
        if (typeof data.session?.totalChargedVc === 'number') {
          setActiveCall((prev) =>
            prev ? { ...prev, vcCharged: data.session!.totalChargedVc! } : prev
          );
        }
      })
      .finally(() => {
        callHeartbeatInFlightRef.current = false;
      });
  }, [activeCall?.status, activeCall?.durationSec, activeCall?.sessionId, getAuthToken, onWalletSync, onShowToast]);

  useEffect(() => {
    if (
      activeCall?.mode === 'video' &&
      callCameraOn &&
      callStreamRef.current &&
      localCallVideoRef.current
    ) {
      localCallVideoRef.current.srcObject = callStreamRef.current;
    }
  }, [activeCall?.mode, callCameraOn, callHasVideoStream]);

  const requestCallWithConsent = (
    callType: Exclude<CallMode, 'discover_video'>,
    thread: DirectMessageThread
  ) => {
    setCallMenuOpen(false);
    const tier =
      inboxCallTiers.find((t) => t.callType === callType) ?? inboxCallTiers[0];
    setPendingCallConsent({
      callType: tier.callType,
      label: tier.label,
      rateVcPerMin: tier.rateVcPerMin,
      thread,
    });
  };

  const startCall = async (
    callType: Exclude<CallMode, 'discover_video'>,
    thread: DirectMessageThread
  ) => {
    const tier =
      inboxCallTiers.find((t) => t.callType === callType) ?? inboxCallTiers[0];
    const mode = tier.mode;
    setCallMenuOpen(false);
    setPendingCallConsent(null);

    if (wallet && availableBalanceVc <= 0) {
      onShowToast?.(
        `Your balance is 0 VC. Top up Vybe Coins to start a ${tier.label}.`,
        '🪙'
      );
      return;
    }

    setCallStarting(true);
    let sessionId: string | null = null;
    try {
      if (getAuthToken) {
        const token = await getAuthToken();
        if (token) {
          const res = await fetch('/api/calls/start', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              callType: tier.callType,
              recipientHandle: thread.handle,
              autoConnect: false,
              consentConfirmed: true,
            }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            session?: { id: string };
            wallet?: WalletState;
            error?: string;
          };
          if (!res.ok) {
            onShowToast?.(data.error || 'Unable to start paid call.', '🪙');
            if (data.wallet && onWalletSync) onWalletSync(data.wallet);
            return;
          }
          sessionId = data.session?.id ?? null;
          if (data.wallet && onWalletSync) onWalletSync(data.wallet);
        }
      }
    } finally {
      setCallStarting(false);
    }

    callSessionIdRef.current = sessionId;
    lastCallHeartbeatSecRef.current = 0;
    callHeartbeatInFlightRef.current = false;
    setCallMuted(false);
    setCallCameraOn(mode === 'video');
    setCallSpeakerOn(true);
    setActiveCall({
      mode,
      callType: tier.callType,
      label: tier.label,
      rateVcPerMin: tier.rateVcPerMin,
      sessionId,
      vcCharged: 0,
      thread,
      status: 'calling',
      durationSec: 0,
    });

    stopCallMedia();
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: mode === 'video' ? { facingMode: 'user' } : false,
          });
        } catch {
          if (mode !== 'video') throw new Error('Audio unavailable');
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: 'user' },
          });
        }
        callStreamRef.current = stream;
        if (mode === 'video' && stream.getVideoTracks().length > 0) {
          setCallHasVideoStream(true);
          if (localCallVideoRef.current) {
            localCallVideoRef.current.srcObject = stream;
          }
        }
      } catch {
        setCallHasVideoStream(false);
      }
    }
  };

  const toggleCallMute = () => {
    setCallMuted((prev) => {
      const next = !prev;
      callStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
      return next;
    });
  };

  const toggleCallCamera = async () => {
    if (!activeCall) return;
    if (activeCall.mode === 'audio') {
      requestCallWithConsent('video_standard', activeCall.thread);
      return;
    }
    setCallCameraOn((prev) => {
      const next = !prev;
      callStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = next;
      });
      return next;
    });
  };

  const endCall = () => {
    if (!activeCall) return;
    const { mode, label, sessionId, thread, durationSec, status } = activeCall;
    stopCallMedia();
    callSessionIdRef.current = null;
    setActiveCall(null);

    if (sessionId && getAuthToken) {
      const finalStatus = status === 'connected' ? 'ended' : 'unanswered';
      void getAuthToken().then(async (token) => {
        if (!token) return;
        const res = await fetch(`/api/calls/${encodeURIComponent(sessionId)}/end`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: finalStatus,
            elapsedSeconds: durationSec,
            idempotencyKey: `${sessionId}_end_${finalStatus}_${durationSec}`,
          }),
        }).catch(() => null);
        if (res && res.ok) {
          const data = (await res.json()) as { wallet?: WalletState };
          if (data.wallet && onWalletSync) {
            onWalletSync(data.wallet, { final: true });
          }
        }
      });
    }

    const mins = Math.floor(durationSec / 60);
    const secs = String(durationSec % 60).padStart(2, '0');
    const summary =
      status === 'connected'
        ? `${mode === 'video' ? '📹' : '📞'} ${label} · ${mins}:${secs}`
        : `${mode === 'video' ? '📹' : '📞'} ${label} unanswered (0 VC charged)`;
    onSendDirectMessage(thread.id, summary, 'text');
  };

  const activeThread = threads.find((t) => t.id === selectedThreadId) ?? null;

  const [peerKeyBundle, setPeerKeyBundle] = useState<PeerE2eeKeyBundle | null>(null);
  const [safetyNumber, setSafetyNumber] = useState<string | null>(null);

  useEffect(() => {
    if (!activeThread || activeThread.isGroup || !uid || !getAuthToken) {
      setPeerKeyBundle(null);
      setSafetyNumber(null);
      return;
    }
    let active = true;
    void (async () => {
      const bundle = await fetchPeerE2eeKey(
        activeThread.handle,
        getAuthToken,
        false,
        activeThread.peerUid
      );
      if (!active) return;
      setPeerKeyBundle(bundle);
      if (bundle?.publicKeyJwk) {
        try {
          const sn = await computeSharedSafetyNumber(uid, bundle.publicKeyJwk);
          if (active) setSafetyNumber(sn);
        } catch {
          if (active) setSafetyNumber(null);
        }
      } else {
        setSafetyNumber(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeThread?.id, activeThread?.peerUid, activeThread?.handle, activeThread?.isGroup, uid, getAuthToken]);

  const socialActivity = notifications.filter(
    (n) => n.category === 'social' || (giftsVisible && n.category === 'gift')
  );
  const systemNotifs = notifications.filter(
    (n) => n.category === 'system' || n.category === 'security'
  );

  const latestActivity = socialActivity[0];
  const hasUnreadActivity = socialActivity.some((n) => n.unread);
  const latestSystem = systemNotifs[0];
  const hasUnreadSystem = systemNotifs.some((n) => n.unread);

  const q = searchQuery.trim().toLowerCase();
  const visibleThreads = threads.filter((t) => {
    const matchesTab =
      threadFilter === 'groups'
        ? Boolean(t.isGroup)
        : threadFilter === 'requests'
        ? Boolean(t.isRequest)
        : q
        ? true
        : !t.isRequest;
    const matchesQuery =
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.handle.toLowerCase().includes(q) ||
      t.preview.toLowerCase().includes(q) ||
      t.messages.some((m) => m.text.toLowerCase().includes(q));
    return matchesTab && matchesQuery;
  });

  const handleRunSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      searchInputRef.current?.focus();
      setSearchFeedback('Type a name, @handle, or message keyword to search.');
      return;
    }
    searchInputRef.current?.blur();
    setSearchFeedback(
      `${visibleThreads.length} ${
        visibleThreads.length === 1 ? 'conversation' : 'conversations'
      } matched "${trimmed}"`
    );
  };

  const handleOpenThread = (threadId: string) => {
    setDrawerMode('none');
    setSelectedThreadId(threadId);
    onMarkThreadRead(threadId);
  };

  const startThreadLongPress = (thread: DirectMessageThread) => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setDeleteTargetThread(thread);
    }, 550);
  };

  const cancelThreadLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleWaveHi = (e: React.MouseEvent, thread: DirectMessageThread) => {
    e.stopPropagation();
    void onSendDirectMessage(thread.id, '👋 Hey!', 'text');
    handleOpenThread(thread.id);
  };

  useEffect(() => {
    if (!selectedThreadId) return;
    const t = window.setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 60);
    return () => window.clearTimeout(t);
  }, [selectedThreadId, activeThread?.messages.length]);

  const discardVoiceDraft = () => {
    if (draftAudioRef.current) {
      draftAudioRef.current.pause();
      draftAudioRef.current.currentTime = 0;
    }
    setIsPlayingDraft(false);
    setDraftPlayTime(0);
    setVoiceDraft((prev) => {
      if (prev?.url.startsWith('blob:')) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  const clearPendingAttachments = () => {
    setPendingAttachments((prev) => {
      for (const item of prev) {
        if (item.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
      }
      return [];
    });
  };

  const removePendingAttachment = (attId: string) => {
    setPendingAttachments((prev) => {
      const target = prev.find((a) => a.id === attId);
      if (target?.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((a) => a.id !== attId);
    });
  };

  const handleFilesChosen = (files: FileList | null) => {
    setAttachmentSheetOpen(false);
    if (!files || files.length === 0) return;
    setComposerError(null);
    const nextValid: PendingChatAttachment[] = [];
    const errors: string[] = [];

    Array.from(files)
      .slice(0, 10)
      .forEach((file) => {
        const validation = classifyChatAttachment(file, file.name);
        if (!validation.valid) {
          errors.push(`${file.name}: ${validation.error || 'Unsupported file'}`);
          return;
        }
        nextValid.push({
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          file,
          kind: validation.kind,
          previewUrl: URL.createObjectURL(file),
          fileName: file.name || `vybe_${validation.kind}`,
          fileSize: file.size,
          mimeType: file.type || 'application/octet-stream',
        });
      });

    if (errors.length > 0) {
      const errMsg = errors[0];
      setComposerError(errMsg);
      onShowToast?.(errMsg, '⚠️');
    }
    if (nextValid.length > 0) {
      setPendingAttachments((prev) => [...prev, ...nextValid].slice(0, 10));
    }
  };

  const cleanupRecordingStream = () => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      voiceStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    isRecordingVoiceRef.current = false;
    setIsRecordingVoice(false);
  };

  const stopVoiceRecording = (cancel = false) => {
    voiceCancelledRef.current = cancel;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        cleanupRecordingStream();
      }
    } else {
      cleanupRecordingStream();
    }
  };

  const startVoiceRecording = async () => {
    if (!activeThread || isRecordingVoiceRef.current || uploadingState.active) return;
    setComposerError(null);
    discardVoiceDraft();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      const msg = 'Voice recording is not supported on this browser or device.';
      setComposerError(msg);
      onShowToast?.(msg, '🎙️');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!sendPressActiveRef.current) {
        // User released finger while mic permission prompt was pending
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      voiceCancelledRef.current = false;

      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/ogg',
      ];
      const chosenMime = mimeCandidates.find(
        (m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m)
      );
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      recordingStartMsRef.current = Date.now();
      setRecordingSeconds(0);
      isRecordingVoiceRef.current = true;
      setIsRecordingVoice(true);

      recordingTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartMsRef.current) / 1000);
        setRecordingSeconds(elapsed);
      }, 250);

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          voiceChunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        cleanupRecordingStream();
        const errTxt = 'Microphone recording failed. Please try again.';
        setComposerError(errTxt);
        onShowToast?.(errTxt, '⚠️');
      };

      recorder.onstop = () => {
        const elapsedSec = Math.max(
          1,
          Math.round((Date.now() - recordingStartMsRef.current) / 1000)
        );
        const chunks = [...voiceChunksRef.current];
        const mime = recorder.mimeType || chosenMime || 'audio/webm';
        const cancelled = voiceCancelledRef.current;
        cleanupRecordingStream();

        if (cancelled) {
          return;
        }
        const blob = new Blob(chunks, { type: mime });
        if (blob.size <= 0) {
          const msg = 'Recording was too short. Hold the pink send button while speaking.';
          setComposerError(msg);
          onShowToast?.(msg, '🎙️');
          return;
        }
        const previewUrl = URL.createObjectURL(blob);
        setVoiceDraft({
          blob,
          url: previewUrl,
          mimeType: blob.type || mime,
          durationSec: elapsedSec,
        });
      };

      recorder.start(200);
    } catch (err) {
      cleanupRecordingStream();
      const name = err instanceof DOMException ? err.name : '';
      const msg =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Microphone permission denied. Allow microphone access to record voice notes.'
          : name === 'NotFoundError' || name === 'DevicesNotFoundError'
          ? 'No microphone was found on this device.'
          : 'Could not access microphone for voice recording.';
      setComposerError(msg);
      onShowToast?.(msg, '🎙️');
    }
  };

  useEffect(() => {
    const handleGlobalRelease = () => {
      if (!sendPressActiveRef.current && !isRecordingVoiceRef.current) return;
      sendPressActiveRef.current = false;
      if (sendHoldTimerRef.current) {
        window.clearTimeout(sendHoldTimerRef.current);
        sendHoldTimerRef.current = null;
      }
      if (isRecordingVoiceRef.current) {
        suppressNextSendClickRef.current = true;
        stopVoiceRecording(false);
      }
    };
    window.addEventListener('pointerup', handleGlobalRelease);
    window.addEventListener('pointercancel', handleGlobalRelease);
    return () => {
      window.removeEventListener('pointerup', handleGlobalRelease);
      window.removeEventListener('pointercancel', handleGlobalRelease);
    };
  }, []);

  const handleSendVoiceDraft = async () => {
    if (!activeThread || !voiceDraft || isSendingRef.current) return;
    isSendingRef.current = true;
    setComposerError(null);
    setUploadingState({ active: true, progress: 10, label: 'Uploading voice note...' });

    try {
      const ext = voiceDraft.mimeType.includes('mp4')
        ? 'm4a'
        : voiceDraft.mimeType.includes('ogg')
        ? 'ogg'
        : 'webm';
      const uploadName = `voice_note_${Date.now()}.${ext}`;
      let uploadBlob: Blob = voiceDraft.blob;
      let e2eeMeta: Partial<ChatMessageAttachmentMeta> = {};
      let e2eeEncrypted = false;

      if (!activeThread.isGroup && uid && peerKeyBundle?.publicKeyJwk) {
        const enc = await encryptDmBinaryAttachment({
          myUid: uid,
          peerPublicKeyJwk: peerKeyBundle.publicKeyJwk,
          fileOrBlob: voiceDraft.blob,
          fileName: uploadName,
          mimeType: voiceDraft.mimeType,
        });
        uploadBlob = enc.encryptedBlob;
        e2eeEncrypted = true;
        e2eeMeta = {
          e2eeVersion: E2EE_VERSION,
          e2eeSenderPubJwk: enc.e2eeSenderPubJwk,
          e2eeIv: enc.e2eeIv,
        };
      }

      const uploaded = await uploadMediaWithFallback({
        file: uploadBlob,
        folder: 'audio',
        uid,
        fileName: uploadName,
        getAuthToken,
        preferServerUpload: true,
        throwOnServerError: true,
        visibility: 'private',
        threadId: activeThread.id,
        recipientHandle: activeThread.handle,
        e2eeEncrypted,
        onProgress: (pct) =>
          setUploadingState({
            active: true,
            progress: pct,
            label: e2eeEncrypted ? 'Encrypting & uploading voice note...' : 'Uploading voice note...',
          }),
      });

      await onSendDirectMessage(activeThread.id, 'Voice note', 'voice', {
        mediaUrl: uploaded.url,
        mimeType: voiceDraft.mimeType,
        fileName: uploaded.fileName || uploadName,
        fileSize: voiceDraft.blob.size,
        durationSec: voiceDraft.durationSec,
        ...e2eeMeta,
      });

      discardVoiceDraft();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Voice note upload failed. Retry?';
      setComposerError(msg);
      onShowToast?.(msg, '⚠️');
    } finally {
      isSendingRef.current = false;
      setUploadingState({ active: false, progress: 0, label: '' });
    }
  };

  const toggleDraftAudioPlayback = async () => {
    const el = draftAudioRef.current;
    if (!el || !voiceDraft) return;
    try {
      if (isPlayingDraft) {
        el.pause();
        setIsPlayingDraft(false);
      } else {
        await el.play();
        setIsPlayingDraft(true);
      }
    } catch {
      setIsPlayingDraft(false);
    }
  };

  const handleReplySubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (suppressNextSendClickRef.current) {
      suppressNextSendClickRef.current = false;
      return;
    }
    if (!activeThread || isSendingRef.current || isRecordingVoiceRef.current) return;

    const trimmed = replyText.trim();
    const attachmentsToSend = [...pendingAttachments];
    if (!trimmed && attachmentsToSend.length === 0) return;

    isSendingRef.current = true;
    setComposerError(null);

    try {
      if (attachmentsToSend.length > 0) {
        const failedIds: string[] = [];
        let captionRemaining = trimmed;

        for (let i = 0; i < attachmentsToSend.length; i += 1) {
          const item = attachmentsToSend[i];
          setUploadingState({
            active: true,
            progress: 10,
            label: `Uploading ${i + 1}/${attachmentsToSend.length}: ${item.fileName}`,
          });
          try {
            const folder =
              item.kind === 'image'
                ? 'images'
                : item.kind === 'video'
                ? 'videos'
                : item.kind === 'voice'
                ? 'audio'
                : 'documents';
            let uploadPayload: File | Blob = item.file;
            let e2eeMeta: Partial<ChatMessageAttachmentMeta> = {};
            let e2eeEncrypted = false;

            if (!activeThread.isGroup && uid && peerKeyBundle?.publicKeyJwk) {
              const enc = await encryptDmBinaryAttachment({
                myUid: uid,
                peerPublicKeyJwk: peerKeyBundle.publicKeyJwk,
                fileOrBlob: item.file,
                fileName: item.fileName,
                mimeType: item.mimeType,
              });
              uploadPayload = enc.encryptedBlob;
              e2eeEncrypted = true;
              e2eeMeta = {
                e2eeVersion: E2EE_VERSION,
                e2eeSenderPubJwk: enc.e2eeSenderPubJwk,
                e2eeIv: enc.e2eeIv,
              };
            }

            const uploaded = await uploadMediaWithFallback({
              file: uploadPayload,
              folder,
              uid,
              fileName: item.fileName,
              getAuthToken,
              preferServerUpload: true,
              throwOnServerError: true,
              visibility: 'private',
              threadId: activeThread.id,
              recipientHandle: activeThread.handle,
              e2eeEncrypted,
              onProgress: (pct) =>
                setUploadingState({
                  active: true,
                  progress: pct,
                  label: e2eeEncrypted
                    ? `Encrypting & uploading ${i + 1}/${attachmentsToSend.length}: ${item.fileName}`
                    : `Uploading ${i + 1}/${attachmentsToSend.length}: ${item.fileName}`,
                }),
            });

            const msgText =
              i === 0 && captionRemaining
                ? captionRemaining
                : item.kind === 'file'
                ? item.fileName
                : item.kind === 'image'
                ? '[image]'
                : item.kind === 'video'
                ? '[video]'
                : 'Voice note';
            if (i === 0) captionRemaining = '';

            await onSendDirectMessage(activeThread.id, msgText, item.kind, {
              mediaUrl: uploaded.url,
              mimeType: item.mimeType,
              fileName: uploaded.fileName || item.fileName,
              fileSize: item.fileSize,
              durationSec: uploaded.durationSec,
              ...e2eeMeta,
            });
            removePendingAttachment(item.id);
          } catch (uploadErr) {
            failedIds.push(item.id);
            const reason =
              uploadErr instanceof Error ? uploadErr.message : `Failed to upload ${item.fileName}`;
            setComposerError(reason);
            onShowToast?.(reason, '⚠️');
          }
        }
        if (failedIds.length === 0) {
          setReplyText('');
        }
      } else if (trimmed) {
        await onSendDirectMessage(activeThread.id, trimmed, 'text');
        setReplyText('');
      }
    } finally {
      isSendingRef.current = false;
      setUploadingState({ active: false, progress: 0, label: '' });
    }
  };

  /* 1. ACTIVE CHAT ROOM VIEW */
  if (activeThread) {
    return (
      <section className="w-full h-full min-h-0 bg-obsidian flex flex-col">
        <div className="max-w-3xl w-full mx-auto h-full min-h-0 flex flex-col bg-obsidian lg:border-x lg:border-white/10">
          {/* Chat Header */}
          <header className="shrink-0 px-4 py-3 bg-surface/90 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSelectedThreadId(null)}
                aria-label="Back to Inbox"
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <div className="relative w-10 h-10 rounded-full shrink-0">
                {activeThread.avatarUrl ? (
                  <img
                    src={activeThread.avatarUrl}
                    alt={activeThread.name}
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full rounded-full vybe-gradient-bg p-0.5">
                    <div className="w-full h-full rounded-full bg-card flex items-center justify-center text-xs font-bold text-white">
                      {activeThread.isGroup ? (
                        <Users className="w-4 h-4 text-vybeCyan" />
                      ) : (
                        activeThread.initials
                      )}
                    </div>
                  </div>
                )}
                {activeThread.isOnline && (
                  <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-vybeCyan border-2 border-surface" />
                )}
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1 min-w-0">
                  <span className="text-sm font-bold text-white truncate">
                    {activeThread.name}
                  </span>
                  {!activeThread.isGroup &&
                    (activeThread.verified ||
                      activeThread.isOfficialAccount ||
                      isOfficialVybeAccount({ uid: activeThread.peerUid })) && (
                      <VerifiedBadge
                        size="sm"
                        isOfficial={Boolean(
                          activeThread.isOfficialAccount ||
                            isOfficialVybeAccount({ uid: activeThread.peerUid })
                        )}
                      />
                    )}
                </div>
                <div className="flex items-center gap-1 text-[11px] text-zinc-400 truncate">
                  <span className="truncate">
                    {activeThread.isOnline ? 'Active now · ' : ''}
                    {activeThread.handle}
                  </span>
                  {!activeThread.isGroup &&
                    (activeThread.isOfficialAccount ||
                      isOfficialVybeAccount({ uid: activeThread.peerUid })) && (
                      <VerifiedBadge size="xs" isOfficial />
                    )}
                </div>
                <div className="text-[10px] flex items-center gap-1 mt-0.5 truncate">
                  <Lock
                    className={`w-2.5 h-2.5 shrink-0 ${
                      !activeThread.isGroup && safetyNumber ? 'text-emerald-400' : 'text-zinc-400'
                    }`}
                  />
                  {activeThread.isGroup ? (
                    <span className="text-zinc-400">
                      Group chat · Transport encrypted (not E2EE)
                    </span>
                  ) : safetyNumber ? (
                    <span className="text-emerald-300 font-semibold">
                      End-to-End Encrypted · Safety #{safetyNumber}
                    </span>
                  ) : (
                    <span className="text-zinc-400">
                      Server-encrypted private media · Peer E2EE key pending
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="relative flex items-center gap-1 shrink-0">
              {giftsVisible && onSendGiftToUser && !activeThread.isGroup && (
                <button
                  type="button"
                  onClick={() =>
                    onSendGiftToUser({ handle: activeThread.handle, name: activeThread.name })
                  }
                  aria-label={`Send virtual gift to ${activeThread.handle}`}
                  title="Send Gift"
                  className="w-9 h-9 rounded-full hover:bg-vybePink/15 flex items-center justify-center text-vybePink hover:brightness-110 transition cursor-pointer"
                >
                  <Gift className="w-4.5 h-4.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setCallMenuOpen((o) => !o)}
                aria-label={`Call ${activeThread.name}`}
                title="Audio or Video call"
                className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                  callMenuOpen
                    ? 'bg-vybePurple text-white'
                    : 'hover:bg-white/10 text-zinc-200 hover:text-vybeCyan'
                }`}
              >
                <Smartphone className="w-4.5 h-4.5" />
              </button>

              {callMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setCallMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 top-11 z-40 w-64 rounded-2xl bg-surface border border-white/15 shadow-2xl p-2 space-y-1">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Creator Calls (70% Creator Share)
                    </div>
                    {inboxCallTiers.map((tier) => (
                      <button
                        key={tier.callType}
                        type="button"
                        onClick={() => requestCallWithConsent(tier.callType, activeThread)}
                        className="w-full px-2.5 py-2 rounded-xl hover:bg-white/10 flex items-center justify-between gap-2 text-left cursor-pointer transition"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-7 h-7 rounded-full bg-vybeCyan/15 text-vybeCyan flex items-center justify-center shrink-0">
                            {tier.callType === 'voice' ? (
                              <Phone className="w-3.5 h-3.5" />
                            ) : tier.callType === 'video_vip' ? (
                              <Crown className="w-3.5 h-3.5 text-amber-300" />
                            ) : tier.callType === 'video_premium' ? (
                              <Sparkles className="w-3.5 h-3.5 text-vybePurple" />
                            ) : (
                              <Video className="w-3.5 h-3.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {tier.label}
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate">
                              {tier.subtitle}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-mono">
                          <div className="text-[11px] font-extrabold text-vybeCyan">
                            {tier.rateVcPerMin} VC/m
                          </div>
                          <div className="text-[9px] text-zinc-400">
                            ${vcToUsd(tier.rateVcPerMin, economyConfig).toFixed(3)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={() => onReportThread(activeThread.handle)}
                aria-label={`Report ${activeThread.handle}`}
                title="Report user"
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-vybeCyan cursor-pointer"
              >
                <Flag className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onBlockThread(activeThread.id);
                  setSelectedThreadId(null);
                }}
                aria-label={`Block ${activeThread.handle}`}
                title="Block user"
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-red-400 cursor-pointer"
              >
                <ShieldBan className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Messages Stream */}
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4 space-y-3">
            {activeThread.messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10">
                <div className="text-4xl mb-2">👋</div>
                <div className="text-sm font-bold text-white">
                  Say hi to {activeThread.name}
                </div>
                <p className="text-xs text-zinc-400 mt-1 max-w-[240px]">
                  Send text, photos, videos, documents, or hold the pink arrow for voice notes.
                </p>
              </div>
            ) : (
              activeThread.messages.map((msg) => {
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.isMe ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`px-3.5 py-2.5 rounded-2xl max-w-[82%] text-xs leading-relaxed ${
                        msg.isMe
                          ? 'bg-vybePurple text-white font-semibold shadow-[0_4px_18px_rgba(160,32,240,0.28)]'
                          : 'bg-card border border-white/10 text-zinc-100'
                      }`}
                    >
                      {activeThread.isGroup && !msg.isMe && (
                        <div className="inline-flex items-center gap-1 text-[10px] font-bold text-vybeCyan mb-1">
                          <span>{msg.sender}</span>
                          {(msg.senderVerified ||
                            isOfficialVybeAccount({ uid: msg.senderUid })) && (
                            <VerifiedBadge
                              size="xs"
                              isOfficial={isOfficialVybeAccount({ uid: msg.senderUid })}
                            />
                          )}
                        </div>
                      )}

                      {msg.messageType === 'voice' ||
                      msg.messageType === 'image' ||
                      msg.messageType === 'video' ||
                      msg.messageType === 'file' ? (
                        <ResolvedMediaContent
                          msg={msg}
                          uid={uid}
                          peerPublicKeyJwk={peerKeyBundle?.publicKeyJwk}
                          getAuthToken={getAuthToken}
                          onOpenImage={setLightboxImage}
                        />
                      ) : (
                        <span>{msg.text}</span>
                      )}
                    </div>
                    <span className="text-[10px] text-zinc-500 mt-1 px-1 inline-flex items-center gap-1">
                      {msg.e2eeEncrypted && <Lock className="w-2.5 h-2.5 text-emerald-400" />}
                      <span>{msg.time}</span>
                      {msg.isMe && (
                        msg.uploadStatus === 'uploading' ? (
                          <Loader2 className="w-3 h-3 animate-spin text-zinc-400" aria-label="Sending" />
                        ) : msg.uploadStatus === 'failed' ? (
                          <span className="text-rose-400 font-semibold">Failed</span>
                        ) : msg.deliveryStatus === 'read' || msg.readStatus ? (
                          <span className="inline-flex items-center gap-0.5 text-vybeCyan font-semibold" title="Read">
                            <CheckCheck className="w-3 h-3" />
                            <span>Read</span>
                          </span>
                        ) : msg.deliveryStatus === 'delivered' ? (
                          <span className="inline-flex items-center gap-0.5 text-zinc-300" title="Delivered">
                            <CheckCheck className="w-3 h-3" />
                            <span>Delivered</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-zinc-500" title="Sent">
                            <Check className="w-3 h-3" />
                            <span>Sent</span>
                          </span>
                        )
                      )}
                    </span>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Composer Dock (Staged Previews / Errors / Recording / Preview / Clean 3-Control Input Row) */}
          <div className="shrink-0 p-3 border-t border-white/10 bg-surface space-y-2 pb-4 lg:pb-3">
            {/* Hidden Native Device / Browser Pickers */}
            <input
              ref={mediaLibraryInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFilesChosen(e.target.files);
                e.currentTarget.value = '';
              }}
            />
            <input
              ref={cameraCaptureInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                handleFilesChosen(e.target.files);
                e.currentTarget.value = '';
              }}
            />
            <input
              ref={videoRecordInputRef}
              type="file"
              accept="video/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                handleFilesChosen(e.target.files);
                e.currentTarget.value = '';
              }}
            />
            <input
              ref={documentPickerInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,application/pdf,text/plain,text/csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/zip"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFilesChosen(e.target.files);
                e.currentTarget.value = '';
              }}
            />

            {composerError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-[11px] text-rose-200"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span className="truncate">{composerError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setComposerError(null)}
                  aria-label="Dismiss error"
                  className="text-rose-300 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {uploadingState.active && (
              <div className="px-3 py-2 rounded-xl bg-card border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-zinc-200">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-vybePink shrink-0" />
                    <span className="truncate">{uploadingState.label}</span>
                  </span>
                  <span className="font-mono tabular-nums text-vybeCyan shrink-0">
                    {uploadingState.progress}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-vybePink transition-all"
                    style={{ width: `${uploadingState.progress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Selected Media & Document Preview Tray */}
            {pendingAttachments.length > 0 && (
              <div className="p-2.5 rounded-2xl bg-card border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-zinc-300">
                    {pendingAttachments.length}{' '}
                    {pendingAttachments.length === 1 ? 'attachment' : 'attachments'} ready
                  </span>
                  <button
                    type="button"
                    onClick={clearPendingAttachments}
                    disabled={uploadingState.active}
                    className="text-[11px] font-semibold text-zinc-400 hover:text-rose-300 cursor-pointer disabled:opacity-50"
                  >
                    Cancel all
                  </button>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {pendingAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="relative shrink-0 rounded-xl bg-surface border border-white/10 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => removePendingAttachment(att.id)}
                        disabled={uploadingState.active}
                        aria-label={`Remove ${att.fileName}`}
                        className="absolute top-1 right-1 z-10 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-rose-500 cursor-pointer transition"
                      >
                        <X className="w-3 h-3" />
                      </button>

                      {att.kind === 'image' ? (
                        <img
                          src={att.previewUrl}
                          alt={att.fileName}
                          className="w-16 h-16 object-cover"
                        />
                      ) : att.kind === 'video' ? (
                        <div className="relative w-16 h-16 bg-black">
                          <video
                            src={att.previewUrl}
                            muted
                            playsInline
                            className="w-full h-full object-cover opacity-85"
                          />
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <Film className="w-4 h-4 text-white drop-shadow" />
                          </div>
                        </div>
                      ) : (
                        <div className="w-36 h-16 px-2.5 py-2 flex items-center gap-2 pr-6">
                          <div className="w-8 h-8 rounded-lg bg-vybePink/15 text-vybePink flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-white truncate">
                              {att.fileName}
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate">
                              {att.fileName.split('.').pop()?.toUpperCase() || 'FILE'} ·{' '}
                              {formatFileSize(att.fileSize)}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Active Voice Recording Live Bar */}
            {isRecordingVoice && (
              <div
                aria-live="polite"
                className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-2xl bg-vybePink/15 border border-vybePink/40"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-vybePink animate-pulse shrink-0" />
                  <span className="text-xs font-bold text-white">Recording voice note</span>
                  <div className="flex items-center gap-0.5 h-4" aria-hidden="true">
                    {[10, 16, 8, 14, 12, 16, 9].map((h, idx) => (
                      <span
                        key={idx}
                        className="w-0.5 rounded-full bg-vybePink animate-pulse"
                        style={{
                          height: `${h}px`,
                          animationDelay: `${idx * 90}ms`,
                        }}
                      />
                    ))}
                  </div>
                  <span className="text-xs font-mono tabular-nums text-vybePink font-bold">
                    {formatDurationClock(recordingSeconds)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(true)}
                  className="px-2.5 py-1 rounded-full bg-black/40 hover:bg-black/60 text-[11px] font-bold text-zinc-200 cursor-pointer shrink-0"
                >
                  Cancel
                </button>
              </div>
            )}

            {/* Voice Note Audio Preview Bar (Requires Explicit Send or Discard) */}
            {!isRecordingVoice && voiceDraft && (
              <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-card border border-vybePink/40">
                <audio
                  ref={draftAudioRef}
                  src={voiceDraft.url}
                  preload="metadata"
                  onTimeUpdate={(e) => setDraftPlayTime(e.currentTarget.currentTime || 0)}
                  onEnded={() => {
                    setIsPlayingDraft(false);
                    setDraftPlayTime(0);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => void toggleDraftAudioPlayback()}
                  aria-label={isPlayingDraft ? 'Pause recording preview' : 'Play recording preview'}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  {isPlayingDraft ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4 ml-0.5" />
                  )}
                </button>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-white truncate">Voice note preview</span>
                    <span className="font-mono tabular-nums text-zinc-300">
                      {isPlayingDraft
                        ? formatDurationClock(draftPlayTime)
                        : formatDurationClock(voiceDraft.durationSec)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-vybePink transition-all"
                      style={{
                        width: `${
                          voiceDraft.durationSec > 0
                            ? Math.min(100, Math.round((draftPlayTime / voiceDraft.durationSec) * 100))
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={discardVoiceDraft}
                  disabled={uploadingState.active}
                  aria-label="Discard voice note"
                  title="Discard voice note"
                  className="w-9 h-9 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendVoiceDraft()}
                  disabled={uploadingState.active}
                  aria-label="Send voice note"
                  title="Send voice note"
                  className="w-10 h-10 rounded-full bg-vybePink text-white flex items-center justify-center cursor-pointer hover:brightness-110 transition shrink-0 shadow-[0_4px_16px_rgba(255,46,147,0.35)] disabled:opacity-50"
                >
                  {uploadingState.active ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </div>
            )}

            {/* Final 3-Control Composer: Camera (Left) | Input (Middle) | Pink Send Arrow (Right) */}
            <form onSubmit={(e) => void handleReplySubmit(e)} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAttachmentSheetOpen(true)}
                disabled={uploadingState.active || isRecordingVoice}
                aria-label="Attach photo, video, camera or document"
                title="Attach media or document"
                className="w-10 h-10 rounded-full bg-card border border-white/10 flex items-center justify-center text-zinc-200 hover:text-vybeCyan hover:border-vybeCyan/40 cursor-pointer shrink-0 transition disabled:opacity-50"
              >
                <Camera className="w-4.5 h-4.5" />
              </button>

              <input
                ref={messageInputRef}
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onFocus={() => {
                  window.setTimeout(() => {
                    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
                  }, 220);
                }}
                disabled={uploadingState.active}
                placeholder={
                  isRecordingVoice
                    ? 'Release pink arrow to stop...'
                    : `Message ${activeThread.name}...`
                }
                className="flex-1 min-w-0 bg-card border border-white/10 rounded-full px-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
              />

              <button
                type="submit"
                disabled={uploadingState.active || Boolean(voiceDraft)}
                aria-label="Send message or hold to record voice note"
                title="Tap to send · Hold to record voice note"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                  if (uploadingState.active || voiceDraft) return;
                  sendPressActiveRef.current = true;
                  sendLongPressTriggeredRef.current = false;
                  if (sendHoldTimerRef.current) window.clearTimeout(sendHoldTimerRef.current);
                  sendHoldTimerRef.current = window.setTimeout(() => {
                    sendLongPressTriggeredRef.current = true;
                    void startVoiceRecording();
                  }, 380);
                }}
                onPointerUp={() => {
                  sendPressActiveRef.current = false;
                  if (sendHoldTimerRef.current) {
                    window.clearTimeout(sendHoldTimerRef.current);
                    sendHoldTimerRef.current = null;
                  }
                  if (sendLongPressTriggeredRef.current || isRecordingVoiceRef.current) {
                    suppressNextSendClickRef.current = true;
                    if (isRecordingVoiceRef.current) {
                      stopVoiceRecording(false);
                    }
                  }
                }}
                onPointerCancel={() => {
                  sendPressActiveRef.current = false;
                  if (sendHoldTimerRef.current) {
                    window.clearTimeout(sendHoldTimerRef.current);
                    sendHoldTimerRef.current = null;
                  }
                  if (isRecordingVoiceRef.current) {
                    suppressNextSendClickRef.current = true;
                    stopVoiceRecording(false);
                  }
                }}
                className={`w-10 h-10 rounded-full bg-vybePink text-white font-extrabold flex items-center justify-center cursor-pointer hover:brightness-110 active:scale-95 transition shrink-0 select-none touch-none shadow-[0_4px_16px_rgba(255,46,147,0.35)] disabled:opacity-50 ${
                  isRecordingVoice ? 'ring-4 ring-vybePink/35 scale-105' : ''
                }`}
              >
                {uploadingState.active ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Media & Document Attachment Sheet */}
        {attachmentSheetOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Choose attachment source"
            onClick={() => setAttachmentSheetOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl bg-surface border border-white/15 p-5 shadow-2xl animate-slide-up space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display font-extrabold text-sm text-white">
                    Share to {activeThread.name}
                  </h3>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Select photos, videos, camera capture, or documents up to 25 MB
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachmentSheetOpen(false)}
                  aria-label="Close attachment menu"
                  className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-zinc-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => mediaLibraryInputRef.current?.click()}
                  className="p-3.5 rounded-2xl bg-card border border-white/10 hover:border-vybeCyan/50 flex flex-col items-start gap-2 text-left cursor-pointer transition"
                >
                  <span className="w-9 h-9 rounded-xl bg-vybeCyan/15 text-vybeCyan flex items-center justify-center">
                    <ImageIcon className="w-4.5 h-4.5" />
                  </span>
                  <div>
                    <div className="text-xs font-bold text-white">Photos & Videos</div>
                    <div className="text-[10px] text-zinc-400">Pick from gallery</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => cameraCaptureInputRef.current?.click()}
                  className="p-3.5 rounded-2xl bg-card border border-white/10 hover:border-vybePink/50 flex flex-col items-start gap-2 text-left cursor-pointer transition"
                >
                  <span className="w-9 h-9 rounded-xl bg-vybePink/15 text-vybePink flex items-center justify-center">
                    <Camera className="w-4.5 h-4.5" />
                  </span>
                  <div>
                    <div className="text-xs font-bold text-white">Take Photo</div>
                    <div className="text-[10px] text-zinc-400">Capture with camera</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => videoRecordInputRef.current?.click()}
                  className="p-3.5 rounded-2xl bg-card border border-white/10 hover:border-vybePurple/60 flex flex-col items-start gap-2 text-left cursor-pointer transition"
                >
                  <span className="w-9 h-9 rounded-xl bg-vybePurple/20 text-purple-300 flex items-center justify-center">
                    <Video className="w-4.5 h-4.5" />
                  </span>
                  <div>
                    <div className="text-xs font-bold text-white">Record Video</div>
                    <div className="text-[10px] text-zinc-400">Capture clip</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => documentPickerInputRef.current?.click()}
                  className="p-3.5 rounded-2xl bg-card border border-white/10 hover:border-vybeCyan/50 flex flex-col items-start gap-2 text-left cursor-pointer transition"
                >
                  <span className="w-9 h-9 rounded-xl bg-white/10 text-zinc-100 flex items-center justify-center">
                    <FolderOpen className="w-4.5 h-4.5" />
                  </span>
                  <div>
                    <div className="text-xs font-bold text-white">Documents</div>
                    <div className="text-[10px] text-zinc-400">PDF, Office, TXT, ZIP</div>
                  </div>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setAttachmentSheetOpen(false)}
                className="w-full py-2.5 min-h-[40px] rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-zinc-200 cursor-pointer transition"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Image Preview Lightbox */}
        {lightboxImage && (
          <div
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Image preview"
            onClick={() => setLightboxImage(null)}
          >
            <div className="w-full max-w-2xl flex items-center justify-between mb-3">
              <span className="text-xs text-zinc-300 truncate pr-4">
                {lightboxImage.caption || 'Photo'}
              </span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close image preview"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxImage.url}
              alt={lightboxImage.caption || 'Shared media'}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[82vh] max-w-full rounded-2xl object-contain"
            />
          </div>
        )}

        {/* Pre-Call Rate & Explicit Consent Modal */}
        {pendingCallConsent && (
          <div
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm Paid Call Rate"
          >
            <div className="max-w-sm w-full rounded-2xl bg-surface border border-white/15 p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Coins className="w-5 h-5 text-vybeCyan shrink-0" />
                  <h3 className="font-display font-extrabold text-base text-white">
                    {pendingCallConsent.label}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingCallConsent(null)}
                  className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl bg-obsidian border border-white/10 p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Calling:</span>
                  <strong className="text-white">{pendingCallConsent.thread.handle}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Caller Rate:</span>
                  <strong className="text-vybeCyan font-mono">
                    {pendingCallConsent.rateVcPerMin} VC/min ($
                    {vcToUsd(pendingCallConsent.rateVcPerMin, economyConfig).toFixed(3)}/min)
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Creator Revenue Share:</span>
                  <strong className="text-emerald-300">70% Creator / 30% Vybe</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Your Coin Balance:</span>
                  <strong className="text-white font-mono">
                    {formatVc(availableBalanceVc)} VC
                  </strong>
                </div>
              </div>

              <p className="text-[11px] text-zinc-300 leading-relaxed">
                Billing starts only after {pendingCallConsent.thread.name} answers. Unanswered,
                rejected, or failed calls cost 0 VC, and the recipient pays nothing. Call
                auto-stops cleanly if your balance hits 0 VC.
              </p>

              {wallet && availableBalanceVc <= 0 ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingCallConsent(null);
                      if (onOpenWallet) onOpenWallet();
                      else onNavigateSection?.('wallet');
                    }}
                    className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 text-obsidian font-extrabold text-xs cursor-pointer"
                  >
                    Deposit Coins in Wallet →
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingCallConsent(null)}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-white/10 text-white font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={callStarting}
                    onClick={() =>
                      void startCall(
                        pendingCallConsent.callType,
                        pendingCallConsent.thread
                      )
                    }
                    className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-vybePurple text-white font-extrabold text-xs hover:brightness-110 disabled:opacity-60 cursor-pointer"
                  >
                    {callStarting
                      ? 'Connecting...'
                      : `Agree & Call (${pendingCallConsent.rateVcPerMin} VC/min)`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingCallConsent(null)}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-white/10 text-white font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Active Audio / Video Call Overlay */}
        {activeCall && (
          <div
            className="fixed inset-0 z-50 bg-obsidian/95 backdrop-blur-xl flex flex-col justify-between p-6"
            role="dialog"
            aria-modal="true"
            aria-label={`${activeCall.label} with ${activeCall.thread.name}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-card border border-white/10 text-[11px] font-bold text-vybeCyan">
                {activeCall.mode === 'video' ? (
                  <Video className="w-3.5 h-3.5" />
                ) : (
                  <Phone className="w-3.5 h-3.5" />
                )}
                <span>
                  {activeCall.label} · {activeCall.rateVcPerMin} VC/min
                </span>
              </span>
              <span className="text-xs font-mono tabular-nums text-zinc-300">
                {activeCall.status === 'calling'
                  ? 'Ringing (0 VC)...'
                  : `${Math.floor(activeCall.durationSec / 60)}:${String(
                      activeCall.durationSec % 60
                    ).padStart(2, '0')} · -${formatVc(activeCall.vcCharged)} VC`}
              </span>
            </div>

            <div className="relative flex-1 my-6 rounded-3xl overflow-hidden bg-gradient-to-b from-card via-surface to-obsidian border border-white/10 flex flex-col items-center justify-center p-6 text-center">
              <div className="relative mb-4">
                <div
                  className={`w-28 h-28 rounded-full p-1 vybe-gradient-bg ${
                    activeCall.status === 'calling' ? 'animate-pulse' : ''
                  }`}
                >
                  {activeCall.thread.avatarUrl ? (
                    <img
                      src={activeCall.thread.avatarUrl}
                      alt={activeCall.thread.name}
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full rounded-full bg-card flex items-center justify-center font-display font-extrabold text-2xl text-white">
                      {activeCall.thread.initials}
                    </div>
                  )}
                </div>
              </div>

              <h2 className="font-display font-extrabold text-xl text-white">
                {activeCall.thread.name}
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                {activeCall.status === 'calling'
                  ? `Ringing ${activeCall.thread.handle} · Billing starts only if answered`
                  : `${activeCall.thread.handle} · ${activeCall.rateVcPerMin} VC/min · ${formatVc(availableBalanceVc)} VC left`}
              </p>

              {/* Local Self-View PIP during Video Call */}
              {activeCall.mode === 'video' && callCameraOn && (
                <div className="absolute bottom-4 right-4 w-28 h-40 rounded-2xl overflow-hidden bg-black/80 border border-white/20 shadow-2xl flex items-center justify-center">
                  {callHasVideoStream ? (
                    <video
                      ref={localCallVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                  ) : (
                    <div className="text-[11px] font-bold text-zinc-400 px-2">
                      Camera Preview
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-4 pb-2">
              <button
                type="button"
                onClick={toggleCallMute}
                aria-label={callMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`w-13 h-13 rounded-full flex items-center justify-center transition cursor-pointer ${
                  callMuted
                    ? 'bg-white text-obsidian'
                    : 'bg-white/12 text-white hover:bg-white/20'
                }`}
              >
                {callMuted ? (
                  <MicOff className="w-5 h-5" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => void toggleCallCamera()}
                aria-label={
                  activeCall.mode === 'video' && callCameraOn
                    ? 'Turn camera off'
                    : 'Turn camera on'
                }
                className={`w-13 h-13 rounded-full flex items-center justify-center transition cursor-pointer ${
                  activeCall.mode === 'video' && callCameraOn
                    ? 'bg-white/12 text-white hover:bg-white/20'
                    : 'bg-white text-obsidian'
                }`}
              >
                {activeCall.mode === 'video' && callCameraOn ? (
                  <Video className="w-5 h-5" />
                ) : (
                  <VideoOff className="w-5 h-5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setCallSpeakerOn((s) => !s)}
                aria-label="Toggle speaker"
                className={`w-13 h-13 rounded-full flex items-center justify-center transition cursor-pointer ${
                  callSpeakerOn
                    ? 'bg-vybeCyan/20 text-vybeCyan border border-vybeCyan/40'
                    : 'bg-white/12 text-zinc-300'
                }`}
              >
                <Volume2 className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={endCall}
                aria-label="End call"
                className="w-15 h-13 rounded-full bg-rose-500 hover:brightness-110 text-white flex items-center justify-center shadow-[0_0_25px_rgba(244,63,94,0.4)] cursor-pointer transition"
              >
                <PhoneOff className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </section>
    );
  }

  /* 2. ACTIVITY OR SYSTEM NOTIFICATIONS SUB-VIEW */
  if (drawerMode !== 'none') {
    const items = drawerMode === 'activity' ? socialActivity : systemNotifs;
    return (
      <section className="w-full h-full bg-obsidian overflow-y-auto no-scrollbar pb-24 lg:pb-8">
        <div className="max-w-2xl mx-auto px-4 pt-4">
          <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerMode('none')}
                aria-label="Back to Inbox"
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="font-display font-extrabold text-lg text-white">
                {drawerMode === 'activity'
                  ? 'Activity & new followers'
                  : 'System notifications'}
              </h1>
            </div>
            <button
              type="button"
              onClick={onMarkAllRead}
              className="text-xs font-semibold text-vybeCyan inline-flex items-center gap-1 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark read</span>
            </button>
          </div>

          {drawerMode === 'system' && (
            <div className="mb-4 rounded-2xl border border-vybeCyan/25 bg-card px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">
                  {systemPermission === 'granted'
                    ? 'Device System Notifications Active'
                    : systemPermission === 'denied'
                    ? 'System Alerts Blocked in Browser Settings'
                    : 'Receive System Notifications on Your Device'}
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  {systemPermission === 'granted'
                    ? 'Live alerts, messages, and platform security updates push to your system.'
                    : 'Allow notifications to receive real-time alerts straight from the system.'}
                </div>
              </div>
              {onSyncSystemNotifications && (
                <button
                  type="button"
                  onClick={onSyncSystemNotifications}
                  className="px-3 py-1.5 min-h-[34px] rounded-xl vybe-gradient-bg text-white text-[11px] font-extrabold shrink-0 cursor-pointer hover:brightness-110 transition"
                >
                  {systemPermission === 'granted' ? 'Sync System' : 'Enable Alerts'}
                </button>
              )}
            </div>
          )}

          <div className="divide-y divide-white/8">
            {items.map((n) => (
              <div
                key={n.id}
                className="py-3.5 flex items-center justify-between gap-3"
              >
                <p
                  className={`text-xs leading-relaxed ${
                    n.unread ? 'text-white font-semibold' : 'text-zinc-400'
                  }`}
                >
                  {n.text}
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-zinc-500 font-mono">
                    {n.time}
                  </span>
                  {n.unread && (
                    <span className="w-2 h-2 rounded-full bg-vybeCyan" />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  /* 3. MAIN INBOX LIST */
  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pb-24 lg:pb-8">
      <div className="max-w-2xl mx-auto">
        {/* Top Header: Add Friends | Inbox ● ▾ | Search */}
        <header className="sticky top-0 z-20 bg-obsidian/95 backdrop-blur-md px-4 pt-3.5 pb-2.5 flex items-center justify-between border-b border-white/5">
          <button
            type="button"
            onClick={onOpenMatch}
            aria-label="Find friends and creators"
            className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white hover:text-vybeCyan transition cursor-pointer"
          >
            <UserPlus className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setActiveStatusOnline((s) => !s)}
            className="flex items-center gap-2 cursor-pointer group"
            title="Toggle active status"
          >
            <span className="font-display font-extrabold text-lg text-white">
              Inbox
            </span>
            {showPremiumBadge && (
              <VybePremiumBadge active={isPremiumActive} showBadge size="xs" />
            )}
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-card border border-white/10">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  activeStatusOnline ? 'bg-vybeCyan' : 'bg-zinc-500'
                }`}
              />
              <ChevronDown className="w-3 h-3 text-zinc-300" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (searchOpen) {
                setSearchOpen(false);
                setSearchQuery('');
                setSearchFeedback(null);
              } else {
                setSearchOpen(true);
                window.setTimeout(() => searchInputRef.current?.focus(), 40);
              }
            }}
            aria-label={searchOpen ? 'Close search' : 'Open search'}
            className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white cursor-pointer"
          >
            {searchOpen ? (
              <X className="w-5 h-5 text-zinc-300" />
            ) : (
              <Search className="w-5 h-5" />
            )}
          </button>
        </header>

        {/* Expandable Search & Thread Filter Bar */}
        {searchOpen && (
          <div className="px-4 pb-3 space-y-2.5">
            <form onSubmit={handleRunSearch} className="relative flex items-center">
              <input
                ref={searchInputRef}
                type="text"
                enterKeyHint="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchFeedback(null);
                }}
                placeholder="Search chats, creators, or messages..."
                className="w-full bg-card border border-white/15 focus:border-vybeCyan rounded-xl py-2.5 pl-4 pr-12 text-xs text-white placeholder-zinc-500 focus:outline-none transition"
              />
              <button
                type="submit"
                aria-label="Search messages and creators"
                title="Search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-vybePurple/20 hover:bg-vybePurple text-vybeCyan hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>

            {searchFeedback && (
              <div className="flex items-center justify-between text-[11px] text-vybeCyan px-1">
                <span>{searchFeedback}</span>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchFeedback(null);
                      searchInputRef.current?.focus();
                    }}
                    className="text-zinc-400 hover:text-white underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center gap-2">
              {[
                { id: 'all' as const, label: 'All Chats' },
                { id: 'groups' as const, label: 'Groups' },
                { id: 'requests' as const, label: 'Requests' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setThreadFilter(tab.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition ${
                    threadFilter === tab.id
                      ? 'bg-vybePurple text-white font-bold'
                      : 'bg-card border border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Horizontal Stories / "What's up?" Tray (Hidden while actively searching so results appear immediately) */}
        {!(searchOpen && q) && (
        <>
        <WhatsAppStatusRow
          currentUser={{
            name: user.name,
            initials: getInitials(user.name),
            avatarUrl: user.avatarUrl,
          }}
          initialCreators={INITIAL_STATUS_CREATORS}
          onSendReply={(creator, text) => {
            if (creator.threadId) {
              onSendDirectMessage(creator.threadId, text, 'text');
              handleOpenThread(creator.threadId);
            }
          }}
        />

        {/* Pinned Activity & System Notification Rows (Matches Screenshot) */}
        <div className="px-4 space-y-1">
          <button
            type="button"
            onClick={() => setDrawerMode('activity')}
            className="w-full py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.03] rounded-2xl px-1 transition cursor-pointer text-left"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-full vybe-gradient-bg flex items-center justify-center text-white shrink-0 shadow-[0_0_16px_rgba(160,32,240,0.3)]">
                <Zap className="w-6 h-6 fill-white" />
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-bold text-white truncate">
                  Activity &amp; new followers
                </div>
                <div className="text-xs text-zinc-400 truncate mt-0.5">
                  {latestActivity
                    ? latestActivity.text
                    : giftsVisible
                    ? 'Likes, follows & virtual gifts'
                    : 'Likes, follows & replies'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {hasUnreadActivity && (
                <span className="w-2 h-2 rounded-full bg-vybeCyan" />
              )}
              <ChevronRight className="w-4 h-4 text-zinc-600" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDrawerMode('system')}
            className="w-full py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.03] rounded-2xl px-1 transition cursor-pointer text-left"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-full bg-card border border-vybeCyan/30 flex items-center justify-center text-vybeCyan shrink-0">
                <Bell className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-bold text-white truncate">
                  System notifications
                </div>
                <div className="text-xs text-zinc-400 truncate mt-0.5">
                  {latestSystem
                    ? latestSystem.text
                    : 'Security alerts, account updates & system messages'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {hasUnreadSystem && (
                <span className="w-2 h-2 rounded-full bg-vybeCyan" />
              )}
              <ChevronRight className="w-4 h-4 text-zinc-600" />
            </div>
          </button>
        </div>
        </>
        )}

        {/* Conversations List (Matches Screenshot Rows) */}
        <div className="px-4 mt-1 space-y-1">
          {visibleThreads.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              No conversations found.
            </div>
          ) : (
            visibleThreads.map((thread) => (
              <div
                key={thread.id}
                onClick={() => {
                  if (longPressTriggeredRef.current) {
                    longPressTriggeredRef.current = false;
                    return;
                  }
                  handleOpenThread(thread.id);
                }}
                onTouchStart={() => startThreadLongPress(thread)}
                onTouchEnd={cancelThreadLongPress}
                onTouchMove={cancelThreadLongPress}
                onTouchCancel={cancelThreadLongPress}
                onMouseDown={() => startThreadLongPress(thread)}
                onMouseUp={cancelThreadLongPress}
                onMouseLeave={cancelThreadLongPress}
                onContextMenu={(e) => {
                  e.preventDefault();
                  cancelThreadLongPress();
                  setDeleteTargetThread(thread);
                }}
                role="button"
                tabIndex={0}
                title="Tap to open · Hold to delete"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenThread(thread.id);
                  }
                }}
                className="w-full py-2.5 px-1 rounded-2xl hover:bg-white/[0.03] active:bg-white/[0.06] flex items-center justify-between gap-3 transition cursor-pointer select-none"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {/* Avatar + Online Green Dot */}
                  <div className="relative w-12 h-12 rounded-full shrink-0">
                    {thread.avatarUrl ? (
                      <img
                        src={thread.avatarUrl}
                        alt={thread.name}
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full rounded-full bg-card border border-white/10 flex items-center justify-center text-xs font-bold text-white">
                        {thread.isGroup ? (
                          <Users className="w-5 h-5 text-vybeCyan" />
                        ) : (
                          thread.initials
                        )}
                      </div>
                    )}
                    {thread.isOnline && (
                      <span
                        aria-label="Online"
                        className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-vybeCyan border-[2.5px] border-obsidian"
                      />
                    )}
                  </div>

                  {/* Contact Name & Preview */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`text-[15px] truncate ${
                          thread.unread
                            ? 'font-bold text-white'
                            : 'font-semibold text-zinc-100'
                        }`}
                      >
                        {thread.name}
                      </span>
                      {!thread.isGroup &&
                        (thread.verified ||
                          thread.isOfficialAccount ||
                          isOfficialVybeAccount({ uid: thread.peerUid })) && (
                          <VerifiedBadge
                            size="sm"
                            isOfficial={Boolean(
                              thread.isOfficialAccount ||
                                isOfficialVybeAccount({ uid: thread.peerUid })
                            )}
                          />
                        )}
                      {thread.isGroup && (
                        <span className="text-[10px] text-vybeCyan font-semibold">
                          Group
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-xs truncate mt-0.5 ${
                        thread.unread ? 'text-zinc-200 font-medium' : 'text-zinc-400'
                      }`}
                    >
                      {thread.preview}
                      {thread.time && !thread.needsWave ? ` · ${thread.time}` : ''}
                    </p>
                  </div>
                </div>

                {/* Right Quick Action: Say Hi Wave OR Camera */}
                <div className="flex items-center gap-2 shrink-0">
                  {thread.needsWave ? (
                    <button
                      type="button"
                      onClick={(e) => handleWaveHi(e, thread)}
                      aria-label={`Say hi to ${thread.name}`}
                      title="Say hi"
                      className="w-10 h-10 rounded-full bg-card border border-white/10 hover:border-vybeCyan/50 hover:bg-surface flex items-center justify-center text-lg transition cursor-pointer"
                    >
                      👋
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenThread(thread.id);
                        setAttachmentSheetOpen(true);
                      }}
                      aria-label={`Send photo or video to ${thread.name}`}
                      title="Attach photo or video"
                      className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-200 hover:text-vybeCyan transition cursor-pointer"
                    >
                      <Camera className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Long-Press Delete Chat Confirmation Modal */}
      {deleteTargetThread && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Delete chat confirmation"
          onClick={() => setDeleteTargetThread(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-surface border border-white/15 p-5 shadow-2xl animate-slide-up space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display font-extrabold text-sm text-white truncate">
                  Delete chat with {deleteTargetThread.name}?
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  This removes the conversation from your Inbox.
                </p>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTargetThread(null)}
                className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-zinc-200 cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = deleteTargetThread.id;
                  setDeleteTargetThread(null);
                  onDeleteThread(id);
                }}
                className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-rose-500 hover:brightness-110 text-xs font-extrabold text-white cursor-pointer transition"
              >
                Delete Chat
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
