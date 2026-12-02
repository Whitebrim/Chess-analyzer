<script setup lang="ts">
import { computed } from 'vue';
import type { Color } from '../core/types';
import { CBURNETT_SVG } from '../assets/pieces';
import { useReviewStore } from '../stores/review';

const props = withDefaults(defineProps<{ text: string; interactive?: boolean }>(), {
  interactive: true,
});

const store = useReviewStore();

interface Segment {
  kind: 'text' | 'sq' | 'move' | 'movenum';
  raw: string;
  prefix?: string;
  piece?: string;
  rest?: string;
  san?: string;
  moveNo?: number | null;
  color?: Color | null;
}

const segments = computed<Segment[]>(() => {
  const out: Segment[] = [];
  const re = /\{([^}]+)\}/g;
  let last = 0;
  let lastMoveNo: number | null = null;
  let lastColor: Color | null = null;
  let m: RegExpExecArray | null;

  while ((m = re.exec(props.text))) {
    if (m.index > last) {
      const between = props.text.slice(last, m.index);
      out.push({ kind: 'text', raw: between });
      if (/[.!?]/.test(between)) {
        lastMoveNo = null;
        lastColor = null;
      }
    }
    const inner = m[1];
    const mn = /^@(\d+):([wb]):(.+)$/.exec(inner);
    if (mn) {
      out.push({
        kind: 'movenum',
        raw: mn[3],
        moveNo: parseInt(mn[1], 10),
        color: mn[2] as Color,
        san: '',
      });
    } else if (/^[a-h][1-8]$/.test(inner)) {
      out.push({ kind: 'sq', raw: inner });
    } else {
      const mm = /^(\d+)(\.|…)(.+)$/.exec(inner);
      let prefix = '';
      let san = inner;
      let moveNo: number | null = null;
      let color: Color | null = null;

      if (mm) {
        prefix = mm[1] + mm[2];
        san = mm[3];
        moveNo = parseInt(mm[1], 10);
        color = mm[2] === '.' ? 'w' : 'b';
        lastMoveNo = moveNo;
        lastColor = color;
      } else if (lastMoveNo != null && lastColor === 'w') {
        moveNo = lastMoveNo;
        color = 'b';
        lastColor = 'b';
      }

      const pm = /^([KQRBN])(.*)$/.exec(san);
      out.push({
        kind: 'move',
        raw: inner,
        prefix,
        piece: pm ? pm[1] : undefined,
        rest: pm ? pm[2] : san,
        san,
        moveNo,
        color,
      });
    }
    last = m.index + m[0].length;
  }
  if (last < props.text.length) out.push({ kind: 'text', raw: props.text.slice(last) });
  return out;
});

function onMoveClick(seg: Segment) {
  if (!props.interactive) return;
  store.navigateToMoveRef({
    moveNo: seg.moveNo ?? null,
    color: seg.color ?? null,
    san: seg.san ?? '',
  });
}
</script>

<template>
  <span>
    <template v-for="(seg, idx) in segments" :key="idx">
      <template v-if="seg.kind === 'text'">{{ seg.raw }}</template>
      <span
        v-else-if="seg.kind === 'sq'"
        class="font-mono-code font-semibold text-[0.92em] px-1 py-[1px] rounded bg-[var(--surface-2)] border border-[var(--line)]"
      >{{ seg.raw }}</span>
      <button
        v-else-if="seg.kind === 'movenum' && props.interactive"
        type="button"
        class="inline font-semibold text-[var(--accent)] px-1 py-[1px] -mx-0.5 rounded hover:bg-[var(--accent-soft)] transition underline decoration-[var(--accent)]/35 underline-offset-2 hover:decoration-[var(--accent)]"
        @click.stop="onMoveClick(seg)"
      >{{ seg.raw }}</button>
      <span v-else-if="seg.kind === 'movenum'" class="font-semibold">{{ seg.raw }}</span>
      <button
        v-else-if="props.interactive"
        type="button"
        class="inline-flex items-baseline font-mono-code font-bold text-[0.93em] whitespace-nowrap px-1 py-[1px] -mx-0.5 rounded text-[var(--accent)] hover:bg-[var(--accent-soft)] transition underline decoration-[var(--accent)]/35 underline-offset-2 hover:decoration-[var(--accent)]"
        @click.stop="onMoveClick(seg)"
      >
        <span v-if="seg.prefix">{{ seg.prefix }}</span>
        <img
          v-if="seg.piece"
          :src="CBURNETT_SVG['w' + seg.piece]"
          :alt="seg.piece"
          class="inline-block w-[1.12em] h-[1.12em] -mb-[0.18em] mr-[0.02em] select-none"
          :class="seg.prefix ? 'ml-[0.08em]' : ''"
        />
        <span>{{ seg.rest }}</span>
      </button>
      <span
        v-else
        class="font-mono-code font-bold text-[0.93em] whitespace-nowrap inline-flex items-baseline"
      >
        <span v-if="seg.prefix">{{ seg.prefix }}</span>
        <img
          v-if="seg.piece"
          :src="CBURNETT_SVG['w' + seg.piece]"
          :alt="seg.piece"
          class="inline-block w-[1.12em] h-[1.12em] -mb-[0.18em] mr-[0.02em] select-none"
          :class="seg.prefix ? 'ml-[0.08em]' : ''"
        />
        <span>{{ seg.rest }}</span>
      </span>
    </template>
  </span>
</template>
