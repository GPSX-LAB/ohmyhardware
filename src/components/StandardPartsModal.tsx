import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Box,
  Check,
  Code2,
  Copy,
  Layers,
  Plus,
  RotateCcw,
  Ruler,
  Search,
  X,
} from 'lucide-react';
import type { FaceSide, HardwareInterface, PhysicalBlock, ZLayer } from '../types/spec';
import {
  buildPartDatasheetSvg,
  createBlockFromStandard,
  createInterfaceFromStandard,
  STANDARD_PARTS_CATALOG,
  type PartCategoryGroup,
  type StandardPartSpec,
} from '../utils/standardPartsLibrary';
import { buildStandalonePartPreview3D } from '../utils/standardParts3D';
import { disposeObject3D } from '../utils/hardware3DBuilder';

interface StandardPartsModalProps {
  open: boolean;
  initialFilter?: PartCategoryGroup | 'all';
  onClose: () => void;
  onInsertInterface: (iface: HardwareInterface) => void;
  onInsertBlock: (block: PhysicalBlock) => void;
}

const GROUP_TABS: Array<{ id: PartCategoryGroup | 'all'; label: string }> = [
  { id: 'all', label: '全部封装' },
  { id: 'io-data', label: '通信/视频' },
  { id: 'io-power-rf', label: '电源/射频' },
  { id: 'io-hmi', label: '开关/人机' },
  { id: 'peripheral', label: '外设模组' },
];

const FACE_OPTIONS: Array<{ value: FaceSide; label: string }> = [
  { value: 'left', label: '左侧面' },
  { value: 'right', label: '右侧面' },
  { value: 'bottom', label: '底面' },
  { value: 'top', label: '顶面' },
  { value: 'front', label: '正面' },
  { value: 'back', label: '背面' },
];

const LAYER_OPTIONS: Array<{ value: ZLayer; label: string }> = [
  { value: 'pcb-top', label: 'PCB 正面' },
  { value: 'pcb-bottom', label: 'PCB 背面' },
  { value: 'top-cover', label: '上盖层' },
  { value: 'bottom-cover', label: '底壳层' },
];

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function PartStudioViewport3D({
  part,
  wireframe,
  resetNonce,
}: {
  part: StandardPartSpec;
  wireframe: boolean;
  resetNonce: number;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    modelRoot: THREE.Group;
    requestRender: () => void;
    fitCamera: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(200, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1018);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.05, 100);
    camera.position.set(2.8, 2.2, 3.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.9;
    controls.maxDistance = 18;

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.9);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7ed, 2.1);
    key.position.set(5, 7, 6);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x60a5fa, 0.95);
    rim.position.set(-5, 3, -5);
    scene.add(rim);

    const grid = new THREE.GridHelper(10, 20, 0x2a3b55, 0x172031);
    grid.position.y = -0.9;
    scene.add(grid);

    const modelRoot = new THREE.Group();
    scene.add(modelRoot);

    let frameId = 0;
    let disposed = false;

    const requestRender = () => {
      if (disposed) return;
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => {
        frameId = 0;
        if (disposed) return;
        controls.update();
        renderer.render(scene, camera);
      });
    };

    const fitCamera = () => {
      const box = new THREE.Box3().setFromObject(modelRoot);
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z, 0.8);
      const dist = maxDim * 2.15;
      grid.position.y = box.min.y - 0.14;
      controls.target.copy(center);
      camera.position.set(center.x + dist * 0.72, center.y + dist * 0.56, center.z + dist * 0.92);
      controls.update();
      requestRender();
    };

    controls.addEventListener('change', requestRender);

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    sceneRef.current = { scene, camera, controls, modelRoot, requestRender, fitCamera };

    return () => {
      disposed = true;
      ro.disconnect();
      if (frameId) window.cancelAnimationFrame(frameId);
      controls.dispose();
      disposeObject3D(modelRoot);
      envTex.dispose();
      renderer.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    while (ctx.modelRoot.children.length > 0) {
      const child = ctx.modelRoot.children[0];
      ctx.modelRoot.remove(child);
      disposeObject3D(child);
    }

    const maxBody = Math.max(part.bodyMm.width, part.bodyMm.height, part.bodyMm.depth, 6);
    const adaptiveScale = Math.min(0.22, Math.max(0.055, 2.2 / maxBody));
    const built = buildStandalonePartPreview3D(part, adaptiveScale);
    built.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !Array.isArray(obj.material)) {
        const mat = obj.material as THREE.MeshStandardMaterial;
        mat.wireframe = wireframe;
      }
    });
    ctx.modelRoot.add(built);
    ctx.fitCamera();
  }, [part, wireframe, resetNonce]);

  return <div ref={mountRef} className="w-full h-full" data-testid="standard-part-3d-canvas" />;
}

