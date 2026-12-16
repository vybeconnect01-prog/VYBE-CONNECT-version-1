import React, { useEffect, useMemo, useState } from 'react';
import {
  Crown,
  Flame,
  Gamepad2,
  Gift,
  History,
  Play,
  RotateCw,
  Square,
  Trophy,
  UserX,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  LiveGameHistoryRecord,
  LiveGamePublicState,
  LiveGameType,
} from '../types/vybe';

interface VybeLiveArcadeProps {
  open: boolean;
  onClose: () => void;
  ws: WebSocket | null;
  roomId: string;
  userHandle: string;
  hostHandle: string;
  isHost?: boolean;
  onModerateUser?: (action: 'mute' | 'kick', targetHandle: string) => void;
  onOpenGiftTray?: () => void;
}

const GAME_CARDS: {
  id: LiveGameType;
  label: string;
  shortDesc: string;
  emoji: string;
  accent: string;
}[] = [
  {
    id: 'tap',
    label: 'Tap Battle',
    shortDesc: 'Tap rapidly to top the board',
    emoji: '⚡',
    accent: 'from-cyan-400 to-emerald-400',
  },
  {
    id: 'trivia',
    label: 'Live Trivia',
    shortDesc: 'Beat the timer on Q&A',
    emoji: '🧠',
    accent: 'from-violet-400 to-fuchsia-400',
  },
  {
    id: 'rps',
    label: 'Rock Paper Scissors',
    shortDesc: 'Quick 1v1 showdown',
    emoji: '✊',
    accent: 'from-amber-400 to-orange-500',
  },
  {
    id: 'guess',
    label: 'Guess Number',
    shortDesc: 'Crack the 1–20 secret',
    emoji: '🔢',
    accent: 'from-sky-400 to-indigo-500',
  },
  {
    id: 'pk',
    label: 'Creator Battle',
    shortDesc: 'Audience PK tug-of-war',
    emoji: '🔥',
    accent: 'from-rose-500 to-pink-500',
  },
  {
    id: 'wheel',
    label: 'Spin Wheel',
    shortDesc: 'Random challenges & pts',
    emoji: '🎡',
    accent: 'from-emerald-400 to-teal-500',
  },
];

