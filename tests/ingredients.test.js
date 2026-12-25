import test from 'node:test';
import assert from 'node:assert/strict';
import { buildShoppingItems } from '../server/ingredients.js';
import { getMenuIngredients } from '../server/open-recipes.js';

test('番茄炒蛋和紫菜蛋花汤合计 5 个鸡蛋，保留不同单位与原文说明', async () => {
  const dishes = await getMenuIngredients(null, [
    { dishId: 'extra-fanqie-chaodan', name: '番茄炒蛋' },
    { dishId: 'htc-' + encodeURIComponent('紫菜蛋花汤'), name: '紫菜蛋花汤' },
  ]);
  const items = buildShoppingItems(dishes);
  assert.deepEqual(items[0], {
    name: '鸡蛋', amount: '5个', category: '肉蛋水产',
    sources: dishes.map((d) => d.name), sourceIds: dishes.map((d) => d.dishId),
  });
  assert.deepEqual(items.filter((i) => i.name === '盐').map((i) => i.amount), ['1小勺', '2克']);
  assert.ok(items.some((i) => i.name === '熟透大番茄' && i.amount === '2个（约 350g）'));
  assert.ok(!items.some((i) => i.name === '清水'));
});

test('前置和后置用量、别名、同名菜与计量换算，重复点同一道只算一次', () => {
  const dish = {
    dishId: 'a', name: '家常菜',
    ingredients: ['豆腐 = 0.5 kg', '奶 100 mL', '两枚鸡蛋', '西红柿半个', '盐 0.1g'],
  };
  const items = buildShoppingItems([dish, dish, {
    dishId: 'b', name: '家常菜',
    ingredients: ['200克豆腐', '奶 1.5升', '鸡蛋一个', '番茄 1个', '食盐 0.2 克'],
  }]);
  assert.deepEqual(items.map((i) => [i.category, i.name, i.amount]), [
    ['肉蛋水产', '鸡蛋', '3个'],
    ['蔬菜水果', '番茄', '1.5个'],
    ['主食豆制品', '豆腐', '700克'],
    ['调味及其他', '奶', '1600毫升'],
    ['调味及其他', '盐', '0.3克'],
  ]);
  for (const row of items) {
    assert.deepEqual(row.sourceIds, ['a', 'b']);
    assert.deepEqual(row.sources, ['家常菜']);
  }
});

test('保留可选、范围、复合配料与每人份说明，不擅自推算', () => {
  const uncertain = [
    '大蒜四五瓣', '排骨或五花肉 200克', '葱、姜、蒜共 15 克', '青椒 2颗/人',
  ];
  const items = buildShoppingItems([
    { dishId: '1', name: '甲', ingredients: [...uncertain, '盐适量', '鸡蛋 2个', '鸡蛋 1-2个', ''] },
    { dishId: '2', name: '乙', ingredients: ['盐 1克', '鸡蛋 100克', '鸡蛋 1-2个', '牛肉 50克（可选）', '生抽 30ml（其中 15ml 调馅、15ml 调味汤汁）'] },
  ]);
  for (const raw of uncertain) assert.ok(items.some((i) => i.name === raw), raw);
  assert.deepEqual(items.filter((i) => i.name === '鸡蛋').map((i) => i.amount), ['2个', '1-2个 × 2份', '100克']);
  assert.equal(items.find((i) => i.name === '牛肉').amount, '50克（可选）');
  assert.equal(items.find((i) => i.name === '生抽').amount, '30ml（其中 15ml 调馅、15ml 调味汤汁）');
  assert.deepEqual(items.filter((i) => i.name === '盐').map((i) => i.amount), ['适量', '1克']);
});

test('忽略普通烹调用水，保留明确要求采购的水和饮料', () => {
  const rows = buildShoppingItems([{
    dishId: '1', name: '甲', ingredients: ['清水 1升', '开水 100克', '温水 2杯', '饮用水 500ml', '矿泉水 1瓶', '椰子水 2杯'],
  }]);
  assert.deepEqual(rows.map((i) => i.name), ['饮用水', '矿泉水', '椰子水']);
});
