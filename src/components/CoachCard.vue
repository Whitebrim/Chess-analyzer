<script setup lang="ts">
import { computed } from 'vue';
import { Chess } from 'chess.js';
import {
  Play,
  Sparkles,
  Star,
  RotateCcw,
  ArrowLeft,
  Trash2,
  Pause,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-vue-next';
import { generateCommentary } from '../core/commentary';
import { openingAt, openingLabel } from '../core/openings';
import { fmtEvalWhite, uciToMove, whiteCp, winPct } from '../core/utils';
import { CBURNETT_SVG } from '../assets/pieces';
import { useReviewStore } from '../stores/review';
import MoveBadge from './MoveBadge.vue';
import RichText from './RichText.vue';

const store = useReviewStore();

const node = computed(() => {
  void store.version;
  return store.cur;
});

const review = computed(() => {
  void store.version;
  return node.value?.review || null;
});

const commentary = computed(() => {
  if (!node.value || !review.value) return null;
  return generateCommentary(node.value, review.value, store.lang);
});

const evalInfo = computed(() => {
  void store.version;
  const n = node.value;
  if (!n) return { text: '…', whiteAhead: true };
  const ev = store.displayEval(n);
  if (!ev || !ev.lines.length) return { text: '…', whiteAhead: true };
  return {
    text: fmtEvalWhite(ev.lines[0], n.turn),
    whiteAhead: winPct(whiteCp(ev.lines[0], n.turn)) >= 50,
  };
});

const bookOpening = computed(() => {
  if (!node.value || review.value?.cls !== 'book' || !store.book) return null;
  return openingAt(node.value, store.book);
});

function splitFig(san: string): { piece: string | null; rest: string } {
  const m = /^([KQRBN])(.*)$/.exec(san);
  return m ? { piece: m[1], rest: m[2] } : { piece: null, rest: san };
}

function movePrefix(n: { moveNo: number; color: string | null }): string {
  return `${n.moveNo}${n.color === 'w' ? '.' : '…'}`;
}

const bestLineButtons = computed(() => {
  const n = node.value;
  const rv = review.value;
  if (!n?.parent || !rv || !rv.best.pv.length) return [];
  if (rv.cls === 'forced' || rv.facts.isMate) return [];
  let c: Chess;
  try {
    c = new Chess(n.parent.fen);
  } catch {
    return [];
  }
  const items: { idx: number; prefix: string; san: string; piece: string | null; rest: string }[] = [];
  for (let i = 0; i < Math.min(rv.best.pv.length, 7); i++) {
    const color = c.turn();
    const no = c.fen().split(' ')[5];
    try {
      const m = c.move(uciToMove(rv.best.pv[i]));
      const fig = splitFig(m.san);
      items.push({
        idx: i,
        prefix: color === 'w' ? `${no}.` : i === 0 ? `${no}…` : '',
        san: m.san,
        piece: fig.piece,
        rest: fig.rest,
      });
    } catch {
      break;
    }
  }
  return items;
});

const canShowPunishment = computed(() => {
  const rv = review.value;
  if (!rv || !rv.reply.pv.length) return false;
  return ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(rv.cls);
});

const canShowIdea = computed(() => {
  const rv = review.value;
  if (!rv) return false;
  return (rv.cls === 'brilliant' || rv.cls === 'great') && (rv.reply.pv.length > 0 || !!rv.sacrifice?.captureUci);
});

const canShowBest = computed(() => {
  const rv = review.value;
  const n = node.value;
  if (!rv || !n) return false;
  return !!rv.best.uci && rv.best.uci !== n.uci && !['book', 'forced'].includes(rv.cls);
});

const canRetry = computed(() => {
  const rv = review.value;
  return !!rv && ['inaccuracy', 'mistake', 'miss', 'blunder', 'good'].includes(rv.cls);
});

const isVariation = computed(() => {
  const n = node.value;
  return !!n && !!n.parent && !n.game && store.gameNodes.length > 0;
});

const isFreeMove = computed(() => {
  const n = node.value;
  return !!n && !!n.parent && !n.game && store.gameNodes.length === 0;
});

const playbackTitle = computed(() => {
  const pb = store.playback;
  if (!pb) return '';
  if (pb.kind === 'punishment') return store.t.coach.playbackPunishment;
  if (pb.kind === 'idea') return store.t.coach.playbackIdea;
  return store.t.coach.playbackBest;
});
</script>

<template>
  <div class="rounded-xl bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-3">
    <!-- Active Animated Playback Banner -->
    <template v-if="store.playback">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span
            class="w-2.5 h-2.5 rounded-full shrink-0"
            :style="{
              background:
                store.playback.kind === 'punishment'
                  ? 'var(--c-blunder)'
                  : store.playback.kind === 'idea'
                    ? 'var(--c-brilliant)'
                    : 'var(--c-best)',
            }"
          />
          <span class="font-semibold text-[14px] truncate">{{ playbackTitle }}</span>
          <span v-if="!store.playback.computing" class="text-[12px] font-mono-code text-[var(--muted)]">
            {{ store.playback.index }}/{{ store.playback.steps.length }}
          </span>
        </div>
        <button
          type="button"
          class="px-2.5 py-1 rounded-lg text-[12px] font-semibold bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] transition"
          @click="store.stopPlayback()"
        >
          {{ store.t.coach.playbackExit }}
        </button>
      </div>

      <div v-if="store.playback.computing" class="flex items-center gap-2 text-[13px] text-[var(--muted)] py-1">
        <span class="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse-dot" />
        <span>{{ store.t.coach.playbackComputing }}</span>
      </div>
      <template v-else>
        <div class="flex flex-wrap gap-1.5 font-mono-code text-[12.5px]">
          <button
            v-for="(st, i) in store.playback.steps"
            :key="i"
            type="button"
            class="px-2 py-0.5 rounded-md transition"
            :class="
              store.playback.index === i + 1
                ? 'bg-[var(--accent)] text-[var(--on-accent)] font-bold'
                : 'bg-[var(--surface-2)] hover:bg-[var(--accent-soft)]'
            "
            @click="store.stepPlayback(i + 1 - store.playback.index)"
          >
            <span v-if="st.color === 'w' || i === 0" class="opacity-70 mr-0.5">
              {{ st.moveNo }}{{ st.color === 'w' ? '.' : '…' }}
            </span>
            <span>{{ st.san }}</span>
          </button>
        </div>

        <div class="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            class="px-2.5 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] disabled:opacity-40 transition"
            :disabled="store.playback.index <= 0"
            @click="store.stepPlayback(-1)"
          >
            <ChevronLeft class="w-4 h-4" />
          </button>
          <button
            type="button"
            class="px-3.5 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-semibold text-[12.5px] inline-flex items-center gap-1.5 transition"
            @click="store.togglePlaybackPlay()"
          >
            <Pause v-if="store.playback.playing" class="w-3.5 h-3.5" />
            <Play v-else class="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            class="px-2.5 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] disabled:opacity-40 transition"
            :disabled="store.playback.index >= store.playback.steps.length"
            @click="store.stepPlayback(1)"
          >
            <ChevronRight class="w-4 h-4" />
          </button>
          <button
            type="button"
            class="ml-auto px-2.5 py-1.5 rounded-lg text-[12px] font-semibold bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] inline-flex items-center gap-1 transition"
            @click="store.commitPlaybackToTree()"
          >
            <Plus class="w-3.5 h-3.5" />
            <span>{{ store.t.coach.playbackToTree }}</span>
          </button>
        </div>
      </template>
    </template>

    <!-- Retry challenge mode -->
    <template v-else-if="store.retryNode && store.retryNode === node && store.retryOriginal">
      <div class="flex items-center gap-2">
        <span class="font-mono-code font-bold text-[15px]">
          {{ movePrefix(store.retryOriginal) }}
        </span>
        <span class="font-semibold text-[15px]">{{ store.t.coach.yourMove }}</span>
      </div>
      <p class="text-[13.5px] leading-relaxed">
        {{ store.t.coach.retryPrompt }}
        <span class="font-mono-code font-bold">{{ movePrefix(store.retryOriginal) }}{{ store.retryOriginal.san }}</span>.
      </p>
      <div>
        <button
          type="button"
          class="px-3 py-1.5 rounded-lg text-[13px] font-semibold border border-[var(--line)] hover:bg-[var(--surface-2)] transition"
          @click="store.cancelRetry()"
        >
          {{ store.t.coach.cancel }}
        </button>
      </div>
    </template>

    <!-- Root position -->
    <template v-else-if="!node || !node.parent">
      <p v-if="!store.gameNodes.length" class="text-[13.5px] leading-relaxed text-[var(--muted)]">
        {{ store.t.review.freeBoardIntro }}
      </p>
      <div v-else class="flex flex-col gap-3">
        <p class="text-[13.5px] leading-relaxed">
          <RichText v-if="store.summaryText" :text="store.summaryText" />
          <span v-else class="text-[var(--muted)]">
            {{ store.t.review.analyzingProgress }}: {{ store.reviewDone }}/{{ store.reviewTotal }}
          </span>
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class="px-3.5 py-1.5 rounded-lg text-[13px] font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] inline-flex items-center gap-1.5 transition"
            @click="store.startGuidedReview()"
          >
            <Play class="w-3.5 h-3.5 fill-current" />
            <span>{{ store.t.review.startGuided }}</span>
          </button>
          <button
            type="button"
            class="px-3.5 py-1.5 rounded-lg text-[13px] font-semibold bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] transition"
            @click="store.activeTab = 'review'"
          >
            {{ store.t.tabs.review }}
          </button>
        </div>
      </div>
    </template>

    <!-- Waiting for move evaluation -->
    <template v-else-if="!review">
      <div class="flex items-center gap-2">
        <span class="font-mono-code font-bold text-[16px] inline-flex items-baseline">
          <span>{{ movePrefix(node) }}&nbsp;</span>
          <img
            v-if="splitFig(node.san).piece"
            :src="CBURNETT_SVG['w' + splitFig(node.san).piece]"
            class="w-[1.1em] h-[1.1em] -mb-[0.18em]"
          />
          <span>{{ splitFig(node.san).rest }}</span>
        </span>
        <span
          v-if="isVariation"
          class="text-[10.5px] font-mono-code font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)]"
        >
          {{ store.t.coach.variationChip }}
        </span>
        <span
          class="ml-auto font-mono-code font-bold text-[12.5px] px-2 py-0.5 rounded-md border"
          :style="
            evalInfo.whiteAhead
              ? { background: 'var(--ev-w)', color: 'var(--ev-w-ink)', borderColor: 'var(--line)' }
              : { background: 'var(--ev-b)', color: 'var(--ev-b-ink)', borderColor: 'transparent' }
          "
        >
          {{ evalInfo.text }}
        </span>
      </div>
      <p class="text-[13.5px] text-[var(--muted)] flex items-center gap-2">
        <span
          v-if="store.engineState.ready && !store.engineState.failed"
          class="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse-dot"
        />
        <span>
          {{
            store.engineState.failed
              ? store.t.coach.engineUnavailable
              : store.engineState.ready
                ? store.t.coach.evaluating
                : store.engineStatusText()
          }}
        </span>
      </p>
      <div v-if="isVariation || isFreeMove" class="flex flex-wrap gap-2">
        <button
          v-if="isVariation"
          type="button"
          class="px-2.5 py-1.5 rounded-lg text-[12.5px] font-semibold bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] inline-flex items-center gap-1 transition"
          @click="store.jumpToGameMainline()"
        >
          <ArrowLeft class="w-3.5 h-3.5" /> {{ store.t.coach.backToGame }}
        </button>
        <button
          type="button"
          class="px-2.5 py-1.5 rounded-lg text-[12.5px] font-semibold bg-[var(--surface-2)] border border-[var(--line)] text-[var(--warn)] inline-flex items-center gap-1 transition"
          @click="store.deleteBranch(node)"
        >
          <Trash2 class="w-3.5 h-3.5" /> {{ store.t.coach.deleteFromHere }}
        </button>
      </div>
    </template>

    <!-- Evaluated Move Coach Card -->
    <template v-else>
      <div class="flex items-center gap-2 flex-wrap">
        <MoveBadge :cls="review.cls" size="md" />
        <span class="font-mono-code font-bold text-[16px] inline-flex items-baseline">
          <span>{{ movePrefix(node) }}&nbsp;</span>
          <img
            v-if="splitFig(node.san).piece"
            :src="CBURNETT_SVG['w' + splitFig(node.san).piece]"
            class="w-[1.1em] h-[1.1em] -mb-[0.18em]"
          />
          <span>{{ splitFig(node.san).rest }}</span>
        </span>
        <span class="font-semibold text-[14px]" :class="`cls-text-${review.cls}`">
          {{ store.t.cls[review.cls].label }}
        </span>
        <span
          v-if="isVariation"
          class="text-[10.5px] font-mono-code font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)]"
        >
          {{ store.t.coach.variationChip }}
        </span>
        <span
          class="ml-auto font-mono-code font-bold text-[12.5px] px-2 py-0.5 rounded-md border"
          :style="
            evalInfo.whiteAhead
              ? { background: 'var(--ev-w)', color: 'var(--ev-w-ink)', borderColor: 'var(--line)' }
              : { background: 'var(--ev-b)', color: 'var(--ev-b-ink)', borderColor: 'transparent' }
          "
        >
          {{ evalInfo.text }}
        </span>
      </div>

      <p v-if="commentary" class="text-[13.5px] leading-relaxed">
        <RichText :text="commentary.text" />
      </p>

      <p v-if="bookOpening" class="text-[12.5px] text-[var(--muted)] flex items-baseline gap-1.5">
        <span class="font-mono-code font-bold text-[11px] cls-text-book">{{ bookOpening.eco }}</span>
        <span>{{ openingLabel(bookOpening, store.lang) }}</span>
      </p>

      <p v-if="node.comment" class="text-[12.5px] text-[var(--muted)] border-l-2 border-[var(--line)] pl-2.5">
        {{ node.comment }}
      </p>

      <!-- Action buttons -->
      <div
        v-if="canShowPunishment || canShowIdea || canShowBest || canRetry || isVariation || isFreeMove"
        class="flex flex-wrap gap-2"
      >
        <button
          v-if="canShowPunishment"
          type="button"
          class="px-3 py-1.5 rounded-lg text-[12.5px] font-semibold text-white inline-flex items-center gap-1.5 hover:opacity-90 transition shadow-xs"
          style="background: var(--c-blunder)"
          @click="store.startPlayback('punishment')"
        >
          <Play class="w-3.5 h-3.5 fill-current" />
          <span>{{ store.t.coach.showPunishment }}</span>
        </button>

        <button
          v-if="canShowIdea"
          type="button"
          class="px-3 py-1.5 rounded-lg text-[12.5px] font-semibold text-white inline-flex items-center gap-1.5 hover:opacity-90 transition shadow-xs"
          style="background: var(--c-brilliant)"
          @click="store.startPlayback('idea')"
        >
          <Sparkles class="w-3.5 h-3.5" />
          <span>{{ store.t.coach.showIdea }}</span>
        </button>

        <button
          v-if="canShowBest"
          type="button"
          class="px-3 py-1.5 rounded-lg text-[12.5px] font-semibold bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center gap-1.5 hover:opacity-85 transition"
          @click="store.startPlayback('best')"
        >
          <Star class="w-3.5 h-3.5" />
          <span>{{ store.t.coach.showBest }}</span>
        </button>

        <button
          v-if="canRetry"
          type="button"
          class="px-3 py-1.5 rounded-lg text-[12.5px] font-semibold bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] inline-flex items-center gap-1.5 transition"
          @click="store.startRetry()"
        >
          <RotateCcw class="w-3.5 h-3.5" />
          <span>{{ store.t.coach.findYourself }}</span>
        </button>

        <button
          v-if="isVariation"
          type="button"
          class="px-3 py-1.5 rounded-lg text-[12.5px] font-semibold bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] inline-flex items-center gap-1 transition"
          @click="store.jumpToGameMainline()"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          <span>{{ store.t.coach.backToGame }}</span>
        </button>

        <button
          v-if="isVariation || isFreeMove"
          type="button"
          class="px-3 py-1.5 rounded-lg text-[12.5px] font-semibold bg-[var(--surface-2)] border border-[var(--line)] text-[var(--warn)] inline-flex items-center gap-1 transition"
          @click="store.deleteBranch(node)"
        >
          <Trash2 class="w-3.5 h-3.5" />
          <span>{{ store.t.coach.deleteFromHere }}</span>
        </button>
      </div>

      <!-- Clickable Best PV line -->
      <div v-if="bestLineButtons.length" class="pt-3 border-t border-[var(--line)] flex flex-col gap-1.5">
        <div class="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-[var(--muted)]">
          <template v-if="review.best.uci === node.uci">{{ store.t.coach.engineLine }}</template>
          <template v-else>
            {{ store.t.coach.betterWas }}
            <button
              type="button"
              class="text-[var(--accent)] hover:underline normal-case tracking-normal font-bold ml-1"
              @click="store.playPvLine(node.parent!.fen, review.best.pv, 0)"
            >
              {{ movePrefix(node) }}{{ review.best.san }}
            </button>
          </template>
        </div>
        <div class="flex flex-wrap items-baseline gap-x-0.5 gap-y-0.5">
          <template v-for="item in bestLineButtons" :key="item.idx">
            <span v-if="item.prefix" class="text-[11.5px] font-mono-code text-[var(--muted)] ml-1 first:ml-0">
              {{ item.prefix }}
            </span>
            <button
              type="button"
              class="px-1.5 py-0.5 rounded font-mono-code font-bold text-[12.5px] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] inline-flex items-baseline transition"
              @click="store.playPvLine(node.parent!.fen, review.best.pv, item.idx)"
            >
              <img
                v-if="item.piece"
                :src="CBURNETT_SVG['w' + item.piece]"
                class="w-[1.08em] h-[1.08em] -mb-[0.16em]"
              />
              <span>{{ item.rest }}</span>
            </button>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>
