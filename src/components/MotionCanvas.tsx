import React, { useEffect, useRef } from 'react';
import { VIBE_THEMES } from '../data/seedData';

interface MotionCanvasProps {
  mode: 'feed' | 'live';
  themeIndex?: number;
  seedOffset?: number;
  paused?: boolean;
  active?: boolean;
  className?: string;
}

export const MotionCanvas = React.memo(function MotionCanvas({
  mode,
  themeIndex = 0,
  seedOffset = 0,
  paused = false,
  active = true,
  className = '',
}: MotionCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 360, h: 640 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const syncCanvasDimensions = () => {
      const rect = canvas.getBoundingClientRect();
      // Cap backing-store size so low-end Android GPUs maintain 60 FPS without huge fill-rate stalls
      const targetW = Math.max(240, Math.min(540, Math.round(rect.width || 360)));
      const targetH = Math.max(420, Math.min(960, Math.round(rect.height || 640)));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      sizeRef.current = { w: targetW, h: targetH };
    };

    syncCanvasDimensions();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        syncCanvasDimensions();
        drawFrame();
      });
      resizeObserver.observe(canvas);
    }

    let rafId = 0;
    let tick = 0;

    function drawFrame() {
      const { w, h } = sizeRef.current;
      if (!ctx) return;

      if (mode === 'live') {
        ctx.fillStyle = '#10101B';
        ctx.fillRect(0, 0, w, h);

        for (let i = 0; i < 4; i++) {
          const radius = ((tick * 48 + i * 72) % 290) + 20;
          const alpha = Math.max(0, 1 - radius / 310) * 0.4;
          ctx.beginPath();
          ctx.arc(w / 2, h * 0.4, radius, 0, Math.PI * 2);
          ctx.strokeStyle =
            i % 2 === 0
              ? `rgba(160, 32, 240, ${alpha})`
              : `rgba(255, 42, 133, ${alpha})`;
          ctx.lineWidth = 3;
          ctx.stroke();
        }

        const glow = ctx.createRadialGradient(w / 2, h * 0.4, 15, w / 2, h * 0.4, 150);
        glow.addColorStop(0, 'rgba(160, 32, 240, 0.45)');
        glow.addColorStop(0.65, 'rgba(255, 42, 133, 0.2)');
        glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
      } else {
        const theme = VIBE_THEMES[themeIndex % VIBE_THEMES.length];
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#10101B');
        grad.addColorStop(0.5, themeIndex % 2 === 0 ? '#1C1C2B' : '#26132E');
        grad.addColorStop(1, '#10101B');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        const x1 = w * 0.5 + Math.cos(tick + seedOffset) * (w * 0.28);
        const y1 = h * 0.38 + Math.sin(tick * 1.2 + seedOffset) * (h * 0.14);
        const orb1 = ctx.createRadialGradient(x1, y1, 10, x1, y1, w * 0.55);
        orb1.addColorStop(0, `${theme.accent}55`);
        orb1.addColorStop(1, 'transparent');
        ctx.fillStyle = orb1;
        ctx.fillRect(0, 0, w, h);

        const x2 = w * 0.5 + Math.sin(tick * 0.9 + seedOffset) * (w * 0.3);
        const y2 = h * 0.62 + Math.cos(tick + seedOffset) * (h * 0.15);
        const orb2 = ctx.createRadialGradient(x2, y2, 10, x2, y2, w * 0.5);
        orb2.addColorStop(0, `${theme.secondary}45`);
        orb2.addColorStop(1, 'transparent');
        ctx.fillStyle = orb2;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(255,255,255,0.038)';
        ctx.lineWidth = 1;
        const step = 44;
        const offset = (tick * 24) % step;
        for (let y = offset; y < h; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      }
    }

    const shouldAnimate = active && !paused && !prefersReducedMotion;

    const loop = () => {
      if (!shouldAnimate) return;
      tick += mode === 'live' ? 0.025 : 0.018;
      drawFrame();
      rafId = requestAnimationFrame(loop);
    };

    drawFrame();
    if (shouldAnimate) {
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, [mode, themeIndex, seedOffset, paused, active]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none ${className}`}
    />
  );
});
