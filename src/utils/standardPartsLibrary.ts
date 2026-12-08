import type {
  BlockCategory,
  FaceSide,
  HardwareInterface,
  InterfaceType,
  PhysicalBlock,
  ZLayer,
} from '../types/spec';

export type PartCategoryGroup = 'io-data' | 'io-power-rf' | 'io-hmi' | 'peripheral';

export type CutoutProfile =
  | 'stadium'
  | 'trapezoid-hdmi'
  | 'rect'
  | 'rj45-tab'
  | 'circle'
  | 'hex-flange'
  | 'slot-notch'
  | 'pogo-row'
  | 'grille';

export type PeripheralPackageKind =
  | 'esp32-wroom'
  | 'soc-qfn'
  | 'oled-module'
  | 'eink-module'
  | 'lipo-pouch'
  | 'cell-18650'
  | 'speaker-box'
  | 'magsafe-ring'
  | 'motor-coin'
  | 'sensor-breakout';

export interface StandardPartSpec {
  id: string;
  kind: 'interface' | 'peripheral';
  group: PartCategoryGroup;
  name: string;
  shortName: string;
  standardRef: string;
  typicalModel: string;
  /** Body bounding box in mm: Width (along panel/PCB X), Height (vertical/Z), Depth (into PCB/Y) */
  bodyMm: {
    width: number;
    height: number;
    depth: number;
  };
  /** Recommended enclosure panel cutout in mm (for interfaces) */
  cutoutMm?: {
    width: number;
    height: number;
    toleranceMm: number;
    profile: CutoutProfile;
  };
  /** Distance the flange/barrel protrudes outside the PCB edge in mm */
  edgeProtrusionMm?: number;
  /** Recommended minimum wall clearance / neighbor pitch in mm */
  minClearanceMm: number;
  mountingStyle: string;
  weightG: number;
  typicalCostCny: number;
  /** Interface mapping when kind === 'interface' */
  interfaceType?: InterfaceType;
  defaultFace?: FaceSide;
  bindToPcbEdge?: boolean;
  /** Peripheral mapping when kind === 'peripheral' */
  blockCategory?: BlockCategory;
  peripheralKind?: PeripheralPackageKind;
  defaultZLayer?: ZLayer;
  defaultColor?: string;
  notes: string;
  engineeringTips: string[];
}

