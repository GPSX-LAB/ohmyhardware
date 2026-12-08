import type {
  BlockCategory,
  EnclosureStyle,
  FaceSide,
  FormFactor,
  HardwareInterface,
  InterfaceType,
  PhysicalBlock,
  PhysicalControl,
  ProductSpec,
  ScreenPage,
  SurfaceFinish,
  ZLayer,
} from '../types/spec';

export interface NewProjectInput {
  name: string;
  ideaPrompt: string;
  formFactor: FormFactor;
  style: EnclosureStyle;
  targetRetailPrice: number;
  targetMarginPercent: number;
  mode: 'idea' | 'blank';
}

const VALID_FORM_FACTORS: FormFactor[] = ['handheld', 'desktop', 'wearable', 'wall-mounted'];
const VALID_STYLES: EnclosureStyle[] = ['chamfer-box', 'pebble-capsule', 'split-shell'];
const VALID_FINISHES: SurfaceFinish[] = ['matte', 'anodized', 'satin'];
const VALID_CATEGORIES: BlockCategory[] = ['display', 'battery', 'mcu', 'sensor', 'audio', 'magnet', 'other'];
const VALID_ZLAYERS: ZLayer[] = ['top-cover', 'pcb-top', 'pcb-bottom', 'bottom-cover'];
const VALID_FACES: FaceSide[] = ['front', 'back', 'left', 'right', 'top', 'bottom'];
const VALID_IF_TYPES: InterfaceType[] = [
  'usb-c',
  'usb-a',
  'hdmi',
  'micro-hdmi',
  'rj45',
  'audio-35',
  'dc-jack',
  'sma',
  'tf-slot',
  'toggle-switch',
  'reset-pin',
  'pogo-pin',
  'mic-hole',
  'lanyard',
  'sensor-window',
  'button',
  'dial',
];

/**
 * Normalizes LLM-outputted or legacy interface type synonyms into a valid InterfaceType enum.
 */
export function normalizeInterfaceType(rawType?: string, rawName?: string): InterfaceType {
  const cleaned = String(rawType || '')
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, '-');
  if (VALID_IF_TYPES.includes(cleaned as InterfaceType)) {
    return cleaned as InterfaceType;
  }

  const combined = `${cleaned} ${String(rawName || '').toLowerCase()}`;
  if (/micro[\s_-]*hdmi|type[\s_-]*d/.test(combined)) return 'micro-hdmi';
  if (/hdmi/.test(combined)) return 'hdmi';
  if (/usb[\s_-]*c|type[\s_-]*c|usbc/.test(combined)) return 'usb-c';
  if (/usb[\s_-]*a|type[\s_-]*a|usba/.test(combined)) return 'usb-a';
  if (/rj45|ethernet|lan|网口|千兆/.test(combined)) return 'rj45';
  if (/3\.5|audio|headphone|earphone|aux|trs|耳机|音频/.test(combined)) return 'audio-35';
  if (/dc[\s_-]*005|dc[\s_-]*jack|barrel|圆口电源|电源插口/.test(combined)) return 'dc-jack';
  if (/sma|antenna|rf|天线座|射频/.test(combined)) return 'sma';
  if (/tf|microsd|sd卡|存储卡|\bsd\b/.test(combined)) return 'tf-slot';
  if (/toggle|slider|slide|power[\s_-]*switch|switch|拨动|拨片|开关/.test(combined)) {
    return 'toggle-switch';
  }
  if (/dial|knob|encoder|rotary|wheel|ec11|旋钮|滚轮|编码器/.test(combined)) return 'dial';
  if (/pogo|spring[\s_-]*pin|探针|顶针/.test(combined)) return 'pogo-pin';
  if (/reset|pinhole|复位|卡针/.test(combined)) return 'reset-pin';
  if (/mic|拾音|麦克风/.test(combined)) return 'mic-hole';
  if (/lanyard|strap|挂绳/.test(combined)) return 'lanyard';
  if (/sensor|vent|grille|格栅|传感|开窗/.test(combined)) return 'sensor-window';
  return 'button';
}

