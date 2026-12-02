<script setup lang="ts">
import { ref } from 'vue';
import { X, Upload, Image as ImageIcon, SlidersHorizontal, LayoutGrid, Trash2 } from 'lucide-vue-next';
import { libraryStorage } from '../services/storage';
import { useReviewStore } from '../stores/review';

const store = useReviewStore();

const draft = ref('');
const importError = ref('');
const pending = ref<{ text: string; title: string; meta: string }[]>([]);
const confirmDel = ref<string | null>(null);

function close() {
  store.gamesModalOpen = false;
  confirmDel.value = null;
}

function submitImport() {
  importError.value = '';
  pending.value = [];
  const res = store.importGameText(draft.value);
  if (res.ok) {
    draft.value = '';
  } else if (res.multi) {
    pending.value = res.multi;
  } else if (res.error) {
    importError.value = res.error;
  }
}

function pickPending(txt: string) {
  pending.value = [];
  const res = store.openParsedPgn(txt);
  if (res.ok) draft.value = '';
  else if (res.error) importError.value = res.error;
}

async function onPgnFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  try {
    draft.value = await f.text();
    submitImport();
  } catch {
    importError.value = store.t.games.errFile;
  }
}

function onShotFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (f) store.openEditorWithShot(f);
}

function fmtDate(d: string): string {
  return (d || '').replace(/\?+/g, '').replace(/^(\d{4})[.-](\d{2})[.-](\d{2})$/, '$3.$2.$1');
}

function fmtResult(r: string): string {
  return (r || '*').replace('1/2-1/2', '½–½').replace('-', '–');
}
</script>

