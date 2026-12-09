import { computed, reactive, ref, shallowRef } from 'vue';
import { defineStore } from 'pinia';
import { Chess } from 'chess.js';
import type {
  Color,
  EngineLine,
  EvalRecord,
  GameData,
  Lang,
  LibraryEntry,
  MoveClassification,
  MoveNode,
  SavedGameRecord,
  Settings,
} from '../core/types';
import { addMove, createNode, gameIdFor, gameLine, walk, removeNode } from '../core/tree';
import { exportFullPgn, exportLinearPgnToNode, looksLikeFen, parseGame, splitPgnGames } from '../core/pgn';
import { gameOpening, OpeningBook, openingLabel, type RawOpeningsJson } from '../core/openings';
import { CLS_NAG, legalCount, reviewMove, terminalEval } from '../core/classify';
import { generateCommentary, gameSummary } from '../core/commentary';
import { computePhaseAccuracy, estimateGameRating, gameAccuracy, selectKeyMoments } from '../core/accuracy';
import { fenKey, playerName, START_FEN, uciToMove, whiteCp, winPct } from '../core/utils';
import {
  ENGINE_RANK,
  ENGINES,
  LIVE_LIMITS,
  packEval,
  PRESETS,
  readEngineCache,
  dropEngineCache,
  StockfishEngine,
  unpackEval,
  type EngineSnapshot,
} from '../services/engine';
import { libraryStorage, loadSettings, saveSettings } from '../services/storage';
import { playSound, preloadSounds } from '../services/sound';
import { detectBrowserLang, getTranslations } from '../i18n';
import sampleGameRaw from '../data/sampleGame.json';

export interface PlaybackStep {
  fen: string;
  from: string;
  to: string;
  san: string;
  moveNo: number;
  color: Color;
  uci: string;
}

export interface PlaybackState {
  kind: 'punishment' | 'idea' | 'best';
  originNode: MoveNode;
  startFen: string;
  steps: PlaybackStep[];
  index: number; // 0 = startFen (before first move), 1..steps.length = after step index-1
  playing: boolean;
  computing: boolean;
}

interface SchedTask {
  key: string;
  fen: string;
  kind: 'batch' | 'need' | 'live' | 'adhoc';
  depth: number;
  movetime: number;
  mpv: number;
  onDone?: (lines: EngineLine[]) => void;
}

