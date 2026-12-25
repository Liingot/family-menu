<script setup>
import { computed, ref, watch } from 'vue';
import { Check, Loader2, Plus, UtensilsCrossed, X } from 'lucide-vue-next';
import { api } from '../api/client.js';

const props = defineProps({
  spaceId: { type: String, default: '' },
  selectedIds: { type: Array, required: true },
  busy: Boolean,
  submitError: { type: String, default: '' },
});
const emit = defineEmits(['guide', 'add']);
const common = ['番茄', '鸡蛋', '土豆', '青椒', '猪肉', '牛肉', '豆腐', '黄瓜'];
const storageKey = computed(() =>
  props.spaceId ? `fm_fridge_ingredients:${props.spaceId}` : 'fm_fridge_ingredients'
);
const ingredients = ref([]);

function loadSavedIngredients(key) {
  ingredients.value = [];
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved)) {
      const names = saved.filter((name) => typeof name === 'string' && name.trim() && name.length <= 20);
      ingredients.value = [...new Set(names.map((name) => name.trim()))].slice(0, 40);
    }
  } catch {
    // 隐私模式或旧数据异常时，仍可在当前面板选择食材。
  }
}

watch(storageKey, (key) => loadSavedIngredients(key), { immediate: true });

const choices = computed(() => [...new Set([...common, ...ingredients.value])]);
const draft = ref('');
const inputError = ref('');

function addNames(text) {
  const names = text.split(/[\s,，、;；]+/).filter(Boolean);
  const next = [...new Set([...ingredients.value, ...names])];
  if (!names.length) inputError.value = '请填写食材名称';
  else if (names.some((name) => name.length > 20)) inputError.value = '每种食材名称最多 20 个字';
  else if (next.length > 40) inputError.value = '最多选择 40 种食材';
  else {
    if (next.length !== ingredients.value.length) ingredients.value = next;
    inputError.value = '';
    return true;
  }
}

function toggle(name) {
  if (ingredients.value.includes(name)) {
    ingredients.value = ingredients.value.filter((item) => item !== name);
    inputError.value = '';
  } else addNames(name);
}

function addDraft() {
  if (addNames(draft.value)) draft.value = '';
}

watch(ingredients, (names) => {
  try {
    if (names.length) localStorage.setItem(storageKey.value, JSON.stringify(names));
    else localStorage.removeItem(storageKey.value);
  } catch {
    // 存储不可用不会影响本次匹配。
  }
});

const sections = [
  { key: 'ready', title: '现在就能做' },
  { key: 'almost', title: '再买一样就能做' },
];
const results = ref(null);
const expanded = ref({});
const loadError = ref('');
const retry = ref(0);

watch([ingredients, retry], ([names], _, onCleanup) => {
  results.value = null;
  loadError.value = '';
  expanded.value = {};
  if (!names.length) return;
  let stale = false;
  const timer = setTimeout(async () => {
    try {
      const data = await api.matchFridge(names);
      if (!Array.isArray(data?.ready) || !Array.isArray(data?.almost)) throw new Error('暂时无法匹配菜谱');
      if (!stale) results.value = data;
    } catch (err) {
      if (!stale) loadError.value = err.message || '匹配失败，请重试';
    }
  }, 220);
  onCleanup(() => {
    stale = true;
    clearTimeout(timer);
  });
}, { immediate: true });
</script>

