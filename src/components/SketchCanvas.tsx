import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import rough from 'roughjs';
import type { RoughSVG } from 'roughjs/bin/svg';
import { Download, Image as ImageIcon, LayoutGrid, Pencil, Sparkles, Wand2 } from 'lucide-react';
import type { AiChannelConfig, HardwareInterface, ProductSpec } from '../types/spec';
import {
  FACE_META,
  computeInterfaceAnchors,
  groupInterfacesByFace,
  layoutNonOverlappingLabels,
  projectIso,
} from '../utils/sketchProjection';
import { generateEngineBConceptRender } from '../services/aiService';
import { resolveInterfaceRenderKind } from '../utils/standardPartsLibrary';

export interface SketchCanvasHandle {
  getSvgMarkup: () => string;
  capturePng: () => Promise<string>;
}

interface SketchCanvasProps {
  spec: ProductSpec;
  aiConfig: AiChannelConfig;
  capture3DBase64: () => string;
  compact?: boolean;
}

type SketchEngineTab = 'engine-a' | 'engine-b';
type EngineAProjection = 'iso' | 'ortho' | 'faces';

const STYLE_PRESETS = [
  '工业设计马克笔手绘渲染风、磨砂暖白机身、桌面自然侧光',
  '暗黑工作室微距产品渲染、细腻阳极氧化金属质感、轮廓边缘光',
  '日本极简无印风工业手稿、浅灰水彩阴影与精准铅笔注释',
];

const SVG_NS = 'http://www.w3.org/2000/svg';

