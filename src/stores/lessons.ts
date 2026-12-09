import { computed, reactive, ref } from 'vue';
import { defineStore } from 'pinia';
import { Chess } from 'chess.js';
import type { Color, PieceType } from '../core/types';
import { START_FEN, uciToMove } from '../core/utils';
import { playSound } from '../services/sound';
import { OPENINGS_COURSE, type OpeningBranch, type OpeningCourse } from '../data/openingsCourse';
import { ENDGAMES_COURSE, type EndgameLesson } from '../data/endgamesCourse';
import type { ExternalBoardArrow, ExternalBoardConfig, ExternalBoardHighlight } from '../components/ChessBoard.vue';
import { useReviewStore } from './review';

export type AppMode = 'review' | 'lessons';
export type CatalogTab = 'openings' | 'endgames';
export type OpeningMode = 'learn' | 'drill' | 'sparring';
export type EndgameMode = 'demo' | 'practice';

export interface BranchProgress {
  learned: boolean;
  stars: 0 | 1 | 2 | 3;
  cleanRuns: number;
  mistakes: number;
  lastPlayedAt: number;
}

export interface EndgameProgress {
  demoSeen: boolean;
  stars: 0 | 1 | 2 | 3;
  bestMoves: number | null;
  solvedIds: string[];
}

interface StoredProgress {
  branches: Record<string, BranchProgress>;
  endgames: Record<string, EndgameProgress>;
  bestStreak: number;
}

const PROGRESS_KEY = 'cr.lessons.v1';

function loadProgress(): StoredProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredProgress>;
      return {
        branches: parsed.branches || {},
        endgames: parsed.endgames || {},
        bestStreak: parsed.bestStreak || 0,
      };
    }
  } catch {
    /* ignore */
  }
  return { branches: {}, endgames: {}, bestStreak: 0 };
}

