import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Send, Sliders, Sparkles } from 'lucide-react';
import type { AiChannelConfig, EnclosureStyle, ProductSpec, SurfaceFinish } from '../types/spec';
import {
  runDesignChatTurn,
  type AgentTraceStep,
  type ChatTurn,
  type DesignCandidateBranch,
} from '../services/aiService';
import type { DeepPartial } from '../utils/specPatch';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  trace?: AgentTraceStep[];
  candidates?: DesignCandidateBranch[];
  selectedCandidateId?: string;
  clearance?: {
    passed: boolean;
    errorCount: number;
    warningCount: number;
  };
}

interface VibePanelProps {
  spec: ProductSpec;
  aiConfig: AiChannelConfig;
  onApplyPatch: (patch: DeepPartial<ProductSpec>) => void;
  onSwitchToPro: () => void;
}

const QUICK_PROMPTS = [
  '改成圆润鹅卵石造型，厚度减到 11mm',
  '换深空灰阳极氧化金属外壳，点缀精密蓝',
  '升级 2000mAh 大电池并加一个顶部拨动开关',
  '尺寸调大到 96x58x15mm 并加一个 TF 卡槽',
];

export function VibePanel({ spec, aiConfig, onApplyPatch, onSwitchToPro }: VibePanelProps) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [showQuickPrompts, setShowQuickPrompts] = useState(false);
  const [quickTuneOpen, setQuickTuneOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `当前项目「${spec.meta.name}」。用一句话描述你想调整的外壳造型、三围尺寸、配色、电池、接口或屏幕页面，Gemini 将推演结构并同步刷新所有视口。`,
    },
  ]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, busy]);

  const handleSend = async (overrideText?: string) => {
    const prompt = (overrideText ?? input).trim();
    if (!prompt || busy) return;

    const history: ChatTurn[] = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: prompt }]);
    if (!overrideText) setInput('');
    setShowQuickPrompts(false);
    setBusy(true);

    try {
      const res = await runDesignChatTurn(prompt, spec, aiConfig, history);
      onApplyPatch(res.patch);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          trace: res.agentTrace,
          candidates: res.candidates,
          selectedCandidateId: res.candidates?.[0]?.id,
          clearance: res.clearance,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: `调用失败：${err instanceof Error ? err.message : '无法连接 AI 服务'}`,
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleSelectCandidate = (messageId: string, cand: DesignCandidateBranch) => {
    onApplyPatch(cand.patch);
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, selectedCandidateId: cand.id } : m)),
    );
  };

  const isInitialState = messages.length <= 1;

  return (
    <div className="flex flex-col h-full bg-[#151921] border-r border-[#262E3D] overflow-hidden">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-[#262E3D] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-100 truncate">AI 结构对话</h2>
          <p className="text-[11px] text-slate-400 mt-0.5 truncate">
            {aiConfig.provider === 'built-in-modelbest'
              ? `面壁 ModelBest (${aiConfig.model || 'MiniCPM-V-4.7-35B-A3B'})`
              : aiConfig.provider === 'built-in-gemini' || !aiConfig.apiKey
                ? '内置 Google Gemini (gemini-4-hydrogen)'
                : `自定义模型 · ${aiConfig.model}`}
          </p>
        </div>
        <button
          type="button"
          onClick={onSwitchToPro}
          className="text-[11px] text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0 px-2 py-1 rounded bg-[#1C222D] border border-[#262E3D]"
        >
          切入 Pro →
        </button>
      </div>

      {/* Chat History (Primary Dominant Space) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-2.5">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-lg px-3 py-2 text-xs leading-relaxed whitespace-pre-line ${
              m.role === 'user'
                ? 'bg-blue-600/20 border border-blue-500/35 text-blue-100 ml-5'
                : 'bg-[#1C222D] border border-[#262E3D] text-slate-200 mr-2 space-y-2'
            }`}
          >
            <div>{m.text}</div>

            {m.role === 'assistant' && m.trace && m.trace.length > 0 && (
              <div className="pt-1.5 border-t border-[#262E3D] space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>ReAct 推理轨迹 · {m.trace.length} 步</span>
                  {m.clearance && (
                    <span className={m.clearance.passed ? 'text-emerald-400' : 'text-amber-300'}>
                      {m.clearance.passed ? '0 处干涉' : `${m.clearance.errorCount} 处干涉`}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {m.trace.map((t, idx) => (
                    <span
                      key={`${m.id}-tr-${idx}`}
                      title={t.summary}
                      className="px-1.5 py-0.5 rounded bg-[#11151C] border border-[#262E3D] font-mono-tabular text-[10px] text-slate-300 truncate max-w-full"
                    >
                      {t.step}.{t.tool}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {m.role === 'assistant' && m.candidates && m.candidates.length > 0 && (
              <div className="pt-1.5 border-t border-[#262E3D] space-y-1.5">
                <div className="text-[10px] font-medium text-slate-400">
                  候选结构方案（ToT 权衡 · 点击切换）
                </div>
                <div className="space-y-1.5">
                  {m.candidates.map((cand) => {
                    const active = m.selectedCandidateId === cand.id;
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => handleSelectCandidate(m.id, cand)}
                        className={`w-full text-left rounded-md p-2 border transition-colors ${
                          active
                            ? 'bg-blue-600/15 border-blue-500/60 text-slate-100'
                            : 'bg-[#12161E] border-[#262E3D] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-medium truncate">{cand.title}</span>
                          <span
                            className={`text-[10px] font-mono-tabular shrink-0 ${
                              cand.clearancePassed ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {cand.clearancePassed ? '0 干涉' : `${cand.errorCount} 冲突`}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono-tabular mt-0.5">
                          {cand.enclosureSummary} · {cand.estimatedWeightG}g · ¥{cand.bomExactCny}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                          {cand.tradeoffs}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ))}

        {/* Empty-state inline Quick Prompts (auto-clears once conversation begins) */}
        {isInitialState && !busy && (
          <div className="pt-1 space-y-1.5">
            <div className="text-[11px] text-slate-400 flex items-center gap-1 px-0.5">
              <Sparkles className="w-3 h-3 text-blue-400" />
              <span>一键试改示例</span>
            </div>
            <div className="flex flex-col gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  className="text-left text-[11px] px-2.5 py-1.5 rounded-md bg-[#12161E] hover:bg-[#1C222D] text-slate-300 hover:text-white border border-[#262E3D] transition-colors leading-snug"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {busy && (
          <div className="rounded-lg px-3 py-2 text-xs bg-[#1C222D] border border-blue-500/30 text-blue-200 mr-2">
            {aiConfig.provider === 'built-in-modelbest'
              ? `面壁 ${aiConfig.model || 'MiniCPM-V-4.7-35B-A3B'} 正在推演产品结构与几何求解...`
              : 'AI 架构师正在推演产品结构与几何求解...'}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Expandable Quick Prompts Drawer (only when chatting) */}
      {!isInitialState && showQuickPrompts && (
        <div className="px-3 py-2 border-t border-[#262E3D] bg-[#12161E] space-y-1">
          <div className="text-[10px] text-slate-400 flex items-center justify-between">
            <span>常用结构调整示例</span>
            <button
              type="button"
              onClick={() => setShowQuickPrompts(false)}
              className="text-slate-500 hover:text-slate-200"
            >
              收起
            </button>
          </div>
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => handleSend(q)}
              className="w-full text-left text-[11px] px-2 py-1 rounded bg-[#1C222D] hover:bg-[#262E3D] text-slate-300 hover:text-white border border-[#262E3D] transition-colors truncate"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Natural Language Input Box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="p-2.5 border-t border-[#262E3D] bg-[#151921]"
      >
        <div className="flex items-center gap-1.5">
          {!isInitialState && (
            <button
              type="button"
              onClick={() => setShowQuickPrompts((v) => !v)}
              aria-label="展开或收起试改示例"
              title="试改示例"
              className={`p-2 rounded-md border transition-colors shrink-0 ${
                showQuickPrompts
                  ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                  : 'bg-[#0E1116] border-[#262E3D] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
            </button>
          )}
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="输入一句话修改产品设计"
            placeholder="描述形态、尺寸、配色或接口改动..."
            className="flex-1 min-w-0 bg-[#0E1116] border border-[#262E3D] rounded-md px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="发送修改指令"
            className="px-3 py-2 rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>应用</span>
          </button>
        </div>
      </form>

      {/* Collapsible Instant Enclosure Quick Sliders Accordion */}
      <div className="border-t border-[#262E3D] bg-[#11151C] text-xs">
        <button
          type="button"
          onClick={() => setQuickTuneOpen((v) => !v)}
          aria-expanded={quickTuneOpen}
          className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-slate-300 hover:text-white hover:bg-[#151A23] transition-colors"
        >
          <span className="flex items-center gap-1.5 font-medium">
            {quickTuneOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
            <Sliders className="w-3.5 h-3.5 text-slate-400" />
            <span>外观快捷微调</span>
          </span>
          <span className="font-mono-tabular text-[11px] text-slate-400">
            {spec.enclosure.widthMm}×{spec.enclosure.heightMm}×{spec.enclosure.thicknessMm}mm
          </span>
        </button>

        {quickTuneOpen && (
          <div className="px-3.5 pb-3 pt-1 space-y-2.5">
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'split-shell', label: '分体拼色' },
                  { id: 'chamfer-box', label: '方正倒角' },
                  { id: 'pebble-capsule', label: '鹅卵石' },
                ] as Array<{ id: EnclosureStyle; label: string }>
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() =>
                    onApplyPatch({
                      enclosure: {
                        style: st.id,
                        cornerRadiusMm:
                          st.id === 'pebble-capsule' ? 15 : st.id === 'chamfer-box' ? 4.5 : 7.5,
                      },
                    })
                  }
                  className={`py-1 rounded text-[11px] border transition-colors whitespace-nowrap ${
                    spec.enclosure.style === st.id
                      ? 'bg-blue-600/20 border-blue-500 text-blue-200 font-medium'
                      : 'bg-[#151921] border-[#262E3D] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="flex flex-col gap-0.5 text-[11px] text-slate-400">
                <span>宽 W (mm)</span>
                <input
                  type="number"
                  min={40}
                  max={200}
                  step={1}
                  value={spec.enclosure.widthMm}
                  onChange={(e) =>
                    onApplyPatch({ enclosure: { widthMm: Math.max(40, Number(e.target.value)) } })
                  }
                  className="bg-[#0E1116] border border-[#262E3D] rounded px-2 py-1 font-mono-tabular text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[11px] text-slate-400">
                <span>高 H (mm)</span>
                <input
                  type="number"
                  min={30}
                  max={150}
                  step={1}
                  value={spec.enclosure.heightMm}
                  onChange={(e) =>
                    onApplyPatch({ enclosure: { heightMm: Math.max(30, Number(e.target.value)) } })
                  }
                  className="bg-[#0E1116] border border-[#262E3D] rounded px-2 py-1 font-mono-tabular text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[11px] text-slate-400">
                <span>厚 T (mm)</span>
                <input
                  type="number"
                  min={7}
                  max={50}
                  step={0.5}
                  value={spec.enclosure.thicknessMm}
                  onChange={(e) =>
                    onApplyPatch({
                      enclosure: { thicknessMm: Math.max(7, Number(e.target.value)) },
                    })
                  }
                  className="bg-[#0E1116] border border-[#262E3D] rounded px-2 py-1 font-mono-tabular text-slate-100"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {[
                  { name: '暖白', primary: '#ECECE7', secondary: '#2B313B' },
                  { name: '深空灰', primary: '#252B36', secondary: '#14181F' },
                  { name: '鼠尾草', primary: '#D4E0D6', secondary: '#2E3D35' },
                  { name: '工业银', primary: '#CBD5E1', secondary: '#475569' },
                ].map((sw) => (
                  <button
                    key={sw.name}
                    type="button"
                    title={sw.name}
                    aria-label={`主壳配色 ${sw.name}`}
                    onClick={() =>
                      onApplyPatch({
                        enclosure: { primaryColor: sw.primary, secondaryColor: sw.secondary },
                      })
                    }
                    style={{ backgroundColor: sw.primary }}
                    className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                      spec.enclosure.primaryColor.toLowerCase() === sw.primary.toLowerCase()
                        ? 'border-blue-400 scale-110'
                        : 'border-slate-600'
                    }`}
                  />
                ))}
              </div>

              <select
                aria-label="表面工艺"
                value={spec.enclosure.finish}
                onChange={(e) =>
                  onApplyPatch({ enclosure: { finish: e.target.value as SurfaceFinish } })
                }
                className="bg-[#0E1116] border border-[#262E3D] rounded px-2 py-1 text-[11px] text-slate-200"
              >
                <option value="matte">细纹磨砂</option>
                <option value="anodized">阳极氧化铝</option>
                <option value="satin">丝缎半哑光</option>
              </select>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
