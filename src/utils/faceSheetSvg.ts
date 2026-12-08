import type { HardwareInterface, ProductSpec } from '../types/spec';
import { groupInterfacesByFace, layoutNonOverlappingLabels } from './sketchProjection';
import { resolveInterfaceRenderKind } from './standardPartsLibrary';

function esc(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function trunc(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1))}…`;
}

function renderPortSvgMarkup(
  cx: number,
  cy: number,
  wPx: number,
  hPx: number,
  iface: HardwareInterface,
  accentColor: string,
): string {
  const w = Math.max(8, wPx);
  const h = Math.max(5.5, hPx);
  const x = cx - w / 2;
  const y = cy - h / 2;
  const renderKind = resolveInterfaceRenderKind(iface);

  switch (renderKind) {
    case 'usb-c': {
      const rx = Math.min(w, h) / 2;
      const vert = h > w * 1.25;
      const tongue = vert
        ? `<rect x="${(cx - Math.max(1.2, w * 0.14)).toFixed(1)}" y="${(y + h * 0.22).toFixed(1)}" width="${Math.max(2.4, w * 0.28).toFixed(1)}" height="${(h * 0.56).toFixed(1)}" rx="0.8" fill="#F59E0B"/>`
        : `<rect x="${(x + w * 0.2).toFixed(1)}" y="${(cy - Math.max(1.1, h * 0.14)).toFixed(1)}" width="${(w * 0.6).toFixed(1)}" height="${Math.max(2.2, h * 0.28).toFixed(1)}" rx="0.8" fill="#F59E0B"/>`;
      return (
        `<rect x="${(x - 1.5).toFixed(1)}" y="${(y - 1.5).toFixed(1)}" width="${(w + 3).toFixed(1)}" height="${(h + 3).toFixed(1)}" rx="${(rx + 1.5).toFixed(1)}" fill="#CBD5E1" stroke="#0F172A" stroke-width="1.2"/>` +
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx.toFixed(1)}" fill="#0F172A"/>` +
        tongue
      );
    }
    case 'usb-a': {
      const vert = h > w * 1.25;
      const tongue = vert
        ? `<rect x="${(x + w * 0.14).toFixed(1)}" y="${(y + h * 0.1).toFixed(1)}" width="${(w * 0.34).toFixed(1)}" height="${(h * 0.8).toFixed(1)}" fill="#2563EB"/>`
        : `<rect x="${(x + w * 0.1).toFixed(1)}" y="${(y + h * 0.14).toFixed(1)}" width="${(w * 0.8).toFixed(1)}" height="${(h * 0.34).toFixed(1)}" fill="#2563EB"/>`;
      return (
        `<rect x="${(x - 1.5).toFixed(1)}" y="${(y - 1.5).toFixed(1)}" width="${(w + 3).toFixed(1)}" height="${(h + 3).toFixed(1)}" rx="1.2" fill="#CBD5E1" stroke="#0F172A" stroke-width="1.2"/>` +
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="#0F172A"/>` +
        tongue
      );
    }
    case 'hdmi':
    case 'micro-hdmi': {
      const vert = h > w * 1.25;
      const cut = Math.min(w, h) * 0.28;
      const pts = vert
        ? `${x.toFixed(1)},${y.toFixed(1)} ${(x + w - cut).toFixed(1)},${y.toFixed(1)} ${(x + w).toFixed(1)},${(y + cut).toFixed(1)} ${(x + w).toFixed(1)},${(y + h - cut).toFixed(1)} ${(x + w - cut).toFixed(1)},${(y + h).toFixed(1)} ${x.toFixed(1)},${(y + h).toFixed(1)}`
        : `${x.toFixed(1)},${y.toFixed(1)} ${(x + w).toFixed(1)},${y.toFixed(1)} ${(x + w).toFixed(1)},${(y + h - cut).toFixed(1)} ${(x + w - cut).toFixed(1)},${(y + h).toFixed(1)} ${(x + cut).toFixed(1)},${(y + h).toFixed(1)} ${x.toFixed(1)},${(y + h - cut).toFixed(1)}`;
      const bar = vert
        ? `<rect x="${(cx - 1.2).toFixed(1)}" y="${(y + h * 0.18).toFixed(1)}" width="2.4" height="${(h * 0.64).toFixed(1)}" fill="#F59E0B"/>`
        : `<rect x="${(x + w * 0.18).toFixed(1)}" y="${(cy - 1.2).toFixed(1)}" width="${(w * 0.64).toFixed(1)}" height="2.4" fill="#F59E0B"/>`;
      return (
        `<polygon points="${pts}" fill="#0F172A" stroke="#CBD5E1" stroke-width="1.6"/>` + bar
      );
    }
    case 'rj45': {
      return (
        `<rect x="${(x - 1.2).toFixed(1)}" y="${(y - 1.2).toFixed(1)}" width="${(w + 2.4).toFixed(1)}" height="${(h + 2.4).toFixed(1)}" rx="1.2" fill="#CBD5E1" stroke="#0F172A" stroke-width="1.2"/>` +
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="#0F172A"/>` +
        `<rect x="${(x + 1.5).toFixed(1)}" y="${(y + 1.5).toFixed(1)}" width="${Math.max(2.5, w * 0.2).toFixed(1)}" height="${Math.max(2, h * 0.16).toFixed(1)}" fill="#10B981"/>` +
        `<rect x="${(x + w - Math.max(2.5, w * 0.2) - 1.5).toFixed(1)}" y="${(y + 1.5).toFixed(1)}" width="${Math.max(2.5, w * 0.2).toFixed(1)}" height="${Math.max(2, h * 0.16).toFixed(1)}" fill="#F59E0B"/>` +
        `<rect x="${(x + w * 0.2).toFixed(1)}" y="${(y + h - 2.6).toFixed(1)}" width="${(w * 0.6).toFixed(1)}" height="1.8" fill="#F5C242"/>`
      );
    }
    case 'audio-35': {
      const r = Math.max(4.5, Math.min(w, h) / 2);
      return (
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r + 1.4).toFixed(1)}" fill="#CBD5E1" stroke="#0F172A" stroke-width="1.1"/>` +
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r * 0.68).toFixed(1)}" fill="#0F172A" stroke="#F5C242" stroke-width="0.9"/>`
      );
    }
    case 'dc-jack': {
      const r = Math.max(4.5, Math.min(w, h) / 2);
      return (
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="#1E293B" stroke="#0F172A" stroke-width="1.1"/>` +
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r * 0.72).toFixed(1)}" fill="#0F172A" stroke="#CBD5E1" stroke-width="1"/>` +
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${Math.max(1.4, r * 0.24).toFixed(1)}" fill="#CBD5E1"/>`
      );
    }
    case 'sma': {
      const r = Math.max(5, Math.min(w, h) / 2);
      const hex = Array.from({ length: 6 })
        .map((_, k) => {
          const a = (k * Math.PI) / 3 + Math.PI / 6;
          return `${(cx + Math.cos(a) * (r + 1.5)).toFixed(1)},${(cy + Math.sin(a) * (r + 1.5)).toFixed(1)}`;
        })
        .join(' ');
      return (
        `<polygon points="${hex}" fill="#F5C242" stroke="#78350F" stroke-width="1.1"/>` +
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r * 0.6).toFixed(1)}" fill="#F8FAFC" stroke="#78350F" stroke-width="0.8"/>` +
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${Math.max(1.3, r * 0.22).toFixed(1)}" fill="#0F172A"/>`
      );
    }
    case 'toggle-switch': {
      const rx = Math.min(w, h) / 2;
      const vert = h > w * 1.2;
      const nub = vert
        ? `<rect x="${(x + 1.2).toFixed(1)}" y="${(y + 1.2).toFixed(1)}" width="${Math.max(3, w - 2.4).toFixed(1)}" height="${Math.max(4, h * 0.48).toFixed(1)}" rx="2" fill="${esc(accentColor)}" stroke="#0F172A" stroke-width="1"/>`
        : `<rect x="${(x + 1.2).toFixed(1)}" y="${(y + 1.2).toFixed(1)}" width="${Math.max(4, w * 0.48).toFixed(1)}" height="${Math.max(3, h - 2.4).toFixed(1)}" rx="2" fill="${esc(accentColor)}" stroke="#0F172A" stroke-width="1"/>`;
      return (
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx.toFixed(1)}" fill="#1E293B" stroke="#0F172A" stroke-width="1.2"/>` +
        nub
      );
    }
    case 'button': {
      const r = Math.min(3.5, Math.min(w, h) * 0.36);
      return (
        `<rect x="${(x - 1.5).toFixed(1)}" y="${(y - 1.5).toFixed(1)}" width="${(w + 3).toFixed(1)}" height="${(h + 3).toFixed(1)}" rx="${(r + 1).toFixed(1)}" fill="#334155" stroke="#0F172A" stroke-width="1"/>` +
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${r.toFixed(1)}" fill="${esc(accentColor)}" stroke="#0F172A" stroke-width="1.1"/>`
      );
    }
    case 'dial': {
      const r = Math.max(5.5, Math.min(w, h) / 2);
      return (
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r + 1.5).toFixed(1)}" fill="#94A3B8" stroke="#0F172A" stroke-width="1.1"/>` +
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${esc(accentColor)}" stroke="#0F172A" stroke-width="1.2"/>` +
        `<circle cx="${(cx + r * 0.42).toFixed(1)}" cy="${(cy - r * 0.42).toFixed(1)}" r="1.6" fill="#FFFFFF"/>`
      );
    }
    case 'pogo-pin': {
      const rx = Math.min(w, h) / 2;
      const vert = h > w * 1.2;
      const count = 4;
      const pinR = Math.max(1.4, Math.min(w, h) * 0.22);
      let pins = '';
      for (let i = 0; i < count; i++) {
        const frac = (i + 0.5) / count;
        const px = vert ? cx : x + w * frac;
        const py = vert ? y + h * frac : cy;
        pins += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${pinR.toFixed(1)}" fill="#F5C242" stroke="#78350F" stroke-width="0.7"/>`;
      }
      return (
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx.toFixed(1)}" fill="#1E293B" stroke="#0F172A" stroke-width="1.1"/>` +
        pins
      );
    }
    case 'sensor-window': {
      const vert = h > w * 1.15;
      let bars = '';
      for (let i = 1; i <= 4; i++) {
        const frac = i / 5;
        bars += vert
          ? `<line x1="${(x + 1.2).toFixed(1)}" y1="${(y + h * frac).toFixed(1)}" x2="${(x + w - 1.2).toFixed(1)}" y2="${(y + h * frac).toFixed(1)}" stroke="#94A3B8" stroke-width="1.1"/>`
          : `<line x1="${(x + w * frac).toFixed(1)}" y1="${(y + 1.2).toFixed(1)}" x2="${(x + w * frac).toFixed(1)}" y2="${(y + h - 1.2).toFixed(1)}" stroke="#94A3B8" stroke-width="1.1"/>`;
      }
      return (
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="#0F172A" stroke="#334155" stroke-width="1.1"/>` +
        bars
      );
    }
    case 'reset-pin':
    case 'mic-hole': {
      const r = Math.max(3.2, Math.min(w, h) / 2);
      return (
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r + 1.5).toFixed(1)}" fill="#CBD5E1" stroke="#475569" stroke-width="0.9"/>` +
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="#0F172A"/>`
      );
    }
    default:
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="#1E293B" stroke="#0F172A" stroke-width="1.1"/>`;
  }
}

