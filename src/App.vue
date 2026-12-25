<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import {
  ArrowUpToLine,
  CalendarDays,
  Dices,
  Loader2,
  Plus,
  Refrigerator,
  RefreshCw,
  Search,
  ShoppingBasket,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-vue-next';
import { CUISINE_LIST, CUSTOM_CUISINE } from '../shared/cuisines.js';
import { api } from './api/client.js';
import RecipeGuideModal from './components/RecipeGuideModal.vue';
import TodayMenuDrawer from './components/TodayMenuDrawer.vue';
import DishCard from './components/DishCard.vue';
import MealPicker from './components/MealPicker.vue';
import KitchenDrawer from './components/KitchenDrawer.vue';
import AddDishModal from './components/AddDishModal.vue';
import SearchHistory from './components/SearchHistory.vue';

const PAGE_SIZE = 12;
const DEVICE_ID_KEY = 'fm_device_id';
const ORDERER_NAME_KEY = 'fm_orderer_name';
const SEARCH_HISTORY_KEY = 'fm_search_history';
const HISTORY_LIMIT = 30;
// 一次浏览共用同一个顺序，换推荐、切分类和翻页都不重新洗牌。
let homeSeed = 1 + Math.floor(Math.random() * 0xffffffff);

function getOrCreateDeviceId() {
  try {
    const saved = localStorage.getItem(DEVICE_ID_KEY);
    if (saved) return saved;
    const generated = `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `u-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function readSavedOrdererName() {
  try {
    return (localStorage.getItem(ORDERER_NAME_KEY) || '').trim().slice(0, 16);
  } catch {
    return '';
  }
}

const myDeviceId = getOrCreateDeviceId();
const myOrdererName = ref(readSavedOrdererName());

const cuisineTabs = ref(['全部', CUSTOM_CUISINE, ...CUISINE_LIST].map((name) => ({ name, count: 0 })));
const dishes = ref([]);
const selectedItems = ref([]);
const menuUpdatedAt = ref(null);
const recommendations = ref([]);
const changingBatch = ref(false);
let recommendationBatch = 0;
let recommendationSeq = 0;

const activeCuisine = ref('全部');
const searchOpen = ref(false);
const keyword = ref('');
const searchHistory = ref([]);
try {
  const saved = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY));
  if (Array.isArray(saved)) {
    const terms = saved.filter((term) => typeof term === 'string' && term.trim()).map((term) => term.trim());
    searchHistory.value = [...new Set(terms)].slice(0, HISTORY_LIMIT);
  }
} catch {
  // 本地存储不可用或数据损坏时，仍可在本次浏览中使用历史。
}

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
const initialShopping = ref(false);
const shoppingUpdating = ref(false);
const extraCount = ref(0);
const showBar = computed(() => selectedItems.value.length || extraCount.value);
const mealOpen = ref(false);
const mealBusy = ref(false);
const mealError = ref('');
const kitchenTab = ref('');
const calendarDate = ref('');
const kitchenBusy = ref(false);
const kitchenError = ref('');
const selectionIds = computed(() => selectedItems.value.map((item) => item.dishId));
const undo = ref(null);
const addDishOpen = ref(false);
const busyDishId = ref('');
const syncingSelection = ref(false);
const shoppingOpen = ref(false);
const shopping = ref(null);
const shoppingError = ref('');
const shoppingBusyIds = ref([]);
const shoppingLoading = computed(() => shoppingOpen.value && !shopping.value && !shoppingError.value);
let shoppingSyncSeq = 0;

const loadMoreSentinel = ref(null);
const showBackToTop = ref(false);
const tabButtonRefs = ref({});
const searchBarRef = ref(null);
const searchInputRef = ref(null);

const toastText = ref('');
const toastVisible = ref(false);
let toastTimer = null;
let pollTimer = null;
let searchDebounce = null;
let lastSearchTerm = '';
let splashDismissTimer = null;
let splashFallbackTimer = null;
let splashRemoveTimer = null;
let listFetchSeq = 0;
let detailFetchSeq = 0;
let selectionSyncSeq = 0;
let selectionHydrated = false;
let observer = null;

const selectedMap = computed(() => {
  const map = new Map();
  for (const item of selectedItems.value) {
    map.set(item.dishId, item);
  }
  return map;
});

function getItemVoters(item) {
  if (Array.isArray(item?.voters) && item.voters.length > 0) return item.voters;
  if (item?.orderedById) {
    return [{ id: item.orderedById, name: item.orderedBy || '' }];
  }
  return [];
}

function getItemVoteState(item) {
  if (!item) return 'none';
  const voters = getItemVoters(item);
  if (voters.length === 0) return 'mine';
  const iVoted = voters.some((v) => v.id === myDeviceId);
  const otherVoted = voters.some((v) => v.id !== myDeviceId);
  if (iVoted && otherVoted) return 'both';
  if (otherVoted) return 'other';
  return 'mine';
}

function getDishVoteState(dishId) {
  return getItemVoteState(selectedMap.value.get(dishId));
}

function getOtherVoter(item) {
  return getItemVoters(item).find((v) => v.id !== myDeviceId) || null;
}

function getOtherOrdererLabel(dishId) {
  const other = getOtherVoter(selectedMap.value.get(dishId));
  if (!other) return '';
  return other.name || 'TA';
}

function applySelection(selection) {
  selectionSyncSeq++;
  selectedItems.value = selection.items;
  menuUpdatedAt.value = selection.updatedAt;
  extraCount.value = selection.shoppingExtras?.length || 0;
  selectionHydrated = true;
}

function showToast(msg, removal = null) {
  undo.value = removal;
  toastText.value = msg;
  toastVisible.value = true;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastVisible.value = false;
    toastTimer = null;
  }, removal ? 6000 : 2000);
}

