import { getMenuIngredients } from './open-recipes.js';
import { buildShoppingItems } from './ingredients.js';
import { saveSelection } from './selection.js';

export async function updateShopping(kv, selection, body) {
  const extras = selection.shoppingExtras ?? [];
  if (body?.action === 'people') {
    if (!Number.isInteger(body.people) || body.people < 1 || body.people > 12) {
      throw Object.assign(new Error('用餐人数请选择 1 至 12 人'), { status: 400 });
    }
    selection.people = body.people;
  } else if (body?.action === 'add') {
    const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
    if (!name || name.length > 40) {
      throw Object.assign(new Error('请填写 1 至 40 个字的物品名称'), { status: 400 });
    }
    if (extras.some((item) => item.name === name)) {
      throw Object.assign(new Error('这件物品已在清单里'), { status: 409 });
    }
    if (extras.length >= 50) {
      throw Object.assign(new Error('最多额外添加 50 件物品'), { status: 400 });
    }
    selection.shoppingExtras = [{ id: 'extra:' + crypto.randomUUID(), name }, ...extras];
  } else if (body?.action === 'remove') {
    if (!extras.some((item) => item.id === body.id)) {
      throw Object.assign(new Error('这件物品已不在清单里'), { status: 409 });
    }
    selection.shoppingExtras = extras.filter((item) => item.id !== body.id);
  } else {
    throw Object.assign(new Error('不支持的清单操作'), { status: 400 });
  }
  return { selection: await saveSelection(kv, selection) };
}

async function shoppingRows(kv, selection) {
  const people = selection.people ?? 2;
  const dishes = await getMenuIngredients(kv, selection.items);
  const missing = dishes.filter((dish) => !dish.ingredients.length).map((dish) => dish.name);
  const added = new Map(selection.items.map((dish) => [dish.dishId, dish.addedAt]));
  const items = buildShoppingItems(dishes, people).map(({ sourceIds, ...row }) => {
    // 只有用量或来源菜变动才需重新确认，投票、备注和做好状态不影响备菜。
    const sources = sourceIds.map((id) => [id, added.get(id)]);
    return { ...row, id: JSON.stringify([row.name, row.amount, sources]) };
  });
  const extras = (selection.shoppingExtras ?? []).map(({ id, name }) => ({
    id, name, amount: '', category: '额外物品', sources: [], extra: true,
  }));
  return { items: [...extras, ...items], missing, ...(people !== 2 && { people }) };
}

export async function getShoppingList(kv, selection) {
  const list = await shoppingRows(kv, selection);
  if (!list.items.length) return list;
  const keys = list.items.map((item) => 'shopping:' + item.id);
  const values = kv.getMany ? await kv.getMany(keys) : await Promise.all(keys.map((key) => kv.get(key)));
  list.items.forEach((item, i) => { item.checked = values[i] === '1'; });
  return list;
}

export async function checkIngredient(kv, selection, body) {
  if (typeof body?.id !== 'string' || typeof body.checked !== 'boolean') {
    throw Object.assign(new Error('请指定食材和备齐状态'), { status: 400 });
  }
  const { items } = await shoppingRows(kv, selection);
  if (!items.some((item) => item.id === body.id)) {
    throw Object.assign(new Error('菜单已变化，请核对最新用量'), { status: 409 });
  }
  // 每项独立保存，避免两台手机同时勾选不同食材时互相覆盖。过期清理旧餐次数据。
  const key = 'shopping:' + body.id;
  if (body.checked) await kv.put(key, '1', { expirationTtl: 30 * 86400 });
  else await kv.delete(key);
  return { id: body.id, checked: body.checked };
}
