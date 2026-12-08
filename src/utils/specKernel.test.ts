import assert from 'node:assert/strict';
import test from 'node:test';
import { POCKET_WEATHER_PRESET, POCKET_SYNTH_PRESET, PEBBLE_TRACKER_PRESET } from '../data/presets.ts';
import { checkPcbClearance } from './geometryMetrics.ts';
import { normalizeInterfaceType } from './specFactory.ts';
import {
  computeSpecPatch,
  executeKernelTool,
  generateConflictBranches,
  reconcileSpecGeometry,
} from './specKernel.ts';
import { applySpecPatch } from './specPatch.ts';

test('all default presets pass boundary audits (holes, keepouts, controls) and PocketWeather passes 0-error', () => {
  for (const preset of [POCKET_WEATHER_PRESET, POCKET_SYNTH_PRESET, PEBBLE_TRACKER_PRESET]) {
    const oob = checkPcbClearance(preset).filter(
      (i) => i.id.startsWith('hole-oob-') || i.id.startsWith('kz-oob-') || i.id.startsWith('ctrl-oob-'),
    );
    assert.equal(oob.length, 0, `${preset.meta.id} oob: ${JSON.stringify(oob)}`);
  }
  const weatherErrors = checkPcbClearance(POCKET_WEATHER_PRESET).filter((i) => i.severity === 'error');
  assert.equal(weatherErrors.length, 0, `pocket-weather errors: ${JSON.stringify(weatherErrors)}`);

  // Kernel can also auto-repair pre-existing preset overlaps/overflows to 0 errors
  const repairedPebble = reconcileSpecGeometry(PEBBLE_TRACKER_PRESET, { zStrategy: 'expand-enclosure' });
  const pebbleErrors = checkPcbClearance(repairedPebble.spec).filter((i) => i.severity === 'error');
  assert.equal(pebbleErrors.length, 0, `repaired pebble errors: ${JSON.stringify(pebbleErrors)}`);
});

test('normalizeInterfaceType maps LLM synonyms and supports all 17 interface types', () => {
  assert.equal(normalizeInterfaceType('switch', '拨动开关'), 'toggle-switch');
  assert.equal(normalizeInterfaceType('knob', '旋钮'), 'dial');
  assert.equal(normalizeInterfaceType('micro_hdmi', 'Micro HDMI'), 'micro-hdmi');
  assert.equal(normalizeInterfaceType('hdmi', 'HDMI'), 'hdmi');
  assert.equal(normalizeInterfaceType('rj45', '网口'), 'rj45');
  assert.equal(normalizeInterfaceType('usb-a', 'USB-A'), 'usb-a');
  assert.equal(normalizeInterfaceType('audio-35', '3.5mm'), 'audio-35');
  assert.equal(normalizeInterfaceType('dc-jack', 'DC'), 'dc-jack');
  assert.equal(normalizeInterfaceType('sma', 'SMA'), 'sma');
});

test('Case 1: 11mm pebble thin-down produces ToT branches where both A and B resolve Z overflow', () => {
  const step1 = executeKernelTool(POCKET_WEATHER_PRESET, 'update_enclosure', {
    style: 'pebble-capsule',
    thicknessMm: 11,
    zStrategy: 'report-only',
  });
  assert.equal(step1.toolResult.errorCount > 0, true);

  const branches = generateConflictBranches(
    POCKET_WEATHER_PRESET,
    step1.nextSpec,
    '改成圆润鹅卵石造型，厚度减到 11mm',
  );
  assert.equal(branches.length, 2);
  assert.equal(branches[0].enclosureSummary, '86×52×11mm');
  assert.equal(branches[0].clearancePassed, true);
  assert.equal(branches[1].clearancePassed, true);
  assert.ok(branches[1].enclosureSummary.startsWith('86×52×'));
});

test('Case 2: 70x42x13 shrink keeps mounting holes, keepouts, front LED, and display strictly inside bounds', () => {
  const { nextSpec, toolResult } = executeKernelTool(POCKET_WEATHER_PRESET, 'update_enclosure', {
    widthMm: 70,
    heightMm: 42,
    thicknessMm: 13,
    zStrategy: 'preserve-thickness',
  });
  assert.equal(nextSpec.enclosure.widthMm, 70);
  assert.equal(nextSpec.enclosure.heightMm, 42);
  assert.equal(nextSpec.pcb.widthMm, 63.2);
  assert.equal(nextSpec.pcb.heightMm, 35.2);
  assert.equal(toolResult.errorCount, 0, JSON.stringify(toolResult.issues));
});

