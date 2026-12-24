<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import {
  BookOpen,
  Check,
  Clock,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-vue-next';
import { CUISINE_LIST } from '../shared/cuisines.js';
import { api } from './api/client.js';
import RecipeGuideModal from './components/RecipeGuideModal.vue';
import TodayMenuDrawer from './components/TodayMenuDrawer.vue';
import AddDishModal from './components/AddDishModal.vue';

const PAGE_SIZE = 12;
// 一次浏览共用同一个顺序，换推荐、切分类和翻页都不重新洗牌。
let homeSeed = 1 + Math.floor(Math.random() * 0xffffffff);

const cuisineTabs = ref(['全部', ...CUISINE_LIST].map((name) => ({ name, count: 0 })));
const dishes = ref([]);
const selectedItems = ref([]);
const recommendations = ref([]);
const changingBatch = ref(false);
let recommendationBatch = 0;
let recommendationSeq = 0;

const activeCuisine = ref('全部');
const searchOpen = ref(false);
const keyword = ref('');

// 分页状态
const page = ref(1);
const total = ref(0);
const hasMore = ref(true);
const loadingInitial = ref(true);
const loadingMore = ref(false);
const listError = ref('');
const refreshing = ref(false);

// 下拉刷新触摸手势
const pullDistance = ref(0);
let touchStartY = 0;
let isPulling = false;

// 制作图解详情抽屉（按需实时拉取 + 内存缓存）
const activeGuideDish = ref(null);
const loadingGuideDetail = ref(false);
const guideDetailError = ref('');
const detailCache = new Map();

const drawerOpen = ref(false);
const addDishOpen = ref(false);
const busyDishId = ref('');

const loadMoreSentinel = ref(null);
const tabButtonRefs = ref({});
const searchBarRef = ref(null);
const searchInputRef = ref(null);

const toastText = ref('');
const toastVisible = ref(false);
let toastTimer = null;
let pollTimer = null;
let searchDebounce = null;
let listFetchSeq = 0;
let detailFetchSeq = 0;
let observer = null;

const mealGreeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 10) return '早安 · 提前选好今天想吃的菜，我来做';
  if (hour < 14) return '午饭时间 · 挑几道想吃的，我来做';
  if (hour < 20) return '晚饭时间 · 挑几道想吃的，我来做';
  return '宵夜或明天想吃啥 · 点一下，我来做';
});

const selectedMap = computed(() => {
  const map = new Map();
  for (const item of selectedItems.value) {
    map.set(item.dishId, item);
  }
  return map;
});

function showToast(msg) {
  toastText.value = msg;
  toastVisible.value = true;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastVisible.value = false;
    toastTimer = null;
  }, 2000);
}

