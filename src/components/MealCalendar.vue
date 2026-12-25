<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { ChevronLeft, ChevronRight, Loader2, RotateCcw, UtensilsCrossed } from 'lucide-vue-next';
import { api } from '../api/client.js';

const props = defineProps({
  initialDate: String,
  menuUpdatedAt: String,
  selectedIds: { type: Array, required: true },
  busy: Boolean,
  submitError: String,
});
const emit = defineEmits(['date', 'guide', 'repeat']);

// 与菜单记录使用同一北京时间日期，跨月计算使用 UTC 避免设备时区和夏令时影响。
const dateKey = (time) => new Date(time).toISOString().slice(0, 10);
const today = dateKey(Date.now() + 8 * 3600000);
const selected = ref(props.initialDate || today);
const month = computed(() => selected.value.slice(0, 7));
const year = computed(() => Number(month.value.slice(0, 4)));
const number = computed(() => Number(month.value.slice(5)));
const firstColumn = computed(() => (new Date(month.value + '-01').getUTCDay() || 7));
const dates = computed(() => {
  const length = new Date(Date.UTC(year.value, number.value, 0)).getUTCDate();
  return Array.from({ length }, (_, i) => month.value + '-' + String(i + 1).padStart(2, '0'));
});
const days = ref({});
const dishes = computed(() => days.value[selected.value] || []);
const available = computed(() => dishes.value.filter((dish) => !dish.unavailable));
const canRepeat = computed(() => available.value.some((dish) => !props.selectedIds.includes(dish.id)));
const loading = ref(false);
const error = ref('');
const grid = ref(null);
let requestId = 0;

async function loadMonth() {
  const id = ++requestId;
  loading.value = true;
  error.value = '';
  days.value = {};
  try {
    const data = await api.getCalendar(month.value);
    if (id !== requestId) return;
    if (!data?.days || data.month !== month.value) throw new Error('日历加载失败，请重试');
    days.value = data.days;
  } catch (err) {
    if (id === requestId) error.value = err.message || '日历加载失败，请重试';
  } finally {
    if (id === requestId) loading.value = false;
  }
}

// 沿用菜单同步信号，另一台设备标记做好时才重新读取记录。
watch([month, () => props.menuUpdatedAt], loadMonth, { immediate: true });
watch(selected, (date) => emit('date', date));
onBeforeUnmount(() => requestId++);

function changeMonth(step) {
  const lastDay = dateKey(Date.UTC(year.value, number.value + step, 0));
  selected.value = lastDay > today ? today : lastDay;
}

async function moveDay(event) {
  const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
  if (!delta || props.busy) return;
  event.preventDefault();
  const date = dateKey(Date.parse(selected.value) + delta * 86400000);
  if (date > today) return;
  selected.value = date;
  await nextTick();
  grid.value?.querySelector('[aria-pressed="true"]')?.focus();
}
</script>

