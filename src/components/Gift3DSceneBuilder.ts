import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GiftAnimationLevel, GiftAnimationType, GiftRarity } from '../types/vybe';
import { normalizeGiftRarity, resolveGiftCollectionKey } from '../data/giftCatalogue';

export interface BuiltGiftStage {
  heroGroup: THREE.Group;
  particles: THREE.InstancedMesh;
  shockwaveRing: THREE.Mesh;
  accentLight1: THREE.PointLight;
  accentLight2: THREE.PointLight;
  update: (
    elapsedSec: number,
    progress: number,
    camera?: THREE.PerspectiveCamera
  ) => void;
  dispose: () => void;
}

export interface GiftBuildSpec {
  title: string;
  emoji: string;
  category: string;
  rarity: GiftRarity;
  animationType: GiftAnimationType;
  animationLevel?: GiftAnimationLevel;
  model3dUrl?: string;
  staticShowcase?: boolean;
}

type Scene3DArchetype =
  | 'love_heart'
  | 'celebration_party'
  | 'luxury_diamond'
  | 'music_stage'
  | 'achievement_trophy'
  | 'royal_crown'
  | 'feline_canine'
  | 'winged_bird'
  | 'royal_beast'
  | 'ocean_leviathan'
  | 'cosmic_legend'
  | 'botanical_woodland';

// Pre-allocated scratch math objects (zero per-frame GC allocation)
const _dummyMatrix = new THREE.Matrix4();
const _dummyQuat = new THREE.Quaternion();
const _dummyEuler = new THREE.Euler();
const _dummyPos = new THREE.Vector3();
const _dummyScale = new THREE.Vector3();

function detectArchetype(spec: GiftBuildSpec): Scene3DArchetype {
  const collectionKey = resolveGiftCollectionKey(spec.category);
  const titleLower = spec.title.toLowerCase();
  if (collectionKey === 'love') return 'love_heart';
  if (collectionKey === 'celebration') return 'celebration_party';
  if (collectionKey === 'luxury') return 'luxury_diamond';
  if (collectionKey === 'music') return 'music_stage';
  if (collectionKey === 'achievement') {
    if (titleLower.includes('crown') || titleLower.includes('regalia')) return 'royal_crown';
    return 'achievement_trophy';
  }

  const key = `${spec.title} ${spec.category}`.toLowerCase();
  const normalizedTier = normalizeGiftRarity(spec.rarity);

  if (
    spec.animationType === 'ultra_fullscreen' ||
    normalizedTier === 'Legendary' ||
    spec.animationLevel === 5 ||
    key.includes('dragon') ||
    key.includes('unicorn') ||
    key.includes('hydra') ||
    key.includes('kraken') ||
    key.includes('leviathan') ||
    key.includes('legendary') ||
    key.includes('universe') ||
    key.includes('celestial') ||
    key.includes('spirit') ||
    key.includes('cosmic')
  ) {
    return 'cosmic_legend';
  }

  if (
    key.includes('lion') ||
    key.includes('crown') ||
    key.includes('royal') ||
    key.includes('elephant') ||
    key.includes('gorilla') ||
    key.includes('rhino') ||
    key.includes('hippo') ||
    key.includes('buffalo') ||
    key.includes('bear') ||
    key.includes('moose') ||
    key.includes('giraffe')
  ) {
    return 'royal_beast';
  }

  if (
    key.includes('eagle') ||
    key.includes('falcon') ||
    key.includes('owl') ||
    key.includes('parrot') ||
    key.includes('peacock') ||
    key.includes('swan') ||
    key.includes('duck') ||
    key.includes('chicken') ||
    key.includes('pigeon') ||
    key.includes('goose') ||
    key.includes('turkey') ||
    key.includes('phoenix') ||
    key.includes('griffin') ||
    key.includes('pegasus') ||
    key.includes('butterfly') ||
    key.includes('dragonfly') ||
    key.includes('bee') ||
    key.includes('bird')
  ) {
    return 'winged_bird';
  }

  if (
    key.includes('ocean') ||
    key.includes('sea') ||
    key.includes('whale') ||
    key.includes('shark') ||
    key.includes('dolphin') ||
    key.includes('orca') ||
    key.includes('octopus') ||
    key.includes('turtle') ||
    key.includes('manta') ||
    key.includes('narwhal') ||
    key.includes('seal') ||
    key.includes('penguin')
  ) {
    return 'ocean_leviathan';
  }

  if (
    key.includes('cat') ||
    key.includes('dog') ||
    key.includes('rabbit') ||
    key.includes('mouse') ||
    key.includes('guinea') ||
    key.includes('hamster') ||
    key.includes('fox') ||
    key.includes('wolf') ||
    key.includes('lynx') ||
    key.includes('leopard') ||
    key.includes('cheetah') ||
    key.includes('tiger') ||
    key.includes('jaguar') ||
    key.includes('panther') ||
    key.includes('panda') ||
    key.includes('koala') ||
    key.includes('ferret')
  ) {
    return 'feline_canine';
  }

  return 'botanical_woodland';
}

function parseAnimationNumericLevel(
  level?: GiftAnimationLevel,
  animationType?: GiftAnimationType
): number {
  if (typeof level === 'number' && level >= 1 && level <= 5) return level;
  if (animationType === 'ultra_fullscreen') return 5;
  if (animationType === 'cinematic') return 4;
  if (animationType === 'vip_effects') return 3;
  if (animationType === 'animated_sound') return 2;
  return 1;
}

