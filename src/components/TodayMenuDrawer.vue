<script setup>
import { ref, computed, watch } from 'vue';
import { Check, Copy, Ellipsis, Eye, EyeOff, Heart, KeyRound, LogOut, Pencil, RefreshCw, ShoppingBasket, Trash2, Utensils, X } from 'lucide-vue-next';
import ShoppingList from './ShoppingList.vue';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  items: {
    type: Array,
    default: () => [],
  },
  busyId: {
    type: String,
    default: '',
  },
  myDeviceId: {
    type: String,
    default: '',
  },
  myOrdererName: {
    type: String,
    default: '',
  },
  passcode: {
    type: String,
    default: '',
  },
  syncing: {
    type: Boolean,
    default: false,
  },
  initialShopping: Boolean,
  shopping: { type: Object, default: null },
  shoppingLoading: Boolean,
  shoppingUpdating: Boolean,
  shoppingError: { type: String, default: '' },
  shoppingBusyIds: { type: Array, default: () => [] },
});

const emit = defineEmits([
  'close',
  'open-guide',
  'toggle-done',
  'update-note',
  'me-too',
  'remove',
  'clear',
  'refresh',
  'update-orderer',
  'shopping-open',
  'update-shopping',
  'check-ingredient',
  'copy-passcode',
  'leave-space',
]);

const QUICK_NOTES = ['少辣', '不要葱', '不放香菜', '清淡点'];
const vFocus = { mounted: (el) => el.focus() };
const vReveal = { mounted: (el) => el.scrollIntoView({ block: 'nearest' }) };

const editingNoteId = ref('');
const noteDraft = ref('');
const confirmClear = ref(false);
const moreId = ref('');
const activeFilter = ref('all');
const editingName = ref(false);
const nameDraft = ref('');
const shoppingOpen = ref(false);
const revealPasscode = ref(false);
const confirmLeave = ref(false);

function showShopping(open) {
  if (shoppingOpen.value === open) return;
  shoppingOpen.value = open;
  confirmClear.value = false;
  moreId.value = '';
  emit('shopping-open', open);
}

function getVoters(item) {
  if (Array.isArray(item?.voters) && item.voters.length > 0) return item.voters;
  if (item?.orderedById) {
    return [{ id: item.orderedById, name: item.orderedBy || '' }];
  }
  return [];
}

function getVoteState(item) {
  const voters = getVoters(item);
  if (voters.length === 0) return 'mine';
  const iVoted = Boolean(props.myDeviceId && voters.some((v) => v.id === props.myDeviceId));
  const otherVoted = voters.some((v) => !props.myDeviceId || v.id !== props.myDeviceId);
  if (iVoted && otherVoted) return 'both';
  if (otherVoted) return 'other';
  return 'mine';
}

function getOtherVoterLabel(item) {
  const others = getVoters(item).filter((v) => !props.myDeviceId || v.id !== props.myDeviceId);
  if (others.length === 0) return '';
  return others[0].name || 'TA';
}

function sortWithBothFirst(list) {
  return [...list].sort((a, b) => {
    const aBoth = getVoteState(a) === 'both' ? 1 : 0;
    const bBoth = getVoteState(b) === 'both' ? 1 : 0;
    if (aBoth !== bBoth) return bBoth - aBoth;
    return 0;
  });
}

const doneCount = computed(() => props.items.filter((i) => i.done).length);
const bothItems = computed(() => props.items.filter((i) => getVoteState(i) === 'both'));
const otherItems = computed(() =>
  props.items.filter((i) => {
    const s = getVoteState(i);
    return s === 'other' || s === 'both';
  })
);
const myItems = computed(() =>
  props.items.filter((i) => {
    const s = getVoteState(i);
    return s === 'mine' || s === 'both';
  })
);
const otherFilterLabel = computed(() => {
  const names = [
    ...new Set(otherItems.value.map((i) => getOtherVoterLabel(i) || 'TA')),
  ];
  return names.length === 1 ? names[0] : 'TA';
});

const filters = computed(() => [
  { id: 'all', label: '全部', count: props.items.length },
  { id: 'both', label: '都想吃', count: bothItems.value.length },
  { id: 'other', label: `${otherFilterLabel.value}点的`, count: otherItems.value.length },
  { id: 'mine', label: '我点的', count: myItems.value.length },
].filter((filter) => filter.count));