export const STANDARD_PARTS_CATALOG: StandardPartSpec[] = [
  // =========================================================================
  // 1. COMMUNICATION & VIDEO INTERFACES (通信与音视频标准接口)
  // =========================================================================
  {
    id: 'std-usb-c-16p',
    kind: 'interface',
    group: 'io-data',
    name: 'USB Type-C 16P/24P 贴片母座',
    shortName: 'USB-C 母座',
    standardRef: 'USB-IF IEC 62680-1-3',
    typicalModel: 'Korean Hroparts TYPE-C-31-M-12 / GCT USB4105',
    bodyMm: { width: 8.94, height: 3.26, depth: 7.35 },
    cutoutMm: { width: 9.2, height: 3.5, toleranceMm: 0.15, profile: 'stadium' },
    edgeProtrusionMm: 0.8,
    minClearanceMm: 3.0,
    mountingStyle: 'SMT + 4 脚 DIP 沉板/板上定位脚',
    weightG: 0.9,
    typicalCostCny: 1.5,
    interfaceType: 'usb-c',
    defaultFace: 'bottom',
    bindToPcbEdge: true,
    notes: '支持正反盲插与最高 240W EPR 供电，跑道形不锈钢无缝壳体+黑色塑胶中心舌片。',
    engineeringTips: [
      '面板开孔需比金属壳外轮廓单边大 0.15~0.25mm，外圈倒 C0.5 便于插头导向',
      '沉板式（Mid-Mount）可降低 1.4mm 整机厚度，但 PCB 边缘需避让切槽',
    ],
  },
  {
    id: 'std-hdmi-type-a',
    kind: 'interface',
    group: 'io-data',
    name: 'HDMI Type-A 19P 标准母座',
    shortName: 'HDMI Type-A',
    standardRef: 'HDMI 2.1 Type-A Spec',
    typicalModel: 'Amphenol 10029449 / 卧式 19P 贴片',
    bodyMm: { width: 15.0, height: 5.5, depth: 11.2 },
    cutoutMm: { width: 15.6, height: 6.1, toleranceMm: 0.2, profile: 'trapezoid-hdmi' },
    edgeProtrusionMm: 1.2,
    minClearanceMm: 3.5,
    mountingStyle: '19-Pin SMT + 4 脚屏蔽壳固定腿',
    weightG: 2.8,
    typicalCostCny: 2.8,
    interfaceType: 'hdmi',
    defaultFace: 'left',
    bindToPcbEdge: true,
    notes: '19 针高速音视频接口，经典下切 45° 非对称梯形（D-Shape）不锈钢屏蔽壳，防止插反。',
    engineeringTips: [
      'HDMI 插头胶壳外径普遍达 20×11mm，外壳端口外围需留足 3mm 无遮挡插拔区',
      '端口深度 11.2mm，布局时注意避开后方大尺寸电池或主控芯片',
    ],
  },
  {
    id: 'std-micro-hdmi-d',
    kind: 'interface',
    group: 'io-data',
    name: 'Micro-HDMI Type-D 19P 母座',
    shortName: 'Micro-HDMI',
    standardRef: 'HDMI Type-D Compact',
    typicalModel: 'Molex 46765 / 树莓派同款 D 型',
    bodyMm: { width: 6.5, height: 2.8, depth: 7.8 },
    cutoutMm: { width: 7.0, height: 3.3, toleranceMm: 0.15, profile: 'trapezoid-hdmi' },
    edgeProtrusionMm: 0.6,
    minClearanceMm: 2.5,
    mountingStyle: '19-Pin SMT 超薄卧式贴片',
    weightG: 0.7,
    typicalCostCny: 3.2,
    interfaceType: 'micro-hdmi',
    defaultFace: 'left',
    bindToPcbEdge: true,
    notes: '适用于紧凑型便携设备（厚度 <14mm）的高清视频输出口，体积不足 Type-A 一半。',
    engineeringTips: [
      '机械强度低于 Type-A，务必采用 4 脚过孔加强焊接并与外壳紧密限位',
    ],
  },
  {
    id: 'std-usb-a-30',
    kind: 'interface',
    group: 'io-data',
    name: 'USB Type-A 3.0 卧式母座',
    shortName: 'USB-A 3.0',
    standardRef: 'USB-IF IEC 62680-2-1',
    typicalModel: 'TE 1734775 / 蓝胶 9-Pin 卧式',
    bodyMm: { width: 13.1, height: 5.6, depth: 14.0 },
    cutoutMm: { width: 13.6, height: 6.1, toleranceMm: 0.2, profile: 'rect' },
    edgeProtrusionMm: 1.0,
    minClearanceMm: 3.5,
    mountingStyle: 'DIP/SMT 混合过孔翻边屏蔽罩',
    weightG: 2.6,
    typicalCostCny: 1.8,
    interfaceType: 'usb-a',
    defaultFace: 'left',
    bindToPcbEdge: true,
    notes: '标准主机端下行接口，标志性 Pantone 300C 蓝色塑胶舌片，支持 5Gbps 数据与外设直插。',
    engineeringTips: [
      '插拔力较大（最高 35N），优先选择带前翻边弹片的屏蔽罩并在 PCB 布置定位桩',
    ],
  },
  {
    id: 'std-rj45-8p8c',
    kind: 'interface',
    group: 'io-data',
    name: 'RJ45 8P8C 屏蔽千兆网口 (带灯)',
    shortName: 'RJ45 网口',
    standardRef: 'IEC 60603-7 / 8P8C',
    typicalModel: 'HanRun HR911105A (集成网络变压器)',
    bodyMm: { width: 16.0, height: 13.5, depth: 21.5 },
    cutoutMm: { width: 16.4, height: 13.8, toleranceMm: 0.2, profile: 'rj45-tab' },
    edgeProtrusionMm: 1.0,
    minClearanceMm: 4.0,
    mountingStyle: 'DIP 过孔屏蔽罩 + 双色 LED',
    weightG: 7.4,
    typicalCostCny: 6.5,
    interfaceType: 'rj45',
    defaultFace: 'back',
    bindToPcbEdge: true,
    notes: '内置千兆磁环变压器与绿/黄双色状态灯，Z 轴高度 13.5mm，对机身最小厚度有强约束。',
    engineeringTips: [
      '整机厚度至少需 >= 18mm 才能完整容纳标准 RJ45（沉板方案可压至 ~15.5mm）',
      '板内纵深达 21.5mm，注意预留 PCB 走线与净空区',
    ],
  },
  {
    id: 'std-tf-push-push',
    kind: 'interface',
    group: 'io-data',
    name: 'MicroSD (TF) 自弹式卡槽',
    shortName: 'TF 卡槽',
    standardRef: 'SD Assoc. MicroSD Push-Push',
    typicalModel: 'Molex 502570 / TF-01A 自弹式',
    bodyMm: { width: 14.0, height: 1.85, depth: 14.5 },
    cutoutMm: { width: 12.6, height: 2.3, toleranceMm: 0.15, profile: 'slot-notch' },
    edgeProtrusionMm: 0.2,
    minClearanceMm: 2.5,
    mountingStyle: 'SMT 超薄不锈钢屏蔽壳',
    weightG: 1.1,
    typicalCostCny: 1.6,
    interfaceType: 'tf-slot',
    defaultFace: 'right',
    bindToPcbEdge: true,
    notes: '按压自弹式 MicroSD 读卡槽，卡片插入后略微内陷于外壳表面，外壳侧壁建议开指甲抠槽。',
    engineeringTips: [
      '若外壳壁厚 > 1.8mm，需在开孔下方做 3mm 宽半圆凹槽，否则手指难以按压弹出卡片',
    ],
  },
  {
    id: 'std-audio-35-trs',
    kind: 'interface',
    group: 'io-data',
    name: '3.5mm TRS 立体声音频母座',
    shortName: '3.5mm 音频',
    standardRef: 'JEITA RC-5320A / EIAJ',
    typicalModel: 'CUI SJ1-3523N / PJ-320A 贴片',
    bodyMm: { width: 6.0, height: 5.2, depth: 14.5 },
    cutoutMm: { width: 6.2, height: 6.2, toleranceMm: 0.15, profile: 'circle' },
    edgeProtrusionMm: 1.5,
    minClearanceMm: 2.5,
    mountingStyle: 'SMT/DIP 带镀镍圆形导套',
    weightG: 1.2,
    typicalCostCny: 1.2,
    interfaceType: 'audio-35',
    defaultFace: 'bottom',
    bindToPcbEdge: true,
    notes: '通用 3.5mm 耳机/线路输入输出口，前端带 Ø5.0mm 镀镍圆柱凸套，支持插入检测开关脚。',
    engineeringTips: [
      '外壳外表面需为插头台阶预留 Ø8.5mm 平面区域，避免斜面壳体顶住插头导致接触不良',
    ],
  },

  // =========================================================================
  // 2. POWER, RF & PROBE INTERFACES (电源、射频与探针接口)
  // =========================================================================
  {
    id: 'std-dc-005-barrel',
    kind: 'interface',
    group: 'io-power-rf',
    name: 'DC-005 电源圆口 (5.5×2.1mm)',
    shortName: 'DC 电源口',
    standardRef: 'CUI PJ-005A / Ø5.5×2.1mm',
    typicalModel: 'DC-005-2.0 / 2.1A 卧式电源座',
    bodyMm: { width: 9.0, height: 11.0, depth: 14.4 },
    cutoutMm: { width: 9.4, height: 11.4, toleranceMm: 0.2, profile: 'circle' },
    edgeProtrusionMm: 0.8,
    minClearanceMm: 3.0,
    mountingStyle: '3 脚 DIP 大电流插脚',
    weightG: 2.4,
    typicalCostCny: 0.9,
    interfaceType: 'dc-jack',
    defaultFace: 'back',
    bindToPcbEdge: true,
    notes: '经典 12V/24V 工业直流供电座，中心带 Ø2.1mm 实心镀镍铜针，额定承载 2A~5A。',
    engineeringTips: [
      '外壳圆形开孔直径建议 >= Ø9.2mm，保证绝大多数 5.5mm 弯头/直头电源插头完全插入',
    ],
  },
  {
    id: 'std-sma-rf-edge',
    kind: 'interface',
    group: 'io-power-rf',
    name: 'SMA-J 外螺内孔射频天线座',
    shortName: 'SMA 天线口',
    standardRef: 'MIL-STD-348 / 1/4-36 UNS',
    typicalModel: 'SMA-KHD / 板边夹板式镀金母座',
    bodyMm: { width: 8.13, height: 8.13, depth: 13.2 },
    cutoutMm: { width: 6.8, height: 6.8, toleranceMm: 0.15, profile: 'hex-flange' },
    edgeProtrusionMm: 9.5,
    minClearanceMm: 4.5,
    mountingStyle: '1.6mm 板边夹焊 / 面板六角螺母锁紧',
    weightG: 3.2,
    typicalCostCny: 3.5,
    interfaceType: 'sma',
    defaultFace: 'top',
    bindToPcbEdge: true,
    notes: '50Ω 同轴射频连接器（Wi-Fi/LoRa/GPS/SDR 必备），镀金六角法兰 + 外螺纹筒 + 白色 PTFE 介质。',
    engineeringTips: [
      '外露螺纹伸出机身约 9.5mm，且需为外接胶棒天线的 Ø12mm 旋转底座预留侧壁净空',
    ],
  },
  {
    id: 'std-pogo-pin-array',
    kind: 'interface',
    group: 'io-power-rf',
    name: 'Pogo Pin 2.54mm 弹簧顶针阵列',
    shortName: 'Pogo 探针阵',
    standardRef: '2.54mm Pitch Spring-Loaded',
    typicalModel: 'Mill-Max / 6P-12P 磁吸/调试顶针座',
    bodyMm: { width: 16.0, height: 5.0, depth: 6.5 },
    cutoutMm: { width: 16.4, height: 5.4, toleranceMm: 0.15, profile: 'pogo-row' },
    edgeProtrusionMm: 1.4,
    minClearanceMm: 3.0,
    mountingStyle: 'SMT 黑色耐高温 LCP 塑胶座 + 镀金顶针',
    weightG: 1.8,
    typicalCostCny: 4.5,
    interfaceType: 'pogo-pin',
    defaultFace: 'right',
    bindToPcbEdge: true,
    notes: '适用于底座充电、模块化拼接或便携逻辑分析仪/探针直插，镀金球面触头抗磨损。',
    engineeringTips: [
      '建议配合两侧对称 N52 磁铁或定位销使用，防止错位短接供电引脚',
    ],
  },

  // =========================================================================
  // 3. HMI, SWITCHES & ACOUSTIC OPENINGS (人机开关与声学/传感开孔)
  // =========================================================================
  {
    id: 'std-ec11-encoder',
    kind: 'interface',
    group: 'io-hmi',
    name: 'Alps EC11 编码器与滚花旋钮',
    shortName: 'EC11 旋钮',
    standardRef: 'Alps Alpine EC11E (Ø6mm D轴)',
    typicalModel: 'EC11E15244G1 + Ø14mm CNC 铝帽',
    bodyMm: { width: 14.0, height: 14.0, depth: 12.0 },
    cutoutMm: { width: 7.4, height: 7.4, toleranceMm: 0.2, profile: 'circle' },
    edgeProtrusionMm: 11.0,
    minClearanceMm: 5.0,
    mountingStyle: 'M7×0.75 面板螺母锁紧 + 5 脚带按压开关',
    weightG: 6.2,
    typicalCostCny: 5.5,
    interfaceType: 'dial',
    defaultFace: 'front',
    bindToPcbEdge: false,
    notes: '带 20/30 脉冲定位手感与下压确认开关，配阳极氧化 CNC 滚花铝帽与刻度点。',
    engineeringTips: [
      '旋钮外径普遍 Ø14~20mm，四周应留 >= 6mm 手指旋转操作空间',
    ],
  },
  {
    id: 'std-slide-switch-ss12',
    kind: 'interface',
    group: 'io-hmi',
    name: 'SS-12D00 侧拨硬件切换开关',
    shortName: '拨动开关',
    standardRef: 'SS-12D00G3 / SPDT 2.5mm 行程',
    typicalModel: 'MSK-12C02 贴片微型拨动开关',
    bodyMm: { width: 8.6, height: 3.6, depth: 4.8 },
    cutoutMm: { width: 9.0, height: 4.0, toleranceMm: 0.15, profile: 'stadium' },
    edgeProtrusionMm: 2.0,
    minClearanceMm: 2.5,
    mountingStyle: 'SMT 侧卧金属外壳 + 防滑拨柄',
    weightG: 0.5,
    typicalCostCny: 0.8,
    interfaceType: 'toggle-switch',
    defaultFace: 'bottom',
    bindToPcbEdge: true,
    notes: '物理级电源硬切断或只读保护（RO/ACT）开关，直观可视状态，防误触可靠。',
    engineeringTips: [
      '外壳滑槽总宽 = 拨柄宽度 + 行程(2.5mm) + 0.6mm 余量，避免壳壁卡滞拨柄',
    ],
  },
  {
    id: 'std-tactile-button',
    kind: 'interface',
    group: 'io-hmi',
    name: '侧按微动轻触按键 (配导向键帽)',
    shortName: '微动按键',
    standardRef: 'Omron B3F / TS-1187 侧按',
    typicalModel: '3×6×3.5mm 贴片侧按 + ABS 悬臂键帽',
    bodyMm: { width: 9.0, height: 3.6, depth: 5.2 },
    cutoutMm: { width: 9.4, height: 4.0, toleranceMm: 0.15, profile: 'stadium' },
    edgeProtrusionMm: 1.2,
    minClearanceMm: 2.5,
    mountingStyle: 'PCB 贴片微动 + 外壳分体键帽',
    weightG: 0.6,
    typicalCostCny: 1.0,
    interfaceType: 'button',
    defaultFace: 'right',
    bindToPcbEdge: true,
    notes: '带触觉定位凸筋的实体微动键，手感清脆（160gf~250gf），适合唤醒、翻页与模式切换。',
    engineeringTips: [
      '键帽与外壳四周保持 0.15~0.2mm 单边缝隙，内侧需设防脱限位台肩',
    ],
  },
  {
    id: 'std-sensor-vent',
    kind: 'interface',
    group: 'io-hmi',
    name: '温湿度/气体对流传感开窗格栅',
    shortName: '传感格栅窗',
    standardRef: 'Sensirion SHT4x / SCD4x Vent',
    typicalModel: '百叶格栅 + ePTFE 防水透气膜',
    bodyMm: { width: 10.0, height: 4.5, depth: 3.0 },
    cutoutMm: { width: 10.0, height: 4.5, toleranceMm: 0.1, profile: 'grille' },
    edgeProtrusionMm: 0,
    minClearanceMm: 3.5,
    mountingStyle: '外壳一体格栅成型',
    weightG: 0.2,
    typicalCostCny: 0.6,
    interfaceType: 'sensor-window',
    defaultFace: 'right',
    bindToPcbEdge: false,
    notes: '加速空气自然对流，缩短温湿度与 CO₂ 响应时间，配合 PCB 隔热槽降低主控自发热误差。',
    engineeringTips: [
      '尽量远离电源芯片与充电 IC（>=15mm），并在 PCB 上围绕传感器铣出隔热U形槽',
    ],
  },
  {
    id: 'std-mems-mic-hole',
    kind: 'interface',
    group: 'io-hmi',
    name: 'MEMS 硅麦声学拾音孔 (Ø1.8mm)',
    shortName: '拾音孔',
    standardRef: 'Knowles SPH0645 / Acoustic Port',
    typicalModel: 'Ø1.8mm 倒角导音孔 + 硅胶密封圈',
    bodyMm: { width: 2.2, height: 2.2, depth: 2.5 },
    cutoutMm: { width: 1.8, height: 1.8, toleranceMm: 0.1, profile: 'circle' },
    edgeProtrusionMm: 0,
    minClearanceMm: 2.0,
    mountingStyle: '外壳通孔 + 泡棉/硅胶密封套',
    weightG: 0.1,
    typicalCostCny: 0.4,
    interfaceType: 'mic-hole',
    defaultFace: 'top',
    bindToPcbEdge: false,
    notes: '紧凑声学通道，内部需通过密封胶套直连 PCB 上的 MEMS 麦克风，避免机腔回声串扰。',
    engineeringTips: [
      '声学通道长度应尽量 <= 3mm，避免产生高频亥姆霍兹共振峰',
    ],
  },
  {
    id: 'std-reset-pinhole',
    kind: 'interface',
    group: 'io-hmi',
    name: 'Ø1.6mm 复位针孔 (防误触)',
    shortName: '复位针孔',
    standardRef: 'SIM Eject Pin Ø0.8mm Compatible',
    typicalModel: 'Ø1.6mm 隐蔽圆孔 + 贴片微型轻触',
    bodyMm: { width: 1.8, height: 1.8, depth: 3.0 },
    cutoutMm: { width: 1.6, height: 1.6, toleranceMm: 0.1, profile: 'circle' },
    edgeProtrusionMm: 0,
    minClearanceMm: 2.0,
    mountingStyle: '外壳隐蔽通孔 + PCB 复位键',
    weightG: 0.1,
    typicalCostCny: 0.3,
    interfaceType: 'reset-pin',
    defaultFace: 'bottom',
    bindToPcbEdge: true,
    notes: '兼容常见卡针捅按的硬件复位/烧录孔，防止日常携带误触发重启。',
    engineeringTips: [
      '孔径建议控制在 Ø1.4~1.8mm，与 PCB 复位键中心同轴偏差 <= 0.3mm',
    ],
  },

  // =========================================================================
  // 4. STANDARDIZED PERIPHERAL MODULES (核心外设与内部大件标准 3D 封装)
  // =========================================================================
  {
    id: 'std-esp32-s3-wroom',
    kind: 'peripheral',
    group: 'peripheral',
    name: 'ESP32-S3-WROOM-1 Wi-Fi/BLE 模组',
    shortName: 'ESP32-S3 模组',
    standardRef: 'Espressif Official 18×25.5mm',
    typicalModel: 'ESP32-S3-WROOM-1-N16R8',
    bodyMm: { width: 18.0, height: 25.5, depth: 3.1 },
    minClearanceMm: 2.0,
    mountingStyle: 'SMD 41-Pin 邮票孔 + 顶部 6mm 板载天线',
    weightG: 2.5,
    typicalCostCny: 16,
    blockCategory: 'mcu',
    peripheralKind: 'esp32-wroom',
    defaultZLayer: 'pcb-top',
    defaultColor: '#94A3B8',
    notes: '行业最常用的双核 Wi-Fi+BLE 主控模组，含拉丝金属 RF 屏蔽罩与顶部 6mm 蛇形 PCB 走线天线。',
    engineeringTips: [
      '顶部 6mm 天线区域下方 PCB 必须全层净空禁止铺铜，且避免贴近金属外壳或大电池',
    ],
  },
  {
    id: 'std-fpga-soc-qfn',
    kind: 'peripheral',
    group: 'peripheral',
    name: '高速主控 / FPGA QFN-64 芯片封装',
    shortName: '主控 SoC/FPGA',
    standardRef: 'JEDEC MO-220 14×14mm QFN/BGA',
    typicalModel: 'STM32H7 / Gowin FPGA / RP2350',
    bodyMm: { width: 14.0, height: 14.0, depth: 1.8 },
    minClearanceMm: 1.5,
    mountingStyle: 'SMT 表面贴装 + 底部散热焊盘',
    weightG: 1.2,
    typicalCostCny: 28,
    blockCategory: 'mcu',
    peripheralKind: 'soc-qfn',
    defaultZLayer: 'pcb-top',
    defaultColor: '#1E293B',
    notes: '哑光黑环氧树脂芯片封装，带第 1 脚激光标识点与四周银色引线框。',
    engineeringTips: [
      '高负载主控建议上方预留 >= 1.5mm 导热硅胶垫空间贴合金属外壳散温',
    ],
  },
  {
    id: 'std-oled-096',
    kind: 'peripheral',
    group: 'peripheral',
    name: '0.96 寸 OLED SSD1306 显示模组',
    shortName: '0.96" OLED',
    standardRef: '128×64 SSD1306 / 27.3×27.8mm',
    typicalModel: '0.96" I2C/SPI OLED Module',
    bodyMm: { width: 27.3, height: 27.8, depth: 3.2 },
    minClearanceMm: 1.5,
    mountingStyle: '4×M2 螺柱孔 + 底部金色 FPC',
    weightG: 4.5,
    typicalCostCny: 12,
    blockCategory: 'display',
    peripheralKind: 'oled-module',
    defaultZLayer: 'top-cover',
    defaultColor: '#0F172A',
    notes: '高对比自发光 OLED 模组（有效显示区 21.7×10.8mm），无需背光，夜间读数清晰锐利。',
    engineeringTips: [
      '玻璃边缘极脆，外壳窗框需加 0.5mm 泡棉缓冲垫避免跌落直接顶碎屏幕',
    ],
  },
  {
    id: 'std-eink-213',
    kind: 'peripheral',
    group: 'peripheral',
    name: '2.13 寸电子墨水屏模组 (E-Ink)',
    shortName: '2.13" 墨水屏',
    standardRef: '250×122 EPD / 59.2×29.2×1.05mm',
    typicalModel: 'Good Display GDEY0213B74',
    bodyMm: { width: 59.2, height: 29.2, depth: 1.6 },
    minClearanceMm: 1.5,
    mountingStyle: '双面泡棉胶贴合 + 24-Pin 弯折 FPC',
    weightG: 6.2,
    typicalCostCny: 26,
    blockCategory: 'display',
    peripheralKind: 'eink-module',
    defaultZLayer: 'top-cover',
    defaultColor: '#E2E8F0',
    notes: '1.05mm 超薄类纸无眩光屏幕（可视区 48.55×23.71mm），断电永久保持画面，极致省电。',
    engineeringTips: [
      '底部 FPC 排线区需预留 6mm 弯折半径空间，严禁死折排线',
    ],
  },
  {
    id: 'std-lipo-803040',
    kind: 'peripheral',
    group: 'peripheral',
    name: '803040 软包聚合物锂电池 (1000mAh)',
    shortName: '1000mAh 软包电池',
    standardRef: 'IEC 62133 / 803040 Pouch Cell',
    typicalModel: '3.7V 1000mAh 带保护板 + JST-PH2.0',
    bodyMm: { width: 40.0, height: 30.0, depth: 8.0 },
    minClearanceMm: 1.5,
    mountingStyle: '双面无纺布胶固定 + 黄色 Kapton 保护头',
    weightG: 21.0,
    typicalCostCny: 16,
    blockCategory: 'battery',
    peripheralKind: 'lipo-pouch',
    defaultZLayer: 'pcb-bottom',
    defaultColor: '#64748B',
    notes: '经典铝塑膜软包电芯，顶部自带保护板与金黄耐高温绝缘胶带，厚度需预留 8% 膨胀余量。',
    engineeringTips: [
      'Z 轴方向务必在电池上方预留 0.6~0.8mm 寿命周期鼓包安全空间，底部不可有尖锐焊脚',
    ],
  },
  {
    id: 'std-cell-18650',
    kind: 'peripheral',
    group: 'peripheral',
    name: '18650 圆柱锂电芯 (3000mAh)',
    shortName: '18650 电芯',
    standardRef: 'IEC 61960 / Ø18.4×65.0mm',
    typicalModel: 'Samsung 30Q / Panasonic NCR18650B',
    bodyMm: { width: 65.0, height: 18.4, depth: 18.4 },
    minClearanceMm: 2.0,
    mountingStyle: '电池弹片盒 / 镍片点焊',
    weightG: 46.5,
    typicalCostCny: 18,
    blockCategory: 'battery',
    peripheralKind: 'cell-18650',
    defaultZLayer: 'pcb-bottom',
    defaultColor: '#0EA5E9',
    notes: '高能量密度工业标准圆柱电芯，钢壳耐穿刺且易于用户自行更换，整机厚度需 >= 22mm。',
    engineeringTips: [
      '若采用可更换电池仓，外壳壁厚与卡扣结构需使局部厚度至少达到 22.5mm',
    ],
  },
  {
    id: 'std-speaker-2030',
    kind: 'peripheral',
    group: 'peripheral',
    name: '2030 跑道形腔体扬声器 (8Ω 2W)',
    shortName: '2030 扬声器',
    standardRef: '20×30×4.5mm Cavity Speaker',
    typicalModel: '2030 封闭音腔喇叭 + 端子线',
    bodyMm: { width: 30.0, height: 20.0, depth: 4.5 },
    minClearanceMm: 1.5,
    mountingStyle: '泡棉密封贴合出音孔',
    weightG: 7.5,
    typicalCostCny: 6.5,
    blockCategory: 'audio',
    peripheralKind: 'speaker-box',
    defaultZLayer: 'pcb-bottom',
    defaultColor: '#334155',
    notes: '自带密闭后音腔的小体积全频喇叭，中频语音清晰，适合语音播报与交互提示音。',
    engineeringTips: [
      '前出音面需用密封泡棉紧贴外壳扬声器开孔，防止前后声波短路导致音量骤减',
    ],
  },
  {
    id: 'std-magsafe-ring',
    kind: 'peripheral',
    group: 'peripheral',
    name: 'MagSafe 级 N52 磁吸阵列环',
    shortName: 'N52 磁吸环',
    standardRef: 'Ø54mm × 1.6mm N52 Magnet Array',
    typicalModel: '36 颗 N52 钕铁硼弧形拼环 + 定位条',
    bodyMm: { width: 54.0, height: 54.0, depth: 1.6 },
    minClearanceMm: 1.5,
    mountingStyle: '底壳内壁凹槽背胶镶嵌',
    weightG: 14.0,
    typicalCostCny: 8.5,
    blockCategory: 'magnet',
    peripheralKind: 'magsafe-ring',
    defaultZLayer: 'bottom-cover',
    defaultColor: '#CBD5E1',
    notes: '兼容苹果 MagSafe 支架与冰箱/金属桌面吸附，需靠近底壳内壁（壳壁 <= 1.2mm 吸力最佳）。',
    engineeringTips: [
      '磁铁后方增加 0.2mm 铁氧体隔磁片可防止磁场干扰内部霍尔传感器或指南针',
    ],
  },
  {
    id: 'std-lra-motor-1027',
    kind: 'peripheral',
    group: 'peripheral',
    name: '1027 扁平线性振动马达 (LRA)',
    shortName: '1027 线性马达',
    standardRef: 'Ø10.0×2.7mm Coin LRA',
    typicalModel: 'Z-Axis 175Hz 触觉反馈振子',
    bodyMm: { width: 10.0, height: 10.0, depth: 2.7 },
    minClearanceMm: 1.5,
    mountingStyle: '外壳内壁强力双面胶粘贴 / 弹簧触点',
    weightG: 1.4,
    typicalCostCny: 5.0,
    blockCategory: 'other',
    peripheralKind: 'motor-coin',
    defaultZLayer: 'bottom-cover',
    defaultColor: '#94A3B8',
    notes: '硬币状超薄线性马达，启停响应 <15ms，可模拟清脆机械按键或旋钮档位震感。',
    engineeringTips: [
      '务必刚性粘贴在主外壳结构壁上而非悬空 PCB，才能将干脆的触觉震动传递到手指',
    ],
  },
];

