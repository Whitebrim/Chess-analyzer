<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue';
import { FolderOpen, GraduationCap, Settings, BarChart3, Swords } from 'lucide-vue-next';
import { openingLabel } from './core/openings';
import { playerName, START_FEN } from './core/utils';
import { useReviewStore } from './stores/review';
import { useLessonsStore } from './stores/lessons';
import ChessBoard from './components/ChessBoard.vue';
import EvalBar from './components/EvalBar.vue';
import PlayerBar from './components/PlayerBar.vue';
import ReviewTab from './components/ReviewTab.vue';
import AnalysisTab from './components/AnalysisTab.vue';
import NavBar from './components/NavBar.vue';
import LessonsView from './components/LessonsView.vue';
import GamesModal from './components/GamesModal.vue';
import SettingsModal from './components/SettingsModal.vue';
import PositionEditorModal from './components/PositionEditorModal.vue';

const store = useReviewStore();
const lessons = useLessonsStore();

function onReviewBtnClick() {
  if (lessons.appMode === 'lessons') {
    lessons.exitLessons();
  } else {
    store.gamesModalOpen = true;
  }
}

function onLessonsBtnClick() {
  if (lessons.appMode === 'lessons') {
    lessons.openCatalog();
  } else {
    lessons.appMode = 'lessons';
  }
}

const topColor = computed(() => (store.flip ? 'w' : 'b'));
const botColor = computed(() => (store.flip ? 'b' : 'w'));

const headerTitle = computed(() => {
  void store.version;
  const g = store.game;
  if (!g) return store.t.appName;
  const H = g.headers;
  const free =
    !store.gameNodes.length &&
    !['White', 'Black'].some((k) => H[k] && !['?', 'Белые', 'Чёрные', 'White', 'Black'].includes(H[k]));
  if (free) {
    return g.root.fen === START_FEN ? store.t.header.freeAnalysis : store.t.header.positionAnalysis;
  }
  const res = (H.Result || '*').replace('1/2-1/2', '½–½').replace('-', '–');
  return `${playerName(H, 'w', store.lang)} ${res === '*' ? '·' : res} ${playerName(H, 'b', store.lang)}`;
});

const headerMeta = computed(() => {
  void store.version;
  const g = store.game;
  if (!g) return '';
  const H = g.headers;
  const date = (H.Date || H.UTCDate || '')
    .replace(/\?+/g, '')
    .replace(/^(\d{4})[.-](\d{2})[.-](\d{2})$/, '$3.$2.$1');
  const tc =
    H.TimeControl && /^\d+(\+\d+)?$/.test(H.TimeControl)
      ? (() => {
          const [b, inc] = H.TimeControl.split('+');
          return `${Math.round(+b / 60)}${inc ? '+' + inc : ''} ${store.t.header.minSuffix}`;
        })()
      : '';
  const op = store.currentOpening ? openingLabel(store.currentOpening, store.lang) : '';
  const parts = [date, tc, op].filter(Boolean);
  if (g.id === 'sample') parts.unshift(store.t.header.sampleTag);
  else if (!store.gameNodes.length && g.root.fen !== START_FEN) {
    parts.push(g.root.turn === 'w' ? store.t.header.whiteToMove : store.t.header.blackToMove);
  }
  return parts.join(' · ');
});

const analyzingPct = computed(() => {
  if (!store.reviewTotal || store.reviewDone >= store.reviewTotal) return null;
  return Math.round((store.reviewDone / store.reviewTotal) * 100);
});

function imageFromTransfer(list: DataTransferItemList | FileList | null | undefined): File | null {
  if (!list) return null;
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if ('kind' in it && it.kind === 'file' && it.type?.startsWith('image/')) {
      return it.getAsFile();
    }
    if (it instanceof File && it.type.startsWith('image/')) {
      return it;
    }
  }
  return null;
}

