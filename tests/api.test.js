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
import { handleApiRequest } from '../server/router.js';

async function callApi(kv, { path: reqPath, method = 'GET', body }) {
  const headers = new Headers();
  if (body !== undefined) headers.set('content-type', 'application/json');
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
    const [cmd, key, val] = JSON.parse(init.body);
    if (cmd === 'SET') {
      store.set(key, val);
      return new Response(JSON.stringify({ result: 'OK' }), { status: 200 });
    }
    return new Response(JSON.stringify({ result: store.get(key) ?? null }), { status: 200 });
  };
  const upstash = createUpstashKV('https://demo.upstash.io/', 'token', { fetchImpl: mockFetch });
  await upstash.put('selection:current', JSON.stringify({ items: [{ name: '回锅肉' }] }));
  assert.equal(JSON.parse(await upstash.get('selection:current')).items[0].name, '回锅肉');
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
