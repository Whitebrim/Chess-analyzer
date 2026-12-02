import { Chess, type Move } from 'chess.js';
import type { Color, MoveNode, PieceType } from './types';
import { fnv1a, uciToMove } from './utils';

let nextNodeId = 0;

export function createNode(parent: MoveNode | null, fen: string, move: Move | null = null): MoveNode {
  const f = fen.split(' ');
  const turn = (f[1] === 'b' ? 'b' : 'w') as Color;

  if (move && parent) {
    const pf = parent.fen.split(' ');
    return {
      id: ++nextNodeId,
      parent,
      children: [],
      fen,
      game: false,
      comment: '',
      clock: null,
      nags: [],
      review: null,
      san: move.san,
      from: move.from,
      to: move.to,
      uci: move.from + move.to + (move.promotion || ''),
      color: move.color as Color,
      piece: move.piece as PieceType,
      captured: (move.captured as PieceType) || null,
      promotion: (move.promotion as PieceType) || null,
      flags: move.flags,
      moveNo: parseInt(pf[5], 10) || 1,
      ply: parent.ply + 1,
      turn,
    };
  }

  const moveNo = parseInt(f[5], 10) || 1;
  return {
    id: ++nextNodeId,
    parent,
    children: [],
    fen,
    game: false,
    comment: '',
    clock: null,
    nags: [],
    review: null,
    san: '',
    from: '',
    to: '',
    uci: '',
    color: null,
    piece: null,
    captured: null,
    promotion: null,
    flags: '',
    moveNo,
    ply: (moveNo - 1) * 2 + (turn === 'b' ? 1 : 0),
    turn,
  };
}

export function addMove(
  node: MoveNode,
  mv: string | { from: string; to: string; promotion?: string },
  { game = false, asVariation = false }: { game?: boolean; asVariation?: boolean } = {},
): MoveNode {
  const c = new Chess(node.fen);
  let m: Move;
  if (typeof mv === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(mv)) {
    m = c.move(uciToMove(mv));
  } else {
    m = c.move(mv as Parameters<Chess['move']>[0], { strict: false });
  }
  const uci = m.from + m.to + (m.promotion || '');
  let child = node.children.find((ch) => ch.uci === uci);
  if (!child) {
    child = createNode(node, c.fen(), m);
    if (asVariation || node.children.length === 0 || !game) {
      node.children.push(child);
    } else {
      node.children.unshift(child);
    }
  }
  if (game) child.game = true;
  return child;
}

export function mainline(root: MoveNode): MoveNode[] {
  const out: MoveNode[] = [];
  let n = root;
  while (n.children.length) {
    n = n.children[0];
    out.push(n);
  }
  return out;
}

export function gameLine(root: MoveNode): MoveNode[] {
  const out: MoveNode[] = [];
  let n = root;
  while (n.children.length && n.children[0].game) {
    n = n.children[0];
    out.push(n);
  }
  return out;
}

export function pathFromRoot(node: MoveNode): MoveNode[] {
  const p: MoveNode[] = [];
  for (let n: MoveNode | null = node; n; n = n.parent) p.push(n);
  return p.reverse();
}

export function walk(root: MoveNode, fn: (n: MoveNode) => void): void {
  const st: MoveNode[] = [root];
  while (st.length) {
    const n = st.pop()!;
    fn(n);
    for (let i = n.children.length - 1; i >= 0; i--) st.push(n.children[i]);
  }
}

export function removeNode(node: MoveNode): boolean {
  if (!node.parent) return false;
  const i = node.parent.children.indexOf(node);
  if (i >= 0) node.parent.children.splice(i, 1);
  return true;
}

export function gameIdFor(headers: Record<string, string>, root: MoveNode): string {
  const ucis = gameLine(root)
    .map((n) => n.uci)
    .join(' ');
  return (
    'g' +
    fnv1a([headers.White, headers.Black, headers.Date, headers.UTCTime, root.fen, ucis].join('|')).toString(36)
  );
}
