import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GiftTier } from '../types/vybe';
import { buildGift3DStage } from './Gift3DSceneBuilder';
import { GiftArtwork } from './GiftArtwork';

interface Gift3DPreviewProps {
  gift: Pick<
    GiftTier,
    'id' | 'name' | 'emoji' | 'category' | 'rarity' | 'animationType' | 'animationLevel' | 'artworkUrl' | 'model3dUrl'
  >;
  height?: number;
}

function detectSoftwareOrUnavailableWebGL(): boolean {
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

export function Gift3DPreview({ gift, height = 140 }: Gift3DPreviewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const dragOffsetRef = useRef<{ yaw: number; pitch: number; dragging: boolean; lastX: number; lastY: number }>({
    yaw: 0,
    pitch: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });
  const [fallbackActive, setFallbackActive] = useState(false);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (prefersReducedMotion || !mountRef.current) {
      setFallbackActive(true);
      return;
    }

    if (detectSoftwareOrUnavailableWebGL()) {
      setFallbackActive(true);
      return;
    }

    const container = mountRef.current;
    setFallbackActive(false);

    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let frameId = 0;
    let cancelled = false;
    let disposeStage: (() => void) | null = null;

    try {
      const width = container.clientWidth || 180;
      const targetHeight = container.clientHeight || height;

      scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, width / Math.max(1, targetHeight), 0.1, 60);
      camera.position.set(0, 0.32, 4.75);
      camera.lookAt(0, 0.18, 0);

      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'default',
      });
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, targetHeight);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.touchAction = 'none';

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();
      pmremGenerator.dispose();

      const stage = buildGift3DStage(
        scene,
        {
          title: gift.name,
          emoji: gift.emoji,
          category: gift.category,
          rarity: gift.rarity,
          animationType: gift.animationType,
          animationLevel: gift.animationLevel,
          model3dUrl: gift.model3dUrl,
          staticShowcase: true,
        },
        false,
        renderer.capabilities.getMaxAnisotropy()
      );
      disposeStage = stage.dispose;

      const handleResize = () => {
        if (!renderer || !mountRef.current) return;
        const w = mountRef.current.clientWidth || 180;
        const h = mountRef.current.clientHeight || height;
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', handleResize);

      const clock = new THREE.Clock();
      const renderLoop = () => {
        if (cancelled || !renderer || !scene) return;
        const elapsedSec = clock.getElapsedTime();
        stage.update(elapsedSec, 0.45, camera);
        stage.heroGroup.rotation.y += dragOffsetRef.current.yaw;
        stage.heroGroup.rotation.x += dragOffsetRef.current.pitch;
        renderer.render(scene, camera);
        frameId = requestAnimationFrame(renderLoop);
      };
      renderLoop();

      return () => {
        cancelled = true;
        cancelAnimationFrame(frameId);
        window.removeEventListener('resize', handleResize);
        disposeStage?.();
        envRT?.dispose();
        renderer?.dispose();
        if (container) container.innerHTML = '';
      };
    } catch {
      setFallbackActive(true);
      disposeStage?.();
      envRT?.dispose();
      renderer?.dispose();
      return () => {
        cancelled = true;
        cancelAnimationFrame(frameId);
      };
    }
  }, [
    gift.id,
    gift.name,
    gift.emoji,
    gift.category,
    gift.rarity,
    gift.animationType,
    gift.animationLevel,
    gift.model3dUrl,
    height,
    prefersReducedMotion,
  ]);

  if (fallbackActive) {
    return (
      <div
        style={{ height }}
        className="relative flex flex-col items-center justify-center rounded-2xl bg-[#111322] border border-white/10 px-4 select-none overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(168,85,247,0.22),rgba(0,245,212,0.08)_50%,transparent_75%)] pointer-events-none"
        />
        <div className="relative z-10 animate-pulse">
          <GiftArtwork gift={gift} size="lg" showTierBadge />
        </div>
        <span className="relative z-10 mt-1.5 text-[10px] font-semibold text-zinc-400">
          3D Preview Ready · {gift.animationLevel || 'L1'}
        </span>
      </div>
    );
  }

  return (
    <div
      style={{ height }}
      className="relative rounded-2xl bg-[#0E101D] border border-white/10 overflow-hidden cursor-grab active:cursor-grabbing select-none"
      title="Drag to rotate 3D gift preview"
      onPointerDown={(e) => {
        dragOffsetRef.current.dragging = true;
        dragOffsetRef.current.lastX = e.clientX;
        dragOffsetRef.current.lastY = e.clientY;
      }}
      onPointerMove={(e) => {
        if (!dragOffsetRef.current.dragging) return;
        const dx = e.clientX - dragOffsetRef.current.lastX;
        const dy = e.clientY - dragOffsetRef.current.lastY;
        dragOffsetRef.current.lastX = e.clientX;
        dragOffsetRef.current.lastY = e.clientY;
        dragOffsetRef.current.yaw += dx * 0.014;
        dragOffsetRef.current.pitch = Math.max(
          -0.45,
          Math.min(0.45, dragOffsetRef.current.pitch + dy * 0.009)
        );
      }}
      onPointerUp={() => {
        dragOffsetRef.current.dragging = false;
      }}
      onPointerLeave={() => {
        dragOffsetRef.current.dragging = false;
      }}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(168,85,247,0.18),rgba(236,72,153,0.08)_52%,transparent_75%)] pointer-events-none"
      />
      <div ref={mountRef} className="w-full h-full relative z-10" />
      <span className="absolute bottom-1.5 right-2 z-20 text-[9px] font-mono font-bold text-vybeCyan/85 pointer-events-none">
        3D · Drag
      </span>
    </div>
  );
}