<template>
  <div class="min-h-0 overflow-y-auto px-4 py-3 safe-bottom-lg">
    <div class="rounded-2xl bg-white border border-cream-200 p-2">
      <div class="flex items-center">
        <button
          type="button" aria-label="上个月" :disabled="busy" @click="changeMonth(-1)"
          class="flex items-center justify-center h-10 w-10 rounded-full text-ink-700 hover:bg-cream-100"
        >
          <ChevronLeft class="h-5 w-5" aria-hidden="true" />
        </button>
        <h2 class="font-bold text-[15px] tabular-nums" aria-live="polite">{{ year }}年{{ number }}月</h2>
        <button
          type="button" aria-label="下个月" :disabled="busy || month === today.slice(0, 7)" @click="changeMonth(1)"
          class="flex items-center justify-center h-10 w-10 rounded-full text-ink-700 hover:bg-cream-100 disabled:opacity-30"
        >
          <ChevronRight class="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          type="button" :disabled="busy" class="ml-auto h-10 px-2 text-xs text-warm-700 font-bold"
          @click="selected = today"
        >回今天</button>
      </div>
      <div ref="grid" class="grid grid-cols-7 text-center" role="group" aria-label="选择用餐日期" @keydown="moveDay">
        <span v-for="day in '一二三四五六日'" :key="day" aria-hidden="true" class="text-xs leading-7 text-ink-700">{{ day }}</span>
        <button
          v-for="(date, index) in dates" :key="date" type="button"
          :style="index === 0 ? { gridColumnStart: firstColumn } : null"
          :disabled="busy || date > today" :tabindex="selected === date ? 0 : -1"
          :aria-pressed="selected === date" :aria-current="today === date ? 'date' : undefined"
          :aria-label="date + (days[date]?.length ? '，做了' + days[date].length + '道菜' : '')"
          class="flex justify-center items-center h-10 rounded-xl text-sm tabular-nums disabled:opacity-30 focus-visible:outline-warm-600"
          @click="selected = date"
        >
          <span
            class="relative flex justify-center items-center w-9 h-9 rounded-full"
            :class="selected === date ? 'text-white bg-warm-600 font-bold'
              : date === today ? 'text-warm-700 font-bold bg-warm-500/10' : 'text-ink-900'"
          >
            {{ index + 1 }}
            <span
              v-if="days[date]?.length" aria-hidden="true" class="absolute bottom-0.5 h-1.5 w-1.5 rounded-full"
              :class="selected === date ? 'bg-white' : 'bg-herb-500'"
            />
          </span>
        </button>
      </div>
    </div>

    <p v-if="loading" role="status" class="flex justify-center items-center gap-2 py-8 text-sm text-ink-700">
      <Loader2 class="h-4 w-4 animate-spin" aria-hidden="true" />正在读取记录…
    </p>
    <div v-else-if="error" role="alert" class="flex items-center justify-between gap-2 mt-3 text-sm text-ink-700">
      {{ error }}
      <button type="button" class="shrink-0 h-11 px-3 font-bold text-warm-700" @click="loadMonth">重试</button>
    </div>
    <template v-else>
      <div class="flex items-center justify-between gap-2 mt-3 min-h-11">
        <h3 class="font-bold text-[15px]" aria-live="polite">
          {{ selected === today ? '今天' : number + '月' + Number(selected.slice(-2)) + '日' }}
          <span v-if="dishes.length" class="ml-1 text-xs font-normal text-ink-700">{{ dishes.length }} 道菜</span>
        </h3>
        <button
          v-if="available.length" type="button" :disabled="busy || !canRepeat" @click="emit('repeat', selected)"
          class="flex items-center justify-center gap-1 h-10 px-3 rounded-xl text-sm font-bold bg-warm-600 text-white disabled:bg-cream-200 disabled:text-ink-700"
        >
          <Loader2 v-if="busy" class="w-4 h-4 animate-spin" aria-hidden="true" />
          <RotateCcw v-else-if="canRepeat" class="w-4 h-4" aria-hidden="true" />
          {{ busy ? '正在加入…' : canRepeat ? '再吃一次' : '已在今日菜单' }}
        </button>
      </div>
      <p v-if="submitError" role="alert" class="mb-2 text-sm text-red-700">{{ submitError }}</p>
      <ul v-if="dishes.length" class="mt-1 rounded-2xl bg-white border border-cream-200 px-3 divide-y divide-cream-200">
        <li v-for="dish in dishes" :key="dish.id">
          <button
            type="button" :disabled="busy || dish.unavailable"
            class="flex items-center w-full gap-3 py-3 text-left"
            @click="emit('guide', dish)"
          >
            <img v-if="dish.image && !dish.unavailable" :src="dish.image" alt="" class="h-12 w-12 shrink-0 object-cover rounded-xl" />
            <UtensilsCrossed v-else class="h-12 w-12 shrink-0 rounded-xl p-3 text-ink-500 bg-cream-100" aria-hidden="true" />
            <span class="flex-1 min-w-0 break-words">
              <span v-if="!dish.unavailable" class="sr-only">查看做法</span>
              <span class="block font-bold text-sm">{{ dish.name }}</span>
              <span v-if="dish.note" class="block text-xs text-ink-700 mt-1">{{ dish.note }}</span>
            </span>
            <span v-if="dish.unavailable" class="text-xs text-ink-700">已下架</span>
            <span v-else-if="selectedIds.includes(dish.id)" class="text-xs text-herb-600">已点</span>
            <ChevronRight v-if="!dish.unavailable" class="w-4 h-4 shrink-0 text-ink-500" aria-hidden="true" />
          </button>
        </li>
      </ul>
      <div v-else class="rounded-2xl bg-white px-2 py-5 text-center text-sm text-ink-700">
        <p class="font-bold">这天还没有做菜记录</p>
        <p class="mt-1.5 text-xs">在「今日菜单」勾选已做好的菜，就会记在这里</p>
      </div>
    </template>
  </div>
</template>
