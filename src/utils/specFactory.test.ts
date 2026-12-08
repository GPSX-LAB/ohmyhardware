import assert from 'node:assert/strict';
import test from 'node:test';
import { checkPcbClearance } from './geometryMetrics.ts';
import { createBlankSpec, sanitizeGeneratedSpec } from './specFactory.ts';

test('createBlankSpec produces a valid collision-free blank chassis', () => {
  const spec = createBlankSpec({
    name: '空白原型 01',
    ideaPrompt: '',
    formFactor: 'desktop',
    style: 'chamfer-box',
    targetRetailPrice: 199,
    targetMarginPercent: 65,
    mode: 'blank',
  });

  assert.equal(spec.meta.name, '空白原型 01');
  assert.equal(spec.enclosure.style, 'chamfer-box');
  const errors = checkPcbClearance(spec).filter((i) => i.severity === 'error');
  assert.equal(errors.length, 0, `Expected zero clearance errors, got: ${JSON.stringify(errors)}`);
});

test('sanitizeGeneratedSpec fits raw Gemini JSON into collision-free enclosure cavity', () => {
  const rawFromGemini = {
    meta: { name: 'DeskFocus 番茄钟', subtitle: '桌面旋钮专注计时器' },
    idea: {
      scenario: '放在书桌显示器下方，通过旋钮快速设定 25 分钟番茄工作周期。',
      targetAudience: '程序员与居家办公人士',
      formFactor: 'desktop',
      painPoints: ['手机番茄钟容易被消息打断', '塑料倒计时器没有阻尼手感'],
      valueProposition: '旋钮盲操 + OLED 极简倒计时',
    },
    enclosure: {
      widthMm: 80,
      heightMm: 50,
      thicknessMm: 11, // intentionally thin to verify auto-fit Z-stackup protection
      style: 'pebble-capsule',
      primaryColor: '#252B36',
      secondaryColor: '#14181F',
      accentColor: '#F59E0B',
      finish: 'anodized',
    },
    blocks: [
      { id: 'd1', name: '1.54寸 OLED 屏', category: 'display', widthMm: 42, heightMm: 28, thicknessMm: 2.0, weightG: 8, costCny: 18, zLayer: 'top-cover', color: '#111827' },
      { id: 'm1', name: 'ESP32-C3 主控', category: 'mcu', widthMm: 18, heightMm: 15, thicknessMm: 3.0, weightG: 3.5, costCny: 10, zLayer: 'pcb-top', color: '#334155' },
      { id: 'a1', name: '线性震动马达', category: 'audio', widthMm: 14, heightMm: 10, thicknessMm: 3.2, weightG: 4.5, costCny: 6, zLayer: 'pcb-top', color: '#F59E0B' },
      { id: 'b1', name: '800mAh 锂电池', category: 'battery', widthMm: 36, heightMm: 24, thicknessMm: 4.5, weightG: 16, costCny: 9, zLayer: 'pcb-bottom', color: '#64748B' },
    ],
    interfaces: [
      { id: 'i1', name: 'USB-C 供电口', type: 'usb-c', face: 'bottom', offsetXMm: 0, offsetYMm: 0, widthMm: 9.2, heightMm: 3.4, depthMm: 7.2, bindToPcbEdge: true },
      { id: 'i2', name: '侧边编码旋钮', type: 'dial', face: 'right', offsetXMm: 0, offsetYMm: 0, widthMm: 13, heightMm: 6.5, depthMm: 5, bindToPcbEdge: true },
    ],
    ux: {
      controls: [{ id: 'c1', name: '侧边旋钮', type: 'knob', face: 'right', offsetXMm: 0, offsetYMm: 0, color: '#F59E0B' }],
      screen: {
        displayType: 'oled',
        screens: [
          { id: 's1', name: '番茄倒计时', layout: 'status', title: 'FOCUS TIMER', subtitle: '旋钮调节时长', primaryValue: '25:00', unit: 'MIN', footerHint: '按下开始专注' },
        ],
      },
    },
  };

  const spec = sanitizeGeneratedSpec(rawFromGemini, {
    name: 'DeskFocus 番茄钟',
    ideaPrompt: '磁吸桌面番茄钟，带编码旋钮和 OLED 屏幕',
    formFactor: 'desktop',
    style: 'pebble-capsule',
    targetRetailPrice: 149,
    targetMarginPercent: 65,
    mode: 'idea',
  });

  assert.equal(spec.meta.name, 'DeskFocus 番茄钟');
  assert.equal(spec.enclosure.finish, 'anodized');
  assert.equal(spec.blocks.length, 4);
  assert.ok(spec.enclosure.thicknessMm >= 13.5, 'Thickness should auto-expand to prevent Z overflow');
  const errors = checkPcbClearance(spec).filter((i) => i.severity === 'error');
  assert.equal(errors.length, 0, `Expected zero clearance errors after sanitize, got: ${JSON.stringify(errors)}`);
});
