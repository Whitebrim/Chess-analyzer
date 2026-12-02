import { Chess } from 'chess.js';
import type { GameData, Lang, MoveNode } from './types';
import { addMove, createNode, gameLine, pathFromRoot } from './tree';
import { START_FEN } from './utils';

const RESULT_RE = /^(1-0|0-1|1\/2-1\/2|½-½|\*)$/;
const FEN_RE =
  /^([pnbrqkPNBRQK1-8]+\/){7}[pnbrqkPNBRQK1-8]+(\s+[wb](\s+(-|[KQkq]+)(\s+(-|[a-h][36])(\s+\d+(\s+\d+)?)?)?)?)?$/;

export function normalizeFen(text: string): string {
  const f = text.trim().split(/\s+/);
  const full = [f[0], f[1] || 'w', f[2] || '-', f[3] || '-', f[4] || '0', f[5] || '1'].join(' ');
  new Chess(full);
  return full;
}

export function looksLikeFen(text: string): boolean {
  return FEN_RE.test(text.trim());
}

export function splitPgnGames(text: string): string[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const games: string[] = [];
  let cur: string[] = [];
  let seenMoves = false;
  let inComment = false;
  for (const line of lines) {
    const t = line.trim();
    if (!inComment && t.startsWith('[') && seenMoves) {
      games.push(cur.join('\n'));
      cur = [];
      seenMoves = false;
    }
    if (!inComment && t && !t.startsWith('[') && !t.startsWith('%')) seenMoves = true;
    for (const ch of line) {
      if (ch === '{') inComment = true;
      else if (ch === '}') inComment = false;
    }
    cur.push(line);
  }
  if (cur.join('').trim()) games.push(cur.join('\n'));
  return games.filter((g) => g.trim());
}

