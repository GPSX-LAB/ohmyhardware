import * as THREE from 'three';
import type { HardwareInterface, PhysicalBlock } from '../types/spec';
import {
  resolveBlockRenderKind,
  resolveInterfaceRenderKind,
  type PeripheralPackageKind,
  type StandardPartSpec,
} from './standardPartsLibrary';

export const STANDARD_PART_SCALE = 0.05; // 100mm -> 5 world units (matches hardware3DBuilder)

export interface StandardPartMaterials {
  cavityMat: THREE.MeshStandardMaterial;
  steelCollarMat: THREE.MeshStandardMaterial;
  darkBezelMat: THREE.MeshStandardMaterial;
  goldPinMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  tongueMat: THREE.MeshStandardMaterial;
  usbBlueMat: THREE.MeshStandardMaterial;
  ptfeWhiteMat: THREE.MeshStandardMaterial;
  ledGreenMat: THREE.MeshStandardMaterial;
  ledAmberMat: THREE.MeshStandardMaterial;
  kaptonMat: THREE.MeshStandardMaterial;
  foilSilverMat: THREE.MeshStandardMaterial;
  pcbGreenMat: THREE.MeshStandardMaterial;
}

export function createStandardPartMaterials(accentColor = '#3B82F6'): StandardPartMaterials {
  return {
    cavityMat: new THREE.MeshStandardMaterial({
      color: 0x05070c,
      roughness: 0.96,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    steelCollarMat: new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.9,
    }),
    darkBezelMat: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.44,
      metalness: 0.42,
    }),
    goldPinMat: new THREE.MeshStandardMaterial({
      color: 0xf5c242,
      roughness: 0.16,
      metalness: 0.95,
    }),
    accentMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentColor),
      roughness: 0.34,
      metalness: 0.26,
    }),
    tongueMat: new THREE.MeshStandardMaterial({
      color: 0x2a3342,
      roughness: 0.52,
      metalness: 0.25,
    }),
    usbBlueMat: new THREE.MeshStandardMaterial({
      color: 0x1d6fe8,
      roughness: 0.38,
      metalness: 0.1,
    }),
    ptfeWhiteMat: new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.55,
      metalness: 0.02,
    }),
    ledGreenMat: new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: new THREE.Color(0x10b981),
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
    ledAmberMat: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 0.75,
      roughness: 0.2,
    }),
    kaptonMat: new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.32,
      metalness: 0.15,
    }),
    foilSilverMat: new THREE.MeshStandardMaterial({
      color: 0x9aa5b4,
      roughness: 0.3,
      metalness: 0.72,
    }),
    pcbGreenMat: new THREE.MeshStandardMaterial({
      color: 0x156547,
      roughness: 0.48,
      metalness: 0.18,
    }),
  };
}

export function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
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

/**
 * True asymmetrical HDMI Type-A / Type-D trapezoidal D-Shape outline (45° bottom corner chamfers).
 */
export function createHdmiTrapezoidShape(width: number, height: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const cut = Math.min(width * 0.15, height * 0.38);
  const topR = Math.min(width * 0.05, height * 0.12);

  s.moveTo(-hw + cut, -hh);
  s.lineTo(hw - cut, -hh);
  s.lineTo(hw, -hh + cut);
  s.lineTo(hw, hh - topR);
  s.quadraticCurveTo(hw, hh, hw - topR, hh);
  s.lineTo(-hw + topR, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - topR);
  s.lineTo(-hw, -hh + cut);
  s.closePath();
  return s;
}

/**
 * Standardized Three.js 3D enclosure-face assembly for all 17 hardware interface types.
 * Local coordinate convention:
 * - X: horizontal along face
 * - Y: vertical/thickness along face
 * - +Z: outward normal pointing out of the enclosure face (Z=0 sits flush on the shell surface)
 */
