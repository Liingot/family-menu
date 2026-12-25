<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue';
import { Check, Clock, Flame, Heart, Plus, Sparkles, Star, Trash2, UtensilsCrossed, X } from 'lucide-vue-next';
import CookingStageIcon from './CookingStageIcon.vue';

const props = defineProps({
  dish: {
    type: Object,
    default: null,
  },
  loadingDetail: {
    type: Boolean,
    default: false,
  },
  detailError: {
    type: String,
    default: '',
  },
  selected: {
    type: Boolean,
    default: false,
  },
  voteState: {
    type: String,
    default: 'none',
  },
  orderedByText: {
    type: String,
    default: '',
  },
  busy: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['close', 'toggle', 'retry', 'delete-custom']);
const zoomPhoto = ref('');
const confirmDelete = ref(false);
let pressedInsidePanel = false;

watch(
  () => props.dish?.id,
  () => {
    confirmDelete.value = false;
    zoomPhoto.value = '';
    pressedInsidePanel = false;
  }
);

function onBackdropPointerDown(e) {
  pressedInsidePanel = e.target !== e.currentTarget;
}

function onBackdropClick(e) {
  const ignore = pressedInsidePanel;
  pressedInsidePanel = false;
  if (ignore) return;
  if (e.target === e.currentTarget) {
    emit('close');
  }
}

function onKeydown(e) {
  if (e.key !== 'Escape') return;
  if (zoomPhoto.value) {
    zoomPhoto.value = '';
  } else if (props.dish) {
    emit('close');
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown);
});

