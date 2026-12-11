import type { AiChannelConfig, CompetitorItem, ProductSpec } from '../types/spec';
import type { DeepPartial } from '../utils/specPatch';
import type { NewProjectInput } from '../utils/specFactory';
import type { AgentTraceStep, DesignCandidateBranch } from '../utils/specKernel';

export type { AgentTraceStep, DesignCandidateBranch };

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export const DEFAULT_AI_CONFIG: AiChannelConfig = {
  provider: 'built-in-gemini',
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gemini-4-hydrogen',
  imageBaseUrl: 'https://api.openai.com/v1/images/generations',
  imageApiKey: '',
  imageModel: 'gpt-image-1',
};

const STORAGE_KEY = 'ohmyhardware_ai_config_v2';
const LEGACY_STORAGE_KEY = 'protoalign_ai_config_v2';

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface GeminiServerStatus {
  configured: boolean;
  model: string;
}

export function loadAiConfig(): AiChannelConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return DEFAULT_AI_CONFIG;
    return { ...DEFAULT_AI_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_AI_CONFIG;
  }
}

export function saveAiConfig(cfg: AiChannelConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchGeminiServerStatus(): Promise<GeminiServerStatus> {
  try {
    const res = await fetch('/api/gemini/status');
    if (!res.ok) return { configured: false, model: 'gemini-4-hydrogen' };
    return (await res.json()) as GeminiServerStatus;
  } catch {
    return { configured: false, model: 'gemini-4-hydrogen' };
  }
}

export interface AiServerStatus {
  gemini: {
    configured: boolean;
    model: string;
  };
  modelbest: {
    configured: boolean;
    baseUrl: string;
    defaultModel: string;
    models: string[];
  };
}

export async function fetchAiServerStatus(): Promise<AiServerStatus> {
  try {
    const res = await fetch('/api/ai/status');
    if (!res.ok) {
      return {
        gemini: { configured: false, model: 'gemini-4-hydrogen' },
        modelbest: {
          configured: false,
          baseUrl: 'https://api.modelbest.cn/v1',
          defaultModel: 'MiniCPM-V-4.7-35B-A3B',
          models: ['MiniCPM-V-4.7-35B-A3B', 'MiniCPM5-15B-A2.5B', 'MiniCPM-V-4.7-1B'],
        },
      };
    }
    return (await res.json()) as AiServerStatus;
  } catch {
    return {
      gemini: { configured: false, model: 'gemini-4-hydrogen' },
      modelbest: {
        configured: false,
        baseUrl: 'https://api.modelbest.cn/v1',
        defaultModel: 'MiniCPM-V-4.7-35B-A3B',
        models: ['MiniCPM-V-4.7-35B-A3B', 'MiniCPM5-15B-A2.5B', 'MiniCPM-V-4.7-1B'],
      },
    };
  }
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw.trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function callExternalBrowserLlm(
  config: AiChannelConfig,
  systemPrompt: string,
  userPrompt: string,
): Promise<string> {
  if (!config.apiKey.trim()) {
    throw new Error('未填写外部接口 Token');
  }

  if (config.provider === 'anthropic') {
    const base = config.baseUrl.replace(/\/$/, '') || 'https://api.anthropic.com/v1';
    const res = await fetch(`${base}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: 1400,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic API HTTP ${res.status}`);
    const data = await res.json();
    return data?.content?.[0]?.text ?? '';
  }

  const base = config.baseUrl.replace(/\/$/, '');
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`外部 LLM API HTTP ${res.status}`);
  const data = await res.json();
  return data?.choices?.[0]?.message?.content ?? '';
}

/**
 * Generates a full ProductSpec from a new hardware idea via the active server AI provider (Gemini or ModelBest/OpenAI-compatible).
 */
export async function generateSpecFromIdea(
  input: NewProjectInput,
  config?: AiChannelConfig,
): Promise<{ spec: ProductSpec; model: string }> {
  const useOpenAi =
    config?.provider === 'built-in-modelbest' ||
    (config?.provider === 'openai-compatible' && Boolean(config.apiKey.trim()));

  if (useOpenAi && config) {
    const res = await fetch('/api/openai/idea-to-spec', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...input,
        provider: config.provider,
        baseUrl: config.baseUrl,
        apiKey: config.provider === 'built-in-modelbest' ? '' : config.apiKey,
        model: config.model,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        typeof data.error === 'string' ? data.error : `方案生成失败 (HTTP ${res.status})`,
      );
    }
    return {
      spec: data.spec as ProductSpec,
      model: String(data.model || config.model || 'MiniCPM-V-4.7-35B-A3B'),
    };
  }

  const res = await fetch('/api/gemini/idea-to-spec', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string' ? data.error : `Gemini 生成失败 (HTTP ${res.status})`,
    );
  }
  return {
    spec: data.spec as ProductSpec,
    model: String(data.model || 'gemini-4-hydrogen'),
  };
}

