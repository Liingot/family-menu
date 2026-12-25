<script setup>
import { computed, ref } from 'vue';
import { Eye, EyeOff, KeyRound, Loader2, ShieldCheck, Sparkles, Wand2 } from 'lucide-vue-next';
import { api } from '../api/client.js';

const emit = defineEmits(['entered']);

const FOOD_WORDS = [
  '番茄', '排骨', '蒜香', '土豆', '花椒', '糖醋', '葱油', '青椒',
  '豆腐', '玉米', '板栗', '鲜虾', '红烧', '莲藕', '金针', '紫菜',
];

const mode = ref('join'); // 'join' | 'create'
const passcode = ref('');
const reveal = ref(true);
const busy = ref(false);
const errorText = ref('');

const cleanPasscode = computed(() => passcode.value.trim());
const passcodeLen = computed(() => [...cleanPasscode.value].length);
const canSubmit = computed(() => !busy.value && passcodeLen.value > 0);

function switchMode(next) {
  if (busy.value || mode.value === next) return;
  mode.value = next;
  errorText.value = '';
}

function generatePasscode() {
  if (busy.value) return;
  const buf = new Uint32Array(2);
  crypto.getRandomValues(buf);
  const word = FOOD_WORDS[buf[0] % FOOD_WORDS.length];
  const digits = String(1000 + (buf[1] % 9000));
  passcode.value = `${word}-${digits}`;
  reveal.value = true;
  errorText.value = '';
}

