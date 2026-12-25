import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createMemoryKV, createUpstashKV } from '../server/kv.js';
import {
  getOpenRecipeDetail,
  listOpenRecipes,
  proxyRecipeImage,
} from '../server/open-recipes.js';
import { createScopedKV, createSpace } from '../server/space.js';
import { handleApiRequest } from '../server/router.js';

const defaultSpaces = new WeakMap();

async function ensureDefaultSpace(kv) {
  let id = defaultSpaces.get(kv);
  if (!id) {
    const created = await createSpace(kv, 'test-default-home');
    id = created.spaceId;
    defaultSpaces.set(kv, id);
  }
  return id;
}

async function callApi(kv, { path: reqPath, method = 'GET', body, spaceId, skipSpace = false }) {
  const headers = new Headers();
  if (body !== undefined) headers.set('content-type', 'application/json');
  if (!skipSpace) {
    const resolvedSpace = spaceId !== undefined ? spaceId : await ensureDefaultSpace(kv);
    if (resolvedSpace) headers.set('X-Family-Space', resolvedSpace);
  }
  const request = new Request(`https://menu.liingot.dpdns.org${reqPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const response = await handleApiRequest({
    request,
    env: { FAMILY_MENU_KV: kv },
  });
  const data = await response.json();
  return { response, data };
}

test('在线开源菜谱分页、菜系归类与实时 Markdown 图解解析正确', async () => {
  const kv = createMemoryKV();

  const sampleFiles = [
    { name: '/dishes/meat_dish/回锅肉/回锅肉.md' },
    { name: '/dishes/meat_dish/回锅肉/1.jpeg' },
    { name: '/dishes/meat_dish/回锅肉/2.jpeg' },
    { name: '/dishes/meat_dish/水煮牛肉/水煮牛肉.md' },
    { name: '/dishes/meat_dish/水煮牛肉/sznr1.jpg' },
    { name: '/dishes/meat_dish/水煮牛肉/sznr2.jpg' },
    { name: '/dishes/meat_dish/老式锅包肉/老式锅包肉.md' },
    { name: '/dishes/meat_dish/老式锅包肉/老式锅包肉.jpg' },
    { name: '/dishes/vegetable_dish/地三鲜/地三鲜.md' },
    { name: '/dishes/vegetable_dish/地三鲜/地三鲜.jpg' },
    { name: '/dishes/aquatic/清蒸鲈鱼/清蒸鲈鱼.md' },
    { name: '/dishes/aquatic/清蒸鲈鱼/清蒸鲈鱼.jpg' },
    { name: '/dishes/soup/玉米排骨汤/玉米排骨汤.md' },
    { name: '/dishes/soup/玉米排骨汤/玉米排骨汤.jpeg' },
    { name: '/dishes/meat_dish/无图菜/无图菜.md' }, // 无实拍图应被过滤
  ];
  // 补齐 100+ 项满足索引阈值
  for (let i = 1; i <= 105; i += 1) {
    sampleFiles.push({ name: `/dishes/vegetable_dish/家常素菜${i}/家常素菜${i}.md` });
    sampleFiles.push({ name: `/dishes/vegetable_dish/家常素菜${i}/成品.jpg` });
  }

  const sampleMd = `# 回锅肉的做法

经典川菜之首，咸香微辣。

预估烹饪难度：★★★

## 计算
- 五花肉 300g
- 蒜苗 2 根
- 郫县豆瓣酱 1 勺

## 操作
- 五花肉冷水下锅加姜片大火煮 15 分钟捞出切片。
![焯水](./1.jpeg)
- 热锅少油中火煸炒五花肉出油，加豆瓣酱和蒜苗大火翻炒 2 分钟出锅。
![成品](./2.jpeg)
`;

  const mockFetch = async (url) => {
    if (url.includes('api.github.com')) {
      return new Response(
        JSON.stringify({
          tree: sampleFiles.map((f) => ({ type: 'blob', path: f.name.replace(/^\//, '') })),
        }),
        { status: 200 }
      );
    }
    if (url.includes('data.jsdelivr.com')) {
      return new Response(JSON.stringify({ files: sampleFiles }), { status: 200 });
    }
    if (url.includes('%E5%9B%9E%E9%94%85%E8%82%89.md')) {
      return new Response(sampleMd, { status: 200 });
    }
    return new Response('not found', { status: 404 });
  };

  // 第 1 页分页测试
  const page1 = await listOpenRecipes({
    kv,
    cuisine: '全部',
    page: 1,
    pageSize: 12,
    refresh: true,
    fetchImpl: mockFetch,
  });
  assert.equal(page1.items.length, 12);
  assert.equal(page1.hasMore, true);
  assert.ok(page1.total >= 110);
  assert.equal(page1.items.some((d) => d.name === '无图菜'), false);

  // 川菜筛选
  const chuan = await listOpenRecipes({
    kv,
    cuisine: '川菜',
    page: 1,
    pageSize: 12,
    fetchImpl: mockFetch,
  });
  assert.equal(chuan.items[0].name, '回锅肉');
  assert.equal(chuan.items[0].hasStepPhotos, true);

  // 东北菜筛选（含精选补充的东北乱炖）
  const dongbei = await listOpenRecipes({
    kv,
    cuisine: '东北菜',
    page: 1,
    pageSize: 12,
    fetchImpl: mockFetch,
  });
  assert.equal(dongbei.items[0].name, '东北乱炖');
  assert.ok(dongbei.items.some((d) => d.name === '老式锅包肉'));

  // 实时拉取回锅肉详情并解析步骤实拍图代理链接
  const detail = await getOpenRecipeDetail({
    kv,
    id: chuan.items[0].id,
    fetchImpl: mockFetch,
  });
  assert.equal(detail.name, '回锅肉');
  assert.equal(detail.difficulty, 3);
  assert.equal(detail.ingredients.length, 3);
  assert.equal(detail.steps.length, 2);
  assert.match(detail.steps[0].image, /^\/api\/recipe-img\?path=/);
  assert.equal(detail.steps[0].heat, '大火');
  assert.equal(detail.steps[0].duration, '15分钟');
});

test('边缘图片代理防路径穿越校验与补充实拍图文件存在', async () => {
  const bad1 = await proxyRecipeImage('/etc/passwd');
  assert.equal(bad1.status, 400);
  const bad2 = await proxyRecipeImage('/dishes/../../secret.jpg');
  assert.equal(bad2.status, 400);

  const okProxy = await proxyRecipeImage('/dishes/meat_dish/回锅肉/2.jpeg', async () => {
    return new Response(new Uint8Array([255, 216, 255]), {
      status: 200,
      headers: { 'content-type': 'image/jpeg' },
    });
  });
  assert.equal(okProxy.status, 200);
  assert.match(okProxy.headers.get('cache-control'), /max-age=604800/);

  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public/dish-images/dongbei-luandun.jpg')));
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public/dish-images/fanqie-chaodan.jpg')));
});

test('极简今日选菜同步接口与 Upstash 纯 ASCII 编码正常', async () => {
  const kv = createMemoryKV();

  const add1 = await callApi(kv, {
    path: '/api/selection/toggle',
    method: 'POST',
    body: {
      dishId: 'extra-dongbei-luandun',
      name: '东北乱炖',
      cuisine: '东北菜',
      image: '/dish-images/dongbei-luandun.jpg',
    },
  });
  assert.equal(add1.response.status, 200);
  assert.equal(add1.data.action, 'added');

  const patchRes = await callApi(kv, {
    path: '/api/selection/extra-dongbei-luandun',
    method: 'PATCH',
    body: { note: '少放盐', done: true },
  });
  assert.equal(patchRes.data.item.done, true);
  assert.equal(patchRes.data.item.note, '少放盐');

  const clearRes = await callApi(kv, { path: '/api/selection', method: 'DELETE' });
  assert.equal(clearRes.data.selection.items.length, 0);

  const store = new Map();
  const mockFetch = async (_url, init) => {
    assert.ok(/^[\x00-\x7F]*$/.test(init.body));
    const [cmd, key, val, ...options] = JSON.parse(init.body);
    if (cmd === 'SET') {
      if (key.startsWith('fm:shopping:')) assert.deepEqual(options, ['EX', 30 * 86400]);
      store.set(key, val);
      return new Response(JSON.stringify({ result: 'OK' }), { status: 200 });
    }
    if (cmd === 'MGET') {
      const result = [key, val, ...options].map((k) => store.get(k) ?? null);
      return new Response(JSON.stringify({ result }));
    }
    if (cmd === 'MSET') {
      const pairs = [key, val, ...options];
      for (let i = 0; i < pairs.length; i += 2) store.set(pairs[i], pairs[i + 1]);
      return new Response(JSON.stringify({ result: 'OK' }));
    }
    return new Response(JSON.stringify({ result: store.get(key) ?? null }), { status: 200 });
  };
  const upstash = createUpstashKV('https://demo.upstash.io/', 'token', { fetchImpl: mockFetch });
  await upstash.put('selection:current', JSON.stringify({ items: [{ name: '回锅肉' }] }));
  assert.equal(JSON.parse(await upstash.get('selection:current')).items[0].name, '回锅肉');
  await upstash.put('shopping:鸡蛋', '1', { expirationTtl: 30 * 86400 });
  assert.deepEqual(await upstash.getMany(['shopping:糖', 'shopping:鸡蛋', 'shopping:蒜']), [null, '1', null]);
  await upstash.putMany({ 'selection:current': '菜单', 'calendar:2026-12': '记录' });
  assert.deepEqual(await upstash.getMany(['selection:current', 'calendar:2026-12']), ['菜单', '记录']);
});

test('搜不到时手动添加自定义菜品（含自动选中、图片读取与删除清理）', async () => {
  const kv = createMemoryKV();
  const tinyPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

  const created = await callApi(kv, {
    path: '/api/custom-dishes',
    method: 'POST',
    body: {
      name: '东北酸菜白肉',
      cuisine: '东北菜',
      tagline: '酸爽解腻',
      cookTime: '35分钟',
      ingredients: ['五花肉 300g', '东北酸菜 1袋'],
      steps: ['五花肉煮熟切片', '放酸菜慢炖20分钟出锅'],
      imageDataUrl: tinyPng,
      selectNow: true,
    },
  });
  assert.equal(created.response.status, 201);
  const dish = created.data.dish;
  assert.equal(dish.name, '东北酸菜白肉');
  assert.equal(dish.source, 'custom');
  assert.match(dish.image, /^\/api\/custom-img\//);
  assert.equal(created.data.selection.items.length, 1);

  // 读取自建菜图片
  const imgRes = await handleApiRequest({
    request: new Request(`https://menu.liingot.dpdns.org${dish.image}`),
    env: { FAMILY_MENU_KV: kv },
  });
  assert.equal(imgRes.status, 200);
  assert.equal(imgRes.headers.get('content-type'), 'image/png');

  // 删除自建菜并验证图片已同步清理
  const delRes = await callApi(kv, {
    path: `/api/custom-dishes/${dish.id}`,
    method: 'DELETE',
  });
  assert.equal(delRes.response.status, 200);

  const imgAfterDel = await handleApiRequest({
    request: new Request(`https://menu.liingot.dpdns.org${dish.image}`),
    env: { FAMILY_MENU_KV: kv },
  });
  assert.equal(imgAfterDel.status, 404);
});

