<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import {
  ArrowUpToLine,
  CalendarDays,
  Copy,
  Dices,
  KeyRound,
  Loader2,
  Plus,
  Refrigerator,
  RefreshCw,
  Search,
  ShoppingBasket,
  Sparkles,
  UtensilsCrossed,
  X,
} from 'lucide-vue-next';
import { CUISINE_LIST, CUSTOM_CUISINE } from '../shared/cuisines.js';
import { api, setSpaceId, setUnauthorizedHandler } from './api/client.js';
import RecipeGuideModal from './components/RecipeGuideModal.vue';
import TodayMenuDrawer from './components/TodayMenuDrawer.vue';
import DishCard from './components/DishCard.vue';
import MealPicker from './components/MealPicker.vue';
import KitchenDrawer from './components/KitchenDrawer.vue';
import AddDishModal from './components/AddDishModal.vue';
import SearchHistory from './components/SearchHistory.vue';
import SpaceGate from './components/SpaceGate.vue';

const PAGE_SIZE = 12;
const DEVICE_ID_KEY = 'fm_device_id';
const ORDERER_NAME_KEY = 'fm_orderer_name';
const SEARCH_HISTORY_KEY = 'fm_search_history';
const SPACE_ID_KEY = 'fm_space_id';
const PASSCODE_KEY = 'fm_family_passcode';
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

function readSavedSpaceId() {
  try {
    const val = (localStorage.getItem(SPACE_ID_KEY) || '').trim();
    return /^[0-9a-f]{24}$/.test(val) ? val : '';
  } catch {
    return '';
  }
}

function readSavedPasscode() {
  try {
    return (localStorage.getItem(PASSCODE_KEY) || '').trim().slice(0, 24);
  } catch {
    return '';
  }
}

const myDeviceId = getOrCreateDeviceId();
const myOrdererName = ref(readSavedOrdererName());
const spaceId = ref(readSavedSpaceId());
const familyPasscode = ref(readSavedPasscode());
const spaceReady = ref(false);
const showWelcomeBanner = ref(false);
setSpaceId(spaceId.value);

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

function historyStorageKey(sid = spaceId.value) {
  return sid ? `${SEARCH_HISTORY_KEY}:${sid}` : SEARCH_HISTORY_KEY;
}

function loadSearchHistory(sid = spaceId.value) {
  searchHistory.value = [];
  if (!sid) return;
  try {
    const saved = JSON.parse(localStorage.getItem(historyStorageKey(sid)));
    if (Array.isArray(saved)) {
      const terms = saved.filter((term) => typeof term === 'string' && term.trim()).map((term) => term.trim());
      searchHistory.value = [...new Set(terms)].slice(0, HISTORY_LIMIT);
    }
  } catch {
    // 本地存储不可用或数据损坏时，仍可在本次浏览中使用历史。
  }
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
    localStorage.setItem(historyStorageKey(), JSON.stringify(searchHistory.value));
  } catch {
    // 仅保留在当前页面。
  }
}

