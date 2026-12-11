import type { ProductSpec } from '../types/spec';
import { calculatePhysicalMetrics, checkPcbClearance } from './geometryMetrics';
import { buildFaceSheetSvgMarkup } from './faceSheetSvg';
import { STANDALONE_THREE_VIEWER_JS } from './standalone3dBundle';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a 100% self-contained, zero-CDN, single-file HTML Hardware Alignment Book.
 * Embeds a tree-shaken Three.js WebGL PBR studio viewer (identical to the workbench 3D enclosure,
 * procedural 6-face ports, active OLED/E-Ink screen, exploded view, X-Ray, and 6-face camera presets)
 * with automatic 2D Canvas fallback if WebGL is unavailable, plus BOTH the Rough.js concept sketch
 * AND the per-face orthographic interface callout sheet.
 */
export function buildStandaloneHtmlReport(spec: ProductSpec, roughSvgMarkup?: string): string {
  const metrics = calculatePhysicalMetrics(spec);
  const issues = checkPcbClearance(spec);
  const specJsonSafe = JSON.stringify(spec).replace(/<\/script>/gi, '<\\/script>');
  const fallbackSvg = `<svg viewBox="0 0 600 340" width="100%" xmlns="http://www.w3.org/2000/svg" style="background:#f6f7f4;border-radius:8px;">
    <rect x="140" y="60" width="320" height="200" rx="18" fill="${escapeHtml(spec.enclosure.primaryColor)}" stroke="#1e293b" stroke-width="2.5"/>
    <rect x="175" y="90" width="230" height="140" rx="6" fill="#e5e7eb" stroke="#1e293b" stroke-width="1.5"/>
    <text x="300" y="295" text-anchor="middle" font-family="monospace" font-size="13" fill="#334155">${metrics.outerWidthMm} × ${metrics.outerHeightMm} × ${metrics.outerThicknessMm} mm</text>
  </svg>`;

  const embeddedPrimarySvg =
    roughSvgMarkup && roughSvgMarkup.includes('<svg') ? roughSvgMarkup : fallbackSvg;
  const embeddedFaceSheetSvg = buildFaceSheetSvgMarkup(spec);

  const competitorRows = spec.market.competitors
    .map(
      (c) => `<tr>
        <td><strong>${escapeHtml(c.name)}</strong>${c.isOpenSource ? ' · 开源' : ''}</td>
        <td class="mono">${escapeHtml(c.dimensions)}</td>
        <td class="mono">${escapeHtml(c.priceRange)}</td>
        <td>${escapeHtml(c.highlights)}</td>
        <td>${escapeHtml(c.painPoints)}</td>
      </tr>`,
    )
    .join('');

  const blockRows = spec.blocks
    .map(
      (b) => `<tr>
        <td><strong>${escapeHtml(b.name)}</strong></td>
        <td>${escapeHtml(b.category)}</td>
        <td class="mono">${b.widthMm} × ${b.heightMm} × ${b.thicknessMm} mm</td>
        <td class="mono">(${b.xMm}, ${b.yMm}) · ${escapeHtml(b.zLayer)}</td>
        <td class="mono">${b.weightG}g</td>
        <td class="mono">¥${b.costCny}</td>
      </tr>`,
    )
    .join('');

  const interfaceRows = spec.interfaces
    .map(
      (i) => `<tr>
        <td><strong>${escapeHtml(i.name)}</strong></td>
        <td class="mono">${escapeHtml(i.type)}</td>
        <td>${escapeHtml(i.face)}</td>
        <td class="mono">(${i.offsetXMm}, ${i.offsetYMm}) mm</td>
        <td class="mono">${i.widthMm} × ${i.heightMm} mm</td>
        <td>${i.bindToPcbEdge ? '已绑定 PCB 边缘' : '外壳独立开孔'}</td>
      </tr>`,
    )
    .join('');

  const clearanceHtml =
    issues.length === 0
      ? `<div class="banner ok">✓ 空间干涉与 Z 轴限高检查全部通过（叠层 ${metrics.maxStackupThicknessMm}mm / 内腔净空 ${metrics.internalCavityThicknessMm}mm）</div>`
      : issues
          .map(
            (is) =>
              `<div class="banner ${is.severity === 'error' ? 'err' : 'warn'}"><strong>[${is.severity === 'error' ? '干涉冲突' : '空间预警'}] ${escapeHtml(is.title)}</strong> — ${escapeHtml(is.detail)}</div>`,
          )
          .join('');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(spec.meta.name)} — OhMyHardware 硬件产品定义对齐书</title>