export function getStandardPartById(id?: string): StandardPartSpec | undefined {
  if (!id) return undefined;
  return STANDARD_PARTS_CATALOG.find((p) => p.id === id);
}

export function getStandardInterfaces(): StandardPartSpec[] {
  return STANDARD_PARTS_CATALOG.filter((p) => p.kind === 'interface');
}

export function getStandardPeripherals(): StandardPartSpec[] {
  return STANDARD_PARTS_CATALOG.filter((p) => p.kind === 'peripheral');
}

/**
 * Resolves the authentic 3D/2D connector package type for any HardwareInterface,
 * supporting explicit standard types AND legacy specs where e.g. an HDMI port was
 * stored under a generic type with "HDMI" in its name.
 */
export function resolveInterfaceRenderKind(iface: HardwareInterface): InterfaceType {
  if (iface.standardPartId) {
    const std = getStandardPartById(iface.standardPartId);
    if (std?.interfaceType) return std.interfaceType;
  }
  const explicitStandard: InterfaceType[] = [
    'usb-c',
    'usb-a',
    'hdmi',
    'micro-hdmi',
    'rj45',
    'audio-35',
    'dc-jack',
    'sma',
  ];
  if (explicitStandard.includes(iface.type)) return iface.type;

  const lower = (iface.name || '').toLowerCase();
  if (/micro[\s-]*hdmi/.test(lower)) return 'micro-hdmi';
  if (/hdmi/.test(lower)) return 'hdmi';
  if (/rj45|ethernet|网口|千兆/.test(lower)) return 'rj45';
  if (/usb[\s-]*a|type[\s-]*a/.test(lower)) return 'usb-a';
  if (/3\.5|audio|耳机|音频|aux|trs/.test(lower)) return 'audio-35';
  if (/dc[\s-]*005|dc[\s-]*jack|barrel|圆口电源|5\.5/.test(lower)) return 'dc-jack';
  if (/sma|射频|天线座|rf/.test(lower)) return 'sma';

  return iface.type;
}

