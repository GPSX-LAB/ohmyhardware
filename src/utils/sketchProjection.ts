import type {
  EnclosureSpec,
  FaceSide,
  HardwareInterface,
  InterfaceType,
  ProductSpec,
} from '../types/spec';

export interface Point2D {
  x: number;
  y: number;
}

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

/**
 * Standard 30-degree engineering isometric projection.
 * Product coordinates: X = width (right), Y = height (up), Z = thickness (front toward viewer).
 */
export function projectIso(p: Point3D, scale: number, originX: number, originY: number): Point2D {
  const cos30 = Math.cos(Math.PI / 6); // 0.866
  const sin30 = 0.5;
  // View looking from front-top-right toward origin:
  // +X goes down-right, +Z goes down-left, +Y goes straight up
  const sx = (p.x - p.z) * cos30;
  const sy = (p.x + p.z) * sin30 - p.y;
  return {
    x: originX + sx * scale,
    y: originY + sy * scale,
  };
}

export interface InterfaceAnchor3D {
  id: string;
  name: string;
  type: InterfaceType;
  face: FaceSide;
  center: Point3D;
  normal: Point3D;
  widthMm: number;
  heightMm: number;
  offsetXMm: number;
  offsetYMm: number;
  orientation: 'horizontal' | 'vertical';
  isVisibleInIso: boolean;
}

export const FACE_ORDER: FaceSide[] = ['top', 'bottom', 'right', 'left', 'front', 'back'];

export const FACE_META: Record<
  FaceSide,
  { labelZh: string; labelEn: string; shortZh: string; isIsoFrontVisible: boolean }
> = {
  front: { labelZh: '正面视图', labelEn: 'FRONT', shortZh: '正面', isIsoFrontVisible: true },
  back: { labelZh: '背面视图', labelEn: 'BACK', shortZh: '背面', isIsoFrontVisible: false },
  top: { labelZh: '顶面视图', labelEn: 'TOP', shortZh: '顶面', isIsoFrontVisible: true },
  bottom: { labelZh: '底面视图', labelEn: 'BOTTOM', shortZh: '底面', isIsoFrontVisible: false },
  right: { labelZh: '右侧视图', labelEn: 'RIGHT', shortZh: '右侧', isIsoFrontVisible: true },
  left: { labelZh: '左侧视图', labelEn: 'LEFT', shortZh: '左侧', isIsoFrontVisible: false },
};

/**
 * Clamp an interface's 2D offset on its host face so it stays physically seated on the enclosure face
 * without hanging off into empty air or clipping past the corner fillet.
 */
export function clampInterfaceOffsetOnFace(
  iface: Pick<HardwareInterface, 'face' | 'offsetXMm' | 'offsetYMm' | 'widthMm' | 'heightMm' | 'orientation'>,
  enclosure: Pick<EnclosureSpec, 'widthMm' | 'heightMm' | 'thicknessMm' | 'cornerRadiusMm'>,
): { offsetXMm: number; offsetYMm: number } {
  const { widthMm: W, heightMm: H, thicknessMm: T, cornerRadiusMm: R } = enclosure;
  const effW = iface.orientation === 'vertical' ? iface.heightMm : iface.widthMm;
  const effH = iface.orientation === 'vertical' ? iface.widthMm : iface.heightMm;

  const clamp = (val: number, limit: number) => {
    const safeLimit = Math.max(0, limit);
    return Math.max(-safeLimit, Math.min(safeLimit, val));
  };

  const edgeCornerInset = Math.min(R * 0.45, 5);

  switch (iface.face) {
    case 'front':
    case 'back':
      return {
        offsetXMm: clamp(iface.offsetXMm, W / 2 - effW / 2 - 1.5),
        offsetYMm: clamp(iface.offsetYMm, H / 2 - effH / 2 - 1.5),
      };
    case 'top':
    case 'bottom':
      return {
        offsetXMm: clamp(iface.offsetXMm, W / 2 - effW / 2 - edgeCornerInset),
        offsetYMm: clamp(iface.offsetYMm, T / 2 - effH / 2 - 0.8),
      };
    case 'right':
    case 'left':
      return {
        offsetXMm: clamp(iface.offsetXMm, H / 2 - effW / 2 - edgeCornerInset),
        offsetYMm: clamp(iface.offsetYMm, T / 2 - effH / 2 - 0.8),
      };
  }
}

