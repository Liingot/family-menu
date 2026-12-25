<script setup>
import { computed } from 'vue';
import { Check, Heart, Loader2, Plus, UtensilsCrossed } from 'lucide-vue-next';

const props = defineProps({
  dish: { type: Object, required: true },
  compact: Boolean,
  busy: Boolean,
  vote: { type: String, required: true },
  otherName: String,
});
defineEmits(['guide', 'toggle']);

const action = computed(() => ({
  none: '点菜',
  mine: '已点，取消',
  other: (props.otherName || 'TA') + '已点，我也想吃',
  both: '两人都想吃，撤回我的选择',
}[props.vote]));
</script>

<template>
  <article
    class="relative min-w-0"
    :class="compact ? '' : 'bg-white rounded-2xl shadow-[0_3px_12px_-6px_rgba(43,33,24,0.14)]'"
  >
    <button
      type="button"
      :aria-label="'查看' + dish.name + '做法'"
      class="block w-full text-left active:opacity-80 transition rounded-2xl focus-visible:outline-warm-600"
      @click="$emit('guide', dish)"
    >
      <span
        class="relative flex items-center justify-center bg-cream-200 overflow-hidden"
        :class="compact ? 'aspect-square rounded-xl' : 'aspect-[4/3] rounded-t-2xl'"
      >
        <img v-if="dish.image" :src="dish.image" alt="" :loading="compact ? 'eager' : 'lazy'" class="w-full h-full object-cover" />
        <UtensilsCrossed v-else class="w-6 h-6 text-warm-700/60" />
        <span
          v-if="!compact && vote === 'other'"
          class="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-ink-900/70 text-white text-[11px] font-medium max-w-[86%] truncate"
        >{{ otherName }}点的</span>
      </span>
      <span v-if="compact" class="block truncate text-xs font-medium text-center mt-1.5">{{ dish.name }}</span>
      <span v-else class="block pl-3 pr-11 py-2.5">
        <span class="line-clamp-2 break-words font-bold text-[15px] leading-5">{{ dish.name }}</span>
        <span class="block truncate text-[11px] text-ink-700 pt-0.5">
          <span v-if="dish.cookTime" class="max-[359px]:hidden">{{ dish.cuisine }} · </span>
          {{ dish.cookTime || dish.cuisine }}
        </span>
      </span>
    </button>
    <button
      type="button"
      :aria-label="action + '「' + dish.name + '」'"
      :title="action"
      :disabled="busy"
      class="absolute flex items-center justify-center rounded-full active:scale-90 transition focus-visible:outline-warm-600"
      :class="compact ? 'bottom-[22px] right-0 w-9 h-9' : 'bottom-2 right-0.5 w-11 h-11'"
      @click="$emit('toggle', dish)"
    >
      <span
        class="rounded-full flex items-center justify-center"
        :class="[
          compact ? 'w-6 h-6 shadow-sm ring-1 ring-white/60' : 'w-8 h-8',
          vote === 'both' ? 'bg-rose-500 text-white'
            : vote === 'other' ? 'bg-rose-50 text-rose-600'
            : vote === 'mine' ? 'bg-herb-500 text-white'
            : compact ? 'bg-white text-warm-600' : 'bg-warm-500 text-white',
        ]"
      >
        <component
          :is="busy ? Loader2 : vote === 'none' ? Plus : vote === 'mine' ? Check : Heart"
          :class="[compact ? 'h-4 w-4' : 'h-5 w-5', busy ? 'animate-spin' : vote === 'both' ? 'fill-current' : '']"
          :stroke-width="2.6"
          aria-hidden="true"
        />
      </span>
    </button>
  </article>
</template>
