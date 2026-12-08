import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Gauge,
  PanelRightClose,
  ShieldAlert,
} from 'lucide-react';
import type { ClearanceIssue, PhysicalMetrics, ProductSpec } from '../types/spec';

interface InspectorPanelProps {
  spec: ProductSpec;
  metrics: PhysicalMetrics;
  issues: ClearanceIssue[];
  selectedBlockId: string | null;
  onReplaceSpec: (nextSpec: ProductSpec) => void;
  onSelectBlock: (id: string | null) => void;
  activeTab?: 'dashboard' | 'json';
  onTabChange?: (tab: 'dashboard' | 'json') => void;
  onInspectIssue?: (issue: ClearanceIssue) => void;
  onCollapse?: () => void;
}

export function InspectorPanel({
  spec,
  metrics,
  issues,
  selectedBlockId,
  onReplaceSpec,
  onSelectBlock,
  activeTab,
  onTabChange,
  onInspectIssue,
  onCollapse,
}: InspectorPanelProps) {
  const [internalTab, setInternalTab] = useState<'dashboard' | 'json'>('dashboard');
  const tab = activeTab ?? internalTab;
  const setTab = (next: 'dashboard' | 'json') => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [jsonDraft, setJsonDraft] = useState(() => JSON.stringify(spec, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);

  useEffect(() => {
    setJsonDraft(JSON.stringify(spec, null, 2));
    setJsonError(null);
  }, [spec]);

  const handleApplyJson = () => {
    try {
      const parsed = JSON.parse(jsonDraft) as ProductSpec;
      if (!parsed || !parsed.enclosure || !parsed.pcb || !Array.isArray(parsed.blocks)) {
        setJsonError('缺少必要字段：enclosure、pcb 或 blocks');
        return;
      }
      setJsonError(null);
      onReplaceSpec(parsed);
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : 'JSON 语法错误');
    }
  };

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const selectedBlock = spec.blocks.find((b) => b.id === selectedBlockId);

  return (
    <aside className="flex flex-col h-full bg-[#151921] border-l border-[#262E3D] overflow-hidden">
      {/* Inspector Tab Header */}
      <div className="flex items-center border-b border-[#262E3D] bg-[#11151C] px-2 pt-1.5 gap-1 text-xs">
        <button
          type="button"
          onClick={() => setTab('dashboard')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-t border-b-2 transition-colors whitespace-nowrap ${
            tab === 'dashboard'
              ? 'border-blue-500 text-slate-100 font-medium bg-[#151921]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Gauge className="w-3.5 h-3.5" />
          <span>物理约束</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('json')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-t border-b-2 transition-colors whitespace-nowrap ${
            tab === 'json'
              ? 'border-blue-500 text-slate-100 font-medium bg-[#151921]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Code2 className="w-3.5 h-3.5" />
          <span>Spec JSON</span>
        </button>
        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            aria-label="收起右侧检查器"
            title="收起右侧检查器 (])"
            className="p-1.5 mb-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#1C222D] transition-colors shrink-0"
          >
            <PanelRightClose className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {tab === 'dashboard' ? (
        <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-4 text-xs">
          {/* Overall Compliance Summary */}
          <div
            data-testid="clearance-summary"
            className={`p-3 rounded-lg border ${
              errorCount > 0
                ? 'bg-red-500/10 border-red-500/40 text-red-200'
                : warningCount > 0
                  ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                  : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {errorCount > 0 ? (
                <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
              ) : warningCount > 0 ? (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span>
                {errorCount > 0
                  ? `发现 ${errorCount} 处结构干涉碰撞`
                  : warningCount > 0
                    ? `${warningCount} 项结构余量提醒`
                    : '尺寸、Z 轴与净空全部合规'}
              </span>
            </div>
            <div className="text-[11px] opacity-85 mt-1 font-mono-tabular whitespace-nowrap truncate">
              {metrics.outerWidthMm}×{metrics.outerHeightMm}×{metrics.outerThicknessMm}mm · 预估{' '}
              {metrics.estimatedWeightG}g
            </div>
          </div>

          {/* Actionable Spatial Issues (surfaced immediately when conflicts/warnings exist) */}
          {issues.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-200">
                <span>空间碰撞与净空审计</span>
                <span className="text-slate-500">点击定位至 PCB</span>
              </div>
              <div className="space-y-1.5">
                {issues.map((issue) => (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => {
                      if (issue.blockIds[0]) onSelectBlock(issue.blockIds[0]);
                      onInspectIssue?.(issue);
                    }}
                    className={`w-full text-left p-2 rounded border transition-colors ${
                      issue.severity === 'error'
                        ? 'bg-red-500/10 border-red-500/35 text-red-200 hover:bg-red-500/15'
                        : 'bg-amber-500/10 border-amber-500/35 text-amber-200 hover:bg-amber-500/15'
                    }`}
                  >
                    <div className="font-medium text-[11px]">{issue.title}</div>
                    <div className="text-[10px] opacity-80 mt-0.5 leading-snug">{issue.detail}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Selected Block Detail */}
          {selectedBlock && (
            <div className="p-2.5 rounded-lg bg-[#1C222D] border border-blue-500/40 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-medium text-blue-200">选中模块 · {selectedBlock.name}</span>
                <button
                  type="button"
                  onClick={() => onSelectBlock(null)}
                  className="text-[10px] text-slate-400 hover:text-white"
                >
                  取消
                </button>
              </div>
              <div className="font-mono-tabular text-[11px] text-slate-300">
                尺寸 {selectedBlock.widthMm}×{selectedBlock.heightMm}×{selectedBlock.thicknessMm} mm · 坐标 (
                {selectedBlock.xMm}, {selectedBlock.yMm})
              </div>
              <div className="text-[11px] text-slate-400">
                层级：{selectedBlock.zLayer} · 成本 ¥{selectedBlock.costCny} · {selectedBlock.weightG}g
              </div>
            </div>
          )}

          {/* Z-Axis Stackup Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-slate-300">
              <span>Z 轴限高叠层利用率</span>
              <span
                className={`font-mono-tabular font-semibold ${
                  metrics.zUtilizationPercent > 100
                    ? 'text-red-400'
                    : metrics.zUtilizationPercent > 88
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              >
                {metrics.maxStackupThicknessMm} / {metrics.internalCavityThicknessMm} mm (
                {metrics.zUtilizationPercent}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#0E1116] overflow-hidden border border-[#262E3D]">
              <div
                className={`h-full transition-all ${
                  metrics.zUtilizationPercent > 100
                    ? 'bg-red-500'
                    : metrics.zUtilizationPercent > 88
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, metrics.zUtilizationPercent)}%` }}
              />
            </div>
          </div>

          {/* BOM Cost Ceiling Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-slate-300">
              <span>预估 BOM vs 成本天花板</span>
              <span
                className={`font-mono-tabular font-semibold ${
                  metrics.bomStatus === 'over'
                    ? 'text-red-400'
                    : metrics.bomStatus === 'warning'
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              >
                ¥{metrics.bomExactCny} / ¥{metrics.bomCeilingCny}
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#0E1116] overflow-hidden border border-[#262E3D]">
              <div
                className={`h-full transition-all ${
                  metrics.bomStatus === 'over'
                    ? 'bg-red-500'
                    : metrics.bomStatus === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-blue-500'
                }`}
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((metrics.bomExactCny / Math.max(1, metrics.bomCeilingCny)) * 100),
                  )}%`,
                }}
              />
            </div>
            <div className="text-[11px] text-slate-500 font-mono-tabular">
              区间 ¥{metrics.bomMinCny}~¥{metrics.bomMaxCny} · 目标零售 ¥{spec.market.pricing.targetRetailPrice}
            </div>
          </div>

          {/* Physical Proportions Grid */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#262E3D]">
            <div className="p-2.5 rounded bg-[#0E1116] border border-[#262E3D]">
              <div className="text-[11px] text-slate-400">正屏占比</div>
              <div className="text-base font-mono-tabular font-semibold text-slate-100 mt-0.5">
                {metrics.screenAreaRatioPercent}%
              </div>
            </div>
            <div className="p-2.5 rounded bg-[#0E1116] border border-[#262E3D]">
              <div className="text-[11px] text-slate-400">电池腔体占比</div>
              <div className="text-base font-mono-tabular font-semibold text-slate-100 mt-0.5">
                {metrics.batteryVolumeRatioPercent}%
              </div>
            </div>
            <div className="p-2.5 rounded bg-[#0E1116] border border-[#262E3D]">
              <div className="text-[11px] text-slate-400">内部体积填充</div>
              <div className="text-base font-mono-tabular font-semibold text-slate-100 mt-0.5">
                {metrics.volumeFillPercent}%
              </div>
            </div>
            <div className="p-2.5 rounded bg-[#0E1116] border border-[#262E3D]">
              <div className="text-[11px] text-slate-400">整机外形体积</div>
              <div className="text-base font-mono-tabular font-semibold text-slate-100 mt-0.5">
                {metrics.enclosureVolumeCm3} cm³
              </div>
            </div>
          </div>

          {issues.length === 0 && (
            <div className="pt-2 border-t border-[#262E3D] text-[11px] text-slate-400 leading-relaxed">
              当前未检测到外壳内壁碰撞、同层器件重叠、天线禁布区侵入或 Z 轴高度溢出。
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col p-3 gap-2 overflow-hidden">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Single Source of Truth</span>
            <button
              type="button"
              onClick={handleApplyJson}
              className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium"
            >
              应用 JSON 修改
            </button>
          </div>
          {jsonError && (
            <div className="text-[11px] text-red-300 bg-red-500/10 border border-red-500/35 rounded px-2 py-1">
              {jsonError}
            </div>
          )}
          <textarea
            value={jsonDraft}
            onChange={(e) => setJsonDraft(e.target.value)}
            aria-label="ProductSpec JSON 实时编辑器"
            spellCheck={false}
            className="flex-1 w-full bg-[#0B0E14] border border-[#262E3D] rounded p-2.5 font-mono-tabular text-[11px] text-slate-200 leading-relaxed focus:outline-none focus:border-blue-500 resize-none"
          />
        </div>
      )}
    </aside>
  );
}
