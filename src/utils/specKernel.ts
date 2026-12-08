import type {
  BlockCategory,
  ClearanceIssue,
  EnclosureStyle,
  FaceSide,
  HardwareInterface,
  InterfaceType,
  PhysicalBlock,
  PhysicalMetrics,
  ProductSpec,
  SurfaceFinish,
  ZLayer,
} from '../types/spec.ts';
import { calculatePhysicalMetrics, checkPcbClearance } from './geometryMetrics.ts';
import { clampInterfaceOffsetOnFace } from './sketchProjection.ts';
import { normalizeInterfaceType } from './specFactory.ts';
import type { DeepPartial } from './specPatch.ts';
import { STANDARD_PARTS_CATALOG, getStandardPartById } from './standardPartsLibrary.ts';

export type ZStrategy = 'report-only' | 'preserve-thickness' | 'expand-enclosure';

export interface AgentTraceStep {
  step: number;
  tool: string;
  summary: string;
  errorCount: number;
  warningCount: number;
}

export interface DesignCandidateBranch {
  id: string;
  title: string;
  summary: string;
  tradeoffs: string;
  patch: DeepPartial<ProductSpec>;
  clearancePassed: boolean;
  errorCount: number;
  warningCount: number;
  enclosureSummary: string;
  estimatedWeightG: number;
  bomExactCny: number;
}

export interface ReconcileResult {
  spec: ProductSpec;
  adjustments: string[];
}

export interface KernelToolOutput {
  ok: boolean;
  summary: string;
  adjustments: string[];
  metrics: PhysicalMetrics;
  clearancePassed: boolean;
  errorCount: number;
  warningCount: number;
  issues: ClearanceIssue[];
}

const VALID_STYLES: EnclosureStyle[] = ['split-shell', 'chamfer-box', 'pebble-capsule'];
const VALID_FINISHES: SurfaceFinish[] = ['matte', 'anodized', 'satin'];
const VALID_FACES: FaceSide[] = ['front', 'back', 'left', 'right', 'top', 'bottom'];
const VALID_CATEGORIES: BlockCategory[] = [
  'display',
  'battery',
  'mcu',
  'sensor',
  'audio',
  'magnet',
  'other',
];
const VALID_ZLAYERS: ZLayer[] = ['top-cover', 'pcb-top', 'pcb-bottom', 'bottom-cover'];

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function cloneSpec(spec: ProductSpec): ProductSpec {
  return JSON.parse(JSON.stringify(spec)) as ProductSpec;
}

