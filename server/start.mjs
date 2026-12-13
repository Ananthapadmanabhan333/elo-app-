import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { householdHandler } from './household.ts';

const household = householdHandler();
const index = await readFile(new URL('../dist/index.html', import.meta.url));
const contentTypes = { js: 'text/javascript', css: 'text/css', webp: 'image/webp', svg: 'image/svg+xml' };

const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  if (path === '/api/household') return household(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  if (path.startsWith('/assets/')) {
    const asset = path.match(/^\/assets\/[\w.-]+\.(js|css|webp|svg)$/);
    if (!asset) return res.writeHead(404).end();
    try {
      const data = await readFile(new URL('../dist' + path, import.meta.url));
      res.writeHead(200, { 'Content-Type': contentTypes[asset[1]] }).end(data);
    } catch {
      res.writeHead(404).end();
    }
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }).end(index);
});
const port = Number(process.env.PORT ?? 5173);
const host = process.env.HOST ?? '127.0.0.1';
server.listen(port, host, () => console.log('EPO listening on http://' + host + ':' + port));
