<script setup lang="ts">
import { computed, ref } from 'vue';
import { NOTABLE_CLS } from '../core/classify';
import { fmtEvalWhite, whiteCp, winPct } from '../core/utils';
import { useReviewStore } from '../stores/review';

const props = withDefaults(defineProps<{ height?: number }>(), { height: 78 });
const store = useReviewStore();

const wrapEl = ref<HTMLElement | null>(null);
const hoverIdx = ref<number | null>(null);

const data = computed(() => {
  void store.version;
  const g = store.game;
  if (!g) return null;
  const line = store.gameNodes;
  const N = line.length;
  if (!N) return null;

  const pos = [g.root, ...line];
  const vals = pos.map((n) => {
    const e = store.reviewEval(n.fen) || store.evalFor(n.fen);
    return e && e.lines.length ? winPct(whiteCp(e.lines[0], n.turn)) : null;
  });

  let last = 0;
  vals.forEach((v, i) => {
    if (v != null) last = i;
  });

  const W = 400;
  const H = props.height;
  const pad = 6;
  const X = (k: number) => pad + (k / N) * (W - 2 * pad);
  const Y = (v: number) => 3 + (1 - v / 100) * (H - 6);

  let area = `M${X(0)},${H}`;
  let path = '';
  for (let i = 0; i <= last; i++) {
    const v = vals[i] ?? 50;
    area += ` L${X(i).toFixed(1)},${Y(v).toFixed(1)}`;
    path += `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)} `;
  }
  area += ` L${X(last)},${H} Z`;

  const dots: { x: number; y: number; cls: string; idx: number }[] = [];
  line.forEach((n, i) => {
    const v = vals[i + 1];
    if (n.review && NOTABLE_CLS.includes(n.review.cls) && v != null) {
      dots.push({ x: X(i + 1), y: Y(v), cls: n.review.cls, idx: i + 1 });
    }
  });

  let curIdx = 0;
  for (let n = store.cur; n; n = n.parent) {
    if (n.game || !n.parent) {
      curIdx = n.parent ? line.indexOf(n) + 1 : 0;
      break;
    }
  }

  return { W, H, N, pos, vals, last, area, path, dots, cx: X(curIdx), X };
});

const hoverInfo = computed(() => {
  const d = data.value;
  if (!d || hoverIdx.value == null) return null;
  const idx = Math.max(0, Math.min(d.N, hoverIdx.value));
  const node = d.pos[idx];
  const ev = store.reviewEval(node.fen) || store.evalFor(node.fen);
  const evStr = ev && ev.lines.length ? fmtEvalWhite(ev.lines[0], node.turn) : '…';
  const label = node.parent ? `${node.moveNo}${node.color === 'w' ? '.' : '…'}${node.san}` : 'Start';
  const leftPct = (idx / d.N) * 100;
  return { label, evStr, cls: node.review?.cls || null, leftPct, x: d.X(idx) };
});

function indexFromClientX(clientX: number): number {
  const d = data.value;
  const el = wrapEl.value;
  if (!d || !el) return 0;
  const r = el.getBoundingClientRect();
  const k = Math.round(((clientX - r.left - 6) / Math.max(1, r.width - 12)) * d.N);
  return Math.max(0, Math.min(d.N, k));
}

function onClick(e: MouseEvent) {
  const d = data.value;
  if (!d) return;
  const i = indexFromClientX(e.clientX);
  store.go(d.pos[i], { switchToAnalysis: i > 0 });
}

function onMouseMove(e: MouseEvent) {
  hoverIdx.value = indexFromClientX(e.clientX);
}
</script>

<template>
  <div
    v-if="data"
    ref="wrapEl"
    class="relative shrink-0 rounded-xl border border-[var(--line)] overflow-hidden cursor-pointer select-none bg-[var(--surface)]"
    @click="onClick"
    @mousemove="onMouseMove"
    @mouseleave="hoverIdx = null"
  >
    <svg
      :viewBox="`0 0 ${data.W} ${data.H}`"
      preserveAspectRatio="none"
      class="block w-full"
      :style="{ height: `${data.H}px` }"
      aria-hidden="true"
    >
      <rect x="0" y="0" :width="data.W" :height="data.H" fill="var(--ev-b)" />
      <template v-if="data.last > 0">
        <path :d="data.area" fill="var(--ev-w)" />
        <path :d="data.path" fill="none" stroke="var(--muted)" stroke-width="1.3" opacity="0.7" />
      </template>
      <line
        x1="0"
        :x2="data.W"
        :y1="data.H / 2"
        :y2="data.H / 2"
        stroke="var(--muted)"
        stroke-width="1"
        stroke-dasharray="3 4"
        opacity="0.55"
      />
      <line
        v-if="hoverInfo"
        :x1="hoverInfo.x"
        :x2="hoverInfo.x"
        y1="0"
        :y2="data.H"
        stroke="var(--muted)"
        stroke-width="1.2"
        opacity="0.7"
      />
      <line :x1="data.cx" :x2="data.cx" y1="0" :y2="data.H" stroke="var(--accent)" stroke-width="2.2" />
      <circle
        v-for="dot in data.dots"
        :key="dot.idx"
        :cx="dot.x"
        :cy="dot.y"
        r="3.8"
        :fill="`var(--c-${dot.cls})`"
        stroke="var(--surface)"
        stroke-width="1.4"
      />
    </svg>

    <div
      v-if="hoverInfo"
      class="absolute top-1 pointer-events-none px-1.5 py-0.5 rounded bg-[var(--ink)] text-[var(--bg)] text-[10.5px] font-mono-code font-bold shadow flex items-center gap-1.5 whitespace-nowrap -translate-x-1/2"
      :style="{ left: `${Math.max(14, Math.min(86, hoverInfo.leftPct))}%` }"
    >
      <span
        v-if="hoverInfo.cls"
        class="w-2 h-2 rounded-full inline-block"
        :class="`cls-bg-${hoverInfo.cls}`"
      />
      <span>{{ hoverInfo.label }}</span>
      <span class="opacity-80">{{ hoverInfo.evStr }}</span>
    </div>
  </div>
</template>
