<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ChevronDown, History } from 'lucide-vue-next';

const props = defineProps({ terms: { type: Array, required: true } });
defineEmits(['select']);

const list = ref(null);
const expanded = ref(false);
const cutoff = ref(null);
let observer;

function measureRows() {
  // 按实际换行位置折叠，保留后续标签的布局，方便屏幕变宽后重新计算。
  const buttons = [...list.value.children];
  const rows = new Set();
  const index = buttons.findIndex((button) => rows.add(button.offsetTop).size > 3);
  if (index === -1) {
    cutoff.value = null;
    expanded.value = false;
    return;
  }
  const last = buttons[index - 1];
  cutoff.value = { index, height: last.offsetTop + last.offsetHeight };
}

onMounted(() => {
  measureRows();
  if (typeof ResizeObserver === 'undefined') return;
  observer = new ResizeObserver(measureRows);
  observer.observe(list.value);
});
watch(() => props.terms, measureRows, { flush: 'post' });
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <section aria-labelledby="history-title" class="mb-4 pb-4 border-b border-surface-300/70">
    <div class="flex items-center justify-between h-11 -mt-2 mb-1">
      <h2 id="history-title" class="flex items-center gap-1.5 text-[15px] font-bold text-ink-900">
        <History class="w-4 h-4 text-tomato-500" aria-hidden="true" />
        最近搜索
      </h2>
      <button
        v-if="cutoff" type="button" :aria-expanded="expanded" aria-controls="history-terms"
        class="flex items-center gap-1 h-11 px-2 -mr-2 text-[13px] font-semibold text-tomato-600 rounded-xl"
        @click="expanded = !expanded"
      >
        {{ expanded ? '收起' : '展开' }}
        <ChevronDown class="w-4 h-4 transition-transform" :class="{ 'rotate-180': expanded }" aria-hidden="true" />
      </button>
    </div>
    <div class="overflow-hidden" :style="cutoff && !expanded ? { maxHeight: cutoff.height + 'px' } : null">
      <div id="history-terms" ref="list" class="relative flex flex-wrap gap-2 py-0.5">
        <button
          v-for="(term, index) in terms" :key="term" type="button" :title="term"
          class="h-9 px-3.5 max-w-full truncate rounded-full bg-white shadow-card text-[13px] font-medium text-ink-700 hover:text-ink-900 active:bg-surface-200 focus-visible:outline-tomato-600 focus-visible:-outline-offset-2 transition"
          :class="{ invisible: !expanded && cutoff && index >= cutoff.index }"
          @click="$emit('select', term)"
        >{{ term }}</button>
      </div>
    </div>
  </section>
</template>
