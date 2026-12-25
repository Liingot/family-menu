import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { createMemoryKV } from '../server/kv.js';
import { createCustomDish } from '../server/custom-dishes.js';
import { toggleSelectionItem } from '../server/selection.js';
import { getOpenRecipeDetail, listOpenRecipes } from '../server/open-recipes.js';

const offline = async () => { throw new Error('offline'); };
const list = (options = {}) => listOpenRecipes({ fetchImpl: offline, ...options });

test('外部菜谱站不可用时依然能逐页浏览全部菜品、图片与完整做法', async () => {
  const ids = new Set();
  const names = new Set();
  let page = 1;
  let result;
  do {
    result = await list({ page: page++, pageSize: 30 });
    for (const item of result.items) {
      ids.add(item.id);
      names.add(item.name);
      assert.ok(statSync('public' + item.image).size > 1000, item.name);
      assert.equal(item.steps, undefined);
      const dish = await getOpenRecipeDetail({ id: item.id, fetchImpl: offline });
      assert.equal(dish.name, item.name);
      assert.ok(dish.ingredients.some((s) => /\d/.test(s)), item.name);
      assert.ok(dish.steps.length >= 2 && dish.steps.every((s) => s.text && s.stage), item.name);
    }
  } while (result.hasMore);
  assert.ok(result.total >= 400);
  assert.equal(names.size, result.total);
  assert.equal(ids.size, result.total);
  assert.equal(result.cuisines.slice(1).reduce((sum, c) => sum + c.count, 0), result.total);
});

test('按食材、别名、分类交叉查找，并保留自建菜的食材和新分类', async () => {
  for (const [q, name, cuisine] of [
    ['马铃薯 茄子', '地三鲜', '东北菜'],
    ['牛肉 番茄', '番茄牛腩', '家常荤菜'],
    ['西红柿炒鸡蛋', '番茄炒蛋', '素菜'],
    ['鸡翅', '可乐鸡翅', '家常荤菜'],
    ['黄瓜', '凉拌黄瓜', '凉菜'],
    ['虾仁', '虾仁炒西兰花', '海鲜'],
    ['紫薯', '紫薯燕麦粥', '早餐'],
    ['肉末四季豆', '榄菜肉末四季豆', '家常荤菜'],
  ]) {
    const result = await list({ q, cuisine });
    assert.ok(result.items.some((item) => item.name === name), name);
    assert.deepEqual(result.recommendations, []);
  }
  const kv = createMemoryKV();
  const dish = await createCustomDish(kv, { name: '家里小拌菜', cuisine: '凉菜', ingredients: ['折耳根 50克'] });
  assert.equal((await list({ kv, q: '折耳根', cuisine: '凉菜' })).items[0].id, dish.id);
});

test('同一天推荐稳定，北京时间零点换新，换一批不重复，翻页不混入推荐', async (t) => {
  const clock = t.mock.method(Date, 'now', () => Date.parse('2026-12-24T15:59:59Z'));
  const first = await list();
  const second = await list({ batch: 1 });
  assert.deepEqual(first.recommendations, (await list()).recommendations);
  assert.equal(new Set([...first.recommendations, ...second.recommendations].map((i) => i.id)).size, 8);
  assert.deepEqual(first.items, second.items);
  assert.deepEqual((await list({ page: 2 })).recommendations, []);
  clock.mock.mockImplementation(() => Date.parse('2026-12-24T16:00:00Z'));
  assert.notDeepEqual(first.recommendations, (await list()).recommendations);
});

test('首页把汤类排到最后，换推荐用凉菜，仍可主动搜索和按汤羹分类浏览', async () => {
  const kv = createMemoryKV();
  const soup = await createCustomDish(kv, { name: '自家青菜汤' });
  const side = await createCustomDish(kv, { name: '自家炒青菜' });
  const soups = await list({ kv, cuisine: '汤羹' });
  assert.ok(soups.total > 0 && soups.items.every((dish) => dish.cuisine === '汤羹'));
  assert.equal((await list({ kv, q: '玉米排骨汤' })).items[0].name, '玉米排骨汤');
  assert.equal((await list({ kv, q: soup.name })).items[0].id, soup.id);

  for (const seed of [0, 11, 98766]) {
    const first = await list({ kv, seed });
    const visible = new Set(first.items.map((dish) => dish.id));
    for (const batch of [0, 1, 7]) {
      const { recommendations } = await list({ kv, seed, batch });
      assert.equal(recommendations.length, 4);
      assert.ok(recommendations.some((dish) => dish.cuisine === '凉菜'));
      assert.ok(recommendations.every((dish) => dish.cuisine !== '汤羹' && !visible.has(dish.id)));
    }
    const all = [];
    for (let page = 1; page <= Math.ceil(first.total / 30); page++) {
      all.push(...(await list({ kv, seed, page, pageSize: 30 })).items);
    }
    // 自建的非汤菜原本排在全部内置菜之后，所有汤菜应移到它后面。
    const boundary = all.findIndex((dish) => dish.id === side.id);
    assert.ok(boundary >= 0);
    const tail = all.slice(boundary + 1);
    assert.equal(tail.filter((dish) => dish.cuisine === '汤羹').length, soups.total);
    for (const name of [soup.name, '汤面', '上汤娃娃菜']) assert.ok(tail.some((dish) => dish.name === name));
    const earlier = all.slice(0, boundary).map((dish) => dish.name);
    for (const name of ['鸡蛋羹', '醪糟小汤圆']) assert.ok(earlier.includes(name));
  }
});

test('长菜名点菜和取消使用同一完整 ID，长做法包含出锅步骤', async () => {
  const kv = createMemoryKV();
  const [dish] = (await list({ q: '空气炸锅脆皮现腌炸鸡' })).items;
  const item = { ...dish, dishId: dish.id };
  const { selection } = await toggleSelectionItem(kv, item);
  const detail = await getOpenRecipeDetail({ id: selection.items[0].dishId, fetchImpl: offline });
  assert.equal(detail.name, dish.name);
  assert.equal((await toggleSelectionItem(kv, item)).action, 'removed');
  const [vegetables] = (await list({ q: '地三鲜' })).items;
  const { steps } = await getOpenRecipeDetail({ id: vegetables.id, fetchImpl: offline });
  assert.match(steps.at(-1).text, /盛盘/);
});

test('首页换序后推荐跟随更新，连续翻页不重不漏，不影响搜索与分类', async () => {
  const first = await list({ seed: '98765' });
  const next = await list({ seed: '98766', refresh: true });
  assert.notDeepEqual(next.items, first.items);
  assert.notDeepEqual(next.recommendations, first.recommendations);
  const visible = new Set(next.items.map((d) => d.id));
  assert.ok(next.recommendations.every((d) => !visible.has(d.id)));
  const changed = await list({ seed: '98766', batch: 1 });
  assert.deepEqual(changed.items, next.items);
  assert.notDeepEqual(changed.recommendations, next.recommendations);
  for (let page = 2; visible.size < next.total && page <= Math.ceil(next.total / 12); page++) {
    const { items } = await list({ seed: '98766', page });
    for (const dish of items) {
      assert.ok(!visible.has(dish.id), dish.name);
      visible.add(dish.id);
    }
  }
  assert.equal(visible.size, next.total);
  for (const filter of [{ cuisine: '川菜' }, { q: '土豆' }]) {
    assert.deepEqual(await list({ ...filter, seed: '98766' }), await list(filter));
  }
});
