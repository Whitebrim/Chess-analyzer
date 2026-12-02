<script setup lang="ts">
import { computed } from 'vue';
import { Play, SlidersHorizontal, FolderOpen } from 'lucide-vue-next';
import { TALLY_ORDER } from '../core/classify';
import { generateCommentary } from '../core/commentary';
import { playerName } from '../core/utils';
import { CBURNETT_SVG } from '../assets/pieces';
import { useReviewStore } from '../stores/review';
import EvalGraph from './EvalGraph.vue';
import MoveBadge from './MoveBadge.vue';
import RichText from './RichText.vue';

const store = useReviewStore();

const total = computed(() => store.reviewTotal);
const done = computed(() => store.reviewDone);
const isAnalyzing = computed(() => total.value > 0 && done.value < total.value);
const progressPct = computed(() => (total.value ? Math.round((done.value / total.value) * 100) : 0));

const whiteName = computed(() => (store.game ? playerName(store.game.headers, 'w', store.lang) : ''));
const blackName = computed(() => (store.game ? playerName(store.game.headers, 'b', store.lang) : ''));

const engineDlPct = computed(() => {
  const es = store.engineState;
  if (es.ready || es.loading !== 'full' || !es.progress?.total || es.progress.cached) return null;
  return Math.min(100, Math.round((es.progress.loaded / es.progress.total) * 100));
});

function phaseTitle(ph: 'opening' | 'middlegame' | 'endgame'): string {
  if (ph === 'opening') return store.t.review.phaseOpening;
  if (ph === 'middlegame') return store.t.review.phaseMiddlegame;
  return store.t.review.phaseEndgame;
}

function accColor(v: number | null): string {
  if (v == null) return 'var(--muted)';
  if (v >= 90) return 'var(--c-best)';
  if (v >= 75) return 'var(--c-great)';
  if (v >= 60) return 'var(--c-inaccuracy)';
  return 'var(--c-blunder)';
}

function splitFig(san: string): { piece: string | null; rest: string } {
  const m = /^([KQRBN])(.*)$/.exec(san);
  return m ? { piece: m[1], rest: m[2] } : { piece: null, rest: san };
}
</script>