async function copyFamilyPasscode() {
  const text = familyPasscode.value;
  if (!text) {
    showToast('当前设备未保存口令原文，可点击「切换厨房」重新输入');
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    showToast('家庭口令已复制，发给家人即可同步点菜');
    return;
  } catch {
    // 回退到临时只读 textarea 复制，兼容移动 WebView
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    showToast('家庭口令已复制，发给家人即可同步点菜');
  } catch {
    showToast(`家庭口令：${text}`);
  }
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(() => {
    if (spaceReady.value && document.visibilityState === 'visible' && !shoppingSyncSeq) {
      syncSelection({ silent: true });
    }
  }, 3000);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function enterSpace({ spaceId: nextId, passcode, isNew = false }) {
  spaceId.value = nextId;
  familyPasscode.value = passcode;
  setSpaceId(nextId);
  try {
    localStorage.setItem(SPACE_ID_KEY, nextId);
    localStorage.setItem(PASSCODE_KEY, passcode);
  } catch {
    // 隐私模式仅保留在本次会话
  }

  detailCache.clear();
  selectedItems.value = [];
  dishes.value = [];
  recommendations.value = [];
  extraCount.value = 0;
  menuUpdatedAt.value = null;
  activeCuisine.value = '全部';
  searchOpen.value = false;
  keyword.value = '';
  lastSearchTerm = '';
  page.value = 1;
  total.value = 0;
  hasMore.value = true;
  listError.value = '';
  recommendationBatch = 0;
  selectionHydrated = false;
  showWelcomeBanner.value = Boolean(isNew);
  loadSearchHistory(nextId);
  spaceReady.value = true;
  scrollPageToTop();

  startPolling();
  await Promise.all([
    fetchRecipesPage({ targetPage: 1, append: false }),
    syncSelection({ silent: true, notifyIncoming: false }),
  ]);
  showToast(isNew ? '专属厨房已建好，点菜实时同步' : '已进入家庭厨房');
}

function leaveSpace({ expired = false } = {}) {
  stopPolling();
  if (searchDebounce) {
    clearTimeout(searchDebounce);
    searchDebounce = null;
  }
  // 递增所有请求序号，丢弃切换前仍在途的旧空间响应
  listFetchSeq++;
  detailFetchSeq++;
  selectionSyncSeq++;
  recommendationSeq++;
  shoppingSyncSeq = 0;

  setSpaceId('');
  spaceId.value = '';
  familyPasscode.value = '';
  spaceReady.value = false;
  showWelcomeBanner.value = false;
  try {
    localStorage.removeItem(SPACE_ID_KEY);
    localStorage.removeItem(PASSCODE_KEY);
  } catch {
    // 忽略本地存储限制
  }

  detailCache.clear();
  dishes.value = [];
  selectedItems.value = [];
  recommendations.value = [];
  extraCount.value = 0;
  menuUpdatedAt.value = null;
  activeGuideDish.value = null;
  drawerOpen.value = false;
  shoppingOpen.value = false;
  shopping.value = null;
  shoppingError.value = '';
  addDishOpen.value = false;
  mealOpen.value = false;
  kitchenTab.value = '';
  calendarDate.value = '';
  searchOpen.value = false;
  keyword.value = '';
  lastSearchTerm = '';
  searchHistory.value = [];
  activeCuisine.value = '全部';
  selectionHydrated = false;

  showToast(expired ? '家庭口令已失效，请重新输入' : '已退出当前厨房，可输入新口令');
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
  if (!spaceReady.value) return;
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
  if (!spaceReady.value) return;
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
  if (!spaceReady.value) return;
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
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('focus', handleWindowFocus);
  setUnauthorizedHandler(() => {
    if (spaceReady.value) {
      leaveSpace({ expired: true });
    }
  });

  splashFallbackTimer = setTimeout(() => {
    dismissAppSplash({ immediate: true });
  }, 3200);

  try {
    if (spaceId.value) {
      let valid = false;
      try {
        const res = await api.verifySpace();
        valid = Boolean(res?.valid);
      } catch {
        // 网络抖动时仍允许进入并由列表错误兜底重试
        valid = true;
      }

      if (valid) {
        loadSearchHistory(spaceId.value);
        spaceReady.value = true;
        await Promise.all([
          fetchRecipesPage({ targetPage: 1, append: false }),
          syncSelection({ silent: true, notifyIncoming: false }),
        ]);
        startPolling();
      } else {
        setSpaceId('');
        spaceId.value = '';
        familyPasscode.value = '';
        try {
          localStorage.removeItem(SPACE_ID_KEY);
          localStorage.removeItem(PASSCODE_KEY);
        } catch {
          // 忽略存储限制
        }
      }
    }
  } finally {
    dismissAppSplash();
  }
});

