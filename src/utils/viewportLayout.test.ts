import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_VIEWPORT_KINDS,
  DEFAULT_VIEWPORT_STATE,
  applyMainCanvasTab,
  assignSlotView,
  focusViewKind,
  getVisibleSlotIndices,
  loadWorkbenchUiPrefs,
  setViewportLayout,
  toggleMaximizeSlot,
} from './viewportLayout.ts';

test('getVisibleSlotIndices returns expected indices for each layout and maximized slot', () => {
  assert.deepEqual(getVisibleSlotIndices(setViewportLayout(DEFAULT_VIEWPORT_STATE, 'single')), [0]);
  assert.deepEqual(getVisibleSlotIndices(setViewportLayout(DEFAULT_VIEWPORT_STATE, 'split-h')), [0, 1]);
  assert.deepEqual(getVisibleSlotIndices(setViewportLayout(DEFAULT_VIEWPORT_STATE, 'split-v')), [0, 1]);
  assert.deepEqual(getVisibleSlotIndices(setViewportLayout(DEFAULT_VIEWPORT_STATE, 'quad')), [0, 1, 2, 3]);

  const quad = setViewportLayout(DEFAULT_VIEWPORT_STATE, 'quad');
  const max2 = toggleMaximizeSlot(quad, 2);
  assert.deepEqual(getVisibleSlotIndices(max2), [2]);
  assert.equal(max2.activeSlot, 2);
});

test('assignSlotView maintains unique-view swap invariant across all 4 slots', () => {
  const next = assignSlotView(DEFAULT_VIEWPORT_STATE, 0, '3d');
  assert.equal(next.slots[0], '3d');
  assert.equal(next.slots[1], 'sketch');
  assert.equal(next.activeSlot, 0);
  assert.equal(new Set(next.slots).size, 4);
  for (const kind of ALL_VIEWPORT_KINDS) {
    assert.ok(next.slots.includes(kind));
  }
});

test('focusViewKind preserves layout when view is visible, swaps when hidden, and switches maximized target', () => {
  // Visible in split-h -> only updates activeSlot
  const focusedSketch = focusViewKind(DEFAULT_VIEWPORT_STATE, 'sketch');
  assert.equal(focusedSketch.layout, 'split-h');
  assert.equal(focusedSketch.activeSlot, 0);
  assert.deepEqual(focusedSketch.slots, DEFAULT_VIEWPORT_STATE.slots);

  // Hidden in split-h -> swaps into activeSlot (1)
  const focusedPcb = focusViewKind(DEFAULT_VIEWPORT_STATE, 'pcb');
  assert.equal(focusedPcb.layout, 'split-h');
  assert.equal(focusedPcb.slots[1], 'pcb');
  assert.equal(focusedPcb.slots[2], '3d');
  assert.equal(focusedPcb.activeSlot, 1);

  // Single mode -> swaps into slot 0
  const single = setViewportLayout(DEFAULT_VIEWPORT_STATE, 'single');
  const singleUx = focusViewKind(single, 'ux');
  assert.deepEqual(getVisibleSlotIndices(singleUx), [0]);
  assert.equal(singleUx.slots[0], 'ux');
  assert.equal(new Set(singleUx.slots).size, 4);

  // Quad mode -> focuses visible slot without reordering
  const quad = setViewportLayout(DEFAULT_VIEWPORT_STATE, 'quad');
  const quadUx = focusViewKind(quad, 'ux');
  assert.equal(quadUx.activeSlot, 3);
  assert.deepEqual(quadUx.slots, quad.slots);

  // Maximized mode -> focuses maximizedSlot onto requested view
  const max0 = toggleMaximizeSlot(quad, 0);
  const maxUx = focusViewKind(max0, 'ux');
  assert.equal(maxUx.maximizedSlot, 3);
  assert.equal(maxUx.activeSlot, 3);
});

test('toggleMaximizeSlot toggles and restores in multi-pane modes, and is no-op in single mode', () => {
  const single = setViewportLayout(DEFAULT_VIEWPORT_STATE, 'single');
  assert.deepEqual(toggleMaximizeSlot(single, 0), single);

  const max1 = toggleMaximizeSlot(DEFAULT_VIEWPORT_STATE, 1);
  assert.equal(max1.maximizedSlot, 1);
  const restored = toggleMaximizeSlot(max1, 1);
  assert.equal(restored.maximizedSlot, null);
});

test('applyMainCanvasTab restores dual split-h or focuses individual views', () => {
  const quad = setViewportLayout(DEFAULT_VIEWPORT_STATE, 'quad');
  const uxFocused = applyMainCanvasTab(quad, 'ux');
  assert.equal(uxFocused.activeSlot, 3);

  const dual = applyMainCanvasTab(uxFocused, 'dual');
  assert.equal(dual.layout, 'split-h');
  assert.equal(dual.maximizedSlot, null);
  assert.equal(dual.slots[0], 'sketch');
  assert.equal(dual.slots[1], '3d');
  assert.equal(new Set(dual.slots).size, 4);
});

test('loadWorkbenchUiPrefs defaults rightCollapsed based on viewport width when storage unavailable', () => {
  const wide = loadWorkbenchUiPrefs(1440);
  assert.equal(wide.leftCollapsed, false);
  assert.equal(wide.rightCollapsed, false);

  const narrow = loadWorkbenchUiPrefs(1024);
  assert.equal(narrow.leftCollapsed, false);
  assert.equal(narrow.rightCollapsed, true);
});