<style>
  :root {
    --bg: #0e1116;
    --panel: #151921;
    --surface: #1c222d;
    --border: #262e3d;
    --text: #e6ecf5;
    --muted: #8d99ae;
    --accent: #3b82f6;
    --ok: #10b981;
    --warn: #f59e0b;
    --err: #ef4444;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Segoe UI", sans-serif;
    background: var(--bg);
    color: var(--text);
    line-height: 1.6;
  }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }
  .wrap { max-width: 1220px; margin: 0 auto; padding: 32px 24px 72px; }
  header {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px;
    padding-bottom: 24px; border-bottom: 1px solid var(--border); margin-bottom: 28px;
  }
  h1 { margin: 0; font-size: 28px; letter-spacing: -0.02em; }
  .sub { color: var(--muted); font-size: 13px; margin-top: 4px; }
  .kpis {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 28px;
  }
  .kpi {
    background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px;
  }
  .kpi-label { font-size: 12px; color: var(--muted); }
  .kpi-val { font-size: 20px; font-weight: 600; margin-top: 4px; }
  section {
    background: var(--panel); border: 1px solid var(--border); border-radius: 12px;
    padding: 20px 22px; margin-bottom: 22px;
  }
  h2 { margin: 0 0 14px; font-size: 16px; font-weight: 600; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
  .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 20px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 10px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
  th { color: var(--muted); font-weight: 500; font-size: 12px; }
  .banner { padding: 10px 14px; border-radius: 8px; font-size: 13px; margin-bottom: 8px; border: 1px solid var(--border); }
  .banner.ok { background: rgba(16,185,129,0.1); border-color: rgba(16,185,129,0.35); color: #6ee7b7; }
  .banner.warn { background: rgba(245,158,11,0.1); border-color: rgba(245,158,11,0.35); color: #fcd34d; }
  .banner.err { background: rgba(239,68,68,0.1); border-color: rgba(239,68,68,0.35); color: #fca5a5; }
  .viewer-box {
    background: #0d1219; border: 1px solid var(--border); border-radius: 10px; overflow: hidden;
  }
  .viewer-stage {
    position: relative; width: 100%; height: 390px; background: #0d1219;
  }
  .cam-bar {
    position: absolute; top: 10px; right: 10px; z-index: 5;
    display: flex; gap: 3px; padding: 3px; border-radius: 6px;
    background: rgba(21,25,33,0.94); border: 1px solid var(--border);
  }
  .cam-btn {
    padding: 3px 7px; font-size: 11px; border: none; border-radius: 4px;
    background: transparent; color: #94a3b8; cursor: pointer;
  }
  .cam-btn:hover { background: var(--surface); color: #fff; }
  .cam-btn.active { background: var(--accent); color: #fff; font-weight: 600; }
  .viewer-toolbar {
    display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between;
    padding: 10px 14px; background: var(--surface); border-top: 1px solid var(--border);
    font-size: 12px; color: var(--muted);
  }
  .tab-bar { display: inline-flex; gap: 4px; background: #0e1116; padding: 3px; border-radius: 6px; border: 1px solid var(--border); }
  .tab-btn {
    padding: 4px 10px; font-size: 11px; border: none; border-radius: 4px;
    background: transparent; color: #94a3b8; cursor: pointer;
  }
  .tab-btn.active { background: var(--accent); color: #fff; font-weight: 600; }
  button {
    background: var(--surface); color: var(--text); border: 1px solid var(--border);
    border-radius: 6px; padding: 6px 12px; font-size: 12px; cursor: pointer;
  }
  button:hover { border-color: var(--accent); color: #fff; }
  button.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
  .sketch-frame { background: #f6f7f4; border-radius: 10px; padding: 10px; overflow: hidden; }
  .sketch-frame svg { width: 100%; height: auto; display: block; }
  .ux-shell {
    max-width: 440px; margin: 0 auto; padding: 18px; border-radius: 18px;
    border: 2px solid #334155; position: relative;
  }
  .ux-screen {
    background: #dfe4dc; color: #111827; border-radius: 8px; padding: 16px;
    border: 2px solid #1e293b; min-height: 170px; font-family: ui-monospace, monospace;
  }
  .ux-screen.oled { background: #090d14; color: #e2e8f0; border-color: #334155; }
  .ux-controls { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; justify-content: center; }
  .led-dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 6px; vertical-align: middle; }
  pre {
    background: #090c10; border: 1px solid var(--border); border-radius: 8px;
    padding: 14px; overflow: auto; max-height: 320px; font-size: 12px; color: #cbd5e1;
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>${escapeHtml(spec.meta.name)}</h1>
      <div class="sub">${escapeHtml(spec.meta.subtitle)} · OhMyHardware 独立硬件产品对齐书（内置 Three.js WebGL 引擎） · 更新于 ${escapeHtml(spec.meta.updatedAt)}</div>
    </div>
    <div>
      <button class="primary" onclick="downloadSpecJson()">下载 ProductSpec JSON</button>
    </div>
  </header>

  <div class="kpis">
    <div class="kpi"><div class="kpi-label">整机三围 (W×H×T)</div><div class="kpi-val mono">${metrics.outerWidthMm} × ${metrics.outerHeightMm} × ${metrics.outerThicknessMm} mm</div></div>
    <div class="kpi"><div class="kpi-label">预估整机重量</div><div class="kpi-val mono">${metrics.estimatedWeightG} g</div></div>
    <div class="kpi"><div class="kpi-label">预估 BOM / 天花板</div><div class="kpi-val mono">¥${metrics.bomMinCny}~${metrics.bomMaxCny} / ¥${metrics.bomCeilingCny}</div></div>
    <div class="kpi"><div class="kpi-label">Z 轴叠层利用率</div><div class="kpi-val mono">${metrics.zUtilizationPercent}% (${metrics.maxStackupThicknessMm}/${metrics.internalCavityThicknessMm}mm)</div></div>
    <div class="kpi"><div class="kpi-label">屏占比 / 电池占比</div><div class="kpi-val mono">${metrics.screenAreaRatioPercent}% / ${metrics.batteryVolumeRatioPercent}%</div></div>
  </div>

  <div class="grid-2" style="margin-bottom:22px;">
    <section style="margin:0;">
      <h2>交互式 Three.js 3D 外壳与爆炸图 <span class="sub">拖拽 360° 旋转 · 滚轮缩放</span></h2>
      <div class="viewer-box">
        <div class="viewer-stage">
          <div class="cam-bar" id="camBar">
            <button type="button" class="cam-btn active" data-cam="iso">等轴</button>
            <button type="button" class="cam-btn" data-cam="front">正</button>
            <button type="button" class="cam-btn" data-cam="back">背</button>
            <button type="button" class="cam-btn" data-cam="left">左</button>
            <button type="button" class="cam-btn" data-cam="right">右</button>
            <button type="button" class="cam-btn" data-cam="top">顶</button>
            <button type="button" class="cam-btn" data-cam="bottom">底</button>
          </div>
          <div id="threeMount" style="width:100%;height:100%;">
            <canvas id="canvas3d" width="540" height="390" style="width:100%;height:100%;display:block;cursor:grab;"></canvas>
          </div>
        </div>
        <div class="viewer-toolbar">
          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
            <label style="display:flex;align-items:center;gap:6px;">爆炸展开: <input id="explodeRange" type="range" min="0" max="100" value="0" /> <span id="explodeVal" class="mono">0%</span></label>
            <label style="display:flex;align-items:center;gap:4px;"><input id="xrayCheck" type="checkbox" /> X 光透视</label>
          </div>
          <button type="button" onclick="resetView()">重置视角</button>
        </div>
      </div>
    </section>

    <section style="margin:0;">
      <h2>
        <span>手绘工程概念图 (Engine A)</span>
        <span class="tab-bar">
          <button type="button" class="tab-btn active" id="tabSketchFaces" onclick="switchSketchTab('faces')">接口分面详图 (${spec.interfaces.length})</button>
          <button type="button" class="tab-btn" id="tabSketchIso" onclick="switchSketchTab('iso')">等轴测概念稿</button>
        </span>
      </h2>
      <div class="sketch-frame" id="sketchFacesPane">${embeddedFaceSheetSvg}</div>
      <div class="sketch-frame" id="sketchIsoPane" style="display:none;">${embeddedPrimarySvg}</div>
    </section>
  </div>

  <section>
    <h2>可交互屏幕 UX 模拟器 <span class="sub">点击下方实体按键体验状态切换</span></h2>
    <div id="uxMount"></div>
  </section>

  <section>
    <h2>01. 想法与场景对齐</h2>
    <p><strong>核心使用场景：</strong>${escapeHtml(spec.idea.scenario)}</p>
    <p><strong>目标人群：</strong>${escapeHtml(spec.idea.targetAudience)} · <strong>形态：</strong>${escapeHtml(spec.idea.formFactor)}</p>
    <p><strong>价值主张：</strong>${escapeHtml(spec.idea.valueProposition)}</p>
    <ul>${spec.idea.painPoints.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>
  </section>

  <section>
    <h2>02. 市场调研与成本倒推 <span class="sub">目标零售价 ${escapeHtml(spec.market.pricing.currency)}${spec.market.pricing.targetRetailPrice} · 毛利率 ${spec.market.pricing.targetMarginPercent}% → BOM 上限 ${escapeHtml(spec.market.pricing.currency)}${metrics.bomCeilingCny}</span></h2>
    ${
      spec.market.skipped
        ? '<p class="sub">已跳过市场调研阶段</p>'
        : `<table><thead><tr><th>竞品名称</th><th>尺寸</th><th>售价区间</th><th>核心卖点</th><th>用户槽点</th></tr></thead><tbody>${competitorRows}</tbody></table>
           <div class="grid-2" style="margin-top:16px;">
             <div><strong>做减法：</strong><ul>${spec.market.differentiation.subtractions.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul></div>
             <div><strong>差异化亮点：</strong><ul>${spec.market.differentiation.coreAdvantages.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul></div>
           </div>`
    }
  </section>

  <section>
    <h2>03. 物理体积块与空间干涉检查（非 EDA）</h2>
    ${clearanceHtml}
    <table style="margin-top:12px;">
      <thead><tr><th>模块名称</th><th>类别</th><th>尺寸 (W×H×T)</th><th>PCB 坐标 / 层级</th><th>重量</th><th>预估成本</th></tr></thead>
      <tbody>${blockRows}</tbody>
    </table>
  </section>

  <section>
    <h2>04. 物理接口与开孔清单</h2>
    <table>
      <thead><tr><th>接口名称</th><th>类型</th><th>所在面</th><th>偏移坐标</th><th>开孔尺寸</th><th>绑定方式</th></tr></thead>
      <tbody>${interfaceRows}</tbody>
    </table>
  </section>

  <section>
    <h2>05. 完整 ProductSpec JSON (Single Source of Truth)</h2>
    <pre id="specJsonPre"></pre>
  </section>
</div>

<script>${STANDALONE_THREE_VIEWER_JS}</script>
<script>
const SPEC = ${specJsonSafe};
document.getElementById('specJsonPre').textContent = JSON.stringify(SPEC, null, 2);

function downloadSpecJson() {
  const blob = new Blob([JSON.stringify(SPEC, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (SPEC.meta.id || 'product-spec') + '.json';
  a.click();
}

window.switchSketchTab = function(tab) {
  const facesPane = document.getElementById('sketchFacesPane');
  const isoPane = document.getElementById('sketchIsoPane');
  const btnFaces = document.getElementById('tabSketchFaces');
  const btnIso = document.getElementById('tabSketchIso');
  if (tab === 'faces') {
    facesPane.style.display = 'block';
    isoPane.style.display = 'none';
    btnFaces.classList.add('active');
    btnIso.classList.remove('active');
  } else {
    facesPane.style.display = 'none';
    isoPane.style.display = 'block';
    btnFaces.classList.remove('active');
    btnIso.classList.add('active');
  }
};

// --- Mount Real Embedded Three.js WebGL Viewer (with automatic 2D Canvas fallback if WebGL unavailable) ---
(function init3D() {
  const mountEl = document.getElementById('threeMount');
  const explodeInput = document.getElementById('explodeRange');
  const explodeVal = document.getElementById('explodeVal');
  const xrayInput = document.getElementById('xrayCheck');
  const camBtns = Array.from(document.querySelectorAll('#camBar .cam-btn'));

  const threeApi = typeof window.mountOhMyHardwareThreeViewer === 'function'
    ? window.mountOhMyHardwareThreeViewer(mountEl, SPEC)
    : null;

  if (threeApi) {
    explodeInput.addEventListener('input', () => {
      explodeVal.textContent = explodeInput.value + '%';
      threeApi.setExploded(Number(explodeInput.value) / 100);
    });
    xrayInput.addEventListener('change', () => {
      threeApi.setXray(xrayInput.checked);
    });
    camBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        camBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        threeApi.setCameraPreset(btn.getAttribute('data-cam') || 'iso');
      });
    });
    window.resetView = function() {
      explodeInput.value = '0';
      explodeVal.textContent = '0%';
      xrayInput.checked = false;
      camBtns.forEach(b => b.classList.toggle('active', b.getAttribute('data-cam') === 'iso'));
      threeApi.reset();
    };
    return;
  }

  // Fallback 2D canvas projection only if browser disables WebGL completely
  const canvas = document.getElementById('canvas3d');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let yaw = -0.55, pitch = 0.38, dragging = false, lx = 0, ly = 0;

  window.resetView = function() { yaw = -0.55; pitch = 0.38; explodeInput.value = '0'; explodeVal.textContent = '0%'; xrayInput.checked = false; draw(); };
  canvas.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; });
  window.addEventListener('pointerup', () => { dragging = false; });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    yaw += (e.clientX - lx) * 0.01;
    pitch = Math.max(-1.2, Math.min(1.2, pitch + (e.clientY - ly) * 0.01));
    lx = e.clientX; ly = e.clientY;
    draw();
  });
  explodeInput.addEventListener('input', () => { explodeVal.textContent = explodeInput.value + '%'; draw(); });
  xrayInput.addEventListener('change', draw);

  function project(x, y, z) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = x * cy - z * sy;
    const z1 = x * sy + z * cy;
    const y2 = y * cp - z1 * sp;
    const z2 = y * sp + z1 * cp;
    const s = 420 / (190 + z2);
    return { x: canvas.width / 2 + x1 * s, y: canvas.height / 2 - y2 * s, z: z2 };
  }
  function makeBox(cx, cy, cz, w, h, d, fill, stroke, alpha) {
    const hw = w/2, hh = h/2, hd = d/2;
    const v = [
      [cx-hw, cy-hh, cz-hd], [cx+hw, cy-hh, cz-hd], [cx+hw, cy+hh, cz-hd], [cx-hw, cy+hh, cz-hd],
      [cx-hw, cy-hh, cz+hd], [cx+hw, cy-hh, cz+hd], [cx+hw, cy+hh, cz+hd], [cx-hw, cy+hh, cz+hd],
    ].map(p => project(p[0], p[1], p[2]));
    return [[4,5,6,7],[0,3,2,1],[3,7,6,2],[0,1,5,4],[1,2,6,5],[0,4,7,3]].map(idx => {
      const pts = idx.map(i => v[i]);
      return { pts, avgZ: pts.reduce((a, p) => a + p.z, 0) / 4, fill, stroke, alpha };
    });
  }
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const ex = Number(explodeInput.value) / 100;
    const xray = xrayInput.checked;
    const enc = SPEC.enclosure;
    const pcb = SPEC.pcb;
    const scale = 120 / Math.max(enc.widthMm, enc.heightMm, 60);
    const W = enc.widthMm * scale, H = enc.heightMm * scale, T = enc.thicknessMm * scale;
    const shellAlpha = xray ? 0.22 : 0.92;
    let polys = [];
    polys = polys.concat(makeBox(0, 0, -T*0.25 - ex*44, W, H, T*0.5, enc.secondaryColor, '#0f172a', shellAlpha));
    polys = polys.concat(makeBox(0, 0, 0, pcb.widthMm*scale, pcb.heightMm*scale, Math.max(2, pcb.thicknessMm*scale), pcb.color, '#064e3b', 0.95));
    polys = polys.concat(makeBox(0, 0, T*0.25 + ex*42, W, H, T*0.5, enc.primaryColor, '#1e293b', shellAlpha));
    polys.sort((a, b) => b.avgZ - a.avgZ);
    polys.forEach(f => {
      ctx.save(); ctx.globalAlpha = f.alpha; ctx.beginPath();
      ctx.moveTo(f.pts[0].x, f.pts[0].y);
      for (let i = 1; i < f.pts.length; i++) ctx.lineTo(f.pts[i].x, f.pts[i].y);
      ctx.closePath(); ctx.fillStyle = f.fill; ctx.fill(); ctx.strokeStyle = f.stroke; ctx.stroke(); ctx.restore();
    });
  }
  draw();
})();

// --- Interactive Screen UX Simulator ---
(function initUX() {
  let activeId = SPEC.ux.screen.activeScreenId;
  let ledMode = SPEC.ux.led.mode;
  const mount = document.getElementById('uxMount');

  function renderUx() {
    const screens = SPEC.ux.screen.screens || [];
    const cur = screens.find(s => s.id === activeId) || screens[0];
    if (!cur) { mount.innerHTML = '<p>暂无屏幕状态</p>'; return; }
    const isOled = SPEC.ux.screen.displayType === 'oled';
    const ledColor = ledMode === 'off' ? '#475569' : SPEC.ux.led.color;

    mount.innerHTML = \`
      <div class="ux-shell" style="background:\${SPEC.enclosure.primaryColor};">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;font-size:12px;color:#94a3b8;">
          <span><strong>\${SPEC.meta.name}</strong> · \${SPEC.ux.screen.displayType.toUpperCase()}</span>
          <span><span class="led-dot" style="background:\${ledColor};"></span>LED: \${ledMode}</span>
        </div>
        <div class="ux-screen \${isOled ? 'oled' : ''}">
          <div style="font-size:11px;opacity:0.75;">\${cur.title}</div>
          <div style="font-size:11px;opacity:0.6;margin-bottom:10px;">\${cur.subtitle}</div>
          <div style="font-size:34px;font-weight:700;line-height:1.1;">\${cur.primaryValue}<span style="font-size:15px;margin-left:4px;">\${cur.unit}</span></div>
          <div style="display:flex;gap:16px;margin-top:12px;font-size:12px;">
            \${(cur.secondaryMetrics || []).map(m => '<div><span style="opacity:0.65;">'+m.label+': </span><strong>'+m.value+'</strong></div>').join('')}
          </div>
          \${cur.listItems ? '<ul style="margin:10px 0 0;padding-left:18px;font-size:12px;">'+cur.listItems.map(i => '<li>'+i+'</li>').join('')+'</ul>' : ''}
          <div style="margin-top:12px;padding-top:8px;border-top:1px dashed currentColor;font-size:11px;opacity:0.7;">\${cur.footerHint}</div>
        </div>
        <div class="ux-controls">
          \${(SPEC.ux.controls || []).map(c => '<button class="primary" onclick="uxPress(\\''+c.id+'\\',\\'click\\')">点击：'+c.name+'</button>').join('')}
          <button onclick="uxPress('next-manual','long-press')">长按切换 LED</button>
        </div>
      </div>\`;
  }

  window.uxPress = function(ctrlId, trigger) {
    const screens = SPEC.ux.screen.screens || [];
    const idx = Math.max(0, screens.findIndex(s => s.id === activeId));
    if (trigger === 'long-press') {
      ledMode = ledMode === 'solid' ? 'blink' : ledMode === 'blink' ? 'off' : 'solid';
    } else if (screens.length > 0) {
      activeId = screens[(idx + 1) % screens.length].id;
    }
    renderUx();
  };
  renderUx();
})();
</script>
</body>
</html>`;
}

export function triggerHtmlReportDownload(spec: ProductSpec, roughSvgMarkup?: string): string {
  const html = buildStandaloneHtmlReport(spec, roughSvgMarkup);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${spec.meta.id || 'ohmyhardware-report'}-alignment-book.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return html;
}