function scrollPageToTop() {
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function updateBackToTop() {
  showBackToTop.value = window.scrollY >= window.innerHeight;
}

function backToTop() {
  scrollPageToTop();
  tabButtonRefs.value[activeCuisine.value]?.focus({ preventScroll: true });
}

function openSearch() {
  searchOpen.value = true;
  if (searchHistory.value.length) scrollPageToTop();
  if (searchBarRef.value) {
    searchBarRef.value.style.display = '';
  }
  searchInputRef.value?.focus();
  nextTick(() => {
    searchInputRef.value?.focus();
  });
}

function rememberSearch(value) {
  const term = value.trim();
  if (!term || term === searchHistory.value[0]) return;
  searchHistory.value = [term, ...searchHistory.value.filter((item) => item !== term)].slice(0, HISTORY_LIMIT);
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(searchHistory.value));
  } catch {
    // 仅保留在当前页面。
  }
}

function selectHistory(term) {
  keyword.value = term;
  rememberSearch(term);
  searchInputRef.value?.blur();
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

watch(keyword, (value, previous, onCleanup) => {
  // 即时搜索时稍后再记，避免把连续输入的每个字都存为一条历史。
  if (value.trim()) {
    const timer = setTimeout(() => rememberSearch(value), 1000);
    onCleanup(() => clearTimeout(timer));
  } else if (searchOpen.value && lastSearchTerm === previous.trim()) {
    rememberSearch(lastSearchTerm);
  }
  if (searchDebounce) clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => {
    lastSearchTerm = value.trim();
    scrollPageToTop();
    page.value = 1;
    hasMore.value = true;
    fetchRecipesPage({ targetPage: 1, append: false });
  }, 260);
});

