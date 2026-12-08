import type { RefObject } from 'react';
import {
  Columns2,
  Cpu,
  LayoutGrid,
  Layers,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Rows2,
  Smartphone,
  Square,
} from 'lucide-react';
import type {
  AiChannelConfig,
  ClearanceIssue,
  ControlTrigger,
  ProductSpec,
  ScaleReference,
  ViewportKind,
  ViewportLayoutMode,
  ViewportWorkspaceState,
} from '../types/spec';
import {
  ALL_VIEWPORT_KINDS,
  assignSlotView,
  focusViewKind,
  getVisibleSlotIndices,
  setViewportLayout,
  toggleMaximizeSlot,
} from '../utils/viewportLayout';
import { Viewport3D, type Viewport3DHandle } from './Viewport3D';
import { SketchCanvas, type SketchCanvasHandle } from './SketchCanvas';
import { PcbSpatialCanvas } from './PcbSpatialCanvas';
import { UxSimulator } from './UxSimulator';

interface ViewportManagerProps {
  spec: ProductSpec;
  issues: ClearanceIssue[];
  aiConfig: AiChannelConfig;
  viewportState: ViewportWorkspaceState;
  onChangeViewportState: (updater: (prev: ViewportWorkspaceState) => ViewportWorkspaceState) => void;
  leftCollapsed: boolean;
  onToggleLeft: () => void;
  rightCollapsed: boolean;
  onToggleRight: () => void;
  issueCounts: { errors: number; warnings: number };
  exploded: number;
  onExplodedChange: (v: number) => void;
  xray: boolean;
  onXrayChange: (v: boolean) => void;
  scaleReference: ScaleReference;
  onScaleReferenceChange: (ref: ScaleReference) => void;
  selectedBlockId: string | null;
  onSelectBlock: (id: string | null) => void;
  onMoveBlock: (blockId: string, xMm: number, yMm: number) => void;
  onMoveKeepout: (zoneId: string, xMm: number, yMm: number) => void;
  uxEventLog: string[];
  onTriggerUxControl: (controlId: string, trigger: ControlTrigger) => void;
  onSelectScreen: (screenId: string) => void;
  viewport3DRef: RefObject<Viewport3DHandle | null>;
  sketchRef: RefObject<SketchCanvasHandle | null>;
}

const VIEW_META: Record<
  ViewportKind,
  { label: string; short: string; icon: typeof Layers }
> = {
  '3d': { label: '3D 实体', short: '3D', icon: Layers },
  sketch: { label: '手绘概念', short: '手绘', icon: Pencil },
  pcb: { label: 'PCB 空间', short: 'PCB', icon: Cpu },
  ux: { label: 'UX 模拟', short: 'UX', icon: Smartphone },
};

const LAYOUT_OPTIONS: Array<{
  id: ViewportLayoutMode;
  label: string;
  icon: typeof Square;
}> = [
  { id: 'single', label: '单窗', icon: Square },
  { id: 'split-h', label: '左右', icon: Columns2 },
  { id: 'split-v', label: '上下', icon: Rows2 },
  { id: 'quad', label: '四宫格', icon: LayoutGrid },
];