function scrollPageToTop() {
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function openSearch() {
  searchOpen.value = true;
  if (searchBarRef.value) {
    searchBarRef.value.style.display = '';
  }
  searchInputRef.value?.focus();
  nextTick(() => {
    searchInputRef.value?.focus();
  });
}

function closeSearch() {
  searchInputRef.value?.blur();
  searchOpen.value = false;
  keyword.value = '';
}

async function changeRecommendations() {
  if (changingBatch.value || refreshing.value) return;
  const seq = ++recommendationSeq;
  changingBatch.value = true;
  try {
    const res = await api.getRecipes({ seed: homeSeed, batch: recommendationBatch + 1 });
    if (seq !== recommendationSeq) return;
    if (!res?.recommendations?.length) throw new Error('暂时没有更多推荐');
    recommendations.value = res.recommendations;
    recommendationBatch++;
  } catch (err) {
    if (seq === recommendationSeq) showToast(err.message || '换一批失败，请重试');
  } finally {
    if (seq === recommendationSeq) changingBatch.value = false;
  }
}

async function fetchRecipesPage({ targetPage = 1, append = false, forceRefresh = false, shuffle = false } = {}) {
  const seq = ++listFetchSeq;
  const home = activeCuisine.value === '全部' && !keyword.value.trim();
  const reshuffle = home && (forceRefresh || shuffle);
  const seed = reshuffle ? (homeSeed % 0xffffffff) + 1 : homeSeed;
  listError.value = '';

  if (append) {
    loadingMore.value = true;
  } else {
    // 首屏请求会带回推荐，忽略上一次「换一批」的迟到响应。
    recommendationSeq++;
    changingBatch.value = false;
    if (forceRefresh || shuffle) refreshing.value = true;
    else loadingInitial.value = true;
  }

  try {
    const res = await api.getRecipes({
      cuisine: activeCuisine.value,
      q: keyword.value.trim(),
      page: targetPage,
      pageSize: PAGE_SIZE,
      refresh: forceRefresh,
      seed: home ? seed : 0,
      batch: home && !append && !reshuffle ? recommendationBatch : 0,
    });
    if (seq !== listFetchSeq) return;

    if (reshuffle) {
      homeSeed = seed;
      recommendationBatch = 0;
    }
    if (Array.isArray(res.cuisines) && res.cuisines.length > 0) {
      cuisineTabs.value = res.cuisines;
    }
    const incoming = res.items || [];
    if (!append) recommendations.value = res.recommendations || [];
    dishes.value = append ? [...dishes.value, ...incoming] : incoming;
    page.value = res.page || targetPage;
    total.value = res.total || 0;
    hasMore.value = Boolean(res.hasMore);
    return true;
  } catch (err) {
    if (seq !== listFetchSeq) return;
    if ((forceRefresh || shuffle) && dishes.value.length) {
      showToast('刷新失败，已保留原来的菜品');
      return;
    }
    listError.value = err.message || '开源菜谱加载失败，请重试';
    if (!append) dishes.value = [];
  } finally {
    if (seq === listFetchSeq) {
      loadingInitial.value = false;
      loadingMore.value = false;
      refreshing.value = false;
    }
  }
}

async function selectCuisine(name) {
  const isSame = activeCuisine.value === name;
  activeCuisine.value = name;

  // 1. 切换菜系 Tab 立即回到页面顶部
  scrollPageToTop();

  // 2. 横向导航栏自动把当前菜系居中
  const tabEl = tabButtonRefs.value[name];
  if (tabEl?.scrollIntoView) {
    tabEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }

  if (isSame) return;

  // 3. 重置分页拉取第 1 页
  page.value = 1;
  hasMore.value = true;
  await fetchRecipesPage({ targetPage: 1, append: false });
}

function loadNextPage() {
  if (loadingInitial.value || loadingMore.value || refreshing.value || !hasMore.value) return;
  fetchRecipesPage({ targetPage: page.value + 1, append: true });
}

watch(keyword, () => {
  if (searchDebounce) clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => {
    scrollPageToTop();
    page.value = 1;
    hasMore.value = true;
    fetchRecipesPage({ targetPage: 1, append: false });
  }, 260);
});

async function syncSelection({ silent = true } = {}) {
  try {
    const res = await api.getSelection();
    selectedItems.value = res.selection?.items || [];
  } catch (err) {
    if (!silent) showToast(err.message || '同步菜单失败');
  }
}

async function handlePullRefresh() {
  if (refreshing.value) return;
  const [updated] = await Promise.all([
    fetchRecipesPage({ forceRefresh: true }),
    syncSelection({ silent: true }),
  ]);
  if (updated) showToast('已刷新菜谱');
}

// 手机顶部触摸下拉刷新（弹窗开启时不触发）
function onTouchStart(e) {
  if (activeGuideDish.value || drawerOpen.value || refreshing.value) return;
  if (window.scrollY > 2) return;
  touchStartY = e.touches[0].clientY;
  isPulling = true;
}

function onTouchMove(e) {
  if (!isPulling) return;
  if (window.scrollY > 2) {
    isPulling = false;
    pullDistance.value = 0;
    return;
  }
  const dy = e.touches[0].clientY - touchStartY;
  if (dy > 0) {
    pullDistance.value = Math.min(82, Math.round(dy * 0.48));
  } else {
    pullDistance.value = 0;
  }
}

