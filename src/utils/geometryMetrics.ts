import type { ClearanceIssue, PhysicalBlock, PhysicalMetrics, ProductSpec } from '../types/spec';

export function calculateBomCeiling(targetRetailPrice: number, targetMarginPercent: number): number {
  const safeRetail = Math.max(0, Number.isFinite(targetRetailPrice) ? targetRetailPrice : 0);
  const clampedMargin = Math.min(95, Math.max(0, Number.isFinite(targetMarginPercent) ? targetMarginPercent : 0));
  return Math.round(safeRetail * (1 - clampedMargin / 100));
}

interface Rect2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function getBlockRect(b: PhysicalBlock): Rect2D {
  return {
    minX: b.xMm - b.widthMm / 2,
    maxX: b.xMm + b.widthMm / 2,
    minY: b.yMm - b.heightMm / 2,
    maxY: b.yMm + b.heightMm / 2,
  };
}

function rectsOverlap(a: Rect2D, b: Rect2D, epsilon = 0.05): boolean {
  return (
    a.minX < b.maxX - epsilon &&
    a.maxX > b.minX + epsilon &&
    a.minY < b.maxY - epsilon &&
    a.maxY > b.minY + epsilon
  );
}

/**
 * Pure spatial & mechanical clearance check (Zero EDA / electrical routing!).
 * Verifies PCB containment, same-layer 2D block collisions, antenna/thermal keepout zones,
 * and Z-axis height limit / inner enclosure wall interference.
 */
