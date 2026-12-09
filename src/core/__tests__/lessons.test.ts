import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { OPENINGS_COURSE } from '../../data/openingsCourse';
import { ENDGAMES_COURSE } from '../../data/endgamesCourse';

const SQ_RE = /^[a-h][1-8]$/;

describe('Openings & Endgames courses data integrity', () => {
  it('validates all 8 openings, 25 branches, and every SAN move in chess.js', () => {
    expect(OPENINGS_COURSE.length).toBeGreaterThanOrEqual(8);
    const seenOpeningIds = new Set<string>();

    for (const op of OPENINGS_COURSE) {
      expect(seenOpeningIds.has(op.id)).toBe(false);
      seenOpeningIds.add(op.id);
      expect(op.name.ru.length).toBeGreaterThan(2);
      expect(op.name.en.length).toBeGreaterThan(2);
      expect(op.memoryRule.ru.length).toBeGreaterThan(10);
      expect(op.memoryRule.en.length).toBeGreaterThan(10);
      expect(() => new Chess(op.previewFen)).not.toThrow();
      expect(op.branches.length).toBeGreaterThanOrEqual(3);

      const seenBranchIds = new Set<string>();
      for (const br of op.branches) {
        expect(seenBranchIds.has(br.id)).toBe(false);
        seenBranchIds.add(br.id);
        const c = new Chess();
        for (const st of br.steps) {
          const mv = c.move(st.san);
          expect(mv, `${op.id}/${br.id} illegal move: ${st.san}`).toBeTruthy();
          expect(st.explain.ru.length).toBeGreaterThan(2);
          expect(st.explain.en.length).toBeGreaterThan(2);
          for (const a of st.arrows || []) {
            expect(a.from).toMatch(SQ_RE);
            expect(a.to).toMatch(SQ_RE);
          }
          for (const t of st.targets || []) {
            expect(t).toMatch(SQ_RE);
          }
        }
      }
    }
  });

  it('validates all 6 endgame lessons, practice FENs, and confirms mating demos reach checkmate', () => {
    expect(ENDGAMES_COURSE.length).toBe(6);
    const seenIds = new Set<string>();

    for (const eg of ENDGAMES_COURSE) {
      expect(seenIds.has(eg.id)).toBe(false);
      seenIds.add(eg.id);
      expect(() => new Chess(eg.previewFen)).not.toThrow();
      expect(eg.practice.length).toBeGreaterThanOrEqual(2);
      for (const pos of eg.practice) {
        expect(() => new Chess(pos.fen)).not.toThrow();
      }

      const c = new Chess(eg.demoStartFen);
      for (const st of eg.demoSteps) {
        const mv = c.move(st.san);
        expect(mv, `${eg.id} illegal demo move: ${st.san}`).toBeTruthy();
        for (const a of st.arrows || []) {
          expect(a.from).toMatch(SQ_RE);
          expect(a.to).toMatch(SQ_RE);
        }
        for (const t of st.targets || []) {
          expect(t).toMatch(SQ_RE);
        }
      }

      if (eg.goalType === 'mate') {
        expect(c.isCheckmate(), `${eg.id} demo should end in checkmate`).toBe(true);
      } else {
        // King + Pawn demo should finish with a promoted White Queen on the board
        expect(c.fen().split(' ')[0]).toContain('Q');
      }
    }
  });
});
