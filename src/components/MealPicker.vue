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
    class="m-auto mb-0 sm:mb-auto w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-[28px] sm:rounded-[28px] bg-cream-100 text-ink-900 shadow-bar backdrop:bg-ink-900/50 backdrop:backdrop-blur-[2px]"
    @cancel.prevent="!busy && emit('close')"
    @click.self="!busy && emit('close')"
  >
    <div class="px-4 pt-4 safe-bottom-lg">
      <header class="flex items-center gap-3 mb-4">
        <span class="flex items-center justify-center w-11 h-11 rounded-2xl bg-warm-500/10 text-warm-600">
          <Dices class="w-6 h-6" aria-hidden="true" />
        </span>
        <div class="flex-1">
          <h2 id="meal-title" class="font-bold text-lg">今天就吃这桌</h2>
          <p class="text-xs text-ink-700 mt-0.5">一荤一素，配一道凉菜</p>
          <p v-if="selectedIds.length" class="text-xs text-ink-700 mt-0.5">保留已点的 {{ selectedIds.length }} 道菜</p>
        </div>
        <button
          type="button" aria-label="关闭帮我选" :disabled="busy"
          class="w-11 h-11 flex items-center justify-center rounded-full text-ink-700 hover:bg-cream-200"
          @click="emit('close')"
        >
          <X class="w-5 h-5" aria-hidden="true" />
        </button>
      </header>

      <div v-if="loading" role="status" class="py-16 flex justify-center items-center gap-2 text-sm text-ink-700">
        <Loader2 class="w-5 h-5 animate-spin text-warm-600" aria-hidden="true" />正在搭配…
      </div>
      <div v-else-if="loadError || meal.includes(undefined)" class="py-12 text-center">
        <p role="alert" class="text-sm text-ink-700">{{ loadError || '剩下的菜暂时凑不齐一桌' }}</p>
        <button type="button" class="mt-3 h-11 px-5 rounded-full bg-white text-warm-700 font-bold text-sm" @click="loadMeal">
          重新搭配
        </button>
      </div>
      <template v-else>
        <ul aria-live="polite" class="bg-white rounded-2xl border border-cream-200 px-3 divide-y divide-cream-200">
          <li v-for="(dish, i) in meal" :key="categories[i]" class="flex items-center gap-3 py-3">
            <img v-if="dish.image" :src="dish.image" alt="" class="w-16 h-16 max-[359px]:w-14 max-[359px]:h-14 rounded-xl object-cover" />
            <UtensilsCrossed v-else class="w-16 h-16 p-5 bg-cream-100 text-ink-500 rounded-xl" aria-hidden="true" />
            <div class="flex-1 min-w-0">
              <p class="text-[15px] font-bold break-words">{{ dish.name }}</p>
              <p class="mt-1 flex items-center gap-2 text-xs text-ink-700">
                <span :class="['text-warm-700', 'text-herb-600', 'text-ink-700'][i]">{{ categories[i] }}</span>
                {{ dish.cookTime }}
              </p>
            </div>
            <button
              type="button" :aria-label="`换一道${categories[i]}，当前是${dish.name}`"
              :disabled="busy || available[i].length < 2"
              class="shrink-0 inline-flex items-center gap-1 h-11 px-1 text-xs font-semibold text-warm-700 disabled:opacity-40 active:scale-95"
              @click="swap(i)"
            >
              <RefreshCw class="w-3.5 h-3.5" aria-hidden="true" />换一道
            </button>
          </li>
        </ul>
        <p v-if="submitError" role="alert" class="mt-3 text-sm text-red-700">{{ submitError }}</p>
        <div class="mt-4 flex gap-3 text-sm font-bold">
          <button
            type="button" :disabled="busy || available.every(group => group.length < 2)"
            class="flex items-center justify-center gap-1.5 h-12 px-5 rounded-2xl border border-cream-300 bg-white disabled:opacity-50 active:scale-95"
            @click="categories.forEach((_, i) => swap(i))"
          >
            <Shuffle class="w-4 h-4" aria-hidden="true" />换一桌
          </button>
          <button
            type="button" :disabled="busy"
            class="flex-1 flex items-center justify-center gap-2 h-12 rounded-2xl bg-warm-600 hover:bg-warm-700 text-white disabled:opacity-60 active:scale-95"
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
