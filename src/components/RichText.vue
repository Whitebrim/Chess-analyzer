<script setup lang="ts">
import { computed } from 'vue';
import { CBURNETT_SVG } from '../assets/pieces';

const props = defineProps<{ text: string }>();

interface Segment {
  kind: 'text' | 'sq' | 'move';
  raw: string;
  prefix?: string;
  piece?: string;
  rest?: string;
}

const segments = computed<Segment[]>(() => {
  const out: Segment[] = [];
  const re = /\{([^}]+)\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(props.text))) {
    if (m.index > last) out.push({ kind: 'text', raw: props.text.slice(last, m.index) });
    const inner = m[1];
    if (/^[a-h][1-8]$/.test(inner)) {
      out.push({ kind: 'sq', raw: inner });
    } else {
      const mm = /^(\d+(?:\.|…))(.+)$/.exec(inner);
      const prefix = mm ? mm[1] : '';
      const san = mm ? mm[2] : inner;
      const pm = /^([KQRBN])(.*)$/.exec(san);
      out.push({
        kind: 'move',
        raw: inner,
        prefix,
        piece: pm ? pm[1] : undefined,
        rest: pm ? pm[2] : san,
      });
    }
    last = m.index + m[0].length;
  }
  if (last < props.text.length) out.push({ kind: 'text', raw: props.text.slice(last) });
  return out;
});
</script>

<template>
  <span>
    <template v-for="(seg, idx) in segments" :key="idx">
      <template v-if="seg.kind === 'text'">{{ seg.raw }}</template>
      <span
        v-else-if="seg.kind === 'sq'"
        class="font-mono-code font-bold text-[0.92em] px-1 py-0.2 rounded bg-[var(--surface-2)] border border-[var(--line)]"
      >{{ seg.raw }}</span>
      <span v-else class="font-mono-code font-bold text-[0.93em] whitespace-nowrap inline-flex items-baseline">
        <span v-if="seg.prefix">{{ seg.prefix }}</span>
        <img
          v-if="seg.piece"
          :src="CBURNETT_SVG['w' + seg.piece]"
          :alt="seg.piece"
          class="inline-block w-[1.12em] h-[1.12em] -mb-[0.18em] mr-[0.02em] select-none"
        />
        <span>{{ seg.rest }}</span>
      </span>
    </template>
  </span>
</template>