async function handleSubmit() {
  if (busy.value) return;
  const clean = cleanPasscode.value;
  const len = [...clean].length;
  if (len < 4 || len > 24) {
    errorText.value =
      len < 4
        ? `还差 ${4 - len} 个字符，家庭口令需为 4 至 24 个字符（支持汉字、字母和数字）`
        : '家庭口令最多 24 个字符';
    return;
  }

  busy.value = true;
  errorText.value = '';
  try {
    const isCreate = mode.value === 'create';
    const res = isCreate ? await api.createSpace(clean) : await api.joinSpace(clean);
    emit('entered', {
      spaceId: res.spaceId,
      passcode: clean,
      isNew: isCreate,
    });
  } catch (err) {
    errorText.value = err.message || '操作失败，请重试';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="min-h-[100dvh] bg-surface-100 flex items-center justify-center px-5 py-8">
    <div class="w-full max-w-sm space-y-6">
      <!-- 顶部品牌标识 -->
      <div class="text-center space-y-2.5">
        <div
          class="mx-auto w-16 h-16 rounded-[20px] shadow-card-lg overflow-hidden"
          aria-hidden="true"
        >
          <svg viewBox="0 0 120 120" fill="none" class="w-full h-full">
            <defs>
              <linearGradient id="gate-logo-bg" x1="14" y1="10" x2="108" y2="114" gradientUnits="userSpaceOnUse">
                <stop stop-color="#FF7849" />
                <stop offset="0.52" stop-color="#F04E23" />
                <stop offset="1" stop-color="#CC3712" />
              </linearGradient>
              <linearGradient id="gate-logo-bowl" x1="60" y1="54" x2="60" y2="96" gradientUnits="userSpaceOnUse">
                <stop stop-color="#FFFFFF" />
                <stop offset="1" stop-color="#FFE8DC" />
              </linearGradient>
            </defs>
            <rect width="120" height="120" fill="url(#gate-logo-bg)" />
            <circle cx="94" cy="24" r="30" fill="#FFFFFF" fill-opacity="0.08" />
            <path d="M44 43C44 37 49 35 49 29" stroke="#FFFFFF" stroke-opacity="0.9" stroke-width="4.2" stroke-linecap="round" />
            <path d="M58 41C58 34 63 32 63 25" stroke="#FFFFFF" stroke-opacity="0.95" stroke-width="4.2" stroke-linecap="round" />
            <path d="M56 54L96 31" stroke="#FFE4D6" stroke-width="4.6" stroke-linecap="round" />
            <path d="M68 56L100 41" stroke="#FFFFFF" stroke-width="4.6" stroke-linecap="round" />
            <path d="M24 58H96C96 78 80 92 60 92C40 92 24 78 24 58Z" fill="url(#gate-logo-bowl)" />
            <rect x="44" y="90" width="32" height="7" rx="3.5" fill="#FFD5C2" />
            <path d="M36 67C39 76 47 82 57 83" stroke="#F04E23" stroke-opacity="0.16" stroke-width="4" stroke-linecap="round" />
          </svg>
        </div>
        <h1 class="text-2xl font-extrabold tracking-tight text-ink-900">今天吃什么</h1>
        <p class="text-sm text-ink-500">输入家庭口令，进入专属点菜厨房</p>
      </div>

      <!-- 核心口令卡片 -->
      <div class="rounded-[28px] bg-white shadow-card-lg p-5 space-y-4">
        <div role="group" aria-label="选择进入方式" class="flex p-1 bg-surface-200/80 rounded-2xl">
          <button
            type="button"
            :aria-pressed="mode === 'join'"
            :disabled="busy"
            class="flex-1 h-10 rounded-xl text-sm font-bold transition"
            :class="mode === 'join' ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-700'"
            @click="switchMode('join')"
          >
            加入厨房
          </button>
          <button
            type="button"
            :aria-pressed="mode === 'create'"
            :disabled="busy"
            class="flex-1 h-10 rounded-xl text-sm font-bold transition"
            :class="mode === 'create' ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-700'"
            @click="switchMode('create')"
          >
            创建新厨房
          </button>
        </div>

        <form class="space-y-3.5" @submit.prevent="handleSubmit">
          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <label for="family-passcode-input" class="text-xs font-semibold text-ink-700">
                {{ mode === 'create' ? '设置你的专属家庭口令' : '输入家庭口令' }}
              </label>
              <button
                v-if="mode === 'create'"
                type="button"
                :disabled="busy"
                class="inline-flex items-center gap-1 text-xs font-semibold text-tomato-600 hover:text-tomato-700 active:scale-95 transition"
                @click="generatePasscode"
              >
                <Wand2 class="w-3.5 h-3.5" aria-hidden="true" />
                随机生成
              </button>
            </div>

            <div class="relative">
              <KeyRound class="w-4 h-4 text-ink-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                id="family-passcode-input"
                :value="passcode"
                type="text"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                maxlength="24"
                :placeholder="mode === 'create' ? '支持汉字/字母/数字，如 番茄-7406' : '输入家人告诉你的口令'"
                class="w-full h-12 pl-10 pr-11 rounded-2xl bg-surface-50 border border-surface-300 text-base text-ink-900 placeholder:text-ink-500 focus:outline-none focus:bg-white focus:border-tomato-500 focus:ring-2 focus:ring-tomato-500/20 transition"
                :style="reveal ? null : { WebkitTextSecurity: 'disc' }"
                @input="passcode = $event.target.value; errorText = ''"
              />
              <button
                type="button"
                :aria-label="reveal ? '隐藏口令' : '显示口令'"
                class="w-10 h-10 rounded-full text-ink-500 hover:text-ink-900 flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2"
                @click="reveal = !reveal"
              >
                <EyeOff v-if="reveal" class="w-4 h-4" aria-hidden="true" />
                <Eye v-else class="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div class="flex items-start justify-between gap-2 text-[11px] text-ink-500 leading-relaxed">
              <p>
                {{
                  mode === 'create'
                    ? '支持汉字、字母和数字（4–24 位），创建后发给家人即可同步点菜'
                    : '同一家人输入相同口令即可共享今日菜单、买菜清单与吃饭日历'
                }}
              </p>
              <span v-if="passcodeLen > 0" class="shrink-0 tabular-nums" :class="passcodeLen >= 4 ? 'text-fresh-600 font-semibold' : 'text-ink-500'">
                {{ passcodeLen }}/24
              </span>
            </div>
          </div>

          <p
            v-if="errorText"
            role="alert"
            class="text-xs font-medium text-red-700 bg-red-50 rounded-xl px-3.5 py-2.5"
          >
            {{ errorText }}
          </p>

          <button
            type="submit"
            :disabled="!canSubmit"
            class="w-full h-12 rounded-2xl bg-tomato-500 hover:bg-tomato-600 text-white text-[15px] font-bold shadow-sm flex items-center justify-center gap-2 active:scale-[0.98] transition disabled:opacity-50"
          >
            <Loader2 v-if="busy" class="w-4 h-4 animate-spin" aria-hidden="true" />
            <Sparkles v-else-if="mode === 'create'" class="w-4 h-4" aria-hidden="true" />
            <span>
              {{
                busy
                  ? mode === 'create'
                    ? '正在创建厨房…'
                    : '正在进入厨房…'
                  : mode === 'create'
                    ? '创建并进入厨房'
                    : '进入厨房'
              }}
            </span>
          </button>
        </form>
      </div>

      <!-- 隐私隔离说明 -->
      <p class="flex items-center justify-center gap-1.5 text-xs text-ink-500">
        <ShieldCheck class="w-4 h-4 text-fresh-600 shrink-0" aria-hidden="true" />
        <span>不同口令完全隔离 · 验证后本机自动记住</span>
      </p>
    </div>
  </div>
</template>
