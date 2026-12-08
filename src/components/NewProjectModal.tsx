import { useState } from 'react';
import { FilePlus2, Loader2, Sparkles, X } from 'lucide-react';
import type { AiChannelConfig, EnclosureStyle, FormFactor, ProductSpec, WorkspaceMode } from '../types/spec';
import { createBlankSpec } from '../utils/specFactory';
import { generateSpecFromIdea } from '../services/aiService';

interface NewProjectModalProps {
  open: boolean;
  aiConfig?: AiChannelConfig;
  onClose: () => void;
  onCreateProject: (spec: ProductSpec, startMode: WorkspaceMode, sourceLabel: string) => void;
}

const IDEA_STARTERS = [
  {
    name: 'DeskFocus 番茄钟',
    prompt: '磁吸桌面番茄钟，带侧边编码旋钮、OLED 屏幕和提醒震动马达，鹅卵石圆润造型，目标售价 149',
    formFactor: 'desktop' as FormFactor,
    style: 'pebble-capsule' as EnclosureStyle,
    price: 149,
  },
  {
    name: 'TrailTag 徒步气象牌',
    prompt: '可挂背包的便携墨水屏海拔温湿度牌，带物理拨动开关与挂绳孔，鼠尾草绿，目标售价 179',
    formFactor: 'wearable' as FormFactor,
    style: 'split-shell' as EnclosureStyle,
    price: 179,
  },
  {
    name: 'MacroPad Nano',
    prompt: '桌面阳极氧化深空灰铝壳快捷旋钮控制盒，带 OLED 状态屏和编码器旋钮，目标售价 259',
    formFactor: 'desktop' as FormFactor,
    style: 'chamfer-box' as EnclosureStyle,
    price: 259,
  },
];

