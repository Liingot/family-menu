/**
 * 家庭自定义菜品存储（支持搜不到时手动添加，自动合并入菜谱列表与搜索）
 */

import { CUISINE_LIST, CUSTOM_CUISINE } from '../shared/cuisines.js';

const VALID_CUISINES = [CUSTOM_CUISINE, ...CUISINE_LIST];

const CUSTOM_DISHES_KEY = 'custom:dishes';
const VALID_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 200 * 1024;

function normalizeStr(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function randomId(prefix) {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${Date.now().toString(36)}-${hex}`;
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function detectStage(text, idx, total) {
  if (/切|洗|泡|剥|剁|拍|准备/.test(text) || idx === 0) {
    return { stage: 'prep', stageLabel: '备料切配' };
  }
  if (/焯水|腌|去腥/.test(text)) return { stage: 'blanch', stageLabel: '焯水腌制' };
  if (/装盘|出锅|盛出|关火/.test(text) || idx === total - 1) {
    return { stage: 'plate', stageLabel: '装盘出锅' };
  }
  if (/炖|焖|煮|蒸|收汁/.test(text)) return { stage: 'stew', stageLabel: '炖煮收汁' };
  if (/生抽|老抽|盐|糖|醋|调味|酱/.test(text)) return { stage: 'season', stageLabel: '调味翻炒' };
  return { stage: 'sear', stageLabel: '热油煸炒' };
}

export async function getCustomDishes(kv) {
  if (!kv) return [];
  const raw = await kv.get(CUSTOM_DISHES_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((d) =>
      d?.cuisine === '小李自创品牌' ? { ...d, cuisine: CUSTOM_CUISINE } : d
    );
  } catch {
    return [];
  }
}

export async function getCustomDishById(kv, id) {
  const list = await getCustomDishes(kv);
  return list.find((d) => d.id === id) || null;
}

export async function createCustomDish(kv, body) {
  const name = normalizeStr(body?.name, 30);
  if (!name) {
    throw Object.assign(new Error('请填写菜品名称'), { status: 400 });
  }

  const cuisine = VALID_CUISINES.includes(body?.cuisine) ? body.cuisine : CUSTOM_CUISINE;
  const tagline =
    normalizeStr(body?.tagline, 80) ||
    (cuisine === CUSTOM_CUISINE ? '小李家常拿手菜' : `${cuisine} · 小李家常拿手菜`);
  const cookTime = normalizeStr(body?.cookTime, 12) || '25分钟';

  const rawIngredients = Array.isArray(body?.ingredients) ? body.ingredients : [];
  const ingredients = rawIngredients
    .map((s) => normalizeStr(s, 48))
    .filter(Boolean)
    .slice(0, 16);

  const rawSteps = Array.isArray(body?.steps) ? body.steps : [];
  const cleanStepTexts = rawSteps
    .map((s) => normalizeStr(typeof s === 'string' ? s : s?.text, 150))
    .filter(Boolean)
    .slice(0, 12);

  const steps = cleanStepTexts.map((text, idx) => {
    const { stage, stageLabel } = detectStage(text, idx, cleanStepTexts.length);
    return { text, stage, stageLabel, heat: '', duration: '', image: '' };
  });

  // 可选上传压缩图片
  let image = '';
  let imageId = '';
  const dataUrl = typeof body?.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
  if (dataUrl) {
    const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match || !VALID_MIMES.has(match[1])) {
      throw Object.assign(new Error('仅支持 JPG、PNG 或 WebP 格式图片'), { status: 400 });
    }
    const bytes = base64ToBytes(match[2]);
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
      throw Object.assign(new Error('图片超过 200KB 限制，请换一张重试'), { status: 413 });
    }
    imageId = randomId('cimg');
    await kv.put(`cimg:${imageId}`, JSON.stringify({ mime: match[1], data: match[2] }));
    image = `/api/custom-img/${imageId}`;
  }

  const dish = {
    id: randomId('custom'),
    name,
    cuisine,
    tagline,
    cookTime,
    difficulty: 2,
    image,
    imageId,
    mdPath: '',
    photoCount: image ? 1 : 0,
    hasStepPhotos: false,
    source: 'custom',
    ingredients,
    steps,
    tips: [],
    createdAt: new Date().toISOString(),
  };

  const list = await getCustomDishes(kv);
  list.unshift(dish);
  await kv.put(CUSTOM_DISHES_KEY, JSON.stringify(list));
  return dish;
}

export async function deleteCustomDish(kv, id) {
  const list = await getCustomDishes(kv);
  const idx = list.findIndex((d) => d.id === id);
  if (idx === -1) {
    throw Object.assign(new Error('未找到该自建菜品'), { status: 404 });
  }
  const [removed] = list.splice(idx, 1);
  await kv.put(CUSTOM_DISHES_KEY, JSON.stringify(list));
  if (removed.imageId) {
    await kv.delete(`cimg:${removed.imageId}`);
  }
  return { ok: true, id };
}

export async function getCustomDishImage(kv, imageId) {
  if (!imageId || !/^[a-z0-9-]+$/i.test(imageId)) {
    return new Response('Not found', { status: 404 });
  }
  const raw = await kv.get(`cimg:${imageId}`);
  if (!raw) return new Response('Not found', { status: 404 });
  try {
    const parsed = JSON.parse(raw);
    const bytes = base64ToBytes(parsed.data);
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': parsed.mime || 'image/jpeg',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Corrupted image', { status: 500 });
  }
}
