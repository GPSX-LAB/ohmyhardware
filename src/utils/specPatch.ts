import type { EnclosureStyle, HardwareInterface, PhysicalBlock, ProductSpec } from '../types/spec';

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<infer U>
    ? Array<U>
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

/**
 * Safely merges a declarative JSON patch into ProductSpec without mutating the original object.
 */
export function applySpecPatch(base: ProductSpec, patch: DeepPartial<ProductSpec>): ProductSpec {
  const mergeRec = (target: unknown, source: unknown): unknown => {
    if (Array.isArray(source)) {
      return source.map((item) => (isPlainObject(item) ? { ...item } : item));
    }
    if (isPlainObject(target) && isPlainObject(source)) {
      const out: Record<string, unknown> = { ...target };
      for (const key of Object.keys(source)) {
        const nextVal = source[key];
        if (nextVal === undefined) continue;
        out[key] = mergeRec(target[key], nextVal);
      }
      return out;
    }
    return source !== undefined ? source : target;
  };

  const merged = mergeRec(base, patch) as ProductSpec;
  return {
    ...merged,
    meta: {
      ...merged.meta,
      updatedAt: new Date().toISOString().slice(0, 10),
    },
  };
}

export interface OfflineNlResult {
  patch: DeepPartial<ProductSpec>;
  reply: string;
  appliedChanges: string[];
}

/**
 * Deterministic offline Natural-Language-to-ProductSpec modifier.
 * Works 100% offline with zero API keys so Vibe Mode is immediately responsive.
 */