const filteredItems = computed(() => {
  if (activeFilter.value === 'both') return bothItems.value;
  if (activeFilter.value === 'other') return sortWithBothFirst(otherItems.value);
  if (activeFilter.value === 'mine') return sortWithBothFirst(myItems.value);
  return sortWithBothFirst(props.items);
});

function ordererLabel(item) {
  const state = getVoteState(item);
  if (state === 'both') return `都想吃 ×${getVoters(item).length}`;
  if (state === 'other') return `${getOtherVoterLabel(item)}点的`;
  const voters = getVoters(item);
  const mine = voters.find((v) => v.id === props.myDeviceId);
  return `${mine?.name || item.orderedBy || '我'}点的`;
}

watch(
  () => props.open,
  (isOpen) => {
    showShopping(isOpen && props.initialShopping);
    if (!isOpen) {
      confirmClear.value = false;
      moreId.value = '';
      editingNoteId.value = '';
      editingName.value = false;
      activeFilter.value = 'all';
      revealPasscode.value = false;
      confirmLeave.value = false;
    }
  },
  { immediate: true }
);

watch(
  () => [bothItems.value.length, otherItems.value.length, myItems.value.length],
  ([bothLen, otherLen, myLen]) => {
    if (activeFilter.value === 'both' && bothLen === 0) activeFilter.value = 'all';
    if (activeFilter.value === 'other' && otherLen === 0) activeFilter.value = 'all';
    if (activeFilter.value === 'mine' && myLen === 0) activeFilter.value = 'all';
  }
);

function startEditName() {
  nameDraft.value = props.myOrdererName || '';
  editingName.value = true;
}

function saveName() {
  emit('update-orderer', nameDraft.value.trim().slice(0, 16));
  editingName.value = false;
}

function closeRow(event, item) {
  if (moreId.value === item.dishId) moreId.value = '';
  else if (editingNoteId.value === item.dishId) editingNoteId.value = '';
  else return;
  event.stopPropagation();
  event.currentTarget.querySelector('[aria-expanded]').focus();
}

function handleFocus({ target }) {
  if (moreId.value && target.matches(':focus-visible') && !target.closest('[data-expanded]')) {
    moreId.value = '';
  }
}

function startEditNote(item) {
  if (editingNoteId.value === item.dishId) return;
  editingNoteId.value = item.dishId;
  noteDraft.value = item.note || '';
}

function appendQuickNote(tag) {
  const cur = noteDraft.value.trim();
  if (!cur) {
    noteDraft.value = tag;
  } else if (!cur.includes(tag)) {
    noteDraft.value = `${cur}、${tag}`.slice(0, 60);
  }
}

function saveNote(item) {
  emit('update-note', { dishId: item.dishId, note: noteDraft.value.trim() });
  editingNoteId.value = '';
}

function handleClear() {
  if (!confirmClear.value) {
    confirmClear.value = true;
    return;
  }
  confirmClear.value = false;
  emit('clear');
}

