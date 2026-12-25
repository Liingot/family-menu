import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryKV } from '../server/kv.js';
import { createScopedKV, createSpace } from '../server/space.js';
import { handleApiRequest } from '../server/router.js';
import { clearSelection, toggleSelectionItem } from '../server/selection.js';

async function shoppingApi() {
  const rootKV = createMemoryKV();
  const { spaceId } = await createSpace(rootKV, 'shopping-test-home');
  const kv = createScopedKV(rootKV, spaceId);
  const call = (path, options = {}) => handleApiRequest({
    request: new Request('https://example.com/api/' + path, {
      ...options,
      headers: {
        ...(options.headers || {}),
        'X-Family-Space': spaceId,
      },
    }),
    env: { FAMILY_MENU_KV: rootKV },
  });
  return {
    kv,
    patch: (body) => call('shopping', { method: 'PATCH', body: JSON.stringify(body) }),
    list: async () => (await (await call('selection?shopping=1')).json()).shopping,
  };
}

test('用餐人数只换算明确用量，调整人数后原用量的勾选失效，额外物品不受影响', async () => {
  const { kv, list, patch } = await shoppingApi();
  await patch({ action: 'add', name: ' 牛奶  2 盒 ' });
  const [milk] = (await list()).items;
  assert.equal(milk.name, '牛奶 2 盒');
  await patch({ id: milk.id, checked: true });

  await toggleSelectionItem(kv, { dishId: 'extra-fanqie-chaodan', name: '番茄炒蛋' });
  const eggs = (await list()).items.find((item) => item.name === '鸡蛋');
  assert.equal(eggs.amount, '3个');
  await patch({ id: eggs.id, checked: true });
  assert.equal((await patch({ action: 'people', people: 3 })).status, 200);
  const shared = await list();
  assert.equal(shared.people, 3);
  const scaled = shared.items.find((item) => item.name === '鸡蛋');
  assert.equal(scaled.amount, '4.5个');
  assert.equal(scaled.checked, false);
  assert.equal((await patch({ id: eggs.id, checked: false })).status, 409);
  assert.ok(shared.items.some((i) => i.amount === '2个（约 350g）'));
  assert.ok(shared.items.some((i) => i.id === milk.id && i.checked && i.name === milk.name));

  await clearSelection(kv);
  assert.deepEqual(await list(), { items: [], missing: [] });
});

test('空菜单也能增删额外物品，重复添加、无效人数和过期操作被拒绝', async () => {
  const { patch, list } = await shoppingApi();
  for (const people of [0, 13, 2.5, '3', null]) {
    assert.equal((await patch({ action: 'people', people })).status, 400);
  }
  for (const name of ['   ', '奶'.repeat(41), null]) {
    assert.equal((await patch({ action: 'add', name })).status, 400);
  }
  const add = { action: 'add', name: '苹果' };
  assert.equal((await patch(add)).status, 200);
  assert.equal((await patch(add)).status, 409);
  const [apple] = (await list()).items;
  assert.equal(apple.extra, true);
  await patch({ id: apple.id, checked: true });
  const remove = { action: 'remove', id: apple.id };
  assert.equal((await patch(remove)).status, 200);
  assert.equal((await list()).items.length, 0);
  assert.equal((await patch(remove)).status, 409);
  await patch(add);
  assert.equal((await patch({ id: apple.id, checked: true })).status, 409);
  assert.equal((await list()).items[0].checked, false);
});
