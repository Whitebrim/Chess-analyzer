import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  boardUvToImage,
  classifyRgbTile,
  decode,
  guessFlip,
  parseModelBuffer,
  rectToQuad,
  solveHomography,
} from '../vision';

describe('vision.ts PCN2 float16 CNN loader, curved geometry & inference', () => {
  it('loads public/data/pieces.bin (2 PCN2 models) cleanly with finite weights', () => {
    const raw = readFileSync(resolve(process.cwd(), 'public/data/pieces.bin'));
    const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
    const models = parseModelBuffer(ab);
    expect(models.length).toBe(2);
    for (const net of models) {
      expect(net.version).toBe(2);
      expect(net.weights.length).toBe(14);
      for (const layer of net.weights) {
        let nonFinite = 0;
        for (let i = 0; i < layer.length; i++) {
          if (!Number.isFinite(layer[i])) nonFinite++;
        }
        expect(nonFinite).toBe(0);
      }
    }
  });

  it('classifies a solid empty square as empty (class 0) with high confidence', () => {
    const raw = readFileSync(resolve(process.cwd(), 'public/data/pieces.bin'));
    const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
    const models = parseModelBuffer(ab);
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

  it('maps flat and curved-monitor BoardQuad coordinates accurately', () => {
    const flat = rectToQuad({ x: 100, y: 50, s: 40 }); // 320x320 board at (100, 50)
    const H = solveHomography(flat.corners);
    const c = boardUvToImage(flat, 0.5, 0.5, H);
    expect(c.x).toBeCloseTo(260, 4);
    expect(c.y).toBeCloseTo(210, 4);

    // Curved monitor: bowTop/bowBot shift center vertically while keeping left/right edges fixed
    const curved = { ...flat, bowTop: 0.04, bowBot: 0.04, curveX: 0.05 };
    const leftEdge = boardUvToImage(curved, 0, 0.5, H);
    const rightEdge = boardUvToImage(curved, 1, 0.5, H);
    const mid = boardUvToImage(curved, 0.5, 0.5, H);
    expect(leftEdge.x).toBeCloseTo(100, 4);
    expect(leftEdge.y).toBeCloseTo(210, 4);
    expect(rightEdge.x).toBeCloseTo(420, 4);
    expect(rightEdge.y).toBeCloseTo(210, 4);
    expect(mid.y).toBeCloseTo(210 + 0.04 * 320, 3);
  });
});
