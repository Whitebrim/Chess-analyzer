import { describe, expect, it } from 'vitest';
import { addMove, createNode } from '../tree';
import { reviewMove } from '../classify';
import { generateCommentary } from '../commentary';
import { allHanging, capturedPieces } from '../tactics';
import { fenKey } from '../utils';
import type { EvalRecord } from '../types';

function evalMap(entries: [string, EvalRecord][]) {
  const m = new Map<string, EvalRecord>();
  for (const [fen, rec] of entries) m.set(fenKey(fen), rec);
  return (fen: string) => m.get(fenKey(fen)) || null;
}

describe('Brilliant move & tactics classification (Bug #7)', () => {
  it('does NOT classify pawn promotion into attack (e8=Q with Rxe8) as brilliant', () => {
    // White pawn on e7 promotes to Queen on e8, attacked by Black rook on a8 (undefended e8)
    const startFen = 'r5k1/4Pppp/8/8/8/8/5PPP/R5K1 w - - 0 30';
    const root = createNode(null, startFen);
    const promo = addMove(root, 'e7e8q', { game: true });

    const getEval = evalMap([
      [
        startFen,
        {
          d: 18,
          f: 1,
          lim: 18,
          k: 2,
          lines: [
            { cp: 120, mate: null, pv: ['e7e8q', 'a8e8', 'a1a7'] },
            { cp: -50, mate: null, pv: ['a1a7', 'a8e8', 'g1f1'] },
          ],
        },
      ],
      [
        promo.fen,
        {
          d: 18,
          f: 1,
          lim: 18,
          k: 1,
          lines: [{ cp: -120, mate: null, pv: ['a8e8', 'a1a7', 'g7g6'] }],
        },
      ],
    ]);

    const rv = reviewMove(promo, getEval, null);
    expect(rv).not.toBeNull();
    expect(rv!.cls).not.toBe('brilliant');
    expect(['best', 'great']).toContain(rv!.cls);
  });

  it('does NOT classify pawn promotion defended by rook (e8=Q Rxe8 Rxe8#) as brilliant', () => {
    const startFen = 'r5k1/4Pppp/8/8/8/8/5PPP/4R1K1 w - - 0 30';
    const root = createNode(null, startFen);
    const promo = addMove(root, 'e7e8q', { game: true });

    const getEval = evalMap([
      [
        startFen,
        {
          d: 18,
          f: 1,
          lim: 18,
          k: 2,
          lines: [
            { cp: null, mate: 2, pv: ['e7e8q', 'a8e8', 'e1e8'] },
            { cp: 20, mate: null, pv: ['g1f1', 'a8e8'] },
          ],
        },
      ],
      [
        promo.fen,
        {
          d: 18,
          f: 1,
          lim: 18,
          k: 1,
          lines: [{ cp: null, mate: -1, pv: ['a8e8', 'e1e8'] }],
        },
      ],
    ]);

    const rv = reviewMove(promo, getEval, null);
    expect(rv).not.toBeNull();
    expect(rv!.cls).not.toBe('brilliant');
  });

  it('does NOT classify capture-promotion into recapture (exd8=Q Qxd8) as brilliant', () => {
    const startFen = '3r2k1/2q1Pppp/8/8/8/8/5PPP/3R2K1 w - - 0 30';
    const root = createNode(null, startFen);
    const promo = addMove(root, 'e7d8q', { game: true });

    const getEval = evalMap([
      [
        startFen,
        {
          d: 18,
          f: 1,
          lim: 18,
          k: 2,
          lines: [
            { cp: 450, mate: null, pv: ['e7d8q', 'c7d8', 'd1d8'] },
            { cp: 0, mate: null, pv: ['d1d8', 'c7d8', 'e7d8q'] },
          ],
        },
      ],
      [
        promo.fen,
        {
          d: 18,
          f: 1,
          lim: 18,
          k: 1,
          lines: [{ cp: -450, mate: null, pv: ['c7d8', 'd1d8'] }],
        },
      ],
    ]);

    const rv = reviewMove(promo, getEval, null);
    expect(rv).not.toBeNull();
    expect(rv!.cls).not.toBe('brilliant');
  });

  it('ignores pinned attackers when computing hanging pieces', () => {
    // White rook on e1 pins Black queen on e5 to Black king on e8.
    // White bishop on d4 is geometrically attacked by Black queen on e5,
    // but Black queen CANNOT legally capture d4 because it is pinned along the e-file!
    const fen = '4k3/8/8/4q3/3B4/8/8/4R1K1 b - - 0 1';
    const hangs = allHanging(fen, 'w');
    expect(hangs.find((h) => h.square === 'd4')).toBeUndefined();
  });

  it('detects a genuine Greek Gift bishop sacrifice (Bxh7+) as brilliant', () => {
    const startFen = 'r1bq1rk1/ppp2ppp/2n1p3/3pP3/3P4/2PB1N2/PP3PPP/R1BQK2R w KQ - 0 9';
    const root = createNode(null, startFen);
    const sac = addMove(root, 'd3h7', { game: true });

    const getEval = evalMap([
      [
        startFen,
        {
          d: 18,
          f: 1,
          lim: 18,
          k: 2,
          lines: [
            { cp: 320, mate: null, pv: ['d3h7', 'g8h7', 'f3g5', 'h7g8', 'd1h5'] },
            { cp: 40, mate: null, pv: ['e1g1', 'f8e8', 'b2b3'] },
          ],
        },
      ],
      [
        sac.fen,
        {
          d: 18,
          f: 1,
          lim: 18,
          k: 1,
          lines: [{ cp: -320, mate: null, pv: ['g8h7', 'f3g5', 'h7g8', 'd1h5'] }],
        },
      ],
    ]);

    const rv = reviewMove(sac, getEval, null);
    expect(rv).not.toBeNull();
    expect(rv!.cls).toBe('brilliant');
    expect(rv!.sacrifice?.square).toBe('h7');
    expect(rv!.sacrifice?.piece).toBe('b');
    expect(rv!.sacrifice?.captureUci).toBe('g8h7');

    // Bilingual commentary check
    const ru = generateCommentary(sac, rv!, 'ru');
    const en = generateCommentary(sac, rv!, 'en');
    expect(ru.text).toMatch(/жертва/i);
    expect(en.text).toMatch(/sacrifice/i);
  });

  it('does NOT mark sacrifice brilliant when position is already +10 by any move', () => {
    const startFen = '6k1/5ppp/8/8/8/3B4/5PPP/Q3R1K1 w - - 0 1';
    const root = createNode(null, startFen);
    const move = addMove(root, 'd3h7', { game: true });

    const getEval = evalMap([
      [
        startFen,
        {
          d: 18,
          f: 1,
          lim: 18,
          k: 2,
          lines: [
            { cp: 1100, mate: null, pv: ['d3h7', 'g8h7', 'a1a8'] },
            { cp: 1050, mate: null, pv: ['e1e8', 'g8h7'] },
          ],
        },
      ],
      [
        move.fen,
        {
          d: 18,
          f: 1,
          lim: 18,
          k: 1,
          lines: [{ cp: -1100, mate: null, pv: ['g8h7', 'a1a8'] }],
        },
      ],
    ]);

    const rv = reviewMove(move, getEval, null);
    expect(rv).not.toBeNull();
    expect(rv!.cls).not.toBe('brilliant');
  });

  it('computes captured pieces and material advantage accurately', () => {
    // Missing Black Queen, White has +9
    const fen = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const cap = capturedPieces(fen);
    expect(cap.wCaptured).toEqual(['q']);
    expect(cap.bCaptured).toEqual([]);
    expect(cap.wAdv).toBe(9);
    expect(cap.bAdv).toBe(0);
  });
});
