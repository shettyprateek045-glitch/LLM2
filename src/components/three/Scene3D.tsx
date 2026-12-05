import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type Scene3DVariant = 'hero-robot' | 'auth-brain' | 'dashboard-doc';

interface Scene3DProps {
  variant: Scene3DVariant;
  reducedMotion?: boolean;
  className?: string;
}

function detectSoftwareGl(): { supported: boolean; isSoftwareGl: boolean } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { supported: false, isSoftwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

function createDocumentCanvasTexture(
  label: string,
  accentHex: string,
  renderer: THREE.WebGLRenderer
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 340;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Deep holographic glass backing
    const bg = ctx.createLinearGradient(0, 0, 256, 340);
    bg.addColorStop(0, '#121848');
    bg.addColorStop(1, '#090d2a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 340);

    // Subtle luminous frame
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 240, 324);

    // Header band
    ctx.fillStyle = accentHex;
    ctx.fillRect(24, 26, 92, 30);
    ctx.fillStyle = '#080B24';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(label, 38, 47);

    // Simulated document heading & body bars
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(24, 76, 175, 12);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
    for (let i = 0; i < 9; i += 1) {
      const y = 108 + i * 21;
      const w = i % 3 === 2 ? 124 : 204;
      ctx.fillRect(24, y, w, 8);
    }

    // Highlighted AI summary callout block
    ctx.fillStyle = 'rgba(129, 59, 255, 0.35)';
    ctx.fillRect(24, 294, 204, 22);
    ctx.fillStyle = '#27E5FF';
    ctx.fillRect(32, 302, 130, 6);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  texture.needsUpdate = true;
  return texture;
}

function buildFloatingDocumentCard(
  label: string,
  accentHex: string,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();
  const tex = createDocumentCanvasTexture(label, accentHex, renderer);

  const cardGeo = new THREE.BoxGeometry(0.92, 1.22, 0.055);
  const faceMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.25,
    metalness: 0.15,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.16,
  });
  const edgeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accentHex),
    roughness: 0.15,
    metalness: 0.5,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.45,
    clearcoat: isSoftwareGl ? 0 : 1,
  });

  const slab = new THREE.Mesh(cardGeo, [
    edgeMat,
    edgeMat,
    edgeMat,
    edgeMat,
    faceMat,
    faceMat,
  ]);
  group.add(slab);

  // Subtle holographic outer wireframe rim
  const rimGeo = new THREE.EdgesGeometry(cardGeo);
  const rimMat = new THREE.LineBasicMaterial({
    color: new THREE.Color(accentHex),
    transparent: true,
    opacity: 0.65,
  });
  group.add(new THREE.LineSegments(rimGeo, rimMat));

  return group;
}