test('双人共享点菜保留各自点菜人标识，支持实时查看与称呼更新', async () => {
  const kv = createMemoryKV();

  // 用户 A 点菜
  await callApi(kv, {
    path: '/api/selection/toggle',
    method: 'POST',
    body: {
      dishId: 'dish-a',
      name: '回锅肉',
      cuisine: '川菜',
      orderedById: 'u-alice',
      orderedBy: '老婆',
    },
  });

  // 用户 B 点菜（未设称呼）
  await callApi(kv, {
    path: '/api/selection/toggle',
    method: 'POST',
    body: {
      dishId: 'dish-b',
      name: '番茄炒蛋',
      cuisine: '素菜',
      orderedById: 'u-bob',
      orderedBy: '',
    },
  });

  // 任意一方读取今日菜单均可看到双方所点菜品与归属，且禁止缓存
  const fetched = await callApi(kv, { path: '/api/selection' });
  assert.equal(fetched.response.status, 200);
  assert.match(fetched.response.headers.get('cache-control'), /no-store/);
  assert.equal(fetched.response.headers.get('pragma'), 'no-cache');
  assert.equal(fetched.data.selection.items.length, 2);
  assert.equal(fetched.data.selection.items[0].orderedBy, '老婆');
  assert.equal(fetched.data.selection.items[1].orderedById, 'u-bob');

  // 用户 B 设置称呼后，今日菜单中 B 点的菜同步更新称呼，不影响 A 的菜
  const renamed = await callApi(kv, {
    path: '/api/selection/orderer',
    method: 'PATCH',
    body: { orderedById: 'u-bob', orderedBy: '老公' },
  });
  assert.equal(renamed.response.status, 200);
  assert.equal(renamed.data.changed, true);
  assert.equal(renamed.data.selection.items[0].orderedBy, '老婆');
  assert.equal(renamed.data.selection.items[1].orderedBy, '老公');

  // 自定义加菜并加入今天菜单也保留点菜人
  const customRes = await callApi(kv, {
    path: '/api/custom-dishes',
    method: 'POST',
    body: {
      name: '青椒炒肉',
      cuisine: '家常荤菜',
      selectNow: true,
      orderedById: 'u-bob',
      orderedBy: '老公',
    },
  });
  assert.equal(customRes.response.status, 201);
  const customItem = customRes.data.selection.items.find((i) => i.name === '青椒炒肉');
  assert.equal(customItem.orderedBy, '老公');
  assert.equal(customItem.orderedById, 'u-bob');
});