export function ViewportManager({
  spec,
  issues,
  aiConfig,
  viewportState,
  onChangeViewportState,
  leftCollapsed,
  onToggleLeft,
  rightCollapsed,
  onToggleRight,
  issueCounts,
  exploded,
  onExplodedChange,
  xray,
  onXrayChange,
  scaleReference,
  onScaleReferenceChange,
  selectedBlockId,
  onSelectBlock,
  onMoveBlock,
  onMoveKeepout,
  uxEventLog,
  onTriggerUxControl,
  onSelectScreen,
  viewport3DRef,
  sketchRef,
}: ViewportManagerProps) {
  const visibleSlots = getVisibleSlotIndices(viewportState);
  const isMultiPane = visibleSlots.length > 1;
  const activeKind = viewportState.slots[viewportState.activeSlot] ?? viewportState.slots[0];
  const visibleKinds = new Set(visibleSlots.map((idx) => viewportState.slots[idx]));

  const gridClass =
    visibleSlots.length === 1
      ? 'grid grid-cols-1 grid-rows-1 w-full h-full'
      : viewportState.layout === 'split-h'
        ? 'grid grid-cols-1 md:grid-cols-2 grid-rows-1 w-full h-full gap-px bg-[#262E3D]'
        : viewportState.layout === 'split-v'
          ? 'grid grid-cols-1 grid-rows-2 w-full h-full gap-px bg-[#262E3D]'
          : 'grid grid-cols-2 grid-rows-2 w-full h-full gap-px bg-[#262E3D]';

  const renderSlotContent = (kind: ViewportKind) => {
    switch (kind) {
      case '3d':
        return (
          <Viewport3D
            ref={viewport3DRef}
            spec={spec}
            issues={issues}
            exploded={exploded}
            onExplodedChange={onExplodedChange}
            xray={xray}
            onXrayChange={onXrayChange}
            scaleReference={scaleReference}
            onScaleReferenceChange={onScaleReferenceChange}
            compact={isMultiPane}
          />
        );
      case 'sketch':
        return (
          <SketchCanvas
            ref={sketchRef}
            spec={spec}
            aiConfig={aiConfig}
            capture3DBase64={() => viewport3DRef.current?.capturePng() || ''}
            compact={isMultiPane}
          />
        );
      case 'pcb':
        return (
          <PcbSpatialCanvas
            spec={spec}
            issues={issues}
            onMoveBlock={onMoveBlock}
            onMoveKeepout={onMoveKeepout}
            selectedBlockId={selectedBlockId}
            onSelectBlock={onSelectBlock}
            compact={isMultiPane}
          />
        );
      case 'ux':
        return (
          <UxSimulator
            spec={spec}
            onTriggerControl={onTriggerUxControl}
            onSelectScreen={onSelectScreen}
            eventLog={uxEventLog}
            compact={isMultiPane}
          />
        );
    }
  };

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[#0D1219]">
      {/* Unified Viewport & Collapse Bar */}
      <div className="h-9 shrink-0 px-2.5 border-b border-[#262E3D] bg-[#12161E] flex items-center justify-between gap-2 text-xs">
        {/* Left Cluster: Collapse Left + View Dimension Pills */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onToggleLeft}
            aria-label={leftCollapsed ? '展开左侧面板' : '收起左侧面板'}
            title={leftCollapsed ? '展开左侧面板 ([)' : '收起左侧面板 ([)'}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-[#1C222D] border border-transparent hover:border-[#262E3D] transition-colors shrink-0"
          >
            {leftCollapsed ? (
              <PanelLeftOpen className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftClose className="w-3.5 h-3.5" />
            )}
          </button>

          <span className="h-4 w-px bg-[#262E3D] shrink-0" aria-hidden="true" />

          <div
            role="tablist"
            aria-label="主视口切换"
            className="flex items-center gap-0.5 bg-[#0E1116] p-0.5 rounded-md border border-[#262E3D] overflow-x-auto"
          >
            {ALL_VIEWPORT_KINDS.map((kind) => {
              const meta = VIEW_META[kind];
              const Icon = meta.icon;
              const isPrimaryActive = activeKind === kind;
              const isShown = visibleKinds.has(kind);
              return (
                <button
                  key={kind}
                  type="button"
                  role="tab"
                  aria-selected={isPrimaryActive}
                  onClick={() => onChangeViewportState((prev) => focusViewKind(prev, kind))}
                  className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                    isPrimaryActive
                      ? 'bg-[#1E2634] text-white font-medium border border-[#334155]'
                      : isShown
                        ? 'text-blue-300/90 hover:text-white hover:bg-[#161C26]'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-[#161C26]'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span className="hidden 2xl:inline">{meta.label}</span>
                  <span className="2xl:hidden">{meta.short}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Cluster: Multi-Window Layout Switcher + Collapse Right */}
        <div className="flex items-center gap-1.5 shrink-0">
          {viewportState.maximizedSlot !== null && (
            <button
              type="button"
              onClick={() =>
                onChangeViewportState((prev) =>
                  prev.maximizedSlot !== null ? toggleMaximizeSlot(prev, prev.maximizedSlot) : prev,
                )
              }
              aria-label="退出视口最大化"
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-blue-600/15 border border-blue-500/40 text-blue-200 hover:bg-blue-600/25 text-[11px] whitespace-nowrap transition-colors"
            >
              <Minimize2 className="w-3 h-3" />
              <span className="hidden sm:inline">还原多窗</span>
            </button>
          )}

          <div
            role="group"
            aria-label="视口布局切换"
            className="flex items-center gap-0.5 bg-[#0E1116] p-0.5 rounded-md border border-[#262E3D]"
          >
            {LAYOUT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = viewportState.layout === opt.id && viewportState.maximizedSlot === null;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  aria-label={`切换为${opt.label}视口`}
                  title={`${opt.label}模式`}
                  onClick={() => onChangeViewportState((prev) => setViewportLayout(prev, opt.id))}
                  className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#1E2634] text-slate-100 font-medium border border-[#334155]'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-[#161C26]'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span className="hidden xl:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <span className="h-4 w-px bg-[#262E3D] shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={onToggleRight}
            aria-label={rightCollapsed ? '展开右侧面板' : '收起右侧面板'}
            title={rightCollapsed ? '展开右侧检查器 (])' : '收起右侧检查器 (])'}
            className="relative p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-[#1C222D] border border-transparent hover:border-[#262E3D] transition-colors shrink-0"
          >
            {rightCollapsed ? (
              <PanelRightOpen className="w-3.5 h-3.5" />
            ) : (
              <PanelRightClose className="w-3.5 h-3.5" />
            )}
            {rightCollapsed && (issueCounts.errors > 0 || issueCounts.warnings > 0) && (
              <span
                className={`absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full ${
                  issueCounts.errors > 0 ? 'bg-red-400' : 'bg-amber-400'
                }`}
              />
            )}
          </button>
        </div>
      </div>

      {/* Tiled Viewport Surface */}
      <div className="flex-1 min-h-0 overflow-hidden bg-[#0D1219]" data-testid="viewport-grid">
        <div className={gridClass}>
          {visibleSlots.map((slotIndex) => {
            const kind = viewportState.slots[slotIndex];
            const isActive = viewportState.activeSlot === slotIndex;
            const isMaximized = viewportState.maximizedSlot === slotIndex;
            const showPaneChrome = viewportState.layout !== 'single';

            return (
              <section
                key={`slot-${slotIndex}-${kind}`}
                data-testid={`viewport-pane-${slotIndex}`}
                aria-label={`${VIEW_META[kind].label}视口窗格`}
                onPointerDown={() => {
                  if (viewportState.activeSlot !== slotIndex) {
                    onChangeViewportState((prev) =>
                      prev.activeSlot === slotIndex ? prev : { ...prev, activeSlot: slotIndex },
                    );
                  }
                }}
                className="min-w-0 min-h-0 flex flex-col bg-[#0D1219] overflow-hidden"
              >
                {showPaneChrome && (
                  <div className="h-7 shrink-0 px-2 bg-[#131822] border-b border-[#262E3D] flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isActive ? 'bg-blue-400' : 'bg-slate-600'
                        }`}
                        aria-hidden="true"
                      />
                      <div
                        role="group"
                        aria-label={`窗格 ${slotIndex + 1} 视图选择`}
                        className="flex items-center gap-0.5 overflow-x-auto"
                      >
                        {ALL_VIEWPORT_KINDS.map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onChangeViewportState((prev) => assignSlotView(prev, slotIndex, k));
                            }}
                            className={`px-1.5 py-0.5 rounded transition-colors whitespace-nowrap ${
                              kind === k
                                ? 'bg-[#1E2634] text-slate-100 font-medium border border-[#334155]'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {VIEW_META[k].short}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onChangeViewportState((prev) => toggleMaximizeSlot(prev, slotIndex));
                      }}
                      aria-label={isMaximized ? '还原多视口' : '最大化此视口'}
                      title={isMaximized ? '还原多视口 (Esc)' : '最大化此视口'}
                      className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#1C222D] transition-colors shrink-0"
                    >
                      {isMaximized ? (
                        <Minimize2 className="w-3 h-3" />
                      ) : (
                        <Maximize2 className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                )}

                <div className="flex-1 min-h-0 overflow-hidden">{renderSlotContent(kind)}</div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