<template>
  <div
    v-if="store.gamesModalOpen"
    class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    style="background: var(--scrim)"
    @click.self="close"
  >
    <div
      class="w-full max-w-[600px] max-h-[90vh] overflow-y-auto thin-scroll bg-[var(--bg)] border border-[var(--line)] rounded-t-2xl sm:rounded-2xl shadow-2xl"
      role="dialog"
      aria-modal="true"
    >
      <div class="sticky top-0 z-10 bg-[var(--bg)] px-5 py-3.5 border-b border-[var(--line)] flex items-center justify-between">
        <h2 class="font-display font-bold text-[16px]">{{ store.t.games.title }}</h2>
        <button
          type="button"
          class="w-9 h-9 rounded-lg grid place-items-center bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] transition"
          @click="close"
        >
          <X class="w-4 h-4" />
        </button>
      </div>

      <div class="p-5 flex flex-col gap-6">
        <!-- Import Section -->
        <section class="flex flex-col gap-3">
          <h3 class="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-[var(--muted)]">
            {{ store.t.games.newGame }}
          </h3>
          <div class="flex flex-col gap-1.5">
            <label class="block text-[13px] font-semibold" for="pgn-textarea">{{ store.t.games.pgnOrFen }}</label>
            <textarea
              id="pgn-textarea"
              v-model="draft"
              rows="4"
              spellcheck="false"
              autocomplete="off"
              :placeholder="store.t.games.placeholder"
              class="w-full rounded-[9px] bg-[var(--surface)] border border-[var(--line)] px-3 py-2.5 font-mono-code text-[12.5px] focus:outline-none focus:border-[var(--accent)]"
              @input="importError = ''"
            />
          </div>

          <p v-if="importError" class="text-[13px] font-semibold text-[var(--warn)]" role="alert">
            {{ importError }}
          </p>

          <div v-if="pending.length" class="flex flex-col gap-2">
            <p class="text-[12.5px] text-[var(--muted)]">{{ store.t.games.multiGamePrompt(pending.length) }}</p>
            <div class="max-h-48 overflow-y-auto thin-scroll flex flex-col gap-1.5">
              <button
                v-for="(p, idx) in pending"
                :key="idx"
                type="button"
                class="w-full text-left px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] transition"
                @click="pickPending(p.text)"
              >
                <div class="font-semibold text-[13px]">{{ p.title }}</div>
                <div class="text-[12px] text-[var(--muted)]">{{ p.meta }}</div>
              </button>
            </div>
          </div>

          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              class="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-semibold text-[13.5px] transition"
              @click="submitImport"
            >
              {{ store.t.games.analyzeBtn }}
            </button>

            <label class="px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] font-semibold text-[13px] inline-flex items-center gap-1.5 cursor-pointer transition">
              <Upload class="w-3.5 h-3.5" />
              <span>{{ store.t.games.openFile }}</span>
              <input type="file" class="sr-only" accept=".pgn,.txt,application/x-chess-pgn,text/plain" @change="onPgnFile" />
            </label>

            <label class="px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] font-semibold text-[13px] inline-flex items-center gap-1.5 cursor-pointer transition">
              <ImageIcon class="w-3.5 h-3.5" />
              <span>{{ store.t.games.fromScreenshot }}</span>
              <input type="file" class="sr-only" accept="image/*" @change="onShotFile" />
            </label>

            <button
              type="button"
              class="px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] font-semibold text-[13px] inline-flex items-center gap-1.5 transition"
              @click="store.openEditorWithShot(null)"
            >
              <SlidersHorizontal class="w-3.5 h-3.5" />
              <span>{{ store.t.games.setupPos }}</span>
            </button>

            <button
              type="button"
              class="px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] font-semibold text-[13px] inline-flex items-center gap-1.5 transition"
              @click="store.loadEmptyBoard()"
            >
              <LayoutGrid class="w-3.5 h-3.5" />
              <span>{{ store.t.games.emptyBoard }}</span>
            </button>
          </div>

          <p class="text-[12.5px] leading-relaxed text-[var(--muted)]">{{ store.t.games.pasteHint }}</p>
        </section>

        <!-- Library Section -->
        <section class="pt-5 border-t border-[var(--line)] flex flex-col gap-3">
          <h3 class="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-[var(--muted)]">
            {{ store.t.games.myGames }}
          </h3>
          <p class="text-[12.5px] text-[var(--muted)]">
            {{ libraryStorage.kind === 'local' ? store.t.games.storageLocal : store.t.games.storageMemory }}
          </p>

          <div class="flex flex-col gap-2">
            <p v-if="!store.library.length" class="text-[13px] text-[var(--muted)] py-1">
              {{ store.t.games.emptyLibrary }}
            </p>

            <div
              v-for="e in store.library"
              :key="e.id"
              class="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-stretch"
            >
              <button
                type="button"
                class="text-left px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] transition min-w-0 flex flex-col gap-0.5"
                @click="store.openFromLibrary(e.id)"
              >
                <div class="font-semibold text-[13.5px] flex flex-wrap items-baseline gap-x-1.5">
                  <span>{{ e.w || (store.lang === 'ru' ? 'Белые' : 'White') }} – {{ e.b || (store.lang === 'ru' ? 'Чёрные' : 'Black') }}</span>
                  <span class="font-mono-code text-[var(--accent)]">{{ fmtResult(e.r) }}</span>
                  <span
                    v-if="store.game?.id === e.id"
                    class="text-[10px] font-mono-code uppercase tracking-wider text-[var(--accent)]"
                  >
                    {{ store.t.games.openedBadge }}
                  </span>
                </div>
                <div class="text-[12px] text-[var(--muted)] truncate">
                  {{ [fmtDate(e.d), e.op].filter(Boolean).join(' · ') }}
                  <template v-if="e.acc && e.acc[0] != null">
                    · {{ store.t.games.accShort }} {{ e.acc[0] }} / {{ e.acc[1] }}
                  </template>
                </div>
              </button>

              <button
                v-if="confirmDel === e.id"
                type="button"
                class="px-3 rounded-xl bg-[var(--surface)] border border-[var(--warn)] text-[var(--warn)] font-semibold text-[12.5px]"
                @click="store.deleteFromLibrary(e.id); confirmDel = null"
              >
                {{ store.t.games.deleteConfirm }}
              </button>
              <button
                v-else
                type="button"
                class="w-10 rounded-xl bg-[var(--surface)] border border-[var(--line)] text-[var(--muted)] hover:text-[var(--warn)] hover:border-[var(--warn)] grid place-items-center transition"
                :aria-label="store.t.games.deleteLabel"
                @click="confirmDel = e.id"
              >
                <Trash2 class="w-4 h-4" />
              </button>
            </div>

            <!-- Sample game -->
            <button
              type="button"
              class="w-full text-left px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] transition flex flex-col gap-0.5"
              @click="store.loadSample()"
            >
              <div class="font-semibold text-[13.5px] flex flex-wrap items-baseline gap-x-1.5">
                <span>Gukesh Dommaraju – Magnus Carlsen</span>
                <span class="font-mono-code text-[var(--accent)]">1–0</span>
                <span class="text-[10px] font-mono-code uppercase tracking-wider text-[var(--muted)]">
                  {{ store.t.games.sampleBadge }}
                </span>
              </div>
              <div class="text-[12px] text-[var(--muted)]">
                01.06.2025 · Norway Chess · Ruy Lopez, Anti-Berlin
              </div>
            </button>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
