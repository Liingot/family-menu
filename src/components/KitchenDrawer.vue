<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { CalendarDays, Refrigerator, X } from 'lucide-vue-next';
import FridgePanel from './FridgePanel.vue';
import MealCalendar from './MealCalendar.vue';

defineProps({
  spaceId: { type: String, default: '' },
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
    class="native-sheet-dialog m-auto mb-0 sm:mb-auto w-full max-w-md max-h-[90dvh] rounded-t-[28px] sm:rounded-[28px] bg-surface-100 text-ink-900 shadow-sheet overflow-hidden"
    @cancel.prevent="emit('switch', '')" @click.self="emit('switch', '')"
  >
    <div class="flex flex-col max-h-[90dvh]">
      <div class="pl-4 pr-2 pt-2 pb-3 bg-white border-b border-black/[0.06] shrink-0 space-y-2">
        <div class="sm:hidden flex justify-center pr-2" aria-hidden="true">
          <span class="w-10 h-1 rounded-full bg-black/15" />
        </div>
        <div class="flex items-center gap-2">
          <div class="flex flex-1 p-1 bg-surface-200/80 rounded-2xl" role="group" aria-label="切换功能">
            <button
              v-for="(name, key) in { fridge: '冰箱食材', calendar: '吃饭日历' }"
              :key="key" type="button" :aria-pressed="tab === key" :disabled="busy" :autofocus="tab === key"
              class="flex-1 flex items-center justify-center h-9 gap-1.5 rounded-xl text-sm font-bold transition"
              :class="tab === key ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-700'"
              @click="emit('switch', key)"
            >
              <component
                :is="key === 'fridge' ? Refrigerator : CalendarDays"
                class="w-4 h-4"
                :class="tab === key ? (key === 'fridge' ? 'text-fresh-600' : 'text-amber-600') : ''"
                aria-hidden="true"
              />
              {{ name }}
            </button>
          </div>
          <button type="button" aria-label="关闭面板" class="w-10 h-10 grid place-items-center rounded-full text-ink-500 hover:bg-surface-100" :disabled="busy" @click="emit('switch', '')">
            <X class="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>
      <FridgePanel
        v-if="tab === 'fridge'" :space-id="spaceId" :selected-ids="selectedIds" :busy="busy" :submit-error="submitError"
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
