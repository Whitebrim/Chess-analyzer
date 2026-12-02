import type {
  AccuracyResult,
  Color,
  GamePhase,
  GameRatingResult,
  KeyMoment,
  MoveNode,
  PhaseAccuracy,
} from './types';
import { inBook, type OpeningBook } from './openings';
import { clamp, VAL } from './utils';

function stdev(a: number[]): number {
  const m = a.reduce((s, x) => s + x, 0) / a.length;
  return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / a.length);
}

/** Lichess-style accuracy from win% sequence (white view) for positions 0..n. */
export function gameAccuracy(wp: number[], firstColor: Color = 'w'): AccuracyResult | null {
  const n = wp.length - 1;
  if (n < 2) return null;
  const ws = clamp(Math.floor(n / 10), 2, 8);
  const windows: number[][] = [];
  for (let i = 0; i < ws - 2; i++) windows.push(wp.slice(0, ws));
  for (let k = 0; k + ws <= wp.length; k++) windows.push(wp.slice(k, k + ws));
  const weights = windows.slice(0, n).map((w) => clamp(stdev(w), 0.5, 12));

  const acc: Record<Color, [number, number][]> = { w: [], b: [] };
  const perMove: number[] = [];

  for (let i = 0; i < n; i++) {
    const mover: Color = (i % 2 === 0) === (firstColor === 'w') ? 'w' : 'b';
    const before = mover === 'w' ? wp[i] : 100 - wp[i];
    const after = mover === 'w' ? wp[i + 1] : 100 - wp[i + 1];
    const d = Math.max(0, before - after);
    const a = clamp(103.1668100711649 * Math.exp(-0.04354415386753951 * d) - 3.166924740191411 + 1, 0, 100);
    acc[mover].push([a, weights[i] ?? 1]);
    perMove.push(a);
  }

  const out: AccuracyResult = { w: null, b: null, perMove };
  for (const c of ['w', 'b'] as const) {
    const lst = acc[c];
    if (!lst.length) continue;
    const wm = lst.reduce((s, [a, w]) => s + a * w, 0) / lst.reduce((s, [, w]) => s + w, 0);
    const hm = lst.length / lst.reduce((s, [a]) => s + 1 / Math.max(a, 0.01), 0);
    out[c] = Math.round(((wm + hm) / 2) * 10) / 10;
  }
  return out;
}

function nonPawnMaterial(fen: string): { w: number; b: number; queens: number } {
  let w = 0;
  let b = 0;
  let queens = 0;
  for (const ch of fen.split(' ')[0]) {
    const lo = ch.toLowerCase();
    if (lo === 'n' || lo === 'b' || lo === 'r' || lo === 'q') {
      const v = VAL[lo];
      if (ch === ch.toUpperCase()) w += v;
      else b += v;
      if (lo === 'q') queens++;
    }
  }
  return { w, b, queens };
}

/** Assign each move in `line` to opening, middlegame, or endgame. */
export function detectPhases(line: MoveNode[], book: OpeningBook | null): GamePhase[] {
  const phases: GamePhase[] = [];
  let leftOpening = false;
  let inEndgame = false;

  for (let i = 0; i < line.length; i++) {
    const n = line[i];
    const mat = nonPawnMaterial(n.fen);
    if (!inEndgame) {
      if ((mat.w <= 13 && mat.b <= 13) || (mat.queens === 0 && mat.w <= 18 && mat.b <= 18)) {
        inEndgame = true;
      }
    }
    if (inEndgame) {
      phases.push('endgame');
      continue;
    }
    if (!leftOpening) {
      const stillBook = book ? inBook(n, book) : false;
      if (!stillBook && i >= 14) {
        leftOpening = true;
      } else if (i >= 24) {
        leftOpening = true;
      }
    }
    phases.push(leftOpening ? 'middlegame' : 'opening');
  }
  return phases;
}

/** Per-phase accuracy (Opening / Middlegame / Endgame) for both sides. */
export function computePhaseAccuracy(
  line: MoveNode[],
  acc: AccuracyResult | null,
  book: OpeningBook | null,
): PhaseAccuracy[] {
  if (!acc || acc.perMove.length !== line.length) return [];
  const phases = detectPhases(line, book);
  const buckets: Record<GamePhase, { w: number[]; b: number[] }> = {
    opening: { w: [], b: [] },
    middlegame: { w: [], b: [] },
    endgame: { w: [], b: [] },
  };

  for (let i = 0; i < line.length; i++) {
    const n = line[i];
    if (!n.color) continue;
    buckets[phases[i]][n.color].push(acc.perMove[i]);
  }

  const avg = (arr: number[]) => (arr.length ? Math.round((arr.reduce((s, x) => s + x, 0) / arr.length) * 10) / 10 : null);

  return (['opening', 'middlegame', 'endgame'] as GamePhase[])
    .filter((ph) => buckets[ph].w.length > 0 || buckets[ph].b.length > 0)
    .map((ph) => ({
      phase: ph,
      w: avg(buckets[ph].w),
      b: avg(buckets[ph].b),
      movesW: buckets[ph].w.length,
      movesB: buckets[ph].b.length,
    }));
}

/**
 * Chess.com-inspired estimated Game Rating based on player accuracy and (when available)
 * known Elo headers from the PGN. Rounded to the nearest 50.
 */
export function estimateGameRating(
  acc: AccuracyResult | null,
  headers: Record<string, string>,
): GameRatingResult {
  if (!acc) return { w: null, b: null };
  const parseElo = (v?: string) => {
    const n = parseInt(v || '', 10);
    return Number.isFinite(n) && n >= 200 && n <= 3500 ? n : null;
  };
  const wElo = parseElo(headers.WhiteElo);
  const bElo = parseElo(headers.BlackElo);
  const avgElo = wElo && bElo ? (wElo + bElo) / 2 : wElo || bElo || null;

  const scoreFor = (a: number | null, ownElo: number | null): number | null => {
    if (a == null) return null;
    // Baseline curve mapping accuracy (30..100%) -> Elo (400..2850)
    const baseline = 350 + 2500 * Math.pow(clamp((a - 25) / 75, 0, 1), 1.55);
    const blended = avgElo ? baseline * 0.65 + (ownElo ?? avgElo) * 0.35 : baseline;
    return Math.round(clamp(blended, 300, 3100) / 50) * 50;
  };

  return {
    w: scoreFor(acc.w, wElo),
    b: scoreFor(acc.b, bElo),
  };
}

/** Curated key moments for Guided Review walkthrough, in chronological order. */
export function selectKeyMoments(line: MoveNode[]): KeyMoment[] {
  const scored: KeyMoment[] = [];
  for (const n of line) {
    const rv = n.review;
    if (!rv) continue;
    let priority = 0;
    if (rv.cls === 'brilliant') priority = 100;
    else if (rv.facts.isMate) priority = 95;
    else if (rv.cls === 'blunder') priority = 90 + Math.min(9, Math.round(rv.epl * 15));
    else if (rv.cls === 'great') priority = 80;
    else if (rv.cls === 'miss') priority = 75 + Math.min(9, Math.round(rv.epl * 15));
    else if (rv.cls === 'mistake') priority = 60 + Math.min(9, Math.round(rv.epl * 15));
    if (priority > 0) scored.push({ node: n, priority });
  }
  return scored;
}
