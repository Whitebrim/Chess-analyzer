<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { Chess } from 'chess.js';
import { X, Hand, Eraser, Image as ImageIcon } from 'lucide-vue-next';
import type { Color } from '../core/types';
import { looksLikeFen } from '../core/pgn';
import { START_FEN } from '../core/utils';
import { pieceImageUrl, pieceKeyFromFenChar } from '../assets/pieces';
import * as Vision from '../services/vision';
import { useReviewStore } from '../stores/review';

const store = useReviewStore();
const FILES = 'abcdefgh';
const ED_PIECES = ['K', 'Q', 'R', 'B', 'N', 'P'];

const cells = ref<string[]>(new Array(64).fill(''));
const turn = ref<Color>('w');
const castle = ref('KQkq');
const ep = ref('-');
const flip = ref(false);
const tool = ref<string | null>(null); // null = hand/move, 'x' = eraser, or FEN piece char
const picked = ref(-1);
const unsure = ref<Set<number>>(new Set());
const fenInput = ref('');
const fenFocused = ref(false);
const fenManualErr = ref('');
const note = ref('');

const boardEl = ref<HTMLElement | null>(null);
const shotCanvasEl = ref<HTMLCanvasElement | null>(null);
const shotWrapEl = ref<HTMLElement | null>(null);

interface ShotState {
  canvas: HTMLCanvasElement | null;
  quad: Vision.BoardQuad | null;
  view: { x: number; y: number; w: number; h: number } | null;
  found: boolean;
  probs: Float32Array[] | null;
  flipped: boolean;
  userFlip: boolean;
  flipSure: boolean;
  busy: boolean;
  status: string;
}

const shot = shallowRef<ShotState | null>(null);
let shotGen = 0;

let boardDrag: {
  id: number;
  paint?: string;
  last?: number;
  from?: number;
  x0?: number;
  y0?: number;
  moved?: boolean;
  wasPicked?: boolean;
} | null = null;

let frameDrag: {
  id: number;
  x0: number;
  y0: number;
  q0: Vision.BoardQuad;
  cornerIdx: number; // -1 = move entire quad, 0..3 = drag individual corner
  kx: number;
  ky: number;
} | null = null;

const edIdx = (sq: string) => (8 - +sq[1]) * 8 + (sq.charCodeAt(0) - 97);

function loadFen(fen: string) {
  const [pos, t = 'w', cs = '-', e = '-'] = fen.trim().split(/\s+/);
  const arr: string[] = [];
  for (const ch of pos.split('/').join('')) {
    if (/\d/.test(ch)) {
      for (let k = 0; k < +ch; k++) arr.push('');
    } else {
      arr.push(ch);
    }
  }
  if (arr.length !== 64) throw new Error('Invalid FEN');
  cells.value = arr;
  turn.value = t === 'b' ? 'b' : 'w';
  castle.value = cs === '-' ? '' : cs;
  ep.value = e;
  unsure.value = new Set();
  picked.value = -1;
  fenManualErr.value = '';
}

const castleOk = computed(() => {
  const c = cells.value;
  const at = (sq: string) => c[edIdx(sq)];
  return {
    K: at('e1') === 'K' && at('h1') === 'R',
    Q: at('e1') === 'K' && at('a1') === 'R',
    k: at('e8') === 'k' && at('h8') === 'r',
    q: at('e8') === 'k' && at('a8') === 'r',
  };
});

const currentFen = computed(() => {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const ch = cells.value[r * 8 + f];
      if (!ch) {
        empty++;
        continue;
      }
      if (empty) {
        row += empty;
        empty = 0;
      }
      row += ch;
    }
    rows.push(row + (empty || ''));
  }
  const ok = castleOk.value;
  const cs = (['K', 'Q', 'k', 'q'] as const).filter((k) => castle.value.includes(k) && ok[k]).join('') || '-';
  let epStr = '-';
  if (/^[a-h][36]$/.test(ep.value)) {
    const f = ep.value[0];
    const w = turn.value === 'w';
    const pawn = cells.value[edIdx(f + (w ? '5' : '4'))];
    const over = cells.value[edIdx(ep.value)];
    const from = cells.value[edIdx(f + (w ? '7' : '2'))];
    if (ep.value[1] === (w ? '6' : '3') && pawn === (w ? 'p' : 'P') && !over && !from) epStr = ep.value;
  }
  return `${rows.join('/')} ${turn.value} ${cs} ${epStr} 0 1`;
});

