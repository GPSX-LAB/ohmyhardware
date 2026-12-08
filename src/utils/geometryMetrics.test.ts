import test from 'node:test';
import assert from 'node:assert/strict';
import { POCKET_WEATHER_PRESET } from '../data/presets';
import { calculateBomCeiling, calculatePhysicalMetrics, checkPcbClearance } from './geometryMetrics';

test('calculateBomCeiling computes expected BOM ceiling for PocketWeather (¥199 @ 70% margin = ¥60)', () => {
  assert.equal(calculateBomCeiling(199, 70), 60);
  assert.equal(calculateBomCeiling(299, 65), 105);
  assert.equal(calculateBomCeiling(0, 50), 0);
});

test('default PocketWeather preset passes clearance check with zero errors', () => {
  const issues = checkPcbClearance(POCKET_WEATHER_PRESET);
  const errors = issues.filter((i) => i.severity === 'error');
  assert.equal(errors.length, 0, `Unexpected errors: ${errors.map((e) => e.title).join(', ')}`);

  const metrics = calculatePhysicalMetrics(POCKET_WEATHER_PRESET);
  assert.equal(metrics.outerWidthMm, 86);
  assert.equal(metrics.outerHeightMm, 52);
  assert.equal(metrics.outerThicknessMm, 13.5);
  assert.equal(metrics.bomCeilingCny, 60);
  assert.ok(metrics.estimatedWeightG > 40 && metrics.estimatedWeightG < 180);
});

test('checkPcbClearance flags Z_OVERFLOW when enclosure is too thin for internal stackup', () => {
  const tooThin = {
    ...POCKET_WEATHER_PRESET,
    enclosure: { ...POCKET_WEATHER_PRESET.enclosure, thicknessMm: 8.0 },
  };
  const issues = checkPcbClearance(tooThin);
  assert.ok(issues.some((i) => i.code === 'Z_OVERFLOW' && i.severity === 'error'));
});

test('checkPcbClearance flags KEEPOUT_VIOLATION when a component enters antenna keepout zone', () => {
  const invaded = {
    ...POCKET_WEATHER_PRESET,
    blocks: POCKET_WEATHER_PRESET.blocks.map((b) =>
      b.id === 'blk-mcu' ? { ...b, xMm: -27, yMm: 15 } : b,
    ),
  };
  const issues = checkPcbClearance(invaded);
  assert.ok(issues.some((i) => i.code === 'KEEPOUT_VIOLATION' && i.severity === 'error'));
});

test('checkPcbClearance flags BLOCK_OVERLAP when two same-layer components collide', () => {
  const colliding = {
    ...POCKET_WEATHER_PRESET,
    blocks: POCKET_WEATHER_PRESET.blocks.map((b) =>
      b.id === 'blk-sensor' ? { ...b, xMm: -18, yMm: 0 } : b,
    ),
  };
  const issues = checkPcbClearance(colliding);
  assert.ok(issues.some((i) => i.code === 'BLOCK_OVERLAP' && i.severity === 'error'));
});

test('checkPcbClearance flags out-of-bounds mounting holes, keepout zones, and front UX controls', () => {
  const shrunk = {
    ...POCKET_WEATHER_PRESET,
    enclosure: { ...POCKET_WEATHER_PRESET.enclosure, widthMm: 70, heightMm: 42 },
    pcb: { ...POCKET_WEATHER_PRESET.pcb, widthMm: 63, heightMm: 35 },
  };
  const issues = checkPcbClearance(shrunk);
  assert.ok(issues.some((i) => i.id.startsWith('hole-oob-') && i.severity === 'error'));
  assert.ok(issues.some((i) => i.id.startsWith('kz-oob-') && i.severity === 'error'));
  assert.ok(issues.some((i) => i.id.startsWith('ctrl-oob-') && i.severity === 'error'));
});
