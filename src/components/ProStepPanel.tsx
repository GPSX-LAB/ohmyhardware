import { useState } from 'react';
import {
  AlertTriangle,
  Box,
  Cpu,
  ExternalLink,
  LayoutGrid,
  Lightbulb,
  Plug,
  Plus,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  AiChannelConfig,
  BlockCategory,
  FaceSide,
  FormFactor,
  HardwareInterface,
  InterfaceType,
  MainCanvasTab,
  PhysicalBlock,
  PhysicalMetrics,
  ProductSpec,
  ProStep,
  ZLayer,
} from '../types/spec';
import type { DeepPartial } from '../utils/specPatch';
import { autoFillMarketResearch, type GroundingSource } from '../services/aiService';
import type { PartCategoryGroup } from '../utils/standardPartsLibrary';

interface ProStepPanelProps {
  spec: ProductSpec;
  metrics: PhysicalMetrics;
  activeStep: ProStep;
  aiConfig: AiChannelConfig;
  onSelectStep: (step: ProStep) => void;
  onApplyPatch: (patch: DeepPartial<ProductSpec>) => void;
  onSwitchCanvasTab: (tab: MainCanvasTab) => void;
  onOpenPartsLibrary?: (filter?: PartCategoryGroup | 'all') => void;
}

const STEP_META: Array<{ step: ProStep; title: string; short: string; icon: typeof Lightbulb }> = [
  { step: 1, title: '1. 想法对齐', short: '想法', icon: Lightbulb },
  { step: 2, title: '2. 市场调研', short: '调研', icon: TrendingUp },
  { step: 3, title: '3. 物理体积块', short: '模块', icon: Box },
  { step: 4, title: '4. 物理接口', short: '接口', icon: Plug },
  { step: 5, title: '5. 交互与 UX', short: 'UX', icon: LayoutGrid },
  { step: 6, title: '6. PCB 空间与整机', short: 'PCB/整机', icon: Cpu },
];

const BLOCK_TEMPLATES: Array<Omit<PhysicalBlock, 'id'>> = [
  {
    name: '主控模块 (ESP32/MCU)',
    category: 'mcu',
    widthMm: 18,
    heightMm: 16,
    thicknessMm: 3.0,
    weightG: 3.5,
    costCny: 12,
    xMm: 0,
    yMm: 0,
    zLayer: 'pcb-top',
    color: '#3B4252',
  },
  {
    name: '软包锂电池 (1000mAh)',
    category: 'battery',
    widthMm: 42,
    heightMm: 28,
    thicknessMm: 4.5,
    weightG: 20,
    costCny: 11,
    xMm: 0,
    yMm: 0,
    zLayer: 'pcb-bottom',
    color: '#64748B',
  },
  {
    name: '微型腔体喇叭 / 马达',
    category: 'audio',
    widthMm: 15,
    heightMm: 11,
    thicknessMm: 3.5,
    weightG: 5,
    costCny: 7,
    xMm: 18,
    yMm: 8,
    zLayer: 'pcb-top',
    color: '#F59E0B',
  },
  {
    name: '环境传感器模组',
    category: 'sensor',
    widthMm: 10,
    heightMm: 9,
    thicknessMm: 2.4,
    weightG: 1.5,
    costCny: 9,
    xMm: 22,
    yMm: -6,
    zLayer: 'pcb-top',
    color: '#0EA5E9',
  },
  {
    name: '背部磁吸模组',
    category: 'magnet',
    widthMm: 30,
    heightMm: 30,
    thicknessMm: 1.6,
    weightG: 10,
    costCny: 5,
    xMm: 0,
    yMm: 0,
    zLayer: 'bottom-cover',
    color: '#94A3B8',
  },
];

const INTERFACE_TEMPLATES: Array<{ label: string; type: InterfaceType; w: number; h: number; d: number }> = [
  { label: 'USB-C', type: 'usb-c', w: 9.2, h: 3.5, d: 7.35 },
  { label: 'HDMI Type-A', type: 'hdmi', w: 15.6, h: 6.1, d: 11.2 },
  { label: 'Micro-HDMI', type: 'micro-hdmi', w: 7.0, h: 3.3, d: 7.8 },
  { label: 'USB-A 3.0', type: 'usb-a', w: 13.6, h: 6.1, d: 14.0 },
  { label: 'RJ45 网口', type: 'rj45', w: 16.4, h: 13.8, d: 21.5 },
  { label: '3.5mm 音频', type: 'audio-35', w: 6.2, h: 6.2, d: 14.5 },
  { label: 'DC-005 电源', type: 'dc-jack', w: 9.4, h: 11.4, d: 14.4 },
  { label: 'SMA 天线口', type: 'sma', w: 6.8, h: 6.8, d: 13.2 },
  { label: 'TF 卡槽', type: 'tf-slot', w: 12.6, h: 2.3, d: 14.5 },
  { label: 'Pogo 探针', type: 'pogo-pin', w: 16.4, h: 5.4, d: 6.5 },
  { label: '拨动开关', type: 'toggle-switch', w: 9.0, h: 4.0, d: 4.8 },
  { label: '实体按键', type: 'button', w: 9.4, h: 4.0, d: 5.2 },
  { label: 'EC11 旋钮', type: 'dial', w: 14.0, h: 14.0, d: 12.0 },
  { label: '复位针孔', type: 'reset-pin', w: 1.6, h: 1.6, d: 3.0 },
  { label: '麦克风孔', type: 'mic-hole', w: 1.8, h: 1.8, d: 2.5 },
];

