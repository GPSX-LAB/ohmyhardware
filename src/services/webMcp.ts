import type { MainCanvasTab, ProductSpec, ScaleReference, WorkspaceMode } from '../types/spec';
import { checkPcbClearance } from '../utils/geometryMetrics';
import type { DeepPartial } from '../utils/specPatch';

export interface WebMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: {
    readOnlyHint: boolean;
  };
  execute: (args: Record<string, unknown>) => Promise<unknown> | unknown;
}

export interface WebMcpHandlers {
  getSpec: () => ProductSpec;
  updateSpec: (patch: DeepPartial<ProductSpec>) => ProductSpec;
  setViewMode: (opts: {
    workspaceMode?: WorkspaceMode;
    tab?: MainCanvasTab;
    exploded?: number;
    xray?: boolean;
    scaleReference?: ScaleReference;
  }) => void;
  capturePreviewImage: (target?: '3d' | 'sketch') => string;
  exportHtmlReport: () => { filename: string; bytes: number };
}

export interface WebMcpRegistrationResult {
  nativeApiSupported: boolean;
  registeredTools: Array<{
    name: string;
    description: string;
    readOnlyHint: boolean;
    inputSchema: Record<string, unknown>;
  }>;
  invokeLocalTool: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
  cleanup: () => void;
}

interface ModelContextLike {
  registerTool?: (tool: WebMcpToolDefinition) => void;
  unregisterTool?: (name: string) => void;
}

declare global {
  interface Document {
    modelContext?: ModelContextLike;
  }
  interface Navigator {
    modelContext?: ModelContextLike;
  }
  interface Window {
    __ohMyHardwareMCP?: {
      nativeSupported: boolean;
      tools: WebMcpToolDefinition[];
      invoke: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
    };
  }
}

export function registerOhMyHardwareWebMcp(handlers: WebMcpHandlers): WebMcpRegistrationResult {
  const tools: WebMcpToolDefinition[] = [
    {
      name: 'get_product_spec',
      description: 'Read the complete declarative ProductSpec JSON driving all OhMyHardware views.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: () => handlers.getSpec(),
    },
    {
      name: 'update_product_spec',
      description: 'Apply a partial JSON patch to ProductSpec and immediately refresh 3D, Sketch, PCB, and UX views.',
      inputSchema: {
        type: 'object',
        properties: {
          patch: {
            type: 'object',
            description: 'Partial ProductSpec fields to merge (enclosure, pcb, blocks, interfaces, market, idea, ux).',
          },
        },
        required: ['patch'],
      },
      annotations: { readOnlyHint: false },
      execute: (args) => {
        const patch = (args.patch ?? args) as DeepPartial<ProductSpec>;
        const updated = handlers.updateSpec(patch);
        return { ok: true, updatedAt: updated.meta.updatedAt, enclosure: updated.enclosure };
      },
    },
    {
      name: 'check_pcb_clearance',
      description: 'Run 2D/3D spatial clearance, keepout zone, and Z-axis height interference checks (non-EDA).',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: () => {
        const spec = handlers.getSpec();
        const issues = checkPcbClearance(spec);
        return {
          passed: issues.filter((i) => i.severity === 'error').length === 0,
          issueCount: issues.length,
          issues,
        };
      },
    },
    {
      name: 'set_view_mode',
      description: 'Switch workspace mode, active canvas tab, exploded view ratio (0-1), X-Ray toggle, or physical scale reference.',
      inputSchema: {
        type: 'object',
        properties: {
          workspaceMode: { type: 'string', enum: ['vibe', 'pro'] },
          tab: { type: 'string', enum: ['dual', '3d', 'sketch', 'pcb', 'ux'] },
          exploded: { type: 'number', minimum: 0, maximum: 1 },
          xray: { type: 'boolean' },
          scaleReference: { type: 'string', enum: ['none', 'coin', 'card', 'hand'] },
        },
      },
      annotations: { readOnlyHint: false },
      execute: (args) => {
        handlers.setViewMode({
          workspaceMode: args.workspaceMode as WorkspaceMode | undefined,
          tab: args.tab as MainCanvasTab | undefined,
          exploded: typeof args.exploded === 'number' ? args.exploded : undefined,
          xray: typeof args.xray === 'boolean' ? args.xray : undefined,
          scaleReference: args.scaleReference as ScaleReference | undefined,
        });
        return { ok: true };
      },
    },
    {
      name: 'capture_preview_image',
      description: 'Capture the current 3D Three.js viewport or Rough.js sketch as a Base64 Data URL image.',
      inputSchema: {
        type: 'object',
        properties: {
          target: { type: 'string', enum: ['3d', 'sketch'], default: '3d' },
        },
      },
      annotations: { readOnlyHint: true },
      execute: (args) => {
        const dataUrl = handlers.capturePreviewImage((args.target as '3d' | 'sketch') || '3d');
        return { mimeType: 'image/png', dataUrl };
      },
    },
    {
      name: 'export_html_report',
      description: 'Package the current hardware definition, sketch SVG, interactive UX, and 3D viewer into a standalone single-file HTML report.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: false },
      execute: () => handlers.exportHtmlReport(),
    },
  ];

  // Safe detection of WebMCP modelContext API
  const mc: ModelContextLike | undefined =
    (typeof document !== 'undefined' && document.modelContext) ||
    (typeof navigator !== 'undefined' && navigator.modelContext) ||
    undefined;

  let nativeApiSupported = false;
  if (mc && typeof mc.registerTool === 'function') {
    nativeApiSupported = true;
    for (const tool of tools) {
      try {
        mc.registerTool(tool);
      } catch {
        // Ignore duplicate registration across hot mounts
      }
    }
  }

  const invokeLocalTool = async (name: string, args: Record<string, unknown> = {}) => {
    const found = tools.find((t) => t.name === name);
    if (!found) throw new Error(`Unknown MCP tool: ${name}`);
    return await found.execute(args);
  };

  if (typeof window !== 'undefined') {
    window.__ohMyHardwareMCP = {
      nativeSupported: nativeApiSupported,
      tools,
      invoke: invokeLocalTool,
    };
  }

  return {
    nativeApiSupported,
    registeredTools: tools.map((t) => ({
      name: t.name,
      description: t.description,
      readOnlyHint: t.annotations.readOnlyHint,
      inputSchema: t.inputSchema,
    })),
    invokeLocalTool,
    cleanup: () => {
      if (mc && typeof mc.unregisterTool === 'function') {
        for (const tool of tools) {
          try {
            mc.unregisterTool(tool.name);
          } catch {
            // noop
          }
        }
      }
    },
  };
}