function buildRobotAssistant(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): {
  root: THREE.Group;
  headGroup: THREE.Group;
  tabletGroup: THREE.Group;
  ringMesh: THREE.Mesh;
} {
  const root = new THREE.Group();

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8ff,
    metalness: 0.55,
    roughness: 0.2,
    clearcoat: isSoftwareGl ? 0 : 0.9,
    clearcoatRoughness: 0.15,
  });
  const darkAlloyMat = new THREE.MeshStandardMaterial({
    color: 0x171044,
    metalness: 0.8,
    roughness: 0.45,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x27e5ff,
    emissive: 0x18bfff,
    emissiveIntensity: 1.5,
    roughness: 0.1,
    metalness: 0.2,
  });
  const purpleGlowMat = new THREE.MeshStandardMaterial({
    color: 0x813bff,
    emissive: 0x813bff,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.3,
  });

  // 1. Sculpted Torso (LatheGeometry)
  const torsoPoints = [
    new THREE.Vector2(0.0, -0.72),
    new THREE.Vector2(0.38, -0.68),
    new THREE.Vector2(0.62, -0.25),
    new THREE.Vector2(0.7, 0.28),
    new THREE.Vector2(0.54, 0.52),
    new THREE.Vector2(0.32, 0.56),
    new THREE.Vector2(0.0, 0.56),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPoints, 28), shellMat);
  torso.position.y = -0.32;
  root.add(torso);

  // 2. Chest Collar & Energy Core Housing
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 16, 36), darkAlloyMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.26;
  root.add(collar);

  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.038, 16, 32), cyanGlowMat);
  coreRing.position.set(0, -0.14, 0.62);
  root.add(coreRing);

  const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 20), purpleGlowMat);
  coreOrb.position.set(0, -0.14, 0.6);
  root.add(coreOrb);

  // 3. Head Assembly (Composite 4 parts)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.84, 0);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.54, 32, 24), shellMat);
  helmet.scale.set(1.14, 0.92, 0.98);
  headGroup.add(helmet);

  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.46, 28, 20), darkAlloyMat);
  visor.scale.set(1.06, 0.66, 0.85);
  visor.position.set(0, 0.0, 0.22);
  headGroup.add(visor);

  // Luminous AI Eyes
  const eyeGeo = new THREE.CapsuleGeometry(0.062, 0.07, 8, 14);
  const leftEye = new THREE.Mesh(eyeGeo, cyanGlowMat);
  leftEye.position.set(-0.18, 0.03, 0.56);
  const rightEye = new THREE.Mesh(eyeGeo, cyanGlowMat);
  rightEye.position.set(0.18, 0.03, 0.56);
  headGroup.add(leftEye, rightEye);

  // Ear Halo Rings + Neural Crest
  const earGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.1, 20);
  const leftEar = new THREE.Mesh(earGeo, purpleGlowMat);
  leftEar.rotation.z = Math.PI / 2;
  leftEar.position.set(-0.62, 0.02, 0);
  const rightEar = new THREE.Mesh(earGeo, purpleGlowMat);
  rightEar.rotation.z = Math.PI / 2;
  rightEar.position.set(0.62, 0.02, 0);
  headGroup.add(leftEar, rightEar);

  root.add(headGroup);

  // 4. Articulated Shoulders & Arms holding holographic document
  const shoulderGeo = new THREE.SphereGeometry(0.2, 18, 18);
  const armGeo = new THREE.CapsuleGeometry(0.11, 0.45, 8, 14);

  const leftShoulder = new THREE.Mesh(shoulderGeo, darkAlloyMat);
  leftShoulder.position.set(-0.82, 0.08, 0.04);
  const rightShoulder = new THREE.Mesh(shoulderGeo, darkAlloyMat);
  rightShoulder.position.set(0.82, 0.08, 0.04);
  root.add(leftShoulder, rightShoulder);

  const leftArm = new THREE.Mesh(armGeo, shellMat);
  leftArm.position.set(-0.78, -0.32, 0.36);
  leftArm.rotation.set(0.72, 0.22, -0.38);
  const rightArm = new THREE.Mesh(armGeo, shellMat);
  rightArm.position.set(0.78, -0.32, 0.36);
  rightArm.rotation.set(0.72, -0.22, 0.38);
  root.add(leftArm, rightArm);

  // 5. Luminous Holographic Document held in front
  const tabletGroup = buildFloatingDocumentCard('AI BRIEF', '#27E5FF', renderer, isSoftwareGl);
  tabletGroup.scale.set(0.95, 0.85, 1);
  tabletGroup.position.set(0, -0.45, 1.05);
  tabletGroup.rotation.x = -0.22;
  root.add(tabletGroup);

  // 6. Floating Orbital Ring Base
  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.025, 14, 64), purpleGlowMat);
  ringMesh.rotation.x = Math.PI / 2.25;
  ringMesh.position.y = -1.25;
  root.add(ringMesh);

  return { root, headGroup, tabletGroup, ringMesh };
}

