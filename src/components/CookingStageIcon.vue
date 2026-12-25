<script setup>
import { computed } from 'vue';
import { Clock, Flame } from 'lucide-vue-next';
import { STAGE_META } from '../../shared/cooking-stages.js';

const props = defineProps({
  stage: {
    type: String,
    default: 'sear',
  },
  stageLabel: {
    type: String,
    default: '',
  },
  heat: {
    type: String,
    default: '',
  },
  duration: {
    type: String,
    default: '',
  },
  variant: {
    type: String,
    default: 'badge', // 'badge' | 'scene'
  },
});

const THEME_MAP = {
  wash: { bg: 'from-[#EFF6FF] to-[#E0F2FE]', pill: 'bg-sky-500/15 text-sky-700', dot: 'bg-sky-500' },
  prep: { bg: 'from-[#FFF7ED] to-[#FFEDD5]', pill: 'bg-orange-500/15 text-orange-700', dot: 'bg-orange-500' },
  marinate: { bg: 'from-[#F5F3FF] to-[#EDE9FE]', pill: 'bg-violet-500/15 text-violet-700', dot: 'bg-violet-500' },
  blanch: { bg: 'from-[#ECFEFF] to-[#CFFAFE]', pill: 'bg-cyan-500/15 text-cyan-700', dot: 'bg-cyan-500' },
  steam: { bg: 'from-[#F0FDF4] to-[#DCFCE7]', pill: 'bg-emerald-500/15 text-emerald-700', dot: 'bg-emerald-500' },
  fry: { bg: 'from-[#FEFCE8] to-[#FEF3C7]', pill: 'bg-amber-500/15 text-amber-800', dot: 'bg-amber-500' },
  panfry: { bg: 'from-[#FFF7ED] to-[#FFE4D6]', pill: 'bg-orange-500/15 text-orange-700', dot: 'bg-orange-500' },
  aromatics: { bg: 'from-[#FFF1F2] to-[#FFE4E6]', pill: 'bg-rose-500/15 text-rose-700', dot: 'bg-rose-500' },
  sear: { bg: 'from-[#FFF3EE] to-[#FFE4D6]', pill: 'bg-tomato-500/15 text-tomato-700', dot: 'bg-tomato-500' },
  season: { bg: 'from-[#FFFBEB] to-[#FEF3C7]', pill: 'bg-amber-500/15 text-amber-800', dot: 'bg-amber-600' },
  stew: { bg: 'from-[#FEF2F2] to-[#FFE4D6]', pill: 'bg-red-500/15 text-red-700', dot: 'bg-red-500' },
  mix: { bg: 'from-[#ECFDF3] to-[#D1FAE5]', pill: 'bg-fresh-500/15 text-fresh-700', dot: 'bg-fresh-500' },
  bake: { bg: 'from-[#FFF7ED] to-[#FFEDD5]', pill: 'bg-orange-500/15 text-orange-700', dot: 'bg-orange-500' },
  plate: { bg: 'from-[#ECFDF3] to-[#DCFCE7]', pill: 'bg-fresh-500/15 text-fresh-700', dot: 'bg-fresh-500' },
};

const normalizedStage = computed(() => (THEME_MAP[props.stage] ? props.stage : 'sear'));
const theme = computed(() => THEME_MAP[normalizedStage.value]);
const meta = computed(() => STAGE_META[normalizedStage.value] || STAGE_META.sear);
const displayLabel = computed(() => props.stageLabel || meta.value.label);

const heatLevel = computed(() => {
  if (!props.heat) return 0;
  if (/大|猛|高|旺/.test(props.heat)) return 3;
  if (/中/.test(props.heat)) return 2;
  return 1;
});
</script>

