import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
  type Part,
} from '@google/genai';
import type { ProductSpec } from './src/types/spec.ts';
import { calculatePhysicalMetrics, checkPcbClearance } from './src/utils/geometryMetrics.ts';
import { sanitizeGeneratedSpec, type NewProjectInput } from './src/utils/specFactory.ts';
import {
  computeSpecPatch,
  executeKernelTool,
  generateConflictBranches,
  reconcileSpecGeometry,
  type AgentTraceStep,
} from './src/utils/specKernel.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';

const MODELBEST_BASE_URL = (process.env.MODELBEST_BASE_URL || 'https://api.modelbest.cn/v1').replace(
  /\/$/,
  '',
);
const MODELBEST_DEFAULT_MODEL = process.env.MODELBEST_DEFAULT_MODEL || 'MiniCPM-V-4.7-35B-A3B';
const MODELBEST_RECOMMENDED_MODELS = [
  'MiniCPM-V-4.7-35B-A3B',
  'MiniCPM5-15B-A2.5B',
  'MiniCPM-V-4.7-1B',
];

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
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

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403/i.test(msg)) {
    return {
      status: 403,
      message: 'Google Gemini API Key 无效或权限不足，请在 Settings > Secrets 面板检查您的 GEMINI_API_KEY。',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
    return {
      status: 429,
      message: 'Google Gemini API 触发频次或配额上限 (429)，请稍后重试或在 Settings > Secrets 面板切换计费 Key。',
    };
  }
  if (/NOT_FOUND|404/i.test(msg)) {
    return {
      status: 404,
      message: `请求的 Gemini 模型 (${GEMINI_MODEL}) 不可用：${msg}`,
    };
  }
  if (/503|UNAVAILABLE/i.test(msg)) {
    return {
      status: 503,
      message: 'Google Gemini 服务当前负载高峰 (503)，已自动重试仍繁忙，请几秒后重试。',
    };
  }
  return {
    status: 502,
    message: `Google Gemini 服务调用失败：${msg}`,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`TIMEOUT after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGeminiResilient(
  ai: GoogleGenAI,
  buildParams: (model: string) => Parameters<GoogleGenAI['models']['generateContent']>[0],
) {
  const attempts: Array<{ model: string; timeoutMs: number; delayBeforeMs: number }> = [
    { model: GEMINI_MODEL, timeoutMs: 28000, delayBeforeMs: 0 },
    { model: GEMINI_MODEL, timeoutMs: 28000, delayBeforeMs: 1500 },
    { model: GEMINI_FALLBACK_MODEL, timeoutMs: 25000, delayBeforeMs: 2500 },
  ];
  let lastErr: unknown;
  for (const attempt of attempts) {
    if (attempt.delayBeforeMs > 0) {
      await sleep(attempt.delayBeforeMs);
    }
    try {
      const response = await withTimeout(
        ai.models.generateContent(buildParams(attempt.model)),
        attempt.timeoutMs,
      );
      return { response, model: attempt.model };
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!/503|500|UNAVAILABLE|DEADLINE|TIMEOUT|timeout|ECONNRESET|429|RESOURCE_EXHAUSTED/i.test(msg)) {
        throw err;
      }
    }
  }
  throw lastErr;
}

const DESIGN_AGENT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'update_enclosure',
    description:
      'Update enclosure dimensions, style, finish, colors, or corner radius. Automatically recalculates PCB size, mounting holes, keepout zones, front LED bounds, display fit, and internal block clearances.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        widthMm: { type: Type.NUMBER, description: 'Outer width in mm (38-220)' },
        heightMm: { type: Type.NUMBER, description: 'Outer height in mm (30-180)' },
        thicknessMm: { type: Type.NUMBER, description: 'Outer thickness in mm (7-60)' },
        style: {
          type: Type.STRING,
          enum: ['split-shell', 'chamfer-box', 'pebble-capsule'],
          description: 'Enclosure silhouette style',
        },
        finish: {
          type: Type.STRING,
          enum: ['matte', 'anodized', 'satin'],
          description: 'Surface finish material',
        },
        primaryColor: { type: Type.STRING, description: '6-digit hex color e.g. #252B36' },
        secondaryColor: { type: Type.STRING, description: '6-digit hex bottom shell color' },
        accentColor: { type: Type.STRING, description: '6-digit hex accent color' },
        cornerRadiusMm: { type: Type.NUMBER, description: 'Corner radius in mm' },
        bevelMm: { type: Type.NUMBER, description: 'Edge bevel size in mm (0.4-3.2)' },
        zStrategy: {
          type: Type.STRING,
          enum: ['report-only', 'preserve-thickness', 'expand-enclosure'],
          description:
            'How to handle Z-stackup overflow: report-only to observe first, preserve-thickness to slim internals, or expand-enclosure to widen thickness.',
        },
      },
    },
  },
  {
    name: 'upsert_interface',
    description:
      'Add, update, move, or remove a physical port/interface/button/dial on an enclosure face without deleting existing untouched interfaces.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING, enum: ['add', 'update', 'remove'] },
        targetIdOrName: {
          type: Type.STRING,
          description: 'For update/remove: existing interface id, name substring, or type (e.g. "if-btn-page", "拨动开关", "右侧按键")',
        },
        name: { type: Type.STRING, description: 'Display name in Chinese, e.g. "Micro-HDMI 接口"' },
        type: {
          type: Type.STRING,
          enum: [
            'usb-c',
            'usb-a',
            'hdmi',
            'micro-hdmi',
            'rj45',
            'audio-35',
            'dc-jack',
            'sma',
            'tf-slot',
            'toggle-switch',
            'reset-pin',
            'pogo-pin',
            'mic-hole',
            'lanyard',
            'sensor-window',
            'button',
            'dial',
          ],
        },
        face: { type: Type.STRING, enum: ['front', 'back', 'left', 'right', 'top', 'bottom'] },
        anchor: {
          type: Type.STRING,
          enum: ['center', 'left', 'right', 'top', 'bottom', 'start', 'end'],
          description: 'Semantic placement along the face',
        },
        offsetXMm: { type: Type.NUMBER, description: 'Optional explicit offset along face primary axis in mm' },
        offsetYMm: { type: Type.NUMBER, description: 'Optional explicit offset along face secondary/Z axis in mm' },
        widthMm: { type: Type.NUMBER },
        heightMm: { type: Type.NUMBER },
        depthMm: { type: Type.NUMBER },
        syncUxControl: {
          type: Type.BOOLEAN,
          description: 'Set true when replacing button with dial or moving primary interactive control',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'upsert_block',
    description:
      'Add, upgrade, resize, or remove an internal hardware module (display, battery, mcu, sensor, audio speaker/motor, magnet) while keeping all other blocks intact and collision-free.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING, enum: ['add', 'update', 'remove'] },
        targetIdOrCategory: {
          type: Type.STRING,
          description: 'For update/remove: block id, name substring, or category (display/battery/mcu/sensor/audio/magnet)',
        },
        name: { type: Type.STRING, description: 'Chinese module name e.g. "2000mAh 锂电池", "1.3 寸 OLED 屏", "微型腔体扬声器"' },
        category: {
          type: Type.STRING,
          enum: ['display', 'battery', 'mcu', 'sensor', 'audio', 'magnet', 'other'],
        },
        widthMm: { type: Type.NUMBER },
        heightMm: { type: Type.NUMBER },
        thicknessMm: { type: Type.NUMBER },
        weightG: { type: Type.NUMBER },
        costCny: { type: Type.NUMBER },
        xMm: { type: Type.NUMBER },
        yMm: { type: Type.NUMBER },
        zLayer: { type: Type.STRING, enum: ['top-cover', 'pcb-top', 'pcb-bottom', 'bottom-cover'] },
        zStrategy: {
          type: Type.STRING,
          enum: ['report-only', 'preserve-thickness', 'expand-enclosure'],
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'update_ux_and_meta',
    description: 'Update screen display technology (e-ink/oled/lcd), LED indicator, retail pricing, or product metadata.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        displayType: { type: Type.STRING, enum: ['e-ink', 'oled', 'lcd'] },
        ledEnabled: { type: Type.BOOLEAN },
        ledColor: { type: Type.STRING },
        ledMode: { type: Type.STRING, enum: ['off', 'solid', 'blink'] },
        targetRetailPrice: { type: Type.NUMBER },
        name: { type: Type.STRING },
        subtitle: { type: Type.STRING },
      },
    },
  },
  {
    name: 'inspect_and_auto_repair',
    description:
      'Run the deterministic geometry solver to resolve any remaining XY wall/keepout collisions or Z-axis stackup overflows.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        strategy: {
          type: Type.STRING,
          enum: ['layout-only', 'slim-internals', 'expand-thickness'],
          description:
            'layout-only fixes XY bounds/overlaps without changing thickness; slim-internals slims battery/magnet to fit target enclosure thickness; expand-thickness increases enclosure thickness to fit current hardware.',
        },
      },
      required: ['strategy'],
    },
  },
];

interface OpenAiToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: OpenAiToolCall[];
  tool_call_id?: string;
  name?: string;
}

function toOpenAiSchema(node: unknown): Record<string, unknown> {
  if (!node || typeof node !== 'object') return {};
  const obj = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'type' && typeof v === 'string') {
      out.type = v.toLowerCase();
    } else if (k === 'properties' && v && typeof v === 'object') {
      const propsOut: Record<string, unknown> = {};
      for (const [pk, pv] of Object.entries(v as Record<string, unknown>)) {
        propsOut[pk] = toOpenAiSchema(pv);
      }
      out.properties = propsOut;
    } else if (k === 'items' && v && typeof v === 'object') {
      out.items = toOpenAiSchema(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

const OPENAI_DESIGN_AGENT_TOOLS = DESIGN_AGENT_TOOLS.map((tool) => ({
  type: 'function' as const,
  function: {
    name: tool.name,
    description: tool.description,
    parameters: toOpenAiSchema(tool.parameters),
  },
}));

function isAllowedCustomBaseUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol === 'https:') return true;
    if (
      u.protocol === 'http:' &&
      (u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '::1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function resolveOpenAiCompatibleTarget(body: Record<string, unknown> | undefined): {
  baseUrl: string;
  apiKey: string;
  model: string;
} | { errorStatus: number; errorMessage: string } {
  const provider = String(body?.provider ?? 'built-in-modelbest');
  if (provider === 'built-in-modelbest') {
    const apiKey = process.env.MODELBEST_API_KEY?.trim();
    if (!apiKey) {
      return {
        errorStatus: 503,
        errorMessage: '服务端尚未配置 MODELBEST_API_KEY，请检查本地 .env 配置后重试。',
      };
    }
    const requestedModel = String(body?.model ?? '').trim();
    const model =
      requestedModel && requestedModel !== GEMINI_MODEL ? requestedModel : MODELBEST_DEFAULT_MODEL;
    return {
      baseUrl: MODELBEST_BASE_URL,
      apiKey,
      model,
    };
  }

  const baseUrl = String(body?.baseUrl ?? '').trim().replace(/\/$/, '');
  const apiKey = String(body?.apiKey ?? '').trim();
  const model = String(body?.model ?? '').trim();
  if (!apiKey) {
    return { errorStatus: 400, errorMessage: '缺少外部兼容接口 API Key。' };
  }
  if (!baseUrl || !isAllowedCustomBaseUrl(baseUrl)) {
    return { errorStatus: 400, errorMessage: '外部兼容接口 Base URL 必须为 https 或本机回环地址。' };
  }
  if (!model) {
    return { errorStatus: 400, errorMessage: '请指定外部模型名称。' };
  }
  return { baseUrl, apiKey, model };
}

async function callOpenAiChatResilient(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: OpenAiMessage[];
  tools?: typeof OPENAI_DESIGN_AGENT_TOOLS;
  toolChoice?: 'auto' | 'none';
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<{ message: OpenAiMessage; model: string }> {
  const timeoutMs = params.timeoutMs ?? 28000;
  const attempts = [0, 1500];
  let lastErr: unknown;

  for (const delayMs of attempts) {
    if (delayMs > 0) await sleep(delayMs);
    try {
      const payload: Record<string, unknown> = {
        model: params.model,
        messages: params.messages,
        max_tokens: params.maxTokens ?? 1800,
      };
      if (params.tools && params.tools.length > 0) {
        payload.tools = params.tools;
        payload.tool_choice = params.toolChoice ?? 'auto';
      }
      const res = await withTimeout(
        fetch(`${params.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${params.apiKey}`,
            'User-Agent': 'OhMyHardware/1.0',
          },
          body: JSON.stringify(payload),
        }),
        timeoutMs,
      );
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const err = new Error(`HTTP ${res.status}: ${errText.slice(0, 240)}`);
        if (![429, 500, 502, 503, 504].includes(res.status)) {
          throw err;
        }
        lastErr = err;
        continue;
      }
      const data = (await res.json()) as {
        model?: string;
        choices?: Array<{ message?: OpenAiMessage }>;
      };
      const message = data?.choices?.[0]?.message;
      if (!message) {
        throw new Error('上游 OpenAI 兼容接口返回空 choices');
      }
      return {
        message,
        model: data.model || params.model,
      };
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!/429|500|502|503|504|TIMEOUT|timeout|ECONNRESET|fetch failed/i.test(msg)) {
        throw err;
      }
    }
  }
  throw lastErr;
}

function parseNewProjectInput(body: Record<string, unknown> | undefined): {
  input?: NewProjectInput;
  bomCeiling?: number;
  error?: string;
} {
  const name = String(body?.name ?? '').trim();
  if (!name) return { error: '请提供项目名称 (name)。' };
  const input: NewProjectInput = {
    name,
    ideaPrompt: String(body?.ideaPrompt ?? '').trim(),
    formFactor:
      body?.formFactor === 'handheld' ||
      body?.formFactor === 'desktop' ||
      body?.formFactor === 'wearable' ||
      body?.formFactor === 'wall-mounted'
        ? body.formFactor
        : 'desktop',
    style:
      body?.style === 'chamfer-box' ||
      body?.style === 'pebble-capsule' ||
      body?.style === 'split-shell'
        ? body.style
        : 'split-shell',
    targetRetailPrice: Number(body?.targetRetailPrice) || 199,
    targetMarginPercent: Number(body?.targetMarginPercent) || 65,
    mode: 'idea',
  };
  const bomCeiling = Math.round(input.targetRetailPrice * (1 - input.targetMarginPercent / 100));
  return { input, bomCeiling };
}

function buildIdeaSystemInstruction(bomCeiling: number): string {
  return `你是 OhMyHardware 首席硬件产品定义与工业设计架构师。
严格边界：绝对不要输出任何电路原理图连线、网表(Netlist)、走线(Routing)或 Gerber 内容；仅定义产品场景、市场对标、参数化外壳尺寸、核心硬件空间占位块(长×宽×厚 mm 与 BOM 预估)、外壳物理接口开孔与屏幕 UX 交互页。
请严格返回一个合法 JSON 对象，字段结构如下：
{
  "meta": { "name": "产品名", "subtitle": "16字以内中文定位副标题" },
  "idea": {
    "scenario": "具体使用场景描述(中文)",
    "targetAudience": "目标核心人群(中文)",
    "formFactor": "desktop|handheld|wearable|wall-mounted",
    "painPoints": ["痛点1", "痛点2", "痛点3"],
    "valueProposition": "一句话核心差异价值"
  },
  "market": {
    "competitors": [
      { "id": "c1", "name": "真实对标产品名", "dimensions": "长×宽×厚 mm", "priceRange": "¥区间", "highlights": "卖点", "painPoints": "槽点", "isOpenSource": false }
    ],
    "differentiation": {
      "subtractions": ["比竞品做的减法1", "减法2"],
      "coreAdvantages": ["核心差异优势1", "优势2"]
    }
  },
  "enclosure": {
    "widthMm": 82, "heightMm": 52, "thicknessMm": 14, "wallThicknessMm": 1.4,
    "style": "split-shell|chamfer-box|pebble-capsule",
    "primaryColor": "#十六进制主壳色", "secondaryColor": "#十六进制底壳色", "accentColor": "#十六进制点缀色",
    "finish": "matte|anodized|satin"
  },
  "blocks": [
    { "id": "blk-display", "name": "显示屏名称", "category": "display", "widthMm": 44, "heightMm": 28, "thicknessMm": 1.8, "weightG": 9, "costCny": 18, "zLayer": "top-cover", "color": "#1E293B" },
    { "id": "blk-mcu", "name": "主控芯片模组", "category": "mcu", "widthMm": 18, "heightMm": 15, "thicknessMm": 2.8, "weightG": 3.5, "costCny": 11, "zLayer": "pcb-top", "color": "#334155" },
    { "id": "blk-battery", "name": "锂电池包", "category": "battery", "widthMm": 36, "heightMm": 24, "thicknessMm": 4.2, "weightG": 16, "costCny": 10, "zLayer": "pcb-bottom", "color": "#64748B" }
  ],
  "interfaces": [
    { "id": "if-usbc", "name": "USB-C 充电口", "type": "usb-c", "face": "bottom", "offsetXMm": 0, "offsetYMm": 0, "widthMm": 9.2, "heightMm": 3.4, "depthMm": 7.2, "bindToPcbEdge": true },
    { "id": "if-main", "name": "核心操作件", "type": "button|dial|toggle-switch|tf-slot|lanyard|sensor-window|mic-hole|reset-pin|pogo-pin", "face": "right|left|top|bottom|front|back", "offsetXMm": 0, "offsetYMm": 0, "widthMm": 10, "heightMm": 4, "depthMm": 4, "bindToPcbEdge": true }
  ],
  "ux": {
    "controls": [
      { "id": "ctrl-1", "name": "控制件名", "type": "button|knob|touch", "face": "right", "offsetXMm": 0, "offsetYMm": 0, "color": "#3B82F6" }
    ],
    "led": { "enabled": true, "color": "#22C55E", "mode": "solid|blink|off" },
    "screen": {
      "displayType": "e-ink|oled|lcd",
      "screens": [
        { "id": "scr-1", "name": "页面名", "layout": "weather|chart|calendar|status", "title": "英文或中文标题", "subtitle": "副标题", "primaryValue": "主数值", "unit": "单位", "secondaryMetrics": [{"label":"项1","value":"值1"},{"label":"项2","value":"值2"}], "chartPoints": [18,22,25,21,26], "listItems": ["条目1","条目2"], "footerHint": "底部操作提示" }
      ]
    }
  }
}
确保 blocks 总 BOM 成本尽量贴近或低于 ¥${bomCeiling}，提供 3 个真实感强的竞品与 2~3 个贴合该产品功能的屏幕 UX 页面。`;
}

function buildIdeaUserPrompt(input: NewProjectInput, bomCeiling: number): string {
  return `请为以下全新硬件产品想法生成完整的 ProductSpec JSON：
产品名称：${input.name}
想法描述：${input.ideaPrompt || '一款兼顾工业美感与实用交互的智能便携/桌面硬件产品'}
偏好形态：${input.formFactor}
偏好外壳造型：${input.style}
目标零售价：¥${input.targetRetailPrice}，期望毛利率：${input.targetMarginPercent}%（建议 BOM 上限 ¥${bomCeiling}）`;
}

const DESIGN_SYSTEM_INSTRUCTION = `你是 OhMyHardware 首席硬件结构与工业设计架构师。
你的工作流程是「规划 → 调用结构工具 → 观测几何裁判反馈 → 如有干涉则自修复 → 给出实事求是的中文答复」：
1. 严禁出现任何电路原理图连线、网表(Netlist)、走线(Routing)或 Gerber 内容。
2. 禁止手写或覆写完整 JSON；凡涉及结构/尺寸/造型/模块/接口/UX 修改，必须调用对应的结构工具（可在同一轮并行调用多个工具，例如同时新增多个接口和模块）。
3. 每次调用工具后，工具会返回真实的 \`metrics\`、\`clearancePassed\`、\`errorCount\`、\`warningCount\` 与 \`issues\`：
   - 如果 \`errorCount > 0\`（例如 Z_OVERFLOW、WALL_COLLISION、BLOCK_OVERLAP），请在第 2 步继续调用 \`inspect_and_auto_repair\` 或针对性工具消解碰撞：
     * 若用户明确指定了目标厚度（如「厚度减到 11mm」），优先尝试 \`inspect_and_auto_repair(strategy: "slim-internals")\` 兼顾目标厚度，并在最终回复中客观说明已压缩的内部叠层余量；
     * 若用户要求「确保所有模块无干涉、厚度够用」或升级大电池/大器件，优先调用 \`inspect_and_auto_repair(strategy: "expand-thickness")\` 或 \`slim-internals\` 使 \`errorCount === 0\`。
4. 接口枚举必须严格使用标准工具枚举（如拨动开关是 \`toggle-switch\`，旋钮是 \`dial\`，Micro-HDMI 是 \`micro-hdmi\`）。
5. 最终答复必须用清晰简洁的中文，严格依据工具返回的最终真实尺寸、BOM、重量与 \`errorCount\` 如实说明，禁止在 \`errorCount > 0\` 时宣称“已无干涉”。`;

function buildDesignStateSnapshot(spec: ProductSpec) {
  const baseMetrics = calculatePhysicalMetrics(spec);
  const baseIssues = checkPcbClearance(spec);
  return {
    meta: { name: spec.meta?.name, subtitle: spec.meta?.subtitle },
    enclosure: spec.enclosure,
    pcb: {
      widthMm: spec.pcb.widthMm,
      heightMm: spec.pcb.heightMm,
      thicknessMm: spec.pcb.thicknessMm,
      mountingHoles: spec.pcb.mountingHoles,
      keepoutZones: spec.pcb.keepoutZones,
    },
    blocks: spec.blocks.map((b) => ({
      id: b.id,
      name: b.name,
      category: b.category,
      widthMm: b.widthMm,
      heightMm: b.heightMm,
      thicknessMm: b.thicknessMm,
      xMm: b.xMm,
      yMm: b.yMm,
      zLayer: b.zLayer,
    })),
    interfaces: spec.interfaces.map((i) => ({
      id: i.id,
      name: i.name,
      type: i.type,
      face: i.face,
      offsetXMm: i.offsetXMm,
      offsetYMm: i.offsetYMm,
      widthMm: i.widthMm,
      heightMm: i.heightMm,
    })),
    ux: {
      displayType: spec.ux?.screen?.displayType,
      led: spec.ux?.led,
      controls: spec.ux?.controls?.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type,
        face: c.face,
        offsetXMm: c.offsetXMm,
        offsetYMm: c.offsetYMm,
      })),
    },
    pricing: spec.market?.pricing,
    currentMetrics: {
      internalCavityThicknessMm: baseMetrics.internalCavityThicknessMm,
      maxStackupThicknessMm: baseMetrics.maxStackupThicknessMm,
      bomExactCny: baseMetrics.bomExactCny,
      bomCeilingCny: baseMetrics.bomCeilingCny,
      estimatedWeightG: baseMetrics.estimatedWeightG,
    },
    currentClearanceIssues: baseIssues.map((i) => ({
      severity: i.severity,
      code: i.code,
      title: i.title,
    })),
  };
}