export function parseNaturalLanguageToPatch(prompt: string, current: ProductSpec): OfflineNlResult {
  const text = prompt.trim();
  const lower = text.toLowerCase();
  const patch: DeepPartial<ProductSpec> = {};
  const changes: string[] = [];

  const nextEnclosure: Partial<ProductSpec['enclosure']> = {};
  const nextPcb: Partial<ProductSpec['pcb']> = {};
  let nextBlocks: PhysicalBlock[] | null = null;
  let nextInterfaces: HardwareInterface[] | null = null;

  // 1. Style detection
  if (/鹅卵石|圆润|胶囊|pebble|capsule|round/i.test(text)) {
    nextEnclosure.style = 'pebble-capsule' as EnclosureStyle;
    nextEnclosure.cornerRadiusMm = Math.min(current.enclosure.heightMm * 0.36, 15);
    changes.push('外壳风格切换为「鹅卵石圆润胶囊」');
  } else if (/方正|倒角|硬朗|铝块|chamfer|box|sharp/i.test(text)) {
    nextEnclosure.style = 'chamfer-box' as EnclosureStyle;
    nextEnclosure.cornerRadiusMm = 4.5;
    changes.push('外壳风格切换为「方正倒角」');
  } else if (/分体|拼色|上下壳|split/i.test(text)) {
    nextEnclosure.style = 'split-shell' as EnclosureStyle;
    nextEnclosure.cornerRadiusMm = 7.5;
    changes.push('外壳风格切换为「分体上下壳拼色」');
  }

  // 2. Color & finish detection
  if (/深空灰|炭黑|黑|暗灰|obsidian|black|dark|graphite/i.test(text)) {
    nextEnclosure.primaryColor = '#252B36';
    nextEnclosure.secondaryColor = '#161A21';
    changes.push('主壳配色更新为「深空灰」');
  } else if (/暖白|象牙|米白|白|white|ivory/i.test(text)) {
    nextEnclosure.primaryColor = '#F1EFEA';
    nextEnclosure.secondaryColor = '#323842';
    changes.push('主壳配色更新为「磨砂暖白」');
  } else if (/鼠尾草|墨绿|薄荷|绿|sage|green/i.test(text)) {
    nextEnclosure.primaryColor = '#D2E0D5';
    nextEnclosure.secondaryColor = '#2E3D35';
    nextEnclosure.accentColor = '#10B981';
    changes.push('主壳配色更新为「鼠尾草绿」');
  } else if (/爱马仕橙|工业橙|橙|orange/i.test(text)) {
    nextEnclosure.accentColor = '#F97316';
    changes.push('点缀色更新为「工业橙」');
  } else if (/克莱因蓝|蓝|blue/i.test(text)) {
    nextEnclosure.accentColor = '#3B82F6';
    changes.push('点缀色更新为「精密蓝」');
  }

  if (/阳极|金属|铝|anodized|metal|aluminum/i.test(text)) {
    nextEnclosure.finish = 'anodized';
    changes.push('表面工艺设为「阳极氧化金属」');
  } else if (/磨砂|哑光|matte/i.test(text)) {
    nextEnclosure.finish = 'matte';
    changes.push('表面工艺设为「细纹磨砂」');
  }

  // 3. Explicit dimension parsing (e.g. 厚度减到 11mm / 100x60x15mm / 宽 95mm)
  const tripleMatch = text.match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/i);
  if (tripleMatch) {
    const w = Math.max(36, Math.min(220, Number(tripleMatch[1])));
    const h = Math.max(28, Math.min(160, Number(tripleMatch[2])));
    const t = Math.max(7, Math.min(60, Number(tripleMatch[3])));
    nextEnclosure.widthMm = w;
    nextEnclosure.heightMm = h;
    nextEnclosure.thicknessMm = t;
    nextPcb.widthMm = Math.max(26, Number((w - 8).toFixed(1)));
    nextPcb.heightMm = Math.max(20, Number((h - 8).toFixed(1)));
    changes.push(`整机外廓尺寸调整为 ${w} × ${h} × ${t} mm`);
  } else {
    const thickMatch = text.match(/(?:厚|薄|厚度|thickness)[^\d]{0,6}(\d+(?:\.\d+)?)\s*mm?/i);
    if (thickMatch) {
      const t = Math.max(7, Math.min(50, Number(thickMatch[1])));
      nextEnclosure.thicknessMm = t;
      changes.push(`机身厚度调整为 ${t} mm`);
    } else if (/更薄|薄一点|减薄|slimmer|thinner/i.test(text)) {
      const t = Math.max(9, Number((current.enclosure.thicknessMm - 2).toFixed(1)));
      nextEnclosure.thicknessMm = t;
      changes.push(`机身厚度减薄至 ${t} mm`);
    } else if (/加厚|厚一点|thicker/i.test(text)) {
      const t = Math.min(45, Number((current.enclosure.thicknessMm + 2.5).toFixed(1)));
      nextEnclosure.thicknessMm = t;
      changes.push(`机身厚度加厚至 ${t} mm`);
    }

    const widthMatch = text.match(/(?:宽|长|宽度|width)[^\d]{0,6}(\d+(?:\.\d+)?)\s*mm?/i);
    if (widthMatch) {
      const w = Math.max(40, Math.min(200, Number(widthMatch[1])));
      nextEnclosure.widthMm = w;
      nextPcb.widthMm = Math.max(30, Number((w - 8).toFixed(1)));
      changes.push(`机身宽度调整为 ${w} mm`);
    }

    const heightMatch = text.match(/(?:高|高度|height)[^\d]{0,6}(\d+(?:\.\d+)?)\s*mm?/i);
    if (heightMatch) {
      const h = Math.max(30, Math.min(150, Number(heightMatch[1])));
      nextEnclosure.heightMm = h;
      nextPcb.heightMm = Math.max(22, Number((h - 8).toFixed(1)));
      changes.push(`机身高度调整为 ${h} mm`);
    }
  }

  // 4. Component additions / upgrades (battery, speaker, sensor, switch, tf card)
  if (/电池|续航|2000mah|battery/i.test(text)) {
    nextBlocks = current.blocks.map((b) =>
      b.category === 'battery'
        ? {
            ...b,
            name: '2000mAh 高容量锂电池',
            thicknessMm: Number((b.thicknessMm + 1.8).toFixed(1)),
            weightG: Math.round(b.weightG * 1.45),
            costCny: b.costCny + 6,
          }
        : b,
    );
    changes.push('电池模块升级为 2000mAh（厚度与重量已联动更新）');
  }

  if (/喇叭|扬声器|蜂鸣器|speaker|audio/i.test(text)) {
    const baseBlocks = nextBlocks ?? [...current.blocks];
    if (!baseBlocks.some((b) => b.category === 'audio')) {
      baseBlocks.push({
        id: `blk-spk-${Date.now().toString(36)}`,
        name: '微型腔体扬声器',
        category: 'audio',
        widthMm: 16,
        heightMm: 11,
        thicknessMm: 3.2,
        weightG: 4.5,
        costCny: 7,
        xMm: 16,
        yMm: 10,
        zLayer: 'pcb-top',
        color: '#F59E0B',
      });
      nextBlocks = baseBlocks;
      changes.push('新增物理模块「微型腔体扬声器」(16×11×3.2mm)');
    }
  }

  if (/拨动开关|电源开关|toggle|switch/i.test(text)) {
    const baseIf = [...current.interfaces];
    if (!baseIf.some((i) => i.type === 'toggle-switch')) {
      baseIf.push({
        id: `if-sw-${Date.now().toString(36)}`,
        name: '物理电源拨动开关',
        type: 'toggle-switch',
        face: /顶|上|top/i.test(text) ? 'top' : 'left',
        offsetXMm: -12,
        offsetYMm: 0,
        widthMm: 8.5,
        heightMm: 3.2,
        depthMm: 3.5,
        orientation: 'horizontal',
        bindToPcbEdge: true,
      });
      nextInterfaces = baseIf;
      changes.push('新增物理开孔「物理电源拨动开关」并绑定至外壳与 PCB 边缘');
    }
  }

  if (/tf|sd卡|存储卡/i.test(lower)) {
    const baseIf = nextInterfaces ?? [...current.interfaces];
    if (!baseIf.some((i) => i.type === 'tf-slot')) {
      baseIf.push({
        id: `if-tf-${Date.now().toString(36)}`,
        name: 'TF 存储卡槽',
        type: 'tf-slot',
        face: 'left',
        offsetXMm: -6,
        offsetYMm: 0,
        widthMm: 12.2,
        heightMm: 1.8,
        depthMm: 11.5,
        orientation: 'horizontal',
        bindToPcbEdge: true,
      });
      nextInterfaces = baseIf;
      changes.push('新增物理接口「TF 存储卡槽」(12.2×1.8mm)');
    }
  }

  if (/旋钮|滚轮|knob|dial/i.test(text)) {
    const baseIf = nextInterfaces ?? [...current.interfaces];
    if (!baseIf.some((i) => i.type === 'dial')) {
      baseIf.push({
        id: `if-dial-${Date.now().toString(36)}`,
        name: '侧边编码器旋钮',
        type: 'dial',
        face: 'right',
        offsetXMm: 0,
        offsetYMm: 0,
        widthMm: 12.5,
        heightMm: 6.2,
        depthMm: 4.5,
        orientation: 'horizontal',
        bindToPcbEdge: true,
      });
      nextInterfaces = baseIf;
      changes.push('新增外露操作件「侧边编码器旋钮」');
    }
  }

  if (/售价|目标价|零售价|price/i.test(text)) {
    const pMatch = text.match(/(\d{2,4})/);
    if (pMatch) {
      const price = Math.max(29, Number(pMatch[1]));
      patch.market = {
        pricing: {
          ...current.market.pricing,
          targetRetailPrice: price,
        },
      };
      changes.push(`目标零售价调整为 ${current.market.pricing.currency}${price}，BOM 上限已重算`);
    }
  }

  if (Object.keys(nextEnclosure).length > 0) {
    patch.enclosure = nextEnclosure;
  }
  if (Object.keys(nextPcb).length > 0) {
    patch.pcb = nextPcb;
  }
  if (nextBlocks) {
    patch.blocks = nextBlocks;
  }
  if (nextInterfaces) {
    patch.interfaces = nextInterfaces;
  }

  if (changes.length === 0) {
    // Fallback: record requirement into idea value proposition & gently refine proportions
    patch.idea = {
      valueProposition: `${current.idea.valueProposition}（补充方向：${text}）`,
    };
    changes.push(`已将新需求记录至产品价值主张：「${text}」`);
  }

  return {
    patch,
    appliedChanges: changes,
    reply: `已按你的描述同步更新 ProductSpec：\n• ${changes.join('\n• ')}\n手绘草图、3D 外壳与约束仪表盘已实时刷新。`,
  };
}
