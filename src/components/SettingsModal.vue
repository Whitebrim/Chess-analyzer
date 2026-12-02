<script setup lang="ts">
import { watch } from 'vue';
import { X, Copy, RefreshCw } from 'lucide-vue-next';
import type { BoardTheme, EnginePref, LangPref, PieceStyle, PresetKey, ThemePref } from '../core/types';
import { ENGINES } from '../services/engine';
import { useReviewStore } from '../stores/review';

const store = useReviewStore();

watch(
  () => store.settingsModalOpen,
  (open) => {
    if (open) store.refreshEngineCacheInfo();
  },
);

const langOptions: { value: LangPref; label: () => string }[] = [
  { value: 'auto', label: () => store.t.settings.langAuto },
  { value: 'ru', label: () => 'Русский' },
  { value: 'en', label: () => 'English' },
];

const themeOptions: { value: ThemePref; label: () => string }[] = [
  { value: 'system', label: () => store.t.settings.themeSystem },
  { value: 'light', label: () => store.t.settings.themeLight },
  { value: 'dark', label: () => store.t.settings.themeDark },
];

const boardOptions: { value: BoardTheme; l: string; d: string; label: () => string }[] = [
  { value: 'blue', l: '#dde5ec', d: '#87a0b6', label: () => store.t.settings.boardBlue },
  { value: 'green', l: '#ebecd0', d: '#739552', label: () => store.t.settings.boardGreen },
  { value: 'wood', l: '#f0d9b5', d: '#b58863', label: () => store.t.settings.boardWood },
  { value: 'slate', l: '#dee3e6', d: '#7e92a1', label: () => store.t.settings.boardSlate },
];

const pieceOptions: { value: PieceStyle; label: () => string }[] = [
  { value: 'cburnett', label: () => store.t.settings.pieceClassic },
  { value: 'neo', label: () => store.t.settings.pieceNeo },
];

const engineOptions: { value: EnginePref; label: () => string }[] = [
  { value: 'full', label: () => `${store.t.settings.engineFull} · ${ENGINES.full.mb} ${store.t.settings.mb}` },
  { value: 'lite', label: () => `${store.t.settings.engineLite} · ${ENGINES.lite.mb} ${store.t.settings.mb}` },
];

const presetOptions: { value: PresetKey; label: () => string; note: () => string }[] = [
  { value: 'fast', label: () => store.t.settings.presetFast, note: () => store.t.settings.presetFastNote },
  { value: 'normal', label: () => store.t.settings.presetNormal, note: () => store.t.settings.presetNormalNote },
  { value: 'deep', label: () => store.t.settings.presetDeep, note: () => store.t.settings.presetDeepNote },
];

function currentPresetNote() {
  return presetOptions.find((p) => p.value === store.settings.preset)?.note() || '';
}
</script>

