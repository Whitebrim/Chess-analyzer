<script setup lang="ts">
import { computed } from 'vue';
import { pieceImageUrl, pieceKeyFromFenChar } from '../assets/pieces';
import { useReviewStore } from '../stores/review';

const props = withDefaults(defineProps<{ fen: string; flip?: boolean }>(), { flip: false });
const store = useReviewStore();

const cells = computed(() => {
  const board = props.fen.split(' ')[0] || '';
  const arr: string[] = [];
  for (const ch of board.split('/').join('')) {
    if (/\d/.test(ch)) {
      for (let k = 0; k < +ch; k++) arr.push('');
    } else {
      arr.push(ch);
    }
  }
  if (arr.length !== 64) return new Array(64).fill('');
  return props.flip ? arr.slice().reverse() : arr;
});
</script>

<template>
  <div class="grid grid-cols-8 grid-rows-8 aspect-square rounded-[6px] overflow-hidden border border-[var(--line)] shrink-0 select-none">
    <div
      v-for="(ch, i) in cells"
      :key="i"
      class="relative"
      :style="{
        background: ((i % 8) + Math.floor(i / 8)) % 2 === 1 ? 'var(--sq-d)' : 'var(--sq-l)',
      }"
    >
      <img
        v-if="ch"
        :src="pieceImageUrl(pieceKeyFromFenChar(ch), store.settings.pieceStyle)"
        :alt="ch"
        class="w-full h-full block pointer-events-none"
        draggable="false"
      />
    </div>
  </div>
</template>