/**
 * Resolves the multi-part 3D peripheral package style for a PhysicalBlock on the PCB/chassis.
 */
export function resolveBlockRenderKind(blk: PhysicalBlock): PeripheralPackageKind {
  if (blk.standardPartId) {
    const std = getStandardPartById(blk.standardPartId);
    if (std?.peripheralKind) return std.peripheralKind;
  }
  const lower = `${blk.name} ${blk.notes || ''}`.toLowerCase();
  if (/18650|圆柱/.test(lower)) return 'cell-18650';
  if (blk.category === 'battery') return 'lipo-pouch';
  if (blk.category === 'magnet') return 'magsafe-ring';
  if (blk.category === 'audio') return 'speaker-box';
  if (/esp32|wroom|wi-?fi|ble|蓝牙/.test(lower)) return 'esp32-wroom';
  if (blk.category === 'mcu') return 'soc-qfn';
  if (/马达|motor|lra|震动|振动/.test(lower)) return 'motor-coin';
  if (blk.category === 'display') {
    return /e-?ink|墨水/.test(lower) ? 'eink-module' : 'oled-module';
  }
  return 'sensor-breakout';
}

export function createInterfaceFromStandard(
  part: StandardPartSpec,
  overrides?: Partial<HardwareInterface>,
): HardwareInterface {
  const cutout = part.cutoutMm;
  return {
    id: `if-${part.id.replace(/^std-/, '')}-${Date.now().toString(36).slice(-4)}`,
    name: part.shortName,
    type: part.interfaceType || 'usb-c',
    standardPartId: part.id,
    face: part.defaultFace || 'right',
    offsetXMm: 0,
    offsetYMm: 0,
    widthMm: cutout ? cutout.width : part.bodyMm.width,
    heightMm: cutout ? cutout.height : part.bodyMm.height,
    depthMm: part.bodyMm.depth,
    orientation: 'horizontal',
    bindToPcbEdge: part.bindToPcbEdge ?? true,
    ...overrides,
  };
}

