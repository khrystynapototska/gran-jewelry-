// Збирає сайт у dist/: сторінки зі спільним шаблоном, скрипти, дані, шрифти, CSS, sitemap.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
// Адреса опублікованого сайту. Потрапляє в canonical, Open Graph, sitemap і robots.txt.
const SITE = process.env.SITE_URL || 'https://gran-jewelry.vercel.app/';
const NAV = [
  ['catalog', 'catalog.html', 'Каталог'],
  ['constructor', 'constructor.html', 'Конструктор'],
  ['size', 'size.html', 'Розмір'],
  ['care', 'care.html', 'Догляд і проби'],
  ['order', 'order.html', 'Замовити']
];
const FONTS = [
  ['@fontsource/forum', ['forum-cyrillic-400-normal.woff2', 'forum-cyrillic-ext-400-normal.woff2', 'forum-latin-400-normal.woff2']],
  ['@fontsource-variable/golos-text', ['golos-text-cyrillic-wght-normal.woff2', 'golos-text-cyrillic-ext-wght-normal.woff2', 'golos-text-latin-wght-normal.woff2']]
];

const from = (...parts) => path.join(ROOT, ...parts);
// Фото з Unsplash: кожного автора названо з посиланням на оригінал
const escapeHtml = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const credits = [...new Map(require(from('src', 'photo-credits.json')).map((item) => [item.photoUrl, item])).values()]
  .map(({ author, photoUrl }, i, list) => {
    const earlier = list.slice(0, i).filter((other) => other.author === author).length;
    return { photoUrl, author: earlier ? author + ' (' + (earlier + 1) + ')' : author };
  })
  .map(({ author, photoUrl }) => `<li><a class="text-link" href="${escapeHtml(photoUrl)}" rel="noopener">${escapeHtml(author)}</a></li>`)
  .join('\n          ');
const dist = (...parts) => from('dist', ...parts);

function menu(current, root) {
  return NAV.map(([key, file, label]) =>
    `<li><a class="nav-link" href="${root}${file}"${key === current ? ' aria-current="page"' : ''}>${label}</a></li>`).join('\n          ');
}

function renderPage(file, layout) {
  const source = fs.readFileSync(from('src', 'pages', file), 'utf8');
  const header = source.match(/^<!--(\{[\s\S]*?\})-->\s*/);
  if (!header) throw new Error(`${file}: немає опису сторінки на початку файлу`);
  const meta = JSON.parse(header[1]);
  // 404 відкривається з будь-якої вкладеної адреси, тому її посилання починаються з /
  const root = file === '404.html' ? '/' : '';
  const url = file === 'index.html' ? SITE : SITE + file;
  const values = {
    title: meta.title,
    description: meta.description,
    seo: file === '404.html'
      ? '<meta name="robots" content="noindex">'
      : [
        `<link rel="canonical" href="${url}">`,
        '<meta property="og:type" content="website">',
        '<meta property="og:locale" content="uk_UA">',
        '<meta property="og:site_name" content="Грань">',
        `<meta property="og:title" content="${meta.title}">`,
        `<meta property="og:description" content="${meta.description}">`,
        `<meta property="og:url" content="${url}">`,
        `<meta property="og:image" content="${SITE}images/og-cover.png">`,
        '<meta name="twitter:card" content="summary_large_image">'
      ].join('\n  '),
    nav: menu(meta.nav, root),
    footerNav: NAV.map(([, target, label]) => `<li><a class="text-link" href="${root}${target}">${label}</a></li>`).join('\n          '),
    credits,
    home: root || './',
    homeCurrent: meta.nav === 'home' ? ' aria-current="page"' : '',
    scripts: ['common', ...(meta.scripts || [])]
      .map((name) => `<script src="${root}js/${name}.js" defer></script>`).join('\n  '),
    content: source.slice(header[0].length).trimEnd(),
    root
  };
  return layout.replace(/\{\{(\w+)\}\}/g, (whole, key) => {
    if (!Object.hasOwn(values, key)) throw new Error(`${file}: невідома змінна ${whole}`);
    return values[key];
  });
}

fs.mkdirSync(dist('assets', 'fonts'), { recursive: true });
const layout = fs.readFileSync(from('src', 'layout.html'), 'utf8');
const pages = fs.readdirSync(from('src', 'pages')).filter((file) => file.endsWith('.html'));
for (const file of pages) fs.writeFileSync(dist(file), renderPage(file, layout));

fs.cpSync(from('src', 'static'), dist(), { recursive: true });
fs.cpSync(from('src', 'js'), dist('js'), { recursive: true });
for (const [name, files] of FONTS) {
  for (const file of files) fs.copyFileSync(from('node_modules', name, 'files', file), dist('assets', 'fonts', file));
}

const urls = pages.filter((file) => file !== '404.html').sort()
  .map((file) => `  <url><loc>${file === 'index.html' ? SITE : SITE + file}</loc></url>`).join('\n');
fs.writeFileSync(dist('sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
fs.writeFileSync(dist('robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);

execFileSync(process.execPath, [
  from('node_modules', 'tailwindcss', 'lib', 'cli.js'),
  '-c', 'tailwind.config.js', '-i', 'src/input.css', '-o', 'dist/assets/styles.css', '--minify'
], { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] });
console.log(`Зібрано сторінок: ${pages.length} → dist/`);