export function StandardPartsModal({
  open,
  initialFilter = 'all',
  onClose,
  onInsertInterface,
  onInsertBlock,
}: StandardPartsModalProps) {
  const [group, setGroup] = useState<PartCategoryGroup | 'all'>(initialFilter);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(STANDARD_PARTS_CATALOG[0].id);
  const [targetFace, setTargetFace] = useState<FaceSide>('left');
  const [targetLayer, setTargetLayer] = useState<ZLayer>('pcb-top');
  const [wireframe, setWireframe] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [insertedBadge, setInsertedBadge] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setGroup(initialFilter);
      if (initialFilter !== 'all') {
        const firstInGroup = STANDARD_PARTS_CATALOG.find((p) => p.group === initialFilter);
        if (firstInGroup) setSelectedId(firstInGroup.id);
      }
    }
  }, [open, initialFilter]);

  const filteredParts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return STANDARD_PARTS_CATALOG.filter((p) => {
      if (group !== 'all' && p.group !== group) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.shortName.toLowerCase().includes(q) ||
        p.standardRef.toLowerCase().includes(q) ||
        p.typicalModel.toLowerCase().includes(q)
      );
    });
  }, [group, query]);

  const selectedPart = useMemo(
    () =>
      STANDARD_PARTS_CATALOG.find((p) => p.id === selectedId) ||
      filteredParts[0] ||
      STANDARD_PARTS_CATALOG[0],
    [selectedId, filteredParts],
  );

  useEffect(() => {
    if (selectedPart.kind === 'interface' && selectedPart.defaultFace) {
      setTargetFace(selectedPart.defaultFace);
    } else if (selectedPart.kind === 'peripheral' && selectedPart.defaultZLayer) {
      setTargetLayer(selectedPart.defaultZLayer);
    }
  }, [selectedPart]);

  const datasheetSvg = useMemo(() => buildPartDatasheetSvg(selectedPart), [selectedPart]);

  const threeSnippet = useMemo(() => {
    if (selectedPart.kind === 'interface') {
      return `import { createStandardPartMaterials, createStandardInterface3D } from './utils/standardParts3D';
import { getStandardPartById, createInterfaceFromStandard } from './utils/standardPartsLibrary';

const std = getStandardPartById('${selectedPart.id}')!; // ${selectedPart.standardRef}
const ifaceSpec = createInterfaceFromStandard(std, { face: '${targetFace}', offsetXMm: 0, offsetYMm: 0 });
const meshGroup = createStandardInterface3D(ifaceSpec, createStandardPartMaterials('#3B82F6'));
scene.add(meshGroup);`;
    }
    return `import { createStandardPartMaterials, createStandardPeripheral3D } from './utils/standardParts3D';
import { getStandardPartById, createBlockFromStandard } from './utils/standardPartsLibrary';

const std = getStandardPartById('${selectedPart.id}')!; // ${selectedPart.standardRef}
const blockSpec = createBlockFromStandard(std, { zLayer: '${targetLayer}', xMm: 0, yMm: 0 });
const meshGroup = createStandardPeripheral3D(blockSpec, createStandardPartMaterials('#3B82F6'));
scene.add(meshGroup);`;
  }, [selectedPart, targetFace, targetLayer]);

  if (!open) return null;

  const handleInsert = () => {
    if (selectedPart.kind === 'interface') {
      const nextIf = createInterfaceFromStandard(selectedPart, { face: targetFace });
      onInsertInterface(nextIf);
      setInsertedBadge(`已添加「${selectedPart.shortName}」至${FACE_OPTIONS.find((f) => f.value === targetFace)?.label}`);
    } else {
      const nextBlk = createBlockFromStandard(selectedPart, { zLayer: targetLayer });
      onInsertBlock(nextBlk);
      setInsertedBadge(`已添加「${selectedPart.shortName}」至${LAYER_OPTIONS.find((l) => l.value === targetLayer)?.label}`);
    }
    window.setTimeout(() => setInsertedBadge(null), 2400);
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(threeSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in sandbox iframe
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="标准接口与外设 3D 封装规格库"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-[1140px] h-[86vh] flex flex-col rounded-xl bg-[#151921] border border-[#262E3D] shadow-2xl overflow-hidden text-slate-200">
        {/* Top Modal Header */}
        <div className="shrink-0 flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#262E3D] bg-[#11151C]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-md bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400 shrink-0">
              <Box className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-100 truncate">
                标准接口与外设 3D 封装规格库（{STANDARD_PARTS_CATALOG.length} 套行业标准件）
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                基于 IEC / USB-IF / HDMI / SD / JEITA / Espressif 机械图纸参数化封装 · 零外部 GLB 依赖 · 离线 HTML 同步可用
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭标准封装库"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-[#1C222D]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main 2-Pane Body */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Catalog List */}
          <div className="w-[310px] shrink-0 flex flex-col border-r border-[#262E3D] bg-[#11151C]">
            <div className="p-3 space-y-2 border-b border-[#262E3D]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="检索 HDMI / RJ45 / SMA / ESP32..."
                  aria-label="检索标准零件封装"
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-md bg-[#0B1018] border border-[#262E3D] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex flex-wrap gap-1" role="tablist" aria-label="零件封装分类">
                {GROUP_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={group === t.id}
                    onClick={() => setGroup(t.id)}
                    className={`px-2 py-1 rounded text-[11px] transition-colors ${
                      group === t.id
                        ? 'bg-blue-600 text-white font-medium'
                        : 'bg-[#19202C] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {filteredParts.map((part) => {
                const active = part.id === selectedPart.id;
                return (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => setSelectedId(part.id)}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                      active
                        ? 'bg-blue-600/15 border-blue-500/60 text-white'
                        : 'bg-[#151921] border-[#222A38] text-slate-300 hover:border-[#364154]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">{part.shortName}</span>
                      <span className="text-[10px] font-mono-tabular text-slate-400 shrink-0">
                        {part.bodyMm.width}×{part.bodyMm.height}×{part.bodyMm.depth}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                      {part.standardRef}
                    </div>
                  </button>
                );
              })}
              {filteredParts.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500">未找到匹配的标准化零件</div>
              )}
            </div>
          </div>

          {/* Right Engineering Inspector: 3D Preview + 2D Datasheet Drawing + Specs */}
          <div className="flex-1 min-w-0 overflow-y-auto p-4 space-y-3.5 bg-[#0E121A]">
            {/* Part Title & Insert Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#222A38]">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-semibold text-white">{selectedPart.name}</h3>
                  <span className="px-2 py-0.5 rounded bg-[#1C222D] border border-[#2E384B] font-mono-tabular text-[11px] text-blue-300">
                    {selectedPart.standardRef}
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  参考工业型号：{selectedPart.typicalModel}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {selectedPart.kind === 'interface' ? (
                  <select
                    aria-label="插入接口所在面"
                    value={targetFace}
                    onChange={(e) => setTargetFace(e.target.value as FaceSide)}
                    className="bg-[#151921] border border-[#262E3D] rounded-md px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    {FACE_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        安装面：{f.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    aria-label="插入外设所在叠层"
                    value={targetLayer}
                    onChange={(e) => setTargetLayer(e.target.value as ZLayer)}
                    className="bg-[#151921] border border-[#262E3D] rounded-md px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    {LAYER_OPTIONS.map((l) => (
                      <option key={l.value} value={l.value}>
                        叠层：{l.label}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={handleInsert}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{selectedPart.kind === 'interface' ? '添加到外壳接口' : '添加到内部模块'}</span>
                </button>
              </div>
            </div>

            {insertedBadge && (
              <div className="flex items-center gap-1.5 px-3 py-2 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{insertedBadge}（已同步至 3D 整机与手稿）</span>
              </div>
            )}

            {/* Split Visual Studio: Live Three.js Package Preview + 2D Mechanical Datasheet */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
              {/* Live Three.js 3D Preview */}
              <div className="rounded-lg border border-[#262E3D] bg-[#0B1018] overflow-hidden flex flex-col">
                <div className="flex items-center justify-between px-3 py-2 border-b border-[#1E2634] bg-[#121721] text-[11px]">
                  <span className="font-medium text-slate-200 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-400" />
                    <span>Three.js 标准 3D 封装实时检视</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setWireframe((w) => !w)}
                      className={`px-2 py-0.5 rounded border text-[10px] ${
                        wireframe
                          ? 'bg-blue-600/25 border-blue-500 text-blue-200'
                          : 'bg-[#1A212E] border-[#2A3346] text-slate-300 hover:text-white'
                      }`}
                    >
                      {wireframe ? '实心材质' : '网格线框'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetNonce((n) => n + 1)}
                      aria-label="重置零件 3D 视角"
                      className="p-1 rounded bg-[#1A212E] border border-[#2A3346] text-slate-300 hover:text-white"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="h-[235px] w-full">
                  <PartStudioViewport3D
                    part={selectedPart}
                    wireframe={wireframe}
                    resetNonce={resetNonce}
                  />
                </div>
              </div>

              {/* 2D Orthographic Mechanical Spec Drawing */}
              <div className="rounded-lg border border-[#262E3D] bg-[#0B1018] overflow-hidden flex flex-col">
                <div className="flex items-center justify-between px-3 py-2 border-b border-[#1E2634] bg-[#121721] text-[11px]">
                  <span className="font-medium text-slate-200 flex items-center gap-1.5">
                    <Ruler className="w-3.5 h-3.5 text-amber-400" />
                    <span>标准机械规格图纸（正视开孔 + 侧视进深）</span>
                  </span>
                  <span className="font-mono-tabular text-[10px] text-slate-400">单位: mm</span>
                </div>
                <div
                  className="h-[235px] w-full flex items-center justify-center p-1.5"
                  dangerouslySetInnerHTML={{ __html: datasheetSvg }}
                />
              </div>
            </div>

            {/* Key Mechanical Specs Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg bg-[#151921] border border-[#222A38]">
                <div className="text-[10px] text-slate-400">器件本体外形 (W×H×D)</div>
                <div className="font-mono-tabular font-semibold text-slate-100 mt-0.5">
                  {selectedPart.bodyMm.width} × {selectedPart.bodyMm.height} × {selectedPart.bodyMm.depth} mm
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#151921] border border-[#222A38]">
                <div className="text-[10px] text-slate-400">
                  {selectedPart.cutoutMm ? '推荐外壳开孔 (±公差)' : '最小相邻结构净空'}
                </div>
                <div className="font-mono-tabular font-semibold text-blue-300 mt-0.5">
                  {selectedPart.cutoutMm
                    ? `${selectedPart.cutoutMm.width} × ${selectedPart.cutoutMm.height} ±${selectedPart.cutoutMm.toleranceMm}mm`
                    : `>= ${selectedPart.minClearanceMm} mm`}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#151921] border border-[#222A38]">
                <div className="text-[10px] text-slate-400">安装方式</div>
                <div className="font-medium text-slate-200 mt-0.5 truncate" title={selectedPart.mountingStyle}>
                  {selectedPart.mountingStyle}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#151921] border border-[#222A38]">
                <div className="text-[10px] text-slate-400">参考重量 / 批量 BOM</div>
                <div className="font-mono-tabular font-semibold text-emerald-300 mt-0.5">
                  {selectedPart.weightG} g · ¥{selectedPart.typicalCostCny}
                </div>
              </div>
            </div>

            {/* Engineering Notes & Design Tips */}
            <div className="p-3 rounded-lg bg-[#151921] border border-[#222A38] space-y-1.5 text-xs">
              <div className="text-slate-200 leading-relaxed">{selectedPart.notes}</div>
              <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-400">
                {selectedPart.engineeringTips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>

            {/* Collapsible Standardized Three.js Code Snippet */}
            <div className="rounded-lg border border-[#222A38] bg-[#121721] overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2">
                <button
                  type="button"
                  onClick={() => setShowCode((s) => !s)}
                  className="flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
                >
                  <Code2 className="w-3.5 h-3.5 text-blue-400" />
                  <span>{showCode ? '收起 Three.js 封装调用代码' : '展开 Three.js 标准化封装调用代码'}</span>
                </button>
                {showCode && (
                  <button
                    type="button"
                    onClick={handleCopySnippet}
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#1C222D] border border-[#2C3548] text-[11px] text-slate-300 hover:text-white"
                  >
                    {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? '已复制' : '复制'}</span>
                  </button>
                )}
              </div>
              {showCode && (
                <pre className="p-3 pt-0 text-[11px] font-mono-tabular text-blue-200/90 overflow-x-auto leading-relaxed">
                  {threeSnippet}
                </pre>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
