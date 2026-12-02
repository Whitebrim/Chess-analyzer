<script setup lang="ts">
import { computed } from 'vue';
import {
  SkipBack,
  ChevronLeft,
  ChevronRight,
  SkipForward,
  Cpu,
  ArrowUpDown,
  Volume2,
  VolumeX,
} from 'lucide-vue-next';
import { useReviewStore } from '../stores/review';

const store = useReviewStore();

const atStart = computed(() => {
  void store.version;
  if (store.playback) return store.playback.index <= 0;
  return !store.cur?.parent;
});

const atEnd = computed(() => {
  void store.version;
  if (store.playback) return store.playback.index >= store.playback.steps.length;
  return !store.cur?.children.length;
});
</script>

<template>
  <nav
    class="grid grid-cols-[1fr_1fr_1.4fr_1fr_1fr_1fr_1fr] gap-1.5 shrink-0"
    :aria-label="store.t.moves.title"
  >
    <button
      type="button"
      class="h-[42px] rounded-[9px] grid place-items-center bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] disabled:opacity-35 transition"
      :disabled="atStart"
      :title="store.t.nav.first"
      :aria-label="store.t.nav.first"
      @click="store.goFirst()"
    >
      <SkipBack class="w-[18px] h-[18px]" />
    </button>

    <button
      type="button"
      class="h-[42px] rounded-[9px] grid place-items-center bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] disabled:opacity-35 transition"
      :disabled="atStart"
      :title="store.t.nav.prev"
      :aria-label="store.t.nav.prev"
      @click="store.goPrev()"
    >
      <ChevronLeft class="w-5 h-5" />
    </button>

    <button
      type="button"
      class="h-[42px] rounded-[9px] grid place-items-center bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] disabled:opacity-35 transition shadow-xs"
      :disabled="atEnd"
      :title="store.t.nav.next"
      :aria-label="store.t.nav.next"
      @click="store.goNext()"
    >
      <ChevronRight class="w-5 h-5" />
    </button>

    <button
      type="button"
      class="h-[42px] rounded-[9px] grid place-items-center bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] disabled:opacity-35 transition"
      :disabled="atEnd"
      :title="store.t.nav.last"
      :aria-label="store.t.nav.last"
      @click="store.goLast()"
    >
      <SkipForward class="w-[18px] h-[18px]" />
    </button>

    <button
      type="button"
      class="h-[42px] rounded-[9px] grid place-items-center border transition"
      :class="
        store.settings.lines
          ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]'
          : 'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--accent)]'
      "
      :aria-pressed="store.settings.lines"
      :title="store.t.nav.lines"
      :aria-label="store.t.nav.lines"
      @click="store.updateSetting('lines', !store.settings.lines)"
    >
      <Cpu class="w-[18px] h-[18px]" />
    </button>

    <button
      type="button"
      class="h-[42px] rounded-[9px] grid place-items-center bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] transition"
      :title="store.t.nav.flip"
      :aria-label="store.t.nav.flip"
      @click="store.flip = !store.flip"
    >
      <ArrowUpDown class="w-[18px] h-[18px]" />
    </button>

    <button
      type="button"
      class="h-[42px] rounded-[9px] grid place-items-center border transition"
      :class="
        store.settings.sound
          ? 'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--accent)]'
          : 'bg-[var(--surface-2)] text-[var(--muted)] border-[var(--line)]'
      "
      :title="store.t.nav.sound"
      :aria-label="store.t.nav.sound"
      @click="store.updateSetting('sound', !store.settings.sound)"
    >
      <Volume2 v-if="store.settings.sound" class="w-[18px] h-[18px]" />
      <VolumeX v-else class="w-[18px] h-[18px]" />
    </button>
  </nav>
</template>
