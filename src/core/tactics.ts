import { Chess } from 'chess.js';
import type {
  CheckInfo,
  Color,
  ForkTarget,
  HangingPiece,
  LineMaterialInfo,
  PieceType,
  PinInfo,
  SkewerInfo,
  TradeSummary,
} from './types';
import { AV, other, uciToMove, VAL } from './utils';

export interface BoardCell {
  t: PieceType;
  c: Color;
}

const FILES = 'abcdefgh';
export const sqIdx = (s: string): number => s.charCodeAt(0) - 97 + (s.charCodeAt(1) - 49) * 8;
export const idxSq = (i: number): string => FILES[i & 7] + ((i >> 3) + 1);

const KN: [number, number][] = [
  [1, 2], [2, 1], [2, -1], [1, -2],
  [-1, -2], [-2, -1], [-2, 1], [-1, 2],
];
const KG: [number, number][] = [
  [1, 0], [1, 1], [0, 1], [-1, 1],
  [-1, 0], [-1, -1], [0, -1], [1, -1],
];
const ORTHO: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG: [number, number][] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

export const NONE_HANGING: HangingPiece = Object.freeze({
  value: 0,
  effectiveLoss: 0,
  square: null,
  piece: null,
  legalCaptureUci: null,
});

export function parseBoard(fen: string): (BoardCell | null)[] {
  const b: (BoardCell | null)[] = new Array(64).fill(null);
  const rows = fen.split(' ')[0].split('/');
  for (let r = 0; r < 8; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        f += +ch;
      } else {
        b[(7 - r) * 8 + f] = {
          t: ch.toLowerCase() as PieceType,
          c: ch === ch.toUpperCase() ? 'w' : 'b',
        };
        f++;
      }
    }
  }
  return b;
}

export function kingIdx(b: (BoardCell | null)[], color: Color): number {
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (p && p.t === 'k' && p.c === color) return i;
  }
  return -1;
}

/** Raw geometric attackers of square index `i` by `color` (ignoring pins). */
export function attackersOfRaw(b: (BoardCell | null)[], i: number, color: Color): number[] {
  const out: number[] = [];
  const f = i & 7;
  const r = i >> 3;
  const at = (ff: number, rr: number) => (ff >= 0 && ff < 8 && rr >= 0 && rr < 8 ? rr * 8 + ff : -1);
  const pr = color === 'w' ? r - 1 : r + 1;
  for (const df of [-1, 1]) {
    const j = at(f + df, pr);
    if (j >= 0 && b[j] && b[j]!.c === color && b[j]!.t === 'p') out.push(j);
  }
  for (const [df, dr] of KN) {
    const j = at(f + df, r + dr);
    if (j >= 0 && b[j] && b[j]!.c === color && b[j]!.t === 'n') out.push(j);
  }
  for (const [df, dr] of KG) {
    const j = at(f + df, r + dr);
    if (j >= 0 && b[j] && b[j]!.c === color && b[j]!.t === 'k') out.push(j);
  }
  const sliders: [[number, number][], string][] = [
    [ORTHO, 'rq'],
    [DIAG, 'bq'],
  ];
  for (const [dirs, kinds] of sliders) {
    for (const [df, dr] of dirs) {
      let ff = f + df;
      let rr = r + dr;
      while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {
        const p = b[rr * 8 + ff];
        if (p) {
          if (p.c === color && kinds.includes(p.t)) out.push(rr * 8 + ff);
          break;
        }
        ff += df;
        rr += dr;
      }
    }
  }
  return out;
}

function isKingAttacked(b: (BoardCell | null)[], color: Color): boolean {
  const k = kingIdx(b, color);
  if (k < 0) return false;
  return attackersOfRaw(b, k, other(color)).length > 0;
}

/** True if moving piece from `from` to `to` does not leave `color`'s king in check. */
function isMoveKingSafe(b: (BoardCell | null)[], from: number, to: number, color: Color): boolean {
  const savedFrom = b[from];
  const savedTo = b[to];
  b[to] = savedFrom;
  b[from] = null;
  const safe = !isKingAttacked(b, color);
  b[from] = savedFrom;
  b[to] = savedTo;
  return safe;
}

/** Pin-aware attackers of square `i` by `color` (excludes pinned pieces and illegal king captures). */
export function attackersOf(b: (BoardCell | null)[], i: number, color: Color): number[] {
  const raw = attackersOfRaw(b, i, color);
  return raw.filter((from) => isMoveKingSafe(b, from, i, color));
}

function leastAttacker(b: (BoardCell | null)[], i: number, color: Color): number {
  let best = -1;
  for (const j of attackersOf(b, i, color)) {
    if (best < 0 || AV[b[j]!.t] < AV[b[best]!.t]) best = j;
  }
  return best;
}

