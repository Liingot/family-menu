import { resolveKV } from './kv.js';
import { getCalendar, dishesForRepeat } from './calendar.js';
import { checkIngredient, getShoppingList, updateShopping } from './shopping.js';
import {
  createCustomDish,
  deleteCustomDish,
  getCustomDishImage,
} from './custom-dishes.js';
import {
  getOpenRecipeDetail,
  listOpenRecipes,
  matchFridge,
  proxyRecipeImage,
  resolveMeal,
  suggestMeal,
} from './open-recipes.js';
import {
  addMeal,
  clearSelection,
  getSelection,
  toggleSelectionItem,
  undoRemoval,
  updateOrdererName,
  updateSelectionItem,
} from './selection.js';

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

async function readJsonBody(request) {
  try {
    const text = await request.text();
    if (!text) return {};
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function handleApiRequest(context) {
  try {
    return await routeApiRequest(context);
  } catch (err) {
    return jsonResponse(
      { error: err?.message || '服务内部错误', code: 'INTERNAL_ERROR' },
      err?.status || 500
    );
  }
}

async function routeApiRequest(context) {
  const request = context.request;
  const kv = resolveKV(context);

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  // 在线开源菜品实拍图同源 CDN 加速代理（无需 KV 也可直接服务）
  if (pathname === '/api/recipe-img' && method === 'GET') {
    const imgPath = url.searchParams.get('path') || '';
    return proxyRecipeImage(imgPath);
  }

  // 在线开源菜谱分页与菜系筛选 API
  if (pathname === '/api/recipes' && method === 'GET') {
    const cuisine = url.searchParams.get('cuisine') || '全部';
    const q = url.searchParams.get('q') || '';
    const page = url.searchParams.get('page') || 1;
    const pageSize = url.searchParams.get('pageSize') || 12;
    const refresh = url.searchParams.get('refresh') === '1';
    const batch = url.searchParams.get('batch');
    const seed = url.searchParams.get('seed');
    const result = await listOpenRecipes({ kv, cuisine, q, page, pageSize, refresh, batch, seed });
    return jsonResponse(result, 200);
  }

  // 在线开源菜谱详情（实时拉取 Markdown 解析食材与分步图解）
  if (pathname === '/api/recipes/detail' && method === 'GET') {
    const id = url.searchParams.get('id') || '';
    if (!id) return jsonResponse({ error: '缺少菜品 ID' }, 400);
    const dish = await getOpenRecipeDetail({ kv, id });
    return jsonResponse({ dish }, 200, {
      'Cache-Control': 'public, max-age=1800',
    });
  }

  if (!kv) {
    return jsonResponse(
      { error: '未检测到存储配置，请检查 Upstash 或 EdgeOne KV 环境变量' },
      503
    );
  }

  // 自建菜品图片读取
  const customImgMatch = pathname.match(/^\/api\/custom-img\/([^/]+)$/);
  if (customImgMatch && method === 'GET') {
    return getCustomDishImage(kv, decodeURIComponent(customImgMatch[1]));
  }

  // 搜索不到时手动添加菜品
  if (pathname === '/api/custom-dishes' && method === 'POST') {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: '请求格式不正确' }, 400);
    const dish = await createCustomDish(kv, body);
    let selection = null;
    if (body.selectNow) {
      const toggled = await toggleSelectionItem(kv, {
        dishId: dish.id,
        name: dish.name,
        cuisine: dish.cuisine,
        image: dish.image,
        orderedBy: body.orderedBy,
        orderedById: body.orderedById,
      });
      selection = toggled.selection;
    }
    return jsonResponse({ dish, selection }, 201);
  }

  const customDishMatch = pathname.match(/^\/api\/custom-dishes\/([^/]+)$/);
  if (customDishMatch && method === 'DELETE') {
    const id = decodeURIComponent(customDishMatch[1]);
    const result = await deleteCustomDish(kv, id);
    return jsonResponse(result);
  }

  if (pathname === '/api/selection') {
    if (method === 'GET') {
      const selection = await getSelection(kv);
      const shopping = url.searchParams.get('shopping') === '1'
        ? await getShoppingList(kv, selection) : undefined;
      return jsonResponse({ selection, shopping });
    }
    if (method === 'DELETE') {
      const result = await clearSelection(kv);
      return jsonResponse(result);
    }
    return jsonResponse({ error: '不支持的请求方式' }, 405);
  }

  if (pathname === '/api/shopping' && method === 'PATCH') {
    const body = await readJsonBody(request);
    const update = body?.action ? updateShopping : checkIngredient;
    return jsonResponse(await update(kv, await getSelection(kv), body));
  }

  if (pathname === '/api/recipes/meal' && method === 'GET') {
    return jsonResponse({ groups: suggestMeal(await getSelection(kv)) });
  }

  if (pathname === '/api/recipes/fridge' && method === 'POST') {
    const body = await readJsonBody(request);
    const ingredients = body?.ingredients;
    if (!Array.isArray(ingredients) || ingredients.length > 40 ||
        ingredients.some((name) => typeof name !== 'string' || !name.trim() || name.length > 20)) {
      return jsonResponse({ error: '最多选择 40 种食材，每种 1 至 20 个字' }, 400);
    }
    return jsonResponse(await matchFridge(kv, ingredients.map((name) => name.trim())));
  }

  if (pathname === '/api/calendar' && method === 'GET') {
    return jsonResponse(await getCalendar(kv, url.searchParams.get('month')));
  }

  if (pathname === '/api/selection/repeat' && method === 'POST') {
    const body = await readJsonBody(request);
    const dishes = await dishesForRepeat(kv, body?.date);
    return jsonResponse(await addMeal(kv, dishes, body));
  }

  if (pathname === '/api/selection/meal' && method === 'POST') {
    const body = await readJsonBody(request);
    const dishes = resolveMeal(body?.ids);
    if (!dishes) return jsonResponse({ error: '请重新搭配荤菜、素菜和凉菜各一道' }, 400);
    return jsonResponse(await addMeal(kv, dishes, body));
  }

  if (pathname === '/api/selection/undo' && method === 'POST') {
    return jsonResponse(await undoRemoval(kv, await readJsonBody(request)));
  }

  if (pathname === '/api/selection/toggle' && method === 'POST') {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: '请求格式不正确' }, 400);
    const result = await toggleSelectionItem(kv, body);
    return jsonResponse(result);
  }

  if (pathname === '/api/selection/orderer' && method === 'PATCH') {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: '请求格式不正确' }, 400);
    const result = await updateOrdererName(kv, body);
    return jsonResponse(result);
  }

  const itemMatch = pathname.match(/^\/api\/selection\/([^/]+)$/);
  if (itemMatch) {
    const dishId = decodeURIComponent(itemMatch[1]);
    if (method === 'PATCH') {
      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: '请求格式不正确' }, 400);
      const result = await updateSelectionItem(kv, dishId, body);
      return jsonResponse(result);
    }
    return jsonResponse({ error: '不支持的请求方式' }, 405);
  }

  return jsonResponse({ error: '接口不存在' }, 404);
}