test('双人「我也想吃（+1）」投票、撤回不误删及强制移除逻辑正确', async () => {
  const kv = createMemoryKV();

  // 1. A 先点「回锅肉」
  const step1 = await callApi(kv, {
    path: '/api/selection/toggle',
    method: 'POST',
    body: {
      dishId: 'dish-hgr',
      name: '回锅肉',
      cuisine: '川菜',
      orderedById: 'u-alice',
      orderedBy: '老婆',
    },
  });
  assert.equal(step1.data.action, 'added');
  assert.equal(step1.data.selection.items[0].voters.length, 1);

  // 2. B 点击同一道菜 -> 变成「我也想吃（+1）」，而不是误删 A 的菜
  const step2 = await callApi(kv, {
    path: '/api/selection/toggle',
    method: 'POST',
    body: {
      dishId: 'dish-hgr',
      name: '回锅肉',
      cuisine: '川菜',
      orderedById: 'u-bob',
      orderedBy: '老公',
    },
  });
  assert.equal(step2.data.action, 'me_too');
  assert.equal(step2.data.selection.items.length, 1);
  assert.equal(step2.data.selection.items[0].voters.length, 2);

  // 3. B 改称呼，voters 中同步更新
  const renamed = await callApi(kv, {
    path: '/api/selection/orderer',
    method: 'PATCH',
    body: { orderedById: 'u-bob', orderedBy: '大厨' },
  });
  assert.equal(renamed.data.changed, true);
  assert.equal(renamed.data.selection.items[0].voters[1].name, '大厨');

  // 4. B 再点一次 -> 仅撤回自己的 +1，保留 A 想吃的菜
  const step4 = await callApi(kv, {
    path: '/api/selection/toggle',
    method: 'POST',
    body: {
      dishId: 'dish-hgr',
      name: '回锅肉',
      orderedById: 'u-bob',
      orderedBy: '大厨',
    },
  });
  assert.equal(step4.data.action, 'unvoted');
  assert.equal(step4.data.selection.items.length, 1);
  assert.equal(step4.data.selection.items[0].voters.length, 1);
  assert.equal(step4.data.selection.items[0].voters[0].id, 'u-alice');

  // 5. B 再次 +1 后，通过 forceRemove 彻底从菜单移除
  await callApi(kv, {
    path: '/api/selection/toggle',
    method: 'POST',
    body: {
      dishId: 'dish-hgr',
      name: '回锅肉',
      orderedById: 'u-bob',
      orderedBy: '大厨',
    },
  });
  const step5 = await callApi(kv, {
    path: '/api/selection/toggle',
    method: 'POST',
    body: {
      dishId: 'dish-hgr',
      name: '回锅肉',
      orderedById: 'u-bob',
      forceRemove: true,
    },
  });
  assert.equal(step5.data.action, 'removed');
  assert.equal(step5.data.selection.items.length, 0);
});

