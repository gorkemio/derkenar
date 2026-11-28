import { describe, expect, it } from 'vitest';
import { createRecipe, ebruBaseColor, renderEbru, renderEbruFromSeed } from './ebru';

function digest(pixels: Uint8ClampedArray): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < pixels.length; i += 7) {
    h ^= pixels[i];
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

describe('ebru motoru', () => {
  it('aynı tohum her zaman aynı görüntüyü verir', () => {
    const a = renderEbruFromSeed('belge-1', 24, 32, { ss: 1 });
    const b = renderEbruFromSeed('belge-1', 24, 32, { ss: 1 });
    expect(digest(a.pixels)).toBe(digest(b.pixels));
    expect(a.dominant).toEqual(b.dominant);
  });

  it('farklı tohumlar farklı görüntü verir', () => {
    const a = renderEbruFromSeed('belge-1', 24, 32, { ss: 1 });
    const b = renderEbruFromSeed('belge-2', 24, 32, { ss: 1 });
    expect(digest(a.pixels)).not.toBe(digest(b.pixels));
  });

  it('yüzeyi boyayla kaplar ve baskın renkleri paletten seçer', () => {
    const recipe = createRecipe('kapak', { pattern: 'tarakli', palette: 0 });
    const img = renderEbru(recipe, 30, 40, { ss: 1 });
    expect(img.pixels.length).toBe(30 * 40 * 4);
    const palette = [recipe.palette.base, ...recipe.palette.pigments];
    for (const c of img.dominant) expect(palette).toContain(c);
    expect(img.dominant[0]).not.toBe(recipe.palette.base);
  });

  it('zemin rengi tarifle tutarlıdır', () => {
    expect(ebruBaseColor('kapak')).toBe(createRecipe('kapak').palette.base);
  });
});
