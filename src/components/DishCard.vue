<script setup>
import { computed } from 'vue';
import { Check, Heart, Loader2, Plus, UtensilsCrossed } from 'lucide-vue-next';

const props = defineProps({
  dish: { type: Object, required: true },
  compact: Boolean,
  busy: Boolean,
  vote: { type: String, required: true },
  otherName: String,
});
defineEmits(['guide', 'toggle']);

const action = computed(() => ({
  none: '点菜',
  mine: '已点，取消',
  other: (props.otherName || 'TA') + '已点，我也想吃',
  both: '两人都想吃，撤回我的选择',
}[props.vote]));
</script>

<template>
  <!-- 今日推荐专属：精致左图右文横条小卡（与下方全图画廊形成鲜明区分） -->
  <article
    v-if="compact"
    class="relative min-w-0 rounded-2xl p-1.5 transition active:scale-[0.98]"
    :class="
      vote === 'both'
        ? 'bg-rose-50/80 ring-1 ring-rose-300'
        : vote === 'mine'
          ? 'bg-fresh-50/80 ring-1 ring-fresh-500/40'
          : vote === 'other'
            ? 'bg-rose-50/50 ring-1 ring-rose-200'
            : 'bg-surface-100/90 hover:bg-surface-200/70'
    "
  >
    <button
      type="button"
      :aria-label="'查看' + dish.name + '做法'"
      class="flex items-center gap-2 w-full text-left rounded-xl focus-visible:outline-tomato-600"
      @click="$emit('guide', dish)"
    >
      <span class="relative w-[54px] h-[54px] max-[359px]:w-11 max-[359px]:h-11 rounded-xl overflow-hidden bg-surface-200 shrink-0 flex items-center justify-center">
        <img v-if="dish.image" :src="dish.image" alt="" loading="eager" class="w-full h-full object-cover" />
        <span
          v-else
          class="w-full h-full bg-gradient-to-br from-[#F47B4E] via-tomato-500 to-tomato-700 flex items-center justify-center"
        >
          <UtensilsCrossed class="w-5 h-5 text-white/50" aria-hidden="true" />
        </span>
      </span>

      <span class="flex-1 min-w-0 flex flex-col justify-between self-stretch py-0.5">
        <span class="line-clamp-2 break-words text-[13px] max-[359px]:text-xs font-bold leading-[1.25] text-ink-900">
          {{ dish.name }}
        </span>
        <span class="block pr-7 truncate text-[11px] font-medium mt-1"
          :class="
            vote === 'both' || vote === 'other'
              ? 'text-rose-600'
              : vote === 'mine'
                ? 'text-fresh-600'
                : 'text-ink-500'
          "
        >
          {{
            vote === 'both'
              ? '都想吃'
              : vote === 'other'
                ? `${otherName}点的`
                : vote === 'mine'
                  ? '已点'
                  : dish.cookTime || dish.cuisine
          }}
        </span>
      </span>
    </button>

    <button
      type="button"
      :aria-label="action + '「' + dish.name + '」'"
      :title="action"
      :disabled="busy"
      class="absolute bottom-0 right-0 w-9 h-9 flex items-end justify-end p-1.5 rounded-full active:scale-90 transition focus-visible:outline-tomato-600"
      @click="$emit('toggle', dish)"
    >
      <span
        class="w-6 h-6 rounded-full flex items-center justify-center shadow-sm transition-colors"
        :class="
          vote === 'both'
            ? 'bg-rose-500 text-white'
            : vote === 'other'
              ? 'bg-white text-rose-500 ring-1 ring-rose-200'
              : vote === 'mine'
                ? 'bg-fresh-500 text-white'
                : 'bg-white text-tomato-600 ring-1 ring-black/[0.06]'
        "
      >
        <component
          :is="busy ? Loader2 : vote === 'none' ? Plus : vote === 'mine' ? Check : Heart"
          :class="['w-3.5 h-3.5', busy ? 'animate-spin' : vote === 'both' ? 'fill-current' : '']"
          :stroke-width="2.6"
          aria-hidden="true"
        />
      </span>
    </button>
  </article>

  <!-- 全部美味主画廊：4:3 沉浸式全图叠加菜品大卡 -->
  <article
    v-else
    class="group relative min-w-0 overflow-hidden bg-surface-200 aspect-[4/3] rounded-[20px] shadow-card transition-transform duration-200 active:scale-[0.98]"
    :class="
      vote === 'both'
        ? 'ring-2 ring-rose-500/85 ring-offset-2 ring-offset-surface-100'
        : vote === 'mine'
          ? 'ring-2 ring-fresh-500/80 ring-offset-2 ring-offset-surface-100'
          : vote === 'other'
            ? 'ring-2 ring-rose-300/90 ring-offset-2 ring-offset-surface-100'
            : ''
    "
  >
    <button
      type="button"
      :aria-label="'查看' + dish.name + '做法'"
      class="relative block w-full h-full text-left focus-visible:outline-tomato-600 focus-visible:-outline-offset-2"
      @click="$emit('guide', dish)"
    >
      <img
        v-if="dish.image"
        :src="dish.image"
        alt=""
        loading="lazy"
        class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
      />
      <span
        v-else
        class="w-full h-full bg-gradient-to-br from-[#F47B4E] via-[#F04E23] to-[#B83513] flex items-center justify-center"
      >
        <UtensilsCrossed class="w-10 h-10 text-white/30 -translate-y-4" aria-hidden="true" />
      </span>

      <!-- 三段式平滑暗色渐变遮罩：保障明亮美食图上文字始终高对比清晰 -->
      <span
        aria-hidden="true"
        class="pointer-events-none absolute inset-x-0 bottom-0 h-[72%] bg-gradient-to-t from-black/85 via-black/40 to-transparent"
      />

      <!-- 左上角通透毛玻璃状态徽标 -->
      <span
        v-if="vote !== 'none'"
        class="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full backdrop-blur-md text-[11px] font-semibold max-w-[82%] truncate shadow-sm"
        :class="
          vote === 'both'
            ? 'bg-rose-500/90 text-white'
            : vote === 'mine'
              ? 'bg-fresh-600/90 text-white'
              : 'bg-black/55 text-white'
        "
      >
        <Heart v-if="vote === 'both'" class="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
        <span class="truncate">
          {{ vote === 'both' ? '都想吃' : vote === 'mine' ? '已点' : `${otherName}点的` }}
        </span>
      </span>

      <!-- 底部菜名与副信息 -->
      <span class="pointer-events-none absolute inset-x-0 bottom-0 block pl-3 pr-12 pb-2.5 pt-5">
        <span class="line-clamp-2 break-words font-bold text-[14px] leading-snug text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
          {{ dish.name }}
        </span>
        <span class="block truncate text-[11px] text-white/80 font-medium mt-0.5">
          <span v-if="dish.cookTime" class="max-[359px]:hidden">{{ dish.cuisine }} · </span>
          {{ dish.cookTime || dish.cuisine }}
        </span>
      </span>
    </button>

    <!-- 右下角通透轻弹点菜钮（保持 ≥ 44px 触控热区） -->
    <button
      type="button"
      :aria-label="action + '「' + dish.name + '」'"
      :title="action"
      :disabled="busy"
      class="absolute bottom-1 right-1 w-11 h-11 flex items-center justify-center rounded-full active:scale-90 transition focus-visible:outline-tomato-600"
      @click="$emit('toggle', dish)"
    >
      <span
        class="w-9 h-9 rounded-full flex items-center justify-center shadow-md transition-colors"
        :class="
          vote === 'both'
            ? 'bg-rose-500 text-white'
            : vote === 'other'
              ? 'bg-white/95 backdrop-blur-md text-rose-500'
              : vote === 'mine'
                ? 'bg-fresh-500 text-white'
                : 'bg-white/95 backdrop-blur-md text-tomato-600'
        "
      >
        <component
          :is="busy ? Loader2 : vote === 'none' ? Plus : vote === 'mine' ? Check : Heart"
          :class="['h-[18px] w-[18px]', busy ? 'animate-spin' : vote === 'both' ? 'fill-current' : '']"
          :stroke-width="2.6"
          aria-hidden="true"
        />
      </span>
    </button>
  </article>
</template>