function finalizeDesignChatTurn(
  origSpec: ProductSpec,
  workingSpec: ProductSpec,
  agentTrace: AgentTraceStep[],
  finalReply: string,
  usedModel: string,
  prompt: string,
) {
  let finalIssues = checkPcbClearance(workingSpec);
  let finalErrors = finalIssues.filter((i) => i.severity === 'error').length;
  if (agentTrace.length > 0 && finalErrors > 0) {
    const autoRepair = reconcileSpecGeometry(workingSpec, {
      syncPcbToEnclosure: true,
      zStrategy: 'preserve-thickness',
    });
    workingSpec = autoRepair.spec;
    finalIssues = checkPcbClearance(workingSpec);
    finalErrors = finalIssues.filter((i) => i.severity === 'error').length;
    agentTrace.push({
      step: agentTrace.length + 1,
      tool: 'kernel_safety_guard',
      summary: autoRepair.adjustments.join('；') || '执行几何兜底规整',
      errorCount: finalErrors,
      warningCount: finalIssues.filter((i) => i.severity === 'warning').length,
    });
  }

  const finalWarnings = finalIssues.filter((i) => i.severity === 'warning').length;
  const finalMetrics = calculatePhysicalMetrics(workingSpec);
  const patch = computeSpecPatch(origSpec, workingSpec);
  const candidates = generateConflictBranches(origSpec, workingSpec, prompt);

  let replyText = finalReply;
  if (!replyText) {
    const traceText = agentTrace.map((t) => `• ${t.summary}`).join('\n');
    replyText =
      agentTrace.length > 0
        ? `已完成结构推演与几何求解（ReAct ${agentTrace.length} 步）：\n${traceText}\n当前整机 ${finalMetrics.outerWidthMm}×${finalMetrics.outerHeightMm}×${finalMetrics.outerThicknessMm}mm，预估 ${finalMetrics.estimatedWeightG}g，BOM ¥${finalMetrics.bomExactCny}，${finalErrors === 0 ? '空间 0 处硬干涉' : `尚有 ${finalErrors} 处干涉待权衡`}。`
        : '已完成分析，当前结构参数无需变更。';
  }

  return {
    reply: replyText,
    patch,
    model: usedModel,
    agentTrace,
    candidates,
    clearance: {
      passed: finalErrors === 0,
      errorCount: finalErrors,
      warningCount: finalWarnings,
    },
  };
}

