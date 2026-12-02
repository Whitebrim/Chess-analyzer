<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Chess, type Move } from 'chess.js';
import type { Color, PieceType } from '../core/types';
import { pieceImageUrl, pieceKeyFromFenChar } from '../assets/pieces';
import { useReviewStore } from '../stores/review';
import MoveBadge from './MoveBadge.vue';

const store = useReviewStore();
const FILES = 'abcdefgh';

const boardEl = ref<HTMLElement | null>(null);

interface VisualPiece {
  id: number;
  ch: string;
  sq: string;
}

interface ArrowSpec {
  from: string;
  to: string;
  color: string;
  opacity?: number;
}

let pieceUid = 0;
const visualPieces = ref<VisualPiece[]>([]);
const animatePieces = ref(true);

// Selection, drag, promotion
const selectedSq = ref<string | null>(null);
const dragState = ref<{
  pieceId: number;
  from: string;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  active: boolean;
  wasSelected: boolean;
  pointerId: number;
} | null>(null);

const promoState = ref<{ from: string; to: string; color: Color } | null>(null);

// Right-click user annotations (Chess.com style)
const userHighlights = ref<Set<string>>(new Set());
const userArrows = ref<{ from: string; to: string }[]>([]);
const rmbDragStart = ref<string | null>(null);

const activeFen = computed(() => {
  void store.version;
  const pb = store.playback;
  if (pb) {
    return pb.index > 0 ? pb.steps[pb.index - 1].fen : pb.startFen;
  }
  return store.cur?.fen || '';
});

const lastSquares = computed<string[]>(() => {
  void store.version;
  const pb = store.playback;
  if (pb) {
    if (pb.index > 0) {
      const st = pb.steps[pb.index - 1];
      return [st.from, st.to];
    }
    const o = pb.originNode;
    return pb.kind === 'best' ? (o.parent?.parent ? [o.parent.from, o.parent.to] : []) : o.parent ? [o.from, o.to] : [];
  }
  const n = store.cur;
  return n?.parent ? [n.from, n.to] : [];
});

const chessInst = computed(() => {
  if (!activeFen.value) return null;
  try {
    return new Chess(activeFen.value);
  } catch {
    return null;
  }
});

const checkSquare = computed<string | null>(() => {
  const c = chessInst.value;
  if (!c || !c.isCheck()) return null;
  for (const row of c.board()) {
    for (const p of row) {
      if (p && p.type === 'k' && p.color === c.turn()) return p.square;
    }
  }
  return null;
});

const legalByFrom = computed(() => {
  const map = new Map<string, Move[]>();
  if (store.playback) return map; // disable piece movement during animated playback
  const c = chessInst.value;
  if (!c || c.isGameOver()) return map;
  for (const m of c.moves({ verbose: true })) {
    const arr = map.get(m.from) || [];
    arr.push(m);
    map.set(m.from, arr);
  }
  return map;
});

const selectedDests = computed(() => {
  if (!selectedSq.value) return new Map<string, Move>();
  const m = new Map<string, Move>();
  for (const mv of legalByFrom.value.get(selectedSq.value) || []) {
    m.set(mv.to, mv);
  }
  return m;
});

function parseFenMap(fen: string): Map<string, string> {
  const m = new Map<string, string>();
  if (!fen) return m;
  fen
    .split(' ')[0]
    .split('/')
    .forEach((row, ri) => {
      let file = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) file += +ch;
        else {
          m.set(FILES[file] + (8 - ri), ch);
          file++;
        }
      }
    });
  return m;
}

function sqDist(a: string, b: string) {
  return Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) + Math.abs(+a[1] - +b[1]);
}