export function computeInterfaceAnchors(spec: ProductSpec): InterfaceAnchor3D[] {
  const { widthMm: W, heightMm: H, thicknessMm: T } = spec.enclosure;
  const hw = W / 2;
  const hh = H / 2;
  const ht = T / 2;

  return spec.interfaces.map((iface) => {
    const clamped = clampInterfaceOffsetOnFace(iface, spec.enclosure);
    let center: Point3D = { x: 0, y: 0, z: ht };
    let normal: Point3D = { x: 0, y: 0, z: 1 };

    switch (iface.face) {
      case 'front':
        center = { x: clamped.offsetXMm, y: clamped.offsetYMm, z: ht };
        normal = { x: 0, y: 0, z: 1 };
        break;
      case 'back':
        center = { x: -clamped.offsetXMm, y: clamped.offsetYMm, z: -ht };
        normal = { x: 0, y: 0, z: -1 };
        break;
      case 'right':
        center = { x: hw, y: clamped.offsetXMm, z: clamped.offsetYMm };
        normal = { x: 1, y: 0, z: 0 };
        break;
      case 'left':
        center = { x: -hw, y: clamped.offsetXMm, z: clamped.offsetYMm };
        normal = { x: -1, y: 0, z: 0 };
        break;
      case 'top':
        center = { x: clamped.offsetXMm, y: hh, z: clamped.offsetYMm };
        normal = { x: 0, y: 1, z: 0 };
        break;
      case 'bottom':
        center = { x: clamped.offsetXMm, y: -hh, z: clamped.offsetYMm };
        normal = { x: 0, y: -1, z: 0 };
        break;
    }

    return {
      id: iface.id,
      name: iface.name,
      type: iface.type,
      face: iface.face,
      center,
      normal,
      widthMm: iface.widthMm,
      heightMm: iface.heightMm,
      offsetXMm: clamped.offsetXMm,
      offsetYMm: clamped.offsetYMm,
      orientation: iface.orientation,
      isVisibleInIso: FACE_META[iface.face].isIsoFrontVisible,
    };
  });
}

export interface FacePort2D {
  index: number;
  iface: HardwareInterface;
  /** Horizontal center position relative to face center (mm, +right) */
  uMm: number;
  /** Vertical center position relative to face center (mm, +up) */
  vMm: number;
  /** Drawn width on this 2D orthographic face (mm) */
  drawWMm: number;
  /** Drawn height on this 2D orthographic face (mm) */
  drawHMm: number;
}

export interface FaceViewGroup {
  face: FaceSide;
  labelZh: string;
  labelEn: string;
  /** 2D face width in mm */
  faceWMm: number;
  /** 2D face height in mm */
  faceHMm: number;
  /** Whether the face is an elongated perimeter strip (top/bottom horizontal or left/right vertical) */
  axisLayout: 'horizontal-strip' | 'vertical-strip' | 'planar';
  ports: FacePort2D[];
}

/**
 * Group all hardware interfaces by their enclosure face with accurate 2D orthographic face
 * coordinates so each face can be rendered as an uncluttered per-face engineering detail view.
 */