function buildBrainOrb(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): {
  root: THREE.Group;
  innerCore: THREE.Mesh;
  outerLattice: THREE.LineSegments;
  ringA: THREE.Mesh;
  ringB: THREE.Mesh;
  ringC: THREE.Mesh;
  docs: THREE.Group[];
} {
  const root = new THREE.Group();

  // Inner Neural Energy Core
  const innerCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.82, 2),
    new THREE.MeshPhysicalMaterial({
      color: 0x813bff,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.9,
      metalness: 0.35,
      roughness: 0.2,
      clearcoat: isSoftwareGl ? 0 : 1,
      flatShading: true,
    })
  );
  root.add(innerCore);

  // Outer Geodesic Neural Wireframe Shell
  const outerGeo = new THREE.IcosahedronGeometry(1.16, 2);
  const outerLattice = new THREE.LineSegments(
    new THREE.EdgesGeometry(outerGeo),
    new THREE.LineBasicMaterial({
      color: 0x27e5ff,
      transparent: true,
      opacity: 0.7,
    })
  );
  root.add(outerLattice);

  // Synaptic Vertex Nodes (InstancedMesh)
  const posAttr = outerGeo.attributes.position;
  const uniquePts: THREE.Vector3[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < posAttr.count; i += 1) {
    const x = Number(posAttr.getX(i).toFixed(2));
    const y = Number(posAttr.getY(i).toFixed(2));
    const z = Number(posAttr.getZ(i).toFixed(2));
    const key = `${x},${y},${z}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniquePts.push(new THREE.Vector3(x, y, z));
    }
  }
  const nodeMat = new THREE.MeshStandardMaterial({
    color: 0x27e5ff,
    emissive: 0x18bfff,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const nodesMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.042, 10, 10),
    nodeMat,
    uniquePts.length
  );
  const dummy = new THREE.Object3D();
  uniquePts.forEach((pt, idx) => {
    dummy.position.copy(pt);
    dummy.updateMatrix();
    nodesMesh.setMatrixAt(idx, dummy.matrix);
  });
  nodesMesh.computeBoundingSphere();
  outerLattice.add(nodesMesh);

  // Three Orbital Rings
  const ringMatCyan = new THREE.MeshStandardMaterial({
    color: 0x27e5ff,
    emissive: 0x18bfff,
    emissiveIntensity: 1.1,
    roughness: 0.25,
    metalness: 0.6,
  });
  const ringMatPurple = new THREE.MeshStandardMaterial({
    color: 0x813bff,
    emissive: 0x813bff,
    emissiveIntensity: 1.0,
    roughness: 0.25,
    metalness: 0.6,
  });

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.022, 12, 72), ringMatCyan);
  ringA.rotation.set(Math.PI / 3, 0.3, 0);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.018, 12, 72), ringMatPurple);
  ringB.rotation.set(-Math.PI / 3.5, 0.9, 0.4);
  const ringC = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.014, 12, 72), ringMatCyan);
  ringC.rotation.set(Math.PI / 2.2, -0.4, 0.2);
  root.add(ringA, ringB, ringC);

  // Floating glass document cards flanking the orb
  const pdfDoc = buildFloatingDocumentCard('PDF', '#18BFFF', renderer, isSoftwareGl);
  pdfDoc.scale.setScalar(0.68);
  pdfDoc.position.set(-2.05, 0.72, 0.25);

  const docxDoc = buildFloatingDocumentCard('DOCX', '#813BFF', renderer, isSoftwareGl);
  docxDoc.scale.setScalar(0.64);
  docxDoc.position.set(2.05, -0.45, 0.35);

  const txtDoc = buildFloatingDocumentCard('AI RAG', '#27E5FF', renderer, isSoftwareGl);
  txtDoc.scale.setScalar(0.56);
  txtDoc.position.set(1.55, 1.18, -0.45);

  root.add(pdfDoc, docxDoc, txtDoc);

  return {
    root,
    innerCore,
    outerLattice,
    ringA,
    ringB,
    ringC,
    docs: [pdfDoc, docxDoc, txtDoc],
  };
}

function buildDashboardDocScene(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): {
  root: THREE.Group;
  mainDoc: THREE.Group;
  scannerBar: THREE.Mesh;
  orbitGroup: THREE.Group;
} {
  const root = new THREE.Group();

  const mainDoc = buildFloatingDocumentCard('SUMMARY', '#27E5FF', renderer, isSoftwareGl);
  mainDoc.scale.set(1.38, 1.38, 1.2);
  root.add(mainDoc);

  // Secondary depth glass layers behind main doc
  const layerMat = new THREE.MeshPhysicalMaterial({
    color: 0x813bff,
    transparent: true,
    opacity: 0.22,
    roughness: 0.15,
    metalness: 0.2,
    depthWrite: false,
  });
  const layerBack1 = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.65, 0.03), layerMat);
  layerBack1.position.set(-0.22, -0.1, -0.35);
  layerBack1.rotation.y = 0.12;
  const layerBack2 = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.65, 0.03), layerMat);
  layerBack2.position.set(0.24, 0.12, -0.62);
  layerBack2.rotation.y = -0.14;
  root.add(layerBack1, layerBack2);

  // Laser Scan Plane sweeping across the document
  const scannerBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.035, 0.18),
    new THREE.MeshStandardMaterial({
      color: 0x27e5ff,
      emissive: 0x27e5ff,
      emissiveIntensity: 1.8,
      transparent: true,
      opacity: 0.85,
    })
  );
  scannerBar.position.z = 0.14;
  root.add(scannerBar);

  // Orbiting knowledge nodes
  const orbitGroup = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.55, 0.018, 12, 64),
    new THREE.MeshStandardMaterial({
      color: 0x18bfff,
      emissive: 0x18bfff,
      emissiveIntensity: 1.1,
    })
  );
  ring.rotation.x = Math.PI / 2.6;
  orbitGroup.add(ring);

  const satGeo = new THREE.OctahedronGeometry(0.11, 0);
  const satMatA = new THREE.MeshStandardMaterial({
    color: 0x27e5ff,
    emissive: 0x18bfff,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  const satMatB = new THREE.MeshStandardMaterial({
    color: 0x813bff,
    emissive: 0x813bff,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2;
    const sat = new THREE.Mesh(satGeo, i % 2 === 0 ? satMatA : satMatB);
    sat.position.set(Math.cos(angle) * 1.55, Math.sin(angle) * 0.45, Math.sin(angle) * 1.25);
    orbitGroup.add(sat);
  }
  root.add(orbitGroup);

  return { root, mainDoc, scannerBar, orbitGroup };
}

function StaticFallbackVisual({ variant }: { variant: Scene3DVariant }) {
  const title =
    variant === 'hero-robot'
      ? '3D AI Document Assistant'
      : variant === 'auth-brain'
        ? 'Neural Document Intelligence'
        : 'Holographic Document Engine';

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#171044]/90 via-[#0d1236] to-[#080B24] border border-[#813BFF]/30 p-6">
      <svg
        viewBox="0 0 320 280"
        className="h-full max-h-[300px] w-auto"
        role="img"
        aria-label={title}
      >
        <defs>
          <linearGradient id={`grad-${variant}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#813BFF" />
            <stop offset="55%" stopColor="#18BFFF" />
            <stop offset="100%" stopColor="#27E5FF" />
          </linearGradient>
        </defs>
        <circle
          cx="160"
          cy="140"
          r="98"
          fill="none"
          stroke={`url(#grad-${variant})`}
          strokeWidth="1.5"
          strokeDasharray="6 6"
          opacity="0.6"
        />
        <circle
          cx="160"
          cy="140"
          r="66"
          fill="#171044"
          stroke="#27E5FF"
          strokeWidth="2"
        />
        <rect
          x="122"
          y="96"
          width="76"
          height="92"
          rx="10"
          fill="#0B1033"
          stroke={`url(#grad-${variant})`}
          strokeWidth="2.5"
        />
        <rect x="134" y="114" width="38" height="8" rx="4" fill="#27E5FF" />
        <rect x="134" y="132" width="52" height="5" rx="2.5" fill="#94A3B8" opacity="0.8" />
        <rect x="134" y="146" width="46" height="5" rx="2.5" fill="#94A3B8" opacity="0.65" />
        <rect x="134" y="160" width="50" height="5" rx="2.5" fill="#813BFF" />
        <circle cx="72" cy="88" r="10" fill="#813BFF" opacity="0.85" />
        <circle cx="250" cy="108" r="8" fill="#18BFFF" opacity="0.85" />
        <circle cx="236" cy="202" r="11" fill="#27E5FF" opacity="0.8" />
      </svg>
    </div>
  );
}