test('自定义上传菜品默认归入「私房菜」且不再强行排在全部首页第一位', async () => {
  const kv = createMemoryKV();
  const created = await callApi(kv, {
    path: '/api/custom-dishes',
    method: 'POST',
    body: {
      name: '秘制私房红烧肉',
      selectNow: false,
    },
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.data.dish.cuisine, '私房菜');

  // 全部首页第 1 位不应被自创菜霸占，且顶部 Tab 含「私房菜」计数
  const spaceId = await ensureDefaultSpace(kv);
  const scoped = createScopedKV(kv, spaceId);
  const home = await listOpenRecipes({ kv: scoped, cuisine: '全部', page: 1, pageSize: 12 });
  assert.notEqual(home.items[0].id, created.data.dish.id);
  const customTab = home.cuisines.find((c) => c.name === '私房菜');
  assert.ok(customTab);
  assert.equal(customTab.count, 1);

  // 切换到「私房菜」Tab 可直接查看所有自定义菜品
  const brandList = await listOpenRecipes({ kv: scoped, cuisine: '私房菜', page: 1, pageSize: 12 });
  assert.equal(brandList.items.length, 1);
  assert.equal(brandList.items[0].id, created.data.dish.id);
});

test('两人共享同一份买菜清单，勾选独立同步，用量变动需重新确认', async () => {
  const kv = createMemoryKV();
  const toggle = (dishId, name, orderedById) => callApi(kv, {
    path: '/api/selection/toggle', method: 'POST', body: { dishId, name, orderedById },
  });
  const list = async () => (await callApi(kv, { path: '/api/selection?shopping=1' })).data.shopping;
  const check = (id, checked) => callApi(kv, { path: '/api/shopping', method: 'PATCH', body: { id, checked } });
  const tomato = 'extra-fanqie-chaodan';
  const soup = 'htc-' + encodeURIComponent('紫菜蛋花汤');
  assert.deepEqual(await list(), { items: [], missing: [] });
  await toggle(tomato, '番茄炒蛋', 'a');
  const first = await list();
  const eggs = first.items.find((item) => item.name === '鸡蛋');
  assert.equal(eggs.amount, '3个');
  const sugar = first.items.find((item) => item.name.startsWith('白糖'));
  await Promise.all([check(eggs.id, true), check(sugar.id, true)]);
  await toggle(tomato, '番茄炒蛋', 'b');
  await callApi(kv, { path: '/api/selection/' + tomato, method: 'PATCH', body: { done: true, note: '少糖' } });
  const shared = await list();
  assert.equal(shared.items.filter((item) => item.checked).length, 2);
  assert.equal(shared.items.find((item) => item.name === '鸡蛋').amount, '3个');
  await toggle(soup, '紫菜蛋花汤', 'b');
  const changed = await list();
  const moreEggs = changed.items.find((item) => item.name === '鸡蛋');
  assert.equal(moreEggs.amount, '5个');
  assert.equal(moreEggs.checked, false);
  assert.deepEqual(moreEggs.sources, ['番茄炒蛋', '紫菜蛋花汤']);
  assert.equal(changed.items.find((item) => item.id === sugar.id).checked, true);
  assert.equal((await check(eggs.id, true)).response.status, 409);
  assert.equal((await check(moreEggs.id, 'false')).response.status, 400);
  await check(sugar.id, false);
  assert.ok((await list()).items.every((item) => !item.checked));
  const { data } = await callApi(kv, { path: '/api/selection' });
  assert.equal(data.shopping, undefined);
  assert.equal(data.selection.items[0].note, '少糖');
  assert.equal(data.selection.items[0].voters.length, 2);
  await callApi(kv, { path: '/api/selection', method: 'DELETE' });
  assert.deepEqual(await list(), { items: [], missing: [] });
  await toggle(tomato, '番茄炒蛋', 'a');
  assert.ok((await list()).items.every((item) => !item.checked));
});

test('自建菜参与清单，未填写食材的菜明确提示，移除后更新', async () => {
  const kv = createMemoryKV();
  const add = (name, ingredients) => callApi(kv, {
    path: '/api/custom-dishes', method: 'POST', body: { name, ingredients, selectNow: true },
  });
  await add('小炒土豆', ['土豆 300g', '盐 少许']);
  const other = await add('土豆泥', ['马铃薯 0.5公斤']);
  await add('家里的菜', []);
  const path = '/api/selection?shopping=1';
  const { data, response } = await callApi(kv, { path });
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.deepEqual(data.shopping.missing, ['家里的菜']);
  assert.equal(data.shopping.items.find((item) => item.name === '土豆').amount, '800克');
  await callApi(kv, {
    path: '/api/selection/toggle', method: 'POST', body: { dishId: other.data.dish.id, forceRemove: true },
  });
  const next = await callApi(kv, { path });
  assert.equal(next.data.shopping.items.find((item) => item.name === '土豆').amount, '300克');
});

test('帮我选搭配荤菜、素菜和凉菜，保留原投票与备注，重复提交不会取消菜品', async () => {
  const kv = createMemoryKV();
  const suggest = async () => (await callApi(kv, { path: '/api/recipes/meal' })).data.groups;
  const groups = await suggest();
  assert.equal(groups.length, 3);
  for (const [i, group] of groups.entries()) {
    const cuisines = [['家常荤菜', '海鲜'], ['素菜'], ['凉菜']][i];
    assert.ok(group.length >= 2 && group.every((dish) => cuisines.includes(dish.cuisine)));
    assert.equal(new Set(group.map((dish) => dish.id)).size, group.length);
  }
  const [first] = groups[0];
  await callApi(kv, {
    path: '/api/selection/toggle', method: 'POST',
    body: { dishId: first.id, name: first.name, orderedById: 'a', note: '少辣' },
  });
  const submit = (ids) => callApi(kv, {
    path: '/api/selection/meal', method: 'POST', body: { ids, orderedById: 'b' },
  });
  const ids = groups.map(([dish]) => dish.id);
  assert.equal((await submit([first.id, first.id, ids[2]])).response.status, 400);
  const oldMeal = await submit([ids[0], ids[1], 'htc-' + encodeURIComponent('紫菜蛋花汤')]);
  assert.equal(oldMeal.response.status, 400);
  assert.match(oldMeal.data.error, /凉菜/);
  assert.equal((await submit(ids)).data.added, 2);
  const { data } = await submit(ids);
  assert.equal(data.added, 0);
  assert.deepEqual(data.selection.items.map((dish) => dish.dishId), ids);
  assert.deepEqual(data.selection.items.map((dish) => dish.orderedById), ['a', 'b', 'b']);
  assert.equal(data.selection.items[0].note, '少辣');
  assert.ok((await suggest()).flat().every((dish) => !ids.includes(dish.id)));

  // 清空当餐菜单后，仍优先跳过最近标记做好的菜。
  const coldDish = ids[2];
  await callApi(kv, {
    path: '/api/selection/' + encodeURIComponent(coldDish), method: 'PATCH', body: { done: true },
  });
  await callApi(kv, { path: '/api/selection', method: 'DELETE' });
  const cleared = (await callApi(kv, { path: '/api/selection' })).data.selection;
  assert.deepEqual(cleared.recentDone, [coldDish]);
  assert.ok((await suggest())[2].every((dish) => dish.id !== coldDish));
});

test('移除再撤销保留双人投票、备注、完成状态与备菜进度，过期或重复撤销无效', async (t) => {
  const kv = createMemoryKV();
  const dishId = 'extra-fanqie-chaodan';
  const toggle = (body) => callApi(kv, {
    path: '/api/selection/toggle', method: 'POST',
    body: { dishId, name: '番茄炒蛋', allowUndo: true, ...body },
  });
  const undo = (expires) => callApi(kv, {
    path: '/api/selection/undo', method: 'POST', body: { dishId, expires },
  });
  const list = async () => (await callApi(kv, { path: '/api/selection?shopping=1' })).data;
  await toggle({ orderedById: 'a' });
  await toggle({ orderedById: 'b' });
  await callApi(kv, { path: '/api/selection/' + dishId, method: 'PATCH', body: { done: true, note: '少盐' } });
  const before = await list();
  const id = before.shopping.items[0].id;
  await callApi(kv, { path: '/api/shopping', method: 'PATCH', body: { id, checked: true } });
  const remove = async () => (await toggle({ forceRemove: true })).data.selection.lastRemoved.expires;
  const expires = await remove();
  assert.equal((await list()).selection.items.length, 0);
  assert.equal((await undo(expires)).response.status, 200);
  const restored = await list();
  assert.deepEqual(restored.selection.items, before.selection.items);
  assert.ok(restored.shopping.items.find((row) => row.id === id).checked);
  assert.equal((await undo(expires)).response.status, 409);
  const late = await remove();
  t.mock.method(Date, 'now', () => late + 1);
  assert.equal((await undo(late)).response.status, 409);
  assert.equal((await list()).selection.items.length, 0);
});

test('冰箱按主料推荐，重复加菜不会撤票，拒绝无效输入', async () => {
  const kv = createMemoryKV();
  const search = (ingredients) => callApi(kv, {
    path: '/api/recipes/fridge', method: 'POST', body: { ingredients },
  });
  for (const invalid of [null, [' '], [123], ['菜'.repeat(21)], Array(41).fill('蛋')]) {
    assert.equal((await search(invalid)).response.status, 400);
  }
  const { ready } = (await search(['西红柿', '鸡蛋'])).data;
  const dish = ready.find((d) => d.name === '番茄炒蛋');
  const add = (orderedById) => callApi(kv, {
    path: '/api/selection/toggle', method: 'POST',
    body: { dishId: dish.id, name: dish.name, orderedById, addOnly: true },
  });
  await add('a');
  await add('a');
  const { selection } = (await add('b')).data;
  assert.equal(selection.items.length, 1);
  assert.deepEqual(selection.items[0].voters.map((v) => v.id), ['a']);
});

test('日历按北京时间跨月记录，撤销只改原日期，清空菜单保留历史与备注', async (t) => {
  const kv = createMemoryKV();
  const time = t.mock.method(Date, 'now', () => Date.parse('2026-12-31T15:59:00Z'));
  const api = async (path, method = 'GET', body) => (await callApi(kv, { path, method, body })).data;
  const day = '2026-12-31';
  const history = async () => (await api('/api/calendar?month=2026-12')).days;
  const dishId = 'extra-fanqie-chaodan';
  const update = (body) => api('/api/selection/' + dishId, 'PATCH', body);
  await api('/api/selection/toggle', 'POST', { dishId, name: '番茄炒蛋', orderedById: 'a' });
  assert.deepEqual(await history(), {});
  await update({ done: true });
  await update({ done: true });
  await update({ note: '少糖' });
  assert.equal((await history())[day].length, 1);
  assert.equal((await history())[day][0].note, '少糖');
  time.mock.mockImplementation(() => Date.parse('2026-12-31T16:01:00Z'));
  await update({ done: false });
  assert.deepEqual(await history(), {});
  await update({ done: true });
  await api('/api/selection', 'DELETE');
  const date = '2027-01-01';
  const repeat = () => api('/api/selection/repeat', 'POST', { date, orderedById: 'b' });
  const result = await repeat();
  assert.equal(result.added, 1);
  const [item] = result.selection.items;
  assert.equal(item.done, false);
  assert.equal(item.orderedById, 'b');
  assert.equal(item.note, '少糖');
  assert.equal((await repeat()).added, 0);
  await update({ note: '加糖', done: true });
  const read = async () => (await api('/api/calendar?month=2027-01')).days[date];
  assert.equal((await read()).length, 1);
  assert.equal((await read())[0].note, '加糖');
  await update({ done: false });
  assert.equal((await read())[0].note, '少糖');
});

test('删除自建菜后仍能看历史，复点跳过已删除的菜，日期参数需有效', async () => {
  const kv = createMemoryKV();
  const call = (path, method = 'GET', body) => callApi(kv, { path, method, body });
  const date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const history = () => call('/api/calendar?month=' + date.slice(0, 7));
  const repeat = (date) => call('/api/selection/repeat', 'POST', { date });
  const { dish } = (await call('/api/custom-dishes', 'POST', { name: '小炒', selectNow: true })).data;
  await call('/api/selection/' + dish.id, 'PATCH', { done: true });
  await call('/api/selection', 'DELETE');
  await call('/api/custom-dishes/' + dish.id, 'DELETE');
  const [record] = (await history()).data.days[date];
  assert.equal(record.name, '小炒');
  assert.equal(record.unavailable, true);
  assert.equal((await repeat(date)).response.status, 404);
  assert.equal((await repeat('2026-02-29')).response.status, 400);
  assert.equal((await call('/api/calendar?month=2026-13')).response.status, 400);
});

test('家庭口令鉴权拦截未授权请求，创建防撞车、加入防输错', async () => {
  const kv = createMemoryKV();

  // 未携带空间头访问业务接口全部拦截 401
  for (const reqPath of ['/api/recipes', '/api/selection', '/api/calendar?month=2026-12']) {
    const res = await callApi(kv, { path: reqPath, skipSpace: true });
    assert.equal(res.response.status, 401);
    assert.equal(res.data.code, 'SPACE_REQUIRED');
  }

  // 伪造不存在的合法格式 spaceId 同样拒绝
  const fakeRes = await callApi(kv, {
    path: '/api/selection',
    spaceId: '0123456789abcdef01234567',
  });
  assert.equal(fakeRes.response.status, 401);

  // 口令过短拒绝
  const shortRes = await callApi(kv, {
    path: '/api/space/create',
    method: 'POST',
    body: { passcode: '123' },
    skipSpace: true,
  });
  assert.equal(shortRes.response.status, 400);

  // 加入不存在的口令返回 404
  const missingJoin = await callApi(kv, {
    path: '/api/space/join',
    method: 'POST',
    body: { passcode: '不存在的家庭口令' },
    skipSpace: true,
  });
  assert.equal(missingJoin.response.status, 404);

  // 正常创建成功
  const created = await callApi(kv, {
    path: '/api/space/create',
    method: 'POST',
    body: { passcode: '番茄-7406' },
    skipSpace: true,
  });
  assert.equal(created.response.status, 201);
  assert.match(created.data.spaceId, /^[0-9a-f]{24}$/);

  // 重复创建相同口令返回 409 防撞车
  const dup = await callApi(kv, {
    path: '/api/space/create',
    method: 'POST',
    body: { passcode: '番茄-7406' },
    skipSpace: true,
  });
  assert.equal(dup.response.status, 409);

  // 使用相同口令加入返回同一 spaceId，校验接口有效
  const joined = await callApi(kv, {
    path: '/api/space/join',
    method: 'POST',
    body: { passcode: '番茄-7406' },
    skipSpace: true,
  });
  assert.equal(joined.response.status, 200);
  assert.equal(joined.data.spaceId, created.data.spaceId);

  const verify = await callApi(kv, {
    path: '/api/space/verify',
    spaceId: created.data.spaceId,
  });
  assert.equal(verify.data.valid, true);
});

test('多家庭口令完全隔离：选菜、买菜、日历、私房菜与实拍图互不可见', async () => {
  const kv = createMemoryKV();
  const tinyPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

  const homeA = (await callApi(kv, {
    path: '/api/space/create',
    method: 'POST',
    body: { passcode: '小李家-1001' },
    skipSpace: true,
  })).data.spaceId;
  const homeB = (await callApi(kv, {
    path: '/api/space/create',
    method: 'POST',
    body: { passcode: '老王家-2002' },
    skipSpace: true,
  })).data.spaceId;
  assert.notEqual(homeA, homeB);

  const apiA = (opts) => callApi(kv, { ...opts, spaceId: homeA });
  const apiB = (opts) => callApi(kv, { ...opts, spaceId: homeB });

  // 1. 家庭 A 添加私房菜（含实拍图）并加入菜单、修改人数、添加额外买菜项、标记已做好写入日历
  const customA = await apiA({
    path: '/api/custom-dishes',
    method: 'POST',
    body: {
      name: '家庭A专属秘制排骨',
      ingredients: ['排骨 500g'],
      steps: ['排骨焯水后慢炖40分钟出锅'],
      imageDataUrl: tinyPng,
      selectNow: true,
      orderedById: 'u-a',
      orderedBy: 'A家',
    },
  });
  assert.equal(customA.response.status, 201);
  const dishA = customA.data.dish;
  assert.match(dishA.image, new RegExp(`\\?space=${homeA}$`));

  await apiA({ path: '/api/shopping', method: 'PATCH', body: { action: 'people', people: 4 } });
  await apiA({ path: '/api/shopping', method: 'PATCH', body: { action: 'add', name: '牛奶 2 盒' } });
  await apiA({ path: `/api/selection/${dishA.id}`, method: 'PATCH', body: { done: true } });

  // 2. 验证家庭 B 完全看不到家庭 A 的任何数据
  const selB = await apiB({ path: '/api/selection?shopping=1' });
  assert.equal(selB.data.selection.items.length, 0);
  assert.equal(selB.data.shopping.items.length, 0);

  const recipesB = await apiB({ path: `/api/recipes?cuisine=${encodeURIComponent('私房菜')}` });
  assert.equal(recipesB.data.items.length, 0);

  const month = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 7);
  const calB = await apiB({ path: `/api/calendar?month=${month}` });
  assert.deepEqual(calB.data.days, {});

  // 家庭 B 无法读取家庭 A 的自建菜详情，也无法用自己的 space 读或删家庭 A 的图片/菜品
  const detailFromB = await apiB({ path: `/api/recipes/detail?id=${encodeURIComponent(dishA.id)}` });
  assert.equal(detailFromB.response.status, 404);

  const delFromB = await apiB({ path: `/api/custom-dishes/${dishA.id}`, method: 'DELETE' });
  assert.equal(delFromB.response.status, 404);

  const imgPathOnly = dishA.image.split('?')[0];
  const imgFromB = await handleApiRequest({
    request: new Request(`https://menu.liingot.dpdns.org${imgPathOnly}?space=${homeB}`),
    env: { FAMILY_MENU_KV: kv },
  });
  assert.equal(imgFromB.status, 404);

  const imgNoSpace = await handleApiRequest({
    request: new Request(`https://menu.liingot.dpdns.org${imgPathOnly}`),
    env: { FAMILY_MENU_KV: kv },
  });
  assert.equal(imgNoSpace.status, 401);

  // 3. 家庭 A 读取自己的图片与全部数据依然完整无损
  const imgFromA = await handleApiRequest({
    request: new Request(`https://menu.liingot.dpdns.org${dishA.image}`),
    env: { FAMILY_MENU_KV: kv },
  });
  assert.equal(imgFromA.status, 200);
  assert.match(imgFromA.headers.get('cache-control'), /private/);

  const calA = await apiA({ path: `/api/calendar?month=${month}` });
  assert.equal(Object.values(calA.data.days).flat().length, 1);

  // 4. 家庭 B 清空菜单与点菜，绝不影响家庭 A
  await apiB({ path: '/api/selection', method: 'DELETE' });
  const selA = await apiA({ path: '/api/selection?shopping=1' });
  assert.equal(selA.data.selection.items.length, 1);
  assert.equal(selA.data.shopping.people, 4);
});