function isValidHexColor(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

interface Rect2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function rectOf(xMm: number, yMm: number, widthMm: number, heightMm: number): Rect2D {
  return {
    minX: xMm - widthMm / 2,
    maxX: xMm + widthMm / 2,
    minY: yMm - heightMm / 2,
    maxY: yMm + heightMm / 2,
  };
}

function rectsOverlapWithGap(a: Rect2D, b: Rect2D, gap = 1.2): boolean {
  return (
    a.minX < b.maxX + gap &&
    a.maxX + gap > b.minX &&
    a.minY < b.maxY + gap &&
    a.maxY + gap > b.minY
  );
}

function insideBounds(r: Rect2D, halfW: number, halfH: number, margin = 0.5): boolean {
  return (
    r.minX >= -halfW + margin &&
    r.maxX <= halfW - margin &&
    r.minY >= -halfH + margin &&
    r.maxY <= halfH - margin
  );
}

function canPlaceBlockAt(
  candRect: Rect2D,
  zLayer: ZLayer,
  pcb: ProductSpec['pcb'],
  innerW: number,
  innerH: number,
  occupiedSameLayer: Rect2D[],
): boolean {
  const halfHostW = zLayer === 'pcb-top' || zLayer === 'pcb-bottom' ? pcb.widthMm / 2 : innerW / 2;
  const halfHostH = zLayer === 'pcb-top' || zLayer === 'pcb-bottom' ? pcb.heightMm / 2 : innerH / 2;
  if (!insideBounds(candRect, halfHostW, halfHostH, 0.6)) return false;
  if (!insideBounds(candRect, innerW / 2, innerH / 2, 0.6)) return false;

  if (zLayer === 'pcb-top' || zLayer === 'pcb-bottom') {
    for (const kz of pcb.keepoutZones || []) {
      const kzRect = rectOf(kz.xMm, kz.yMm, kz.widthMm, kz.heightMm);
      if (rectsOverlapWithGap(candRect, kzRect, 0.5)) return false;
    }
  }

  for (const occ of occupiedSameLayer) {
    if (rectsOverlapWithGap(candRect, occ, 1.2)) return false;
  }
  return true;
}

function findNearestValidSpot(
  blk: PhysicalBlock,
  pcb: ProductSpec['pcb'],
  innerW: number,
  innerH: number,
  occupiedSameLayer: Rect2D[],
): { xMm: number; yMm: number; widthMm: number; heightMm: number } | null {
  const halfHostW =
    blk.zLayer === 'pcb-top' || blk.zLayer === 'pcb-bottom' ? pcb.widthMm / 2 : innerW / 2;
  const halfHostH =
    blk.zLayer === 'pcb-top' || blk.zLayer === 'pcb-bottom' ? pcb.heightMm / 2 : innerH / 2;

  const tryFitDims = (w: number, h: number) => {
    const maxX = Math.max(0, halfHostW - w / 2 - 0.8);
    const maxY = Math.max(0, halfHostH - h / 2 - 0.8);
    if (w > halfHostW * 2 - 1.2 || h > halfHostH * 2 - 1.2) return null;

    let best: { xMm: number; yMm: number; dist: number } | null = null;
    const step = 2;
    for (let x = -maxX; x <= maxX + 0.01; x += step) {
      for (let y = -maxY; y <= maxY + 0.01; y += step) {
        const rx = round1(clamp(x, -maxX, maxX));
        const ry = round1(clamp(y, -maxY, maxY));
        const r = rectOf(rx, ry, w, h);
        if (canPlaceBlockAt(r, blk.zLayer, pcb, innerW, innerH, occupiedSameLayer)) {
          const dist = Math.hypot(rx - blk.xMm, ry - blk.yMm);
          if (!best || dist < best.dist) {
            best = { xMm: rx, yMm: ry, dist };
          }
        }
      }
    }
    return best ? { xMm: best.xMm, yMm: best.yMm, widthMm: w, heightMm: h } : null;
  };

  return (
    tryFitDims(blk.widthMm, blk.heightMm) ??
    tryFitDims(blk.heightMm, blk.widthMm) ??
    tryFitDims(round1(Math.max(6, blk.widthMm * 0.82)), round1(Math.max(6, blk.heightMm * 0.82))) ??
    tryFitDims(round1(Math.max(6, blk.heightMm * 0.82)), round1(Math.max(6, blk.widthMm * 0.82)))
  );
}

/**
 * Deterministic Geometry Kernel: reconciles PCB outline, mounting holes, keepout zones,
 * front/back UX controls, display orientation/size, 2D internal block placement, interface enums/slots,
 * and optional Z-axis stackup resolution.
 */
export function reconcileSpecGeometry(
  inputSpec: ProductSpec,
  options: { syncPcbToEnclosure?: boolean; zStrategy?: ZStrategy } = {},
): ReconcileResult {
  const next = cloneSpec(inputSpec);
  const adjustments: string[] = [];
  const zStrategy: ZStrategy = options.zStrategy ?? 'report-only';

  const enc = next.enclosure;
  enc.widthMm = round1(clamp(enc.widthMm, 38, 220));
  enc.heightMm = round1(clamp(enc.heightMm, 30, 180));
  enc.thicknessMm = round1(clamp(enc.thicknessMm, 7, 60));
  enc.wallThicknessMm = round1(clamp(enc.wallThicknessMm, 1.0, 3.0));
  enc.cornerRadiusMm = round1(
    clamp(enc.cornerRadiusMm, 2, Math.min(enc.widthMm, enc.heightMm) * 0.44),
  );

  const innerW = Math.max(16, round1(enc.widthMm - enc.wallThicknessMm * 2));
  const innerH = Math.max(16, round1(enc.heightMm - enc.wallThicknessMm * 2));

  // 1. Sync PCB outline to enclosure cavity
  const pcbTooBig = next.pcb.widthMm > innerW - 1.5 || next.pcb.heightMm > innerH - 1.5;
  const pcbTooSmall =
    options.syncPcbToEnclosure &&
    (Math.abs(next.pcb.widthMm - (innerW - 4)) > 2 || Math.abs(next.pcb.heightMm - (innerH - 4)) > 2);

  if (options.syncPcbToEnclosure || pcbTooBig || pcbTooSmall) {
    const targetPcbW = round1(Math.max(20, enc.widthMm - enc.wallThicknessMm * 2 - 4));
    const targetPcbH = round1(Math.max(16, enc.heightMm - enc.wallThicknessMm * 2 - 4));
    if (next.pcb.widthMm !== targetPcbW || next.pcb.heightMm !== targetPcbH) {
      next.pcb.widthMm = targetPcbW;
      next.pcb.heightMm = targetPcbH;
      adjustments.push(`PCB 尺寸联动同步为 ${targetPcbW}×${targetPcbH}mm`);
    }
    next.pcb.cornerRadiusMm = round1(
      clamp(Math.min(next.pcb.cornerRadiusMm, Math.max(2, enc.cornerRadiusMm - 3)), 1.5, 16),
    );
  }

  const halfPcbW = next.pcb.widthMm / 2;
  const halfPcbH = next.pcb.heightMm / 2;

  // 2. Re-anchor mounting holes inside PCB bounds
  const holesOut = (next.pcb.mountingHoles || []).some((mh) => {
    const r = (mh.diameterMm || 2) / 2;
    return Math.abs(mh.xMm) + r > halfPcbW - 0.5 || Math.abs(mh.yMm) + r > halfPcbH - 0.5;
  });
  if (holesOut) {
    const hx = round1(Math.max(3, halfPcbW - 3.5));
    const hy = round1(Math.max(3, halfPcbH - 3.5));
    next.pcb.mountingHoles = next.pcb.mountingHoles.map((mh, idx) => ({
      ...mh,
      xMm: (mh.xMm === 0 ? (idx % 2 === 0 ? -1 : 1) : Math.sign(mh.xMm)) * hx,
      yMm: (mh.yMm === 0 ? (idx < 2 ? 1 : -1) : Math.sign(mh.yMm)) * hy,
    }));
    adjustments.push(`安装孔已收拢对齐至 ±${hx}, ±${hy}mm`);
  }

  // 3. Re-anchor keepout zones strictly inside PCB bounds
  let kzMoved = false;
  next.pcb.keepoutZones = (next.pcb.keepoutZones || []).map((kz) => {
    const clampedW = round1(Math.min(kz.widthMm, Math.max(6, next.pcb.widthMm * 0.34)));
    const clampedH = round1(Math.min(kz.heightMm, Math.max(5, next.pcb.heightMm * 0.34)));
    const limX = Math.max(0, halfPcbW - clampedW / 2 - 0.6);
    const limY = Math.max(0, halfPcbH - clampedH / 2 - 0.6);
    const nx = round1(clamp(kz.xMm, -limX, limX));
    const ny = round1(clamp(kz.yMm, -limY, limY));
    if (nx !== kz.xMm || ny !== kz.yMm || clampedW !== kz.widthMm || clampedH !== kz.heightMm) {
      kzMoved = true;
    }
    return { ...kz, widthMm: clampedW, heightMm: clampedH, xMm: nx, yMm: ny };
  });
  if (kzMoved) {
    adjustments.push('天线与热隔离净空区已回缩至 PCB 板框内');
  }

  // 4. Clamp front/back UX controls (e.g. front LED jewel) within safe face margin
  if (next.ux?.controls) {
    const margin = Math.max(3.5, Math.min(enc.cornerRadiusMm * 0.48, 7));
    const limX = Math.max(1.5, enc.widthMm / 2 - margin);
    const limY = Math.max(1.5, enc.heightMm / 2 - margin);
    let ctrlMoved = false;
    next.ux.controls = next.ux.controls.map((c) => {
      if (c.face === 'front' || c.face === 'back') {
        const nx = round1(clamp(c.offsetXMm, -limX, limX));
        const ny = round1(clamp(c.offsetYMm, -limY, limY));
        if (nx !== c.offsetXMm || ny !== c.offsetYMm) ctrlMoved = true;
        return { ...c, offsetXMm: nx, offsetYMm: ny };
      }
      return c;
    });
    if (ctrlMoved) {
      adjustments.push('正/背面 LED 与指示控制件已收拢至外壳安全倒角内');
    }
  }

  // 5. Display orientation & cavity fit
  const disp = next.blocks.find((b) => b.category === 'display');
  if (disp) {
    const aspectFlippedToPortrait =
      enc.widthMm < enc.heightMm && disp.widthMm > disp.heightMm && disp.widthMm > innerW - 4;
    const aspectFlippedToLandscape =
      enc.widthMm > enc.heightMm && disp.heightMm > disp.widthMm && disp.heightMm > innerH - 4;

    if (aspectFlippedToPortrait || aspectFlippedToLandscape) {
      const oldW = disp.widthMm;
      disp.widthMm = disp.heightMm;
      disp.heightMm = oldW;
      disp.xMm = 0;
      disp.yMm = 0;
      adjustments.push(`显示屏已随整机纵横比旋转为 ${disp.widthMm}×${disp.heightMm}mm`);
    }

    const maxDispW = round1(Math.max(12, innerW - 5));
    const maxDispH = round1(Math.max(12, innerH - 5));
    if (disp.widthMm > maxDispW || disp.heightMm > maxDispH) {
      const ratio = Math.min(maxDispW / disp.widthMm, maxDispH / disp.heightMm);
      disp.widthMm = round1(disp.widthMm * ratio);
      disp.heightMm = round1(disp.heightMm * ratio);
      adjustments.push(`显示屏已自适应缩放到 ${disp.widthMm}×${disp.heightMm}mm 以防超框`);
    }

    const dispLimX = Math.max(0, innerW / 2 - disp.widthMm / 2 - 1.0);
    const dispLimY = Math.max(0, innerH / 2 - disp.heightMm / 2 - 1.0);
    disp.xMm = round1(clamp(disp.xMm, -dispLimX, dispLimX));
    disp.yMm = round1(clamp(disp.yMm, -dispLimY, dispLimY));
  }

  // 6. Relocate any violating non-display internal blocks onto collision-free grid spots
  const preIssues = checkPcbClearance(next);
  const badBlockIds = new Set<string>();
  for (const iss of preIssues) {
    if (
      iss.code === 'WALL_COLLISION' ||
      iss.code === 'PCB_OUT_OF_BOUNDS' ||
      iss.code === 'KEEPOUT_VIOLATION' ||
      iss.code === 'BLOCK_OVERLAP'
    ) {
      iss.blockIds.forEach((id) => badBlockIds.add(id));
    }
  }

  const occupiedByLayer: Record<ZLayer, Rect2D[]> = {
    'top-cover': [],
    'pcb-top': [],
    'pcb-bottom': [],
    'bottom-cover': [],
  };
  for (const b of next.blocks) {
    if (b.category === 'display' || !badBlockIds.has(b.id)) {
      occupiedByLayer[b.zLayer].push(rectOf(b.xMm, b.yMm, b.widthMm, b.heightMm));
    }
  }

  for (const b of next.blocks) {
    if (b.category === 'display' || !badBlockIds.has(b.id)) continue;
    const spot = findNearestValidSpot(b, next.pcb, innerW, innerH, occupiedByLayer[b.zLayer]);
    if (spot) {
      b.xMm = spot.xMm;
      b.yMm = spot.yMm;
      b.widthMm = spot.widthMm;
      b.heightMm = spot.heightMm;
      occupiedByLayer[b.zLayer].push(rectOf(b.xMm, b.yMm, b.widthMm, b.heightMm));
      adjustments.push(`模块「${b.name}」已重排至 (${b.xMm}, ${b.yMm}mm) 避让边界与净空`);
    } else {
      occupiedByLayer[b.zLayer].push(rectOf(b.xMm, b.yMm, b.widthMm, b.heightMm));
    }
  }

  // 7. Normalize interface enums, clamp offsets, and separate same-face overlaps
  next.interfaces = (next.interfaces || []).map((iface) => {
    const normalizedType = normalizeInterfaceType(iface.type, iface.name);
    const updatedIface: HardwareInterface = { ...iface, type: normalizedType };
    const clamped = clampInterfaceOffsetOnFace(updatedIface, enc);
    return {
      ...updatedIface,
      offsetXMm: round1(clamped.offsetXMm),
      offsetYMm: round1(clamped.offsetYMm),
    };
  });

  const byFace = new Map<FaceSide, HardwareInterface[]>();
  for (const iface of next.interfaces) {
    const arr = byFace.get(iface.face) ?? [];
    arr.push(iface);
    byFace.set(iface.face, arr);
  }
  for (const [face, list] of byFace.entries()) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.offsetXMm - b.offsetXMm);
    const faceSpan = face === 'left' || face === 'right' ? enc.heightMm : enc.widthMm;
    const halfLimit = Math.max(4, faceSpan / 2 - Math.min(enc.cornerRadiusMm * 0.45, 5));
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1];
      const cur = list[i];
      const prevW = prev.orientation === 'vertical' ? prev.heightMm : prev.widthMm;
      const curW = cur.orientation === 'vertical' ? cur.heightMm : cur.widthMm;
      const minCenterDist = prevW / 2 + curW / 2 + 1.8;
      if (cur.offsetXMm - prev.offsetXMm < minCenterDist) {
        const pushed = round1(
          Math.min(halfLimit - curW / 2, prev.offsetXMm + minCenterDist),
        );
        if (pushed > cur.offsetXMm) {
          cur.offsetXMm = pushed;
          adjustments.push(`${face} 面接口「${cur.name}」已错位至 ${pushed}mm 避免开孔重叠`);
        }
      }
    }
  }

  // 8. Z-axis resolution strategy
  if (zStrategy === 'preserve-thickness') {
    let curIssues = checkPcbClearance(next);
    if (curIssues.some((i) => i.code === 'Z_OVERFLOW' && i.severity === 'error')) {
      const bat = next.blocks.find((b) => b.category === 'battery');
      const mag = next.blocks.find((b) => b.category === 'magnet');
      let metrics = calculatePhysicalMetrics(next);
      let excess = round1(metrics.maxStackupThicknessMm - metrics.internalCavityThicknessMm + 0.3);

      if (excess > 0 && bat && bat.thicknessMm > 2.2) {
        const oldT = bat.thicknessMm;
        const cut = Math.min(excess, round1(oldT - 2.2));
        if (cut > 0) {
          bat.thicknessMm = round1(oldT - cut);
          bat.weightG = round1(Math.max(4, bat.weightG * (bat.thicknessMm / oldT)));
          adjustments.push(`电池已减薄为 ${bat.thicknessMm}mm 以适配目标机身厚度`);
          metrics = calculatePhysicalMetrics(next);
          excess = round1(metrics.maxStackupThicknessMm - metrics.internalCavityThicknessMm + 0.3);
        }
      }

      if (excess > 0 && mag && mag.thicknessMm > 0.8) {
        const cut = Math.min(excess, round1(mag.thicknessMm - 0.8));
        if (cut > 0) {
          mag.thicknessMm = round1(mag.thicknessMm - cut);
          adjustments.push(`底壳磁吸环已压薄至 ${mag.thicknessMm}mm`);
          metrics = calculatePhysicalMetrics(next);
          excess = round1(metrics.maxStackupThicknessMm - metrics.internalCavityThicknessMm + 0.3);
        }
      }

      if (excess > 0 && next.enclosure.wallThicknessMm > 1.1) {
        const cutPerWall = Math.min(round1(excess / 2), round1(next.enclosure.wallThicknessMm - 1.1));
        if (cutPerWall > 0) {
          next.enclosure.wallThicknessMm = round1(next.enclosure.wallThicknessMm - cutPerWall);
          adjustments.push(`壳壁厚优化为 ${next.enclosure.wallThicknessMm}mm 以释放 Z 轴内腔`);
        }
      }

      // If still overflowing on Z (e.g. thick 11mm case with 1.2+2.6+2.2+1.2+0.8=8.0), check tight/overflow
      curIssues = checkPcbClearance(next);
      if (curIssues.some((i) => i.code === 'Z_OVERFLOW' && i.severity === 'error')) {
        const mcu = next.blocks.find((b) => b.category === 'mcu');
        const m = calculatePhysicalMetrics(next);
        const rem = round1(m.maxStackupThicknessMm - m.internalCavityThicknessMm + 0.2);
        if (rem > 0 && mcu && mcu.thicknessMm > 1.6) {
          const cutMcu = Math.min(rem, round1(mcu.thicknessMm - 1.6));
          mcu.thicknessMm = round1(mcu.thicknessMm - cutMcu);
          adjustments.push(`主控模组改用超薄封装 (${mcu.thicknessMm}mm)`);
        }
      }
    }
  } else if (zStrategy === 'expand-enclosure') {
    const curIssues = checkPcbClearance(next);
    if (curIssues.some((i) => i.code === 'Z_OVERFLOW')) {
      const metrics = calculatePhysicalMetrics(next);
      const targetT = round1(
        Math.max(next.enclosure.thicknessMm, metrics.maxStackupThicknessMm + next.enclosure.wallThicknessMm * 2 + 0.8),
      );
      if (targetT > next.enclosure.thicknessMm) {
        next.enclosure.thicknessMm = targetT;
        adjustments.push(`机身厚度已自动放宽至 ${targetT}mm 以确保 >= 0.8mm Z 轴装配余量`);
      }
    }
  }

  next.meta.updatedAt = new Date().toISOString().slice(0, 10);
  return { spec: next, adjustments };
}