export function groupInterfacesByFace(
  spec: ProductSpec,
  options: { includeEmptyFaces?: boolean } = {},
): FaceViewGroup[] {
  const { widthMm: W, heightMm: H, thicknessMm: T } = spec.enclosure;
  const indexById = new Map<string, number>();
  spec.interfaces.forEach((iface, i) => indexById.set(iface.id, i + 1));

  const groups: FaceViewGroup[] = [];

  for (const face of FACE_ORDER) {
    const faceIfaces = spec.interfaces.filter((i) => i.face === face);
    if (faceIfaces.length === 0 && !options.includeEmptyFaces) continue;

    let faceWMm = W;
    let faceHMm = H;
    let axisLayout: FaceViewGroup['axisLayout'] = 'planar';

    if (face === 'top' || face === 'bottom') {
      faceWMm = W;
      faceHMm = T;
      axisLayout = 'horizontal-strip';
    } else if (face === 'right' || face === 'left') {
      faceWMm = T;
      faceHMm = H;
      axisLayout = 'vertical-strip';
    } else {
      faceWMm = W;
      faceHMm = H;
      axisLayout = 'planar';
    }

    const ports: FacePort2D[] = faceIfaces.map((iface) => {
      const clamped = clampInterfaceOffsetOnFace(iface, spec.enclosure);
      const isVert = iface.orientation === 'vertical';
      const spanPrimary = isVert ? iface.heightMm : iface.widthMm;
      const spanSecondary = isVert ? iface.widthMm : iface.heightMm;

      if (face === 'right' || face === 'left') {
        // Side elevation: vertical axis = device height (offsetXMm), horizontal axis = device thickness (offsetYMm)
        const uMm = face === 'right' ? -clamped.offsetYMm : clamped.offsetYMm;
        const vMm = clamped.offsetXMm;
        return {
          index: indexById.get(iface.id) ?? 1,
          iface,
          uMm,
          vMm,
          drawWMm: spanSecondary,
          drawHMm: spanPrimary,
        };
      }

      if (face === 'top' || face === 'bottom') {
        // Top/Bottom edge: horizontal axis = device width (offsetXMm), vertical axis = device thickness (offsetYMm)
        return {
          index: indexById.get(iface.id) ?? 1,
          iface,
          uMm: clamped.offsetXMm,
          vMm: face === 'top' ? -clamped.offsetYMm : clamped.offsetYMm,
          drawWMm: spanPrimary,
          drawHMm: spanSecondary,
        };
      }

      // Front / Back planar face
      return {
        index: indexById.get(iface.id) ?? 1,
        iface,
        uMm: clamped.offsetXMm,
        vMm: clamped.offsetYMm,
        drawWMm: spanPrimary,
        drawHMm: spanSecondary,
      };
    });

    groups.push({
      face,
      labelZh: FACE_META[face].labelZh,
      labelEn: FACE_META[face].labelEn,
      faceWMm,
      faceHMm,
      axisLayout,
      ports,
    });
  }

  // Always return at least Front + Top + Right if user has zero interfaces yet so the canvas is never blank
  if (groups.length === 0) {
    return (['front', 'top', 'right'] as FaceSide[]).map((face) => ({
      face,
      labelZh: FACE_META[face].labelZh,
      labelEn: FACE_META[face].labelEn,
      faceWMm: face === 'right' ? T : W,
      faceHMm: face === 'top' ? T : H,
      axisLayout: face === 'top' ? 'horizontal-strip' : face === 'right' ? 'vertical-strip' : 'planar',
      ports: [],
    }));
  }

  return groups;
}

export interface LabelSlotInput {
  id: string;
  idealPos: number;
}

export interface LabelSlotResult {
  id: string;
  pos: number;
}

/**
 * Resolve 1D label collisions along an axis (vertical column or horizontal strip)
 * so callout labels stay ordered, stay within [minPos, maxPos], and maintain >= minGap spacing.
 */
export function layoutNonOverlappingLabels(
  items: LabelSlotInput[],
  minPos: number,
  maxPos: number,
  minGap: number,
): LabelSlotResult[] {
  if (items.length === 0) return [];
  if (items.length === 1) {
    return [
      {
        id: items[0].id,
        pos: Math.max(minPos, Math.min(maxPos, items[0].idealPos)),
      },
    ];
  }

  const sorted = [...items].sort((a, b) => a.idealPos - b.idealPos);
  const availSpan = Math.max(0, maxPos - minPos);
  const effectiveGap =
    minGap * (sorted.length - 1) > availSpan
      ? availSpan / Math.max(1, sorted.length - 1)
      : minGap;

  const positions = sorted.map((it) => Math.max(minPos, Math.min(maxPos, it.idealPos)));

  // Forward pass: enforce minimum gap downward/rightward
  for (let i = 1; i < positions.length; i++) {
    if (positions[i] < positions[i - 1] + effectiveGap) {
      positions[i] = positions[i - 1] + effectiveGap;
    }
  }

  // Backward pass: if last item overflowed maxPos, shift cluster back cleanly
  if (positions[positions.length - 1] > maxPos) {
    positions[positions.length - 1] = maxPos;
    for (let i = positions.length - 2; i >= 0; i--) {
      if (positions[i] > positions[i + 1] - effectiveGap) {
        positions[i] = positions[i + 1] - effectiveGap;
      }
    }
  }

  // Final clamp guard
  if (positions[0] < minPos) {
    positions[0] = minPos;
    for (let i = 1; i < positions.length; i++) {
      positions[i] = Math.min(maxPos, Math.max(positions[i], positions[i - 1] + effectiveGap));
    }
  }

  return sorted.map((it, idx) => ({ id: it.id, pos: positions[idx] }));
}
