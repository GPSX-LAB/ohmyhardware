import type {
  MainCanvasTab,
  ViewportKind,
  ViewportLayoutMode,
  ViewportWorkspaceState,
} from '../types/spec';

export const WORKBENCH_UI_PREFS_KEY = 'ohmyhardware_workbench_ui_v1';
const LEGACY_WORKBENCH_UI_PREFS_KEY = 'protoalign_workbench_ui_v1';

export const ALL_VIEWPORT_KINDS: readonly ViewportKind[] = ['3d', 'sketch', 'pcb', 'ux'];

export const DEFAULT_VIEWPORT_STATE: ViewportWorkspaceState = {
  layout: 'split-h',
  slots: ['sketch', '3d', 'pcb', 'ux'],
  activeSlot: 1,
  maximizedSlot: null,
};

export interface WorkbenchUiPrefs {
  viewport: ViewportWorkspaceState;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
}

export function getSlotCountForLayout(layout: ViewportLayoutMode): number {
  if (layout === 'single') return 1;
  if (layout === 'quad') return 4;
  return 2;
}

export function getVisibleSlotIndices(state: ViewportWorkspaceState): number[] {
  if (state.maximizedSlot !== null) {
    const count = getSlotCountForLayout(state.layout);
    if (state.maximizedSlot >= 0 && state.maximizedSlot < count) {
      return [state.maximizedSlot];
    }
  }
  const count = getSlotCountForLayout(state.layout);
  return Array.from({ length: count }, (_, idx) => idx);
}

export function setViewportLayout(
  state: ViewportWorkspaceState,
  layout: ViewportLayoutMode,
): ViewportWorkspaceState {
  const count = getSlotCountForLayout(layout);
  const activeSlot = state.activeSlot >= 0 && state.activeSlot < count ? state.activeSlot : 0;
  return {
    ...state,
    layout,
    maximizedSlot: null,
    activeSlot,
  };
}

export function assignSlotView(
  state: ViewportWorkspaceState,
  slotIndex: number,
  view: ViewportKind,
): ViewportWorkspaceState {
  if (slotIndex < 0 || slotIndex >= 4) return state;
  const currentView = state.slots[slotIndex];
  const nextSlots: [ViewportKind, ViewportKind, ViewportKind, ViewportKind] = [...state.slots] as [
    ViewportKind,
    ViewportKind,
    ViewportKind,
    ViewportKind,
  ];
  if (currentView !== view) {
    const otherIdx = nextSlots.indexOf(view);
    nextSlots[slotIndex] = view;
    if (otherIdx !== -1 && otherIdx !== slotIndex) {
      nextSlots[otherIdx] = currentView;
    }
  }
  return {
    ...state,
    slots: nextSlots,
    activeSlot: slotIndex,
  };
}

export function toggleMaximizeSlot(
  state: ViewportWorkspaceState,
  slotIndex: number,
): ViewportWorkspaceState {
  if (state.layout === 'single') return state;
  const count = getSlotCountForLayout(state.layout);
  if (slotIndex < 0 || slotIndex >= count) return state;
  if (state.maximizedSlot === slotIndex) {
    return {
      ...state,
      maximizedSlot: null,
    };
  }
  return {
    ...state,
    maximizedSlot: slotIndex,
    activeSlot: slotIndex,
  };
}

export function focusViewKind(
  state: ViewportWorkspaceState,
  view: ViewportKind,
): ViewportWorkspaceState {
  if (state.maximizedSlot !== null) {
    if (state.slots[state.maximizedSlot] === view) {
      return state;
    }
    const idx = state.slots.indexOf(view);
    if (idx !== -1) {
      return {
        ...state,
        maximizedSlot: idx,
        activeSlot: idx,
      };
    }
  }

  const visible = getVisibleSlotIndices(state);
  const visIdx = visible.find((idx) => state.slots[idx] === view);
  if (visIdx !== undefined) {
    if (state.activeSlot === visIdx) return state;
    return {
      ...state,
      activeSlot: visIdx,
    };
  }

  const targetSlot = visible.includes(state.activeSlot) ? state.activeSlot : visible[0];
  return assignSlotView(state, targetSlot, view);
}

export function applyMainCanvasTab(
  state: ViewportWorkspaceState,
  tab: MainCanvasTab,
): ViewportWorkspaceState {
  if (tab === 'dual') {
    let next = assignSlotView(state, 0, 'sketch');
    next = assignSlotView(next, 1, '3d');
    return {
      ...next,
      layout: 'split-h',
      maximizedSlot: null,
      activeSlot: 1,
    };
  }
  return focusViewKind(state, tab);
}

function isValidViewportState(raw: unknown): raw is ViewportWorkspaceState {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<ViewportWorkspaceState>;
  if (
    candidate.layout !== 'single' &&
    candidate.layout !== 'split-h' &&
    candidate.layout !== 'split-v' &&
    candidate.layout !== 'quad'
  ) {
    return false;
  }
  if (!Array.isArray(candidate.slots) || candidate.slots.length !== 4) return false;
  const unique = new Set(candidate.slots);
  if (unique.size !== 4) return false;
  for (const kind of candidate.slots) {
    if (!ALL_VIEWPORT_KINDS.includes(kind)) return false;
  }
  if (typeof candidate.activeSlot !== 'number' || candidate.activeSlot < 0 || candidate.activeSlot >= 4) {
    return false;
  }
  if (
    candidate.maximizedSlot !== null &&
    (typeof candidate.maximizedSlot !== 'number' ||
      candidate.maximizedSlot < 0 ||
      candidate.maximizedSlot >= 4)
  ) {
    return false;
  }
  return true;
}

export function loadWorkbenchUiPrefs(viewportWidth?: number): WorkbenchUiPrefs {
  const defaultRightCollapsed = viewportWidth !== undefined && viewportWidth < 1280;
  const fallback: WorkbenchUiPrefs = {
    viewport: DEFAULT_VIEWPORT_STATE,
    leftCollapsed: false,
    rightCollapsed: defaultRightCollapsed,
  };
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw =
      localStorage.getItem(WORKBENCH_UI_PREFS_KEY) ??
      localStorage.getItem(LEGACY_WORKBENCH_UI_PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<WorkbenchUiPrefs>;
    return {
      viewport: isValidViewportState(parsed.viewport) ? parsed.viewport : DEFAULT_VIEWPORT_STATE,
      leftCollapsed: typeof parsed.leftCollapsed === 'boolean' ? parsed.leftCollapsed : false,
      rightCollapsed:
        typeof parsed.rightCollapsed === 'boolean' ? parsed.rightCollapsed : defaultRightCollapsed,
    };
  } catch {
    return fallback;
  }
}

export function saveWorkbenchUiPrefs(prefs: WorkbenchUiPrefs): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(WORKBENCH_UI_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