function findMatchingStandardPart(hint: string, kind: 'interface' | 'peripheral') {
  const lower = hint.toLowerCase();
  if (kind === 'interface') {
    const normType = normalizeInterfaceType(lower, lower);
    return STANDARD_PARTS_CATALOG.find(
      (p) => p.kind === 'interface' && p.interfaceType === normType,
    );
  }
  if (/oled|1\.3/.test(lower)) return getStandardPartById('std-oled-096');
  if (/e-?ink|墨水/.test(lower)) return getStandardPartById('std-eink-213');
  if (/speaker|喇叭|扬声器/.test(lower)) return getStandardPartById('std-speaker-2030');
  if (/18650/.test(lower)) return getStandardPartById('std-cell-18650');
  if (/battery|电池|锂电|mah/.test(lower)) return getStandardPartById('std-lipo-803040');
  if (/esp32|mcu|主控/.test(lower)) return getStandardPartById('std-esp32-s3-wroom');
  if (/mag|磁吸/.test(lower)) return getStandardPartById('std-magsafe-ring');
  if (/motor|马达|震动/.test(lower)) return getStandardPartById('std-lra-motor-1027');
  return undefined;
}

function resolveSemanticAnchor(
  face: FaceSide,
  anchor: string | undefined,
  explicitOffsetX: number | undefined,
  enc: ProductSpec['enclosure'],
  portW: number,
): number {
  if (typeof explicitOffsetX === 'number' && Number.isFinite(explicitOffsetX)) {
    return explicitOffsetX;
  }
  const span = face === 'left' || face === 'right' ? enc.heightMm : enc.widthMm;
  const maxSpan = Math.max(0, span / 2 - portW / 2 - Math.min(enc.cornerRadiusMm * 0.45, 5) - 1);
  const a = String(anchor || 'center').toLowerCase();
  if (a === 'left' || a === 'bottom' || a === 'start') return round1(-maxSpan * 0.65);
  if (a === 'right' || a === 'top' || a === 'end') return round1(maxSpan * 0.65);
  return 0;
}