function onTouchEnd() {
  if (!isPulling) return;
  isPulling = false;
  if (pullDistance.value >= 56) {
    pullDistance.value = 0;
    handlePullRefresh();
  } else {
    pullDistance.value = 0;
  }
}

function closeGuideModal() {
  detailFetchSeq++;
  activeGuideDish.value = null;
  loadingGuideDetail.value = false;
  guideDetailError.value = '';
}

async function openGuideModal(dishMeta) {
  const seq = ++detailFetchSeq;
  guideDetailError.value = '';
  const cached = detailCache.get(dishMeta.id);
  if (cached) {
    activeGuideDish.value = cached;
    loadingGuideDetail.value = false;
    return;
  }

  activeGuideDish.value = dishMeta;
  loadingGuideDetail.value = true;
  try {
    const res = await api.getRecipeDetail(dishMeta.id);
    if (seq !== detailFetchSeq) return;
    if (res?.dish) {
      detailCache.set(dishMeta.id, res.dish);
      activeGuideDish.value = res.dish;
    }
  } catch (err) {
    if (seq !== detailFetchSeq) return;
    guideDetailError.value = err.message || '制作图解加载失败，请重试';
  } finally {
    if (seq === detailFetchSeq) {
      loadingGuideDetail.value = false;
    }
  }
}

function openGuideFromDrawer(item) {
  drawerOpen.value = false;
  const fromList = dishes.value.find((d) => d.id === item.dishId);
  openGuideModal(
    fromList || {
      id: item.dishId,
      name: item.name,
      cuisine: item.cuisine,
      image: item.image,
      cookTime: '',
      difficulty: 2,
    }
  );
}

async function handleToggleDish(dish, { closeGuideOnAdd = false } = {}) {
  if (busyDishId.value) return;
  busyDishId.value = dish.id;
  try {
    const res = await api.toggleSelection(dish);
    selectedItems.value = res.selection?.items || [];
    if (closeGuideOnAdd && res.action === 'added' && activeGuideDish.value?.id === dish.id) {
      closeGuideModal();
    }
    showToast(res.action === 'added' ? `已点「${dish.name}」` : `已取消「${dish.name}」`);
  } catch (err) {
    showToast(err.message || '操作失败，请重试');
  } finally {
    busyDishId.value = '';
  }
}

async function handleToggleFromGuide(dish) {
  await handleToggleDish(dish, { closeGuideOnAdd: true });
}

async function handleRemoveSelected(item) {
  await handleToggleDish({
    id: item.dishId,
    name: item.name,
    cuisine: item.cuisine,
    image: item.image,
  });
}

async function handleToggleDone(item) {
  if (busyDishId.value) return;
  busyDishId.value = item.dishId;
  try {
    const res = await api.updateSelectionItem(item.dishId, { done: !item.done });
    selectedItems.value = res.selection?.items || [];
  } catch (err) {
    showToast(err.message || '更新失败');
  } finally {
    busyDishId.value = '';
  }
}

async function handleUpdateNote({ dishId, note }) {
  try {
    const res = await api.updateSelectionItem(dishId, { note });
    selectedItems.value = res.selection?.items || [];
    showToast('备注已保存');
  } catch (err) {
    showToast(err.message || '保存备注失败');
  }
}

async function handleClearAll() {
  try {
    const res = await api.clearSelection();
    selectedItems.value = res.selection?.items || [];
    drawerOpen.value = false;
    showToast('已清空本餐菜单');
  } catch (err) {
    showToast(err.message || '清空失败');
  }
}

async function handleCustomDishCreated({ dish, selection }) {
  if (selection?.items) {
    selectedItems.value = selection.items;
  }
  if (dish) {
    detailCache.set(dish.id, dish);
    dishes.value = [dish, ...dishes.value.filter((d) => d.id !== dish.id)];
  }
  showToast(
    selection
      ? `已添加「${dish.name}」并加入今天菜单`
      : `已添加「${dish.name}」到菜谱`
  );
  await fetchRecipesPage({ targetPage: 1, append: false });
}

