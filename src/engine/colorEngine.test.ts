import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLOR_PRESET_LIST,
  COLOR_PRESETS,
  adjustSaturationAndBrightness,
  blendPalettes,
  hexToRgb,
  lerpHex,
  rgbToHex,
} from './colorEngine';

test('defines all 8 required color presets', () => {
  assert.equal(COLOR_PRESET_LIST.length, 8);
  const expected = [
    'electric_blue',
    'violet',
    'crimson_red',
    'arctic_cyan',
    'emerald_green',
    'amber',
    'white_plasma',
    'custom_rgb',
  ];
  for (const id of expected) {
    assert.ok(COLOR_PRESETS[id as keyof typeof COLOR_PRESETS], `missing preset ${id}`);
  }
});

test('converts hex to RGB and back accurately', () => {
  assert.deepEqual(hexToRgb('#3b82f6'), { r: 59, g: 130, b: 246 });
  assert.deepEqual(hexToRgb('#fff'), { r: 255, g: 255, b: 255 });
  assert.equal(rgbToHex({ r: 59, g: 130, b: 246 }), '#3b82f6');
  assert.equal(rgbToHex({ r: 300, g: -10, b: 128 }), '#ff0080');
});

test('interpolates and blends palettes smoothly', () => {
  assert.equal(lerpHex('#000000', '#ffffff', 0), '#000000');
  assert.equal(lerpHex('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(lerpHex('#000000', '#ff0000', 0.5), '#800000');

  const blended = blendPalettes(
    COLOR_PRESETS.electric_blue.palette,
    { mainParticles: '#ef4444' },
    0.5,
  );
  assert.notEqual(blended.mainParticles, COLOR_PRESETS.electric_blue.palette.mainParticles);
  assert.equal(blended.orbitalTrails, COLOR_PRESETS.electric_blue.palette.orbitalTrails);
});

test('adjusts saturation and brightness within safe bounds', () => {
  const desaturated = adjustSaturationAndBrightness('#ff0000', 0, 1);
  const rgb = hexToRgb(desaturated);
  assert.equal(rgb.r, rgb.g);
  assert.equal(rgb.g, rgb.b);
});