// Reconcile pieces smoothly when FEN changes
watch(
  activeFen,
  (fen, oldFen) => {
    selectedSq.value = null;
    promoState.value = null;
    userHighlights.value = new Set();
    userArrows.value = [];

    const nextMap = parseFenMap(fen);
    if (!oldFen || !visualPieces.value.length) {
      animatePieces.value = false;
      visualPieces.value = Array.from(nextMap.entries()).map(([sq, ch]) => ({
        id: ++pieceUid,
        ch,
        sq,
      }));
      return;
    }

    const oldList = visualPieces.value.slice();
    const keep: VisualPiece[] = [];
    const freeOld: VisualPiece[] = [];
    const needNew: [string, string][] = [];

    for (const [sq, ch] of nextMap) {
      const idx = oldList.findIndex((p) => p.sq === sq && p.ch === ch);
      if (idx >= 0) {
        keep.push(oldList.splice(idx, 1)[0]);
      } else {
        needNew.push([sq, ch]);
      }
    }
    freeOld.push(...oldList);

    for (const [sq, ch] of needNew) {
      let bestIdx = -1;
      let bestDist = 99;
      freeOld.forEach((o, i) => {
        if (o.ch === ch) {
          const d = sqDist(o.sq, sq);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
      });
      if (bestIdx >= 0) {
        const reused = freeOld.splice(bestIdx, 1)[0];
        keep.push({ ...reused, sq });
      } else {
        keep.push({ id: ++pieceUid, ch, sq });
      }
    }

    animatePieces.value = true;
    visualPieces.value = keep;
  },
  { immediate: true },
);

watch(
  () => store.flip,
  () => {
    animatePieces.value = false;
  },
);

function xyOf(sq: string): [number, number] {
  const f = sq.charCodeAt(0) - 97;
  const r = +sq[1] - 1;
  return store.flip ? [7 - f, r] : [f, 7 - r];
}

function sqAt(x: number, y: number): string {
  return store.flip ? FILES[7 - x] + (y + 1) : FILES[x] + (8 - y);
}

function squareFromPoint(cx: number, cy: number): string | null {
  const el = boardEl.value;
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const x = Math.floor(((cx - r.left) / r.width) * 8);
  const y = Math.floor(((cy - r.top) / r.height) * 8);
  if (x < 0 || x > 7 || y < 0 || y > 7) return null;
  return sqAt(x, y);
}

const squares = computed(() => {
  const list: {
    sq: string;
    dark: boolean;
    rankLabel: string;
    fileLabel: string;
    isLast: boolean;
    isCheck: boolean;
    isSel: boolean;
    isUserHl: boolean;
    isDot: boolean;
    isCap: boolean;
  }[] = [];

  const occ = new Set(visualPieces.value.map((p) => p.sq));
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const sq = sqAt(x, y);
      const dark = (sq.charCodeAt(0) - 97 + +sq[1]) % 2 === 1;
      const destMv = selectedDests.value.get(sq);
      list.push({
        sq,
        dark,
        rankLabel: x === 0 ? sq[1] : '',
        fileLabel: y === 7 ? sq[0] : '',
        isLast: lastSquares.value.includes(sq),
        isCheck: checkSquare.value === sq,
        isSel: selectedSq.value === sq,
        isUserHl: userHighlights.value.has(sq),
        isDot: !!destMv && !occ.has(sq) && !destMv.flags.includes('e'),
        isCap: !!destMv && (occ.has(sq) || destMv.flags.includes('e')),
      });
    }
  }
  return list;
});

