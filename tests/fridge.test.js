import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryKV } from '../server/kv.js';
import { createCustomDish, deleteCustomDish } from '../server/custom-dishes.js';
import { matchFridge } from '../server/open-recipes.js';

test('冰箱主料按别名去重，少一项和已备齐分开推荐，主料命中多的优先', async () => {
  const eggs = await matchFridge(null, ['鸡蛋']);
  assert.deepEqual(eggs.almost.find((d) => d.name === '番茄炒蛋').missing, ['番茄']);
  assert.ok(!eggs.ready.some((d) => d.name === '番茄炒蛋'));
  const { ready, almost } = await matchFridge(null, ['鸡蛋', '西红柿', '番茄', '马铃薯', '茄子', '青椒']);
  assert.deepEqual(ready.find((d) => d.name === '番茄炒蛋').matched, ['番茄', '鸡蛋']);
  assert.equal(ready[0].name, '地三鲜');
  assert.deepEqual(almost.find((d) => d.name === '土豆炖排骨').missing, ['排骨']);
  assert.ok(ready.every((d) => d.matched.length && !d.missing.length));
  assert.ok(almost.every((d) => d.matched.length && d.missing.length === 1));
  assert.ok([...ready, ...almost].every((d) => d.cuisine !== '汤羹' && !d.ingredients && !d.steps));
});

test('调料不会单独触发推荐，鸡蛋、土豆不会误判鸡肉、豆腐，自建菜增删立即生效', async () => {
  const kv = createMemoryKV();
  const create = (name, ingredients) => createCustomDish(kv, { name, ingredients });
  await create('鸡肉豆腐', ['鸡肉 300g', '豆腐 200g']);
  await create('自家蛋汤', ['鸡蛋 2个']);
  await create('随手菜', []);
  const dish = await create('家常小炒', ['两枚鸡蛋', '西红柿 1 个', '葱姜蒜适量', '酱油 1 勺']);
  const empty = { ready: [], almost: [] };
  assert.deepEqual(await matchFridge(kv, []), empty);
  assert.deepEqual(await matchFridge(kv, ['油', '盐', '酱油', '葱', '蒜', '姜']), empty);
  const match = () => matchFridge(kv, ['番茄', '鸡蛋', '土豆']);
  const { ready, almost } = await match();
  assert.ok(ready.some((d) => d.id === dish.id));
  assert.ok(![...ready, ...almost].some((d) => ['鸡肉豆腐', '自家蛋汤', '随手菜'].includes(d.name)));
  await deleteCustomDish(kv, dish.id);
  assert.ok(!(await match()).ready.some((d) => d.id === dish.id));
});