export function NewProjectModal({ open, aiConfig, onClose, onCreateProject }: NewProjectModalProps) {
  const [createMode, setCreateMode] = useState<'idea' | 'blank'>('idea');
  const [name, setName] = useState('');
  const [ideaPrompt, setIdeaPrompt] = useState('');
  const [formFactor, setFormFactor] = useState<FormFactor>('desktop');
  const [style, setStyle] = useState<EnclosureStyle>('split-shell');
  const [targetRetailPrice, setTargetRetailPrice] = useState<number>(199);
  const [targetMarginPercent, setTargetMarginPercent] = useState<number>(65);
  const [startMode, setStartMode] = useState<WorkspaceMode>('pro');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setError('请先填写项目名称');
      return;
    }
    setError(null);

    const payload = {
      name: name.trim(),
      ideaPrompt: ideaPrompt.trim(),
      formFactor,
      style,
      targetRetailPrice,
      targetMarginPercent,
      mode: createMode,
    };

    if (createMode === 'blank') {
      const blankSpec = createBlankSpec(payload);
      onCreateProject(blankSpec, startMode, '空白底稿');
      setName('');
      setIdeaPrompt('');
      onClose();
      return;
    }

    setBusy(true);
    try {
      const { spec, model } = await generateSpecFromIdea(payload, aiConfig);
      const sourceLabel =
        aiConfig?.provider === 'built-in-modelbest'
          ? `面壁 ModelBest (${model})`
          : aiConfig?.provider === 'openai-compatible'
            ? `外部模型 (${model})`
            : `Google Gemini (${model})`;
      onCreateProject(spec, startMode, sourceLabel);
      setName('');
      setIdeaPrompt('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI 生成方案失败，请重试');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="新建硬件想法项目"
    >
      <div className="w-full max-w-xl bg-[#151921] border border-[#262E3D] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#262E3D] bg-[#11151C]">
          <div>
            <h2 className="text-base font-semibold text-slate-100">新建硬件想法项目</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              由内置 Google Gemini 实时生成结构、模块、竞品与 3D 方案，或创建干净空白底稿从零定义
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="关闭新建项目弹窗"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1C222D] disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Creation Mode Switch */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#0E1116] border border-[#262E3D]">
            <button
              type="button"
              disabled={busy}
              onClick={() => setCreateMode('idea')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-md font-medium transition-colors ${
                createMode === 'idea'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Gemini AI 一句话生成完整方案</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setCreateMode('blank')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-md font-medium transition-colors ${
                createMode === 'blank'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>从零开始空白底稿</span>
            </button>
          </div>

          {createMode === 'idea' && (
            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400">或点选灵感模板快速填入：</div>
              <div className="grid grid-cols-3 gap-1.5">
                {IDEA_STARTERS.map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setName(s.name);
                      setIdeaPrompt(s.prompt);
                      setFormFactor(s.formFactor);
                      setStyle(s.style);
                      setTargetRetailPrice(s.price);
                      setError(null);
                    }}
                    className="p-2 rounded bg-[#0E1116] hover:bg-[#1C222D] border border-[#262E3D] text-left transition-colors disabled:opacity-50"
                  >
                    <div className="font-medium text-slate-100 truncate">{s.name}</div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">{s.prompt}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Project Name */}
          <label className="block space-y-1">
            <span className="text-slate-200 font-medium">项目名称 *</span>
            <input
              type="text"
              disabled={busy}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="例如：DeskFocus 番茄钟 / PocketSynth Mini"
              className="w-full bg-[#0E1116] border border-[#262E3D] rounded-md px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </label>

          {/* Idea Prompt */}
          <label className="block space-y-1">
            <span className="text-slate-200 font-medium">
              {createMode === 'idea'
                ? '一句话硬件想法描述（Gemini 将实时推导场景、竞品、模块、接口与 UX 屏）'
                : '核心场景备注（可选）'}
            </span>
            <textarea
              rows={3}
              disabled={busy}
              value={ideaPrompt}
              onChange={(e) => setIdeaPrompt(e.target.value)}
              placeholder="例如：磁吸桌面番茄钟，带编码旋钮和 OLED 屏幕，鹅卵石圆润造型，目标售价 149 元..."
              className="w-full bg-[#0E1116] border border-[#262E3D] rounded-md px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 leading-relaxed"
            />
          </label>

          {/* Form Factor & Enclosure Style */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="text-slate-300 font-medium">握持 / 摆放形态</span>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    { id: 'desktop', label: '桌面摆件' },
                    { id: 'handheld', label: '便携掌上' },
                    { id: 'wearable', label: '随身穿戴' },
                    { id: 'wall-mounted', label: '磁吸壁挂' },
                  ] as Array<{ id: FormFactor; label: string }>
                ).map((ff) => (
                  <button
                    key={ff.id}
                    type="button"
                    disabled={busy}
                    onClick={() => setFormFactor(ff.id)}
                    className={`py-1.5 rounded border transition-colors ${
                      formFactor === ff.id
                        ? 'bg-blue-600/20 border-blue-500 text-blue-200 font-medium'
                        : 'bg-[#0E1116] border-[#262E3D] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {ff.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-slate-300 font-medium">初始外壳造型</span>
              <div className="grid grid-cols-1 gap-1">
                {(
                  [
                    { id: 'split-shell', label: '分体上下壳拼色' },
                    { id: 'chamfer-box', label: '方正倒角块感' },
                    { id: 'pebble-capsule', label: '鹅卵石圆润胶囊' },
                  ] as Array<{ id: EnclosureStyle; label: string }>
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    disabled={busy}
                    onClick={() => setStyle(st.id)}
                    className={`py-1 px-2 rounded border text-left transition-colors ${
                      style === st.id
                        ? 'bg-blue-600/20 border-blue-500 text-blue-200 font-medium'
                        : 'bg-[#0E1116] border-[#262E3D] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Pricing & Entry Workspace Mode */}
          <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-[#262E3D]">
            <label className="space-y-1">
              <span className="text-slate-400">目标零售价 (¥)</span>
              <input
                type="number"
                min={19}
                disabled={busy}
                value={targetRetailPrice}
                onChange={(e) => setTargetRetailPrice(Math.max(19, Number(e.target.value)))}
                className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2.5 py-1.5 font-mono-tabular text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">期望毛利率 (%)</span>
              <input
                type="number"
                min={10}
                max={90}
                disabled={busy}
                value={targetMarginPercent}
                onChange={(e) => setTargetMarginPercent(Math.min(90, Math.max(10, Number(e.target.value))))}
                className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2.5 py-1.5 font-mono-tabular text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">创建后进入</span>
              <select
                disabled={busy}
                value={startMode}
                onChange={(e) => setStartMode(e.target.value as WorkspaceMode)}
                className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2 py-1.5 text-slate-100"
              >
                <option value="pro">专业模式 · 步骤 1</option>
                <option value="vibe">快速模式 (Vibe)</option>
              </select>
            </label>
          </div>

          {error && (
            <div
              role="alert"
              className="text-red-300 bg-red-500/10 border border-red-500/35 rounded px-3 py-2 leading-relaxed"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="px-3.5 py-2 rounded-md bg-[#1C222D] border border-[#262E3D] text-slate-300 hover:text-white disabled:opacity-40"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-medium"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {busy
                  ? 'Gemini 正在构思整机方案...'
                  : createMode === 'idea'
                    ? 'Gemini 生成并打开'
                    : '创建空白项目'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