/**
 * Pure string-based SVG builder for the Per-Face Orthographic Interface Detail Sheet (接口分面详图),
 * usable in Node tests and offline standalone HTML exports without DOM dependencies.
 */
export function buildFaceSheetSvgMarkup(spec: ProductSpec): string {
  const { enclosure, blocks } = spec;
  const groups = groupInterfacesByFace(spec);
  const cols = groups.length === 1 ? 1 : 2;
  const rows = Math.ceil(groups.length / cols);
  const vbW = 760;
  const cardH = 200;
  const gapX = 14;
  const gapY = 14;
  const padX = 22;
  const startY = 46;
  const vbH = Math.max(460, startY + rows * (cardH + gapY) + 56);
  const cardW = (vbW - padX * 2 - gapX * (cols - 1)) / cols;
  const display = blocks.find((b) => b.category === 'display');

  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}" style="background:#F6F7F4;border-radius:8px;width:100%;height:auto;display:block;">`,
  );
  out.push(
    `<rect x="10" y="10" width="${vbW - 20}" height="${vbH - 20}" fill="none" stroke="#94A3B8" stroke-width="1"/>`,
  );
  out.push(
    `<text x="24" y="33" font-size="12" font-weight="700" fill="#0F172A" font-family="ui-monospace, Menlo, monospace">${esc(
      `接口分面详图 · PER-FACE I/O CALLOUT SHEET (${spec.interfaces.length} 个接口 / ${groups.length} 个分面)`,
    )}</text>`,
  );

  groups.forEach((grp, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx0 = padX + col * (cardW + gapX);
    const cy0 = startY + row * (cardH + gapY);

    out.push(
      `<rect x="${cx0.toFixed(1)}" y="${cy0.toFixed(1)}" width="${cardW.toFixed(1)}" height="${cardH}" rx="6" fill="#FFFFFF" fill-opacity="0.82" stroke="#CBD5E1" stroke-width="1"/>`,
    );
    out.push(
      `<rect x="${cx0.toFixed(1)}" y="${cy0.toFixed(1)}" width="${cardW.toFixed(1)}" height="24" rx="6" fill="#F1F5F9"/>`,
    );
    out.push(
      `<line x1="${cx0.toFixed(1)}" y1="${(cy0 + 24).toFixed(1)}" x2="${(cx0 + cardW).toFixed(1)}" y2="${(cy0 + 24).toFixed(1)}" stroke="#CBD5E1" stroke-width="0.9"/>`,
    );
    out.push(
      `<text x="${(cx0 + 10).toFixed(1)}" y="${(cy0 + 16).toFixed(1)}" font-size="10.5" font-weight="700" fill="#0F172A" font-family="PingFang SC, sans-serif">${esc(`${grp.labelZh} ${grp.labelEn}`)}</text>`,
    );
    out.push(
      `<text x="${(cx0 + cardW - 10).toFixed(1)}" y="${(cy0 + 16).toFixed(1)}" font-size="9.5" text-anchor="end" fill="#475569" font-family="ui-monospace, monospace">${grp.faceWMm.toFixed(1)}×${grp.faceHMm.toFixed(1)}mm · ${grp.ports.length}口</text>`,
    );

    const bodyTop = cy0 + 28;
    const bodyBottom = cy0 + cardH - 8;
    const bodyH = bodyBottom - bodyTop;
    const centerX = cx0 + cardW / 2;
    const centerY = bodyTop + bodyH / 2;

    if (grp.axisLayout === 'horizontal-strip') {
      const scale = Math.min((cardW - 44) / Math.max(10, grp.faceWMm), 44 / Math.max(6, grp.faceHMm));
      const drawW = Math.max(80, grp.faceWMm * scale);
      const drawH = Math.max(18, grp.faceHMm * scale);
      const fx = centerX - drawW / 2;
      const fy = centerY - drawH / 2;
      const rx = Math.min(drawH * 0.32, 7);

      out.push(
        `<rect x="${fx.toFixed(1)}" y="${fy.toFixed(1)}" width="${drawW.toFixed(1)}" height="${drawH.toFixed(1)}" rx="${rx.toFixed(1)}" fill="${esc(enclosure.primaryColor)}" stroke="#0F172A" stroke-width="1.5"/>`,
      );

      const sorted = [...grp.ports].sort((a, b) => a.uMm - b.uMm);
      const topLane = sorted.filter((_, i) => i % 2 === 0);
      const bottomLane = sorted.filter((_, i) => i % 2 === 1);
      const posMap = new Map<string, number>();

      sorted.forEach((pt) => {
        const px = centerX + pt.uMm * scale;
        const py = centerY - pt.vMm * scale;
        posMap.set(pt.iface.id, px);
        out.push(
          renderPortSvgMarkup(
            px,
            py,
            pt.drawWMm * scale,
            pt.drawHMm * scale,
            pt.iface,
            enclosure.accentColor,
          ),
        );
      });

      const drawLane = (lane: typeof sorted, isTop: boolean) => {
        if (lane.length === 0) return;
        const slots = layoutNonOverlappingLabels(
          lane.map((pt) => ({ id: pt.iface.id, idealPos: posMap.get(pt.iface.id)! })),
          cx0 + 48,
          cx0 + cardW - 48,
          lane.length >= 3 ? 78 : 96,
        );
        const slotMap = new Map(slots.map((s) => [s.id, s.pos]));
        const labelY = isTop ? bodyTop + 17 : bodyBottom - 16;
        const elbowY = isTop ? fy - 14 : fy + drawH + 14;
        const anchorY = isTop ? fy : fy + drawH;

        lane.forEach((pt) => {
          const px = posMap.get(pt.iface.id)!;
          const lx = slotMap.get(pt.iface.id)!;
          out.push(
            `<polyline points="${px.toFixed(1)},${anchorY.toFixed(1)} ${px.toFixed(1)},${elbowY.toFixed(1)} ${lx.toFixed(1)},${elbowY.toFixed(1)} ${lx.toFixed(1)},${(isTop ? labelY + 14 : labelY - 14).toFixed(1)}" fill="none" stroke="#2563EB" stroke-width="0.95"/>`,
          );
          out.push(`<circle cx="${px.toFixed(1)}" cy="${anchorY.toFixed(1)}" r="2.2" fill="#2563EB"/>`);
          out.push(
            `<text x="${lx.toFixed(1)}" y="${labelY.toFixed(1)}" font-size="9.5" font-weight="600" text-anchor="middle" fill="#0F172A" font-family="PingFang SC, sans-serif">${esc(`${pt.index}. ${trunc(pt.iface.name, 12)}`)}</text>`,
          );
          out.push(
            `<text x="${lx.toFixed(1)}" y="${(labelY + 11).toFixed(1)}" font-size="8.5" text-anchor="middle" fill="#475569" font-family="ui-monospace, monospace">${pt.iface.widthMm}×${pt.iface.heightMm}mm (${pt.iface.offsetXMm >= 0 ? '+' : ''}${pt.iface.offsetXMm})</text>`,
          );
        });
      };

      drawLane(topLane, true);
      drawLane(bottomLane, false);
    } else {
      const maxDrawW = grp.axisLayout === 'vertical-strip' ? 46 : Math.min(130, cardW * 0.38);
      const scale = Math.min(
        maxDrawW / Math.max(8, grp.faceWMm),
        (bodyH - 22) / Math.max(10, grp.faceHMm),
      );
      const drawW = Math.max(20, grp.faceWMm * scale);
      const drawH = Math.max(54, grp.faceHMm * scale);
      const fx = centerX - drawW / 2;
      const fy = centerY - drawH / 2;
      const rx = grp.axisLayout === 'planar' ? Math.min(drawW * 0.25, enclosure.cornerRadiusMm * scale) : 6;
      const faceFill =
        grp.face === 'back' && enclosure.style === 'split-shell'
          ? enclosure.secondaryColor
          : enclosure.primaryColor;

      out.push(
        `<rect x="${fx.toFixed(1)}" y="${fy.toFixed(1)}" width="${drawW.toFixed(1)}" height="${drawH.toFixed(1)}" rx="${rx.toFixed(1)}" fill="${esc(faceFill)}" stroke="#0F172A" stroke-width="1.5"/>`,
      );

      if (grp.face === 'front' && display) {
        const dw = display.widthMm * scale;
        const dh = display.heightMm * scale;
        out.push(
          `<rect x="${(centerX + display.xMm * scale - dw / 2).toFixed(1)}" y="${(centerY - display.yMm * scale - dh / 2).toFixed(1)}" width="${dw.toFixed(1)}" height="${dh.toFixed(1)}" rx="2" fill="#CBD5E1" fill-opacity="0.5" stroke="#64748B" stroke-width="0.9" stroke-dasharray="3 2"/>`,
        );
      }

      const sorted = [...grp.ports].sort((a, b) => b.vMm - a.vMm);
      const rightLane = sorted.filter((pt, i) => (grp.axisLayout === 'planar' ? pt.uMm >= 0 : i % 2 === 0));
      const leftLane = sorted.filter((pt, i) => (grp.axisLayout === 'planar' ? pt.uMm < 0 : i % 2 === 1));
      const yMap = new Map<string, number>();

      sorted.forEach((pt) => {
        const px = centerX + pt.uMm * scale;
        const py = centerY - pt.vMm * scale;
        yMap.set(pt.iface.id, py);
        out.push(
          renderPortSvgMarkup(
            px,
            py,
            pt.drawWMm * scale,
            pt.drawHMm * scale,
            pt.iface,
            enclosure.accentColor,
          ),
        );
      });

      const drawSide = (lane: typeof sorted, isRight: boolean) => {
        if (lane.length === 0) return;
        const slots = layoutNonOverlappingLabels(
          lane.map((pt) => ({ id: pt.iface.id, idealPos: yMap.get(pt.iface.id)! })),
          bodyTop + 18,
          bodyBottom - 16,
          30,
        );
        const slotMap = new Map(slots.map((s) => [s.id, s.pos]));
        const textX = isRight ? fx + drawW + 18 : fx - 18;
        const elbowX = isRight ? fx + drawW + 9 : fx - 9;
        const edgeX = isRight ? fx + drawW : fx;
        const anchor = isRight ? 'start' : 'end';

        lane.forEach((pt) => {
          const py = yMap.get(pt.iface.id)!;
          const ly = slotMap.get(pt.iface.id)!;
          out.push(
            `<polyline points="${edgeX.toFixed(1)},${py.toFixed(1)} ${elbowX.toFixed(1)},${py.toFixed(1)} ${elbowX.toFixed(1)},${ly.toFixed(1)} ${(isRight ? textX - 3 : textX + 3).toFixed(1)},${ly.toFixed(1)}" fill="none" stroke="#2563EB" stroke-width="0.95"/>`,
          );
          out.push(`<circle cx="${edgeX.toFixed(1)}" cy="${py.toFixed(1)}" r="2.2" fill="#2563EB"/>`);
          out.push(
            `<text x="${textX.toFixed(1)}" y="${(ly - 1).toFixed(1)}" font-size="9.5" font-weight="600" text-anchor="${anchor}" fill="#0F172A" font-family="PingFang SC, sans-serif">${esc(`${pt.index}. ${trunc(pt.iface.name, 11)}`)}</text>`,
          );
          out.push(
            `<text x="${textX.toFixed(1)}" y="${(ly + 10).toFixed(1)}" font-size="8.5" text-anchor="${anchor}" fill="#475569" font-family="ui-monospace, monospace">${pt.iface.widthMm}×${pt.iface.heightMm}mm (${pt.iface.offsetXMm >= 0 ? '+' : ''}${pt.iface.offsetXMm})</text>`,
          );
        });
      };

      drawSide(leftLane, false);
      drawSide(rightLane, true);
    }
  });

  // Title block
  const tbW = 264;
  const tbH = 40;
  const tbX = vbW - tbW - 20;
  const tbY = vbH - tbH - 16;
  out.push(
    `<rect x="${tbX}" y="${tbY}" width="${tbW}" height="${tbH}" fill="#FFFFFF" stroke="#64748B" stroke-width="1"/>`,
  );
  out.push(
    `<text x="${tbX + 10}" y="${tbY + 17}" font-size="10.5" font-weight="700" fill="#0F172A" font-family="PingFang SC, sans-serif">${esc(`${trunc(spec.meta.name, 22)} · ${enclosure.style.toUpperCase()}`)}</text>`,
  );
  out.push(
    `<text x="${tbX + 10}" y="${tbY + 32}" font-size="9.5" fill="#475569" font-family="ui-monospace, monospace">1:1 SPEC | ${enclosure.widthMm}×${enclosure.heightMm}×${enclosure.thicknessMm}mm | I/O ${spec.interfaces.length}</text>`,
  );
  out.push('</svg>');

  return out.join('');
}
