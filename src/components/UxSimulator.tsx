import { useState } from 'react';
import { Lightbulb, RotateCcw, RotateCw, Smartphone } from 'lucide-react';
import type { ControlTrigger, ProductSpec } from '../types/spec';

interface UxSimulatorProps {
  spec: ProductSpec;
  onTriggerControl: (controlId: string, trigger: ControlTrigger) => void;
  onSelectScreen: (screenId: string) => void;
  eventLog: string[];
  compact?: boolean;
}

export function UxSimulator({
  spec,
  onTriggerControl,
  onSelectScreen,
  eventLog,
  compact = false,
}: UxSimulatorProps) {
  const [pressedId, setPressedId] = useState<string | null>(null);
  const { enclosure, ux } = spec;
  const screens = ux.screen.screens;
  const activeScreen = screens.find((s) => s.id === ux.screen.activeScreenId) || screens[0];
  const isOled = ux.screen.displayType === 'oled';

  const triggerWithFeedback = (controlId: string, trigger: ControlTrigger) => {
    setPressedId(`${controlId}-${trigger}`);
    onTriggerControl(controlId, trigger);
    window.setTimeout(() => setPressedId(null), 180);
  };

  const aspectRatio = Math.max(0.75, Math.min(2.1, enclosure.widthMm / Math.max(20, enclosure.heightMm)));
  const shellWidthPx = compact
    ? Math.round(Math.min(220, Math.max(165, 140 * aspectRatio)))
    : Math.round(Math.min(430, Math.max(280, 245 * aspectRatio)));
  const shellHeightPx = Math.round(shellWidthPx / aspectRatio);

  const rightControls = ux.controls.filter((c) => c.face === 'right');
  const topControls = ux.controls.filter((c) => c.face === 'top');
  const leftControls = ux.controls.filter((c) => c.face === 'left');
  const frontControls = ux.controls.filter((c) => c.face === 'front');

  const ledActiveColor = ux.led.enabled ? ux.led.color : '#334155';

  return (
    <div className="flex flex-col w-full h-full bg-[#0D1219] overflow-hidden" data-testid="ux-simulator">
      {/* Header Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b border-[#262E3D] bg-[#151921] text-xs ${
          compact ? 'px-2.5 py-1.5' : 'px-4 py-2'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Smartphone className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          <span className="font-medium text-slate-100 whitespace-nowrap">
            {compact ? 'UX 模拟' : '操作交互与屏幕 UX 模拟器'}
          </span>
          {!compact && (
            <>
              <span className="text-slate-500">·</span>
              <span className="font-mono-tabular text-slate-400">
                {ux.screen.displayType.toUpperCase()} {ux.screen.widthPx}×{ux.screen.heightPx}px
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto max-w-full">
          {screens.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectScreen(s.id)}
              className={`px-2 py-1 rounded text-[11px] transition-colors whitespace-nowrap ${
                activeScreen?.id === s.id
                  ? 'bg-blue-600 text-white font-medium'
                  : 'bg-[#1C222D] text-slate-400 hover:text-slate-100'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main Interactive Device Stage (use my-auto instead of justify-center to avoid top-clipping in short panes) */}
      <div
        className={`flex-1 min-h-0 blueprint-grid flex flex-col items-center overflow-y-auto overflow-x-hidden ${
          compact ? 'px-3 py-2 gap-2' : 'p-6 gap-5'
        }`}
      >
        <div className="relative flex items-center justify-center my-auto">
          {/* Top-face Virtual Hardware Controls */}
          {topControls.length > 0 && (
            <div className="absolute -top-8 left-1/2 -translate-x-1/2 flex items-center gap-3 z-10">
              {topControls.map((ctrl) => (
                <button
                  key={ctrl.id}
                  type="button"
                  onClick={() => triggerWithFeedback(ctrl.id, 'click')}
                  style={{ backgroundColor: ctrl.color || enclosure.accentColor }}
                  className={`px-3 py-1 rounded-t-md text-[11px] font-medium text-white shadow transition-transform cursor-pointer whitespace-nowrap ${
                    pressedId === `${ctrl.id}-click` ? 'translate-y-0.5' : ''
                  }`}
                >
                  {ctrl.name}
                </button>
              ))}
            </div>
          )}

          {/* Left-face Virtual Hardware Controls */}
          {leftControls.length > 0 && (
            <div className="absolute -left-24 top-1/2 -translate-y-1/2 flex flex-col gap-2 z-10">
              {leftControls.map((ctrl) => (
                <button
                  key={ctrl.id}
                  type="button"
                  onClick={() => triggerWithFeedback(ctrl.id, 'click')}
                  style={{ backgroundColor: ctrl.color || enclosure.accentColor }}
                  className="px-2.5 py-2 rounded-l-md text-[11px] font-medium text-white shadow whitespace-nowrap cursor-pointer"
                >
                  {ctrl.name}
                </button>
              ))}
            </div>
          )}

          {/* Parametric Hardware Shell Frame */}
          <div
            style={{
              width: `${shellWidthPx}px`,
              minHeight: `${Math.max(compact ? 150 : 220, shellHeightPx)}px`,
              backgroundColor: enclosure.primaryColor,
              borderRadius:
                enclosure.style === 'pebble-capsule'
                  ? compact
                    ? '24px'
                    : '36px'
                  : enclosure.style === 'chamfer-box'
                    ? '12px'
                    : compact
                      ? '16px'
                      : '22px',
            }}
            className={`relative border-2 border-slate-700/70 shadow-2xl flex flex-col justify-between transition-all ${
              compact ? 'p-3' : 'p-5'
            }`}
          >
            {/* Top Bezel Brand & LED Indicator */}
            <div className="flex items-center justify-between mb-2.5 px-1">
              <span className="text-[11px] font-mono-tabular font-semibold text-slate-700/80 tracking-wide">
                {spec.meta.name}
              </span>
              <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular text-slate-700">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full border border-black/20"
                  style={{
                    backgroundColor: ledActiveColor,
                    boxShadow: ux.led.enabled ? `0 0 8px ${ledActiveColor}` : 'none',
                  }}
                />
                <span>LED: {ux.led.mode}</span>
              </div>
            </div>

            {/* Active Screen Display */}
            {activeScreen ? (
              <div
                data-testid="ux-active-screen"
                data-screen-id={activeScreen.id}
                className={`flex-1 rounded-lg border-2 p-4 flex flex-col justify-between transition-colors ${
                  isOled
                    ? 'bg-[#090D14] text-slate-100 border-slate-700'
                    : 'bg-[#DFE4DC] text-slate-900 border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono-tabular opacity-75">
                    <span>{activeScreen.title}</span>
                    <span>{activeScreen.name}</span>
                  </div>
                  <div className="text-[11px] opacity-65 mt-0.5">{activeScreen.subtitle}</div>
                </div>

                <div className="my-3 flex items-end justify-between gap-3">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-4xl font-bold font-mono-tabular leading-none tracking-tight">
                      {activeScreen.primaryValue}
                    </span>
                    <span
                      className="text-sm font-mono-tabular font-semibold"
                      style={{ color: isOled ? '#60A5FA' : enclosure.accentColor }}
                    >
                      {activeScreen.unit}
                    </span>
                  </div>

                  {/* Mini Sparkline for chart layout */}
                  {activeScreen.chartPoints && activeScreen.chartPoints.length > 1 && (
                    <svg viewBox="0 0 120 44" className="w-28 h-11 shrink-0" aria-hidden="true">
                      <polyline
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        points={activeScreen.chartPoints
                          .map((pt, idx, arr) => {
                            const min = Math.min(...arr);
                            const max = Math.max(...arr) || min + 1;
                            const x = (idx / (arr.length - 1)) * 114 + 3;
                            const y = 40 - ((pt - min) / Math.max(0.1, max - min)) * 34;
                            return `${x},${y}`;
                          })
                          .join(' ')}
                      />
                    </svg>
                  )}
                </div>

                {/* Todo List for calendar layout */}
                {activeScreen.listItems && activeScreen.listItems.length > 0 && (
                  <ul className="space-y-1 mb-2 text-[11px] font-mono-tabular">
                    {activeScreen.listItems.map((item, i) => (
                      <li key={i} className="truncate">
                        {item}
                      </li>
                    ))}
                  </ul>
                )}

                {/* Secondary metrics row */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-current/20 text-[11px]">
                  {activeScreen.secondaryMetrics.slice(0, 3).map((m, i) => (
                    <div key={i}>
                      <div className="opacity-60 text-[10px]">{m.label}</div>
                      <div className="font-mono-tabular font-semibold">{m.value}</div>
                    </div>
                  ))}
                </div>

                <div className="mt-2 pt-1.5 border-t border-dashed border-current/25 text-[10px] opacity-70 truncate">
                  {activeScreen.footerHint}
                </div>
              </div>
            ) : (
              <div className="flex-1 rounded-lg bg-slate-800 text-slate-400 flex items-center justify-center text-xs">
                请至少定义一个屏幕状态页
              </div>
            )}

            {/* Front controls if any */}
            {frontControls.length > 0 && (
              <div className="mt-2.5 flex items-center justify-end gap-2">
                {frontControls.map((ctrl) => (
                  <button
                    key={ctrl.id}
                    type="button"
                    onClick={() => triggerWithFeedback(ctrl.id, 'click')}
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900/15 hover:bg-slate-900/25 text-slate-800 text-[11px] font-medium cursor-pointer"
                  >
                    <Lightbulb className="w-3 h-3" />
                    <span>测试 {ctrl.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right-face Virtual Hardware Buttons / Rotary Knobs */}
          {rightControls.length > 0 && (
            <div className="ml-2 flex flex-col gap-2.5 z-10">
              {rightControls.map((ctrl) => (
                <div key={ctrl.id} className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => triggerWithFeedback(ctrl.id, 'click')}
                    style={{ backgroundColor: ctrl.color || enclosure.accentColor }}
                    className={`px-3 py-2.5 rounded-r-lg text-xs font-medium text-white shadow-lg transition-transform cursor-pointer whitespace-nowrap ${
                      pressedId === `${ctrl.id}-click` ? '-translate-x-1 scale-95' : 'hover:brightness-110'
                    }`}
                  >
                    点击 · {ctrl.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerWithFeedback(ctrl.id, 'long-press')}
                    className="px-2.5 py-1 rounded bg-[#1C222D] hover:bg-[#262E3D] border border-[#334155] text-[11px] text-slate-200 whitespace-nowrap cursor-pointer"
                  >
                    长按 2s
                  </button>
                  {ctrl.type === 'knob' && (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        aria-label={`逆时针旋转 ${ctrl.name}`}
                        onClick={() => triggerWithFeedback(ctrl.id, 'rotate-ccw')}
                        className="flex-1 flex items-center justify-center py-1 rounded bg-[#1C222D] border border-[#334155] text-slate-300 hover:text-white"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`顺时针旋转 ${ctrl.name}`}
                        onClick={() => triggerWithFeedback(ctrl.id, 'rotate-cw')}
                        className="flex-1 flex items-center justify-center py-1 rounded bg-[#1C222D] border border-[#334155] text-slate-300 hover:text-white"
                      >
                        <RotateCw className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live Interaction Event Feed */}
        {compact ? (
          <div className="w-full max-w-md bg-[#151921]/90 border border-[#262E3D] rounded px-2.5 py-1 text-[10px] font-mono-tabular text-slate-300 truncate shrink-0">
            {eventLog[0] || '点击右侧实体键验证状态机切换'}
          </div>
        ) : (
          <div className="w-full max-w-xl bg-[#151921] border border-[#262E3D] rounded-lg p-3">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-200">物理交互映射与实时事件记录</span>
              <span className="text-slate-400">点击右侧实体键验证状态机切换</span>
            </div>
            <div className="space-y-1 text-[11px] font-mono-tabular text-slate-300 max-h-20 overflow-y-auto">
              {eventLog.length === 0 ? (
                <div className="text-slate-500">尚未触发按键事件 — 试着点击设备旁的实体按钮或旋钮</div>
              ) : (
                eventLog.slice(0, 5).map((entry, idx) => (
                  <div key={idx} className="truncate">
                    {entry}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