onUnmounted(() => {
  setUnauthorizedHandler(null);
  window.removeEventListener('scroll', updateBackToTop);
  window.removeEventListener('resize', updateBackToTop);
  if (observer) observer.disconnect();
  stopPolling();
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
  <SpaceGate v-if="!spaceReady" @entered="enterSpace" />

  <div
    v-else
    class="min-h-[100dvh] bg-surface-200/70 flex justify-center"
    @touchstart.passive="onTouchStart"
    @touchmove.passive="onTouchMove"
    @touchend="onTouchEnd"
  >
    <div
      class="w-full max-w-md min-h-[100dvh] bg-surface-100 flex flex-col sm:shadow-soft sm:border-x sm:border-black/[0.06] relative"
    >
      <!-- 顶部毛玻璃吸顶区：极简标题栏 + 菜系胶囊 -->
      <header class="sticky top-0 z-30 bg-surface-100/80 backdrop-blur-xl border-b border-black/[0.05]">
        <div class="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
          <h1
            v-show="!searchOpen"
            class="text-[22px] max-[359px]:text-[19px] font-extrabold tracking-tight text-ink-900"
          >
            今天吃什么
          </h1>

          <div v-show="searchOpen" ref="searchBarRef" class="flex-1 flex items-center gap-2">
            <div class="relative flex-1">
              <Search class="w-4 h-4 text-ink-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref="searchInputRef"
                v-model="keyword"
                type="search"
                autocomplete="off"
                enterkeyhint="search"
                aria-label="搜索菜名、别名、食材或菜系"
                placeholder="搜菜名、别名、食材或菜系"
                class="w-full h-10 pl-10 pr-9 rounded-full bg-white shadow-card text-sm text-ink-900 placeholder:text-ink-500 focus:outline-none focus:ring-2 focus:ring-tomato-500/30"
                @keydown.enter="!$event.isComposing && searchInputRef?.blur()"
                @blur="rememberSearch(keyword)"
                @keydown.esc="closeSearch"
              />
              <button
                v-if="keyword"
                type="button"
                aria-label="清空搜索词"
                class="w-7 h-7 rounded-full text-ink-500 hover:bg-surface-100 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2"
                @mousedown.prevent
                @click="keyword = ''; searchInputRef?.focus()"
              >
                <X class="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              class="px-2 h-10 text-sm font-semibold text-ink-700 hover:text-ink-900 shrink-0"
              @click="closeSearch"
            >
              取消
            </button>
          </div>

          <div v-show="!searchOpen" class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              class="h-10 w-10 min-[360px]:w-auto min-[360px]:px-3.5 rounded-full bg-white shadow-card text-ink-900 text-[13px] font-bold inline-flex items-center justify-center gap-1 active:scale-95 transition"
              aria-label="自己添加一道菜"
              @click="addDishOpen = true"
            >
              <Plus class="w-4 h-4 text-tomato-600" :stroke-width="2.6" aria-hidden="true" />
              <span class="max-[359px]:hidden">加菜</span>
            </button>
            <button
              type="button"
              class="w-10 h-10 rounded-full bg-white shadow-card text-ink-900 flex items-center justify-center shrink-0 active:scale-95 transition"
              aria-label="搜索菜品"
              @click="openSearch"
            >
              <Search class="w-[18px] h-[18px]" aria-hidden="true" />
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
            class="px-3.5 py-1.5 rounded-full text-[13px] font-semibold shrink-0 transition-all active:scale-95"
            :class="
              activeCuisine === tab.name
                ? 'bg-ink-900 text-white shadow-sm'
                : 'bg-white text-ink-700 shadow-card hover:text-ink-900'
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
        <RefreshCw class="w-3.5 h-3.5 text-tomato-500" :class="refreshing ? 'animate-spin' : ''" />
        <span>
          {{ refreshing ? '正在刷新菜谱...' : pullDistance >= 56 ? '松开即可刷新' : '下拉刷新最新菜谱' }}
        </span>
      </div>

      <!-- 主体：常驻快捷入口 + 横滑推荐 + 沉浸式双列美食画廊 -->
      <main
        class="flex-1 px-4 pt-3.5"
        :class="showBar ? 'pb-28' : 'pb-10'"
      >
        <!-- 新建厨房一次性迎新复制条（0道菜时也能直接复制口令给家人） -->
        <div
          v-if="showWelcomeBanner && !searchOpen"
          class="mb-3.5 rounded-2xl bg-tomato-50 ring-1 ring-tomato-500/20 px-3.5 py-2.5 flex items-center gap-2.5"
        >
          <KeyRound class="w-4 h-4 text-tomato-600 shrink-0" aria-hidden="true" />
          <p class="flex-1 min-w-0 text-xs text-ink-900 leading-snug">
            专属厨房已建好，把口令发给家人即可一起点菜
          </p>
          <button
            type="button"
            class="h-8 px-2.5 rounded-full bg-tomato-500 hover:bg-tomato-600 text-white text-xs font-bold shrink-0 inline-flex items-center gap-1 active:scale-95 transition"
            @click="copyFamilyPasscode"
          >
            <Copy class="w-3 h-3" aria-hidden="true" />复制口令
          </button>
          <button
            type="button"
            aria-label="关闭迎新提示"
            class="w-7 h-7 rounded-full text-ink-500 hover:bg-black/5 flex items-center justify-center shrink-0"
            @click="showWelcomeBanner = false"
          >
            <X class="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <!-- 常驻三联快捷入口条（切菜系不消失，搜索态让位给历史与结果） -->
        <section
          v-if="!searchOpen"
          aria-label="快捷工具"
          class="grid grid-cols-3 gap-2 mb-4"
        >
          <button
            type="button"
            aria-label="帮我选"
            aria-haspopup="dialog"
            class="flex items-center gap-2 px-2.5 py-2.5 max-[380px]:flex-col max-[380px]:justify-center max-[380px]:text-center max-[380px]:gap-1 max-[380px]:px-1.5 max-[380px]:py-2 rounded-2xl bg-white shadow-card text-left active:scale-[0.97] transition"
            @click="mealError = ''; mealOpen = true"
          >
            <span class="w-8 h-8 rounded-xl bg-tomato-50 text-tomato-600 flex items-center justify-center shrink-0">
              <Dices class="w-4 h-4" aria-hidden="true" />
            </span>
            <span class="min-w-0">
              <span class="block text-[13px] max-[380px]:text-xs font-bold text-ink-900 leading-tight truncate">帮我选</span>
              <span class="block text-[10px] text-ink-500 leading-tight mt-0.5 truncate max-[380px]:hidden">随机搭一桌</span>
            </span>
          </button>
          <button
            type="button"
            aria-label="冰箱食材"
            aria-haspopup="dialog"
            class="flex items-center gap-2 px-2.5 py-2.5 max-[380px]:flex-col max-[380px]:justify-center max-[380px]:text-center max-[380px]:gap-1 max-[380px]:px-1.5 max-[380px]:py-2 rounded-2xl bg-white shadow-card text-left active:scale-[0.97] transition"
            @click="switchKitchen('fridge')"
          >
            <span class="w-8 h-8 rounded-xl bg-fresh-50 text-fresh-600 flex items-center justify-center shrink-0">
              <Refrigerator class="w-4 h-4" aria-hidden="true" />
            </span>
            <span class="min-w-0">
              <span class="block text-[13px] max-[380px]:text-xs font-bold text-ink-900 leading-tight truncate">翻冰箱</span>
              <span class="block text-[10px] text-ink-500 leading-tight mt-0.5 truncate max-[380px]:hidden">现有食材做</span>
            </span>
          </button>
          <button
            type="button"
            aria-label="吃饭日历"
            aria-haspopup="dialog"
            class="flex items-center gap-2 px-2.5 py-2.5 max-[380px]:flex-col max-[380px]:justify-center max-[380px]:text-center max-[380px]:gap-1 max-[380px]:px-1.5 max-[380px]:py-2 rounded-2xl bg-white shadow-card text-left active:scale-[0.97] transition"
            @click="switchKitchen('calendar')"
          >
            <span class="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <CalendarDays class="w-4 h-4" aria-hidden="true" />
            </span>
            <span class="min-w-0">
              <span class="block text-[13px] max-[380px]:text-xs font-bold text-ink-900 leading-tight truncate">吃饭日历</span>
              <span class="block text-[10px] text-ink-500 leading-tight mt-0.5 truncate max-[380px]:hidden">回味吃过的</span>
            </span>
          </button>
        </section>

        <SearchHistory
          v-if="searchOpen && !keyword.trim() && searchHistory.length"
          :terms="searchHistory"
          @select="selectHistory"
        />

        <!-- 首屏加载骨架屏（与沉浸式卡片 4:3 严格对齐） -->
        <div v-if="loadingInitial" class="grid grid-cols-2 gap-3">
          <div
            v-for="n in 6"
            :key="n"
            class="aspect-[4/3] rounded-[20px] bg-surface-200 animate-pulse overflow-hidden relative"
          >
            <div class="absolute inset-x-3 bottom-3 space-y-1.5">
              <div class="h-4 bg-white/60 rounded-full w-2/3" />
              <div class="h-3 bg-white/40 rounded-full w-1/2" />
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
            class="px-5 py-2.5 rounded-full bg-tomato-500 hover:bg-tomato-600 text-white text-xs font-bold shadow-sm active:scale-95 transition"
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
          <p class="text-sm font-semibold text-ink-900">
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
            class="px-4 py-2.5 rounded-full bg-tomato-50 text-sm font-semibold text-tomato-600"
            @click="selectCuisine('全部')"
          >
            在全部分类中搜索
          </button>
          <p v-else class="text-xs text-ink-500">可以直接自己加上这道菜，以后随时都能点</p>
          <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              class="px-4 py-2.5 rounded-full bg-tomato-500 hover:bg-tomato-600 text-white text-xs font-bold inline-flex items-center gap-1 shadow-sm active:scale-95 transition"
              @click="addDishOpen = true"
            >
              <Plus class="w-3.5 h-3.5" :stroke-width="2.6" />
              <span>{{ keyword.trim() ? `添加「${keyword.trim()}」` : '自己添加一道菜' }}</span>
            </button>
            <button
              type="button"
              class="px-4 py-2.5 rounded-full bg-white shadow-card text-xs font-semibold text-ink-700"
              @click="
                keyword = '';
                selectCuisine('全部');
              "
            >
              看全部菜品
            </button>
          </div>
        </div>

        <!-- 横滑精选今日推荐 + 双列沉浸式菜品画廊 -->
        <template v-else>
          <!-- 今日推荐：独立纯白精选合集大卡 + 2×2 左图右文横条（与下方沉浸式全图画廊形成鲜明层次区分） -->
          <section
            v-if="activeCuisine === '全部' && !searchOpen && recommendations.length"
            aria-labelledby="daily-title"
            class="mb-5 rounded-[24px] bg-white shadow-card p-3.5 ring-1 ring-black/[0.04]"
          >
            <div class="flex items-center justify-between mb-3">
              <div class="flex items-center gap-2">
                <span class="w-6 h-6 rounded-lg bg-tomato-50 text-tomato-500 flex items-center justify-center shrink-0">
                  <Sparkles aria-hidden="true" class="w-3.5 h-3.5" />
                </span>
                <h2 id="daily-title" class="text-[15px] font-extrabold tracking-tight text-ink-900">
                  今日推荐
                </h2>
                <span class="text-[11px] font-medium text-ink-500 max-[359px]:hidden">每日精选 4 道</span>
              </div>
              <button
                type="button"
                :disabled="changingBatch || refreshing"
                class="flex items-center gap-1 h-7 px-2.5 rounded-full bg-surface-100 hover:bg-surface-200 text-xs font-semibold text-tomato-600 active:scale-95 transition disabled:opacity-60"
                @click="changeRecommendations"
              >
                <RefreshCw aria-hidden="true" class="w-3 h-3" :class="{ 'animate-spin': changingBatch }" />
                {{ changingBatch ? '换菜中' : '换一批' }}
              </button>
            </div>
            <div
              class="grid grid-cols-2 gap-2"
              aria-live="polite"
              :aria-busy="changingBatch"
            >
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

          <div
            v-if="activeCuisine === '全部' && !searchOpen && recommendations.length"
            class="flex items-center justify-between mb-2.5"
          >
            <h2 class="text-[16px] font-extrabold tracking-tight text-ink-900">全部美味</h2>
            <span v-if="total" class="text-xs font-medium text-ink-500">共 {{ total }} 道</span>
          </div>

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
          <div ref="loadMoreSentinel" class="pt-6 pb-3 flex flex-col items-center justify-center gap-2">
            <div
              v-if="loadingMore"
              class="inline-flex items-center gap-1.5 text-xs text-ink-500"
            >
              <Loader2 class="w-4 h-4 animate-spin text-tomato-500" />
              <span>正在加载更多菜品...</span>
            </div>

            <button
              v-else-if="listError"
              type="button"
              class="px-4 py-2 rounded-full bg-white shadow-card text-xs font-semibold text-tomato-600"
              @click="loadNextPage"
            >
              加载失败，点此重试
            </button>

            <button
              v-else-if="hasMore"
              type="button"
              class="px-5 py-2 rounded-full bg-white shadow-card text-xs font-semibold text-ink-700 hover:text-ink-900 transition"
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
              class="mt-1 px-4 py-1.5 rounded-full bg-tomato-50 text-tomato-600 text-xs font-semibold inline-flex items-center gap-1"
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
        :class="showBar ? 'bottom-[calc(5.75rem+env(safe-area-inset-bottom))]' : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'"
      >
        <button
          type="button"
          aria-label="返回顶部"
          title="返回顶部"
          class="pointer-events-auto w-11 h-11 rounded-full bg-white/90 backdrop-blur-md text-ink-900 shadow-card-lg ring-1 ring-black/[0.06] flex items-center justify-center active:scale-95 transition focus-visible:outline-tomato-600"
          @click="backToTop"
        >
          <ArrowUpToLine class="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <!-- 底部毛玻璃灵动悬浮岛 -->
      <Transition
        enter-active-class="transition duration-250 ease-out"
        enter-from-class="opacity-0 translate-y-4 scale-95"
        enter-to-class="opacity-100 translate-y-0 scale-100"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100 translate-y-0 scale-100"
        leave-to-class="opacity-0 translate-y-4 scale-95"
      >
        <div
          v-if="showBar"
          class="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md px-4 safe-bottom z-40 pointer-events-none"
        >
          <div class="h-[62px] p-2 pl-3.5 rounded-full bg-ink-900/90 backdrop-blur-xl text-white ring-1 ring-white/15 shadow-island flex items-center gap-2 pointer-events-auto">
            <button type="button" class="flex-1 min-w-0 flex items-center gap-2.5 h-12 text-sm font-bold" @click="openDrawer()">
              <span v-if="selectedItems.length" class="flex -space-x-2.5 max-[359px]:hidden shrink-0">
                <template v-for="item in selectedItems.slice(0, 3)" :key="item.dishId">
                  <img v-if="item.image" :src="item.image" alt="" class="w-8 h-8 rounded-full object-cover ring-2 ring-ink-900" />
                  <UtensilsCrossed v-else class="w-8 h-8 p-1.5 rounded-full bg-white/15 ring-2 ring-ink-900" />
                </template>
              </span>
              <span class="truncate flex items-center gap-1">
                <span>已选</span>
                <span :key="selectedItems.length" class="inline-block tabular-nums animate-badge-pop text-tomato-100">{{ selectedItems.length }}</span>
                <span>道</span>
              </span>
            </button>
            <button
              type="button"
              class="flex items-center justify-center gap-1.5 h-11 px-3 rounded-full text-white/90 hover:bg-white/10 text-sm font-semibold active:scale-95 transition shrink-0"
              @click="openDrawer(true)"
            >
              <ShoppingBasket class="w-[18px] h-[18px]" />买菜
            </button>
            <button
              type="button"
              class="px-4 h-11 rounded-full bg-tomato-500 hover:bg-tomato-600 text-white text-sm font-bold shadow-sm active:scale-95 transition shrink-0"
              @click="openDrawer()"
            >
              看菜单
            </button>
          </div>
        </div>
      </Transition>
    </div>
  </div>

  <KitchenDrawer
    v-if="spaceReady && kitchenTab && !activeGuideDish"
    :space-id="spaceId"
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
    v-if="spaceReady && mealOpen"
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
    :open="spaceReady && drawerOpen"
    :passcode="familyPasscode"
    :initial-shopping="initialShopping"
    :shopping-updating="shoppingUpdating"
    @update-shopping="handleUpdateShopping"
    @copy-passcode="copyFamilyPasscode"
    @leave-space="leaveSpace()"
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
        class="fixed left-1/2 -translate-x-1/2 z-[80] w-max max-w-[90vw] px-4 min-h-11 rounded-full bg-ink-900/90 backdrop-blur-xl text-white ring-1 ring-white/10 text-sm font-medium shadow-island flex items-center gap-3 pointer-events-none"
        :class="drawerOpen || activeGuideDish || addDishOpen ? 'top-4' : showBar ? 'bottom-[calc(5.75rem+env(safe-area-inset-bottom))]' : 'bottom-8'"
        :style="showBackToTop && !drawerOpen && !activeGuideDish && !addDishOpen ? { maxWidth: 'min(19rem, 100vw - 8rem)' } : null"
      >
        <span class="py-2 truncate">{{ toastText }}</span>
        <button v-if="undo" type="button" :disabled="!!busyDishId" class="h-11 shrink-0 text-tomato-100 font-bold pointer-events-auto" @click="undoRemoval">撤销</button>
      </div>
    </Transition>
  </Teleport>
</template>