export async function generateSpecFromIdeaWithGemini(
  input: NewProjectInput,
): Promise<{ spec: ProductSpec; model: string }> {
  return generateSpecFromIdea(input);
}

export interface SpecChatResponse {
  patch: DeepPartial<ProductSpec>;
  reply: string;
  usedLiveApi: boolean;
  model: string;
  agentTrace?: AgentTraceStep[];
  candidates?: DesignCandidateBranch[];
  clearance?: {
    passed: boolean;
    errorCount: number;
    warningCount: number;
  };
}

function parseServerDesignChatResponse(data: Record<string, unknown>, fallbackModel: string): SpecChatResponse {
  return {
    patch: (data.patch ?? {}) as DeepPartial<ProductSpec>,
    reply: String(data.reply ?? '已通过 AI 架构师与几何内核更新产品定义。'),
    usedLiveApi: true,
    model: String(data.model || fallbackModel),
    agentTrace: Array.isArray(data.agentTrace) ? (data.agentTrace as AgentTraceStep[]) : undefined,
    candidates: Array.isArray(data.candidates)
      ? (data.candidates as DesignCandidateBranch[])
      : undefined,
    clearance:
      data.clearance && typeof data.clearance === 'object'
        ? (data.clearance as SpecChatResponse['clearance'])
        : undefined,
  };
}

export async function runDesignChatTurn(
  prompt: string,
  spec: ProductSpec,
  config: AiChannelConfig,
  history: ChatTurn[] = [],
): Promise<SpecChatResponse> {
  // Server-side OpenAI-compatible ReAct + Geometry Kernel (ModelBest or custom OpenAI)
  if (
    config.provider === 'built-in-modelbest' ||
    (config.provider === 'openai-compatible' && config.apiKey.trim())
  ) {
    const res = await fetch('/api/openai/design-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: config.provider,
        baseUrl: config.baseUrl,
        apiKey: config.provider === 'built-in-modelbest' ? '' : config.apiKey,
        model: config.model,
        prompt,
        spec,
        history: history.slice(-6),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(
        typeof data.error === 'string'
          ? data.error
          : `面壁/OpenAI 对话调用失败 (HTTP ${res.status})`,
      );
    }
    return parseServerDesignChatResponse(data, config.model || 'MiniCPM-V-4.7-35B-A3B');
  }

  // Default primary channel: Server-side Google Gemini (zero config)
  if (config.provider === 'built-in-gemini' || !config.apiKey.trim()) {
    const res = await fetch('/api/gemini/design-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, spec, history: history.slice(-6) }),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(
        typeof data.error === 'string' ? data.error : `Gemini 对话调用失败 (HTTP ${res.status})`,
      );
    }
    return parseServerDesignChatResponse(data, 'gemini-4-hydrogen');
  }

  // Optional custom Anthropic browser-direct provider
  const systemPrompt = `你是 OhMyHardware 硬件产品定义与工业设计架构师。根据用户的自然语言需求，输出一个 JSON 对象，格式为：
{ "reply": "中文说明你做了哪些产品定义与结构调整", "patch": { ...只包含需要修改的 ProductSpec 子字段... } }
严禁加入任何电路走线/网表字段，只关注外形尺寸、外壳风格、物理模块、接口开孔、市场定位或 UX 屏幕页面。`;

  const text = await callExternalBrowserLlm(
    config,
    systemPrompt,
    `当前 ProductSpec 摘要：\n${JSON.stringify({
      meta: spec.meta,
      enclosure: spec.enclosure,
      pcb: { widthMm: spec.pcb.widthMm, heightMm: spec.pcb.heightMm },
      blocks: spec.blocks,
      interfaces: spec.interfaces,
    })}\n\n用户指令：${prompt}`,
  );
  const parsed = extractJsonObject(text);
  if (!parsed || typeof parsed.patch !== 'object' || parsed.patch === null) {
    throw new Error('外部模型返回格式不是合法 JSON 补丁');
  }
  return {
    patch: parsed.patch as DeepPartial<ProductSpec>,
    reply: typeof parsed.reply === 'string' ? parsed.reply : '已通过自定义外部模型完成更新。',
    usedLiveApi: true,
    model: config.model,
  };
}