function findTargetIndex<T extends { id: string; name: string }>(
  items: T[],
  target: string | undefined,
  extraMatcher?: (item: T) => boolean,
): number {
  if (!target) return -1;
  const t = target.trim().toLowerCase();
  let idx = items.findIndex((x) => x.id.toLowerCase() === t);
  if (idx !== -1) return idx;
  idx = items.findIndex((x) => x.name.toLowerCase().includes(t) || t.includes(x.name.toLowerCase()));
  if (idx !== -1) return idx;
  if (extraMatcher) {
    idx = items.findIndex(extraMatcher);
    if (idx !== -1) return idx;
  }
  return -1;
}

function summarizeOutcome(spec: ProductSpec, summary: string, adjustments: string[]): KernelToolOutput {
  const issues = checkPcbClearance(spec);
  const metrics = calculatePhysicalMetrics(spec);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  return {
    ok: true,
    summary,
    adjustments,
    metrics,
    clearancePassed: errorCount === 0,
    errorCount,
    warningCount,
    issues,
  };
}

/**
 * Executes one atomic structural modification tool against ProductSpec and runs the geometry kernel.
 */
export function executeKernelTool(
  currentSpec: ProductSpec,
  toolName: string,
  args: Record<string, unknown>,
): { nextSpec: ProductSpec; toolResult: KernelToolOutput } {
  const draft = cloneSpec(currentSpec);

  if (toolName === 'update_enclosure') {
    const enc = draft.enclosure;
    if (typeof args.widthMm === 'number') enc.widthMm = args.widthMm;
    if (typeof args.heightMm === 'number') enc.heightMm = args.heightMm;
    if (typeof args.thicknessMm === 'number') enc.thicknessMm = args.thicknessMm;
    if (typeof args.wallThicknessMm === 'number') enc.wallThicknessMm = args.wallThicknessMm;
    if (typeof args.bevelMm === 'number') enc.bevelMm = clamp(args.bevelMm, 0.4, 3.2);
    if (VALID_STYLES.includes(args.style as EnclosureStyle)) {
      enc.style = args.style as EnclosureStyle;
      if (typeof args.cornerRadiusMm !== 'number') {
        enc.cornerRadiusMm =
          enc.style === 'pebble-capsule'
            ? round1(Math.min(enc.heightMm * 0.36, 15))
            : enc.style === 'chamfer-box'
              ? 4.5
              : 7.5;
      }
    }
    if (typeof args.cornerRadiusMm === 'number') enc.cornerRadiusMm = args.cornerRadiusMm;
    if (VALID_FINISHES.includes(args.finish as SurfaceFinish)) {
      enc.finish = args.finish as SurfaceFinish;
    }
    if (isValidHexColor(args.primaryColor)) enc.primaryColor = args.primaryColor.trim();
    if (isValidHexColor(args.secondaryColor)) enc.secondaryColor = args.secondaryColor.trim();
    if (isValidHexColor(args.accentColor)) enc.accentColor = args.accentColor.trim();

    const zStrategy: ZStrategy =
      args.zStrategy === 'preserve-thickness' || args.zStrategy === 'expand-enclosure'
        ? args.zStrategy
        : 'report-only';
    const rec = reconcileSpecGeometry(draft, { syncPcbToEnclosure: true, zStrategy });
    return {
      nextSpec: rec.spec,
      toolResult: summarizeOutcome(
        rec.spec,
        `外壳已更新为 ${rec.spec.enclosure.widthMm}×${rec.spec.enclosure.heightMm}×${rec.spec.enclosure.thicknessMm}mm (${rec.spec.enclosure.style}, ${rec.spec.enclosure.finish})`,
        rec.adjustments,
      ),
    };
  }

  if (toolName === 'upsert_interface') {
    const action = (args.action as string) || 'add';
    const targetHint = String(args.targetIdOrName || args.name || args.type || '');
    const matchIdx = findTargetIndex(draft.interfaces, targetHint, (it) => {
      if (args.face && it.face === args.face && !args.type) return true;
      const norm = args.type ? normalizeInterfaceType(String(args.type), targetHint) : null;
      if (norm && it.type === norm && (!args.face || it.face === args.face)) return true;
      return false;
    });

    if (action === 'remove') {
      if (matchIdx !== -1) {
        const removed = draft.interfaces.splice(matchIdx, 1)[0];
        const rec = reconcileSpecGeometry(draft);
        return {
          nextSpec: rec.spec,
          toolResult: summarizeOutcome(rec.spec, `已移除接口「${removed.name}」`, rec.adjustments),
        };
      }
      return {
        nextSpec: draft,
        toolResult: summarizeOutcome(draft, `未找到接口「${targetHint}」，保留现有接口列表`, []),
      };
    }

    const rawType = typeof args.type === 'string' ? args.type : undefined;
    const rawName = typeof args.name === 'string' ? args.name : targetHint || undefined;
    const stdPart = findMatchingStandardPart(`${rawType || ''} ${rawName || ''}`, 'interface');

    if (action === 'update' && matchIdx !== -1) {
      const existing = draft.interfaces[matchIdx];
      const nextType: InterfaceType = rawType
        ? normalizeInterfaceType(rawType, rawName ?? existing.name)
        : existing.type;
      const nextFace: FaceSide = VALID_FACES.includes(args.face as FaceSide)
        ? (args.face as FaceSide)
        : existing.face;
      const nextW =
        typeof args.widthMm === 'number'
          ? round1(clamp(args.widthMm, 1.2, 24))
          : nextType !== existing.type && stdPart?.cutoutMm
            ? stdPart.cutoutMm.width
            : existing.widthMm;
      const nextH =
        typeof args.heightMm === 'number'
          ? round1(clamp(args.heightMm, 1.2, 16))
          : nextType !== existing.type && stdPart?.cutoutMm
            ? stdPart.cutoutMm.height
            : existing.heightMm;

      const nextOffsetX =
        args.anchor || typeof args.offsetXMm === 'number'
          ? resolveSemanticAnchor(
              nextFace,
              args.anchor as string | undefined,
              typeof args.offsetXMm === 'number' ? args.offsetXMm : undefined,
              draft.enclosure,
              nextW,
            )
          : existing.offsetXMm;

      draft.interfaces[matchIdx] = {
        ...existing,
        name: typeof args.name === 'string' && args.name.trim() ? args.name.trim() : existing.name,
        type: nextType,
        standardPartId:
          nextType !== existing.type ? stdPart?.id : existing.standardPartId,
        face: nextFace,
        offsetXMm: nextOffsetX,
        offsetYMm:
          typeof args.offsetYMm === 'number' ? round1(args.offsetYMm) : existing.offsetYMm,
        widthMm: nextW,
        heightMm: nextH,
        depthMm:
          typeof args.depthMm === 'number'
            ? round1(clamp(args.depthMm, 1.5, 22))
            : existing.depthMm,
      };

      // Sync UX control if button <-> dial or face moved
      if (args.syncUxControl !== false && (nextType === 'dial' || nextType === 'button')) {
        const ctrlIdx = draft.ux.controls.findIndex(
          (c) => c.face === existing.face || (c.type !== 'led' && Math.abs(c.offsetXMm - existing.offsetXMm) < 6),
        );
        if (ctrlIdx !== -1) {
          const prevCtrl = draft.ux.controls[ctrlIdx];
          draft.ux.controls[ctrlIdx] = {
            ...prevCtrl,
            name: draft.interfaces[matchIdx].name,
            face: nextFace,
            offsetXMm: nextOffsetX,
            type: nextType === 'dial' ? 'knob' : 'button',
            actions:
              nextType === 'dial'
                ? [
                    { trigger: 'rotate-cw', actionType: 'next-screen', description: '顺时针旋转：切换下一页' },
                    { trigger: 'rotate-ccw', actionType: 'prev-screen', description: '逆时针旋转：返回上一页' },
                    { trigger: 'click', actionType: 'cycle-led', description: '按压旋钮：切换状态灯' },
                  ]
                : prevCtrl.actions,
          };
        }
      }

      const rec = reconcileSpecGeometry(draft);
      return {
        nextSpec: rec.spec,
        toolResult: summarizeOutcome(
          rec.spec,
          `已更新接口「${draft.interfaces[matchIdx].name}」(${nextType} @ ${nextFace})`,
          rec.adjustments,
        ),
      };
    }

    // Add new interface (preserving all existing interfaces)
    const finalType = normalizeInterfaceType(rawType, rawName);
    const matchedStd = findMatchingStandardPart(`${finalType} ${rawName || ''}`, 'interface');
    const finalFace: FaceSide = VALID_FACES.includes(args.face as FaceSide)
      ? (args.face as FaceSide)
      : matchedStd?.defaultFace || 'left';
    const w =
      typeof args.widthMm === 'number'
        ? round1(clamp(args.widthMm, 1.2, 24))
        : matchedStd?.cutoutMm?.width ?? matchedStd?.bodyMm.width ?? 9.2;
    const h =
      typeof args.heightMm === 'number'
        ? round1(clamp(args.heightMm, 1.2, 16))
        : matchedStd?.cutoutMm?.height ?? matchedStd?.bodyMm.height ?? 3.6;
    const d =
      typeof args.depthMm === 'number'
        ? round1(clamp(args.depthMm, 1.5, 22))
        : matchedStd?.bodyMm.depth ?? 5.0;
    const offsetXMm = resolveSemanticAnchor(
      finalFace,
      args.anchor as string | undefined,
      typeof args.offsetXMm === 'number' ? args.offsetXMm : undefined,
      draft.enclosure,
      w,
    );

    const newIface: HardwareInterface = {
      id: `if-${finalType}-${Date.now().toString(36).slice(-4)}`,
      name: (typeof args.name === 'string' && args.name.trim()) || matchedStd?.shortName || finalType,
      type: finalType,
      standardPartId: matchedStd?.id,
      face: finalFace,
      offsetXMm,
      offsetYMm: typeof args.offsetYMm === 'number' ? round1(args.offsetYMm) : 0,
      widthMm: w,
      heightMm: h,
      depthMm: d,
      orientation: args.orientation === 'vertical' ? 'vertical' : 'horizontal',
      bindToPcbEdge: matchedStd?.bindToPcbEdge ?? true,
    };
    draft.interfaces.push(newIface);

    const rec = reconcileSpecGeometry(draft);
    return {
      nextSpec: rec.spec,
      toolResult: summarizeOutcome(
        rec.spec,
        `已新增接口「${newIface.name}」(${newIface.type} @ ${newIface.face}, offsetX=${newIface.offsetXMm}mm)，原有接口已保留`,
        rec.adjustments,
      ),
    };
  }

  if (toolName === 'upsert_block') {
    const action = (args.action as string) || 'add';
    const targetHint = String(args.targetIdOrCategory || args.name || args.category || '');
    const catArg = VALID_CATEGORIES.includes(args.category as BlockCategory)
      ? (args.category as BlockCategory)
      : undefined;
    const matchIdx = findTargetIndex(
      draft.blocks,
      targetHint,
      (b) =>
        b.category.toLowerCase() === targetHint.trim().toLowerCase() ||
        Boolean(catArg && b.category === catArg),
    );

    if (action === 'remove') {
      if (matchIdx !== -1) {
        const removed = draft.blocks.splice(matchIdx, 1)[0];
        const rec = reconcileSpecGeometry(draft);
        return {
          nextSpec: rec.spec,
          toolResult: summarizeOutcome(rec.spec, `已移除模块「${removed.name}」`, rec.adjustments),
        };
      }
      return {
        nextSpec: draft,
        toolResult: summarizeOutcome(draft, `未找到模块「${targetHint}」`, []),
      };
    }

    const nameStr = typeof args.name === 'string' && args.name.trim() ? args.name.trim() : targetHint;
    const stdPart = findMatchingStandardPart(`${catArg || ''} ${nameStr}`, 'peripheral');
    const finalCat: BlockCategory =
      catArg ??
      stdPart?.blockCategory ??
      (/speaker|喇叭|扬声器|audio|马达/.test(nameStr.toLowerCase())
        ? 'audio'
        : /battery|电池/.test(nameStr.toLowerCase())
          ? 'battery'
          : /sensor|传感/.test(nameStr.toLowerCase())
            ? 'sensor'
            : /oled|屏|display/.test(nameStr.toLowerCase())
              ? 'display'
              : 'other');

    if ((action === 'update' || (action === 'add' && finalCat === 'display')) && (matchIdx !== -1 || finalCat === 'display')) {
      const targetIdx =
        matchIdx !== -1
          ? matchIdx
          : draft.blocks.findIndex((b) => b.category === 'display');
      if (targetIdx !== -1) {
        const existing = draft.blocks[targetIdx];
        const nextBlock: PhysicalBlock = {
          ...existing,
          name: nameStr || existing.name,
          widthMm:
            typeof args.widthMm === 'number'
              ? round1(clamp(args.widthMm, 4, 180))
              : existing.widthMm,
          heightMm:
            typeof args.heightMm === 'number'
              ? round1(clamp(args.heightMm, 4, 150))
              : existing.heightMm,
          thicknessMm:
            typeof args.thicknessMm === 'number'
              ? round1(clamp(args.thicknessMm, 0.8, 22))
              : existing.thicknessMm,
          weightG:
            typeof args.weightG === 'number'
              ? round1(clamp(args.weightG, 0.2, 200))
              : existing.weightG,
          costCny:
            typeof args.costCny === 'number'
              ? Math.round(clamp(args.costCny, 1, 1000))
              : existing.costCny,
          xMm: typeof args.xMm === 'number' ? round1(args.xMm) : existing.xMm,
          yMm: typeof args.yMm === 'number' ? round1(args.yMm) : existing.yMm,
          zLayer: VALID_ZLAYERS.includes(args.zLayer as ZLayer)
            ? (args.zLayer as ZLayer)
            : existing.zLayer,
        };
        draft.blocks[targetIdx] = nextBlock;

        if (nextBlock.category === 'display') {
          const lower = nextBlock.name.toLowerCase();
          if (/oled/.test(lower)) draft.ux.screen.displayType = 'oled';
          else if (/e-?ink|墨水/.test(lower)) draft.ux.screen.displayType = 'e-ink';
          else if (/lcd/.test(lower)) draft.ux.screen.displayType = 'lcd';
        }

        const zStrategy: ZStrategy =
          args.zStrategy === 'preserve-thickness' || args.zStrategy === 'expand-enclosure'
            ? args.zStrategy
            : 'report-only';
        const rec = reconcileSpecGeometry(draft, { zStrategy });
        return {
          nextSpec: rec.spec,
          toolResult: summarizeOutcome(
            rec.spec,
            `已更新模块「${nextBlock.name}」(${nextBlock.widthMm}×${nextBlock.heightMm}×${nextBlock.thicknessMm}mm)`,
            rec.adjustments,
          ),
        };
      }
    }

    const defaultLayer: ZLayer =
      finalCat === 'display'
        ? 'top-cover'
        : finalCat === 'battery'
          ? 'pcb-bottom'
          : finalCat === 'magnet'
            ? 'bottom-cover'
            : 'pcb-top';

    const newBlk: PhysicalBlock = {
      id: `blk-${finalCat}-${Date.now().toString(36).slice(-4)}`,
      name: nameStr || stdPart?.shortName || '新增硬件模块',
      category: finalCat,
      standardPartId: stdPart?.id,
      widthMm:
        typeof args.widthMm === 'number'
          ? round1(clamp(args.widthMm, 4, 180))
          : finalCat === 'audio'
            ? 16
            : stdPart?.bodyMm.width ?? 16,
      heightMm:
        typeof args.heightMm === 'number'
          ? round1(clamp(args.heightMm, 4, 150))
          : finalCat === 'audio'
            ? 11
            : stdPart?.bodyMm.height ?? 12,
      thicknessMm:
        typeof args.thicknessMm === 'number'
          ? round1(clamp(args.thicknessMm, 0.8, 22))
          : finalCat === 'audio'
            ? 3.2
            : stdPart?.bodyMm.depth ?? 3.0,
      weightG:
        typeof args.weightG === 'number'
          ? round1(clamp(args.weightG, 0.2, 200))
          : stdPart?.weightG ?? 4.5,
      costCny:
        typeof args.costCny === 'number'
          ? Math.round(clamp(args.costCny, 1, 1000))
          : stdPart?.typicalCostCny ?? 7,
      xMm: typeof args.xMm === 'number' ? round1(args.xMm) : 14,
      yMm: typeof args.yMm === 'number' ? round1(args.yMm) : 10,
      zLayer: VALID_ZLAYERS.includes(args.zLayer as ZLayer)
        ? (args.zLayer as ZLayer)
        : defaultLayer,
      color: finalCat === 'audio' ? '#F59E0B' : stdPart?.defaultColor || '#0EA5E9',
    };
    draft.blocks.push(newBlk);
    const rec = reconcileSpecGeometry(draft, { zStrategy: 'report-only' });
    return {
      nextSpec: rec.spec,
      toolResult: summarizeOutcome(
        rec.spec,
        `已新增模块「${newBlk.name}」(${newBlk.widthMm}×${newBlk.heightMm}×${newBlk.thicknessMm}mm @ ${newBlk.zLayer})，原有模块已保留`,
        rec.adjustments,
      ),
    };
  }

  if (toolName === 'update_ux_and_meta') {
    if (args.displayType === 'e-ink' || args.displayType === 'oled' || args.displayType === 'lcd') {
      draft.ux.screen.displayType = args.displayType;
    }
    if (typeof args.ledEnabled === 'boolean') draft.ux.led.enabled = args.ledEnabled;
    if (isValidHexColor(args.ledColor)) draft.ux.led.color = args.ledColor.trim();
    if (args.ledMode === 'off' || args.ledMode === 'solid' || args.ledMode === 'blink') {
      draft.ux.led.mode = args.ledMode;
    }
    if (typeof args.targetRetailPrice === 'number' && args.targetRetailPrice >= 19) {
      draft.market.pricing.targetRetailPrice = Math.round(args.targetRetailPrice);
    }
    if (typeof args.name === 'string' && args.name.trim()) {
      draft.meta.name = args.name.trim();
    }
    if (typeof args.subtitle === 'string' && args.subtitle.trim()) {
      draft.meta.subtitle = args.subtitle.trim();
    }
    draft.meta.updatedAt = new Date().toISOString().slice(0, 10);
    return {
      nextSpec: draft,
      toolResult: summarizeOutcome(draft, '已同步更新屏幕显示类型 / LED / 产品定位参数', []),
    };
  }

  if (toolName === 'inspect_and_auto_repair') {
    const strategy = String(args.strategy || 'layout-only');
    const zStrategy: ZStrategy =
      strategy === 'slim-internals'
        ? 'preserve-thickness'
        : strategy === 'expand-thickness'
          ? 'expand-enclosure'
          : 'report-only';
    const rec = reconcileSpecGeometry(draft, { syncPcbToEnclosure: true, zStrategy });
    return {
      nextSpec: rec.spec,
      toolResult: summarizeOutcome(rec.spec, `几何求解器已执行策略 ${strategy}`, rec.adjustments),
    };
  }

  return {
    nextSpec: draft,
    toolResult: summarizeOutcome(draft, `未知工具 ${toolName}`, []),
  };
}

