import { Chess } from 'chess.js';
import type {
  Color,
  EvalRecord,
  HangingPiece,
  MoveClassification,
  MoveNode,
  MoveReview,
  TacticalFacts,
} from './types';
import { inBook, type OpeningBook } from './openings';
import {
  allHanging,
  attackedBy,
  checkInfo,
  hanging,
  lineMaterial,
  NONE_HANGING,
  pinInfo,
  realFork,
  tradeSummary,
} from './tactics';
import { fenKey, lineCp, other, sanOf, VAL, winPct } from './utils';

export const CLS_ORDER: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
  'forced',
];

export const TALLY_ORDER: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

export const BAD_CLS: MoveClassification[] = ['inaccuracy', 'mistake', 'miss', 'blunder'];
export const NOTABLE_CLS: MoveClassification[] = ['brilliant', 'great', 'miss', 'mistake', 'blunder'];

export const CLS_NAG: Partial<Record<MoveClassification, number>> = {
  brilliant: 3,
  great: 1,
  inaccuracy: 6,
  mistake: 2,
  miss: 2,
  blunder: 4,
};

export const CLS_SYM: Partial<Record<MoveClassification, string>> = {
  brilliant: '!!',
  great: '!',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
};

const legalCache = new Map<string, number>();

export function legalCount(fen: string): number {
  const k = fenKey(fen);
  let n = legalCache.get(k);
  if (n === undefined) {
    n = new Chess(fen).perft(1);
    if (legalCache.size > 5000) legalCache.clear();
    legalCache.set(k, n);
  }
  return n;
}

const termCache = new Map<string, EvalRecord | null>();

export function terminalEval(fen: string): EvalRecord | null {
  const k = fenKey(fen);
  if (termCache.has(k)) return termCache.get(k)!;
  let r: EvalRecord | null = null;
  if (legalCount(fen) === 0) {
    const c = new Chess(fen);
    r = c.isCheck()
      ? { d: 99, f: 1, k: 1, lim: 99, term: 'mate', lines: [{ cp: null, mate: 0, pv: [] }] }
      : { d: 99, f: 1, k: 1, lim: 99, term: 'draw', lines: [{ cp: 0, mate: null, pv: [] }] };
  } else if (new Chess(fen).isInsufficientMaterial()) {
    r = { d: 99, f: 1, k: 1, lim: 99, term: 'draw', lines: [{ cp: 0, mate: null, pv: [] }] };
  }
  if (termCache.size > 5000) termCache.clear();
  termCache.set(k, r);
  return r;
}

/**
 * Find a genuine material sacrifice left legally hanging after `node`.
 *
 * Crucially fixes the pawn-promotion false positive:
 * If `node.promotion` places a promoted Queen on `node.to` where the opponent can capture it,
 * the mover only risked a PAWN (VAL['p'] = 1), NOT a Queen (VAL['q'] = 9).
 */
function findRealSacrifice(
  node: MoveNode,
  hangListBefore: HangingPiece[],
  hangListAfter: HangingPiece[],
): HangingPiece | null {
  const capturedVal = node.captured ? VAL[node.captured] : 0;

  for (const h of hangListAfter) {
    if (!h.square || !h.piece || !h.legalCaptureUci) continue;
    // Pawn sacrifices alone are gambits, not Chess.com Brilliant piece sacrifices
    if (h.piece === 'p') continue;

    // Account for promotion: risking a freshly promoted piece on node.to only risks a pawn (1)
    let actualLoss = h.value;
    if (node.promotion && h.square === node.to) {
      actualLoss = h.value - (VAL[node.promotion] - VAL.p);
    }

    // Net material risked after accounting for what the mover just captured on this turn
    const netRisk = actualLoss - capturedVal;
    if (netRisk < 2) continue;

    // Equal or favorable capture cannot be a sacrifice of the same/lesser value piece
    if (node.captured && VAL[node.captured] >= VAL[h.piece] && !(node.promotion && h.square !== node.to)) {
      continue;
    }

    // Don't repeatedly award Brilliant for a piece that was already hanging on the same square
    const wasAlreadyHanging = hangListBefore.some(
      (prev) => prev.square === h.square && prev.value >= 2,
    );
    if (wasAlreadyHanging) continue;

    return {
      ...h,
      effectiveLoss: netRisk,
    };
  }

  return null;
}

