export type FormFactor = 'handheld' | 'desktop' | 'wearable' | 'wall-mounted';

export type EnclosureStyle = 'chamfer-box' | 'pebble-capsule' | 'split-shell';

export type SurfaceFinish = 'matte' | 'anodized' | 'satin';

export type BlockCategory =
  | 'display'
  | 'battery'
  | 'mcu'
  | 'sensor'
  | 'audio'
  | 'magnet'
  | 'other';

export type ZLayer = 'top-cover' | 'pcb-top' | 'pcb-bottom' | 'bottom-cover';

export type FaceSide = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export type InterfaceType =
  | 'usb-c'
  | 'usb-a'
  | 'hdmi'
  | 'micro-hdmi'
  | 'rj45'
  | 'audio-35'
  | 'dc-jack'
  | 'sma'
  | 'tf-slot'
  | 'toggle-switch'
  | 'reset-pin'
  | 'pogo-pin'
  | 'mic-hole'
  | 'lanyard'
  | 'sensor-window'
  | 'button'
  | 'dial';

export type ScaleReference = 'none' | 'coin' | 'card' | 'hand';

export type WorkspaceMode = 'vibe' | 'pro';

export type ProStep = 1 | 2 | 3 | 4 | 5 | 6;

export type MainCanvasTab = 'dual' | '3d' | 'sketch' | 'pcb' | 'ux';

export type ViewportKind = '3d' | 'sketch' | 'pcb' | 'ux';

export type ViewportLayoutMode = 'single' | 'split-h' | 'split-v' | 'quad';

export interface ViewportWorkspaceState {
  layout: ViewportLayoutMode;
  slots: [ViewportKind, ViewportKind, ViewportKind, ViewportKind];
  activeSlot: number;
  maximizedSlot: number | null;
}

export interface CompetitorItem {
  id: string;
  name: string;
  dimensions: string;
  priceRange: string;
  highlights: string;
  painPoints: string;
  isOpenSource?: boolean;
}

export interface MarketResearchSpec {
  skipped: boolean;
  competitors: CompetitorItem[];
  pricing: {
    targetRetailPrice: number;
    targetMarginPercent: number;
    currency: string;
  };
  differentiation: {
    subtractions: string[];
    coreAdvantages: string[];
  };
}

export interface PhysicalBlock {
  id: string;
  name: string;
  category: BlockCategory;
  /** Optional link to standardized mechanical package ID in standardPartsLibrary */
  standardPartId?: string;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  weightG: number;
  costCny: number;
  /** Center X relative to PCB center (mm) */
  xMm: number;
  /** Center Y relative to PCB center (mm, +Y is up/top) */
  yMm: number;
  zLayer: ZLayer;
  color: string;
  notes?: string;
}

export interface KeepoutZone {
  id: string;
  name: string;
  type: 'antenna' | 'thermal';
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export interface MountingHole {
  id: string;
  xMm: number;
  yMm: number;
  diameterMm: number;
}

export interface PcbSpatialSpec {
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  cornerRadiusMm: number;
  color: string;
  mountingHoles: MountingHole[];
  keepoutZones: KeepoutZone[];
}

export interface HardwareInterface {
  id: string;
  name: string;
  type: InterfaceType;
  /** Optional link to standardized mechanical package ID in standardPartsLibrary */
  standardPartId?: string;
  face: FaceSide;
  /** Offset along face horizontal axis from center (mm) */
  offsetXMm: number;
  /** Offset along face vertical/thickness axis from center (mm) */
  offsetYMm: number;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  orientation: 'horizontal' | 'vertical';
  bindToPcbEdge: boolean;
}

export type ControlTrigger = 'click' | 'long-press' | 'rotate-cw' | 'rotate-ccw';

export interface ControlActionRule {
  trigger: ControlTrigger;
  actionType: 'next-screen' | 'prev-screen' | 'goto-screen' | 'toggle-led' | 'cycle-led';
  targetScreenId?: string;
  description: string;
}

export interface PhysicalControl {
  id: string;
  name: string;
  type: 'button' | 'knob' | 'touch' | 'led';
  face: FaceSide;
  offsetXMm: number;
  offsetYMm: number;
  color: string;
  actions: ControlActionRule[];
}

export interface ScreenPage {
  id: string;
  name: string;
  layout: 'weather' | 'chart' | 'calendar' | 'status';
  title: string;
  subtitle: string;
  primaryValue: string;
  unit: string;
  secondaryMetrics: { label: string; value: string }[];
  chartPoints?: number[];
  listItems?: string[];
  footerHint: string;
}

export interface UxSpec {
  controls: PhysicalControl[];
  led: {
    enabled: boolean;
    color: string;
    mode: 'off' | 'solid' | 'blink';
  };
  screen: {
    displayType: 'e-ink' | 'oled' | 'lcd';
    widthPx: number;
    heightPx: number;
    activeScreenId: string;
    screens: ScreenPage[];
  };
}

export interface EnclosureSpec {
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  cornerRadiusMm: number;
  wallThicknessMm: number;
  bevelMm: number;
  style: EnclosureStyle;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  finish: SurfaceFinish;
}

export interface IdeaSpec {
  scenario: string;
  targetAudience: string;
  formFactor: FormFactor;
  painPoints: string[];
  valueProposition: string;
}

export interface ProductSpec {
  meta: {
    id: string;
    name: string;
    subtitle: string;
    version: string;
    updatedAt: string;
  };
  idea: IdeaSpec;
  market: MarketResearchSpec;
  enclosure: EnclosureSpec;
  pcb: PcbSpatialSpec;
  blocks: PhysicalBlock[];
  interfaces: HardwareInterface[];
  ux: UxSpec;
}

export interface ClearanceIssue {
  id: string;
  severity: 'error' | 'warning';
  code: 'Z_OVERFLOW' | 'WALL_COLLISION' | 'PCB_OUT_OF_BOUNDS' | 'BLOCK_OVERLAP' | 'KEEPOUT_VIOLATION';
  title: string;
  detail: string;
  blockIds: string[];
  zoneId?: string;
}

export interface PhysicalMetrics {
  outerWidthMm: number;
  outerHeightMm: number;
  outerThicknessMm: number;
  enclosureVolumeCm3: number;
  internalCavityThicknessMm: number;
  maxStackupThicknessMm: number;
  zUtilizationPercent: number;
  blocksVolumeCm3: number;
  volumeFillPercent: number;
  estimatedWeightG: number;
  screenAreaRatioPercent: number;
  batteryVolumeRatioPercent: number;
  bomMinCny: number;
  bomMaxCny: number;
  bomExactCny: number;
  bomCeilingCny: number;
  bomStatus: 'ok' | 'warning' | 'over';
  volumeStatus: 'ok' | 'warning' | 'over';
}

export interface AiChannelConfig {
  provider: 'built-in-gemini' | 'built-in-modelbest' | 'openai-compatible' | 'anthropic';
  baseUrl: string;
  apiKey: string;
  model: string;
  imageBaseUrl: string;
  imageApiKey: string;
  imageModel: string;
}
