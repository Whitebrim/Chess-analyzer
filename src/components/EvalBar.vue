<script setup lang="ts">
import { computed } from 'vue';
import { fmtEvalWhite, whiteCp, winPct } from '../core/utils';
import { useReviewStore } from '../stores/review';

const store = useReviewStore();

const evalInfo = computed(() => {
  void store.version;
  const n = store.cur;
  if (!n) return { bar: 50, text: '' };
  const ev = store.displayEval(n);
  if (!ev || !ev.lines.length) return { bar: 50, text: '' };
  const bar = winPct(whiteCp(ev.lines[0], n.turn));
  const raw = fmtEvalWhite(ev.lines[0], n.turn);
  let short = raw.replace(/^[+−-]/, '');
  if (/^\d+\.\d$/.test(short) && parseFloat(short) >= 10) {
    short = String(Math.round(parseFloat(short)));
  }
  return { bar, text: short };
});

const whiteAhead = computed(() => evalInfo.value.bar >= 50);
const atBottom = computed(() => whiteAhead.value === !store.flip);
</script>

<template>
  <div
    class="relative w-[22px] sm:w-[26px] shrink-0 rounded-[4px] overflow-hidden select-none border border-[var(--line)]"
    style="background: var(--ev-b)"
    aria-hidden="true"
  >
    <div
      class="absolute left-0 right-0 transition-[height] duration-300 ease-out"
      :class="store.flip ? 'top-0' : 'bottom-0'"
      :style="{ height: `${evalInfo.bar}%`, background: 'var(--ev-w)' }"
    />
    <div
      class="absolute left-0 right-0 text-center font-mono-code font-bold text-[9px] leading-none tracking-tighter z-10 px-0.5"
      :class="atBottom ? 'bottom-1.5' : 'top-1.5'"
      :style="{ color: whiteAhead ? 'var(--ev-w-ink)' : 'var(--ev-b-ink)' }"
    >
      {{ evalInfo.text }}
    </div>
  </div>
</template>