const arrows = computed<ArrowSpec[]>(() => {
  void store.version;
  const out: ArrowSpec[] = [];

  const pb = store.playback;
  if (pb) {
    // Show upcoming step arrow during playback
    const nextStep = pb.steps[pb.index];
    if (nextStep) {
      const color =
        pb.kind === 'punishment'
          ? 'var(--arrow-punish)'
          : pb.kind === 'idea'
            ? 'var(--arrow-idea)'
            : 'var(--arrow-best)';
      out.push({ from: nextStep.from, to: nextStep.to, color, opacity: 0.85 });
    }
  } else if (store.settings.arrows && !store.retryNode && store.cur) {
    const n = store.cur;
    if (store.settings.lines) {
      const ev = store.displayEval(n);
      const u = ev?.lines[0]?.pv[0];
      if (u && u.length >= 4) {
        out.push({ from: u.slice(0, 2), to: u.slice(2, 4), color: 'var(--arrow-best)', opacity: 0.82 });
      }
    } else if (
      n.review &&
      !['best', 'book', 'forced', 'great', 'brilliant'].includes(n.review.cls) &&
      n.review.best.uci &&
      !n.review.facts.isMate
    ) {
      const u = n.review.best.uci;
      out.push({ from: u.slice(0, 2), to: u.slice(2, 4), color: 'var(--arrow-best)', opacity: 0.82 });
    }
  }

  for (const ua of userArrows.value) {
    out.push({ from: ua.from, to: ua.to, color: 'var(--arrow-user)', opacity: 0.85 });
  }
  return out;
});

function arrowGeometry(a: ArrowSpec) {
  const [x1, y1] = xyOf(a.from);
  const [x2, y2] = xyOf(a.to);
  const ax = x1 + 0.5;
  const ay = y1 + 0.5;
  const bx = x2 + 0.5;
  const by = y2 + 0.5;
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const ux = (bx - ax) / len;
  const uy = (by - ay) / len;
  const hlen = 0.38;
  const hw = 0.24;
  const ex = bx - ux * 0.14;
  const ey = by - uy * 0.14;
  const sx = ex - ux * hlen;
  const sy = ey - uy * hlen;
  const px = -uy;
  const py = ux;
  return {
    x1: ax + ux * 0.14,
    y1: ay + uy * 0.14,
    x2: sx,
    y2: sy,
    points: `${ex.toFixed(3)},${ey.toFixed(3)} ${(sx + px * hw).toFixed(3)},${(sy + py * hw).toFixed(3)} ${(sx - px * hw).toFixed(3)},${(sy - py * hw).toFixed(3)}`,
  };
}

const badgePos = computed(() => {
  void store.version;
  if (store.playback) return null;
  const n = store.cur;
  if (!n || !n.review || !n.to) return null;
  const [x, y] = xyOf(n.to);
  const s = 5.4;
  const left = Math.min((x + 1) * 12.5 - 1.2 - s / 2, 100 - s - 0.3);
  const top = Math.max(y * 12.5 + 1.2 - s / 2, 0.3);
  return { cls: n.review.cls, left: `${left}%`, top: `${top}%` };
});

function pieceTransform(p: VisualPiece): string {
  const d = dragState.value;
  if (d && d.active && d.pieceId === p.id && boardEl.value) {
    const r = boardEl.value.getBoundingClientRect();
    const s = r.width / 8;
    const [bx, by] = xyOf(d.from);
    const px = bx * s + d.dx;
    const py = by * s + d.dy;
    return `translate(${px}px, ${py}px)`;
  }
  const [x, y] = xyOf(p.sq);
  return `translate(${x * 100}%, ${y * 100}%)`;
}

function attemptMove(from: string, to: string) {
  const moves = (legalByFrom.value.get(from) || []).filter((m) => m.to === to);
  if (!moves.length) return;
  if (moves.some((m) => m.promotion)) {
    const piece = visualPieces.value.find((p) => p.sq === from);
    promoState.value = {
      from,
      to,
      color: piece && piece.ch === piece.ch.toUpperCase() ? 'w' : 'b',
    };
    return;
  }
  selectedSq.value = null;
  store.makeBoardMove({ from, to });
}

function pickPromotion(promo: PieceType | null) {
  const ps = promoState.value;
  promoState.value = null;
  selectedSq.value = null;
  if (ps && promo) {
    store.makeBoardMove({ from: ps.from, to: ps.to, promotion: promo });
  }
}

