import { describe, expect, it } from 'vitest';
import { exportLinearPgnToNode, parseGame } from '../pgn';
import { addMove, gameLine } from '../tree';
import { computePhaseAccuracy, estimateGameRating, gameAccuracy } from '../accuracy';
import { winPct } from '../utils';

describe('PGN export up to current position (Bug #4)', () => {
  it('merges original PGN up to branch point with user-played moves without parentheses', () => {
    const raw = `[Event "Test Game"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 1-0`;

    const parsed = parseGame(raw);
    const line = gameLine(parsed.root);
    // Navigate to after 2...Nc6 (index 3: e4, e5, Nf3, Nc6)
    const branchNode = line[3];
    expect(branchNode.san).toBe('Nc6');

    // User plays their own line: 3. Bc4 Bc5 4. c3
    const u1 = addMove(branchNode, 'Bc4', { asVariation: true });
    const u2 = addMove(u1, 'Bc5', { asVariation: true });
    const u3 = addMove(u2, 'c3', { asVariation: true });

    const pgn = exportLinearPgnToNode({ headers: parsed.headers, root: parsed.root }, u3);
    expect(pgn).toContain('[White "Alice"]');
    expect(pgn).toContain('[Black "Bob"]');
    expect(pgn).toContain('[Result "*"]');
    expect(pgn).toContain('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 *');
    expect(pgn).not.toContain('Bb5');
    expect(pgn).not.toContain('(');

    // Ensure the exported PGN parses back cleanly as a valid game!
    const reparsed = parseGame(pgn);
    const reLine = gameLine(reparsed.root);
    expect(reLine.map((n) => n.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3']);
  });

  it('preserves original result only at exact end of original game', () => {
    const raw = `[White "A"]
[Black "B"]
[Result "1-0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;

    const parsed = parseGame(raw);
    const line = gameLine(parsed.root);

    const midPgn = exportLinearPgnToNode({ headers: parsed.headers, root: parsed.root }, line[2]);
    expect(midPgn).toContain('[Result "*"]');
    expect(midPgn).toContain('1. e4 e5 2. Qh5 *');

    const endPgn = exportLinearPgnToNode({ headers: parsed.headers, root: parsed.root }, line[line.length - 1]);
    expect(endPgn).toContain('[Result "1-0"]');
    expect(endPgn).toContain('4. Qxf7# 1-0');
  });

  it('handles custom FEN root starting with Black to move', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const parsed = parseGame(fen);
    const m1 = addMove(parsed.root, 'e5');
    const m2 = addMove(m1, 'Nf3');
    const pgn = exportLinearPgnToNode({ headers: parsed.headers, root: parsed.root }, m2);
    expect(pgn).toContain('[SetUp "1"]');
    expect(pgn).toContain(`[FEN "${fen}"]`);
    expect(pgn).toContain('1... e5 2. Nf3 *');
  });
});

describe('Accuracy, phases, and game rating', () => {
  it('computes accuracy, phase breakdown, and reasonable game rating', () => {
    const pgn = `1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O`;
    const parsed = parseGame(pgn);
    const line = gameLine(parsed.root);
    // Perfect stable evals around +20cp
    const wp = new Array(line.length + 1).fill(winPct(20));
    const acc = gameAccuracy(wp, 'w');
    expect(acc).not.toBeNull();
    expect(acc!.w).toBeGreaterThan(95);
    expect(acc!.b).toBeGreaterThan(95);

    const phases = computePhaseAccuracy(line, acc, null);
    expect(phases.length).toBeGreaterThanOrEqual(1);
    expect(phases[0].phase).toBe('opening');

    const rating = estimateGameRating(acc, { WhiteElo: '2000', BlackElo: '2000' });
    expect(rating.w).toBeGreaterThanOrEqual(2000);
    expect(rating.b).toBeGreaterThanOrEqual(2000);
  });
});