watch(currentFen, (v) => {
  if (!fenFocused.value) fenInput.value = v;
});

const problem = computed(() => {
  if (fenManualErr.value) return fenManualErr.value;
  const c = cells.value;
  const tr = store.t.editor;
  const n = (ch: string) => c.filter((x) => x === ch).length;
  if (!n('K')) return tr.needWhiteKing;
  if (!n('k')) return tr.needBlackKing;
  if (n('K') > 1) return tr.twoWhiteKings;
  if (n('k') > 1) return tr.twoBlackKings;
  if (c.some((x, i) => (x === 'P' || x === 'p') && (i < 8 || i >= 56))) return tr.pawnBackRank;
  if (n('P') > 8) return tr.tooManyWhitePawns;
  if (n('p') > 8) return tr.tooManyBlackPawns;
  if (c.filter((x) => x && x === x.toUpperCase()).length > 16) return tr.tooManyWhitePieces;
  if (c.filter((x) => x && x === x.toLowerCase()).length > 16) return tr.tooManyBlackPieces;
  try {
    const fen = currentFen.value;
    const f = fen.split(' ');
    const otherSide = new Chess([f[0], turn.value === 'w' ? 'b' : 'w', f[2], '-', '0', '1'].join(' '));
    if (otherSide.inCheck()) {
      return turn.value === 'w' ? tr.blackInCheckWhiteTurn : tr.whiteInCheckBlackTurn;
    }
    new Chess(fen);
  } catch {
    return tr.invalidPosition;
  }
  return '';
});

function close() {
  shotGen++;
  store.editorModalOpen = false;
  store.editorInitialShot = null;
  shot.value = null;
  picked.value = -1;
}

watch(
  () => store.editorModalOpen,
  (open) => {
    if (!open) return;
    try {
      loadFen(store.cur?.fen || START_FEN);
    } catch {
      loadFen(START_FEN);
    }
    flip.value = !!store.flip;
    tool.value = null;
    note.value = '';
    shot.value = null;
    fenInput.value = currentFen.value;
    if (store.editorInitialShot) {
      const f = store.editorInitialShot;
      store.editorInitialShot = null;
      handleScreenshot(f);
    }
  },
);

watch(
  () => store.editorInitialShot,
  (f) => {
    if (f && store.editorModalOpen) {
      store.editorInitialShot = null;
      handleScreenshot(f);
    }
  },
);

function setCell(i: number, ch: string) {
  if (cells.value[i] === ch) return;
  const next = cells.value.slice();
  next[i] = ch;
  cells.value = next;
  if (unsure.value.has(i)) {
    const u = new Set(unsure.value);
    u.delete(i);
    unsure.value = u;
  }
  note.value = '';
}

function toggleCastle(k: 'K' | 'Q' | 'k' | 'q') {
  castle.value = castle.value.includes(k) ? castle.value.replace(k, '') : castle.value + k;
}

function selectTool(v: string | null) {
  tool.value = tool.value === v ? null : v;
  picked.value = -1;
}

function onFenCommit() {
  fenFocused.value = false;
  const v = fenInput.value.trim();
  if (!looksLikeFen(v)) {
    fenManualErr.value = store.t.editor.badFen;
    return;
  }
  try {
    loadFen(v);
    note.value = '';
  } catch {
    fenManualErr.value = store.t.editor.badFen;
  }
}

function cellIndexFromPoint(cx: number, cy: number): number {
  const el = boardEl.value;
  if (!el) return -1;
  const r = el.getBoundingClientRect();
  const x = Math.floor(((cx - r.left) / r.width) * 8);
  const y = Math.floor(((cy - r.top) / r.height) * 8);
  if (x < 0 || x > 7 || y < 0 || y > 7) return -1;
  const v = y * 8 + x;
  return flip.value ? 63 - v : v;
}

