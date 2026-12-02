import { Chess } from 'chess.js';
import type { Color, EngineLine, MoveNode, PieceType } from './types';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const VAL: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const AV: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

export const fenKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
export const bookKey = (fen: string): string => fen.split(' ').slice(0, 3).join(' ');
export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
export const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));

export function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function winPct(cp: number): number {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Centipawns from the side-to-move's view; mates mapped to ±10000. */
export function lineCp(line: EngineLine | null | undefined): number {
  if (!line) return 0;
  if (line.mate != null) {
    if (line.mate === 0) return -10000;
    return line.mate > 0 ? 10000 - line.mate * 10 : -10000 - line.mate * 10;
  }
  return line.cp ?? 0;
}

export function whiteCp(line: EngineLine | null | undefined, turn: Color): number {
  return lineCp(line) * (turn === 'w' ? 1 : -1);
}

export function fmtCpWhite(cp: number): string {
  if (Math.abs(cp) >= 9000) {
    const m = Math.round((10000 - Math.abs(cp)) / 10);
    return (cp > 0 ? '' : '−') + 'M' + Math.max(1, m);
  }
  const v = cp / 100;
  if (Math.abs(v) < 0.05) return '0.0';
  return (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1);
}

export function fmtEvalWhite(
  line: { cp: number | null; mate: number | null } | null | undefined,
  turn: Color,
): string {
  if (!line) return '…';
  const sign = turn === 'w' ? 1 : -1;
  if (line.mate != null) {
    if (line.mate === 0) return turn === 'w' ? '0-1' : '1-0';
    const m = line.mate * sign;
    return (m > 0 ? '' : '−') + 'M' + Math.abs(m);
  }
  return fmtCpWhite((line.cp ?? 0) * sign);
}

export function uciToMove(u: string): { from: string; to: string; promotion?: PieceType } {
  return {
    from: u.slice(0, 2),
    to: u.slice(2, 4),
    promotion: u.length > 4 ? (u[4] as PieceType) : undefined,
  };
}

export function sanOf(fen: string, uci: string): string {
  try {
    return new Chess(fen).move(uciToMove(uci)).san;
  } catch {
    return uci;
  }
}

export function mtok(node: MoveNode): string {
  return `{${node.moveNo}${node.color === 'w' ? '.' : '…'}${node.san}}`;
}

export function lineTokens(fen: string, pv: string[], max = 6): string {
  const c = new Chess(fen);
  const out: string[] = [];
  for (let i = 0; i < Math.min(pv.length, max); i++) {
    const color = c.turn();
    const no = parseInt(c.fen().split(' ')[5], 10);
    let m;
    try {
      m = c.move(uciToMove(pv[i]));
    } catch {
      break;
    }
    out.push(i === 0 || color === 'w' ? `{${no}${color === 'w' ? '.' : '…'}${m.san}}` : `{${m.san}}`);
  }
  return out.join(' ');
}

export function pluralRu(n: number, f1: string, f2: string, f5: string): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return f5;
  if (b > 1 && b < 5) return f2;
  if (b === 1) return f1;
  return f5;
}

export function playerName(headers: Record<string, string>, c: Color, lang: 'ru' | 'en' = 'ru'): string {
  const raw = c === 'w' ? headers.White : headers.Black;
  if (raw && raw !== '?' && raw !== 'Белые' && raw !== 'Чёрные' && raw !== 'White' && raw !== 'Black') {
    return raw;
  }
  if (lang === 'en') return c === 'w' ? 'White' : 'Black';
  return c === 'w' ? 'Белые' : 'Чёрные';
}