<template>
  <!-- 宽幅精绘烹饪场景图解卡（无实拍步骤图时使用） -->
  <div
    v-if="variant === 'scene'"
    class="rounded-2xl bg-gradient-to-r p-3 flex items-center gap-3.5 ring-1 ring-black/[0.04]"
    :class="theme.bg"
  >
    <div class="w-[104px] h-[72px] rounded-xl bg-white/85 backdrop-blur-sm shadow-sm flex items-center justify-center shrink-0 overflow-hidden">
      <!-- 1. 清洗泡发 -->
      <svg v-if="normalizedStage === 'wash'" viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <path d="M18 16H40C45 16 49 20 49 25V29" stroke="#64748B" stroke-width="5" stroke-linecap="round" />
        <rect x="44" y="27" width="10" height="4" rx="2" fill="#94A3B8" />
        <path d="M49 33V52" stroke="#38BDF8" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="4 4" />
        <path d="M44 36C44 43 42 46 42 50" stroke="#7DD3FC" stroke-width="2" stroke-linecap="round" />
        <path d="M54 36C54 43 56 46 56 50" stroke="#7DD3FC" stroke-width="2" stroke-linecap="round" />
        <path d="M26 48H86L80 64C78.8 67 76 69 72.8 69H39.2C36 69 33.2 67 32 64L26 48Z" fill="#0EA5E9" />
        <rect x="23" y="45" width="66" height="5" rx="2.5" fill="#0284C7" />
        <circle cx="42" cy="59" r="2.2" fill="#BAE6FD" />
        <circle cx="56" cy="59" r="2.2" fill="#BAE6FD" />
        <circle cx="70" cy="59" r="2.2" fill="#BAE6FD" />
        <ellipse cx="64" cy="43" rx="11" ry="6" fill="#22C55E" />
        <ellipse cx="74" cy="44" rx="8" ry="4.5" fill="#16A34A" />
        <circle cx="82" cy="24" r="3" fill="#38BDF8" />
        <circle cx="89" cy="31" r="2" fill="#7DD3FC" />
      </svg>

      <!-- 2. 备料切配 -->
      <svg v-else-if="normalizedStage === 'prep'" viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <rect x="14" y="40" width="84" height="24" rx="7" fill="#E8C29B" />
        <rect x="14" y="57" width="84" height="7" rx="3.5" fill="#D4A373" />
        <circle cx="24" cy="50" r="3" fill="#FFF7ED" />
        <!-- 切好的食材 -->
        <rect x="34" y="44" width="11" height="8" rx="3" fill="#22C55E" />
        <rect x="48" y="45" width="10" height="8" rx="3" fill="#F04E23" />
        <circle cx="66" cy="49" r="4.5" fill="#F59E0B" />
        <rect x="74" y="44" width="12" height="8" rx="3" fill="#EF4444" />
        <!-- 厨刀 -->
        <path d="M52 13L86 27L79 41L45 27L52 13Z" fill="#64748B" />
        <path d="M47 23L81 37L79 41L45 27L47 23Z" fill="#CBD5E1" />
        <path d="M35 12L51 18L47 26L31 20C29.5 19.4 28.8 17.6 29.4 16L30.8 13.2C31.5 11.7 33.4 11.3 35 12Z" fill="#9A3412" />
      </svg>

      <!-- 3. 腌制上浆 -->
      <svg v-else-if="normalizedStage === 'marinate'" viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <path d="M22 36H90C90 54 75 66 56 66C37 66 22 54 22 36Z" fill="#7C3AED" />
        <ellipse cx="56" cy="36" rx="34" ry="8" fill="#DDD6FE" />
        <ellipse cx="56" cy="37" rx="28" ry="5.5" fill="#F97316" />
        <ellipse cx="46" cy="37" rx="8" ry="3.5" fill="#FB923C" />
        <ellipse cx="64" cy="38" rx="9" ry="3.5" fill="#EA580C" />
        <path d="M42 35L48 39M60 34L66 37" stroke="#22C55E" stroke-width="2.5" stroke-linecap="round" />
        <!-- 腌制点缀与时钟星芒 -->
        <circle cx="38" cy="21" r="2.6" fill="#A78BFA" />
        <circle cx="56" cy="16" r="3.2" fill="#8B5CF6" />
        <circle cx="74" cy="22" r="2.4" fill="#C4B5FD" />
        <path d="M56 22V28" stroke="#A78BFA" stroke-width="2" stroke-linecap="round" stroke-dasharray="2 3" />
      </svg>

      <!-- 4. 焯水过凉 -->
      <svg v-else-if="normalizedStage === 'blanch'" viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <path d="M20 34H86V50C86 59 78.5 66 69.5 66H36.5C27.5 66 20 59 20 50V34Z" fill="#0284C7" />
        <rect x="14" y="34" width="8" height="4" rx="2" fill="#0369A1" />
        <rect x="84" y="34" width="8" height="4" rx="2" fill="#0369A1" />
        <path d="M23 34C28 29 34 29 39 34C44 39 50 39 55 34C60 29 66 29 71 34C76 39 81 39 84 34" stroke="#7DD3FC" stroke-width="3.2" stroke-linecap="round" />
        <!-- 漏勺与青菜 -->
        <path d="M62 28L96 14" stroke="#475569" stroke-width="3.4" stroke-linecap="round" />
        <ellipse cx="54" cy="31" rx="14" ry="6" fill="#94A3B8" />
        <path d="M44 30C47 24 61 24 64 30" fill="#22C55E" />
        <!-- 沸腾气泡 -->
        <circle cx="34" cy="20" r="3" fill="#38BDF8" />
        <circle cx="46" cy="14" r="3.6" fill="#0EA5E9" />
        <circle cx="62" cy="16" r="2.4" fill="#7DD3FC" />
      </svg>

      <!-- 5. 上锅蒸制 -->
      <svg v-else-if="normalizedStage === 'steam'" viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <!-- 蒸气 -->
        <path d="M40 24C40 19 44 17 44 12" stroke="#10B981" stroke-width="2.6" stroke-linecap="round" />
        <path d="M56 22C56 16 60 14 60 9" stroke="#10B981" stroke-width="2.6" stroke-linecap="round" />
        <path d="M72 24C72 19 76 17 76 12" stroke="#10B981" stroke-width="2.6" stroke-linecap="round" />
        <!-- 竹蒸笼两层 -->
        <rect x="24" y="30" width="64" height="16" rx="4" fill="#E6C28B" />
        <rect x="24" y="48" width="64" height="17" rx="4" fill="#D4A36A" />
        <rect x="21" y="28" width="70" height="5" rx="2.5" fill="#C28D52" />
        <rect x="24" y="45" width="64" height="3.5" fill="#B87E43" />
        <path d="M36 33V43M50 33V43M64 33V43M78 33V43" stroke="#C28D52" stroke-width="1.6" opacity="0.6" />
        <path d="M36 51V62M50 51V62M64 51V62M78 51V62" stroke="#9C662F" stroke-width="1.6" opacity="0.55" />
      </svg>

      <!-- 6. 油炸滑油 -->
      <svg v-else-if="normalizedStage === 'fry'" viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <path d="M22 36H90V49C90 58 82 65 73 65H39C30 65 22 58 22 49V36Z" fill="#3F3F46" />
        <rect x="24" y="36" width="64" height="10" rx="3" fill="#F59E0B" />
        <!-- 金黄酥脆块 -->
        <ellipse cx="43" cy="36" rx="10" ry="6" fill="#D97706" />
        <ellipse cx="64" cy="35" rx="11" ry="6.5" fill="#EA580C" />
        <!-- 筷子 -->
        <path d="M64 31L94 12" stroke="#B45309" stroke-width="2.8" stroke-linecap="round" />
        <path d="M69 34L98 19" stroke="#D97706" stroke-width="2.8" stroke-linecap="round" />
        <!-- 热油滋滋泡 -->
        <circle cx="34" cy="24" r="2.6" fill="#F59E0B" />
        <circle cx="52" cy="18" r="3.4" fill="#FBBF24" />
        <circle cx="72" cy="21" r="2.2" fill="#F59E0B" />
      </svg>

      <!-- 7. 慢煎定型 -->
      <svg v-else-if="normalizedStage === 'panfry'" viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <!-- 平底锅与长柄 -->
        <path d="M16 42H76V48C76 53 72 57 67 57H25C20 57 16 53 16 48V42Z" fill="#3F3F46" />
        <path d="M75 45H98" stroke="#27272A" stroke-width="5" stroke-linecap="round" />
        <!-- 金黄煎蛋/肉排 -->
        <ellipse cx="46" cy="40" rx="22" ry="7" fill="#FFFBEB" />
        <ellipse cx="48" cy="39" rx="9" ry="5" fill="#F59E0B" />
        <!-- 柔和底火 -->
        <path d="M32 66C32 63 35 61.5 36 59C37.5 61.5 40 63 40 66C40 68 38.2 69.5 36 69.5C33.8 69.5 32 68 32 66Z" fill="#F97316" />
        <path d="M52 66C52 63 55 61.5 56 59C57.5 61.5 60 63 60 66C60 68 58.2 69.5 56 69.5C53.8 69.5 52 68 52 66Z" fill="#F97316" />
        <!-- 香气微纹 -->
        <path d="M36 26C36 22 39 20 39 16M54 24C54 20 57 18 57 14" stroke="#FB923C" stroke-width="2.4" stroke-linecap="round" />
      </svg>

      <!-- 8. 爆香炝锅 -->
      <svg v-else-if="normalizedStage === 'aromatics'" viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <path d="M18 40H78C78 52 67 60 48 60C29 60 18 52 18 40Z" fill="#3F3F46" />
        <path d="M76 42L98 34" stroke="#27272A" stroke-width="4.5" stroke-linecap="round" />
        <!-- 葱段、红椒、蒜瓣 -->
        <rect x="30" y="33" width="12" height="5" rx="2.5" transform="rotate(-18 30 33)" fill="#22C55E" />
        <path d="M46 36C51 30 59 30 63 36C59 39 51 39 46 36Z" fill="#EF4444" />
        <circle cx="42" cy="24" r="4" fill="#FEF3C7" stroke="#F59E0B" stroke-width="1.5" />
        <circle cx="62" cy="25" r="3.5" fill="#FDE68A" />
        <!-- 炝香星芒 -->
        <path d="M34 17C36 13 40 13 42 17M52 15C54 11 58 11 60 15" stroke="#F43F5E" stroke-width="2.2" stroke-linecap="round" />
        <path d="M44 67C44 64 47 62.5 48 60C49.5 62.5 52 64 52 67C52 69 50.2 70.5 48 70.5C45.8 70.5 44 69 44 67Z" fill="#F04E23" />
      </svg>

      <!-- 9. 大火爆炒 -->
      <svg v-else-if="normalizedStage === 'sear'" viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <path d="M18 38H78C78 50 67 58 48 58C29 58 18 50 18 38Z" fill="#27272A" />
        <path d="M76 40L99 30" stroke="#27272A" stroke-width="4.8" stroke-linecap="round" />
        <!-- 抛起的食材 -->
        <circle cx="34" cy="24" r="4.2" fill="#22C55E" />
        <rect x="44" y="16" width="10" height="7" rx="3.5" transform="rotate(15 44 16)" fill="#F04E23" />
        <circle cx="61" cy="23" r="4" fill="#F59E0B" />
        <circle cx="49" cy="30" r="3.5" fill="#EF4444" />
        <!-- 三簇烈火 -->
        <path d="M32 65C32 62 35 60.5 36 58C37.5 60.5 40 62 40 65C40 67.2 38.2 69 36 69C33.8 69 32 67.2 32 65Z" fill="#F97316" />
        <path d="M43 66C43 62 47 60 48 56.5C50 60 53 62 53 66C53 68.8 50.8 71 48 71C45.2 71 43 68.8 43 66Z" fill="#F04E23" />
        <path d="M56 65C56 62 59 60.5 60 58C61.5 60.5 64 62 64 65C64 67.2 62.2 69 60 69C57.8 69 56 67.2 56 65Z" fill="#F97316" />
      </svg>

      <!-- 10. 调味勾芡 -->
      <svg v-else-if="normalizedStage === 'season'" viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <!-- 酱油瓶 -->
        <rect x="29" y="13" width="12" height="7" rx="2.5" fill="#52525B" />
        <path d="M26 22H44L47 58C47 61.5 44.2 64 40.8 64H29.2C25.8 64 23 61.5 23 58L26 22Z" fill="#B83513" />
        <rect x="27" y="34" width="16" height="12" rx="3" fill="#FFFBEB" />
        <circle cx="35" cy="40" r="2.8" fill="#D97706" />
        <!-- 醋/料酒小瓶 -->
        <rect x="57" y="21" width="10" height="6" rx="2" fill="#78716C" />
        <path d="M54 29H70L72 58C72 61.5 69.5 64 66.2 64H57.8C54.5 64 52 61.5 52 58L54 29Z" fill="#F59E0B" />
        <rect x="56" y="40" width="12" height="9" rx="2.5" fill="#FFFFFF" />
        <!-- 淋汁水滴 -->
        <path d="M84 22C84 22 92 31 92 36C92 40.4 88.4 44 84 44C79.6 44 76 40.4 76 36C76 31 84 22 84 22Z" fill="#EA580C" />
        <circle cx="81.5" cy="35" r="2" fill="#FDBA74" />
      </svg>

      <!-- 11. 焖炖收汁 -->
      <svg v-else-if="normalizedStage === 'stew'" viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <!-- 热气 -->
        <path d="M38 25C38 20 42 18 42 13M56 23C56 17 60 15 60 10M74 25C74 20 78 18 78 13" stroke="#F04E23" stroke-width="2.6" stroke-linecap="round" />
        <!-- 砂锅盖与盖钮 -->
        <circle cx="56" cy="27" r="4.5" fill="#9A2D12" />
        <path d="M24 37C28 29 84 29 88 37H24Z" fill="#C2410C" />
        <!-- 砂锅身 -->
        <path d="M22 39H90V49C90 59 81 66 70 66H42C31 66 22 59 22 49V39Z" fill="#D8431B" />
        <rect x="15" y="38" width="9" height="4.5" rx="2.25" fill="#9A2D12" />
        <rect x="88" y="38" width="9" height="4.5" rx="2.25" fill="#9A2D12" />
        <rect x="20" y="36" width="72" height="4" rx="2" fill="#9A2D12" />
      </svg>

      <!-- 12. 凉拌淋汁 -->
      <svg v-else-if="normalizedStage === 'mix'" viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <!-- 大拌碗 -->
        <path d="M20 38H92C92 55 76 66 56 66C36 66 20 55 20 38Z" fill="#16A34A" />
        <ellipse cx="56" cy="38" rx="36" ry="8" fill="#DCFCE7" />
        <!-- 翠绿蔬菜与花生点缀 -->
        <ellipse cx="44" cy="37" rx="11" ry="5" fill="#22C55E" />
        <ellipse cx="64" cy="38" rx="12" ry="5" fill="#15803D" />
        <circle cx="53" cy="35" r="3" fill="#F59E0B" />
        <circle cx="40" cy="36" r="2.4" fill="#FBBF24" />
        <circle cx="67" cy="35" r="2.6" fill="#EF4444" />
        <!-- 双筷拌匀 -->
        <path d="M48 33L82 11" stroke="#92400E" stroke-width="2.8" stroke-linecap="round" />
        <path d="M57 35L91 17" stroke="#B45309" stroke-width="2.8" stroke-linecap="round" />
        <!-- 酱汁滴落 -->
        <circle cx="34" cy="21" r="2.5" fill="#D97706" />
        <circle cx="40" cy="14" r="2" fill="#F59E0B" />
      </svg>

      <!-- 13. 烘烤空炸 -->
      <svg v-else-if="normalizedStage === 'bake'" viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <rect x="18" y="16" width="76" height="48" rx="10" fill="#3F3F46" />
        <rect x="25" y="26" width="46" height="30" rx="6" fill="#FEF3C7" />
        <rect x="29" y="46" width="38" height="4" rx="2" fill="#78716C" />
        <path d="M36 46C38 38 58 38 60 46H36Z" fill="#EA580C" />
        <!-- 热风波浪 -->
        <path d="M33 32C36 29 39 29 42 32C45 35 48 35 51 32C54 29 57 29 60 32" stroke="#F04E23" stroke-width="2.2" stroke-linecap="round" />
        <!-- 右侧旋钮 -->
        <circle cx="82" cy="33" r="4.5" fill="#F04E23" />
        <circle cx="82" cy="48" r="4.5" fill="#A1A1AA" />
      </svg>

      <!-- 14. 装盘出锅 -->
      <svg v-else viewBox="0 0 112 76" class="w-full h-full" fill="none" aria-hidden="true">
        <!-- 热气 -->
        <path d="M44 26C44 21 48 19 48 14M64 26C64 21 68 19 68 14" stroke="#16A34A" stroke-width="2.6" stroke-linecap="round" />
        <!-- 白瓷餐盘 -->
        <ellipse cx="56" cy="52" rx="38" ry="12" fill="#16A34A" />
        <ellipse cx="56" cy="50" rx="30" ry="8.5" fill="#FFFFFF" />
        <!-- 诱人成品菜 -->
        <path d="M33 48C37 33 75 33 79 48H33Z" fill="#F04E23" />
        <ellipse cx="56" cy="48" rx="23" ry="4.5" fill="#D8431B" />
        <!-- 葱花与芝麻点缀 -->
        <circle cx="48" cy="40" r="2.6" fill="#22C55E" />
        <circle cx="58" cy="38" r="2.6" fill="#4ADE80" />
        <circle cx="65" cy="42" r="2.2" fill="#FEF08A" />
      </svg>
    </div>

    <!-- 右侧图解动作标题 + 火候仪 + 计时胶囊 -->
    <div class="flex-1 min-w-0 space-y-1.5">
      <div class="flex items-center gap-1.5 flex-wrap">
        <span class="w-2 h-2 rounded-full shrink-0" :class="theme.dot" aria-hidden="true" />
        <span class="text-[14px] font-extrabold text-ink-900 truncate">{{ displayLabel }}</span>
      </div>

      <div class="flex items-center flex-wrap gap-1.5">
        <!-- 火候火焰仪 -->
        <span
          v-if="heat"
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/90 text-tomato-700 text-[11px] font-bold shadow-sm"
        >
          <span class="inline-flex items-center -space-x-0.5" aria-hidden="true">
            <Flame
              v-for="n in heatLevel"
              :key="n"
              class="w-3 h-3 fill-tomato-500 text-tomato-600"
            />
          </span>
          <span>{{ heat }}</span>
        </span>

        <!-- 计时标签 -->
        <span
          v-if="duration"
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/90 text-ink-900 text-[11px] font-bold shadow-sm tabular-nums"
        >
          <Clock class="w-3 h-3 text-tomato-500" aria-hidden="true" />
          <span>{{ duration }}</span>
        </span>

        <!-- 无火候计时时显示阶段要领胶囊 -->
        <span
          v-if="!heat && !duration"
          class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold"
          :class="theme.pill"
        >
          {{ meta.hint }}
        </span>
      </div>
    </div>
  </div>

  <!-- 紧凑徽章模式（已有实拍步骤图时使用） -->
  <div
    v-else
    class="w-10 h-10 rounded-xl bg-gradient-to-br flex items-center justify-center shrink-0 ring-1 ring-black/[0.04]"
    :class="theme.bg"
    aria-hidden="true"
  >
    <span class="w-2.5 h-2.5 rounded-full" :class="theme.dot" />
  </div>
</template>
