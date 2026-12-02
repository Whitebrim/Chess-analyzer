import { Chess } from 'chess.js';
import type {
  Color,
  GameData,
  Lang,
  MoveClassification,
  MoveNode,
  MoveReview,
  PieceType,
  TacticalFacts,
  TradeSummary,
} from './types';
import { gameOpening, openingLabel, type OpeningBook } from './openings';
import { gameLine } from './tree';
import { realFork, skewerInfo } from './tactics';
import {
  clamp,
  fmtCpWhite,
  fmtEvalWhite,
  lineTokens,
  mtok,
  other,
  playerName,
  pluralRu,
  uciToMove,
  VAL,
} from './utils';

const PN_RU: Record<PieceType, [string, string, string, string]> = {
  p: ['пешка', 'пешку', 'пешки', 'пешкой'],
  n: ['конь', 'коня', 'коня', 'конём'],
  b: ['слон', 'слона', 'слона', 'слоном'],
  r: ['ладья', 'ладью', 'ладьи', 'ладьёй'],
  q: ['ферзь', 'ферзя', 'ферзя', 'ферзём'],
  k: ['король', 'короля', 'короля', 'королём'],
};

const PN_EN: Record<PieceType, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const SIDE_RU: Record<Color, [string, string, string]> = {
  w: ['белые', 'белых', 'белым'],
  b: ['чёрные', 'чёрных', 'чёрным'],
};

const SIDE_EN: Record<Color, string> = { w: 'White', b: 'Black' };

export function pieceNameRu(t: PieceType, c: 0 | 1 | 2 | 3 = 0): string {
  return PN_RU[t][c];
}

