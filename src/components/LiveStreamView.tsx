import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart2,
  Coins,
  Gift,
  Heart,
  LogOut,
  MoreVertical,
  Radio,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { INITIAL_GIFT_CATALOGUE } from '../data/giftCatalogue';
import { useLiveWebRTC } from '../hooks/useLiveWebRTC';
import { GiftTier, LiveChatMessage, LivePoll } from '../types/vybe';
import { MotionCanvas } from './MotionCanvas';
import { VerifiedBadge } from './VerifiedBadge';
import { isOfficialVybeAccount } from '../utils/verification';

interface FloatingHeart {
  id: string;
  emoji: string;
  leftPx: number;
}

interface TapHeartBurst {
  id: string;
  x: number;
  y: number;
}

interface LiveStreamViewProps {
  ws?: WebSocket | null;
  roomId?: string;
  userHandle?: string;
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
  messages: LiveChatMessage[];
  onToggleFollow: () => void;
  onExitLive: () => void;
  onOpenGiftTray: (recipient: string, isLive: boolean) => void;
  onSendQuickGift: (recipient: string, giftId: string, isLive: boolean) => void;
  onOpenTopUp: () => void;
  onSendChat: (text: string) => void;
  onReportStream: () => void;
}

const HEART_EMOJIS = ['❤️', '💖', '🔥', '⚡', '💎'];