export interface MarketResearchResult {
  competitors: CompetitorItem[];
  subtractions: string[];
  coreAdvantages: string[];
  groundingSources: GroundingSource[];
  usedLiveApi: boolean;
  model: string;
}

export async function autoFillMarketResearch(
  spec: ProductSpec,
  config: AiChannelConfig,
): Promise<MarketResearchResult> {
  if (
    config.provider === 'built-in-modelbest' ||
    (config.provider === 'openai-compatible' && config.apiKey.trim())
  ) {
    const res = await fetch('/api/openai/market-research', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: config.provider,
        baseUrl: config.baseUrl,
        apiKey: config.provider === 'built-in-modelbest' ? '' : config.apiKey,
        model: config.model,
        spec,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        typeof data.error === 'string' ? data.error : `面壁/OpenAI 竞品调研失败 (HTTP ${res.status})`,
      );
    }
    return {
      competitors: Array.isArray(data.competitors) ? (data.competitors as CompetitorItem[]) : [],
      subtractions: Array.isArray(data.subtractions) ? (data.subtractions as string[]) : [],
      coreAdvantages: Array.isArray(data.coreAdvantages) ? (data.coreAdvantages as string[]) : [],
      groundingSources: [],
      usedLiveApi: true,
      model: String(data.model || config.model || 'MiniCPM-V-4.7-35B-A3B'),
    };
  }

  if (config.provider === 'built-in-gemini' || !config.apiKey.trim()) {
    const res = await fetch('/api/gemini/market-research', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ spec }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(typeof data.error === 'string' ? data.error : `Gemini 联网调研失败 (HTTP ${res.status})`);
    }
    return {
      competitors: Array.isArray(data.competitors) ? (data.competitors as CompetitorItem[]) : [],
      subtractions: Array.isArray(data.subtractions) ? (data.subtractions as string[]) : [],
      coreAdvantages: Array.isArray(data.coreAdvantages) ? (data.coreAdvantages as string[]) : [],
      groundingSources: Array.isArray(data.groundingSources)
        ? (data.groundingSources as GroundingSource[])
        : [],
      usedLiveApi: true,
      model: String(data.model || 'gemini-4-hydrogen'),
    };
  }

  const text = await callExternalBrowserLlm(
    config,
    '你是硬件产品经理。请返回纯 JSON：{ "competitors": [{ "id": "c1", "name": "...", "dimensions": "WxHxT mm", "priceRange": "¥...", "highlights": "...", "painPoints": "...", "isOpenSource": false }], "subtractions": ["..."], "coreAdvantages": ["..."] }',
    `产品名称：${spec.meta.name} (${spec.meta.subtitle})\n场景：${spec.idea.scenario}\n形态：${spec.idea.formFactor}\n目标售价：${spec.market.pricing.currency}${spec.market.pricing.targetRetailPrice}`,
  );
  const parsed = extractJsonObject(text);
  if (!parsed || !Array.isArray(parsed.competitors)) {
    throw new Error('外部模型未返回合法竞品 JSON');
  }
  return {
    competitors: parsed.competitors as CompetitorItem[],
    subtractions: Array.isArray(parsed.subtractions) ? (parsed.subtractions as string[]) : [],
    coreAdvantages: Array.isArray(parsed.coreAdvantages) ? (parsed.coreAdvantages as string[]) : [],
    groundingSources: [],
    usedLiveApi: true,
    model: config.model,
  };
}

export interface EngineBRenderResult {
  imageDataUrl: string;
  usedLiveApi: boolean;
  caption: string;
}

/**
 * Engine B: Takes the exact Engine A lineart or 3D viewport Base64 screenshot + style prompt,
 * calls the user's configured external image API if present, or renders a local studio marker composition sheet.
 */
