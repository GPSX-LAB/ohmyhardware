import test from 'node:test';
import assert from 'node:assert/strict';
import { POCKET_WEATHER_PRESET } from '../data/presets';
import { buildStandaloneHtmlReport } from './htmlReportExporter';

test('buildStandaloneHtmlReport produces self-contained zero-CDN HTML document with real Three.js & face sheet', () => {
  const html = buildStandaloneHtmlReport(POCKET_WEATHER_PRESET, '<svg><rect width="10" height="10"/></svg>');
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('PocketWeather E-Ink'));
  assert.ok(html.includes('mountOhMyHardwareThreeViewer'), 'Should embed tree-shaken Three.js viewer runtime');
  assert.ok(html.includes('id="threeMount"'));
  assert.ok(html.includes('data-cam="bottom"'), 'Should include 6-face camera preset controls');
  assert.ok(html.includes('PER-FACE I/O CALLOUT SHEET'), 'Should embed per-face orthographic interface sheet');
  assert.ok(html.includes('id="uxMount"'));
  assert.ok(html.includes('downloadSpecJson'));
  assert.ok(!html.includes('https://cdn.'), 'Standalone report must not require external CDN to function offline');
});