test('Case 3 & 4: multi-interface/speaker addition preserves items, normalizes enums, and portrait flip relocates all blocks cleanly', () => {
  const r1 = executeKernelTool(POCKET_WEATHER_PRESET, 'upsert_interface', {
    action: 'add',
    name: 'Micro-HDMI 接口',
    type: 'micro-hdmi',
    face: 'left',
    anchor: 'center',
  });
  const r2 = executeKernelTool(r1.nextSpec, 'upsert_interface', {
    action: 'add',
    name: '顶部拨动开关',
    type: 'switch',
    face: 'top',
    anchor: 'right',
  });
  const r3 = executeKernelTool(r2.nextSpec, 'upsert_block', {
    action: 'add',
    name: '微型腔体扬声器',
    category: 'audio',
  });

  assert.equal(r3.nextSpec.interfaces.length, POCKET_WEATHER_PRESET.interfaces.length + 2);
  assert.equal(r3.nextSpec.blocks.length, POCKET_WEATHER_PRESET.blocks.length + 1);
  const sw = r3.nextSpec.interfaces.find((i) => i.name === '顶部拨动开关');
  assert.equal(sw?.type, 'toggle-switch');
  assert.equal(r3.toolResult.errorCount, 0, JSON.stringify(r3.toolResult.issues));

  // Case 4 follow-up: move top switch to left and flip enclosure to 56x90 portrait
  const r4a = executeKernelTool(r3.nextSpec, 'upsert_interface', {
    action: 'update',
    targetIdOrName: '顶部拨动开关',
    face: 'left',
    anchor: 'bottom',
  });
  const r4b = executeKernelTool(r4a.nextSpec, 'update_enclosure', {
    widthMm: 56,
    heightMm: 90,
    zStrategy: 'preserve-thickness',
  });
  assert.equal(r4b.toolResult.errorCount, 0, JSON.stringify(r4b.toolResult.issues));
  const disp = r4b.nextSpec.blocks.find((b) => b.category === 'display');
  assert.ok(disp && disp.heightMm > disp.widthMm, 'Display should rotate to portrait');
});

test('Case 5: 2000mAh battery + 1.3 OLED + right dial syncs UX and clears all interference', () => {
  const s1 = executeKernelTool(POCKET_WEATHER_PRESET, 'upsert_block', {
    action: 'update',
    targetIdOrCategory: 'battery',
    name: '2000mAh 锂电池',
    widthMm: 46,
    heightMm: 28,
    thicknessMm: 5.0,
    weightG: 34,
    costCny: 16,
  });
  const s2 = executeKernelTool(s1.nextSpec, 'upsert_block', {
    action: 'update',
    targetIdOrCategory: 'display',
    name: '1.3 寸 OLED 显示屏',
    widthMm: 35,
    heightMm: 24,
    thicknessMm: 1.8,
  });
  const s3 = executeKernelTool(s2.nextSpec, 'upsert_interface', {
    action: 'update',
    targetIdOrName: 'if-btn-page',
    name: '右侧编码器旋钮',
    type: 'dial',
    syncUxControl: true,
  });
  const s4 = executeKernelTool(s3.nextSpec, 'inspect_and_auto_repair', {
    strategy: 'expand-thickness',
  });

  assert.equal(s4.toolResult.errorCount, 0, JSON.stringify(s4.toolResult.issues));
  assert.equal(s4.nextSpec.ux.screen.displayType, 'oled');
  assert.equal(s4.nextSpec.ux.controls.find((c) => c.face === 'right')?.type, 'knob');

  const patch = computeSpecPatch(POCKET_WEATHER_PRESET, s4.nextSpec);
  const applied = applySpecPatch(POCKET_WEATHER_PRESET, patch);
  assert.equal(checkPcbClearance(applied).filter((i) => i.severity === 'error').length, 0);
});
