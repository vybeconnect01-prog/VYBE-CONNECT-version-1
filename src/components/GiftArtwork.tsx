import React, { useState } from 'react';
import { normalizeGiftRarity } from '../data/giftCatalogue';
import { GiftTier } from '../types/vybe';

interface GiftArtworkProps {
  gift: Pick<GiftTier, 'name' | 'emoji' | 'artworkUrl' | 'rarity' | 'category' | 'animationLevel'>;
  size?: 'sm' | 'md' | 'lg';
  showTierBadge?: boolean;
}

const RARITY_RING: Record<GiftTier['rarity'], string> = {
  Starter: 'from-emerald-500/25 to-zinc-700/40 border-white/15',
  Silver: 'from-slate-300/35 to-sky-500/25 border-slate-300/45',
  Gold: 'from-amber-400/40 to-yellow-500/30 border-amber-400/50',
  Premium: 'from-vybeCyan/40 to-blue-500/35 border-vybeCyan/50',
  Elite: 'from-vybePink/45 to-vybePurple/45 border-vybePink/55',
  Royal: 'from-amber-400/55 to-purple-500/45 border-amber-300/65',
  Legendary:
    'from-amber-300/70 via-vybePink/60 to-vybeCyan/65 border-amber-300/85 shadow-[0_0_24px_rgba(251,191,36,0.42)]',
};

const CATEGORY_TINT: Array<{ match: string; hex: string }> = [
  { match: 'Love', hex: '#ec4899' },
  { match: 'Celebration', hex: '#f59e0b' },
  { match: 'Luxury', hex: '#38bdf8' },
  { match: 'Music', hex: '#a855f7' },
  { match: 'Achievement', hex: '#fbbf24' },
  { match: 'Animal', hex: '#00f5d4' },
];

export function GiftArtwork({ gift, size = 'md', showTierBadge = false }: GiftArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-10 h-10 text-xl rounded-xl'
      : size === 'lg'
      ? 'w-20 h-20 text-4xl rounded-3xl'
      : 'w-13 h-13 text-2xl rounded-2xl';

  const normalizedRarity = normalizeGiftRarity(gift.rarity);
  const frameClass = RARITY_RING[normalizedRarity] || RARITY_RING.Starter;
  const tint = CATEGORY_TINT.find((c) => gift.category.includes(c.match))?.hex || '#A855F7';

  const badge =
    showTierBadge && gift.animationLevel ? (
      <span className="absolute -bottom-1 -right-1 px-1 py-0.2 rounded bg-black/85 border border-white/20 text-[9px] font-extrabold text-amber-300 leading-tight z-20">
        L{gift.animationLevel}
      </span>
    ) : null;

  if (gift.artworkUrl && !imgFailed) {
    return (
      <div className="relative inline-flex shrink-0">
        <div
          className={`${dims} p-0.5 bg-gradient-to-br ${frameClass} border overflow-hidden flex items-center justify-center`}
        >
          <img
            src={gift.artworkUrl}
            alt={gift.name}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover rounded-[inherit]"
          />
        </div>
        {badge}
      </div>
    );
  }

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${dims} relative bg-gradient-to-br ${frameClass} border flex items-center justify-center overflow-hidden`}
        style={{ color: tint }}
      >
        <svg
          viewBox="0 0 64 64"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full opacity-35 pointer-events-none"
        >
          <circle cx="32" cy="32" r="24" fill="none" stroke="currentColor" strokeWidth="1.25" />
          <circle cx="32" cy="32" r="18" fill="none" stroke="currentColor" strokeDasharray="3 3" strokeWidth="1" opacity="0.55" />
          <polygon points="32,6 38,24 58,32 38,40 32,58 26,40 6,32 26,24" fill="currentColor" opacity="0.22" />
        </svg>
        <span className="relative z-10 leading-none select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]">
          {gift.emoji}
        </span>
      </div>
      {badge}
    </div>
  );
}