function onKeyDown(e: KeyboardEvent) {
  if (store.editorModalOpen) {
    if (e.key === 'Escape') store.editorModalOpen = false;
    return;
  }
  if (store.gamesModalOpen) {
    if (e.key === 'Escape') store.gamesModalOpen = false;
    return;
  }
  if (store.settingsModalOpen) {
    if (e.key === 'Escape') store.settingsModalOpen = false;
    return;
  }
  const target = e.target as HTMLElement | null;
  if (target?.closest('input, textarea, select')) return;

  if (lessons.appMode === 'lessons') {
    if (lessons.activeView === 'endgame' && lessons.endgameMode === 'demo') {
      if (e.key === 'ArrowRight') {
        lessons.setDemoStep(lessons.demoIdx + 1);
        e.preventDefault();
      } else if (e.key === 'ArrowLeft') {
        lessons.setDemoStep(lessons.demoIdx - 1);
        e.preventDefault();
      } else if (e.key === 'Home') {
        lessons.setDemoStep(0);
        e.preventDefault();
      } else if (e.key === 'End' && lessons.currentEndgame) {
        lessons.setDemoStep(lessons.currentEndgame.demoSteps.length);
        e.preventDefault();
      }
    }
    return;
  }

  if (e.key === 'Escape' && store.playback) {
    store.stopPlayback();
    e.preventDefault();
  } else if (e.key === 'ArrowRight') {
    store.goNext();
    e.preventDefault();
  } else if (e.key === 'ArrowLeft') {
    store.goPrev();
    e.preventDefault();
  } else if (e.key === 'ArrowUp' || e.key === 'Home') {
    store.goFirst();
    e.preventDefault();
  } else if (e.key === 'ArrowDown' || e.key === 'End') {
    store.goLast();
    e.preventDefault();
  } else if (e.key === 'f' || e.key === 'F') {
    store.flip = !store.flip;
  } else if (e.key === 'l' || e.key === 'L') {
    store.updateSetting('lines', !store.settings.lines);
  }
}

function onPaste(e: ClipboardEvent) {
  const cd = e.clipboardData;
  const target = e.target as HTMLElement | null;
  if (!cd) return;
  if (target?.closest('input, textarea') && Array.from(cd.types).includes('text/plain')) return;
  const img = imageFromTransfer(cd.items);
  if (!img) return;
  e.preventDefault();
  store.openEditorWithShot(img);
}

function onDragOver(e: DragEvent) {
  if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
    e.preventDefault();
  }
}

function onDrop(e: DragEvent) {
  const img = imageFromTransfer(e.dataTransfer?.items) || imageFromTransfer(e.dataTransfer?.files);
  if (!img) return;
  e.preventDefault();
  store.openEditorWithShot(img);
}

onMounted(() => {
  store.init();
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('paste', onPaste);
  window.addEventListener('dragover', onDragOver);
  window.addEventListener('drop', onDrop);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('paste', onPaste);
  window.removeEventListener('dragover', onDragOver);
  window.removeEventListener('drop', onDrop);
});
</script>