/** Pin-aware static exchange evaluation on square index `i` with `side` capturing first. */
export function seeSwap(b0: (BoardCell | null)[], i: number, side: Color, forced = false): number | null {
  const b = b0.slice();
  if (!b[i]) return forced ? null : 0;
  let a = leastAttacker(b, i, side);
  if (a < 0) return forced ? null : 0;

  const gain: number[] = [AV[b[i]!.t] === 100 ? 100 : VAL[b[i]!.t]];
  let d = 0;
  let stm: Color = side;
  b[i] = b[a];
  b[a] = null;

  for (;;) {
    stm = other(stm);
    a = leastAttacker(b, i, stm);
    if (a < 0) break;
    d++;
    gain[d] = (b[i]!.t === 'k' ? 100 : VAL[b[i]!.t]) - gain[d - 1];
    b[i] = b[a];
    b[a] = null;
    if (d > 30) break;
  }
  while (d > 0) {
    gain[d - 1] = -Math.max(-gain[d - 1], gain[d]);
    d--;
  }
  return forced ? gain[0] : Math.max(0, gain[0]);
}

/** All pieces of `color` that stand to lose material if `other(color)` captures now (pin-aware). */
export function allHanging(fen: string, color: Color): HangingPiece[] {
  const b = parseBoard(fen);
  const opp = other(color);
  const stm = fen.split(' ')[1] as Color;
  const myKing = kingIdx(b, color);
  const oppKing = kingIdx(b, opp);

  if (stm === color && myKing >= 0 && attackersOfRaw(b, myKing, opp).length) {
    return [];
  }
  const onlyCheckers = stm === opp && oppKing >= 0 ? attackersOfRaw(b, oppKing, color) : null;
  if (onlyCheckers && onlyCheckers.length >= 2) return [];

  // When opponent is to move, build a map of exact legal captures per target square using chess.js
  let legalCapsByTarget: Map<string, { uci: string; piece: PieceType }[]> | null = null;
  if (stm === opp) {
    try {
      const c = new Chess(fen);
      legalCapsByTarget = new Map();
      for (const m of c.moves({ verbose: true })) {
        if (!m.captured) continue;
        const arr = legalCapsByTarget.get(m.to) || [];
        arr.push({ uci: m.from + m.to + (m.promotion || ''), piece: m.piece as PieceType });
        legalCapsByTarget.set(m.to, arr);
      }
    } catch {
      legalCapsByTarget = null;
    }
  }

  const results: HangingPiece[] = [];
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || p.c !== color || p.t === 'k') continue;
    if (onlyCheckers && onlyCheckers.length && !onlyCheckers.includes(i)) continue;
    const sq = idxSq(i);

    let legalCaptureUci: string | null = null;
    if (legalCapsByTarget) {
      const caps = legalCapsByTarget.get(sq);
      if (!caps || !caps.length) continue;
      caps.sort((x, y) => AV[x.piece] - AV[y.piece]);
      legalCaptureUci = caps[0].uci;
    } else {
      const atks = attackersOf(b, i, opp);
      if (!atks.length) continue;
      const least = leastAttacker(b, i, opp);
      if (least >= 0) legalCaptureUci = idxSq(least) + sq;
    }

    const g = seeSwap(b, i, opp) ?? 0;
    if (g > 0) {
      results.push({
        value: g,
        effectiveLoss: g,
        square: sq,
        piece: p.t,
        legalCaptureUci,
      });
    }
  }

  results.sort((a, c) => c.value - a.value || (VAL[c.piece!] ?? 0) - (VAL[a.piece!] ?? 0));
  return results;
}

/** Most valuable piece `color` stands to lose if opponent captures now. */
export function hanging(fen: string, color: Color): HangingPiece {
  const list = allHanging(fen, color);
  return list.length ? list[0] : NONE_HANGING;
}

/** Best outcome for side-to-move capturing on `sq` (may be negative); null if nothing can legally capture. */
export function captureOutcome(fen: string, sq: string): number | null {
  const b = parseBoard(fen);
  return seeSwap(b, sqIdx(sq), fen.split(' ')[1] as Color, true);
}

/** Valuable opponent pieces attacked by the piece on `sq` (a fork needs ≥ 2). */
export function forkTargets(fen: string, sq: string): ForkTarget[] | null {
  const b = parseBoard(fen);
  const i = sqIdx(sq);
  const p = b[i];
  if (!p) return null;
  const opp = other(p.c);
  const targets: ForkTarget[] = [];
  for (let j = 0; j < 64; j++) {
    const t = b[j];
    if (!t || t.c !== opp) continue;
    if (!attackersOf(b, j, p.c).includes(i)) continue;
    const defended = attackersOf(b, j, opp).length > 0;
    if (t.t === 'k' || VAL[t.t] > VAL[p.t] || (!defended && VAL[t.t] >= 3)) {
      targets.push({ square: idxSq(j), type: t.t });
    }
  }
  if (targets.length < 2) return null;
  targets.sort((a, c) => Number(c.type === 'k') - Number(a.type === 'k') || VAL[c.type] - VAL[a.type]);
  return targets;
}