function handleDeleteCustom() {
  if (!confirmDelete.value) {
    confirmDelete.value = true;
    return;
  }
  emit('delete-custom', props.dish);
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="dish"
      class="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 bg-ink-900/55 backdrop-blur-[2px] cursor-pointer"
      @pointerdown="onBackdropPointerDown"
      @click="onBackdropClick"
    >
      <div
        class="w-full sm:max-w-md bg-cream-100 rounded-t-[28px] sm:rounded-[28px] max-h-[76%] sm:max-h-[80%] flex flex-col shadow-bar overflow-hidden cursor-default"
      >
        <!-- 可滚动主体 -->
        <div class="flex-1 overflow-y-auto">
          <!-- 顶部沉浸成品大图（无图时显示暖色质感封面） -->
          <div class="relative h-48 sm:h-52 w-full bg-gradient-to-br from-warm-600 via-warm-500 to-amber-500 overflow-hidden shrink-0">
            <img
              v-if="dish.image"
              :src="dish.image"
              :alt="dish.name"
              class="w-full h-full object-cover"
            />
            <div v-else class="w-full h-full flex items-center justify-center">
              <UtensilsCrossed class="w-16 h-16 text-white/30" />
            </div>
            <div class="absolute inset-0 bg-gradient-to-t from-ink-900/80 via-ink-900/15 to-transparent" />

            <button
              type="button"
              class="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-ink-900/45 backdrop-blur text-white flex items-center justify-center hover:bg-ink-900/70"
              aria-label="关闭做法图解"
              @click="emit('close')"
            >
              <X class="w-5 h-5" />
            </button>

            <div class="absolute bottom-3.5 left-4 right-4 text-white">
              <div class="flex items-center gap-2 mb-1">
                <span v-if="dish.illustrated" class="text-[10px] px-2 py-0.5 rounded-full bg-black/50">AI 示意图</span>
                <span class="px-2.5 py-0.5 rounded-full bg-warm-500 text-white text-xs font-bold">
                  {{ dish.cuisine }}
                </span>
                <span
                  v-if="dish.cookTime"
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 backdrop-blur text-[11px]"
                >
                  <Clock class="w-3 h-3" />
                  {{ dish.cookTime }}
                </span>
                <span class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white/20 backdrop-blur text-[11px]">
                  <Star
                    v-for="n in dish.difficulty || 2"
                    :key="n"
                    class="w-2.5 h-2.5 fill-amber-300 text-amber-300"
                  />
                </span>
              </div>
              <h2 class="text-xl sm:text-2xl font-bold tracking-tight">{{ dish.name }}</h2>
              <p v-if="dish.tagline" class="text-xs text-white/85 mt-1 leading-relaxed line-clamp-2">
                {{ dish.tagline }}
              </p>
            </div>
          </div>

          <div class="p-4 space-y-5">
            <!-- 实时拉取详情骨架态 -->
            <div v-if="loadingDetail" class="space-y-4 animate-pulse">
              <div class="bg-white rounded-2xl p-4 space-y-3 border border-cream-200/80">
                <div class="h-4 bg-cream-200 rounded w-24" />
                <div class="grid grid-cols-2 gap-2">
                  <div v-for="n in 6" :key="n" class="h-8 bg-cream-100 rounded-xl" />
                </div>
              </div>
              <div class="space-y-3">
                <div v-for="n in 3" :key="n" class="bg-white rounded-2xl p-4 border border-cream-200/80 flex gap-3">
                  <div class="w-10 h-10 rounded-xl bg-cream-200 shrink-0" />
                  <div class="flex-1 space-y-2">
                    <div class="h-3 bg-cream-200 rounded w-1/3" />
                    <div class="h-4 bg-cream-100 rounded w-full" />
                  </div>
                </div>
              </div>
            </div>

            <!-- 加载失败重试 -->
            <div
              v-else-if="detailError"
              class="bg-white rounded-2xl p-6 text-center space-y-3 border border-cream-200"
            >
              <p class="text-sm text-ink-700">{{ detailError }}</p>
              <button
                type="button"
                class="px-4 py-2 rounded-xl bg-warm-500 text-white text-xs font-semibold"
                @click="emit('retry')"
              >
                重新拉取制作图解
              </button>
            </div>

            <!-- 完整食材与制作图解 -->
            <template v-else>
              <section
                v-if="dish.ingredients?.length"
                class="bg-white rounded-2xl p-4 border border-cream-200/80 shadow-sm"
              >
                <div class="flex items-center justify-between mb-3">
                  <h3 class="text-base font-bold text-ink-900">准备食材</h3>
                  <span class="text-xs text-ink-500">共 {{ dish.ingredients.length }} 项</span>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <div
                    v-for="(item, idx) in dish.ingredients"
                    :key="idx"
                    class="px-3 py-2 rounded-xl bg-cream-100/90 text-xs text-ink-900 font-medium leading-snug flex items-start gap-1.5"
                  >
                    <span class="w-1.5 h-1.5 rounded-full bg-warm-500 shrink-0 mt-1.5" />
                    <span>{{ item }}</span>
                  </div>
                </div>
              </section>

              <section v-if="dish.steps?.length" class="space-y-3">
                <div class="flex items-center justify-between px-1">
                  <h3 class="text-base font-bold text-ink-900">制作图解</h3>
                  <span class="text-xs text-ink-500">
                    {{ dish.hasStepPhotos ? '含步骤实拍图 · 点图可放大' : '按步骤照做即可' }}
                  </span>
                </div>

                <div class="space-y-3">
                  <div
                    v-for="(step, idx) in dish.steps"
                    :key="idx"
                    class="bg-white rounded-2xl p-3.5 border border-cream-200/80 shadow-sm space-y-2.5"
                  >
                    <div class="flex items-start gap-3">
                      <CookingStageIcon :stage="step.stage" />
                      <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-1.5 flex-wrap mb-1">
                          <span class="text-xs font-bold text-warm-600">
                            步骤 {{ idx + 1 }} · {{ step.stageLabel }}
                          </span>
                          <span
                            v-if="step.heat"
                            class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 text-[10px] font-semibold"
                          >
                            <Flame class="w-2.5 h-2.5" />
                            {{ step.heat }}
                          </span>
                          <span
                            v-if="step.duration"
                            class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-cream-100 text-ink-700 text-[10px] font-medium"
                          >
                            <Clock class="w-2.5 h-2.5" />
                            {{ step.duration }}
                          </span>
                        </div>
                        <p class="text-sm text-ink-900 leading-relaxed">{{ step.text }}</p>
                      </div>
                    </div>

                    <div
                      v-if="step.image"
                      class="rounded-xl overflow-hidden bg-cream-100 cursor-zoom-in"
                      @click="zoomPhoto = step.image"
                    >
                      <img
                        :src="step.image"
                        :alt="`${dish.name} 第${idx + 1}步图解`"
                        loading="lazy"
                        class="w-full max-h-52 object-cover"
                      />
                    </div>
                  </div>
                </div>
              </section>

              <section
                v-if="dish.tips?.length"
                class="bg-amber-50/90 border border-amber-200/70 rounded-2xl p-3.5 space-y-1.5"
              >
                <div class="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                  <Sparkles class="w-3.5 h-3.5" />
                  <span>做菜小贴士</span>
                </div>
                <p
                  v-for="(tip, idx) in dish.tips"
                  :key="idx"
                  class="text-xs text-amber-900/90 leading-relaxed"
                >
                  · {{ tip }}
                </p>
              </section>
              <div
                v-if="!dish.ingredients?.length && !dish.steps?.length"
                class="bg-white rounded-2xl p-6 text-center text-xs text-ink-500 border border-cream-200"
              >
                这道自添菜品暂未填写详细食材与做法，可以直接加入今天菜单按家里习惯来做～
              </div>
            </template>
          </div>
        </div>

        <!-- 底部固定操作栏 -->
        <div class="px-4 pt-3 bg-white border-t border-cream-200 safe-bottom shrink-0 flex items-center gap-2">
          <button
            v-if="dish.source === 'custom'"
            type="button"
            class="h-12 px-3.5 rounded-2xl border text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition"
            :class="
              confirmDelete
                ? 'bg-red-600 border-red-600 text-white'
                : 'border-red-200 bg-red-50/70 text-red-600'
            "
            @click="handleDeleteCustom"
          >
            <Trash2 class="w-4 h-4" />
            <span>{{ confirmDelete ? '确认删？' : '删除' }}</span>
          </button>
          <button
            type="button"
            :disabled="busy"
            class="flex-1 h-12 rounded-2xl text-base font-bold flex items-center justify-center gap-2 transition active:scale-[0.99] disabled:opacity-60"
            :class="
              voteState === 'both'
                ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-sm'
                : voteState === 'other'
                  ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-sm'
                  : selected
                    ? 'bg-herb-500 text-white shadow-sm'
                    : 'bg-warm-500 hover:bg-warm-600 text-white shadow-sm'
            "
            @click="emit('toggle', dish)"
          >
            <Heart
              v-if="voteState === 'both' || voteState === 'other'"
              class="w-5 h-5"
              :class="voteState === 'both' ? 'fill-white' : ''"
              :stroke-width="2.4"
            />
            <Check v-else-if="selected" class="w-5 h-5" :stroke-width="2.8" />
            <Plus v-else class="w-5 h-5" :stroke-width="2.8" />
            <span>
              {{
                voteState === 'both'
                  ? '两人都想吃 · 必做（再点撤回+1）'
                  : voteState === 'other'
                    ? `${orderedByText || 'TA'}已点 · 我也想吃（+1）`
                    : selected
                      ? '已选进今天菜单（再点取消）'
                      : '想吃这道菜 · 加入今天菜单'
              }}
            </span>
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="zoomPhoto"
      class="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
      @click="zoomPhoto = ''"
    >
      <img :src="zoomPhoto" alt="放大图解" class="max-w-full max-h-[85vh] rounded-2xl object-contain" />
    </div>
  </Teleport>
</template>
