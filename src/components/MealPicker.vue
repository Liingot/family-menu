<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { Dices, Loader2, RefreshCw, Shuffle, UtensilsCrossed, X } from 'lucide-vue-next';
import { api } from '../api/client.js';

const props = defineProps({
  busy: Boolean,
  selectedIds: { type: Array, required: true },
  submitError: { type: String, default: '' },
});
const emit = defineEmits(['close', 'confirm']);
const categories = ['荤菜', '素菜', '凉菜'];
const dialog = ref(null);
const loading = ref(true);
const loadError = ref('');
const groups = ref([]);
const available = computed(() =>
  groups.value.map((group) => group.filter((dish) => !props.selectedIds.includes(dish.id)))
);
const meal = computed(() => available.value.map((group) => group[0]));

async function loadMeal() {
  loading.value = true;
  loadError.value = '';
  try {
    const data = await api.getMeal();
    const seen = new Set();
    groups.value = categories.map((_, index) => {
      const group = data?.groups?.[index];
      if (!Array.isArray(group)) return [];
      return group.filter((dish) => {
        if (!dish?.id || seen.has(dish.id)) return false;
        seen.add(dish.id);
        return true;
      });
    });
  } catch (err) {
    loadError.value = err.message || '搭配失败，请重试';
  } finally {
    loading.value = false;
  }
}

function swap(index) {
  const group = groups.value[index];
  const current = group.indexOf(meal.value[index]);
  group.push(...group.splice(0, current + 1));
}

let previousOverflow;
onMounted(() => {
  dialog.value.showModal();
  previousOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  loadMeal();
});
onBeforeUnmount(() => {
  dialog.value.close();
  document.body.style.overflow = previousOverflow;
});
</script>

<template>
  <dialog
    ref="dialog"
    aria-labelledby="meal-title"
    class="native-sheet-dialog m-auto mb-0 sm:mb-auto w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-[28px] sm:rounded-[28px] bg-surface-100 text-ink-900 shadow-sheet"
    @cancel.prevent="!busy && emit('close')"
    @click.self="!busy && emit('close')"
  >
    <div class="px-4 pt-2 safe-bottom-lg">
      <div class="sm:hidden flex justify-center pb-2.5" aria-hidden="true">
        <span class="w-10 h-1 rounded-full bg-black/15" />
      </div>
      <header class="flex items-center gap-3 mb-4 pt-1">
        <span class="flex items-center justify-center w-11 h-11 rounded-2xl bg-tomato-50 text-tomato-600 shrink-0">
          <Dices class="w-6 h-6" aria-hidden="true" />
        </span>
        <div class="flex-1 min-w-0">
          <h2 id="meal-title" class="font-extrabold text-lg text-ink-900">今天就吃这桌</h2>
          <p class="text-xs text-ink-500 mt-0.5">一荤一素，配一道凉菜</p>
          <p v-if="selectedIds.length" class="text-xs text-ink-500 mt-0.5">保留已点的 {{ selectedIds.length }} 道菜</p>
        </div>
        <button
          type="button" aria-label="关闭帮我选" :disabled="busy"
          class="w-10 h-10 flex items-center justify-center rounded-full text-ink-500 hover:bg-surface-200 transition"
          @click="emit('close')"
        >
          <X class="w-5 h-5" aria-hidden="true" />
        </button>
      </header>

      <div v-if="loading" role="status" class="py-16 flex justify-center items-center gap-2 text-sm text-ink-700">
        <Loader2 class="w-5 h-5 animate-spin text-tomato-500" aria-hidden="true" />正在搭配…
      </div>
      <div v-else-if="loadError || meal.includes(undefined)" class="py-12 text-center">
        <p role="alert" class="text-sm text-ink-700">{{ loadError || '剩下的菜暂时凑不齐一桌' }}</p>
        <button type="button" class="mt-3 h-11 px-5 rounded-full bg-white shadow-card text-tomato-600 font-bold text-sm" @click="loadMeal">
          重新搭配
        </button>
      </div>
      <template v-else>
        <ul aria-live="polite" class="bg-white rounded-2xl shadow-card px-3.5 divide-y divide-surface-200">
          <li v-for="(dish, i) in meal" :key="categories[i]" class="flex items-center gap-3 py-3">
            <img v-if="dish.image" :src="dish.image" alt="" class="w-16 h-16 max-[359px]:w-14 max-[359px]:h-14 rounded-2xl object-cover bg-surface-200 shrink-0" />
            <UtensilsCrossed v-else class="w-16 h-16 p-5 bg-surface-100 text-ink-500 rounded-2xl shrink-0" aria-hidden="true" />
            <div class="flex-1 min-w-0">
              <p class="text-[15px] font-bold text-ink-900 break-words">{{ dish.name }}</p>
              <p class="mt-1.5 flex items-center gap-2 text-xs text-ink-500">
                <span
                  class="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                  :class="['bg-tomato-50 text-tomato-700', 'bg-fresh-50 text-fresh-700', 'bg-surface-100 text-ink-700'][i]"
                >{{ categories[i] }}</span>
                <span>{{ dish.cookTime }}</span>
              </p>
            </div>
            <button
              type="button" :aria-label="`换一道${categories[i]}，当前是${dish.name}`"
              :disabled="busy || available[i].length < 2"
              class="shrink-0 inline-flex items-center gap-1 h-9 px-2.5 rounded-full bg-surface-100 hover:bg-surface-200 text-xs font-semibold text-tomato-600 disabled:opacity-40 active:scale-95 transition"
              @click="swap(i)"
            >
              <RefreshCw class="w-3.5 h-3.5" aria-hidden="true" />换一道
            </button>
          </li>
        </ul>
        <p v-if="submitError" role="alert" class="mt-3 text-sm text-red-700">{{ submitError }}</p>
        <div class="mt-4 flex gap-2.5 text-sm font-bold">
          <button
            type="button" :disabled="busy || available.every(group => group.length < 2)"
            class="flex items-center justify-center gap-1.5 h-12 px-5 rounded-2xl bg-white shadow-card text-ink-900 disabled:opacity-50 active:scale-95 transition"
            @click="categories.forEach((_, i) => swap(i))"
          >
            <Shuffle class="w-4 h-4" aria-hidden="true" />换一桌
          </button>
          <button
            type="button" :disabled="busy"
            class="flex-1 flex items-center justify-center gap-2 h-12 rounded-2xl bg-tomato-500 hover:bg-tomato-600 text-white shadow-sm disabled:opacity-60 active:scale-95 transition"
            @click="emit('confirm', meal)"
          >
            <Loader2 v-if="busy" class="w-4 h-4 animate-spin" aria-hidden="true" />
            {{ busy ? '正在加入…' : '加入菜单' }}
          </button>
        </div>
      </template>
    </div>
  </dialog>
</template>
