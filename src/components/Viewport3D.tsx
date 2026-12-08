import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Eye, Layers, RotateCcw, Ruler } from 'lucide-react';
import type {
  ClearanceIssue,
  EnclosureSpec,
  HardwareInterface,
  ProductSpec,
  ScaleReference,
} from '../types/spec';
import { clampInterfaceOffsetOnFace } from '../utils/sketchProjection';
import {
  createStandardInterface3D,
  createStandardPartMaterials,
  createStandardPeripheral3D,
} from '../utils/standardParts3D';

export type CameraPresetId = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export interface Viewport3DHandle {
  capturePng: () => string;
  setCameraPreset: (preset: CameraPresetId) => void;
}

interface Viewport3DProps {
  spec: ProductSpec;
  issues: ClearanceIssue[];
  exploded: number;
  onExplodedChange: (val: number) => void;
  xray: boolean;
  onXrayChange: (val: boolean) => void;
  scaleReference: ScaleReference;
  onScaleReferenceChange: (ref: ScaleReference) => void;
  compact?: boolean;
}

const SCALE_MM_TO_WORLD = 0.05; // 100mm -> 5 world units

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

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw * 0.94, hh * 0.94);
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function createScreenCanvasTexture(spec: ProductSpec, maxAnisotropy: number): THREE.CanvasTexture {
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

  // Subtle screen bezel line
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

    // Big primary value
    ctx.fillStyle = fg;
    ctx.font = '700 84px monospace';
    ctx.fillText(activeScreen.primaryValue, 24, 158);
    const valWidth = ctx.measureText(activeScreen.primaryValue).width;

    ctx.fillStyle = accent;
    ctx.font = '600 28px monospace';
    ctx.fillText(activeScreen.unit, 32 + valWidth, 148);

    // Right side chart or metrics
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
      activeScreen.secondaryMetrics.slice(0, 3).forEach((m, idx) => {
        ctx.fillStyle = muted;
        ctx.font = '13px sans-serif';
        ctx.fillText(m.label, 310, 96 + idx * 34);
        ctx.fillStyle = fg;
        ctx.font = '600 18px monospace';
        ctx.fillText(m.value, 395, 96 + idx * 34);
      });
    }

    // Bottom divider & hint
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