<template>
  <div class="min-h-0 overflow-y-auto px-4 py-3.5 safe-bottom-lg overscroll-contain">
    <div class="flex items-center justify-between h-9">
      <h2 class="font-extrabold text-[15px] text-ink-900">冰箱里有什么？</h2>
      <button
        v-if="ingredients.length" type="button" class="h-9 px-2 text-xs font-semibold text-ink-700 hover:text-ink-900 rounded-full"
        @click="ingredients = []; inputError = ''"
      >清空已选 {{ ingredients.length }} 种</button>
    </div>
    <div class="grid grid-cols-4 gap-2 mt-1.5">
      <button
        v-for="name in choices" :key="name" type="button"
        :aria-pressed="ingredients.includes(name)"
        class="min-h-10 rounded-xl text-[13px] font-semibold px-2 py-1 flex items-center justify-center gap-1 active:scale-95 transition"
        :class="[
          ingredients.includes(name) ? 'bg-fresh-500 text-white shadow-sm' : 'bg-white shadow-card text-ink-700 hover:text-ink-900',
          name.length > 6 ? 'col-span-4' : name.length > 2 ? 'col-span-2' : '',
        ]"
        @click="toggle(name)"
      >
        <span class="break-all">{{ name }}</span>
        <component
          :is="common.includes(name) ? Check : X" v-if="ingredients.includes(name)"
          class="shrink-0 w-3.5 h-3.5" aria-hidden="true"
        />
      </button>
    </div>
    <form class="mt-3 flex gap-2" @submit.prevent="addDraft">
      <input
        v-model="draft" type="text" maxlength="840" aria-label="其他食材"
        placeholder="其他食材，用空格隔开"
        class="flex-1 min-w-0 h-11 rounded-xl bg-white border border-surface-300 px-3.5 text-base focus:outline-none focus:border-tomato-500"
        @input="inputError = ''"
      />
      <button
        type="submit" :disabled="!draft.trim()"
        class="h-11 px-4 text-sm font-bold text-tomato-600 rounded-xl bg-white shadow-card disabled:opacity-45 active:scale-95 transition"
      >添加</button>
    </form>
    <p v-if="inputError" role="alert" class="mt-2 text-sm text-red-700">{{ inputError }}</p>
    <p class="mt-2 text-xs text-ink-500 leading-relaxed">按主料估算，不核对分量和油盐、葱姜蒜等辅料。已选食材仅保存在本机。</p>
    <p v-if="submitError" role="alert" class="mt-3 text-sm text-red-700">{{ submitError }}</p>
    <div v-if="loadError" role="alert" class="mt-5 p-3.5 bg-white shadow-card rounded-2xl flex items-center gap-3 text-sm">
      <span class="flex-1">{{ loadError }}</span>
      <button type="button" class="h-10 px-2 font-bold text-tomato-600" @click="retry++">重试</button>
    </div>
    <p v-else-if="!ingredients.length" class="mt-6 mb-4 text-center text-sm text-ink-500">试试选「番茄」和「鸡蛋」，看看能做什么</p>
    <p v-else-if="!results" role="status" class="flex items-center justify-center gap-2 py-6 text-sm text-ink-700">
      <Loader2 class="w-4 h-4 animate-spin text-tomato-500" aria-hidden="true" />正在匹配菜谱…
    </p>
    <p v-else-if="!results.ready.length && !results.almost.length" role="status" class="py-6 text-center text-sm text-ink-500">
      暂时没有合适的菜，试试再选几种食材
    </p>
    <template v-else>
      <p class="sr-only" role="status">现在能做 {{ results.ready.length }} 道，差一样食材 {{ results.almost.length }} 道</p>
      <section v-for="{ key, title } in sections" :key="key" class="mt-5">
        <h3 class="flex items-center gap-2 text-[15px] font-extrabold text-ink-900 mb-2">
          {{ title }} <span class="text-xs font-medium text-ink-500">{{ results[key].length }} 道</span>
        </h3>
        <p v-if="!results[key].length" class="text-xs text-ink-500">暂时没有匹配的菜</p>
        <ul v-else class="rounded-2xl px-3.5 bg-white shadow-card divide-y divide-surface-200">
          <li
            v-for="dish in results[key].slice(0, expanded[key] ? undefined : 3)"
            :key="dish.id" class="flex items-center gap-2 py-2.5"
          >
            <button
              type="button" class="flex items-center flex-1 min-w-0 text-left gap-3 rounded-xl"
              :aria-label="'查看' + dish.name + '做法'"
              :aria-description="dish.missing.length ? '还缺' + dish.missing.join('、') : dish.matched.join('、')"
              :disabled="busy" @click="emit('guide', dish)"
            >
              <img v-if="dish.image" :src="dish.image" alt="" loading="lazy" class="w-14 h-14 rounded-xl object-cover shrink-0 bg-surface-200" />
              <UtensilsCrossed v-else aria-hidden="true" class="w-14 h-14 p-4 shrink-0 rounded-xl bg-surface-100 text-ink-500" />
              <span class="min-w-0 break-all">
                <span class="block text-sm font-bold text-ink-900">{{ dish.name }}</span>
                <span v-if="dish.missing.length" class="block mt-1 text-xs font-medium text-tomato-600">还缺 {{ dish.missing.join('、') }}</span>
                <span v-else class="block mt-1 text-xs font-medium text-fresh-600">{{ dish.matched.join('、') }}</span>
              </span>
            </button>
            <button
              type="button" class="w-11 h-11 shrink-0 flex items-center justify-center rounded-full active:scale-90 transition"
              :aria-label="(selectedIds.includes(dish.id) ? '已点' : '点菜') + '「' + dish.name + '」'"
              :disabled="busy || selectedIds.includes(dish.id)" @click="emit('add', dish)"
            >
              <span class="w-8 h-8 rounded-full text-white flex items-center justify-center shadow-sm" :class="selectedIds.includes(dish.id) ? 'bg-fresh-500' : 'bg-tomato-500'">
                <component :is="selectedIds.includes(dish.id) ? Check : Plus" class="w-4 h-4" :stroke-width="2.6" aria-hidden="true" />
              </span>
            </button>
          </li>
        </ul>
        <button
          v-if="results[key].length > 3" type="button" class="w-full h-10 mt-1 font-semibold text-sm text-tomato-600"
          :aria-expanded="!!expanded[key]" @click="expanded[key] = !expanded[key]"
        >{{ expanded[key] ? '收起' : '查看全部 ' + results[key].length + ' 道' }}</button>
      </section>
    </template>
  </div>
</template>