async function handleDeleteCustomDish(dish) {
  if (!dish?.id) return;
  try {
    await api.deleteCustomDish(dish.id);
    detailCache.delete(dish.id);
    closeGuideModal();
    dishes.value = dishes.value.filter((d) => d.id !== dish.id);
    if (selectedMap.value.has(dish.id)) {
      await handleToggleDish(dish);
    }
    showToast(`已删除「${dish.name}」`);
    await fetchRecipesPage({ targetPage: 1, append: false });
  } catch (err) {
    showToast(err.message || '删除失败');
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    syncSelection({ silent: true });
    if (
      window.scrollY <= 2 && activeCuisine.value === '全部' && !searchOpen.value &&
      !activeGuideDish.value && !drawerOpen.value && !addDishOpen.value &&
      !loadingInitial.value && !refreshing.value && !changingBatch.value
    ) {
      fetchRecipesPage({ shuffle: true });
    }
  }
}

function bindSentinelObserver(el) {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  if (!el || typeof IntersectionObserver === 'undefined') return;
  observer = new IntersectionObserver(
    (entries) => {
      if (!listError.value && entries.some((entry) => entry.isIntersecting)) {
        loadNextPage();
      }
    },
    { rootMargin: '240px 0px' }
  );
  observer.observe(el);
}

watch(loadMoreSentinel, (el) => {
  bindSentinelObserver(el);
});

onMounted(async () => {
  await Promise.all([
    fetchRecipesPage({ targetPage: 1, append: false }),
    syncSelection({ silent: true }),
  ]);

  pollTimer = setInterval(() => {
    if (document.visibilityState === 'visible') {
      syncSelection({ silent: true });
    }
  }, 8000);
  document.addEventListener('visibilitychange', handleVisibilityChange);
});

onUnmounted(() => {
  if (observer) observer.disconnect();
  if (pollTimer) clearInterval(pollTimer);
  if (toastTimer) clearTimeout(toastTimer);
  if (searchDebounce) clearTimeout(searchDebounce);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
});
</script>