function createContactShadowTexture(): THREE.CanvasTexture {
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

/**
 * Shared material palette for procedural high-granularity mechanical ports.
 */
interface PortMaterials {
  cavityMat: THREE.MeshStandardMaterial;
  steelCollarMat: THREE.MeshStandardMaterial;
  darkBezelMat: THREE.MeshStandardMaterial;
  goldPinMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  tongueMat: THREE.MeshStandardMaterial;
}

/**
 * Build a multi-part procedural 3D assembly for a hardware interface in local coordinates:
 * - Local Z = 0 sits flush against the outer skin of the enclosure face
 * - Local +Z points OUTWARD along the face normal
 * - Local X spans port widthMm, Local Y spans port heightMm
 */
function createInterfaceAssembly3D(iface: HardwareInterface, mats: PortMaterials): THREE.Group {
  const g = new THREE.Group();
  const iw = Math.max(0.08, iface.widthMm * SCALE_MM_TO_WORLD);
  const ih = Math.max(0.07, iface.heightMm * SCALE_MM_TO_WORLD);

  switch (iface.type) {
    case 'usb-c': {
      // 1. Chamfered brushed stainless steel outer collar seated slightly proud on shell surface
      const collarW = iw + 0.08;
      const collarH = ih + 0.08;
      const collarShape = createRoundedRectShape(collarW, collarH, collarH * 0.48);
      const collarGeo = new THREE.ExtrudeGeometry(collarShape, {
        depth: 0.026,
        bevelEnabled: true,
        bevelSize: 0.01,
        bevelThickness: 0.008,
        bevelSegments: 2,
      });
      const collar = new THREE.Mesh(collarGeo, mats.steelCollarMat);
      collar.position.z = 0.002;
      g.add(collar);

      // 2. Dark metallic inner shield lip
      const lipShape = createRoundedRectShape(iw + 0.015, ih + 0.015, (ih + 0.015) * 0.48);
      const lip = new THREE.Mesh(
        new THREE.ExtrudeGeometry(lipShape, { depth: 0.022, bevelEnabled: false }),
        mats.darkBezelMat,
      );
      lip.position.z = 0.016;
      g.add(lip);

      // 3. Deep matte-black interior cavity
      const cavW = Math.max(0.05, iw - 0.02);
      const cavH = Math.max(0.04, ih - 0.02);
      const cavShape = createRoundedRectShape(cavW, cavH, cavH * 0.48);
      const cavity = new THREE.Mesh(
        new THREE.ExtrudeGeometry(cavShape, { depth: 0.018, bevelEnabled: false }),
        mats.cavityMat,
      );
      cavity.position.z = 0.024;
      g.add(cavity);

      // 4. Precision center PCB contact tongue + gold pin strip
      const tongue = new THREE.Mesh(
        new THREE.BoxGeometry(cavW * 0.68, Math.max(0.024, cavH * 0.24), 0.022),
        mats.tongueMat,
      );
      tongue.position.z = 0.036;
      g.add(tongue);

      const goldStrip = new THREE.Mesh(
        new THREE.BoxGeometry(cavW * 0.56, Math.max(0.014, cavH * 0.13), 0.012),
        mats.goldPinMat,
      );
      goldStrip.position.z = 0.045;
      g.add(goldStrip);
      break;
    }

    case 'tf-slot': {
      // Chamfered brushed surround
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(iw + 0.06, ih + 0.06, 0.024),
        mats.steelCollarMat,
      );
      frame.position.z = 0.012;
      g.add(frame);

      // Crisp dark card slot slit
      const slitH = Math.max(0.036, ih * 0.48);
      const slit = new THREE.Mesh(
        new THREE.BoxGeometry(iw * 0.94, slitH, 0.016),
        mats.cavityMat,
      );
      slit.position.z = 0.024;
      g.add(slit);

      // Micro fingernail eject detent
      const notch = new THREE.Mesh(
        new THREE.BoxGeometry(iw * 0.28, Math.max(0.02, ih * 0.26), 0.014),
        mats.darkBezelMat,
      );
      notch.position.set(0, -slitH * 0.65, 0.023);
      g.add(notch);
      break;
    }

    case 'toggle-switch': {
      // Recessed stadium track bezel
      const trackOuter = createRoundedRectShape(iw + 0.06, ih + 0.06, (ih + 0.06) * 0.45);
      const bezel = new THREE.Mesh(
        new THREE.ExtrudeGeometry(trackOuter, { depth: 0.024, bevelEnabled: false }),
        mats.steelCollarMat,
      );
      bezel.position.z = 0.002;
      g.add(bezel);

      // Deep dark slide channel
      const trackInner = createRoundedRectShape(iw, ih, ih * 0.45);
      const channel = new THREE.Mesh(
        new THREE.ExtrudeGeometry(trackInner, { depth: 0.018, bevelEnabled: false }),
        mats.cavityMat,
      );
      channel.position.z = 0.016;
      g.add(channel);

      // Proud stepped slider actuator nub with 3 fine tactile grip ribs
      const nubW = iw * 0.44;
      const nubH = ih * 0.86;
      const nub = new THREE.Mesh(
        new THREE.BoxGeometry(nubW, nubH, 0.095),
        mats.accentMat,
      );
      nub.position.set(-iw * 0.2, 0, 0.068);
      g.add(nub);

      for (let r = -1; r <= 1; r++) {
        const rib = new THREE.Mesh(
          new THREE.BoxGeometry(Math.max(0.016, nubW * 0.14), nubH * 0.78, 0.016),
          mats.darkBezelMat,
        );
        rib.position.set(-iw * 0.2 + r * nubW * 0.24, 0, 0.118);
        g.add(rib);
      }
      break;
    }

    case 'button': {
      // Chamfered recessed collar bezel
      const collarShape = createRoundedRectShape(iw + 0.075, ih + 0.075, Math.min(iw, ih) * 0.42);
      const collar = new THREE.Mesh(
        new THREE.ExtrudeGeometry(collarShape, { depth: 0.028, bevelEnabled: false }),
        mats.darkBezelMat,
      );
      collar.position.z = 0.002;
      g.add(collar);

      // Clearance shadow ring
      const gapShape = createRoundedRectShape(iw + 0.02, ih + 0.02, Math.min(iw, ih) * 0.38);
      const gap = new THREE.Mesh(
        new THREE.ExtrudeGeometry(gapShape, { depth: 0.02, bevelEnabled: false }),
        mats.cavityMat,
      );
      gap.position.z = 0.018;
      g.add(gap);

      // Chamfered tactile button cap protruding crisply
      const capShape = createRoundedRectShape(
        Math.max(0.05, iw - 0.025),
        Math.max(0.05, ih - 0.025),
        Math.min(iw, ih) * 0.34,
      );
      const capGeo = new THREE.ExtrudeGeometry(capShape, {
        depth: 0.072,
        bevelEnabled: true,
        bevelSize: 0.014,
        bevelThickness: 0.018,
        bevelSegments: 2,
      });
      const cap = new THREE.Mesh(capGeo, mats.accentMat);
      cap.position.z = 0.022;
      g.add(cap);

      // Subtle tactile homing bar on top of button
      const tactileBar = new THREE.Mesh(
        new THREE.BoxGeometry(iw * 0.36, Math.max(0.014, ih * 0.14), 0.012),
        mats.steelCollarMat,
      );
      tactileBar.position.z = 0.114;
      g.add(tactileBar);
      break;
    }

    case 'dial': {
      const radius = Math.max(0.11, Math.min(iw, ih) * 0.52);
      const knobDepth = Math.max(0.13, Math.min(0.24, Math.max(iw, ih) * 0.42));

      // Stepped metallic base collar
      const baseCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.14, radius * 1.18, 0.036, 24),
        mats.darkBezelMat,
      );
      baseCollar.rotation.x = Math.PI / 2;
      baseCollar.position.z = 0.018;
      g.add(baseCollar);

      // Anodized rotary encoder barrel
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.96, radius, knobDepth, 24),
        mats.accentMat,
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = 0.032 + knobDepth / 2;
      g.add(barrel);

      // 16 CNC knurling grip ribs around circumference
      const ribCount = 16;
      const ribGeo = new THREE.BoxGeometry(0.018, 0.018, knobDepth * 0.78);
      for (let k = 0; k < ribCount; k++) {
        const angle = (k / ribCount) * Math.PI * 2;
        const rib = new THREE.Mesh(ribGeo, mats.darkBezelMat);
        rib.position.set(
          Math.cos(angle) * radius * 0.99,
          Math.sin(angle) * radius * 0.99,
          0.032 + knobDepth * 0.5,
        );
        rib.rotation.z = angle;
        g.add(rib);
      }

      // Chamfered top metallic cap + bright indicator pip
      const capTop = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.82, radius * 0.94, 0.022, 24),
        mats.steelCollarMat,
      );
      capTop.rotation.x = Math.PI / 2;
      capTop.position.z = 0.032 + knobDepth + 0.008;
      g.add(capTop);

      const dot = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.13, radius * 0.13, 0.014, 12),
        mats.cavityMat,
      );
      dot.rotation.x = Math.PI / 2;
      dot.position.set(radius * 0.45, radius * 0.35, 0.032 + knobDepth + 0.02);
      g.add(dot);
      break;
    }

    case 'pogo-pin': {
      // Recessed dark insulator oval housing + brushed rim
      const rimShape = createRoundedRectShape(iw + 0.06, ih + 0.06, (ih + 0.06) * 0.46);
      const rim = new THREE.Mesh(
        new THREE.ExtrudeGeometry(rimShape, { depth: 0.022, bevelEnabled: false }),
        mats.steelCollarMat,
      );
      rim.position.z = 0.002;
      g.add(rim);

      const insShape = createRoundedRectShape(iw, ih, ih * 0.46);
      const insulator = new THREE.Mesh(
        new THREE.ExtrudeGeometry(insShape, { depth: 0.02, bevelEnabled: false }),
        mats.cavityMat,
      );
      insulator.position.z = 0.014;
      g.add(insulator);

      // 4 protruding gold-plated spring contact pins with dome tips
      const pinCount = 4;
      const pinR = Math.max(0.022, Math.min(ih * 0.28, (iw / (pinCount * 2.4))));
      for (let i = 0; i < pinCount; i++) {
        const px = -iw * 0.34 + (i / (pinCount - 1)) * iw * 0.68;
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(pinR, pinR * 1.15, 0.038, 12),
          mats.goldPinMat,
        );
        shaft.rotation.x = Math.PI / 2;
        shaft.position.set(px, 0, 0.044);
        g.add(shaft);

        const tip = new THREE.Mesh(new THREE.SphereGeometry(pinR, 10, 8), mats.goldPinMat);
        tip.position.set(px, 0, 0.062);
        g.add(tip);
      }
      break;
    }

    case 'sensor-window': {
      // Outer metallic vent surround
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(iw + 0.05, ih + 0.05, 0.022),
        mats.darkBezelMat,
      );
      frame.position.z = 0.011;
      g.add(frame);

      // Deep dark acoustic/thermal cavity
      const cav = new THREE.Mesh(
        new THREE.BoxGeometry(iw, ih, 0.016),
        mats.cavityMat,
      );
      cav.position.z = 0.022;
      g.add(cav);

      // 5 precision parallel louver slats
      const slatCount = 5;
      const slatW = Math.max(0.016, iw * 0.065);
      for (let s = 1; s <= slatCount; s++) {
        const sx = -iw / 2 + (iw * s) / (slatCount + 1);
        const slat = new THREE.Mesh(
          new THREE.BoxGeometry(slatW, ih * 0.92, 0.016),
          mats.steelCollarMat,
        );
        slat.position.set(sx, 0, 0.031);
        g.add(slat);
      }
      break;
    }

    case 'reset-pin':
    case 'mic-hole': {
      const r = Math.max(0.038, Math.min(iw, ih) * 0.5);
      // Chamfered metallic counterbore ring
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.55, r * 1.65, 0.018, 16),
        mats.steelCollarMat,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.z = 0.009;
      g.add(ring);

      // Crisp matte-black bore
      const bore = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, 0.016, 16),
        mats.cavityMat,
      );
      bore.rotation.x = Math.PI / 2;
      bore.position.z = 0.018;
      g.add(bore);
      break;
    }

    case 'lanyard': {
      const rimShape = createRoundedRectShape(iw + 0.04, ih + 0.04, (ih + 0.04) * 0.45);
      const rim = new THREE.Mesh(
        new THREE.ExtrudeGeometry(rimShape, { depth: 0.022, bevelEnabled: false }),
        mats.darkBezelMat,
      );
      rim.position.z = 0.002;
      g.add(rim);

      const slotShape = createRoundedRectShape(iw, ih, ih * 0.45);
      const slot = new THREE.Mesh(
        new THREE.ExtrudeGeometry(slotShape, { depth: 0.018, bevelEnabled: false }),
        mats.cavityMat,
      );
      slot.position.z = 0.014;
      g.add(slot);

      // Stainless steel cross-pin anchor bar inside the eyelet
      const pinBar = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.max(0.018, ih * 0.16), Math.max(0.018, ih * 0.16), ih * 0.96, 12),
        mats.steelCollarMat,
      );
      pinBar.position.set(0, 0, 0.031);
      g.add(pinBar);
      break;
    }

    default: {
      const box = new THREE.Mesh(new THREE.BoxGeometry(iw, ih, 0.04), mats.darkBezelMat);
      box.position.z = 0.02;
      g.add(box);
    }
  }

  return g;
}

