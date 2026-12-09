<script setup lang="ts">
import { computed } from 'vue';
import {
  ArrowLeft,
  BookOpen,
  Crown,
  Lightbulb,
  Flame,
  Shuffle,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Undo2,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Star,
  HelpCircle,
  EyeOff,
  Target,
} from 'lucide-vue-next';
import { OPENINGS_COURSE, type OpeningCourse } from '../data/openingsCourse';
import { ENDGAMES_COURSE } from '../data/endgamesCourse';
import { CBURNETT_SVG } from '../assets/pieces';
import { useReviewStore } from '../stores/review';
import { useLessonsStore } from '../stores/lessons';
import ChessBoard from './ChessBoard.vue';
import MiniBoardPreview from './MiniBoardPreview.vue';

const review = useReviewStore();
const lessons = useLessonsStore();

const L = computed(() => review.t.lessons);
const lang = computed(() => review.lang);

const filteredOpenings = computed<OpeningCourse[]>(() => {
  if (lessons.colorFilter === 'all') return OPENINGS_COURSE;
  return OPENINGS_COURSE.filter((o) => o.color === lessons.colorFilter);
});

const openingMoveCounts = computed(() => {
  const op = lessons.currentOpening;
  const br = lessons.currentBranch;
  if (!op || !br) return { done: 0, total: 0 };
  let total = 0;
  let done = 0;
  for (let i = 0; i < br.steps.length; i++) {
    const isWhiteStep = i % 2 === 0;
    const isPlayerStep = (op.color === 'w') === isWhiteStep;
    if (isPlayerStep) {
      total++;
      if (i < lessons.opStepIdx) done++;
    }
  }
  return { done, total };
});

const nextBranchInOpening = computed(() => {
  const op = lessons.currentOpening;
  const br = lessons.currentBranch;
  if (!op || !br) return null;
  const idx = op.branches.findIndex((b) => b.id === br.id);
  if (idx < 0 || idx + 1 >= op.branches.length) return op.branches[0] || null;
  return op.branches[idx + 1];
});

const nextEndgameLesson = computed(() => {
  const eg = lessons.currentEndgame;
  if (!eg) return null;
  const idx = ENDGAMES_COURSE.findIndex((e) => e.id === eg.id);
  if (idx < 0 || idx + 1 >= ENDGAMES_COURSE.length) return null;
  return ENDGAMES_COURSE[idx + 1];
});

function splitFig(san: string): { piece: string | null; rest: string } {
  const m = /^([KQRBN])(.*)$/.exec(san);
  return m ? { piece: m[1], rest: m[2] } : { piece: null, rest: san };
}

function stepMoveLabel(stepIdx: number, san: string): string {
  const moveNo = Math.floor(stepIdx / 2) + 1;
  const sep = stepIdx % 2 === 0 ? '.' : '…';
  return `${moveNo}${sep} ${san}`;
}

const activeDemoStep = computed(() => {
  const eg = lessons.currentEndgame;
  if (!eg || lessons.demoIdx <= 0) return null;
  return eg.demoSteps[lessons.demoIdx - 1] || null;
});
</script>

