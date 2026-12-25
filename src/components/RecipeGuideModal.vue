<script setup>
import { computed, ref, watch, onMounted, onUnmounted } from 'vue';
import { ArrowRight, Check, Clock, Flame, Heart, Plus, Sparkles, Star, Trash2, UtensilsCrossed, X } from 'lucide-vue-next';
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
const checkedIngredients = ref(new Set());
let pressedInsidePanel = false;

watch(
  () => props.dish?.id,
  () => {
    confirmDelete.value = false;
    zoomPhoto.value = '';
    checkedIngredients.value = new Set();
    pressedInsidePanel = false;
  }
);

function toggleIngredient(idx) {
  const next = new Set(checkedIngredients.value);
  if (next.has(idx)) next.delete(idx);
  else next.add(idx);
  checkedIngredients.value = next;
}

// 顶部烹饪流程一览条：合并连续相同阶段，让做菜前一眼看清整道菜的节奏
const flowStages = computed(() => {
  const steps = props.dish?.steps;
  if (!Array.isArray(steps) || steps.length < 2) return [];
  const result = [];
  for (const step of steps) {
    const label = step.stageLabel || '处理';
    if (result.length === 0 || result[result.length - 1].label !== label) {
      result.push({ stage: step.stage, label });
    }
    if (result.length >= 6) break;
  }
  return result.length >= 2 ? result : [];
});

// 纯安全文本拆段高亮（不使用 v-html）：突出时长与火候/关键水温动作，厨房扫读一目了然
const STEP_HIGHLIGHT_RE =
  /(\d+\s*[-~～到]?\s*\d*\s*(?:分钟|秒|小时)|大火|中大火|中小火|中火|小火|文火|旺火|冷水下锅|沸水|过凉开水|过冰水|控干水分|两面金黄|收汁)/g;
const TIME_TOKEN_RE = /^\d+\s*[-~～到]?\s*\d*\s*(?:分钟|秒|小时)$/;