export function LiveStreamView({
  ws = null,
  roomId = 'global-live',
  userHandle = '@guest',
  liveHostUid,
  liveHostHandle,
  liveHostInitials,
  liveHostVerified = false,
  liveTitle,
  liveCategory,
  liveAllowGifts,
  giftsVisible = false,
  giftCatalog = INITIAL_GIFT_CATALOGUE,
  liveDiamonds,
  liveViewerCount,
  liveFollowed,
  coins,
  messages,
  onToggleFollow,
  onExitLive,
  onOpenGiftTray,
  onSendQuickGift,
  onOpenTopUp,
  onSendChat,
  onReportStream,
}: LiveStreamViewProps) {
  const quickGiftTiers = giftCatalog.filter((g) => g.active).slice(0, 4);
  const [inputValue, setInputValue] = useState('');
  const [floatingHearts, setFloatingHearts] = useState<FloatingHeart[]>([]);
  const [tapBursts, setTapBursts] = useState<TapHeartBurst[]>([]);
  const [liveLikes, setLiveLikes] = useState<number>(128);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [activePoll, setActivePoll] = useState<LivePoll | null>(null);
  const [votedPollOptId, setVotedPollOptId] = useState<string | null>(null);
  const chatBoxRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const headerMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!headerMenuOpen) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(ev.target as Node)) {
        setHeaderMenuOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setHeaderMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [headerMenuOpen]);

  const { remoteStream, rtcStatus } = useLiveWebRTC({
    ws,
    roomId,
    role: 'viewer',
    enabled: true,
  });

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // Fetch initial poll & listen for live poll WebSocket broadcasts
  useEffect(() => {
    fetch(`/api/live-polls/state?roomId=${encodeURIComponent(roomId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { poll?: LivePoll | null } | null) => {
        if (d?.poll) setActivePoll(d.poll);
      })
      .catch(() => {
        // Ignore offline fallback
      });

    if (!ws) return;
    const onMsg = (ev: MessageEvent) => {
      try {
        const msg = JSON.parse(String(ev.data)) as { type?: string; payload?: unknown };
        if (msg.type === 'poll:state' && msg.payload) {
          const next = msg.payload as LivePoll;
          setActivePoll((prev) => {
            if (prev?.id !== next.id) setVotedPollOptId(null);
            return next;
          });
        }
      } catch {
        // Ignore non-poll messages
      }
    };
    ws.addEventListener('message', onMsg);
    return () => ws.removeEventListener('message', onMsg);
  }, [ws, roomId]);

  const handleVotePoll = (optionId: string) => {
    if (!activePoll?.active || votedPollOptId) return;
    setVotedPollOptId(optionId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'poll:vote',
          roomId,
          payload: { handle: userHandle, optionId },
        })
      );
    } else {
      setActivePoll((prev) =>
        prev
          ? {
              ...prev,
              totalVotes: prev.totalVotes + 1,
              options: prev.options.map((o) =>
                o.id === optionId ? { ...o, votes: o.votes + 1 } : o
              ),
            }
          : prev
      );
    }
  };

  const spawnHeart = (forcedEmoji?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const emoji =
      forcedEmoji || HEART_EMOJIS[Math.floor(Math.random() * HEART_EMOJIS.length)];
    const leftPx = Math.floor(Math.random() * 34);
    setFloatingHearts((prev) => [...prev.slice(-14), { id, emoji, leftPx }]);
    window.setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((h) => h.id !== id));
    }, 1450);
  };

  const handleStageTapLike = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, form, a, select, textarea')) return;

    const rect = stageRef.current?.getBoundingClientRect();
    const x = rect ? e.clientX - rect.left : 180;
    const y = rect ? e.clientY - rect.top : 260;
    const burstId = `tap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    setLiveLikes((prev) => prev + 1);
    setTapBursts((prev) => [...prev.slice(-8), { id: burstId, x, y }]);
    spawnHeart('❤️');

    window.setTimeout(() => {
      setTapBursts((prev) => prev.filter((b) => b.id !== burstId));
    }, 850);
  };

  useEffect(() => {
    if (chatBoxRef.current) {
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
    }
    const last = messages[messages.length - 1];
    if (last?.highlight) {
      spawnHeart('💎');
    } else if (messages.length > 0 && Math.random() > 0.45) {
      spawnHeart();
    }
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setInputValue('');
  };

  return (
    <div
      ref={stageRef}
      onClick={handleStageTapLike}
      className="relative w-full h-full bg-obsidian flex flex-col justify-between overflow-hidden select-none cursor-pointer"
    >
      {remoteStream ? (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <MotionCanvas mode="live" className="absolute inset-0 w-full h-full" />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/85 pointer-events-none"
      />
      {tapBursts.map((b) => (
        <div
          key={b.id}
          aria-hidden="true"
          className="absolute z-30 heart-burst"
          style={{ left: `${b.x}px`, top: `${b.y}px` }}
        >
          <Heart className="w-14 h-14 text-vybePink fill-vybePink drop-shadow-[0_0_20px_rgba(255,42,133,0.75)]" />
        </div>
      ))}

      {/* Top Host Info Bar */}
      <div className="relative z-10 pt-[max(84px,calc(env(safe-area-inset-top)+78px))] px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 glass px-3 py-1.5 rounded-full min-w-0">
          <div className="w-8 h-8 rounded-full vybe-gradient-bg p-0.5 shrink-0">
            <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center text-xs font-bold text-vybeCyan">
              {liveHostInitials}
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              <span className="text-xs font-bold text-white truncate">
                {liveHostHandle}
              </span>
              {(liveHostVerified || isOfficialVybeAccount({ uid: liveHostUid })) && (
                <VerifiedBadge
                  size="xs"
                  isOfficial={isOfficialVybeAccount({ uid: liveHostUid })}
                />
              )}
            </div>
            {giftsVisible && (
              <div className="text-[11px] text-zinc-300 flex items-center gap-1 font-mono tabular-nums">
                <span aria-hidden="true">💎</span>
                <span>{liveDiamonds.toLocaleString()}</span>
                <span className="text-zinc-400 font-sans">VC Gifts</span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleFollow}
            className={`ml-1 px-3 py-1.5 min-h-[32px] rounded-full text-[11px] font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
              liveFollowed
                ? 'bg-white/15 text-white hover:bg-white/25'
                : 'bg-vybePurple text-white hover:brightness-110'
            }`}
          >
            {liveFollowed ? 'Following' : 'Follow'}
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="glass px-2 py-1 rounded-full text-[10px] font-extrabold tracking-wide text-emerald-300 border border-emerald-400/25 hidden sm:inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>{rtcStatus === 'live' && remoteStream ? 'LIVE HD' : 'LIVE STAGE'}</span>
          </div>
          <div className="glass px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 font-mono tabular-nums">
            <Heart className="w-3.5 h-3.5 text-vybePink fill-vybePink" />
            <span>{liveLikes.toLocaleString()}</span>
          </div>
          <div className="glass px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 font-mono tabular-nums">
            <Radio className="w-3.5 h-3.5 text-vybePink animate-pulse" />
            <span>{liveViewerCount.toLocaleString()}</span>
          </div>
          <div ref={headerMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setHeaderMenuOpen((open) => !open)}
              aria-label="Stream options"
              aria-expanded={headerMenuOpen}
              aria-haspopup="menu"
              title="Stream options"
              className={`w-10 h-10 rounded-full glass flex items-center justify-center transition cursor-pointer ${
                headerMenuOpen
                  ? 'text-vybeCyan bg-white/15'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {headerMenuOpen && (
              <div
                role="menu"
                aria-label="Live stream actions"
                className="absolute right-0 top-full mt-2 z-40 w-44 rounded-2xl bg-[#141422]/95 backdrop-blur-xl border border-white/15 shadow-2xl p-1.5 space-y-1 animate-slide-up"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onReportStream();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 text-left text-xs font-semibold text-zinc-200 hover:text-vybePink flex items-center gap-2.5 cursor-pointer transition"
                >
                  <ShieldAlert className="w-4 h-4 text-vybePink shrink-0" />
                  <span>Report Stream</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onExitLive();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 text-left text-xs font-semibold text-zinc-200 hover:text-white flex items-center gap-2.5 cursor-pointer transition"
                >
                  <LogOut className="w-4 h-4 text-zinc-400 shrink-0" />
                  <span>Exit Live</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Center Stage Emblem (Hidden when live WebRTC camera video is active) */}
      {!remoteStream && (
        <div className="relative z-10 flex flex-col items-center justify-center pointer-events-none px-6 text-center">
          <div className="w-20 h-20 rounded-full vybe-gradient-bg p-1 shadow-[0_0_40px_rgba(160,32,240,0.42)] mb-3">
            <div className="w-full h-full rounded-full bg-obsidian flex items-center justify-center font-display font-extrabold text-xl text-vybeCyan">
              {liveHostInitials}
            </div>
          </div>
          <p className="font-display font-bold text-sm text-white">{liveTitle}</p>
          <p className="text-xs text-zinc-400 mt-1">
            {giftsVisible
              ? `${liveCategory} Live · Send virtual gifts to support ${liveHostHandle}`
              : `${liveCategory} Live Broadcast`}
          </p>
        </div>
      )}

      {/* Floating Hearts Stage */}
      <div
        aria-hidden="true"
        className="absolute right-4 bottom-36 w-16 h-64 pointer-events-none overflow-hidden"
      >
        {floatingHearts.map((h) => (
          <div
            key={h.id}
            className="absolute bottom-2 text-2xl animate-float-up"
            style={{ left: `${h.leftPx}px` }}
          >
            {h.emoji}
          </div>
        ))}
      </div>

      {/* Bottom Chat, Live Poll, Quick Gifts & Action Bar */}
      <div className="relative z-10 px-4 pb-[max(16px,env(safe-area-inset-bottom))] flex flex-col gap-2.5">
        {activePoll && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="rounded-2xl bg-black/70 backdrop-blur-md border border-vybeCyan/35 p-3 space-y-2 max-w-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-extrabold text-vybeCyan flex items-center gap-1">
                <BarChart2 className="w-3.5 h-3.5" />
                <span>{activePoll.active ? 'LIVE POLL' : 'POLL ENDED'}</span>
              </div>
              <span className="text-[10px] text-zinc-400 font-mono">
                {activePoll.totalVotes} votes
              </span>
            </div>
            <p className="text-xs font-bold text-white leading-snug">
              {activePoll.question}
            </p>
            <div className="space-y-1.5">
              {activePoll.options.map((opt) => {
                const pct =
                  activePoll.totalVotes > 0
                    ? Math.round((opt.votes / activePoll.totalVotes) * 100)
                    : 0;
                const chosen = votedPollOptId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!activePoll.active || Boolean(votedPollOptId)}
                    onClick={() => handleVotePoll(opt.id)}
                    className={`relative w-full overflow-hidden rounded-xl border px-3 py-1.5 text-left text-[11px] font-semibold transition cursor-pointer ${
                      chosen
                        ? 'border-vybeCyan text-white'
                        : 'border-white/15 text-zinc-200 hover:border-vybeCyan/60'
                    }`}
                  >
                    <div
                      className="absolute inset-y-0 left-0 bg-vybeCyan/25 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                    <div className="relative flex items-center justify-between gap-2">
                      <span className="truncate">{opt.text}</span>
                      <span className="font-mono text-[10px] text-vybeCyan shrink-0">
                        {pct}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div
          ref={chatBoxRef}
          className="h-36 overflow-y-auto no-scrollbar flex flex-col justify-end gap-1.5 chat-fade-mask pr-12"
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`text-xs px-3 py-1.5 rounded-2xl max-w-[88%] w-fit ${
                msg.highlight
                  ? 'vybe-gradient-bg text-white font-extrabold'
                  : 'bg-black/55 backdrop-blur-md text-white'
              }`}
            >
              <span
                className={`${
                  msg.highlight ? 'text-white' : 'text-vybeCyan'
                } font-bold mr-1.5 inline-flex items-center gap-1 align-baseline`}
              >
                <span>{msg.user}</span>
                {(msg.verified || isOfficialVybeAccount({ uid: msg.uid })) && (
                  <VerifiedBadge
                    size="xs"
                    isOfficial={Boolean(
                      msg.isOfficialAccount || isOfficialVybeAccount({ uid: msg.uid })
                    )}
                  />
                )}
              </span>
              <span>{msg.text}</span>
            </div>
          ))}
        </div>

        {/* Viewer Quick-Gift Bar on Go Live */}
        {giftsVisible && (
          liveAllowGifts ? (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={onOpenTopUp}
                title="Top up Vybe Coins"
                className="px-2.5 py-1.5 min-h-[32px] rounded-full bg-amber-400/15 border border-amber-400/35 text-[11px] font-bold text-amber-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer font-mono tabular-nums"
              >
                <Coins className="w-3 h-3" />
                <span>{coins.toLocaleString()} VC</span>
              </button>

              {quickGiftTiers.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    spawnHeart(g.emoji);
                    onSendQuickGift(liveHostHandle, g.id, true);
                  }}
                  aria-label={`Send ${g.name} (${g.costVc} VC)`}
                  className="px-2.5 py-1.5 min-h-[32px] rounded-full bg-black/55 hover:bg-vybePink/25 border border-white/15 hover:border-vybePink/60 text-[11px] font-bold text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition cursor-pointer"
                >
                  <span>{g.emoji}</span>
                  <span className="text-amber-300 font-mono tabular-nums">{g.costVc}</span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => onOpenGiftTray(liveHostHandle, true)}
                className="px-2.5 py-1.5 min-h-[32px] rounded-full vybe-gradient-bg text-white text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Gift className="w-3 h-3" />
                <span>All Gifts</span>
              </button>
            </div>
          ) : (
            <div className="text-[11px] text-zinc-400 px-3 py-1 rounded-full bg-black/50 border border-white/10 w-fit">
              Viewer gifts paused by host
            </div>
          )
        )}

        <div className="flex items-center gap-2">
          <form
            onSubmit={handleSubmit}
            className="flex-1 flex items-center glass rounded-full px-3.5 py-1.5 border border-white/15 focus-within:border-vybeCyan/60 transition"
          >
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Say something nice..."
              className="bg-transparent text-xs text-white placeholder-zinc-400 focus:outline-none flex-1 min-h-[32px]"
            />
            <button
              type="submit"
              aria-label="Send live chat message"
              className="min-h-[36px] px-2.5 text-xs font-bold text-vybeCyan hover:text-white transition inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Send</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

          {liveAllowGifts && giftsVisible && (
            <button
              type="button"
              onClick={() => onOpenGiftTray(liveHostHandle, true)}
              aria-label={`Send virtual gift to ${liveHostHandle}`}
              title="Send Gift"
              className="w-11 h-11 rounded-full vybe-gradient-bg flex items-center justify-center text-white shadow-lg active:scale-90 transition cursor-pointer shrink-0"
            >
              <Gift className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
