import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Code2,
  Download,
  FileCode2,
  FileUp,
  Gauge,
  Package,
  PanelLeftOpen,
  PanelRightOpen,
  Plus,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type {
  AiChannelConfig,
  ControlTrigger,
  ProductSpec,
  ProStep,
  ScaleReference,
  ViewportWorkspaceState,
  WorkspaceMode,
} from './types/spec';
import { POCKET_WEATHER_PRESET, PRESET_SPECS } from './data/presets';
import { calculatePhysicalMetrics, checkPcbClearance } from './utils/geometryMetrics';
import { applySpecPatch, type DeepPartial } from './utils/specPatch';
import { triggerControlAction } from './utils/uxStateMachine';
import { triggerHtmlReportDownload } from './utils/htmlReportExporter';
import {
  applyMainCanvasTab,
  focusViewKind,
  loadWorkbenchUiPrefs,
  saveWorkbenchUiPrefs,
  setViewportLayout,
} from './utils/viewportLayout';
import { loadAiConfig, saveAiConfig } from './services/aiService';
import { registerOhMyHardwareWebMcp } from './services/webMcp';
import { LocalMcpBridgeClient, type LocalBridgeState } from './services/localBridge';
import type { Viewport3DHandle } from './components/Viewport3D';
import type { SketchCanvasHandle } from './components/SketchCanvas';
import { ViewportManager } from './components/ViewportManager';
import { VibePanel } from './components/VibePanel';
import { ProStepPanel } from './components/ProStepPanel';
import { InspectorPanel } from './components/InspectorPanel';
import { AiMcpModal } from './components/AiMcpModal';
import { NewProjectModal } from './components/NewProjectModal';
import { StandardPartsModal } from './components/StandardPartsModal';
import type { PartCategoryGroup } from './utils/standardPartsLibrary';

const SPEC_STORAGE_KEY = 'ohmyhardware_active_spec_v1';
const LEGACY_SPEC_STORAGE_KEY = 'protoalign_active_spec_v1';
const CUSTOM_PROJECTS_STORAGE_KEY = 'ohmyhardware_custom_projects_v1';
const LEGACY_CUSTOM_PROJECTS_STORAGE_KEY = 'protoalign_custom_projects_v1';

function loadInitialSpec(): ProductSpec {
  try {
    const raw =
      localStorage.getItem(SPEC_STORAGE_KEY) ?? localStorage.getItem(LEGACY_SPEC_STORAGE_KEY);
    if (!raw) return POCKET_WEATHER_PRESET;
    const parsed = JSON.parse(raw) as ProductSpec;
    if (parsed && parsed.enclosure && parsed.pcb && Array.isArray(parsed.blocks)) {
      return parsed;
    }
  } catch {
    // Fallback to PocketWeather preset
  }
  return POCKET_WEATHER_PRESET;
}

function loadCustomProjects(): ProductSpec[] {
  try {
    const raw =
      localStorage.getItem(CUSTOM_PROJECTS_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_CUSTOM_PROJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is ProductSpec =>
          Boolean(item && item.meta?.id && item.enclosure && item.pcb && Array.isArray(item.blocks)),
      );
    }
  } catch {
    // Ignore invalid storage
  }
  return [];
}