async function syncSelection({ silent = true, notifyIncoming = true, afterShoppingUpdate = false } = {}) {
  const withShopping = shoppingOpen.value;
  if (withShopping && (shoppingBusyIds.value.length || (shoppingUpdating.value && !afterShoppingUpdate))) return false;
  const seq = ++selectionSyncSeq;
  if (withShopping) shoppingSyncSeq = seq;
  if (!silent) syncingSelection.value = true;
  try {
    const res = await api.getSelection(withShopping);
    if (seq !== selectionSyncSeq) return false;
    if (withShopping && shoppingOpen.value) {
      if (!res?.shopping) throw new Error('买菜清单加载失败，请重试');
      shopping.value = res.shopping;
      shoppingError.value = '';
    }
    const nextItems = res.selection?.items || [];
    if (selectionHydrated && notifyIncoming) {
      const prevMap = new Map(selectedItems.value.map((i) => [i.dishId, i]));
      const meTooByOther = [];
      const addedByOther = [];

      for (const item of nextItems) {
        const prev = prevMap.get(item.dishId);
        const nextOther = getOtherVoter(item);
        if (!prev) {
          if (nextOther) addedByOther.push({ item, who: nextOther.name || 'TA' });
        } else {
          const prevOther = getOtherVoter(prev);
          if (!prevOther && nextOther) {
            meTooByOther.push({ item, who: nextOther.name || 'TA' });
          }
        }
      }

      if (meTooByOther.length === 1) {
        showToast(`❤️ ${meTooByOther[0].who}也想吃「${meTooByOther[0].item.name}」`);
      } else if (meTooByOther.length > 1) {
        showToast(`❤️ ${meTooByOther[0].who}也想吃「${meTooByOther[0].item.name}」等 ${meTooByOther.length} 道菜`);
      } else if (addedByOther.length === 1) {
        showToast(`${addedByOther[0].who}刚点了「${addedByOther[0].item.name}」`);
      } else if (addedByOther.length > 1) {
        showToast(`${addedByOther[0].who}刚点了「${addedByOther[0].item.name}」等 ${addedByOther.length} 道菜`);
      }
    }
    applySelection(res.selection);
    return true;
  } catch (err) {
    if (seq !== selectionSyncSeq) return false;
    if (withShopping && shoppingOpen.value) shoppingError.value = err.message || '同步清单失败';
    else if (!silent) showToast(err.message || '同步菜单失败');
    return false;
  } finally {
    if (shoppingSyncSeq === seq) shoppingSyncSeq = 0;
    if (!silent) syncingSelection.value = false;
  }
}

function handleShoppingOpen(open) {
  shoppingOpen.value = open;
  shopping.value = null;
  shoppingError.value = '';
  if (open) syncSelection({ notifyIncoming: false });
}

async function handleCheckIngredient({ id, checked }) {
  const item = shopping.value?.items.find((row) => row.id === id);
  if (!item || shoppingBusyIds.value.includes(id)) return;
  // 勾选即时生效，忽略写入前发出的旧轮询，其他食材仍可操作。
  selectionSyncSeq++;
  shoppingBusyIds.value.push(id);
  item.checked = checked;
  try {
    await api.checkIngredient({ id, checked });
  } catch (err) {
    item.checked = !checked;
    showToast(err.message || '备菜状态保存失败');
  } finally {
    shoppingBusyIds.value = shoppingBusyIds.value.filter((key) => key !== id);
    if (!shoppingBusyIds.value.length && shoppingOpen.value) syncSelection({ notifyIncoming: false });
  }
}

async function handleUpdateShopping(body) {
  if (shoppingUpdating.value) return;
  shoppingUpdating.value = true;
  shoppingError.value = '';
  selectionSyncSeq++;
  try {
    const { selection } = await api.updateShopping(body);
    applySelection(selection);
    if (shoppingOpen.value) await syncSelection({ notifyIncoming: false, afterShoppingUpdate: true });
  } catch (err) {
    shoppingError.value = err.message || '清单保存失败';
    showToast(shoppingError.value);
  } finally {
    shoppingUpdating.value = false;
  }
}

function openDrawer(buy = false) {
  initialShopping.value = buy;
  drawerOpen.value = true;
  if (!buy) syncSelection({ notifyIncoming: false });
}

function switchKitchen(tab) {
  if (kitchenBusy.value) return;
  kitchenError.value = '';
  kitchenTab.value = tab;
  if (!tab) calendarDate.value = '';
}

