import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifyRgbTile, decode, guessFlip, parsePcn1Buffer } from '../vision';

describe('vision.ts PCN1 float16 CNN loader & inference', () => {
  it('loads public/data/pieces.bin (2 PCN1 models) cleanly with finite weights', () => {
    const raw = readFileSync(resolve(process.cwd(), 'public/data/pieces.bin'));
    const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
    const models = parsePcn1Buffer(ab);
    expect(models.length).toBe(2);
    for (const net of models) {
      expect(net.length).toBe(10);
      for (const layer of net) {
        for (let i = 0; i < layer.length; i++) {
          expect(Number.isFinite(layer[i])).toBe(true);
        }
      }
    }
  });

  it('classifies a solid empty square as empty (class 0) with high confidence', () => {
    const raw = readFileSync(resolve(process.cwd(), 'public/data/pieces.bin'));
    const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
    const models = parsePcn1Buffer(ab);
    const emptyRgb = new Uint8Array(32 * 32 * 3);
    for (let i = 0; i < emptyRgb.length; i += 3) {
      emptyRgb[i] = 236;
      emptyRgb[i + 1] = 217;
      emptyRgb[i + 2] = 185;
    }
    const probs = classifyRgbTile(emptyRgb, models);
    expect(probs[0]).toBeGreaterThan(0.85);
    const decoded = decode(Array.from({ length: 64 }, () => probs), false);
    expect(decoded.cells.every((c) => c === '')).toBe(true);
    expect(decoded.unsure.length).toBe(0);
    expect(guessFlip(Array.from({ length: 64 }, () => probs)).flipped).toBe(false);
  });
});