function segmentStepText(text) {
  const raw = String(text || '');
  if (!raw) return [];
  const parts = raw.split(STEP_HIGHLIGHT_RE).filter(Boolean);
  return parts.map((part) => {
    if (TIME_TOKEN_RE.test(part)) return { text: part, kind: 'time' };
    if (STEP_HIGHLIGHT_RE.test(part)) {
      STEP_HIGHLIGHT_RE.lastIndex = 0;
      return { text: part, kind: 'cue' };
    }
    return { text: part, kind: 'plain' };
  });
}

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
    <Transition name="sheet">
      <div
        v-if="dish"
        role="dialog"
        aria-modal="true"
        :aria-label="`${dish.name}做法图解`"
        class="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 bg-ink-900/45 backdrop-blur-[4px] cursor-pointer"
        @pointerdown="onBackdropPointerDown"
        @click="onBackdropClick"
      >
        <div
          class="sheet-panel w-full sm:max-w-md bg-surface-100 rounded-t-[28px] sm:rounded-[28px] max-h-[84dvh] sm:max-h-[82dvh] flex flex-col shadow-sheet overflow-hidden cursor-default"
        >
          <!-- 可滚动主体 -->
          <div class="flex-1 overflow-y-auto overscroll-contain">
            <!-- 顶部沉浸成品大图（无图时显示活力暖番茄质感封面，不在父级设 gradient 变量避免遮罩继承） -->
            <div class="relative h-48 sm:h-52 w-full bg-surface-200 overflow-hidden shrink-0">
              <img
                v-if="dish.image"
                :src="dish.image"
                :alt="dish.name"
                class="w-full h-full object-cover"
              />
              <div
                v-else
                class="w-full h-full bg-gradient-to-br from-[#F47B4E] via-tomato-500 to-tomato-700 flex items-center justify-center"
              >
                <UtensilsCrossed class="w-16 h-16 text-white/30" />
              </div>
              <div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/15" />

              <!-- 顶部拖拽拉手条 -->
              <span
                aria-hidden="true"
                class="sm:hidden absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-white/55 backdrop-blur-sm"
              />

              <button
                type="button"
                class="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-black/40 backdrop-blur-md text-white ring-1 ring-white/15 flex items-center justify-center hover:bg-black/60 active:scale-95 transition"
                aria-label="关闭做法图解"
                @click="emit('close')"
              >
                <X class="w-5 h-5" />
              </button>

              <div class="absolute bottom-3.5 left-4 right-4 text-white">
                <div class="flex items-center flex-wrap gap-1.5 mb-1.5">
                  <span class="px-2.5 py-0.5 rounded-full bg-tomato-500 text-white text-xs font-bold shadow-sm">
                    {{ dish.cuisine }}
                  </span>
                  <span
                    v-if="dish.cookTime"
                    class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-medium"
                  >
                    <Clock class="w-3 h-3" />
                    {{ dish.cookTime }}
                  </span>
                  <span class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-[11px]">
                    <Star
                      v-for="n in dish.difficulty || 2"
                      :key="n"
                      class="w-2.5 h-2.5 fill-amber-300 text-amber-300"
                    />
                  </span>
                </div>
                <h2 class="text-xl sm:text-2xl font-extrabold tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">{{ dish.name }}</h2>
                <p v-if="dish.tagline" class="text-xs text-white/85 mt-1 leading-relaxed line-clamp-2">
                  {{ dish.tagline }}
                </p>
              </div>
            </div>

            <div class="p-4 space-y-5">
              <!-- 实时拉取详情骨架态 -->
              <div v-if="loadingDetail" class="space-y-4 animate-pulse">
                <div class="bg-white rounded-2xl p-4 space-y-3 shadow-card">
                  <div class="h-4 bg-surface-200 rounded-full w-24" />
                  <div class="grid grid-cols-2 gap-2">
                    <div v-for="n in 6" :key="n" class="h-9 bg-surface-100 rounded-xl" />
                  </div>
                </div>
                <div class="space-y-3">
                  <div v-for="n in 3" :key="n" class="bg-white rounded-2xl p-4 shadow-card flex gap-3">
                    <div class="w-10 h-10 rounded-xl bg-surface-200 shrink-0" />
                    <div class="flex-1 space-y-2">
                      <div class="h-3 bg-surface-200 rounded-full w-1/3" />
                      <div class="h-4 bg-surface-100 rounded-full w-full" />
                    </div>
                  </div>
                </div>
              </div>

              <!-- 加载失败重试 -->
              <div
                v-else-if="detailError"
                class="bg-white rounded-2xl p-6 text-center space-y-3 shadow-card"
              >
                <p class="text-sm text-ink-700">{{ detailError }}</p>
                <button
                  type="button"
                  class="px-4 py-2 rounded-full bg-tomato-500 text-white text-xs font-bold shadow-sm"
                  @click="emit('retry')"
                >
                  重新拉取制作图解
                </button>
              </div>

              <!-- 完整食材（支持厨房备料轻点勾选）与步骤时间线图解 -->
              <template v-else>
                <section
                  v-if="dish.ingredients?.length"
                  class="bg-white rounded-2xl p-3.5 shadow-card"
                >
                  <div class="flex items-center justify-between mb-2.5">
                    <h3 class="text-[15px] font-extrabold text-ink-900">准备食材</h3>
                    <span class="text-xs font-medium text-ink-500">
                      {{
                        checkedIngredients.size
                          ? `已备 ${checkedIngredients.size}/${dish.ingredients.length}`
                          : `共 ${dish.ingredients.length} 项 · 轻点标记`
                      }}
                    </span>
                  </div>
                  <div class="grid grid-cols-2 gap-1.5">
                    <button
                      v-for="(item, idx) in dish.ingredients"
                      :key="idx"
                      type="button"
                      :aria-pressed="checkedIngredients.has(idx)"
                      class="px-2.5 py-2 rounded-xl text-xs font-medium leading-snug flex items-start gap-1.5 text-left transition active:scale-[0.98]"
                      :class="
                        checkedIngredients.has(idx)
                          ? 'bg-fresh-50 text-ink-500 line-through'
                          : 'bg-surface-100 text-ink-900 hover:bg-surface-200/70'
                      "
                      @click="toggleIngredient(idx)"
                    >
                      <span
                        class="w-4 h-4 rounded-full shrink-0 mt-0.5 flex items-center justify-center transition-colors"
                        :class="
                          checkedIngredients.has(idx)
                            ? 'bg-fresh-500 text-white'
                            : 'bg-white ring-1 ring-surface-300'
                        "
                      >
                        <Check v-if="checkedIngredients.has(idx)" class="w-2.5 h-2.5" :stroke-width="3.2" aria-hidden="true" />
                        <span v-else class="w-1.5 h-1.5 rounded-full bg-tomato-500" aria-hidden="true" />
                      </span>
                      <span class="min-w-0 break-words">{{ item }}</span>
                    </button>
                  </div>
                </section>

                <section v-if="dish.steps?.length" class="space-y-3">
                  <div class="flex items-center justify-between px-1">
                    <h3 class="text-[15px] font-extrabold text-ink-900">制作图解</h3>
                    <span class="text-xs text-ink-500">
                      {{ dish.hasStepPhotos ? '含实拍步骤图 · 点图可放大' : `共 ${dish.steps.length} 步 · 场景图解` }}
                    </span>
                  </div>

                  <!-- 烹饪流程一览条 -->
                  <div
                    v-if="flowStages.length"
                    aria-label="烹饪流程"
                    class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                  >
                    <template v-for="(node, i) in flowStages" :key="`${node.stage}-${i}`">
                      <span class="px-2.5 py-1 rounded-full bg-white shadow-card text-[11px] font-semibold text-ink-700 shrink-0">
                        {{ node.label }}
                      </span>
                      <ArrowRight
                        v-if="i < flowStages.length - 1"
                        class="w-3 h-3 text-ink-500/60 shrink-0"
                        aria-hidden="true"
                      />
                    </template>
                  </div>

                  <ol class="space-y-3">
                    <li
                      v-for="(step, idx) in dish.steps"
                      :key="idx"
                      class="bg-white rounded-2xl p-3.5 shadow-card space-y-3"
                    >
                      <!-- 有实拍步骤图时：顶部显示编号 + 阶段与火候时长 + 实拍大图 -->
                      <template v-if="step.image">
                        <div class="flex items-center gap-2 flex-wrap">
                          <span class="w-6 h-6 rounded-full bg-ink-900 text-white text-xs font-extrabold tabular-nums flex items-center justify-center shrink-0">
                            {{ idx + 1 }}
                          </span>
                          <span class="text-xs font-bold text-tomato-600">
                            {{ step.stageLabel }}
                          </span>
                          <span
                            v-if="step.heat"
                            class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-tomato-50 text-tomato-700 text-[11px] font-semibold"
                          >
                            <Flame class="w-3 h-3" />
                            {{ step.heat }}
                          </span>
                          <span
                            v-if="step.duration"
                            class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-surface-100 text-ink-700 text-[11px] font-medium"
                          >
                            <Clock class="w-3 h-3" />
                            {{ step.duration }}
                          </span>
                        </div>

                        <p class="text-[15px] text-ink-900 leading-[1.68]">
                          <template v-for="(seg, sIdx) in segmentStepText(step.text)" :key="sIdx">
                            <span
                              v-if="seg.kind === 'time'"
                              class="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-tomato-50 text-tomato-700 font-bold text-[13px] align-baseline tabular-nums"
                            >{{ seg.text }}</span>
                            <strong v-else-if="seg.kind === 'cue'" class="font-bold text-tomato-700">{{ seg.text }}</strong>
                            <template v-else>{{ seg.text }}</template>
                          </template>
                        </p>

                        <div
                          class="relative rounded-xl overflow-hidden bg-surface-100 cursor-zoom-in ring-1 ring-black/[0.05]"
                          @click="zoomPhoto = step.image"
                        >
                          <img
                            :src="step.image"
                            :alt="`${dish.name} 第${idx + 1}步图解`"
                            loading="lazy"
                            class="w-full max-h-56 object-cover"
                          />
                          <span class="pointer-events-none absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-sm text-[10px] font-medium text-white">
                            点图放大
                          </span>
                        </div>
                      </template>

                      <!-- 无实拍步骤图时：编号头部 + 精绘宽幅烹饪场景图解卡 + 重点高亮步骤文 -->
                      <template v-else>
                        <div class="flex items-center justify-between gap-2">
                          <div class="flex items-center gap-2">
                            <span class="w-6 h-6 rounded-full bg-ink-900 text-white text-xs font-extrabold tabular-nums flex items-center justify-center shrink-0">
                              {{ idx + 1 }}
                            </span>
                            <span class="text-xs font-bold text-ink-500">第 {{ idx + 1 }} 步</span>
                          </div>
                        </div>

                        <CookingStageIcon
                          variant="scene"
                          :stage="step.stage"
                          :stage-label="step.stageLabel"
                          :heat="step.heat"
                          :duration="step.duration"
                        />

                        <p class="text-[15px] text-ink-900 leading-[1.68]">
                          <template v-for="(seg, sIdx) in segmentStepText(step.text)" :key="sIdx">
                            <span
                              v-if="seg.kind === 'time'"
                              class="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-tomato-50 text-tomato-700 font-bold text-[13px] align-baseline tabular-nums"
                            >{{ seg.text }}</span>
                            <strong v-else-if="seg.kind === 'cue'" class="font-bold text-tomato-700">{{ seg.text }}</strong>
                            <template v-else>{{ seg.text }}</template>
                          </template>
                        </p>
                      </template>
                    </li>
                  </ol>
                </section>

                <section
                  v-if="dish.tips?.length"
                  class="bg-amber-50/90 ring-1 ring-amber-200/70 rounded-2xl p-4 space-y-1.5"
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
                  class="bg-white rounded-2xl p-6 text-center text-xs text-ink-500 shadow-card"
                >
                  这道自添菜品暂未填写详细食材与做法，可以直接加入今天菜单按家里习惯来做～
                </div>
              </template>
            </div>
          </div>

          <!-- 底部固定操作栏 -->
          <div class="px-4 pt-3 bg-white/95 backdrop-blur-md border-t border-black/[0.06] safe-bottom shrink-0 flex items-center gap-2">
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
              class="flex-1 h-12 rounded-2xl text-[15px] font-bold flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-60 shadow-sm"
              :class="
                voteState === 'both'
                  ? 'bg-rose-500 hover:bg-rose-600 text-white'
                  : voteState === 'other'
                    ? 'bg-rose-500 hover:bg-rose-600 text-white'
                    : selected
                      ? 'bg-fresh-500 hover:bg-fresh-600 text-white'
                      : 'bg-tomato-500 hover:bg-tomato-600 text-white'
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
    </Transition>

    <Transition name="fade">
      <div
        v-if="zoomPhoto"
        class="fixed inset-0 z-[60] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
        @click="zoomPhoto = ''"
      >
        <button
          type="button"
          aria-label="关闭放大图"
          class="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
          @click.stop="zoomPhoto = ''"
        >
          <X class="w-5 h-5" />
        </button>
        <img :src="zoomPhoto" alt="放大图解" class="max-w-full max-h-[85vh] rounded-2xl object-contain" />
      </div>
    </Transition>
  </Teleport>
</template>