function slugifyId(name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return `${ascii || 'idea'}-${Date.now().toString(36).slice(-5)}`;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function defaultDimsForFormFactor(ff: FormFactor): { w: number; h: number; t: number } {
  switch (ff) {
    case 'wearable':
      return { w: 54, h: 48, t: 13.5 };
    case 'handheld':
      return { w: 88, h: 54, t: 14.5 };
    case 'wall-mounted':
      return { w: 92, h: 64, t: 14 };
    case 'desktop':
    default:
      return { w: 84, h: 54, t: 15 };
  }
}

/**
 * Builds a clean, collision-free blank hardware chassis ready to define from scratch.
 */
export function createBlankSpec(input: NewProjectInput): ProductSpec {
  const cleanName = input.name.trim() || '未命名硬件想法';
  const prompt = input.ideaPrompt.trim();
  const dims = defaultDimsForFormFactor(input.formFactor);
  const wall = 1.4;
  const pcbW = round1(dims.w - wall * 2 - 4);
  const pcbH = round1(dims.h - wall * 2 - 4);
  const pcbT = 1.2;
  const cornerRadius = input.style === 'pebble-capsule' ? 16 : input.style === 'chamfer-box' ? 4.5 : 8;
  const retail = Math.max(19, Math.round(input.targetRetailPrice || 199));
  const margin = clamp(Math.round(input.targetMarginPercent || 65), 10, 90);

  const dispW = round1(Math.min(pcbW - 14, dims.w * 0.52));
  const dispH = round1(Math.min(pcbH - 12, dims.h * 0.56));
  const batW = round1(Math.min(pcbW - 18, 34));
  const batH = round1(Math.min(pcbH - 14, 24));
  const holeX = round1(pcbW / 2 - 4);
  const holeY = round1(pcbH / 2 - 4);

  return {
    meta: {
      id: slugifyId(cleanName),
      name: cleanName,
      subtitle: prompt ? prompt.slice(0, 36) : '全新硬件概念原型底稿',
      version: 'v0.1',
      updatedAt: new Date().toISOString().slice(0, 10),
    },
    idea: {
      scenario: prompt || '请在此补充该硬件产品的核心使用场景、交互瞬间与工作环境。',
      targetAudience: '待定义目标人群',
      formFactor: input.formFactor,
      painPoints: ['待补充现有竞品痛点 1', '待补充现有竞品痛点 2'],
      valueProposition: prompt || `${cleanName} 核心价值主张`,
    },
    market: {
      skipped: false,
      competitors: [],
      pricing: {
        targetRetailPrice: retail,
        targetMarginPercent: margin,
        currency: '¥',
      },
      differentiation: {
        subtractions: ['待明确比竞品做的减法'],
        coreAdvantages: ['待明确核心差异化亮点'],
      },
    },
    enclosure: {
      widthMm: dims.w,
      heightMm: dims.h,
      thicknessMm: dims.t,
      cornerRadiusMm: cornerRadius,
      wallThicknessMm: wall,
      bevelMm: input.style === 'chamfer-box' ? 1.5 : 1.0,
      style: input.style,
      primaryColor: '#ECECE7',
      secondaryColor: '#2B313B',
      accentColor: '#3B82F6',
      finish: 'matte',
    },
    pcb: {
      widthMm: pcbW,
      heightMm: pcbH,
      thicknessMm: pcbT,
      cornerRadiusMm: Math.max(2, round1(cornerRadius - 3)),
      color: '#1E5B45',
      mountingHoles: [
        { id: 'mh-1', xMm: -holeX, yMm: holeY, diameterMm: 2.2 },
        { id: 'mh-2', xMm: holeX, yMm: holeY, diameterMm: 2.2 },
        { id: 'mh-3', xMm: -holeX, yMm: -holeY, diameterMm: 2.2 },
        { id: 'mh-4', xMm: holeX, yMm: -holeY, diameterMm: 2.2 },
      ],
      keepoutZones: [
        {
          id: 'kz-ant',
          name: '无线天线净空区',
          type: 'antenna',
          xMm: round1(-pcbW / 2 + 8),
          yMm: round1(pcbH / 2 - 5),
          widthMm: 12,
          heightMm: 6,
        },
      ],
    },
    blocks: [
      {
        id: 'blk-display',
        name: '前置显示屏模组',
        category: 'display',
        widthMm: dispW,
        heightMm: dispH,
        thicknessMm: 1.8,
        weightG: 10,
        costCny: 16,
        xMm: 0,
        yMm: 0,
        zLayer: 'top-cover',
        color: '#202632',
      },
      {
        id: 'blk-mcu',
        name: '主控核心模组 (MCU/BLE)',
        category: 'mcu',
        widthMm: 16,
        heightMm: 14,
        thicknessMm: 2.6,
        weightG: 3.5,
        costCny: 11,
        xMm: 2,
        yMm: 0,
        zLayer: 'pcb-top',
        color: '#3B4252',
      },
      {
        id: 'blk-battery',
        name: '内置锂电池包',
        category: 'battery',
        widthMm: batW,
        heightMm: batH,
        thicknessMm: 4.0,
        weightG: 18,
        costCny: 10,
        xMm: 4,
        yMm: -2,
        zLayer: 'pcb-bottom',
        color: '#64748B',
      },
    ],
    interfaces: [
      {
        id: 'if-usbc',
        name: 'USB-C 充电/数据口',
        type: 'usb-c',
        face: 'bottom',
        offsetXMm: 0,
        offsetYMm: 0,
        widthMm: 9.2,
        heightMm: 3.4,
        depthMm: 7.2,
        orientation: 'horizontal',
        bindToPcbEdge: true,
      },
      {
        id: 'if-btn-main',
        name: '多功能实体按键',
        type: 'button',
        face: 'right',
        offsetXMm: 0,
        offsetYMm: 0,
        widthMm: 9.0,
        heightMm: 3.6,
        depthMm: 4.0,
        orientation: 'horizontal',
        bindToPcbEdge: true,
      },
    ],
    ux: {
      controls: [
        {
          id: 'ctrl-main',
          name: '多功能主按键',
          type: 'button',
          face: 'right',
          offsetXMm: 0,
          offsetYMm: 0,
          color: '#3B82F6',
          actions: [
            { trigger: 'click', actionType: 'next-screen', description: '短按切换屏幕状态页' },
            { trigger: 'long-press', actionType: 'cycle-led', description: '长按切换状态灯模式' },
          ],
        },
      ],
      led: {
        enabled: true,
        color: '#22C55E',
        mode: 'solid',
      },
      screen: {
        displayType: 'oled',
        widthPx: 256,
        heightPx: 128,
        activeScreenId: 'scr-home',
        screens: [
          {
            id: 'scr-home',
            name: '主工作页',
            layout: 'status',
            title: `${cleanName.toUpperCase()} · READY`,
            subtitle: prompt ? prompt.slice(0, 32) : '原型待机主页',
            primaryValue: '01',
            unit: 'MODE',
            secondaryMetrics: [
              { label: '电量', value: '95%' },
              { label: '连接', value: 'BLE' },
              { label: '状态', value: '就绪' },
            ],
            footerHint: '点击右侧按键切换页面',
          },
          {
            id: 'scr-detail',
            name: '详情与设置页',
            layout: 'calendar',
            title: 'SETTINGS & INFO',
            subtitle: '硬件定义与状态检查',
            primaryValue: 'v0.1',
            unit: 'SPEC',
            secondaryMetrics: [
              { label: '模式', value: '标准' },
              { label: '背光', value: '自动' },
              { label: '续航', value: '14 天' },
            ],
            listItems: ['按步骤完善功能模块', '验证 Z 轴叠层净空', '导出独立 HTML 对齐书'],
            footerHint: '长按切换状态 LED',
          },
        ],
      },
    },
  };
}

/**
 * Ensures any AI-generated ProductSpec JSON is structurally complete, strictly non-EDA,
 * and physically collision-free (no Z-overflow, no out-of-bounds PCB/blocks, no keepout overlap).
 */
export function sanitizeGeneratedSpec(
  raw: Record<string, unknown>,
  input: NewProjectInput,
): ProductSpec {
  const base = createBlankSpec(input);

  const rawMeta = (raw.meta && typeof raw.meta === 'object' ? raw.meta : {}) as Record<string, unknown>;
  const rawIdea = (raw.idea && typeof raw.idea === 'object' ? raw.idea : {}) as Record<string, unknown>;
  const rawMarket = (raw.market && typeof raw.market === 'object' ? raw.market : {}) as Record<string, unknown>;
  const rawEnc = (raw.enclosure && typeof raw.enclosure === 'object' ? raw.enclosure : {}) as Record<string, unknown>;
  const rawUx = (raw.ux && typeof raw.ux === 'object' ? raw.ux : {}) as Record<string, unknown>;

  const name = typeof rawMeta.name === 'string' && rawMeta.name.trim() ? rawMeta.name.trim() : base.meta.name;
  const subtitle =
    typeof rawMeta.subtitle === 'string' && rawMeta.subtitle.trim()
      ? rawMeta.subtitle.trim()
      : base.meta.subtitle;

  const formFactor = VALID_FORM_FACTORS.includes(rawIdea.formFactor as FormFactor)
    ? (rawIdea.formFactor as FormFactor)
    : input.formFactor;

  const encStyle = VALID_STYLES.includes(rawEnc.style as EnclosureStyle)
    ? (rawEnc.style as EnclosureStyle)
    : input.style;

  const encFinish = VALID_FINISHES.includes(rawEnc.finish as SurfaceFinish)
    ? (rawEnc.finish as SurfaceFinish)
    : 'matte';

  const widthMm = round1(clamp(Number(rawEnc.widthMm) || base.enclosure.widthMm, 44, 180));
  const heightMm = round1(clamp(Number(rawEnc.heightMm) || base.enclosure.heightMm, 36, 130));
  let thicknessMm = round1(clamp(Number(rawEnc.thicknessMm) || base.enclosure.thicknessMm, 11, 36));
  const wallThicknessMm = round1(clamp(Number(rawEnc.wallThicknessMm) || 1.4, 1.0, 2.5));
  const cornerRadiusMm = round1(
    clamp(
      Number(rawEnc.cornerRadiusMm) || (encStyle === 'pebble-capsule' ? 15 : encStyle === 'chamfer-box' ? 4.5 : 8),
      2,
      Math.min(widthMm, heightMm) * 0.35,
    ),
  );

  const pcbW = round1(widthMm - wallThicknessMm * 2 - 4);
  const pcbH = round1(heightMm - wallThicknessMm * 2 - 4);
  const pcbT = 1.2;

  // Sanitize blocks & guarantee safe non-overlapping placement inside PCB cavity
  const rawBlocks = Array.isArray(raw.blocks) ? raw.blocks : [];
  const parsedBlocks: PhysicalBlock[] = [];
  for (let idx = 0; idx < rawBlocks.length && idx < 8; idx++) {
    const b = rawBlocks[idx] as Record<string, unknown>;
    if (!b || typeof b !== 'object') continue;
    const category = VALID_CATEGORIES.includes(b.category as BlockCategory)
      ? (b.category as BlockCategory)
      : 'other';
    const zLayer: ZLayer = VALID_ZLAYERS.includes(b.zLayer as ZLayer)
      ? (b.zLayer as ZLayer)
      : category === 'display'
        ? 'top-cover'
        : category === 'battery'
          ? 'pcb-bottom'
          : category === 'magnet'
            ? 'bottom-cover'
            : 'pcb-top';

    const maxW = round1(pcbW - 6);
    const maxH = round1(pcbH - 6);
    const bw = round1(clamp(Number(b.widthMm) || 18, 6, Math.max(8, maxW)));
    const bh = round1(clamp(Number(b.heightMm) || 14, 6, Math.max(8, maxH)));
    const bt = round1(
      clamp(
        Number(b.thicknessMm) || (category === 'battery' ? 4.0 : category === 'display' ? 1.8 : 2.5),
        0.8,
        category === 'battery' ? 5.5 : 4.2,
      ),
    );

    parsedBlocks.push({
      id: typeof b.id === 'string' && b.id.trim() ? b.id.trim() : `blk-${idx + 1}`,
      name: typeof b.name === 'string' && b.name.trim() ? b.name.trim() : `模块 ${idx + 1}`,
      category,
      widthMm: bw,
      heightMm: bh,
      thicknessMm: bt,
      weightG: round1(clamp(Number(b.weightG) || 5, 0.5, 200)),
      costCny: Math.round(clamp(Number(b.costCny) || 10, 1, 800)),
      xMm: 0,
      yMm: 0,
      zLayer,
      color: typeof b.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.color) ? b.color : '#475569',
      notes: typeof b.notes === 'string' ? b.notes : undefined,
    });
  }

  const finalBlocks = parsedBlocks.length >= 2 ? parsedBlocks : base.blocks;

  // Deterministic collision-free packing per Z-layer (away from top-left antenna keepout zone)
  const kzWidth = 11;
  const kzHeight = 5.5;
  const kzX = round1(-pcbW / 2 + kzWidth / 2 + 1.5);
  const kzY = round1(pcbH / 2 - kzHeight / 2 - 1.5);

  const byLayer: Record<ZLayer, PhysicalBlock[]> = {
    'top-cover': [],
    'pcb-top': [],
    'pcb-bottom': [],
    'bottom-cover': [],
  };
  for (const b of finalBlocks) byLayer[b.zLayer].push(b);

  const packLayer = (items: PhysicalBlock[], avoidKeepout: boolean) => {
    if (items.length === 0) return;
    const minY = -pcbH / 2 + 2;
    const maxY = avoidKeepout ? pcbH / 2 - kzHeight - 3.5 : pcbH / 2 - 2;
    const usableH = Math.max(10, maxY - minY);
    const usableW = Math.max(12, pcbW - 4);

    // Shrink blocks proportionally if their total width in a row exceeds PCB width
    const gap = 2.0;
    const totalW = items.reduce((s, b) => s + b.widthMm, 0) + gap * (items.length - 1);
    const scaleX = totalW > usableW ? usableW / totalW : 1;

    let cursorX = -usableW / 2;
    const centerY = round1((minY + maxY) / 2);

    // Center row horizontally
    const packedWidths = items.map((b) => round1(Math.max(5, b.widthMm * scaleX)));
    const rowW = packedWidths.reduce((s, w) => s + w, 0) + gap * (items.length - 1);
    cursorX = -rowW / 2;

    items.forEach((b, i) => {
      b.widthMm = packedWidths[i];
      if (b.heightMm > usableH) {
        b.heightMm = round1(usableH);
      }
      b.xMm = round1(cursorX + b.widthMm / 2);
      b.yMm = centerY;
      cursorX += b.widthMm + gap;
    });
  };

  packLayer(byLayer['top-cover'], false);
  packLayer(byLayer['pcb-top'], true);
  packLayer(byLayer['pcb-bottom'], true);
  packLayer(byLayer['bottom-cover'], false);

  // Ensure enclosure thickness accommodates the Z-stackup with safe breathing room
  const maxLayer = (layer: ZLayer) =>
    byLayer[layer].reduce((m, b) => Math.max(m, b.thicknessMm), 0);
  const requiredInternalZ =
    pcbT +
    maxLayer('top-cover') +
    maxLayer('pcb-top') +
    maxLayer('pcb-bottom') +
    maxLayer('bottom-cover') +
    1.2;
  const minOuterThickness = round1(requiredInternalZ + wallThicknessMm * 2);
  if (thicknessMm < minOuterThickness) {
    thicknessMm = minOuterThickness;
  }

  // Sanitize interfaces
  const rawIfaces = Array.isArray(raw.interfaces) ? raw.interfaces : [];
  const parsedIfaces: HardwareInterface[] = [];
  for (let idx = 0; idx < rawIfaces.length && idx < 8; idx++) {
    const it = rawIfaces[idx] as Record<string, unknown>;
    if (!it || typeof it !== 'object') continue;
    const ifName = typeof it.name === 'string' && it.name.trim() ? it.name.trim() : `接口 ${idx + 1}`;
    const ifType: InterfaceType = normalizeInterfaceType(
      typeof it.type === 'string' ? it.type : undefined,
      ifName,
    );
    const face: FaceSide = VALID_FACES.includes(it.face as FaceSide) ? (it.face as FaceSide) : 'right';
    parsedIfaces.push({
      id: typeof it.id === 'string' && it.id.trim() ? it.id.trim() : `if-${idx + 1}`,
      name: ifName,
      type: ifType,
      face,
      offsetXMm: round1(clamp(Number(it.offsetXMm) || 0, -widthMm * 0.35, widthMm * 0.35)),
      offsetYMm: round1(clamp(Number(it.offsetYMm) || 0, -heightMm * 0.3, heightMm * 0.3)),
      widthMm: round1(clamp(Number(it.widthMm) || 9.0, 1.5, 22)),
      heightMm: round1(clamp(Number(it.heightMm) || 3.6, 1.5, 14)),
      depthMm: round1(clamp(Number(it.depthMm) || 4.5, 1.5, 14)),
      orientation: it.orientation === 'vertical' ? 'vertical' : 'horizontal',
      bindToPcbEdge: it.bindToPcbEdge !== false,
    });
  }
  const finalIfaces = parsedIfaces.length > 0 ? parsedIfaces : base.interfaces;

  // Sanitize UX screens & controls
  const rawScreen = (rawUx.screen && typeof rawUx.screen === 'object' ? rawUx.screen : {}) as Record<string, unknown>;
  const rawScreens = Array.isArray(rawScreen.screens) ? rawScreen.screens : [];
  const parsedScreens: ScreenPage[] = [];
  for (let idx = 0; idx < rawScreens.length && idx < 5; idx++) {
    const s = rawScreens[idx] as Record<string, unknown>;
    if (!s || typeof s !== 'object') continue;
    const layout =
      s.layout === 'weather' || s.layout === 'chart' || s.layout === 'calendar' || s.layout === 'status'
        ? s.layout
        : 'status';
    const secMetrics = Array.isArray(s.secondaryMetrics)
      ? s.secondaryMetrics
          .filter((m): m is { label: string; value: string } => Boolean(m && typeof m === 'object'))
          .slice(0, 3)
          .map((m) => ({
            label: String((m as Record<string, unknown>).label ?? ''),
            value: String((m as Record<string, unknown>).value ?? ''),
          }))
      : [
          { label: '电量', value: '94%' },
          { label: '状态', value: '正常' },
        ];
    parsedScreens.push({
      id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : `scr-${idx + 1}`,
      name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : `页面 ${idx + 1}`,
      layout,
      title: typeof s.title === 'string' && s.title.trim() ? s.title.trim() : name.toUpperCase(),
      subtitle: typeof s.subtitle === 'string' ? s.subtitle : subtitle,
      primaryValue: typeof s.primaryValue === 'string' ? s.primaryValue : '25:00',
      unit: typeof s.unit === 'string' ? s.unit : '',
      secondaryMetrics: secMetrics,
      chartPoints: Array.isArray(s.chartPoints)
        ? s.chartPoints.map((n) => Number(n)).filter((n) => Number.isFinite(n))
        : undefined,
      listItems: Array.isArray(s.listItems) ? s.listItems.map(String).slice(0, 4) : undefined,
      footerHint: typeof s.footerHint === 'string' ? s.footerHint : '短按按键切换页面',
    });
  }
  const finalScreens = parsedScreens.length > 0 ? parsedScreens : base.ux.screen.screens;

  const rawControls = Array.isArray(rawUx.controls) ? rawUx.controls : [];
  const parsedControls: PhysicalControl[] = [];
  for (let idx = 0; idx < rawControls.length && idx < 4; idx++) {
    const c = rawControls[idx] as Record<string, unknown>;
    if (!c || typeof c !== 'object') continue;
    const cType =
      c.type === 'button' || c.type === 'knob' || c.type === 'touch' || c.type === 'led' ? c.type : 'button';
    const face = VALID_FACES.includes(c.face as FaceSide) ? (c.face as FaceSide) : 'right';
    parsedControls.push({
      id: typeof c.id === 'string' && c.id.trim() ? c.id.trim() : `ctrl-${idx + 1}`,
      name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : `按键 ${idx + 1}`,
      type: cType,
      face,
      offsetXMm: round1(clamp(Number(c.offsetXMm) || 0, -24, 24)),
      offsetYMm: round1(clamp(Number(c.offsetYMm) || 0, -16, 16)),
      color:
        typeof c.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.color)
          ? c.color
          : typeof rawEnc.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawEnc.accentColor)
            ? rawEnc.accentColor
            : '#3B82F6',
      actions:
        cType === 'knob'
          ? [
              { trigger: 'rotate-cw', actionType: 'next-screen', description: '顺时针旋转切换下一页' },
              { trigger: 'rotate-ccw', actionType: 'prev-screen', description: '逆时针旋转返回上一页' },
              { trigger: 'click', actionType: 'cycle-led', description: '按压确认并切换灯效' },
            ]
          : [
              { trigger: 'click', actionType: 'next-screen', description: '短按切换屏幕状态页' },
              { trigger: 'long-press', actionType: 'cycle-led', description: '长按切换状态灯模式' },
            ],
    });
  }
  const finalControls = parsedControls.length > 0 ? parsedControls : base.ux.controls;

  const displayType =
    rawScreen.displayType === 'e-ink' || rawScreen.displayType === 'oled' || rawScreen.displayType === 'lcd'
      ? rawScreen.displayType
      : 'oled';

  const rawLed = (rawUx.led && typeof rawUx.led === 'object' ? rawUx.led : {}) as Record<string, unknown>;
  const rawDiff = (rawMarket.differentiation && typeof rawMarket.differentiation === 'object'
    ? rawMarket.differentiation
    : {}) as Record<string, unknown>;

  const competitors = Array.isArray(rawMarket.competitors)
    ? rawMarket.competitors
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .slice(0, 5)
        .map((c, i) => ({
          id: typeof c.id === 'string' && c.id ? c.id : `comp-${i + 1}`,
          name: String(c.name || `竞品 ${i + 1}`),
          dimensions: String(c.dimensions || '85 × 55 × 16 mm'),
          priceRange: String(c.priceRange || '¥159 - ¥299'),
          highlights: String(c.highlights || '功能完整'),
          painPoints: String(c.painPoints || '体积偏大或交互复杂'),
          isOpenSource: Boolean(c.isOpenSource),
        }))
    : [];

  const holeX = round1(pcbW / 2 - 4);
  const holeY = round1(pcbH / 2 - 4);

  return {
    meta: {
      id: slugifyId(name),
      name,
      subtitle,
      version: 'v0.1',
      updatedAt: new Date().toISOString().slice(0, 10),
    },
    idea: {
      scenario:
        typeof rawIdea.scenario === 'string' && rawIdea.scenario.trim()
          ? rawIdea.scenario.trim()
          : base.idea.scenario,
      targetAudience:
        typeof rawIdea.targetAudience === 'string' && rawIdea.targetAudience.trim()
          ? rawIdea.targetAudience.trim()
          : base.idea.targetAudience,
      formFactor,
      painPoints:
        Array.isArray(rawIdea.painPoints) && rawIdea.painPoints.length > 0
          ? rawIdea.painPoints.map(String).filter(Boolean).slice(0, 5)
          : base.idea.painPoints,
      valueProposition:
        typeof rawIdea.valueProposition === 'string' && rawIdea.valueProposition.trim()
          ? rawIdea.valueProposition.trim()
          : base.idea.valueProposition,
    },
    market: {
      skipped: false,
      competitors,
      pricing: {
        targetRetailPrice: Math.max(19, Math.round(input.targetRetailPrice || 199)),
        targetMarginPercent: clamp(Math.round(input.targetMarginPercent || 65), 10, 90),
        currency: '¥',
      },
      differentiation: {
        subtractions:
          Array.isArray(rawDiff.subtractions) && rawDiff.subtractions.length > 0
            ? rawDiff.subtractions.map(String).filter(Boolean).slice(0, 4)
            : base.market.differentiation.subtractions,
        coreAdvantages:
          Array.isArray(rawDiff.coreAdvantages) && rawDiff.coreAdvantages.length > 0
            ? rawDiff.coreAdvantages.map(String).filter(Boolean).slice(0, 4)
            : base.market.differentiation.coreAdvantages,
      },
    },
    enclosure: {
      widthMm,
      heightMm,
      thicknessMm,
      cornerRadiusMm,
      wallThicknessMm,
      bevelMm: encStyle === 'chamfer-box' ? 1.5 : 1.0,
      style: encStyle,
      primaryColor:
        typeof rawEnc.primaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawEnc.primaryColor)
          ? rawEnc.primaryColor
          : base.enclosure.primaryColor,
      secondaryColor:
        typeof rawEnc.secondaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawEnc.secondaryColor)
          ? rawEnc.secondaryColor
          : base.enclosure.secondaryColor,
      accentColor:
        typeof rawEnc.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawEnc.accentColor)
          ? rawEnc.accentColor
          : base.enclosure.accentColor,
      finish: encFinish,
    },
    pcb: {
      widthMm: pcbW,
      heightMm: pcbH,
      thicknessMm: pcbT,
      cornerRadiusMm: Math.max(2, round1(cornerRadiusMm - 3)),
      color: '#1E5B45',
      mountingHoles: [
        { id: 'mh-1', xMm: -holeX, yMm: holeY, diameterMm: 2.2 },
        { id: 'mh-2', xMm: holeX, yMm: holeY, diameterMm: 2.2 },
        { id: 'mh-3', xMm: -holeX, yMm: -holeY, diameterMm: 2.2 },
        { id: 'mh-4', xMm: holeX, yMm: -holeY, diameterMm: 2.2 },
      ],
      keepoutZones: [
        {
          id: 'kz-ant',
          name: '无线天线净空区',
          type: 'antenna',
          xMm: kzX,
          yMm: kzY,
          widthMm: kzWidth,
          heightMm: kzHeight,
        },
      ],
    },
    blocks: finalBlocks,
    interfaces: finalIfaces,
    ux: {
      controls: finalControls,
      led: {
        enabled: rawLed.enabled !== false,
        color:
          typeof rawLed.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawLed.color)
            ? rawLed.color
            : '#22C55E',
        mode: rawLed.mode === 'off' || rawLed.mode === 'blink' ? rawLed.mode : 'solid',
      },
      screen: {
        displayType,
        widthPx: displayType === 'e-ink' ? 296 : 256,
        heightPx: 128,
        activeScreenId: finalScreens[0].id,
        screens: finalScreens,
      },
    },
  };
}
