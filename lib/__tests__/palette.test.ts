import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  COLOR_NAMES,
  PALETTES,
  cssVarName,
  themeCss,
  type ColorName,
  type Scheme,
} from '../../constants/palette';

type Rgba = [number, number, number, number];

const parse = (value: string): Rgba => {
  if (value.startsWith('#')) {
    const n = parseInt(value.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const parts = value.match(/[\d.]+/g)!.map(Number);
  return [parts[0], parts[1], parts[2], parts[3] ?? 1];
};

/** What a translucent colour looks like once it is on a surface. */
const over = (top: Rgba, base: Rgba): Rgba => [
  top[0] * top[3] + base[0] * (1 - top[3]),
  top[1] * top[3] + base[1] * (1 - top[3]),
  top[2] * top[3] + base[2] * (1 - top[3]),
  1,
];

const luminance = ([r, g, b]: Rgba) => {
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

const contrast = (a: Rgba, b: Rgba) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const SCHEMES: Scheme[] = ['dusk', 'daylight'];
const SURFACES: ColorName[] = ['ground', 'raised'];
const HUES = ['indigo', 'coral', 'mint', 'gold', 'danger'] as const;

for (const scheme of SCHEMES) {
  const palette = PALETTES[scheme];
  const color = (name: ColorName) => parse(palette[name]);
  const assertReadable = (text: ColorName, surface: Rgba, where: string, minimum = 4.5) => {
    const ratio = contrast(color(text), surface);
    assert.ok(ratio >= minimum, `${scheme}: ${text} on ${where} is ${ratio.toFixed(2)}:1`);
  };

  describe(`${scheme}: text is readable`, () => {
    it('body, supporting and caption text on every surface', () => {
      for (const surface of [...SURFACES, 'raised2'] as ColorName[]) {
        for (const text of ['text', 'text2', 'text3'] as ColorName[]) {
          assertReadable(text, color(surface), surface);
        }
      }
    });

    it('each hue as text on the ground and on cards', () => {
      for (const surface of SURFACES) {
        for (const hue of HUES) assertReadable(`${hue}Ink`, color(surface), surface);
      }
    });

    it('each hue as text on its own wash, which is what a status chip is', () => {
      for (const surface of SURFACES) {
        for (const hue of HUES) {
          const chip = over(color(`${hue}Wash`), color(surface));
          assertReadable(`${hue}Ink`, chip, `${hue} wash over ${surface}`);
          // Longer explanations inside a tinted banner use the body colour.
          assertReadable('text2', chip, `${hue} wash over ${surface}`);
        }
      }
    });

    it('labels on solid buttons', () => {
      assertReadable('onIndigo', color('indigo'), 'indigo');
      assertReadable('onCoral', color('coral'), 'coral');
      assertReadable('onMint', color('mint'), 'mint');
      assertReadable('onDanger', color('danger'), 'danger');
    });

    it('icons drawn in a hue stand out from the surface', () => {
      for (const surface of SURFACES) {
        for (const hue of ['indigo', 'danger'] as const) {
          assertReadable(hue, color(surface), surface, 3);
        }
      }
    });
  });
}

describe('themeCss', () => {
  it('defines every colour in both modes', () => {
    const css = themeCss();
    for (const name of COLOR_NAMES) {
      const count = css.split(`${cssVarName(name)}:`).length - 1;
      assert.equal(count, 2, `${name} is declared ${count} times`);
    }
  });

  it('follows the device setting rather than choosing one', () => {
    assert.match(themeCss(), /@media \(prefers-color-scheme:dark\)/);
    assert.match(themeCss(), /color-scheme:light dark/);
  });

  it('gives no two colours the same variable', () => {
    const names = COLOR_NAMES.map(cssVarName);
    assert.equal(new Set(names).size, names.length);
  });
});