function saveProgress(p: StoredProgress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

function branchKey(openingId: string, branchId: string): string {
  return `${openingId}:${branchId}`;
}

/** Smart offline fallback defender for endgame practice if Stockfish hasn't finished loading yet. */
function heuristicEndgameReply(fen: string, lessonId: string): { from: string; to: string; promotion?: PieceType } | null {
  const c = new Chess(fen);
  const moves = c.moves({ verbose: true });
  if (!moves.length) return null;

  let best = moves[0];
  let bestScore = -1e9;
  for (const m of moves) {
    let sc = 0;
    // Always capture an undefended attacker if possible!
    if (m.captured) sc += 500;
    const f = m.to.charCodeAt(0) - 97;
    const r = +m.to[1] - 1;
    // Stay as close to center as possible
    const centerDist = Math.abs(f - 3.5) + Math.abs(r - 3.5);
    sc -= centerDist * 10;
    // In Bishop+Knight with light-squared bishop, flee toward dark corners h8 (7,7) or a1 (0,0)
    if (lessonId === 'bishop-knight') {
      const dLight = Math.min(Math.hypot(f - 0, r - 7), Math.hypot(f - 7, r - 0));
      const dDark = Math.min(Math.hypot(f - 7, r - 7), Math.hypot(f - 0, r - 0));
      sc += (dLight - dDark) * 4;
    }
    // Check if reply leads to immediate checkmate in 1 (avoid if possible)
    const test = new Chess(fen);
    test.move(m);
    if (test.isStalemate()) sc += 1000;
    if (sc > bestScore) {
      bestScore = sc;
      best = m;
    }
  }
  return { from: best.from, to: best.to, promotion: best.promotion as PieceType | undefined };
}

export const useLessonsStore = defineStore('lessons', () => {
  const reviewStore = useReviewStore();

  // Top-level navigation
  const appMode = ref<AppMode>('review');
  const catalogTab = ref<CatalogTab>('openings');
  const colorFilter = ref<'all' | 'w' | 'b'>('all');
  const activeView = ref<'catalog' | 'opening' | 'endgame'>('catalog');

  // Persistent progress
  const progress = reactive<StoredProgress>(loadProgress());

  // =========================================================================
  // OPENING SESSION STATE
  // =========================================================================
  const currentOpeningId = ref<string | null>(null);
  const currentBranchId = ref<string | null>(null);
  const openingMode = ref<OpeningMode>('learn');

  const opFen = ref(START_FEN);
  const opLastSquares = ref<string[]>([]);
  const opStepIdx = ref(0);
  const opMistakesOnStep = ref(0);
  const opBranchMistakes = ref(0);
  const opHintLevel = ref<0 | 1 | 2>(0); // 0 = none, 1 = concept + piece pulse, 2 = full arrow
  const opHintsUsed = ref(0);
  const opCompleted = ref(false);
  const opWaitingOpponent = ref(false);
  const opStreak = ref(0);
  const opBranchAlert = ref('');
  const opFeedback = ref<{ kind: 'ok' | 'err' | 'info'; text: string; sq?: string } | null>(null);

  // Sparring (Branch Gauntlet) queue
  const sparringQueue = ref<string[]>([]);
  const sparringPos = ref(0);
  const sparringTotal = ref(0);
  const sparringFinished = ref(false);

  let opTimer: number | null = null;
  let flashTimer: number | null = null;
  let opSessionGen = 0;

  // =========================================================================
  // ENDGAME SESSION STATE
  // =========================================================================
  const currentEndgameId = ref<string | null>(null);
  const endgameMode = ref<EndgameMode>('demo');
  const practiceIdx = ref(0);

  // Demo playback
  const demoIdx = ref(0);
  const demoPlaying = ref(false);
  let demoTimer: number | null = null;

  // Live practice vs Stockfish
  interface PracticeSnap {
    fen: string;
    lastSquares: string[];
  }
  const pracHistory = ref<PracticeSnap[]>([]);
  const pracUserMoves = ref(0);
  const pracHintsUsed = ref(0);
  const pracHintArrow = ref<ExternalBoardArrow | null>(null);
  const pracHintText = ref('');
  const pracThinking = ref(false);
  const pracMateIn = ref<number | null>(null);
  const pracOutcome = ref<'playing' | 'won' | 'stalemate' | 'draw' | 'blunder_warn'>('playing');
  const pracWonStars = ref<0 | 1 | 2 | 3>(0);
  const pracLastEvalBad = ref(false);
  let pracGen = 0;

  // =========================================================================
  // COMPUTED HELPERS
  // =========================================================================
  const currentOpening = computed<OpeningCourse | null>(
    () => OPENINGS_COURSE.find((o) => o.id === currentOpeningId.value) || null,
  );

  const currentBranch = computed<OpeningBranch | null>(() => {
    const op = currentOpening.value;
    if (!op) return null;
    return op.branches.find((b) => b.id === currentBranchId.value) || op.branches[0] || null;
  });

  const currentEndgame = computed<EndgameLesson | null>(
    () => ENDGAMES_COURSE.find((e) => e.id === currentEndgameId.value) || null,
  );

  const currentPracticePos = computed(() => {
    const eg = currentEndgame.value;
    if (!eg) return null;
    return eg.practice[practiceIdx.value] || eg.practice[0];
  });

  function getBranchProgress(openingId: string, branchId: string): BranchProgress {
    return (
      progress.branches[branchKey(openingId, branchId)] || {
        learned: false,
        stars: 0,
        cleanRuns: 0,
        mistakes: 0,
        lastPlayedAt: 0,
      }
    );
  }

  function openingMastery(op: OpeningCourse): { mastered: number; learned: number; total: number; stars: number } {
    let mastered = 0;
    let learned = 0;
    let stars = 0;
    for (const br of op.branches) {
      const bp = getBranchProgress(op.id, br.id);
      if (bp.learned || bp.stars > 0) learned++;
      if (bp.stars >= 2) mastered++;
      stars += bp.stars;
    }
    return { mastered, learned, total: op.branches.length, stars };
  }

  function getEndgameProgress(id: string): EndgameProgress {
    return (
      progress.endgames[id] || {
        demoSeen: false,
        stars: 0,
        bestMoves: null,
        solvedIds: [],
      }
    );
  }

  const totalProgress = computed(() => {
    let opDone = 0;
    let opTotal = 0;
    for (const op of OPENINGS_COURSE) {
      for (const br of op.branches) {
        opTotal++;
        const bp = getBranchProgress(op.id, br.id);
        if (bp.learned || bp.stars > 0) opDone++;
      }
    }
    let egDone = 0;
    for (const eg of ENDGAMES_COURSE) {
      const ep = getEndgameProgress(eg.id);
      if (ep.stars > 0) egDone++;
    }
    return { opDone, opTotal, egDone, egTotal: ENDGAMES_COURSE.length };
  });

  function clearTimers() {
    if (opTimer != null) {
      clearTimeout(opTimer);
      opTimer = null;
    }
    if (flashTimer != null) {
      clearTimeout(flashTimer);
      flashTimer = null;
    }
    if (demoTimer != null) {
      clearTimeout(demoTimer);
      demoTimer = null;
    }
    demoPlaying.value = false;
  }

  function playSanSound(san: string) {
    if (!reviewStore.settings.sound) return;
    if (san.includes('#')) playSound('end', true);
    else if (san.includes('O-O')) playSound('castle', true);
    else if (san.includes('x')) playSound('capture', true);
    else if (san.includes('+')) playSound('check', true);
    else playSound('move', true);
  }

  // =========================================================================
  // OPENING LOGIC
  // =========================================================================
  const opExpectedMove = computed(() => {
    const br = currentBranch.value;
    if (!br || opCompleted.value || opStepIdx.value >= br.steps.length) return null;
    const step = br.steps[opStepIdx.value];
    try {
      const c = new Chess(opFen.value);
      const m = c.move(step.san);
      return m ? { step, move: m } : null;
    } catch {
      return null;
    }
  });

  const opIsPlayerTurn = computed(() => {
    const op = currentOpening.value;
    if (!op || opCompleted.value || opWaitingOpponent.value) return false;
    return opFen.value.split(' ')[1] === op.color;
  });

  /** Most recently played step (for coach commentary in Drill/Sparring or after opponent replies) */
  const opLastPlayedStep = computed(() => {
    const br = currentBranch.value;
    if (!br || opStepIdx.value <= 0) return null;
    return br.steps[opStepIdx.value - 1] || null;
  });

  /** First step index where this branch diverges from at least one sibling branch */
  function divergenceStepIndex(op: OpeningCourse, br: OpeningBranch): number {
    for (let i = 0; i < br.steps.length; i++) {
      const san = br.steps[i].san;
      const differs = op.branches.some((other) => other.id !== br.id && other.steps[i] && other.steps[i].san !== san);
      if (differs) return i;
    }
    return 0;
  }

  function startBranch(branchId: string, mode: OpeningMode = openingMode.value) {
    const op = currentOpening.value;
    if (!op) return;
    const br = op.branches.find((b) => b.id === branchId) || op.branches[0];
    if (!br) return;

    clearTimers();
    opSessionGen++;
    currentBranchId.value = br.id;
    openingMode.value = mode;
    opFen.value = START_FEN;
    opLastSquares.value = [];
    opStepIdx.value = 0;
    opMistakesOnStep.value = 0;
    opBranchMistakes.value = 0;
    opHintLevel.value = 0;
    opHintsUsed.value = 0;
    opCompleted.value = false;
    opWaitingOpponent.value = false;
    opBranchAlert.value = '';
    opFeedback.value = null;

    // If user plays Black, auto-play White's first move cleanly
    scheduleOpponentIfNeeded(opSessionGen);
  }

  function scheduleOpponentIfNeeded(gen: number) {
    const op = currentOpening.value;
    const br = currentBranch.value;
    if (!op || !br || gen !== opSessionGen) return;
    if (opStepIdx.value >= br.steps.length) {
      finishOpeningBranch();
      return;
    }
    const turn = opFen.value.split(' ')[1] as Color;
    if (turn === op.color) {
      opWaitingOpponent.value = false;
      return;
    }
    opWaitingOpponent.value = true;
    opTimer = window.setTimeout(() => {
      if (gen !== opSessionGen) return;
      const c = new Chess(opFen.value);
      const st = br.steps[opStepIdx.value];
      const m = c.move(st.san);
      if (!m) {
        opWaitingOpponent.value = false;
        return;
      }
      const divIdx = divergenceStepIndex(op, br);
      const playedIdx = opStepIdx.value;
      opFen.value = c.fen();
      opLastSquares.value = [m.from, m.to];
      opStepIdx.value++;
      opWaitingOpponent.value = false;
      playSanSound(m.san);

      if (openingMode.value === 'sparring' && playedIdx === divIdx) {
        const lang = reviewStore.lang;
        opBranchAlert.value = `${br.triggerMove} — ${br.name[lang]}`;
      }

      if (opStepIdx.value >= br.steps.length) {
        finishOpeningBranch();
      } else {
        // Handle consecutive opponent moves if any
        scheduleOpponentIfNeeded(gen);
      }
    }, 430);
  }

  function finishOpeningBranch() {
    const op = currentOpening.value;
    const br = currentBranch.value;
    if (!op || !br || opCompleted.value) return;
    opCompleted.value = true;
    opWaitingOpponent.value = false;

    const key = branchKey(op.id, br.id);
    const prev = getBranchProgress(op.id, br.id);
    const next: BranchProgress = { ...prev, lastPlayedAt: Date.now() };

    if (openingMode.value === 'learn') {
      next.learned = true;
      if (next.stars < 1) next.stars = 1;
    } else {
      next.learned = true;
      const earned: 1 | 2 | 3 =
        opBranchMistakes.value === 0 && opHintsUsed.value === 0
          ? 3
          : opBranchMistakes.value <= 2
            ? 2
            : 1;
      if (earned > next.stars) next.stars = earned;
      if (earned === 3) next.cleanRuns++;
      next.mistakes += opBranchMistakes.value;
    }
    progress.branches[key] = next;
    saveProgress(progress);

    if (openingMode.value === 'sparring' && sparringPos.value >= sparringQueue.value.length - 1) {
      sparringFinished.value = true;
    }
    if (reviewStore.settings.sound) playSound('end', true);
  }

  function openOpening(openingId: string, mode: OpeningMode = 'learn') {
    const op = OPENINGS_COURSE.find((o) => o.id === openingId);
    if (!op) return;
    clearTimers();
    appMode.value = 'lessons';
    activeView.value = 'opening';
    currentOpeningId.value = op.id;
    sparringFinished.value = false;
    if (mode === 'sparring') {
      startSparring();
    } else {
      startBranch(op.branches[0].id, mode);
    }
  }

  function setOpeningMode(mode: OpeningMode) {
    if (!currentOpening.value) return;
    if (mode === 'sparring') {
      startSparring();
    } else {
      sparringFinished.value = false;
      startBranch(currentBranch.value?.id || currentOpening.value.branches[0].id, mode);
    }
  }

  function startSparring() {
    const op = currentOpening.value;
    if (!op) return;
    // Order branches prioritizing weakest/least mastered first, randomized within tiers
    const scored = op.branches.map((br) => {
      const bp = getBranchProgress(op.id, br.id);
      const priority = (3 - bp.stars) * 10 + bp.mistakes * 2 + Math.random() * 5;
      return { id: br.id, priority };
    });
    scored.sort((a, b) => b.priority - a.priority);
    sparringQueue.value = scored.map((x) => x.id);
    sparringPos.value = 0;
    sparringTotal.value = scored.length;
    sparringFinished.value = false;
    startBranch(sparringQueue.value[0], 'sparring');
  }

  function nextSparringBranch() {
    if (sparringPos.value + 1 < sparringQueue.value.length) {
      sparringPos.value++;
      startBranch(sparringQueue.value[sparringPos.value], 'sparring');
    } else {
      startSparring();
    }
  }

  function requestOpeningHint() {
    if (!opIsPlayerTurn.value || !opExpectedMove.value) return;
    if (opHintLevel.value < 2) {
      opHintLevel.value = (opHintLevel.value + 1) as 1 | 2;
      opHintsUsed.value++;
    }
  }

  function handleOpeningMove(mv: { from: string; to: string; promotion?: PieceType }) {
    const exp = opExpectedMove.value;
    const op = currentOpening.value;
    const br = currentBranch.value;
    if (!exp || !op || !br || !opIsPlayerTurn.value) return;

    const isRight =
      mv.from === exp.move.from &&
      mv.to === exp.move.to &&
      (!exp.move.promotion || (mv.promotion || 'q') === exp.move.promotion);

    if (isRight) {
      const c = new Chess(opFen.value);
      const played = c.move({ from: mv.from, to: mv.to, promotion: mv.promotion || exp.move.promotion });
      if (!played) return;
      opFen.value = c.fen();
      opLastSquares.value = [played.from, played.to];
      opStepIdx.value++;
      opMistakesOnStep.value = 0;
      opHintLevel.value = 0;
      opStreak.value++;
      if (opStreak.value > progress.bestStreak) {
        progress.bestStreak = opStreak.value;
        saveProgress(progress);
      }
      playSanSound(played.san);

      const lang = reviewStore.lang;
      opFeedback.value = { kind: 'ok', text: exp.step.explain[lang], sq: played.to };
      if (flashTimer != null) clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => {
        if (opFeedback.value?.kind === 'ok') opFeedback.value = { ...opFeedback.value, sq: undefined };
      }, 450);

      if (opStepIdx.value >= br.steps.length) {
        finishOpeningBranch();
      } else {
        scheduleOpponentIfNeeded(opSessionGen);
      }
      return;
    }

    // Wrong move -> progressive coaching without mutating the board!
    opMistakesOnStep.value++;
    opBranchMistakes.value++;
    opStreak.value = 0;
    const lang = reviewStore.lang;
    const clue =
      opMistakesOnStep.value === 1
        ? exp.step.hint?.[lang] || exp.step.explain[lang]
        : exp.step.explain[lang];
    opHintLevel.value = opMistakesOnStep.value === 1 ? 1 : 2;
    opFeedback.value = { kind: 'err', text: clue, sq: mv.to };
    if (flashTimer != null) clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => {
      if (opFeedback.value?.kind === 'err') opFeedback.value = { ...opFeedback.value, sq: undefined };
    }, 650);
  }

  function openCurrentInAnalysis() {
    const fen = activeView.value === 'opening' ? opFen.value : endgameBoardFen.value;
    const flip = activeView.value === 'opening' ? currentOpening.value?.color === 'b' : false;
    clearTimers();
    appMode.value = 'review';
    reviewStore.loadEmptyBoard(fen, flip);
  }

  // =========================================================================
  // ENDGAME LOGIC (DEMO + LIVE STOCKFISH PRACTICE)
  // =========================================================================
  const demoSnapshots = computed(() => {
    const eg = currentEndgame.value;
    if (!eg) return [];
    const c = new Chess(eg.demoStartFen);
    const list: { fen: string; lastSquares: string[]; san?: string }[] = [{ fen: c.fen(), lastSquares: [] }];
    for (const st of eg.demoSteps) {
      const m = c.move(st.san);
      if (!m) break;
      list.push({ fen: c.fen(), lastSquares: [m.from, m.to], san: m.san });
    }
    return list;
  });

  const endgameBoardFen = computed(() => {
    if (endgameMode.value === 'demo') {
      return demoSnapshots.value[demoIdx.value]?.fen || currentEndgame.value?.demoStartFen || START_FEN;
    }
    return pracHistory.value[pracHistory.value.length - 1]?.fen || currentPracticePos.value?.fen || START_FEN;
  });

  function openEndgame(id: string, mode: EndgameMode = 'demo') {
    const eg = ENDGAMES_COURSE.find((e) => e.id === id);
    if (!eg) return;
    clearTimers();
    appMode.value = 'lessons';
    activeView.value = 'endgame';
    currentEndgameId.value = eg.id;
    endgameMode.value = mode;
    practiceIdx.value = 0;
    demoIdx.value = 0;
    if (mode === 'practice') {
      startEndgamePractice(0);
    }
  }

  function setEndgameMode(mode: EndgameMode) {
    clearTimers();
    endgameMode.value = mode;
    if (mode === 'demo') {
      demoIdx.value = 0;
    } else {
      startEndgamePractice(practiceIdx.value);
    }
  }

  function setDemoStep(idx: number) {
    const max = Math.max(0, demoSnapshots.value.length - 1);
    const clamped = Math.max(0, Math.min(max, idx));
    if (clamped === demoIdx.value) return;
    const snap = demoSnapshots.value[clamped];
    demoIdx.value = clamped;
    if (snap?.san) playSanSound(snap.san);
    if (clamped === max && currentEndgame.value) {
      const prev = getEndgameProgress(currentEndgame.value.id);
      if (!prev.demoSeen) {
        progress.endgames[currentEndgame.value.id] = { ...prev, demoSeen: true };
        saveProgress(progress);
      }
    }
  }

  function toggleDemoPlay() {
    if (demoPlaying.value) {
      if (demoTimer != null) clearTimeout(demoTimer);
      demoTimer = null;
      demoPlaying.value = false;
      return;
    }
    const max = Math.max(0, demoSnapshots.value.length - 1);
    if (demoIdx.value >= max) demoIdx.value = 0;
    demoPlaying.value = true;
    const tick = () => {
      if (!demoPlaying.value) return;
      if (demoIdx.value < max) {
        setDemoStep(demoIdx.value + 1);
        demoTimer = window.setTimeout(tick, 1050);
      } else {
        demoPlaying.value = false;
      }
    };
    demoTimer = window.setTimeout(tick, 420);
  }

  function startEndgamePractice(posIndex = practiceIdx.value) {
    const eg = currentEndgame.value;
    if (!eg) return;
    clearTimers();
    pracGen++;
    practiceIdx.value = Math.max(0, Math.min(eg.practice.length - 1, posIndex));
    const pos = eg.practice[practiceIdx.value];
    pracHistory.value = [{ fen: pos.fen, lastSquares: [] }];
    pracUserMoves.value = 0;
    pracHintsUsed.value = 0;
    pracHintArrow.value = null;
    pracHintText.value = '';
    pracThinking.value = false;
    pracMateIn.value = null;
    pracOutcome.value = 'playing';
    pracWonStars.value = 0;
    pracLastEvalBad.value = false;
    probeEndgameMate(pos.fen, pracGen);
  }

  async function probeEndgameMate(fen: string, gen: number) {
    const lines = await reviewStore.searchAdhoc(fen, 12, 420);
    if (gen !== pracGen || !lines || !lines.length) return;
    const top = lines[0];
    if (top.mate != null && top.mate > 0) {
      pracMateIn.value = top.mate;
      pracLastEvalBad.value = false;
    } else if (top.cp != null && top.cp < 180) {
      pracMateIn.value = null;
      pracLastEvalBad.value = true;
    } else {
      pracMateIn.value = null;
      pracLastEvalBad.value = false;
    }
  }

  function undoEndgameMove() {
    if (pracThinking.value) return;
    // Pop back to previous White-to-move position
    if (pracHistory.value.length <= 1) return;
    pracGen++;
    pracHintArrow.value = null;
    pracHintText.value = '';
    pracOutcome.value = 'playing';
    pracLastEvalBad.value = false;
    // If last move ended on Black's turn (e.g. stalemate/draw), pop 1; else pop 2 (bot + player)
    const curTurn = pracHistory.value[pracHistory.value.length - 1].fen.split(' ')[1];
    const drop = curTurn === 'b' ? 1 : Math.min(2, pracHistory.value.length - 1);
    pracHistory.value = pracHistory.value.slice(0, pracHistory.value.length - drop);
    pracUserMoves.value = Math.max(0, pracUserMoves.value - 1);
    const curFen = pracHistory.value[pracHistory.value.length - 1].fen;
    probeEndgameMate(curFen, pracGen);
  }

  async function requestEndgameHint() {
    const eg = currentEndgame.value;
    if (!eg || pracThinking.value || pracOutcome.value !== 'playing') return;
    const fen = endgameBoardFen.value;
    const gen = pracGen;
    pracThinking.value = true;
    pracHintsUsed.value++;

    let bestUci: string | null = null;
    let mateNum: number | null = null;
    const lines = await reviewStore.searchAdhoc(fen, 14, 750);
    if (gen !== pracGen) return;
    pracThinking.value = false;
    if (lines && lines.length && lines[0].pv.length) {
      bestUci = lines[0].pv[0];
      if (lines[0].mate != null && lines[0].mate > 0) mateNum = lines[0].mate;
    }
    if (bestUci && bestUci.length >= 4) {
      pracHintArrow.value = {
        from: bestUci.slice(0, 2),
        to: bestUci.slice(2, 4),
        color: 'var(--arrow-best)',
        opacity: 0.9,
      };
      let sanStr = `${bestUci.slice(0, 2)}→${bestUci.slice(2, 4)}`;
      try {
        const tmp = new Chess(fen);
        const mv = tmp.move(uciToMove(bestUci));
        if (mv) sanStr = mv.san;
      } catch {
        /* ignore */
      }
      const lang = reviewStore.lang;
      if (mateNum === 1) {
        pracHintText.value = lang === 'ru' ? `Мат в 1 ход: ${sanStr}!` : `Mate in 1: ${sanStr}!`;
      } else if (mateNum != null) {
        pracHintText.value =
          lang === 'ru'
            ? `Лучший ход: ${sanStr} (мат в ${mateNum}).`
            : `Best move: ${sanStr} (mate in ${mateNum}).`;
      } else {
        pracHintText.value =
          lang === 'ru'
            ? `Рекомендуемый ход: ${sanStr} — показан зелёной стрелкой на доске.`
            : `Suggested move: ${sanStr} — highlighted with the green arrow.`;
      }
    } else {
      pracHintText.value = eg.memoryRule[reviewStore.lang];
    }
  }

  async function handleEndgameMove(mv: { from: string; to: string; promotion?: PieceType }) {
    const eg = currentEndgame.value;
    const pos = currentPracticePos.value;
    if (!eg || !pos || endgameMode.value !== 'practice' || pracThinking.value || pracOutcome.value !== 'playing') {
      return;
    }
    const curFen = endgameBoardFen.value;
    const c = new Chess(curFen);
    let played;
    try {
      played = c.move({ from: mv.from, to: mv.to, promotion: mv.promotion || 'q' });
    } catch {
      return;
    }
    if (!played) return;

    pracHintArrow.value = null;
    pracHintText.value = '';
    pracUserMoves.value++;
    const nextFen = c.fen();
    pracHistory.value = [...pracHistory.value, { fen: nextFen, lastSquares: [played.from, played.to] }];
    playSanSound(played.san);

    // Check game end conditions immediately
    if (c.isCheckmate()) {
      pracOutcome.value = 'won';
      pracMateIn.value = 0;
      const earned: 1 | 2 | 3 =
        pracUserMoves.value <= pos.parMoves && pracHintsUsed.value === 0
          ? 3
          : pracHintsUsed.value <= 2
            ? 2
            : 1;
      pracWonStars.value = earned;
      const prev = getEndgameProgress(eg.id);
      const solvedIds = prev.solvedIds.includes(pos.id) ? prev.solvedIds : [...prev.solvedIds, pos.id];
      progress.endgames[eg.id] = {
        demoSeen: prev.demoSeen,
        stars: Math.max(prev.stars, earned) as 0 | 1 | 2 | 3,
        bestMoves: prev.bestMoves == null ? pracUserMoves.value : Math.min(prev.bestMoves, pracUserMoves.value),
        solvedIds,
      };
      saveProgress(progress);
      return;
    }

    if (c.isStalemate()) {
      pracOutcome.value = 'stalemate';
      return;
    }
    if (c.isDraw() || c.isInsufficientMaterial() || c.isThreefoldRepetition()) {
      pracOutcome.value = 'draw';
      return;
    }

    // Engine defends!
    const gen = ++pracGen;
    pracThinking.value = true;
    const startTs = performance.now();

    let replyUci: string | null = null;
    let mateForWhite: number | null = null;
    let badEval = false;

    const lines = await reviewStore.searchAdhoc(nextFen, 11, 500);
    if (gen !== pracGen) return;

    if (lines && lines.length && lines[0].pv.length) {
      replyUci = lines[0].pv[0];
      // Score is from side-to-move (Black) perspective! Negative mate => White mates Black!
      if (lines[0].mate != null && lines[0].mate < 0) {
        mateForWhite = Math.abs(lines[0].mate);
      } else if (lines[0].cp != null && lines[0].cp > -180) {
        badEval = true;
      }
    }

    // Brief natural pacing so player sees their own move finish gliding cleanly
    const elapsed = performance.now() - startTs;
    if (elapsed < 260) {
      await new Promise((r) => setTimeout(r, 260 - elapsed));
    }
    if (gen !== pracGen) return;

    const c2 = new Chess(nextFen);
    let botMove = null;
    if (replyUci) {
      try {
        botMove = c2.move(uciToMove(replyUci));
      } catch {
        botMove = null;
      }
    }
    if (!botMove) {
      const fb = heuristicEndgameReply(nextFen, eg.id);
      if (fb) botMove = c2.move(fb);
    }

    pracThinking.value = false;
    if (!botMove) return;

    const afterBotFen = c2.fen();
    pracHistory.value = [...pracHistory.value, { fen: afterBotFen, lastSquares: [botMove.from, botMove.to] }];
    playSanSound(botMove.san);
    pracMateIn.value = mateForWhite;
    pracLastEvalBad.value = badEval;

    if (c2.isInsufficientMaterial() || c2.isDraw() || c2.isThreefoldRepetition()) {
      pracOutcome.value = 'draw';
    }
  }

  // =========================================================================
  // UNIFIED BOARD CONFIG FOR ChessBoard.vue
  // =========================================================================
  const boardConfig = computed<ExternalBoardConfig>(() => {
    if (activeView.value === 'opening' && currentOpening.value) {
      const op = currentOpening.value;
      const arrows: ExternalBoardArrow[] = [];
      const highlights: ExternalBoardHighlight[] = [];
      const exp = opExpectedMove.value;

      if (exp && opIsPlayerTurn.value) {
        if (openingMode.value === 'learn') {
          // Show primary green move arrow + concept arrows + target squares
          arrows.push({ from: exp.move.from, to: exp.move.to, color: 'var(--arrow-best)', opacity: 0.88 });
          for (const ca of exp.step.arrows || []) {
            arrows.push({
              from: ca.from,
              to: ca.to,
              color: ca.kind === 'warn' ? 'var(--arrow-punish)' : 'var(--arrow-idea)',
              opacity: 0.72,
            });
          }
          for (const sq of exp.step.targets || []) highlights.push({ sq, kind: 'target' });
        } else {
          // Drill / Sparring progressive hints
          if (opHintLevel.value === 1) {
            highlights.push({ sq: exp.move.from, kind: 'hint' });
          } else if (opHintLevel.value >= 2) {
            arrows.push({ from: exp.move.from, to: exp.move.to, color: 'var(--arrow-best)', opacity: 0.9 });
          }
        }
      }

      // Show opponent's threat/idea arrows after they just moved in Learn mode
      const prevSt = opLastPlayedStep.value;
      if (openingMode.value === 'learn' && prevSt && !opIsPlayerTurn.value && !opCompleted.value) {
        for (const ca of prevSt.arrows || []) {
          arrows.push({
            from: ca.from,
            to: ca.to,
            color: ca.kind === 'warn' ? 'var(--arrow-punish)' : 'var(--arrow-idea)',
            opacity: 0.78,
          });
        }
      }

      if (opFeedback.value?.sq) {
        highlights.push({
          sq: opFeedback.value.sq,
          kind: opFeedback.value.kind === 'ok' ? 'ok' : 'err',
        });
      }

      return {
        fen: opFen.value,
        flip: op.color === 'b',
        lastSquares: opLastSquares.value,
        arrows,
        highlights,
        interactive: opIsPlayerTurn.value,
        allowedColor: op.color,
      };
    }

    // Endgame view
    const eg = currentEndgame.value;
    const arrows: ExternalBoardArrow[] = [];
    const highlights: ExternalBoardHighlight[] = [];
    if (eg && endgameMode.value === 'demo') {
      const snap = demoSnapshots.value[demoIdx.value];
      const st = demoIdx.value > 0 ? eg.demoSteps[demoIdx.value - 1] : null;
      if (st?.arrows) {
        for (const ca of st.arrows) {
          arrows.push({
            from: ca.from,
            to: ca.to,
            color: ca.kind === 'warn' ? 'var(--arrow-punish)' : 'var(--arrow-idea)',
            opacity: 0.8,
          });
        }
      }
      if (st?.targets) {
        for (const sq of st.targets) highlights.push({ sq, kind: 'target' });
      }
      return {
        fen: snap?.fen || eg.demoStartFen,
        flip: eg.color === 'b',
        lastSquares: snap?.lastSquares || [],
        arrows,
        highlights,
        interactive: false,
      };
    }

    // Endgame Practice mode
    const pos = currentPracticePos.value;
    const snap = pracHistory.value[pracHistory.value.length - 1];
    if (pos?.targets) {
      for (const sq of pos.targets) highlights.push({ sq, kind: 'target' });
    }
    if (pracHintArrow.value) arrows.push(pracHintArrow.value);

    return {
      fen: snap?.fen || pos?.fen || START_FEN,
      flip: eg?.color === 'b',
      lastSquares: snap?.lastSquares || [],
      arrows,
      highlights,
      interactive: !pracThinking.value && pracOutcome.value === 'playing',
      allowedColor: eg?.color || 'w',
    };
  });

  function onBoardMove(mv: { from: string; to: string; promotion?: PieceType }) {
    if (activeView.value === 'opening') handleOpeningMove(mv);
    else if (activeView.value === 'endgame') handleEndgameMove(mv);
  }

  function openCatalog(tab?: CatalogTab) {
    clearTimers();
    pracGen++;
    opSessionGen++;
    appMode.value = 'lessons';
    activeView.value = 'catalog';
    if (tab) catalogTab.value = tab;
  }

  function exitLessons() {
    clearTimers();
    pracGen++;
    opSessionGen++;
    appMode.value = 'review';
  }

  return {
    appMode,
    catalogTab,
    colorFilter,
    activeView,
    progress,
    // Openings
    currentOpeningId,
    currentBranchId,
    currentOpening,
    currentBranch,
    openingMode,
    opFen,
    opStepIdx,
    opMistakesOnStep,
    opBranchMistakes,
    opHintLevel,
    opCompleted,
    opWaitingOpponent,
    opStreak,
    opBranchAlert,
    opFeedback,
    opExpectedMove,
    opIsPlayerTurn,
    opLastPlayedStep,
    sparringQueue,
    sparringPos,
    sparringTotal,
    sparringFinished,
    // Endgames
    currentEndgameId,
    currentEndgame,
    endgameMode,
    practiceIdx,
    currentPracticePos,
    demoIdx,
    demoPlaying,
    demoSnapshots,
    pracHistory,
    pracUserMoves,
    pracThinking,
    pracMateIn,
    pracOutcome,
    pracWonStars,
    pracLastEvalBad,
    pracHintText,
    // Computed
    totalProgress,
    boardConfig,
    // Methods
    getBranchProgress,
    openingMastery,
    getEndgameProgress,
    openCatalog,
    exitLessons,
    openOpening,
    startBranch,
    setOpeningMode,
    startSparring,
    nextSparringBranch,
    requestOpeningHint,
    openEndgame,
    setEndgameMode,
    setDemoStep,
    toggleDemoPlay,
    startEndgamePractice,
    undoEndgameMove,
    requestEndgameHint,
    onBoardMove,
    openCurrentInAnalysis,
  };
});
