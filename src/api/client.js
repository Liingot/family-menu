let activeSpaceId = '';
let unauthorizedHandler = null;

export function setSpaceId(id) {
  activeSpaceId = typeof id === 'string' ? id.trim() : '';
}

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === 'function' ? fn : null;
}

async function request(path, options = {}) {
  const { method = 'GET', body, noCache = false, skipSpace = false } = options;
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (noCache) {
    headers['Cache-Control'] = 'no-cache';
  }
  if (!skipSpace && activeSpaceId) {
    headers['X-Family-Space'] = activeSpaceId;
  }

  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      cache: noCache ? 'no-store' : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('网络不太通畅，请稍后再试');
  }

  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    if (res.status === 401 && data?.code === 'SPACE_REQUIRED' && !skipSpace) {
      unauthorizedHandler?.();
    }
    const err = new Error(data?.error || `操作失败（${res.status}）`);
    err.status = res.status;
    err.code = data?.code || '';
    throw err;
  }
  return data;
}

export const api = {
  createSpace(passcode) {
    return request('/api/space/create', {
      method: 'POST',
      body: { passcode },
      skipSpace: true,
    });
  },
  joinSpace(passcode) {
    return request('/api/space/join', {
      method: 'POST',
      body: { passcode },
      skipSpace: true,
    });
  },
  verifySpace() {
    return request('/api/space/verify', { noCache: true });
  },
  getRecipes({ cuisine = '全部', q = '', page = 1, pageSize = 12, refresh = false, batch = 0, seed = 0 } = {}) {
    const params = new URLSearchParams({
      cuisine,
      q,
      page: String(page),
      pageSize: String(pageSize),
    });
    if (refresh) params.set('refresh', '1');
    if (seed) params.set('seed', String(seed));
    if (batch > 0) params.set('batch', String(batch));
    return request(`/api/recipes?${params.toString()}`);
  },
  getRecipeDetail(id) {
    const params = new URLSearchParams({ id });
    return request(`/api/recipes/detail?${params.toString()}`);
  },
  createCustomDish(payload) {
    return request('/api/custom-dishes', { method: 'POST', body: payload });
  },
  deleteCustomDish(id) {
    return request(`/api/custom-dishes/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  getSelection(shopping = false) {
    return request(`/api/selection?_t=${Date.now()}${shopping ? '&shopping=1' : ''}`, { noCache: true });
  },
  checkIngredient({ id, checked }) {
    return request('/api/shopping', { method: 'PATCH', body: { id, checked } });
  },
  updateShopping(body) {
    return request('/api/shopping', { method: 'PATCH', body });
  },
  getMeal() {
    return request('/api/recipes/meal', { noCache: true });
  },
  matchFridge(ingredients) {
    return request('/api/recipes/fridge', { method: 'POST', body: { ingredients } });
  },
  getCalendar(month) {
    return request('/api/calendar?' + new URLSearchParams({ month }), { noCache: true });
  },
  repeatMeal(body) {
    return request('/api/selection/repeat', { method: 'POST', body });
  },
  addMeal(body) {
    return request('/api/selection/meal', { method: 'POST', body });
  },
  undoRemoval(body) {
    return request('/api/selection/undo', { method: 'POST', body });
  },
  toggleSelection(dish, orderer = {}, { forceRemove = false, allowUndo = true, addOnly = false } = {}) {
    return request('/api/selection/toggle', {
      method: 'POST',
      body: {
        dishId: dish.id,
        name: dish.name,
        cuisine: dish.cuisine,
        image: dish.image,
        orderedBy: orderer.orderedBy || '',
        orderedById: orderer.orderedById || '',
        forceRemove,
        addOnly,
        allowUndo,
      },
    });
  },
  updateOrdererName({ orderedById, orderedBy }) {
    return request('/api/selection/orderer', {
      method: 'PATCH',
      body: { orderedById, orderedBy },
    });
  },
  updateSelectionItem(dishId, payload) {
    return request(`/api/selection/${encodeURIComponent(dishId)}`, {
      method: 'PATCH',
      body: payload,
    });
  },
  clearSelection() {
    return request('/api/selection', { method: 'DELETE' });
  },
};
