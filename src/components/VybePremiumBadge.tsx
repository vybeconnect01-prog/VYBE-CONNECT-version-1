import React from 'react';
import { Crown } from 'lucide-react';

interface VybePremiumBadgeProps {
  active?: boolean;
  showBadge?: boolean;
  size?: 'xs' | 'sm' | 'md';
  label?: string;
  className?: string;
}

export function VybePremiumBadge({
  active = false,
  showBadge = true,
  size = 'sm',
  label = 'VYBE+',
  className = '',
}: VybePremiumBadgeProps) {
  if (!active || showBadge === false) return null;

  const sizing =
    size === 'xs'
      ? 'px-1.5 py-0.5 text-[9px] gap-1 rounded'
      : size === 'md'
      ? 'px-2.5 py-1 text-xs gap-1.5 rounded-md'
      : 'px-2 py-0.5 text-[10px] gap-1 rounded';

  const iconSizing =
    size === 'xs' ? 'w-2.5 h-2.5' : size === 'md' ? 'w-3.5 h-3.5' : 'w-3 h-3';

  return (
    <span
      title="VYBE PREMIUM Member"
      aria-label="VYBE PREMIUM Member"
      className={`inline-flex items-center font-display font-extrabold tracking-wider uppercase bg-black text-white border border-[#A020F0]/70 shadow-[0_0_12px_rgba(160,32,240,0.28)] shrink-0 whitespace-nowrap select-none ${sizing} ${className}`}
    >
      <Crown className={`${iconSizing} text-[#C084FC] shrink-0`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