<template>
  <!-- Unified centered container: header & controls stay aligned with content width -->
  <div class="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-[var(--bg)] text-[var(--ink)]">
    <!-- Compact Top Bar aligned pixel-perfect to the exact same content width -->
    <header class="h-13 shrink-0 border-b border-[var(--line)] bg-[var(--surface)] z-30">
      <div class="h-full w-full max-w-[640px] lg:w-[var(--stage-w)] lg:max-w-none mx-auto px-3 sm:px-5 lg:px-0 flex items-center justify-between gap-4">
        <div class="flex items-center gap-3 min-w-0">
          <span class="font-display font-bold text-[14px] sm:text-[15px] tracking-tight shrink-0 text-[var(--accent)]">
            {{ store.t.appName }}
          </span>
          <template v-if="lessons.appMode === 'review'">
            <span class="hidden sm:inline text-[var(--line)]">|</span>
            <div class="hidden sm:flex items-baseline gap-2 min-w-0">
              <span class="font-semibold text-[13.5px] truncate">{{ headerTitle }}</span>
              <span v-if="headerMeta" class="hidden xl:inline text-[12px] text-[var(--muted)] truncate">
                · {{ headerMeta }}
              </span>
            </div>
          </template>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            class="px-3 py-1.5 rounded-lg font-semibold text-[13px] inline-flex items-center gap-1.5 transition border"
            :class="
              lessons.appMode === 'review'
                ? 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] border-[var(--accent)] text-[var(--on-accent)]'
                : 'bg-[var(--surface-2)] border-[var(--line)] hover:border-[var(--accent)] text-[var(--ink)]'
            "
            @click="onReviewBtnClick"
          >
            <FolderOpen class="w-4 h-4" />
            <span>{{ store.t.header.gamesBtn }}</span>
          </button>

          <button
            type="button"
            class="px-3 py-1.5 rounded-lg font-semibold text-[13px] inline-flex items-center gap-1.5 transition border"
            :class="
              lessons.appMode === 'lessons'
                ? 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] border-[var(--accent)] text-[var(--on-accent)]'
                : 'bg-[var(--surface-2)] border-[var(--line)] hover:border-[var(--accent)] text-[var(--ink)]'
            "
            @click="onLessonsBtnClick"
          >
            <GraduationCap class="w-4 h-4" />
            <span>{{ store.t.header.lessonsBtn }}</span>
          </button>

          <button
            type="button"
            class="w-9 h-9 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] hover:border-[var(--accent)] grid place-items-center transition"
            :title="store.t.header.settingsBtn"
            :aria-label="store.t.header.settingsBtn"
            @click="store.settingsModalOpen = true"
          >
            <Settings class="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>

    <!-- Lessons Mode (Openings & Endgames Trainer) -->
    <LessonsView v-if="lessons.appMode === 'lessons'" />

    <!-- Main 2-Column Stage sharing the exact same --stage-w width as the header -->
    <main
      v-else
      class="flex-1 lg:min-h-0 w-full max-w-[640px] lg:w-[var(--stage-w)] lg:max-w-none mx-auto px-3 sm:px-5 lg:px-0 pt-3 pb-[76px] lg:pb-4 flex flex-col lg:flex-row gap-4 lg:gap-[var(--stage-gap)] lg:overflow-hidden"
    >
      <!-- LEFT COLUMN: Board sized generously to viewport height -->
      <section
        class="w-full lg:w-[var(--board-col-w)] shrink-0 flex flex-col justify-center sticky top-0 z-20 lg:static bg-[var(--bg)] pb-2 lg:pb-0"
      >
        <div class="w-full flex flex-col gap-2">
          <PlayerBar :color="topColor" />
          <div class="flex items-stretch gap-2 w-full">
            <EvalBar />
            <div class="flex-1 min-w-0">
              <ChessBoard />
            </div>
          </div>
          <PlayerBar :color="botColor" />
        </div>
      </section>

      <!-- RIGHT COLUMN: Fixed-height tabbed sidebar right alongside the board -->
      <aside class="w-full lg:w-[var(--sidebar-w)] shrink-0 flex flex-col gap-3 lg:min-h-0">
        <!-- 2-Tab Switcher: Review / Analysis -->
        <div class="grid grid-cols-2 p-1 rounded-[10px] bg-[var(--surface)] border border-[var(--line)] shrink-0">
          <button
            type="button"
            class="py-1.5 px-3 rounded-[7px] text-[13px] font-semibold flex items-center justify-center gap-1.5 transition"
            :class="
              store.activeTab === 'review'
                ? 'bg-[var(--accent)] text-[var(--on-accent)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            "
            @click="store.activeTab = 'review'"
          >
            <BarChart3 class="w-4 h-4" />
            <span>{{ store.t.tabs.review }}</span>
            <span
              v-if="analyzingPct != null"
              class="text-[10.5px] font-mono-code px-1.5 py-[1px] rounded-full"
              :class="
                store.activeTab === 'review'
                  ? 'bg-white/20 text-white'
                  : 'bg-[var(--accent-soft)] text-[var(--accent)]'
              "
            >
              {{ analyzingPct }}%
            </span>
          </button>

          <button
            type="button"
            class="py-1.5 px-3 rounded-[7px] text-[13px] font-semibold flex items-center justify-center gap-1.5 transition"
            :class="
              store.activeTab === 'analysis'
                ? 'bg-[var(--accent)] text-[var(--on-accent)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            "
            @click="store.activeTab = 'analysis'"
          >
            <Swords class="w-4 h-4" />
            <span>{{ store.t.tabs.analysis }}</span>
          </button>
        </div>

        <!-- Active Tab Content -->
        <ReviewTab v-if="store.activeTab === 'review'" />
        <AnalysisTab v-else />

        <!-- Desktop pinned bottom nav -->
        <div class="hidden lg:block shrink-0">
          <NavBar />
        </div>

        <!-- Mobile footer -->
        <footer class="text-[11.5px] text-[var(--muted)] leading-relaxed lg:hidden pt-2">
          {{ store.t.footer }}
          <a
            href="https://github.com/nmrugg/stockfish.js"
            target="_blank"
            rel="noopener"
            class="underline ml-1"
          >stockfish.js</a>
        </footer>
      </aside>
    </main>

    <!-- Mobile Fixed Bottom Nav (Review mode only) -->
    <div
      v-if="lessons.appMode === 'review'"
      class="lg:hidden fixed left-0 right-0 bottom-0 z-30 bg-[var(--surface)] border-t border-[var(--line)] px-3 py-2"
    >
      <div class="max-w-[520px] mx-auto">
        <NavBar />
      </div>
    </div>

    <!-- Modals -->
    <GamesModal />
    <SettingsModal />
    <PositionEditorModal />

    <!-- Toast notification -->
    <Transition name="fade">
      <div
        v-if="store.toastMessage"
        role="status"
        class="fixed left-1/2 -translate-x-1/2 bottom-20 lg:bottom-6 z-[70] px-4 py-2 rounded-xl bg-[var(--ink)] text-[var(--bg)] text-[13.5px] font-medium shadow-xl max-w-[calc(100%-32px)] text-center"
      >
        {{ store.toastMessage }}
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
</style>
