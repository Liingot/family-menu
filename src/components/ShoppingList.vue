<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import {
  Beef, Carrot, Check, ChevronDown, CookingPot, Copy, Loader2, Plus, ShoppingBag, Trash2, Wheat,
} from 'lucide-vue-next';

const props = defineProps({
  shopping: { type: Object, default: null },
  dishCount: { type: Number, required: true },
  loading: Boolean,
  error: { type: String, default: '' },
  busyIds: { type: Array, default: () => [] },
  updating: Boolean,
});

const emit = defineEmits(['check-ingredient', 'refresh', 'update-shopping']);
const icons = { 肉蛋水产: Beef, 蔬菜水果: Carrot, 主食豆制品: Wheat, 额外物品: ShoppingBag, 已备齐: Check };
const pantry = /^(油|食用油|植物油|菜籽油|花生油|盐|食盐|食用盐|酱油|生抽|老抽|醋|米醋|白醋|陈醋|香醋|白糖|白砂糖|糖|料酒|蚝油|香油)$/;
const items = computed(() => props.shopping?.items || []);
const people = computed(() => props.shopping?.people ?? 2);
const busy = computed(() => props.updating || props.busyIds.length > 0);
const checkedCount = computed(() => items.value.filter((item) => item.checked).length);
const allChecked = computed(() => checkedCount.value === items.value.length);
const groups = computed(() => {
  const result = new Map();
  const spices = [];
  const ready = [];
  for (const item of items.value) {
    if (item.checked) ready.push(item);
    else if (!item.extra && pantry.test(item.name)) spices.push(item);
    else {
      if (!result.has(item.category)) result.set(item.category, []);
      result.get(item.category).push(item);
    }
  }
  if (spices.length) result.set('常备调料', spices);
  if (ready.length) result.set('已备齐', ready);
  return result;
});
const foldable = (category) => category === '常备调料' || category === '已备齐';
const missingText = computed(() => {
  const missing = props.shopping?.missing;
  return missing?.length ? `以下菜品未填写或暂未读到食材，请另外确认：${missing.join('、')}` : '';
});

const adding = ref(false);
const draft = ref('');
const extraName = computed(() => draft.value.trim().replace(/\s+/g, ' '));
const addButton = ref(null);
const addField = ref(null);
let submittedName = '';
async function toggleAdd() {
  adding.value = !adding.value;
  submittedName = '';
  draft.value = '';
  await nextTick();
  (adding.value ? addField : addButton).value?.focus();
}

function addExtra() {
  if (!busy.value && extraName.value) {
    submittedName = extraName.value;
    emit('update-shopping', { action: 'add', name: submittedName });
  }
}

// 保存与拉取清单分两次返回，看到新增项才收起，失败时保留草稿。
watch(items, (rows, previous) => {
  if (submittedName && submittedName === extraName.value && rows.some(
    (item) => item.extra && item.name === submittedName && !previous.some((old) => old.id === item.id)
  )) toggleAdd();
});

function setPeople(event) {
  const value = Number(event.target.value);
  event.target.value = String(people.value);
  emit('update-shopping', { action: 'people', people: value });
}

const list = ref(null);
async function checkItem(event, item) {
  const input = event.target;
  const visible = input.matches(':focus-visible')
    ? [...list.value.querySelectorAll('input')].filter((box) => box.offsetWidth) : [];
  const index = visible.indexOf(input);
  emit('check-ingredient', { id: item.id, checked: input.checked });
  // 勾选会移动该行，键盘焦点留在下一项。
  if (index !== -1) {
    await nextTick();
    (visible[index + 1] || visible[index - 1] || list.value?.querySelector('summary') || addButton.value)?.focus();
  }
}

const copiedText = ref('');
const manualCopy = ref(false);
const copyField = ref(null);
const copyAll = ref(false);
const listText = computed(() => {
  const title = copyAll.value ? `已备齐 ${checkedCount.value}/${items.value.length}` : `待买 ${items.value.length - checkedCount.value} 项`;
  const lines = [`买菜清单 · ${title}`];
  for (const [category, rows] of groups.value) {
    if (!copyAll.value && category === '已备齐') continue;
    lines.push('', category);
    for (const item of rows) {
      lines.push(`${item.checked ? '☑' : '☐'} ${item.name} ${item.amount}`.trim());
    }
  }
  if (missingText.value) lines.push('', missingText.value);
  return lines.join('\n');
});