<template>
  <div
    class="min-h-[100dvh] bg-cream-200/45 flex justify-center"
    @touchstart.passive="onTouchStart"
    @touchmove.passive="onTouchMove"
    @touchend="onTouchEnd"
  >
    <div
      class="w-full max-w-md min-h-[100dvh] bg-cream-100 flex flex-col sm:shadow-soft sm:border-x sm:border-cream-300/50 relative"
    >
      <!-- 顶部吸顶区：标题 + 菜系胶囊 -->
      <header class="sticky top-0 z-30 bg-cream-100/95 backdrop-blur-md border-b border-cream-200/80">
        <div class="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
          <div v-show="!searchOpen" class="min-w-0">
            <h1 class="text-xl font-extrabold tracking-tight text-ink-900">今天吃什么</h1>
            <p class="text-xs text-ink-500 mt-0.5 truncate">{{ mealGreeting }}</p>
          </div>

          <div v-show="searchOpen" ref="searchBarRef" class="flex-1 flex items-center gap-2">
            <div class="relative flex-1">
              <Search class="w-4 h-4 text-ink-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref="searchInputRef"
                v-model="keyword"
                type="search"
                enterkeyhint="search"
                aria-label="搜索菜名、别名、食材或菜系"
                placeholder="搜菜名、别名、食材或菜系"
                class="w-full h-10 pl-9 pr-3 rounded-2xl bg-white border border-cream-300 text-sm text-ink-900 focus:outline-none focus:border-warm-500"
                @keydown.enter="searchInputRef?.blur()"
                @keydown.esc="closeSearch"
              />
            </div>
            <button
              type="button"
              class="px-2.5 h-10 text-xs font-medium text-ink-700 shrink-0"
              @click="closeSearch"
            >
              取消
            </button>
          </div>

          <button
            v-show="!searchOpen"
            type="button"
            class="w-10 h-10 rounded-2xl bg-white border border-cream-200 text-ink-700 flex items-center justify-center shrink-0 shadow-sm active:scale-95 transition"
            aria-label="搜索菜品"
            @click="openSearch"
          >
            <Search class="w-4 h-4" />
          </button>
        </div>

        <!-- 菜系横向切换条（切换即回顶） -->
        <div class="flex gap-2 overflow-x-auto no-scrollbar px-4 pb-3">
          <button
            v-for="tab in cuisineTabs"
            :key="tab.name"
            :ref="(el) => { if (el) tabButtonRefs[tab.name] = el; }"
            type="button"
            :aria-pressed="activeCuisine === tab.name"
            class="px-3.5 py-1.5 rounded-full text-[13px] font-semibold shrink-0 transition-all"
            :class="
              activeCuisine === tab.name
                ? 'bg-ink-900 text-white shadow-sm'
                : 'bg-white text-ink-700 border border-cream-200 hover:border-cream-300'
            "
            @click="selectCuisine(tab.name)"
          >
            {{ tab.name }}
            <span
              v-if="tab.count > 0"
              class="ml-0.5 text-[11px]"
              :class="activeCuisine === tab.name ? 'text-white/70' : 'text-ink-500'"
            >
              {{ tab.count }}
            </span>
          </button>
        </div>
      </header>

      <!-- 顶部下拉刷新提示条 -->
      <div
        v-if="pullDistance > 8 || refreshing"
        class="flex items-center justify-center gap-1.5 text-xs text-ink-500 overflow-hidden transition-all"
        :style="{ height: refreshing ? '36px' : `${Math.min(44, pullDistance)}px` }"
      >
        <RefreshCw class="w-3.5 h-3.5 text-warm-500" :class="refreshing ? 'animate-spin' : ''" />
        <span>
          {{ refreshing ? '正在刷新菜谱...' : pullDistance >= 56 ? '松开即可刷新' : '下拉刷新最新菜谱' }}
        </span>
      </div>

      <!-- 主体：双列美食实拍图画廊 + 分页加载 -->
      <main
        class="flex-1 px-4 pt-3.5"
        :class="selectedItems.length > 0 ? 'pb-28' : 'pb-10'"
      >
        <!-- 首屏加载骨架屏 -->
        <div v-if="loadingInitial" class="grid grid-cols-2 gap-3">
          <div
            v-for="n in 6"
            :key="n"
            class="bg-white rounded-2xl overflow-hidden border border-cream-200 animate-pulse"
          >
            <div class="aspect-[4/3] bg-cream-200" />
            <div class="p-3 space-y-2">
              <div class="h-4 bg-cream-200 rounded w-2/3" />
              <div class="h-3 bg-cream-100 rounded w-full" />
            </div>
          </div>
        </div>

        <!-- 首屏错误兜底 -->
        <div
          v-else-if="listError && dishes.length === 0"
          class="py-16 text-center space-y-3"
        >
          <p class="text-sm text-ink-700">{{ listError }}</p>
          <button
            type="button"
            class="px-5 py-2.5 rounded-2xl bg-warm-500 text-white text-xs font-semibold"
            @click="fetchRecipesPage({ targetPage: 1, append: false })"
          >
            重新加载菜谱
          </button>
        </div>

        <!-- 空搜索结果：直接引导自己添加这道菜 -->
        <div
          v-else-if="dishes.length === 0"
          class="py-16 px-4 text-center space-y-3"
        >
          <p class="text-sm font-medium text-ink-700">
            {{ keyword.trim() ? `没搜到「${keyword.trim()}」` : '这个分类暂时还没有菜' }}
          </p>
          <button
            v-if="keyword.trim() && activeCuisine !== '全部'"
            type="button"
            class="px-4 py-2.5 rounded-2xl bg-warm-500/10 text-sm font-semibold text-warm-700"
            @click="selectCuisine('全部')"
          >
            在全部分类中搜索
          </button>
          <p v-else class="text-xs text-ink-500">可以直接自己加上这道菜，以后随时都能点</p>
          <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              class="px-4 py-2.5 rounded-2xl bg-warm-500 hover:bg-warm-600 text-white text-xs font-bold inline-flex items-center gap-1 shadow-sm"
              @click="addDishOpen = true"
            >
              <Plus class="w-3.5 h-3.5" :stroke-width="2.6" />
              <span>{{ keyword.trim() ? `添加「${keyword.trim()}」` : '自己添加一道菜' }}</span>
            </button>
            <button
              type="button"
              class="px-4 py-2.5 rounded-2xl bg-white border border-cream-300 text-xs font-medium text-ink-700"
              @click="
                keyword = '';
                selectCuisine('全部');
              "
            >
              看全部菜品
            </button>
          </div>
        </div>

        <!-- 精致双列美食大图卡片网格 -->
        <template v-else>
          <section
            v-if="activeCuisine === '全部' && !searchOpen && recommendations.length"
            aria-labelledby="daily-title"
            class="mb-4 pb-4 border-b border-cream-300/70"
          >
            <div class="flex items-center justify-between -mt-2 mb-1">
              <h2 id="daily-title" class="flex items-center gap-1.5 text-[15px] font-bold text-ink-900">
                <Sparkles aria-hidden="true" class="w-4 h-4 text-warm-600" />
                今日推荐
              </h2>
              <button
                type="button"
                :disabled="changingBatch || refreshing"
                class="flex items-center gap-1.5 h-10 px-2 -mr-2 text-xs font-semibold text-warm-700 rounded-xl disabled:opacity-60"
                @click="changeRecommendations"
              >
                <RefreshCw aria-hidden="true" class="w-3.5 h-3.5" :class="{ 'animate-spin': changingBatch }" />
                {{ changingBatch ? '正在换菜' : '换一批' }}
              </button>
            </div>
            <div class="grid grid-cols-4 gap-2" aria-live="polite" :aria-busy="changingBatch">
              <button
                v-for="dish in recommendations"
                :key="dish.id"
                type="button"
                class="min-w-0 rounded-xl active:scale-95 transition-transform"
                @click="openGuideModal(dish)"
              >
                <span class="relative flex items-center justify-center aspect-[4/3] bg-cream-200 rounded-xl overflow-hidden">
                  <img v-if="dish.image" :src="dish.image" alt="" class="w-full h-full object-cover" />
                  <UtensilsCrossed v-else aria-hidden="true" class="w-5 h-5 text-warm-600" />
                  <span
                    v-if="selectedMap.has(dish.id)"
                    class="absolute top-1 right-1 p-0.5 rounded-full bg-herb-500 text-white"
                  >
                    <Check class="w-3.5 h-3.5" aria-hidden="true" />
                    <span class="sr-only">已点</span>
                  </span>
                </span>
                <span class="mt-1.5 block truncate text-xs font-semibold text-ink-900">{{ dish.name }}</span>
              </button>
            </div>
          </section>

          <div class="grid grid-cols-2 gap-3">
            <article
              v-for="dish in dishes"
              :key="dish.id"
              class="bg-white rounded-2xl overflow-hidden border shadow-[0_4px_16px_-6px_rgba(43,33,24,0.08)] flex flex-col transition cursor-pointer active:scale-[0.985]"
              :class="
                selectedMap.has(dish.id)
                  ? 'border-warm-500 ring-2 ring-warm-500/20'
                  : 'border-cream-200/90'
              "
              @click="openGuideModal(dish)"
            >
              <div class="relative aspect-[4/3] bg-gradient-to-br from-warm-500/20 to-amber-100 overflow-hidden">
                <img
                  v-if="dish.image"
                  :src="dish.image"
                  :alt="dish.name"
                  loading="lazy"
                  class="w-full h-full object-cover"
                />
                <div v-else class="w-full h-full flex flex-col items-center justify-center gap-1 text-warm-700/80">
                  <UtensilsCrossed class="w-8 h-8 opacity-65" />
                  <span class="text-xs font-bold px-2 truncate max-w-full">{{ dish.name }}</span>
                </div>
                <span
                  class="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-ink-900/60 backdrop-blur-sm text-white text-[10px] font-semibold"
                >
                  {{ dish.cuisine }}
                </span>
                <span
                  v-if="dish.hasStepPhotos"
                  class="absolute bottom-2 left-2 px-1.5 py-0.5 rounded-md bg-white/85 backdrop-blur-sm text-ink-900 text-[10px] font-semibold inline-flex items-center gap-0.5"
                >
                  <BookOpen class="w-2.5 h-2.5 text-warm-600" />
                  实拍步骤
                </span>
              </div>

              <div class="p-2.5 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <h2 class="text-[15px] font-bold text-ink-900 leading-snug">
                    <button type="button" class="block truncate text-left w-full" @click.stop="openGuideModal(dish)">
                      {{ dish.name }}
                    </button>
                  </h2>
                  <p class="text-[11px] text-ink-500 mt-0.5 line-clamp-1">
                    {{ dish.tagline }}
                  </p>
                </div>

                <div class="flex items-center justify-between gap-1 pt-0.5">
                  <span class="inline-flex min-w-0 items-center gap-0.5 text-[11px] text-ink-500">
                    <Clock class="w-3 h-3 shrink-0 max-[359px]:hidden" />
                    <span class="truncate">{{ dish.cookTime }}</span>
                  </span>

                  <button
                    type="button"
                    :disabled="busyDishId === dish.id"
                    class="h-7 px-2.5 max-[359px]:px-1.5 shrink-0 rounded-full text-xs font-bold inline-flex items-center gap-1 transition active:scale-95 disabled:opacity-60"
                    :class="
                      selectedMap.has(dish.id)
                        ? 'bg-herb-500 text-white'
                        : 'bg-warm-500 hover:bg-warm-600 text-white'
                    "
                    @click.stop="handleToggleDish(dish)"
                  >
                    <Check v-if="selectedMap.has(dish.id)" class="w-3.5 h-3.5" :stroke-width="2.8" />
                    <Plus v-else class="w-3.5 h-3.5" :stroke-width="2.8" />
                    <span>{{ selectedMap.has(dish.id) ? '已点' : '点菜' }}</span>
                  </button>
                </div>
              </div>
            </article>
          </div>

          <!-- 触底分页哨兵与状态栏 -->
          <div ref="loadMoreSentinel" class="pt-5 pb-3 flex flex-col items-center justify-center gap-2">
            <div
              v-if="loadingMore"
              class="inline-flex items-center gap-1.5 text-xs text-ink-500"
            >
              <Loader2 class="w-4 h-4 animate-spin text-warm-500" />
              <span>正在加载更多菜品...</span>
            </div>

            <button
              v-else-if="listError"
              type="button"
              class="px-4 py-2 rounded-full bg-white border border-cream-300 text-xs font-medium text-warm-600"
              @click="loadNextPage"
            >
              加载失败，点此重试
            </button>

            <button
              v-else-if="hasMore"
              type="button"
              class="px-5 py-2 rounded-full bg-white border border-cream-200 text-xs font-medium text-ink-700 hover:border-warm-500 transition"
              @click="loadNextPage"
            >
              加载更多（已显示 {{ dishes.length }} / {{ total }} 道）
            </button>

            <p v-else class="text-[11px] text-ink-500/80">
              已经到底啦 · 共 {{ total }} 道菜
            </p>

            <button
              v-if="keyword.trim()"
              type="button"
              class="mt-1 px-4 py-1.5 rounded-full bg-warm-500/10 text-warm-700 text-xs font-semibold inline-flex items-center gap-1"
              @click="addDishOpen = true"
            >
              <Plus class="w-3.5 h-3.5" />
              <span>没找到想吃的？自己添加「{{ keyword.trim() }}」</span>
            </button>
          </div>
        </template>
      </main>

      <!-- 底部悬浮「今天要做的菜」胶囊条 -->
      <Transition
        enter-active-class="transition duration-200 ease-out"
        enter-from-class="opacity-0 translate-y-4"
        enter-to-class="opacity-100 translate-y-0"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100 translate-y-0"
        leave-to-class="opacity-0 translate-y-4"
      >
        <div
          v-if="selectedItems.length > 0"
          class="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md px-4 safe-bottom z-40 pointer-events-none"
        >
          <button
            type="button"
            class="w-full h-14 pl-3 pr-2.5 rounded-full bg-ink-900/95 backdrop-blur-md text-white shadow-bar flex items-center justify-between gap-2 pointer-events-auto active:scale-[0.99] transition"
            @click="drawerOpen = true"
          >
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="flex -space-x-2 shrink-0">
                <template v-for="item in selectedItems.slice(0, 3)" :key="item.dishId">
                  <img
                    v-if="item.image"
                    :src="item.image"
                    :alt="item.name"
                    class="w-9 h-9 rounded-full object-cover ring-2 ring-ink-900 bg-cream-200"
                  />
                  <span
                    v-else
                    class="w-9 h-9 rounded-full ring-2 ring-ink-900 bg-warm-500 text-white text-xs font-bold flex items-center justify-center"
                  >
                    {{ item.name.slice(0, 1) }}
                  </span>
                </template>
              </div>
              <div class="text-left min-w-0">
                <div class="text-sm font-bold leading-tight">
                  已选 {{ selectedItems.length }} 道菜
                </div>
                <div class="text-[11px] text-white/70 truncate">
                  {{ selectedItems.map((i) => i.name).join('、') }}
                </div>
              </div>
            </div>
            <span class="px-3.5 h-9 rounded-full bg-warm-500 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0">
              <UtensilsCrossed class="w-3.5 h-3.5" />
              <span>看菜单</span>
            </span>
          </button>
        </div>
      </Transition>
    </div>
  </div>

  <!-- 菜品制作图解抽屉（按需实时拉取开源 Markdown） -->
  <RecipeGuideModal
    :dish="activeGuideDish"
    :loading-detail="loadingGuideDetail"
    :detail-error="guideDetailError"
    :selected="Boolean(activeGuideDish && selectedMap.has(activeGuideDish.id))"
    :busy="Boolean(activeGuideDish && busyDishId === activeGuideDish.id)"
    @close="closeGuideModal"
    @toggle="handleToggleFromGuide"
    @retry="activeGuideDish && openGuideModal(activeGuideDish)"
    @delete-custom="handleDeleteCustomDish"
  />

  <!-- 搜索不到时自己添加菜品弹窗 -->
  <AddDishModal
    :open="addDishOpen"
    :initial-name="keyword.trim()"
    :initial-cuisine="activeCuisine"
    @close="addDishOpen = false"
    @created="handleCustomDishCreated"
    @toast="showToast"
  />

  <!-- 今天要做的菜抽屉 -->
  <TodayMenuDrawer
    :open="drawerOpen"
    :items="selectedItems"
    :busy-id="busyDishId"
    @close="drawerOpen = false"
    @open-guide="(dishId) => { const item = selectedItems.find((i) => i.dishId === dishId); if (item) openGuideFromDrawer(item); }"
    @toggle-done="handleToggleDone"
    @update-note="handleUpdateNote"
    @remove="handleRemoveSelected"
    @clear="handleClearAll"
  />

  <!-- 顶部轻量 Toast -->
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 -translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-2"
    >
      <div
        v-if="toastVisible"
        role="status"
        class="fixed top-4 left-1/2 -translate-x-1/2 z-[60] max-w-[85vw] px-4 py-2 rounded-full bg-ink-900/95 text-white text-sm font-medium shadow-bar pointer-events-none"
      >
        {{ toastText }}
      </div>
    </Transition>
  </Teleport>
</template>
