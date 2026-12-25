<script setup>
import { ref, watch } from 'vue';
import { Camera, Plus, UtensilsCrossed, X } from 'lucide-vue-next';
import { api } from '../api/client.js';
import { compressDishImage } from '../utils/image.js';
import { CUISINE_LIST, CUSTOM_CUISINE } from '../../shared/cuisines.js';

const MODAL_CUISINES = [CUSTOM_CUISINE, ...CUISINE_LIST];

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  initialName: {
    type: String,
    default: '',
  },
  initialCuisine: {
    type: String,
    default: CUSTOM_CUISINE,
  },
  ordererName: {
    type: String,
    default: '',
  },
  deviceId: {
    type: String,
    default: '',
  },
});

const emit = defineEmits(['close', 'created', 'toast']);

const name = ref('');
const cuisine = ref(CUSTOM_CUISINE);
const tagline = ref('');
const cookTime = ref('25分钟');
const ingredientsText = ref('');
const stepsText = ref('');
const selectNow = ref(true);
const imageDataUrl = ref('');
const compressing = ref(false);
const saving = ref(false);
const errorText = ref('');
const fileInputRef = ref(null);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      name.value = props.initialName || '';
      cuisine.value = CUSTOM_CUISINE;
      tagline.value = '';
      cookTime.value = '25分钟';
      ingredientsText.value = '';
      stepsText.value = '';
      selectNow.value = true;
      imageDataUrl.value = '';
      errorText.value = '';
    }
  }
);

async function handleFilePick(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  compressing.value = true;
  errorText.value = '';
  try {
    imageDataUrl.value = await compressDishImage(file);
  } catch (err) {
    errorText.value = err.message || '图片压缩失败';
  } finally {
    compressing.value = false;
  }
}

