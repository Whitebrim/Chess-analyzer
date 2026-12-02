<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { Copy, SlidersHorizontal } from 'lucide-vue-next';
import type { MoveNode } from '../core/types';
import { mainline } from '../core/tree';
import { CBURNETT_SVG } from '../assets/pieces';
import { useReviewStore } from '../stores/review';
import MoveBadge from './MoveBadge.vue';

const store = useReviewStore();
const listEl = ref<HTMLElement | null>(null);

interface MoveRow {
  kind: 'row';
  no: number;
  w: MoveNode | null;
  b: MoveNode | null;
}
interface VarBlock {
  kind: 'vars';
  alts: MoveNode[];
}
type Entry = MoveRow | VarBlock;

const entries = computed<Entry[]>(() => {
  void store.version;
  if (!store.game) return [];
  const main = mainline(store.game.root);
  const seq: ({ t: 'm'; n: MoveNode } | { t: 'v'; alts: MoveNode[] })[] = [];
  for (const n of main) {
    seq.push({ t: 'm', n });
    if (n.parent && n.parent.children.length > 1) {
      seq.push({ t: 'v', alts: n.parent.children.slice(1) });
    }
  }
  const out: Entry[] = [];
  let row: MoveRow | null = null;
  const flush = () => {
    if (row) {
      out.push(row);
      row = null;
    }
  };
  for (const it of seq) {
    if (it.t === 'm') {
      const n = it.n;
      if (n.color === 'w') {
        flush();
        row = { kind: 'row', no: n.moveNo, w: n, b: null };
      } else if (row && !row.b) {
        row.b = n;
      } else {
        flush();
        row = { kind: 'row', no: n.moveNo, w: null, b: n };
      }
    } else {
      flush();
      out.push({ kind: 'vars', alts: it.alts });
    }
  }
  flush();
  return out;
});

interface VarToken {
  type: 'move' | 'paren';
  node?: MoveNode;
  no?: string;
  text?: string;
}

function flattenVariation(start: MoveNode): VarToken[] {
  const out: VarToken[] = [];
  const walkLine = (st: MoveNode, needNo: boolean) => {
    let n: MoveNode | undefined = st;
    let need = needNo;
    while (n) {
      const no = n.color === 'w' ? `${n.moveNo}.` : need ? `${n.moveNo}…` : '';
      out.push({ type: 'move', node: n, no });
      need = false;
      const p: MoveNode | null = n.parent;
      if (n !== st && p && p.children[0] === n && p.children.length > 1) {
        for (const alt of p.children.slice(1)) {
          out.push({ type: 'paren', text: '(' });
          walkLine(alt, true);
          out.push({ type: 'paren', text: ')' });
        }
        need = true;
      }
      n = n.children[0];
    }
  };
  walkLine(start, true);
  return out;
}

function splitFig(san: string): { piece: string | null; rest: string } {
  const m = /^([KQRBN])(.*)$/.exec(san);
  return m ? { piece: m[1], rest: m[2] } : { piece: null, rest: san };
}

function scrollToCurrent(instant = false) {
  const box = listEl.value;
  if (!box) return;
  if (!store.cur?.parent) {
    box.scrollTop = 0;
    return;
  }
  const act = box.querySelector(`[data-nid="${store.cur.id}"]`) as HTMLElement | null;
  if (!act) return;
  const r = act.getBoundingClientRect();
  const br = box.getBoundingClientRect();
  if (instant) {
    box.scrollTop += r.top - br.top - (br.height - r.height) / 2;
  } else if (r.top < br.top + 6) {
    box.scrollTop -= br.top + 36 - r.top;
  } else if (r.bottom > br.bottom - 6) {
    box.scrollTop += r.bottom - br.bottom + 36;
  }
}

onMounted(() => {
  nextTick(() => scrollToCurrent(true));
});

watch(
  () => [store.cur?.id, store.version],
  async () => {
    await nextTick();
    scrollToCurrent(false);
  },
);
</script>

