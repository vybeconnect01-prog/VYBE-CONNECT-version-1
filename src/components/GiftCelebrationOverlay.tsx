import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { X } from 'lucide-react';
import { GiftAnimationLevel, GiftAnimationType, GiftRarity } from '../types/vybe';
import { buildGift3DStage } from './Gift3DSceneBuilder';

export interface GiftCelebrationState {
  id?: string;
  emoji: string;
  title: string;
  sub: string;
  senderHandle?: string;
  recipientHandle: string;
  rarity: GiftRarity;
  animationType: GiftAnimationType;
  artworkUrl?: string;
  model3dUrl?: string;
  category: string;
  animationLevel?: GiftAnimationLevel;
  quantity?: number;
  durationMs?: number;
}

interface GiftCelebrationOverlayProps {
  celebration: GiftCelebrationState | null;
  queueCount?: number;
  onDismiss?: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function GiftCelebrationOverlay({
  celebration,
  queueCount = 0,
  onDismiss,
}: GiftCelebrationOverlayProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (!celebration || !mountRef.current || prefersReducedMotion) return;

    const container = mountRef.current;
    setWebglFailed(false);

    const isSoftwareGl = detectSoftwareWebGL();
    const durationMs = celebration.durationMs ?? 3000;

    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let frameId = 0;
    let cancelled = false;
    let contextLost = false;
    let disposeStage: (() => void) | null = null;
    let handleContextLost: ((e: Event) => void) | null = null;
    let handleContextRestored: (() => void) | null = null;

    try {
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;

      scene = new THREE.Scene();

      const camera = new THREE.PerspectiveCamera(44, width / Math.max(1, height), 0.1, 100);
      camera.position.set(0, 0.28, 5.2);
      camera.lookAt(0, 0.12, 0);

      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);

      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.background = 'transparent';
      renderer.domElement.style.pointerEvents = 'none';

      handleContextLost = (e: Event) => {
        e.preventDefault();
        contextLost = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
      };
      handleContextRestored = () => {
        contextLost = false;
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      if (!isSoftwareGl) {
        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        envRT = pmremGenerator.fromScene(roomEnv, 0.04);
        scene.environment = envRT.texture;
        roomEnv.dispose();
        pmremGenerator.dispose();
      } else {
        scene.add(new THREE.HemisphereLight(0xffffff, 0x222244, 1.35));
      }

      const stage = buildGift3DStage(
        scene,
        {
          title: celebration.title,
          emoji: celebration.emoji,
          category: celebration.category,
          rarity: celebration.rarity,
          animationType: celebration.animationType,
          animationLevel: celebration.animationLevel,
          model3dUrl: celebration.model3dUrl,
        },
        isSoftwareGl,
        isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy()
      );
      disposeStage = stage.dispose;

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      const handleResize = () => {
        if (!renderer || !mountRef.current) return;
        const w = mountRef.current.clientWidth || window.innerWidth;
        const h = mountRef.current.clientHeight || window.innerHeight;
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', handleResize);

      const clock = new THREE.Clock();
      const startTime = performance.now();

      const afterDraw = (cb: () => void) => {
        if (!renderer || cancelled) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (cancelled) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const tick = () => {
        if (cancelled || contextLost || !renderer || !scene) return;
        const elapsedSec = clock.getElapsedTime();
        const elapsedMs = performance.now() - startTime;
        const progress = Math.min(1, elapsedMs / durationMs);

        stage.update(elapsedSec, progress, camera);
        renderer.render(scene, camera);

        if (progress < 1) {
          if (isSoftwareGl) {
            afterDraw(tick);
          } else {
            frameId = requestAnimationFrame(tick);
          }
        }
      };

      tick();

      return () => {
        cancelled = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('resize', handleResize);
        if (renderer?.domElement) {
          if (handleContextLost) {
            renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
          }
          if (handleContextRestored) {
            renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
          }
        }
        disposeStage?.();
        envRT?.dispose();
        renderer?.dispose();
        if (container) container.innerHTML = '';
      };
    } catch {
      setWebglFailed(true);
      disposeStage?.();
      envRT?.dispose();
      renderer?.dispose();
      return () => {
        cancelled = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
      };
    }
  }, [
    celebration?.id,
    celebration?.title,
    celebration?.emoji,
    celebration?.category,
    celebration?.rarity,
    celebration?.animationType,
    celebration?.animationLevel,
    celebration?.model3dUrl,
    celebration?.durationMs,
    prefersReducedMotion,
  ]);

  if (!celebration) return null;

  const isCinemaTakeover =
    celebration.animationType === 'ultra_fullscreen' ||
    celebration.animationType === 'cinematic' ||
    celebration.animationLevel === 4 ||
    celebration.animationLevel === 5;

  return (
    <div
      aria-live="polite"
      data-collection={celebration.category}
      className="fixed inset-0 z-[95] pointer-events-none overflow-hidden flex items-center justify-center"
    >
      {/* Subtle Spotlight Vignette Scrim over Live Stream Video */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none transition-opacity duration-300 ${
          isCinemaTakeover
            ? 'bg-[radial-gradient(circle_at_center,rgba(0,0,0,0.18)_0%,rgba(0,0,0,0.68)_85%)]'
            : 'bg-[radial-gradient(circle_at_center,rgba(0,0,0,0.08)_0%,rgba(0,0,0,0.42)_88%)]'
        }`}
      />

      {/* Pure Frameless Transparent 3D WebGL Stage */}
      {!webglFailed && !prefersReducedMotion ? (
        <div ref={mountRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      ) : (
        <div className="relative z-10 text-8xl drop-shadow-[0_12px_36px_rgba(168,85,247,0.55)] select-none">
          {celebration.emoji}
        </div>
      )}

      {/* Clean Dismissible Broadcast Banner Beneath the 3D Gift */}
      <div className="absolute bottom-20 sm:bottom-14 left-1/2 -translate-x-1/2 w-[88vw] max-w-sm pointer-events-auto select-none z-20">
        <div className="relative mx-auto w-full rounded-2xl bg-black/82 backdrop-blur-md border border-white/15 px-4 py-3 pr-10 text-center shadow-2xl">
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close gift animation"
              title="Close gift animation"
              className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-zinc-200 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <div className="flex items-center justify-center gap-2 text-[11px] font-semibold text-amber-300">
            <span>{celebration.category}</span>
            {celebration.animationLevel ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{celebration.rarity} · L{celebration.animationLevel}</span>
              </>
            ) : null}
            {queueCount > 0 ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-vybeCyan">+{queueCount} queued</span>
              </>
            ) : null}
          </div>
          <div className="font-display font-extrabold text-lg sm:text-xl tracking-tight text-white mt-0.5">
            {celebration.title}
            {celebration.quantity && celebration.quantity > 1
              ? ` ×${celebration.quantity}`
              : ''}
          </div>
          <div className="text-xs font-bold text-vybeCyan mt-0.5">
            {celebration.senderHandle
              ? `${celebration.senderHandle} sent to ${celebration.recipientHandle}`
              : `Sent to ${celebration.recipientHandle}`}
          </div>
          <div className="text-[11px] font-medium text-zinc-200 mt-0.5">
            {celebration.sub}
          </div>
        </div>
      </div>
    </div>
  );
}
