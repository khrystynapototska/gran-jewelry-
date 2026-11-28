// Локальний сервер для dist/ із тими самими заголовками, що й на Vercel.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT) || 4173;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8'
};
const config = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
const HEADERS = Object.fromEntries(config.headers[0].headers.map(({ key, value }) => [key, value]));

http.createServer((request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }
  let file = path.join(ROOT, pathname === '/' ? 'index.html' : pathname);
  // Не віддає нічого поза dist/
  const found = file.startsWith(ROOT + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile();
  if (!found) file = path.join(ROOT, '404.html');
  response.writeHead(found ? 200 : 404, { ...HEADERS, 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(response);
}).listen(PORT, '127.0.0.1', () => console.log(`Сайт: http://localhost:${PORT}/  (зупинити: Ctrl+C)`));