export function reviewMove(
  node: MoveNode,
  getEval: (fen: string) => EvalRecord | null,
  book: OpeningBook | null,
): MoveReview | null {
  const parent = node.parent;
  if (!parent || !node.color || !node.piece) return null;
  const pe = getEval(parent.fen);
  const ce = getEval(node.fen);
  if (!pe || !ce || !pe.lines.length || !ce.lines.length) return null;

  const best = pe.lines[0];
  const second = pe.lines[1] || null;
  const reply = ce.lines[0];
  const mover: Color = node.color;
  const opp: Color = other(mover);

  const pc = new Chess(parent.fen);
  const legal = legalCount(parent.fen);
  const inCheckBefore = pc.isCheck();
  const cc = new Chess(node.fen);
  const isMate = cc.isCheckmate();

  const cpBest = lineCp(best);
  const cpPlayed = -lineCp(reply);
  const isBest = node.uci === best.pv[0];
  const wBest = winPct(cpBest) / 100;
  const wPlayed = winPct(cpPlayed) / 100;
  const wSecond = second ? winPct(lineCp(second)) / 100 : null;
  const epl = isBest ? 0 : Math.max(0, wBest - wPlayed);

  // Pin-aware tactical facts
  const hangListBefore = allHanging(parent.fen, mover);
  const hangListAfter = isMate ? [] : allHanging(node.fen, mover);
  const hangBefore = hangListBefore[0] || NONE_HANGING;
  const hangAfter = hangListAfter[0] || NONE_HANGING;
  const chk = checkInfo(node.fen, mover, node.to);
  const threatBefore = hanging(parent.fen, opp);

  let threat: HangingPiece = NONE_HANGING;
  if (!isMate && !chk) {
    const t = hanging(node.fen, opp);
    if (t.value >= 2 && t.square) {
      const pre = attackedBy(parent.fen, t.square, mover);
      const existed =
        pre.length > 0 && (inCheckBefore || (threatBefore.square === t.square && threatBefore.value >= 2));
      if (!existed) threat = t;
    }
  }

  const isRecapture = !!(
    node.captured &&
    parent.captured &&
    parent.to === node.to &&
    VAL[node.captured] <= VAL[parent.captured] + 1
  );
  const escape =
    hangBefore.value >= 2 &&
    hangBefore.square === node.from &&
    !(hangAfter.square === node.to && hangAfter.value >= 2);
  const resolves = !!(
    node.captured &&
    hangBefore.value >= 2 &&
    hangBefore.square &&
    attackedBy(parent.fen, hangBefore.square, opp).includes(node.to)
  );
  const fork = isMate ? null : realFork(node.fen, node.to);
  const pin = isMate || chk ? null : pinInfo(node.fen, mover, node.to);
  const attackedAfter = attackedBy(node.fen, node.to, opp).length;

  const bestMate = best.mate != null && best.mate > 0 ? best.mate : null;
  const replyMate = reply.mate != null ? reply.mate : null;
  const playedMates = isMate || (replyMate != null && replyMate < 0);
  const allowsMate = replyMate != null && replyMate > 0 && !(best.mate != null && best.mate < 0);

  const bestMat = best.pv.length
    ? lineMaterial(parent.fen, best.pv)
    : { net: 0, plies: 0, won: [], lost: [], settle: 1 };
  const refMat = reply.pv.length
    ? lineMaterial(node.fen, reply.pv)
    : { net: 0, plies: 0, won: [], lost: [], settle: 1 };
  const ownGain = (node.captured ? VAL[node.captured] : 0) + (node.promotion ? VAL[node.promotion] - 1 : 0);
  const netLoss = refMat.net - ownGain;
  const playedGain = -netLoss;
  const refTrade = tradeSummary(refMat.won, [...refMat.lost, ...(node.captured ? [node.captured] : [])]);
  const bestTrade = tradeSummary(bestMat.won, bestMat.lost);

  let cls: MoveClassification;
  let sacrifice: HangingPiece | null = null;

  if (inBook(node, book)) {
    cls = 'book';
  } else if (legal === 1) {
    cls = 'forced';
  } else {
    if (isBest || epl < 0.001) cls = 'best';
    else if (epl < 0.02) cls = 'excellent';
    else if (epl < 0.05) cls = 'good';
    else if (epl < 0.1) cls = 'inaccuracy';
    else if (epl < 0.2) cls = 'mistake';
    else cls = 'blunder';

    if (isMate) cls = 'best';
    if (allowsMate && cls !== 'best') cls = 'blunder';
    if (bestMate && bestMate <= 3 && !playedMates && !allowsMate) {
      cls = epl >= 0.2 ? 'blunder' : 'miss';
    }

    const prev = parent.review;
    if (prev && prev.epl >= 0.1 && (cls === 'mistake' || cls === 'blunder') && !allowsMate) {
      if (wPlayed >= 1 - prev.wBest - 0.08) cls = 'miss';
    }

    // Great move (!): sole move maintaining balance or winning advantage
    if (
      cls === 'best' &&
      second &&
      wSecond != null &&
      legal >= 3 &&
      !isMate &&
      !isRecapture &&
      !resolves &&
      !escape &&
      node.promotion !== 'q'
    ) {
      const gap = wBest - wSecond;
      const decided = (wBest > 0.97 && wSecond > 0.85) || wBest < 0.1;
      if (gap >= 0.12 && !decided && !(bestMate && bestMate <= 2)) cls = 'great';
    }

    // Balanced Chess.com-style Brilliant (!!)
    if ((cls === 'best' || cls === 'excellent' || cls === 'great') && !isMate && !inCheckBefore) {
      const sac = findRealSacrifice(node, hangListBefore, hangListAfter);
      if (sac) {
        const alreadyCrushingByAnyMove =
          wSecond != null && wSecond >= 0.88 && wBest >= 0.9 && !playedMates;
        const hopelessBefore = wBest < 0.25;
        const goodOutcome =
          wPlayed >= 0.45 || (wPlayed >= 0.4 && wSecond != null && wSecond <= 0.22);
        const meaningfulEdge =
          wSecond == null || wBest - wSecond >= 0.025 || playedMates || wBest <= 0.82;
        const escapingSamePiece = escape && sac.square === node.to && VAL[sac.piece!] <= VAL[hangBefore.piece!];

        if (!alreadyCrushingByAnyMove && !hopelessBefore && goodOutcome && meaningfulEdge && !escapingSamePiece) {
          cls = 'brilliant';
          sacrifice = sac;
        }
      }
    }
  }

  const facts: TacticalFacts = {
    legal,
    isBest,
    isMate,
    chk,
    inCheckBefore,
    attackedAfter,
    hangBefore,
    hangAfter,
    sacrifice,
    threat,
    threatBefore,
    isRecapture,
    escape,
    resolves,
    fork,
    pin,
    bestMate,
    replyMate,
    allowsMate,
    playedMates,
    bestMat,
    refMat,
    netLoss,
    playedGain,
    ownGain,
    refTrade,
    bestTrade,
  };

  return {
    cls,
    epl,
    wBest,
    wPlayed,
    wSecond,
    cpBest,
    cpPlayed,
    best: {
      uci: best.pv[0] || null,
      pv: best.pv.slice(0, 12),
      san: best.pv[0] ? sanOf(parent.fen, best.pv[0]) : null,
      mate: best.mate,
      cp: best.cp,
    },
    second:
      second && second.pv.length
        ? {
            uci: second.pv[0],
            san: sanOf(parent.fen, second.pv[0]),
            cp: second.cp,
            mate: second.mate,
          }
        : null,
    reply: {
      pv: reply.pv.slice(0, 12),
      mate: reply.mate,
      cp: reply.cp,
    },
    depth: Math.min(pe.d, ce.d),
    opening: cls === 'book' && book ? book.lookup(node.fen) : null,
    facts,
    sacrifice:
      sacrifice && sacrifice.square && sacrifice.piece
        ? {
            square: sacrifice.square,
            piece: sacrifice.piece,
            captureUci: sacrifice.legalCaptureUci || null,
          }
        : undefined,
  };
}