export default function App() {
  const [spec, setSpec] = useState<ProductSpec>(loadInitialSpec);
  const [customProjects, setCustomProjects] = useState<ProductSpec[]>(loadCustomProjects);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [partsModalState, setPartsModalState] = useState<{
    open: boolean;
    filter: PartCategoryGroup | 'all';
  }>({ open: false, filter: 'all' });
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('vibe');
  const [proStep, setProStep] = useState<ProStep>(1);

  const initialUiPrefs = useMemo(
    () => loadWorkbenchUiPrefs(typeof window !== 'undefined' ? window.innerWidth : 1440),
    [],
  );
  const [viewportState, setViewportState] = useState<ViewportWorkspaceState>(
    initialUiPrefs.viewport,
  );
  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(initialUiPrefs.leftCollapsed);
  const [rightCollapsed, setRightCollapsed] = useState<boolean>(initialUiPrefs.rightCollapsed);
  const [inspectorTab, setInspectorTab] = useState<'dashboard' | 'json'>('dashboard');
  const [dataMenuOpen, setDataMenuOpen] = useState<boolean>(false);

  // Shared 3D viewer controls
  const [exploded, setExploded] = useState<number>(0);
  const [xray, setXray] = useState<boolean>(false);
  const [scaleReference, setScaleReference] = useState<ScaleReference>('none');
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);

  // UX interaction log
  const [uxEventLog, setUxEventLog] = useState<string[]>([
    '就绪：点击右侧橙色翻页键切换「今日天气 / 温湿度曲线 / 日历待办」',
  ]);

  // AI & MCP Ecosystem state
  const [aiConfig, setAiConfig] = useState<AiChannelConfig>(loadAiConfig);
  const [mcpModalOpen, setMcpModalOpen] = useState(false);
  const [webMcpInfo, setWebMcpInfo] = useState<{
    supported: boolean;
    tools: Array<{ name: string; description: string; readOnlyHint: boolean }>;
  }>({ supported: false, tools: [] });
  const [bridgeState, setBridgeState] = useState<LocalBridgeState>({
    status: 'disconnected',
    endpoint: 'ws://127.0.0.1:17890',
    detectedClis: [],
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const viewport3DRef = useRef<Viewport3DHandle | null>(null);
  const sketchRef = useRef<SketchCanvasHandle | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const dataMenuRef = useRef<HTMLDivElement | null>(null);
  const specRef = useRef<ProductSpec>(spec);
  const webMcpInvokeRef = useRef<((name: string, args?: Record<string, unknown>) => Promise<unknown>) | null>(
    null,
  );
  const bridgeClientRef = useRef<LocalMcpBridgeClient | null>(null);

  specRef.current = spec;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  // Persist Single Source of Truth to localStorage & sync active custom project
  useEffect(() => {
    try {
      localStorage.setItem(SPEC_STORAGE_KEY, JSON.stringify(spec));
    } catch {
      // Ignore storage quota errors
    }
    setCustomProjects((prev) => {
      const idx = prev.findIndex((p) => p.meta.id === spec.meta.id);
      if (idx === -1) return prev;
      if (prev[idx] === spec) return prev;
      const next = [...prev];
      next[idx] = spec;
      return next;
    });
  }, [spec]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_PROJECTS_STORAGE_KEY, JSON.stringify(customProjects));
    } catch {
      // Ignore storage quota errors
    }
  }, [customProjects]);

  useEffect(() => {
    saveWorkbenchUiPrefs({
      viewport: viewportState,
      leftCollapsed,
      rightCollapsed,
    });
  }, [viewportState, leftCollapsed, rightCollapsed]);

  useEffect(() => {
    if (!dataMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (dataMenuRef.current && !dataMenuRef.current.contains(e.target as Node)) {
        setDataMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    return () => window.removeEventListener('mousedown', handlePointerDown);
  }, [dataMenuOpen]);

  const updateViewportWithAutoCollapse = useCallback(
    (updater: (prev: ViewportWorkspaceState) => ViewportWorkspaceState) => {
      setViewportState((prev) => {
        const next = updater(prev);
        if (
          prev.layout !== 'quad' &&
          next.layout === 'quad' &&
          typeof window !== 'undefined' &&
          window.innerWidth < 1440
        ) {
          setRightCollapsed(true);
        }
        return next;
      });
    },
    [],
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (newProjectModalOpen || mcpModalOpen || partsModalState.open) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === '[') {
        setLeftCollapsed((v) => !v);
      } else if (e.key === ']') {
        setRightCollapsed((v) => !v);
      } else if (e.key === '1') {
        updateViewportWithAutoCollapse((prev) => setViewportLayout(prev, 'single'));
      } else if (e.key === '2') {
        updateViewportWithAutoCollapse((prev) => setViewportLayout(prev, 'split-h'));
      } else if (e.key === '4') {
        updateViewportWithAutoCollapse((prev) => setViewportLayout(prev, 'quad'));
      } else if (e.key === 'Escape') {
        setDataMenuOpen(false);
        setViewportState((prev) =>
          prev.maximizedSlot !== null ? { ...prev, maximizedSlot: null } : prev,
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [newProjectModalOpen, mcpModalOpen, partsModalState.open, updateViewportWithAutoCollapse]);

  const handleCreateProject = useCallback(
    (newSpec: ProductSpec, startMode: WorkspaceMode, sourceLabel: string) => {
      setCustomProjects((prev) => [newSpec, ...prev.filter((p) => p.meta.id !== newSpec.meta.id)]);
      setSpec(newSpec);
      setExploded(0);
      setXray(false);
      setSelectedBlockId(null);
      setWorkspaceMode(startMode);
      setLeftCollapsed(false);
      if (startMode === 'pro') {
        setProStep(1);
        setViewportState((prev) => applyMainCanvasTab(prev, '3d'));
      } else {
        setViewportState((prev) => applyMainCanvasTab(prev, 'dual'));
      }
      setUxEventLog([`就绪：已通过 ${sourceLabel} 创建项目「${newSpec.meta.name}」，可前往屏幕 UX 模拟测试交互`]);
      showToast(`已通过 ${sourceLabel} 创建项目「${newSpec.meta.name}」`);
    },
    [showToast],
  );

  const metrics = useMemo(() => calculatePhysicalMetrics(spec), [spec]);
  const issues = useMemo(() => checkPcbClearance(spec), [spec]);

  const handleApplyPatch = useCallback((patch: DeepPartial<ProductSpec>) => {
    setSpec((prev) => applySpecPatch(prev, patch));
  }, []);

  const handleExportHtmlReport = useCallback(() => {
    const svgMarkup = sketchRef.current?.getSvgMarkup();
    const html = triggerHtmlReportDownload(specRef.current, svgMarkup);
    showToast(`已导出独立 HTML 对齐书 (${Math.round(html.length / 1024)} KB)`);
    return {
      filename: `${specRef.current.meta.id}-alignment-book.html`,
      bytes: html.length,
    };
  }, [showToast]);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${spec.meta.id || 'product-spec'}.json`;
    a.click();
    showToast('已导出 ProductSpec JSON');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as ProductSpec;
        if (parsed && parsed.enclosure && parsed.pcb && Array.isArray(parsed.blocks)) {
          if (!PRESET_SPECS.some((p) => p.meta.id === parsed.meta.id)) {
            setCustomProjects((prev) => [parsed, ...prev.filter((p) => p.meta.id !== parsed.meta.id)]);
          }
          setSpec(parsed);
          showToast(`已导入方案「${parsed.meta.name}」`);
        } else {
          showToast('JSON 格式不符合 ProductSpec 规范');
        }
      } catch {
        showToast('无法解析 JSON 文件');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Channel 2: Native WebMCP registration + Channel 3 Local Bridge init
  useEffect(() => {
    const reg = registerOhMyHardwareWebMcp({
      getSpec: () => specRef.current,
      updateSpec: (patch) => {
        const next = applySpecPatch(specRef.current, patch);
        setSpec(next);
        return next;
      },
      setViewMode: (opts) => {
        if (opts.workspaceMode) setWorkspaceMode(opts.workspaceMode);
        if (opts.tab) {
          const nextTab = opts.tab;
          updateViewportWithAutoCollapse((prev) => applyMainCanvasTab(prev, nextTab));
        }
        if (typeof opts.exploded === 'number') setExploded(Math.max(0, Math.min(1, opts.exploded)));
        if (typeof opts.xray === 'boolean') setXray(opts.xray);
        if (opts.scaleReference) setScaleReference(opts.scaleReference);
      },
      capturePreviewImage: (target) => {
        if (target === 'sketch') return sketchRef.current?.getSvgMarkup() || '';
        return viewport3DRef.current?.capturePng() || '';
      },
      exportHtmlReport: handleExportHtmlReport,
    });

    webMcpInvokeRef.current = reg.invokeLocalTool;
    setWebMcpInfo({
      supported: reg.nativeApiSupported,
      tools: reg.registeredTools.map((t) => ({
        name: t.name,
        description: t.description,
        readOnlyHint: t.readOnlyHint,
      })),
    });

    const bridge = new LocalMcpBridgeClient(setBridgeState, async (method, params) => {
      return await reg.invokeLocalTool(method, params);
    });
    bridgeClientRef.current = bridge;

    return () => {
      reg.cleanup();
      bridge.disconnect();
    };
  }, [handleExportHtmlReport]);

  const handleTriggerUxControl = (controlId: string, trigger: ControlTrigger) => {
    const res = triggerControlAction(spec, controlId, trigger);
    setSpec(res.spec);
    const stamp = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    setUxEventLog((prev) => [`[${stamp}] ${res.eventSummary}`, ...prev.slice(0, 14)]);
  };

  const handleMoveBlock = (blockId: string, xMm: number, yMm: number) => {
    setSpec((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === blockId ? { ...b, xMm, yMm } : b)),
    }));
  };

  const handleMoveKeepout = (zoneId: string, xMm: number, yMm: number) => {
    setSpec((prev) => ({
      ...prev,
      pcb: {
        ...prev.pcb,
        keepoutZones: prev.pcb.keepoutZones.map((z) =>
          z.id === zoneId ? { ...z, xMm, yMm } : z,
        ),
      },
    }));
  };

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0E1116] text-[#E6ECF5] overflow-hidden">
      {/* Top Workbench Header */}
      <header className="h-12 shrink-0 px-3 border-b border-[#262E3D] bg-[#11151C] flex items-center justify-between gap-2">
        {/* Zone 1: Brand Wordmark + Project Switcher + New Project CTA */}
        <div className="flex items-center gap-2 min-w-0 flex-1 max-w-[330px]">
          <span className="font-display text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            OhMyHardware
          </span>
          <span className="h-4 w-px bg-[#262E3D] shrink-0" aria-hidden="true" />
          <label className="flex items-center gap-1.5 text-xs text-slate-400 min-w-0 flex-1">
            <span className="hidden 2xl:inline whitespace-nowrap shrink-0">项目</span>
            <select
              aria-label="切换硬件项目"
              value={
                customProjects.some((p) => p.meta.id === spec.meta.id) ||
                PRESET_SPECS.some((p) => p.meta.id === spec.meta.id)
                  ? spec.meta.id
                  : '__custom'
              }
              onChange={(e) => {
                const value = e.target.value;
                if (value === '__new__') {
                  setNewProjectModalOpen(true);
                  return;
                }
                const chosenCustom = customProjects.find((p) => p.meta.id === value);
                if (chosenCustom) {
                  setSpec(chosenCustom);
                  setExploded(0);
                  setXray(false);
                  setSelectedBlockId(null);
                  showToast(`已切换至项目「${chosenCustom.meta.name}」`);
                  return;
                }
                const chosenPreset = PRESET_SPECS.find((p) => p.meta.id === value);
                if (chosenPreset) {
                  setSpec(chosenPreset);
                  setExploded(0);
                  setXray(false);
                  setSelectedBlockId(null);
                  showToast(`已载入示例项目「${chosenPreset.meta.name}」`);
                }
              }}
              className="w-full min-w-[96px] max-w-[190px] bg-[#151921] border border-[#262E3D] rounded-md px-2 py-1 text-xs text-slate-100 truncate"
            >
              {customProjects.length > 0 && (
                <optgroup label="我的想法项目">
                  {customProjects.map((p) => (
                    <option key={p.meta.id} value={p.meta.id}>
                      {p.meta.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="内置示例项目">
                {PRESET_SPECS.map((p) => (
                  <option key={p.meta.id} value={p.meta.id}>
                    {p.meta.name} · {p.meta.subtitle}
                  </option>
                ))}
              </optgroup>
              {!customProjects.some((p) => p.meta.id === spec.meta.id) &&
                !PRESET_SPECS.some((p) => p.meta.id === spec.meta.id) && (
                  <option value="__custom">{spec.meta.name}（自定义）</option>
                )}
              <option value="__new__">+ 新建想法项目...</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => setNewProjectModalOpen(true)}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-blue-600/15 hover:bg-blue-600/25 border border-blue-500/40 text-xs font-medium text-blue-200 whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline">新建项目</span>
            <span className="lg:hidden">新建</span>
          </button>
        </div>

        {/* Zone 2: Global Dual-Mode Switch (Vibe Mode / Pro Mode) */}
        <div
          role="tablist"
          aria-label="工作台模式切换"
          className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0E1116] border border-[#262E3D] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === 'vibe'}
            onClick={() => {
              setWorkspaceMode('vibe');
              if (leftCollapsed) setLeftCollapsed(false);
            }}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              workspaceMode === 'vibe'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            快速模式<span className="hidden xl:inline"> (Vibe)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === 'pro'}
            onClick={() => {
              setWorkspaceMode('pro');
              if (leftCollapsed) setLeftCollapsed(false);
            }}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              workspaceMode === 'pro'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            专业模式<span className="hidden xl:inline"> (Pro · 6步)</span>
          </button>
        </div>

        {/* Zone 3: Compact Tools & Primary Export CTA */}
        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={importInputRef}
            type="file"
            accept=".json"
            onChange={handleImportJson}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setPartsModalState({ open: true, filter: 'all' })}
            title="标准封装库"
            aria-label="标准封装库"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#151921] hover:bg-[#1C222D] border border-[#262E3D] text-xs text-slate-200 whitespace-nowrap"
          >
            <Package className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="hidden xl:inline">标准封装库</span>
            <span className="xl:hidden">封装库</span>
          </button>

          <button
            type="button"
            onClick={() => setMcpModalOpen(true)}
            title="AI 与 MCP 通道配置"
            aria-label="AI 与 MCP"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#151921] hover:bg-[#1C222D] border border-[#262E3D] text-xs text-slate-200 whitespace-nowrap"
          >
            <Settings2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span className="hidden xl:inline">AI 与 MCP</span>
            <span className="xl:hidden">AI/MCP</span>
          </button>

          {/* Consolidated Data Menu (Import / Export JSON) */}
          <div ref={dataMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setDataMenuOpen((v) => !v)}
              aria-expanded={dataMenuOpen}
              aria-label="导入与导出数据"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#151921] hover:bg-[#1C222D] border border-[#262E3D] text-xs text-slate-300 whitespace-nowrap"
            >
              <FileCode2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline">数据</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {dataMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-44 rounded-lg bg-[#151921] border border-[#262E3D] shadow-xl py-1 z-50 text-xs"
              >
                <button
                  type="button"
                  role="menuitem"
                  aria-label="导入 JSON"
                  onClick={() => {
                    setDataMenuOpen(false);
                    importInputRef.current?.click();
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-slate-200 hover:bg-[#1C222D]"
                >
                  <FileUp className="w-3.5 h-3.5 text-blue-400" />
                  <span>导入 ProductSpec JSON</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  aria-label="导出 JSON"
                  onClick={() => {
                    setDataMenuOpen(false);
                    handleExportJson();
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-slate-200 hover:bg-[#1C222D]"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>导出 ProductSpec JSON</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportHtmlReport}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white whitespace-nowrap shadow-sm"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">导出 HTML 对齐书</span>
            <span className="xl:hidden">导出对齐书</span>
          </button>
        </div>
      </header>

      {/* Main 3-Pane Engineering Workbench */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT PANE OR COLLAPSED RAIL */}
        {leftCollapsed ? (
          <aside
            aria-label="已收起的左侧工作面板"
            className="w-10 shrink-0 h-full bg-[#11151C] border-r border-[#262E3D] flex flex-col items-center py-2 gap-1.5"
          >
            <button
              type="button"
              onClick={() => setLeftCollapsed(false)}
              aria-label="展开左侧功能栏"
              title="展开左侧面板 ([)"
              className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-[#1C222D] transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
            <span className="w-5 h-px bg-[#262E3D] my-0.5" aria-hidden="true" />
            <button
              type="button"
              onClick={() => {
                setWorkspaceMode('vibe');
                setLeftCollapsed(false);
              }}
              aria-label="展开快速对话模式"
              title="快速灵感对话 (Vibe)"
              className={`p-2 rounded-md transition-colors ${
                workspaceMode === 'vibe'
                  ? 'bg-blue-600/20 text-blue-300'
                  : 'text-slate-400 hover:text-white hover:bg-[#1C222D]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setWorkspaceMode('pro');
                setLeftCollapsed(false);
              }}
              aria-label="展开专业 6 步精修"
              title="专业 6 步精修 (Pro)"
              className={`p-2 rounded-md transition-colors ${
                workspaceMode === 'pro'
                  ? 'bg-blue-600/20 text-blue-300'
                  : 'text-slate-400 hover:text-white hover:bg-[#1C222D]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </aside>
        ) : (
          <div className="w-[308px] xl:w-[320px] shrink-0 h-full overflow-hidden flex flex-col">
            {/* Keep VibePanel mounted (hidden when in Pro) so NL chat history persists across Vibe <-> Pro switches */}
            <div className={workspaceMode === 'vibe' ? 'h-full overflow-hidden' : 'hidden'}>
              <VibePanel
                key={spec.meta.id}
                spec={spec}
                aiConfig={aiConfig}
                onApplyPatch={handleApplyPatch}
                onSwitchToPro={() => setWorkspaceMode('pro')}
              />
            </div>
            {workspaceMode === 'pro' && (
              <div className="h-full overflow-hidden">
                <ProStepPanel
                  spec={spec}
                  metrics={metrics}
                  activeStep={proStep}
                  aiConfig={aiConfig}
                  onSelectStep={setProStep}
                  onApplyPatch={handleApplyPatch}
                  onSwitchCanvasTab={(tab) =>
                    updateViewportWithAutoCollapse((prev) => applyMainCanvasTab(prev, tab))
                  }
                  onOpenPartsLibrary={(filter = 'all') =>
                    setPartsModalState({ open: true, filter })
                  }
                />
              </div>
            )}
          </div>
        )}

        {/* CENTER DOMINANT MULTI-DIMENSIONAL CANVAS + STATUS STRIP */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[#0D1219]">
          <ViewportManager
            spec={spec}
            issues={issues}
            aiConfig={aiConfig}
            viewportState={viewportState}
            onChangeViewportState={updateViewportWithAutoCollapse}
            leftCollapsed={leftCollapsed}
            onToggleLeft={() => setLeftCollapsed((v) => !v)}
            rightCollapsed={rightCollapsed}
            onToggleRight={() => setRightCollapsed((v) => !v)}
            issueCounts={{ errors: errorCount, warnings: warningCount }}
            exploded={exploded}
            onExplodedChange={setExploded}
            xray={xray}
            onXrayChange={setXray}
            scaleReference={scaleReference}
            onScaleReferenceChange={setScaleReference}
            selectedBlockId={selectedBlockId}
            onSelectBlock={setSelectedBlockId}
            onMoveBlock={handleMoveBlock}
            onMoveKeepout={handleMoveKeepout}
            uxEventLog={uxEventLog}
            onTriggerUxControl={handleTriggerUxControl}
            onSelectScreen={(screenId) =>
              handleApplyPatch({ ux: { screen: { ...spec.ux.screen, activeScreenId: screenId } } })
            }
            viewport3DRef={viewport3DRef}
            sketchRef={sketchRef}
          />

          {/* Real-Time Physical Metrics Strip (Bottom of Center Canvas) */}
          <footer
            aria-label="实时物理指标摘要"
            className="h-9 shrink-0 px-3.5 border-t border-[#262E3D] bg-[#11151C] flex items-center justify-between gap-4 text-xs overflow-x-auto"
          >
            <div className="flex items-center gap-3.5 whitespace-nowrap font-mono-tabular">
              <span className="text-slate-300">
                <span className="text-slate-500 mr-1.5">三围</span>
                {metrics.outerWidthMm} × {metrics.outerHeightMm} × {metrics.outerThicknessMm} mm
              </span>
              <span className="text-slate-600" aria-hidden="true">/</span>
              <span className="text-slate-300">
                <span className="text-slate-500 mr-1.5">重量</span>
                {metrics.estimatedWeightG} g
              </span>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">/</span>
              <span className="hidden sm:inline text-slate-300">
                <span className="text-slate-500 mr-1.5">屏占比 · 电池</span>
                {metrics.screenAreaRatioPercent}% · {metrics.batteryVolumeRatioPercent}%
              </span>
              <span className="hidden md:inline text-slate-600" aria-hidden="true">/</span>
              <span
                className={`hidden md:inline ${
                  metrics.bomStatus === 'over'
                    ? 'text-red-400 font-semibold'
                    : metrics.bomStatus === 'warning'
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              >
                <span className="text-slate-500 mr-1.5 font-normal">BOM</span>¥{metrics.bomMinCny}~¥
                {metrics.bomMaxCny}（上限 ¥{metrics.bomCeilingCny}）
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setRightCollapsed(false);
                setInspectorTab('dashboard');
                if (errorCount > 0 || warningCount > 0) {
                  updateViewportWithAutoCollapse((prev) => focusViewKind(prev, 'pcb'));
                }
              }}
              aria-label="查看空间合规状态与约束审计"
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] whitespace-nowrap transition-colors shrink-0 ${
                errorCount > 0
                  ? 'bg-red-500/10 border-red-500/35 text-red-300 hover:bg-red-500/20 font-medium'
                  : warningCount > 0
                    ? 'bg-amber-500/10 border-amber-500/35 text-amber-300 hover:bg-amber-500/20 font-medium'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15'
              }`}
            >
              {errorCount > 0 ? (
                <>
                  <ShieldAlert className="w-3 h-3" />
                  <span>{errorCount} 处干涉冲突 · 点击定位</span>
                </>
              ) : warningCount > 0 ? (
                <>
                  <AlertTriangle className="w-3 h-3" />
                  <span>{warningCount} 项余量提醒</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3 h-3" />
                  <span>空间合规</span>
                </>
              )}
            </button>
          </footer>
        </main>

        {/* RIGHT PANE OR COLLAPSED RAIL */}
        {rightCollapsed ? (
          <aside
            aria-label="已收起的右侧检查器"
            className="w-10 shrink-0 h-full bg-[#11151C] border-l border-[#262E3D] flex flex-col items-center py-2 gap-1.5"
          >
            <button
              type="button"
              onClick={() => setRightCollapsed(false)}
              aria-label="展开右侧检查器"
              title="展开右侧检查器 (])"
              className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-[#1C222D] transition-colors"
            >
              <PanelRightOpen className="w-4 h-4" />
            </button>
            <span className="w-5 h-px bg-[#262E3D] my-0.5" aria-hidden="true" />
            <button
              type="button"
              onClick={() => {
                setInspectorTab('dashboard');
                setRightCollapsed(false);
              }}
              aria-label="打开物理约束仪表盘"
              title="物理约束仪表盘"
              className="relative p-2 rounded-md text-slate-400 hover:text-white hover:bg-[#1C222D] transition-colors"
            >
              <Gauge className="w-4 h-4" />
              {(errorCount > 0 || warningCount > 0) && (
                <span
                  className={`absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ${
                    errorCount > 0 ? 'bg-red-400' : 'bg-amber-400'
                  }`}
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setInspectorTab('json');
                setRightCollapsed(false);
              }}
              aria-label="打开 Spec JSON 编辑器"
              title="Spec JSON"
              className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-[#1C222D] transition-colors"
            >
              <Code2 className="w-4 h-4" />
            </button>
          </aside>
        ) : (
          <div className="w-[280px] xl:w-[292px] shrink-0 h-full overflow-hidden">
            <InspectorPanel
              spec={spec}
              metrics={metrics}
              issues={issues}
              selectedBlockId={selectedBlockId}
              activeTab={inspectorTab}
              onTabChange={setInspectorTab}
              onCollapse={() => setRightCollapsed(true)}
              onInspectIssue={() =>
                updateViewportWithAutoCollapse((prev) => focusViewKind(prev, 'pcb'))
              }
              onReplaceSpec={(next) => {
                setSpec(next);
                showToast('已从 JSON 源码同步刷新全部视图');
              }}
              onSelectBlock={setSelectedBlockId}
            />
          </div>
        )}
      </div>

      {/* 3-Channel AI & MCP Modal */}
      <AiMcpModal
        open={mcpModalOpen}
        onClose={() => setMcpModalOpen(false)}
        spec={spec}
        aiConfig={aiConfig}
        onSaveAiConfig={(cfg) => {
          setAiConfig(cfg);
          saveAiConfig(cfg);
          showToast('AI 通道配置已保存');
        }}
        webMcpSupported={webMcpInfo.supported}
        webMcpTools={webMcpInfo.tools}
        onInvokeWebMcpTool={async (name) => {
          if (!webMcpInvokeRef.current) return { error: 'Not initialized' };
          return await webMcpInvokeRef.current(name, {});
        }}
        bridgeState={bridgeState}
        onConnectBridge={(endpoint) => bridgeClientRef.current?.connect(endpoint)}
        onDisconnectBridge={() => bridgeClientRef.current?.disconnect()}
        onDispatchCli={(command, prompt) => {
          bridgeClientRef.current?.dispatchCliTask(command, prompt, spec);
        }}
      />

      {/* New Hardware Idea Project Modal */}
      <NewProjectModal
        open={newProjectModalOpen}
        aiConfig={aiConfig}
        onClose={() => setNewProjectModalOpen(false)}
        onCreateProject={handleCreateProject}
      />

      {/* Standardized Hardware Interfaces & Peripheral 3D Packages Modal */}
      <StandardPartsModal
        open={partsModalState.open}
        initialFilter={partsModalState.filter}
        onClose={() => setPartsModalState((prev) => ({ ...prev, open: false }))}
        onInsertInterface={(iface) => {
          handleApplyPatch({ interfaces: [...specRef.current.interfaces, iface] });
          showToast(`已从标准封装库添加接口「${iface.name}」`);
        }}
        onInsertBlock={(block) => {
          handleApplyPatch({ blocks: [...specRef.current.blocks, block] });
          showToast(`已从标准封装库添加外设「${block.name}」`);
        }}
      />

      {/* Non-intrusive Action Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-12 right-5 z-50 px-3.5 py-2 rounded-lg bg-[#1C222D] border border-blue-500/50 text-xs text-slate-100 shadow-xl"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
