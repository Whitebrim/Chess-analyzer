<script setup lang="ts">
import { computed } from 'vue';
import { Chess } from 'chess.js';
import { terminalEval } from '../core/classify';
import { fenKey, fmtEvalWhite, uciToMove, whiteCp } from '../core/utils';
import { CBURNETT_SVG } from '../assets/pieces';
import { useReviewStore } from '../stores/review';

const store = useReviewStore();

const node = computed(() => {
  void store.version;
  return store.cur;
});

const term = computed(() => (node.value ? terminalEval(node.value.fen) : null));

const evalRec = computed(() => {
  void store.version;
  void store.live;
  return node.value ? store.displayEval(node.value) : null;
});

const isRunningHere = computed(() => {
  return !!node.value && store.runningKey === fenKey(node.value.fen);
});

const engineLabel = computed(() => {
  const k = store.engineState.kind;
  if (k === 'asm') return store.t.settings.engineFallbackLabel;
  if (k === 'lite') return 'Stockfish 19 Lite';
  return 'Stockfish 19';
});

function lineMoves(fen: string, pv: string[]) {
  let c: Chess;
  try {
    c = new Chess(fen);
  } catch {
    return [];
  }
  const out: { idx: number; prefix: string; piece: string | null; rest: string }[] = [];
  for (let i = 0; i < Math.min(pv.length, 8); i++) {
    const color = c.turn();
    const no = c.fen().split(' ')[5];
    try {
      const m = c.move(uciToMove(pv[i]));
      const pm = /^([KQRBN])(.*)$/.exec(m.san);
      out.push({
        idx: i,
        prefix: color === 'w' ? `${no}.` : i === 0 ? `${no}…` : '',
        piece: pm ? pm[1] : null,
        rest: pm ? pm[2] : m.san,
      });
    } catch {
      break;
    }
  }
  return out;
}
</script>

<template>
  <div
    v-if="store.settings.lines && node"
    class="rounded-xl bg-[var(--surface)] border border-[var(--line)] px-3.5 py-2.5 flex flex-col gap-2"
  >
    <div v-if="store.retryNode" class="text-[11.5px] font-mono-code text-[var(--muted)]">
      {{ store.t.coach.linesHiddenRetry }}
    </div>
    <div v-else-if="term" class="text-[11.5px] font-mono-code text-[var(--muted)]">
      {{ term.term === 'mate' ? store.t.coach.gameOverMate : store.t.coach.gameOverDraw }}
    </div>
    <template v-else>
      <div class="flex items-center justify-between gap-2 text-[11px] font-mono-code text-[var(--muted)]">
        <span>
          {{ engineLabel }}
          <template v-if="evalRec"> · {{ store.t.coach.depthShort }} {{ evalRec.d }}</template>
        </span>
        <span v-if="isRunningHere" class="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse-dot" />
        <span v-else-if="store.engineState.failed" class="text-[var(--warn)]">
          {{ store.t.settings.engineFailed }}
        </span>
        <span v-else-if="!store.engineState.ready">{{ store.engineStatusText() }}</span>
        <span v-else-if="store.runningKind === 'batch'">{{ store.t.coach.analyzingGameFirst }}</span>
      </div>

      <div v-if="evalRec && evalRec.lines.length" class="flex flex-col gap-1">
        <div
          v-for="(line, li) in evalRec.lines"
          :key="li"
          class="grid grid-cols-[54px_minmax(0,1fr)] gap-2 items-baseline"
        >
          <span
            class="text-center font-mono-code font-bold text-[11.5px] py-0.5 rounded border"
            :style="
              whiteCp(line, node.turn) >= 0
                ? { background: 'var(--ev-w)', color: 'var(--ev-w-ink)', borderColor: 'var(--line)' }
                : { background: 'var(--ev-b)', color: 'var(--ev-b-ink)', borderColor: 'transparent' }
            "
          >
            {{ fmtEvalWhite(line, node.turn) }}
          </span>
          <div class="flex flex-wrap items-baseline gap-x-0.5 max-h-[2.8em] overflow-hidden">
            <template v-for="mv in lineMoves(node.fen, line.pv)" :key="mv.idx">
              <span v-if="mv.prefix" class="text-[11px] font-mono-code text-[var(--muted)] ml-1 first:ml-0">
                {{ mv.prefix }}
              </span>
              <button
                type="button"
                class="px-1 py-0.5 rounded font-mono-code font-bold text-[12px] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] inline-flex items-baseline"
                @click="store.playPvLine(node.fen, line.pv, mv.idx)"
              >
                <img
                  v-if="mv.piece"
                  :src="CBURNETT_SVG['w' + mv.piece]"
                  class="w-[1.06em] h-[1.06em] -mb-[0.15em]"
                />
                <span>{{ mv.rest }}</span>
              </button>
            </template>
          </div>
        </div>
      </div>
      <div v-else class="text-[12px] text-[var(--muted)]">
        {{ store.engineState.ready ? store.t.coach.thinking : store.engineStatusText() }}
      </div>
    </template>
  </div>
</template>
