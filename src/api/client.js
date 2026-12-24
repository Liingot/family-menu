async function request(path, options = {}) {
  const { method = 'GET', body } = options;
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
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
    throw new Error(data?.error || `操作失败（${res.status}）`);
  }
  return data;
}

export const api = {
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
  getSelection() {
    return request('/api/selection');
  },
  toggleSelection(dish) {
    return request('/api/selection/toggle', {
      method: 'POST',
      body: {
        dishId: dish.id,
        name: dish.name,
        cuisine: dish.cuisine,
        image: dish.image,
      },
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