async function copyList(all) {
  copyAll.value = all;
  const text = listText.value;
  try {
    await navigator.clipboard.writeText(text);
    copiedText.value = text;
  } catch {
    manualCopy.value = true;
    await nextTick();
    copyField.value?.focus();
    copyField.value?.select();
  }
}
</script>

<template>
  <div class="flex flex-col min-h-0">
    <div class="overflow-y-auto overscroll-contain px-4 py-3 space-y-3">
      <div v-if="error" role="alert" class="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 flex items-center justify-between gap-2">
        <span>{{ error }}</span>
        <button type="button" class="shrink-0 font-bold py-2" @click="emit('refresh')">重试</button>
      </div>
      <div v-if="loading && !shopping" role="status" class="py-12 flex justify-center gap-2 text-sm text-ink-700">
        <Loader2 class="w-5 h-5 animate-spin text-tomato-500" aria-hidden="true" />正在汇总食材…
      </div>
      <template v-else-if="shopping">
        <div class="flex items-center justify-between gap-2 text-sm">
          <div v-if="dishCount" class="flex items-center gap-2">
            <label
              class="relative inline-flex items-center h-9 pl-3 pr-2.5 gap-1.5 rounded-xl border border-surface-300/80 bg-white text-sm font-bold text-ink-900 shadow-sm cursor-pointer focus-within:ring-2 focus-within:ring-tomato-500/30 focus-within:border-tomato-500 transition"
              :class="{ 'opacity-50 pointer-events-none': busy }"
            >
              <span aria-hidden="true" class="tabular-nums leading-none">{{ people }} 人</span>
              <ChevronDown aria-hidden="true" class="w-4 h-4 text-ink-500 shrink-0" />
              <select
                aria-label="用餐人数" :value="people" :disabled="busy"
                class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                @change="setPeople"
              >
                <option v-for="n in 12" :key="n" :value="n">{{ n }} 人</option>
              </select>
            </label>
            <span class="text-xs text-ink-500">{{ dishCount }} 道菜 · 原谱按 2 人估算</span>
          </div>
          <span v-else class="text-ink-700 font-medium">额外采购</span>
          <button
            ref="addButton" type="button" :aria-expanded="adding" :disabled="updating"
            class="h-10 px-2.5 shrink-0 flex items-center gap-1 rounded-full text-tomato-600 hover:bg-tomato-50 font-bold disabled:opacity-50 transition" @click="toggleAdd"
          >
            <Plus v-if="!adding" class="w-4 h-4" aria-hidden="true" />
            {{ adding ? '取消' : '加物品' }}
          </button>
        </div>
        <form v-if="adding" class="flex gap-2" @submit.prevent="addExtra" @keydown.esc.stop="toggleAdd">
          <input
            ref="addField" v-model="draft" type="text" maxlength="40" :readonly="updating" aria-label="额外物品"
            placeholder="如 牛奶 2 盒" class="min-w-0 flex-1 px-3.5 h-11 rounded-xl border border-surface-300 bg-white text-base focus:outline-none focus:border-tomato-500"
          />
          <button
            type="submit" :disabled="busy || !extraName"
            class="bg-tomato-500 hover:bg-tomato-600 text-white text-sm font-bold h-11 px-4 rounded-xl disabled:opacity-50 active:scale-95 transition"
          >添加</button>
        </form>
        <p v-if="missingText" class="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 leading-relaxed break-words">
          {{ missingText }}
        </p>
        <p v-if="!items.length && !missingText" class="py-12 text-center text-sm text-ink-500">
          还没有要买的食材，可以先添加物品
        </p>
        <div ref="list" class="space-y-3">
          <component
            :is="foldable(category) ? 'details' : 'section'" v-for="[category, rows] in groups" :key="category"
            class="group space-y-2"
          >
            <component
              :is="foldable(category) ? 'summary' : 'h3'"
              class="flex items-center gap-1.5 font-bold text-sm text-ink-900"
              :class="{ 'h-11 cursor-pointer bg-white shadow-card rounded-2xl px-3.5 list-none [&::-webkit-details-marker]:hidden': foldable(category) }"
            >
              <component :is="icons[category] || CookingPot" aria-hidden="true" class="w-4 h-4" :class="category === '已备齐' ? 'text-fresh-600' : 'text-tomato-500'" />
              {{ category }}
              <span class="text-xs font-normal text-ink-500">{{ rows.length }}</span>
              <ChevronDown v-if="foldable(category)" aria-hidden="true" class="w-4 h-4 ml-auto text-ink-500 group-open:rotate-180 transition-transform" />
            </component>
            <div class="rounded-2xl bg-white shadow-card divide-y divide-surface-200 px-3.5">
              <div v-for="item in rows" :key="item.id" class="flex items-center">
                <label
                  class="flex items-center flex-1 min-w-0 min-h-12 gap-3 py-2.5 cursor-pointer"
                  :class="{ 'opacity-60 cursor-wait': busyIds.includes(item.id) }"
                >
                  <input
                    type="checkbox"
                    class="w-5 h-5 shrink-0 accent-fresh-500 focus-visible:ring-2 focus-visible:ring-fresh-500 focus-visible:ring-offset-2"
                    :checked="item.checked" :disabled="updating || busyIds.includes(item.id)"
                    @change="checkItem($event, item)"
                  />
                  <span class="flex-1 min-w-0">
                    <span class="block break-words font-semibold text-sm" :class="item.checked ? 'text-ink-500 line-through' : 'text-ink-900'">
                      {{ item.name }}
                    </span>
                    <span v-if="item.sources.length" class="block truncate text-[11px] text-ink-500">{{ item.sources.join('、') }}</span>
                  </span>
                  <span v-if="item.amount" class="text-right max-w-[44%] break-words text-sm text-ink-700">{{ item.amount }}</span>
                </label>
                <button
                  v-if="item.extra" type="button" :aria-label="'删除' + item.name" :disabled="busy"
                  class="h-11 w-11 flex items-center justify-center text-ink-500 hover:text-red-600 disabled:opacity-50"
                  @click="emit('update-shopping', { action: 'remove', id: item.id })"
                >
                  <Trash2 aria-hidden="true" class="w-4 h-4" />
                </button>
              </div>
            </div>
          </component>
        </div>
      </template>
    </div>
    <div v-if="items.length" class="shrink-0 px-4 pt-3 safe-bottom bg-white/95 backdrop-blur-md border-t border-black/[0.06]">
      <div v-if="manualCopy" class="mb-2">
        <label class="block text-xs text-ink-700">
          无法自动复制，请手动复制下方清单
          <textarea ref="copyField" class="block w-full mt-2 p-2.5 h-24 rounded-xl bg-surface-100 text-base" readonly :value="listText" @keydown.esc.stop="manualCopy = false" />
        </label>
      </div>
      <div class="flex items-center gap-2">
        <div class="flex-1 space-y-1.5">
          <p role="status" class="font-bold text-sm text-fresh-600 tabular-nums">已备齐 {{ checkedCount }}/{{ items.length }}</p>
          <div class="bg-surface-200 rounded-full h-1.5 overflow-hidden" aria-hidden="true">
            <div class="h-full bg-fresh-500 rounded-full transition-all duration-300" :style="{ width: checkedCount / items.length * 100 + '%' }" />
          </div>
        </div>
        <button
          v-if="manualCopy" type="button"
          class="h-11 px-5 text-sm font-semibold rounded-2xl bg-surface-100 text-ink-700"
          @click="manualCopy = false"
        >收起文本</button>
        <template v-else>
          <button
            v-if="checkedCount && !allChecked" type="button"
            class="h-11 px-2 text-sm font-semibold text-ink-700" aria-live="polite" @click="copyList(true)"
          >{{ copyAll && copiedText === listText ? '已复制' : '复制全部' }}</button>
          <button
            type="button"
            class="h-11 px-3.5 flex items-center justify-center gap-1.5 text-sm font-bold rounded-2xl bg-tomato-500 hover:bg-tomato-600 text-white shadow-sm active:scale-95 transition"
            aria-live="polite" @click="copyList(allChecked)"
          >
            <Check v-if="copyAll === allChecked && copiedText === listText" aria-hidden="true" class="w-4 h-4" />
            <Copy v-else aria-hidden="true" class="w-4 h-4" />
            {{ copyAll === allChecked && copiedText === listText ? '已复制' : allChecked ? '复制全部' : '复制待买' }}
          </button>
        </template>
      </div>
    </div>
  </div>
</template>