export function checkPcbClearance(spec: ProductSpec): ClearanceIssue[] {
  const issues: ClearanceIssue[] = [];
  const { enclosure, pcb, blocks } = spec;

  const innerWidth = Math.max(0, enclosure.widthMm - enclosure.wallThicknessMm * 2);
  const innerHeight = Math.max(0, enclosure.heightMm - enclosure.wallThicknessMm * 2);
  const innerThickness = Math.max(0, enclosure.thicknessMm - enclosure.wallThicknessMm * 2);

  // 1. Check PCB vs Enclosure inner walls
  if (pcb.widthMm > innerWidth + 0.01 || pcb.heightMm > innerHeight + 0.01) {
    issues.push({
      id: 'pcb-vs-enclosure',
      severity: 'error',
      code: 'WALL_COLLISION',
      title: 'PCB 板框超出外壳内壁净空',
      detail: `PCB (${pcb.widthMm.toFixed(1)}×${pcb.heightMm.toFixed(1)}mm) 超出外壳可用内腔 (${innerWidth.toFixed(1)}×${innerHeight.toFixed(1)}mm)。`,
      blockIds: [],
    });
  }

  // 2. Per-block checks: PCB boundary, enclosure inner wall XY, keepout zones
  const halfPcbW = pcb.widthMm / 2;
  const halfPcbH = pcb.heightMm / 2;
  const halfInnerW = innerWidth / 2;
  const halfInnerH = innerHeight / 2;

  // 2a. Mounting holes vs PCB bounds
  for (const mh of pcb.mountingHoles || []) {
    const r = (mh.diameterMm || 2) / 2;
    if (
      mh.xMm - r < -halfPcbW - 0.05 ||
      mh.xMm + r > halfPcbW + 0.05 ||
      mh.yMm - r < -halfPcbH - 0.05 ||
      mh.yMm + r > halfPcbH + 0.05
    ) {
      issues.push({
        id: `hole-oob-${mh.id}`,
        severity: 'error',
        code: 'PCB_OUT_OF_BOUNDS',
        title: '安装孔超出 PCB 板框',
        detail: `安装孔 (${mh.xMm.toFixed(1)}, ${mh.yMm.toFixed(1)}mm) 超出 ${pcb.widthMm.toFixed(1)}×${pcb.heightMm.toFixed(1)}mm PCB 边界。`,
        blockIds: [],
      });
    }
  }

  // 2b. Keepout zones vs PCB bounds
  for (const kz of pcb.keepoutZones || []) {
    const hw = kz.widthMm / 2;
    const hh = kz.heightMm / 2;
    if (
      kz.xMm - hw < -halfPcbW - 0.05 ||
      kz.xMm + hw > halfPcbW + 0.05 ||
      kz.yMm - hh < -halfPcbH - 0.05 ||
      kz.yMm + hh > halfPcbH + 0.05
    ) {
      issues.push({
        id: `kz-oob-${kz.id}`,
        severity: 'error',
        code: 'PCB_OUT_OF_BOUNDS',
        title: `「${kz.name}」超出 PCB 板框`,
        detail: `净空区 (${kz.xMm.toFixed(1)}, ${kz.yMm.toFixed(1)}mm, ${kz.widthMm}×${kz.heightMm}mm) 越出 ${pcb.widthMm.toFixed(1)}×${pcb.heightMm.toFixed(1)}mm PCB 边界。`,
        blockIds: [],
        zoneId: kz.id,
      });
    }
  }

  // 2c. Front/back UX controls (e.g., LED jewel) vs enclosure bounds
  for (const ctrl of spec.ux?.controls || []) {
    if (ctrl.face === 'front' || ctrl.face === 'back') {
      if (
        Math.abs(ctrl.offsetXMm) > enclosure.widthMm / 2 - 1.5 ||
        Math.abs(ctrl.offsetYMm) > enclosure.heightMm / 2 - 1.5
      ) {
        issues.push({
          id: `ctrl-oob-${ctrl.id}`,
          severity: 'error',
          code: 'WALL_COLLISION',
          title: `前/后面控制件「${ctrl.name}」超出外壳边界`,
          detail: `控制件坐标 (${ctrl.offsetXMm.toFixed(1)}, ${ctrl.offsetYMm.toFixed(1)}mm) 超出外壳 ${enclosure.widthMm}×${enclosure.heightMm}mm 安全区域。`,
          blockIds: [],
        });
      }
    }
  }

  for (const blk of blocks) {
    const r = getBlockRect(blk);

    // Enclosure XY wall collision for all blocks
    if (
      r.minX < -halfInnerW - 0.01 ||
      r.maxX > halfInnerW + 0.01 ||
      r.minY < -halfInnerH - 0.01 ||
      r.maxY > halfInnerH + 0.01
    ) {
      issues.push({
        id: `wall-xy-${blk.id}`,
        severity: 'error',
        code: 'WALL_COLLISION',
        title: `「${blk.name}」与外壳侧壁干涉`,
        detail: `模块边界超出外壳内壁 (${innerWidth.toFixed(1)}×${innerHeight.toFixed(1)}mm)，请缩小尺寸或向内移动。`,
        blockIds: [blk.id],
      });
    }

    // PCB-mounted components must fit within PCB board outline
    if (blk.zLayer === 'pcb-top' || blk.zLayer === 'pcb-bottom') {
      if (
        r.minX < -halfPcbW - 0.01 ||
        r.maxX > halfPcbW + 0.01 ||
        r.minY < -halfPcbH - 0.01 ||
        r.maxY > halfPcbH + 0.01
      ) {
        issues.push({
          id: `pcb-oob-${blk.id}`,
          severity: 'warning',
          code: 'PCB_OUT_OF_BOUNDS',
          title: `「${blk.name}」悬空超出 PCB 板框`,
          detail: `该器件位于 ${blk.zLayer === 'pcb-top' ? 'PCB 正面' : 'PCB 背面'}，但部分区域超出 ${pcb.widthMm}×${pcb.heightMm}mm 板框。`,
          blockIds: [blk.id],
        });
      }

      // Check keepout zones (antenna / thermal)
      for (const kz of pcb.keepoutZones) {
        const kzRect: Rect2D = {
          minX: kz.xMm - kz.widthMm / 2,
          maxX: kz.xMm + kz.widthMm / 2,
          minY: kz.yMm - kz.heightMm / 2,
          maxY: kz.yMm + kz.heightMm / 2,
        };
        if (rectsOverlap(r, kzRect)) {
          // Allow sensor inside thermal slot only if it is NOT a heat source? Actually thermal slot is keepout for heat-generating MCU/battery, warning for others.
          const isAntenna = kz.type === 'antenna';
          issues.push({
            id: `keepout-${blk.id}-${kz.id}`,
            severity: isAntenna ? 'error' : 'warning',
            code: 'KEEPOUT_VIOLATION',
            title: `「${blk.name}」侵入${kz.name}`,
            detail: isAntenna
              ? '金属器件或电池遮挡天线净空区将严重衰减射频信号，请移出净空区域。'
              : '发热器件侵入散热/温湿度隔离区可能造成传感器温漂或局部过热。',
            blockIds: [blk.id],
            zoneId: kz.id,
          });
        }
      }
    }
  }

  // 3. Same-layer 2D overlap between blocks
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i];
      const b = blocks[j];
      if (a.zLayer !== b.zLayer) continue;
      if (rectsOverlap(getBlockRect(a), getBlockRect(b))) {
        issues.push({
          id: `overlap-${a.id}-${b.id}`,
          severity: 'error',
          code: 'BLOCK_OVERLAP',
          title: `「${a.name}」与「${b.name}」平面重叠`,
          detail: `两者处于同一高度层 (${a.zLayer}) 且 XY 投影发生干涉。`,
          blockIds: [a.id, b.id],
        });
      }
    }
  }

  // 4. Z-axis stackup height limit check
  // Evaluate worst-case stackup: top-cover + max(pcb-top) + pcb.thickness + max(pcb-bottom) + bottom-cover
  // To be geometrically accurate, check overlapping combinations or overall worst-case layer thickness.
  const topCoverBlocks = blocks.filter((b) => b.zLayer === 'top-cover');
  const pcbTopBlocks = blocks.filter((b) => b.zLayer === 'pcb-top');
  const pcbBottomBlocks = blocks.filter((b) => b.zLayer === 'pcb-bottom');
  const bottomCoverBlocks = blocks.filter((b) => b.zLayer === 'bottom-cover');

  const maxTopCover = topCoverBlocks.reduce((m, b) => Math.max(m, b.thicknessMm), 0);
  const maxPcbTop = pcbTopBlocks.reduce((m, b) => Math.max(m, b.thicknessMm), 0);
  const maxPcbBottom = pcbBottomBlocks.reduce((m, b) => Math.max(m, b.thicknessMm), 0);
  const maxBottomCover = bottomCoverBlocks.reduce((m, b) => Math.max(m, b.thicknessMm), 0);

  // Check if any vertical column of overlapping blocks exceeds innerThickness
  let worstStackZ = pcb.thicknessMm + maxTopCover + maxPcbTop + maxPcbBottom + maxBottomCover;
  // Refine by sampling block centers so non-overlapping tall blocks don't false-positive if they don't stack directly!
  let trueOverlapMaxZ = pcb.thicknessMm;
  const offendingZBlockIds = new Set<string>();

  const samplePoints: { x: number; y: number }[] = [{ x: 0, y: 0 }];
  for (const b of blocks) {
    samplePoints.push({ x: b.xMm, y: b.yMm });
    samplePoints.push({ x: b.xMm - b.widthMm * 0.4, y: b.yMm - b.heightMm * 0.4 });
    samplePoints.push({ x: b.xMm + b.widthMm * 0.4, y: b.yMm + b.heightMm * 0.4 });
  }

  for (const pt of samplePoints) {
    let zTopCover = 0;
    let zPcbTop = 0;
    let zPcbBot = 0;
    let zBotCover = 0;
    const hitIds: string[] = [];

    for (const b of blocks) {
      const r = getBlockRect(b);
      if (pt.x >= r.minX && pt.x <= r.maxX && pt.y >= r.minY && pt.y <= r.maxY) {
        hitIds.push(b.id);
        if (b.zLayer === 'top-cover') zTopCover = Math.max(zTopCover, b.thicknessMm);
        if (b.zLayer === 'pcb-top') zPcbTop = Math.max(zPcbTop, b.thicknessMm);
        if (b.zLayer === 'pcb-bottom') zPcbBot = Math.max(zPcbBot, b.thicknessMm);
        if (b.zLayer === 'bottom-cover') zBotCover = Math.max(zBotCover, b.thicknessMm);
      }
    }

    const localStack = pcb.thicknessMm + zTopCover + zPcbTop + zPcbBot + zBotCover;
    if (localStack > trueOverlapMaxZ) {
      trueOverlapMaxZ = localStack;
    }
    if (localStack > innerThickness + 0.05) {
      hitIds.forEach((id) => offendingZBlockIds.add(id));
    }
  }

  worstStackZ = Math.max(trueOverlapMaxZ, pcb.thicknessMm);

  if (worstStackZ > innerThickness + 0.05) {
    issues.push({
      id: 'z-stackup-overflow',
      severity: 'error',
      code: 'Z_OVERFLOW',
      title: 'Z 轴叠层限高溢出（与上下盖干涉）',
      detail: `局部最大叠层厚度 ${worstStackZ.toFixed(1)}mm 超出外壳净空高度 ${innerThickness.toFixed(1)}mm（机身 ${enclosure.thicknessMm}mm - 双壁 ${ (enclosure.wallThicknessMm * 2).toFixed(1) }mm），请增加机身厚度或错开叠放。`,
      blockIds: Array.from(offendingZBlockIds),
    });
  } else if (worstStackZ > innerThickness - 0.6 && worstStackZ <= innerThickness + 0.05) {
    issues.push({
      id: 'z-stackup-tight',
      severity: 'warning',
      code: 'Z_OVERFLOW',
      title: 'Z 轴装配余量极紧（< 0.6mm）',
      detail: `当前叠层 ${worstStackZ.toFixed(1)}mm，外壳内腔 ${innerThickness.toFixed(1)}mm，建议预留至少 0.6mm 泡棉与公差空间。`,
      blockIds: Array.from(offendingZBlockIds),
    });
  }

  return issues;
}