function buildMarketResearchPrompt(spec: ProductSpec): string {
  return `请调研以下硬件产品品类的真实在售竞品与开源硬件参考，并严格输出一个纯 JSON 对象（不要包含其他解释文字）：
产品名称：${spec.meta?.name ?? ''}
定位：${spec.meta?.subtitle ?? ''}
场景：${spec.idea?.scenario ?? ''}
形态：${spec.idea?.formFactor ?? ''}
当前尺寸：${spec.enclosure?.widthMm ?? 85} × ${spec.enclosure?.heightMm ?? 52} × ${spec.enclosure?.thicknessMm ?? 14} mm
目标零售价：${spec.market?.pricing?.currency ?? '¥'}${spec.market?.pricing?.targetRetailPrice ?? 199}

要求返回 JSON 格式：
{
  "competitors": [
    {
      "id": "comp-1",
      "name": "真实品牌与型号名",
      "dimensions": "近似长×宽×厚 mm",
      "priceRange": "真实售价区间如 ¥199 - ¥299",
      "highlights": "核心卖点",
      "painPoints": "真实用户常见槽点",
      "isOpenSource": false
    }
  ],
  "subtractions": ["比竞品做的减法1", "减法2"],
  "coreAdvantages": ["核心差异化优势1", "优势2"]
}
请给出 3~4 个真实竞品（可包含 1 个开源硬件方案）。`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // 1. Health & built-in AI providers readiness
  app.get('/api/gemini/status', (_req, res) => {
    res.json({
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      model: GEMINI_MODEL,
    });
  });

  app.get('/api/ai/status', (_req, res) => {
    res.json({
      gemini: {
        configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        model: GEMINI_MODEL,
      },
      modelbest: {
        configured: Boolean(process.env.MODELBEST_API_KEY?.trim()),
        baseUrl: MODELBEST_BASE_URL,
        defaultModel: MODELBEST_DEFAULT_MODEL,
        models: MODELBEST_RECOMMENDED_MODELS,
      },
    });
  });

  // 2. Real Gemini: New Hardware Idea -> Complete ProductSpec
  app.post('/api/gemini/idea-to-spec', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: '服务端尚未配置 GEMINI_API_KEY，请在 AI Studio 的 Settings > Secrets 面板设置后重试。',
      });
      return;
    }

    const parsedInput = parseNewProjectInput(req.body as Record<string, unknown>);
    if (parsedInput.error || !parsedInput.input || parsedInput.bomCeiling === undefined) {
      res.status(400).json({ error: parsedInput.error || '参数无效' });
      return;
    }
    const { input, bomCeiling } = parsedInput;

    try {
      const { response, model } = await callGeminiResilient(ai, (m) => ({
        model: m,
        contents: buildIdeaUserPrompt(input, bomCeiling),
        config: {
          systemInstruction: buildIdeaSystemInstruction(bomCeiling),
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      }));

      const parsed = extractJsonObject(response.text ?? '');
      if (!parsed) {
        res.status(502).json({ error: 'Gemini 返回的内容无法解析为有效 JSON，请重试。' });
        return;
      }

      const spec = sanitizeGeneratedSpec(parsed, input);
      res.json({ spec, model });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Real Gemini: Bounded ReAct Loop with Native Function Calling + Geometry Kernel
  app.post('/api/gemini/design-chat', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: '服务端尚未配置 GEMINI_API_KEY，请在 AI Studio 的 Settings > Secrets 面板设置后重试。',
      });
      return;
    }

    const prompt = String(req.body?.prompt ?? '').trim();
    const spec = req.body?.spec as ProductSpec | undefined;
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    if (!prompt || !spec || typeof spec !== 'object' || !spec.enclosure || !spec.pcb) {
      res.status(400).json({ error: '缺少 prompt 或当前 ProductSpec 参数。' });
      return;
    }

    const stateSnapshot = buildDesignStateSnapshot(spec);

    const historyContents: Content[] = [];
    for (const h of rawHistory.slice(-6)) {
      if (!h || typeof h !== 'object') continue;
      const role = h.role === 'assistant' ? 'model' : 'user';
      const text = typeof h.text === 'string' ? h.text.trim() : '';
      if (!text) continue;
      historyContents.push({ role, parts: [{ text }] });
    }

    const contents: Content[] = [
      ...historyContents,
      {
        role: 'user',
        parts: [
          {
            text: `当前 ProductSpec 与几何约束快照：\n${JSON.stringify(stateSnapshot)}\n\n用户最新指令：${prompt}`,
          },
        ],
      },
    ];

    let workingSpec: ProductSpec = JSON.parse(JSON.stringify(spec)) as ProductSpec;
    const agentTrace: AgentTraceStep[] = [];
    let usedModel = GEMINI_MODEL;
    let finalReply = '';

    try {
      const MAX_REACT_STEPS = 3;
      for (let step = 1; step <= MAX_REACT_STEPS; step++) {
        const { response, model } = await callGeminiResilient(ai, (m) => ({
          model: m,
          contents,
          config: {
            systemInstruction: DESIGN_SYSTEM_INSTRUCTION,
            tools: [{ functionDeclarations: DESIGN_AGENT_TOOLS }],
            toolConfig:
              step === 1
                ? { functionCallingConfig: { mode: FunctionCallingConfigMode.AUTO } }
                : undefined,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }));
        usedModel = model;

        const fcs = response.functionCalls;
        if (fcs && fcs.length > 0) {
          const modelContent = response.candidates?.[0]?.content;
          if (modelContent) {
            contents.push(modelContent);
          }

          const responseParts: Part[] = [];
          for (const fc of fcs) {
            const toolName = fc.name || 'unknown_tool';
            const { nextSpec, toolResult } = executeKernelTool(
              workingSpec,
              toolName,
              (fc.args ?? {}) as Record<string, unknown>,
            );
            workingSpec = nextSpec;
            agentTrace.push({
              step,
              tool: toolName,
              summary: toolResult.summary,
              errorCount: toolResult.errorCount,
              warningCount: toolResult.warningCount,
            });
            responseParts.push({
              functionResponse: {
                id: fc.id,
                name: toolName,
                response: toolResult as unknown as Record<string, unknown>,
              },
            });
          }

          contents.push({ role: 'user', parts: responseParts });
          continue;
        }

        finalReply = (response.text ?? '').trim();
        break;
      }

      res.json(finalizeDesignChatTurn(spec, workingSpec, agentTrace, finalReply, usedModel, prompt));
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Real Gemini + Google Search Grounding: Market Research Benchmark Auto-Fill
  app.post('/api/gemini/market-research', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: '服务端尚未配置 GEMINI_API_KEY，请在 AI Studio 的 Settings > Secrets 面板设置后重试。',
      });
      return;
    }

    const spec = req.body?.spec;
    if (!spec || typeof spec !== 'object') {
      res.status(400).json({ error: '缺少当前 ProductSpec 参数。' });
      return;
    }

    const researchPrompt = `请调研以下硬件产品品类的真实在售竞品与开源硬件参考，并严格输出一个纯 JSON 对象（不要包含其他解释文字）：
产品名称：${spec.meta?.name ?? ''}
定位：${spec.meta?.subtitle ?? ''}
场景：${spec.idea?.scenario ?? ''}
形态：${spec.idea?.formFactor ?? ''}
当前尺寸：${spec.enclosure?.widthMm ?? 85} × ${spec.enclosure?.heightMm ?? 52} × ${spec.enclosure?.thicknessMm ?? 14} mm
目标零售价：${spec.market?.pricing?.currency ?? '¥'}${spec.market?.pricing?.targetRetailPrice ?? 199}

要求返回 JSON 格式：
{
  "competitors": [
    {
      "id": "comp-1",
      "name": "真实品牌与型号名",
      "dimensions": "近似长×宽×厚 mm",
      "priceRange": "真实售价区间如 ¥199 - ¥299",
      "highlights": "核心卖点",
      "painPoints": "真实用户常见槽点",
      "isOpenSource": false
    }
  ],
  "subtractions": ["比竞品做的减法1", "减法2"],
  "coreAdvantages": ["核心差异化优势1", "核心差异化优势2"]
}
请给出 3~4 个真实竞品（可包含 1 个开源硬件方案）。`;

    try {
      let response;
      let usedModel = GEMINI_MODEL;
      let searchGrounded = true;
      try {
        response = await withTimeout(
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: researchPrompt,
            config: {
              tools: [{ googleSearch: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
          15000,
        );
      } catch (searchErr) {
        const msg = searchErr instanceof Error ? searchErr.message : String(searchErr);
        if (/RESOURCE_EXHAUSTED|429|GROUNDING|SEARCH|QUOTA|503|UNAVAILABLE|TIMEOUT/i.test(msg)) {
          searchGrounded = false;
          const resDirect = await callGeminiResilient(ai, (m) => ({
            model: m,
            contents: researchPrompt,
            config: {
              responseMimeType: 'application/json',
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }));
          response = resDirect.response;
          usedModel = resDirect.model;
        } else {
          throw searchErr;
        }
      }

      const parsed = extractJsonObject(response.text ?? '');
      if (!parsed || !Array.isArray(parsed.competitors)) {
        res.status(502).json({ error: 'Gemini 竞品调研结果解析失败，请稍后重试。' });
        return;
      }

      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const groundingSources: Array<{ title: string; uri: string }> = [];
      const seenUris = new Set<string>();
      for (const chunk of rawChunks) {
        const uri = chunk?.web?.uri;
        const title = chunk?.web?.title;
        if (uri && !seenUris.has(uri)) {
          seenUris.add(uri);
          groundingSources.push({ title: title || uri, uri });
        }
      }

      res.json({
        competitors: parsed.competitors,
        subtractions: Array.isArray(parsed.subtractions) ? parsed.subtractions.map(String) : [],
        coreAdvantages: Array.isArray(parsed.coreAdvantages) ? parsed.coreAdvantages.map(String) : [],
        groundingSources: groundingSources.slice(0, 6),
        searchGrounded,
        model: usedModel,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5. OpenAI-Compatible / ModelBest: New Hardware Idea -> ProductSpec
  app.post('/api/openai/idea-to-spec', async (req, res) => {
    const target = resolveOpenAiCompatibleTarget(req.body as Record<string, unknown>);
    if ('errorStatus' in target) {
      res.status(target.errorStatus).json({ error: target.errorMessage });
      return;
    }

    const parsedInput = parseNewProjectInput(req.body as Record<string, unknown>);
    if (parsedInput.error || !parsedInput.input || parsedInput.bomCeiling === undefined) {
      res.status(400).json({ error: parsedInput.error || '参数无效' });
      return;
    }
    const { input, bomCeiling } = parsedInput;

    try {
      const { message, model } = await callOpenAiChatResilient({
        baseUrl: target.baseUrl,
        apiKey: target.apiKey,
        model: target.model,
        messages: [
          { role: 'system', content: buildIdeaSystemInstruction(bomCeiling) },
          { role: 'user', content: buildIdeaUserPrompt(input, bomCeiling) },
        ],
        maxTokens: 2400,
        timeoutMs: 35000,
      });

      const parsed = extractJsonObject(message.content ?? '');
      if (!parsed) {
        res.status(502).json({ error: `${model} 返回的内容无法解析为有效 JSON，请重试。` });
        return;
      }
      const spec = sanitizeGeneratedSpec(parsed, input);
      res.json({ spec, model });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(502).json({ error: `OpenAI/面壁接口生成失败：${msg}` });
    }
  });

  // 6. OpenAI-Compatible / ModelBest: Bounded ReAct Loop + Geometry Kernel + ToT
  app.post('/api/openai/design-chat', async (req, res) => {
    const target = resolveOpenAiCompatibleTarget(req.body as Record<string, unknown>);
    if ('errorStatus' in target) {
      res.status(target.errorStatus).json({ error: target.errorMessage });
      return;
    }

    const prompt = String(req.body?.prompt ?? '').trim();
    const spec = req.body?.spec as ProductSpec | undefined;
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    if (!prompt || !spec || typeof spec !== 'object' || !spec.enclosure || !spec.pcb) {
      res.status(400).json({ error: '缺少 prompt 或当前 ProductSpec 参数。' });
      return;
    }

    const stateSnapshot = buildDesignStateSnapshot(spec);
    const messages: OpenAiMessage[] = [{ role: 'system', content: DESIGN_SYSTEM_INSTRUCTION }];

    for (const h of rawHistory.slice(-6)) {
      if (!h || typeof h !== 'object') continue;
      const role = h.role === 'assistant' ? 'assistant' : 'user';
      const text = typeof h.text === 'string' ? h.text.trim() : '';
      if (!text) continue;
      messages.push({ role, content: text });
    }

    messages.push({
      role: 'user',
      content: `当前 ProductSpec 与几何约束快照：\n${JSON.stringify(stateSnapshot)}\n\n用户最新指令：${prompt}`,
    });

    let workingSpec: ProductSpec = JSON.parse(JSON.stringify(spec)) as ProductSpec;
    const agentTrace: AgentTraceStep[] = [];
    let usedModel = target.model;
    let finalReply = '';

    try {
      const MAX_REACT_STEPS = 3;
      for (let step = 1; step <= MAX_REACT_STEPS; step++) {
        const { message, model } = await callOpenAiChatResilient({
          baseUrl: target.baseUrl,
          apiKey: target.apiKey,
          model: target.model,
          messages,
          tools: OPENAI_DESIGN_AGENT_TOOLS,
          toolChoice: 'auto',
          maxTokens: 1800,
          timeoutMs: 32000,
        });
        usedModel = model;

        const tcs = message.tool_calls;
        if (tcs && tcs.length > 0) {
          messages.push({
            role: 'assistant',
            content: message.content ?? '',
            tool_calls: tcs,
          });

          for (const tc of tcs) {
            const toolName = tc.function?.name || 'unknown_tool';
            let parsedArgs: Record<string, unknown> = {};
            try {
              const rawArgs = tc.function?.arguments;
              if (typeof rawArgs === 'string' && rawArgs.trim()) {
                parsedArgs = JSON.parse(rawArgs) as Record<string, unknown>;
              }
            } catch {
              parsedArgs = {};
            }

            const { nextSpec, toolResult } = executeKernelTool(workingSpec, toolName, parsedArgs);
            workingSpec = nextSpec;
            agentTrace.push({
              step,
              tool: toolName,
              summary: toolResult.summary,
              errorCount: toolResult.errorCount,
              warningCount: toolResult.warningCount,
            });

            messages.push({
              role: 'tool',
              tool_call_id: tc.id,
              name: toolName,
              content: JSON.stringify(toolResult),
            });
          }
          continue;
        }

        finalReply = (message.content ?? '').trim();
        break;
      }

      res.json(finalizeDesignChatTurn(spec, workingSpec, agentTrace, finalReply, usedModel, prompt));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(502).json({ error: `OpenAI/面壁对话接口调用失败：${msg}` });
    }
  });

  // 7. OpenAI-Compatible / ModelBest: Market Research Benchmark Auto-Fill
  app.post('/api/openai/market-research', async (req, res) => {
    const target = resolveOpenAiCompatibleTarget(req.body as Record<string, unknown>);
    if ('errorStatus' in target) {
      res.status(target.errorStatus).json({ error: target.errorMessage });
      return;
    }

    const spec = req.body?.spec as ProductSpec | undefined;
    if (!spec || typeof spec !== 'object') {
      res.status(400).json({ error: '缺少当前 ProductSpec 参数。' });
      return;
    }

    try {
      const { message, model } = await callOpenAiChatResilient({
        baseUrl: target.baseUrl,
        apiKey: target.apiKey,
        model: target.model,
        messages: [
          {
            role: 'system',
            content: '你是硬件产品经理，只输出合法 JSON 对象，不要输出多余说明。',
          },
          { role: 'user', content: buildMarketResearchPrompt(spec) },
        ],
        maxTokens: 1600,
        timeoutMs: 30000,
      });

      const parsed = extractJsonObject(message.content ?? '');
      if (!parsed || !Array.isArray(parsed.competitors)) {
        res.status(502).json({ error: `${model} 竞品调研结果解析失败，请稍后重试。` });
        return;
      }

      res.json({
        competitors: parsed.competitors,
        subtractions: Array.isArray(parsed.subtractions) ? parsed.subtractions.map(String) : [],
        coreAdvantages: Array.isArray(parsed.coreAdvantages) ? parsed.coreAdvantages.map(String) : [],
        groundingSources: [],
        searchGrounded: false,
        model,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(502).json({ error: `OpenAI/面壁竞品调研失败：${msg}` });
    }
  });

  // Mount Vite dev middleware in development, or static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`OhMyHardware server running on http://0.0.0.0:${port}`);
  });
}

startServer();