<template>
  <div class="flex-1 min-h-0 overflow-y-auto thin-scroll flex flex-col gap-4 pr-1">
    <!-- Empty / Free board state -->
    <div
      v-if="!total"
      class="rounded-xl bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-3.5"
    >
      <p class="text-[13.5px] leading-relaxed text-[var(--muted)]">{{ store.t.review.freeBoardIntro }}</p>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="px-3.5 py-2 rounded-lg text-[13px] font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] inline-flex items-center gap-1.5 transition"
          @click="store.openEditorWithShot(null)"
        >
          <SlidersHorizontal class="w-4 h-4" />
          <span>{{ store.t.review.editPosition }}</span>
        </button>
        <button
          type="button"
          class="px-3.5 py-2 rounded-lg text-[13px] font-semibold bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] inline-flex items-center gap-1.5 transition"
          @click="store.gamesModalOpen = true"
        >
          <FolderOpen class="w-4 h-4" />
          <span>{{ store.t.review.anotherGame }}</span>
        </button>
      </div>
    </div>

    <template v-else>
      <!-- Accuracy + Game Rating Hero Card (clean spacing with flex-col gap-3.5) -->
      <div class="shrink-0 rounded-xl bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-3.5">
        <div class="grid grid-cols-2 gap-3">
          <!-- White -->
          <div class="rounded-lg border border-[var(--line)] bg-[var(--surface-2)]/75 px-3 py-3 text-center flex flex-col items-center gap-1">
            <div class="flex items-center justify-center gap-1.5 text-[12px] text-[var(--muted)] max-w-full">
              <span
                class="w-3 h-3 rounded-[3px] border shrink-0"
                style="background: var(--ev-w); border-color: var(--line)"
              />
              <span class="truncate font-medium">{{ whiteName }}</span>
            </div>
            <div class="font-display font-bold text-[24px] leading-tight mt-0.5">
              {{ store.accuracy?.w != null ? store.accuracy.w.toFixed(1) : '—' }}
            </div>
            <div class="text-[10px] font-mono-code uppercase tracking-wider text-[var(--muted)]">
              {{ store.t.review.accuracy }}
            </div>
            <div v-if="store.gameRating.w != null" class="mt-1">
              <span class="inline-block px-2 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--line)] font-mono-code text-[11px] font-semibold">
                ~{{ store.gameRating.w }}
              </span>
            </div>
          </div>

          <!-- Black -->
          <div class="rounded-lg border border-[var(--line)] bg-[var(--surface-2)]/75 px-3 py-3 text-center flex flex-col items-center gap-1">
            <div class="flex items-center justify-center gap-1.5 text-[12px] text-[var(--muted)] max-w-full">
              <span
                class="w-3 h-3 rounded-[3px] border shrink-0"
                style="background: var(--ev-b); border-color: var(--line)"
              />
              <span class="truncate font-medium">{{ blackName }}</span>
            </div>
            <div class="font-display font-bold text-[24px] leading-tight mt-0.5">
              {{ store.accuracy?.b != null ? store.accuracy.b.toFixed(1) : '—' }}
            </div>
            <div class="text-[10px] font-mono-code uppercase tracking-wider text-[var(--muted)]">
              {{ store.t.review.accuracy }}
            </div>
            <div v-if="store.gameRating.b != null" class="mt-1">
              <span class="inline-block px-2 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--line)] font-mono-code text-[11px] font-semibold">
                ~{{ store.gameRating.b }}
              </span>
            </div>
          </div>
        </div>

        <!-- Progress bar while analyzing -->
        <div v-if="isAnalyzing" class="flex flex-col gap-2">
          <div class="h-2 rounded-full bg-[var(--surface-2)] border border-[var(--line)] overflow-hidden">
            <div
              class="h-full bg-[var(--accent)] transition-[width] duration-300"
              :style="{ width: `${progressPct}%` }"
            />
          </div>
          <div class="flex items-center justify-between text-[12px] font-mono-code text-[var(--muted)]">
            <span>{{ store.t.review.analyzingProgress }}: {{ done }} / {{ total }}</span>
            <span>{{ progressPct }}%</span>
          </div>
          <p v-if="store.engineState.failed" class="text-[12.5px] text-[var(--warn)]">
            {{ store.engineStatusText() }}
          </p>
          <p v-else class="text-[12.5px] text-[var(--muted)]">
            {{ store.engineState.ready ? `${store.engineStatusText()} ${store.t.review.analyzingBy}` : store.engineStatusText() }}
          </p>
          <div
            v-if="engineDlPct != null"
            class="h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden"
          >
            <div class="h-full bg-[var(--accent)]" :style="{ width: `${engineDlPct}%` }" />
          </div>
        </div>

        <!-- Summary prose & engine info with comfortable breathing room -->
        <div v-else-if="store.summaryText || store.reviewSourceLabel" class="flex flex-col gap-2.5">
          <p v-if="store.summaryText" class="text-[13.5px] leading-relaxed">
            <RichText :text="store.summaryText" />
          </p>
          <p v-if="store.reviewSourceLabel" class="text-[12px] text-[var(--muted)] font-mono-code">
            {{ store.reviewSourceLabel }}
          </p>
        </div>

        <button
          type="button"
          class="w-full py-2.5 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-semibold text-[13.5px] flex items-center justify-center gap-2 transition shadow-xs"
          @click="store.startGuidedReview()"
        >
          <Play class="w-4 h-4 fill-current" />
          <span>
            {{ store.guidedActive ? store.t.review.resumeGuided : store.t.review.startGuided }}
            <template v-if="store.keyMoments.length">
              ({{ store.t.review.momentsCount(store.keyMoments.length) }})
            </template>
          </span>
        </button>
      </div>

      <!-- Unified Eval Graph (consistent 84px height across both tabs!) -->
      <section class="shrink-0 flex flex-col gap-2">
        <h3 class="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-[var(--muted)] px-0.5">
          {{ store.t.review.evalGraphTitle }}
        </h3>
        <EvalGraph :height="84" />
      </section>

      <!-- Game Phases Breakdown -->
      <section v-if="store.phases.length" class="shrink-0 flex flex-col gap-2">
        <h3 class="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-[var(--muted)] px-0.5">
          {{ store.t.review.phasesTitle }}
        </h3>
        <div
          class="grid gap-2.5"
          :style="{ gridTemplateColumns: `repeat(${store.phases.length}, minmax(0, 1fr))` }"
        >
          <div
            v-for="ph in store.phases"
            :key="ph.phase"
            class="rounded-xl bg-[var(--surface)] border border-[var(--line)] p-3 text-center flex flex-col gap-1"
          >
            <div class="text-[11.5px] text-[var(--muted)] font-medium">{{ phaseTitle(ph.phase) }}</div>
            <div class="flex items-center justify-center gap-1.5 font-mono-code font-bold text-[13.5px]">
              <span :style="{ color: accColor(ph.w) }">{{ ph.w != null ? ph.w.toFixed(0) : '—' }}</span>
              <span class="text-[var(--line)]">/</span>
              <span :style="{ color: accColor(ph.b) }">{{ ph.b != null ? ph.b.toFixed(0) : '—' }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Move Classification Tally -->
      <section v-if="done > 0" class="shrink-0 flex flex-col gap-2">
        <h3 class="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-[var(--muted)] px-0.5">
          {{ store.t.review.tallyTitle }}
        </h3>
        <div class="rounded-xl bg-[var(--surface)] border border-[var(--line)] overflow-hidden">
          <div class="grid grid-cols-[3.5rem_1fr_3.5rem] items-center min-h-[32px] border-b border-[var(--line)] bg-[var(--surface-2)] text-[10.5px] font-mono-code uppercase text-[var(--muted)]">
            <span class="grid place-items-center" :title="whiteName">
              <span class="w-3 h-3 rounded-[3px] border" style="background: var(--ev-w); border-color: var(--line)" />
            </span>
            <span class="text-center">{{ store.t.review.whiteBlack }}</span>
            <span class="grid place-items-center" :title="blackName">
              <span class="w-3 h-3 rounded-[3px] border" style="background: var(--ev-b); border-color: var(--line)" />
            </span>
          </div>

          <div
            v-for="cls in TALLY_ORDER"
            :key="cls"
            class="grid grid-cols-[3.5rem_1fr_3.5rem] items-center min-h-[36px] border-b last:border-b-0 border-[var(--line)]"
          >
            <button
              type="button"
              class="py-1.5 text-center font-mono-code font-bold text-[14px] transition hover:bg-[var(--surface-2)]"
              :class="(store.tally.w[cls] || 0) ? `cls-text-${cls}` : 'text-[var(--muted)]/40 pointer-events-none font-normal'"
              @click="store.jumpToNextByClass('w', cls)"
            >
              {{ store.tally.w[cls] || 0 }}
            </button>
            <div class="flex items-center justify-center gap-2 text-[13px] font-medium">
              <MoveBadge :cls="cls" size="sm" />
              <span>{{ store.t.cls[cls].short }}</span>
            </div>
            <button
              type="button"
              class="py-1.5 text-center font-mono-code font-bold text-[14px] transition hover:bg-[var(--surface-2)]"
              :class="(store.tally.b[cls] || 0) ? `cls-text-${cls}` : 'text-[var(--muted)]/40 pointer-events-none font-normal'"
              @click="store.jumpToNextByClass('b', cls)"
            >
              {{ store.tally.b[cls] || 0 }}
            </button>
          </div>
        </div>
      </section>

      <!-- Key Moments list -->
      <section v-if="store.keyMoments.length" class="shrink-0 flex flex-col gap-2">
        <h3 class="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-[var(--muted)] px-0.5">
          {{ store.t.review.keyMomentsTitle }}
        </h3>
        <div class="flex flex-col gap-2">
          <button
            v-for="km in store.keyMoments"
            :key="km.node.id"
            type="button"
            class="w-full grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[var(--surface)] border text-left transition hover:border-[var(--accent)]"
            :class="km.node === store.cur ? 'border-[var(--accent)] bg-[var(--accent-soft)]/35' : 'border-[var(--line)]'"
            @click="store.go(km.node, { switchToAnalysis: true })"
          >
            <MoveBadge :cls="km.node.review!.cls" size="sm" />
            <span class="font-mono-code font-bold text-[13px] whitespace-nowrap inline-flex items-baseline">
              <span>{{ km.node.moveNo }}{{ km.node.color === 'w' ? '.' : '…' }}&nbsp;</span>
              <img
                v-if="splitFig(km.node.san).piece"
                :src="CBURNETT_SVG['w' + splitFig(km.node.san).piece]"
                class="w-[1.06em] h-[1.06em] -mb-[0.15em]"
              />
              <span>{{ splitFig(km.node.san).rest }}</span>
            </span>
            <span class="text-[12.5px] text-[var(--muted)] truncate">
              <RichText :text="generateCommentary(km.node, km.node.review!, store.lang).short" :interactive="false" />
            </span>
          </button>
        </div>
      </section>

      <footer class="text-[11.5px] text-[var(--muted)] leading-relaxed pt-1 pb-2">
        {{ store.t.footer }}
        <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noopener" class="underline ml-1">stockfish.js</a>
      </footer>
    </template>
  </div>
</template>
