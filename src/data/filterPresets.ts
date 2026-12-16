export type VisualFilterCategory = 'All' | 'Studio' | 'Color' | 'Vintage' | 'Mood';

export interface VisualFilterPreset {
  id: string;
  name: string;
  category: Exclude<VisualFilterCategory, 'All'>;
  css: string;
  backdrop: string;
  glow: string;
  ring: string;
  themeIdx: number;
}

export const VISUAL_FILTER_CATEGORIES: VisualFilterCategory[] = [
  'All',
  'Studio',
  'Color',
  'Vintage',
  'Mood',
];

export const VISUAL_FILTER_PRESETS: VisualFilterPreset[] = [
  {
    id: 'natural',
    name: 'Natural',
    category: 'Studio',
    css: 'none',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(0, 245, 212, 0.16), rgba(16, 18, 28, 0.96) 62%, #07070B 100%)',
    glow: 'shadow-[0_0_50px_rgba(0,245,212,0.16)]',
    ring: 'from-zinc-200 to-zinc-400',
    themeIdx: 0,
  },
  {
    id: 'studio-glow',
    name: 'Studio Glow',
    category: 'Studio',
    css: 'brightness(1.08) contrast(1.06) saturate(1.12)',
    backdrop:
      'radial-gradient(circle at 50% 32%, rgba(255, 255, 255, 0.18), rgba(20, 22, 34, 0.96) 62%, #07070B 100%)',
    glow: 'shadow-[0_0_50px_rgba(255,255,255,0.14)]',
    ring: 'from-white to-cyan-200',
    themeIdx: 0,
  },
  {
    id: 'soft-beauty',
    name: 'Soft Beauty',
    category: 'Studio',
    css: 'brightness(1.1) contrast(0.95) saturate(1.08)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(244, 114, 182, 0.18), rgba(28, 18, 30, 0.96) 62%, #08060A 100%)',
    glow: 'shadow-[0_0_50px_rgba(244,114,182,0.18)]',
    ring: 'from-pink-200 to-rose-400',
    themeIdx: 1,
  },
  {
    id: 'vivid-hd',
    name: 'Vivid HD',
    category: 'Studio',
    css: 'contrast(1.16) saturate(1.38) brightness(1.04)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(56, 189, 248, 0.22), rgba(12, 22, 38, 0.96) 62%, #05080F 100%)',
    glow: 'shadow-[0_0_50px_rgba(56,189,248,0.22)]',
    ring: 'from-sky-400 to-indigo-500',
    themeIdx: 0,
  },
  {
    id: 'cyber-cyan',
    name: 'Cyber Cyan',
    category: 'Color',
    css: 'contrast(1.12) saturate(1.3) hue-rotate(-10deg)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(0, 245, 212, 0.26), rgba(8, 28, 34, 0.96) 62%, #04090B 100%)',
    glow: 'shadow-[0_0_50px_rgba(0,245,212,0.25)]',
    ring: 'from-vybeCyan to-blue-500',
    themeIdx: 0,
  },
  {
    id: 'aurora-green',
    name: 'Aurora Green',
    category: 'Color',
    css: 'contrast(1.08) saturate(1.28) hue-rotate(8deg)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(0, 230, 118, 0.22), rgba(10, 26, 22, 0.96) 62%, #050908 100%)',
    glow: 'shadow-[0_0_50px_rgba(0,230,118,0.22)]',
    ring: 'from-emerald-400 to-teal-500',
    themeIdx: 0,
  },
  {
    id: 'neon-pulse',
    name: 'Neon Pulse',
    category: 'Color',
    css: 'contrast(1.18) saturate(1.48) hue-rotate(15deg)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(168, 85, 247, 0.24), rgba(28, 12, 42, 0.96) 62%, #09050F 100%)',
    glow: 'shadow-[0_0_50px_rgba(168,85,247,0.25)]',
    ring: 'from-vybePink to-vybePurple',
    themeIdx: 1,
  },
  {
    id: 'velvet-rose',
    name: 'Velvet Rose',
    category: 'Color',
    css: 'contrast(1.1) saturate(1.32) hue-rotate(335deg)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(255, 42, 133, 0.22), rgba(32, 12, 26, 0.96) 62%, #09060B 100%)',
    glow: 'shadow-[0_0_50px_rgba(255,42,133,0.22)]',
    ring: 'from-rose-400 to-pink-600',
    themeIdx: 1,
  },
  {
    id: 'solar-flare',
    name: 'Solar Flare',
    category: 'Color',
    css: 'sepia(0.25) saturate(1.42) contrast(1.12)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(251, 146, 60, 0.24), rgba(34, 18, 10, 0.96) 62%, #0A0604 100%)',
    glow: 'shadow-[0_0_50px_rgba(251,146,60,0.24)]',
    ring: 'from-amber-400 to-rose-500',
    themeIdx: 3,
  },
  {
    id: 'thermal-pop',
    name: 'Thermal Pop',
    category: 'Color',
    css: 'contrast(1.32) saturate(1.75) hue-rotate(95deg)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(163, 230, 53, 0.22), rgba(20, 28, 14, 0.96) 62%, #070A05 100%)',
    glow: 'shadow-[0_0_50px_rgba(163,230,53,0.22)]',
    ring: 'from-lime-400 to-emerald-600',
    themeIdx: 2,
  },
  {
    id: 'golden-hour',
    name: 'Golden Hour',
    category: 'Vintage',
    css: 'sepia(0.28) saturate(1.4) brightness(1.06) contrast(1.08)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(251, 191, 36, 0.2), rgba(30, 21, 10, 0.96) 62%, #090704 100%)',
    glow: 'shadow-[0_0_50px_rgba(251,191,36,0.2)]',
    ring: 'from-yellow-300 to-amber-500',
    themeIdx: 3,
  },
  {
    id: 'retro-vhs',
    name: 'Retro VHS',
    category: 'Vintage',
    css: 'sepia(0.25) contrast(1.22) brightness(0.96) saturate(1.2)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(245, 158, 11, 0.18), rgba(28, 22, 18, 0.96) 62%, #0A0807 100%)',
    glow: 'shadow-[0_0_50px_rgba(245,158,11,0.18)]',
    ring: 'from-amber-300 to-stone-500',
    themeIdx: 3,
  },
  {
    id: '90s-film',
    name: '90s Film',
    category: 'Vintage',
    css: 'sepia(0.18) contrast(1.14) saturate(0.92) brightness(1.02)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(214, 211, 209, 0.16), rgba(26, 24, 22, 0.96) 62%, #090807 100%)',
    glow: 'shadow-[0_0_45px_rgba(214,211,209,0.14)]',
    ring: 'from-stone-300 to-stone-500',
    themeIdx: 2,
  },
  {
    id: 'kodak-warm',
    name: 'Kodak Warm',
    category: 'Vintage',
    css: 'sepia(0.22) saturate(1.32) contrast(1.08)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(234, 88, 12, 0.2), rgba(34, 18, 12, 0.96) 62%, #0A0605 100%)',
    glow: 'shadow-[0_0_50px_rgba(234,88,12,0.2)]',
    ring: 'from-orange-400 to-red-500',
    themeIdx: 3,
  },
  {
    id: 'cinema-teal',
    name: 'Cinema Teal',
    category: 'Mood',
    css: 'contrast(1.18) saturate(1.15) hue-rotate(-15deg)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(20, 184, 166, 0.22), rgba(10, 24, 28, 0.96) 62%, #05090B 100%)',
    glow: 'shadow-[0_0_50px_rgba(20,184,166,0.2)]',
    ring: 'from-teal-400 to-cyan-600',
    themeIdx: 0,
  },
  {
    id: 'bw-noir',
    name: 'B&W Noir',
    category: 'Mood',
    css: 'grayscale(1) contrast(1.32) brightness(0.96)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(228, 228, 231, 0.14), rgba(18, 18, 20, 0.97) 62%, #050506 100%)',
    glow: 'shadow-[0_0_45px_rgba(255,255,255,0.12)]',
    ring: 'from-zinc-200 to-zinc-700',
    themeIdx: 2,
  },
  {
    id: 'silver-mono',
    name: 'Silver Mono',
    category: 'Mood',
    css: 'grayscale(1) contrast(1.12) brightness(1.06)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(244, 244, 245, 0.16), rgba(24, 24, 28, 0.96) 62%, #08080A 100%)',
    glow: 'shadow-[0_0_45px_rgba(244,244,245,0.14)]',
    ring: 'from-slate-200 to-slate-500',
    themeIdx: 2,
  },
  {
    id: 'midnight-indigo',
    name: 'Midnight Indigo',
    category: 'Mood',
    css: 'brightness(0.92) contrast(1.2) saturate(1.2) hue-rotate(210deg)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(99, 102, 241, 0.24), rgba(14, 16, 40, 0.96) 62%, #050611 100%)',
    glow: 'shadow-[0_0_50px_rgba(99,102,241,0.22)]',
    ring: 'from-indigo-400 to-violet-600',
    themeIdx: 2,
  },
  {
    id: 'dreamy-pastel',
    name: 'Dreamy Pastel',
    category: 'Mood',
    css: 'brightness(1.12) contrast(0.9) saturate(1.22)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(232, 121, 249, 0.18), rgba(28, 20, 36, 0.96) 62%, #09070C 100%)',
    glow: 'shadow-[0_0_50px_rgba(232,121,249,0.18)]',
    ring: 'from-fuchsia-300 to-purple-400',
    themeIdx: 1,
  },
  {
    id: 'arctic-crisp',
    name: 'Arctic Crisp',
    category: 'Mood',
    css: 'brightness(1.06) contrast(1.16) saturate(0.88) hue-rotate(175deg)',
    backdrop:
      'radial-gradient(circle at 50% 35%, rgba(125, 211, 252, 0.2), rgba(12, 24, 34, 0.96) 62%, #05090D 100%)',
    glow: 'shadow-[0_0_50px_rgba(125,211,252,0.18)]',
    ring: 'from-sky-200 to-blue-400',
    themeIdx: 0,
  },
];