export const useReviewStore = defineStore('review', () => {
  const settings = reactive<Settings>(loadSettings());
  const browserLang = ref<Lang>(detectBrowserLang());

  const lang = computed<Lang>(() => (settings.lang === 'auto' ? browserLang.value : settings.lang));
  const t = computed(() => getTranslations(lang.value));

  // Core chess state (shallowRef to prevent deep proxy overhead on cyclic parent/children MoveNodes)
  const game = shallowRef<GameData | null>(null);
  const cur = shallowRef<MoveNode | null>(null);
  const flip = ref(false);
  const version = ref(0);

  // Analysis maps (mutated in place, signaled via `version`)
  const evals = new Map<string, EvalRecord>();
  const byKey = new Map<string, Set<MoveNode>>();
  const nodes = new Map<number, MoveNode>();
  const book = shallowRef<OpeningBook | null>(null);

  const live = shallowRef<{ key: string; d: number; lines: EngineLine[]; nps: number } | null>(null);
  const reviewDone = ref(0);
  const reviewTotal = ref(0);

  // Engine state
  const engine = new StockfishEngine();
  const engineState = ref<EngineSnapshot>(engine.snapshot());
  const engineCache = ref<{ size: number; at?: number } | null>(null);
  const runningKey = ref<string | null>(null);
  const runningKind = ref<SchedTask['kind'] | null>(null);

  // Interactive UX states
  const activeTab = ref<'review' | 'analysis'>('review');
  const retryNode = shallowRef<MoveNode | null>(null);
  const retryOriginal = shallowRef<MoveNode | null>(null);
  const guidedActive = ref(false);
  const guidedIndex = ref(0);
  const playback = shallowRef<PlaybackState | null>(null);
  let playbackTimer: number | null = null;

  // Modals & library
  const library = ref<LibraryEntry[]>(libraryStorage.getIndex());
  const gamesModalOpen = ref(false);
  const settingsModalOpen = ref(false);
  const editorModalOpen = ref(false);
  const editorInitialShot = shallowRef<File | null>(null);
  const toastMessage = ref('');
  let toastTimer: number | null = null;

  // Dirty / autosave tracking
  let dirty = false;
  let saveTimer: number | null = null;
  let saving = false;
  let warnedFallback = false;

  // Scheduler internals
  let schedRunning: (SchedTask & { cancel: () => void }) | null = null;
  let schedBatch: SchedTask[] = [];
  let schedLive: SchedTask[] = [];
  let schedAdhoc: SchedTask | null = null;

  const bump = () => {
    version.value++;
  };

  function applyDomPrefs() {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (settings.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', settings.theme);
    root.setAttribute('data-board-theme', settings.boardTheme);
    root.setAttribute('data-piece-style', settings.pieceStyle);
    root.lang = lang.value;
    document.title = t.value.pageTitle;
  }

  function updateSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
    settings[key] = value;
    saveSettings({ ...settings });
    applyDomPrefs();
    if (key === 'preset') {
      refreshReview();
    } else if (key === 'engine') {
      if (engine.kind !== value || !engine.ready) {
        engine.restart(value as Settings['engine']);
      }
    } else if (key === 'lines') {
      updateLive();
    }
    bump();
  }

  function showToast(msg: string) {
    toastMessage.value = msg;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastMessage.value = '';
    }, 2600);
  }

  function activePreset() {
    const p = PRESETS[settings.preset] || PRESETS.normal;
    if (engine.kind === 'asm') {
      return { depth: Math.max(8, p.depth - 5), movetime: p.movetime * 1.5 };
    }
    return p;
  }

  function liveLimits() {
    return engine.kind === 'asm' ? { depth: 16, movetime: 9000, mpv: 2 } : LIVE_LIMITS;
  }

  function evalFor(fen: string): EvalRecord | null {
    return terminalEval(fen) || evals.get(fenKey(fen)) || null;
  }

  function engineOk(r: EvalRecord): boolean {
    if (!engine.ready || !r.e || !(r.e in ENGINE_RANK)) return true;
    return ENGINE_RANK[r.e] >= ENGINE_RANK[engine.kind || 'asm'];
  }

  function goodEnough(r: EvalRecord): boolean {
    const depth = activePreset().depth;
    return (r.f ? r.lim >= depth || r.d >= depth : r.d >= depth) && engineOk(r);
  }

  function reviewEval(fen: string): EvalRecord | null {
    const term = terminalEval(fen);
    if (term) return term;
    const r = evals.get(fenKey(fen));
    return r && goodEnough(r) ? r : null;
  }

  function displayEval(node: MoveNode): (EvalRecord & { live?: boolean }) | null {
    const k = fenKey(node.fen);
    const stored = evalFor(node.fen);
    const lv = live.value;
    if (lv && lv.key === k && lv.lines.length && (!stored || lv.d > stored.d)) {
      return { d: lv.d, f: 0, lim: 0, k: lv.lines.length, lines: lv.lines, live: true };
    }
    return stored;
  }

  function storeEval(key: string, d: number, lines: EngineLine[], cancelled: boolean, lim: number): boolean {
    if (!lines.length) return false;
    const rec: EvalRecord = {
      d,
      f: cancelled ? 0 : 1,
      lim: cancelled ? 0 : lim,
      k: lines.length,
      e: engine.kind || '',
      lines: lines.map((l) => ({ cp: l.cp, mate: l.mate, pv: l.pv.slice(0, 14) })),
    };
    const old = evals.get(key);
    if (old) {
      const stronger = rec.f && (ENGINE_RANK[rec.e || ''] ?? 0) > (ENGINE_RANK[old.e || ''] ?? 0);
      const better =
        stronger ||
        rec.d > old.d ||
        (rec.d === old.d && rec.k > old.k) ||
        (!old.f && rec.f && rec.d >= old.d - 2);
      const f = old.f || rec.f;
      const limMax = Math.max(old.lim || 0, rec.lim || 0);
      if (!better) {
        old.f = f;
        old.lim = limMax;
        return false;
      }
      rec.f = f;
      rec.lim = limMax;
    }
    evals.set(key, rec);
    return true;
  }

  function needs(task: SchedTask): boolean {
    if (task.kind === 'adhoc') return true;
    if (terminalEval(task.fen)) return false;
    const r = evals.get(task.key);
    if (!r) return true;
    const enough = r.k >= Math.min(task.mpv, legalCount(task.fen));
    if (!enough || !engineOk(r)) return true;
    return !((r.f && (r.lim >= task.depth || r.d >= task.depth)) || r.d >= task.depth + 4);
  }

  function schedNext(): SchedTask | null {
    if (schedAdhoc) {
      const tsk = schedAdhoc;
      schedAdhoc = null;
      return tsk;
    }
    for (const task of schedLive) if (needs(task)) return task;
    while (schedBatch.length) {
      const task = schedBatch[0];
      if (needs(task)) return task;
      schedBatch.shift();
    }
    return null;
  }

  function pumpSched() {
    if (schedRunning || !engine.ready) return;
    const task = schedNext();
    if (!task) {
      runningKey.value = null;
      runningKind.value = null;
      if (dirty) scheduleSave(800);
      return;
    }
    runningKey.value = task.key;
    runningKind.value = task.kind;
    const handle = engine.search(
      task.fen,
      { depth: task.depth, movetime: task.movetime, mpv: task.mpv, expect: legalCount(task.fen) },
      (job) => {
        if (cur.value && task.key === fenKey(cur.value.fen) && task.kind !== 'adhoc') {
          live.value = { key: task.key, d: job.d, lines: job.lines, nps: job.nps };
        }
      },
    );
    schedRunning = { ...task, cancel: handle.cancel };
    handle.promise.then((res) => {
      schedRunning = null;
      runningKey.value = null;
      runningKind.value = null;
      if (live.value && live.value.key === task.key) live.value = null;

      if (task.kind === 'adhoc') {
        if (!res.cancelled && task.onDone) task.onDone(res.lines);
      } else {
        const changed = storeEval(task.key, res.d, res.lines, res.cancelled, task.depth);
        if (changed || !res.cancelled) {
          reviewAround(task.key);
          if (task.kind === 'batch') updateReviewProgress();
          markDirty();
          bump();
        }
      }
      if (!res.crashed) window.setTimeout(pumpSched, 0);
    });
  }

  function setBatch(list: SchedTask[]) {
    schedBatch = list;
    pumpSched();
  }

  function setLive(list: SchedTask[]) {
    schedLive = list;
    const r = schedRunning;
    if (r && r.kind !== 'adhoc') {
      if (r.kind === 'batch' && list.some(needs)) r.cancel();
      else if (r.kind !== 'batch' && !list.some((tk) => tk.key === r.key && needs(tk))) r.cancel();
    }
    pumpSched();
  }

  let adhocResolvePending: ((lines: EngineLine[] | null) => void) | null = null;

  function runAdhocSearch(fen: string, depth: number, movetime: number, onDone: (lines: EngineLine[]) => void) {
    if (adhocResolvePending) {
      const prev = adhocResolvePending;
      adhocResolvePending = null;
      prev(null);
    }
    schedAdhoc = { key: fenKey(fen), fen, kind: 'adhoc', depth, movetime, mpv: 1, onDone };
    if (schedRunning) schedRunning.cancel();
    pumpSched();
  }

  function searchAdhoc(fen: string, depth = 12, movetime = 650): Promise<EngineLine[] | null> {
    if (!engine.ready) return Promise.resolve(null);
    return new Promise((resolve) => {
      if (adhocResolvePending) {
        const prev = adhocResolvePending;
        adhocResolvePending = null;
        prev(null);
      }
      adhocResolvePending = resolve;
      schedAdhoc = {
        key: fenKey(fen),
        fen,
        kind: 'adhoc',
        depth,
        movetime,
        mpv: 1,
        onDone: (lines) => {
          if (adhocResolvePending === resolve) adhocResolvePending = null;
          resolve(lines);
        },
      };
      if (schedRunning) schedRunning.cancel();
      pumpSched();
    });
  }

  // Review computations
  function tryReview(n: MoveNode): boolean {
    if (!n.parent || n.review) return false;
    const rv = reviewMove(n, reviewEval, book.value);
    if (!rv) return false;
    n.review = rv;
    for (const ch of n.children) {
      if (ch.review) {
        ch.review = null;
        tryReview(ch);
      }
    }
    return true;
  }

  function reviewAround(key: string) {
    const set = byKey.get(key);
    if (!set) return;
    for (const n of set) {
      tryReview(n);
      for (const ch of n.children) tryReview(ch);
    }
  }

  function reviewAll() {
    if (!game.value) return;
    walk(game.value.root, (n) => {
      if (n.parent && !n.review) tryReview(n);
    });
    updateReviewProgress();
    bump();
  }

  function updateReviewProgress() {
    if (!game.value) return;
    const line = gameLine(game.value.root);
    reviewDone.value = line.filter((n) => n.review).length;
    reviewTotal.value = line.length;
    if (line.length && reviewDone.value === line.length) {
      scheduleSave(300);
    }
  }

  function startReview() {
    if (!game.value) return;
    const P = activePreset();
    const line = [game.value.root, ...gameLine(game.value.root)];
    setBatch(
      line.map((n) => ({
        key: fenKey(n.fen),
        fen: n.fen,
        kind: 'batch',
        depth: P.depth,
        movetime: P.movetime,
        mpv: 2,
      })),
    );
    updateReviewProgress();
  }

  function refreshReview() {
    if (!game.value || !book.value) return;
    const line = [game.value.root, ...gameLine(game.value.root)];
    const stale = line.some((n) => {
      const r = evals.get(fenKey(n.fen));
      return r && !terminalEval(n.fen) && !goodEnough(r);
    });
    if (stale) {
      walk(game.value.root, (x) => {
        x.review = null;
      });
    }
    reviewAll();
    startReview();
    bump();
  }

  function reanalyzeCurrentGame() {
    if (!game.value) return;
    evals.clear();
    live.value = null;
    walk(game.value.root, (x) => {
      x.review = null;
    });
    markDirty();
    startReview();
    bump();
  }

  function updateLive() {
    if (!game.value || !cur.value) return;
    const n = cur.value;
    const list: SchedTask[] = [];
    const P = activePreset();
    const L = liveLimits();
    const reviewT = (node: MoveNode): SchedTask => ({
      key: fenKey(node.fen),
      fen: node.fen,
      kind: 'need',
      depth: P.depth,
      movetime: P.movetime,
      mpv: 2,
    });
    if (n.parent && !n.review && !n.game) {
      list.push(reviewT(n.parent), reviewT(n));
    }
    if (settings.lines && !retryNode.value) {
      list.push({
        key: fenKey(n.fen),
        fen: n.fen,
        kind: 'live',
        depth: L.depth,
        movetime: L.movetime,
        mpv: L.mpv,
      });
    } else if (!evalFor(n.fen)) {
      list.push(reviewT(n));
    }
    if (n.parent && !n.review && n.game && schedBatch.length) {
      list.unshift(reviewT(n.parent), reviewT(n));
    }
    setLive(list);
  }

  // Computed analytics (reactive to `version` and `lang`)
  const gameNodes = computed(() => {
    void version.value;
    return game.value ? gameLine(game.value.root) : [];
  });

  const accuracy = computed(() => {
    void version.value;
    if (!game.value) return null;
    const line = gameLine(game.value.root);
    if (line.length < 2) return null;
    if (line.some((n) => !n.review)) return null;
    const pos = [game.value.root, ...line];
    const wp: number[] = [];
    for (const n of pos) {
      const ev = reviewEval(n.fen) || evalFor(n.fen);
      if (!ev || !ev.lines.length) return null;
      wp.push(winPct(whiteCp(ev.lines[0], n.turn)));
    }
    return gameAccuracy(wp, game.value.root.turn);
  });

  const phases = computed(() => {
    void version.value;
    if (!game.value || !accuracy.value) return [];
    return computePhaseAccuracy(gameLine(game.value.root), accuracy.value, book.value);
  });

  const gameRating = computed(() => {
    if (!game.value || !accuracy.value) return { w: null, b: null };
    return estimateGameRating(accuracy.value, game.value.headers);
  });

  const keyMoments = computed(() => {
    void version.value;
    if (!game.value) return [];
    return selectKeyMoments(gameLine(game.value.root));
  });

  const summaryText = computed(() => {
    void version.value;
    if (!game.value) return '';
    return gameSummary(game.value, book.value, lang.value);
  });

  const currentOpening = computed(() => {
    void version.value;
    if (!game.value || !book.value) return null;
    return gameOpening(game.value.root, book.value);
  });

  const tally = computed(() => {
    void version.value;
    const cnt: Record<Color, Partial<Record<MoveClassification, number>>> = { w: {}, b: {} };
    for (const n of gameNodes.value) {
      if (n.review && n.color) {
        cnt[n.color][n.review.cls] = (cnt[n.color][n.review.cls] || 0) + 1;
      }
    }
    return cnt;
  });

  const reviewSourceLabel = computed(() => {
    void version.value;
    if (!game.value) return '';
    const recs = [game.value.root, ...gameLine(game.value.root)]
      .map((n) => evals.get(fenKey(n.fen)))
      .filter((r): r is EvalRecord => Boolean(r));
    if (!recs.length) return '';
    const cnt: Record<string, number> = {};
    for (const r of recs) cnt[r.e || '?'] = (cnt[r.e || '?'] || 0) + 1;
    const e = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
    const name =
      e === 'full'
        ? 'Stockfish 19'
        : e === 'lite'
          ? 'Stockfish 19 Lite'
          : e === 'asm'
            ? 'Stockfish 19 (asm.js)'
            : 'Stockfish 19';
    const depths = recs.filter((r) => r.d < 99).map((r) => r.d);
    const minD = depths.length ? Math.min(...depths) : null;
    return `${t.value.review.reviewSource}: ${name}${minD != null ? `, ${t.value.review.depthFrom} ${minD}` : ''}`;
  });

  // Tree indexing
  function indexNode(n: MoveNode) {
    nodes.set(n.id, n);
    const k = fenKey(n.fen);
    if (!byKey.has(k)) byKey.set(k, new Set());
    byKey.get(k)!.add(n);
  }

  function unindexTree(node: MoveNode) {
    walk(node, (n) => {
      nodes.delete(n.id);
      const set = byKey.get(fenKey(n.fen));
      if (set) set.delete(n);
    });
  }

  // Persistence
  function markDirty() {
    if (game.value && !game.value.sample) dirty = true;
  }

  function cancelSave() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
  }

  function scheduleSave(ms = 1200) {
    if (!game.value || game.value.sample) return;
    dirty = true;
    cancelSave();
    saveTimer = window.setTimeout(saveNow, ms);
  }

  function buildGameRecord(): SavedGameRecord {
    const g = game.value!;
    const packed: Record<string, ReturnType<typeof packEval>> = {};
    const keys = new Set<string>();
    walk(g.root, (n) => keys.add(fenKey(n.fen)));
    for (const k of keys) {
      const r = evals.get(k);
      if (r) packed[k] = packEval(r);
    }
    const line = gameLine(g.root);
    if (JSON.stringify(packed).length > 180000) {
      const gameKeys = new Set([g.root, ...line].map((n) => fenKey(n.fen)));
      for (const k of Object.keys(packed)) if (!gameKeys.has(k)) delete packed[k];
      for (const k of Object.keys(packed)) {
        packed[k][3] = packed[k][3]
          .slice(0, 2)
          .map(([cp, mate, pv]) => [cp, mate, pv.split(' ').slice(0, 6).join(' ')]);
      }
    }
    const acc = accuracy.value;
    return {
      v: 1,
      id: g.id,
      savedAt: Date.now(),
      headers: g.headers,
      pgn: exportFullPgn(g, { annotate: false, clocks: true }),
      glen: line.length,
      evals: packed,
      acc: acc ? [acc.w, acc.b] : null,
    };
  }

  function saveNow() {
    saveTimer = null;
    if (!game.value || game.value.sample || !dirty) return;
    if (saving) {
      scheduleSave(800);
      return;
    }
    saving = true;
    dirty = false;
    try {
      const rec = buildGameRecord();
      const H = rec.headers;
      const op = book.value ? gameOpening(game.value.root, book.value) : null;
      const entry: LibraryEntry = {
        id: rec.id,
        w: H.White || '',
        b: H.Black || '',
        r: H.Result || '*',
        d: H.Date || H.UTCDate || '',
        at: rec.savedAt,
        plies: rec.glen || 0,
        acc: rec.acc,
        op: op ? openingLabel(op, lang.value) : '',
      };
      library.value = libraryStorage.saveGame(rec, entry, library.value);
      libraryStorage.setLastRec(rec);
    } catch (e) {
      const code = (e as { code?: string })?.code;
      showToast(code === 'quota_exceeded' ? t.value.toasts.saveQuota : t.value.toasts.saveFailed);
    } finally {
      saving = false;
    }
  }

  // Loading games
  function loadGame(opts: {
    headers: Record<string, string>;
    root: MoveNode;
    id?: string;
    sample?: boolean;
    evals?: Record<string, ReturnType<typeof packEval> | EvalRecord> | null;
    glen?: number | null;
    startOnTab?: 'review' | 'analysis';
  }) {
    if (game.value) {
      cancelSave();
      if (dirty) saveNow();
    }
    stopPlayback();
    guidedActive.value = false;
    retryNode.value = null;
    retryOriginal.value = null;
    schedBatch = [];
    schedAdhoc = null;
    if (schedRunning) schedRunning.cancel();

    const g: GameData = {
      id: opts.id || gameIdFor(opts.headers, opts.root),
      headers: opts.headers,
      root: opts.root,
      sample: !!opts.sample,
    };
    game.value = g;
    evals.clear();
    if (opts.evals) {
      for (const [k, v] of Object.entries(opts.evals)) evals.set(k, unpackEval(v));
    }
    byKey.clear();
    nodes.clear();
    live.value = null;

    if (opts.glen != null) {
      let n = g.root;
      let i = 0;
      while (n.children.length) {
        n = n.children[0];
        i++;
        if (i > opts.glen) n.game = false;
      }
    }
    walk(g.root, indexNode);
    cur.value = g.root;

    const nick = (settings.nick || '').trim().toLowerCase();
    flip.value =
      !!nick &&
      (g.headers.Black || '').toLowerCase() === nick &&
      (g.headers.White || '').toLowerCase() !== nick;
    dirty = false;

    const hasGameMoves = gameLine(g.root).length > 0;
    activeTab.value = opts.startOnTab || (hasGameMoves ? 'review' : 'analysis');

    engine.newGame();
    if (book.value) reviewAll();
    schedBatch = [];
    setLive([]);
    if (book.value) startReview();
    updateLive();
    bump();
  }

  function openRecord(rec: SavedGameRecord) {
    try {
      const parsed = parseGame(rec.pgn);
      gamesModalOpen.value = false;
      loadGame({
        headers: rec.headers || parsed.headers,
        root: parsed.root,
        id: rec.id,
        evals: rec.evals,
        glen: rec.glen,
      });
      libraryStorage.setLastRec(rec);
    } catch {
      showToast(t.value.toasts.openFailed);
    }
  }

  function loadSample() {
    const data = sampleGameRaw as unknown as SavedGameRecord;
    const parsed = parseGame(data.pgn);
    gamesModalOpen.value = false;
    loadGame({
      headers: data.headers,
      root: parsed.root,
      id: 'sample',
      sample: true,
      evals: data.evals,
      glen: data.glen,
      startOnTab: 'review',
    });
  }

  function loadEmptyBoard(fen = START_FEN, flipped = false) {
    gamesModalOpen.value = false;
    editorModalOpen.value = false;
    const isStart = fen === START_FEN;
    loadGame({
      headers: {
        Event: 'Analysis',
        White: 'White',
        Black: 'Black',
        Result: '*',
        ...(isStart ? {} : { SetUp: '1', FEN: fen }),
      },
      root: createNode(null, fen),
      id: (isStart ? 'free-' : 'pos-') + Date.now().toString(36),
      sample: true,
      startOnTab: 'analysis',
    });
    flip.value = flipped;
    if (!settings.lines) updateSetting('lines', true);
  }

  function importGameText(text: string): {
    ok: boolean;
    error?: string;
    multi?: { text: string; title: string; meta: string }[];
  } {
    if ((text || '').length > 2 * 1024 * 1024) {
      return { ok: false, error: t.value.games.errTooLarge };
    }
    const src = (text || '').trim();
    if (!src) return { ok: false, error: t.value.games.errEmpty };
    if (src.includes('\0')) return { ok: false, error: t.value.games.errBinaryFile };
    const games = looksLikeFen(src) ? [src] : splitPgnGames(src);
    if (games.length > 1) {
      const multi = games
        .slice(0, 60)
        .map((txt) => {
          try {
            const g = parseGame(txt);
            const H = g.headers;
            return {
              text: txt,
              title: `${playerName(H, 'w', lang.value)} – ${playerName(H, 'b', lang.value)} ${(H.Result || '*').replace('1/2-1/2', '½–½')}`,
              meta:
                [H.Date, H.Event].filter((x) => x && x !== '?').join(' · ') ||
                t.value.games.halfMoves(gameLine(g.root).length),
            };
          } catch {
            return null;
          }
        })
        .filter((x): x is { text: string; title: string; meta: string } => Boolean(x));
      if (multi.length > 1) return { ok: false, multi };
      if (multi.length === 1) return openParsedPgn(multi[0].text);
    }
    return openParsedPgn(games[0]);
  }

  function openParsedPgn(text: string): { ok: boolean; error?: string } {
    let g;
    try {
      g = parseGame(text);
    } catch (e) {
      const msg = (e as Error).message;
      if (msg === 'EMPTY_INPUT') return { ok: false, error: t.value.games.errEmpty };
      if (msg === 'NO_MOVES') return { ok: false, error: t.value.games.errNoMoves };
      return { ok: false, error: t.value.games.errParse };
    }
    if (g.errors.length && !gameLine(g.root).length && !g.headers.FEN) {
      return { ok: false, error: `${t.value.games.errMoveRead}: ${g.errors[0]}` };
    }
    const id = gameIdFor(g.headers, g.root);
    const existing = library.value.find((e) => e.id === id);
    if (existing) {
      const rec = libraryStorage.loadGame(id);
      if (rec) {
        openRecord(rec);
        showToast(t.value.toasts.alreadyInLibrary);
        return { ok: true };
      }
    }
    gamesModalOpen.value = false;
    loadGame({ headers: g.headers, root: g.root, id, startOnTab: gameLine(g.root).length ? 'review' : 'analysis' });
    if (g.errors.length) {
      showToast(g.errors[0] === 'INVALID_HEADER_FEN' ? t.value.games.errHeaderFen : `${t.value.games.errMoveRead}: ${g.errors[0]}`);
    }
    if (gameLine(g.root).length) scheduleSave(200);
    return { ok: true };
  }

  function openFromLibrary(id: string) {
    const rec = libraryStorage.loadGame(id);
    if (rec) openRecord(rec);
    else showToast(t.value.toasts.notFound);
  }

  function deleteFromLibrary(id: string) {
    library.value = libraryStorage.removeGame(id, library.value);
    if (game.value && game.value.id === id) {
      game.value.sample = true;
      libraryStorage.setLastRec(null);
    }
    showToast(t.value.toasts.gameDeleted);
  }

  // Navigation & Board interaction
  function playMoveSound(node: MoveNode) {
    if (!settings.sound || !node.parent) return;
    if (node.review?.facts.isMate) {
      playSound('end', true);
    } else if (node.flags.includes('k') || node.flags.includes('q')) {
      playSound('castle', true);
    } else if (node.captured) {
      playSound('capture', true);
    } else if (node.san.includes('+') || node.san.includes('#')) {
      playSound('check', true);
    } else {
      playSound('move', true);
    }
  }

  function go(node: MoveNode | null, { silent = false, switchToAnalysis = false } = {}) {
    if (!node || !game.value) return;
    stopPlayback();
    if (node === cur.value) {
      if (switchToAnalysis) activeTab.value = 'analysis';
      return;
    }
    cur.value = node;
    if (retryNode.value && node !== retryNode.value) {
      retryNode.value = null;
      retryOriginal.value = null;
    }
    if (switchToAnalysis && node.parent) {
      activeTab.value = 'analysis';
    }
    if (!silent && node.parent) playMoveSound(node);
    updateLive();
    bump();
  }

  function goById(id: number, switchToAnalysis = true) {
    const n = nodes.get(id);
    if (n) go(n, { switchToAnalysis });
  }

  function goFirst() {
    if (game.value) go(game.value.root, { silent: true });
  }

  function goPrev() {
    if (playback.value) {
      stepPlayback(-1);
      return;
    }
    if (cur.value?.parent) go(cur.value.parent);
  }

  function goNext() {
    if (playback.value) {
      stepPlayback(1);
      return;
    }
    const next = cur.value?.children[0] || null;
    if (next) go(next, { switchToAnalysis: activeTab.value === 'review' && !cur.value?.parent });
  }

  function goLast() {
    if (!cur.value) return;
    let x = cur.value;
    while (x.children.length) x = x.children[0];
    go(x);
  }

  function makeBoardMove(mv: { from: string; to: string; promotion?: string }) {
    if (!cur.value || !game.value) return;
    stopPlayback();
    const n = cur.value;
    let child: MoveNode;
    try {
      child = addMove(n, mv, { asVariation: n.children.length > 0 });
    } catch {
      bump();
      return;
    }
    const isNew = !nodes.has(child.id);
    if (isNew) indexNode(child);
    if (retryNode.value === n) {
      retryNode.value = null;
      retryOriginal.value = null;
    }
    tryReview(child);
    cur.value = child;
    activeTab.value = 'analysis';
    playMoveSound(child);
    updateLive();
    if (isNew) {
      markDirty();
      scheduleSave();
    }
    bump();
  }

  function playPvLine(startFen: string, pv: string[], upto: number, focus = upto) {
    if (!cur.value || !game.value) return;
    stopPlayback();
    let n = cur.value;
    if (n.fen !== startFen) {
      if (n.parent && n.parent.fen === startFen) n = n.parent;
      else return;
    }
    let created = false;
    let target: MoveNode | null = null;
    for (let i = 0; i <= upto && i < pv.length; i++) {
      let child: MoveNode;
      try {
        child = addMove(n, pv[i], { asVariation: n.children.length > 0 });
      } catch {
        break;
      }
      if (!nodes.has(child.id)) {
        indexNode(child);
        created = true;
      }
      n = child;
      if (i === focus) target = n;
    }
    const dest = target || n;
    walk(game.value.root, (x) => {
      if (x.parent && !x.review) tryReview(x);
    });
    if (created) {
      markDirty();
      scheduleSave();
    }
    go(dest, { switchToAnalysis: true });
  }

  function deleteBranch(node: MoveNode) {
    if (!node || node.game || !node.parent || !game.value) return;
    stopPlayback();
    const parent = node.parent;
    let inside = false;
    for (let x: MoveNode | null = cur.value; x; x = x.parent) {
      if (x === node) {
        inside = true;
        break;
      }
    }
    unindexTree(node);
    removeNode(node);
    markDirty();
    scheduleSave();
    if (inside) {
      cur.value = parent;
      updateLive();
    }
    bump();
  }

  function jumpToGameMainline() {
    let x = cur.value;
    while (x && x.parent && !x.game) x = x.parent;
    if (x) go(x);
  }

  function jumpToNextByClass(color: Color, cls: MoveClassification) {
    const line = gameNodes.value;
    const matches = line.filter((x) => x.color === color && x.review?.cls === cls);
    if (!matches.length) return;
    const ci = cur.value ? line.indexOf(cur.value) : -1;
    const target = matches.find((x) => line.indexOf(x) > ci) || matches[0];
    go(target, { switchToAnalysis: true });
  }

  /**
   * Jump to a move referenced inside prose (Summary, Coach commentary, Key moments).
   * Handles explicit move tokens ({52…Ne2+}), follow-up PV moves ({53.Rxe2+}), and move-number refs ({@55:b:...}).
   */
  function navigateToMoveRef(ref: { moveNo: number | null; color: Color | null; san: string }) {
    if (!game.value) return;
    const line = gameLine(game.value.root);
    const normSan = (s: string) => s.replace(/[+#!?]+$/g, '');
    const targetSan = normSan(ref.san || '');

    // 0. Pure move-number reference (e.g. "мат на 55-м ходу" / "after move 55")
    if (!targetSan && ref.moveNo != null) {
      const exact = line.find((m) => m.moveNo === ref.moveNo && (!ref.color || m.color === ref.color));
      const fallback = exact || [...line].reverse().find((m) => m.moveNo === ref.moveNo);
      if (fallback) go(fallback, { switchToAnalysis: true });
      return;
    }

    const tryPvOnNode = (
      origin: MoveNode,
      startFen: string,
      pv: string[],
      kind: 'best' | 'punishment',
      jumpToOriginFirst: boolean,
    ) => {
      if (!pv.length) return false;
      const steps = buildSteps(startFen, pv, 10);
      const idx = steps.findIndex(
        (st) =>
          normSan(st.san) === targetSan &&
          (ref.moveNo == null || st.moveNo === ref.moveNo) &&
          (ref.color == null || st.color === ref.color),
      );
      if (idx < 0) return false;
      if (jumpToOriginFirst) {
        go(origin, { switchToAnalysis: true, silent: true });
      } else {
        stopPlayback();
        activeTab.value = 'analysis';
      }
      playback.value = {
        kind,
        originNode: origin,
        startFen,
        steps,
        index: idx + 1,
        playing: false,
        computing: false,
      };
      if (settings.sound) playSound(steps[idx].san.includes('x') ? 'capture' : 'move', true);
      return true;
    };

    // 1. Check current node's best PV or reply (punishment) PV when viewing a move in Analysis
    const n = cur.value;
    if (n && n.review && activeTab.value === 'analysis') {
      if (n.parent && tryPvOnNode(n, n.parent.fen, n.review.best.pv, 'best', false)) return;
      if (tryPvOnNode(n, n.fen, n.review.reply.pv, 'punishment', false)) return;
    }

    // 2. Search mainline of the game
    const inMain = line.find(
      (m) =>
        normSan(m.san) === targetSan &&
        (ref.moveNo == null || m.moveNo === ref.moveNo) &&
        (ref.color == null || m.color === ref.color),
    );
    if (inMain) {
      go(inMain, { switchToAnalysis: true });
      return;
    }

    // 3. Search entire tree (user variations)
    let found: MoveNode | null = null;
    walk(game.value.root, (m) => {
      if (found || !m.parent) return;
      if (
        normSan(m.san) === targetSan &&
        (ref.moveNo == null || m.moveNo === ref.moveNo) &&
        (ref.color == null || m.color === ref.color)
      ) {
        found = m;
      }
    });
    if (found) {
      go(found, { switchToAnalysis: true });
      return;
    }

    // 4. Search nearby mainline nodes' review PVs (e.g. clicking a refutation move inside ReviewTab summary!)
    if (ref.moveNo != null) {
      const nearby = line.filter((m) => m.review && Math.abs(m.moveNo - ref.moveNo!) <= 4);
      for (const m of nearby) {
        if (m.parent && tryPvOnNode(m, m.parent.fen, m.review!.best.pv, 'best', true)) return;
        if (tryPvOnNode(m, m.fen, m.review!.reply.pv, 'punishment', true)) return;
      }
      // Last resort: jump straight to that move number on the mainline
      const byNum =
        line.find((m) => m.moveNo === ref.moveNo && (!ref.color || m.color === ref.color)) ||
        line.find((m) => m.moveNo === ref.moveNo);
      if (byNum) go(byNum, { switchToAnalysis: true });
    }
  }

  // Retry ("Find a better move")
  function startRetry() {
    if (!cur.value?.parent) return;
    stopPlayback();
    retryOriginal.value = cur.value;
    const p = cur.value.parent;
    cur.value = p;
    retryNode.value = p;
    activeTab.value = 'analysis';
    updateLive();
    bump();
  }

  function cancelRetry() {
    const back = retryOriginal.value;
    retryNode.value = null;
    retryOriginal.value = null;
    if (back) go(back, { silent: true });
    else bump();
  }

  // Guided Review walkthrough
  function startGuidedReview() {
    const list = keyMoments.value;
    if (!list.length) {
      if (game.value?.root.children[0]) {
        go(game.value.root.children[0], { switchToAnalysis: true });
      }
      return;
    }
    guidedActive.value = true;
    guidedIndex.value = 0;
    go(list[0].node, { switchToAnalysis: true });
  }

  function nextGuidedMoment() {
    const list = keyMoments.value;
    if (!list.length) return;
    if (guidedIndex.value < list.length - 1) {
      guidedIndex.value++;
      go(list[guidedIndex.value].node, { switchToAnalysis: true });
    } else {
      guidedActive.value = false;
      activeTab.value = 'review';
    }
  }

  function prevGuidedMoment() {
    const list = keyMoments.value;
    if (!list.length) return;
    if (guidedIndex.value > 0) {
      guidedIndex.value--;
      go(list[guidedIndex.value].node, { switchToAnalysis: true });
    }
  }

  function exitGuidedReview() {
    guidedActive.value = false;
    activeTab.value = 'review';
  }

  // Animated Playback ("Показать наказание" / "Показать идею" / "Лучший ход")
  function clearPlaybackTimer() {
    if (playbackTimer != null) {
      clearTimeout(playbackTimer);
      playbackTimer = null;
    }
  }

  function stopPlayback() {
    clearPlaybackTimer();
    if (playback.value) {
      playback.value = null;
      bump();
    }
  }

  function buildSteps(startFen: string, pv: string[], maxSteps = 7): PlaybackStep[] {
    const c = new Chess(startFen);
    const steps: PlaybackStep[] = [];
    for (let i = 0; i < Math.min(pv.length, maxSteps); i++) {
      const moveNo = parseInt(c.fen().split(' ')[5], 10) || 1;
      try {
        const m = c.move(uciToMove(pv[i]));
        steps.push({
          fen: c.fen(),
          from: m.from,
          to: m.to,
          san: m.san,
          moveNo,
          color: m.color as Color,
          uci: pv[i],
        });
      } catch {
        break;
      }
    }
    return steps;
  }

  function scheduleNextPlaybackTick() {
    clearPlaybackTimer();
    const pb = playback.value;
    if (!pb || !pb.playing || pb.computing) return;
    if (pb.index >= pb.steps.length) {
      playback.value = { ...pb, playing: false };
      return;
    }
    playbackTimer = window.setTimeout(() => {
      const curr = playback.value;
      if (!curr || !curr.playing) return;
      const nextIdx = curr.index + 1;
      const step = curr.steps[nextIdx - 1];
      if (step && settings.sound) {
        if (step.san.includes('+') || step.san.includes('#')) playSound('check', true);
        else if (step.san.includes('x')) playSound('capture', true);
        else playSound('move', true);
      }
      playback.value = {
        ...curr,
        index: nextIdx,
        playing: nextIdx < curr.steps.length,
      };
      if (nextIdx < curr.steps.length) scheduleNextPlaybackTick();
    }, 780);
  }

  function startPlayback(kind: 'punishment' | 'idea' | 'best') {
    const n = cur.value;
    if (!n || !n.review) return;
    stopPlayback();

    if (kind === 'punishment') {
      const pv = n.review.reply.pv;
      const steps = buildSteps(n.fen, pv, 6);
      if (!steps.length) return;
      playback.value = {
        kind: 'punishment',
        originNode: n,
        startFen: n.fen,
        steps,
        index: 0,
        playing: true,
        computing: false,
      };
      // Play step 1 almost immediately so user gets instant visual feedback
      playbackTimer = window.setTimeout(() => {
        const curr = playback.value;
        if (!curr) return;
        const st = curr.steps[0];
        if (st && settings.sound) playSound(st.san.includes('x') ? 'capture' : 'move', true);
        playback.value = { ...curr, index: 1, playing: curr.steps.length > 1 };
        if (curr.steps.length > 1) scheduleNextPlaybackTick();
      }, 180);
      return;
    }

    if (kind === 'best' && n.parent) {
      const pv = n.review.best.pv;
      const steps = buildSteps(n.parent.fen, pv, 6);
      if (!steps.length) return;
      playback.value = {
        kind: 'best',
        originNode: n,
        startFen: n.parent.fen,
        steps,
        index: 0,
        playing: true,
        computing: false,
      };
      playbackTimer = window.setTimeout(() => {
        const curr = playback.value;
        if (!curr) return;
        const st = curr.steps[0];
        if (st && settings.sound) playSound(st.san.includes('x') ? 'capture' : 'move', true);
        playback.value = { ...curr, index: 1, playing: curr.steps.length > 1 };
        if (curr.steps.length > 1) scheduleNextPlaybackTick();
      }, 180);
      return;
    }

    if (kind === 'idea') {
      const sac = n.review.sacrifice;
      const replyPv = n.review.reply.pv;
      // If opponent's best reply already accepts the sacrifice OR not a sacrifice, animate reply PV
      if (!sac?.captureUci || replyPv[0] === sac.captureUci || !engine.ready) {
        const steps = buildSteps(n.fen, replyPv, 6);
        if (!steps.length) return;
        playback.value = {
          kind: 'idea',
          originNode: n,
          startFen: n.fen,
          steps,
          index: 0,
          playing: true,
          computing: false,
        };
        playbackTimer = window.setTimeout(() => {
          const curr = playback.value;
          if (!curr) return;
          playback.value = { ...curr, index: 1, playing: curr.steps.length > 1 };
          if (curr.steps.length > 1) scheduleNextPlaybackTick();
        }, 180);
        return;
      }

      // Opponent declined the sacrifice — compute why taking the sacrificed piece gets punished!
      const acceptStep = buildSteps(n.fen, [sac.captureUci], 1);
      if (!acceptStep.length) return;
      playback.value = {
        kind: 'idea',
        originNode: n,
        startFen: n.fen,
        steps: acceptStep,
        index: 1,
        playing: false,
        computing: true,
      };
      const afterAcceptFen = acceptStep[0].fen;
      runAdhocSearch(afterAcceptFen, 14, 1500, (lines) => {
        const curr = playback.value;
        if (!curr || curr.originNode !== n || curr.kind !== 'idea') return;
        const follow = lines[0]?.pv ? buildSteps(afterAcceptFen, lines[0].pv, 5) : [];
        const allSteps = [...acceptStep, ...follow];
        playback.value = {
          ...curr,
          steps: allSteps,
          computing: false,
          playing: allSteps.length > 1,
        };
        if (allSteps.length > 1) scheduleNextPlaybackTick();
      });
    }
  }

  function stepPlayback(delta: number) {
    const pb = playback.value;
    if (!pb) return;
    clearPlaybackTimer();
    const nextIdx = Math.max(0, Math.min(pb.steps.length, pb.index + delta));
    playback.value = { ...pb, index: nextIdx, playing: false };
    if (delta > 0 && nextIdx > 0 && settings.sound) {
      const st = pb.steps[nextIdx - 1];
      playSound(st.san.includes('x') ? 'capture' : 'move', true);
    }
  }

  function togglePlaybackPlay() {
    const pb = playback.value;
    if (!pb || pb.computing) return;
    if (pb.playing) {
      clearPlaybackTimer();
      playback.value = { ...pb, playing: false };
    } else {
      const startFrom = pb.index >= pb.steps.length ? 0 : pb.index;
      playback.value = { ...pb, index: startFrom, playing: true };
      scheduleNextPlaybackTick();
    }
  }

  function commitPlaybackToTree() {
    const pb = playback.value;
    if (!pb || !pb.steps.length) return;
    const pv = pb.steps.map((s) => s.uci);
    const startFen = pb.startFen;
    const upto = Math.max(0, pb.index - 1);
    stopPlayback();
    playPvLine(startFen, pv, pv.length - 1, upto);
    showToast(t.value.toasts.addedToMoves);
  }

  // Clipboard helpers
  async function writeClipboard(text: string, okMsg: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(okMsg);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      ta.remove();
      showToast(ok ? okMsg : t.value.toasts.copyFailed);
    }
  }

  /** Copies clean linear PGN from start up to the current board position (including user's branch moves). */
  function copyCurrentPgn() {
    if (!game.value || !cur.value) return;
    const pgn = exportLinearPgnToNode(game.value, cur.value);
    writeClipboard(pgn, t.value.toasts.pgnCopied);
  }

  /** Copies full game tree PGN with localized annotations and variations. */
  function copyFullPgn() {
    if (!game.value) return;
    const l = lang.value;
    const tr = t.value;
    const pgn = exportFullPgn(game.value, {
      annotate: true,
      clocks: true,
      lang: l,
      commentFor: (n) => {
        if (!n.review) return null;
        const cls = n.review.cls;
        const showComment = ['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder'].includes(cls);
        const cm = showComment ? generateCommentary(n, n.review, l) : null;
        return {
          label: tr.cls[cls].label,
          text: cm?.text || '',
          nag: CLS_NAG[cls],
        };
      },
    });
    writeClipboard(pgn, t.value.toasts.pgnCopied);
  }

  function copyCurrentFen() {
    const activeFen =
      playback.value && playback.value.index > 0
        ? playback.value.steps[playback.value.index - 1].fen
        : cur.value?.fen;
    if (!activeFen) return;
    writeClipboard(activeFen, t.value.toasts.fenCopied);
  }

  async function refreshEngineCacheInfo() {
    engineCache.value = await readEngineCache();
  }

  async function clearFullEngineCache() {
    await dropEngineCache();
    engineCache.value = null;
    showToast(t.value.toasts.cacheDropped);
  }

  function openEditorWithShot(file: File | null = null) {
    gamesModalOpen.value = false;
    editorInitialShot.value = file;
    editorModalOpen.value = true;
  }

  // Startup initialization
  function init() {
    applyDomPrefs();
    if (settings.sound) preloadSounds();
    const last = libraryStorage.getLastRec();
    let opened = false;
    if (last && last.pgn) {
      try {
        const parsed = parseGame(last.pgn);
        loadGame({
          headers: last.headers || parsed.headers,
          root: parsed.root,
          id: last.id,
          evals: last.evals,
          glen: last.glen,
          startOnTab: 'review',
        });
        opened = true;
      } catch {
        opened = false;
      }
    }
    if (!opened) loadSample();

    fetch('data/openings.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: RawOpeningsJson) => {
        book.value = new OpeningBook(d);
      })
      .catch((e) => {
        console.warn('openings unavailable', e);
      })
      .finally(() => {
        if (game.value) {
          walk(game.value.root, (n) => {
            n._book = undefined;
          });
          reviewAll();
          startReview();
          bump();
        }
      });

    engine.listeners.add((snap) => {
      engineState.value = snap;
      if (snap.ready) {
        if (snap.fellBack && settings.engine === 'full' && snap.kind !== 'full' && !warnedFallback) {
          warnedFallback = true;
          showToast(t.value.toasts.engineFallback);
        }
        refreshReview();
        pumpSched();
        updateLive();
      }
    });

    engine.start(settings.engine);
    refreshEngineCacheInfo();

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && dirty) saveNow();
    });
  }

  function engineStatusText(): string {
    const es = engineState.value;
    if (es.failed) return `${t.value.settings.engineFailed}${es.error ? ': ' + es.error : ''}`;
    if (es.ready) {
      if (es.kind === 'full') return ENGINES.full.label;
      if (es.kind === 'lite') return ENGINES.lite.label;
      return t.value.settings.engineFallbackLabel;
    }
    const p = es.progress;
    if (es.loading === 'full' && p && p.total) {
      if (p.cached || p.loaded >= p.total) return t.value.settings.engineBootingFull;
      return `${t.value.settings.engineLoadingFull}: ${Math.round(p.loaded / 1e6)} / ${Math.round(p.total / 1e6)} ${t.value.settings.mb}`;
    }
    return t.value.settings.engineLoading;
  }

  return {
    settings,
    lang,
    t,
    game,
    cur,
    flip,
    version,
    book,
    live,
    reviewDone,
    reviewTotal,
    engineState,
    engineCache,
    runningKey,
    runningKind,
    activeTab,
    retryNode,
    retryOriginal,
    guidedActive,
    guidedIndex,
    playback,
    library,
    gamesModalOpen,
    settingsModalOpen,
    editorModalOpen,
    editorInitialShot,
    toastMessage,
    // computed
    gameNodes,
    accuracy,
    phases,
    gameRating,
    keyMoments,
    summaryText,
    currentOpening,
    tally,
    reviewSourceLabel,
    // methods
    init,
    updateSetting,
    showToast,
    evalFor,
    reviewEval,
    displayEval,
    engineStatusText,
    go,
    goById,
    goFirst,
    goPrev,
    goNext,
    goLast,
    makeBoardMove,
    playPvLine,
    deleteBranch,
    jumpToGameMainline,
    jumpToNextByClass,
    navigateToMoveRef,
    startRetry,
    cancelRetry,
    startGuidedReview,
    nextGuidedMoment,
    prevGuidedMoment,
    exitGuidedReview,
    startPlayback,
    stepPlayback,
    togglePlaybackPlay,
    stopPlayback,
    commitPlaybackToTree,
    copyCurrentPgn,
    copyFullPgn,
    copyCurrentFen,
    loadSample,
    loadEmptyBoard,
    importGameText,
    openParsedPgn,
    openFromLibrary,
    deleteFromLibrary,
    reanalyzeCurrentGame,
    refreshEngineCacheInfo,
    clearFullEngineCache,
    openEditorWithShot,
    searchAdhoc,
  };
});
