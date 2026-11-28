// Збирає сайт у dist/: сторінки зі спільним шаблоном, скрипти, дані, шрифти, CSS, sitemap.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
// Адреса опублікованого сайту. Потрапляє в canonical, Open Graph, sitemap і robots.txt.
const SITE = process.env.SITE_URL || 'https://gran-jewelry.vercel.app/';
// Останнє поле — контур значка для мобільного меню (полотно 24×24)
const NAV = [
  ['catalog', 'catalog.html', 'Каталог', 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z'],
  ['constructor', 'constructor.html', 'Конструктор', 'M12 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM9.5 3h5L16 5l-4 4-4-4z'],
  ['size', 'size.html', 'Розмір', 'M3 15.5 15.5 3 21 8.5 8.5 21zM7 11.5 9 13.5M10 8.5l2.5 2.5M13 5.5l2 2'],
  ['care', 'care.html', 'Догляд і проби', 'M12 3.5c3.5 4.2 6 7.3 6 10.7a6 6 0 0 1-12 0c0-3.4 2.5-6.5 6-10.7zM9.2 14.5a3 3 0 0 0 2.6 2.7'],
  ['order', 'order.html', 'Замовити', 'M5.5 8.5h13l-1 11.5h-11zM9 11V7a3 3 0 0 1 6 0v4']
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
  return NAV.map(([key, file, label, icon]) =>
    `<li><a class="nav-link" href="${root}${file}"${key === current ? ' aria-current="page"' : ''}><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}"/></svg><span>${label}</span></a></li>`).join('\n          ');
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
