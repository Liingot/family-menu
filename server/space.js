/**
 * 多家庭口令隔离与 Scoped KV 命名空间封装
 * 注意：全程仅使用标准 Web Crypto API，不引入任何 node:* 模块，兼容 EdgeOne V8 边缘运行时。
 */

const SPACE_ID_RE = /^[0-9a-f]{24}$/;
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;
const HASH_DOMAIN = 'family-menu:space:v1:';
const META_PREFIX = 'space-meta:';

// 按 rootKV 实例弱引用缓存已确认存在的 spaceId，避免 3s 轮询重复读元信息且保证测试实例间隔离。
const verifiedCache = new WeakMap();

function getVerifiedSet(rootKV) {
  let set = verifiedCache.get(rootKV);
  if (!set) {
    set = new Set();
    verifiedCache.set(rootKV, set);
  }
  return set;
}

export function normalizePasscode(raw) {
  if (typeof raw !== 'string') {
    throw Object.assign(new Error('请输入家庭口令'), { status: 400 });
  }
  const clean = raw.trim();
  const len = [...clean].length;
  if (len < 4 || len > 24 || CONTROL_CHAR_RE.test(clean)) {
    throw Object.assign(new Error('家庭口令需为 4 至 24 个字符'), { status: 400 });
  }
  return clean;
}

export function isValidSpaceId(spaceId) {
  return typeof spaceId === 'string' && SPACE_ID_RE.test(spaceId);
}

export async function deriveSpaceId(passcode) {
  const bytes = new TextEncoder().encode(HASH_DOMAIN + passcode);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const view = new Uint8Array(digest, 0, 12);
  let hex = '';
  for (let i = 0; i < view.length; i += 1) {
    hex += view[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function hasSpace(rootKV, spaceId) {
  if (!rootKV || !isValidSpaceId(spaceId)) return false;
  const set = getVerifiedSet(rootKV);
  if (set.has(spaceId)) return true;
  const raw = await rootKV.get(META_PREFIX + spaceId);
  if (raw) {
    set.add(spaceId);
    return true;
  }
  return false;
}

export async function createSpace(rootKV, rawPasscode) {
  const passcode = normalizePasscode(rawPasscode);
  const spaceId = await deriveSpaceId(passcode);
  const metaKey = META_PREFIX + spaceId;

  const existing = await rootKV.get(metaKey);
  if (existing) {
    throw Object.assign(new Error('这个家庭口令已被使用，请换一个更独特的口令'), { status: 409 });
  }

  await rootKV.put(metaKey, JSON.stringify({ createdAt: new Date().toISOString() }));
  getVerifiedSet(rootKV).add(spaceId);
  return { ok: true, spaceId };
}

export async function joinSpace(rootKV, rawPasscode) {
  const passcode = normalizePasscode(rawPasscode);
  const spaceId = await deriveSpaceId(passcode);
  const exists = await hasSpace(rootKV, spaceId);
  if (!exists) {
    throw Object.assign(new Error('未找到这个家庭口令，请核对后再试'), { status: 404 });
  }
  return { ok: true, spaceId };
}

export function createScopedKV(rootKV, spaceId) {
  if (!isValidSpaceId(spaceId)) {
    throw Object.assign(new Error('无效的家庭空间标识'), { status: 401 });
  }
  const prefix = `space:${spaceId}:`;

  const scoped = {
    root: rootKV,
    spaceId,
    get(key) {
      return rootKV.get(prefix + key);
    },
    put(key, value, options) {
      return rootKV.put(prefix + key, value, options);
    },
    delete(key) {
      return rootKV.delete(prefix + key);
    },
  };

  if (typeof rootKV.getMany === 'function') {
    scoped.getMany = (keys) => rootKV.getMany(keys.map((key) => prefix + key));
  }
  if (typeof rootKV.putMany === 'function') {
    scoped.putMany = (entries) => {
      const prefixed = {};
      for (const [key, value] of Object.entries(entries)) {
        prefixed[prefix + key] = value;
      }
      return rootKV.putMany(prefixed);
    };
  }
  if (typeof rootKV.list === 'function') {
    scoped.list = async ({ prefix: subPrefix = '' } = {}) => {
      const res = await rootKV.list({ prefix: prefix + subPrefix });
      return {
        keys: (res?.keys || []).map((entry) => ({
          ...entry,
          key: entry.key.startsWith(prefix) ? entry.key.slice(prefix.length) : entry.key,
        })),
      };
    };
  }

  return scoped;
}