/**
 * Orient and seat an interface assembly strictly onto the outer skin of its enclosure face
 * using an exact right-handed orthonormal basis (eX = port width, eY = port height, eZ = outward normal).
 */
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

  let eX = new THREE.Vector3(1, 0, 0);
  let eY = new THREE.Vector3(0, 1, 0);
  let eZ = new THREE.Vector3(0, 0, 1);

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
      // Width runs along Y (device height), Height runs along Z (shell thickness), Normal = +X
      eX.set(0, 1, 0);
      eY.set(0, 0, 1);
      eZ.set(1, 0, 0);
      break;
    case 'left':
      assembly.position.set(-W / 2, ox, oy);
      // Width runs along Y (device height), Height runs along -Z (shell thickness), Normal = -X
      eX.set(0, 1, 0);
      eY.set(0, 0, -1);
      eZ.set(-1, 0, 0);
      break;
    case 'top':
      assembly.position.set(ox, H / 2, oy);
      // Width runs along +X, Height runs along -Z, Normal = +Y
      eX.set(1, 0, 0);
      eY.set(0, 0, -1);
      eZ.set(0, 1, 0);
      break;
    case 'bottom':
      assembly.position.set(ox, -H / 2, oy);
      // Width runs along +X, Height runs along +Z, Normal = -Y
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

