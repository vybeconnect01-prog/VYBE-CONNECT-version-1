import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Newspaper,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

type SearchFocusMode = 'general' | 'events' | 'news' | 'factcheck';

interface GroundingSource {
  title: string;
  url: string;
  domain: string;
}

interface SearchTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  focus: SearchFocusMode;
  sources?: GroundingSource[];
  searchQueries?: string[];
  createdAt: string;
}

interface GoogleSearchAgentViewProps {
  initialQuery?: string;
}

const MODE_OPTIONS: Array<{
  id: SearchFocusMode;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'general',
    label: 'All Web Search',
    desc: 'Real-time Google Search answers',
    icon: Globe,
  },
  {
    id: 'events',
    label: 'Current Events',
    desc: 'Live updates & happenings',
    icon: Sparkles,
  },
  {
    id: 'news',
    label: 'Recent News',
    desc: 'Cite latest news reports',
    icon: Newspaper,
  },
  {
    id: 'factcheck',
    label: 'Fact-Check',
    desc: 'Verify claims with citations',
    icon: ShieldCheck,
  },
];

const STARTER_PROMPTS: Array<{ label: string; query: string; focus: SearchFocusMode }> = [
  {
    label: 'Latest Tech & Creator News',
    query: 'What are the biggest creator economy and tech news stories today?',
    focus: 'news',
  },
  {
    label: 'Live Global Events',
    query: 'What major music, sports, or cultural events are happening this week?',
    focus: 'events',
  },
  {
    label: 'Fact-Check Viral Claim',
    query: 'What are the latest verified facts on AI video tools for content creators in 2026?',
    focus: 'factcheck',
  },
  {
    label: 'Kenya & East Africa Trends',
    query: 'What is trending right now in Nairobi music, entertainment, and digital payments?',
    focus: 'general',
  },
];

function isSafeExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function GoogleSearchAgentView({ initialQuery }: GoogleSearchAgentViewProps) {
  const [focusMode, setFocusMode] = useState<SearchFocusMode>('general');
  const [input, setInput] = useState(initialQuery?.trim() || '');
  const [turns, setTurns] = useState<SearchTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastInitialRef = useRef<string>('');

  useEffect(() => {
    const cleaned = initialQuery?.trim() || '';
    if (cleaned && cleaned !== lastInitialRef.current) {
      lastInitialRef.current = cleaned;
      setInput(cleaned);
    }
  }, [initialQuery]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [turns.length, loading]);

  const submitQuery = async (overrideQuery?: string, overrideFocus?: SearchFocusMode) => {
    const text = (overrideQuery ?? input).trim();
    const activeFocus = overrideFocus ?? focusMode;
    if (!text || loading) return;

    setErrorMsg(null);
    if (!overrideQuery) setInput('');
    if (overrideFocus) setFocusMode(overrideFocus);

    const userTurn: SearchTurn = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
      focus: activeFocus,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = turns.slice(-6).map((t) => ({
      role: t.role,
      text: t.text,
    }));

    setTurns((prev) => [...prev, userTurn]);
    setLoading(true);

    try {
      const res = await fetch('/api/google-search/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: text,
          focus: activeFocus,
          history: nextHistory,
        }),
      });
      const data = (await res.json()) as {
        answer?: string;
        sources?: GroundingSource[];
        searchQueries?: string[];
        error?: string;
      };

      if (!res.ok || !data.answer) {
        setErrorMsg(
          data.error || 'Unable to retrieve Google Search results right now.'
        );
        return;
      }

      const modelTurn: SearchTurn = {
        id: `m_${Date.now()}`,
        role: 'model',
        text: data.answer,
        focus: activeFocus,
        sources: Array.isArray(data.sources)
          ? data.sources.filter((s) => s?.url && isSafeExternalUrl(s.url))
          : [],
        searchQueries: Array.isArray(data.searchQueries) ? data.searchQueries : [],
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setTurns((prev) => [...prev, modelTurn]);
    } catch {
      setErrorMsg('Network error reaching the Google Search service. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-5 pb-24 lg:pb-8 px-4 lg:px-8">
      <div className="max-w-4xl mx-auto flex flex-col gap-5">
        {/* Hero Card */}
        <div className="rounded-3xl bg-[#0D1018] border border-white/10 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#4285F4]/25 via-[#34A853]/20 to-[#FBBC05]/20 border border-white/15 flex items-center justify-center shrink-0">
                <Globe className="w-5 h-5 text-vybeCyan" />
              </div>
              <div>
                <h1 className="font-display font-extrabold text-lg sm:text-xl text-white">
                  Google Search Data &amp; Fact-Check
                </h1>
                <p className="text-xs text-zinc-400 mt-0.5 max-w-2xl">
                  Connected to real-time Google Search results to discuss current events, cite recent news, and verify facts with live source links.
                </p>
              </div>
            </div>

            {turns.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTurns([]);
                  setErrorMsg(null);
                }}
                className="px-3 py-1.5 min-h-[34px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>New Search</span>
              </button>
            )}
          </div>

          {/* Focus Mode Selector */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {MODE_OPTIONS.map((mode) => {
              const Icon = mode.icon;
              const active = focusMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setFocusMode(mode.id)}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    active
                      ? 'bg-[#111B29] border-vybeCyan ring-1 ring-vybeCyan/35'
                      : 'bg-surface border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-vybeCyan' : 'text-zinc-400'
                      }`}
                    />
                    <span className="text-xs font-bold text-white truncate">
                      {mode.label}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-1 line-clamp-1">
                    {mode.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Conversation / Grounded Results Stream */}
        <div
          ref={scrollRef}
          className="rounded-3xl bg-[#0B0E17] border border-white/10 p-4 sm:p-5 space-y-4 min-h-[300px] max-h-[54vh] overflow-y-auto no-scrollbar"
        >
          {turns.length === 0 ? (
            <div className="py-6 space-y-4">
              <div className="text-center space-y-1.5">
                <div className="w-12 h-12 rounded-2xl bg-vybeCyan/12 border border-vybeCyan/30 flex items-center justify-center mx-auto text-vybeCyan">
                  <Search className="w-5 h-5" />
                </div>
                <h2 className="font-display font-bold text-sm text-white">
                  Ask anything about current events, news, or facts
                </h2>
                <p className="text-xs text-zinc-400 max-w-md mx-auto">
                  Every answer searches the live web and displays cited source links below the response.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-2xl mx-auto">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    disabled={loading}
                    onClick={() => void submitQuery(item.query, item.focus)}
                    className="p-3 rounded-2xl bg-surface border border-white/10 hover:border-vybeCyan/50 text-left transition cursor-pointer group"
                  >
                    <div className="text-xs font-bold text-vybeCyan group-hover:underline">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-zinc-300 mt-1 line-clamp-2">
                      {item.query}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex flex-col gap-2 ${
                  turn.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed ${
                    turn.role === 'user'
                      ? 'bg-gradient-to-r from-[#A020F0] to-[#FF2A85] text-white font-medium'
                      : 'bg-surface border border-white/10 text-zinc-100'
                  }`}
                >
                  <div className="whitespace-pre-wrap break-words">{turn.text}</div>

                  {turn.role === 'model' &&
                    turn.searchQueries &&
                    turn.searchQueries.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mr-1">
                          Searched:
                        </span>
                        {turn.searchQueries.slice(0, 4).map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => void submitQuery(q, turn.focus)}
                            className="px-2 py-0.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-zinc-300 hover:text-vybeCyan cursor-pointer transition"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    )}

                  {turn.role === 'model' &&
                    turn.sources &&
                    turn.sources.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-white/10 space-y-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Cited Google Search Sources ({turn.sources.length})</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {turn.sources.map((src) => (
                            <a
                              key={src.url}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 rounded-xl bg-[#0A0D14] border border-white/10 hover:border-vybeCyan/50 flex items-center justify-between gap-2 transition group"
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold text-white group-hover:text-vybeCyan truncate">
                                  {src.title}
                                </div>
                                <div className="text-[10px] text-zinc-400 truncate">
                                  {src.domain}
                                </div>
                              </div>
                              <ExternalLink className="w-3.5 h-3.5 text-zinc-400 group-hover:text-vybeCyan shrink-0" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
                <span className="text-[10px] text-zinc-500 px-1 font-mono tabular-nums">
                  {turn.role === 'user' ? 'You' : 'Google Search Grounded'} · {turn.createdAt}
                </span>
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-surface border border-vybeCyan/30 max-w-xs">
              <div className="w-4 h-4 rounded-full border-2 border-vybeCyan border-t-transparent animate-spin shrink-0" />
              <span className="text-xs font-semibold text-vybeCyan">
                Searching live Google results...
              </span>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-red-500/15 border border-red-500/35 text-xs text-red-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Query Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuery();
          }}
          className="rounded-2xl bg-[#0D1018] border border-white/15 p-2.5 flex items-center gap-2"
        >
          <Search className="w-4 h-4 text-vybeCyan ml-2 shrink-0" />
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={500}
            placeholder="Ask about recent news, live events, or fact-check a claim..."
            className="flex-1 bg-transparent px-2 py-2 text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="min-h-[40px] px-4 py-2 rounded-xl vybe-gradient-bg text-white font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 disabled:opacity-40 transition shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Search</span>
          </button>
        </form>
      </div>
    </section>
  );
}