/** A fork that cannot simply be answered by legally taking the forking piece. */
export function realFork(fen: string, sq: string): ForkTarget[] | null {
  const t = forkTargets(fen, sq);
  if (!t) return null;
  const out = captureOutcome(fen, sq);
  return out === null || out < 0 ? t : null;
}

/** Detect if a slider landing on `to` pins an opponent piece to their King or Queen. */
export function pinInfo(fen: string, color: Color, to: string): PinInfo | null {
  const b = parseBoard(fen);
  const i = sqIdx(to);
  const p = b[i];
  if (!p || p.c !== color || !'qrb'.includes(p.t)) return null;
  const opp = other(color);
  const dirs = p.t === 'r' ? ORTHO : p.t === 'b' ? DIAG : [...ORTHO, ...DIAG];
  const f = i & 7;
  const r = i >> 3;

  for (const [df, dr] of dirs) {
    let ff = f + df;
    let rr = r + dr;
    let first: { idx: number; cell: BoardCell } | null = null;
    while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {
      const idx = rr * 8 + ff;
      const cell = b[idx];
      if (cell) {
        if (!first) {
          if (cell.c !== opp || cell.t === 'k' || cell.t === 'p') break;
          first = { idx, cell };
        } else {
          if (
            cell.c === opp &&
            (cell.t === 'k' || (cell.t === 'q' && VAL[first.cell.t] < VAL.q)) &&
            (cell.t === 'k' || VAL[p.t] < VAL[cell.t])
          ) {
            return {
              pinnedSq: idxSq(first.idx),
              pinnedPiece: first.cell.t,
              behindSq: idxSq(idx),
              behindPiece: cell.t,
            };
          }
          break;
        }
      }
      ff += df;
      rr += dr;
    }
  }
  return null;
}

export function checkInfo(fen: string, color: Color, to: string): CheckInfo | null {
  const b = parseBoard(fen);
  const k = kingIdx(b, other(color));
  if (k < 0) return null;
  const checkers = attackersOfRaw(b, k, color).map(idxSq);
  if (!checkers.length) return null;
  return { double: checkers.length >= 2, discovered: !checkers.includes(to), checkers };
}

export function attackedBy(fen: string, sq: string, color: Color): string[] {
  return attackersOf(parseBoard(fen), sqIdx(sq), color).map(idxSq);
}

/** Apply a UCI move on a parsed board (castling and en passant aware). */
export function applyUci(
  b: (BoardCell | null)[],
  u: string,
): { ok: boolean; captured: PieceType | null; color: Color; piece: PieceType; promotion: PieceType | null } {
  const from = sqIdx(u.slice(0, 2));
  const to = sqIdx(u.slice(2, 4));
  const p = b[from];
  if (!p) return { ok: false, captured: null, color: 'w', piece: 'p', promotion: null };
  let captured: PieceType | null = b[to] ? b[to]!.t : null;
  if (p.t === 'p' && !b[to] && (from & 7) !== (to & 7)) {
    const cap = (from & ~7) | (to & 7);
    captured = b[cap] ? b[cap]!.t : 'p';
    b[cap] = null;
  }
  if (p.t === 'k' && Math.abs((to & 7) - (from & 7)) === 2) {
    const rank = from & ~7;
    const [rf, rt] = (to & 7) === 6 ? [rank + 7, rank + 5] : [rank, rank + 3];
    b[rt] = b[rf];
    b[rf] = null;
  }
  const promo = u.length > 4 ? (u[4] as PieceType) : null;
  b[to] = promo ? { t: promo, c: p.c } : p;
  b[from] = null;
  return { ok: true, captured, color: p.c, piece: p.t, promotion: promo };
}

export function lineMaterial(fen: string, pv: string[], maxPlies = 6): LineMaterialInfo {
  const b = parseBoard(fen);
  const me = fen.split(' ')[1] as Color;
  let net = 0;
  let i = 0;
  let lastCap = false;
  let settle = 0;
  const won: PieceType[] = [];
  const lost: PieceType[] = [];

  for (; i < pv.length; i++) {
    if (i >= maxPlies && (!lastCap || i >= maxPlies + 4)) break;
    const m = applyUci(b, pv[i]);
    if (!m.ok) break;
    const sign = m.color === me ? 1 : -1;
    if (m.captured) {
      net += sign * VAL[m.captured];
      (sign > 0 ? won : lost).push(m.captured);
      settle = i + 1;
    }
    if (m.promotion) {
      net += sign * (VAL[m.promotion] - 1);
      settle = i + 1;
    }
    lastCap = !!m.captured;
  }
  return { net, plies: i, settle: Math.max(1, settle), won, lost };
}

