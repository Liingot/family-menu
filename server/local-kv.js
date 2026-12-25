import fs from 'node:fs';
import path from 'node:path';

/**
 * 本地开发专用文件持久化 KV（仅由 vite.config.js 引用，不打包进边缘函数）
 */
export function createFileKV(filePath) {
  function readStore() {
    try {
      if (!fs.existsSync(filePath)) return {};
      const raw = fs.readFileSync(filePath, 'utf8');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function writeStore(data) {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  }

  return {
    async get(key) {
      const data = readStore();
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    async put(key, value) {
      const data = readStore();
      data[key] = String(value);
      writeStore(data);
    },
    async putMany(entries) {
      writeStore({ ...readStore(), ...entries });
    },
    async delete(key) {
      const data = readStore();
      delete data[key];
      writeStore(data);
    },
    async list({ prefix = '' } = {}) {
      const data = readStore();
      const keys = Object.keys(data)
        .filter((k) => !prefix || k.startsWith(prefix))
        .map((key) => ({ key }));
      return { keys };
    },
  };
}
