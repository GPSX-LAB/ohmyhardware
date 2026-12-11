import type { ProductSpec } from '../types/spec';

export interface DetectedCliAgent {
  id: string;
  name: string;
  command: string;
  available: boolean;
}

export interface LocalBridgeState {
  status: 'disconnected' | 'connecting' | 'connected';
  endpoint: string;
  detectedClis: DetectedCliAgent[];
  lastMessage?: string;
  fsSyncFileName?: string;
}

export const COMPANION_BRIDGE_SCRIPT = `// OhMyHardware 本地 MCP / CLI 伴侣桥接脚本 (需 Node.js 18+)
// 仅在需要连接本地 Claude Code / Codex CLI / Gemini CLI 或外部 MCP 客户端时运行
// 用法: npm i ws && node ohmyhardware-bridge.mjs
import { WebSocketServer } from 'ws';
import { execSync, spawn } from 'child_process';

const PORT = 17890;
const wss = new WebSocketServer({ host: '127.0.0.1', port: PORT });

function detectClis() {
  const candidates = [
    { id: 'claude', name: 'Claude Code', command: 'claude' },
    { id: 'codex', name: 'Codex CLI', command: 'codex' },
    { id: 'gemini', name: 'Gemini CLI', command: 'gemini' },
  ];
  return candidates.map((c) => {
    try {
      execSync(process.platform === 'win32' ? \`where \${c.command}\` : \`which \${c.command}\`, { stdio: 'ignore' });
      return { ...c, available: true };
    } catch {
      return { ...c, available: false };
    }
  });
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'bridge_hello', clis: detectClis() }));
  ws.on('message', (buf) => {
    const msg = JSON.parse(buf.toString());
    if (msg.type === 'dispatch_cli' && msg.command && msg.prompt) {
      const child = spawn(msg.command, [msg.prompt], { shell: false });
      let out = '';
      child.stdout.on('data', (d) => (out += d.toString()));
      child.on('close', () => ws.send(JSON.stringify({ type: 'cli_result', requestId: msg.requestId, output: out })));
    }
  });
});

console.log('OhMyHardware Local MCP Bridge listening on ws://127.0.0.1:' + PORT);`;

export class LocalMcpBridgeClient {
  private ws: WebSocket | null = null;
  private onStateChange: (state: LocalBridgeState) => void;
  private onMcpRequest: (method: string, params: Record<string, unknown>) => Promise<unknown>;
  private state: LocalBridgeState = {
    status: 'disconnected',
    endpoint: 'ws://127.0.0.1:17890',
    detectedClis: [],
  };

  constructor(
    onStateChange: (state: LocalBridgeState) => void,
    onMcpRequest: (method: string, params: Record<string, unknown>) => Promise<unknown>,
  ) {
    this.onStateChange = onStateChange;
    this.onMcpRequest = onMcpRequest;
  }

  private emit(partial: Partial<LocalBridgeState>) {
    this.state = { ...this.state, ...partial };
    this.onStateChange(this.state);
  }

  connect(endpoint = 'ws://127.0.0.1:17890') {
    this.disconnect();
    this.emit({ status: 'connecting', endpoint, lastMessage: '正在探测本地桥接服务...' });

    try {
      const ws = new WebSocket(endpoint);
      this.ws = ws;

      const timeout = window.setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          ws.close();
          this.emit({
            status: 'disconnected',
            lastMessage: '未检测到本地伴侣服务（离线模式完全可用，可复制下方脚本一键启动）',
          });
        }
      }, 2200);

      ws.onopen = () => {
        window.clearTimeout(timeout);
        this.emit({ status: 'connected', lastMessage: '已连接本地 MCP 伴侣桥接服务' });
      };

      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === 'bridge_hello' && Array.isArray(msg.clis)) {
            this.emit({ detectedClis: msg.clis });
          } else if (msg.type === 'mcp_call' && typeof msg.tool === 'string') {
            const result = await this.onMcpRequest(msg.tool, msg.args ?? {});
            ws.send(JSON.stringify({ type: 'mcp_result', requestId: msg.requestId, result }));
            this.emit({ lastMessage: `已响应外部 MCP 指令：${msg.tool}` });
          } else if (msg.type === 'cli_result') {
            this.emit({ lastMessage: `收到本地 CLI 返回（${String(msg.output || '').length} 字符）` });
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        window.clearTimeout(timeout);
        this.emit({
          status: 'disconnected',
          lastMessage: '本地桥接端口 17890 未开启（不影响网页独立使用）',
        });
      };

      ws.onclose = () => {
        if (this.state.status === 'connected') {
          this.emit({ status: 'disconnected', lastMessage: '本地桥接连接已断开' });
        }
      };
    } catch {
      this.emit({ status: 'disconnected', lastMessage: '当前环境禁止回环 WebSocket 连接' });
    }
  }

  dispatchCliTask(command: string, prompt: string, spec: ProductSpec): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(
      JSON.stringify({
        type: 'dispatch_cli',
        requestId: `req-${Date.now()}`,
        command,
        prompt: `${prompt}\n\nCurrent ProductSpec:\n${JSON.stringify(spec)}`,
      }),
    );
    this.emit({ lastMessage: `已向本地 ${command} 派发任务` });
    return true;
  }

  disconnect() {
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.close();
      this.ws = null;
    }
    this.emit({ status: 'disconnected', detectedClis: [] });
  }
}

export async function syncSpecToLocalFile(spec: ProductSpec): Promise<string | null> {
  const win = window as unknown as {
    showSaveFilePicker?: (opts: unknown) => Promise<{
      name: string;
      createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }>;
    }>;
  };
  if (typeof win.showSaveFilePicker === 'function') {
    const handle = await win.showSaveFilePicker({
      suggestedName: `${spec.meta.id || 'spec'}.json`,
      types: [{ description: 'OhMyHardware ProductSpec JSON', accept: { 'application/json': ['.json'] } }],
    });
    const writable = await handle.createWritable();
    await writable.write(JSON.stringify(spec, null, 2));
    await writable.close();
    return handle.name;
  }
  return null;
}