function onBoardDown(e: PointerEvent) {
  if (e.button !== 0) return;
  const i = cellIndexFromPoint(e.clientX, e.clientY);
  if (i < 0) return;
  e.preventDefault();
  try {
    boardEl.value?.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }

  if (tool.value) {
    const put = tool.value === 'x' ? '' : cells.value[i] === tool.value ? '' : tool.value;
    boardDrag = { id: e.pointerId, paint: put, last: i };
    setCell(i, put);
    return;
  }

  if (picked.value >= 0 && picked.value !== i) {
    const ch = cells.value[picked.value];
    setCell(i, ch);
    setCell(picked.value, '');
    picked.value = -1;
    return;
  }
  if (!cells.value[i]) {
    picked.value = -1;
    return;
  }
  boardDrag = {
    id: e.pointerId,
    from: i,
    x0: e.clientX,
    y0: e.clientY,
    moved: false,
    wasPicked: picked.value === i,
  };
  picked.value = i;
}

function onBoardMove(e: PointerEvent) {
  if (!boardDrag || e.pointerId !== boardDrag.id) return;
  if (boardDrag.paint !== undefined) {
    const i = cellIndexFromPoint(e.clientX, e.clientY);
    if (i >= 0 && i !== boardDrag.last) {
      boardDrag.last = i;
      setCell(i, boardDrag.paint);
    }
    return;
  }
  if (!boardDrag.moved && Math.hypot(e.clientX - (boardDrag.x0 || 0), e.clientY - (boardDrag.y0 || 0)) >= 6) {
    boardDrag.moved = true;
  }
}

function onBoardUp(e: PointerEvent, cancel = false) {
  if (!boardDrag || e.pointerId !== boardDrag.id) return;
  const d = boardDrag;
  boardDrag = null;
  if (d.paint !== undefined) return;
  if (d.moved && d.from !== undefined) {
    const to = cancel ? d.from : cellIndexFromPoint(e.clientX, e.clientY);
    if (to !== d.from) {
      const ch = cells.value[d.from];
      setCell(d.from, '');
      if (to >= 0) setCell(to, ch);
    }
    picked.value = -1;
  } else if (d.wasPicked) {
    picked.value = -1;
  }
}

function analyzePosition() {
  if (problem.value) return;
  const fen = currentFen.value;
  const fl = flip.value;
  close();
  store.loadEmptyBoard(fen, fl);
}

// Screenshot recognition workflow (supports screenshots & tilted/curved monitor photos)
async function handleScreenshot(blob: Blob) {
  const gen = ++shotGen;
  const s: ShotState = {
    canvas: null,
    quad: null,
    view: null,
    found: false,
    probs: null,
    flipped: false,
    userFlip: false,
    flipSure: true,
    busy: true,
    status: store.t.editor.shotOpening,
  };
  shot.value = s;
  try {
    s.canvas = await Vision.toCanvas(blob);
  } catch {
    if (gen === shotGen) {
      shot.value = null;
      note.value = store.t.editor.shotOpenFail;
    }
    return;
  }
  if (gen !== shotGen || !s.canvas) return;

  const W = s.canvas.width;
  const H = s.canvas.height;
  const detected = Vision.detectQuad(s.canvas);
  s.found = !!detected;
  if (detected) {
    s.quad = detected;
    const xs = detected.corners.map((p) => p.x);
    const ys = detected.corners.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const pad = Math.max(maxX - minX, maxY - minY) * 0.16;
    const vx = Math.max(0, Math.floor(minX - pad));
    const vy = Math.max(0, Math.floor(minY - pad));
    s.view = {
      x: vx,
      y: vy,
      w: Math.min(W, Math.ceil(maxX + pad)) - vx,
      h: Math.min(H, Math.ceil(maxY + pad)) - vy,
    };
  } else {
    const side = Math.min(W, H) * 0.78;
    const x0 = (W - side) / 2;
    const y0 = (H - side) / 2;
    s.quad = Vision.rectToQuad({ x: x0, y: y0, s: side / 8 });
    s.view = { x: 0, y: 0, w: W, h: H };
  }

  shot.value = { ...s };
  await nextTick();
  if (gen !== shotGen) return;
  drawShotPreview();
  await recognizeShot(gen);
}