export function pieceNameEn(t: PieceType): string {
  return PN_EN[t];
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function listJoin(items: string[], lang: Lang): string {
  if (items.length <= 1) return items.join('');
  const sep = lang === 'ru' ? ' и ' : ' and ';
  return items.slice(0, -1).join(', ') + sep + items[items.length - 1];
}

function countPhrase(types: (PieceType | 'x')[], lang: Lang): string {
  const c = { q: 0, x: 0, r: 0, m: 0, p: 0 };
  for (const t of types) c[t === 'n' || t === 'b' ? 'm' : t === 'k' ? 'p' : t]++;
  const out: string[] = [];
  if (lang === 'ru') {
    const num = ['', '', 'две', 'три', 'четыре'];
    if (c.q) out.push(c.q === 1 ? 'ферзя' : `${c.q} ферзей`);
    if (c.r) out.push(c.r === 1 ? 'ладью' : `${num[c.r] || c.r} ладьи`);
    if (c.x) out.push(c.x === 1 ? 'качество' : `${c.x} качества`);
    if (c.m) out.push(c.m === 1 ? 'фигуру' : c.m < 5 ? `${num[c.m]} фигуры` : `${c.m} фигур`);
    if (c.p) out.push(c.p === 1 ? 'пешку' : c.p < 5 ? `${num[c.p]} пешки` : `${c.p} пешек`);
  } else {
    if (c.q) out.push(c.q === 1 ? 'a queen' : `${c.q} queens`);
    if (c.r) out.push(c.r === 1 ? 'a rook' : `${c.r} rooks`);
    if (c.x) out.push(c.x === 1 ? 'the exchange' : `${c.x} exchanges`);
    if (c.m) out.push(c.m === 1 ? 'a piece' : `${c.m} pieces`);
    if (c.p) out.push(c.p === 1 ? 'a pawn' : `${c.p} pawns`);
  }
  return listJoin(out, lang);
}

function tradePhrase(tr: TradeSummary, lang: Lang): string {
  const lost = countPhrase(tr.lostTypes, lang);
  if (!tr.wonTypes.length) return lost;
  return `${lost}${lang === 'ru' ? ' за ' : ' for '}${countPhrase(tr.wonTypes, lang)}`;
}

function advantage(cpWhite: number): { k: number; who: Color | null } {
  const a = Math.abs(cpWhite);
  const who: Color = cpWhite > 0 ? 'w' : 'b';
  if (a < 60) return { k: 0, who: null };
  if (a < 150) return { k: 1, who };
  if (a < 350) return { k: 2, who };
  if (a < 9000) return { k: 3, who };
  return { k: 4, who };
}

const ADV_RU = ['', 'небольшой перевес', 'заметный перевес', 'решающий перевес', 'форсированный мат'];
const ADV_EN = ['', 'a slight edge', 'a clear advantage', 'a winning advantage', 'a forced mate'];

function evalShift(mover: Color, cpBefore: number, cpAfter: number, lang: Lang): string {
  const toW = (cp: number) => cp * (mover === 'w' ? 1 : -1);
  const a = advantage(toW(cpBefore));
  const b = advantage(toW(cpAfter));
  const nums = `(${fmtCpWhite(toW(cpBefore))} → ${fmtCpWhite(toW(cpAfter))})`;

  if (lang === 'en') {
    if (a.who && a.who === b.who && a.k !== b.k) {
      return b.k < a.k
        ? `${SIDE_EN[a.who]}'s advantage shrinks ${nums}.`
        : `${SIDE_EN[a.who]}'s advantage grows ${nums}.`;
    }
    if (a.k !== b.k || a.who !== b.who) {
      const was = a.k === 0 ? 'The position was equal' : `${SIDE_EN[a.who!]} had ${ADV_EN[a.k]}`;
      const now = b.k === 0 ? 'now it is equal' : `now ${SIDE_EN[b.who!]} has ${ADV_EN[b.k]}`;
      return `${was}, and ${now} ${nums}.`;
    }
    if (a.who === mover) return `${SIDE_EN[mover]}'s advantage slips ${nums}.`;
    return `${SIDE_EN[mover]}'s position worsens ${nums}.`;
  }

  if (a.who && a.who === b.who && a.k !== b.k) {
    return b.k < a.k
      ? `Перевес ${SIDE_RU[a.who][1]} уменьшается ${nums}.`
      : `Перевес ${SIDE_RU[a.who][1]} растёт ${nums}.`;
  }
  if (a.k !== b.k || a.who !== b.who) {
    const was = a.k === 0 ? 'Позиция была равной' : `У ${SIDE_RU[a.who!][1]} был ${ADV_RU[a.k]}`;
    const now = b.k === 0 ? 'теперь позиция равная' : `теперь у ${SIDE_RU[b.who!][1]} ${ADV_RU[b.k]}`;
    return `${was}, а ${now} ${nums}.`;
  }
  if (a.who === mover) return `Перевес ${SIDE_RU[mover][1]} уменьшается ${nums}.`;
  return `Положение ${SIDE_RU[mover][1]} ухудшается ${nums}.`;
}

function unprotectedAccRu(t: PieceType): string {
  return (t === 'r' || t === 'p' ? 'незащищённую ' : 'незащищённого ') + pieceNameRu(t, 1);
}

function whatItDoes(node: MoveNode, f: TacticalFacts, lang: Lang): string[] {
  const out: { p: number; s: string }[] = [];
  const add = (p: number, s: string) => out.push({ p, s });
  const piece = node.piece!;

  if (f.chk?.double) add(1, lang === 'ru' ? 'Двойной шах!' : 'Double check!');
  else if (f.chk?.discovered) add(1, lang === 'ru' ? 'Вскрытый шах.' : 'Discovered check.');

  if (f.replyMate != null && f.replyMate < 0) {
    const n = -f.replyMate;
    add(
      2,
      lang === 'ru'
        ? n === 1
          ? 'Следующим ходом мат.'
          : `Ведёт к мату в ${n} ${pluralRu(n, 'ход', 'хода', 'ходов')}.`
        : n === 1
          ? 'Threatens mate on the next move.'
          : `Leads to forced mate in ${n}.`,
    );
  }

  if (f.fork) {
    if (lang === 'ru') {
      const kind = piece === 'n' || piece === 'p' ? 'Вилка' : 'Двойной удар';
      add(3, `${kind}: ${pieceNameRu(piece)} нападает на ${listJoin(f.fork.map((t) => pieceNameRu(t.type, 1)), 'ru')}.`);
    } else {
      const kind = piece === 'n' || piece === 'p' ? 'Fork' : 'Double attack';
      add(
        3,
        `${kind}: the ${pieceNameEn(piece)} attacks the ${listJoin(f.fork.map((t) => pieceNameEn(t.type)), 'en')}.`,
      );
    }
  }

  if (f.pin) {
    if (lang === 'ru') {
      add(
        3.5,
        `Связывает ${pieceNameRu(f.pin.pinnedPiece, 1)} на {${f.pin.pinnedSq}} по линии с ${pieceNameRu(f.pin.behindPiece, 3)}.`,
      );
    } else {
      add(
        3.5,
        `Pins the ${pieceNameEn(f.pin.pinnedPiece)} on {${f.pin.pinnedSq}} to the ${pieceNameEn(f.pin.behindPiece)}.`,
      );
    }
  }

  if (node.promotion) {
    add(
      4,
      lang === 'ru'
        ? `Пешка превращается в ${pieceNameRu(node.promotion, 1)}.`
        : `Promotes the pawn to a ${pieceNameEn(node.promotion)}.`,
    );
  }

  if (node.flags.includes('k')) {
    add(
      5,
      lang === 'ru'
        ? 'Короткая рокировка: король уходит в безопасность, ладья включается в игру.'
        : 'Castles kingside, tucking the king to safety and activating the rook.',
    );
  } else if (node.flags.includes('q')) {
    add(
      5,
      lang === 'ru'
        ? 'Длинная рокировка: король уходит из центра, ладья сразу выходит на открытую линию.'
        : 'Castles queenside, moving the king to safety and bringing the rook to the center.',
    );
  }

  const simpleCheck = f.chk && !f.chk.double && !f.chk.discovered;

  if (node.captured) {
    const unprot =
      !f.isRecapture &&
      f.threatBefore.value >= Math.min(2, VAL[node.captured]) &&
      f.threatBefore.square === node.to;
    if (lang === 'ru') {
      const what = `${unprot ? unprotectedAccRu(node.captured) : pieceNameRu(node.captured, 1)} на {${node.to}}`;
      let s: string;
      if (f.escape && !f.resolves) s = `Уводит ${pieceNameRu(piece, 1)} из-под удара и забирает ${what}`;
      else if (f.isRecapture) s = `Отыгрывает материал: забирает ${what}`;
      else s = `Забирает ${what}`;
      add(6, s + (simpleCheck ? ' с шахом.' : '.'));
    } else {
      const what = `${unprot ? 'an undefended ' : 'the '}${pieceNameEn(node.captured)} on {${node.to}}`;
      let s: string;
      if (f.escape && !f.resolves) s = `Saves the ${pieceNameEn(piece)} from attack and captures ${what}`;
      else if (f.isRecapture) s = `Recaptures ${what}`;
      else s = `Captures ${what}`;
      add(6, s + (simpleCheck ? ' with check.' : '.'));
    }
  } else if (f.inCheckBefore) {
    add(
      7,
      lang === 'ru'
        ? piece === 'k'
          ? 'Уходит от шаха.'
          : 'Закрывается от шаха.'
        : piece === 'k'
          ? 'Steps out of check.'
          : 'Blocks the check.',
    );
  }

  if (f.threat.value >= 2 && f.threat.piece && f.threat.square && !f.fork) {
    add(
      8,
      lang === 'ru'
        ? `Нападает на ${pieceNameRu(f.threat.piece, 1)} на {${f.threat.square}}.`
        : `Attacks the ${pieceNameEn(f.threat.piece)} on {${f.threat.square}}.`,
    );
  }

  const safeSquare = !f.chk || f.attackedAfter === 0;
  if (!node.captured && f.escape && !f.resolves && !f.inCheckBefore && safeSquare) {
    add(
      9,
      lang === 'ru'
        ? `Уводит ${pieceNameRu(piece, 1)} из-под удара${simpleCheck ? ' с шахом' : ''}.`
        : `Moves the ${pieceNameEn(piece)} out of danger${simpleCheck ? ' with check' : ''}.`,
    );
  } else if (
    !node.captured &&
    !f.chk &&
    f.hangBefore.value >= 1 &&
    f.hangAfter.value < 1 &&
    f.hangBefore.square !== node.from &&
    f.hangBefore.piece &&
    f.hangBefore.square
  ) {
    add(
      9,
      lang === 'ru'
        ? `Защищает ${pieceNameRu(f.hangBefore.piece, 1)} на {${f.hangBefore.square}}.`
        : `Defends the ${pieceNameEn(f.hangBefore.piece)} on {${f.hangBefore.square}}.`,
    );
  }

  if (simpleCheck && !node.captured && !(f.escape && !f.resolves && !f.inCheckBefore && safeSquare)) {
    add(10, lang === 'ru' ? 'Шах.' : 'Delivers check.');
  }

  if (node.ply <= 24 && !node.captured) {
    const back = node.color === 'w' ? '1' : '8';
    if ((piece === 'n' || piece === 'b') && node.from[1] === back) {
      add(11, lang === 'ru' ? `Развивает ${pieceNameRu(piece, 1)}.` : `Develops the ${pieceNameEn(piece)}.`);
    } else if (piece === 'p' && node.ply <= 16) {
      const r = +node.to[1];
      if ('de'.includes(node.to[0]) && (r === 4 || r === 5)) {
        add(11, lang === 'ru' ? 'Занимает центр.' : 'Claims central space.');
      } else if ('de'.includes(node.to[0])) {
        add(11, lang === 'ru' ? 'Открывает диагональ слону.' : 'Opens a diagonal for the bishop.');
      } else if (node.to[0] === 'c' && (r === 4 || r === 5)) {
        add(11, lang === 'ru' ? 'Борется за центр.' : 'Fights for the center.');
      }
    }
  }

  return out.sort((a, b) => a.p - b.p).map((x) => x.s);
}

function replyToken(node: MoveNode, rp: string[]) {
  try {
    const m = new Chess(node.fen).move(uciToMove(rp[0]));
    return {
      move: m,
      tok: `{${node.color === 'w' ? `${node.moveNo}…` : `${node.moveNo + 1}.`}${m.san}}`,
    };
  } catch {
    return null;
  }
}

function errorReason(node: MoveNode, rv: MoveReview, f: TacticalFacts, lang: Lang): string | null {
  const parent = node.parent!;
  const mover = node.color!;
  const opp = other(mover);
  const rp = rv.reply.pv;

  if (f.allowsMate && f.replyMate != null) {
    const n = f.replyMate;
    return lang === 'ru'
      ? `Позволяет мат в ${n} ${pluralRu(n, 'ход', 'хода', 'ходов')}: ${lineTokens(node.fen, rp, n * 2 - 1)}.`
      : `Allows forced mate in ${n}: ${lineTokens(node.fen, rp, n * 2 - 1)}.`;
  }
  if (f.bestMate && !f.playedMates) {
    const n = f.bestMate;
    return lang === 'ru'
      ? `Упущен мат в ${n} ${pluralRu(n, 'ход', 'хода', 'ходов')}: ${lineTokens(parent.fen, rv.best.pv, n * 2 - 1)}.`
      : `Misses forced mate in ${n}: ${lineTokens(parent.fen, rv.best.pv, n * 2 - 1)}.`;
  }

  const r = rp.length ? replyToken(node, rp) : null;
  if (r && r.move.captured && f.hangAfter.value >= 2 && f.hangAfter.piece && r.move.to === f.hangAfter.square) {
    if (lang === 'ru') {
      const by = `${pieceNameRu(r.move.piece as PieceType, 2)} с {${r.move.from}}`;
      const loseWord = (v: number, t: PieceType) => (v >= VAL[t] - 1 ? pieceNameRu(t, 1) : 'материал');
      if (f.hangAfter.square === node.to && node.piece) {
        return `${cap(pieceNameRu(node.piece))} на {${node.to}} попадает под удар ${by}: после ${r.tok} ${SIDE_RU[mover][0]} теряют ${loseWord(f.hangAfter.value, node.piece)}.`;
      }
      const t = f.hangAfter.piece;
      if (f.hangBefore.value >= 2 && f.hangBefore.square === f.hangAfter.square) {
        return `Не замечена угроза: ${pieceNameRu(t)} на {${f.hangAfter.square}} остаётся под ударом ${by}, и ${r.tok} забирает ${pieceNameRu(t, 1)}.`;
      }
      return `Оставляет без защиты ${pieceNameRu(t, 1)} на {${f.hangAfter.square}}: ${r.tok} забирает ${pieceNameRu(t, 1)}.`;
    } else {
      const by = `the ${pieceNameEn(r.move.piece as PieceType)} from {${r.move.from}}`;
      const loseWord = (v: number, t: PieceType) => (v >= VAL[t] - 1 ? `the ${pieceNameEn(t)}` : 'material');
      if (f.hangAfter.square === node.to && node.piece) {
        return `Places the ${pieceNameEn(node.piece)} on {${node.to}} in the path of ${by}: after ${r.tok}, ${SIDE_EN[mover]} loses ${loseWord(f.hangAfter.value, node.piece)}.`;
      }
      const t = f.hangAfter.piece;
      if (f.hangBefore.value >= 2 && f.hangBefore.square === f.hangAfter.square) {
        return `Overlooks the threat: the ${pieceNameEn(t)} on {${f.hangAfter.square}} stays attacked by ${by} and falls to ${r.tok}.`;
      }
      return `Leaves the ${pieceNameEn(t)} on {${f.hangAfter.square}} undefended: ${r.tok} captures it.`;
    }
  }

  if (r && f.refTrade.sig) {
    const fk = realFork(r.move.after, r.move.to);
    if (fk) {
      if (lang === 'ru') {
        const kind = r.move.piece === 'n' || r.move.piece === 'p' ? 'вилку' : 'двойной удар';
        return `Позволяет ${kind} ${r.tok}: ${pieceNameRu(r.move.piece as PieceType)} нападает на ${listJoin(fk.map((t) => pieceNameRu(t.type, 1)), 'ru')}.`;
      }
      const kind = r.move.piece === 'n' || r.move.piece === 'p' ? 'a fork' : 'a double attack';
      return `Allows ${kind} with ${r.tok}, attacking the ${listJoin(fk.map((t) => pieceNameEn(t.type)), 'en')}.`;
    }
    const sk = skewerInfo(node.fen, rp);
    if (sk) {
      return lang === 'ru'
        ? `Позволяет линейный удар: после ${lineTokens(node.fen, rp, 3)} ${SIDE_RU[opp][0]} забирают ${pieceNameRu(sk.captured, 1)}.`
        : `Allows a skewer: after ${lineTokens(node.fen, rp, 3)}, ${SIDE_EN[opp]} wins the ${pieceNameEn(sk.captured)}.`;
    }
  }

  if (f.refTrade.sig) {
    const line = lineTokens(node.fen, rp, clamp(f.refMat.settle, 2, 7));
    return lang === 'ru'
      ? `После ${line} ${SIDE_RU[opp][0]} выигрывают ${tradePhrase(f.refTrade, 'ru')}.`
      : `After ${line}, ${SIDE_EN[opp]} wins ${tradePhrase(f.refTrade, 'en')}.`;
  }

  if (f.bestTrade.sig && f.bestMat.net - f.playedGain >= 2) {
    const line = lineTokens(parent.fen, rv.best.pv, clamp(f.bestMat.settle, 1, 7));
    return lang === 'ru'
      ? `Упущена возможность выиграть ${tradePhrase(f.bestTrade, 'ru')}: ${line}.`
      : `Misses a chance to win ${tradePhrase(f.bestTrade, 'en')} with ${line}.`;
  }

  if (
    f.hangBefore.value >= 2 &&
    f.hangAfter.value >= 2 &&
    f.hangBefore.square === f.hangAfter.square &&
    f.hangAfter.piece
  ) {
    return lang === 'ru'
      ? `Не замечена угроза ${pieceNameRu(f.hangAfter.piece, 2)} на {${f.hangAfter.square}}.`
      : `Misses the threat against the ${pieceNameEn(f.hangAfter.piece)} on {${f.hangAfter.square}}.`;
  }

  return null;
}

export function generateCommentary(node: MoveNode, rv: MoveReview, lang: Lang): { text: string; short: string } {
  const f = rv.facts;
  const cls = rv.cls;
  const parts: string[] = [];
  let short = '';
  const bestTok = rv.best.san ? `{${node.moveNo}${node.color === 'w' ? '.' : '…'}${rv.best.san}}` : '';
  const w = cls === 'book' || cls === 'forced' ? [] : whatItDoes(node, f, lang);

  if (f.isMate) {
    parts.push(lang === 'ru' ? 'Мат!' : 'Checkmate!');
    short = lang === 'ru' ? 'Мат' : 'Checkmate';
  } else if (cls === 'book') {
    parts.push(lang === 'ru' ? 'Теоретический ход.' : 'A standard opening book move.');
    short = lang === 'ru' ? 'Теория' : 'Book move';
  } else if (cls === 'forced') {
    parts.push(lang === 'ru' ? 'Единственный возможный ход.' : 'The only legal move in the position.');
    if (f.replyMate != null && f.replyMate > 0) {
      parts.push(
        lang === 'ru'
          ? f.replyMate === 1
            ? 'Следующим ходом соперник ставит мат.'
            : `Мат в ${f.replyMate} ${pluralRu(f.replyMate, 'ход', 'хода', 'ходов')} уже не предотвратить.`
          : f.replyMate === 1
            ? 'Opponent delivers mate on the next move.'
            : `Forced mate in ${f.replyMate} cannot be stopped.`,
      );
    }
    short = lang === 'ru' ? 'Единственный ход' : 'Forced move';
  } else if (cls === 'brilliant') {
    const p = f.sacrifice || f.hangAfter;
    if (p.piece && p.square) {
      if (lang === 'ru') {
        const pron = p.piece === 'r' ? 'её' : 'его';
        parts.push(`Блестящая жертва: ${pieceNameRu(p.piece)} на {${p.square}} остаётся под боем, но брать ${pron} опасно.`);
        parts.push(...w.filter((x) => !x.startsWith('Забирает')).slice(0, 1));
        short = `Жертва ${pieceNameRu(p.piece, 2)}`;
      } else {
        parts.push(
          `Brilliant sacrifice! The ${pieceNameEn(p.piece)} on {${p.square}} is offered, and capturing it walks into trouble.`,
        );
        parts.push(...w.filter((x) => !x.startsWith('Captures')).slice(0, 1));
        short = `${cap(pieceNameEn(p.piece))} sacrifice`;
      }
    } else {
      parts.push(lang === 'ru' ? 'Блестящий тактический ход!' : 'A brilliant tactical shot!');
      short = lang === 'ru' ? 'Блестящая тактика' : 'Brilliant tactic';
    }
  } else if (cls === 'great') {
    if (lang === 'ru') {
      const keeps = Math.abs(rv.cpBest) < 80 ? 'равновесие' : rv.cpBest > 0 ? 'перевес' : 'шансы на защиту';
      parts.push(`Единственный сильный ход, который сохраняет ${keeps}.`);
      parts.push(...w.slice(0, 2));
      if (rv.second && node.color) {
        parts.push(
          `После альтернативного {${node.moveNo}${node.color === 'w' ? '.' : '…'}${rv.second.san}} оценка была бы ${fmtEvalWhite(rv.second, node.color)}.`,
        );
      }
      short = w[0] ? w[0].replace(/\.$/, '') : 'Единственный сильный ход';
    } else {
      const keeps = Math.abs(rv.cpBest) < 80 ? 'the balance' : rv.cpBest > 0 ? 'the advantage' : 'defensive chances';
      parts.push(`The only strong move that preserves ${keeps}.`);
      parts.push(...w.slice(0, 2));
      if (rv.second && node.color) {
        parts.push(
          `For example, {${node.moveNo}${node.color === 'w' ? '.' : '…'}${rv.second.san}} would leave the eval at ${fmtEvalWhite(rv.second, node.color)}.`,
        );
      }
      short = w[0] ? w[0].replace(/\.$/, '') : 'Only strong move';
    }
  } else if (cls === 'best') {
    parts.push(...(w.length ? w.slice(0, 2) : [lang === 'ru' ? 'Лучший ход в позиции.' : 'The strongest move in the position.']));
    short = w[0] ? w[0].replace(/\.$/, '') : lang === 'ru' ? 'Лучший ход' : 'Best move';
  } else if (cls === 'excellent') {
    parts.push(lang === 'ru' ? 'Почти лучший ход.' : 'Very strong, almost the engine top choice.', ...w.slice(0, 2));
    short = w[0] ? w[0].replace(/\.$/, '') : lang === 'ru' ? 'Почти лучший ход' : 'Nearly best';
  } else if (cls === 'good') {
    parts.push(...w.slice(0, 1));
    if (bestTok) parts.push(lang === 'ru' ? `Сильнее было ${bestTok}.` : `${bestTok} was slightly stronger.`);
    if (f.bestTrade.sig && f.bestMat.net - f.playedGain >= 2) {
      parts.push(
        lang === 'ru'
          ? `Он выигрывал ${tradePhrase(f.bestTrade, 'ru')}.`
          : `It won ${tradePhrase(f.bestTrade, 'en')}.`,
      );
    }
    short = w[0] ? w[0].replace(/\.$/, '') : lang === 'ru' ? 'Хороший ход' : 'Solid move';
  } else {
    const reason = errorReason(node, rv, f, lang);
    if (cls === 'miss') {
      const prev = node.parent?.review;
      if (prev && prev.epl >= 0.1) {
        parts.push(
          lang === 'ru'
            ? 'Соперник ошибся ходом раньше, но этот ход упускает шанс наказать.'
            : 'The opponent slipped on the previous move, and this misses the punishment.',
        );
      }
      parts.push(
        reason ||
          (lang === 'ru'
            ? `Сильнее было ${bestTok}: оценка была бы ${fmtCpWhite(rv.cpBest * (node.color === 'w' ? 1 : -1))}.`
            : `${bestTok} was much stronger, reaching ${fmtCpWhite(rv.cpBest * (node.color === 'w' ? 1 : -1))}.`),
      );
    } else {
      parts.push(reason || evalShift(node.color!, rv.cpBest, rv.cpPlayed, lang));
    }
    const said = parts.join(' ');
    if (bestTok && !said.includes(bestTok)) {
      parts.push(lang === 'ru' ? `Сильнее было ${bestTok}.` : `Better was ${bestTok}.`);
    }
    short = (reason || parts[0]).replace(/\s*\(.*?\)/g, '').split(/: |\. /)[0].replace(/\.$/, '');
  }

  if (!f.isMate && cls !== 'forced' && f.replyMate != null && f.replyMate > 0) {
    const joined = parts.join(' ').toLowerCase();
    if (!joined.includes('мат') && !joined.includes('mate')) {
      parts.push(
        lang === 'ru'
          ? `Теперь у соперника мат в ${f.replyMate} ${pluralRu(f.replyMate, 'ход', 'хода', 'ходов')}.`
          : `Opponent now has mate in ${f.replyMate}.`,
      );
    }
  }

  return { text: parts.filter(Boolean).join(' '), short };
}

const TERM_PATTERNS: [RegExp, string][] = [
  [/checkmate/i, 'mate'],
  [/resign/i, 'resign'],
  [/on time|time forfeit|timeout/i, 'time'],
  [/abandon/i, 'abandon'],
  [/agreement/i, 'agreement'],
  [/stalemate/i, 'stalemate'],
  [/repetition/i, 'repetition'],
  [/insufficient/i, 'insufficient'],
  [/50|fifty/i, 'fifty'],
];

const CLS_LOWER_RU: Record<MoveClassification, string> = {
  brilliant: 'блестящий ход',
  great: 'отличный ход',
  best: 'лучший ход',
  excellent: 'превосходный ход',
  good: 'хороший ход',
  book: 'теория',
  inaccuracy: 'неточность',
  mistake: 'ошибка',
  miss: 'упущение',
  blunder: 'зевок',
  forced: 'единственный ход',
};

const CLS_LOWER_EN: Record<MoveClassification, string> = {
  brilliant: 'brilliant move',
  great: 'great move',
  best: 'best move',
  excellent: 'excellent move',
  good: 'good move',
  book: 'book move',
  inaccuracy: 'inaccuracy',
  mistake: 'mistake',
  miss: 'miss',
  blunder: 'blunder',
  forced: 'forced move',
};

export function gameSummary(game: Pick<GameData, 'headers' | 'root'>, book: OpeningBook | null, lang: Lang): string {
  const line = gameLine(game.root);
  if (!line.length) return '';
  const H = game.headers;
  const parts: string[] = [];

  const op = gameOpening(game.root, book);
  if (op) {
    parts.push(lang === 'ru' ? `Дебют: ${openingLabel(op, 'ru')}.` : `Opening: ${openingLabel(op, 'en')}.`);
  }

  const reviewed = line.filter((n) => n.review);
  if (reviewed.length === line.length) {
    const serious = (c: Color) =>
      reviewed.filter((n) => n.color === c && ['blunder', 'mistake', 'miss'].includes(n.review!.cls)).length;
    const bad = reviewed
      .filter((n) => ['blunder', 'mistake', 'miss'].includes(n.review!.cls))
      .sort((a, b) => b.review!.epl - a.review!.epl);

    if (!bad.length) {
      parts.push(
        lang === 'ru'
          ? 'Чистая партия: серьёзных ошибок не было ни у одной из сторон.'
          : 'A remarkably clean game with no major errors from either side.',
      );
    } else {
      const worst = bad[0];
      const cm = generateCommentary(worst, worst.review!, lang);
      const why = cm.short ? ': ' + cm.short.charAt(0).toLowerCase() + cm.short.slice(1) : '';
      if (lang === 'ru') {
        parts.push(`Главный перелом — ${mtok(worst)} (${CLS_LOWER_RU[worst.review!.cls]})${why}.`);
      } else {
        parts.push(`Key turning point: ${mtok(worst)} (${CLS_LOWER_EN[worst.review!.cls]})${why}.`);
      }
      const ew = serious('w');
      const eb = serious('b');
      if (ew !== eb) {
        const less: Color = ew < eb ? 'w' : 'b';
        const who = playerName(H, less, lang);
        parts.push(
          lang === 'ru'
            ? `Меньше серьёзных ошибок у ${who}: ${Math.min(ew, eb)} против ${Math.max(ew, eb)}.`
            : `${who} made fewer major errors (${Math.min(ew, eb)} vs ${Math.max(ew, eb)}).`,
        );
      }
    }
  }

  const last = line[line.length - 1];
  const c = new Chess(last.fen);
  const R = H.Result;
  const term = (TERM_PATTERNS.find(([re]) => re.test(H.Termination || '')) || [null, null])[1];
  const winnerOf: Color | null = R === '1-0' ? 'w' : R === '0-1' ? 'b' : null;

  const lastColor = last.color || 'w';
  if (c.isCheckmate() && last.color) {
    parts.push(
      lang === 'ru'
        ? `Победа ${playerName(H, last.color, 'ru')}: мат на {@${last.moveNo}:${lastColor}:${last.moveNo}-м ходу}.`
        : `${playerName(H, last.color, 'en')} wins by checkmate on {@${last.moveNo}:${lastColor}:move ${last.moveNo}}.`,
    );
  } else if (winnerOf) {
    if (lang === 'ru') {
      const how: Record<string, string> = {
        resign: 'соперник сдался',
        time: 'у соперника кончилось время',
        abandon: 'соперник покинул партию',
      };
      parts.push(
        `Победа ${playerName(H, winnerOf, 'ru')}${term && how[term] ? ': ' + how[term] : ''} после {@${last.moveNo}:${lastColor}:${last.moveNo}-го хода}.`,
      );
    } else {
      const how: Record<string, string> = {
        resign: 'by resignation',
        time: 'on time',
        abandon: 'by abandonment',
      };
      parts.push(
        `${playerName(H, winnerOf, 'en')} wins${term && how[term] ? ' ' + how[term] : ''} after {@${last.moveNo}:${lastColor}:move ${last.moveNo}}.`,
      );
    }
  } else if (R === '1/2-1/2') {
    if (lang === 'ru') {
      const how: Record<string, string> = {
        agreement: 'по соглашению',
        stalemate: 'пат',
        repetition: 'повторение ходов',
        insufficient: 'недостаточно материала',
        fifty: 'правило 50 ходов',
      };
      parts.push(`Ничья${term && how[term] ? ': ' + how[term] : ''}.`);
    } else {
      const how: Record<string, string> = {
        agreement: 'by agreement',
        stalemate: 'by stalemate',
        repetition: 'by repetition',
        insufficient: 'by insufficient material',
        fifty: 'by the 50-move rule',
      };
      parts.push(`Draw${term && how[term] ? ' ' + how[term] : ''}.`);
    }
  }

  return parts.join(' ');
}
