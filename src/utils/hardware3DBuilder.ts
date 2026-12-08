import * as THREE from 'three';
import type {
  ClearanceIssue,
  EnclosureSpec,
  HardwareInterface,
  ProductSpec,
} from '../types/spec';
import { clampInterfaceOffsetOnFace } from './sketchProjection';
import {
  createRoundedRectShape,
  createStandardInterface3D,
  createStandardPartMaterials,
  createStandardPeripheral3D,
  STANDARD_PART_SCALE,
} from './standardParts3D';

export { createRoundedRectShape };
export const SCALE_MM_TO_WORLD = STANDARD_PART_SCALE; // 100mm -> 5 world units

export type CameraPresetId = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export interface BuiltHardwareAssembly {
  root: THREE.Group;
  layers: {
    topCover: THREE.Group;
    display: THREE.Group;
    pcb: THREE.Group;
    battery: THREE.Group;
    bottomCover: THREE.Group;
  };
  assemblyY: number;
  deviceWidthW: number;
}

export function createScreenCanvasTexture(
  spec: ProductSpec,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const activeScreen =
    spec.ux.screen.screens.find((s) => s.id === spec.ux.screen.activeScreenId) ||
    spec.ux.screen.screens[0];

  const isOled = spec.ux.screen.displayType === 'oled';
  const bg = isOled ? '#0B0F17' : '#DFE3DB';
  const fg = isOled ? '#F1F5F9' : '#181C22';
  const muted = isOled ? '#94A3B8' : '#525A66';
  const accent = spec.enclosure.accentColor || '#E85D2F';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = isOled ? '#1E293B' : '#B9C0B5';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  if (activeScreen) {
    ctx.fillStyle = muted;
    ctx.font = '600 18px monospace';
    ctx.fillText(activeScreen.title, 26, 40);

    ctx.fillStyle = muted;
    ctx.font = '14px sans-serif';
    ctx.fillText(activeScreen.subtitle, 26, 64);

    ctx.fillStyle = fg;
    ctx.font = '700 84px monospace';
    ctx.fillText(activeScreen.primaryValue, 24, 158);
    const valWidth = ctx.measureText(activeScreen.primaryValue).width;

    ctx.fillStyle = accent;
    ctx.font = '600 28px monospace';
    ctx.fillText(activeScreen.unit, 32 + valWidth, 148);

    if (activeScreen.chartPoints && activeScreen.chartPoints.length > 1) {
      const pts = activeScreen.chartPoints;
      const minP = Math.min(...pts);
      const maxP = Math.max(...pts) || minP + 1;
      ctx.strokeStyle = fg;
      ctx.lineWidth = 3;
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const x = 285 + (idx / (pts.length - 1)) * 195;
        const y = 165 - ((p - minP) / Math.max(0.1, maxP - minP)) * 80;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    } else if (activeScreen.listItems && activeScreen.listItems.length > 0) {
      ctx.fillStyle = fg;
      ctx.font = '15px sans-serif';
      activeScreen.listItems.slice(0, 3).forEach((item, idx) => {
        ctx.fillText(item.slice(0, 20), 255, 108 + idx * 28);
      });
    } else {
      (activeScreen.secondaryMetrics || []).slice(0, 3).forEach((m, idx) => {
        ctx.fillStyle = muted;
        ctx.font = '13px sans-serif';
        ctx.fillText(m.label, 310, 96 + idx * 34);
        ctx.fillStyle = fg;
        ctx.font = '600 18px monospace';
        ctx.fillText(m.value, 395, 96 + idx * 34);
      });
    }

    ctx.strokeStyle = muted;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(24, 204);
    ctx.lineTo(488, 204);
    ctx.stroke();

    ctx.fillStyle = muted;
    ctx.font = '14px sans-serif';
    ctx.fillText(activeScreen.footerHint, 26, 230);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, 'rgba(0,0,0,0.46)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.18)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Standardized 3D interface assemblies are provided by createStandardInterface3D in ./standardParts3D

function placeInterfaceOnEnclosure(
  assembly: THREE.Object3D,
  iface: HardwareInterface,
  enclosure: EnclosureSpec,
  W: number,
  H: number,
  shellSurfaceZ: number,
) {
  const clamped = clampInterfaceOffsetOnFace(iface, enclosure);
  const ox = clamped.offsetXMm * SCALE_MM_TO_WORLD;
  const oy = clamped.offsetYMm * SCALE_MM_TO_WORLD;

  const eX = new THREE.Vector3(1, 0, 0);
  const eY = new THREE.Vector3(0, 1, 0);
  const eZ = new THREE.Vector3(0, 0, 1);

  switch (iface.face) {
    case 'front':
      assembly.position.set(ox, oy, shellSurfaceZ);
      eX.set(1, 0, 0);
      eY.set(0, 1, 0);
      eZ.set(0, 0, 1);
      break;
    case 'back':
      assembly.position.set(-ox, oy, -shellSurfaceZ);
      eX.set(-1, 0, 0);
      eY.set(0, 1, 0);
      eZ.set(0, 0, -1);
      break;
    case 'right':
      assembly.position.set(W / 2, ox, oy);
      eX.set(0, 1, 0);
      eY.set(0, 0, 1);
      eZ.set(1, 0, 0);
      break;
    case 'left':
      assembly.position.set(-W / 2, ox, oy);
      eX.set(0, 1, 0);
      eY.set(0, 0, -1);
      eZ.set(-1, 0, 0);
      break;
    case 'top':
      assembly.position.set(ox, H / 2, oy);
      eX.set(1, 0, 0);
      eY.set(0, 0, -1);
      eZ.set(0, 1, 0);
      break;
    case 'bottom':
      assembly.position.set(ox, -H / 2, oy);
      eX.set(1, 0, 0);
      eY.set(0, 0, 1);
      eZ.set(0, -1, 0);
      break;
  }

  const basis = new THREE.Matrix4().makeBasis(eX, eY, eZ);
  assembly.quaternion.setFromRotationMatrix(basis);

  if (iface.orientation === 'vertical') {
    const qRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    assembly.quaternion.multiply(qRot);
  }
}

export function computeCameraPresetVector(
  preset: CameraPresetId,
  enclosure: EnclosureSpec,
  targetY: number,
  aspect = 1.2,
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const maxDim =
    Math.max(enclosure.widthMm, enclosure.heightMm, enclosure.thicknessMm * 1.8) *
    SCALE_MM_TO_WORLD;
  const aspectFactor = aspect < 1.0 ? 1 / Math.max(0.54, aspect) : 1.04;
  const dist = Math.max(5.8, maxDim * 1.65) * aspectFactor;
  const target = new THREE.Vector3(0, targetY, 0);

  switch (preset) {
    case 'front':
      return { pos: new THREE.Vector3(0, targetY + 0.15, dist * 1.08), target };
    case 'back':
      return { pos: new THREE.Vector3(0, targetY + 0.15, -dist * 1.08), target };
    case 'right':
      return { pos: new THREE.Vector3(dist * 1.04, targetY + 0.25, dist * 0.18), target };
    case 'left':
      return { pos: new THREE.Vector3(-dist * 1.04, targetY + 0.25, dist * 0.18), target };
    case 'top':
      return { pos: new THREE.Vector3(0.05, targetY + dist * 1.12, dist * 0.24), target };
    case 'bottom':
      return { pos: new THREE.Vector3(dist * 0.22, targetY - dist * 0.96, dist * 0.44), target };
    case 'iso':
    default:
      return { pos: new THREE.Vector3(dist * 0.68, targetY + dist * 0.52, dist * 0.8), target };
  }
}

export function buildHardwareAssembly3D(
  spec: ProductSpec,
  options: {
    xray: boolean;
    issues?: ClearanceIssue[];
    isSoftwareGl: boolean;
    maxAnisotropy: number;
  },
): BuiltHardwareAssembly {
  const { enclosure, pcb, blocks, interfaces, ux } = spec;
  const { xray, issues = [], isSoftwareGl, maxAnisotropy } = options;

  const W = enclosure.widthMm * SCALE_MM_TO_WORLD;
  const H = enclosure.heightMm * SCALE_MM_TO_WORLD;
  const T = enclosure.thicknessMm * SCALE_MM_TO_WORLD;
  const cornerR =
    enclosure.style === 'pebble-capsule'
      ? Math.min(enclosure.heightMm * 0.42, Math.max(enclosure.cornerRadiusMm, 12)) *
        SCALE_MM_TO_WORLD
      : enclosure.style === 'chamfer-box'
        ? Math.min(enclosure.cornerRadiusMm, 4.5) * SCALE_MM_TO_WORLD
        : enclosure.cornerRadiusMm * SCALE_MM_TO_WORLD;

  const bevelSize =
    enclosure.style === 'pebble-capsule'
      ? Math.min(T * 0.22, 0.14)
      : enclosure.style === 'chamfer-box'
        ? Math.min(enclosure.bevelMm * SCALE_MM_TO_WORLD, 0.075)
        : Math.min(enclosure.bevelMm * SCALE_MM_TO_WORLD, 0.09);

  const roughness =
    enclosure.finish === 'anodized' ? 0.26 : enclosure.finish === 'satin' ? 0.4 : 0.68;
  const metalness = enclosure.finish === 'anodized' ? 0.74 : 0.1;

  const topShellMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(enclosure.primaryColor),
    roughness,
    metalness,
    transparent: xray,
    opacity: xray ? 0.22 : 1.0,
    depthWrite: !xray,
  });

  const bottomShellColor =
    enclosure.style === 'split-shell' ? enclosure.secondaryColor : enclosure.primaryColor;
  const bottomShellMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bottomShellColor),
    roughness: Math.min(0.92, roughness + 0.12),
    metalness: enclosure.style === 'split-shell' ? metalness * 0.65 : metalness,
    transparent: xray,
    opacity: xray ? 0.2 : 1.0,
    depthWrite: !xray,
  });

  const portMats = createStandardPartMaterials(enclosure.accentColor);

  const collidingIds = new Set<string>();
  issues.forEach((is) => is.blockIds.forEach((id) => collidingIds.add(id)));

  const topCoverGroup = new THREE.Group();
  const displayGroup = new THREE.Group();
  const pcbGroup = new THREE.Group();
  const batteryGroup = new THREE.Group();
  const bottomCoverGroup = new THREE.Group();

  const halfT = T / 2;
  const shellSurfaceZ = halfT + 0.01;
  const bevelSegments = enclosure.style === 'pebble-capsule' ? 5 : 4;

  const shellShape = createRoundedRectShape(
    Math.max(0.4, W - bevelSize * 2),
    Math.max(0.4, H - bevelSize * 2),
    Math.max(0.08, cornerR - bevelSize * 0.45),
  );

  // Layer 1: Top cover shell
  const topHalfDepth = Math.max(0.06, halfT - bevelSize);
  const topGeo = new THREE.ExtrudeGeometry(shellShape, {
    depth: topHalfDepth,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments,
  });
  const topMesh = new THREE.Mesh(topGeo, topShellMat);
  topMesh.position.z = shellSurfaceZ - (topHalfDepth + bevelSize);
  topMesh.castShadow = !isSoftwareGl && !xray;
  topMesh.receiveShadow = !isSoftwareGl;
  topCoverGroup.add(topMesh);

  if (enclosure.style === 'split-shell') {
    const seamGeo = new THREE.ExtrudeGeometry(
      createRoundedRectShape(W - 0.012, H - 0.012, Math.max(0.06, cornerR - 0.006)),
      { depth: 0.026, bevelEnabled: false },
    );
    const seam = new THREE.Mesh(
      seamGeo,
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.85,
        transparent: xray,
        opacity: xray ? 0.25 : 1,
      }),
    );
    seam.position.z = -0.013;
    topCoverGroup.add(seam);
  }

  // Screen bezel + CanvasTexture screen
  const displayBlock = blocks.find((b) => b.category === 'display');
  if (displayBlock) {
    const dw = displayBlock.widthMm * SCALE_MM_TO_WORLD;
    const dh = displayBlock.heightMm * SCALE_MM_TO_WORLD;
    const dx = displayBlock.xMm * SCALE_MM_TO_WORLD;
    const dy = displayBlock.yMm * SCALE_MM_TO_WORLD;

    const outerTrimShape = createRoundedRectShape(dw + 0.22, dh + 0.22, 0.12);
    const outerTrim = new THREE.Mesh(
      new THREE.ExtrudeGeometry(outerTrimShape, {
        depth: 0.028,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.008,
        bevelSegments: 2,
      }),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.28,
        metalness: 0.65,
        transparent: xray,
        opacity: xray ? 0.35 : 1,
      }),
    );
    outerTrim.position.set(dx, dy, shellSurfaceZ - 0.004);
    topCoverGroup.add(outerTrim);

    const glassShape = createRoundedRectShape(dw + 0.12, dh + 0.12, 0.08);
    const bezelMesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(glassShape, { depth: 0.02, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({
        color: 0x0b111c,
        roughness: 0.1,
        metalness: 0.2,
        transparent: xray,
        opacity: xray ? 0.4 : 1,
      }),
    );
    bezelMesh.position.set(dx, dy, shellSurfaceZ + 0.016);
    topCoverGroup.add(bezelMesh);

    const screenTex = createScreenCanvasTexture(spec, maxAnisotropy);
    const screenFace = new THREE.Mesh(
      new THREE.PlaneGeometry(dw, dh),
      new THREE.MeshStandardMaterial({
        map: screenTex,
        color: 0xffffff,
        roughness: ux.screen.displayType === 'e-ink' ? 0.78 : 0.14,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    screenFace.position.set(dx, dy, shellSurfaceZ + 0.039);
    topCoverGroup.add(screenFace);

    const dispModule = new THREE.Mesh(
      new THREE.BoxGeometry(dw, dh, Math.max(0.05, displayBlock.thicknessMm * SCALE_MM_TO_WORLD)),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.1 }),
    );
    dispModule.position.set(dx, dy, halfT * 0.48);
    displayGroup.add(dispModule);

    const fpc = new THREE.Mesh(
      new THREE.BoxGeometry(dw * 0.25, 0.25, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.35 }),
    );
    fpc.position.set(dx, dy - dh * 0.48, halfT * 0.42);
    displayGroup.add(fpc);
  }

  // Status LED jewel
  if (ux.led) {
    const ledCtrl = (ux.controls || []).find((c) => c.type === 'led');
    const lx = (ledCtrl ? ledCtrl.offsetXMm : enclosure.widthMm * 0.38) * SCALE_MM_TO_WORLD;
    const ly = (ledCtrl ? ledCtrl.offsetYMm : enclosure.heightMm * 0.36) * SCALE_MM_TO_WORLD;
    const ledRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.076, 0.022, 16),
      portMats.steelCollarMat,
    );
    ledRing.rotation.x = Math.PI / 2;
    ledRing.position.set(lx, ly, shellSurfaceZ + 0.01);
    topCoverGroup.add(ledRing);

    const ledColor = ux.led.enabled ? new THREE.Color(ux.led.color) : new THREE.Color(0x334155);
    const ledMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.032, 16),
      new THREE.MeshStandardMaterial({
        color: ledColor,
        emissive: ux.led.enabled ? ledColor : new THREE.Color(0x000000),
        emissiveIntensity: ux.led.enabled ? 1.5 : 0,
        roughness: 0.18,
      }),
    );
    ledMesh.rotation.x = Math.PI / 2;
    ledMesh.position.set(lx, ly, shellSurfaceZ + 0.016);
    topCoverGroup.add(ledMesh);
  }

  // Layer 3: PCB Spatial Board
  const pcbW = pcb.widthMm * SCALE_MM_TO_WORLD;
  const pcbH = pcb.heightMm * SCALE_MM_TO_WORLD;
  const pcbT = Math.max(0.05, pcb.thicknessMm * SCALE_MM_TO_WORLD);
  const pcbShape = createRoundedRectShape(pcbW, pcbH, pcb.cornerRadiusMm * SCALE_MM_TO_WORLD);
  const pcbGeo = new THREE.ExtrudeGeometry(pcbShape, { depth: pcbT, bevelEnabled: false });
  pcbGeo.translate(0, 0, -pcbT / 2);
  const pcbMesh = new THREE.Mesh(
    pcbGeo,
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pcb.color || '#174E3E'),
      roughness: 0.45,
      metalness: 0.2,
    }),
  );
  pcbGroup.add(pcbMesh);

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    metalness: 0.85,
    roughness: 0.28,
  });
  (pcb.mountingHoles || []).forEach((h) => {
    const r = (h.diameterMm / 2) * SCALE_MM_TO_WORLD;
    const holeRing = new THREE.Mesh(new THREE.RingGeometry(r, r * 1.45, 20), ringMat);
    holeRing.position.set(h.xMm * SCALE_MM_TO_WORLD, h.yMm * SCALE_MM_TO_WORLD, pcbT / 2 + 0.008);
    pcbGroup.add(holeRing);
  });

  (pcb.keepoutZones || []).forEach((kz) => {
    const kzMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(kz.widthMm * SCALE_MM_TO_WORLD, kz.heightMm * SCALE_MM_TO_WORLD),
      new THREE.MeshBasicMaterial({
        color: kz.type === 'antenna' ? 0xef4444 : 0xf59e0b,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    kzMesh.position.set(kz.xMm * SCALE_MM_TO_WORLD, kz.yMm * SCALE_MM_TO_WORLD, pcbT / 2 + 0.012);
    pcbGroup.add(kzMesh);
  });

  blocks.forEach((blk) => {
    if (blk.category === 'display') return;
    const bw = blk.widthMm * SCALE_MM_TO_WORLD;
    const bh = blk.heightMm * SCALE_MM_TO_WORLD;
    const bt = Math.max(0.05, blk.thicknessMm * SCALE_MM_TO_WORLD);
    const bx = blk.xMm * SCALE_MM_TO_WORLD;
    const by = blk.yMm * SCALE_MM_TO_WORLD;

    const isColliding = collidingIds.has(blk.id);
    const mesh: THREE.Object3D = createStandardPeripheral3D(blk, portMats, {
      isColliding,
      scale: SCALE_MM_TO_WORLD,
    });

    if (blk.zLayer === 'pcb-top') {
      mesh.position.set(bx, by, pcbT / 2 + bt / 2);
      pcbGroup.add(mesh);
    } else if (blk.zLayer === 'pcb-bottom') {
      mesh.position.set(bx, by, -(pcbT / 2 + bt / 2));
      batteryGroup.add(mesh);
    } else if (blk.zLayer === 'bottom-cover') {
      mesh.position.set(bx, by, -(halfT * 0.58));
      bottomCoverGroup.add(mesh);
    } else {
      mesh.position.set(bx, by, halfT * 0.48);
      displayGroup.add(mesh);
    }

    if (isColliding) {
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(bw + 0.04, bh + 0.04, bt + 0.04)),
        new THREE.LineBasicMaterial({ color: 0xff3b3b }),
      );
      wire.position.copy(mesh.position);
      (blk.zLayer === 'pcb-bottom'
        ? batteryGroup
        : blk.zLayer === 'bottom-cover'
          ? bottomCoverGroup
          : pcbGroup
      ).add(wire);
    }
  });

  // Layer 5: Bottom cover + rear fasteners
  const bottomGeo = new THREE.ExtrudeGeometry(shellShape, {
    depth: topHalfDepth,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments,
  });
  bottomGeo.rotateY(Math.PI);
  const bottomMesh = new THREE.Mesh(bottomGeo, bottomShellMat);
  bottomMesh.position.z = -(shellSurfaceZ - (topHalfDepth + bevelSize));
  bottomMesh.castShadow = !isSoftwareGl && !xray;
  bottomMesh.receiveShadow = !isSoftwareGl;
  bottomCoverGroup.add(bottomMesh);

  const footInsetX = Math.max(0.25, W / 2 - Math.max(cornerR * 0.85, 0.45));
  const footInsetY = Math.max(0.25, H / 2 - Math.max(cornerR * 0.85, 0.45));
  (
    [
      [-footInsetX, -footInsetY],
      [footInsetX, -footInsetY],
      [-footInsetX, footInsetY],
      [footInsetX, footInsetY],
    ] as [number, number][]
  ).forEach(([fx, fy]) => {
    const boss = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.12, 0.022, 16),
      portMats.darkBezelMat,
    );
    boss.rotation.x = Math.PI / 2;
    boss.position.set(fx, fy, -(shellSurfaceZ + 0.008));
    bottomCoverGroup.add(boss);

    const screwHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.016, 6),
      portMats.steelCollarMat,
    );
    screwHead.rotation.x = Math.PI / 2;
    screwHead.position.set(fx, fy, -(shellSurfaceZ + 0.015));
    bottomCoverGroup.add(screwHead);
  });

  // High-granularity procedural 3D interfaces
  const smdShellMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.3,
    metalness: 0.85,
  });

  (interfaces || []).forEach((iface) => {
    const assembly = createStandardInterface3D(iface, portMats, SCALE_MM_TO_WORLD);
    placeInterfaceOnEnclosure(assembly, iface, enclosure, W, H, shellSurfaceZ);
    const hostGroup = iface.face === 'back' ? bottomCoverGroup : topCoverGroup;
    hostGroup.add(assembly);

    if (iface.bindToPcbEdge && iface.face !== 'front' && iface.face !== 'back') {
      const clamped = clampInterfaceOffsetOnFace(iface, enclosure);
      const iw = Math.max(0.1, iface.widthMm * SCALE_MM_TO_WORLD);
      const maxSmdH = Math.max(
        0.08,
        halfT - pcbT / 2 - enclosure.wallThicknessMm * SCALE_MM_TO_WORLD - 0.06,
      );
      const smdH = Math.min(Math.max(0.08, iface.heightMm * SCALE_MM_TO_WORLD), maxSmdH);
      const idp = Math.max(0.14, Math.min(0.42, iface.depthMm * SCALE_MM_TO_WORLD));
      const ox = clamped.offsetXMm * SCALE_MM_TO_WORLD;

      const smdBox = new THREE.Mesh(new THREE.BoxGeometry(iw, idp, smdH), smdShellMat);
      if (iface.face === 'bottom') {
        smdBox.position.set(ox, -pcbH / 2 + idp * 0.42, pcbT / 2 + smdH * 0.48);
      } else if (iface.face === 'top') {
        smdBox.position.set(ox, pcbH / 2 - idp * 0.42, pcbT / 2 + smdH * 0.48);
      } else if (iface.face === 'right') {
        smdBox.rotation.z = Math.PI / 2;
        smdBox.position.set(pcbW / 2 - idp * 0.42, ox, pcbT / 2 + smdH * 0.48);
      } else if (iface.face === 'left') {
        smdBox.rotation.z = Math.PI / 2;
        smdBox.position.set(-pcbW / 2 + idp * 0.42, ox, pcbT / 2 + smdH * 0.48);
      }
      pcbGroup.add(smdBox);
    }
  });

  const root = new THREE.Group();
  root.add(bottomCoverGroup, batteryGroup, pcbGroup, displayGroup, topCoverGroup);

  const assemblyY = Math.max(-0.25, -1.95 + H * 0.56);
  root.position.y = assemblyY;

  return {
    root,
    layers: {
      topCover: topCoverGroup,
      display: displayGroup,
      pcb: pcbGroup,
      battery: batteryGroup,
      bottomCover: bottomCoverGroup,
    },
    assemblyY,
    deviceWidthW: W,
  };
}

export function disposeObject3D(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => {
          if ('map' in m && m.map) (m.map as THREE.Texture).dispose();
          m.dispose();
        });
      } else {
        const m = child.material as THREE.Material & { map?: THREE.Texture | null };
        if (m.map) m.map.dispose();
        m.dispose();
      }
    }
  });
}