const TOKEN_RE =
  /\[\s*([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\s*\]|\{([^}]*)\}?|;([^\n]*)|(\()|(\))|\$(\d+)|(\d+)\s*(?:\.\s*\.\s*\.|…|\.)|(1-0|0-1|1\/2-1\/2|½-½|\*)|([^\s{}()[\];$]+)/g;

function normalizeSan(tok: string): string {
  let s = tok.replace(/[!?]+$/, '').replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
  if (/[А-Яа-я]/.test(s)) {
    s = s
      .replace(/Кр/g, 'K')
      .replace(/Ф/g, 'Q')
      .replace(/Л/g, 'R')
      .replace(/С/g, 'B')
      .replace(/К/g, 'N')
      .replace(/[хХ]/g, 'x');
  }
  return s.replace(/e\.p\.?$/i, '');
}

const SUFFIX_NAG: Record<string, number> = { '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6 };

function parseClock(comment: string): number | null {
  const m = /\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/.exec(comment);
  return m ? +m[1] * 3600 + +m[2] * 60 + parseFloat(m[3]) : null;
}

export interface ParsedGame {
  headers: Record<string, string>;
  startFen: string;
  root: MoveNode;
  errors: string[];
}

export function parseGame(text: string): ParsedGame {
  const src = text.trim();
  if (!src) throw new Error('EMPTY_INPUT');
  if (looksLikeFen(src)) {
    const fen = normalizeFen(src);
    return { headers: { SetUp: '1', FEN: fen }, startFen: fen, root: createNode(null, fen), errors: [] };
  }
  const headers: Record<string, string> = {};
  const errors: string[] = [];
  let root: MoveNode | null = null;
  let cur: MoveNode | null = null;
  let depth = 0;
  let skip = 0;
  let stopped = false;
  let moves = 0;
  const stack: MoveNode[] = [];

  const ensureRoot = () => {
    if (root) return;
    let fen = START_FEN;
    if (headers.FEN) {
      try {
        fen = normalizeFen(headers.FEN);
      } catch {
        errors.push('INVALID_HEADER_FEN');
      }
    }
    root = createNode(null, fen);
    cur = root;
  };

  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(src))) {
    if (m[1] !== undefined) {
      if (!root) headers[m[1]] = m[2].replace(/\\(.)/g, '$1');
      continue;
    }
    ensureRoot();
    if (m[3] !== undefined) {
      if (skip || stopped || !cur) continue;
      const raw = m[3];
      const clk = parseClock(raw);
      if (clk != null && cur !== root) cur.clock = clk;
      const txt = raw.replace(/\[%[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
      if (txt) cur.comment = cur.comment ? cur.comment + ' ' + txt : txt;
    } else if (m[4] !== undefined || m[8] !== undefined) {
      continue;
    } else if (m[5] !== undefined) {
      if (stopped || !cur) continue;
      if (skip) {
        skip++;
        continue;
      }
      stack.push(cur);
      cur = cur.parent || cur;
      depth++;
    } else if (m[6] !== undefined) {
      if (stopped) continue;
      if (skip) {
        skip--;
        if (skip === 0) {
          cur = stack.pop() || root;
          depth--;
        }
        continue;
      }
      cur = stack.pop() || root;
      depth = Math.max(0, depth - 1);
    } else if (m[7] !== undefined) {
      if (!skip && !stopped && cur && cur !== root) cur.nags.push(+m[7]);
    } else if (m[9] !== undefined) {
      if (depth === 0 && !headers.Result) headers.Result = m[9] === '½-½' ? '1/2-1/2' : m[9];
    } else if (m[10] !== undefined) {
      if (skip || stopped || !cur) continue;
      const tok = m[10];
      if (tok === '--' || RESULT_RE.test(tok)) continue;
      const suffix = (/[!?]+$/.exec(tok) || [''])[0];
      const san = normalizeSan(tok);
      if (!san) continue;
      try {
        const child = addMove(cur, san, { game: depth === 0 });
        if (suffix && SUFFIX_NAG[suffix]) child.nags.push(SUFFIX_NAG[suffix]);
        cur = child;
        if (depth === 0) moves++;
      } catch {
        if (depth === 0) {
          const no = parseInt(cur.fen.split(' ')[5], 10) || 1;
          errors.push(`${no}${cur.turn === 'w' ? '.' : '…'} ${tok}`);
          stopped = true;
        } else {
          skip = 1;
        }
      }
    }
  }
  ensureRoot();
  if (!moves && !headers.FEN && !errors.length) throw new Error('NO_MOVES');
  return { headers, startFen: root!.fen, root: root!, errors };
}

function formatHeaders(headers: Record<string, string>, rootFen: string, resultOverride?: string): string {
  const H: Record<string, string> = { ...headers };
  const defaults: [string, string][] = [
    ['Event', '?'],
    ['Site', '?'],
    ['Date', '????.??.??'],
    ['Round', '-'],
    ['White', '?'],
    ['Black', '?'],
    ['Result', '*'],
  ];
  for (const [k, v] of defaults) if (!H[k]) H[k] = v;
  if (resultOverride !== undefined) H.Result = resultOverride;
  if (rootFen !== START_FEN) {
    H.SetUp = '1';
    H.FEN = rootFen;
  } else {
    delete H.SetUp;
    delete H.FEN;
  }
  const order = ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result'];
  const keys = [...order, ...Object.keys(H).filter((k) => !order.includes(k))];
  return keys
    .filter((k) => H[k] != null && H[k] !== '')
    .map((k) => `[${k} "${String(H[k]).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`)
    .join('\n');
}

function wrapTokens(toks: string[]): string {
  let body = '';
  let len = 0;
  for (const t of toks) {
    if (len && len + t.length + 1 > 80) {
      body += '\n';
      len = 0;
    } else if (len) {
      body += ' ';
      len++;
    }
    body += t;
    len += t.length;
  }
  return body.replace(/\( /g, '(').replace(/ \)/g, ')');
}

/**
 * Clean linear PGN from the starting position up to `node`, combining original PGN moves
 * up to any branch point with user-played moves along the current line.
 * No variation parentheses and no coach annotations — ready to paste into any chess tool.
 */
export function exportLinearPgnToNode(game: Pick<GameData, 'headers' | 'root'>, node: MoveNode): string {
  const path = pathFromRoot(node);
  const moves = path.slice(1); // exclude root
  const origLine = gameLine(game.root);
  const isExactGameEnd =
    origLine.length > 0 &&
    moves.length === origLine.length &&
    moves.every((m, idx) => m === origLine[idx]);

  const result = isExactGameEnd ? game.headers.Result || '*' : '*';
  const head = formatHeaders(game.headers, game.root.fen, result);
  const toks: string[] = [];

  for (let i = 0; i < moves.length; i++) {
    const n = moves[i];
    if (n.color === 'w') {
      toks.push(`${n.moveNo}.`);
    } else if (i === 0) {
      toks.push(`${n.moveNo}...`);
    }
    toks.push(n.san);
  }
  toks.push(result);

  return `${head}\n\n${wrapTokens(toks)}\n`;
}

export interface ExportFullPgnOptions {
  annotate?: boolean;
  clocks?: boolean;
  lang?: Lang;
  commentFor?: (node: MoveNode) => { label: string; text: string; nag?: number } | null;
}

/** Annotated PGN of the entire tree including variations. */
export function exportFullPgn(
  game: Pick<GameData, 'headers' | 'root'>,
  { annotate = true, clocks = false, commentFor }: ExportFullPgnOptions = {},
): string {
  const result = game.headers.Result || '*';
  const head = formatHeaders(game.headers, game.root.fen, result);
  const toks: string[] = [];
  const plain = (s: string) => s.replace(/\{([^}]+)\}/g, '$1');

  const emit = (n: MoveNode, need: boolean): boolean => {
    if (n.color === 'w') toks.push(`${n.moveNo}.`);
    else if (need) toks.push(`${n.moveNo}...`);

    const info = annotate && commentFor ? commentFor(n) : null;
    toks.push(n.san + (info?.nag ? ` $${info.nag}` : ''));

    const parts: string[] = [];
    if (info && info.text) parts.push(`${info.label}. ${plain(info.text)}`);
    if (n.comment) parts.push(n.comment);
    if (clocks && n.clock != null) {
      const c = n.clock;
      const h = Math.floor(c / 3600);
      const min = Math.floor((c % 3600) / 60);
      const sec = (c % 60).toFixed(1).replace(/\.0$/, '');
      parts.push(`[%clk ${h}:${String(min).padStart(2, '0')}:${sec.padStart(sec.includes('.') ? 4 : 2, '0')}]`);
    }
    if (!parts.length) return false;
    toks.push('{' + parts.join(' ').replace(/[{}]/g, '') + '}');
    return true;
  };

  const writeLine = (parent: MoveNode, needNo: boolean) => {
    let p = parent;
    let need = needNo;
    while (p.children.length) {
      const [main, ...alts] = p.children;
      need = emit(main, need);
      for (const v of alts) {
        toks.push('(');
        writeLine(v, emit(v, true));
        toks.push(')');
        need = true;
      }
      p = main;
    }
  };

  writeLine(game.root, true);
  toks.push(result);
  return `${head}\n\n${wrapTokens(toks)}\n`;
}