function drawShotPreview() {
  const s = shot.value;
  const cv = shotCanvasEl.value;
  if (!s || !s.canvas || !s.view || !cv) return;
  const v = s.view;
  const k = Math.min(1, 1200 / Math.max(v.w, v.h));
  cv.width = Math.round(v.w * k);
  cv.height = Math.round(v.h * k);
  cv.getContext('2d')!.drawImage(s.canvas, v.x, v.y, v.w, v.h, 0, 0, cv.width, cv.height);
}

async function recognizeShot(gen = shotGen) {
  const s = shot.value;
  if (!s || !s.canvas || !s.quad) return;
  shot.value = { ...s, busy: true, status: store.t.editor.shotRecognizing };
  try {
    await Vision.loadNet();
  } catch {
    if (gen === shotGen && shot.value) {
      shot.value = { ...shot.value, busy: false, status: store.t.editor.shotModelFail };
    }
    return;
  }
  await new Promise((r) => setTimeout(r, 0));
  if (gen !== shotGen) return;
  const curShot = shot.value;
  if (!curShot || !curShot.canvas || !curShot.quad) return;
  const probs = Vision.classifyQuad(curShot.canvas, curShot.quad);
  let flipped = curShot.flipped;
  let flipSure = curShot.flipSure;
  if (!curShot.userFlip) {
    const g = Vision.guessFlip(probs);
    flipped = g.flipped;
    flipSure = g.sure;
  }
  shot.value = { ...curShot, probs, flipped, flipSure, busy: false };
  applyShot();
}

function applyShot() {
  const s = shot.value;
  if (!s || !s.probs) return;
  const { cells: decCells, unsure: u } = Vision.decode(s.probs, s.flipped);
  cells.value = decCells;
  unsure.value = new Set(u);
  flip.value = s.flipped;
  turn.value = s.flipped ? 'b' : 'w';
  castle.value = 'KQkq';
  ep.value = '-';
  picked.value = -1;
  const n = decCells.filter(Boolean).length;
  const tr = store.t.editor;
  s.status =
    (s.found ? '' : tr.shotNotFound) +
    tr.shotRecognized(n) +
    (u.length ? tr.shotUnsure(u.length) : '') +
    (s.userFlip || s.flipSure ? tr.shotCheckTurn : tr.shotCheckFlip);
  shot.value = { ...s };
}

function toggleShotFlip() {
  if (!shot.value) return;
  shot.value = { ...shot.value, flipped: !shot.value.flipped, userFlip: true };
  applyShot();
}

function onShotFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (f) handleScreenshot(f);
}