<template>
  <div class="rounded-xl bg-[var(--surface)] border border-[var(--line)] flex flex-col min-h-0 flex-1 overflow-hidden">
    <!-- Toolbar with quick Copy PGN (Bug #4 - clean label without "до хода") & FEN -->
    <div class="px-3 py-2 border-b border-[var(--line)] bg-[var(--surface-2)] flex items-center justify-between gap-2 shrink-0">
      <span class="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-[var(--muted)]">
        {{ store.t.moves.title }}
      </span>
      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class="px-2 py-1 rounded-md text-[11.5px] font-semibold bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] hover:text-[var(--accent)] inline-flex items-center gap-1 transition"
          @click="store.copyCurrentPgn()"
        >
          <Copy class="w-3 h-3" />
          <span>{{ store.t.moves.copyPgn }}</span>
        </button>
        <button
          type="button"
          class="px-2 py-1 rounded-md text-[11.5px] font-mono-code font-semibold bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition"
          @click="store.copyCurrentFen()"
        >
          {{ store.t.moves.copyFen }}
        </button>
        <button
          type="button"
          class="p-1 rounded-md bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition"
          :title="store.t.moves.editPos"
          @click="store.openEditorWithShot(null)"
        >
          <SlidersHorizontal class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>

    <!-- Scrollable move list -->
    <div ref="listEl" class="flex-1 min-h-[160px] overflow-y-auto thin-scroll">
      <p v-if="!entries.length" class="p-3.5 text-[13px] text-[var(--muted)]">
        {{ store.t.moves.empty }}
      </p>

      <template v-for="(entry, ei) in entries" :key="ei">
        <div
          v-if="entry.kind === 'row'"
          class="grid grid-cols-[2.5rem_1fr_1fr] items-center border-b border-[var(--line)] min-h-[34px]"
          :class="entry.no % 2 === 1 ? 'bg-[var(--surface-2)]/60' : 'bg-[var(--surface)]'"
        >
          <span class="font-mono-code text-[11.5px] text-[var(--muted)] text-right pr-2 select-none">
            {{ entry.no }}.
          </span>

          <!-- White move -->
          <button
            v-if="entry.w"
            type="button"
            :data-nid="entry.w.id"
            class="flex items-center gap-1.5 px-2 py-1 mx-0.5 my-0.5 rounded-md font-mono-code font-bold text-[13.5px] text-left transition"
            :class="[
              entry.w === store.cur ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'hover:bg-[var(--surface-2)]',
              !entry.w.game ? 'italic' : '',
            ]"
            @click="store.go(entry.w)"
          >
            <MoveBadge v-if="entry.w.review" :cls="entry.w.review.cls" size="xs" />
            <span v-else class="w-3.5 h-3.5 shrink-0" />
            <span class="inline-flex items-baseline">
              <img
                v-if="splitFig(entry.w.san).piece"
                :src="CBURNETT_SVG['w' + splitFig(entry.w.san).piece]"
                class="w-[1.08em] h-[1.08em] -mb-[0.16em]"
              />
              <span>{{ splitFig(entry.w.san).rest }}</span>
            </span>
          </button>
          <span v-else class="px-2 text-[var(--muted)] font-mono-code text-[13px]">…</span>

          <!-- Black move -->
          <button
            v-if="entry.b"
            type="button"
            :data-nid="entry.b.id"
            class="flex items-center gap-1.5 px-2 py-1 mx-0.5 my-0.5 rounded-md font-mono-code font-bold text-[13.5px] text-left transition"
            :class="[
              entry.b === store.cur ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'hover:bg-[var(--surface-2)]',
              !entry.b.game ? 'italic' : '',
            ]"
            @click="store.go(entry.b)"
          >
            <MoveBadge v-if="entry.b.review" :cls="entry.b.review.cls" size="xs" />
            <span v-else class="w-3.5 h-3.5 shrink-0" />
            <span class="inline-flex items-baseline">
              <img
                v-if="splitFig(entry.b.san).piece"
                :src="CBURNETT_SVG['w' + splitFig(entry.b.san).piece]"
                class="w-[1.08em] h-[1.08em] -mb-[0.16em]"
              />
              <span>{{ splitFig(entry.b.san).rest }}</span>
            </span>
          </button>
          <span v-else />
        </div>

        <!-- Variations block -->
        <div
          v-else
          class="pl-9 pr-2.5 py-1.5 border-b border-[var(--line)] bg-[var(--surface)] flex flex-col gap-1"
        >
          <div
            v-for="alt in entry.alts"
            :key="alt.id"
            class="flex flex-wrap items-center gap-x-0.5 gap-y-0.5 text-[12.5px] leading-relaxed"
          >
            <template v-for="(tok, ti) in flattenVariation(alt)" :key="ti">
              <span v-if="tok.type === 'paren'" class="font-mono-code text-[var(--muted)] mx-0.5">
                {{ tok.text }}
              </span>
              <template v-else-if="tok.node">
                <span v-if="tok.no" class="font-mono-code text-[11px] text-[var(--muted)] ml-1 first:ml-0">
                  {{ tok.no }}
                </span>
                <button
                  type="button"
                  :data-nid="tok.node.id"
                  class="px-1.5 py-0.5 rounded font-mono-code font-bold inline-flex items-center gap-1 transition"
                  :class="
                    tok.node === store.cur
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'hover:bg-[var(--surface-2)]'
                  "
                  @click="store.go(tok.node)"
                >
                  <span class="inline-flex items-baseline">
                    <img
                      v-if="splitFig(tok.node.san).piece"
                      :src="CBURNETT_SVG['w' + splitFig(tok.node.san).piece]"
                      class="w-[1.06em] h-[1.06em] -mb-[0.15em]"
                    />
                    <span>{{ splitFig(tok.node.san).rest }}</span>
                  </span>
                  <span
                    v-if="tok.node.review"
                    class="w-[7px] h-[7px] rounded-full inline-block"
                    :class="`cls-bg-${tok.node.review.cls}`"
                  />
                </button>
              </template>
            </template>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
