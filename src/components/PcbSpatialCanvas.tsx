import { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Layers, Move, ShieldAlert } from 'lucide-react';
import type { ClearanceIssue, PhysicalBlock, ProductSpec, ZLayer } from '../types/spec';

interface PcbSpatialCanvasProps {
  spec: ProductSpec;
  issues: ClearanceIssue[];
  onMoveBlock: (blockId: string, xMm: number, yMm: number) => void;
  onMoveKeepout: (zoneId: string, xMm: number, yMm: number) => void;
  selectedBlockId: string | null;
  onSelectBlock: (blockId: string | null) => void;
  compact?: boolean;
}

const LAYER_LABELS: Record<ZLayer | 'all', string> = {
  all: '全部叠层',
  'top-cover': '上盖 / 屏幕',
  'pcb-top': 'PCB 正面',
  'pcb-bottom': 'PCB 背面',
  'bottom-cover': '底壳内嵌',
};

export function PcbSpatialCanvas({
  spec,
  issues,
  onMoveBlock,
  onMoveKeepout,
  selectedBlockId,
  onSelectBlock,
  compact = false,
}: PcbSpatialCanvasProps) {
  const [layerFilter, setLayerFilter] = useState<ZLayer | 'all'>('all');
  const [dragging, setDragging] = useState<{
    kind: 'block' | 'keepout';
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const { enclosure, pcb, blocks, interfaces } = spec;
  const viewW = 640;
  const viewH = 380;
  const scale = Math.min(
    (viewW - 110) / Math.max(enclosure.widthMm, 40),
    (viewH - 90) / Math.max(enclosure.heightMm, 30),
  );
  const cx = viewW / 2;
  const cy = viewH / 2;

  const toSvgX = (xMm: number) => cx + xMm * scale;
  const toSvgY = (yMm: number) => cy - yMm * scale;

  const collidingBlockIds = new Set<string>();
  const collidingZoneIds = new Set<string>();
  issues.forEach((is) => {
    is.blockIds.forEach((id) => collidingBlockIds.add(id));
    if (is.zoneId) collidingZoneIds.add(is.zoneId);
  });

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const pxToSvgX = viewW / rect.width;
    const pxToSvgY = viewH / rect.height;
    const dxMm = ((e.clientX - dragging.startClientX) * pxToSvgX) / scale;
    const dyMm = -((e.clientY - dragging.startClientY) * pxToSvgY) / scale;

    const snap = (v: number) => Math.round(v * 2) / 2; // 0.5mm grid snap
    const nx = snap(dragging.origX + dxMm);
    const ny = snap(dragging.origY + dyMm);

    if (dragging.kind === 'block') onMoveBlock(dragging.id, nx, ny);
    else onMoveKeepout(dragging.id, nx, ny);
  };

  const handlePointerUp = () => setDragging(null);

  const visibleBlocks = blocks.filter(
    (b) => layerFilter === 'all' || b.zLayer === layerFilter,
  );

  // Z-Axis Side Section Math
  const innerT = Math.max(1, enclosure.thicknessMm - enclosure.wallThicknessMm * 2);
  const zScale = 86 / Math.max(enclosure.thicknessMm, 10);
  const zMidY = 72;

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return (
    <div className="flex flex-col w-full h-full bg-[#0D1219] overflow-hidden" data-testid="pcb-spatial-canvas">
      {/* Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between border-b border-[#262E3D] bg-[#151921] text-xs ${
          compact ? 'gap-1.5 px-2.5 py-1.5' : 'gap-2 px-3 py-2'
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-100 whitespace-nowrap">
            {compact ? 'PCB 占位' : 'PCB 空间占位草图'}
          </span>
          {compact ? (
            errorCount > 0 ? (
              <span className="text-[11px] text-red-400 font-medium whitespace-nowrap">
                · {errorCount} 处冲突
              </span>
            ) : warningCount > 0 ? (
              <span className="text-[11px] text-amber-400 font-medium whitespace-nowrap">
                · {warningCount} 预警
              </span>
            ) : (
              <span className="text-[11px] text-emerald-400 whitespace-nowrap">· 净空合规</span>
            )
          ) : (
            <>
              <span className="text-slate-500">·</span>
              <span className="text-slate-400">仅结构占位与限高检查（非 EDA 走线）</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 bg-[#0E1116] p-0.5 rounded border border-[#262E3D] overflow-x-auto max-w-full">
          <Layers className="w-3.5 h-3.5 text-slate-400 mx-1 shrink-0" />
          {(Object.keys(LAYER_LABELS) as Array<ZLayer | 'all'>).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setLayerFilter(key)}
              className={`rounded text-[11px] whitespace-nowrap transition-colors ${
                compact ? 'px-1.5 py-0.5' : 'px-2 py-0.5'
              } ${
                layerFilter === key
                  ? 'bg-blue-600 text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {LAYER_LABELS[key]}
            </button>
          ))}
        </div>
      </div>

      {/* Main 2D Top-Down Interactive Canvas */}
      <div
        className={`relative flex-1 min-h-0 blueprint-grid flex items-center justify-center ${
          compact ? 'p-2' : 'p-3'
        }`}
      >
        {!compact && (
          <>
            <div className="absolute top-3 left-3 flex items-center gap-2 text-[11px] bg-[#151921]/95 border border-[#262E3D] rounded px-2.5 py-1 text-slate-300">
              <Move className="w-3.5 h-3.5 text-blue-400" />
              <span>拖拽任意模块或禁布区即可实时检测干涉（0.5mm 栅格吸附）</span>
            </div>

            <div className="absolute top-3 right-3 flex items-center gap-2 text-xs bg-[#151921]/95 border border-[#262E3D] rounded px-2.5 py-1">
              {errorCount > 0 ? (
                <span className="flex items-center gap-1.5 text-red-400 font-medium">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  检测到 {errorCount} 处干涉冲突
                </span>
              ) : warningCount > 0 ? (
                <span className="flex items-center gap-1.5 text-amber-400 font-medium">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {warningCount} 项空间余量预警
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  XY / Z 轴空间净空全部合规
                </span>
              )}
            </div>
          </>
        )}

        <svg
          ref={svgRef}
          viewBox={`0 0 ${viewW} ${viewH}`}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="w-full h-full max-h-full select-none touch-none"
          role="img"
          aria-label="PCB 空间占位俯视图"
        >
          <defs>
            <pattern id="antennaHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="8" stroke="#EF4444" strokeWidth="1.5" strokeOpacity="0.65" />
            </pattern>
            <pattern id="thermalHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="8" stroke="#F59E0B" strokeWidth="1.5" strokeOpacity="0.65" />
            </pattern>
          </defs>

          {/* Center crosshairs */}
          <line x1={cx} y1={16} x2={cx} y2={viewH - 16} stroke="#3B82F6" strokeOpacity="0.22" strokeDasharray="4 4" />
          <line x1={24} y1={cy} x2={viewW - 24} y2={cy} stroke="#3B82F6" strokeOpacity="0.22" strokeDasharray="4 4" />

          {/* Enclosure Outer Outline */}
          <rect
            x={toSvgX(-enclosure.widthMm / 2)}
            y={toSvgY(enclosure.heightMm / 2)}
            width={enclosure.widthMm * scale}
            height={enclosure.heightMm * scale}
            rx={enclosure.cornerRadiusMm * scale}
            fill="#151921"
            fillOpacity="0.55"
            stroke="#64748B"
            strokeWidth="1.5"
          />

          {/* Enclosure Inner Wall Clearance Boundary */}
          <rect
            x={toSvgX(-(enclosure.widthMm / 2 - enclosure.wallThicknessMm))}
            y={toSvgY(enclosure.heightMm / 2 - enclosure.wallThicknessMm)}
            width={(enclosure.widthMm - enclosure.wallThicknessMm * 2) * scale}
            height={(enclosure.heightMm - enclosure.wallThicknessMm * 2) * scale}
            rx={Math.max(2, (enclosure.cornerRadiusMm - enclosure.wallThicknessMm) * scale)}
            fill="none"
            stroke="#94A3B8"
            strokeWidth="1"
            strokeDasharray="4 3"
          />

          {/* PCB Board Outline */}
          <rect
            x={toSvgX(-pcb.widthMm / 2)}
            y={toSvgY(pcb.heightMm / 2)}
            width={pcb.widthMm * scale}
            height={pcb.heightMm * scale}
            rx={pcb.cornerRadiusMm * scale}
            fill={pcb.color}
            fillOpacity="0.62"
            stroke="#34D399"
            strokeWidth="1.6"
          />

          {/* Mounting Holes */}
          {pcb.mountingHoles.map((h) => (
            <g key={h.id}>
              <circle
                cx={toSvgX(h.xMm)}
                cy={toSvgY(h.yMm)}
                r={Math.max(3, (h.diameterMm / 2) * scale)}
                fill="#0D1219"
                stroke="#FACC15"
                strokeWidth="1.6"
              />
            </g>
          ))}

          {/* Keepout Zones (Draggable) */}
          {pcb.keepoutZones.map((kz) => {
            const x = toSvgX(kz.xMm - kz.widthMm / 2);
            const y = toSvgY(kz.yMm + kz.heightMm / 2);
            const w = kz.widthMm * scale;
            const h = kz.heightMm * scale;
            const violated = collidingZoneIds.has(kz.id);
            return (
              <g
                key={kz.id}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDragging({
                    kind: 'keepout',
                    id: kz.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: kz.xMm,
                    origY: kz.yMm,
                  });
                }}
              >
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  fill={kz.type === 'antenna' ? 'url(#antennaHatch)' : 'url(#thermalHatch)'}
                  stroke={violated ? '#FF3B3B' : kz.type === 'antenna' ? '#EF4444' : '#F59E0B'}
                  strokeWidth={violated ? 2.4 : 1.3}
                  strokeDasharray="3 2"
                />
                <text
                  x={x + w / 2}
                  y={y + h / 2 + 3}
                  textAnchor="middle"
                  fontSize="9"
                  fill={kz.type === 'antenna' ? '#FCA5A5' : '#FCD34D'}
                  fontWeight="600"
                >
                  {kz.type === 'antenna' ? '天线禁布' : '散热隔离'}
                </text>
              </g>
            );
          })}

          {/* Physical Blocks (Draggable) */}
          {visibleBlocks.map((blk: PhysicalBlock) => {
            const x = toSvgX(blk.xMm - blk.widthMm / 2);
            const y = toSvgY(blk.yMm + blk.heightMm / 2);
            const w = blk.widthMm * scale;
            const h = blk.heightMm * scale;
            const isColliding = collidingBlockIds.has(blk.id);
            const isSelected = selectedBlockId === blk.id;
            const isTranslucent = blk.zLayer === 'top-cover' || blk.zLayer === 'bottom-cover';

            // Offset text anchors by Z-layer so stacked blocks never collide visually
            let labelX = x + w / 2;
            let labelY = y + h / 2 - 2;
            let anchor: 'start' | 'middle' | 'end' = 'middle';
            if (blk.zLayer === 'top-cover') {
              labelX = x + 8;
              labelY = y + 14;
              anchor = 'start';
            } else if (blk.zLayer === 'bottom-cover') {
              labelX = x + w / 2;
              labelY = y + 14;
              anchor = 'middle';
            } else if (blk.zLayer === 'pcb-bottom') {
              labelX = x + w / 2;
              labelY = y + h - 18;
              anchor = 'middle';
            }

            return (
              <g
                key={blk.id}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectBlock(blk.id);
                  setDragging({
                    kind: 'block',
                    id: blk.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: blk.xMm,
                    origY: blk.yMm,
                  });
                }}
              >
                {blk.category === 'magnet' ? (
                  <circle
                    cx={x + w / 2}
                    cy={y + h / 2}
                    r={Math.min(w, h) / 2}
                    fill="none"
                    stroke={isColliding ? '#FF4D4D' : isSelected ? '#60A5FA' : '#94A3B8'}
                    strokeWidth={isColliding || isSelected ? 3.5 : 2.8}
                    strokeDasharray="6 3"
                  />
                ) : (
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    rx={3}
                    fill={isColliding ? '#EF4444' : blk.color}
                    fillOpacity={isColliding ? (isTranslucent ? 0.14 : 0.45) : isTranslucent ? 0.16 : 0.72}
                    stroke={isColliding ? '#FF4D4D' : isSelected ? '#60A5FA' : '#CBD5E1'}
                    strokeWidth={isColliding || isSelected ? 2.1 : 1.1}
                    strokeDasharray={blk.zLayer === 'pcb-bottom' ? '4 2' : undefined}
                  />
                )}
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor={anchor}
                  fontSize="9.5"
                  fill="#F8FAFC"
                  fontWeight="600"
                  pointerEvents="none"
                >
                  {blk.name.slice(0, 12)}
                </text>
                <text
                  x={labelX}
                  y={labelY + 11}
                  textAnchor={anchor}
                  fontSize="8.5"
                  fill="#CBD5E1"
                  fontFamily="JetBrains Mono, monospace"
                  pointerEvents="none"
                >
                  {blk.widthMm}×{blk.heightMm}·Z{blk.thicknessMm}
                </text>
              </g>
            );
          })}

          {/* Edge Interfaces with Facing Indicators */}
          {interfaces.map((iface) => {
            let ix = 0;
            let iy = 0;
            let iw = 10;
            let ih = 6;
            if (iface.face === 'right') {
              ix = toSvgX(enclosure.widthMm / 2) - 4;
              iy = toSvgY(iface.offsetXMm) - (iface.widthMm * scale) / 2;
              iw = 9;
              ih = Math.max(10, iface.widthMm * scale);
            } else if (iface.face === 'left') {
              ix = toSvgX(-enclosure.widthMm / 2) - 5;
              iy = toSvgY(iface.offsetXMm) - (iface.widthMm * scale) / 2;
              iw = 9;
              ih = Math.max(10, iface.widthMm * scale);
            } else if (iface.face === 'top') {
              ix = toSvgX(iface.offsetXMm) - (iface.widthMm * scale) / 2;
              iy = toSvgY(enclosure.heightMm / 2) - 5;
              iw = Math.max(10, iface.widthMm * scale);
              ih = 9;
            } else if (iface.face === 'bottom') {
              ix = toSvgX(iface.offsetXMm) - (iface.widthMm * scale) / 2;
              iy = toSvgY(-enclosure.heightMm / 2) - 4;
              iw = Math.max(10, iface.widthMm * scale);
              ih = 9;
            } else {
              return null;
            }

            return (
              <g key={iface.id}>
                <rect
                  x={ix}
                  y={iy}
                  width={iw}
                  height={ih}
                  rx={2}
                  fill={iface.type === 'button' || iface.type === 'dial' ? enclosure.accentColor : '#38BDF8'}
                  stroke="#0F172A"
                  strokeWidth="1"
                />
                <title>{`${iface.name} (${iface.face})`}</title>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Z-Axis Side Section Stackup Bar */}
      <div
        className={`${
          compact ? 'h-[116px] px-3 py-1.5' : 'h-[158px] px-4 py-2.5'
        } border-t border-[#262E3D] bg-[#12161E] flex flex-col`}
      >
        <div className="flex items-center justify-between text-xs mb-1 gap-2">
          <span className="font-medium text-slate-200 truncate">
            {compact ? 'Z 轴限高剖面图' : 'Z 轴限高剖面图（侧视叠层检查）'}
          </span>
          <span className="font-mono-tabular text-slate-400 whitespace-nowrap">
            {compact ? `内腔 ${innerT.toFixed(1)}mm / 外厚 ${enclosure.thicknessMm}mm` : (
              <>
                外厚 {enclosure.thicknessMm}mm · 壳壁 2×{enclosure.wallThicknessMm}mm · 可用内腔{' '}
                <strong className="text-slate-100">{innerT.toFixed(1)}mm</strong>
              </>
            )}
          </span>
        </div>

        <svg viewBox="0 0 640 120" className="w-full flex-1" role="img" aria-label="Z 轴限高剖面图">
          {/* Outer Enclosure Top & Bottom Walls */}
          <rect
            x={toSvgX(-enclosure.widthMm / 2)}
            y={zMidY - (enclosure.thicknessMm / 2) * zScale}
            width={enclosure.widthMm * scale}
            height={enclosure.thicknessMm * zScale}
            rx={4}
            fill="#1C222D"
            stroke="#64748B"
            strokeWidth="1.4"
          />
          {/* Inner Cavity Clear Zone */}
          <rect
            x={toSvgX(-(enclosure.widthMm / 2 - enclosure.wallThicknessMm))}
            y={zMidY - (innerT / 2) * zScale}
            width={(enclosure.widthMm - enclosure.wallThicknessMm * 2) * scale}
            height={innerT * zScale}
            fill="#0B0F15"
            stroke="#3B82F6"
            strokeWidth="1"
            strokeDasharray="3 2"
          />

          {/* PCB Cross-section */}
          <rect
            x={toSvgX(-pcb.widthMm / 2)}
            y={zMidY - (pcb.thicknessMm / 2) * zScale}
            width={pcb.widthMm * scale}
            height={Math.max(3, pcb.thicknessMm * zScale)}
            fill="#10B981"
          />

          {/* Blocks Projected onto X-Z Section */}
          {blocks.map((b) => {
            const bx = toSvgX(b.xMm - b.widthMm / 2);
            const bw = b.widthMm * scale;
            const bt = Math.max(3, b.thicknessMm * zScale);
            const pcbHalf = (pcb.thicknessMm / 2) * zScale;
            let by = zMidY;
            if (b.zLayer === 'top-cover') {
              by = zMidY - (innerT / 2) * zScale + 1;
            } else if (b.zLayer === 'pcb-top') {
              by = zMidY - pcbHalf - bt;
            } else if (b.zLayer === 'pcb-bottom') {
              by = zMidY + pcbHalf;
            } else {
              by = zMidY + (innerT / 2) * zScale - bt - 1;
            }
            const isBad = collidingBlockIds.has(b.id);
            return (
              <rect
                key={`z-${b.id}`}
                x={bx}
                y={by}
                width={bw}
                height={bt}
                rx={1.5}
                fill={isBad ? '#EF4444' : b.color}
                fillOpacity="0.78"
                stroke={isBad ? '#FCA5A5' : '#E2E8F0'}
                strokeWidth={isBad ? 1.5 : 0.8}
              >
                <title>{`${b.name} (${b.zLayer}, 厚度 ${b.thicknessMm}mm)`}</title>
              </rect>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
