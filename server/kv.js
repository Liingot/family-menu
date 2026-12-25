/**
 * 平台无关 KV 适配层（兼容 EdgeOne 原生 KV / Upstash Redis REST API / 内存测试）
 * 注意：此文件不引入任何 node:* 模块，确保可安全打包进 EdgeOne V8 边缘运行时。
 */

function cleanEnvValue(raw) {
  let val = String(raw || '').trim();
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

function readEnvVar(context, name) {
  if (context?.env && context.env[name]) return cleanEnvValue(context.env[name]);
  if (typeof globalThis !== 'undefined' && globalThis[name]) return cleanEnvValue(globalThis[name]);
  if (typeof process !== 'undefined' && process?.env && process.env[name]) {
    return cleanEnvValue(process.env[name]);
  }
  return '';
}

function toAsciiJson(value) {
  return JSON.stringify(value).replace(/[\u007f-\uffff]/g, (ch) =>
    `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`
  );
}

export function createUpstashKV(baseUrl, token, { prefix = 'fm:', fetchImpl = fetch } = {}) {
  const endpoint = baseUrl.replace(/\/+$/, '');

  async function exec(command) {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: toAsciiJson(command),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || data?.error) {
      throw new Error(data?.error || `Upstash KV 请求失败 (${res.status})`);
    }
    return data?.result ?? null;
  }

  return {
    async get(key) {
      const result = await exec(['GET', `${prefix}${key}`]);
      return result === null || result === undefined ? null : String(result);
    },
    async getMany(keys) {
      return exec(['MGET', ...keys.map((key) => prefix + key)]);
    },
    async putMany(entries) {
      await exec(['MSET', ...Object.entries(entries).flatMap(([key, value]) => [prefix + key, value])]);
    },
    async put(key, value, { expirationTtl } = {}) {
      const command = ['SET', prefix + key, String(value)];
      if (expirationTtl) command.push('EX', expirationTtl);
      await exec(command);
    },
    async delete(key) {
      await exec(['DEL', `${prefix}${key}`]);
    },
  };
}

export function resolveKV(context = {}) {
  // 1. 优先使用 EdgeOne 原生 KV 绑定
  if (context?.env?.FAMILY_MENU_KV) {
    return context.env.FAMILY_MENU_KV;
  }
  if (typeof globalThis !== 'undefined' && globalThis.FAMILY_MENU_KV) {
    return globalThis.FAMILY_MENU_KV;
  }

  // 2. 自动回退到免审核的 Upstash Redis REST API
  const upstashUrl = readEnvVar(context, 'UPSTASH_REDIS_REST_URL');
  const upstashToken = readEnvVar(context, 'UPSTASH_REDIS_REST_TOKEN');
  if (upstashUrl && upstashToken) {
    return createUpstashKV(upstashUrl, upstashToken);
  }

  return null;
}

export function createMemoryKV(initialData = {}) {
  const store = new Map(Object.entries(initialData));
  return {
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async put(key, value) {
      store.set(key, String(value));
    },
    async delete(key) {
      store.delete(key);
    },
    async list({ prefix = '' } = {}) {
      const keys = [];
      for (const k of store.keys()) {
        if (!prefix || k.startsWith(prefix)) {
          keys.push({ key: k });
        }
      }
      return { keys };
    },
  };
}