/**
 * Computes a minimal declarative DeepPartial<ProductSpec> patch between baseSpec and nextSpec.
 */
export function computeSpecPatch(
  baseSpec: ProductSpec,
  nextSpec: ProductSpec,
): DeepPartial<ProductSpec> {
  const patch: DeepPartial<ProductSpec> = {};
  const keys: Array<keyof ProductSpec> = [
    'meta',
    'idea',
    'market',
    'enclosure',
    'pcb',
    'blocks',
    'interfaces',
    'ux',
  ];
  for (const key of keys) {
    if (JSON.stringify(baseSpec[key]) !== JSON.stringify(nextSpec[key])) {
      (patch as Record<string, unknown>)[key] = nextSpec[key];
    }
  }
  return patch;
}

/**
 * Generates up to 2 solver-verified ToT candidate branches when the design encounters
 * Z-axis/spatial trade-offs (e.g. slim target thickness vs thick internal battery/magnet).
 */
export function generateConflictBranches(
  baseSpec: ProductSpec,
  workingSpec: ProductSpec,
  userPrompt: string,
): DesignCandidateBranch[] {
  const workingIssues = checkPcbClearance(workingSpec);
  const workingMetrics = calculatePhysicalMetrics(workingSpec);
  const hasConflictOrTradeoff =
    workingIssues.some((i) => i.code === 'Z_OVERFLOW' || i.severity === 'error') ||
    workingMetrics.zUtilizationPercent > 88 ||
    Math.abs(workingSpec.enclosure.thicknessMm - baseSpec.enclosure.thicknessMm) >= 1.5;

  const isPureThinOrUpgradeIntent =
    /薄|厚|mm|电池|mah|oled|干涉|空间|够用/i.test(userPrompt);
  if (!hasConflictOrTradeoff && !isPureThinOrUpgradeIntent) {
    return [];
  }
  if (!hasConflictOrTradeoff) {
    return [];
  }

  const branches: DesignCandidateBranch[] = [];

  // Branch A: Preserve target outer dimensions by slimming internals
  const branchARec = reconcileSpecGeometry(workingSpec, {
    syncPcbToEnclosure: true,
    zStrategy: 'preserve-thickness',
  });
  const issuesA = checkPcbClearance(branchARec.spec);
  const metricsA = calculatePhysicalMetrics(branchARec.spec);
  const errA = issuesA.filter((i) => i.severity === 'error').length;
  const warnA = issuesA.filter((i) => i.severity === 'warning').length;
  branches.push({
    id: 'branch-preserve-profile',
    title: '方案 A · 保目标外廓（精简内部叠层）',
    summary: `保持 ${metricsA.outerWidthMm}×${metricsA.outerHeightMm}×${metricsA.outerThicknessMm}mm 外壳，自适应压薄内部叠层件`,
    tradeoffs:
      branchARec.adjustments.length > 0
        ? branchARec.adjustments.slice(-2).join('；')
        : '维持当前纤薄机身外廓，内部堆叠余量紧凑',
    patch: computeSpecPatch(baseSpec, branchARec.spec),
    clearancePassed: errA === 0,
    errorCount: errA,
    warningCount: warnA,
    enclosureSummary: `${metricsA.outerWidthMm}×${metricsA.outerHeightMm}×${metricsA.outerThicknessMm}mm`,
    estimatedWeightG: metricsA.estimatedWeightG,
    bomExactCny: metricsA.bomExactCny,
  });

  // Branch B: Preserve original hardware thicknesses by expanding enclosure thickness to comfortable margin
  const branchBSeed = cloneSpec(workingSpec);
  branchBSeed.enclosure.wallThicknessMm = Math.max(
    branchBSeed.enclosure.wallThicknessMm,
    baseSpec.enclosure.wallThicknessMm,
  );
  branchBSeed.blocks = branchBSeed.blocks.map((blk) => {
    const orig = baseSpec.blocks.find((b) => b.id === blk.id);
    if (orig && blk.thicknessMm < orig.thicknessMm && blk.name === orig.name) {
      return { ...blk, thicknessMm: orig.thicknessMm, weightG: orig.weightG };
    }
    return blk;
  });
  const branchBRec = reconcileSpecGeometry(branchBSeed, {
    syncPcbToEnclosure: true,
    zStrategy: 'expand-enclosure',
  });
  const issuesB = checkPcbClearance(branchBRec.spec);
  const metricsB = calculatePhysicalMetrics(branchBRec.spec);
  const errB = issuesB.filter((i) => i.severity === 'error').length;
  const warnB = issuesB.filter((i) => i.severity === 'warning').length;
  if (
    Math.abs(branchBRec.spec.enclosure.thicknessMm - branchARec.spec.enclosure.thicknessMm) >= 0.3 ||
    errA !== errB
  ) {
    branches.push({
      id: 'branch-expand-margin',
      title: '方案 B · 保完整硬件（放宽机身厚度）',
      summary: `厚度放宽至 ${metricsB.outerThicknessMm}mm，保留电池与传感器原始规格并预留 ≥0.8mm 装配公差`,
      tradeoffs: `机身加厚 ${round1(Math.max(0, metricsB.outerThicknessMm - branchARec.spec.enclosure.thicknessMm))}mm，换取 ${metricsB.zUtilizationPercent}% Z 轴舒适余量`,
      patch: computeSpecPatch(baseSpec, branchBRec.spec),
      clearancePassed: errB === 0,
      errorCount: errB,
      warningCount: warnB,
      enclosureSummary: `${metricsB.outerWidthMm}×${metricsB.outerHeightMm}×${metricsB.outerThicknessMm}mm`,
      estimatedWeightG: metricsB.estimatedWeightG,
      bomExactCny: metricsB.bomExactCny,
    });
  }

  return branches;
}