function appendSvgEl(
  parent: SVGElement,
  tag: string,
  attrs: Record<string, string | number>,
  textContent?: string,
): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  if (textContent !== undefined) el.textContent = textContent;
  parent.appendChild(el);
  return el;
}

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(1, maxChars - 1))}…`;
}

/**
 * Draw an unmistakable, scaled technical 2D glyph for each hardware interface type.
 */
function drawDetailedPort2D(
  svg: SVGSVGElement,
  rc: RoughSVG,
  cx: number,
  cy: number,
  wPx: number,
  hPx: number,
  iface: HardwareInterface,
  accentColor: string,
) {
  const w = Math.max(8, wPx);
  const h = Math.max(5.5, hPx);
  const x = cx - w / 2;
  const y = cy - h / 2;

  const renderKind = resolveInterfaceRenderKind(iface);
  switch (renderKind) {
    case 'usb-c': {
      const rx = Math.min(w, h) / 2;
      // Outer brushed metallic bezel ring
      appendSvgEl(svg, 'rect', {
        x: x - 1.5,
        y: y - 1.5,
        width: w + 3,
        height: h + 3,
        rx: rx + 1.5,
        ry: rx + 1.5,
        fill: '#CBD5E1',
        stroke: '#0F172A',
        'stroke-width': 1.2,
      });
      // Deep inner cavity
      appendSvgEl(svg, 'rect', {
        x,
        y,
        width: w,
        height: h,
        rx,
        ry: rx,
        fill: '#0F172A',
      });
      // Center contact tongue
      const isVerticalShape = h > w * 1.25;
      if (isVerticalShape) {
        appendSvgEl(svg, 'rect', {
          x: cx - Math.max(1.2, w * 0.14),
          y: y + h * 0.22,
          width: Math.max(2.4, w * 0.28),
          height: h * 0.56,
          rx: 0.8,
          fill: '#F59E0B',
        });
      } else {
        appendSvgEl(svg, 'rect', {
          x: x + w * 0.2,
          y: cy - Math.max(1.1, h * 0.14),
          width: w * 0.6,
          height: Math.max(2.2, h * 0.28),
          rx: 0.8,
          fill: '#F59E0B',
        });
      }
      break;
    }

    case 'usb-a': {
      appendSvgEl(svg, 'rect', {
        x: x - 1.5,
        y: y - 1.5,
        width: w + 3,
        height: h + 3,
        rx: 1.2,
        fill: '#CBD5E1',
        stroke: '#0F172A',
        'stroke-width': 1.2,
      });
      appendSvgEl(svg, 'rect', { x, y, width: w, height: h, fill: '#0F172A' });
      const vert = h > w * 1.25;
      appendSvgEl(svg, 'rect', {
        x: vert ? x + w * 0.14 : x + w * 0.1,
        y: vert ? y + h * 0.1 : y + h * 0.14,
        width: vert ? w * 0.34 : w * 0.8,
        height: vert ? h * 0.8 : h * 0.34,
        fill: '#2563EB',
      });
      break;
    }

    case 'hdmi':
    case 'micro-hdmi': {
      const vert = h > w * 1.25;
      const cut = Math.min(w, h) * 0.28;
      const pts = vert
        ? `${x},${y} ${x + w - cut},${y} ${x + w},${y + cut} ${x + w},${y + h - cut} ${x + w - cut},${y + h} ${x},${y + h}`
        : `${x},${y} ${x + w},${y} ${x + w},${y + h - cut} ${x + w - cut},${y + h} ${x + cut},${y + h} ${x},${y + h - cut}`;
      appendSvgEl(svg, 'polygon', {
        points: pts,
        fill: '#0F172A',
        stroke: '#CBD5E1',
        'stroke-width': 1.6,
      });
      appendSvgEl(svg, 'rect', {
        x: vert ? cx - 1.2 : x + w * 0.18,
        y: vert ? y + h * 0.18 : cy - 1.2,
        width: vert ? 2.4 : w * 0.64,
        height: vert ? h * 0.64 : 2.4,
        fill: '#F59E0B',
      });
      break;
    }

    case 'rj45': {
      appendSvgEl(svg, 'rect', {
        x: x - 1.2,
        y: y - 1.2,
        width: w + 2.4,
        height: h + 2.4,
        rx: 1.2,
        fill: '#CBD5E1',
        stroke: '#0F172A',
        'stroke-width': 1.2,
      });
      appendSvgEl(svg, 'rect', { x, y, width: w, height: h, fill: '#0F172A' });
      const lw = Math.max(2.5, w * 0.2);
      const lh = Math.max(2, h * 0.16);
      appendSvgEl(svg, 'rect', { x: x + 1.5, y: y + 1.5, width: lw, height: lh, fill: '#10B981' });
      appendSvgEl(svg, 'rect', { x: x + w - lw - 1.5, y: y + 1.5, width: lw, height: lh, fill: '#F59E0B' });
      appendSvgEl(svg, 'rect', { x: x + w * 0.2, y: y + h - 2.6, width: w * 0.6, height: 1.8, fill: '#F5C242' });
      break;
    }

    case 'audio-35': {
      const r = Math.max(4.5, Math.min(w, h) / 2);
      appendSvgEl(svg, 'circle', {
        cx,
        cy,
        r: r + 1.4,
        fill: '#CBD5E1',
        stroke: '#0F172A',
        'stroke-width': 1.1,
      });
      appendSvgEl(svg, 'circle', {
        cx,
        cy,
        r: r * 0.68,
        fill: '#0F172A',
        stroke: '#F5C242',
        'stroke-width': 0.9,
      });
      break;
    }

    case 'dc-jack': {
      const r = Math.max(4.5, Math.min(w, h) / 2);
      appendSvgEl(svg, 'rect', {
        x,
        y,
        width: w,
        height: h,
        rx: 1.5,
        fill: '#1E293B',
        stroke: '#0F172A',
        'stroke-width': 1.1,
      });
      appendSvgEl(svg, 'circle', {
        cx,
        cy,
        r: r * 0.72,
        fill: '#0F172A',
        stroke: '#CBD5E1',
        'stroke-width': 1,
      });
      appendSvgEl(svg, 'circle', {
        cx,
        cy,
        r: Math.max(1.4, r * 0.24),
        fill: '#CBD5E1',
      });
      break;
    }

    case 'sma': {
      const r = Math.max(5, Math.min(w, h) / 2);
      const hex = Array.from({ length: 6 })
        .map((_, k) => {
          const a = (k * Math.PI) / 3 + Math.PI / 6;
          return `${(cx + Math.cos(a) * (r + 1.5)).toFixed(1)},${(cy + Math.sin(a) * (r + 1.5)).toFixed(1)}`;
        })
        .join(' ');
      appendSvgEl(svg, 'polygon', {
        points: hex,
        fill: '#F5C242',
        stroke: '#78350F',
        'stroke-width': 1.1,
      });
      appendSvgEl(svg, 'circle', {
        cx,
        cy,
        r: r * 0.6,
        fill: '#F8FAFC',
        stroke: '#78350F',
        'stroke-width': 0.8,
      });
      appendSvgEl(svg, 'circle', {
        cx,
        cy,
        r: Math.max(1.3, r * 0.22),
        fill: '#0F172A',
      });
      break;
    }

    case 'tf-slot': {
      appendSvgEl(svg, 'rect', {
        x: x - 1,
        y: y - 1,
        width: w + 2,
        height: h + 2,
        rx: 1.5,
        fill: '#E2E8F0',
        stroke: '#0F172A',
        'stroke-width': 1.1,
      });
      const slitH = Math.max(2.4, h * 0.42);
      appendSvgEl(svg, 'rect', {
        x: x + 1,
        y: cy - slitH / 2,
        width: Math.max(4, w - 2),
        height: slitH,
        rx: 0.6,
        fill: '#0F172A',
      });
      // Micro card eject notch
      appendSvgEl(svg, 'rect', {
        x: cx - Math.min(3, w * 0.15),
        y: cy + slitH / 2,
        width: Math.min(6, w * 0.3),
        height: 1.8,
        fill: '#475569',
      });
      break;
    }

    case 'toggle-switch': {
      const rx = Math.min(w, h) / 2;
      appendSvgEl(svg, 'rect', {
        x,
        y,
        width: w,
        height: h,
        rx,
        ry: rx,
        fill: '#1E293B',
        stroke: '#0F172A',
        'stroke-width': 1.2,
      });
      const verticalTrack = h > w * 1.2;
      if (verticalTrack) {
        const nubH = h * 0.48;
        appendSvgEl(svg, 'rect', {
          x: x + 1.2,
          y: y + 1.2,
          width: Math.max(3, w - 2.4),
          height: Math.max(4, nubH),
          rx: 2,
          fill: accentColor,
          stroke: '#0F172A',
          'stroke-width': 1,
        });
      } else {
        const nubW = w * 0.48;
        appendSvgEl(svg, 'rect', {
          x: x + 1.2,
          y: y + 1.2,
          width: Math.max(4, nubW),
          height: Math.max(3, h - 2.4),
          rx: 2,
          fill: accentColor,
          stroke: '#0F172A',
          'stroke-width': 1,
        });
      }
      break;
    }

    case 'button': {
      appendSvgEl(svg, 'rect', {
        x: x - 1.5,
        y: y - 1.5,
        width: w + 3,
        height: h + 3,
        rx: Math.min(4, Math.min(w, h) * 0.38),
        fill: '#334155',
        stroke: '#0F172A',
        'stroke-width': 1,
      });
      appendSvgEl(svg, 'rect', {
        x,
        y,
        width: w,
        height: h,
        rx: Math.min(3, Math.min(w, h) * 0.34),
        fill: accentColor,
        stroke: '#0F172A',
        'stroke-width': 1.1,
      });
      break;
    }

    case 'dial': {
      const isRound = Math.abs(w - h) < Math.max(w, h) * 0.35;
      if (isRound) {
        const r = Math.max(5.5, Math.min(w, h) / 2);
        appendSvgEl(svg, 'circle', {
          cx,
          cy,
          r: r + 1.6,
          fill: '#94A3B8',
          stroke: '#0F172A',
          'stroke-width': 1.1,
        });
        appendSvgEl(svg, 'circle', {
          cx,
          cy,
          r,
          fill: accentColor,
          stroke: '#0F172A',
          'stroke-width': 1.2,
        });
        appendSvgEl(svg, 'circle', {
          cx: cx + r * 0.45,
          cy: cy - r * 0.45,
          r: Math.max(1.3, r * 0.16),
          fill: '#FFFFFF',
        });
      } else {
        appendSvgEl(svg, 'rect', {
          x,
          y,
          width: w,
          height: h,
          rx: 2.5,
          fill: accentColor,
          stroke: '#0F172A',
          'stroke-width': 1.2,
        });
        // Knurling ticks
        const vertical = h > w;
        const steps = 4;
        for (let i = 1; i < steps; i++) {
          if (vertical) {
            const ty = y + (h * i) / steps;
            appendSvgEl(svg, 'line', {
              x1: x + 1,
              y1: ty,
              x2: x + w - 1,
              y2: ty,
              stroke: '#0F172A',
              'stroke-width': 0.9,
            });
          } else {
            const tx = x + (w * i) / steps;
            appendSvgEl(svg, 'line', {
              x1: tx,
              y1: y + 1,
              x2: tx,
              y2: y + h - 1,
              stroke: '#0F172A',
              'stroke-width': 0.9,
            });
          }
        }
      }
      break;
    }

    case 'pogo-pin': {
      const rx = Math.min(w, h) / 2;
      appendSvgEl(svg, 'rect', {
        x,
        y,
        width: w,
        height: h,
        rx,
        ry: rx,
        fill: '#1E293B',
        stroke: '#0F172A',
        'stroke-width': 1.1,
      });
      const pinCount = 4;
      const vertical = h > w * 1.2;
      const pinR = Math.max(1.4, Math.min(w, h) * 0.24);
      for (let i = 0; i < pinCount; i++) {
        const frac = (i + 0.5) / pinCount;
        const px = vertical ? cx : x + w * frac;
        const py = vertical ? y + h * frac : cy;
        appendSvgEl(svg, 'circle', {
          cx: px,
          cy: py,
          r: pinR,
          fill: '#F5C242',
          stroke: '#78350F',
          'stroke-width': 0.7,
        });
      }
      break;
    }

    case 'sensor-window': {
      appendSvgEl(svg, 'rect', {
        x,
        y,
        width: w,
        height: h,
        rx: 2,
        fill: '#0F172A',
        stroke: '#334155',
        'stroke-width': 1.1,
      });
      const vertical = h > w * 1.15;
      const bars = 4;
      for (let i = 1; i <= bars; i++) {
        const frac = i / (bars + 1);
        if (vertical) {
          appendSvgEl(svg, 'line', {
            x1: x + 1.2,
            y1: y + h * frac,
            x2: x + w - 1.2,
            y2: y + h * frac,
            stroke: '#94A3B8',
            'stroke-width': 1.1,
          });
        } else {
          appendSvgEl(svg, 'line', {
            x1: x + w * frac,
            y1: y + 1.2,
            x2: x + w * frac,
            y2: y + h - 1.2,
            stroke: '#94A3B8',
            'stroke-width': 1.1,
          });
        }
      }
      break;
    }

    case 'reset-pin':
    case 'mic-hole': {
      const r = Math.max(3.2, Math.min(w, h) / 2);
      appendSvgEl(svg, 'circle', {
        cx,
        cy,
        r: r + 1.5,
        fill: '#CBD5E1',
        stroke: '#475569',
        'stroke-width': 0.9,
      });
      appendSvgEl(svg, 'circle', {
        cx,
        cy,
        r,
        fill: '#0F172A',
      });
      break;
    }

    case 'lanyard': {
      const rx = Math.min(w, h) / 2;
      appendSvgEl(svg, 'rect', {
        x,
        y,
        width: w,
        height: h,
        rx,
        ry: rx,
        fill: '#0F172A',
        stroke: '#334155',
        'stroke-width': 1.1,
      });
      // Stainless steel cross-pin bar
      const vertical = h > w * 1.1;
      appendSvgEl(svg, 'line', {
        x1: vertical ? x + 1 : cx,
        y1: vertical ? cy : y + 1,
        x2: vertical ? x + w - 1 : cx,
        y2: vertical ? cy : y + h - 1,
        stroke: '#E2E8F0',
        'stroke-width': 2.2,
        'stroke-linecap': 'round',
      });
      break;
    }

    default: {
      svg.appendChild(
        rc.rectangle(x, y, w, h, {
          fill: '#1E293B',
          fillStyle: 'solid',
          stroke: '#0F172A',
          roughness: 0.6,
        }),
      );
    }
  }
}

function drawBadgeCircle(svg: SVGSVGElement, cx: number, cy: number, num: number, highlight = false) {
  appendSvgEl(svg, 'circle', {
    cx,
    cy,
    r: 7.5,
    fill: highlight ? '#2563EB' : '#0F172A',
    stroke: '#FFFFFF',
    'stroke-width': 1.2,
  });
  appendSvgEl(
    svg,
    'text',
    {
      x: cx,
      y: cy + 3.4,
      'font-size': 9,
      'font-weight': '700',
      'text-anchor': 'middle',
      fill: '#FFFFFF',
      'font-family': 'JetBrains Mono, ui-monospace, monospace',
    },
    String(num),
  );
}

export const SketchCanvas = forwardRef<SketchCanvasHandle, SketchCanvasProps>(function SketchCanvas(
  { spec, aiConfig, capture3DBase64, compact = false },
  ref,
) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [engineTab, setEngineTab] = useState<SketchEngineTab>('engine-a');
  const [projection, setProjection] = useState<EngineAProjection>('iso');
  const [stylePrompt, setStylePrompt] = useState(STYLE_PRESETS[0]);
  const [refSource, setRefSource] = useState<'sketch' | '3d'>('sketch');
  const [renderingB, setRenderingB] = useState(false);
  const [renderResult, setRenderResult] = useState<{
    imageDataUrl: string;
    caption: string;
  } | null>(null);

  const faceGroups = groupInterfacesByFace(spec);
  const faceRows = Math.ceil(faceGroups.length / 2);

  // Compute viewBox dynamically so split-face view always has ample height with zero crowding
  const vbW = compact ? 580 : 780;
  const vbH =
    projection === 'faces'
      ? Math.max(compact ? 580 : 520, 64 + faceRows * (compact ? 215 : 215) + 64)
      : compact
        ? 580
        : 520;

  const svgToPngDataUrl = async (): Promise<string> => {
    const svg = svgRef.current;
    if (!svg) return '';
    const serializer = new XMLSerializer();
    const str = serializer.serializeToString(svg);
    const blob = new Blob([str], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    return new Promise<string>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = 960;
        c.height = Math.round((960 * vbH) / vbW);
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#F6F7F4';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/png'));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve('');
      };
      img.src = url;
    });
  };

  useImperativeHandle(ref, () => ({
    getSvgMarkup: () => {
      if (!svgRef.current) return '';
      return new XMLSerializer().serializeToString(svgRef.current);
    },
    capturePng: svgToPngDataUrl,
  }));

  // Draw Engine A Rough.js SVG whenever ProductSpec or projection changes
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    const rc = rough.svg(svg);
    const addText = (
      x: number,
      y: number,
      text: string,
      opts: { size?: number; color?: string; anchor?: string; weight?: string; mono?: boolean } = {},
    ) => {
      appendSvgEl(
        svg,
        'text',
        {
          x,
          y,
          'font-size': opts.size ?? 12,
          fill: opts.color ?? '#1E293B',
          'text-anchor': opts.anchor ?? 'start',
          'font-weight': opts.weight ?? '500',
          'font-family': opts.mono
            ? 'JetBrains Mono, ui-monospace, monospace'
            : 'DM Sans, PingFang SC, sans-serif',
        },
        text,
      );
    };

    const { enclosure, blocks } = spec;
    const W = enclosure.widthMm;
    const H = enclosure.heightMm;
    const T = enclosure.thicknessMm;
    const display = blocks.find((b) => b.category === 'display');

    // Technical sheet border frame
    svg.appendChild(
      rc.rectangle(12, 12, vbW - 24, vbH - 24, {
        stroke: '#94A3B8',
        strokeWidth: 1,
        roughness: 0.4,
        bowing: 0.45,
      }),
    );

    // Engineering Title Block (Bottom Right) dimensions reserved upfront so callouts never collide
    const tbW = compact ? 248 : 276;
    const tbH = 44;
    const tbX = vbW - tbW - 22;
    const tbY = vbH - tbH - 20;

    if (projection === 'faces') {
      // =========================================================================
      // PROJECTION 3: PER-FACE ORTHOGRAPHIC INTERFACE DETAIL SHEET (接口分面详图)
      // =========================================================================
      const groups = groupInterfacesByFace(spec);
      addText(26, 36, `接口分面详图 · PER-FACE I/O CALLOUT SHEET (${spec.interfaces.length} 个接口 / ${groups.length} 个分面)`, {
        size: compact ? 11.5 : 12.5,
        weight: '700',
        color: '#0F172A',
        mono: true,
      });

      const cols = groups.length === 1 ? 1 : 2;
      const padX = 24;
      const gapX = 14;
      const gapY = 14;
      const startY = 48;
      const cardW = (vbW - padX * 2 - gapX * (cols - 1)) / cols;
      const cardH = 200;

      groups.forEach((grp, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cx0 = padX + col * (cardW + gapX);
        const cy0 = startY + row * (cardH + gapY);

        // Card container
        appendSvgEl(svg, 'rect', {
          x: cx0,
          y: cy0,
          width: cardW,
          height: cardH,
          rx: 6,
          fill: '#FFFFFF',
          'fill-opacity': 0.72,
          stroke: '#CBD5E1',
          'stroke-width': 1,
        });

        // Card header band
        appendSvgEl(svg, 'rect', {
          x: cx0,
          y: cy0,
          width: cardW,
          height: 24,
          rx: 6,
          fill: '#F1F5F9',
        });
        appendSvgEl(svg, 'line', {
          x1: cx0,
          y1: cy0 + 24,
          x2: cx0 + cardW,
          y2: cy0 + 24,
          stroke: '#CBD5E1',
          'stroke-width': 0.9,
        });
        addText(cx0 + 10, cy0 + 16, `${grp.labelZh} ${grp.labelEn}`, {
          size: 10.5,
          weight: '700',
          color: '#0F172A',
        });
        addText(
          cx0 + cardW - 10,
          cy0 + 16,
          `${grp.faceWMm.toFixed(1)}×${grp.faceHMm.toFixed(1)}mm · ${grp.ports.length}口`,
          {
            size: 9.5,
            anchor: 'end',
            color: '#475569',
            mono: true,
          },
        );

        const bodyTop = cy0 + 28;
        const bodyBottom = cy0 + cardH - 8;
        const bodyH = bodyBottom - bodyTop;
        const centerX = cx0 + cardW / 2;
        const centerY = bodyTop + bodyH / 2;

        if (grp.axisLayout === 'horizontal-strip') {
          // Horizontal perimeter edge (TOP / BOTTOM): face centered horizontally, labels strictly ABOVE & BELOW
          const maxDrawW = cardW - 44;
          const maxDrawH = 44;
          const scale = Math.min(maxDrawW / Math.max(10, grp.faceWMm), maxDrawH / Math.max(6, grp.faceHMm));
          const drawW = Math.max(80, grp.faceWMm * scale);
          const drawH = Math.max(18, grp.faceHMm * scale);
          const fx = centerX - drawW / 2;
          const fy = centerY - drawH / 2;
          const cornerRx = Math.min(drawH * 0.32, enclosure.bevelMm * scale * 1.4, 8);

          // Outer face contour
          appendSvgEl(svg, 'rect', {
            x: fx,
            y: fy,
            width: drawW,
            height: drawH,
            rx: cornerRx,
            ry: cornerRx,
            fill: enclosure.primaryColor,
            stroke: '#0F172A',
            'stroke-width': 1.6,
          });

          // Split-shell centerline groove
          if (enclosure.style === 'split-shell') {
            appendSvgEl(svg, 'line', {
              x1: fx + 3,
              y1: centerY,
              x2: fx + drawW - 3,
              y2: centerY,
              stroke: '#64748B',
              'stroke-width': 0.85,
              'stroke-dasharray': '4 3',
            });
          }

          // Split ports by horizontal order alternating top/bottom lanes so zero label overlap!
          const sortedPorts = [...grp.ports].sort((a, b) => a.uMm - b.uMm);
          const topLane: typeof sortedPorts = [];
          const bottomLane: typeof sortedPorts = [];
          sortedPorts.forEach((pt, i) => {
            if (i % 2 === 0) topLane.push(pt);
            else bottomLane.push(pt);
          });

          const portCenterMap = new Map<string, { px: number; py: number; pw: number; ph: number }>();
          sortedPorts.forEach((pt) => {
            const px = centerX + pt.uMm * scale;
            const py = centerY - pt.vMm * scale;
            const pw = pt.drawWMm * scale;
            const ph = pt.drawHMm * scale;
            portCenterMap.set(pt.iface.id, { px, py, pw, ph });
            drawDetailedPort2D(svg, rc, px, py, pw, ph, pt.iface, enclosure.accentColor);
          });

          const drawStripLane = (lane: typeof sortedPorts, isTop: boolean) => {
            if (lane.length === 0) return;
            const minX = cx0 + 46;
            const maxX = cx0 + cardW - 46;
            const minGap = lane.length >= 3 ? Math.min(82, (maxX - minX) / Math.max(1, lane.length - 1)) : 96;
            const slots = layoutNonOverlappingLabels(
              lane.map((pt) => ({
                id: pt.iface.id,
                idealPos: portCenterMap.get(pt.iface.id)!.px,
              })),
              minX,
              maxX,
              minGap,
            );
            const slotById = new Map(slots.map((s) => [s.id, s.pos]));
            const labelBaseY = isTop ? bodyTop + 17 : bodyBottom - 16;
            const elbowY = isTop ? fy - 14 : fy + drawH + 14;

            lane.forEach((pt) => {
              const geom = portCenterMap.get(pt.iface.id)!;
              const lx = slotById.get(pt.iface.id)!;
              const anchorY = isTop ? fy : fy + drawH;

              // Crisp orthogonal elbow leader strictly outside the silhouette
              appendSvgEl(svg, 'polyline', {
                points: `${geom.px},${anchorY} ${geom.px},${elbowY} ${lx},${elbowY} ${lx},${
                  isTop ? labelBaseY + 14 : labelBaseY - 14
                }`,
                fill: 'none',
                stroke: '#2563EB',
                'stroke-width': 0.95,
              });
              appendSvgEl(svg, 'circle', {
                cx: geom.px,
                cy: anchorY,
                r: 2.2,
                fill: '#2563EB',
              });

              const maxChars = lane.length >= 3 ? 9 : 13;
              addText(lx, labelBaseY, `${pt.index}. ${truncateLabel(pt.iface.name, maxChars)}`, {
                size: 9.5,
                weight: '600',
                anchor: 'middle',
                color: '#0F172A',
              });
              addText(
                lx,
                labelBaseY + 11,
                `${pt.iface.widthMm}×${pt.iface.heightMm}mm (${pt.iface.offsetXMm >= 0 ? '+' : ''}${pt.iface.offsetXMm})`,
                {
                  size: 8.5,
                  anchor: 'middle',
                  color: '#475569',
                  mono: true,
                },
              );
            });
          };

          drawStripLane(topLane, true);
          drawStripLane(bottomLane, false);
        } else {
          // Vertical perimeter strip (RIGHT / LEFT) or planar (FRONT / BACK):
          // Draw face centered horizontally, place callouts strictly in LEFT and RIGHT corridors!
          const maxDrawW = grp.axisLayout === 'vertical-strip' ? 46 : Math.min(130, cardW * 0.38);
          const maxDrawH = bodyH - 22;
          const scale = Math.min(maxDrawW / Math.max(8, grp.faceWMm), maxDrawH / Math.max(10, grp.faceHMm));
          const drawW = Math.max(20, grp.faceWMm * scale);
          const drawH = Math.max(54, grp.faceHMm * scale);
          const fx = centerX - drawW / 2;
          const fy = centerY - drawH / 2;
          const cornerRx =
            grp.axisLayout === 'planar'
              ? Math.min(drawW * 0.25, drawH * 0.25, enclosure.cornerRadiusMm * scale)
              : Math.min(drawW * 0.32, enclosure.bevelMm * scale * 1.4, 7);

          appendSvgEl(svg, 'rect', {
            x: fx,
            y: fy,
            width: drawW,
            height: drawH,
            rx: cornerRx,
            ry: cornerRx,
            fill:
              grp.face === 'back' && enclosure.style === 'split-shell'
                ? enclosure.secondaryColor
                : enclosure.primaryColor,
            stroke: '#0F172A',
            'stroke-width': 1.6,
          });

          if (grp.axisLayout === 'vertical-strip' && enclosure.style === 'split-shell') {
            appendSvgEl(svg, 'line', {
              x1: centerX,
              y1: fy + 3,
              x2: centerX,
              y2: fy + drawH - 3,
              stroke: '#64748B',
              'stroke-width': 0.85,
              'stroke-dasharray': '4 3',
            });
          }

          // Subtle display reference frame on front face
          if (grp.face === 'front' && display) {
            const dw = display.widthMm * scale;
            const dh = display.heightMm * scale;
            appendSvgEl(svg, 'rect', {
              x: centerX + display.xMm * scale - dw / 2,
              y: centerY - display.yMm * scale - dh / 2,
              width: dw,
              height: dh,
              rx: 2,
              fill: '#CBD5E1',
              'fill-opacity': 0.5,
              stroke: '#64748B',
              'stroke-width': 0.9,
              'stroke-dasharray': '3 2',
            });
          }

          const sortedPorts = [...grp.ports].sort((a, b) => b.vMm - a.vMm);
          const leftLane: typeof sortedPorts = [];
          const rightLane: typeof sortedPorts = [];
          sortedPorts.forEach((pt, i) => {
            if (grp.axisLayout === 'planar') {
              if (pt.uMm < 0) leftLane.push(pt);
              else rightLane.push(pt);
            } else {
              if (i % 2 === 0) rightLane.push(pt);
              else leftLane.push(pt);
            }
          });

          const portCenterMap = new Map<string, { px: number; py: number }>();
          sortedPorts.forEach((pt) => {
            const px = centerX + pt.uMm * scale;
            const py = centerY - pt.vMm * scale;
            portCenterMap.set(pt.iface.id, { px, py });
            drawDetailedPort2D(
              svg,
              rc,
              px,
              py,
              pt.drawWMm * scale,
              pt.drawHMm * scale,
              pt.iface,
              enclosure.accentColor,
            );
          });

          const drawSideLane = (lane: typeof sortedPorts, isRight: boolean) => {
            if (lane.length === 0) return;
            const slots = layoutNonOverlappingLabels(
              lane.map((pt) => ({
                id: pt.iface.id,
                idealPos: portCenterMap.get(pt.iface.id)!.py,
              })),
              bodyTop + 18,
              bodyBottom - 16,
              30,
            );
            const slotById = new Map(slots.map((s) => [s.id, s.pos]));
            const textX = isRight ? fx + drawW + 18 : fx - 18;
            const elbowX = isRight ? fx + drawW + 9 : fx - 9;
            const edgeX = isRight ? fx + drawW : fx;
            const availPx = isRight ? cx0 + cardW - 6 - textX : textX - (cx0 + 6);
            const maxChars = Math.max(7, Math.floor(availPx / 8.8));

            lane.forEach((pt) => {
              const geom = portCenterMap.get(pt.iface.id)!;
              const ly = slotById.get(pt.iface.id)!;

              appendSvgEl(svg, 'polyline', {
                points: `${edgeX},${geom.py} ${elbowX},${geom.py} ${elbowX},${ly} ${
                  isRight ? textX - 3 : textX + 3
                },${ly}`,
                fill: 'none',
                stroke: '#2563EB',
                'stroke-width': 0.95,
              });
              appendSvgEl(svg, 'circle', {
                cx: edgeX,
                cy: geom.py,
                r: 2.2,
                fill: '#2563EB',
              });

              addText(textX, ly - 1, `${pt.index}. ${truncateLabel(pt.iface.name, maxChars)}`, {
                size: 9.5,
                weight: '600',
                anchor: isRight ? 'start' : 'end',
                color: '#0F172A',
              });
              addText(
                textX,
                ly + 10,
                `${pt.iface.widthMm}×${pt.iface.heightMm}mm (${pt.iface.offsetXMm >= 0 ? '+' : ''}${pt.iface.offsetXMm})`,
                {
                  size: 8.5,
                  anchor: isRight ? 'start' : 'end',
                  color: '#475569',
                  mono: true,
                },
              );
            });
          };

          drawSideLane(leftLane, false);
          drawSideLane(rightLane, true);
        }
      });
    } else if (projection === 'iso') {
      // =========================================================================
      // PROJECTION 1: ISOMETRIC ENGINEERING SKETCH (ZERO OCCLUDED CALLOUTS)
      // =========================================================================
      const maxSpan = Math.max(W + T, H + T, 75);
      // Generous outer margin corridors so labels NEVER overlap the enclosure silhouette
      const scale = compact ? Math.min(2.55, 205 / maxSpan) : Math.min(2.85, 245 / maxSpan);
      const ox = vbW * 0.5;
      const oy = compact ? vbH * 0.48 : vbH * 0.47;

      const hw = W / 2;
      const hh = H / 2;
      const ht = T / 2;
      const p = (x: number, y: number, z: number) => projectIso({ x, y, z }, scale, ox, oy);

      // 8 enclosure corners
      const flb = p(-hw, -hh, ht);
      const frb = p(hw, -hh, ht);
      const frt = p(hw, hh, ht);
      const flt = p(-hw, hh, ht);
      const brb = p(hw, -hh, -ht);
      const brt = p(hw, hh, -ht);
      const blt = p(-hw, hh, -ht);
      const blb = p(-hw, -hh, -ht);

      const allCorners = [flb, frb, frt, flt, brb, brt, blt, blb];
      const bodyMinX = Math.min(...allCorners.map((c) => c.x));
      const bodyMaxX = Math.max(...allCorners.map((c) => c.x));

      // Soft cast shadow under device
      const shOffset = 16;
      svg.appendChild(
        rc.polygon(
          [
            [flb.x, flb.y + shOffset],
            [frb.x, frb.y + shOffset],
            [brb.x + 10, brb.y + shOffset],
            [blb.x + 10, blb.y + shOffset],
          ],
          {
            fill: 'rgba(15, 23, 42, 0.13)',
            fillStyle: 'hachure',
            hachureAngle: 55,
            hachureGap: 6,
            stroke: 'none',
            roughness: 1.3,
          },
        ),
      );

      // Top face
      svg.appendChild(
        rc.polygon(
          [
            [flt.x, flt.y],
            [frt.x, frt.y],
            [brt.x, brt.y],
            [blt.x, blt.y],
          ],
          {
            fill: enclosure.primaryColor,
            fillStyle: 'solid',
            stroke: '#1E293B',
            strokeWidth: 1.5,
            roughness: 1.05,
          },
        ),
      );

      // Right side face
      svg.appendChild(
        rc.polygon(
          [
            [frb.x, frb.y],
            [brb.x, brb.y],
            [brt.x, brt.y],
            [frt.x, frt.y],
          ],
          {
            fill: enclosure.style === 'split-shell' ? enclosure.secondaryColor : '#CBD5E1',
            fillStyle: 'hachure',
            hachureGap: 5,
            hachureAngle: -40,
            stroke: '#1E293B',
            strokeWidth: 1.5,
            roughness: 1.0,
          },
        ),
      );

      // Front face
      svg.appendChild(
        rc.polygon(
          [
            [flb.x, flb.y],
            [frb.x, frb.y],
            [frt.x, frt.y],
            [flt.x, flt.y],
          ],
          {
            fill: enclosure.primaryColor,
            fillStyle: 'solid',
            stroke: '#0F172A',
            strokeWidth: 2.0,
            roughness: 1.05,
          },
        ),
      );

      // Split-shell parting line groove
      if (enclosure.style === 'split-shell') {
        const m1 = p(hw, -hh, 0);
        const m2 = p(hw, hh, 0);
        const m3 = p(-hw, hh, 0);
        svg.appendChild(rc.line(m1.x, m1.y, m2.x, m2.y, { stroke: '#0F172A', strokeWidth: 1.3, roughness: 0.8 }));
        svg.appendChild(rc.line(m2.x, m2.y, m3.x, m3.y, { stroke: '#0F172A', strokeWidth: 1.3, roughness: 0.8 }));
      }

      // Display window on front face (solid opaque screen base + subtle glass sheen so dark enclosures never reduce text contrast!)
      if (display) {
        const dhw = display.widthMm / 2;
        const dhh = display.heightMm / 2;
        const dx = display.xMm;
        const dy = display.yMm;
        const d1 = p(dx - dhw, dy - dhh, ht);
        const d2 = p(dx + dhw, dy - dhh, ht);
        const d3 = p(dx + dhw, dy + dhh, ht);
        const d4 = p(dx - dhw, dy + dhh, ht);
        const isOled = spec.ux.screen.displayType === 'oled';

        svg.appendChild(
          rc.polygon(
            [
              [d1.x, d1.y],
              [d2.x, d2.y],
              [d3.x, d3.y],
              [d4.x, d4.y],
            ],
            {
              fill: isOled ? '#0F172A' : '#E6EAE2',
              fillStyle: 'solid',
              stroke: '#0F172A',
              strokeWidth: 1.5,
              roughness: 0.75,
            },
          ),
        );

        const activeScreen =
          spec.ux.screen.screens.find((s) => s.id === spec.ux.screen.activeScreenId) ||
          spec.ux.screen.screens[0];
        if (activeScreen) {
          const dc = p(dx, dy, ht);
          addText(dc.x, dc.y + 4, `${activeScreen.primaryValue}${activeScreen.unit}`, {
            size: compact ? 15 : 17,
            anchor: 'middle',
            weight: '700',
            mono: true,
            color: isOled ? '#F8FAFC' : '#0F172A',
          });
        }
      }

      // Project visible & hidden interfaces cleanly into outer left/right margin corridors
      const anchors = computeInterfaceAnchors(spec);
      const visibleAnchors = anchors.filter((a) => a.isVisibleInIso);
      const hiddenAnchors = anchors.filter((a) => !a.isVisibleInIso);
      const orderedAnchors = [...visibleAnchors, ...hiddenAnchors];
      const maxDisplayed = 8;
      const shownAnchors = orderedAnchors.slice(0, maxDisplayed);

      const leftItems: Array<{ anc: (typeof shownAnchors)[number]; idx: number; pt: { x: number; y: number } }> = [];
      const rightItems: Array<{ anc: (typeof shownAnchors)[number]; idx: number; pt: { x: number; y: number } }> = [];

      shownAnchors.forEach((anc) => {
        const idx = spec.interfaces.findIndex((i) => i.id === anc.id) + 1;
        const pt = p(anc.center.x, anc.center.y, anc.center.z);

        // Draw projected rectangle on visible faces, or subtle dashed marker on back/bottom/left faces
        if (anc.isVisibleInIso) {
          const hwP = (anc.orientation === 'vertical' ? anc.heightMm : anc.widthMm) / 2;
          const hhP = (anc.orientation === 'vertical' ? anc.widthMm : anc.heightMm) / 2;
          let corners: [number, number][] = [];
          if (anc.face === 'right') {
            const c1 = p(hw, anc.center.y - hwP, anc.center.z - hhP);
            const c2 = p(hw, anc.center.y + hwP, anc.center.z - hhP);
            const c3 = p(hw, anc.center.y + hwP, anc.center.z + hhP);
            const c4 = p(hw, anc.center.y - hwP, anc.center.z + hhP);
            corners = [[c1.x, c1.y], [c2.x, c2.y], [c3.x, c3.y], [c4.x, c4.y]];
          } else if (anc.face === 'top') {
            const c1 = p(anc.center.x - hwP, hh, anc.center.z - hhP);
            const c2 = p(anc.center.x + hwP, hh, anc.center.z - hhP);
            const c3 = p(anc.center.x + hwP, hh, anc.center.z + hhP);
            const c4 = p(anc.center.x - hwP, hh, anc.center.z + hhP);
            corners = [[c1.x, c1.y], [c2.x, c2.y], [c3.x, c3.y], [c4.x, c4.y]];
          } else {
            const c1 = p(anc.center.x - hwP, anc.center.y - hhP, ht);
            const c2 = p(anc.center.x + hwP, anc.center.y - hhP, ht);
            const c3 = p(anc.center.x + hwP, anc.center.y + hhP, ht);
            const c4 = p(anc.center.x - hwP, anc.center.y + hhP, ht);
            corners = [[c1.x, c1.y], [c2.x, c2.y], [c3.x, c3.y], [c4.x, c4.y]];
          }
          const isAccent = anc.type === 'button' || anc.type === 'dial' || anc.type === 'toggle-switch';
          appendSvgEl(svg, 'polygon', {
            points: corners.map((c) => `${c[0]},${c[1]}`).join(' '),
            fill: isAccent ? enclosure.accentColor : '#1E293B',
            stroke: '#0F172A',
            'stroke-width': 1.2,
          });
        } else {
          appendSvgEl(svg, 'circle', {
            cx: pt.x,
            cy: pt.y,
            r: 4,
            fill: 'none',
            stroke: '#64748B',
            'stroke-width': 1.3,
            'stroke-dasharray': '2 2',
          });
        }

        const goRight =
          anc.face === 'right' ||
          anc.face === 'top' ||
          (anc.face !== 'left' && pt.x >= ox);
        if (goRight) rightItems.push({ anc, idx, pt });
        else leftItems.push({ anc, idx, pt });
      });

      // Strict exterior label columns guaranteed OUTSIDE [bodyMinX, bodyMaxX] and clear of H dimension
      const rightLabelX = Math.max(bodyMaxX + 26, vbW - (compact ? 142 : 185));
      const leftLabelRightEdge = Math.min(bodyMinX - 48, compact ? 136 : 178);
      const rightMaxChars = compact ? 10 : 14;
      const leftMaxChars = compact ? 10 : 14;

      const rightSlots = layoutNonOverlappingLabels(
        rightItems.map((it) => ({ id: it.anc.id, idealPos: it.pt.y })),
        50,
        tbY - 26,
        36,
      );
      const rightYById = new Map(rightSlots.map((s) => [s.id, s.pos]));

      rightItems.forEach(({ anc, idx, pt }) => {
        const ly = rightYById.get(anc.id)!;
        const elbowX = rightLabelX - 16;
        appendSvgEl(svg, 'polyline', {
          points: `${pt.x},${pt.y} ${elbowX},${ly} ${rightLabelX - 8},${ly}`,
          fill: 'none',
          stroke: anc.isVisibleInIso ? '#2563EB' : '#94A3B8',
          'stroke-width': 1,
          ...(anc.isVisibleInIso ? {} : { 'stroke-dasharray': '3 3' }),
        });
        drawBadgeCircle(svg, rightLabelX - 2, ly, idx, anc.isVisibleInIso);
        addText(rightLabelX + 9, ly - 1, truncateLabel(anc.name, rightMaxChars), {
          size: 10.5,
          color: '#0F172A',
          weight: '600',
        });
        const faceTag = anc.isVisibleInIso
          ? FACE_META[anc.face].shortZh
          : `${FACE_META[anc.face].shortZh}·背向`;
        addText(rightLabelX + 9, ly + 11, `${faceTag} ${anc.widthMm}×${anc.heightMm}mm`, {
          size: 9,
          color: '#64748B',
          mono: true,
        });
      });

      const leftSlots = layoutNonOverlappingLabels(
        leftItems.map((it) => ({ id: it.anc.id, idealPos: it.pt.y })),
        50,
        vbH - 58,
        36,
      );
      const leftYById = new Map(leftSlots.map((s) => [s.id, s.pos]));

      leftItems.forEach(({ anc, idx, pt }) => {
        const ly = leftYById.get(anc.id)!;
        const elbowX = leftLabelRightEdge + 16;
        appendSvgEl(svg, 'polyline', {
          points: `${pt.x},${pt.y} ${elbowX},${ly} ${leftLabelRightEdge + 8},${ly}`,
          fill: 'none',
          stroke: anc.isVisibleInIso ? '#2563EB' : '#94A3B8',
          'stroke-width': 1,
          ...(anc.isVisibleInIso ? {} : { 'stroke-dasharray': '3 3' }),
        });
        drawBadgeCircle(svg, leftLabelRightEdge + 2, ly, idx, anc.isVisibleInIso);
        addText(leftLabelRightEdge - 9, ly - 1, truncateLabel(anc.name, leftMaxChars), {
          size: 10.5,
          anchor: 'end',
          color: '#0F172A',
          weight: '600',
        });
        const faceTag = anc.isVisibleInIso
          ? FACE_META[anc.face].shortZh
          : `${FACE_META[anc.face].shortZh}·背向`;
        addText(leftLabelRightEdge - 9, ly + 11, `${faceTag} ${anc.widthMm}×${anc.heightMm}mm`, {
          size: 9,
          anchor: 'end',
          color: '#64748B',
          mono: true,
        });
      });

      // Clean top-left header hint (never collides with bottom-right Title Block!)
      if (hiddenAnchors.length > 0 || anchors.length > maxDisplayed) {
        addText(
          24,
          31,
          `共 ${anchors.length} 接口（含 ${hiddenAnchors.length} 个背/底/左面口）· 切「接口分面详图」看分面全标注`,
          { size: 9.5, color: '#2563EB', weight: '600' },
        );
      }

      // Engineering Dimension Lines (W, H, T) cleanly placed around body
      const dimColor = '#2563EB';
      const wStart = { x: flb.x, y: flb.y + 30 };
      const wEnd = { x: frb.x, y: frb.y + 30 };
      svg.appendChild(rc.line(flb.x, flb.y + 5, wStart.x, wStart.y + 5, { stroke: dimColor, strokeWidth: 0.85, roughness: 0.35 }));
      svg.appendChild(rc.line(frb.x, frb.y + 5, wEnd.x, wEnd.y + 5, { stroke: dimColor, strokeWidth: 0.85, roughness: 0.35 }));
      svg.appendChild(rc.line(wStart.x, wStart.y, wEnd.x, wEnd.y, { stroke: dimColor, strokeWidth: 1.2, roughness: 0.4 }));
      addText((wStart.x + wEnd.x) / 2, (wStart.y + wEnd.y) / 2 + 15, `W ${W.toFixed(1)} mm`, {
        size: 11,
        color: dimColor,
        anchor: 'middle',
        weight: '600',
        mono: true,
      });

      const hStart = { x: flb.x - 18, y: flb.y };
      const hEnd = { x: flt.x - 18, y: flt.y };
      svg.appendChild(rc.line(flb.x - 4, flb.y, hStart.x - 4, hStart.y, { stroke: dimColor, strokeWidth: 0.85, roughness: 0.35 }));
      svg.appendChild(rc.line(flt.x - 4, flt.y, hEnd.x - 4, hEnd.y, { stroke: dimColor, strokeWidth: 0.85, roughness: 0.35 }));
      svg.appendChild(rc.line(hStart.x, hStart.y, hEnd.x, hEnd.y, { stroke: dimColor, strokeWidth: 1.2, roughness: 0.4 }));
      addText(hStart.x - 5, (hStart.y + hEnd.y) / 2 + 4, `H ${H.toFixed(1)}`, {
        size: 10.5,
        color: dimColor,
        anchor: 'end',
        weight: '600',
        mono: true,
      });

      const tStart = { x: frt.x + 10, y: frt.y - 14 };
      const tEnd = { x: brt.x + 10, y: brt.y - 14 };
      svg.appendChild(rc.line(tStart.x, tStart.y, tEnd.x, tEnd.y, { stroke: dimColor, strokeWidth: 1.2, roughness: 0.4 }));
      addText((tStart.x + tEnd.x) / 2 + 8, (tStart.y + tEnd.y) / 2 - 4, `T ${T.toFixed(1)}mm`, {
        size: 10.5,
        color: dimColor,
        weight: '600',
        mono: true,
      });
    } else {
      // =========================================================================
      // PROJECTION 2: ORTHOGRAPHIC 3-VIEW BLUEPRINT (WITH NON-OVERLAPPING CALLOUTS)
      // =========================================================================
      const scale = Math.min(
        compact ? 2.15 : 2.6,
        (compact ? 240 : 280) / Math.max(W + T + 26, H + T * 2 + 34),
      );
      const fW = W * scale;
      const fH = H * scale;
      const fT = Math.max(18, T * scale);

      const fx = compact ? 74 : 118;
      const fy = 66;

      // FRONT VIEW
      svg.appendChild(
        rc.rectangle(fx, fy, fW, fH, {
          fill: enclosure.primaryColor,
          fillStyle: 'solid',
          stroke: '#0F172A',
          strokeWidth: 1.8,
          roughness: 0.9,
        }),
      );
      if (display) {
        const dw = display.widthMm * scale;
        const dh = display.heightMm * scale;
        const dx = fx + fW / 2 + display.xMm * scale - dw / 2;
        const dy = fy + fH / 2 - display.yMm * scale - dh / 2;
        svg.appendChild(
          rc.rectangle(dx, dy, dw, dh, {
            fill: '#E2E7DF',
            fillStyle: 'hachure',
            hachureGap: 7,
            stroke: '#1E293B',
            strokeWidth: 1.3,
            roughness: 0.8,
          }),
        );
      }
      addText(fx + fW / 2, fy - 12, `正视图 FRONT (${W}×${H}mm)`, {
        size: 10.5,
        anchor: 'middle',
        weight: '600',
        mono: true,
      });

      // RIGHT SIDE VIEW
      const sx = fx + fW + (compact ? 42 : 58);
      svg.appendChild(
        rc.rectangle(sx, fy, fT, fH, {
          fill: enclosure.style === 'split-shell' ? enclosure.secondaryColor : enclosure.primaryColor,
          fillStyle: 'hachure',
          hachureGap: 5,
          stroke: '#0F172A',
          strokeWidth: 1.7,
          roughness: 0.9,
        }),
      );
      addText(sx + fT / 2, fy - 12, `右侧 T=${T}mm`, {
        size: 10.5,
        anchor: 'middle',
        weight: '600',
        mono: true,
      });

      // TOP VIEW
      const ty = fy + fH + 46;
      svg.appendChild(
        rc.rectangle(fx, ty, fW, fT, {
          fill: enclosure.primaryColor,
          fillStyle: 'solid',
          stroke: '#0F172A',
          strokeWidth: 1.7,
          roughness: 0.9,
        }),
      );
      addText(fx + fW / 2, ty - 8, `顶视图 TOP (${W}×${T}mm)`, {
        size: 10,
        anchor: 'middle',
        weight: '600',
        mono: true,
      });

      // BOTTOM VIEW (rendered beneath TOP so bottom ports are never confused with top ports!)
      const by = ty + fT + 50;
      svg.appendChild(
        rc.rectangle(fx, by, fW, fT, {
          fill: enclosure.style === 'split-shell' ? enclosure.secondaryColor : enclosure.primaryColor,
          fillStyle: 'solid',
          stroke: '#0F172A',
          strokeWidth: 1.7,
          roughness: 0.9,
        }),
      );
      addText(fx + fW / 2, by - 8, `底视图 BOTTOM (${W}×${T}mm)`, {
        size: 10,
        anchor: 'middle',
        weight: '600',
        mono: true,
      });

      // Draw RIGHT face ports + non-overlapping exterior labels
      const rightPorts = spec.interfaces.filter((i) => i.face === 'right');
      const rightSlots = layoutNonOverlappingLabels(
        rightPorts.map((i) => ({ id: i.id, idealPos: fy + fH / 2 - i.offsetXMm * scale })),
        fy + 6,
        fy + fH - 6,
        24,
      );
      const rightSlotMap = new Map(rightSlots.map((s) => [s.id, s.pos]));

      rightPorts.forEach((iface) => {
        const cy = fy + fH / 2 - iface.offsetXMm * scale;
        const cx = sx + fT / 2 - iface.offsetYMm * scale;
        drawDetailedPort2D(
          svg,
          rc,
          cx,
          cy,
          iface.heightMm * scale,
          iface.widthMm * scale,
          iface,
          enclosure.accentColor,
        );
        const ly = rightSlotMap.get(iface.id) ?? cy;
        const lx = sx + fT + 18;
        appendSvgEl(svg, 'polyline', {
          points: `${sx + fT},${cy} ${sx + fT + 9},${cy} ${sx + fT + 9},${ly} ${lx - 3},${ly}`,
          fill: 'none',
          stroke: '#2563EB',
          'stroke-width': 0.9,
        });
        addText(lx, ly + 3, truncateLabel(iface.name, 12), { size: 9.5, color: '#0F172A', weight: '600' });
      });

      // Draw FRONT face ports directly on Front View
      spec.interfaces
        .filter((i) => i.face === 'front')
        .forEach((iface) => {
          const cx = fx + fW / 2 + iface.offsetXMm * scale;
          const cy = fy + fH / 2 - iface.offsetYMm * scale;
          drawDetailedPort2D(
            svg,
            rc,
            cx,
            cy,
            iface.widthMm * scale,
            iface.heightMm * scale,
            iface,
            enclosure.accentColor,
          );
        });

      // Draw TOP & BOTTOM ports with clean non-overlapping bottom-edge labels
      const drawEdgePorts = (face: 'top' | 'bottom', rectY: number) => {
        const edgePorts = spec.interfaces.filter((i) => i.face === face);
        if (edgePorts.length === 0) return;
        const slots = layoutNonOverlappingLabels(
          edgePorts.map((i) => ({ id: i.id, idealPos: fx + fW / 2 + i.offsetXMm * scale })),
          Math.max(38, fx - 12),
          Math.min(vbW - 44, fx + fW + 40),
          68,
        );
        const slotMap = new Map(slots.map((s) => [s.id, s.pos]));
        edgePorts.forEach((iface) => {
          const cx = fx + fW / 2 + iface.offsetXMm * scale;
          const cy = rectY + fT / 2 + (face === 'top' ? iface.offsetYMm : -iface.offsetYMm) * scale;
          drawDetailedPort2D(
            svg,
            rc,
            cx,
            cy,
            iface.widthMm * scale,
            iface.heightMm * scale,
            iface,
            enclosure.accentColor,
          );
          const lx = slotMap.get(iface.id) ?? cx;
          appendSvgEl(svg, 'polyline', {
            points: `${cx},${rectY + fT} ${cx},${rectY + fT + 8} ${lx},${rectY + fT + 8} ${lx},${rectY + fT + 14}`,
            fill: 'none',
            stroke: '#2563EB',
            'stroke-width': 0.85,
          });
          addText(lx, rectY + fT + 24, truncateLabel(iface.name, 9), {
            size: 9,
            anchor: 'middle',
            color: '#0F172A',
            weight: '600',
          });
        });
      };

      drawEdgePorts('top', ty);
      drawEdgePorts('bottom', by);
    }

    // Engineering Title Block (Bottom Right)
    svg.appendChild(
      rc.rectangle(tbX, tbY, tbW, tbH, {
        fill: '#FFFFFF',
        fillStyle: 'solid',
        stroke: '#64748B',
        strokeWidth: 1,
        roughness: 0.35,
      }),
    );
    addText(tbX + 10, tbY + 18, `${truncateLabel(spec.meta.name, 22)} · ${spec.enclosure.style.toUpperCase()}`, {
      size: 10.5,
      weight: '700',
      color: '#0F172A',
    });
    addText(
      tbX + 10,
      tbY + 34,
      `1:1 SPEC | ${W}×${H}×${T}mm | I/O ${spec.interfaces.length}`,
      { size: 9.5, color: '#475569', mono: true },
    );
  }, [spec, projection, compact, vbW, vbH]);

  const handleExportSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const str = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([str], { type: 'image/svg+xml;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${spec.meta.id}-${projection}-sketch.svg`;
    a.click();
  };

  const handleExportPng = async () => {
    const url = await svgToPngDataUrl();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${spec.meta.id}-${projection}-sketch.png`;
    a.click();
  };

  const handleRunEngineB = async () => {
    setRenderingB(true);
    try {
      const refBase64 =
        refSource === '3d' ? capture3DBase64() || (await svgToPngDataUrl()) : await svgToPngDataUrl();
      const res = await generateEngineBConceptRender(refBase64, stylePrompt, spec, aiConfig);
      setRenderResult({ imageDataUrl: res.imageDataUrl, caption: res.caption });
    } finally {
      setRenderingB(false);
    }
  };

  return (
    <div
      className="flex flex-col w-full h-full bg-[#11151D] overflow-hidden"
      data-testid="sketch-canvas"
      data-projection={projection}
    >
      {/* Top Engine Switcher Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between border-b border-[#262E3D] bg-[#151921] text-xs ${
          compact ? 'gap-1.5 px-2.5 py-1.5' : 'gap-2 px-3 py-2'
        }`}
      >
        <div className="flex items-center gap-1 bg-[#0E1116] p-0.5 rounded-md border border-[#262E3D]">
          <button
            type="button"
            onClick={() => setEngineTab('engine-a')}
            className={`flex items-center gap-1.5 rounded transition-colors whitespace-nowrap ${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1'
            } ${
              engineTab === 'engine-a'
                ? 'bg-blue-600 text-white font-medium'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{compact ? '引擎 A · 结构线稿' : '引擎 A · 精确结构手绘'}</span>
          </button>
          <button
            type="button"
            onClick={() => setEngineTab('engine-b')}
            className={`flex items-center gap-1.5 rounded transition-colors whitespace-nowrap ${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1'
            } ${
              engineTab === 'engine-b'
                ? 'bg-blue-600 text-white font-medium'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{compact ? '引擎 B · AI 精绘' : '引擎 B · AI 质感精绘'}</span>
          </button>
        </div>

        {engineTab === 'engine-a' && (
          <div className="flex items-center gap-1.5">
            <div
              className="flex items-center gap-0.5 bg-[#0E1116] p-0.5 rounded border border-[#262E3D]"
              role="group"
              aria-label="手稿视图投影切换"
            >
              <button
                type="button"
                onClick={() => setProjection('iso')}
                className={`px-2 py-0.5 rounded text-[11px] whitespace-nowrap transition-colors ${
                  projection === 'iso' ? 'bg-[#262E3D] text-white font-medium' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {compact ? '等轴' : '等轴测手稿'}
              </button>
              <button
                type="button"
                onClick={() => setProjection('ortho')}
                className={`px-2 py-0.5 rounded text-[11px] whitespace-nowrap transition-colors ${
                  projection === 'ortho' ? 'bg-[#262E3D] text-white font-medium' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                三视图
              </button>
              <button
                type="button"
                onClick={() => setProjection('faces')}
                className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] whitespace-nowrap transition-colors ${
                  projection === 'faces'
                    ? 'bg-blue-600 text-white font-medium'
                    : 'text-blue-300 hover:text-white hover:bg-[#1C222D]'
                }`}
              >
                <LayoutGrid className="w-3 h-3" />
                <span>{compact ? `分面 (${spec.interfaces.length})` : `接口分面详图 (${spec.interfaces.length})`}</span>
              </button>
            </div>
            {!compact && (
              <>
                <button
                  type="button"
                  onClick={handleExportSvg}
                  className="flex items-center gap-1 px-2 py-1 rounded border border-[#262E3D] bg-[#1C222D] text-slate-300 hover:text-white whitespace-nowrap"
                >
                  <Download className="w-3 h-3" />
                  <span>SVG</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPng}
                  className="flex items-center gap-1 px-2 py-1 rounded border border-[#262E3D] bg-[#1C222D] text-slate-300 hover:text-white whitespace-nowrap"
                >
                  <ImageIcon className="w-3 h-3" />
                  <span>PNG</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Engine A Canvas (Always mounted so SVG markup can be captured cleanly; scrollable if > 4 faces) */}
      <div
        className={`flex-1 flex items-start justify-center p-2 sketch-paper-grid overflow-auto ${
          engineTab === 'engine-a' ? 'flex' : 'hidden'
        }`}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${vbW} ${vbH}`}
          className={`w-full ${projection === 'faces' && faceRows > 2 ? 'h-auto min-h-full' : 'h-full max-h-full'} object-contain`}
          role="img"
          aria-label={`${spec.meta.name} Rough.js 精确手绘工程概念图`}
        />
      </div>

      {/* Engine B AI Concept Rendering Panel */}
      {engineTab === 'engine-b' && (
        <div className="flex-1 flex flex-col p-4 gap-3 overflow-y-auto bg-[#0E1116]">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400">参考底图：</span>
            <button
              type="button"
              onClick={() => setRefSource('sketch')}
              className={`px-2.5 py-1 rounded border ${
                refSource === 'sketch'
                  ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                  : 'border-[#262E3D] bg-[#151921] text-slate-400'
              }`}
            >
              引擎 A 精确线稿
            </button>
            <button
              type="button"
              onClick={() => setRefSource('3d')}
              className={`px-2.5 py-1 rounded border ${
                refSource === '3d'
                  ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                  : 'border-[#262E3D] bg-[#151921] text-slate-400'
              }`}
            >
              Three.js 当前 3D 视角
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={stylePrompt}
              onChange={(e) => setStylePrompt(e.target.value)}
              aria-label="材质与光影渲染提示词"
              placeholder="描述外观材质、光影与桌面场景..."
              className="flex-1 bg-[#151921] border border-[#262E3D] rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              disabled={renderingB}
              onClick={handleRunEngineB}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-medium whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>{renderingB ? '渲染中...' : '一键 AI 精绘'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {STYLE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setStylePrompt(preset)}
                className="text-[11px] px-2 py-1 rounded bg-[#151921] border border-[#262E3D] text-slate-400 hover:text-slate-100 hover:border-slate-500 truncate max-w-full"
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-[220px] rounded-lg border border-[#262E3D] bg-[#151921] flex flex-col items-center justify-center p-3 overflow-hidden">
            {renderResult ? (
              <>
                <img
                  src={renderResult.imageDataUrl}
                  alt="AI 质感精绘概念图"
                  referrerPolicy="no-referrer"
                  className="max-h-[340px] w-auto object-contain rounded border border-[#262E3D]"
                />
                <div className="mt-2 w-full flex items-center justify-between text-[11px] text-slate-400">
                  <span>{renderResult.caption}</span>
                  <a
                    href={renderResult.imageDataUrl}
                    download={`${spec.meta.id}-concept-render.png`}
                    className="text-blue-400 hover:text-blue-300 underline whitespace-nowrap ml-2"
                  >
                    下载 PNG
                  </a>
                </div>
              </>
            ) : (
              <div className="text-center max-w-sm space-y-2">
                <p className="text-sm font-medium text-slate-200">
                  以精确尺寸线稿 / 3D 白模为底图进行质感精绘
                </p>
                <p className="text-xs text-slate-400">
                  系统会自动编码当前视图为 Base64 参考图，并调用你配置的生图 API；离线无 Key 时将本地合成工业马克笔质感渲染图。
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