function createReferenceObjectGroup(refType: ScaleReference, deviceWidthW: number, groundY: number): THREE.Group {
  const group = new THREE.Group();
  const offsetX = deviceWidthW / 2 + 1.15;

  if (refType === 'coin') {
    const radius = (25 / 2) * SCALE_MM_TO_WORLD;
    const thickness = 1.85 * SCALE_MM_TO_WORLD;
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.82,
      roughness: 0.24,
    });
    const coinGeo = new THREE.CylinderGeometry(radius, radius, thickness, 36);
    const coin = new THREE.Mesh(coinGeo, coinMat);
    coin.position.set(offsetX * 0.72, groundY + thickness / 2 + 0.02, 1.45);
    group.add(coin);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.84, 0.018, 8, 36),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(offsetX * 0.72, groundY + thickness + 0.024, 1.45);
    group.add(rim);
  } else if (refType === 'card') {
    const w = 85.6 * SCALE_MM_TO_WORLD;
    const h = 53.98 * SCALE_MM_TO_WORLD;
    const t = 0.76 * SCALE_MM_TO_WORLD;
    const shape = createRoundedRectShape(w, h, 3.18 * SCALE_MM_TO_WORLD);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const card = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.35,
        metalness: 0.25,
        transparent: true,
        opacity: 0.88,
      }),
    );
    card.position.set(0.5, groundY + 0.02, 2.3);
    group.add(card);

    const chip = new THREE.Mesh(
      new THREE.BoxGeometry(11 * SCALE_MM_TO_WORLD, 0.03, 9 * SCALE_MM_TO_WORLD),
      new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.88, roughness: 0.25 }),
    );
    chip.position.set(0.5 - w * 0.28, groundY + t + 0.03, 2.3 - h * 0.05);
    group.add(chip);
  } else if (refType === 'hand') {
    const handMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.65,
      metalness: 0.05,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const palmW = 82 * SCALE_MM_TO_WORLD;
    const palmH = 92 * SCALE_MM_TO_WORLD;
    const palmShape = createRoundedRectShape(palmW, palmH, 24 * SCALE_MM_TO_WORLD);
    const palmGeo = new THREE.ExtrudeGeometry(palmShape, {
      depth: 12 * SCALE_MM_TO_WORLD,
      bevelEnabled: true,
      bevelSize: 0.14,
      bevelThickness: 0.14,
      bevelSegments: 3,
    });
    palmGeo.rotateX(-Math.PI / 2);
    const palm = new THREE.Mesh(palmGeo, handMat);
    palm.position.set(0, groundY + 0.03, 0.4);
    group.add(palm);

    const fingerSpecs = [
      { x: -1.35, z: -2.9, len: 3.1, rad: 0.34 },
      { x: -0.45, z: -3.25, len: 3.55, rad: 0.36 },
      { x: 0.45, z: -3.1, len: 3.3, rad: 0.35 },
      { x: 1.32, z: -2.65, len: 2.65, rad: 0.31 },
    ];
    fingerSpecs.forEach((f) => {
      const cap = new THREE.Mesh(new THREE.CapsuleGeometry(f.rad, f.len, 6, 12), handMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(f.x, groundY + 0.38, f.z);
      group.add(cap);
    });
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 2.2, 6, 12), handMat);
    thumb.rotation.set(Math.PI / 2, 0, -0.55);
    thumb.position.set(2.55, groundY + 0.4, -0.35);
    group.add(thumb);
  }

  return group;
}