export function ProStepPanel({
  spec,
  metrics,
  activeStep,
  aiConfig,
  onSelectStep,
  onApplyPatch,
  onSwitchCanvasTab,
  onOpenPartsLibrary,
}: ProStepPanelProps) {
  const [fillingMarket, setFillingMarket] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [groundingSources, setGroundingSources] = useState<GroundingSource[]>([]);

  const handleAutoMarket = async () => {
    setFillingMarket(true);
    setMarketError(null);
    try {
      const res = await autoFillMarketResearch(spec, aiConfig);
      setGroundingSources(res.groundingSources || []);
      onApplyPatch({
        market: {
          skipped: false,
          competitors: res.competitors,
          differentiation: {
            subtractions:
              res.subtractions.length > 0 ? res.subtractions : spec.market.differentiation.subtractions,
            coreAdvantages:
              res.coreAdvantages.length > 0
                ? res.coreAdvantages
                : spec.market.differentiation.coreAdvantages,
          },
        },
      });
    } catch (err) {
      setMarketError(err instanceof Error ? err.message : '联网调研调用失败');
    } finally {
      setFillingMarket(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#151921] border-r border-[#262E3D] overflow-hidden">
      {/* 6-Step Progress Pipeline Bar */}
      <nav aria-label="专业模式 6 步流程" className="grid grid-cols-3 gap-1 p-2 border-b border-[#262E3D] bg-[#11151C]">
        {STEP_META.map((item) => {
          const Icon = item.icon;
          const active = activeStep === item.step;
          return (
            <button
              key={item.step}
              type="button"
              onClick={() => {
                onSelectStep(item.step);
                if (item.step === 5) onSwitchCanvasTab('ux');
                else if (item.step === 6) onSwitchCanvasTab('pcb');
                else if (item.step === 3 || item.step === 4) onSwitchCanvasTab('3d');
              }}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#151921] text-slate-400 hover:text-slate-100 border border-[#262E3D]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {item.step}. {item.short}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Step Content Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4 text-xs">
        {/* STEP 1: IDEA ALIGNMENT */}
        {activeStep === 1 && (
          <div className="space-y-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">环节 1 · 想法与场景对齐</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">锁定产品使用语境、目标人群与握持/摆放形态</p>
            </div>

            <label className="block space-y-1">
              <span className="text-slate-300 font-medium">产品名称</span>
              <input
                type="text"
                value={spec.meta.name}
                onChange={(e) => onApplyPatch({ meta: { name: e.target.value } })}
                className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2.5 py-1.5 text-slate-100"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-slate-300 font-medium">一句话定位副标题</span>
              <input
                type="text"
                value={spec.meta.subtitle}
                onChange={(e) => onApplyPatch({ meta: { subtitle: e.target.value } })}
                className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2.5 py-1.5 text-slate-100"
              />
            </label>

            <div className="space-y-1">
              <span className="text-slate-300 font-medium">握持 / 摆放形态</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'desktop', label: '桌面摆件' },
                    { id: 'handheld', label: '便携掌上' },
                    { id: 'wearable', label: '随身穿戴' },
                    { id: 'wall-mounted', label: '磁吸 / 壁挂' },
                  ] as Array<{ id: FormFactor; label: string }>
                ).map((ff) => (
                  <button
                    key={ff.id}
                    type="button"
                    onClick={() => onApplyPatch({ idea: { formFactor: ff.id } })}
                    className={`py-1.5 px-2 rounded border text-left transition-colors ${
                      spec.idea.formFactor === ff.id
                        ? 'bg-blue-600/20 border-blue-500 text-blue-200 font-medium'
                        : 'bg-[#0E1116] border-[#262E3D] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {ff.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-slate-300 font-medium">核心使用场景</span>
              <textarea
                rows={3}
                value={spec.idea.scenario}
                onChange={(e) => onApplyPatch({ idea: { scenario: e.target.value } })}
                className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2.5 py-1.5 text-slate-100 leading-relaxed"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-slate-300 font-medium">目标人群</span>
              <input
                type="text"
                value={spec.idea.targetAudience}
                onChange={(e) => onApplyPatch({ idea: { targetAudience: e.target.value } })}
                className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2.5 py-1.5 text-slate-100"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-slate-300 font-medium">核心痛点（每行一条）</span>
              <textarea
                rows={4}
                value={spec.idea.painPoints.join('\n')}
                onChange={(e) =>
                  onApplyPatch({
                    idea: {
                      painPoints: e.target.value
                        .split('\n')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    },
                  })
                }
                className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2.5 py-1.5 text-slate-100 leading-relaxed"
              />
            </label>
          </div>
        )}

        {/* STEP 2: MARKET RESEARCH & BOM REVERSE CALCULATOR */}
        {activeStep === 2 && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">环节 2 · 市场调研与成本倒推</h2>
                <p className="text-[11px] text-slate-400 mt-0.5">可选跳过；倒推 BOM 天花板将自动约束后续硬件选型</p>
              </div>
              <label className="flex items-center gap-1.5 text-[11px] text-slate-400 whitespace-nowrap cursor-pointer">
                <input
                  type="checkbox"
                  checked={spec.market.skipped}
                  onChange={(e) => onApplyPatch({ market: { skipped: e.target.checked } })}
                  className="accent-blue-500"
                />
                <span>跳过此步</span>
              </label>
            </div>

            {!spec.market.skipped && (
              <>
                <button
                  type="button"
                  disabled={fillingMarket}
                  onClick={handleAutoMarket}
                  className="w-full flex items-center justify-center gap-1.5 py-2 rounded-md bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/50 text-blue-200 font-medium disabled:opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{fillingMarket ? 'Gemini 正在 Google 联网检索真实竞品...' : 'Gemini 联网调研自动填充'}</span>
                </button>

                {marketError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-md bg-red-500/10 border border-red-500/35 text-red-300 text-[11px] leading-relaxed"
                  >
                    {marketError}
                  </div>
                )}

                {groundingSources.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-[#0E1116] border border-[#262E3D] space-y-1.5">
                    <div className="text-[11px] font-medium text-emerald-300">
                      Google Search 联网检索参考来源 ({groundingSources.length})
                    </div>
                    <div className="flex flex-col gap-1">
                      {groundingSources.map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 text-[11px] text-blue-300 hover:text-blue-200 truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{src.title}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* BOM Reverse Calculator */}
                <div className="p-3 rounded-lg bg-[#1C222D] border border-[#262E3D] space-y-2.5">
                  <div className="font-medium text-slate-100">硬件 BOM 成本倒推器</div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-400">目标零售价 ({spec.market.pricing.currency})</span>
                      <input
                        type="number"
                        min={19}
                        value={spec.market.pricing.targetRetailPrice}
                        onChange={(e) =>
                          onApplyPatch({
                            market: {
                              pricing: {
                                ...spec.market.pricing,
                                targetRetailPrice: Math.max(0, Number(e.target.value)),
                              },
                            },
                          })
                        }
                        className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2 py-1 font-mono-tabular text-slate-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-400">期望毛利率 (%)</span>
                      <input
                        type="number"
                        min={10}
                        max={90}
                        value={spec.market.pricing.targetMarginPercent}
                        onChange={(e) =>
                          onApplyPatch({
                            market: {
                              pricing: {
                                ...spec.market.pricing,
                                targetMarginPercent: Math.min(90, Math.max(0, Number(e.target.value))),
                              },
                            },
                          })
                        }
                        className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2 py-1 font-mono-tabular text-slate-100"
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[#262E3D]">
                    <span className="text-slate-400">建议硬件 BOM 天花板</span>
                    <span className="font-mono-tabular text-base font-bold text-emerald-400">
                      {spec.market.pricing.currency}
                      {metrics.bomCeilingCny}
                    </span>
                  </div>
                </div>

                {/* Competitor Benchmark Cards */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-200">
                      竞品对标卡片 ({spec.market.competitors.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onApplyPatch({
                          market: {
                            competitors: [
                              ...spec.market.competitors,
                              {
                                id: `comp-${Date.now().toString(36)}`,
                                name: '新增对标竞品',
                                dimensions: '80 × 50 × 15 mm',
                                priceRange: '¥199 - ¥299',
                                highlights: '填写核心卖点',
                                painPoints: '填写用户核心槽点',
                              },
                            ],
                          },
                        })
                      }
                      className="flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300"
                    >
                      <Plus className="w-3 h-3" />
                      <span>添加竞品</span>
                    </button>
                  </div>

                  {spec.market.competitors.map((comp, idx) => (
                    <div key={comp.id} className="p-2.5 rounded-lg bg-[#0E1116] border border-[#262E3D] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={comp.name}
                          aria-label={`竞品 ${idx + 1} 名称`}
                          onChange={(e) => {
                            const next = spec.market.competitors.map((c) =>
                              c.id === comp.id ? { ...c, name: e.target.value } : c,
                            );
                            onApplyPatch({ market: { competitors: next } });
                          }}
                          className="flex-1 bg-transparent font-medium text-slate-100 focus:outline-none border-b border-transparent focus:border-blue-500"
                        />
                        <button
                          type="button"
                          aria-label={`删除竞品 ${comp.name}`}
                          onClick={() =>
                            onApplyPatch({
                              market: {
                                competitors: spec.market.competitors.filter((c) => c.id !== comp.id),
                              },
                            })
                          }
                          className="text-slate-500 hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                        <input
                          type="text"
                          value={comp.dimensions}
                          placeholder="尺寸 mm"
                          onChange={(e) => {
                            const next = spec.market.competitors.map((c) =>
                              c.id === comp.id ? { ...c, dimensions: e.target.value } : c,
                            );
                            onApplyPatch({ market: { competitors: next } });
                          }}
                          className="bg-[#151921] border border-[#262E3D] rounded px-2 py-1 font-mono-tabular text-slate-300"
                        />
                        <input
                          type="text"
                          value={comp.priceRange}
                          placeholder="售价区间"
                          onChange={(e) => {
                            const next = spec.market.competitors.map((c) =>
                              c.id === comp.id ? { ...c, priceRange: e.target.value } : c,
                            );
                            onApplyPatch({ market: { competitors: next } });
                          }}
                          className="bg-[#151921] border border-[#262E3D] rounded px-2 py-1 font-mono-tabular text-slate-300"
                        />
                      </div>
                      <input
                        type="text"
                        value={comp.highlights}
                        placeholder="核心卖点"
                        onChange={(e) => {
                          const next = spec.market.competitors.map((c) =>
                            c.id === comp.id ? { ...c, highlights: e.target.value } : c,
                          );
                          onApplyPatch({ market: { competitors: next } });
                        }}
                        className="w-full bg-[#151921] border border-[#262E3D] rounded px-2 py-1 text-[11px] text-emerald-300/90"
                      />
                      <input
                        type="text"
                        value={comp.painPoints}
                        placeholder="用户槽点"
                        onChange={(e) => {
                          const next = spec.market.competitors.map((c) =>
                            c.id === comp.id ? { ...c, painPoints: e.target.value } : c,
                          );
                          onApplyPatch({ market: { competitors: next } });
                        }}
                        className="w-full bg-[#151921] border border-[#262E3D] rounded px-2 py-1 text-[11px] text-amber-300/90"
                      />
                    </div>
                  ))}
                </div>

                {/* Differentiation Card */}
                <div className="space-y-2 pt-2 border-t border-[#262E3D]">
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">比竞品做的减法（每行一条）</span>
                    <textarea
                      rows={3}
                      value={spec.market.differentiation.subtractions.join('\n')}
                      onChange={(e) =>
                        onApplyPatch({
                          market: {
                            differentiation: {
                              ...spec.market.differentiation,
                              subtractions: e.target.value.split('\n').filter(Boolean),
                            },
                          },
                        })
                      }
                      className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2 py-1.5 text-[11px] text-slate-200"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">核心差异化优势（每行一条）</span>
                    <textarea
                      rows={3}
                      value={spec.market.differentiation.coreAdvantages.join('\n')}
                      onChange={(e) =>
                        onApplyPatch({
                          market: {
                            differentiation: {
                              ...spec.market.differentiation,
                              coreAdvantages: e.target.value.split('\n').filter(Boolean),
                            },
                          },
                        })
                      }
                      className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2 py-1.5 text-[11px] text-slate-200"
                    />
                  </label>
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 3: FEATURES & PHYSICAL BLOCKS */}
        {activeStep === 3 && (
          <div className="space-y-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">环节 3 · 功能与物理体积块对齐</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">每个功能映射为真实长×宽×厚 (mm) 与成本的实体占位块</p>
            </div>

            {/* Live Budget & Volume Warning */}
            {(metrics.bomStatus === 'over' || metrics.volumeStatus === 'over') && (
              <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/40 text-red-200 text-[11px] space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-red-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>物理体积或 BOM 预算超出约束上限</span>
                </div>
                {metrics.bomStatus === 'over' && (
                  <div>
                    当前预估 BOM ¥{metrics.bomExactCny} 超出市场倒推上限 ¥{metrics.bomCeilingCny}。
                  </div>
                )}
                {metrics.volumeStatus === 'over' && (
                  <div>
                    当前 Z 轴叠层 {metrics.maxStackupThicknessMm}mm / 内腔净空 {metrics.internalCavityThicknessMm}mm，请加厚机身或精简模块。
                  </div>
                )}
              </div>
            )}

            {/* Quick Add Physical Block Templates */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">快速添加实体模块库</span>
                {onOpenPartsLibrary && (
                  <button
                    type="button"
                    onClick={() => onOpenPartsLibrary('peripheral')}
                    className="text-[11px] text-amber-300 hover:text-amber-200 underline underline-offset-2"
                  >
                    打开标准 3D 外设库 →
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {BLOCK_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() =>
                      onApplyPatch({
                        blocks: [
                          ...spec.blocks,
                          { ...tpl, id: `blk-${Date.now().toString(36)}` },
                        ],
                      })
                    }
                    className="px-2 py-1 rounded bg-[#1C222D] hover:bg-[#262E3D] border border-[#262E3D] text-[11px] text-slate-200 whitespace-nowrap"
                  >
                    + {tpl.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Editable Blocks List */}
            <div className="space-y-2.5">
              {spec.blocks.map((blk) => (
                <div key={blk.id} className="p-2.5 rounded-lg bg-[#0E1116] border border-[#262E3D] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: blk.color }}
                      />
                      <input
                        type="text"
                        value={blk.name}
                        onChange={(e) =>
                          onApplyPatch({
                            blocks: spec.blocks.map((b) =>
                              b.id === blk.id ? { ...b, name: e.target.value } : b,
                            ),
                          })
                        }
                        className="flex-1 min-w-0 bg-transparent font-medium text-slate-100 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={`删除模块 ${blk.name}`}
                      onClick={() =>
                        onApplyPatch({ blocks: spec.blocks.filter((b) => b.id !== blk.id) })
                      }
                      className="text-slate-500 hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    <label className="space-y-0.5 text-slate-400">
                      <span>宽 W</span>
                      <input
                        type="number"
                        step={0.5}
                        min={2}
                        value={blk.widthMm}
                        onChange={(e) =>
                          onApplyPatch({
                            blocks: spec.blocks.map((b) =>
                              b.id === blk.id ? { ...b, widthMm: Math.max(2, Number(e.target.value)) } : b,
                            ),
                          })
                        }
                        className="w-full bg-[#151921] border border-[#262E3D] rounded px-1.5 py-0.5 font-mono-tabular text-slate-100"
                      />
                    </label>
                    <label className="space-y-0.5 text-slate-400">
                      <span>高 H</span>
                      <input
                        type="number"
                        step={0.5}
                        min={2}
                        value={blk.heightMm}
                        onChange={(e) =>
                          onApplyPatch({
                            blocks: spec.blocks.map((b) =>
                              b.id === blk.id ? { ...b, heightMm: Math.max(2, Number(e.target.value)) } : b,
                            ),
                          })
                        }
                        className="w-full bg-[#151921] border border-[#262E3D] rounded px-1.5 py-0.5 font-mono-tabular text-slate-100"
                      />
                    </label>
                    <label className="space-y-0.5 text-slate-400">
                      <span>厚 Z</span>
                      <input
                        type="number"
                        step={0.2}
                        min={0.5}
                        value={blk.thicknessMm}
                        onChange={(e) =>
                          onApplyPatch({
                            blocks: spec.blocks.map((b) =>
                              b.id === blk.id ? { ...b, thicknessMm: Math.max(0.5, Number(e.target.value)) } : b,
                            ),
                          })
                        }
                        className="w-full bg-[#151921] border border-[#262E3D] rounded px-1.5 py-0.5 font-mono-tabular text-slate-100"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    <select
                      value={blk.zLayer}
                      aria-label={`${blk.name} 叠层位置`}
                      onChange={(e) =>
                        onApplyPatch({
                          blocks: spec.blocks.map((b) =>
                            b.id === blk.id ? { ...b, zLayer: e.target.value as ZLayer } : b,
                          ),
                        })
                      }
                      className="bg-[#151921] border border-[#262E3D] rounded px-1.5 py-1 text-slate-200"
                    >
                      <option value="top-cover">上盖层</option>
                      <option value="pcb-top">PCB 正面</option>
                      <option value="pcb-bottom">PCB 背面</option>
                      <option value="bottom-cover">底壳层</option>
                    </select>
                    <label className="flex items-center gap-1 bg-[#151921] border border-[#262E3D] rounded px-1.5 py-0.5">
                      <span className="text-slate-500">¥</span>
                      <input
                        type="number"
                        min={0}
                        value={blk.costCny}
                        onChange={(e) =>
                          onApplyPatch({
                            blocks: spec.blocks.map((b) =>
                              b.id === blk.id ? { ...b, costCny: Math.max(0, Number(e.target.value)) } : b,
                            ),
                          })
                        }
                        className="w-full bg-transparent font-mono-tabular text-slate-100 focus:outline-none"
                      />
                    </label>
                    <label className="flex items-center gap-1 bg-[#151921] border border-[#262E3D] rounded px-1.5 py-0.5">
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={blk.weightG}
                        onChange={(e) =>
                          onApplyPatch({
                            blocks: spec.blocks.map((b) =>
                              b.id === blk.id ? { ...b, weightG: Math.max(0, Number(e.target.value)) } : b,
                            ),
                          })
                        }
                        className="w-full bg-transparent font-mono-tabular text-slate-100 focus:outline-none"
                      />
                      <span className="text-slate-500">g</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STEP 4: PHYSICAL INTERFACES & CUTOUTS */}
        {activeStep === 4 && (
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">环节 4 · 物理接口与开孔规划</h2>
                <p className="text-[11px] text-slate-400 mt-0.5">配置所在面与偏移坐标，自动同步至 3D 外壳开孔与 PCB 边缘</p>
              </div>
              {onOpenPartsLibrary && (
                <button
                  type="button"
                  onClick={() => onOpenPartsLibrary('io-data')}
                  className="shrink-0 text-[11px] text-amber-300 hover:text-amber-200 underline underline-offset-2"
                >
                  标准规格图库 →
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1">
              {INTERFACE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.type}
                  type="button"
                  onClick={() => {
                    const nextIf: HardwareInterface = {
                      id: `if-${Date.now().toString(36)}`,
                      name: tpl.label,
                      type: tpl.type,
                      face: 'right',
                      offsetXMm: 0,
                      offsetYMm: 0,
                      widthMm: tpl.w,
                      heightMm: tpl.h,
                      depthMm: tpl.d,
                      orientation: 'horizontal',
                      bindToPcbEdge: tpl.type !== 'lanyard',
                    };
                    onApplyPatch({ interfaces: [...spec.interfaces, nextIf] });
                  }}
                  className="px-2 py-1 rounded bg-[#1C222D] hover:bg-[#262E3D] border border-[#262E3D] text-[11px] text-slate-200 whitespace-nowrap"
                >
                  + {tpl.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              {spec.interfaces.map((iface) => (
                <div key={iface.id} className="p-2.5 rounded-lg bg-[#0E1116] border border-[#262E3D] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={iface.name}
                      onChange={(e) =>
                        onApplyPatch({
                          interfaces: spec.interfaces.map((i) =>
                            i.id === iface.id ? { ...i, name: e.target.value } : i,
                          ),
                        })
                      }
                      className="flex-1 bg-transparent font-medium text-slate-100 focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={`删除接口 ${iface.name}`}
                      onClick={() =>
                        onApplyPatch({ interfaces: spec.interfaces.filter((i) => i.id !== iface.id) })
                      }
                      className="text-slate-500 hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    <select
                      value={iface.face}
                      aria-label={`${iface.name} 所在面`}
                      onChange={(e) =>
                        onApplyPatch({
                          interfaces: spec.interfaces.map((i) =>
                            i.id === iface.id ? { ...i, face: e.target.value as FaceSide } : i,
                          ),
                        })
                      }
                      className="bg-[#151921] border border-[#262E3D] rounded px-1.5 py-1 text-slate-200"
                    >
                      <option value="right">右侧面</option>
                      <option value="left">左侧面</option>
                      <option value="top">顶面</option>
                      <option value="bottom">底面</option>
                      <option value="front">正面</option>
                      <option value="back">背面</option>
                    </select>
                    <label className="flex items-center gap-1 bg-[#151921] border border-[#262E3D] rounded px-1.5">
                      <span className="text-slate-500">X</span>
                      <input
                        type="number"
                        step={1}
                        value={iface.offsetXMm}
                        onChange={(e) =>
                          onApplyPatch({
                            interfaces: spec.interfaces.map((i) =>
                              i.id === iface.id ? { ...i, offsetXMm: Number(e.target.value) } : i,
                            ),
                          })
                        }
                        className="w-full bg-transparent font-mono-tabular text-slate-100 focus:outline-none"
                      />
                    </label>
                    <label className="flex items-center gap-1 bg-[#151921] border border-[#262E3D] rounded px-1.5">
                      <span className="text-slate-500">W</span>
                      <input
                        type="number"
                        step={0.5}
                        min={1}
                        value={iface.widthMm}
                        onChange={(e) =>
                          onApplyPatch({
                            interfaces: spec.interfaces.map((i) =>
                              i.id === iface.id ? { ...i, widthMm: Math.max(1, Number(e.target.value)) } : i,
                            ),
                          })
                        }
                        className="w-full bg-transparent font-mono-tabular text-slate-100 focus:outline-none"
                      />
                    </label>
                  </div>

                  <label className="flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={iface.bindToPcbEdge}
                      onChange={(e) =>
                        onApplyPatch({
                          interfaces: spec.interfaces.map((i) =>
                            i.id === iface.id ? { ...i, bindToPcbEdge: e.target.checked } : i,
                          ),
                        })
                      }
                      className="accent-blue-500"
                    />
                    <span>直接绑定至 PCB 边缘（外壳自动联动开孔）</span>
                  </label>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STEP 5: INTERACTION & SCREEN UX */}
        {activeStep === 5 && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">环节 5 · 操作交互与屏幕 UX</h2>
                <p className="text-[11px] text-slate-400 mt-0.5">定义屏幕状态页与物理按键/旋钮映射规则</p>
              </div>
              <button
                type="button"
                onClick={() => onSwitchCanvasTab('ux')}
                className="text-[11px] text-blue-400 hover:text-blue-300 underline whitespace-nowrap"
              >
                打开 UX 模拟器
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">屏幕面板类型</span>
                <select
                  value={spec.ux.screen.displayType}
                  onChange={(e) =>
                    onApplyPatch({
                      ux: {
                        screen: {
                          ...spec.ux.screen,
                          displayType: e.target.value as 'e-ink' | 'oled' | 'lcd',
                        },
                      },
                    })
                  }
                  className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2 py-1.5 text-slate-100"
                >
                  <option value="e-ink">类纸墨水屏 E-Ink</option>
                  <option value="oled">高对比 OLED</option>
                  <option value="lcd">全彩 LCD</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">状态 LED 模式</span>
                <select
                  value={spec.ux.led.mode}
                  onChange={(e) => {
                    const mode = e.target.value as 'off' | 'solid' | 'blink';
                    onApplyPatch({ ux: { led: { ...spec.ux.led, mode, enabled: mode !== 'off' } } });
                  }}
                  className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2 py-1.5 text-slate-100"
                >
                  <option value="solid">常亮</option>
                  <option value="blink">同步闪烁</option>
                  <option value="off">熄灭</option>
                </select>
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-200">屏幕状态页 ({spec.ux.screen.screens.length})</span>
                <button
                  type="button"
                  onClick={() =>
                    onApplyPatch({
                      ux: {
                        screen: {
                          ...spec.ux.screen,
                          screens: [
                            ...spec.ux.screen.screens,
                            {
                              id: `scr-${Date.now().toString(36)}`,
                              name: '设置与电量',
                              layout: 'status',
                              title: 'SYSTEM STATUS',
                              subtitle: 'Firmware v1.0 · Wi-Fi Sleep',
                              primaryValue: '86',
                              unit: '% BAT',
                              secondaryMetrics: [
                                { label: '续航预估', value: '64 天' },
                                { label: '信号', value: '-58dBm' },
                                { label: '固件', value: '最新' },
                              ],
                              footerHint: '短按翻页键返回主屏',
                            },
                          ],
                        },
                      },
                    })
                  }
                  className="flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300"
                >
                  <Plus className="w-3 h-3" />
                  <span>新增页面</span>
                </button>
              </div>

              {spec.ux.screen.screens.map((scr) => (
                <div key={scr.id} className="p-2.5 rounded-lg bg-[#0E1116] border border-[#262E3D] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={scr.name}
                      onChange={(e) =>
                        onApplyPatch({
                          ux: {
                            screen: {
                              ...spec.ux.screen,
                              screens: spec.ux.screen.screens.map((s) =>
                                s.id === scr.id ? { ...s, name: e.target.value } : s,
                              ),
                            },
                          },
                        })
                      }
                      className="flex-1 bg-transparent font-medium text-slate-100 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onApplyPatch({
                          ux: { screen: { ...spec.ux.screen, activeScreenId: scr.id } },
                        })
                      }
                      className="text-[11px] text-blue-400 hover:text-blue-300 whitespace-nowrap"
                    >
                      预览此页
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <input
                      type="text"
                      value={scr.primaryValue}
                      placeholder="主数值"
                      onChange={(e) =>
                        onApplyPatch({
                          ux: {
                            screen: {
                              ...spec.ux.screen,
                              screens: spec.ux.screen.screens.map((s) =>
                                s.id === scr.id ? { ...s, primaryValue: e.target.value } : s,
                              ),
                            },
                          },
                        })
                      }
                      className="bg-[#151921] border border-[#262E3D] rounded px-2 py-1 font-mono-tabular text-slate-100"
                    />
                    <input
                      type="text"
                      value={scr.unit}
                      placeholder="单位"
                      onChange={(e) =>
                        onApplyPatch({
                          ux: {
                            screen: {
                              ...spec.ux.screen,
                              screens: spec.ux.screen.screens.map((s) =>
                                s.id === scr.id ? { ...s, unit: e.target.value } : s,
                              ),
                            },
                          },
                        })
                      }
                      className="bg-[#151921] border border-[#262E3D] rounded px-2 py-1 font-mono-tabular text-slate-100"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STEP 6: PCB SPATIAL SKETCH & FULL CONCEPT */}
        {activeStep === 6 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">环节 6 · PCB 空间草图与整机收敛</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">聚焦板框、禁布区与 Z 轴限高碰撞（严禁 EDA 走线）</p>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onSwitchCanvasTab('pcb')}
                className="py-1.5 rounded bg-blue-600/20 border border-blue-500/50 text-blue-200 text-[11px] font-medium"
              >
                PCB 空间视图
              </button>
              <button
                type="button"
                onClick={() => onSwitchCanvasTab('3d')}
                className="py-1.5 rounded bg-[#1C222D] border border-[#262E3D] text-slate-200 text-[11px]"
              >
                3D 爆炸图
              </button>
              <button
                type="button"
                onClick={() => onSwitchCanvasTab('sketch')}
                className="py-1.5 rounded bg-[#1C222D] border border-[#262E3D] text-slate-200 text-[11px]"
              >
                手绘概念图
              </button>
            </div>

            <div className="p-3 rounded-lg bg-[#0E1116] border border-[#262E3D] space-y-2.5">
              <div className="font-medium text-slate-200">PCB 板框尺寸 (mm)</div>
              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                <label className="space-y-0.5 text-slate-400">
                  <span>板宽</span>
                  <input
                    type="number"
                    value={spec.pcb.widthMm}
                    onChange={(e) => onApplyPatch({ pcb: { widthMm: Math.max(20, Number(e.target.value)) } })}
                    className="w-full bg-[#151921] border border-[#262E3D] rounded px-1.5 py-1 font-mono-tabular text-slate-100"
                  />
                </label>
                <label className="space-y-0.5 text-slate-400">
                  <span>板高</span>
                  <input
                    type="number"
                    value={spec.pcb.heightMm}
                    onChange={(e) => onApplyPatch({ pcb: { heightMm: Math.max(15, Number(e.target.value)) } })}
                    className="w-full bg-[#151921] border border-[#262E3D] rounded px-1.5 py-1 font-mono-tabular text-slate-100"
                  />
                </label>
                <label className="space-y-0.5 text-slate-400">
                  <span>板厚</span>
                  <input
                    type="number"
                    step={0.2}
                    value={spec.pcb.thicknessMm}
                    onChange={(e) =>
                      onApplyPatch({ pcb: { thicknessMm: Math.max(0.6, Number(e.target.value)) } })
                    }
                    className="w-full bg-[#151921] border border-[#262E3D] rounded px-1.5 py-1 font-mono-tabular text-slate-100"
                  />
                </label>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#0E1116] border border-[#262E3D] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-200">天线 / 散热禁布区</span>
                <button
                  type="button"
                  onClick={() =>
                    onApplyPatch({
                      pcb: {
                        keepoutZones: [
                          ...spec.pcb.keepoutZones,
                          {
                            id: `kz-${Date.now().toString(36)}`,
                            name: '新增散热禁布区',
                            type: 'thermal',
                            xMm: 10,
                            yMm: 10,
                            widthMm: 12,
                            heightMm: 10,
                          },
                        ],
                      },
                    })
                  }
                  className="text-[11px] text-blue-400 hover:text-blue-300"
                >
                  + 新增禁布区
                </button>
              </div>

              {spec.pcb.keepoutZones.map((kz) => (
                <div key={kz.id} className="flex items-center justify-between gap-2 text-[11px] bg-[#151921] px-2 py-1.5 rounded border border-[#262E3D]">
                  <span className={kz.type === 'antenna' ? 'text-red-300' : 'text-amber-300'}>
                    {kz.name} ({kz.widthMm}×{kz.heightMm}mm)
                  </span>
                  <button
                    type="button"
                    aria-label={`删除禁布区 ${kz.name}`}
                    onClick={() =>
                      onApplyPatch({
                        pcb: {
                          keepoutZones: spec.pcb.keepoutZones.filter((z) => z.id !== kz.id),
                        },
                      })
                    }
                    className="text-slate-500 hover:text-red-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-lg bg-[#1C222D] border border-[#262E3D] space-y-2">
              <div className="font-medium text-slate-200">Z 轴干涉压力测试</div>
              <p className="text-[11px] text-slate-400">
                可一键将机身压薄至 9.0mm 验证 Z 轴碰撞高亮标红，或恢复 13.5mm 安全净空。
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onApplyPatch({ enclosure: { thicknessMm: 9.0 } })}
                  className="flex-1 py-1.5 rounded bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-[11px]"
                >
                  模拟 Z 轴干涉 (9mm)
                </button>
                <button
                  type="button"
                  onClick={() => onApplyPatch({ enclosure: { thicknessMm: 13.5 } })}
                  className="flex-1 py-1.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[11px]"
                >
                  恢复安全厚度 (13.5mm)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Step Footer Next/Prev */}
      <div className="px-4 py-2.5 border-t border-[#262E3D] bg-[#11151C] flex items-center justify-between text-xs">
        <button
          type="button"
          disabled={activeStep === 1}
          onClick={() => onSelectStep((activeStep - 1) as ProStep)}
          className="px-3 py-1 rounded bg-[#1C222D] border border-[#262E3D] text-slate-300 disabled:opacity-40 hover:text-white"
        >
          上一步
        </button>
        <span className="font-mono-tabular text-[11px] text-slate-500">STEP {activeStep} / 6</span>
        <button
          type="button"
          disabled={activeStep === 6}
          onClick={() => onSelectStep((activeStep + 1) as ProStep)}
          className="px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-medium"
        >
          下一步
        </button>
      </div>
    </div>
  );
}