export function createStandardInterface3D(
  iface: HardwareInterface,
  mats: StandardPartMaterials,
  scale = STANDARD_PART_SCALE,
): THREE.Group {
  const g = new THREE.Group();
  const renderKind = resolveInterfaceRenderKind(iface);
  const iw = Math.max(0.08, iface.widthMm * scale);
  const ih = Math.max(0.07, iface.heightMm * scale);
  const u = scale / STANDARD_PART_SCALE;

  switch (renderKind) {
    case 'usb-c': {
      const collarW = iw + 0.09 * u;
      const collarH = ih + 0.09 * u;
      const collarShape = createRoundedRectShape(collarW, collarH, collarH * 0.48);
      const collarGeo = new THREE.ExtrudeGeometry(collarShape, {
        depth: 0.03 * u,
        bevelEnabled: true,
        bevelSize: 0.012 * u,
        bevelThickness: 0.009 * u,
        bevelSegments: 2,
      });
      const collar = new THREE.Mesh(collarGeo, mats.steelCollarMat);
      collar.position.z = 0.002 * u;
      g.add(collar);

      const cavW = Math.max(0.05, iw * 0.88);
      const cavH = Math.max(0.04, ih * 0.78);
      const cavShape = createRoundedRectShape(cavW, cavH, cavH * 0.48);
      const cavity = new THREE.Mesh(
        new THREE.ExtrudeGeometry(cavShape, { depth: 0.02 * u, bevelEnabled: false }),
        mats.cavityMat,
      );
      cavity.position.z = 0.026 * u;
      g.add(cavity);

      const tongue = new THREE.Mesh(
        new THREE.BoxGeometry(cavW * 0.74, Math.max(0.024 * u, cavH * 0.28), 0.026 * u),
        mats.tongueMat,
      );
      tongue.position.z = 0.038 * u;
      g.add(tongue);

      const goldStrip = new THREE.Mesh(
        new THREE.BoxGeometry(cavW * 0.62, Math.max(0.015 * u, cavH * 0.16), 0.014 * u),
        mats.goldPinMat,
      );
      goldStrip.position.z = 0.049 * u;
      g.add(goldStrip);
      break;
    }

    case 'usb-a': {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(iw + 0.1 * u, ih + 0.1 * u, 0.038 * u),
        mats.steelCollarMat,
      );
      frame.position.z = 0.019 * u;
      g.add(frame);

      const cavity = new THREE.Mesh(
        new THREE.BoxGeometry(iw * 0.88, ih * 0.84, 0.026 * u),
        mats.cavityMat,
      );
      cavity.position.z = 0.032 * u;
      g.add(cavity);

      // Iconic USB 3.0 Blue tongue shifted toward upper half
      const tongueH = Math.max(0.04 * u, ih * 0.34);
      const tongue = new THREE.Mesh(
        new THREE.BoxGeometry(iw * 0.82, tongueH, 0.034 * u),
        mats.usbBlueMat,
      );
      tongue.position.set(0, ih * 0.17, 0.044 * u);
      g.add(tongue);

      for (let i = 0; i < 4; i++) {
        const px = -iw * 0.28 + (i / 3) * iw * 0.56;
        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(iw * 0.09, tongueH * 0.38, 0.016 * u),
          mats.goldPinMat,
        );
        pad.position.set(px, ih * 0.17 - tongueH * 0.35, 0.056 * u);
        g.add(pad);
      }
      break;
    }

    case 'hdmi':
    case 'micro-hdmi': {
      // Authentic asymmetrical bottom-chamfered HDMI D-shape stainless shield
      const outerShape = createHdmiTrapezoidShape(iw + 0.12 * u, ih + 0.11 * u);
      const outer = new THREE.Mesh(
        new THREE.ExtrudeGeometry(outerShape, {
          depth: 0.032 * u,
          bevelEnabled: true,
          bevelSize: 0.012 * u,
          bevelThickness: 0.009 * u,
          bevelSegments: 2,
        }),
        mats.steelCollarMat,
      );
      outer.position.z = 0.002 * u;
      g.add(outer);

      const innerShape = createHdmiTrapezoidShape(Math.max(0.06, iw * 0.84), Math.max(0.05, ih * 0.78));
      const cavity = new THREE.Mesh(
        new THREE.ExtrudeGeometry(innerShape, { depth: 0.02 * u, bevelEnabled: false }),
        mats.cavityMat,
      );
      cavity.position.z = 0.028 * u;
      g.add(cavity);

      // Center insulating wafer tongue
      const tongue = new THREE.Mesh(
        new THREE.BoxGeometry(iw * 0.68, Math.max(0.026 * u, ih * 0.24), 0.024 * u),
        mats.foilSilverMat,
      );
      tongue.position.set(0, ih * 0.06, 0.042 * u);
      g.add(tongue);

      // Bright gold 19-pin contact strip
      const pinCount = renderKind === 'hdmi' ? 9 : 6;
      const pinW = Math.max(0.018 * u, (iw * 0.6) / (pinCount * 1.7));
      for (let i = 0; i < pinCount; i++) {
        const px = -iw * 0.28 + (i / (pinCount - 1)) * iw * 0.56;
        const pin = new THREE.Mesh(
          new THREE.BoxGeometry(pinW, Math.max(0.022 * u, ih * 0.18), 0.014 * u),
          mats.goldPinMat,
        );
        pin.position.set(px, ih * 0.06, 0.052 * u);
        g.add(pin);
      }
      break;
    }

    case 'rj45': {
      // Full shielded 8P8C RJ45 housing with top latch notch + 8 gold spring pins + dual LEDs
      const shield = new THREE.Mesh(
        new THREE.BoxGeometry(iw + 0.1 * u, ih + 0.1 * u, 0.044 * u),
        mats.steelCollarMat,
      );
      shield.position.z = 0.022 * u;
      g.add(shield);

      const cavW = iw * 0.82;
      const cavH = ih * 0.68;
      const cavity = new THREE.Mesh(
        new THREE.BoxGeometry(cavW, cavH, 0.028 * u),
        mats.cavityMat,
      );
      cavity.position.set(0, -ih * 0.08, 0.038 * u);
      g.add(cavity);

      // Characteristic top latch T-notch
      const notch = new THREE.Mesh(
        new THREE.BoxGeometry(cavW * 0.42, ih * 0.26, 0.028 * u),
        mats.cavityMat,
      );
      notch.position.set(0, ih * 0.28, 0.039 * u);
      g.add(notch);

      // 8 slanted gold contact springs along bottom edge
      for (let i = 0; i < 8; i++) {
        const px = -cavW * 0.34 + (i / 7) * cavW * 0.68;
        const pin = new THREE.Mesh(
          new THREE.BoxGeometry(Math.max(0.016 * u, cavW * 0.048), cavH * 0.3, 0.02 * u),
          mats.goldPinMat,
        );
        pin.position.set(px, -cavH * 0.36, 0.052 * u);
        pin.rotation.x = -0.35;
        g.add(pin);
      }

      // Dual top-corner link/activity LED light pipes (Green & Amber) proud of front shield
      const ledW = Math.max(0.06 * u, iw * 0.17);
      const ledH = Math.max(0.04 * u, ih * 0.12);
      const greenLed = new THREE.Mesh(new THREE.BoxGeometry(ledW, ledH, 0.026 * u), mats.ledGreenMat);
      greenLed.position.set(-iw * 0.34, ih * 0.35, 0.046 * u);
      g.add(greenLed);

      const amberLed = new THREE.Mesh(new THREE.BoxGeometry(ledW, ledH, 0.026 * u), mats.ledAmberMat);
      amberLed.position.set(iw * 0.34, ih * 0.35, 0.046 * u);
      g.add(amberLed);
      break;
    }

    case 'audio-35': {
      // JEITA 3.5mm TRS stereo jack with circular stepped nickel collar
      const r = Math.max(0.11 * u, Math.min(iw, ih) * 0.5);
      const outerCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.12, r * 1.18, 0.06 * u, 24),
        mats.steelCollarMat,
      );
      outerCollar.rotation.x = Math.PI / 2;
      outerCollar.position.z = 0.03 * u;
      g.add(outerCollar);

      const innerRing = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.034 * u, 24),
        mats.darkBezelMat,
      );
      innerRing.rotation.x = Math.PI / 2;
      innerRing.position.z = 0.048 * u;
      g.add(innerRing);

      const bore = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.024 * u, 20),
        mats.cavityMat,
      );
      bore.rotation.x = Math.PI / 2;
      bore.position.z = 0.06 * u;
      g.add(bore);

      const sleeveLip = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.64, r * 0.08, 10, 20),
        mats.goldPinMat,
      );
      sleeveLip.position.z = 0.064 * u;
      g.add(sleeveLip);
      break;
    }

    case 'dc-jack': {
      // DC-005 5.5x2.1mm Barrel Jack with solid center pin
      const boxOuter = new THREE.Mesh(
        new THREE.BoxGeometry(iw + 0.06 * u, ih + 0.06 * u, 0.034 * u),
        mats.darkBezelMat,
      );
      boxOuter.position.z = 0.017 * u;
      g.add(boxOuter);

      const r = Math.max(0.14 * u, Math.min(iw, ih) * 0.42);
      const metalRing = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.06, r * 1.08, 0.038 * u, 24),
        mats.steelCollarMat,
      );
      metalRing.rotation.x = Math.PI / 2;
      metalRing.position.z = 0.028 * u;
      g.add(metalRing);

      const cavity = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.82, r * 0.82, 0.03 * u, 24),
        mats.cavityMat,
      );
      cavity.rotation.x = Math.PI / 2;
      cavity.position.z = 0.038 * u;
      g.add(cavity);

      // Iconic 2.1mm solid center pin
      const centerPin = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.28, r * 0.28, 0.072 * u, 16),
        mats.steelCollarMat,
      );
      centerPin.rotation.x = Math.PI / 2;
      centerPin.position.z = 0.044 * u;
      g.add(centerPin);
      break;
    }

    case 'sma': {
      // MIL-STD-348 SMA-J Gold Hex Flange + 9.5mm Threaded Coax Barrel + White PTFE + Gold Pin
      const r = Math.max(0.15 * u, Math.min(iw, ih) * 0.46);
      const flangeDepth = 0.11 * u;
      const hexFlange = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.28, r * 1.28, flangeDepth, 6),
        mats.goldPinMat,
      );
      hexFlange.rotation.x = Math.PI / 2;
      hexFlange.position.z = flangeDepth / 2;
      g.add(hexFlange);

      const barrelLen = 9.0 * scale;
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.78, r * 0.78, barrelLen, 24),
        mats.goldPinMat,
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = flangeDepth + barrelLen / 2;
      g.add(barrel);

      // Authentic thread ribs along barrel
      const threadCount = 5;
      for (let t = 0; t < threadCount; t++) {
        const threadRing = new THREE.Mesh(
          new THREE.TorusGeometry(r * 0.8, r * 0.06, 8, 20),
          mats.goldPinMat,
        );
        threadRing.position.z = flangeDepth + barrelLen * (0.18 + (t / (threadCount - 1)) * 0.68);
        g.add(threadRing);
      }

      // White PTFE insulator ring
      const ptfe = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.56, r * 0.56, 0.025 * u, 20),
        mats.ptfeWhiteMat,
      );
      ptfe.rotation.x = Math.PI / 2;
      ptfe.position.z = flangeDepth + barrelLen - 0.004 * u;
      g.add(ptfe);

      // Center socket bore
      const bore = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.18, r * 0.18, 0.028 * u, 12),
        mats.cavityMat,
      );
      bore.rotation.x = Math.PI / 2;
      bore.position.z = flangeDepth + barrelLen + 0.002 * u;
      g.add(bore);
      break;
    }

    case 'tf-slot': {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(iw + 0.06, ih + 0.06, 0.024),
        mats.steelCollarMat,
      );
      frame.position.z = 0.012;
      g.add(frame);

      const slitH = Math.max(0.036, ih * 0.48);
      const slit = new THREE.Mesh(
        new THREE.BoxGeometry(iw * 0.94, slitH, 0.016),
        mats.cavityMat,
      );
      slit.position.z = 0.024;
      g.add(slit);

      // Finger thumbnail push-push notch
      const notch = new THREE.Mesh(
        new THREE.BoxGeometry(iw * 0.28, Math.max(0.02, ih * 0.26), 0.014),
        mats.darkBezelMat,
      );
      notch.position.set(0, -slitH * 0.65, 0.023);
      g.add(notch);
      break;
    }

    case 'toggle-switch': {
      const trackOuter = createRoundedRectShape(iw + 0.06, ih + 0.06, (ih + 0.06) * 0.45);
      const bezel = new THREE.Mesh(
        new THREE.ExtrudeGeometry(trackOuter, { depth: 0.024, bevelEnabled: false }),
        mats.steelCollarMat,
      );
      bezel.position.z = 0.002;
      g.add(bezel);

      const trackInner = createRoundedRectShape(iw, ih, ih * 0.45);
      const channel = new THREE.Mesh(
        new THREE.ExtrudeGeometry(trackInner, { depth: 0.018, bevelEnabled: false }),
        mats.cavityMat,
      );
      channel.position.z = 0.016;
      g.add(channel);

      const nubW = iw * 0.44;
      const nubH = ih * 0.86;
      const nub = new THREE.Mesh(new THREE.BoxGeometry(nubW, nubH, 0.095), mats.accentMat);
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
      const collarShape = createRoundedRectShape(iw + 0.075, ih + 0.075, Math.min(iw, ih) * 0.42);
      const collar = new THREE.Mesh(
        new THREE.ExtrudeGeometry(collarShape, { depth: 0.028, bevelEnabled: false }),
        mats.darkBezelMat,
      );
      collar.position.z = 0.002;
      g.add(collar);

      const gapShape = createRoundedRectShape(iw + 0.02, ih + 0.02, Math.min(iw, ih) * 0.38);
      const gap = new THREE.Mesh(
        new THREE.ExtrudeGeometry(gapShape, { depth: 0.02, bevelEnabled: false }),
        mats.cavityMat,
      );
      gap.position.z = 0.018;
      g.add(gap);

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
      const knobDepth = Math.max(0.13, Math.min(0.28, Math.max(iw, ih) * 0.42));

      const baseCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.14, radius * 1.18, 0.036, 24),
        mats.darkBezelMat,
      );
      baseCollar.rotation.x = Math.PI / 2;
      baseCollar.position.z = 0.018;
      g.add(baseCollar);

      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.96, radius, knobDepth, 24),
        mats.accentMat,
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = 0.032 + knobDepth / 2;
      g.add(barrel);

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
      const rimShape = createRoundedRectShape(iw + 0.06, ih + 0.06, Math.min(iw, ih) * 0.32);
      const rim = new THREE.Mesh(
        new THREE.ExtrudeGeometry(rimShape, { depth: 0.022, bevelEnabled: false }),
        mats.steelCollarMat,
      );
      rim.position.z = 0.002;
      g.add(rim);

      const insShape = createRoundedRectShape(iw, ih, Math.min(iw, ih) * 0.3);
      const insulator = new THREE.Mesh(
        new THREE.ExtrudeGeometry(insShape, { depth: 0.02, bevelEnabled: false }),
        mats.cavityMat,
      );
      insulator.position.z = 0.014;
      g.add(insulator);

      // Dual-row for tall probe headers (e.g. 12-Pin 20x8mm), single row otherwise
      const rows = iface.heightMm >= 6.5 ? 2 : 1;
      const cols = iw > 0.7 ? 6 : 4;
      const pinR = Math.max(0.018, Math.min((ih / rows) * 0.24, iw / (cols * 2.7)));
      for (let r = 0; r < rows; r++) {
        const py = rows === 1 ? 0 : (r === 0 ? -ih * 0.2 : ih * 0.2);
        for (let i = 0; i < cols; i++) {
          const px = -iw * 0.37 + (i / (cols - 1)) * iw * 0.74;
          const shaft = new THREE.Mesh(
            new THREE.CylinderGeometry(pinR, pinR * 1.15, 0.038, 12),
            mats.goldPinMat,
          );
          shaft.rotation.x = Math.PI / 2;
          shaft.position.set(px, py, 0.044);
          g.add(shaft);

          const tip = new THREE.Mesh(new THREE.SphereGeometry(pinR, 10, 8), mats.goldPinMat);
          tip.position.set(px, py, 0.062);
          g.add(tip);
        }
      }
      break;
    }

    case 'sensor-window': {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(iw + 0.05, ih + 0.05, 0.022),
        mats.darkBezelMat,
      );
      frame.position.z = 0.011;
      g.add(frame);

      const cav = new THREE.Mesh(new THREE.BoxGeometry(iw, ih, 0.016), mats.cavityMat);
      cav.position.z = 0.022;
      g.add(cav);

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
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.55, r * 1.65, 0.018, 16),
        mats.steelCollarMat,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.z = 0.009;
      g.add(ring);

      const bore = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.016, 16), mats.cavityMat);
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

      const pinBar = new THREE.Mesh(
        new THREE.CylinderGeometry(
          Math.max(0.018, ih * 0.16),
          Math.max(0.018, ih * 0.16),
          ih * 0.96,
          12,
        ),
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
 * Standardized multi-part Three.js 3D assembly for internal PCB/chassis peripheral modules
 * (ESP32-S3 WROOM, QFN SoC, LiPo Pouch, 18650 Cell, Cavity Speaker, MagSafe Ring, Coin LRA, Displays).
 * Local origin is centered at (0, 0, 0) with bounding size (bw, bh, bt).
 */
export function createStandardPeripheral3D(
  blk: PhysicalBlock,
  mats: StandardPartMaterials,
  options: { isColliding?: boolean; scale?: number } = {},
): THREE.Group {
  const scale = options.scale ?? STANDARD_PART_SCALE;
  const isColliding = options.isColliding ?? false;
  const bw = blk.widthMm * scale;
  const bh = blk.heightMm * scale;
  const bt = Math.max(0.05, blk.thicknessMm * scale);
  const pkgKind: PeripheralPackageKind = resolveBlockRenderKind(blk);
  const g = new THREE.Group();

  const collideMat = isColliding
    ? new THREE.MeshStandardMaterial({
        color: 0xef4444,
        roughness: 0.45,
        metalness: 0.25,
        emissive: new THREE.Color(0x991b1b),
        emissiveIntensity: 0.55,
      })
    : null;

  switch (pkgKind) {
    case 'esp32-wroom': {
      // Dark carrier PCB base
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, bt * 0.32),
        collideMat || mats.darkBezelMat,
      );
      base.position.z = -bt * 0.34;
      g.add(base);

      // Brushed metal RF shield can covering lower 74%
      const shieldH = bh * 0.72;
      const shield = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.9, shieldH, bt * 0.68),
        collideMat || mats.steelCollarMat,
      );
      shield.position.set(0, -bh * 0.12, bt * 0.14);
      g.add(shield);

      // Exposed golden PCB meander antenna trace in upper keepout 24%
      const antY = bh * 0.36;
      const traceMat = collideMat || mats.goldPinMat;
      for (let i = 0; i < 4; i++) {
        const tx = -bw * 0.32 + (i / 3) * bw * 0.64;
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(bw * 0.08, bh * 0.16, 0.014),
          traceMat,
        );
        bar.position.set(tx, antY, -bt * 0.16);
        g.add(bar);
      }

      // Castellated edge solder pads along left/right edges
      const padCount = 6;
      for (let side of [-1, 1]) {
        for (let p = 0; p < padCount; p++) {
          const py = -bh * 0.42 + (p / (padCount - 1)) * bh * 0.62;
          const pad = new THREE.Mesh(
            new THREE.BoxGeometry(0.032, bh * 0.045, bt * 0.28),
            traceMat,
          );
          pad.position.set(side * (bw * 0.49), py, -bt * 0.34);
          g.add(pad);
        }
      }
      break;
    }

    case 'soc-qfn': {
      const epoxy = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.92, bh * 0.92, bt * 0.82),
        collideMat ||
          new THREE.MeshStandardMaterial({
            color: 0x181c24,
            roughness: 0.65,
            metalness: 0.12,
          }),
      );
      epoxy.position.z = bt * 0.06;
      g.add(epoxy);

      // Perimeter leadframe legs
      const leadFrame = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, bt * 0.22),
        collideMat || mats.steelCollarMat,
      );
      leadFrame.position.z = -bt * 0.36;
      g.add(leadFrame);

      // Pin-1 laser marker dot
      const pin1 = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.min(bw, bh) * 0.06, Math.min(bw, bh) * 0.06, 0.012, 12),
        mats.steelCollarMat,
      );
      pin1.rotation.x = Math.PI / 2;
      pin1.position.set(-bw * 0.32, bh * 0.32, bt * 0.48);
      g.add(pin1);
      break;
    }

    case 'lipo-pouch': {
      // Silver aluminum-foil pouch body with crimped flange + yellow Kapton tape header
      const pouchBody = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.92, bh * 0.88, bt * 0.92),
        collideMat || mats.foilSilverMat,
      );
      g.add(pouchBody);

      const crimpFlange = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh * 0.94, Math.max(0.025, bt * 0.22)),
        collideMat || mats.steelCollarMat,
      );
      g.add(crimpFlange);

      const kaptonStrip = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.94, Math.max(0.1, bh * 0.14), bt * 0.95),
        collideMat || mats.kaptonMat,
      );
      kaptonStrip.position.set(0, bh * 0.42, 0);
      g.add(kaptonStrip);
      break;
    }

    case 'cell-18650': {
      // Cylindrical 18650 lithium cell along longest axis
      const horiz = bw >= bh;
      const len = Math.max(bw, bh);
      const rad = Math.min(bw, bh, bt) * 0.49;
      const wrapMat =
        collideMat ||
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(blk.color || '#0EA5E9'),
          roughness: 0.28,
          metalness: 0.22,
        });

      const cellGroup = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len * 0.92, 24), wrapMat);
      cellGroup.add(body);

      const posRing = new THREE.Mesh(
        new THREE.CylinderGeometry(rad * 0.94, rad * 0.94, len * 0.03, 24),
        mats.ptfeWhiteMat,
      );
      posRing.position.y = len * 0.465;
      cellGroup.add(posRing);

      const posCap = new THREE.Mesh(
        new THREE.CylinderGeometry(rad * 0.46, rad * 0.5, len * 0.045, 20),
        mats.steelCollarMat,
      );
      posCap.position.y = len * 0.485;
      cellGroup.add(posCap);

      const negBase = new THREE.Mesh(
        new THREE.CylinderGeometry(rad * 0.92, rad * 0.92, len * 0.025, 24),
        mats.steelCollarMat,
      );
      negBase.position.y = -len * 0.465;
      cellGroup.add(negBase);

      if (horiz) cellGroup.rotation.z = -Math.PI / 2;
      g.add(cellGroup);
      break;
    }

    case 'speaker-box': {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, bt * 0.84),
        collideMat || mats.darkBezelMat,
      );
      g.add(box);

      const grilleShape = createRoundedRectShape(bw * 0.78, bh * 0.68, Math.min(bw, bh) * 0.3);
      const grille = new THREE.Mesh(
        new THREE.ExtrudeGeometry(grilleShape, { depth: bt * 0.18, bevelEnabled: false }),
        collideMat || mats.steelCollarMat,
      );
      grille.position.z = bt * 0.36;
      g.add(grille);

      const dome = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.46, bh * 0.34, bt * 0.12),
        mats.cavityMat,
      );
      dome.position.z = bt * 0.48;
      g.add(dome);
      break;
    }

    case 'magsafe-ring': {
      const outerR = Math.min(bw, bh) / 2;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(outerR * 0.82, outerR * 0.16, 12, 36),
        collideMat || mats.steelCollarMat,
      );
      g.add(ring);

      // Alignment bar indicator
      const alignBar = new THREE.Mesh(
        new THREE.BoxGeometry(outerR * 0.22, outerR * 0.44, Math.max(0.04, bt)),
        collideMat || mats.steelCollarMat,
      );
      alignBar.position.set(0, -outerR * 0.56, 0);
      g.add(alignBar);
      break;
    }

    case 'motor-coin': {
      const r = Math.min(bw, bh) / 2;
      const coin = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, bt, 24),
        collideMat || mats.steelCollarMat,
      );
      coin.rotation.x = Math.PI / 2;
      g.add(coin);

      const tail = new THREE.Mesh(
        new THREE.BoxGeometry(r * 0.6, r * 0.8, 0.02),
        collideMat || mats.kaptonMat,
      );
      tail.position.set(0, -r * 0.95, 0);
      g.add(tail);
      break;
    }

    case 'oled-module':
    case 'eink-module': {
      const isEink = pkgKind === 'eink-module';
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, bt * 0.72),
        collideMat ||
          new THREE.MeshStandardMaterial({
            color: isEink ? 0xe6eae2 : 0x0f172a,
            roughness: isEink ? 0.72 : 0.15,
            metalness: 0.08,
          }),
      );
      g.add(panel);

      const border = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 1.02, bh * 1.02, bt * 0.35),
        collideMat || mats.darkBezelMat,
      );
      border.position.z = -bt * 0.28;
      g.add(border);

      const fpc = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.34, Math.max(0.18, bh * 0.22), 0.02),
        mats.kaptonMat,
      );
      fpc.position.set(0, -bh * 0.54, -bt * 0.18);
      g.add(fpc);
      break;
    }

    default: {
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, bt),
        collideMat ||
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(blk.color || '#475569'),
            roughness: 0.55,
            metalness: 0.2,
          }),
      );
      g.add(base);

      // Subtle IC cap detail on top
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.62, bh * 0.62, 0.025),
        collideMat || mats.darkBezelMat,
      );
      cap.position.z = bt / 2 + 0.012;
      g.add(cap);
    }
  }

  return g;
}