export function createBlockFromStandard(
  part: StandardPartSpec,
  overrides?: Partial<PhysicalBlock>,
): PhysicalBlock {
  return {
    id: `blk-${part.id.replace(/^std-/, '')}-${Date.now().toString(36).slice(-4)}`,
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
    color: part.defaultColor || '#475569',
    notes: `${part.standardRef} · ${part.typicalModel}`,
    ...overrides,
  };
}

function escSvg(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates an authentic, crisp 2D orthographic mechanical datasheet drawing (SVG)
 * with Front/Panel Cutout View + Side Profile View and mm dimension callouts.
 * Pure string generator — works identically in React, Node tests, and standalone HTML.
 */
export function buildPartDatasheetSvg(part: StandardPartSpec): string {
  const W = 560;
  const H = 235;
  const { width: bw, height: bh, depth: bd } = part.bodyMm;
  const cw = part.cutoutMm?.width ?? bw;
  const ch = part.cutoutMm?.height ?? bh;
  const profile = part.cutoutMm?.profile ?? 'rect';

  // Left box: Front / Panel Cutout View (center at 142, 118)
  const frontMaxPx = 110;
  const frontScale = Math.min(frontMaxPx / Math.max(cw, bw, 4), 86 / Math.max(ch, bh, 3));
  const fw = Math.max(22, bw * frontScale);
  const fh = Math.max(16, bh * frontScale);
  const fcw = Math.max(24, cw * frontScale);
  const fch = Math.max(18, ch * frontScale);
  const fcx = 142;
  const fcy = 116;

  // Front cutout silhouette
  let frontSilhouette = '';
  if (profile === 'stadium') {
    const r = Math.min(fw, fh) / 2;
    const cr = Math.min(fcw, fch) / 2;
    frontSilhouette = `
      <rect x="${(fcx - fcw / 2).toFixed(1)}" y="${(fcy - fch / 2).toFixed(1)}" width="${fcw.toFixed(1)}" height="${fch.toFixed(1)}" rx="${cr.toFixed(1)}" fill="none" stroke="#3B82F6" stroke-width="1.2" stroke-dasharray="4 2.5"/>
      <rect x="${(fcx - fw / 2).toFixed(1)}" y="${(fcy - fh / 2).toFixed(1)}" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" rx="${r.toFixed(1)}" fill="#1E293B" stroke="#E2E8F0" stroke-width="1.8"/>
      <rect x="${(fcx - fw * 0.34).toFixed(1)}" y="${(fcy - fh * 0.12).toFixed(1)}" width="${(fw * 0.68).toFixed(1)}" height="${(fh * 0.24).toFixed(1)}" rx="1.5" fill="#F59E0B"/>
    `;
  } else if (profile === 'trapezoid-hdmi') {
    const hw = fw / 2;
    const hh = fh / 2;
    const cut = Math.min(fw * 0.14, fh * 0.36);
    const pts = [
      `${(fcx - hw).toFixed(1)},${(fcy - hh).toFixed(1)}`,
      `${(fcx + hw).toFixed(1)},${(fcy - hh).toFixed(1)}`,
      `${(fcx + hw).toFixed(1)},${(fcy + hh - cut).toFixed(1)}`,
      `${(fcx + hw - cut).toFixed(1)},${(fcy + hh).toFixed(1)}`,
      `${(fcx - hw + cut).toFixed(1)},${(fcy + hh).toFixed(1)}`,
      `${(fcx - hw).toFixed(1)},${(fcy + hh - cut).toFixed(1)}`,
    ].join(' ');
    frontSilhouette = `
      <rect x="${(fcx - fcw / 2).toFixed(1)}" y="${(fcy - fch / 2).toFixed(1)}" width="${fcw.toFixed(1)}" height="${fch.toFixed(1)}" rx="2" fill="none" stroke="#3B82F6" stroke-width="1.2" stroke-dasharray="4 2.5"/>
      <polygon points="${pts}" fill="#1E293B" stroke="#E2E8F0" stroke-width="1.8"/>
      <rect x="${(fcx - fw * 0.36).toFixed(1)}" y="${(fcy - fh * 0.1).toFixed(1)}" width="${(fw * 0.72).toFixed(1)}" height="${(fh * 0.2).toFixed(1)}" fill="#F59E0B"/>
    `;
  } else if (profile === 'rj45-tab') {
    const hw = fw / 2;
    const hh = fh / 2;
    const tw = fw * 0.36;
    const th = fh * 0.24;
    frontSilhouette = `
      <rect x="${(fcx - fcw / 2).toFixed(1)}" y="${(fcy - fch / 2).toFixed(1)}" width="${fcw.toFixed(1)}" height="${fch.toFixed(1)}" rx="1.5" fill="none" stroke="#3B82F6" stroke-width="1.2" stroke-dasharray="4 2.5"/>
      <rect x="${(fcx - hw).toFixed(1)}" y="${(fcy - hh).toFixed(1)}" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" rx="1.5" fill="#1E293B" stroke="#E2E8F0" stroke-width="1.8"/>
      <rect x="${(fcx - tw / 2).toFixed(1)}" y="${(fcy - hh + 2).toFixed(1)}" width="${tw.toFixed(1)}" height="${th.toFixed(1)}" fill="#090D14" stroke="#94A3B8" stroke-width="0.9"/>
      <rect x="${(fcx - hw + 4).toFixed(1)}" y="${(fcy - hh + 4).toFixed(1)}" width="10" height="6" rx="1" fill="#10B981"/>
      <rect x="${(fcx + hw - 14).toFixed(1)}" y="${(fcy - hh + 4).toFixed(1)}" width="10" height="6" rx="1" fill="#F59E0B"/>
      ${Array.from({ length: 8 })
        .map((_, idx) => {
          const px = fcx - fw * 0.28 + (idx / 7) * fw * 0.56;
          return `<line x1="${px.toFixed(1)}" y1="${(fcy + hh - 10).toFixed(1)}" x2="${px.toFixed(1)}" y2="${(fcy + hh - 2).toFixed(1)}" stroke="#F5C242" stroke-width="1.4"/>`;
        })
        .join('')}
    `;
  } else if (profile === 'circle' || profile === 'hex-flange') {
    const r = Math.max(14, Math.min(fw, fh) / 2);
    const cr = Math.max(16, Math.min(fcw, fch) / 2);
    const hexPts =
      profile === 'hex-flange'
        ? Array.from({ length: 6 })
            .map((_, k) => {
              const a = (k * Math.PI) / 3 + Math.PI / 6;
              return `${(fcx + Math.cos(a) * r * 1.15).toFixed(1)},${(fcy + Math.sin(a) * r * 1.15).toFixed(1)}`;
            })
            .join(' ')
        : '';
    frontSilhouette = `
      <circle cx="${fcx}" cy="${fcy}" r="${cr.toFixed(1)}" fill="none" stroke="#3B82F6" stroke-width="1.2" stroke-dasharray="4 2.5"/>
      ${hexPts ? `<polygon points="${hexPts}" fill="#78350F" fill-opacity="0.35" stroke="#F5C242" stroke-width="1.6"/>` : ''}
      <circle cx="${fcx}" cy="${fcy}" r="${r.toFixed(1)}" fill="#1E293B" stroke="#E2E8F0" stroke-width="1.8"/>
      <circle cx="${fcx}" cy="${fcy}" r="${(r * 0.52).toFixed(1)}" fill="#090D14" stroke="#94A3B8" stroke-width="1.1"/>
      <circle cx="${fcx}" cy="${fcy}" r="${Math.max(2.6, r * 0.16).toFixed(1)}" fill="#F5C242"/>
    `;
  } else if (profile === 'pogo-row') {
    const pinCount = 6;
    frontSilhouette = `
      <rect x="${(fcx - fcw / 2).toFixed(1)}" y="${(fcy - fch / 2).toFixed(1)}" width="${fcw.toFixed(1)}" height="${fch.toFixed(1)}" rx="3" fill="none" stroke="#3B82F6" stroke-width="1.2" stroke-dasharray="4 2.5"/>
      <rect x="${(fcx - fw / 2).toFixed(1)}" y="${(fcy - fh / 2).toFixed(1)}" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" rx="3" fill="#1E293B" stroke="#E2E8F0" stroke-width="1.8"/>
      ${Array.from({ length: pinCount })
        .map((_, idx) => {
          const px = fcx - fw * 0.36 + (idx / (pinCount - 1)) * fw * 0.72;
          return `<circle cx="${px.toFixed(1)}" cy="${fcy}" r="${Math.max(2.4, fh * 0.22).toFixed(1)}" fill="#F5C242" stroke="#78350F" stroke-width="0.9"/>`;
        })
        .join('')}
    `;
  } else if (profile === 'slot-notch') {
    frontSilhouette = `
      <rect x="${(fcx - fcw / 2).toFixed(1)}" y="${(fcy - fch / 2).toFixed(1)}" width="${fcw.toFixed(1)}" height="${fch.toFixed(1)}" rx="1.5" fill="none" stroke="#3B82F6" stroke-width="1.2" stroke-dasharray="4 2.5"/>
      <rect x="${(fcx - fw / 2).toFixed(1)}" y="${(fcy - fh / 2).toFixed(1)}" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" rx="1.5" fill="#1E293B" stroke="#E2E8F0" stroke-width="1.8"/>
      <rect x="${(fcx - fw * 0.44).toFixed(1)}" y="${(fcy - fh * 0.24).toFixed(1)}" width="${(fw * 0.88).toFixed(1)}" height="${(fh * 0.48).toFixed(1)}" fill="#090D14"/>
      <path d="M ${(fcx - fw * 0.16).toFixed(1)} ${(fcy + fh / 2).toFixed(1)} A ${(fw * 0.16).toFixed(1)} 7 0 0 0 ${(fcx + fw * 0.16).toFixed(1)} ${(fcy + fh / 2).toFixed(1)}" fill="none" stroke="#60A5FA" stroke-width="1.2"/>
    `;
  } else if (part.peripheralKind === 'esp32-wroom') {
    const antH = fh * 0.24;
    frontSilhouette = `
      <rect x="${(fcx - fw / 2).toFixed(1)}" y="${(fcy - fh / 2).toFixed(1)}" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" rx="2" fill="#0F172A" stroke="#E2E8F0" stroke-width="1.5"/>
      <rect x="${(fcx - fw / 2 + 2).toFixed(1)}" y="${(fcy - fh / 2 + antH).toFixed(1)}" width="${(fw - 4).toFixed(1)}" height="${(fh - antH - 2).toFixed(1)}" rx="1.5" fill="#94A3B8" stroke="#F8FAFC" stroke-width="1.1"/>
      <path d="M ${(fcx - fw * 0.32).toFixed(1)} ${(fcy - fh / 2 + antH - 3).toFixed(1)} V ${(fcy - fh / 2 + 5).toFixed(1)} H ${(fcx - fw * 0.1).toFixed(1)} V ${(fcy - fh / 2 + antH - 6).toFixed(1)} H ${(fcx + fw * 0.14).toFixed(1)} V ${(fcy - fh / 2 + 5).toFixed(1)} H ${(fcx + fw * 0.34).toFixed(1)}" fill="none" stroke="#F5C242" stroke-width="1.6"/>
      <text x="${fcx}" y="${(fcy + antH * 0.55).toFixed(1)}" text-anchor="middle" fill="#0F172A" font-family="ui-monospace,monospace" font-size="8.5" font-weight="700">ESP32-S3</text>
    `;
  } else if (part.peripheralKind === 'cell-18650') {
    frontSilhouette = `
      <rect x="${(fcx - fw / 2).toFixed(1)}" y="${(fcy - fh / 2).toFixed(1)}" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" rx="4" fill="#0284C7" fill-opacity="0.45" stroke="#38BDF8" stroke-width="1.8"/>
      <rect x="${(fcx + fw / 2).toFixed(1)}" y="${(fcy - fh * 0.25).toFixed(1)}" width="5" height="${(fh * 0.5).toFixed(1)}" rx="1" fill="#CBD5E1"/>
      <text x="${fcx}" y="${(fcy + 3).toFixed(1)}" text-anchor="middle" fill="#E0F2FE" font-family="ui-monospace,monospace" font-size="9" font-weight="700">18650 · 3.7V</text>
    `;
  } else if (part.peripheralKind === 'magsafe-ring') {
    const r = Math.min(fw, fh) / 2;
    frontSilhouette = `
      <circle cx="${fcx}" cy="${fcy}" r="${r.toFixed(1)}" fill="none" stroke="#CBD5E1" stroke-width="${Math.max(6, r * 0.22).toFixed(1)}"/>
      <circle cx="${fcx}" cy="${fcy}" r="${r.toFixed(1)}" fill="none" stroke="#3B82F6" stroke-width="1" stroke-dasharray="3 2"/>
    `;
  } else {
    frontSilhouette = `
      ${
        part.cutoutMm
          ? `<rect x="${(fcx - fcw / 2).toFixed(1)}" y="${(fcy - fch / 2).toFixed(1)}" width="${fcw.toFixed(1)}" height="${fch.toFixed(1)}" rx="2" fill="none" stroke="#3B82F6" stroke-width="1.2" stroke-dasharray="4 2.5"/>`
          : ''
      }
      <rect x="${(fcx - fw / 2).toFixed(1)}" y="${(fcy - fh / 2).toFixed(1)}" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" rx="2.5" fill="#1E293B" stroke="#E2E8F0" stroke-width="1.7"/>
      ${
        part.interfaceType === 'usb-a'
          ? `<rect x="${(fcx - fw * 0.42).toFixed(1)}" y="${(fcy - fh * 0.34).toFixed(1)}" width="${(fw * 0.84).toFixed(1)}" height="${(fh * 0.28).toFixed(1)}" fill="#2563EB"/>`
          : ''
      }
    `;
  }

  // Right box: Side Profile View (Depth × Height/Thickness, center at 418, 116)
  const sideScale = Math.min(115 / Math.max(bd, 4), 80 / Math.max(bh, 3));
  const sd = Math.max(24, bd * sideScale);
  const sh = Math.max(14, bh * sideScale);
  const scx = 418;
  const scy = 116;
  const protPx = Math.min(sd * 0.48, (part.edgeProtrusionMm || 0) * sideScale);
  const pcbEdgeX = scx - sd / 2 + protPx;

  return `<svg viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escSvg(part.name)} 机械规格图纸">
    <defs>
      <pattern id="engGrid-${escSvg(part.id)}" width="16" height="16" patternUnits="userSpaceOnUse">
        <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#1E293B" stroke-width="0.6"/>
      </pattern>
    </defs>
    <rect width="${W}" height="${H}" rx="8" fill="#0B1018"/>
    <rect width="${W}" height="${H}" rx="8" fill="url(#engGrid-${escSvg(part.id)})"/>
    <line x1="280" y1="16" x2="280" y2="${H - 16}" stroke="#263144" stroke-width="1" stroke-dasharray="3 3"/>

    <!-- View Titles -->
    <text x="16" y="24" fill="#94A3B8" font-family="ui-monospace,monospace" font-size="10" font-weight="600">
      ${part.kind === 'interface' ? 'FRONT · 面板开孔正视图 (虚线=建议开孔)' : 'TOP · 俯视外形封装图 (1:1 比例)'}
    </text>
    <text x="296" y="24" fill="#94A3B8" font-family="ui-monospace,monospace" font-size="10" font-weight="600">
      ${part.kind === 'interface' ? 'SIDE · 板边剖面与进深 (mm)' : 'SIDE · 厚度与 Z 轴占用 (mm)'}
    </text>

    <!-- Front Crosshair -->
    <line x1="${fcx - 74}" y1="${fcy}" x2="${fcx + 74}" y2="${fcy}" stroke="#334155" stroke-width="0.7" stroke-dasharray="6 3 1.5 3"/>
    <line x1="${fcx}" y1="${fcy - 56}" x2="${fcx}" y2="${fcy + 56}" stroke="#334155" stroke-width="0.7" stroke-dasharray="6 3 1.5 3"/>
    ${frontSilhouette}

    <!-- Front Width Dimension -->
    <line x1="${(fcx - fcw / 2).toFixed(1)}" y1="${(fcy + Math.max(fh, fch) / 2 + 18).toFixed(1)}" x2="${(fcx + fcw / 2).toFixed(1)}" y2="${(fcy + Math.max(fh, fch) / 2 + 18).toFixed(1)}" stroke="#60A5FA" stroke-width="1.1"/>
    <line x1="${(fcx - fcw / 2).toFixed(1)}" y1="${(fcy + Math.max(fh, fch) / 2 + 5).toFixed(1)}" x2="${(fcx - fcw / 2).toFixed(1)}" y2="${(fcy + Math.max(fh, fch) / 2 + 22).toFixed(1)}" stroke="#60A5FA" stroke-width="0.8"/>
    <line x1="${(fcx + fcw / 2).toFixed(1)}" y1="${(fcy + Math.max(fh, fch) / 2 + 5).toFixed(1)}" x2="${(fcx + fcw / 2).toFixed(1)}" y2="${(fcy + Math.max(fh, fch) / 2 + 22).toFixed(1)}" stroke="#60A5FA" stroke-width="0.8"/>
    <text x="${fcx}" y="${(fcy + Math.max(fh, fch) / 2 + 32).toFixed(1)}" text-anchor="middle" fill="#93C5FD" font-family="ui-monospace,monospace" font-size="10.5" font-weight="600">
      W ${part.cutoutMm ? `${cw.toFixed(1)} (壳 ${bw.toFixed(1)})` : `${bw.toFixed(1)}`} mm
    </text>

    <!-- Front Height Dimension -->
    <line x1="${(fcx - Math.max(fw, fcw) / 2 - 18).toFixed(1)}" y1="${(fcy - Math.max(fh, fch) / 2).toFixed(1)}" x2="${(fcx - Math.max(fw, fcw) / 2 - 18).toFixed(1)}" y2="${(fcy + Math.max(fh, fch) / 2).toFixed(1)}" stroke="#60A5FA" stroke-width="1.1"/>
    <text x="${(fcx - Math.max(fw, fcw) / 2 - 24).toFixed(1)}" y="${(fcy + 3).toFixed(1)}" text-anchor="end" fill="#93C5FD" font-family="ui-monospace,monospace" font-size="10" font-weight="600">
      H ${ch.toFixed(1)}
    </text>

    <!-- Side Profile Drawing -->
    ${
      part.kind === 'interface'
        ? `
      <!-- PCB substrate line -->
      <rect x="${pcbEdgeX.toFixed(1)}" y="${(scy + sh / 2).toFixed(1)}" width="${(sd - protPx + 24).toFixed(1)}" height="7" rx="1" fill="#15803D" fill-opacity="0.7" stroke="#4ADE80" stroke-width="0.9"/>
      <text x="${(pcbEdgeX + sd - protPx + 22).toFixed(1)}" y="${(scy + sh / 2 + 18).toFixed(1)}" text-anchor="end" fill="#4ADE80" font-family="ui-monospace,monospace" font-size="8.5">PCB 1.6mm</text>
      <!-- Enclosure Wall Reference Line -->
      <line x1="${pcbEdgeX.toFixed(1)}" y1="${(scy - sh / 2 - 18).toFixed(1)}" x2="${pcbEdgeX.toFixed(1)}" y2="${(scy + sh / 2 + 16).toFixed(1)}" stroke="#F59E0B" stroke-width="1.1" stroke-dasharray="3 2"/>
      <text x="${(pcbEdgeX - 4).toFixed(1)}" y="${(scy - sh / 2 - 8).toFixed(1)}" text-anchor="end" fill="#FCD34D" font-family="ui-monospace,monospace" font-size="8.5">板边/壳壁</text>
      <!-- Connector Body Side Profile -->
      <rect x="${(scx - sd / 2).toFixed(1)}" y="${(scy - sh / 2).toFixed(1)}" width="${sd.toFixed(1)}" height="${sh.toFixed(1)}" rx="2" fill="#334155" stroke="#E2E8F0" stroke-width="1.7"/>
      ${
        protPx > 3
          ? `<rect x="${(scx - sd / 2).toFixed(1)}" y="${(scy - sh * 0.42).toFixed(1)}" width="${protPx.toFixed(1)}" height="${(sh * 0.84).toFixed(1)}" fill="#CBD5E1" fill-opacity="0.45"/>`
          : ''
      }
      `
        : `
      <!-- Peripheral Thickness Side View -->
      <rect x="${(scx - sd / 2 - 14).toFixed(1)}" y="${(scy + Math.min(26, Math.max(10, bd * 2.2)) / 2).toFixed(1)}" width="${(sd + 28).toFixed(1)}" height="6" rx="1" fill="#15803D" fill-opacity="0.7" stroke="#4ADE80" stroke-width="0.9"/>
      <rect x="${(scx - sd / 2).toFixed(1)}" y="${(scy - Math.min(26, Math.max(10, bd * 2.2)) / 2).toFixed(1)}" width="${sd.toFixed(1)}" height="${Math.min(26, Math.max(10, bd * 2.2)).toFixed(1)}" rx="2" fill="#334155" stroke="#E2E8F0" stroke-width="1.7"/>
      `
    }

    <!-- Side Depth / Thickness Dimension -->
    <line x1="${(scx - sd / 2).toFixed(1)}" y1="${(scy + Math.max(sh, 26) / 2 + 24).toFixed(1)}" x2="${(scx + sd / 2).toFixed(1)}" y2="${(scy + Math.max(sh, 26) / 2 + 24).toFixed(1)}" stroke="#60A5FA" stroke-width="1.1"/>
    <text x="${scx}" y="${(scy + Math.max(sh, 26) / 2 + 38).toFixed(1)}" text-anchor="middle" fill="#93C5FD" font-family="ui-monospace,monospace" font-size="10.5" font-weight="600">
      ${part.kind === 'interface' ? `进深 D ${bd.toFixed(1)} mm` : `厚 T ${bd.toFixed(1)} mm`}
      ${part.edgeProtrusionMm ? ` · 伸出 ${part.edgeProtrusionMm}mm` : ''}
    </text>

    <!-- Bottom Spec Footer -->
    <rect x="12" y="${H - 26}" width="${W - 24}" height="18" rx="4" fill="#151B26"/>
    <text x="20" y="${H - 14}" fill="#CBD5E1" font-family="ui-monospace,monospace" font-size="9.5">
      STD: ${escSvg(part.standardRef)}  |  BODY: ${bw}×${bh}×${bd}mm  |  CLEARANCE >= ${part.minClearanceMm}mm
    </text>
  </svg>`;
}
