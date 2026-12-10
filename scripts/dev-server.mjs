import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const host = '127.0.0.1';
const port = Number(process.env.PORT || 4173);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('PORT must be between 1024 and 65535.');
const files = new Map([
  ['/','index.html'], ['/index.html','index.html'], ['/styles.css','styles.css'],
  ['/src/public-app.mjs','src/public-app.mjs'], ['/src/public-store.mjs','src/public-store.mjs'],
  ['/src/domain-final.mjs','src/domain-final.mjs'], ['/src/domain-mvp-reference.mjs','src/domain-mvp-reference.mjs'],
  ['/src/lineup-export.mjs','src/lineup-export.mjs']
]);
const types = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.mjs':'text/javascript; charset=utf-8' };
const server = createServer(async (req,res) => {
  const url = new URL(req.url || '/', `http://${host}:${port}`);
  const relative = files.get(url.pathname);
  if (!relative || !['GET','HEAD'].includes(req.method || '')) {
    res.writeHead(relative ? 405 : 404, { 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', ...(relative ? { Allow:'GET, HEAD' } : {}) }).end('Not Found');
    return;
  }
  try {
    const file = path.join(root, relative);
    const body = req.method === 'HEAD' ? null : await readFile(file);
    res.writeHead(200, {
      'Content-Type':types[path.extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer', 'X-Frame-Options':'DENY',
      'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'none'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    }).end(body);
  } catch { res.writeHead(500, { 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff' }).end('Internal Server Error'); }
});
server.listen(port, host, () => console.log(`AGTactics public demo preview: http://${host}:${port} (static, loopback-only, no API)`));