export function calculatePhysicalMetrics(spec: ProductSpec): PhysicalMetrics {
  const { enclosure, pcb, blocks, market } = spec;

  const outerVolumeMm3 = enclosure.widthMm * enclosure.heightMm * enclosure.thicknessMm;
  const innerWidth = Math.max(1, enclosure.widthMm - enclosure.wallThicknessMm * 2);
  const innerHeight = Math.max(1, enclosure.heightMm - enclosure.wallThicknessMm * 2);
  const internalCavityThicknessMm = Math.max(0.5, enclosure.thicknessMm - enclosure.wallThicknessMm * 2);
  const innerVolumeMm3 = innerWidth * innerHeight * internalCavityThicknessMm;
  const shellVolumeCm3 = Math.max(0, (outerVolumeMm3 - innerVolumeMm3) / 1000);

  // ABS/PC ~1.18 g/cm3, Aluminum ~2.7 g/cm3
  const shellDensity = enclosure.finish === 'anodized' ? 2.65 : 1.22;
  const shellWeightG = shellVolumeCm3 * shellDensity;
  const pcbWeightG = ((pcb.widthMm * pcb.heightMm * pcb.thicknessMm) / 1000) * 1.85;

  let blocksVolumeMm3 = pcb.widthMm * pcb.heightMm * pcb.thicknessMm;
  let blocksWeightG = 0;
  let blocksCostCny = 0;
  let displayAreaMm2 = 0;
  let batteryVolumeMm3 = 0;

  for (const b of blocks) {
    const vol = b.widthMm * b.heightMm * b.thicknessMm;
    blocksVolumeMm3 += vol;
    blocksWeightG += b.weightG;
    blocksCostCny += b.costCny;
    if (b.category === 'display') {
      displayAreaMm2 += b.widthMm * b.heightMm;
    }
    if (b.category === 'battery') {
      batteryVolumeMm3 += vol;
    }
  }

  // Enclosure + PCB manufacturing overhead estimate
  const enclosureCost = enclosure.finish === 'anodized' ? 18 : 6;
  const pcbBaseCost = 4;
  const bomExactCny = Math.round(blocksCostCny + enclosureCost + pcbBaseCost);
  const bomMinCny = Math.max(10, Math.round(bomExactCny * 0.9));
  const bomMaxCny = Math.round(bomExactCny * 1.15);

  const bomCeilingCny = calculateBomCeiling(
    market.pricing.targetRetailPrice,
    market.pricing.targetMarginPercent,
  );

  // Compute max overlapping Z stackup accurately (matching checkPcbClearance corner sampling)
  let maxStackupThicknessMm = pcb.thicknessMm;
  const samplePoints: { x: number; y: number }[] = [{ x: 0, y: 0 }];
  for (const b of blocks) {
    samplePoints.push({ x: b.xMm, y: b.yMm });
    samplePoints.push({ x: b.xMm - b.widthMm * 0.4, y: b.yMm - b.heightMm * 0.4 });
    samplePoints.push({ x: b.xMm + b.widthMm * 0.4, y: b.yMm + b.heightMm * 0.4 });
    samplePoints.push({ x: b.xMm - b.widthMm * 0.4, y: b.yMm + b.heightMm * 0.4 });
    samplePoints.push({ x: b.xMm + b.widthMm * 0.4, y: b.yMm - b.heightMm * 0.4 });
  }
  for (const pt of samplePoints) {
    let tc = 0;
    let ptZ = 0;
    let pbZ = 0;
    let bc = 0;
    for (const b of blocks) {
      const r = getBlockRect(b);
      if (pt.x >= r.minX && pt.x <= r.maxX && pt.y >= r.minY && pt.y <= r.maxY) {
        if (b.zLayer === 'top-cover') tc = Math.max(tc, b.thicknessMm);
        if (b.zLayer === 'pcb-top') ptZ = Math.max(ptZ, b.thicknessMm);
        if (b.zLayer === 'pcb-bottom') pbZ = Math.max(pbZ, b.thicknessMm);
        if (b.zLayer === 'bottom-cover') bc = Math.max(bc, b.thicknessMm);
      }
    }
    maxStackupThicknessMm = Math.max(maxStackupThicknessMm, pcb.thicknessMm + tc + ptZ + pbZ + bc);
  }

  const zUtilizationPercent = Math.round((maxStackupThicknessMm / internalCavityThicknessMm) * 100);
  const volumeFillPercent = Math.round((blocksVolumeMm3 / Math.max(1, innerVolumeMm3)) * 100);
  const frontAreaMm2 = Math.max(1, enclosure.widthMm * enclosure.heightMm);
  const screenAreaRatioPercent = Math.min(100, Math.round((displayAreaMm2 / frontAreaMm2) * 100));
  const batteryVolumeRatioPercent = Math.min(100, Math.round((batteryVolumeMm3 / Math.max(1, innerVolumeMm3)) * 100));

  let bomStatus: 'ok' | 'warning' | 'over' = 'ok';
  if (!market.skipped && bomCeilingCny > 0) {
    if (bomExactCny > bomCeilingCny) bomStatus = 'over';
    else if (bomExactCny > bomCeilingCny * 0.9) bomStatus = 'warning';
  }

  let volumeStatus: 'ok' | 'warning' | 'over' = 'ok';
  if (zUtilizationPercent > 100 || volumeFillPercent > 92) volumeStatus = 'over';
  else if (zUtilizationPercent > 88 || volumeFillPercent > 75) volumeStatus = 'warning';

  return {
    outerWidthMm: Number(enclosure.widthMm.toFixed(1)),
    outerHeightMm: Number(enclosure.heightMm.toFixed(1)),
    outerThicknessMm: Number(enclosure.thicknessMm.toFixed(1)),
    enclosureVolumeCm3: Number((outerVolumeMm3 / 1000).toFixed(1)),
    internalCavityThicknessMm: Number(internalCavityThicknessMm.toFixed(1)),
    maxStackupThicknessMm: Number(maxStackupThicknessMm.toFixed(1)),
    zUtilizationPercent,
    blocksVolumeCm3: Number((blocksVolumeMm3 / 1000).toFixed(1)),
    volumeFillPercent,
    estimatedWeightG: Math.round(shellWeightG + pcbWeightG + blocksWeightG),
    screenAreaRatioPercent,
    batteryVolumeRatioPercent,
    bomMinCny,
    bomMaxCny,
    bomExactCny,
    bomCeilingCny,
    bomStatus,
    volumeStatus,
  };
}