async function addFromKitchen({ dish, date }) {
  if (kitchenBusy.value) return;
  kitchenBusy.value = true;
  kitchenError.value = '';
  selectionSyncSeq++;
  try {
    const orderer = { orderedBy: myOrdererName.value, orderedById: myDeviceId };
    const result = date
      ? await api.repeatMeal({ date, ...orderer })
      : await api.toggleSelection(dish, orderer, { addOnly: true });
    applySelection(result.selection);
    if (date) {
      kitchenTab.value = '';
      calendarDate.value = '';
      showToast(result.added ? `已加入 ${result.added} 道菜` : '这些菜都在菜单里了');
    }
  } catch (err) {
    kitchenError.value = err.message || '加入失败，请重试';
  } finally {
    kitchenBusy.value = false;
  }
}

async function confirmMeal(meal) {
  if (mealBusy.value) return;
  mealBusy.value = true;
  mealError.value = '';
  selectionSyncSeq++;
  try {
    const { selection, added } = await api.addMeal({
      ids: meal.map((dish) => dish.id),
      orderedBy: myOrdererName.value,
      orderedById: myDeviceId,
    });
    applySelection(selection);
    mealOpen.value = false;
    showToast(added ? `已加入 ${added} 道菜` : '这些菜都在菜单里了');
  } catch (err) {
    mealError.value = err.message || '加入失败，请重试';
  } finally {
    mealBusy.value = false;
  }
}

async function undoRemoval() {
  if (busyDishId.value || !undo.value) return;
  busyDishId.value = undo.value.dishId;
  selectionSyncSeq++;
  try {
    const { selection } = await api.undoRemoval(undo.value);
    applySelection(selection);
    showToast('已恢复到菜单');
    if (shoppingOpen.value) syncSelection({ notifyIncoming: false });
  } catch (err) {
    showToast(err.message || '恢复失败');
  } finally {
    busyDishId.value = '';
  }
}

async function handleRefreshDrawer() {
  shoppingError.value = '';
  const ok = await syncSelection({ silent: false, notifyIncoming: false });
  if (ok) showToast(shoppingOpen.value ? '已同步买菜清单' : '已同步最新菜单');
}

