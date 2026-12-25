<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { CalendarDays, Refrigerator, X } from 'lucide-vue-next';
import FridgePanel from './FridgePanel.vue';
import MealCalendar from './MealCalendar.vue';

defineProps({
  tab: { type: String, required: true },
  initialDate: String,
  menuUpdatedAt: String,
  selectedIds: { type: Array, required: true },
  busy: Boolean,
  submitError: String,
});
const emit = defineEmits(['switch', 'guide', 'date', 'add', 'repeat']);
const dialog = ref(null);
let overflow;
onMounted(() => {
  overflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  dialog.value.showModal();
});
onBeforeUnmount(() => {
  dialog.value.close();
  document.body.style.overflow = overflow;
});
</script>

<template>
  <dialog
    ref="dialog" aria-label="冰箱食材和吃饭日历"
    class="m-auto mb-0 sm:mb-auto w-full max-w-md max-h-[90dvh] rounded-t-[28px] sm:rounded-[28px] bg-cream-100 text-ink-900 shadow-bar overflow-hidden backdrop:bg-ink-900/50 backdrop:backdrop-blur-[2px]"
    @cancel.prevent="emit('switch', '')" @click.self="emit('switch', '')"
  >
    <div class="flex flex-col max-h-[90dvh]">
      <div class="flex items-center pl-4 pr-2 py-3 gap-2 bg-white border-b border-cream-200 shrink-0">
        <div class="flex flex-1 p-1 bg-cream-100 rounded-2xl" role="group" aria-label="切换功能">
          <button
            v-for="(name, key) in { fridge: '冰箱食材', calendar: '吃饭日历' }"
            :key="key" type="button" :aria-pressed="tab === key" :disabled="busy" :autofocus="tab === key"
            class="flex-1 flex items-center justify-center h-10 gap-1.5 rounded-xl text-sm font-bold"
            :class="tab === key ? 'bg-white text-warm-700 shadow-sm' : 'text-ink-700'"
            @click="emit('switch', key)"
          >
            <component :is="key === 'fridge' ? Refrigerator : CalendarDays" class="w-4 h-4" aria-hidden="true" />
            {{ name }}
          </button>
        </div>
        <button type="button" aria-label="关闭面板" class="w-11 h-11 grid place-items-center rounded-full text-ink-700" :disabled="busy" @click="emit('switch', '')">
          <X class="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
      <FridgePanel
        v-if="tab === 'fridge'" :selected-ids="selectedIds" :busy="busy" :submit-error="submitError"
        @guide="emit('guide', $event)" @add="emit('add', $event)"
      />
      <MealCalendar
        v-else :initial-date="initialDate" :menu-updated-at="menuUpdatedAt"
        :selected-ids="selectedIds" :busy="busy" :submit-error="submitError"
        @date="emit('date', $event)" @guide="emit('guide', $event)" @repeat="emit('repeat', $event)"
      />
    </div>
  </dialog>
</template>