<template>
  <div
    v-if="store.settingsModalOpen"
    class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    style="background: var(--scrim)"
    @click.self="store.settingsModalOpen = false"
  >
    <div
      class="w-full max-w-[560px] max-h-[90vh] overflow-y-auto thin-scroll bg-[var(--bg)] border border-[var(--line)] rounded-t-2xl sm:rounded-2xl shadow-2xl"
      role="dialog"
      aria-modal="true"
    >
      <div class="sticky top-0 z-10 bg-[var(--bg)] px-5 py-3.5 border-b border-[var(--line)] flex items-center justify-between">
        <h2 class="font-display font-bold text-[16px]">{{ store.t.settings.title }}</h2>
        <button
          type="button"
          class="w-9 h-9 rounded-lg grid place-items-center bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] transition"
          @click="store.settingsModalOpen = false"
        >
          <X class="w-4 h-4" />
        </button>
      </div>

      <div class="p-5 flex flex-col gap-6">
        <!-- Language (only here in Settings!) -->
        <section class="flex flex-col gap-2">
          <div class="text-[13px] font-semibold">{{ store.t.settings.language }}</div>
          <div class="grid grid-cols-3 rounded-[9px] border border-[var(--line)] overflow-hidden bg-[var(--surface)]">
            <button
              v-for="opt in langOptions"
              :key="opt.value"
              type="button"
              class="py-2 text-[13.5px] font-semibold border-r last:border-r-0 border-[var(--line)] transition"
              :class="store.settings.lang === opt.value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'hover:bg-[var(--surface-2)]'"
              @click="store.updateSetting('lang', opt.value)"
            >
              {{ opt.label() }}
            </button>
          </div>
        </section>

        <!-- Theme & Board -->
        <section class="pt-5 border-t border-[var(--line)] flex flex-col gap-4">
          <div class="flex flex-col gap-2">
            <div class="text-[13px] font-semibold">{{ store.t.settings.theme }}</div>
            <div class="grid grid-cols-3 rounded-[9px] border border-[var(--line)] overflow-hidden bg-[var(--surface)]">
              <button
                v-for="opt in themeOptions"
                :key="opt.value"
                type="button"
                class="py-2 text-[13.5px] font-semibold border-r last:border-r-0 border-[var(--line)] transition"
                :class="store.settings.theme === opt.value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'hover:bg-[var(--surface-2)]'"
                @click="store.updateSetting('theme', opt.value)"
              >
                {{ opt.label() }}
              </button>
            </div>
          </div>

          <div class="flex flex-col gap-2">
            <div class="text-[13px] font-semibold">{{ store.t.settings.boardTheme }}</div>
            <div class="grid grid-cols-4 gap-2">
              <button
                v-for="opt in boardOptions"
                :key="opt.value"
                type="button"
                class="p-2.5 rounded-[9px] border bg-[var(--surface)] flex flex-col items-center gap-1.5 text-[12px] font-semibold transition"
                :class="store.settings.boardTheme === opt.value ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]' : 'border-[var(--line)] hover:border-[var(--accent)]'"
                @click="store.updateSetting('boardTheme', opt.value)"
              >
                <span class="w-8 h-5 rounded overflow-hidden grid grid-cols-2 border border-black/15">
                  <span :style="{ background: opt.l }" />
                  <span :style="{ background: opt.d }" />
                </span>
                <span>{{ opt.label() }}</span>
              </button>
            </div>
          </div>

          <div class="flex flex-col gap-2">
            <div class="text-[13px] font-semibold">{{ store.t.settings.pieceStyle }}</div>
            <div class="grid grid-cols-2 rounded-[9px] border border-[var(--line)] overflow-hidden bg-[var(--surface)]">
              <button
                v-for="opt in pieceOptions"
                :key="opt.value"
                type="button"
                class="py-2 text-[13.5px] font-semibold border-r last:border-r-0 border-[var(--line)] transition"
                :class="store.settings.pieceStyle === opt.value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'hover:bg-[var(--surface-2)]'"
                @click="store.updateSetting('pieceStyle', opt.value)"
              >
                {{ opt.label() }}
              </button>
            </div>
          </div>

          <div class="flex flex-col gap-2.5 pt-1">
            <label class="flex items-center gap-2.5 text-[13.5px] cursor-pointer">
              <input
                type="checkbox"
                class="w-4 h-4 accent-[var(--accent)]"
                :checked="store.settings.sound"
                @change="store.updateSetting('sound', ($event.target as HTMLInputElement).checked)"
              />
              <span>{{ store.t.settings.soundToggle }}</span>
            </label>
            <label class="flex items-center gap-2.5 text-[13.5px] cursor-pointer">
              <input
                type="checkbox"
                class="w-4 h-4 accent-[var(--accent)]"
                :checked="store.settings.arrows"
                @change="store.updateSetting('arrows', ($event.target as HTMLInputElement).checked)"
              />
              <span>{{ store.t.settings.arrowsToggle }}</span>
            </label>
          </div>
        </section>

        <!-- Engine & Depth -->
        <section class="pt-5 border-t border-[var(--line)] flex flex-col gap-4">
          <div class="flex flex-col gap-2">
            <div class="text-[13px] font-semibold">{{ store.t.settings.engineTitle }}</div>
            <div class="grid grid-cols-2 rounded-[9px] border border-[var(--line)] overflow-hidden bg-[var(--surface)]">
              <button
                v-for="opt in engineOptions"
                :key="opt.value"
                type="button"
                class="py-2 text-[13px] font-semibold border-r last:border-r-0 border-[var(--line)] transition"
                :class="store.settings.engine === opt.value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'hover:bg-[var(--surface-2)]'"
                @click="store.updateSetting('engine', opt.value)"
              >
                {{ opt.label() }}
              </button>
            </div>
            <p class="text-[12.5px] leading-relaxed text-[var(--muted)]">
              {{ store.t.settings.engineNote }}
              <button
                v-if="store.engineCache && store.settings.engine !== 'full'"
                type="button"
                class="text-[var(--accent)] underline font-semibold ml-1"
                @click="store.clearFullEngineCache()"
              >
                {{ store.t.settings.dropCache }} ({{ Math.round(store.engineCache.size / 1e6) }} {{ store.t.settings.mb }})
              </button>
            </p>
            <p class="text-[12.5px] text-[var(--muted)]">
              {{ store.t.settings.engineRunning }}: <b class="text-[var(--ink)]">{{ store.engineStatusText() }}</b>
            </p>
            <p
              v-if="store.engineState.fellBack && store.settings.engine === 'full' && store.engineState.kind !== 'full'"
              class="text-[12.5px] text-[var(--warn)]"
            >
              {{ store.t.settings.engineFellBack }}
            </p>
          </div>

          <div class="flex flex-col gap-2">
            <div class="text-[13px] font-semibold">{{ store.t.settings.depthTitle }}</div>
            <div class="grid grid-cols-3 rounded-[9px] border border-[var(--line)] overflow-hidden bg-[var(--surface)]">
              <button
                v-for="opt in presetOptions"
                :key="opt.value"
                type="button"
                class="py-2 text-[13.5px] font-semibold border-r last:border-r-0 border-[var(--line)] transition"
                :class="store.settings.preset === opt.value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'hover:bg-[var(--surface-2)]'"
                @click="store.updateSetting('preset', opt.value)"
              >
                {{ opt.label() }}
              </button>
            </div>
            <p class="text-[12.5px] leading-relaxed text-[var(--muted)]">
              {{ currentPresetNote() }} {{ store.t.settings.depthHint }}
            </p>
            <div v-if="store.gameNodes.length">
              <button
                type="button"
                class="px-3.5 py-2 rounded-lg bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition"
                @click="store.reanalyzeCurrentGame(); store.settingsModalOpen = false"
              >
                <RefreshCw class="w-3.5 h-3.5" />
                <span>{{ store.t.settings.reanalyzeBtn }}</span>
              </button>
            </div>
          </div>
        </section>

        <!-- Nickname & Export -->
        <section class="pt-5 border-t border-[var(--line)] flex flex-col gap-3.5">
          <div class="flex flex-col gap-1.5">
            <label class="block text-[13px] font-semibold" for="nick-field">{{ store.t.settings.nickLabel }}</label>
            <input
              id="nick-field"
              type="text"
              autocomplete="off"
              spellcheck="false"
              :value="store.settings.nick"
              :placeholder="store.t.settings.nickPlaceholder"
              class="w-full rounded-[9px] bg-[var(--surface)] border border-[var(--line)] px-3 py-2 text-[14px] focus:outline-none focus:border-[var(--accent)]"
              @change="store.updateSetting('nick', ($event.target as HTMLInputElement).value.trim())"
            />
            <p class="text-[12.5px] text-[var(--muted)]">{{ store.t.settings.nickHint }}</p>
          </div>

          <div class="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              class="px-3.5 py-2 rounded-lg bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] text-[13px] font-semibold inline-flex items-center gap-1.5 transition"
              @click="store.copyFullPgn()"
            >
              <Copy class="w-3.5 h-3.5" />
              <span>{{ store.t.settings.copyAnnotatedPgn }}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