/**
 * Builds a complete standalone 3D mechanical model for inspection inside the
 * Standard Parts Studio Modal (including full connector body depth, PCB edge reference,
 * solder mounting tabs, and front opening face).
 */
export function buildStandalonePartPreview3D(
  part: StandardPartSpec,
  scale = 0.12,
): THREE.Group {
  const root = new THREE.Group();
  const mats = createStandardPartMaterials('#3B82F6');

  if (part.kind === 'interface') {
    const bw = part.bodyMm.width * scale;
    const bh = part.bodyMm.height * scale;
    const bd = part.bodyMm.depth * scale;
    const iface: HardwareInterface = {
      id: part.id,
      name: part.shortName,
      type: part.interfaceType || 'usb-c',
      standardPartId: part.id,
      face: 'front',
      offsetXMm: 0,
      offsetYMm: 0,
      widthMm: part.bodyMm.width,
      heightMm: part.bodyMm.height,
      depthMm: part.bodyMm.depth,
      orientation: 'horizontal',
      bindToPcbEdge: part.bindToPcbEdge ?? true,
    };

    // Main metallic/plastic rear housing extending into -Z
    const isDarkHousing =
      part.interfaceType === 'dc-jack' ||
      part.interfaceType === 'audio-35' ||
      part.interfaceType === 'pogo-pin' ||
      part.interfaceType === 'button';

    const bodyMat = isDarkHousing ? mats.darkBezelMat : mats.steelCollarMat;

    if (part.interfaceType === 'hdmi' || part.interfaceType === 'micro-hdmi') {
      const shape = createHdmiTrapezoidShape(bw, bh);
      const housingGeo = new THREE.ExtrudeGeometry(shape, { depth: bd, bevelEnabled: false });
      housingGeo.translate(0, 0, -bd);
      root.add(new THREE.Mesh(housingGeo, mats.steelCollarMat));
    } else if (part.interfaceType === 'usb-c') {
      const shape = createRoundedRectShape(bw, bh, bh * 0.46);
      const housingGeo = new THREE.ExtrudeGeometry(shape, { depth: bd, bevelEnabled: false });
      housingGeo.translate(0, 0, -bd);
      root.add(new THREE.Mesh(housingGeo, mats.steelCollarMat));
    } else if (part.interfaceType === 'sma') {
      const rearCube = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.84, bh * 0.84, bd * 0.42),
        mats.goldPinMat,
      );
      rearCube.position.z = -bd * 0.21;
      root.add(rearCube);
    } else if (part.interfaceType === 'dial') {
      // Iconic blue Alps EC11 square encoder base behind the knurled aluminum knob
      const ecBase = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.82, bh * 0.88, bd * 0.45),
        mats.usbBlueMat,
      );
      ecBase.position.z = -bd * 0.24;
      root.add(ecBase);
    } else {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bodyMat);
      housing.position.z = -bd / 2;
      root.add(housing);
    }

    // Front standardized face assembly
    const frontFace = createStandardInterface3D(iface, mats, scale);
    root.add(frontFace);

    // PCB mounting pins / solder legs underneath
    if (part.bindToPcbEdge) {
      const legOffsets = [
        [-bw * 0.44, -bd * 0.25],
        [bw * 0.44, -bd * 0.25],
        [-bw * 0.44, -bd * 0.78],
        [bw * 0.44, -bd * 0.78],
      ];
      legOffsets.forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(
          new THREE.BoxGeometry(Math.max(0.05, bw * 0.07), Math.max(0.14, bh * 0.28), Math.max(0.08, bd * 0.1)),
          mats.steelCollarMat,
        );
        leg.position.set(lx, -bh / 2 - Math.max(0.06, bh * 0.12), lz);
        root.add(leg);
      });

      // Subtle reference PCB edge slab under connector so engineers see board-edge seating
      const prot = (part.edgeProtrusionMm || 0.8) * scale;
      const pcbDepth = Math.max(bd * 1.15, bd - prot + 0.5);
      const pcbSlab = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 1.65, 0.16, pcbDepth),
        mats.pcbGreenMat,
      );
      pcbSlab.position.set(0, -bh / 2 - 0.08, -prot - pcbDepth / 2);
      root.add(pcbSlab);
    }

    // Center visually in preview
    root.position.z = bd * 0.32;
  } else {
    const blk: PhysicalBlock = {
      id: part.id,
      name: part.name,
      category: part.blockCategory || 'other',
      standardPartId: part.id,
      widthMm: part.bodyMm.width,
      heightMm: part.bodyMm.height,
      thicknessMm: part.bodyMm.depth,
      weightG: part.weightG,
      costCny: part.typicalCostCny,
      xMm: 0,
      yMm: 0,
      zLayer: part.defaultZLayer || 'pcb-top',
      color: part.defaultColor || '#64748B',
    };
    const model = createStandardPeripheral3D(blk, mats, { scale });
    // Lay flat on XZ studio table (rotate -90 deg around X)
    model.rotation.x = -Math.PI / 2;
    root.add(model);
  }

  return root;
}
