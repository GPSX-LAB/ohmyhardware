import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPartDatasheetSvg,
  createBlockFromStandard,
  createInterfaceFromStandard,
  getStandardInterfaces,
  getStandardPartById,
  getStandardPeripherals,
  resolveBlockRenderKind,
  resolveInterfaceRenderKind,
  STANDARD_PARTS_CATALOG,
} from './standardPartsLibrary';
import type { HardwareInterface, PhysicalBlock } from '../types/spec';

test('standard parts catalog has authentic positive dimensions and valid SVG datasheets', () => {
  const ifaces = getStandardInterfaces();
  const peripherals = getStandardPeripherals();

  assert.ok(ifaces.length >= 15, 'Should provide at least 15 standard interfaces');
  assert.ok(peripherals.length >= 9, 'Should provide at least 9 standard peripheral modules');
  assert.equal(ifaces.length + peripherals.length, STANDARD_PARTS_CATALOG.length);

  for (const part of STANDARD_PARTS_CATALOG) {
    assert.ok(part.bodyMm.width > 0 && part.bodyMm.height > 0 && part.bodyMm.depth > 0, part.id);
    assert.ok(part.standardRef.length > 3, part.id);
    assert.ok(part.engineeringTips.length >= 1, part.id);

    const svg = buildPartDatasheetSvg(part);
    assert.ok(svg.includes('<svg') && svg.includes('</svg>'), `SVG valid for ${part.id}`);
    assert.ok(svg.includes('STD:'), `Datasheet footer present for ${part.id}`);
  }
});

test('resolveInterfaceRenderKind recognizes explicit standards and infers legacy named ports', () => {
  const legacyHdmi: HardwareInterface = {
    id: 'i-hdmi',
    name: 'HDMI输入',
    type: 'tf-slot',
    face: 'left',
    offsetXMm: 0,
    offsetYMm: 0,
    widthMm: 15,
    heightMm: 6,
    depthMm: 11,
    orientation: 'horizontal',
    bindToPcbEdge: true,
  };
  assert.equal(resolveInterfaceRenderKind(legacyHdmi), 'hdmi');

  const rj45: HardwareInterface = {
    ...legacyHdmi,
    name: '千兆网口',
    type: 'rj45',
  };
  assert.equal(resolveInterfaceRenderKind(rj45), 'rj45');

  const smaByName: HardwareInterface = {
    ...legacyHdmi,
    name: 'LoRa SMA 天线座',
    type: 'pogo-pin',
  };
  assert.equal(resolveInterfaceRenderKind(smaByName), 'sma');
});

test('createInterfaceFromStandard and createBlockFromStandard preserve datasheet specs and linkage', () => {
  const hdmiStd = getStandardPartById('std-hdmi-type-a');
  assert.ok(hdmiStd);
  const createdIf = createInterfaceFromStandard(hdmiStd, { face: 'back' });
  assert.equal(createdIf.type, 'hdmi');
  assert.equal(createdIf.face, 'back');
  assert.equal(createdIf.standardPartId, 'std-hdmi-type-a');
  assert.equal(createdIf.widthMm, hdmiStd.cutoutMm?.width);
  assert.equal(createdIf.depthMm, hdmiStd.bodyMm.depth);

  const espStd = getStandardPartById('std-esp32-s3-wroom');
  assert.ok(espStd);
  const createdBlk = createBlockFromStandard(espStd);
  assert.equal(createdBlk.standardPartId, 'std-esp32-s3-wroom');
  assert.equal(createdBlk.widthMm, 18);
  assert.equal(createdBlk.heightMm, 25.5);
  assert.equal(resolveBlockRenderKind(createdBlk), 'esp32-wroom');

  const generic18650: PhysicalBlock = {
    id: 'b-cell',
    name: '18650 电池',
    category: 'battery',
    widthMm: 65,
    heightMm: 18.4,
    thicknessMm: 18.4,
    weightG: 46,
    costCny: 18,
    xMm: 0,
    yMm: 0,
    zLayer: 'pcb-bottom',
    color: '#0ea5e9',
  };
  assert.equal(resolveBlockRenderKind(generic18650), 'cell-18650');
});
