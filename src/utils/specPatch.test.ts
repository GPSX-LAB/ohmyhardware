import test from 'node:test';
import assert from 'node:assert/strict';
import { POCKET_WEATHER_PRESET } from '../data/presets';
import { applySpecPatch, parseNaturalLanguageToPatch } from './specPatch';
import { triggerControlAction } from './uxStateMachine';

test('parseNaturalLanguageToPatch updates enclosure style, thickness, and color offline', () => {
  const res = parseNaturalLanguageToPatch('改成圆润鹅卵石造型，厚度减到 11mm，深空灰配色', POCKET_WEATHER_PRESET);
  const next = applySpecPatch(POCKET_WEATHER_PRESET, res.patch);

  assert.equal(next.enclosure.style, 'pebble-capsule');
  assert.equal(next.enclosure.thicknessMm, 11);
  assert.equal(next.enclosure.primaryColor, '#252B36');
  assert.ok(res.appliedChanges.length >= 3);
});

test('triggerControlAction cycles screens on button click and LED mode on long-press', () => {
  assert.equal(POCKET_WEATHER_PRESET.ux.screen.activeScreenId, 'scr-weather');

  const step1 = triggerControlAction(POCKET_WEATHER_PRESET, 'ctrl-page', 'click');
  assert.equal(step1.spec.ux.screen.activeScreenId, 'scr-trend');

  const step2 = triggerControlAction(step1.spec, 'ctrl-page', 'click');
  assert.equal(step2.spec.ux.screen.activeScreenId, 'scr-calendar');

  const step3 = triggerControlAction(step2.spec, 'ctrl-page', 'long-press');
  assert.equal(step3.spec.ux.led.mode, 'blink');
});
