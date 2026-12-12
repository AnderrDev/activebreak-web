// Tiny static server for the production build, used by `E2E_PROD=1` (Playwright's webServer).
// Serves dist/activebreak-web/browser with SPA fallback and proxies /api to the backend,
// like nginx.conf does. Built-in modules only.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

const port = Number(process.env.PORT ?? 4300);
const root = resolve(process.env.DIST_DIR ?? 'dist/activebreak-web/browser');
const upstream = new URL(process.env.API_UPSTREAM ?? 'http://localhost:3000');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function proxy(req, res) {
  const upstreamReq = request(
    {
      hostname: upstream.hostname,
      port: upstream.port,
      method: req.method,
      path: req.url,
      headers: { ...req.headers, host: upstream.host },
    },
    (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
      upstreamRes.pipe(res);
    },
  );
  upstreamReq.on('error', () => {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, message: 'API no disponible', errors: [] }));
  });
  req.pipe(upstreamReq);
}

function serveFile(res, file, immutable) {
  const headers = { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' };
  // Hashed bundles can be cached; index.html and the service worker files must always be fresh.
  headers['Cache-Control'] = immutable ? 'public, max-age=31536000, immutable' : 'no-cache';
  res.writeHead(200, headers);
  createReadStream(file).pipe(res);
}

createServer((req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');
  if (pathname.startsWith('/api/')) return proxy(req, res);

  const candidate = normalize(join(root, decodeURIComponent(pathname)));
  if (candidate.startsWith(root) && existsSync(candidate) && statSync(candidate).isFile()) {
    return serveFile(res, candidate, /-[A-Z0-9]{8}\.(js|css|woff2?)$/.test(candidate));
  }
  // Unknown path with an extension → 404; anything else is a client-side route.
  if (extname(pathname)) {
    res.writeHead(404);
    return res.end();
  }
  serveFile(res, join(root, 'index.html'), false);
}).listen(port, () => console.log(`Serving ${root} on http://localhost:${port}`));