const quadOverlay = computed(() => {
  const s = shot.value;
  if (!s || !s.view || !s.quad) return null;
  const v = s.view;
  const q = s.quad;
  const H = Vision.solveHomography(q.corners);
  const toPct = (pt: Vision.Pt) => ({
    x: ((pt.x - v.x) / v.w) * 100,
    y: ((pt.y - v.y) / v.h) * 100,
  });

  const N = 12;
  const sampleEdge = (fn: (t: number) => [number, number]) => {
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= N; i++) {
      const [u, vv] = fn(i / N);
      pts.push(toPct(Vision.boardUvToImage(q, u, vv, H)));
    }
    return pts;
  };

  // Perimeter path (clockwise: top -> right -> bottom -> left)
  const topPts = sampleEdge((t) => [t, 0]);
  const rightPts = sampleEdge((t) => [1, t]).slice(1);
  const botPts = sampleEdge((t) => [1 - t, 1]).slice(1);
  const leftPts = sampleEdge((t) => [0, 1 - t]).slice(1, -1);
  const peri = [...topPts, ...rightPts, ...botPts, ...leftPts];
  const boardPath =
    peri.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ') + ' Z';
  const scrimPath = `M0,0 H100 V100 H0 Z ${boardPath}`;

  // 7 internal vertical + 7 internal horizontal grid lines
  const gridLines: string[] = [];
  for (let k = 1; k <= 7; k++) {
    const u = k / 8;
    const vPts = sampleEdge((t) => [u, t]);
    gridLines.push(vPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '));
    const hPts = sampleEdge((t) => [t, u]);
    gridLines.push(hPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '));
  }

  const handles = q.corners.map((c) => toPct(c));
  return { boardPath, scrimPath, gridLines, handles };
});

function onFrameDown(e: PointerEvent, cornerIdx: number) {
  const s = shot.value;
  const cv = shotCanvasEl.value;
  if (!s || !s.quad || !s.view || !cv || s.busy) return;
  e.preventDefault();
  e.stopPropagation();
  try {
    shotWrapEl.value?.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  const rect = cv.getBoundingClientRect();
  frameDrag = {
    id: e.pointerId,
    x0: e.clientX,
    y0: e.clientY,
    q0: {
      ...s.quad,
      corners: s.quad.corners.map((p) => ({ ...p })) as [Vision.Pt, Vision.Pt, Vision.Pt, Vision.Pt],
    },
    cornerIdx,
    kx: s.view.w / Math.max(1, rect.width),
    ky: s.view.h / Math.max(1, rect.height),
  };
}

function onFrameMove(e: PointerEvent) {
  const s = shot.value;
  if (!frameDrag || e.pointerId !== frameDrag.id || !s || !s.view) return;
  const v = s.view;
  const dx = (e.clientX - frameDrag.x0) * frameDrag.kx;
  const dy = (e.clientY - frameDrag.y0) * frameDrag.ky;
  const clampX = (x: number) => Math.max(v.x, Math.min(v.x + v.w, x));
  const clampY = (y: number) => Math.max(v.y, Math.min(v.y + v.h, y));

  if (frameDrag.cornerIdx >= 0) {
    const corners = frameDrag.q0.corners.map((p, idx) =>
      idx === frameDrag!.cornerIdx ? { x: clampX(p.x + dx), y: clampY(p.y + dy) } : { ...p },
    ) as [Vision.Pt, Vision.Pt, Vision.Pt, Vision.Pt];
    shot.value = {
      ...s,
      quad: { corners, bowTop: 0, bowBot: 0, curveX: 0 },
    };
  } else {
    const corners = frameDrag.q0.corners.map((p) => ({
      x: clampX(p.x + dx),
      y: clampY(p.y + dy),
    })) as [Vision.Pt, Vision.Pt, Vision.Pt, Vision.Pt];
    shot.value = {
      ...s,
      quad: { ...frameDrag.q0, corners },
    };
  }
}

function onFrameUp(e: PointerEvent) {
  if (!frameDrag || e.pointerId !== frameDrag.id) return;
  const moved = Math.hypot(e.clientX - frameDrag.x0, e.clientY - frameDrag.y0) > 2;
  frameDrag = null;
  if (moved && shot.value && shot.value.canvas && shot.value.quad) {
    // Auto-straighten curved-monitor bow to fit the newly positioned 4 corners!
    const refined = Vision.refineCurvature(shot.value.canvas, shot.value.quad);
    shot.value = { ...shot.value, quad: refined, found: true };
    recognizeShot();
  }
}

const topPaletteColor = computed<Color>(() => (flip.value ? 'w' : 'b'));
const botPaletteColor = computed<Color>(() => (flip.value ? 'b' : 'w'));
</script>

<template>
  <div
    v-if="store.editorModalOpen"
    class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    style="background: var(--scrim)"
    @click.self="close"
  >
    <div
      class="w-full max-w-[540px] max-h-[92vh] overflow-y-auto thin-scroll bg-[var(--bg)] border border-[var(--line)] rounded-t-2xl sm:rounded-2xl shadow-2xl"
      role="dialog"
      aria-modal="true"
    >
      <div class="sticky top-0 z-10 bg-[var(--bg)] px-5 py-3.5 border-b border-[var(--line)] flex items-center justify-between">
        <h2 class="font-display font-bold text-[15.5px]">{{ store.t.editor.title }}</h2>
        <button
          type="button"
          class="w-9 h-9 rounded-lg grid place-items-center bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] transition"
          @click="close"
        >
          <X class="w-4 h-4" />
        </button>
      </div>

      <div class="p-5 flex flex-col gap-3.5">
        <!-- Screenshot preview & 4-corner perspective/curved frame -->
        <div v-if="shot" class="flex flex-col gap-2.5 pb-3 border-b border-[var(--line)]">
          <div
            v-if="shot.canvas"
            ref="shotWrapEl"
            class="relative inline-block self-center max-w-full leading-none overflow-hidden rounded-lg border border-[var(--line)] touch-none select-none"
            @pointermove="onFrameMove"
            @pointerup="onFrameUp"
            @pointercancel="onFrameUp"
          >
            <canvas ref="shotCanvasEl" class="block max-w-full max-h-[38vh]" />
            <svg
              v-if="quadOverlay"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              class="absolute inset-0 w-full h-full pointer-events-none"
            >
              <path :d="quadOverlay.scrimPath" fill="rgba(0,0,0,0.42)" fill-rule="evenodd" />
              <path
                v-for="(line, li) in quadOverlay.gridLines"
                :key="li"
                :d="line"
                fill="none"
                stroke="rgba(255,255,255,0.68)"
                stroke-width="0.32"
                vector-effect="non-scaling-stroke"
              />
              <path
                :d="quadOverlay.boardPath"
                fill="transparent"
                stroke="var(--accent)"
                stroke-width="2"
                vector-effect="non-scaling-stroke"
                class="pointer-events-auto cursor-move"
                @pointerdown="onFrameDown($event, -1)"
              />
            </svg>
            <button
              v-for="(pt, ci) in quadOverlay?.handles || []"
              :key="ci"
              type="button"
              :data-corner="ci"
              class="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[var(--accent)] border-2 border-white shadow-md cursor-grab active:cursor-grabbing touch-none"
              :style="{ left: `${pt.x}%`, top: `${pt.y}%` }"
              @pointerdown="onFrameDown($event, ci)"
            />
          </div>
          <p class="text-[12.5px] text-[var(--muted)]">{{ shot.status }}</p>
          <div v-if="shot.canvas" class="flex flex-wrap items-center gap-3">
            <label class="flex items-center gap-2 text-[13px] cursor-pointer">
              <input
                type="checkbox"
                class="w-4 h-4 accent-[var(--accent)]"
                :checked="shot.flipped"
                :disabled="shot.busy"
                @change="toggleShotFlip"
              />
              <span>{{ store.t.editor.shotBlackBottom }}</span>
            </label>
            <button
              type="button"
              class="px-2.5 py-1 rounded-lg text-[12px] font-semibold bg-[var(--surface)] border border-[var(--line)]"
              @click="shot = null; unsure = new Set(); note = ''"
            >
              {{ store.t.editor.shotDrop }}
            </button>
          </div>
        </div>

        <!-- Top piece palette -->
        <div class="grid grid-cols-6 gap-1.5">
          <button
            v-for="p in ED_PIECES"
            :key="topPaletteColor + p"
            type="button"
            class="aspect-square max-h-[46px] rounded-lg border bg-[var(--surface)] grid place-items-center transition"
            :class="
              tool === (topPaletteColor === 'w' ? p : p.toLowerCase())
                ? 'border-[var(--accent)] ring-2 ring-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--line)] hover:border-[var(--accent)]'
            "
            @click="selectTool(topPaletteColor === 'w' ? p : p.toLowerCase())"
          >
            <img :src="pieceImageUrl(topPaletteColor + p, store.settings.pieceStyle)" class="w-[78%] h-[78%]" />
          </button>
        </div>

        <!-- 8x8 Editor Board -->
        <div
          ref="boardEl"
          class="grid grid-cols-8 grid-rows-8 aspect-square w-full max-w-[420px] mx-auto rounded-[5px] overflow-hidden border border-[var(--line)] touch-none select-none"
          @pointerdown="onBoardDown"
          @pointermove="onBoardMove"
          @pointerup="onBoardUp($event, false)"
          @pointercancel="onBoardUp($event, true)"
        >
          <div
            v-for="v in 64"
            :key="v - 1"
            class="sq-cell"
            :class="{
              'is-dark': ((flip ? 63 - (v - 1) : v - 1) % 8 + Math.floor((flip ? 63 - (v - 1) : v - 1) / 8)) % 2 === 1,
              'is-unsure': unsure.has(flip ? 63 - (v - 1) : v - 1),
              'is-sel': picked === (flip ? 63 - (v - 1) : v - 1),
            }"
          >
            <span
              v-if="(v - 1) % 8 === 0"
              class="absolute top-[2px] left-[2px] font-mono-code font-bold text-[9px] leading-none pointer-events-none"
              :style="{
                color:
                  ((flip ? 63 - (v - 1) : v - 1) % 8 + Math.floor((flip ? 63 - (v - 1) : v - 1) / 8)) % 2 === 1
                    ? 'var(--coord-d)'
                    : 'var(--coord-l)',
              }"
            >
              {{ 8 - Math.floor((flip ? 63 - (v - 1) : v - 1) / 8) }}
            </span>
            <span
              v-if="v - 1 >= 56"
              class="absolute bottom-[1px] right-[2px] font-mono-code font-bold text-[9px] leading-none pointer-events-none"
              :style="{
                color:
                  ((flip ? 63 - (v - 1) : v - 1) % 8 + Math.floor((flip ? 63 - (v - 1) : v - 1) / 8)) % 2 === 1
                    ? 'var(--coord-d)'
                    : 'var(--coord-l)',
              }"
            >
              {{ FILES[(flip ? 63 - (v - 1) : v - 1) % 8] }}
            </span>
            <img
              v-if="cells[flip ? 63 - (v - 1) : v - 1]"
              :src="pieceImageUrl(pieceKeyFromFenChar(cells[flip ? 63 - (v - 1) : v - 1]), store.settings.pieceStyle)"
              class="w-full h-full pointer-events-none select-none relative z-[2]"
              draggable="false"
            />
          </div>
        </div>

        <!-- Bottom piece palette -->
        <div class="grid grid-cols-6 gap-1.5">
          <button
            v-for="p in ED_PIECES"
            :key="botPaletteColor + p"
            type="button"
            class="aspect-square max-h-[46px] rounded-lg border bg-[var(--surface)] grid place-items-center transition"
            :class="
              tool === (botPaletteColor === 'w' ? p : p.toLowerCase())
                ? 'border-[var(--accent)] ring-2 ring-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--line)] hover:border-[var(--accent)]'
            "
            @click="selectTool(botPaletteColor === 'w' ? p : p.toLowerCase())"
          >
            <img :src="pieceImageUrl(botPaletteColor + p, store.settings.pieceStyle)" class="w-[78%] h-[78%]" />
          </button>
        </div>

        <!-- Tools + Turn -->
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="px-2.5 py-1.5 rounded-lg border text-[13px] font-semibold inline-flex items-center gap-1.5"
            :class="
              tool === null
                ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--on-accent)]'
                : 'bg-[var(--surface)] border-[var(--line)]'
            "
            @click="selectTool(null)"
          >
            <Hand class="w-4 h-4" /> {{ store.t.editor.moveTool }}
          </button>
          <button
            type="button"
            class="px-2.5 py-1.5 rounded-lg border text-[13px] font-semibold inline-flex items-center gap-1.5"
            :class="
              tool === 'x'
                ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--on-accent)]'
                : 'bg-[var(--surface)] border-[var(--line)]'
            "
            @click="selectTool('x')"
          >
            <Eraser class="w-4 h-4" /> {{ store.t.editor.eraserTool }}
          </button>

          <div class="ml-auto grid grid-cols-2 rounded-lg border border-[var(--line)] overflow-hidden bg-[var(--surface)] text-[12.5px] font-semibold">
            <button
              type="button"
              class="px-2.5 py-1.5 border-r border-[var(--line)]"
              :class="turn === 'w' ? 'bg-[var(--accent)] text-[var(--on-accent)]' : ''"
              @click="turn = 'w'; ep = '-'"
            >
              {{ store.t.editor.whiteTurn }}
            </button>
            <button
              type="button"
              class="px-2.5 py-1.5"
              :class="turn === 'b' ? 'bg-[var(--accent)] text-[var(--on-accent)]' : ''"
              @click="turn = 'b'; ep = '-'"
            >
              {{ store.t.editor.blackTurn }}
            </button>
          </div>
        </div>

        <!-- Castling -->
        <div class="flex flex-wrap items-center gap-2 text-[12.5px]">
          <span class="font-semibold">{{ store.t.editor.castling }}:</span>
          <span class="text-[var(--muted)]">{{ store.t.editor.white }}</span>
          <button
            type="button"
            class="px-2 py-1 rounded-md border font-mono-code text-[12px] font-bold disabled:opacity-35"
            :disabled="!castleOk.K"
            :class="castleOk.K && castle.includes('K') ? 'bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]' : 'bg-[var(--surface)] border-[var(--line)]'"
            @click="toggleCastle('K')"
          >
            O-O
          </button>
          <button
            type="button"
            class="px-2 py-1 rounded-md border font-mono-code text-[12px] font-bold disabled:opacity-35"
            :disabled="!castleOk.Q"
            :class="castleOk.Q && castle.includes('Q') ? 'bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]' : 'bg-[var(--surface)] border-[var(--line)]'"
            @click="toggleCastle('Q')"
          >
            O-O-O
          </button>
          <span class="text-[var(--muted)] ml-1">{{ store.t.editor.black }}</span>
          <button
            type="button"
            class="px-2 py-1 rounded-md border font-mono-code text-[12px] font-bold disabled:opacity-35"
            :disabled="!castleOk.k"
            :class="castleOk.k && castle.includes('k') ? 'bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]' : 'bg-[var(--surface)] border-[var(--line)]'"
            @click="toggleCastle('k')"
          >
            O-O
          </button>
          <button
            type="button"
            class="px-2 py-1 rounded-md border font-mono-code text-[12px] font-bold disabled:opacity-35"
            :disabled="!castleOk.q"
            :class="castleOk.q && castle.includes('q') ? 'bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]' : 'bg-[var(--surface)] border-[var(--line)]'"
            @click="toggleCastle('q')"
          >
            O-O-O
          </button>
        </div>

        <!-- Quick actions -->
        <div class="flex flex-wrap gap-1.5">
          <button
            type="button"
            class="px-2.5 py-1.5 rounded-lg text-[12.5px] font-semibold bg-[var(--surface)] border border-[var(--line)]"
            @click="loadFen(START_FEN); note = ''"
          >
            {{ store.t.editor.startPos }}
          </button>
          <button
            type="button"
            class="px-2.5 py-1.5 rounded-lg text-[12.5px] font-semibold bg-[var(--surface)] border border-[var(--line)]"
            @click="loadFen('8/8/8/8/8/8/8/8 w - - 0 1'); note = ''"
          >
            {{ store.t.editor.clearBoard }}
          </button>
          <button
            type="button"
            class="px-2.5 py-1.5 rounded-lg text-[12.5px] font-semibold bg-[var(--surface)] border border-[var(--line)]"
            @click="flip = !flip"
          >
            {{ store.t.editor.flipBoard }}
          </button>
          <button
            v-if="store.cur"
            type="button"
            class="px-2.5 py-1.5 rounded-lg text-[12.5px] font-semibold bg-[var(--surface)] border border-[var(--line)]"
            @click="loadFen(store.cur.fen); note = ''"
          >
            {{ store.t.editor.fromGame }}
          </button>
          <label class="px-2.5 py-1.5 rounded-lg text-[12.5px] font-semibold bg-[var(--surface)] border border-[var(--line)] inline-flex items-center gap-1.5 cursor-pointer">
            <ImageIcon class="w-3.5 h-3.5" />
            <span>{{ store.t.editor.screenshotBtn }}</span>
            <input type="file" class="sr-only" accept="image/*" @change="onShotFile" />
          </label>
        </div>

        <!-- FEN input -->
        <div class="flex flex-col gap-1.5">
          <label class="block text-[12px] font-mono-code font-semibold text-[var(--muted)]" for="ed-fen-in">FEN</label>
          <input
            id="ed-fen-in"
            v-model="fenInput"
            type="text"
            spellcheck="false"
            autocomplete="off"
            class="w-full rounded-lg bg-[var(--surface)] border border-[var(--line)] px-3 py-2 font-mono-code text-[12px]"
            @focus="fenFocused = true"
            @blur="onFenCommit"
            @keydown.enter="onFenCommit"
          />
        </div>

        <p v-if="problem" class="text-[13px] font-semibold text-[var(--warn)]" role="alert">{{ problem }}</p>
        <p v-if="note" class="text-[12.5px] text-[var(--muted)]">{{ note }}</p>

        <button
          type="button"
          class="w-full py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-semibold text-[14px] disabled:opacity-40 transition"
          :disabled="!!problem"
          @click="analyzePosition"
        >
          {{ store.t.editor.analyzeBtn }}
        </button>
        <p class="text-[12.5px] leading-relaxed text-[var(--muted)]">{{ store.t.editor.helpText }}</p>
      </div>
    </div>
  </div>
</template>
