import React, { useEffect, useMemo, useState } from 'react';
import { Check, Hash, TrendingUp, X } from 'lucide-react';
import { TRENDING_HASHTAGS } from '../data/seedData';
import { TrendingHashtag } from '../types/vybe';

interface HashtagSelectorProps {
  caption: string;
  category: string;
  onCaptionChange: (updater: string | ((prev: string) => string)) => void;
  maxTags?: number;
  maxCaptionLength?: number;
}

function extractCaptionTags(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_]+/g) || [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of matches) {
    const lower = raw.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(raw);
    }
  }
  return result;
}

export function HashtagSelector({
  caption,
  category,
  onCaptionChange,
  maxTags = 6,
  maxCaptionLength = 280,
}: HashtagSelectorProps) {
  const [trendingHashtags, setTrendingHashtags] =
    useState<TrendingHashtag[]>(TRENDING_HASHTAGS);
  const [loading, setLoading] = useState(true);
  const [tagFilter, setTagFilter] = useState<'all' | 'matching'>('all');
  const [customTagInput, setCustomTagInput] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch('/api/trending-hashtags')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { hashtags?: TrendingHashtag[] } | null) => {
        if (cancelled) return;
        if (data && Array.isArray(data.hashtags) && data.hashtags.length > 0) {
          setTrendingHashtags(data.hashtags);
        }
      })
      .catch(() => {
        // Retain fallback TRENDING_HASHTAGS when offline
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const activeTags = useMemo(() => extractCaptionTags(caption), [caption]);

  const hasTag = (tag: string) =>
    activeTags.some((t) => t.toLowerCase() === tag.toLowerCase());

  const handleToggleHashtag = (rawTag: string) => {
    const clean = rawTag.startsWith('#') ? rawTag : `#${rawTag}`;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (hasTag(clean)) {
      onCaptionChange((prev) =>
        prev
          .replace(new RegExp(`(^|\\s)${escaped}(?=\\s|$)`, 'gi'), ' ')
          .replace(/\s{2,}/g, ' ')
          .trim()
      );
      return;
    }
    if (activeTags.length >= maxTags) return;
    onCaptionChange((prev) => {
      const base = prev.trim();
      const next = base ? `${base} ${clean}` : clean;
      return next.length <= maxCaptionLength ? next : base;
    });
  };

  const handleAddCustomTag = () => {
    if (activeTags.length >= maxTags) return;
    const sanitized = customTagInput
      .trim()
      .replace(/^#+/, '')
      .replace(/[^a-zA-Z0-9_]/g, '')
      .slice(0, 32);
    if (!sanitized) return;
    const tag = `#${sanitized}`;
    if (!hasTag(tag)) {
      handleToggleHashtag(tag);
    }
    setCustomTagInput('');
  };

  const sortedTrendingTags = useMemo(() => {
    return [...trendingHashtags].sort((a, b) => {
      const aMatch = a.category.toLowerCase() === category.toLowerCase() ? 0 : 1;
      const bMatch = b.category.toLowerCase() === category.toLowerCase() ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [trendingHashtags, category]);

  const visibleTrendingTags = useMemo(() => {
    if (tagFilter === 'matching') {
      const matched = sortedTrendingTags.filter(
        (t) => t.category.toLowerCase() === category.toLowerCase()
      );
      return matched.length > 0 ? matched : sortedTrendingTags;
    }
    return sortedTrendingTags;
  }, [sortedTrendingTags, tagFilter, category]);

  return (
    <div className="bg-card border border-white/10 rounded-2xl p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <TrendingUp className="w-3.5 h-3.5 text-vybeCyan" />
          <span className="text-xs font-bold text-white">Trending Hashtags</span>
          <span className="text-[10px] font-mono tabular-nums text-zinc-400">
            ({activeTags.length}/{maxTags} selected)
          </span>
          {loading && (
            <span className="text-[10px] text-zinc-500">Syncing...</span>
          )}
        </div>
        <div className="flex items-center gap-1 bg-obsidian border border-white/10 rounded-lg p-0.5 text-[10px] font-bold">
          <button
            type="button"
            onClick={() => setTagFilter('all')}
            className={`px-2 py-1 rounded-md transition cursor-pointer ${
              tagFilter === 'all'
                ? 'bg-vybePurple text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            All Trending
          </button>
          <button
            type="button"
            onClick={() => setTagFilter('matching')}
            className={`px-2 py-1 rounded-md transition cursor-pointer ${
              tagFilter === 'matching'
                ? 'bg-vybePurple text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {category}
          </button>
        </div>
      </div>

      {activeTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pb-1 border-b border-white/5">
          {activeTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => handleToggleHashtag(tag)}
              title="Tap to remove hashtag"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-vybeCyan/15 border border-vybeCyan/50 text-[11px] font-bold text-vybeCyan hover:bg-vybeCyan/25 transition cursor-pointer"
            >
              <span>{tag}</span>
              <X className="w-3 h-3" />
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto no-scrollbar">
        {visibleTrendingTags.map((item) => {
          const selected = hasTag(item.tag);
          const matchesCategory =
            item.category.toLowerCase() === category.toLowerCase();
          return (
            <button
              key={item.tag}
              type="button"
              onClick={() => handleToggleHashtag(item.tag)}
              aria-pressed={selected}
              className={`text-left px-2.5 py-2 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${
                selected
                  ? 'bg-vybeCyan/15 border-vybeCyan text-white'
                  : 'bg-obsidian/80 border-white/10 hover:border-white/25 text-zinc-200'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-xs font-bold truncate ${
                      selected ? 'text-vybeCyan' : 'text-white'
                    }`}
                  >
                    {item.tag}
                  </span>
                  {matchesCategory && (
                    <span className="text-[9px] font-bold uppercase tracking-wider text-vybeCyan shrink-0">
                      Match
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-zinc-400 truncate">
                  {item.views} · {item.category}
                </div>
              </div>
              <span
                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 text-[11px] font-extrabold ${
                  selected
                    ? 'bg-vybePurple text-white'
                    : 'bg-white/10 text-zinc-300'
                }`}
              >
                {selected ? <Check className="w-3 h-3" /> : '+'}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Hash className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={customTagInput}
            maxLength={32}
            onChange={(e) => setCustomTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustomTag();
              }
            }}
            placeholder="Add custom hashtag (e.g. StudioSession)"
            className="w-full bg-obsidian border border-white/10 focus:border-vybeCyan rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={handleAddCustomTag}
          className="px-3 py-2 rounded-xl bg-white/10 hover:bg-vybePurple hover:text-white text-xs font-bold text-white transition cursor-pointer shrink-0"
        >
          + Add Tag
        </button>
      </div>
    </div>
  );
}
