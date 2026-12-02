<script setup lang="ts">
import { ChevronLeft, ChevronRight, X } from 'lucide-vue-next';
import { useReviewStore } from '../stores/review';
import CoachCard from './CoachCard.vue';
import EngineLines from './EngineLines.vue';
import EvalGraph from './EvalGraph.vue';
import MoveList from './MoveList.vue';

const store = useReviewStore();
</script>

<template>
  <div class="flex-1 min-h-0 flex flex-col gap-3">
    <!-- Guided Review Stepper Banner -->
    <div
      v-if="store.guidedActive && store.keyMoments.length"
      class="rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/40 px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0"
    >
      <div class="text-[13px] font-semibold text-[var(--accent)]">
        {{ store.t.coach.guidedTitle }} · {{ store.guidedIndex + 1 }} / {{ store.keyMoments.length }}
      </div>
      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class="px-2.5 py-1 rounded-lg text-[12px] font-semibold bg-[var(--surface)] border border-[var(--line)] disabled:opacity-40 inline-flex items-center gap-0.5 hover:border-[var(--accent)] transition"
          :disabled="store.guidedIndex <= 0"
          @click="store.prevGuidedMoment()"
        >
          <ChevronLeft class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">{{ store.t.coach.guidedPrev }}</span>
        </button>
        <button
          type="button"
          class="px-2.5 py-1 rounded-lg text-[12px] font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] inline-flex items-center gap-0.5 transition"
          @click="store.nextGuidedMoment()"
        >
          <span>
            {{ store.guidedIndex >= store.keyMoments.length - 1 ? store.t.coach.guidedExit : store.t.coach.guidedNext }}
          </span>
          <ChevronRight v-if="store.guidedIndex < store.keyMoments.length - 1" class="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          class="p-1 rounded-md text-[var(--muted)] hover:text-[var(--ink)] transition"
          :title="store.t.coach.guidedExit"
          @click="store.exitGuidedReview()"
        >
          <X class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>

    <CoachCard class="shrink-0" />
    <EngineLines class="shrink-0" />
    <!-- Unified 84px height matching ReviewTab -->
    <EvalGraph v-if="store.gameNodes.length" :height="84" class="shrink-0" />
    <MoveList />
  </div>
</template>
