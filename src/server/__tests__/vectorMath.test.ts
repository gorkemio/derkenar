import { describe, expect, it } from 'vitest';
import { bufferToFloat32, cosineSimilarity, float32ToBuffer } from '../vectorMath.js';

describe('vectorMath', () => {
  it('round-trips Float32 vectors through Buffer cleanly', () => {
    const input = [0.25, -0.5, 0.75, 1.0];
    const buf = float32ToBuffer(input);
    const out = bufferToFloat32(buf);
    expect(out.length).toBe(4);
    expect(out[0]).toBeCloseTo(0.25);
    expect(out[1]).toBeCloseTo(-0.5);
    expect(out[2]).toBeCloseTo(0.75);
    expect(out[3]).toBeCloseTo(1.0);
  });

  it('computes cosine similarity accurately', () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1);
  });
});