export function VybeLiveArcade({
  open,
  onClose,
  ws,
  roomId,
  userHandle,
  hostHandle,
  isHost = false,
  onModerateUser,
  onOpenGiftTray,
}: VybeLiveArcadeProps) {
  const [gameState, setGameState] = useState<LiveGamePublicState | null>(null);
  const [selectedTab, setSelectedTab] = useState<'play' | 'leaderboard' | 'history'>('play');
  const [selectedGame, setSelectedGame] = useState<LiveGameType>('tap');
  const [remainingSec, setRemainingSec] = useState(0);
  const [feedback, setFeedback] = useState<string>('');
  const [guessInput, setGuessInput] = useState('');
  const [pkTeam, setPkTeam] = useState<'A' | 'B'>('A');
  const [wheelSpinning, setWheelSpinning] = useState(false);
  const [giftBoostAlert, setGiftBoostAlert] = useState<string | null>(null);
  const [history, setHistory] = useState<LiveGameHistoryRecord[]>([]);

  // Initial state & history fetch
  useEffect(() => {
    if (!open) return;
    fetch(`/api/live-games/state?roomId=${encodeURIComponent(roomId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { state?: LiveGamePublicState | null } | null) => {
        if (d?.state) {
          setGameState(d.state);
          setSelectedGame(d.state.gameType);
        }
      })
      .catch(() => {
        // Offline / local mode fallback
      });

    fetch(`/api/live-games/history?roomId=${encodeURIComponent(roomId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { history?: LiveGameHistoryRecord[] } | null) => {
        if (Array.isArray(d?.history)) setHistory(d.history);
      })
      .catch(() => {
        // Ignore history fetch errors offline
      });
  }, [open, roomId]);

  // WebSocket live synchronization
  useEffect(() => {
    if (!ws) return;
    const onMsg = (ev: MessageEvent) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type?: string;
          payload?: Record<string, unknown>;
        };
        if (msg.type === 'game:state' && msg.payload) {
          const next = msg.payload as unknown as LiveGamePublicState;
          setGameState(next);
          setSelectedGame(next.gameType);
        } else if (msg.type === 'game:end' && msg.payload) {
          const endPayload = msg.payload as {
            state?: LiveGamePublicState;
            historyEntry?: LiveGameHistoryRecord;
          };
          if (endPayload.state) setGameState(endPayload.state);
          if (endPayload.historyEntry) {
            setHistory((prev) => [endPayload.historyEntry!, ...prev.slice(0, 14)]);
            setFeedback(
              `Round finished! Winner: ${endPayload.historyEntry.winnerHandle} (${endPayload.historyEntry.winnerScore} pts)`
            );
          }
        } else if (msg.type === 'game:feedback' && msg.payload) {
          setFeedback(String(msg.payload.message || ''));
        } else if (msg.type === 'game:gift-boost' && msg.payload) {
          const alert = `${String(msg.payload.sender || '@supporter')} sent ${String(
            msg.payload.emoji || '🎁'
          )} (+${Number(msg.payload.bonusPoints ?? 10)} pts!)`;
          setGiftBoostAlert(alert);
          window.setTimeout(() => setGiftBoostAlert(null), 3200);
        }
      } catch {
        // Ignore non-game WS frames
      }
    };

    ws.addEventListener('message', onMsg);
    return () => ws.removeEventListener('message', onMsg);
  }, [ws]);

  // Countdown tick synced to server endsAt
  useEffect(() => {
    if (!gameState?.active) {
      setRemainingSec(0);
      return;
    }
    const update = () => {
      const left = Math.max(0, Math.ceil((gameState.endsAt - Date.now()) / 1000));
      setRemainingSec(left);
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [gameState?.active, gameState?.endsAt]);

  const myScore = useMemo(() => {
    if (!gameState) return 0;
    const found = gameState.leaderboard.find(
      (p) => p.handle.toLowerCase() === userHandle.toLowerCase()
    );
    return found?.score ?? 0;
  }, [gameState, userHandle]);

  if (!open) return null;

  const sendWs = (type: string, payload: Record<string, unknown>) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, roomId, payload }));
      return true;
    }
    return false;
  };

  const handleStartGame = (type: LiveGameType) => {
    setSelectedGame(type);
    setFeedback('');
    setSelectedTab('play');
    const sent = sendWs('game:start', {
      gameType: type,
      hostHandle,
      opponentHandle: '@zuri_decks',
    });
    if (!sent) {
      // Offline single-device fallback preview
      const now = Date.now();
      setGameState({
        roomId,
        roundId: `local_${now}`,
        active: true,
        gameType: type,
        gameTitle: GAME_CARDS.find((g) => g.id === type)?.label ?? 'Vybe Game',
        hostHandle,
        startedAt: now,
        endsAt: now + 30000,
        durationSec: 30,
        triviaQuestion:
          type === 'trivia'
            ? {
                index: 0,
                total: 3,
                question: 'Which city hosts the Vybe Connect Hub?',
                answers: ['Nairobi', 'Kampala', 'Dar es Salaam', 'Kigali'],
              }
            : null,
        pkTeams:
          type === 'pk'
            ? {
                teamAName: hostHandle,
                teamBName: '@zuri_decks',
                teamAScore: 0,
                teamBScore: 0,
              }
            : undefined,
        wheelChallenge: null,
        leaderboard: [{ handle: userHandle, score: 0 }],
        playersCount: 1,
        totalPoints: 0,
        giftBoostsCount: 0,
      });
    }
  };

  const handleEndGame = () => {
    const sent = sendWs('game:end', {});
    if (!sent && gameState) {
      setGameState({ ...gameState, active: false });
    }
  };

  const emitAction = (action: string, extra: Record<string, unknown> = {}) => {
    const sent = sendWs('game:action', {
      action,
      handle: userHandle,
      ...extra,
    });
    if (!sent && gameState?.active) {
      // Offline optimistic update
      setGameState((prev) => {
        if (!prev) return prev;
        const delta = action === 'tap' ? 1 : action === 'pk_tap' ? 2 : 10;
        const idx = prev.leaderboard.findIndex((p) => p.handle === userHandle);
        const nextLb = [...prev.leaderboard];
        if (idx >= 0) nextLb[idx] = { ...nextLb[idx], score: nextLb[idx].score + delta };
        else nextLb.push({ handle: userHandle, score: delta });
        nextLb.sort((a, b) => b.score - a.score);
        return {
          ...prev,
          leaderboard: nextLb,
          totalPoints: prev.totalPoints + delta,
        };
      });
    }
  };

  const activeType = gameState?.gameType ?? selectedGame;
  const isActive = Boolean(gameState?.active);
  const pkTotal =
    (gameState?.pkTeams?.teamAScore ?? 0) + (gameState?.pkTeams?.teamBScore ?? 0);
  const pkAPercent =
    pkTotal > 0 ? Math.round(((gameState?.pkTeams?.teamAScore ?? 0) / pkTotal) * 100) : 50;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="absolute inset-x-3 bottom-20 z-30 glass-strong rounded-3xl border border-vybeCyan/35 bg-[#0D0E14]/92 backdrop-blur-xl shadow-2xl p-4 text-white max-h-[72%] flex flex-col gap-3 animate-slide-up cursor-default"
      role="region"
      aria-label="Vybe Live Arcade"
    >
      {/* Header matching concept */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl vybe-gradient-bg flex items-center justify-center text-white shrink-0">
            <Gamepad2 className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display font-extrabold text-sm tracking-wide text-white">
                VYBE ARCADE
              </span>
              <span className="px-1.5 py-0.5 rounded bg-vybePurple text-[9px] font-extrabold text-white">
                LIVE
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-[11px] text-zinc-400 font-mono tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3 h-3 text-vybeCyan" />
                Players: {gameState?.playersCount ?? 0}
              </span>
              <span className="inline-flex items-center gap-1">
                <Trophy className="w-3 h-3 text-amber-300" />
                Live pts: {(gameState?.totalPoints ?? 0).toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isActive && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-400/35 text-[11px] font-bold text-amber-300 font-mono tabular-nums">
              ⏱ {remainingSec}s
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Minimize Vybe Arcade"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs: Play | Leaderboard | History */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {[
            { id: 'play' as const, label: 'Games', icon: Gamepad2 },
            { id: 'leaderboard' as const, label: 'Leaders', icon: Trophy },
            { id: 'history' as const, label: 'History', icon: History },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTab(t.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                  selectedTab === t.id
                    ? 'bg-vybePurple text-white'
                    : 'bg-white/8 text-zinc-300 hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="text-[11px] font-bold text-vybeCyan font-mono tabular-nums">
          You: {myScore} pts
        </div>
      </div>

      {/* Gift Boost Alert Banner */}
      {giftBoostAlert && (
        <div className="px-3 py-1.5 rounded-xl bg-vybeCyan/15 border border-vybeCyan/40 text-xs font-bold text-white flex items-center gap-1.5">
          <Gift className="w-3.5 h-3.5 text-vybeCyan shrink-0" />
          <span>{giftBoostAlert}</span>
        </div>
      )}

      {/* Main Content Area */}
      <div className="overflow-y-auto no-scrollbar space-y-3 flex-1 pr-0.5">
        {selectedTab === 'play' && (
          <>
            {/* 6-Game Picker Grid */}
            <div className="grid grid-cols-3 gap-1.5">
              {GAME_CARDS.map((g) => {
                const chosen = activeType === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleStartGame(g.id)}
                    className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                      chosen && isActive
                        ? 'bg-vybeCyan/15 border-vybeCyan'
                        : 'bg-white/5 border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-base">{g.emoji}</span>
                      {chosen && isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      )}
                    </div>
                    <div className="text-[11px] font-bold text-white leading-tight mt-1 truncate">
                      {g.label}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Game Stage */}
            <div className="rounded-2xl bg-black/50 border border-white/10 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-white">
                    {GAME_CARDS.find((g) => g.id === activeType)?.emoji}{' '}
                    {GAME_CARDS.find((g) => g.id === activeType)?.label}
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {GAME_CARDS.find((g) => g.id === activeType)?.shortDesc}
                  </div>
                </div>
                {isActive && isHost ? (
                  <button
                    type="button"
                    onClick={handleEndGame}
                    className="px-2.5 py-1 rounded-lg bg-red-500/20 border border-red-400/40 text-[11px] font-bold text-red-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Square className="w-3 h-3" />
                    <span>End Round</span>
                  </button>
                ) : !isActive ? (
                  <button
                    type="button"
                    onClick={() => handleStartGame(activeType)}
                    className="px-3 py-1.5 rounded-xl bg-vybePurple text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>Start Round</span>
                  </button>
                ) : null}
              </div>

              {/* 1. TAP BATTLE */}
              {activeType === 'tap' && (
                <div className="text-center space-y-2">
                  <button
                    type="button"
                    disabled={!isActive}
                    onClick={() => emitAction('tap')}
                    className={`w-full py-3.5 rounded-2xl font-display font-extrabold text-sm transition inline-flex items-center justify-center gap-2 ${
                      isActive
                        ? 'vybe-gradient-bg text-white active:scale-95 cursor-pointer shadow-lg'
                        : 'bg-zinc-800 text-zinc-400 cursor-not-allowed'
                    }`}
                  >
                    <Zap className="w-4 h-4" />
                    <span>{isActive ? 'TAP FAST! (+1 PT)' : 'Tap Start Round to Begin'}</span>
                  </button>
                </div>
              )}

              {/* 2. LIVE TRIVIA */}
              {activeType === 'trivia' && (
                <div className="space-y-2">
                  {isActive && gameState?.triviaQuestion ? (
                    <>
                      <div className="text-[11px] text-vybeCyan font-mono">
                        Question {gameState.triviaQuestion.index + 1} /{' '}
                        {gameState.triviaQuestion.total}
                      </div>
                      <p className="text-xs font-bold text-white">
                        {gameState.triviaQuestion.question}
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {gameState.triviaQuestion.answers.map((ans) => (
                          <button
                            key={ans}
                            type="button"
                            onClick={() => emitAction('answer', { answer: ans })}
                            className="py-2 px-2.5 rounded-xl bg-white/8 hover:bg-vybePurple hover:text-white border border-white/15 text-xs font-semibold transition cursor-pointer text-left"
                          >
                            {ans}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-zinc-400">
                      Press Start Round to launch a synchronized Live Trivia question!
                    </p>
                  )}
                </div>
              )}

              {/* 3. ROCK PAPER SCISSORS */}
              {activeType === 'rps' && (
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'rock', label: 'Rock', icon: '🪨' },
                    { id: 'paper', label: 'Paper', icon: '📄' },
                    { id: 'scissors', label: 'Scissors', icon: '✂️' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isActive}
                      onClick={() => emitAction('rps', { move: m.id })}
                      className={`py-2.5 rounded-xl border text-xs font-bold flex flex-col items-center gap-1 transition ${
                        isActive
                          ? 'bg-white/8 hover:bg-amber-400/20 border-white/15 hover:border-amber-400 cursor-pointer active:scale-95'
                          : 'bg-zinc-800/60 border-white/5 text-zinc-500 cursor-not-allowed'
                      }`}
                    >
                      <span className="text-lg">{m.icon}</span>
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* 4. GUESS THE NUMBER */}
              {activeType === 'guess' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = Number(guessInput);
                    if (!Number.isInteger(n) || n < 1 || n > 20) return;
                    emitAction('guess', { value: n });
                    setGuessInput('');
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="number"
                    min={1}
                    max={20}
                    disabled={!isActive}
                    value={guessInput}
                    onChange={(e) => setGuessInput(e.target.value)}
                    placeholder="Guess 1 to 20..."
                    className="flex-1 bg-white/8 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
                  />
                  <button
                    type="submit"
                    disabled={!isActive}
                    className="px-4 py-2 rounded-xl bg-vybePurple text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                  >
                    Guess
                  </button>
                </form>
              )}

              {/* 5. CREATOR BATTLE (PK) */}
              {activeType === 'pk' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-vybeCyan">
                      {gameState?.pkTeams?.teamAName ?? hostHandle}:{' '}
                      {gameState?.pkTeams?.teamAScore ?? 0}
                    </span>
                    <span className="text-zinc-300">
                      {gameState?.pkTeams?.teamBName ?? '@zuri_decks'}:{' '}
                      {gameState?.pkTeams?.teamBScore ?? 0}
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-zinc-800 overflow-hidden flex">
                    <div
                      className="bg-vybeCyan transition-all duration-300"
                      style={{ width: `${pkAPercent}%` }}
                    />
                    <div
                      className="bg-zinc-500 transition-all duration-300"
                      style={{ width: `${100 - pkAPercent}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!isActive}
                      onClick={() => {
                        setPkTeam('A');
                        emitAction('pk_tap', { team: 'A' });
                      }}
                      className={`py-2.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        pkTeam === 'A'
                          ? 'bg-vybePurple text-white'
                          : 'bg-vybePurple/20 text-vybeCyan border border-vybeCyan/40'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5 inline mr-1" />
                      Boost {hostHandle.slice(0, 12)}
                    </button>
                    <button
                      type="button"
                      disabled={!isActive}
                      onClick={() => {
                        setPkTeam('B');
                        emitAction('pk_tap', { team: 'B' });
                      }}
                      className={`py-2.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        pkTeam === 'B'
                          ? 'bg-vybePurple text-white'
                          : 'bg-white/10 text-zinc-200 border border-white/20'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5 inline mr-1" />
                      Boost @zuri
                    </button>
                  </div>
                </div>
              )}

              {/* 6. SPIN THE WHEEL */}
              {activeType === 'wheel' && (
                <div className="space-y-2.5 text-center">
                  {gameState?.wheelChallenge && (
                    <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200">
                      <span className="font-bold">{gameState.wheelChallenge.spunBy}</span> spun:{' '}
                      <span className="font-extrabold text-white">
                        {gameState.wheelChallenge.label}
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={!isActive}
                    onClick={() => {
                      setWheelSpinning(true);
                      emitAction('spin');
                      window.setTimeout(() => setWheelSpinning(false), 600);
                    }}
                    className="w-full py-3 rounded-2xl vybe-gradient-bg text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition disabled:opacity-50"
                  >
                    <RotateCw
                      className={`w-4 h-4 ${wheelSpinning ? 'animate-spin' : ''}`}
                    />
                    <span>Spin Challenge Wheel</span>
                  </button>
                </div>
              )}

              {feedback && (
                <div className="text-xs font-semibold text-vybeCyan bg-vybeCyan/10 border border-vybeCyan/25 rounded-xl px-3 py-2">
                  {feedback}
                </div>
              )}

              {onOpenGiftTray && (
                <button
                  type="button"
                  onClick={onOpenGiftTray}
                  className="w-full py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] font-bold text-vybeCyan inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>Send Virtual Gift to Boost Score &amp; Trigger FX</span>
                </button>
              )}
            </div>
          </>
        )}

        {selectedTab === 'leaderboard' && (
          <div className="space-y-1.5">
            {!gameState || gameState.leaderboard.length === 0 ? (
              <p className="text-xs text-zinc-400 text-center py-6">
                No scores yet this round — jump into any game to claim #1!
              </p>
            ) : (
              gameState.leaderboard.map((p, idx) => (
                <div
                  key={p.handle}
                  className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`text-xs font-extrabold font-mono w-5 ${
                        idx === 0 ? 'text-amber-300' : 'text-zinc-400'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    {idx === 0 && <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                    <span className="text-xs font-bold text-white truncate">
                      {p.handle}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-extrabold text-vybeCyan font-mono tabular-nums">
                      {p.score} pts
                    </span>
                    {isHost && onModerateUser && p.handle !== userHandle && (
                      <button
                        type="button"
                        onClick={() => onModerateUser('kick', p.handle)}
                        title={`Remove ${p.handle} from room`}
                        className="w-6 h-6 rounded-lg bg-red-500/20 hover:bg-red-500/40 text-red-200 flex items-center justify-center cursor-pointer"
                      >
                        <UserX className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {selectedTab === 'history' && (
          <div className="space-y-1.5">
            {history.length === 0 ? (
              <p className="text-xs text-zinc-400 text-center py-6">
                Completed round winners will be archived here automatically.
              </p>
            ) : (
              history.map((h) => (
                <div
                  key={h.id}
                  className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {h.gameTitle} · Winner: {h.winnerHandle}
                    </div>
                    <div className="text-[10px] text-zinc-400 font-mono">
                      {h.playersCount} players · {h.totalPoints} total pts
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-amber-300 font-mono shrink-0">
                    {h.winnerScore} pts
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