export function skewerInfo(fen: string, pv: string[]): SkewerInfo | null {
  if (pv.length < 3) return null;
  try {
    const c = new Chess(fen);
    const m0 = c.move(uciToMove(pv[0]));
    if (!c.isCheck() || !'qrb'.includes(m0.piece)) return null;
    const kb = parseBoard(c.fen());
    const ks = idxSq(kingIdx(kb, other(m0.color as Color)));
    const m1 = c.move(uciToMove(pv[1]));
    if (m1.piece !== 'k') return null;
    const m2 = c.move(uciToMove(pv[2]));
    if (m2.from !== m0.to || !m2.captured || VAL[m2.captured as PieceType] < 3) return null;
    const fx = (s: string) => s.charCodeAt(0) - 97;
    const ry = (s: string) => +s[1] - 1;
    const ax = fx(ks) - fx(m0.to);
    const ay = ry(ks) - ry(m0.to);
    const bx = fx(m2.to) - fx(m0.to);
    const by = ry(m2.to) - ry(m0.to);
    if (ax * by !== ay * bx || Math.sign(ax) !== Math.sign(bx) || Math.sign(ay) !== Math.sign(by)) {
      return null;
    }
    return { piece: m0.piece as PieceType, captured: m2.captured as PieceType, square: m2.to };
  } catch {
    return null;
  }
}

const isMinor = (t: PieceType) => t === 'n' || t === 'b';

export function tradeSummary(lost: PieceType[], won: PieceType[]): TradeSummary {
  const L = [...lost];
  const W = [...won];
  for (let i = L.length - 1; i >= 0; i--) {
    const j = W.findIndex((t) => t === L[i] || (isMinor(t) && isMinor(L[i])));
    if (j >= 0) {
      L.splice(i, 1);
      W.splice(j, 1);
    }
  }
  const value = (a: PieceType[]) => a.reduce((s, t) => s + VAL[t], 0);
  const loss = value(L) - value(W);

  let lostTypes: (PieceType | 'x')[] = L;
  let wonTypes: PieceType[] = W;
  const ri = L.indexOf('r');
  const mi = W.findIndex(isMinor);
  if (ri >= 0 && mi >= 0) {
    lostTypes = [...L.filter((_, i) => i !== ri), 'x'];
    wonTypes = W.filter((_, i) => i !== mi);
  }
  const sig = loss >= 2 || (loss >= 1 && L.some((t) => t !== 'p'));
  lostTypes.sort((a, b) => (b === 'x' ? 2 : VAL[b]) - (a === 'x' ? 2 : VAL[a]));
  return { loss, sig, lostTypes, wonTypes };
}

/** Captured pieces (relative to standard starting material) and net material advantage per side. */
export function capturedPieces(fen: string): {
  wCaptured: PieceType[];
  bCaptured: PieceType[];
  wAdv: number;
  bAdv: number;
} {
  const startCounts: Record<PieceType, number> = { q: 1, r: 2, b: 2, n: 2, p: 8, k: 1 };
  const cur: Record<Color, Record<PieceType, number>> = {
    w: { q: 0, r: 0, b: 0, n: 0, p: 0, k: 0 },
    b: { q: 0, r: 0, b: 0, n: 0, p: 0, k: 0 },
  };
  let wMat = 0;
  let bMat = 0;
  for (const ch of fen.split(' ')[0]) {
    const lo = ch.toLowerCase() as PieceType;
    if (lo in VAL) {
      const c: Color = ch === ch.toUpperCase() ? 'w' : 'b';
      cur[c][lo]++;
      if (c === 'w') wMat += VAL[lo];
      else bMat += VAL[lo];
    }
  }
  const order: PieceType[] = ['q', 'r', 'b', 'n', 'p'];
  const wCaptured: PieceType[] = [];
  const bCaptured: PieceType[] = [];
  for (const t of order) {
    const missingB = Math.max(0, startCounts[t] - cur.b[t]);
    const missingW = Math.max(0, startCounts[t] - cur.w[t]);
    for (let i = 0; i < missingB; i++) wCaptured.push(t);
    for (let i = 0; i < missingW; i++) bCaptured.push(t);
  }
  return {
    wCaptured,
    bCaptured,
    wAdv: Math.max(0, wMat - bMat),
    bAdv: Math.max(0, bMat - wMat),
  };
}