async function handleUpdateOrdererName(rawName) {
  const clean = String(rawName || '').trim().slice(0, 16);
  myOrdererName.value = clean;
  try {
    if (clean) localStorage.setItem(ORDERER_NAME_KEY, clean);
    else localStorage.removeItem(ORDERER_NAME_KEY);
  } catch {
    // 忽略隐私模式存储限制
  }

  const hasMineInMenu = selectedItems.value.some((i) =>
    getItemVoters(i).some((v) => v.id === myDeviceId)
  );
  if (hasMineInMenu) {
    selectionSyncSeq++;
    try {
      const res = await api.updateOrdererName({ orderedById: myDeviceId, orderedBy: clean });
      if (res.selection?.items) {
        applySelection(res.selection);
      }
    } catch {
      // 保留本地称呼，下次点菜自动生效
    }
  }
  showToast(clean ? `称呼已设为「${clean}」` : '已清除称呼');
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
  if (kitchenTab.value || mealOpen.value || activeGuideDish.value || drawerOpen.value || addDishOpen.value || refreshing.value) return;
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

async function handleToggleDish(dish, { closeGuideOnAdd = false, forceRemove = false, allowUndo = true } = {}) {
  if (busyDishId.value) return;
  busyDishId.value = dish.id;
  selectionSyncSeq++;
  try {
    const res = await api.toggleSelection(
      dish,
      {
        orderedBy: myOrdererName.value,
        orderedById: myDeviceId,
      },
      { forceRemove, allowUndo }
    );
    applySelection(res.selection);
    if (
      closeGuideOnAdd &&
      (res.action === 'added' || res.action === 'me_too') &&
      activeGuideDish.value?.id === dish.id
    ) {
      closeGuideModal();
    }
    if (res.action === 'added') {
      showToast(`已点「${dish.name}」`);
    } else if (res.action === 'me_too') {
      showToast(`❤️ 已+1「${dish.name}」· 两人都想吃`);
    } else if (res.action === 'unvoted') {
      showToast(`已撤回对「${dish.name}」的 +1`);
    } else {
      const last = res.selection.lastRemoved;
      showToast(
        forceRemove ? `已移除「${dish.name}」` : `已取消「${dish.name}」`,
        last?.item.dishId === dish.id ? { dishId: dish.id, expires: last.expires } : null
      );
    }
  } catch (err) {
    showToast(err.message || '操作失败，请重试');
  } finally {
    busyDishId.value = '';
  }
}

async function handleToggleFromGuide(dish) {
  await handleToggleDish(dish, { closeGuideOnAdd: true });
}

async function handleMeTooFromDrawer(item) {
  await handleToggleDish({
    id: item.dishId,
    name: item.name,
    cuisine: item.cuisine,
    image: item.image,
  });
}

async function handleRemoveSelected(item) {
  await handleToggleDish(
    {
      id: item.dishId,
      name: item.name,
      cuisine: item.cuisine,
      image: item.image,
    },
    { forceRemove: true }
  );
}

async function handleToggleDone(item) {
  if (busyDishId.value) return;
  busyDishId.value = item.dishId;
  selectionSyncSeq++;
  try {
    const res = await api.updateSelectionItem(item.dishId, { done: !item.done });
    applySelection(res.selection);
  } catch (err) {
    showToast(err.message || '更新失败');
  } finally {
    busyDishId.value = '';
  }
}

async function handleUpdateNote({ dishId, note }) {
  selectionSyncSeq++;
  try {
    const res = await api.updateSelectionItem(dishId, { note });
    applySelection(res.selection);
    showToast('备注已保存');
  } catch (err) {
    showToast(err.message || '保存备注失败');
  }
}

async function handleClearAll() {
  selectionSyncSeq++;
  try {
    const res = await api.clearSelection();
    applySelection(res.selection);
    drawerOpen.value = false;
    showToast('已清空本餐菜单');
  } catch (err) {
    showToast(err.message || '清空失败');
  }
}

async function handleCustomDishCreated({ dish, selection }) {
  if (selection?.items) {
    applySelection(selection);
  }
  if (dish) {
    detailCache.set(dish.id, dish);
    if (activeCuisine.value === CUSTOM_CUISINE) {
      dishes.value = [dish, ...dishes.value.filter((d) => d.id !== dish.id)];
    }
  }
  showToast(
    selection
      ? `已存入「${CUSTOM_CUISINE}」并加入今天菜单`
      : `已存入「${CUSTOM_CUISINE}」`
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
      await handleToggleDish(dish, { forceRemove: true, allowUndo: false });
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
      !kitchenTab.value && !mealOpen.value && !activeGuideDish.value && !drawerOpen.value && !addDishOpen.value &&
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

function handleWindowFocus() {
  syncSelection({ silent: true });
}

function dismissAppSplash({ immediate = false } = {}) {
  const el = document.getElementById('app-splash');
  if (!el || el.dataset.leaving === '1') return;

  if (window.__SPLASH_FALLBACK__) {
    clearTimeout(window.__SPLASH_FALLBACK__);
    window.__SPLASH_FALLBACK__ = null;
  }
  if (splashFallbackTimer) {
    clearTimeout(splashFallbackTimer);
    splashFallbackTimer = null;
  }

  const startTime = Number(window.__SPLASH_START__) || 0;
  const elapsed = startTime ? Date.now() - startTime : 999;
  const delay = immediate ? 0 : Math.max(0, 420 - elapsed);

  const runLeave = () => {
    const node = document.getElementById('app-splash');
    if (!node || node.dataset.leaving === '1') return;
    node.dataset.leaving = '1';
    node.classList.add('is-leaving');
    splashRemoveTimer = setTimeout(() => {
      node.remove();
      splashRemoveTimer = null;
    }, 380);
  };

  if (delay === 0) {
    runLeave();
  } else {
    if (splashDismissTimer) clearTimeout(splashDismissTimer);
    splashDismissTimer = setTimeout(() => {
      splashDismissTimer = null;
      runLeave();
    }, delay);
  }
}

onMounted(async () => {
  updateBackToTop();
  window.addEventListener('scroll', updateBackToTop, { passive: true });
  window.addEventListener('resize', updateBackToTop);
  splashFallbackTimer = setTimeout(() => {
    dismissAppSplash({ immediate: true });
  }, 3200);

  try {
    await Promise.all([
      fetchRecipesPage({ targetPage: 1, append: false }),
      syncSelection({ silent: true, notifyIncoming: false }),
    ]);
  } finally {
    dismissAppSplash();
  }

  pollTimer = setInterval(() => {
    if (document.visibilityState === 'visible' && !shoppingSyncSeq) {
      syncSelection({ silent: true });
    }
  }, 3000);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('focus', handleWindowFocus);
});

onUnmounted(() => {
  window.removeEventListener('scroll', updateBackToTop);
  window.removeEventListener('resize', updateBackToTop);
  if (observer) observer.disconnect();
  if (pollTimer) clearInterval(pollTimer);
  if (toastTimer) clearTimeout(toastTimer);
  if (searchDebounce) clearTimeout(searchDebounce);
  if (splashDismissTimer) clearTimeout(splashDismissTimer);
  if (splashFallbackTimer) clearTimeout(splashFallbackTimer);
  if (splashRemoveTimer) clearTimeout(splashRemoveTimer);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  window.removeEventListener('focus', handleWindowFocus);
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
          <h1 v-show="!searchOpen" class="text-xl max-[359px]:text-lg font-extrabold tracking-tight text-ink-900">今天吃什么</h1>

          <div v-show="searchOpen" ref="searchBarRef" class="flex-1 flex items-center gap-2">
            <div class="relative flex-1">
              <Search class="w-4 h-4 text-ink-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref="searchInputRef"
                v-model="keyword"
                type="search"
                autocomplete="off"
                enterkeyhint="search"
                aria-label="搜索菜名、别名、食材或菜系"
                placeholder="搜菜名、别名、食材或菜系"
                class="w-full h-10 pl-9 pr-3 rounded-2xl bg-white border border-cream-300 text-sm text-ink-900 focus:outline-none focus:border-warm-500"
                @keydown.enter="!$event.isComposing && searchInputRef?.blur()"
                @blur="rememberSearch(keyword)"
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

          <div v-show="!searchOpen" class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              class="h-10 px-3 rounded-full bg-warm-600 text-white text-[13px] font-bold inline-flex items-center gap-1 shadow-sm active:scale-95 transition"
              @click="mealError = ''; mealOpen = true"
            >
              <Dices class="w-4 h-4" aria-hidden="true" />帮我选
            </button>
            <button
              type="button"
              class="h-10 w-10 min-[360px]:w-auto min-[360px]:px-2.5 rounded-full bg-white border border-cream-200 text-ink-900 text-xs font-bold inline-flex items-center justify-center gap-1 active:scale-95 transition"
              aria-label="自己添加一道菜"
              @click="addDishOpen = true"
            >
              <Plus class="w-4 h-4" :stroke-width="2.6" />
              <span class="max-[359px]:hidden">加菜</span>
            </button>
            <button
              type="button"
              class="w-10 h-10 rounded-full bg-white border border-cream-200 text-ink-900 flex items-center justify-center shrink-0 shadow-sm active:scale-95 transition"
              aria-label="搜索菜品"
              @click="openSearch"
            >
              <Search class="w-4 h-4" />
            </button>
          </div>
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
        :class="showBar ? 'pb-28' : 'pb-10'"
      >
        <SearchHistory
          v-if="searchOpen && !keyword.trim() && searchHistory.length"
          :terms="searchHistory"
          @select="selectHistory"
        />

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
            {{
              keyword.trim()
                ? `没搜到「${keyword.trim()}」`
                : activeCuisine === CUSTOM_CUISINE
                  ? `「${CUSTOM_CUISINE}」还没有菜品`
                  : '这个分类暂时还没有菜'
            }}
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
              <h2 id="daily-title" class="flex items-center gap-1.5 text-[15px] font-bold text-ink-900 mr-auto">
                <Sparkles aria-hidden="true" class="w-4 h-4 text-warm-600" />
                今日推荐
              </h2>
              <button
                type="button" aria-label="冰箱食材" aria-haspopup="dialog"
                class="flex items-center gap-1 h-11 px-2 text-[13px] font-semibold text-herb-600 rounded-xl"
                @click="switchKitchen('fridge')"
              >
                <Refrigerator class="h-4 w-4" aria-hidden="true" />冰箱
              </button>
              <button
                type="button" aria-label="吃饭日历" aria-haspopup="dialog"
                class="flex items-center gap-1 h-11 px-2 text-[13px] font-semibold text-ink-700 rounded-xl"
                @click="switchKitchen('calendar')"
              >
                <CalendarDays class="h-4 w-4" aria-hidden="true" />日历
              </button>
              <span class="h-3.5 mx-1 border-l border-cream-300" aria-hidden="true"></span>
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
              <DishCard
                v-for="dish in recommendations"
                :key="dish.id"
                :dish="dish"
                compact
                :busy="busyDishId === dish.id"
                :vote="getDishVoteState(dish.id)"
                :other-name="getOtherOrdererLabel(dish.id)"
                @guide="openGuideModal"
                @toggle="handleToggleDish"
              />
            </div>
          </section>

          <div class="grid grid-cols-2 gap-3">
            <DishCard
              v-for="dish in dishes"
              :key="dish.id"
              :dish="dish"
              :busy="busyDishId === dish.id"
              :vote="getDishVoteState(dish.id)"
              :other-name="getOtherOrdererLabel(dish.id)"
              @guide="openGuideModal"
              @toggle="handleToggleDish"
            />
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

      <div
        v-if="showBackToTop && !drawerOpen && !activeGuideDish && !addDishOpen && !mealOpen && !kitchenTab"
        class="fixed left-1/2 -translate-x-1/2 w-full max-w-md px-4 flex justify-end pointer-events-none z-40"
        :class="showBar ? 'bottom-[calc(5.5rem+env(safe-area-inset-bottom))]' : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'"
      >
        <button
          type="button"
          aria-label="返回顶部"
          title="返回顶部"
          class="pointer-events-auto w-11 h-11 rounded-full bg-white text-ink-900 border border-cream-300 shadow-bar flex items-center justify-center active:scale-95 focus-visible:outline-warm-600"
          @click="backToTop"
        >
          <ArrowUpToLine class="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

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
          v-if="showBar"
          class="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md px-4 safe-bottom z-40 pointer-events-none"
        >
          <div class="h-16 p-2 pl-4 rounded-full bg-ink-900/95 backdrop-blur-md text-white shadow-bar flex items-center gap-2 pointer-events-auto">
            <button type="button" class="flex-1 min-w-0 flex items-center gap-2 h-12 text-sm font-bold" @click="openDrawer()">
              <span v-if="selectedItems.length" class="flex -space-x-3 max-[359px]:hidden">
                <template v-for="item in selectedItems.slice(0, 2)" :key="item.dishId">
                  <img v-if="item.image" :src="item.image" alt="" class="w-8 h-8 rounded-full object-cover ring-2 ring-ink-900" />
                  <UtensilsCrossed v-else class="w-8 h-8 p-1.5 rounded-full bg-ink-700 ring-2 ring-ink-900" />
                </template>
              </span>
              <span class="truncate">已选 {{ selectedItems.length }} 道</span>
            </button>
            <button type="button" class="flex items-center justify-center gap-1.5 h-12 px-2 text-sm font-semibold" @click="openDrawer(true)">
              <ShoppingBasket class="w-[18px] h-[18px]" />买菜
            </button>
            <button type="button" class="px-4 h-11 rounded-full bg-warm-600 text-white text-sm font-bold active:scale-95 transition" @click="openDrawer()">
              看菜单
            </button>
          </div>
        </div>
      </Transition>
    </div>
  </div>

  <KitchenDrawer
    v-if="kitchenTab && !activeGuideDish"
    :tab="kitchenTab"
    :initial-date="calendarDate"
    :menu-updated-at="menuUpdatedAt"
    :selected-ids="selectionIds"
    :busy="kitchenBusy"
    :submit-error="kitchenError"
    @switch="switchKitchen"
    @date="calendarDate = $event; kitchenError = ''"
    @guide="openGuideModal"
    @add="addFromKitchen({ dish: $event })"
    @repeat="addFromKitchen({ date: $event })"
  />

  <MealPicker
    v-if="mealOpen"
    :selected-ids="selectionIds"
    :busy="mealBusy"
    :submit-error="mealError"
    @close="mealOpen = false"
    @confirm="confirmMeal"
  />

  <!-- 菜品制作图解抽屉（按需实时拉取开源 Markdown） -->
  <RecipeGuideModal
    :dish="activeGuideDish"
    :loading-detail="loadingGuideDetail"
    :detail-error="guideDetailError"
    :selected="Boolean(activeGuideDish && selectedMap.has(activeGuideDish.id))"
    :vote-state="activeGuideDish ? getDishVoteState(activeGuideDish.id) : 'none'"
    :ordered-by-text="activeGuideDish ? getOtherOrdererLabel(activeGuideDish.id) : ''"
    :busy="Boolean(activeGuideDish && busyDishId === activeGuideDish.id)"
    @close="closeGuideModal"
    @toggle="handleToggleFromGuide"
    @retry="activeGuideDish && openGuideModal(activeGuideDish)"
    @delete-custom="handleDeleteCustomDish"
  />

  <!-- 自己添加菜品弹窗 -->
  <AddDishModal
    :open="addDishOpen"
    :initial-name="keyword.trim()"
    :initial-cuisine="activeCuisine"
    :orderer-name="myOrdererName"
    :device-id="myDeviceId"
    @close="addDishOpen = false"
    @created="handleCustomDishCreated"
    @toast="showToast"
  />

  <!-- 今天要做的菜抽屉 -->
  <TodayMenuDrawer
    :open="drawerOpen"
    :initial-shopping="initialShopping"
    :shopping-updating="shoppingUpdating"
    @update-shopping="handleUpdateShopping"
    :items="selectedItems"
    :busy-id="busyDishId"
    :my-device-id="myDeviceId"
    :my-orderer-name="myOrdererName"
    :syncing="syncingSelection"
    :shopping="shopping"
    :shopping-loading="shoppingLoading"
    :shopping-error="shoppingError"
    :shopping-busy-ids="shoppingBusyIds"
    @shopping-open="handleShoppingOpen"
    @check-ingredient="handleCheckIngredient"
    @close="drawerOpen = false"
    @refresh="handleRefreshDrawer"
    @update-orderer="handleUpdateOrdererName"
    @open-guide="(dishId) => { const item = selectedItems.find((i) => i.dishId === dishId); if (item) openGuideFromDrawer(item); }"
    @toggle-done="handleToggleDone"
    @update-note="handleUpdateNote"
    @me-too="handleMeTooFromDrawer"
    @remove="handleRemoveSelected"
    @clear="handleClearAll"
  />

  <!-- 首页提示避开顶部操作，抽屉中放在遮罩上方。 -->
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
        class="fixed left-1/2 -translate-x-1/2 z-[80] w-max max-w-[90vw] px-4 min-h-11 rounded-3xl bg-ink-900/95 text-white text-sm font-medium shadow-bar flex items-center gap-3 pointer-events-none"
        :class="drawerOpen || activeGuideDish || addDishOpen ? 'top-4' : showBar ? 'bottom-[calc(5.5rem+env(safe-area-inset-bottom))]' : 'bottom-8'"
        :style="showBackToTop && !drawerOpen && !activeGuideDish && !addDishOpen ? { maxWidth: 'min(19rem, 100vw - 8rem)' } : null"
      >
        <span class="py-2 truncate">{{ toastText }}</span>
        <button v-if="undo" type="button" :disabled="!!busyDishId" class="h-11 shrink-0 text-orange-200 font-bold pointer-events-auto" @click="undoRemoval">撤销</button>
      </div>
    </Transition>
  </Teleport>
</template>