function promoItems() {
  const ps = promoState.value;
  if (!ps) return [];
  const [x, y] = xyOf(ps.to);
  const down = y === 0;
  const kinds: PieceType[] = ['q', 'n', 'r', 'b'];
  return kinds.map((k, i) => ({
    kind: k,
    left: `${x * 12.5}%`,
    top: `${(down ? y + i : y - i) * 12.5}%`,
    img: pieceImageUrl(ps.color + k.toUpperCase(), store.settings.pieceStyle),
  }));
}

function onPointerDown(e: PointerEvent) {
  if (promoState.value) return;
  const sq = squareFromPoint(e.clientX, e.clientY);
  if (!sq) return;

  // Right-click drawing
  if (e.button === 2) {
    rmbDragStart.value = sq;
    return;
  }
  if (e.button !== 0) return;

  // Clear right-click annotations on left click
  if (userHighlights.value.size || userArrows.value.length) {
    userHighlights.value = new Set();
    userArrows.value = [];
  }

  if (store.playback) return;

  if (selectedSq.value && selectedSq.value !== sq && selectedDests.value.has(sq)) {
    e.preventDefault();
    attemptMove(selectedSq.value, sq);
    return;
  }

  const piece = visualPieces.value.find((p) => p.sq === sq);
  const c = chessInst.value;
  const isOwnMovable =
    piece &&
    c &&
    (piece.ch === piece.ch.toUpperCase() ? 'w' : 'b') === c.turn() &&
    (legalByFrom.value.get(sq)?.length ?? 0) > 0;

  if (isOwnMovable && piece) {
    e.preventDefault();
    const wasSelected = selectedSq.value === sq;
    selectedSq.value = sq;
    dragState.value = {
      pieceId: piece.id,
      from: sq,
      x0: e.clientX,
      y0: e.clientY,
      dx: 0,
      dy: 0,
      active: false,
      wasSelected,
      pointerId: e.pointerId,
    };
    try {
      boardEl.value?.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    return;
  }
  selectedSq.value = null;
}

function onPointerMove(e: PointerEvent) {
  const d = dragState.value;
  if (!d || e.pointerId !== d.pointerId) return;
  const dx = e.clientX - d.x0;
  const dy = e.clientY - d.y0;
  if (!d.active && Math.hypot(dx, dy) < 5) return;
  dragState.value = { ...d, dx, dy, active: true };
}

function onPointerUp(e: PointerEvent) {
  if (e.button === 2 && rmbDragStart.value) {
    const endSq = squareFromPoint(e.clientX, e.clientY);
    const startSq = rmbDragStart.value;
    rmbDragStart.value = null;
    if (endSq) {
      if (endSq === startSq) {
        const next = new Set(userHighlights.value);
        if (next.has(endSq)) next.delete(endSq);
        else next.add(endSq);
        userHighlights.value = next;
      } else {
        const idx = userArrows.value.findIndex((a) => a.from === startSq && a.to === endSq);
        if (idx >= 0) userArrows.value = userArrows.value.filter((_, i) => i !== idx);
        else userArrows.value = [...userArrows.value, { from: startSq, to: endSq }];
      }
    }
    return;
  }

  const d = dragState.value;
  if (!d || e.pointerId !== d.pointerId) return;
  dragState.value = null;
  if (d.active) {
    const to = squareFromPoint(e.clientX, e.clientY);
    if (to && to !== d.from && (legalByFrom.value.get(d.from) || []).some((m) => m.to === to)) {
      animatePieces.value = false;
      attemptMove(d.from, to);
    }
  } else if (d.wasSelected) {
    selectedSq.value = null;
  }
}

function onPointerCancel(e: PointerEvent) {
  if (dragState.value && e.pointerId === dragState.value.pointerId) {
    dragState.value = null;
  }
  rmbDragStart.value = null;
}
</script>

<template>
  <div
    ref="boardEl"
    class="relative aspect-square w-full h-full select-none touch-none rounded-[5px] overflow-hidden shadow-md border border-[var(--line)]"
    role="application"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerCancel"
    @contextmenu.prevent
  >
    <!-- 64 Squares -->
    <div class="absolute inset-0 grid grid-cols-8 grid-rows-8">
      <div
        v-for="s in squares"
        :key="s.sq"
        class="sq-cell"
        :class="{
          'is-dark': s.dark,
          'is-last': s.isLast,
          'is-check': s.isCheck,
          'is-sel': s.isSel,
          'is-user-hl': s.isUserHl,
          'is-dot': s.isDot,
          'is-cap': s.isCap,
        }"
      >
        <span
          v-if="s.rankLabel"
          class="absolute top-[2px] left-[3px] font-mono-code font-bold text-[clamp(8px,1.2vw,11px)] leading-none z-[2] pointer-events-none"
          :style="{ color: s.dark ? 'var(--coord-d)' : 'var(--coord-l)' }"
        >
          {{ s.rankLabel }}
        </span>
        <span
          v-if="s.fileLabel"
          class="absolute bottom-[2px] right-[3px] font-mono-code font-bold text-[clamp(8px,1.2vw,11px)] leading-none z-[2] pointer-events-none"
          :style="{ color: s.dark ? 'var(--coord-d)' : 'var(--coord-l)' }"
        >
          {{ s.fileLabel }}
        </span>
      </div>
    </div>

    <!-- Pieces -->
    <div class="absolute inset-0 z-[3] pointer-events-none">
      <div
        v-for="p in visualPieces"
        :key="p.id"
        class="piece-layer"
        :class="{
          'no-anim': !animatePieces,
          'is-dragging': dragState?.active && dragState.pieceId === p.id,
        }"
        :style="{ transform: pieceTransform(p) }"
      >
        <img
          :src="pieceImageUrl(pieceKeyFromFenChar(p.ch), store.settings.pieceStyle)"
          :alt="p.ch"
          class="w-full h-full chess-piece-img select-none"
          draggable="false"
        />
      </div>
    </div>

    <!-- Arrows SVG -->
    <svg viewBox="0 0 8 8" class="absolute inset-0 w-full h-full pointer-events-none z-[5]" aria-hidden="true">
      <g
        v-for="(a, idx) in arrows"
        :key="idx"
        :fill="a.color"
        :stroke="a.color"
        :opacity="a.opacity ?? 0.82"
      >
        <line
          :x1="arrowGeometry(a).x1"
          :y1="arrowGeometry(a).y1"
          :x2="arrowGeometry(a).x2"
          :y2="arrowGeometry(a).y2"
          stroke-width="0.16"
          stroke-linecap="round"
        />
        <polygon stroke="none" :points="arrowGeometry(a).points" />
      </g>
    </svg>

    <!-- Move classification badge on destination square -->
    <div
      v-if="badgePos"
      class="absolute w-[5.4%] h-[5.4%] z-[6] pointer-events-none drop-shadow"
      :style="{ left: badgePos.left, top: badgePos.top }"
    >
      <MoveBadge :cls="badgePos.cls" size="board" />
    </div>

    <!-- Promotion chooser -->
    <div v-if="promoState" class="absolute inset-0 z-[25]">
      <div class="absolute inset-0" style="background: var(--scrim)" @pointerdown.stop="pickPromotion(null)" />
      <button
        v-for="item in promoItems()"
        :key="item.kind"
        type="button"
        class="absolute w-[12.5%] h-[12.5%] rounded-full bg-[var(--surface)] shadow-lg flex items-center justify-center hover:scale-105 transition"
        :style="{ left: item.left, top: item.top }"
        @pointerdown.stop.prevent="pickPromotion(item.kind)"
      >
        <img :src="item.img" :alt="item.kind" class="w-[82%] h-[82%]" />
      </button>
    </div>
  </div>
</template>