<template>
  <!-- ======================================================================= -->
  <!-- 1. CATALOG VIEW (Openings + Endgames)                                   -->
  <!-- ======================================================================= -->
  <main
    v-if="lessons.activeView === 'catalog'"
    class="flex-1 lg:min-h-0 w-full max-w-[640px] lg:w-[var(--stage-w)] lg:max-w-none mx-auto px-3 sm:px-5 lg:px-0 py-5 lg:overflow-y-auto thin-scroll flex flex-col gap-5"
  >
    <!-- Hero header + progress pills -->
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div class="flex flex-col gap-1">
        <h1 class="font-display font-bold text-[19px] sm:text-[21px] tracking-tight">
          {{ L.title }}
        </h1>
        <p class="text-[13.5px] text-[var(--muted)] leading-relaxed">
          {{ L.subtitle }}
        </p>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <div class="px-3 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--line)] text-[12px] font-mono-code flex items-center gap-1.5">
          <BookOpen class="w-3.5 h-3.5 text-[var(--accent)]" />
          <span class="text-[var(--muted)]">{{ L.tabOpenings }}:</span>
          <span class="font-bold">{{ L.masteredCount(lessons.totalProgress.opDone, lessons.totalProgress.opTotal) }}</span>
        </div>
        <div class="px-3 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--line)] text-[12px] font-mono-code flex items-center gap-1.5">
          <Crown class="w-3.5 h-3.5 text-[var(--c-inaccuracy)]" />
          <span class="text-[var(--muted)]">{{ L.tabEndgames }}:</span>
          <span class="font-bold">{{ L.masteredCount(lessons.totalProgress.egDone, lessons.totalProgress.egTotal) }}</span>
        </div>
      </div>
    </div>

    <!-- Section Switcher + Color Filter -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="inline-grid grid-cols-2 p-1 rounded-[10px] bg-[var(--surface)] border border-[var(--line)]">
        <button
          type="button"
          class="px-4 py-1.5 rounded-[7px] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
          :class="
            lessons.catalogTab === 'openings'
              ? 'bg-[var(--accent)] text-[var(--on-accent)] shadow-xs'
              : 'text-[var(--muted)] hover:text-[var(--ink)]'
          "
          @click="lessons.catalogTab = 'openings'"
        >
          <BookOpen class="w-4 h-4" />
          <span>{{ L.tabOpenings }}</span>
        </button>
        <button
          type="button"
          class="px-4 py-1.5 rounded-[7px] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
          :class="
            lessons.catalogTab === 'endgames'
              ? 'bg-[var(--accent)] text-[var(--on-accent)] shadow-xs'
              : 'text-[var(--muted)] hover:text-[var(--ink)]'
          "
          @click="lessons.catalogTab = 'endgames'"
        >
          <Crown class="w-4 h-4" />
          <span>{{ L.tabEndgames }}</span>
        </button>
      </div>

      <!-- Color filter for openings -->
      <div v-if="lessons.catalogTab === 'openings'" class="flex items-center gap-1.5">
        <button
          v-for="flt in (['all', 'w', 'b'] as const)"
          :key="flt"
          type="button"
          class="px-3 py-1.5 rounded-lg text-[12.5px] font-semibold border transition inline-flex items-center gap-1.5"
          :class="
            lessons.colorFilter === flt
              ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
              : 'bg-[var(--surface)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
          "
          @click="lessons.colorFilter = flt"
        >
          <span
            v-if="flt !== 'all'"
            class="w-2.5 h-2.5 rounded-[2px] border"
            :style="{
              background: flt === 'w' ? 'var(--ev-w)' : 'var(--ev-b)',
              borderColor: 'var(--line)',
            }"
          />
          <span>{{ flt === 'all' ? L.filterAll : flt === 'w' ? L.filterWhite : L.filterBlack }}</span>
        </button>
      </div>
    </div>

    <!-- OPENINGS GRID -->
    <div v-if="lessons.catalogTab === 'openings'" class="grid grid-cols-1 lg:grid-cols-2 gap-4 pb-6">
      <div
        v-for="op in filteredOpenings"
        :key="op.id"
        class="rounded-xl bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)]/60 p-4 flex gap-4 transition shadow-xs"
      >
        <MiniBoardPreview :fen="op.previewFen" :flip="op.color === 'b'" class="w-[92px] h-[92px] sm:w-[108px] sm:h-[108px] self-center" />

        <div class="flex-1 min-w-0 flex flex-col gap-2">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span
              class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold bg-[var(--surface-2)] border border-[var(--line)]"
            >
              <span
                class="w-2.5 h-2.5 rounded-[2px] border"
                :style="{ background: op.color === 'w' ? 'var(--ev-w)' : 'var(--ev-b)', borderColor: 'var(--line)' }"
              />
              {{ op.color === 'w' ? L.forWhite : L.forBlack }}
            </span>
            <span class="font-mono-code text-[11px] text-[var(--muted)] font-semibold">{{ op.eco }}</span>
            <span class="text-[11px] text-[var(--muted)]">· {{ L.branchesCount(op.branches.length) }}</span>
            <span class="ml-auto inline-flex items-center gap-0.5 text-[var(--c-inaccuracy)]">
              <Star
                v-for="d in 3"
                :key="d"
                class="w-3 h-3"
                :class="d <= op.difficulty ? 'fill-current' : 'opacity-25'"
              />
            </span>
          </div>

          <h2 class="font-display font-bold text-[15px] leading-snug">
            {{ op.name[lang] }}
          </h2>
          <p class="text-[12.5px] text-[var(--muted)] leading-relaxed line-clamp-2">
            {{ op.tagline[lang] }}
          </p>

          <!-- Progress bar across branches -->
          <div class="flex items-center gap-2 pt-0.5">
            <div class="flex-1 h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
              <div
                class="h-full bg-[var(--c-best)] transition-[width] duration-300"
                :style="{ width: `${Math.round((lessons.openingMastery(op).stars / (op.branches.length * 3)) * 100)}%` }"
              />
            </div>
            <span class="text-[11px] font-mono-code text-[var(--muted)]">
              {{ lessons.openingMastery(op).learned }}/{{ op.branches.length }}
            </span>
          </div>

          <div class="flex items-center gap-2 pt-1">
            <button
              type="button"
              class="px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition"
              @click="lessons.openOpening(op.id, 'learn')"
            >
              <BookOpen class="w-3.5 h-3.5" />
              <span>{{ L.learnBtn }}</span>
            </button>
            <button
              type="button"
              class="px-3 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition"
              @click="lessons.openOpening(op.id, 'sparring')"
            >
              <Shuffle class="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{{ L.sparringBtn }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ENDGAMES GRID -->
    <div v-else class="grid grid-cols-1 lg:grid-cols-2 gap-4 pb-6">
      <div
        v-for="eg in ENDGAMES_COURSE"
        :key="eg.id"
        class="rounded-xl bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)]/60 p-4 flex gap-4 transition shadow-xs"
      >
        <MiniBoardPreview :fen="eg.previewFen" :flip="eg.color === 'b'" class="w-[92px] h-[92px] sm:w-[108px] sm:h-[108px] self-center" />

        <div class="flex-1 min-w-0 flex flex-col gap-2">
          <div class="flex items-center gap-1.5">
            <div class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--surface-2)] border border-[var(--line)]">
              <img
                v-for="(pk, pi) in eg.pieceIcons"
                :key="pi"
                :src="CBURNETT_SVG[pk]"
                :alt="pk"
                class="w-4 h-4"
              />
            </div>
            <span class="inline-flex items-center gap-0.5 text-[var(--c-inaccuracy)]">
              <Star
                v-for="d in 3"
                :key="d"
                class="w-3 h-3"
                :class="d <= eg.difficulty ? 'fill-current' : 'opacity-25'"
              />
            </span>
            <span
              v-if="lessons.getEndgameProgress(eg.id).stars > 0"
              class="ml-auto inline-flex items-center gap-0.5 text-[11px] font-mono-code font-bold text-[var(--c-best)]"
            >
              <CheckCircle2 class="w-3.5 h-3.5" />
              {{ lessons.getEndgameProgress(eg.id).stars }}★
            </span>
          </div>

          <h2 class="font-display font-bold text-[15px] leading-snug">
            {{ eg.name[lang] }}
          </h2>
          <p class="text-[12.5px] text-[var(--muted)] leading-relaxed line-clamp-2">
            {{ eg.subtitle[lang] }}
          </p>

          <div class="flex items-center gap-2 pt-1 mt-auto">
            <button
              type="button"
              class="px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition"
              @click="lessons.openEndgame(eg.id, 'demo')"
            >
              <BookOpen class="w-3.5 h-3.5" />
              <span>{{ L.demoBtn }}</span>
            </button>
            <button
              type="button"
              class="px-3 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition"
              @click="lessons.openEndgame(eg.id, 'practice')"
            >
              <Crown class="w-3.5 h-3.5 text-[var(--c-inaccuracy)]" />
              <span>{{ L.practiceBtn }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </main>

  <!-- ======================================================================= -->
  <!-- 2. ACTIVE OPENING LESSON VIEW                                           -->
  <!-- ======================================================================= -->
  <main
    v-else-if="lessons.activeView === 'opening' && lessons.currentOpening && lessons.currentBranch"
    class="flex-1 lg:min-h-0 w-full max-w-[640px] lg:w-[var(--stage-w)] lg:max-w-none mx-auto px-3 sm:px-5 lg:px-0 pt-3 pb-6 lg:pb-4 flex flex-col lg:flex-row gap-4 lg:gap-[var(--stage-gap)] lg:overflow-hidden"
  >
    <!-- LEFT COLUMN: Breadcrumb + Board -->
    <section class="w-full lg:w-[var(--board-col-w)] shrink-0 flex flex-col lg:justify-start gap-2.5">
      <div class="flex items-center gap-2.5 min-h-[32px]">
        <button
          type="button"
          class="px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] text-[12.5px] font-semibold inline-flex items-center gap-1 transition shrink-0"
          @click="lessons.openCatalog('openings')"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          <span>{{ L.backToCatalog }}</span>
        </button>

        <span class="font-display font-bold text-[14px] truncate">
          {{ lessons.currentOpening.name[lang] }}
        </span>
        <span class="font-mono-code text-[11.5px] text-[var(--muted)] shrink-0">
          {{ lessons.currentOpening.eco }}
        </span>

        <span
          v-if="lessons.opStreak > 0"
          class="ml-auto px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] text-[12px] font-mono-code font-bold inline-flex items-center gap-1 shrink-0"
        >
          <Flame class="w-3.5 h-3.5" />
          {{ L.streakLabel(lessons.opStreak) }}
        </span>
      </div>

      <div class="w-full max-w-[min(100%,calc(100vh-140px))] mx-auto">
        <ChessBoard :external="lessons.boardConfig" @move="lessons.onBoardMove" />
      </div>
    </section>

    <!-- RIGHT COLUMN: Mode Switcher + Coach Card + Interactive Branch Map -->
    <aside class="w-full lg:w-[var(--sidebar-w)] shrink-0 flex flex-col gap-3 lg:min-h-0">
      <!-- 3-Mode Switcher: Learn | Drill | Sparring -->
      <div class="grid grid-cols-3 p-1 rounded-[10px] bg-[var(--surface)] border border-[var(--line)] shrink-0">
        <button
          v-for="m in (['learn', 'drill', 'sparring'] as const)"
          :key="m"
          type="button"
          class="py-1.5 px-2 rounded-[7px] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1 transition"
          :class="
            lessons.openingMode === m
              ? 'bg-[var(--accent)] text-[var(--on-accent)] shadow-xs'
              : 'text-[var(--muted)] hover:text-[var(--ink)]'
          "
          @click="lessons.setOpeningMode(m)"
        >
          <BookOpen v-if="m === 'learn'" class="w-3.5 h-3.5" />
          <Target v-else-if="m === 'drill'" class="w-3.5 h-3.5" />
          <Shuffle v-else class="w-3.5 h-3.5" />
          <span>{{ m === 'learn' ? L.modeLearn : m === 'drill' ? L.modeDrill : L.modeSparring }}</span>
        </button>
      </div>

      <!-- Scrollable sidebar stack -->
      <div class="flex-1 min-h-0 overflow-y-auto thin-scroll flex flex-col gap-3 pr-0.5">
        <!-- Memory Anchor Callout (always accessible IF -> THEN cheat sheet) -->
        <div class="shrink-0 rounded-xl bg-[var(--accent-soft)]/60 border border-[var(--accent)]/30 p-3.5 flex flex-col gap-1.5">
          <div class="flex items-center gap-1.5 text-[11px] font-mono-code font-bold uppercase tracking-wider text-[var(--accent)]">
            <Lightbulb class="w-3.5 h-3.5" />
            <span>{{ L.memoryRuleTitle }}</span>
          </div>
          <p class="text-[12.5px] leading-relaxed">
            {{ lessons.currentOpening.memoryRule[lang] }}
          </p>
        </div>

        <!-- Coach / Move Progress Card -->
        <div class="shrink-0 rounded-xl bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-3">
          <!-- Top progress header -->
          <div class="flex items-center justify-between gap-2 text-[12px] font-mono-code">
            <span class="font-semibold text-[var(--muted)]">
              <template v-if="lessons.openingMode === 'sparring'">
                {{ L.branchProgress(lessons.sparringPos + 1, lessons.sparringTotal) }}
              </template>
              <template v-else>
                {{ lessons.currentBranch.name[lang] }}
              </template>
            </span>
            <span class="font-bold text-[var(--accent)]">
              {{ L.moveProgress(openingMoveCounts.done, openingMoveCounts.total) }}
            </span>
          </div>

          <!-- Progress bar -->
          <div class="h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
            <div
              class="h-full bg-[var(--accent)] transition-[width] duration-300"
              :style="{ width: `${openingMoveCounts.total ? Math.round((openingMoveCounts.done / openingMoveCounts.total) * 100) : 0}%` }"
            />
          </div>

          <!-- Sparring fork reveal badge -->
          <div
            v-if="lessons.openingMode === 'sparring' && lessons.opBranchAlert"
            class="px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--accent)]/40 text-[12.5px] font-semibold flex items-center gap-2"
          >
            <Shuffle class="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>{{ L.sparringAlert }}: {{ lessons.opBranchAlert }}</span>
          </div>

          <!-- COMPLETED STATE -->
          <template v-if="lessons.opCompleted">
            <div class="flex items-center gap-2">
              <CheckCircle2 class="w-5 h-5 text-[var(--c-best)] shrink-0" />
              <span class="font-display font-bold text-[15px] text-[var(--c-best)]">
                {{ lessons.sparringFinished ? L.sparringAllDoneTitle : L.branchDoneTitle }}
              </span>
              <span class="ml-auto inline-flex items-center gap-0.5 text-[var(--c-inaccuracy)]">
                <Star
                  v-for="s in 3"
                  :key="s"
                  class="w-4 h-4"
                  :class="s <= lessons.getBranchProgress(lessons.currentOpening.id, lessons.currentBranch.id).stars ? 'fill-current' : 'opacity-25'"
                />
              </span>
            </div>
            <p class="text-[13px] leading-relaxed">
              {{ lessons.currentBranch.goal[lang] }}
            </p>
            <div class="flex flex-wrap gap-2 pt-1">
              <button
                v-if="lessons.openingMode === 'learn'"
                type="button"
                class="flex-1 py-2 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-[13px] font-semibold transition"
                @click="lessons.startBranch(lessons.currentBranch.id, 'drill')"
              >
                {{ L.drillNowBtn }}
              </button>
              <button
                v-else-if="lessons.openingMode === 'sparring'"
                type="button"
                class="flex-1 py-2 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-[13px] font-semibold transition"
                @click="lessons.nextSparringBranch()"
              >
                {{ lessons.sparringFinished ? L.repeatBtn : L.nextBranchBtn }}
              </button>
              <button
                v-else
                type="button"
                class="flex-1 py-2 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-[13px] font-semibold transition"
                @click="lessons.startSparring()"
              >
                {{ L.sparringNowBtn }}
              </button>

              <button
                v-if="lessons.openingMode !== 'sparring' && nextBranchInOpening && nextBranchInOpening.id !== lessons.currentBranch.id"
                type="button"
                class="py-2 px-3 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] text-[13px] font-semibold transition"
                @click="lessons.startBranch(nextBranchInOpening.id, lessons.openingMode)"
              >
                {{ L.nextBranchBtn }}
              </button>
            </div>
          </template>

          <!-- ACTIVE MOVE COACHING -->
          <template v-else>
            <!-- Opponent's last move explanation (helps understand why the fork happened!) -->
            <p
              v-if="lessons.opLastPlayedStep && (lessons.openingMode === 'learn' || lessons.opStepIdx > 0)"
              class="text-[12.5px] text-[var(--muted)] leading-relaxed border-l-2 border-[var(--line)] pl-2.5"
            >
              <span class="font-mono-code font-bold text-[var(--ink)] mr-1">
                {{ stepMoveLabel(lessons.opStepIdx - 1, lessons.opLastPlayedStep.san) }}:
              </span>
              {{ lessons.opLastPlayedStep.explain[lang] }}
            </p>

            <!-- Learn mode: explain the move to play right now! -->
            <template v-if="lessons.openingMode === 'learn' && lessons.opExpectedMove && lessons.opIsPlayerTurn">
              <div class="flex items-center gap-2">
                <span class="text-[12.5px] font-semibold text-[var(--muted)]">{{ L.yourMovePlay }}:</span>
                <span class="px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] font-mono-code font-bold text-[14px] inline-flex items-baseline">
                  <img
                    v-if="splitFig(lessons.opExpectedMove.step.san).piece"
                    :src="CBURNETT_SVG['w' + splitFig(lessons.opExpectedMove.step.san).piece]"
                    class="w-[1.08em] h-[1.08em] -mb-[0.15em]"
                  />
                  <span>{{ splitFig(lessons.opExpectedMove.step.san).rest }}</span>
                </span>
              </div>
              <p class="text-[13.5px] leading-relaxed">
                {{ lessons.opExpectedMove.step.explain[lang] }}
              </p>
              <div
                v-if="lessons.opExpectedMove.step.trap"
                class="rounded-lg bg-[var(--c-mistake)]/10 border border-[var(--c-mistake)]/35 px-3 py-2 text-[12.5px] leading-relaxed flex gap-2"
              >
                <AlertTriangle class="w-4 h-4 text-[var(--c-mistake)] shrink-0 mt-0.5" />
                <div>
                  <span class="font-bold text-[var(--c-mistake)] mr-1">{{ L.trapTitle }}:</span>
                  <span>{{ lessons.opExpectedMove.step.trap[lang] }}</span>
                </div>
              </div>
            </template>

            <!-- Drill / Sparring feedback -->
            <template v-else-if="lessons.openingMode !== 'learn'">
              <div
                v-if="lessons.opFeedback?.kind === 'err'"
                class="rounded-lg bg-[var(--c-blunder)]/10 border border-[var(--c-blunder)]/35 px-3 py-2.5 text-[13px] leading-relaxed flex flex-col gap-1"
              >
                <span class="font-bold text-[var(--c-blunder)]">{{ L.wrongMove }}</span>
                <span>{{ lessons.opFeedback.text }}</span>
              </div>
              <div
                v-else-if="lessons.opHintLevel > 0 && lessons.opExpectedMove"
                class="rounded-lg bg-[var(--accent-soft)]/70 border border-[var(--accent)]/35 px-3 py-2.5 text-[13px] leading-relaxed"
              >
                {{
                  lessons.opHintLevel === 1
                    ? lessons.opExpectedMove.step.hint?.[lang] || lessons.opExpectedMove.step.explain[lang]
                    : lessons.opExpectedMove.step.explain[lang]
                }}
              </div>
              <p v-else class="text-[13px] text-[var(--muted)]">
                {{ lessons.opWaitingOpponent ? L.opponentThinking : `${L.yourMovePlay}…` }}
              </p>
            </template>

            <p v-else-if="lessons.opWaitingOpponent" class="text-[13px] text-[var(--muted)]">
              {{ L.opponentThinking }}
            </p>
          </template>

          <!-- Action buttons row -->
          <div class="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--line)]">
            <button
              v-if="lessons.openingMode !== 'learn' && !lessons.opCompleted"
              type="button"
              class="px-3 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition"
              @click="lessons.requestOpeningHint()"
            >
              <HelpCircle class="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{{ L.hintBtn }}</span>
            </button>
            <button
              type="button"
              class="px-3 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition"
              @click="lessons.startBranch(lessons.currentBranch.id, lessons.openingMode)"
            >
              <RotateCcw class="w-3.5 h-3.5" />
              <span>{{ L.restartBtn }}</span>
            </button>
            <button
              type="button"
              class="ml-auto px-3 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition"
              @click="lessons.openCurrentInAnalysis()"
            >
              <ExternalLink class="w-3.5 h-3.5" />
              <span>{{ L.openAnalysisBtn }}</span>
            </button>
          </div>
        </div>

        <!-- Decision Tree / Branch Map Card -->
        <div class="shrink-0 rounded-xl bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-2.5">
          <div class="flex flex-col gap-0.5">
            <h3 class="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-[var(--muted)]">
              {{ L.decisionTreeTitle }}
            </h3>
            <p class="text-[12px] text-[var(--muted)]">{{ L.decisionTreeSub }}</p>
          </div>

          <div
            v-if="lessons.openingMode === 'sparring' && !lessons.opCompleted && !lessons.opBranchAlert"
            class="rounded-lg bg-[var(--surface-2)] border border-dashed border-[var(--line)] p-3 text-[12.5px] text-[var(--muted)] flex items-center gap-2"
          >
            <EyeOff class="w-4 h-4 shrink-0" />
            <span>{{ L.hiddenBranch }}</span>
          </div>

          <div v-else class="flex flex-col gap-1.5">
            <button
              v-for="br in lessons.currentOpening.branches"
              :key="br.id"
              type="button"
              class="w-full px-3 py-2.5 rounded-lg border text-left transition flex items-start gap-2.5"
              :class="
                br.id === lessons.currentBranch.id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/45'
                  : 'border-[var(--line)] bg-[var(--surface-2)]/50 hover:border-[var(--accent)]'
              "
              @click="lessons.startBranch(br.id, lessons.openingMode === 'sparring' ? 'learn' : lessons.openingMode)"
            >
              <span class="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--line)] font-mono-code font-bold text-[11.5px] shrink-0 text-[var(--accent)]">
                {{ br.triggerMove }}
              </span>
              <div class="flex-1 min-w-0 flex flex-col gap-0.5">
                <div class="font-semibold text-[13px] leading-snug">{{ br.name[lang] }}</div>
                <div class="text-[11.5px] text-[var(--muted)] leading-snug">{{ br.triggerText[lang] }}</div>
              </div>
              <span class="inline-flex items-center gap-0.5 text-[var(--c-inaccuracy)] shrink-0 mt-0.5">
                <Star
                  v-for="s in 3"
                  :key="s"
                  class="w-3 h-3"
                  :class="s <= lessons.getBranchProgress(lessons.currentOpening.id, br.id).stars ? 'fill-current' : 'opacity-20'"
                />
              </span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  </main>

  <!-- ======================================================================= -->
  <!-- 3. ACTIVE ENDGAME LESSON VIEW                                           -->
  <!-- ======================================================================= -->
  <main
    v-else-if="lessons.activeView === 'endgame' && lessons.currentEndgame"
    class="flex-1 lg:min-h-0 w-full max-w-[640px] lg:w-[var(--stage-w)] lg:max-w-none mx-auto px-3 sm:px-5 lg:px-0 pt-3 pb-6 lg:pb-4 flex flex-col lg:flex-row gap-4 lg:gap-[var(--stage-gap)] lg:overflow-hidden"
  >
    <!-- LEFT COLUMN: Breadcrumb + Board -->
    <section class="w-full lg:w-[var(--board-col-w)] shrink-0 flex flex-col lg:justify-start gap-2.5">
      <div class="flex items-center gap-2.5 min-h-[32px]">
        <button
          type="button"
          class="px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] text-[12.5px] font-semibold inline-flex items-center gap-1 transition shrink-0"
          @click="lessons.openCatalog('endgames')"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          <span>{{ L.backToCatalog }}</span>
        </button>

        <span class="font-display font-bold text-[14px] truncate">
          {{ lessons.currentEndgame.name[lang] }}
        </span>

        <div class="ml-auto flex items-center gap-1.5 shrink-0">
          <span
            v-if="lessons.endgameMode === 'practice' && lessons.pracMateIn != null && lessons.pracMateIn > 0"
            class="px-2 py-0.5 rounded-md bg-[var(--c-best)]/15 text-[var(--c-best)] text-[12px] font-mono-code font-bold"
          >
            {{ L.mateInLabel(lessons.pracMateIn) }}
          </span>
          <span
            v-if="lessons.endgameMode === 'practice'"
            class="px-2 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--line)] text-[12px] font-mono-code font-semibold"
          >
            {{ L.movesMadeLabel(lessons.pracUserMoves) }}
          </span>
        </div>
      </div>

      <div class="w-full max-w-[min(100%,calc(100vh-140px))] mx-auto">
        <ChessBoard :external="lessons.boardConfig" @move="lessons.onBoardMove" />
      </div>
    </section>

    <!-- RIGHT COLUMN: Demo / Practice Sidebar -->
    <aside class="w-full lg:w-[var(--sidebar-w)] shrink-0 flex flex-col gap-3 lg:min-h-0">
      <!-- 2-Mode Switcher: Guide & Demo | Practice vs Stockfish -->
      <div class="grid grid-cols-2 p-1 rounded-[10px] bg-[var(--surface)] border border-[var(--line)] shrink-0">
        <button
          type="button"
          class="py-1.5 px-3 rounded-[7px] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
          :class="
            lessons.endgameMode === 'demo'
              ? 'bg-[var(--accent)] text-[var(--on-accent)] shadow-xs'
              : 'text-[var(--muted)] hover:text-[var(--ink)]'
          "
          @click="lessons.setEndgameMode('demo')"
        >
          <BookOpen class="w-4 h-4" />
          <span>{{ L.modeDemo }}</span>
        </button>
        <button
          type="button"
          class="py-1.5 px-3 rounded-[7px] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
          :class="
            lessons.endgameMode === 'practice'
              ? 'bg-[var(--accent)] text-[var(--on-accent)] shadow-xs'
              : 'text-[var(--muted)] hover:text-[var(--ink)]'
          "
          @click="lessons.setEndgameMode('practice')"
        >
          <Crown class="w-4 h-4" />
          <span>{{ L.modePractice }}</span>
        </button>
      </div>

      <div class="flex-1 min-h-0 overflow-y-auto thin-scroll flex flex-col gap-3 pr-0.5">
        <!-- Memory Anchor -->
        <div class="shrink-0 rounded-xl bg-[var(--accent-soft)]/60 border border-[var(--accent)]/30 p-3.5 flex flex-col gap-1.5">
          <div class="flex items-center gap-1.5 text-[11px] font-mono-code font-bold uppercase tracking-wider text-[var(--accent)]">
            <Lightbulb class="w-3.5 h-3.5" />
            <span>{{ L.memoryRuleTitle }}</span>
          </div>
          <p class="text-[12.5px] leading-relaxed">
            {{ lessons.currentEndgame.memoryRule[lang] }}
          </p>
        </div>

        <!-- DEMO MODE CARDS -->
        <template v-if="lessons.endgameMode === 'demo'">
          <!-- Interactive Stepper Card -->
          <div class="shrink-0 rounded-xl bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-3">
            <div class="flex items-center justify-between text-[12px] font-mono-code text-[var(--muted)]">
              <span class="font-semibold">
                {{ L.demoStepLabel(lessons.demoIdx, lessons.currentEndgame.demoSteps.length) }}
              </span>
              <span v-if="activeDemoStep" class="font-bold text-[var(--accent)]">
                {{ stepMoveLabel(lessons.demoIdx - 1, activeDemoStep.san) }}
              </span>
            </div>

            <div class="h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
              <div
                class="h-full bg-[var(--accent)] transition-[width] duration-300"
                :style="{
                  width: `${Math.round((lessons.demoIdx / Math.max(1, lessons.currentEndgame.demoSteps.length)) * 100)}%`,
                }"
              />
            </div>

            <p class="text-[13.5px] leading-relaxed min-h-[3.2em]">
              {{ activeDemoStep ? activeDemoStep.explain[lang] : L.demoStartPrompt }}
            </p>

            <!-- Demo playback controls -->
            <div class="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                class="h-10 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] grid place-items-center disabled:opacity-35 transition"
                :disabled="lessons.demoIdx <= 0"
                @click="lessons.setDemoStep(0)"
              >
                <SkipBack class="w-4 h-4" />
              </button>
              <button
                type="button"
                class="h-10 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] grid place-items-center disabled:opacity-35 transition"
                :disabled="lessons.demoIdx <= 0"
                @click="lessons.setDemoStep(lessons.demoIdx - 1)"
              >
                <ChevronLeft class="w-4 h-4" />
              </button>
              <button
                type="button"
                class="h-10 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] grid place-items-center transition shadow-xs"
                @click="lessons.toggleDemoPlay()"
              >
                <Pause v-if="lessons.demoPlaying" class="w-4 h-4" />
                <Play v-else class="w-4 h-4 fill-current" />
              </button>
              <button
                type="button"
                class="h-10 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] grid place-items-center disabled:opacity-35 transition"
                :disabled="lessons.demoIdx >= lessons.currentEndgame.demoSteps.length"
                @click="lessons.setDemoStep(lessons.demoIdx + 1)"
              >
                <ChevronRight class="w-4 h-4" />
              </button>
              <button
                type="button"
                class="h-10 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] grid place-items-center disabled:opacity-35 transition"
                :disabled="lessons.demoIdx >= lessons.currentEndgame.demoSteps.length"
                @click="lessons.setDemoStep(lessons.currentEndgame.demoSteps.length)"
              >
                <SkipForward class="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              class="w-full py-2.5 px-4 rounded-lg bg-[var(--c-best)] hover:opacity-90 text-white font-semibold text-[13.5px] inline-flex items-center justify-center gap-2 transition shadow-xs"
              @click="lessons.setEndgameMode('practice')"
            >
              <Crown class="w-4 h-4" />
              <span>{{ L.tryPracticeBtn }}</span>
            </button>
          </div>

          <!-- Algorithm Checklist + Pitfall Card -->
          <div class="shrink-0 rounded-xl bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-3">
            <h3 class="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-[var(--muted)]">
              {{ L.algorithmTitle }}
            </h3>
            <ol class="flex flex-col gap-2.5 text-[13px] leading-relaxed">
              <li
                v-for="(step, idx) in lessons.currentEndgame.stepsChecklist"
                :key="idx"
                class="flex items-start gap-2.5"
              >
                <span class="w-5 h-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-mono-code font-bold text-[11px] grid place-items-center shrink-0 mt-0.5">
                  {{ idx + 1 }}
                </span>
                <span>{{ step[lang] }}</span>
              </li>
            </ol>

            <div class="rounded-lg bg-[var(--c-mistake)]/10 border border-[var(--c-mistake)]/35 px-3 py-2 text-[12.5px] leading-relaxed flex gap-2">
              <AlertTriangle class="w-4 h-4 text-[var(--c-mistake)] shrink-0 mt-0.5" />
              <div>
                <span class="font-bold text-[var(--c-mistake)] mr-1">{{ L.pitfallTitle }}:</span>
                <span>{{ lessons.currentEndgame.pitfall[lang] }}</span>
              </div>
            </div>
          </div>
        </template>

        <!-- PRACTICE VS STOCKFISH CARDS -->
        <template v-else>
          <!-- Practice position selector -->
          <div class="shrink-0 rounded-xl bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-2.5">
            <h3 class="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-[var(--muted)]">
              {{ L.practicePosTitle }}
            </h3>
            <div class="flex flex-col gap-1.5">
              <button
                v-for="(pos, idx) in lessons.currentEndgame.practice"
                :key="pos.id"
                type="button"
                class="w-full px-3 py-2 rounded-lg border text-left text-[13px] font-semibold flex items-center justify-between gap-2 transition"
                :class="
                  lessons.practiceIdx === idx
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50 text-[var(--accent)]'
                    : 'border-[var(--line)] bg-[var(--surface-2)]/50 hover:border-[var(--accent)]'
                "
                @click="lessons.startEndgamePractice(idx)"
              >
                <span>{{ idx + 1 }}. {{ pos.label[lang] }}</span>
                <CheckCircle2
                  v-if="lessons.getEndgameProgress(lessons.currentEndgame.id).solvedIds.includes(pos.id)"
                  class="w-4 h-4 text-[var(--c-best)] shrink-0"
                />
              </button>
            </div>
          </div>

          <!-- Live Feedback / Outcome / Controls Card -->
          <div class="shrink-0 rounded-xl bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-3">
            <!-- VICTORY -->
            <template v-if="lessons.pracOutcome === 'won'">
              <div class="flex items-center gap-2">
                <CheckCircle2 class="w-5 h-5 text-[var(--c-best)] shrink-0" />
                <span class="font-display font-bold text-[15.5px] text-[var(--c-best)]">
                  {{ L.practiceWinTitle }}
                </span>
                <span class="ml-auto inline-flex items-center gap-0.5 text-[var(--c-inaccuracy)]">
                  <Star
                    v-for="s in 3"
                    :key="s"
                    class="w-4 h-4"
                    :class="s <= lessons.pracWonStars ? 'fill-current' : 'opacity-25'"
                  />
                </span>
              </div>
              <p class="text-[13px] leading-relaxed">
                {{ L.practiceWinDesc(lessons.pracUserMoves, lessons.currentPracticePos?.parMoves || 15) }}
              </p>
              <div class="flex flex-wrap gap-2">
                <button
                  v-if="lessons.practiceIdx + 1 < lessons.currentEndgame.practice.length"
                  type="button"
                  class="flex-1 py-2 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-[13px] font-semibold transition"
                  @click="lessons.startEndgamePractice(lessons.practiceIdx + 1)"
                >
                  {{ L.nextPositionBtn }}
                </button>
                <button
                  v-else-if="nextEndgameLesson"
                  type="button"
                  class="flex-1 py-2 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-[13px] font-semibold transition"
                  @click="lessons.openEndgame(nextEndgameLesson.id, 'demo')"
                >
                  {{ L.nextLessonBtn }}
                </button>
                <button
                  type="button"
                  class="py-2 px-3 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] text-[13px] font-semibold transition"
                  @click="lessons.startEndgamePractice(lessons.practiceIdx)"
                >
                  {{ L.repeatBtn }}
                </button>
              </div>
            </template>

            <!-- STALEMATE OR DRAW -->
            <template v-else-if="lessons.pracOutcome === 'stalemate' || lessons.pracOutcome === 'draw'">
              <div class="rounded-lg bg-[var(--c-blunder)]/10 border border-[var(--c-blunder)]/35 p-3 flex flex-col gap-1.5">
                <div class="font-bold text-[14px] text-[var(--c-blunder)]">
                  {{ lessons.pracOutcome === 'stalemate' ? L.practiceStalemateTitle : L.practiceDrawTitle }}
                </div>
                <p class="text-[12.5px] leading-relaxed">
                  {{ lessons.pracOutcome === 'stalemate' ? L.practiceStalemateDesc : L.practiceDrawDesc }}
                </p>
              </div>
              <button
                type="button"
                class="w-full py-2 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                @click="lessons.undoEndgameMove()"
              >
                <Undo2 class="w-4 h-4" />
                <span>{{ L.undoBtn }}</span>
              </button>
            </template>

            <!-- PLAYING -->
            <template v-else>
              <div v-if="lessons.pracThinking" class="flex items-center gap-2 text-[13px] text-[var(--muted)]">
                <span class="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse-dot" />
                <span>{{ L.engineThinking }}</span>
              </div>

              <div
                v-if="lessons.pracLastEvalBad"
                class="rounded-lg bg-[var(--c-mistake)]/10 border border-[var(--c-mistake)]/35 px-3 py-2 text-[12.5px] leading-relaxed flex gap-2"
              >
                <AlertTriangle class="w-4 h-4 text-[var(--c-mistake)] shrink-0 mt-0.5" />
                <span>{{ L.practiceWarnLost }}</span>
              </div>

              <div
                v-if="lessons.pracHintText"
                class="rounded-lg bg-[var(--c-best)]/10 border border-[var(--c-best)]/35 px-3 py-2 text-[12.5px] leading-relaxed"
              >
                {{ lessons.pracHintText }}
              </div>
            </template>

            <!-- Controls row -->
            <div class="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--line)]">
              <button
                v-if="lessons.pracOutcome === 'playing'"
                type="button"
                class="px-3 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 transition"
                :disabled="lessons.pracThinking"
                @click="lessons.requestEndgameHint()"
              >
                <HelpCircle class="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>{{ L.hintBtn }}</span>
              </button>
              <button
                type="button"
                class="px-3 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 transition"
                :disabled="lessons.pracHistory.length <= 1 || lessons.pracThinking"
                @click="lessons.undoEndgameMove()"
              >
                <Undo2 class="w-3.5 h-3.5" />
                <span>{{ L.undoBtn }}</span>
              </button>
              <button
                type="button"
                class="px-3 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition"
                @click="lessons.startEndgamePractice(lessons.practiceIdx)"
              >
                <RotateCcw class="w-3.5 h-3.5" />
                <span>{{ L.restartBtn }}</span>
              </button>
              <button
                type="button"
                class="ml-auto px-3 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] hover:border-[var(--accent)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition"
                @click="lessons.openCurrentInAnalysis()"
              >
                <ExternalLink class="w-3.5 h-3.5" />
                <span>{{ L.openAnalysisBtn }}</span>
              </button>
            </div>
          </div>
        </template>
      </div>
    </aside>
  </main>
</template>
