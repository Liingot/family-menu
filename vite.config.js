import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function readNodeRequestBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

function createLocalApiMiddleware(loadModules) {
  return async (req, res, next) => {
    if (!req.url || !req.url.startsWith('/api/')) {
      return next();
    }
    try {
      const { handleApiRequest, createFileKV } = await loadModules();
      const host = req.headers.host || 'localhost:5173';
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      const url = `${protocol}://${host}${req.url}`;

      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) {
          for (const item of value) headers.append(key, item);
        } else {
          headers.set(key, value);
        }
      }

      const body = await readNodeRequestBody(req);
      const request = new Request(url, {
        method: req.method,
        headers,
        body,
      });

      const kv = createFileKV(path.resolve(__dirname, '.local-kv.json'));
      const response = await handleApiRequest({
        request,
        env: {
          ...process.env,
          FAMILY_MENU_KV: kv,
        },
        clientIp: req.socket?.remoteAddress || '127.0.0.1',
      });

      res.statusCode = response.status;
      const setCookies =
        typeof response.headers.getSetCookie === 'function'
          ? response.headers.getSetCookie()
          : [];
      response.headers.forEach((value, key) => {
        if (key.toLowerCase() === 'set-cookie') return;
        res.setHeader(key, value);
      });
      if (setCookies.length > 0) {
        res.setHeader('Set-Cookie', setCookies);
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      res.end(buffer);
    } catch (error) {
      console.error('[local-api] error:', error);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: '服务器内部错误' }));
    }
  };
}

function localApiPlugin() {
  return {
    name: 'family-menu-local-api',
    configureServer(server) {
      server.middlewares.use(
        createLocalApiMiddleware(async () => {
          const routerMod = await server.ssrLoadModule('/server/router.js');
          const kvMod = await server.ssrLoadModule('/server/local-kv.js');
          return {
            handleApiRequest: routerMod.handleApiRequest,
            createFileKV: kvMod.createFileKV,
          };
        })
      );
    },
    configurePreviewServer(server) {
      server.middlewares.use(
        createLocalApiMiddleware(async () => {
          const routerMod = await import('./server/router.js');
          const kvMod = await import('./server/local-kv.js');
          return {
            handleApiRequest: routerMod.handleApiRequest,
            createFileKV: kvMod.createFileKV,
          };
        })
      );
    },
  };
}

export default defineConfig({
  plugins: [vue(), localApiPlugin()],
  server: {
    port: 5173,
    host: true,
  },
});