function handleLeaveSpace() {
  if (!confirmLeave.value) {
    confirmLeave.value = true;
    return;
  }
  confirmLeave.value = false;
  emit('leave-space');
}
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink-900/45 backdrop-blur-[4px]"
        role="dialog"
        aria-label="今日菜单和买菜清单"
        @click.self="emit('close')"
        @keydown.esc="emit('close')"
      >
        <div
          @click="moreId = ''"
          @focusin="handleFocus"
          class="sheet-panel w-full sm:max-w-md bg-surface-100 rounded-t-[28px] sm:rounded-[28px] max-h-[85dvh] flex flex-col shadow-sheet overflow-hidden"
        >
          <div class="px-4 pt-2 pb-3 bg-white border-b border-black/[0.06] shrink-0 space-y-2.5">
            <!-- 移动端顶部拉手条 -->
            <div class="sm:hidden flex justify-center pb-0.5" aria-hidden="true">
              <span class="w-10 h-1 rounded-full bg-black/15" />
            </div>

            <div class="flex items-center justify-between gap-2">
              <div role="group" aria-label="切换清单" class="flex flex-1 p-1 bg-surface-200/80 rounded-2xl">
                <button
                  type="button"
                  :aria-pressed="!shoppingOpen"
                  class="flex-1 h-9 flex items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition"
                  :class="!shoppingOpen ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-700'"
                  @click="showShopping(false)"
                >
                  <Utensils aria-hidden="true" class="w-4 h-4" :class="!shoppingOpen ? 'text-tomato-500' : ''" />
                  今日菜单
                </button>
                <button
                  type="button"
                  :aria-pressed="shoppingOpen"
                  class="flex-1 h-9 flex items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition"
                  :class="shoppingOpen ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-700'"
                  @click="showShopping(true)"
                >
                  <ShoppingBasket aria-hidden="true" class="w-4 h-4" :class="shoppingOpen ? 'text-tomato-500' : ''" />
                  买菜清单
                </button>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  class="p-2 rounded-full text-ink-500 hover:bg-surface-100 active:scale-95 transition"
                  :aria-label="shoppingOpen ? '刷新买菜清单' : '刷新最新菜单'"
                  @click="emit('refresh')"
                >
                  <RefreshCw class="w-4 h-4" :class="syncing || (shoppingOpen && shoppingLoading) ? 'animate-spin text-tomato-500' : ''" />
                </button>
                <button
                  type="button"
                  class="p-2 -mr-1.5 rounded-full text-ink-500 hover:bg-surface-100"
                  v-focus
                  aria-label="关闭菜单"
                  @click="emit('close')"
                >
                  <X class="w-5 h-5" />
                </button>
              </div>
            </div>

            <div v-if="!shoppingOpen" class="flex items-center gap-2 text-xs">
              <p class="shrink-0 text-ink-700 font-medium">已做好 {{ doneCount }}/{{ items.length }} 道</p>
              <button
                v-if="!editingName"
                type="button"
                class="ml-auto min-w-0 inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-surface-100 hover:bg-surface-200 text-ink-700 transition"
                @click="startEditName"
              >
                <Pencil aria-hidden="true" class="shrink-0 w-3 h-3 text-tomato-500" />
                <span class="truncate">{{ myOrdererName || '设个称呼' }}</span>
              </button>
              <button
                v-if="items.length > 0"
                type="button"
                class="px-2.5 h-8 shrink-0 rounded-full font-semibold transition"
                :class="[confirmClear ? 'bg-red-600 text-white' : 'bg-surface-100 text-ink-700 hover:text-red-600', { 'ml-auto': editingName }]"
                @click="handleClear"
                @blur="confirmClear = false"
              >
                {{ confirmClear ? '确认清空？' : '清空' }}
              </button>
            </div>

            <div v-if="!shoppingOpen && otherItems.length" class="flex gap-1.5 overflow-x-auto no-scrollbar">
              <button
                v-for="filter in filters"
                :key="filter.id"
                type="button"
                :aria-pressed="activeFilter === filter.id"
                class="flex shrink-0 items-center gap-1 px-2.5 h-8 rounded-full text-xs font-semibold transition"
                :class="activeFilter === filter.id ? 'bg-ink-900 text-white shadow-sm' : 'bg-surface-100 text-ink-700'"
                @click="activeFilter = filter.id"
              >
                <Heart v-if="filter.id === 'both'" aria-hidden="true" class="w-3 h-3 fill-current text-rose-500" />
                <span class="max-w-24 truncate">{{ filter.label }}</span>
                {{ filter.count }}
              </button>
            </div>

            <div v-if="!shoppingOpen && editingName" class="flex items-center gap-1.5 pt-1">
              <input
                v-focus
                aria-label="我的称呼"
                v-model="nameDraft"
                type="text"
                maxlength="16"
                placeholder="你的称呼"
                class="flex-1 min-w-0 h-9 px-3 rounded-xl bg-surface-50 border border-surface-300 text-xs text-ink-900 focus:outline-none focus:border-tomato-500"
                @keyup.enter="saveName"
                @keydown.esc.stop="editingName = false"
              />
              <button
                type="button"
                class="px-3.5 h-9 rounded-xl bg-tomato-500 text-white text-xs font-semibold shrink-0"
                @click="saveName"
              >
                保存
              </button>
              <button
                type="button"
                class="px-2.5 h-9 rounded-xl bg-surface-200 text-ink-700 text-xs shrink-0"
                @click="editingName = false"
              >
                取消
              </button>
            </div>
          </div>

          <ShoppingList
            v-if="shoppingOpen"
            :shopping="shopping"
            :dish-count="items.length"
            :loading="shoppingLoading"
            :updating="shoppingUpdating"
            @update-shopping="emit('update-shopping', $event)"
            :error="shoppingError"
            :busy-ids="shoppingBusyIds"
            @refresh="emit('refresh')"
            @check-ingredient="emit('check-ingredient', $event)"
          />
          <div v-show="!shoppingOpen" class="flex-1 overflow-y-auto overscroll-contain p-4 space-y-2.5 safe-bottom-lg">
            <div v-if="filteredItems.length === 0" class="py-12 text-center text-sm text-ink-500">
              还没有选菜，回到页面挑想吃的菜吧～
            </div>

            <article
              v-for="item in filteredItems"
              :key="item.dishId"
              @keydown.esc="closeRow($event, item)"
              :data-expanded="moreId === item.dishId || undefined"
              class="rounded-2xl p-3 space-y-2 transition shadow-card"
              :class="
                item.done
                  ? 'bg-white/75 ring-1 ring-fresh-500/30'
                  : getVoteState(item) === 'both'
                    ? 'bg-rose-50/60 ring-1 ring-rose-200'
                    : 'bg-white'
              "
            >
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  :disabled="busyId === item.dishId"
                  class="w-10 h-10 -ml-2 flex items-center justify-center shrink-0 rounded-full"
                  :aria-label="`标记${item.name}已做好`"
                  :aria-pressed="item.done"
                  @click="emit('toggle-done', item)"
                >
                  <span
                    class="w-6 h-6 rounded-full flex items-center justify-center transition"
                    :class="item.done ? 'bg-fresh-500 text-white' : 'border-2 border-surface-300 hover:border-fresh-500'"
                  >
                    <Check v-if="item.done" aria-hidden="true" class="w-3.5 h-3.5" :stroke-width="3" />
                  </span>
                </button>

                <button
                  type="button"
                  class="flex-1 min-w-0 flex items-center gap-2.5 text-left rounded-xl"
                  @click="emit('open-guide', item.dishId)"
                >
                  <img
                    v-if="item.image"
                    :src="item.image"
                    alt=""
                    class="w-12 h-12 rounded-xl object-cover shrink-0 bg-surface-200"
                  />
                  <span
                    v-else
                    aria-hidden="true"
                    class="w-12 h-12 rounded-xl shrink-0 bg-gradient-to-br from-tomato-500/20 to-amber-100 text-tomato-700 font-bold text-sm flex items-center justify-center"
                  >
                    {{ item.name.slice(0, 2) }}
                  </span>
                  <span class="min-w-0">
                    <span class="sr-only">查看做法</span>
                    <span class="block text-[15px] font-bold break-words" :class="item.done ? 'line-through text-ink-500' : 'text-ink-900'">
                      {{ item.name }}
                    </span>
                    <span
                      class="flex items-center gap-1 mt-0.5 text-xs"
                      :class="getVoteState(item) === 'both' ? 'text-rose-600 font-medium' : 'text-ink-500'"
                    >
                      <Heart v-if="getVoteState(item) === 'both'" aria-hidden="true" class="shrink-0 w-3 h-3 fill-current" />
                      <span class="truncate">{{ ordererLabel(item) }}</span>
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  class="w-10 h-10 -mr-2 shrink-0 flex items-center justify-center rounded-full hover:bg-surface-100"
                  :class="moreId === item.dishId ? 'bg-surface-100 text-tomato-600' : 'text-ink-700'"
                  :aria-label="`${item.name}的更多操作`"
                  :aria-expanded="moreId === item.dishId"
                  @click.stop="moreId = moreId === item.dishId ? '' : item.dishId"
                >
                  <Ellipsis aria-hidden="true" class="w-5 h-5" />
                </button>
              </div>

              <div v-if="moreId === item.dishId" v-reveal class="flex items-center gap-2 border-t border-surface-200 pt-2">
                <button
                  type="button"
                  class="flex-1 flex justify-center items-center gap-1 h-9 rounded-xl bg-surface-100 text-sm font-medium text-ink-700"
                  @click="startEditNote(item)"
                >
                  <Pencil aria-hidden="true" class="w-3.5 h-3.5" />
                  {{ item.note ? '编辑备注' : '加口味备注' }}
                </button>
                <button
                  type="button"
                  :disabled="busyId === item.dishId"
                  class="flex-1 flex justify-center items-center gap-1 h-9 rounded-xl bg-red-50 text-sm font-medium text-red-700 disabled:opacity-60"
                  @click="emit('remove', item)"
                >
                  <Trash2 aria-hidden="true" class="w-3.5 h-3.5" />
                  移除
                </button>
              </div>

              <div v-if="getVoteState(item) === 'other' || (item.note && editingNoteId !== item.dishId)" class="ml-10 flex flex-wrap gap-2 items-center">
                <button
                  v-if="getVoteState(item) === 'other'"
                  type="button"
                  :disabled="busyId === item.dishId"
                  class="inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-xs font-semibold active:scale-95 disabled:opacity-60"
                  @click="emit('me-too', item)"
                >
                  <Heart aria-hidden="true" class="w-3.5 h-3.5" />
                  我也想吃
                </button>
                <button
                  v-if="item.note && editingNoteId !== item.dishId"
                  type="button"
                  class="text-xs text-tomato-700 bg-tomato-50 px-2.5 py-1.5 rounded-lg break-all text-left font-medium"
                  @click="startEditNote(item)"
                >
                  <span class="sr-only">编辑备注</span>{{ item.note }}
                </button>
              </div>

              <!-- 行内口味备注 -->
              <div v-if="editingNoteId === item.dishId" class="pt-2 border-t border-surface-200 space-y-2">
                <div class="flex gap-1.5">
                  <input
                    v-focus
                    aria-label="口味备注"
                    v-model="noteDraft"
                    type="text"
                    maxlength="60"
                    placeholder="例如：少辣、不要葱"
                    class="flex-1 min-w-0 h-9 px-3 rounded-xl bg-surface-50 border border-surface-300 text-xs text-ink-900 focus:outline-none focus:border-tomato-500"
                    @keyup.enter="saveNote(item)"
                  />
                  <button
                    type="button"
                    class="px-3.5 h-9 rounded-xl bg-tomato-500 text-white text-xs font-semibold"
                    @click="saveNote(item)"
                  >
                    保存
                  </button>
                  <button
                    type="button"
                    class="px-2.5 h-9 rounded-xl bg-surface-200 text-ink-700 text-xs"
                    @click="editingNoteId = ''"
                  >
                    取消
                  </button>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="tag in QUICK_NOTES"
                    :key="tag"
                    type="button"
                    class="px-2.5 py-1 rounded-full bg-surface-100 text-ink-700 text-[11px] font-medium"
                    @click="appendQuickNote(tag)"
                  >
                    + {{ tag }}
                  </button>
                </div>
              </div>
            </article>
          </div>

          <!-- 抽屉底部极简家庭口令管理条（仅今日菜单页显示，避免挤占买菜底部操作栏） -->
          <div
            v-if="!shoppingOpen"
            class="px-4 py-2.5 safe-bottom bg-white/95 backdrop-blur-md border-t border-black/[0.06] shrink-0 flex items-center gap-2 text-xs"
          >
            <div class="flex items-center gap-1.5 min-w-0 flex-1 text-ink-700">
              <KeyRound class="w-3.5 h-3.5 text-tomato-500 shrink-0" aria-hidden="true" />
              <span class="truncate font-medium">
                {{ passcode ? (revealPasscode ? passcode : '••••••') : '已连接专属厨房' }}
              </span>
              <button
                v-if="passcode"
                type="button"
                :aria-label="revealPasscode ? '隐藏家庭口令' : '查看家庭口令'"
                class="w-7 h-7 rounded-full hover:bg-surface-100 text-ink-500 flex items-center justify-center shrink-0"
                @click="revealPasscode = !revealPasscode"
              >
                <EyeOff v-if="revealPasscode" class="w-3.5 h-3.5" aria-hidden="true" />
                <Eye v-else class="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            <button
              v-if="passcode"
              type="button"
              class="h-8 px-2.5 rounded-full bg-surface-100 hover:bg-surface-200 text-ink-900 font-semibold inline-flex items-center gap-1 shrink-0 active:scale-95 transition"
              @click="emit('copy-passcode')"
            >
              <Copy class="w-3 h-3 text-tomato-600" aria-hidden="true" />复制口令
            </button>
            <button
              type="button"
              class="h-8 px-2.5 rounded-full font-semibold inline-flex items-center gap-1 shrink-0 active:scale-95 transition"
              :class="confirmLeave ? 'bg-red-600 text-white' : 'bg-surface-100 hover:bg-surface-200 text-ink-700'"
              @click="handleLeaveSpace"
              @blur="confirmLeave = false"
            >
              <LogOut class="w-3 h-3" aria-hidden="true" />{{ confirmLeave ? '确认切换？' : '切换厨房' }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
