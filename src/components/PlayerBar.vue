<script setup lang="ts">
import { computed } from 'vue';
import type { Color, MoveNode } from '../core/types';
import { capturedPieces } from '../core/tactics';
import { playerName } from '../core/utils';
import { CBURNETT_SVG } from '../assets/pieces';
import { useReviewStore } from '../stores/review';

const props = defineProps<{ color: Color }>();
const store = useReviewStore();

const activeFen = computed(() => {
  void store.version;
  const pb = store.playback;
  if (pb) {
    return pb.index > 0 ? pb.steps[pb.index - 1].fen : pb.startFen;
  }
  return store.cur?.fen || '';
});

const name = computed(() => {
  void store.version;
  return store.game ? playerName(store.game.headers, props.color, store.lang) : '';
});

const elo = computed(() => {
  void store.version;
  const h = store.game?.headers;
  if (!h) return '';
  const v = props.color === 'w' ? h.WhiteElo : h.BlackElo;
  return v && v !== '?' ? v : '';
});

const capInfo = computed(() => {
  if (!activeFen.value) return { pieces: [], adv: 0 };
  const c = capturedPieces(activeFen.value);
  return props.color === 'w'
    ? { pieces: c.wCaptured, adv: c.wAdv }
    : { pieces: c.bCaptured, adv: c.bAdv };
});

const clock = computed(() => {
  void store.version;
  const node = store.cur;
  if (!node) return null;
  for (let n: MoveNode | null = node; n; n = n.parent) {
    if (n.color === props.color && n.clock != null && (n.game || !n.parent)) return n.clock;
  }
  for (let n: MoveNode | null = node; n; n = n.parent) {
    if (n.color === props.color && n.clock != null) return n.clock;
  }
  return null;
});

function fmtClock(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
}

const accValue = computed(() => {
  const a = store.accuracy;
  return a ? a[props.color] : null;
});

const isActiveTurn = computed(() => {
  if (!activeFen.value) return false;
  return activeFen.value.split(' ')[1] === props.color;
});

const capturedColor = computed(() => (props.color === 'w' ? 'b' : 'w'));
</script>

<template>
  <div class="flex items-center gap-2 min-h-[32px] min-w-0 text-[13.5px]">
    <span
      class="w-3.5 h-3.5 rounded-[3px] border shrink-0 transition-shadow"
      :class="isActiveTurn ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg)]' : ''"
      :style="{
        background: props.color === 'w' ? 'var(--ev-w)' : 'var(--ev-b)',
        borderColor: 'var(--line)',
      }"
    />
    <span class="font-semibold truncate max-w-[170px] sm:max-w-[240px]">{{ name }}</span>
    <span v-if="elo" class="font-mono-code text-[12px] text-[var(--muted)] shrink-0">({{ elo }})</span>

    <!-- Captured pieces -->
    <div v-if="capInfo.pieces.length" class="hidden sm:flex items-center -space-x-1.5 ml-0.5 shrink-0">
      <img
        v-for="(pt, idx) in capInfo.pieces"
        :key="idx"
        :src="CBURNETT_SVG[capturedColor + pt.toUpperCase()]"
        :alt="pt"
        class="w-4 h-4 select-none opacity-95"
        :class="capturedColor === 'b' ? 'captured-dark-piece' : ''"
      />
    </div>
    <span v-if="capInfo.adv > 0" class="font-mono-code text-[11.5px] font-semibold text-[var(--muted)] shrink-0">
      +{{ capInfo.adv }}
    </span>

    <span class="flex-1" />

    <!-- Always-visible accuracy pill (Bug #3!) -->
    <button
      v-if="accValue != null"
      type="button"
      class="px-2 py-0.5 rounded-md text-[12px] font-mono-code font-bold bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-85 transition shrink-0"
      :title="store.t.review.accuracy"
      @click="store.activeTab = 'review'"
    >
      {{ accValue.toFixed(1) }}%
    </button>

    <span
      v-if="clock != null"
      class="px-2 py-0.5 rounded-md text-[12px] font-mono-code font-bold bg-[var(--surface)] border border-[var(--line)] shrink-0"
    >
      {{ fmtClock(clock) }}
    </span>
  </div>
</template>
