import { useEffect, useState } from 'react';
import { Check, Copy, FolderSync, Globe, Play, Plug, Terminal, X } from 'lucide-react';
import type { AiChannelConfig, ProductSpec } from '../types/spec';
import { fetchAiServerStatus, type AiServerStatus } from '../services/aiService';
import { COMPANION_BRIDGE_SCRIPT, type LocalBridgeState, syncSpecToLocalFile } from '../services/localBridge';

interface AiMcpModalProps {
  open: boolean;
  onClose: () => void;
  spec: ProductSpec;
  aiConfig: AiChannelConfig;
  onSaveAiConfig: (cfg: AiChannelConfig) => void;
  webMcpSupported: boolean;
  webMcpTools: Array<{ name: string; description: string; readOnlyHint: boolean }>;
  onInvokeWebMcpTool: (name: string) => Promise<unknown>;
  bridgeState: LocalBridgeState;
  onConnectBridge: (endpoint: string) => void;
  onDisconnectBridge: () => void;
  onDispatchCli: (command: string, prompt: string) => void;
}

export function AiMcpModal({
  open,
  onClose,
  spec,
  aiConfig,
  onSaveAiConfig,
  webMcpSupported,
  webMcpTools,
  onInvokeWebMcpTool,
  bridgeState,
  onConnectBridge,
  onDisconnectBridge,
  onDispatchCli,
}: AiMcpModalProps) {
  const [tab, setTab] = useState<'llm' | 'webmcp' | 'bridge'>('llm');
  const [draft, setDraft] = useState<AiChannelConfig>(aiConfig);
  const [savedNotice, setSavedNotice] = useState(false);
  const [toolOutput, setToolOutput] = useState<string>('');
  const [endpointInput, setEndpointInput] = useState(bridgeState.endpoint);
  const [copiedScript, setCopiedScript] = useState(false);
  const [cliPrompt, setCliPrompt] = useState('分析当前 ProductSpec 的竞品差距并输出优化建议');
  const [fsSyncStatus, setFsSyncStatus] = useState<string>('');
  const [serverStatus, setServerStatus] = useState<AiServerStatus | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(aiConfig);
    fetchAiServerStatus().then(setServerStatus).catch(() => {});
  }, [open, aiConfig]);

  if (!open) return null;

  const handleSave = () => {
    onSaveAiConfig(draft);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(COMPANION_BRIDGE_SCRIPT);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleFsSync = async () => {
    try {
      const name = await syncSpecToLocalFile(spec);
      if (name) setFsSyncStatus(`已写入本地文件：${name}`);
      else setFsSyncStatus('当前浏览器不支持 File System Access API，可使用顶部「JSON 导出」保存');
    } catch {
      setFsSyncStatus('已取消本地文件选择');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="三通道 AI 与 MCP 开放生态配置"
    >
      <div className="w-full max-w-2xl bg-[#151921] border border-[#262E3D] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#262E3D] bg-[#11151C]">
          <div>
            <h2 className="text-base font-semibold text-slate-100">三通道 AI 接入与 MCP 开放生态</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              无 Key 离线状态下，所有手动编辑、3D 引擎、手绘引擎与 HTML 对齐书导出均 100% 可用
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置弹窗"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1C222D]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Channel Tabs */}
        <div className="flex border-b border-[#262E3D] bg-[#0E1116] px-4 pt-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => setTab('llm')}
            className={`flex items-center gap-1.5 px-3 py-2 border-b-2 transition-colors whitespace-nowrap ${
              tab === 'llm'
                ? 'border-blue-500 text-white font-medium'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>通道 1 · 浏览器直连 LLM / 生图</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('webmcp')}
            className={`flex items-center gap-1.5 px-3 py-2 border-b-2 transition-colors whitespace-nowrap ${
              tab === 'webmcp'
                ? 'border-blue-500 text-white font-medium'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Plug className="w-3.5 h-3.5" />
            <span>通道 2 · 原生 WebMCP ({webMcpTools.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('bridge')}
            className={`flex items-center gap-1.5 px-3 py-2 border-b-2 transition-colors whitespace-nowrap ${
              tab === 'bridge'
                ? 'border-blue-500 text-white font-medium'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>通道 3 · 本地 CLI 与 MCP 桥接</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 text-xs space-y-4">
          {tab === 'llm' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-lg bg-[#0E1116] border border-emerald-500/35 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-emerald-300">内置 Google Gemini</span>
                    <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-200">
                      {serverStatus ? (serverStatus.gemini.configured ? '服务端已就绪' : '未配置') : 'gemini-4-hydrogen'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    支持 ReAct 工具调用、ToT 分支与 Google Search 联网竞品调研。
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-[#0E1116] border border-blue-500/35 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-blue-300">内置面壁 ModelBest</span>
                    <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-200">
                      {serverStatus
                        ? serverStatus.modelbest.configured
                          ? '测试额度已就绪'
                          : '未配置'
                        : 'MiniCPM-V-4.7-35B-A3B'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    服务端直连 api.modelbest.cn，共享 ReAct 工具调用与几何求解内核。
                  </p>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-slate-300 font-medium">AI 通道模式</span>
                <select
                  aria-label="选择 AI 通道模式"
                  value={draft.provider}
                  onChange={(e) => {
                    const nextProvider = e.target.value as AiChannelConfig['provider'];
                    setDraft({
                      ...draft,
                      provider: nextProvider,
                      model:
                        nextProvider === 'built-in-modelbest'
                          ? draft.model && draft.model !== 'gemini-4-hydrogen' && !draft.model.startsWith('gpt-')
                            ? draft.model
                            : serverStatus?.modelbest.defaultModel || 'MiniCPM-V-4.7-35B-A3B'
                          : nextProvider === 'built-in-gemini'
                            ? 'gemini-4-hydrogen'
                            : draft.model,
                      baseUrl:
                        nextProvider === 'built-in-modelbest'
                          ? serverStatus?.modelbest.baseUrl || 'https://api.modelbest.cn/v1'
                          : draft.baseUrl,
                    });
                  }}
                  className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2.5 py-2 text-slate-100"
                >
                  <option value="built-in-gemini">内置 Google Gemini（默认 · gemini-4-hydrogen）</option>
                  <option value="built-in-modelbest">内置面壁 ModelBest（免费测试账号 · 服务端直连）</option>
                  <option value="openai-compatible">自定义外部 OpenAI 兼容接口（服务端代理 ReAct）</option>
                  <option value="anthropic">自定义外部 Anthropic 接口</option>
                </select>
              </label>

              {draft.provider === 'built-in-modelbest' && (
                <div className="space-y-2 pt-2 border-t border-[#262E3D]">
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">面壁 ModelBest 模型选择</span>
                    <select
                      aria-label="选择面壁模型"
                      value={draft.model || 'MiniCPM-V-4.7-35B-A3B'}
                      onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                      className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2.5 py-2 font-mono-tabular text-slate-100"
                    >
                      <option value="MiniCPM-V-4.7-35B-A3B">
                        MiniCPM-V-4.7-35B-A3B（推荐 · 35B MoE · 极速 Function Calling）
                      </option>
                      <option value="MiniCPM5-15B-A2.5B">
                        MiniCPM5-15B-A2.5B（15B MoE · 512K · 深度思考推理）
                      </option>
                      <option value="MiniCPM-V-4.7-1B">
                        MiniCPM-V-4.7-1B（1.3B 端侧轻量 · 极低延迟）
                      </option>
                    </select>
                  </label>
                  <div className="text-[11px] text-slate-400">
                    密钥已由服务端 <code className="text-slate-300">.env</code> 安全托管，无需在浏览器填写 Token。
                  </div>
                </div>
              )}

              {(draft.provider === 'openai-compatible' || draft.provider === 'anthropic') && (
                <div className="space-y-3 pt-2 border-t border-[#262E3D]">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-slate-300 font-medium">外部文本模型名</span>
                      <input
                        type="text"
                        value={draft.model}
                        onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                        placeholder="gpt-4o-mini / MiniCPM-V-4.7-35B-A3B"
                        className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2.5 py-2 font-mono-tabular text-slate-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-300 font-medium">外部接口 Base URL</span>
                      <input
                        type="text"
                        value={draft.baseUrl}
                        onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                        className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2.5 py-2 font-mono-tabular text-slate-100"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">外部自定义 Token（仅存本机浏览器）</span>
                    <input
                      type="password"
                      value={draft.apiKey}
                      onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                      placeholder="仅在切换为自定义外部接口时填写"
                      className="w-full bg-[#0E1116] border border-[#262E3D] rounded px-2.5 py-2 font-mono-tabular text-slate-100"
                    />
                  </label>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                {savedNotice && <span className="text-emerald-400">配置已保存至本机浏览器</span>}
                <button
                  type="button"
                  onClick={handleSave}
                  className="px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-medium"
                >
                  保存通道配置
                </button>
              </div>
            </div>
          )}

          {tab === 'webmcp' && (
            <div className="space-y-3.5">
              <div className="p-3 rounded-lg bg-[#0E1116] border border-[#262E3D] flex items-center justify-between">
                <div>
                  <div className="font-medium text-slate-200">
                    浏览器原生 WebMCP (`document.modelContext / navigator.modelContext`)
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {webMcpSupported
                      ? '已检测到原生 WebMCP 运行时，全部 6 个画布操控工具已自动注册暴露。'
                      : '当前浏览器尚未开启原生 modelContext 实验标志；已挂载兼容调试注册表 window.__ohMyHardwareMCP，随时可验证全部 6 个工具。'}
                  </div>
                </div>
                <span
                  className={`font-mono-tabular text-[11px] px-2 py-1 rounded border whitespace-nowrap ${
                    webMcpSupported
                      ? 'border-emerald-500/40 text-emerald-300 bg-emerald-500/10'
                      : 'border-slate-600 text-slate-300 bg-[#1C222D]'
                  }`}
                >
                  {webMcpSupported ? 'Native Ready' : 'Polyfill Ready'}
                </span>
              </div>

              <div className="space-y-2">
                {webMcpTools.map((tool) => (
                  <div
                    key={tool.name}
                    className="p-2.5 rounded-lg bg-[#0E1116] border border-[#262E3D] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <code className="font-mono-tabular font-semibold text-blue-300">{tool.name}</code>
                        <span className="text-[10px] text-slate-400">
                          · {tool.readOnlyHint ? '只读 (readOnlyHint: true)' : '可写操控 (readOnlyHint: false)'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{tool.description}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await onInvokeWebMcpTool(tool.name);
                        setToolOutput(
                          typeof res === 'string' ? res : JSON.stringify(res, null, 2).slice(0, 1200),
                        );
                      }}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#1C222D] hover:bg-[#262E3D] border border-[#262E3D] text-slate-200 whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3 h-3" />
                      <span>试调</span>
                    </button>
                  </div>
                ))}
              </div>

              {toolOutput && (
                <pre className="p-3 rounded bg-[#090C11] border border-[#262E3D] font-mono-tabular text-[11px] text-emerald-300 max-h-40 overflow-auto">
                  {toolOutput}
                </pre>
              )}
            </div>
          )}

          {tab === 'bridge' && (
            <div className="space-y-4">
              {/* Local WebSocket Bridge Connection */}
              <div className="p-3.5 rounded-lg bg-[#0E1116] border border-[#262E3D] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-200">本地回环 MCP 桥接服务</span>
                  <span
                    className={`font-mono-tabular text-[11px] ${
                      bridgeState.status === 'connected'
                        ? 'text-emerald-400'
                        : bridgeState.status === 'connecting'
                          ? 'text-amber-400'
                          : 'text-slate-400'
                    }`}
                  >
                    {bridgeState.status === 'connected'
                      ? '已在线连接'
                      : bridgeState.status === 'connecting'
                        ? '探测中...'
                        : '未连接（离线独立运行）'}
                  </span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={endpointInput}
                    onChange={(e) => setEndpointInput(e.target.value)}
                    aria-label="本地桥接 WebSocket 地址"
                    className="flex-1 bg-[#151921] border border-[#262E3D] rounded px-2.5 py-1.5 font-mono-tabular text-slate-100"
                  />
                  {bridgeState.status === 'connected' ? (
                    <button
                      type="button"
                      onClick={onDisconnectBridge}
                      className="px-3 py-1.5 rounded bg-red-500/20 border border-red-500/40 text-red-200"
                    >
                      断开
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onConnectBridge(endpointInput)}
                      className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium whitespace-nowrap"
                    >
                      探测并连接
                    </button>
                  )}
                </div>

                {bridgeState.lastMessage && (
                  <div className="text-[11px] text-slate-400">{bridgeState.lastMessage}</div>
                )}

                {bridgeState.status === 'connected' && bridgeState.detectedClis.length > 0 && (
                  <div className="pt-2 border-t border-[#262E3D] space-y-2">
                    <div className="text-slate-300 font-medium">已检测到的本机 CLI Agent</div>
                    <input
                      type="text"
                      value={cliPrompt}
                      onChange={(e) => setCliPrompt(e.target.value)}
                      className="w-full bg-[#151921] border border-[#262E3D] rounded px-2.5 py-1.5 text-slate-100"
                    />
                    <div className="flex flex-wrap gap-2">
                      {bridgeState.detectedClis.map((cli) => (
                        <button
                          key={cli.id}
                          type="button"
                          disabled={!cli.available}
                          onClick={() => onDispatchCli(cli.command, cliPrompt)}
                          className="px-2.5 py-1.5 rounded bg-[#1C222D] border border-[#262E3D] text-slate-200 disabled:opacity-40"
                        >
                          派发至 {cli.name} ({cli.available ? '可用' : '未安装'})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* File System Access API spec.json Sync */}
              <div className="p-3.5 rounded-lg bg-[#0E1116] border border-[#262E3D] flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-slate-200">本地 spec.json 文件直连同步</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    通过浏览器 File System Access API 将当前 ProductSpec 直接写入本地项目文件夹供外部 Agent 读写
                  </div>
                  {fsSyncStatus && <div className="text-[11px] text-blue-300 mt-1">{fsSyncStatus}</div>}
                </div>
                <button
                  type="button"
                  onClick={handleFsSync}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1C222D] hover:bg-[#262E3D] border border-[#262E3D] text-slate-100 whitespace-nowrap shrink-0"
                >
                  <FolderSync className="w-3.5 h-3.5" />
                  <span>同步 spec.json</span>
                </button>
              </div>

              {/* Minimal One-Click Copy Companion Bridge Script Guide */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-300">
                    一键复制本地伴侣桥接脚本（仅连接本地 CLI / 外部 MCP 客户端时按需运行）
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#1C222D] hover:bg-[#262E3D] border border-[#262E3D] text-slate-200 whitespace-nowrap"
                  >
                    {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedScript ? '已复制脚本' : '复制伴侣脚本'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded bg-[#090C11] border border-[#262E3D] font-mono-tabular text-[11px] text-slate-300 max-h-40 overflow-auto">
                  {COMPANION_BRIDGE_SCRIPT}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