function disposeObject3D(obj: THREE.Object3D) {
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

function computeCameraPresetVector(
  preset: CameraPresetId,
  enclosure: EnclosureSpec,
  targetY: number,
  aspect = 1.2,
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const maxDim = Math.max(enclosure.widthMm, enclosure.heightMm, enclosure.thicknessMm * 1.8) * SCALE_MM_TO_WORLD;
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
      // Slightly angled from below-front so underside USB-C/pins are illuminated and unobstructed
      return { pos: new THREE.Vector3(dist * 0.22, targetY - dist * 0.96, dist * 0.44), target };
    case 'iso':
    default:
      return { pos: new THREE.Vector3(dist * 0.68, targetY + dist * 0.52, dist * 0.8), target };
  }
}

export const Viewport3D = forwardRef<Viewport3DHandle, Viewport3DProps>(function Viewport3D(
  {
    spec,
    issues,
    exploded,
    onExplodedChange,
    xray,
    onXrayChange,
    scaleReference,
    onScaleReferenceChange,
    compact = false,
  },
  ref,
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(Boolean(compact));
  const [activeCam, setActiveCam] = useState<CameraPresetId>('iso');

  useEffect(() => {
    setDockCollapsed(Boolean(compact));
  }, [compact]);

  // Refs shared with the single mounted WebGL lifecycle (never tearing down renderer on prop change)
  const explodedTargetRef = useRef(exploded);
  const explodedCurrentRef = useRef(exploded);
  const assemblyYRef = useRef(0);
  const layersRef = useRef<{
    topCover: THREE.Group | null;
    display: THREE.Group | null;
    pcb: THREE.Group | null;
    battery: THREE.Group | null;
    bottomCover: THREE.Group | null;
  }>({ topCover: null, display: null, pcb: null, battery: null, bottomCover: null });

  const cameraPresetTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    assemblyRoot: THREE.Group;
    referenceRoot: THREE.Group;
    shadowDisc: THREE.Mesh;
    requestRender: () => void;
    isSoftwareGl: boolean;
  } | null>(null);

  useEffect(() => {
    explodedTargetRef.current = exploded;
    engineRef.current?.requestRender();
  }, [exploded]);

  const applyCameraPreset = (preset: CameraPresetId) => {
    const eng = engineRef.current;
    if (!eng) return;
    setActiveCam(preset);
    const vec = computeCameraPresetVector(
      preset,
      spec.enclosure,
      assemblyYRef.current,
      eng.camera.aspect,
    );
    if (eng.isSoftwareGl) {
      eng.camera.position.copy(vec.pos);
      eng.controls.target.copy(vec.target);
      eng.controls.update();
      cameraPresetTargetRef.current = null;
    } else {
      cameraPresetTargetRef.current = vec;
    }
    eng.requestRender();
  };

  useImperativeHandle(ref, () => ({
    capturePng: () => {
      const eng = engineRef.current;
      if (!eng) return '';
      eng.renderer.render(eng.scene, eng.camera);
      return eng.renderer.domElement.toDataURL('image/png');
    },
    setCameraPreset: applyCameraPreset,
  }));

  // 1. Mount WebGLRenderer & Scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(200, container.clientWidth);
    const height = Math.max(200, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1219);
    scene.fog = new THREE.FogExp2(0x0d1219, 0.018);

    const aspect = width / height;
    const camera = new THREE.PerspectiveCamera(36, aspect, 0.1, 140);
    const zoomFactor = aspect < 1.0 ? 1 / Math.max(0.54, aspect) : 1.06;
    camera.position.set(5.2 * zoomFactor, 3.8 * zoomFactor, 6.4 * zoomFactor);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Studio reflection environment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // 4-point studio lighting rig (adds soft under-fill light so bottom-face ports read crisply!)
    const hemi = new THREE.HemisphereLight(0xd4e6ff, 0x334155, 0.92);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.55);
    keyLight.position.set(7, 11, 8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 30;
      keyLight.shadow.camera.left = -7;
      keyLight.shadow.camera.right = 7;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.78);
    rimLight.position.set(-8, 4, -7);
    scene.add(rimLight);

    const underFillLight = new THREE.DirectionalLight(0xcbd5e1, 0.55);
    underFillLight.position.set(2, -9, 5);
    scene.add(underFillLight);

    // Ground blueprint drafting grid + contact shadow disc
    const groundY = -1.95;
    const grid = new THREE.GridHelper(28, 28, 0x2563eb, 0x1a2434);
    grid.position.y = groundY;
    scene.add(grid);

    const shadowTex = createContactShadowTexture();
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(3.4, 36),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.5,
      }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = groundY + 0.015;
    scene.add(shadowDisc);

    const assemblyRoot = new THREE.Group();
    scene.add(assemblyRoot);
    const referenceRoot = new THREE.Group();
    scene.add(referenceRoot);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.4;
    controls.maxDistance = 22;
    controls.target.set(0, 0, 0);

    controls.addEventListener('start', () => {
      cameraPresetTargetRef.current = null;
    });

    // Coalesced on-demand renderer with software-WebGL afterDraw fenceSync pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function applyExplodedOffsets(t: number) {
      const L = layersRef.current;
      if (L.topCover) L.topCover.position.z = t * 2.25;
      if (L.display) L.display.position.z = t * 1.15;
      if (L.pcb) L.pcb.position.z = 0;
      if (L.battery) L.battery.position.z = -t * 1.1;
      if (L.bottomCover) L.bottomCover.position.z = -t * 2.2;
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const dt = Math.min(0.08, Math.max(0.004, (now - lastTime) / 1000));
        lastTime = now;

        let needsMoreFrames = false;

        const targetEx = explodedTargetRef.current;
        if (Math.abs(explodedCurrentRef.current - targetEx) > 0.002) {
          if (isSoftwareGl) {
            explodedCurrentRef.current = targetEx;
          } else {
            explodedCurrentRef.current = THREE.MathUtils.damp(
              explodedCurrentRef.current,
              targetEx,
              9,
              dt,
            );
            needsMoreFrames = true;
          }
          applyExplodedOffsets(explodedCurrentRef.current);
        } else {
          explodedCurrentRef.current = targetEx;
          applyExplodedOffsets(targetEx);
        }

        const camPreset = cameraPresetTargetRef.current;
        if (camPreset) {
          if (isSoftwareGl) {
            camera.position.copy(camPreset.pos);
            controls.target.copy(camPreset.target);
            cameraPresetTargetRef.current = null;
          } else {
            const alpha = 1 - Math.exp(-8 * dt);
            camera.position.lerp(camPreset.pos, alpha);
            controls.target.lerp(camPreset.target, alpha);
            if (camera.position.distanceTo(camPreset.pos) < 0.04) {
              camera.position.copy(camPreset.pos);
              controls.target.copy(camPreset.target);
              cameraPresetTargetRef.current = null;
            } else {
              needsMoreFrames = true;
            }
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMoreFrames) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(160, container.clientWidth);
      const h = Math.max(160, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    const onContextLost = (e: Event) => e.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    engineRef.current = {
      renderer,
      scene,
      camera,
      controls,
      assemblyRoot,
      referenceRoot,
      shadowDisc,
      requestRender,
      isSoftwareGl,
    };

    requestRender();

    return () => {
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      disposeObject3D(assemblyRoot);
      disposeObject3D(referenceRoot);
      shadowDisc.geometry.dispose();
      (shadowDisc.material as THREE.Material).dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
  }, []);

  // 2. Rebuild Parametric 3D Hardware Assembly whenever ProductSpec, X-Ray, Issues, or ScaleReference changes
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;

    disposeObject3D(eng.assemblyRoot);
    eng.assemblyRoot.clear();
    disposeObject3D(eng.referenceRoot);
    eng.referenceRoot.clear();

    const { enclosure, pcb, blocks, interfaces, ux } = spec;
    const W = enclosure.widthMm * SCALE_MM_TO_WORLD;
    const H = enclosure.heightMm * SCALE_MM_TO_WORLD;
    const T = enclosure.thicknessMm * SCALE_MM_TO_WORLD;
    const cornerR =
      enclosure.style === 'pebble-capsule'
        ? Math.min(enclosure.heightMm * 0.42, Math.max(enclosure.cornerRadiusMm, 12)) * SCALE_MM_TO_WORLD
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

    // --- LAYER 1: TOP COVER SHELL ---
    const topHalfDepth = Math.max(0.06, halfT - bevelSize);
    const topGeo = new THREE.ExtrudeGeometry(shellShape, {
      depth: topHalfDepth,
      bevelEnabled: true,
      bevelThickness: bevelSize,
      bevelSize,
      bevelSegments,
    });
    const topMesh = new THREE.Mesh(topGeo, topShellMat);
    // Align exact outer front skin at +shellSurfaceZ
    topMesh.position.z = shellSurfaceZ - (topHalfDepth + bevelSize);
    topMesh.castShadow = !eng.isSoftwareGl && !xray;
    topMesh.receiveShadow = !eng.isSoftwareGl;
    topCoverGroup.add(topMesh);

    // Subtle INSET parting reveal groove for split-shell style (never protrudes past W/H so ports stay crisp!)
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

    // Layered glass screen window bezel + active CanvasTexture screen on front face
    const displayBlock = blocks.find((b) => b.category === 'display');
    if (displayBlock) {
      const dw = displayBlock.widthMm * SCALE_MM_TO_WORLD;
      const dh = displayBlock.heightMm * SCALE_MM_TO_WORLD;
      const dx = displayBlock.xMm * SCALE_MM_TO_WORLD;
      const dy = displayBlock.yMm * SCALE_MM_TO_WORLD;

      // Outer chamfered anodized metallic trim ring around screen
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

      // Glossy dark cover glass lens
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

      // Actual active UI screen surface
      const screenTex = createScreenCanvasTexture(spec, eng.renderer.capabilities.getMaxAnisotropy());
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

      // Display internal module on Layer 2
      const dispModule = new THREE.Mesh(
        new THREE.BoxGeometry(dw, dh, Math.max(0.05, displayBlock.thicknessMm * SCALE_MM_TO_WORLD)),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.1 }),
      );
      dispModule.position.set(dx, dy, halfT * 0.48);
      displayGroup.add(dispModule);

      // FPC flex ribbon detail
      const fpc = new THREE.Mesh(
        new THREE.BoxGeometry(dw * 0.25, 0.25, 0.02),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.35 }),
      );
      fpc.position.set(dx, dy - dh * 0.48, halfT * 0.42);
      displayGroup.add(fpc);
    }

    // Status LED jewel with brushed micro-ring on front face
    if (ux.led) {
      const ledCtrl = ux.controls.find((c) => c.type === 'led');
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

    // --- LAYER 3: PCB SPATIAL SKETCH BOARD + PCB-TOP BLOCKS ---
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

    // PCB mounting holes (copper annular rings)
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.85, roughness: 0.28 });
    pcb.mountingHoles.forEach((h) => {
      const r = (h.diameterMm / 2) * SCALE_MM_TO_WORLD;
      const holeRing = new THREE.Mesh(new THREE.RingGeometry(r, r * 1.45, 20), ringMat);
      holeRing.position.set(h.xMm * SCALE_MM_TO_WORLD, h.yMm * SCALE_MM_TO_WORLD, pcbT / 2 + 0.008);
      pcbGroup.add(holeRing);
    });

    // PCB Keepout zones
    pcb.keepoutZones.forEach((kz) => {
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

    // Place internal physical blocks into their corresponding layer groups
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
        (blk.zLayer === 'pcb-bottom' ? batteryGroup : blk.zLayer === 'bottom-cover' ? bottomCoverGroup : pcbGroup).add(
          wire,
        );
      }
    });

    // --- LAYER 5: BOTTOM COVER SHELL + REAR CORNER FASTENER DETAILS ---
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
    bottomMesh.castShadow = !eng.isSoftwareGl && !xray;
    bottomMesh.receiveShadow = !eng.isSoftwareGl;
    bottomCoverGroup.add(bottomMesh);

    // 4 subtle recessed rear CNC fastener bosses / anti-slip feet near back corners
    const footInsetX = Math.max(0.25, W / 2 - Math.max(cornerR * 0.85, 0.45));
    const footInsetY = Math.max(0.25, H / 2 - Math.max(cornerR * 0.85, 0.45));
    const cornerCoords: [number, number][] = [
      [-footInsetX, -footInsetY],
      [footInsetX, -footInsetY],
      [-footInsetX, footInsetY],
      [footInsetX, footInsetY],
    ];
    cornerCoords.forEach(([fx, fy]) => {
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

    // --- HIGH-GRANULARITY PROCEDURAL 3D INTERFACES ON ALL 6 FACES ---
    const smdShellMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.3,
      metalness: 0.85,
    });

    interfaces.forEach((iface) => {
      const assembly = createStandardInterface3D(iface, portMats, SCALE_MM_TO_WORLD);
      placeInterfaceOnEnclosure(assembly, iface, enclosure, W, H, shellSurfaceZ);

      // Attach exterior bezel/cap directly to the host outer shell so it is 100% crisp and flush!
      const hostGroup = iface.face === 'back' ? bottomCoverGroup : topCoverGroup;
      hostGroup.add(assembly);

      // For PCB-edge-bound ports, ALSO render the internal tin-plated SMD connector housing on pcbGroup
      // so Exploded View reveals both the enclosure cutout bezel AND the internal PCB receptacle!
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

    eng.assemblyRoot.add(bottomCoverGroup, batteryGroup, pcbGroup, displayGroup, topCoverGroup);

    // Position assembly neatly above drafting grid
    const assemblyY = Math.max(-0.25, -1.95 + H * 0.56);
    assemblyYRef.current = assemblyY;
    eng.assemblyRoot.position.y = assemblyY;
    eng.controls.target.y = assemblyY;
    eng.shadowDisc.scale.setScalar(Math.max(0.85, W * 0.44));

    layersRef.current = {
      topCover: topCoverGroup,
      display: displayGroup,
      pcb: pcbGroup,
      battery: batteryGroup,
      bottomCover: bottomCoverGroup,
    };

    const curEx = explodedCurrentRef.current;
    topCoverGroup.position.z = curEx * 2.25;
    displayGroup.position.z = curEx * 1.15;
    batteryGroup.position.z = -curEx * 1.1;
    bottomCoverGroup.position.z = -curEx * 2.2;

    if (scaleReference !== 'none') {
      const refGroup = createReferenceObjectGroup(scaleReference, W, -1.95);
      eng.referenceRoot.add(refGroup);
    }

    eng.requestRender();
  }, [spec, xray, issues, scaleReference]);

  const errorCount = issues.filter((i) => i.severity === 'error').length;

  const camButtons: { id: CameraPresetId; label: string }[] = [
    { id: 'iso', label: '等轴' },
    { id: 'front', label: '正' },
    { id: 'back', label: '背' },
    { id: 'left', label: '左' },
    { id: 'right', label: '右' },
    { id: 'top', label: '顶' },
    { id: 'bottom', label: '底' },
  ];

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#0D1219] select-none"
      data-testid="viewport-3d"
      data-exploded={exploded.toFixed(2)}
      data-xray={xray ? 'true' : 'false'}
      data-scale-ref={scaleReference}
      data-camera-preset={activeCam}
    >
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Unified Top HUD Bar (flex wrap prevents any overlap between spec label & 6-face camera bar) */}
      <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-10 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 text-xs text-slate-300 bg-[#151921]/92 border border-[#262E3D] rounded-md px-2 py-1">
          <span className="font-medium text-slate-100 whitespace-nowrap">
            {compact ? '3D' : '3D 参数化外壳'}
          </span>
          <span className="text-slate-500">·</span>
          <span className="font-mono-tabular text-slate-300 whitespace-nowrap">
            {spec.enclosure.widthMm}×{spec.enclosure.heightMm}×{spec.enclosure.thicknessMm}mm
          </span>
          {!compact && (
            <>
              <span className="text-slate-500">·</span>
              <span className="font-mono-tabular text-blue-300 whitespace-nowrap">
                {spec.interfaces.length} 口
              </span>
            </>
          )}
          {errorCount > 0 && (
            <>
              <span className="text-slate-500">·</span>
              <span className="text-red-400 font-medium whitespace-nowrap">{errorCount} 处干涉</span>
            </>
          )}
        </div>

        {/* 6-Face Camera Inspector Bar */}
        <div
          className="pointer-events-auto flex items-center gap-0.5 bg-[#151921]/95 border border-[#262E3D] rounded-md p-0.5 text-[11px]"
          role="group"
          aria-label="3D 六面视角快速切换"
        >
          {camButtons.map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => applyCameraPreset(cam.id)}
              aria-label={`切换到${cam.label}视角`}
              className={`px-1.5 py-0.5 rounded transition-colors whitespace-nowrap shrink-0 ${
                activeCam === cam.id
                  ? 'bg-blue-600 text-white font-medium'
                  : 'text-slate-400 hover:text-white hover:bg-[#1C222D]'
              }`}
            >
              {cam.label}
            </button>
          ))}
          <button
            type="button"
            aria-label="重置 3D 视角与爆炸状态"
            onClick={() => {
              onExplodedChange(0);
              onXrayChange(false);
              applyCameraPreset('iso');
            }}
            className="ml-0.5 p-1 text-slate-400 hover:text-white hover:bg-[#1C222D] rounded shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock (no backdrop-blur over WebGL!) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[96%]">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          aria-label={dockCollapsed ? '展开 3D 控制栏' : '收起 3D 控制栏'}
          className="mb-1 flex items-center gap-1 px-2.5 py-0.5 text-[11px] text-slate-300 bg-[#151921] hover:bg-[#1C222D] border border-[#262E3D] rounded-t-md transition-colors whitespace-nowrap"
        >
          {dockCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          <span>{dockCollapsed ? '展开控制' : '收起控制'}</span>
        </button>

        {!dockCollapsed && (
          <div className="flex flex-wrap items-center justify-center gap-2.5 px-3 py-2 bg-[#151921]/95 border border-[#262E3D] rounded-lg shadow-lg text-xs">
            {/* Exploded View Slider */}
            <label className="flex items-center gap-2 text-slate-300 whitespace-nowrap">
              <Layers className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>爆炸图</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(exploded * 100)}
                onChange={(e) => onExplodedChange(Number(e.target.value) / 100)}
                aria-label="爆炸视图展开比例"
                className="w-20 accent-blue-500 cursor-pointer"
              />
              <span className="font-mono-tabular w-8 text-right text-slate-400">
                {Math.round(exploded * 100)}%
              </span>
            </label>

            <span className="h-4 w-px bg-[#262E3D]" aria-hidden="true" />

            {/* X-Ray Toggle */}
            <button
              type="button"
              onClick={() => onXrayChange(!xray)}
              aria-pressed={xray}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors whitespace-nowrap ${
                xray
                  ? 'bg-blue-500/20 border-blue-500/60 text-blue-200'
                  : 'bg-[#1C222D] border-[#262E3D] text-slate-300 hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>X 光透视</span>
            </button>

            {!compact && <span className="h-4 w-px bg-[#262E3D]" aria-hidden="true" />}

            {/* Physical Scale Reference Switcher */}
            <div className="flex items-center gap-1" role="group" aria-label="物理尺度参照物">
              <Ruler className="w-3.5 h-3.5 text-slate-400 mr-0.5 shrink-0" />
              {(
                [
                  { id: 'none', label: '无参照' },
                  { id: 'coin', label: '1元硬币' },
                  { id: 'card', label: '信用卡' },
                  { id: 'hand', label: '手掌' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onScaleReferenceChange(item.id)}
                  className={`px-2 py-1 rounded text-[11px] transition-colors whitespace-nowrap ${
                    scaleReference === item.id
                      ? 'bg-blue-600 text-white font-medium'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-[#1C222D]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
