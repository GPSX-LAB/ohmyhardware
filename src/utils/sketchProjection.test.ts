import test from 'node:test';
import assert from 'node:assert/strict';
import { POCKET_WEATHER_PRESET } from '../data/presets';
import {
  clampInterfaceOffsetOnFace,
  computeInterfaceAnchors,
  groupInterfacesByFace,
  layoutNonOverlappingLabels,
} from './sketchProjection';

test('layoutNonOverlappingLabels separates overlapping anchors within bounds', () => {
  const input = [
    { id: 'a', idealPos: 100 },
    { id: 'b', idealPos: 102 },
    { id: 'c', idealPos: 105 },
    { id: 'd', idealPos: 108 },
  ];
  const res = layoutNonOverlappingLabels(input, 40, 260, 28);
  assert.equal(res.length, 4);
  for (let i = 0; i < res.length; i++) {
    assert.ok(res[i].pos >= 40 - 1e-6, `item ${i} above minPos`);
    assert.ok(res[i].pos <= 260 + 1e-6, `item ${i} below maxPos`);
    if (i > 0) {
      assert.ok(res[i].pos - res[i - 1].pos >= 28 - 1e-6, `gap ${i} >= 28`);
    }
  }
});

test('layoutNonOverlappingLabels pulls cluster back when near maxPos', () => {
  const input = [
    { id: 'a', idealPos: 245 },
    { id: 'b', idealPos: 255 },
    { id: 'c', idealPos: 260 },
  ];
  const res = layoutNonOverlappingLabels(input, 40, 260, 30);
  assert.equal(res[2].pos, 260);
  assert.equal(res[1].pos, 230);
  assert.equal(res[0].pos, 200);
});

test('groupInterfacesByFace splits multi-face interfaces cleanly with accurate face dimensions', () => {
  const groups = groupInterfacesByFace(POCKET_WEATHER_PRESET);
  const faces = groups.map((g) => g.face);
  assert.ok(faces.includes('bottom'));
  assert.ok(faces.includes('right'));

  const bottomGroup = groups.find((g) => g.face === 'bottom')!;
  assert.equal(bottomGroup.faceWMm, POCKET_WEATHER_PRESET.enclosure.widthMm);
  assert.equal(bottomGroup.faceHMm, POCKET_WEATHER_PRESET.enclosure.thicknessMm);
  assert.equal(bottomGroup.axisLayout, 'horizontal-strip');
  assert.ok(bottomGroup.ports.length >= 2);

  const rightGroup = groups.find((g) => g.face === 'right')!;
  assert.equal(rightGroup.faceWMm, POCKET_WEATHER_PRESET.enclosure.thicknessMm);
  assert.equal(rightGroup.faceHMm, POCKET_WEATHER_PRESET.enclosure.heightMm);
  assert.equal(rightGroup.axisLayout, 'vertical-strip');
  assert.ok(rightGroup.ports.length >= 2);
});

test('clampInterfaceOffsetOnFace keeps extreme port offsets physically inside the enclosure edge', () => {
  const clamped = clampInterfaceOffsetOnFace(
    {
      face: 'bottom',
      offsetXMm: 99,
      offsetYMm: 40,
      widthMm: 9.2,
      heightMm: 3.4,
      orientation: 'horizontal',
    },
    { widthMm: 86, heightMm: 52, thicknessMm: 13.5, cornerRadiusMm: 8 },
  );
  assert.ok(clamped.offsetXMm <= 86 / 2 - 9.2 / 2);
  assert.ok(clamped.offsetYMm <= 13.5 / 2 - 3.4 / 2);
});

test('computeInterfaceAnchors marks iso visibility accurately by face', () => {
  const anchors = computeInterfaceAnchors(POCKET_WEATHER_PRESET);
  const rightBtn = anchors.find((a) => a.face === 'right');
  const bottomPort = anchors.find((a) => a.face === 'bottom');
  assert.equal(rightBtn?.isVisibleInIso, true);
  assert.equal(bottomPort?.isVisibleInIso, false);
});