function getPaletteForRarity(rarity: GiftRarity, category: string) {
  const collectionKey = resolveGiftCollectionKey(category);
  const tier = normalizeGiftRarity(rarity);
  if (tier === 'Legendary') {
    return { primary: 0xffd166, secondary: 0xff2a85, accent: 0x00f5d4, glow: 0xfbbf24 };
  }
  switch (collectionKey) {
    case 'love':
      return { primary: 0xec4899, secondary: 0xa855f7, accent: 0xfb7185, glow: 0xf472b6 };
    case 'celebration':
      return { primary: 0xf59e0b, secondary: 0xec4899, accent: 0x00f5d4, glow: 0xfde047 };
    case 'luxury':
      return { primary: 0x38bdf8, secondary: 0xfbbf24, accent: 0xe879f9, glow: 0x7dd3fc };
    case 'music':
      return { primary: 0xa855f7, secondary: 0x00f5d4, accent: 0xec4899, glow: 0xc084fc };
    case 'achievement':
      return { primary: 0xfbbf24, secondary: 0x9333ea, accent: 0xfef08a, glow: 0xfde047 };
    default:
      break;
  }

  switch (tier) {
    case 'Royal':
      return { primary: 0xfbbf24, secondary: 0x9333ea, accent: 0xf43f5e, glow: 0xf59e0b };
    case 'Elite':
      return { primary: 0xff2a85, secondary: 0x00f5d4, accent: 0xc084fc, glow: 0xff2a85 };
    case 'Premium':
      return { primary: 0xa855f7, secondary: 0x00f5d4, accent: 0xf472b6, glow: 0xc084fc };
    case 'Gold':
      return { primary: 0xf59e0b, secondary: 0xfde047, accent: 0x38bdf8, glow: 0xfbbf24 };
    case 'Silver':
      return { primary: 0x94a3b8, secondary: 0x38bdf8, accent: 0xe2e8f0, glow: 0x38bdf8 };
    default:
      return { primary: 0x00f5d4, secondary: 0xa855f7, accent: 0xfbbf24, glow: 0x00f5d4 };
  }
}

