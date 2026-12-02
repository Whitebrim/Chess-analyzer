<script setup lang="ts">
import type { MoveClassification } from '../core/types';
import { CLS_SYM } from '../core/classify';
import { useReviewStore } from '../stores/review';

const props = withDefaults(
  defineProps<{
    cls: MoveClassification;
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'board';
  }>(),
  { size: 'sm' },
);

const store = useReviewStore();

const sizeClass: Record<string, string> = {
  xs: 'w-3.5 h-3.5 text-[9px]',
  sm: 'w-[18px] h-[18px] text-[10px]',
  md: 'w-6 h-6 text-[13px]',
  lg: 'w-8 h-8 text-[16px]',
  board: 'w-full h-full text-[clamp(9px,1.4vw,14px)]',
};
</script>

<template>
  <span
    class="inline-grid place-items-center rounded-full text-white shrink-0 select-none leading-none font-bold shadow-xs"
    :class="[`cls-bg-${props.cls}`, sizeClass[props.size]]"
    :title="store.t.cls[props.cls].label"
    :aria-label="store.t.cls[props.cls].label"
    role="img"
  >
    <span v-if="CLS_SYM[props.cls]" class="font-mono-code tracking-tighter -ml-[0.04em]">
      {{ CLS_SYM[props.cls] }}
    </span>
    <svg v-else-if="props.cls === 'best'" viewBox="0 0 20 20" class="w-[70%] h-[70%]">
      <path d="M10 2.4l2.3 4.7 5.1.7-3.7 3.6.9 5.1L10 14.1l-4.6 2.4.9-5.1-3.7-3.6 5.1-.7z" fill="currentColor" />
    </svg>
    <svg v-else-if="props.cls === 'excellent'" viewBox="0 0 20 20" class="w-[70%] h-[70%]">
      <path d="M7 9.2l2.6-5.4c1.3 0 2.2 1 2 2.3l-.5 2.6h3.6c1 0 1.7.9 1.5 1.9l-1 4.6c-.2.8-.9 1.3-1.7 1.3H7zM3.5 9.2H6v7.3H3.5z" fill="currentColor" />
    </svg>
    <svg v-else-if="props.cls === 'good'" viewBox="0 0 20 20" class="w-[70%] h-[70%]">
      <path d="M4.6 10.6l3.4 3.4 7.4-7.9" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <svg v-else-if="props.cls === 'book'" viewBox="0 0 20 20" class="w-[70%] h-[70%]">
      <path d="M2.8 5.3c2.4-1.3 4.8-1.3 6.4.3v9.9c-1.6-1.3-4-1.3-6.4-.2zM17.2 5.3c-2.4-1.3-4.8-1.3-6.4.3v9.9c1.6-1.3 4-1.3 6.4-.2z" fill="currentColor" />
    </svg>
    <svg v-else-if="props.cls === 'forced'" viewBox="0 0 20 20" class="w-[70%] h-[70%]">
      <path d="M4 10h11M11 5.6l4.4 4.4-4.4 4.4" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <svg v-else-if="props.cls === 'miss'" viewBox="0 0 20 20" class="w-[70%] h-[70%]">
      <path d="M5.6 5.6l8.8 8.8M14.4 5.6l-8.8 8.8" fill="none" stroke="currentColor" stroke-width="2.9" stroke-linecap="round" />
    </svg>
  </span>
</template>