export function Scene3D({ variant, reducedMotion = false, className = '' }: Scene3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    const prefersReduced =
      reducedMotion ||
      (typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    if (prefersReduced) {
      setFallbackMode(true);
      return;
    }

    const { supported, isSoftwareGl } = detectSoftwareGl();
    if (!supported) {
      setFallbackMode(true);
      return;
    }

    const container = containerRef.current;
    if (!container) return;
    setFallbackMode(false);

    const width = Math.max(container.clientWidth, 280);
    const height = Math.max(container.clientHeight, 240);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(0, 0.2, variant === 'hero-robot' ? 5.9 : variant === 'auth-brain' ? 5.4 : 4.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    // Studio Environment Map (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Balanced 3-Point Futuristic Lighting
    const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x171044, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.8);
    keyLight.position.set(4, 5, 6);
    scene.add(keyLight);

    const rimPurple = new THREE.PointLight(0x813bff, 3.2, 18);
    rimPurple.position.set(-4.2, 1.8, -2.5);
    scene.add(rimPurple);

    const rimCyan = new THREE.PointLight(0x27e5ff, 2.8, 18);
    rimCyan.position.set(4.0, -1.2, 2.8);
    scene.add(rimCyan);

    // Ambient Instanced Particle Field
    const particleCount = 64;
    const particleGeo = new THREE.OctahedronGeometry(0.032, 0);
    const particleMat = new THREE.MeshBasicMaterial({
      color: 0x27e5ff,
      transparent: true,
      opacity: 0.72,
    });
    const particles = new THREE.InstancedMesh(particleGeo, particleMat, particleCount);
    const dummy = new THREE.Object3D();
    const particleSeeds: Array<{ angle: number; radius: number; y: number; speed: number }> = [];
    for (let i = 0; i < particleCount; i += 1) {
      const seed = {
        angle: (i / particleCount) * Math.PI * 2 + (i % 5) * 0.4,
        radius: 1.9 + ((i * 37) % 100) / 48,
        y: (((i * 29) % 100) / 100 - 0.5) * 3.4,
        speed: 0.14 + (i % 7) * 0.03,
      };
      particleSeeds.push(seed);
      dummy.position.set(
        Math.cos(seed.angle) * seed.radius,
        seed.y,
        Math.sin(seed.angle) * seed.radius
      );
      dummy.updateMatrix();
      particles.setMatrixAt(i, dummy.matrix);
    }
    particles.frustumCulled = false;
    scene.add(particles);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    // Build Variant-Specific Composite Model
    let heroData:
      | {
          robot: ReturnType<typeof buildRobotAssistant>;
          floatingDocs: Array<{ group: THREE.Group; baseAngle: number; radius: number; yOffset: number }>;
        }
      | null = null;
    let brainData: ReturnType<typeof buildBrainOrb> | null = null;
    let dashDocData: ReturnType<typeof buildDashboardDocScene> | null = null;

    if (variant === 'hero-robot') {
      const robot = buildRobotAssistant(renderer, isSoftwareGl);
      stageGroup.add(robot.root);

      const docSpecs = [
        { label: 'PDF', color: '#18BFFF', angle: 0.5, radius: 2.35, yOffset: 0.75 },
        { label: 'DOCX', color: '#813BFF', angle: 2.65, radius: 2.4, yOffset: 0.35 },
        { label: 'TXT', color: '#27E5FF', angle: 4.5, radius: 2.15, yOffset: -0.55 },
      ];
      const floatingDocs = docSpecs.map((spec) => {
        const docGroup = buildFloatingDocumentCard(spec.label, spec.color, renderer, isSoftwareGl);
        docGroup.scale.setScalar(0.72);
        stageGroup.add(docGroup);
        return {
          group: docGroup,
          baseAngle: spec.angle,
          radius: spec.radius,
          yOffset: spec.yOffset,
        };
      });
      heroData = { robot, floatingDocs };
    } else if (variant === 'auth-brain') {
      brainData = buildBrainOrb(renderer, isSoftwareGl);
      stageGroup.add(brainData.root);
    } else {
      dashDocData = buildDashboardDocScene(renderer, isSoftwareGl);
      stageGroup.add(dashDocData.root);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Subtle pointer parallax
    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      pointerTarget.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerTarget.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    const onPointerLeave = () => {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    };
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerleave', onPointerLeave);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackMode(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 200);
      const h = Math.max(entry.contentRect.height, 180);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Paced Animation Loop (fence-sync on software WebGL, rAF on GPU)
    const clock = new THREE.Clock();
    let disposed = false;
    let frameId = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 8);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    };

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.08);
      const t = clock.getElapsedTime();

      pointerCurrent.x = THREE.MathUtils.damp(pointerCurrent.x, pointerTarget.x, 4, delta);
      pointerCurrent.y = THREE.MathUtils.damp(pointerCurrent.y, pointerTarget.y, 4, delta);

      stageGroup.rotation.y = pointerCurrent.x * 0.28 + Math.sin(t * 0.45) * 0.14;
      stageGroup.rotation.x = pointerCurrent.y * 0.14;

      // Update ambient particles
      for (let i = 0; i < particleCount; i += 1) {
        const s = particleSeeds[i];
        const a = s.angle + t * s.speed;
        dummy.position.set(
          Math.cos(a) * s.radius,
          s.y + Math.sin(t * 0.9 + i) * 0.16,
          Math.sin(a) * s.radius
        );
        dummy.rotation.set(t * 0.4 + i, t * 0.3, 0);
        dummy.updateMatrix();
        particles.setMatrixAt(i, dummy.matrix);
      }
      particles.instanceMatrix.needsUpdate = true;

      if (heroData) {
        heroData.robot.root.position.y = Math.sin(t * 1.4) * 0.12;
        heroData.robot.headGroup.rotation.y = Math.sin(t * 0.85) * 0.18 + pointerCurrent.x * 0.15;
        heroData.robot.tabletGroup.position.y = -0.45 + Math.sin(t * 2.1) * 0.05;
        heroData.robot.ringMesh.rotation.z = t * 0.65;

        heroData.floatingDocs.forEach((item, idx) => {
          const angle = item.baseAngle + t * 0.34;
          item.group.position.set(
            Math.cos(angle) * item.radius,
            item.yOffset + Math.sin(t * 1.5 + idx * 1.7) * 0.16,
            Math.sin(angle) * (item.radius * 0.55)
          );
          item.group.rotation.y = -angle * 0.35 + Math.sin(t + idx) * 0.2;
          item.group.rotation.z = Math.sin(t * 0.9 + idx) * 0.08;
        });
      }

      if (brainData) {
        brainData.innerCore.rotation.y = t * 0.45;
        brainData.innerCore.rotation.x = t * 0.22;
        brainData.outerLattice.rotation.y = -t * 0.28;
        brainData.outerLattice.rotation.z = t * 0.14;
        brainData.ringA.rotation.z = t * 0.6;
        brainData.ringB.rotation.x = -Math.PI / 3.5 + t * 0.4;
        brainData.ringC.rotation.y = t * 0.35;
        brainData.docs.forEach((doc, idx) => {
          doc.position.y += Math.sin(t * 1.4 + idx * 2.1) * 0.0025;
          doc.rotation.y = Math.sin(t * 0.7 + idx) * 0.35;
        });
      }

      if (dashDocData) {
        dashDocData.mainDoc.position.y = Math.sin(t * 1.3) * 0.1;
        dashDocData.mainDoc.rotation.y = Math.sin(t * 0.65) * 0.24;
        dashDocData.scannerBar.position.y = Math.sin(t * 1.8) * 0.78;
        dashDocData.orbitGroup.rotation.y = t * 0.55;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else if (mat) {
          mat.dispose();
        }
      });
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant, reducedMotion]);

  if (fallbackMode) {
    return (
      <div className={className}>
        <StaticFallbackVisual variant={variant} />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden ${className}`}
      aria-label={
        variant === 'hero-robot'
          ? 'Interactive 3D AI Robot holding glowing document surrounded by PDF, DOCX, and TXT files'
          : variant === 'auth-brain'
            ? 'Interactive 3D Neural AI Brain Orb and floating glowing glass documents'
            : 'Interactive 3D holographic document visualization'
      }
    />
  );
}