function createMedallionFaceTexture(
  emoji: string,
  primaryHex: number,
  secondaryHex: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const pStr = `#${primaryHex.toString(16).padStart(6, '0')}`;
    const sStr = `#${secondaryHex.toString(16).padStart(6, '0')}`;

    const bgGrad = ctx.createRadialGradient(256, 230, 24, 256, 256, 250);
    bgGrad.addColorStop(0, `${pStr}66`);
    bgGrad.addColorStop(0.5, '#131624');
    bgGrad.addColorStop(0.88, '#090b12');
    bgGrad.addColorStop(1, `${sStr}88`);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle concentric holographic ring highlights
    ctx.strokeStyle = `${sStr}99`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(256, 256, 218, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `${pStr}66`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(256, 256, 186, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp central 3D-lit Gift Artwork
    ctx.font = '250px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = pStr;
    ctx.shadowBlur = 32;
    ctx.fillText(emoji, 256, 266);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function buildGift3DStage(
  scene: THREE.Scene,
  spec: GiftBuildSpec,
  isSoftwareGl: boolean,
  maxAnisotropy = 4
): BuiltGiftStage {
  const archetype = detectArchetype(spec);
  const palette = getPaletteForRarity(spec.rarity, spec.category);
  const level = parseAnimationNumericLevel(spec.animationLevel, spec.animationType);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  let disposed = false;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Three-Point Cinematic Studio Lighting Rig + Twin Orbiting Rim Lights
  const hemi = new THREE.HemisphereLight(0x99f6ff, 0x1e0b36, 1.4);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.4);
  keyLight.position.set(4.5, 6.5, 5.5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(palette.secondary, 1.65);
  rimLight.position.set(-5, 3, -4);
  scene.add(rimLight);

  const accentLight1 = new THREE.PointLight(palette.primary, 4.6, 18, 1.5);
  accentLight1.position.set(2.8, 1.5, 3.0);
  scene.add(accentLight1);

  const accentLight2 = new THREE.PointLight(palette.secondary, 4.0, 18, 1.5);
  accentLight2.position.set(-2.8, -1.0, 2.6);
  scene.add(accentLight2);

  // Shared PBR Materials
  const goldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffd15c,
      metalness: 0.94,
      roughness: 0.16,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    })
  );
  const chromeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6f8ff,
      metalness: 0.96,
      roughness: 0.12,
      clearcoat: 1.0,
    })
  );
  const primaryMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: palette.primary,
      metalness: 0.55,
      roughness: 0.22,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      emissive: palette.primary,
      emissiveIntensity: 0.24,
    })
  );
  const secondaryMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: palette.secondary,
      metalness: 0.68,
      roughness: 0.18,
      clearcoat: 0.9,
      emissive: palette.secondary,
      emissiveIntensity: 0.26,
    })
  );
  const crystalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.14,
      roughness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.7,
      transparent: true,
      opacity: isSoftwareGl ? 0.65 : 0.95,
      ior: 2.1,
      thickness: 1.2,
      clearcoat: 1.0,
      emissive: palette.accent,
      emissiveIntensity: 0.18,
    })
  );

  // Root group for the hero 3D video sculpture
  const heroGroup = new THREE.Group();
  scene.add(heroGroup);

  const subAnimators: Array<(t: number, p: number) => void> = [];

  // 1. Central Beveled 3D Animal Medallion Core (Present in ALL Animal Kingdom gifts)
  const medallionGroup = new THREE.Group();
  medallionGroup.position.set(0, 0.22, 0);

  const faceTex = createMedallionFaceTexture(
    spec.emoji,
    palette.primary,
    palette.secondary,
    maxAnisotropy
  );
  textures.push(faceTex);

  const faceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: faceTex,
      roughness: 0.22,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      emissive: palette.glow,
      emissiveIntensity: 0.18,
    })
  );

  const coinBodyGeo = trackGeo(new THREE.CylinderGeometry(0.92, 0.92, 0.16, 48));
  coinBodyGeo.rotateX(Math.PI / 2);
  const coinBody = new THREE.Mesh(coinBodyGeo, goldMat);

  const frontFaceGeo = trackGeo(new THREE.CircleGeometry(0.86, 48));
  const frontFace = new THREE.Mesh(frontFaceGeo, faceMat);
  frontFace.position.z = 0.085;
  const backFace = new THREE.Mesh(frontFaceGeo, faceMat);
  backFace.position.z = -0.085;
  backFace.rotation.y = Math.PI;

  const bezelRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.93, 0.075, 16, 64)),
    goldMat
  );
  const innerHoloRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.06, 0.025, 10, 64)),
    secondaryMat
  );

  medallionGroup.add(coinBody, frontFace, backFace, bezelRing, innerHoloRing);
  heroGroup.add(medallionGroup);

  // 2. Lathe Sculpted Golden Pedestal Beneath Hero
  const plinthPoints = [
    new THREE.Vector2(0.01, -1.08),
    new THREE.Vector2(0.95, -1.08),
    new THREE.Vector2(0.84, -0.92),
    new THREE.Vector2(0.56, -0.84),
    new THREE.Vector2(0.42, -0.66),
    new THREE.Vector2(0.01, -0.66),
  ];
  const plinth = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(plinthPoints, 32)), goldMat);
  const plinthGlowRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.96, 0.032, 12, 64)),
    secondaryMat
  );
  plinthGlowRing.rotation.x = Math.PI / 2;
  plinthGlowRing.position.y = -0.96;
  heroGroup.add(plinth, plinthGlowRing);

  // 3. Volumetric Entrance Light Beam Cone (subtle radiant spotlight)
  const beamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: palette.glow,
      transparent: true,
      opacity: level >= 4 ? 0.24 : 0.16,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const beamCone = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.45, 0.72, 4.6, 32, 1, true)),
    beamMat
  );
  beamCone.position.y = 0.55;
  heroGroup.add(beamCone);

  // 4. Archetype-Specific Multi-Part 3D Collection Sculptures
  const proceduralGroup = new THREE.Group();
  heroGroup.add(proceduralGroup);

  if (archetype === 'royal_crown') {
    // Imperial Velvet Dome + 8-Spire Gold Crown + Floating Royal Gem Crest
    const velvetCore = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.44, 24, 18)),
      trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x6b21a8,
          roughness: 0.45,
          metalness: 0.15,
          sheen: 0.9,
          sheenColor: new THREE.Color(0xd8b4fe),
        })
      )
    );
    velvetCore.position.set(0, 1.02, 0);

    const crownBand = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.58, 0.48, 0.24, 32)),
      goldMat
    );
    crownBand.position.set(0, 0.96, 0);

    const crownGroup = new THREE.Group();
    crownGroup.add(velvetCore, crownBand);
    const spireGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.44, 6));
    const gemGeo = trackGeo(new THREE.OctahedronGeometry(0.08, 0));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spire = new THREE.Mesh(spireGeo, goldMat);
      spire.position.set(Math.cos(a) * 0.52, 1.24, Math.sin(a) * 0.52);
      const gem = new THREE.Mesh(gemGeo, i % 2 === 0 ? crystalMat : primaryMat);
      gem.position.set(Math.cos(a) * 0.54, 1.48, Math.sin(a) * 0.54);
      crownGroup.add(spire, gem);
    }

    const royalOrb = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.18, 0)), crystalMat);
    royalOrb.position.set(0, 1.56, 0);
    const royalHalo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.42, 0.036, 12, 64)), goldMat);
    royalHalo.position.y = 0.22;
    proceduralGroup.add(crownGroup, royalOrb, royalHalo);
    subAnimators.push((t) => {
      crownGroup.rotation.y = -t * 1.4;
      royalOrb.rotation.y = t * 3.0;
      royalHalo.rotation.z = t * 1.9;
      royalHalo.rotation.x = Math.PI / 3 + Math.sin(t * 1.5) * 0.25;
    });
  } else if (archetype === 'love_heart') {
    // Sculpted 3D Crystal Heart Crest + Twin Rose-Gold Orbital Ribbons
    const heartShape = new THREE.Shape();
    heartShape.moveTo(0, -0.38);
    heartShape.bezierCurveTo(0.06, -0.34, 0.56, 0.04, 0.56, 0.34);
    heartShape.bezierCurveTo(0.56, 0.58, 0.24, 0.68, 0, 0.44);
    heartShape.bezierCurveTo(-0.24, 0.68, -0.56, 0.58, -0.56, 0.34);
    heartShape.bezierCurveTo(-0.56, 0.04, -0.06, -0.34, 0, -0.38);
    const heartGeo = trackGeo(
      new THREE.ExtrudeGeometry(heartShape, {
        depth: 0.16,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.04,
        bevelSegments: 3,
      })
    );
    heartGeo.center();
    const topHeart = new THREE.Mesh(heartGeo, primaryMat);
    topHeart.position.set(0, 1.28, 0);
    topHeart.scale.setScalar(0.75);

    const ribbon1 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.34, 0.035, 14, 72)), primaryMat);
    const ribbon2 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.52, 0.025, 12, 72)), crystalMat);
    ribbon1.position.y = 0.22;
    ribbon2.position.y = 0.22;
    ribbon1.rotation.x = Math.PI / 3;
    ribbon2.rotation.y = -Math.PI / 3;

    const sparkGeo = trackGeo(new THREE.OctahedronGeometry(0.11, 0));
    const sparks: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(sparkGeo, i % 2 === 0 ? primaryMat : crystalMat);
      proceduralGroup.add(sp);
      sparks.push(sp);
    }

    proceduralGroup.add(topHeart, ribbon1, ribbon2);
    subAnimators.push((t) => {
      const pulse = 0.72 + Math.sin(t * 5.2) * 0.08;
      topHeart.scale.setScalar(pulse);
      topHeart.rotation.y = t * 2.1;
      ribbon1.rotation.z = t * 1.8;
      ribbon2.rotation.x = -t * 1.5;
      sparks.forEach((sp, idx) => {
        const a = t * 2.2 + (idx / 6) * Math.PI * 2;
        sp.position.set(Math.cos(a) * 1.38, 0.22 + Math.sin(t * 3 + idx) * 0.45, Math.sin(a) * 1.38);
        sp.rotation.y = t * 3.5;
      });
    });
  } else if (archetype === 'luxury_diamond') {
    // Faceted Diamond Crown + Champagne Gold Frame + Twin Orbit Prisms
    const diamondTop = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.42, 0)),
      crystalMat
    );
    diamondTop.position.set(0, 1.34, 0);
    diamondTop.scale.set(1.0, 1.35, 1.0);

    const cageRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.38, 0.042, 12, 64)), goldMat);
    const cyanRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.58, 0.024, 12, 64)), primaryMat);
    cageRing.position.y = 0.22;
    cyanRing.position.y = 0.22;
    cageRing.rotation.set(Math.PI / 4, 0.35, 0);
    cyanRing.rotation.set(-Math.PI / 4, -0.35, 0);

    const gemGeo = trackGeo(new THREE.OctahedronGeometry(0.14, 0));
    const gems: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Mesh(gemGeo, i % 2 === 0 ? crystalMat : goldMat);
      proceduralGroup.add(g);
      gems.push(g);
    }

    proceduralGroup.add(diamondTop, cageRing, cyanRing);
    subAnimators.push((t) => {
      diamondTop.rotation.y = t * 2.6;
      cageRing.rotation.z = t * 2.0;
      cyanRing.rotation.z = -t * 1.7;
      gems.forEach((g, idx) => {
        const a = t * 2.3 + (idx * Math.PI) / 2;
        g.position.set(Math.cos(a) * 1.5, 0.22 + Math.sin(a * 2) * 0.38, Math.sin(a) * 1.5);
        g.rotation.x = t * 3.2;
      });
    });
  } else if (archetype === 'celebration_party') {
    // Festive Champagne Chalice + Confetti Orbit Stars + Twin Fireworks Halo
    const astro1 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.42, 0.045, 14, 72)), primaryMat);
    const astro2 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.66, 0.032, 12, 72)), secondaryMat);
    const astro3 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.9, 0.022, 10, 72)), crystalMat);
    astro1.position.y = 0.22;
    astro2.position.y = 0.22;
    astro3.position.y = 0.22;
    astro1.rotation.set(Math.PI / 3, 0.3, 0);
    astro2.rotation.set(-Math.PI / 3, -0.4, 0);
    astro3.rotation.set(Math.PI / 5, 0.5, 0);

    const fireworkCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.28, 0)), goldMat);
    fireworkCore.position.set(0, 1.32, 0);
    const burstRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.46, 0.03, 10, 48)), secondaryMat);
    burstRing.position.set(0, 1.32, 0);
    burstRing.rotation.set(Math.PI / 2.6, 0.35, 0);

    const starGeo = trackGeo(new THREE.OctahedronGeometry(0.12, 0));
    const stars: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(starGeo, i % 2 === 0 ? crystalMat : secondaryMat);
      proceduralGroup.add(m);
      stars.push(m);
    }

    proceduralGroup.add(astro1, astro2, astro3, fireworkCore, burstRing);
    subAnimators.push((t) => {
      astro1.rotation.z = t * 2.4;
      astro2.rotation.z = -t * 2.6;
      astro3.rotation.y = t * 1.9;
      fireworkCore.rotation.y = t * 2.8;
      burstRing.rotation.z = t * 2.2;
      stars.forEach((m, idx) => {
        const a = t * 2.9 + (idx / 6) * Math.PI * 2;
        m.position.set(Math.cos(a) * 1.65, 0.22 + Math.sin(a * 2 + idx) * 0.52, Math.sin(a) * 1.65);
        m.rotation.x = t * 4;
      });
    });
  } else if (archetype === 'achievement_trophy') {
    // Sculpted Gold Championship Chalice + Dual Trophy Handles + Crest Star
    const cupGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.01, 0),
          new THREE.Vector2(0.16, 0.02),
          new THREE.Vector2(0.09, 0.16),
          new THREE.Vector2(0.32, 0.36),
          new THREE.Vector2(0.38, 0.62),
          new THREE.Vector2(0.3, 0.62),
          new THREE.Vector2(0.01, 0.36),
        ],
        28
      )
    );
    const cup = new THREE.Mesh(cupGeo, goldMat);
    cup.position.set(0, 0.92, 0);

    const laurelRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.36, 0.04, 12, 64)), goldMat);
    laurelRing.position.y = 0.22;
    const starCrest = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.18, 0)), secondaryMat);
    starCrest.position.set(0, 1.72, 0);

    proceduralGroup.add(cup, laurelRing, starCrest);
    subAnimators.push((t) => {
      cup.rotation.y = t * 1.5;
      laurelRing.rotation.z = t * 1.8;
      laurelRing.rotation.x = Math.PI / 3.2;
      starCrest.rotation.y = -t * 3.0;
      starCrest.position.y = 1.72 + Math.sin(t * 4.0) * 0.06;
    });
  } else if (archetype === 'music_stage') {
    // Neon Equalizer Columns + Stage Spot Ring + Holo Prism Core
    const eqBars: THREE.Mesh[] = [];
    const barGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.62, 0.14));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bar = new THREE.Mesh(barGeo, i % 2 === 0 ? primaryMat : secondaryMat);
      bar.position.set(Math.cos(a) * 1.24, 0.05, Math.sin(a) * 1.24);
      proceduralGroup.add(bar);
      eqBars.push(bar);
    }
    const stageHalo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.42, 0.036, 12, 64)), secondaryMat);
    stageHalo.position.y = 0.22;
    stageHalo.rotation.x = Math.PI / 2.4;
    const crestPrism = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.24, 0)), chromeMat);
    crestPrism.position.set(0, 1.32, 0);

    proceduralGroup.add(stageHalo, crestPrism);
    subAnimators.push((t) => {
      eqBars.forEach((b, idx) => {
        const s = 0.55 + Math.abs(Math.sin(t * 5.4 + idx * 0.9)) * 1.15;
        b.scale.y = s;
      });
      stageHalo.rotation.z = t * 2.4;
      crestPrism.rotation.y = t * 3.2;
      crestPrism.rotation.x = Math.sin(t * 2.5) * 0.3;
    });
  } else if (archetype === 'feline_canine') {
    const isRabbit = spec.title.toLowerCase().includes('rabbit');
    const earGeo = isRabbit
      ? trackGeo(new THREE.CapsuleGeometry(0.14, 0.56, 6, 12))
      : trackGeo(new THREE.ConeGeometry(0.24, 0.52, 4));
    const earInnerGeo = isRabbit
      ? trackGeo(new THREE.CapsuleGeometry(0.08, 0.4, 4, 10))
      : trackGeo(new THREE.ConeGeometry(0.14, 0.34, 4));

    const earL = new THREE.Mesh(earGeo, goldMat);
    earL.position.set(-0.56, isRabbit ? 1.28 : 1.08, 0);
    earL.rotation.z = isRabbit ? 0.18 : 0.36;
    const earLInner = new THREE.Mesh(earInnerGeo, secondaryMat);
    earLInner.position.set(-0.55, isRabbit ? 1.26 : 1.06, 0.06);
    earLInner.rotation.z = isRabbit ? 0.18 : 0.36;

    const earR = new THREE.Mesh(earGeo, goldMat);
    earR.position.set(0.56, isRabbit ? 1.28 : 1.08, 0);
    earR.rotation.z = isRabbit ? -0.18 : -0.36;
    const earRInner = new THREE.Mesh(earInnerGeo, secondaryMat);
    earRInner.position.set(0.55, isRabbit ? 1.26 : 1.06, 0.06);
    earRInner.rotation.z = isRabbit ? -0.18 : -0.36;

    const starGeo = trackGeo(new THREE.OctahedronGeometry(0.16, 0));
    const stars: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(starGeo, i % 2 === 0 ? crystalMat : primaryMat);
      heroGroup.add(s);
      stars.push(s);
    }

    heroGroup.add(earL, earLInner, earR, earRInner);
    subAnimators.push((t) => {
      const wiggle = Math.sin(t * 6.5) * 0.08;
      earL.rotation.z = (isRabbit ? 0.18 : 0.36) + wiggle;
      earR.rotation.z = -(isRabbit ? 0.18 : 0.36) - wiggle;
      stars.forEach((s, idx) => {
        const a = t * 2.4 + (idx * Math.PI) / 2;
        s.position.set(Math.cos(a) * 1.45, 0.22 + Math.sin(a * 2) * 0.42, Math.sin(a) * 1.45);
        s.rotation.y = t * 3.5;
      });
    });
  } else if (archetype === 'winged_bird') {
    // Articulated Multi-Feather 3D Flapping Wings
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.15);
    wingShape.quadraticCurveTo(0.85, 0.92, 1.58, 0.72);
    wingShape.lineTo(1.22, 0.25);
    wingShape.lineTo(1.42, 0.02);
    wingShape.lineTo(0.98, -0.22);
    wingShape.lineTo(1.12, -0.42);
    wingShape.quadraticCurveTo(0.45, -0.45, 0, -0.18);
    wingShape.closePath();

    const wingGeo = trackGeo(
      new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 2,
      })
    );

    const wingPivotR = new THREE.Group();
    wingPivotR.position.set(0.88, 0.25, -0.05);
    const wingMeshR = new THREE.Mesh(wingGeo, primaryMat);
    const wingTipR = new THREE.Mesh(wingGeo, goldMat);
    wingTipR.scale.set(0.72, 0.72, 0.72);
    wingTipR.position.set(0.18, -0.18, 0.04);
    wingPivotR.add(wingMeshR, wingTipR);

    const wingPivotL = new THREE.Group();
    wingPivotL.position.set(-0.88, 0.25, -0.05);
    wingPivotL.scale.x = -1;
    const wingMeshL = new THREE.Mesh(wingGeo, primaryMat);
    const wingTipL = new THREE.Mesh(wingGeo, goldMat);
    wingTipL.scale.set(0.72, 0.72, 0.72);
    wingTipL.position.set(0.18, -0.18, 0.04);
    wingPivotL.add(wingMeshL, wingTipL);

    const crestCrown = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.24, 0)),
      crystalMat
    );
    crestCrown.position.set(0, 1.32, 0);

    heroGroup.add(wingPivotR, wingPivotL, crestCrown);
    subAnimators.push((t) => {
      const flap = Math.sin(t * 7.2) * 0.48;
      wingPivotR.rotation.y = -0.18 + flap;
      wingPivotR.rotation.z = flap * 0.35;
      wingPivotL.rotation.y = 0.18 - flap;
      wingPivotL.rotation.z = -flap * 0.35;
      crestCrown.rotation.y = t * 3.2;
      crestCrown.position.y = 1.32 + Math.sin(t * 4) * 0.06;
    });
  } else if (archetype === 'royal_beast') {
    // Sculpted 8-Spire 24k Crown + Gemmed Sunburst Ring
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 1.06, 0);
    const crownBand = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.62, 0.54, 0.24, 24)),
      goldMat
    );
    crownGroup.add(crownBand);

    const spireGeo = trackGeo(new THREE.ConeGeometry(0.12, 0.48, 6));
    const gemGeo = trackGeo(new THREE.OctahedronGeometry(0.085, 0));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spire = new THREE.Mesh(spireGeo, goldMat);
      spire.position.set(Math.cos(a) * 0.56, 0.28, Math.sin(a) * 0.56);
      crownGroup.add(spire);
      const gem = new THREE.Mesh(gemGeo, i % 2 === 0 ? primaryMat : crystalMat);
      gem.position.set(Math.cos(a) * 0.58, 0.54, Math.sin(a) * 0.58);
      crownGroup.add(gem);
    }

    const sunRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.38, 0.032, 12, 64)),
      goldMat
    );
    sunRing.position.y = 0.22;
    heroGroup.add(crownGroup, sunRing);
    subAnimators.push((t) => {
      crownGroup.rotation.y = -t * 1.6;
      sunRing.rotation.z = t * 2.1;
      sunRing.rotation.x = Math.sin(t * 1.8) * 0.35;
    });
  } else if (archetype === 'ocean_leviathan') {
    // Swirling Dual Water/Orbital Rings + Sculpted Crystal Fins + Rising Bubbles
    const waveRing1 = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.36, 0.045, 14, 72)),
      secondaryMat
    );
    const waveRing2 = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.56, 0.03, 12, 72)),
      crystalMat
    );
    waveRing1.position.y = 0.22;
    waveRing2.position.y = 0.22;
    waveRing1.rotation.x = Math.PI / 3;
    waveRing2.rotation.y = Math.PI / 3;

    const finGeo = trackGeo(new THREE.ConeGeometry(0.28, 0.72, 6));
    finGeo.scale(0.35, 1, 1);
    const dorsalFin = new THREE.Mesh(finGeo, crystalMat);
    dorsalFin.position.set(0, 1.32, 0);
    dorsalFin.rotation.x = -0.25;

    const bubbleGeo = trackGeo(new THREE.SphereGeometry(0.11, 14, 12));
    const bubbles: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(bubbleGeo, crystalMat);
      heroGroup.add(b);
      bubbles.push(b);
    }

    heroGroup.add(waveRing1, waveRing2, dorsalFin);
    subAnimators.push((t) => {
      waveRing1.rotation.z = t * 2.2;
      waveRing2.rotation.x = -t * 1.9;
      bubbles.forEach((b, idx) => {
        const a = t * 2.0 + idx * 1.05;
        b.position.set(
          Math.cos(a) * 1.35,
          -0.6 + ((t * 0.9 + idx * 0.28) % 2.1),
          Math.sin(a) * 1.35
        );
      });
    });
  } else if (archetype === 'cosmic_legend') {
    // Full-Stage Dual Counter-Rotating Astrolabe Rings + Twin Dragon Horns + 4 Moons
    const astro1 = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.42, 0.05, 14, 72)),
      goldMat
    );
    const astro2 = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.68, 0.036, 12, 72)),
      secondaryMat
    );
    const astro3 = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.92, 0.025, 10, 72)),
      crystalMat
    );
    astro1.position.y = 0.22;
    astro2.position.y = 0.22;
    astro3.position.y = 0.22;
    astro1.rotation.set(Math.PI / 3, 0.3, 0);
    astro2.rotation.set(-Math.PI / 3, -0.4, 0);
    astro3.rotation.set(Math.PI / 5, 0.5, 0);

    const hornGeo = trackGeo(new THREE.ConeGeometry(0.16, 0.78, 8));
    const hornL = new THREE.Mesh(hornGeo, goldMat);
    hornL.position.set(-0.62, 1.24, 0);
    hornL.rotation.z = 0.42;
    const hornR = new THREE.Mesh(hornGeo, goldMat);
    hornR.position.set(0.62, 1.24, 0);
    hornR.rotation.z = -0.42;

    const moonGeo = trackGeo(new THREE.OctahedronGeometry(0.17, 0));
    const moons: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(moonGeo, i % 2 === 0 ? crystalMat : goldMat);
      heroGroup.add(m);
      moons.push(m);
    }

    heroGroup.add(astro1, astro2, astro3, hornL, hornR);
    subAnimators.push((t) => {
      astro1.rotation.z = t * 2.2;
      astro1.rotation.x = Math.PI / 3 + Math.sin(t * 1.4) * 0.25;
      astro2.rotation.z = -t * 2.5;
      astro3.rotation.y = t * 1.7;
      moons.forEach((m, idx) => {
        const a = t * 2.8 + (idx * Math.PI) / 2;
        m.position.set(
          Math.cos(a) * 1.75,
          0.22 + Math.sin(a * 2) * 0.55,
          Math.sin(a) * 1.75
        );
        m.rotation.y = t * 4;
      });
    });
  } else {
    // Botanical Woodland Lotus Pedestal (8 Articulated Opening Petals + Twin Orbit Rings)
    const petalGeo = trackGeo(new THREE.SphereGeometry(0.28, 12, 10));
    petalGeo.scale(0.65, 1.4, 0.22);
    petalGeo.translate(0, 0.34, 0);
    const petals: THREE.Group[] = [];
    for (let i = 0; i < 8; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(0, -0.7, 0);
      pivot.rotation.y = (i / 8) * Math.PI * 2;
      const pMesh = new THREE.Mesh(petalGeo, i % 2 === 0 ? primaryMat : goldMat);
      pMesh.position.z = 0.45;
      pMesh.rotation.x = 0.85;
      pivot.add(pMesh);
      heroGroup.add(pivot);
      petals.push(pivot);
    }

    const auraRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.34, 0.028, 12, 64)),
      secondaryMat
    );
    auraRing.position.y = 0.22;
    heroGroup.add(auraRing);
    subAnimators.push((t, p) => {
      const open = Math.min(1, p * 2.4);
      petals.forEach((pv, idx) => {
        pv.children[0].rotation.x = 0.45 + 0.55 * open + Math.sin(t * 3 + idx) * 0.05;
      });
      auraRing.rotation.x = Math.PI / 2.6;
      auraRing.rotation.z = t * 2.0;
    });
  }

  // Tier-Scaled Orbital Halo Boosters for L3+ and L4+ gifts
  if (level >= 3) {
    const tierRing1 = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.72, 0.022, 10, 64)),
      secondaryMat
    );
    tierRing1.position.y = 0.22;
    tierRing1.rotation.set(Math.PI / 3, 0.25, 0);
    heroGroup.add(tierRing1);
    subAnimators.push((t) => {
      tierRing1.rotation.z = t * (1.8 + level * 0.35);
    });
  }
  if (level >= 4) {
    const tierRing2 = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.98, 0.024, 10, 64)),
      goldMat
    );
    tierRing2.position.y = 0.22;
    tierRing2.rotation.set(-Math.PI / 3.2, -0.35, 0);
    heroGroup.add(tierRing2);
    subAnimators.push((t) => {
      tierRing2.rotation.z = -t * (2.2 + level * 0.4);
    });
  }

  // Optional Custom Admin-Uploaded .glb / .gltf 3D Asset Loader
  if (spec.model3dUrl && /\.(glb|gltf)(\?.*)?$/i.test(spec.model3dUrl)) {
    const loader = new GLTFLoader();
    loader.load(
      spec.model3dUrl,
      (gltf) => {
        if (disposed) {
          gltf.scene.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (mesh.geometry) mesh.geometry.dispose();
          });
          return;
        }
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const scale = 2.1 / maxDim;
        root.scale.setScalar(scale);
        const center = new THREE.Vector3();
        box.getCenter(center);
        root.position.set(-center.x * scale, 0.25 - center.y * scale, -center.z * scale);

        root.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) trackGeo(mesh.geometry);
          if (mesh.material) {
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => trackMat(m));
          }
        });
        medallionGroup.visible = false;
        proceduralGroup.visible = false;
        heroGroup.add(root);
      },
      undefined,
      () => {
        // Keep crisp procedural sculpture if custom GLTF URL fails to load
      }
    );
  }

  // 5. Expanding Entrance Shockwave Ring
  const shockGeo = trackGeo(new THREE.TorusGeometry(1.15, 0.036, 12, 64));
  const shockMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: palette.secondary,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const shockwaveRing = new THREE.Mesh(shockGeo, shockMat);
  shockwaveRing.rotation.x = Math.PI / 2.2;
  if (spec.staticShowcase) shockwaveRing.visible = false;
  scene.add(shockwaveRing);

  // 6. InstancedMesh 3D Starburst / Crystal Confetti Particles
  const particleCount = spec.staticShowcase
    ? 16
    : level >= 5
    ? 125
    : level >= 4
    ? 95
    : level >= 3
    ? 75
    : 48;
  const pGeo = trackGeo(new THREE.OctahedronGeometry(0.085, 0));
  const pMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.72,
      roughness: 0.14,
      emissive: palette.glow,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.95,
    })
  );
  const particles = new THREE.InstancedMesh(pGeo, pMat, particleCount);
  particles.frustumCulled = false;

  const colorPalette = [
    new THREE.Color(palette.primary),
    new THREE.Color(palette.secondary),
    new THREE.Color(palette.accent),
    new THREE.Color(0xffffff),
  ];

  interface ParticleSeed {
    angle: number;
    speed: number;
    yVel: number;
    radiusOffset: number;
    spinSpeed: number;
    scale: number;
  }
  const seeds: ParticleSeed[] = [];
  for (let i = 0; i < particleCount; i++) {
    seeds.push({
      angle: Math.random() * Math.PI * 2,
      speed: 1.35 + Math.random() * 2.6,
      yVel: (Math.random() - 0.25) * 2.4,
      radiusOffset: 0.3 + Math.random() * 0.75,
      spinSpeed: (Math.random() - 0.5) * 8,
      scale: 0.45 + Math.random() * 0.95,
    });
    particles.setColorAt(i, colorPalette[i % colorPalette.length]);
  }
  if (particles.instanceColor) particles.instanceColor.needsUpdate = true;
  scene.add(particles);

  const update = (
    elapsedSec: number,
    progress: number,
    camera?: THREE.PerspectiveCamera
  ) => {
    if (spec.staticShowcase) {
      heroGroup.scale.setScalar(1.02);
      heroGroup.position.set(0, Math.sin(elapsedSec * 2.2) * 0.06, 0);
      heroGroup.rotation.y = elapsedSec * 1.15;
      heroGroup.rotation.x = Math.sin(elapsedSec * 1.6) * 0.08;

      innerHoloRing.rotation.z = -elapsedSec * 2.0;
      plinthGlowRing.rotation.z = elapsedSec * 1.5;
      beamMat.opacity = 0.12;
      faceMat.opacity = 1;

      pMat.opacity = 0.75;
      for (let i = 0; i < particleCount; i++) {
        const s = seeds[i];
        const a = s.angle + elapsedSec * 0.85;
        const r = 1.55 + s.radiusOffset * 0.5;
        _dummyPos.set(Math.cos(a) * r, 0.2 + Math.sin(elapsedSec * 1.8 + i) * 0.55, Math.sin(a) * r);
        _dummyEuler.set(elapsedSec * 2.0, elapsedSec * 1.6, 0);
        _dummyQuat.setFromEuler(_dummyEuler);
        _dummyScale.setScalar(s.scale * 0.65);
        _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
        particles.setMatrixAt(i, _dummyMatrix);
      }
      particles.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < subAnimators.length; i++) {
        subAnimators[i](elapsedSec, 0.5);
      }
      return;
    }

    // 3-Act "Video-Like" Choreography:
    // Act 1 (0 -> 0.18): Explosive swoop in + shockwave + dolly push
    // Act 2 (0.18 -> 0.80): Full 3D showcase orbit & cinematic camera sweep
    // Act 3 (0.80 -> 1.0): Graceful upward ascension & dissolve
    let scaleFactor = 1;
    let zPos = 0;
    let yPos = 0;
    let overallAlpha = 1;

    if (progress < 0.18) {
      const k = progress / 0.18;
      const easeOutBack = 1 + 2.0 * Math.pow(k - 1, 3) + 1.0 * Math.pow(k - 1, 2);
      scaleFactor = Math.max(0.01, easeOutBack);
      zPos = THREE.MathUtils.lerp(-5.6, 0, Math.min(1, k * 1.12));
      yPos = THREE.MathUtils.lerp(-1.35, 0.08, k);
      overallAlpha = Math.min(1, k * 2.4);

      if (camera) {
        camera.position.set(
          THREE.MathUtils.lerp(-0.9, 0, k),
          THREE.MathUtils.lerp(-0.45, 0.28, k),
          THREE.MathUtils.lerp(7.2, 4.95, k)
        );
        camera.lookAt(0, 0.12, 0);
      }
    } else if (progress < 0.80) {
      const k = (progress - 0.18) / 0.62;
      scaleFactor = 1.04 + Math.sin(k * Math.PI) * 0.08;
      zPos = Math.sin(k * Math.PI) * 0.35;
      yPos = 0.08 + Math.sin(elapsedSec * 2.8) * 0.1;
      overallAlpha = 1;

      if (camera) {
        camera.position.set(
          Math.sin(k * Math.PI * 2) * 0.55,
          0.28 + Math.sin(k * Math.PI) * 0.22,
          4.95 - Math.sin(k * Math.PI) * 0.55
        );
        camera.lookAt(0, 0.14, 0);
      }
    } else {
      const k = (progress - 0.80) / 0.20;
      const easeIn = k * k;
      scaleFactor = THREE.MathUtils.lerp(1.04, 0.24, easeIn);
      yPos = THREE.MathUtils.lerp(0.08, 2.7, easeIn);
      zPos = THREE.MathUtils.lerp(0, -3.4, easeIn);
      overallAlpha = Math.max(0, 1 - k);

      if (camera) {
        camera.position.set(
          0,
          THREE.MathUtils.lerp(0.28, 0.9, easeIn),
          THREE.MathUtils.lerp(4.95, 6.4, easeIn)
        );
        camera.lookAt(0, 0.2, 0);
      }
    }

    const levelSpeedBoost = 1 + (level - 1) * 0.12;
    heroGroup.scale.setScalar(scaleFactor);
    heroGroup.position.set(0, yPos, zPos);
    heroGroup.rotation.y = elapsedSec * 1.85 * levelSpeedBoost;
    heroGroup.rotation.x = Math.sin(elapsedSec * 2.1) * 0.12;

    innerHoloRing.rotation.z = -elapsedSec * 2.4;
    plinthGlowRing.rotation.z = elapsedSec * 1.8;
    beamMat.opacity = (level >= 4 ? 0.24 : 0.16) * overallAlpha;
    faceMat.opacity = overallAlpha;

    // Expand shockwave ring smoothly during entrance
    const ringLife = Math.min(1, progress * 2.0);
    shockwaveRing.scale.setScalar(0.35 + ringLife * 3.1);
    shockMat.opacity = (1 - ringLife) * 0.88;

    // Orbit accent point lights for metallic PBR specular sweep
    accentLight1.position.set(
      Math.cos(elapsedSec * 2.6) * 3.2,
      1.5,
      Math.sin(elapsedSec * 2.6) * 3.2
    );
    accentLight2.position.set(
      Math.cos(-elapsedSec * 2.1 + Math.PI) * 3.0,
      -0.8,
      Math.sin(-elapsedSec * 2.1 + Math.PI) * 3.0
    );

    // Update InstancedMesh 3D burst particles (zero GC allocations)
    pMat.opacity = overallAlpha * 0.94;
    for (let i = 0; i < particleCount; i++) {
      const s = seeds[i];
      const burstT = Math.max(0, elapsedSec - 0.05);
      const r = s.radiusOffset + burstT * s.speed * 0.82;
      const theta = s.angle + burstT * 1.45;
      const px = Math.cos(theta) * r;
      const pz = Math.sin(theta) * r;
      const py = yPos + s.yVel * burstT - 0.34 * burstT * burstT;

      _dummyPos.set(px, py, pz);
      _dummyEuler.set(burstT * s.spinSpeed, burstT * s.spinSpeed * 1.3, 0);
      _dummyQuat.setFromEuler(_dummyEuler);
      const pScale =
        s.scale *
        Math.min(1, burstT * 4) *
        Math.max(0, 1 - Math.max(0, progress - 0.72) / 0.28);
      _dummyScale.setScalar(pScale);
      _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
      particles.setMatrixAt(i, _dummyMatrix);
    }
    particles.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < subAnimators.length; i++) {
      subAnimators[i](elapsedSec, progress);
    }
  };

  const dispose = () => {
    disposed = true;
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    scene.remove(
      heroGroup,
      particles,
      shockwaveRing,
      hemi,
      keyLight,
      rimLight,
      accentLight1,
      accentLight2
    );
  };

  return {
    heroGroup,
    particles,
    shockwaveRing,
    accentLight1,
    accentLight2,
    update,
    dispose,
  };
}