export async function generateEngineBConceptRender(
  referenceBase64: string,
  stylePrompt: string,
  spec: ProductSpec,
  config: AiChannelConfig,
): Promise<EngineBRenderResult> {
  const key = config.imageApiKey.trim();

  if (key && config.imageBaseUrl.trim()) {
    const fullPrompt = `Industrial design concept rendering based on exact product proportions (${spec.enclosure.widthMm}x${spec.enclosure.heightMm}x${spec.enclosure.thicknessMm}mm, ${spec.enclosure.style}, primary color ${spec.enclosure.primaryColor}, accent ${spec.enclosure.accentColor}). Style: ${stylePrompt}. Product: ${spec.meta.name} (${spec.meta.subtitle}).`;
    const res = await fetch(config.imageBaseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: config.imageModel || 'gpt-image-1',
        prompt: fullPrompt,
        n: 1,
        size: '1024x1024',
        response_format: 'b64_json',
      }),
    });
    if (!res.ok) {
      throw new Error(`外部生图 API 返回 HTTP ${res.status}`);
    }
    const data = await res.json();
    const b64 = data?.data?.[0]?.b64_json;
    const url = data?.data?.[0]?.url;
    if (b64) {
      return {
        imageDataUrl: `data:image/png;base64,${b64}`,
        usedLiveApi: true,
        caption: `已由外部生图 API (${config.imageModel}) 基于底图生成`,
      };
    }
    if (url) {
      return {
        imageDataUrl: url,
        usedLiveApi: true,
        caption: `已由外部生图 API (${config.imageModel}) 生成`,
      };
    }
  }

  const imgDataUrl = await synthesizeStudioMarkerRender(referenceBase64, stylePrompt, spec);
  return {
    imageDataUrl: imgDataUrl,
    usedLiveApi: false,
    caption: '已基于当前精确底图本地合成工业设计马克笔质感展板（如需外部文生图可在右上角 AI 设置中接入）',
  };
}

async function synthesizeStudioMarkerRender(
  referenceBase64: string,
  stylePrompt: string,
  spec: ProductSpec,
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 920;
  canvas.height = 580;
  const ctx = canvas.getContext('2d');
  if (!ctx) return referenceBase64;

  const isDarkStyle = /暗|黑|深|night|studio dark|cyber/i.test(stylePrompt);
  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  if (isDarkStyle) {
    grad.addColorStop(0, '#181e28');
    grad.addColorStop(0.55, '#12161f');
    grad.addColorStop(1, '#0b0e14');
  } else {
    grad.addColorStop(0, '#f4f0e8');
    grad.addColorStop(0.55, '#ebe5da');
    grad.addColorStop(1, '#dfd7ca');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.fillStyle = isDarkStyle ? 'rgba(59,130,246,0.12)' : 'rgba(232,93,47,0.10)';
  ctx.beginPath();
  ctx.moveTo(60, 420);
  ctx.lineTo(860, 355);
  ctx.lineTo(880, 465);
  ctx.lineTo(40, 495);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  await new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const pad = 54;
      const maxW = canvas.width - pad * 2;
      const maxH = canvas.height - pad * 2 - 40;
      const scale = Math.min(maxW / img.width, maxH / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      const dx = (canvas.width - dw) / 2;
      const dy = (canvas.height - dh) / 2 - 14;

      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetX = 12;
      ctx.shadowOffsetY = 20;
      ctx.globalCompositeOperation = isDarkStyle ? 'source-over' : 'multiply';
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();

      const rim = ctx.createRadialGradient(
        dx + dw * 0.3,
        dy + dh * 0.25,
        20,
        dx + dw * 0.4,
        dy + dh * 0.4,
        dw * 0.7,
      );
      rim.addColorStop(0, 'rgba(255,255,255,0.22)');
      rim.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rim;
      ctx.fillRect(dx, dy, dw, dh);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = referenceBase64;
  });

  ctx.fillStyle = isDarkStyle ? '#cbd5e1' : '#1e293b';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${spec.meta.name}  —  CONCEPT RENDER SHEET`, 38, canvas.height - 46);
  ctx.fillStyle = isDarkStyle ? '#94a3b8' : '#475569';
  ctx.font = '12px "JetBrains Mono", monospace';
  ctx.fillText(
    `${spec.enclosure.widthMm} × ${spec.enclosure.heightMm} × ${spec.enclosure.thicknessMm} mm  |  ${spec.enclosure.style}  |  Prompt: ${stylePrompt.slice(0, 52)}`,
    38,
    canvas.height - 22,
  );

  return canvas.toDataURL('image/png');
}
