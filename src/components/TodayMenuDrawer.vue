<script setup>
import { ref, computed } from 'vue';
import { BookOpen, Check, Trash2, X } from 'lucide-vue-next';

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
});

const emit = defineEmits(['close', 'open-guide', 'toggle-done', 'update-note', 'remove', 'clear']);

const QUICK_NOTES = ['少辣', '不要葱', '不放香菜', '清淡点'];

const editingNoteId = ref('');
const noteDraft = ref('');
const confirmClear = ref(false);

const doneCount = computed(() => props.items.filter((i) => i.done).length);

function startEditNote(item) {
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
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink-900/50 backdrop-blur-[2px]"
      @click.self="
        confirmClear = false;
        emit('close');
      "
    >
      <div
        class="w-full sm:max-w-md bg-cream-100 rounded-t-[28px] sm:rounded-[28px] max-h-[82vh] flex flex-col shadow-bar overflow-hidden"
      >
        <div class="px-5 py-4 bg-white border-b border-cream-200 flex items-center justify-between shrink-0">
          <div>
            <h2 class="text-lg font-bold text-ink-900">今天要做的菜</h2>
            <p class="text-xs text-ink-500 mt-0.5">
              共 {{ items.length }} 道 · 已做好 {{ doneCount }} 道 · 点菜品可看制作图解
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button
              v-if="items.length > 0"
              type="button"
              class="px-2.5 py-1 rounded-xl text-xs font-medium transition"
              :class="confirmClear ? 'bg-red-600 text-white' : 'bg-cream-100 text-ink-500 hover:text-red-600'"
              @click="handleClear"
            >
              {{ confirmClear ? '确认清空？' : '清空' }}
            </button>
            <button
              type="button"
              class="p-2 -mr-2 rounded-full text-ink-500 hover:bg-cream-100"
              aria-label="关闭菜单"
              @click="
                confirmClear = false;
                emit('close');
              "
            >
              <X class="w-5 h-5" />
            </button>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto p-4 space-y-2.5 safe-bottom-lg">
          <div v-if="items.length === 0" class="py-12 text-center text-sm text-ink-500">
            还没有选菜，回到页面挑想吃的菜吧～
          </div>

          <article
            v-for="item in items"
            :key="item.dishId"
            class="bg-white rounded-2xl border p-3 space-y-2 transition"
            :class="item.done ? 'border-herb-500/30 bg-white/80' : 'border-cream-200'"
          >
            <div class="flex items-center gap-3">
              <!-- 做好了勾选圈 -->
              <button
                type="button"
                :disabled="busyId === item.dishId"
                class="w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition"
                :class="
                  item.done
                    ? 'bg-herb-500 text-white'
                    : 'border-2 border-cream-300 hover:border-herb-500'
                "
                :aria-label="`标记${item.name}已做好`"
                @click="emit('toggle-done', item)"
              >
                <Check v-if="item.done" class="w-3.5 h-3.5" :stroke-width="3" />
              </button>

              <!-- 实拍缩略图或文字兜底 -->
              <img
                v-if="item.image"
                :src="item.image"
                :alt="item.name"
                class="w-14 h-14 rounded-xl object-cover shrink-0 bg-cream-200 cursor-pointer"
                @click="emit('open-guide', item.dishId)"
              />
              <div
                v-else
                class="w-14 h-14 rounded-xl shrink-0 bg-gradient-to-br from-warm-500/20 to-amber-100 text-warm-700 font-bold text-sm flex items-center justify-center cursor-pointer"
                @click="emit('open-guide', item.dishId)"
              >
                {{ item.name.slice(0, 2) }}
              </div>

              <div
                class="flex-1 min-w-0 cursor-pointer"
                @click="emit('open-guide', item.dishId)"
              >
                <div class="flex items-center gap-1.5">
                  <h3
                    class="text-[15px] font-bold truncate"
                    :class="item.done ? 'line-through text-ink-500' : 'text-ink-900'"
                  >
                    {{ item.name }}
                  </h3>
                  <span class="px-1.5 py-0.5 rounded bg-cream-100 text-ink-500 text-[10px] shrink-0">
                    {{ item.cuisine }}
                  </span>
                </div>
                <div class="flex items-center gap-2 mt-1">
                  <span
                    v-if="item.note"
                    class="text-xs text-warm-700 bg-warm-500/10 px-2 py-0.5 rounded-md truncate"
                    @click.stop="startEditNote(item)"
                  >
                    {{ item.note }}
                  </span>
                  <button
                    v-else
                    type="button"
                    class="text-[11px] text-ink-500 hover:text-warm-600"
                    @click.stop="startEditNote(item)"
                  >
                    + 加口味备注
                  </button>
                </div>
              </div>

              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  class="px-2.5 h-8 rounded-xl bg-cream-100 hover:bg-cream-200 text-ink-900 text-xs font-semibold inline-flex items-center gap-1"
                  @click="emit('open-guide', item.dishId)"
                >
                  <BookOpen class="w-3.5 h-3.5 text-warm-600" />
                  <span>图解</span>
                </button>
                <button
                  type="button"
                  :disabled="busyId === item.dishId"
                  class="p-2 rounded-xl text-ink-500 hover:bg-red-50 hover:text-red-600"
                  aria-label="移除"
                  @click="emit('remove', item)"
                >
                  <Trash2 class="w-4 h-4" />
                </button>
              </div>
            </div>

            <!-- 行内口味备注 -->
            <div v-if="editingNoteId === item.dishId" class="pt-2 border-t border-cream-200 space-y-2">
              <div class="flex gap-1.5">
                <input
                  v-model="noteDraft"
                  type="text"
                  maxlength="60"
                  placeholder="例如：少辣、不要葱"
                  class="flex-1 h-9 px-3 rounded-xl bg-cream-50 border border-cream-300 text-xs text-ink-900 focus:outline-none focus:border-warm-500"
                  @keyup.enter="saveNote(item)"
                />
                <button
                  type="button"
                  class="px-3 h-9 rounded-xl bg-warm-500 text-white text-xs font-semibold"
                  @click="saveNote(item)"
                >
                  保存
                </button>
                <button
                  type="button"
                  class="px-2.5 h-9 rounded-xl bg-cream-200 text-ink-700 text-xs"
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
                  class="px-2.5 py-0.5 rounded-full bg-cream-100 text-ink-700 text-[11px]"
                  @click="appendQuickNote(tag)"
                >
                  + {{ tag }}
                </button>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  </Teleport>
</template>
