// Тести зібраних сторінок: биті посилання, меню, SEO та політика безпеки.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', 'dist');
const PAGES = fs.readdirSync(ROOT).filter((file) => file.endsWith('.html'));
const INDEXED = PAGES.filter((file) => file !== '404.html');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const attribute = (html, pattern) => (html.match(pattern) || [])[1];

function localLinks(html) {
  return [...html.matchAll(/\s(?:href|src)="([^"]+)"/g)]
    .map((match) => match[1])
    .filter((link) => !/^(https?:|data:|mailto:|tel:)/.test(link));
}

function target(link, page) {
  const [withoutHash, hash] = link.split('#');
  const clean = withoutHash.split('?')[0];
  if (!clean) return { file: page, hash };
  const relative = clean.replace(/^\.?\//, '');
  return { file: relative || 'index.html', hash };
}

test('зібрано всі сторінки сайту', () => {
  assert.deepEqual([...PAGES].sort(),
    ['404.html', 'care.html', 'catalog.html', 'constructor.html', 'index.html', 'order.html', 'size.html']);
});

for (const page of PAGES) {
  test(`${page}: локальні посилання, стилі, скрипти та якорі існують`, () => {
    const broken = localLinks(read(page)).filter((link) => {
      const { file, hash } = target(link, page);
      if (!fs.existsSync(path.join(ROOT, file))) return true;
      return Boolean(hash) && !read(file).includes(`id="${hash}"`);
    });
    assert.deepEqual(broken, []);
  });

  test(`${page}: мова, назва та один заголовок h1`, () => {
    const html = read(page);
    assert.match(html, /<html lang="uk"/);
    assert.match(html, /<title>[^<]+<\/title>/);
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
    assert.doesNotMatch(html, /\{\{\w+\}\}/);
  });

  // Політика безпеки дозволяє лише власні файли, тому вбудоване й стороннє не спрацює
  test(`${page}: без вбудованих і сторонніх скриптів та стилів`, () => {
    const html = read(page);
    assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/);
    assert.doesNotMatch(html, /<style[\s>]/);
    assert.doesNotMatch(html, /\sstyle="/);
    assert.doesNotMatch(html, /\son[a-z]+="/);
    assert.doesNotMatch(html, /<(?:script|img)[^>]*\ssrc="https?:/);
    assert.doesNotMatch(html, /<link rel="(?:stylesheet|preload)"[^>]*href="https?:/);
  });

  // Елемент форми з id="reset" чи name="submit" підміняє однойменний метод форми
  test(`${page}: елементи форм не перекривають методи reset і submit`, () => {
    for (const [form] of read(page).matchAll(/<form\b[\s\S]*?<\/form>/g)) {
      assert.doesNotMatch(form, /\s(?:id|name)="(?:reset|submit|elements|action|method|length)"/);
    }
  });

  // Без method="dialog" форма без JavaScript передала б введене в адресу
  test(`${page}: жодна форма не надсилає дані в адресу`, () => {
    for (const [form] of read(page).matchAll(/<form\b[^>]*>/g)) assert.match(form, /method="dialog"/);
  });
}

test('файли шрифтів із CSS на місці', () => {
  const css = read('assets/styles.css');
  const fonts = [...css.matchAll(/url\(['"]?(fonts\/[^'")]+)/g)].map((match) => match[1]);
  assert.equal(fonts.length, 6);
  for (const font of fonts) assert.ok(fs.existsSync(path.join(ROOT, 'assets', font)), font);
});

test('кожна сторінка з меню позначає себе як поточну', () => {
  for (const page of INDEXED) {
    const href = page === 'index.html' ? './' : page;
    assert.ok(read(page).includes(`href="${href}" aria-current="page"`), page);
  }
});

test('404 посилається на файли від кореня сайту', () => {
  const links = localLinks(read('404.html')).filter((link) => !link.startsWith('#'));
  assert.deepEqual(links.filter((link) => !link.startsWith('/')), []);
});

for (const page of INDEXED) {
  test(`${page}: SEO-теги на місці`, () => {
    const html = read(page);
    const title = attribute(html, /<title>([^<]*)<\/title>/);
    const description = attribute(html, /<meta name="description" content="([^"]*)"/);
    assert.ok(title.length >= 30 && title.length <= 60, `title: ${title.length}`);
    assert.ok(description.length >= 70 && description.length <= 160, `description: ${description.length}`);
    const canonical = attribute(html, /<link rel="canonical" href="([^"]*)"/);
    assert.ok(canonical.startsWith('https://') && canonical.endsWith(page === 'index.html' ? '/' : page), canonical);
    assert.equal(attribute(html, /<meta property="og:url" content="([^"]*)"/), canonical);
    assert.equal(attribute(html, /<meta property="og:title" content="([^"]*)"/), title);
    const image = attribute(html, /<meta property="og:image" content="([^"]*)"/);
    assert.ok(fs.existsSync(path.join(ROOT, new URL(image).pathname)), image);
  });
}

test('sitemap.xml містить усі сторінки, а robots.txt на нього посилається', () => {
  const sitemap = read('sitemap.xml');
  for (const page of INDEXED) {
    const canonical = attribute(read(page), /<link rel="canonical" href="([^"]*)"/);
    assert.ok(sitemap.includes(`<loc>${canonical}</loc>`), page);
  }
  assert.match(read('robots.txt'), /Sitemap: https:\/\/\S+sitemap\.xml/);
});

const PHOTOS = path.join(ROOT, 'images', 'products');
const products = require('../src/static/data/products.json');
const credits = require('../src/photo-credits.json');

test('у кожної прикраси є два легкі фото', () => {
  for (const { id } of products) {
    for (const [name, limit] of [[`${id}-small.webp`, 100], [`${id}.webp`, 250]]) {
      const file = path.join(PHOTOS, name);
      assert.ok(fs.existsSync(file), `немає ${name}`);
      assert.ok(fs.statSync(file).size <= limit * 1024, `${name} важчий за ${limit} КБ`);
    }
  }
});

test('для кожного фото названо автора, а на сторінках є посилання на оригінал', () => {
  const used = fs.readdirSync(PHOTOS).filter((name) => !name.endsWith('-small.webp')).map((name) => name.replace('.webp', ''));
  const credited = new Set(credits.map((item) => item.file));
  assert.deepEqual(used.filter((name) => !credited.has(name)), []);
  const home = read('index.html');
  for (const { photoUrl } of credits) assert.ok(home.includes(`href="${photoUrl}"`), photoUrl);
});

test('фото в розмітці мають alt і розміри', () => {
  for (const page of PAGES) {
    for (const [img] of read(page).matchAll(/<img\b[^>]*>/g)) {
      assert.match(img, /\salt="/, img);
      assert.match(img, /\swidth="\d+"/, img);
      assert.match(img, /\sheight="\d+"/, img);
    }
  }
});

// Інші скрипти беруть функції з window.Tray: забутий експорт ламає сторінку лише в браузері
test('tray.js віддає все, що з нього беруть інші скрипти', () => {
  const fakeWindow = { Logic: require('../src/js/logic.js') };
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', 'tray.js'), 'utf8');
  require('node:vm').runInNewContext(source, Object.assign(fakeWindow, { localStorage: { getItem: () => null } }));
  for (const name of ['home.js', 'catalog.js']) {
    const script = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', name), 'utf8');
    const wanted = script.match(/const \{([^}]+)\} = window\.Tray;/)[1].split(',').map((item) => item.trim());
    assert.deepEqual(wanted.filter((item) => !(item in fakeWindow.Tray)), [], name);
  }
});

test('на головній є розділ і список для кожного виду прикрас', () => {
  const home = read('index.html');
  for (const type of new Set(products.map((item) => item.type))) {
    for (const id of [`coll-${type}`, `list-${type}`]) assert.ok(home.includes(`id="${id}"`), id);
    assert.ok(home.includes(`href="#coll-${type}"`), type);
  }
});

test('таблиця розмірів на сторінці збігається з калькулятором', () => {
  const { sizeInfo, formatNumber } = require('../src/js/logic.js');
  const page = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'pages', 'size.html'), 'utf8');
  const rows = [...page.matchAll(/<tr><th scope="row">([^<]+)<\/th><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)];
  assert.equal(rows.length, 15);
  const number = (value) => Number(value.replace(',', '.'));
  for (const [, size, circle, us] of rows) {
    const info = sizeInfo(number(size));
    assert.equal(formatNumber(info.size), size);
    assert.equal(number(circle), info.circumference, size);
    assert.equal(number(us), info.us, size);
  }
});

test('кнопки конструктора збігаються з таблицями в logic.js', () => {
  const L = require('../src/js/logic.js');
  const html = read('constructor.html');
  const values = (name) => [...html.matchAll(new RegExp(`name="${name}" value="([a-z0-9A-Z]+)"`, 'g'))].map((match) => match[1]);
  const tables = { type: L.DESIGNS, metal: L.METALS, stone: L.STONES, shape: L.SHAPES, ...L.OPTIONS };
  for (const [name, table] of Object.entries(tables)) assert.deepEqual(values(name), Object.keys(table), name);
  assert.deepEqual(values('chain'), L.CHAINS.map(String));
});