async function handleSubmit() {
  if (saving.value || compressing.value) return;
  errorText.value = '';

  const cleanName = name.value.trim();
  if (!cleanName) {
    errorText.value = '请填写菜品名称';
    return;
  }

  const ingredients = ingredientsText.value
    .split(/[\n,，、]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const steps = stepsText.value
    .split(/\n+/)
    .map((s) => s.replace(/^\d+[.、\s]+/, '').trim())
    .filter(Boolean);

  saving.value = true;
  try {
    const res = await api.createCustomDish({
      name: cleanName,
      cuisine: cuisine.value,
      tagline: tagline.value.trim(),
      cookTime: cookTime.value.trim() || '25分钟',
      ingredients,
      steps,
      imageDataUrl: imageDataUrl.value,
      selectNow: selectNow.value,
      orderedBy: props.ordererName,
      orderedById: props.deviceId,
    });
    emit('created', res);
    emit('close');
  } catch (err) {
    errorText.value = err.message || '添加失败，请重试';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink-900/55 backdrop-blur-[2px]"
      @click.self="emit('close')"
    >
      <div
        class="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-[28px] max-h-[90vh] flex flex-col shadow-bar overflow-hidden"
      >
        <div class="px-5 py-4 border-b border-cream-200 flex items-center justify-between shrink-0">
          <h2 class="text-lg font-bold text-ink-900">自己添加一道菜</h2>
          <button
            type="button"
            class="p-2 -mr-2 rounded-full text-ink-500 hover:bg-cream-100"
            aria-label="关闭添加菜品"
            @click="emit('close')"
          >
            <X class="w-5 h-5" />
          </button>
        </div>

        <div class="flex-1 overflow-y-auto p-5 space-y-4">
          <!-- 菜品实拍图（选填） -->
          <div>
            <label class="block text-xs font-semibold text-ink-700 mb-2">
              菜品实拍图 <span class="font-normal text-ink-500">（选填，手机拍照自动压缩）</span>
            </label>
            <input
              ref="fileInputRef"
              type="file"
              accept="image/*"
              class="hidden"
              @change="handleFilePick"
            />
            <div class="flex items-center gap-3">
              <div
                class="w-24 h-[72px] rounded-2xl overflow-hidden bg-gradient-to-br from-warm-500/15 to-amber-100 border border-dashed border-cream-300 flex items-center justify-center shrink-0 relative cursor-pointer"
                @click="fileInputRef?.click()"
              >
                <img
                  v-if="imageDataUrl"
                  :src="imageDataUrl"
                  alt="菜品预览"
                  class="w-full h-full object-cover"
                />
                <UtensilsCrossed v-else class="w-6 h-6 text-warm-500/70" />
                <div
                  v-if="compressing"
                  class="absolute inset-0 bg-ink-900/50 text-white text-[11px] flex items-center justify-center"
                >
                  压缩中...
                </div>
              </div>
              <div class="flex flex-col gap-1.5">
                <button
                  type="button"
                  class="px-3.5 py-2 rounded-xl bg-cream-100 hover:bg-cream-200 text-ink-900 text-xs font-semibold inline-flex items-center gap-1.5"
                  @click="fileInputRef?.click()"
                >
                  <Camera class="w-3.5 h-3.5 text-warm-600" />
                  <span>{{ imageDataUrl ? '更换照片' : '拍照 / 选相册' }}</span>
                </button>
                <button
                  v-if="imageDataUrl"
                  type="button"
                  class="text-xs text-ink-500 hover:text-red-600 text-left px-1"
                  @click="imageDataUrl = ''"
                >
                  清除照片
                </button>
              </div>
            </div>
          </div>

          <!-- 菜名 -->
          <div>
            <label class="block text-xs font-semibold text-ink-700 mb-1.5">菜品名称 *</label>
            <input
              v-model="name"
              type="text"
              maxlength="30"
              placeholder="例如：酸菜白肉、辣炒蛤蜊"
              class="w-full h-11 px-3.5 rounded-xl bg-cream-50 border border-cream-300 text-sm text-ink-900 focus:outline-none focus:border-warm-500"
            />
          </div>

          <!-- 菜系 -->
          <div>
            <label class="block text-xs font-semibold text-ink-700 mb-1.5">
              菜品分类 <span class="font-normal text-ink-500">（默认存放于「{{ CUSTOM_CUISINE }}」）</span>
            </label>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="c in MODAL_CUISINES"
                :key="c"
                type="button"
                :aria-pressed="cuisine === c"
                class="px-3 py-1.5 rounded-full text-xs font-semibold transition"
                :class="
                  cuisine === c
                    ? 'bg-ink-900 text-white'
                    : 'bg-cream-100 text-ink-700 border border-cream-200'
                "
                @click="cuisine = c"
              >
                {{ c }}
              </button>
            </div>
          </div>

          <!-- 一句话描述 & 耗时 -->
          <div class="grid grid-cols-3 gap-2">
            <div class="col-span-2">
              <label class="block text-xs font-semibold text-ink-700 mb-1">风味简介（选填）</label>
              <input
                v-model="tagline"
                type="text"
                maxlength="60"
                placeholder="例如：酸爽开胃超下饭"
                class="w-full h-10 px-3 rounded-xl bg-cream-50 border border-cream-300 text-xs text-ink-900 focus:outline-none focus:border-warm-500"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-ink-700 mb-1">预计耗时</label>
              <input
                v-model="cookTime"
                type="text"
                maxlength="10"
                placeholder="25分钟"
                class="w-full h-10 px-3 rounded-xl bg-cream-50 border border-cream-300 text-xs text-ink-900 focus:outline-none focus:border-warm-500"
              />
            </div>
          </div>

          <!-- 食材（选填） -->
          <div>
            <label class="block text-xs font-semibold text-ink-700 mb-1">
              准备食材 <span class="font-normal text-ink-500">（选填，用逗号或换行分隔）</span>
            </label>
            <textarea
              v-model="ingredientsText"
              rows="2"
              placeholder="五花肉 300g，东北酸菜 1袋，粉条 1把"
              class="w-full p-3 rounded-xl bg-cream-50 border border-cream-300 text-xs text-ink-900 focus:outline-none focus:border-warm-500 resize-none"
            />
          </div>

          <!-- 做法步骤（选填） -->
          <div>
            <label class="block text-xs font-semibold text-ink-700 mb-1">
              制作步骤 <span class="font-normal text-ink-500">（选填，一行写一步，自动生成步骤图解）</span>
            </label>
            <textarea
              v-model="stepsText"
              rows="3"
              placeholder="五花肉冷水下锅煮熟切薄片&#10;葱姜爆香炒酸菜，加高汤和肉片炖15分钟&#10;放粉条炖软调味出锅"
              class="w-full p-3 rounded-xl bg-cream-50 border border-cream-300 text-xs text-ink-900 focus:outline-none focus:border-warm-500 resize-none"
            />
          </div>

          <label class="flex items-center gap-2 text-xs text-ink-700 pt-1">
            <input v-model="selectNow" type="checkbox" class="w-4 h-4 accent-warm-500 rounded" />
            <span>保存后顺便加入「今天要做的菜」</span>
          </label>

          <p v-if="errorText" class="text-xs text-red-600 bg-red-50 rounded-xl px-3 py-2">
            {{ errorText }}
          </p>
        </div>

        <div class="px-5 pt-3 bg-white border-t border-cream-200 safe-bottom shrink-0">
          <button
            type="button"
            :disabled="saving || compressing"
            class="w-full h-12 rounded-2xl bg-warm-500 hover:bg-warm-600 text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-60"
            @click="handleSubmit"
          >
            <Plus class="w-4 h-4" :stroke-width="2.6" />
            <span>
              {{ saving ? '正在保存...' : selectNow ? '保存并加入今天菜单' : '保存到家庭菜单' }}
            </span>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
