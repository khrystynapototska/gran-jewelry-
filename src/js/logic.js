/* Чиста логіка без DOM: ціна каблучки, розмір, каталог, форма, огранка каменя.
   Працює і в браузері (window.Logic), і в Node.js (для тестів). */
(function (root) {
  'use strict';

  // ---------- Матеріали. Усі ціни демонстраційні, у гривнях ----------
  // density: г/см³, gram: ціна грама
  const METALS = {
    yellow585: { name: 'Жовте золото 585', family: 'gold', density: 13.2, gram: 3600 },
    white585: { name: 'Біле золото 585', family: 'white', density: 13.6, gram: 3700 },
    rose585: { name: 'Рожеве золото 585', family: 'rose', density: 13.2, gram: 3600 },
    yellow750: { name: 'Жовте золото 750', family: 'gold', density: 15.4, gram: 4600 },
    silver925: { name: 'Срібло 925', family: 'silver', density: 10.4, gram: 120 }
  };
  const FAMILIES = { gold: 'Жовте золото', white: 'Біле золото', rose: 'Рожеве золото', silver: 'Срібло' };

  const STONES = {
    none: { name: 'Без каменя', price: 0, color: null },
    zirconia: { name: 'Фіаніт', price: 300, color: '#CFE0EC' },
    amethyst: { name: 'Аметист', price: 1200, color: '#8E5BD0' },
    sapphire: { name: 'Сапфір', price: 5200, color: '#2F55C8' },
    ruby: { name: 'Рубін', price: 6100, color: '#C3294E' },
    emerald: { name: 'Смарагд', price: 6800, color: '#149467' },
    diamond: { name: 'Діамант', price: 14500, color: '#BFE0FF' }
  };

  const SHAPES = { round: 'Кругла', oval: 'Овальна', emerald: 'Смарагдова' };
  const TYPES = { ring: 'Каблучки', earrings: 'Сережки', pendant: 'Підвіски', bracelet: 'Браслети' };

  const WIDTH = { min: 2, max: 6 };
  const SIZE = { min: 14, max: 23 };
  const WORK_PRICE = 1800;
  const ENGRAVING_PRICE = 400;
  const ENGRAVING_LIMIT = 20;

  const DEFAULT_RING = { metal: 'yellow585', stone: 'sapphire', shape: 'round', width: 3, size: 17, engraving: '' };

  const has = (table, key) => Object.hasOwn(table, key);
  const isHalfStep = (value, { min, max }) =>
    Number.isFinite(value) && value >= min && value <= max && Number.isInteger(value * 2);

  // Лишає лише символи, які можна вигравіювати
  function cleanEngraving(text) {
    const allowed = String(text ?? '').replace(/[^\p{L}\p{N} .,'’&+♥-]/gu, '');
    return [...allowed.replace(/\s+/g, ' ').trimStart()].slice(0, ENGRAVING_LIMIT).join('');
  }

  // Орієнтовна вага: об'єм кільця з товщиною 1,5 мм і заокругленим профілем
  function ringWeight({ metal, width, size }) {
    const volume = Math.PI * (size + 1.5) * width * 1.5 * 0.85; // мм³
    return Math.round((volume * METALS[metal].density) / 100) / 10; // грами з десятими
  }

  function priceRing(config) {
    const { metal, stone, shape, width, size } = config;
    if (!has(METALS, metal)) throw new RangeError('Невідомий метал');
    if (!has(STONES, stone)) throw new RangeError('Невідомий камінь');
    if (!has(SHAPES, shape)) throw new RangeError('Невідома огранка');
    if (!isHalfStep(width, WIDTH)) throw new RangeError('Ширина: від 2 до 6 мм');
    if (!isHalfStep(size, SIZE)) throw new RangeError('Розмір: від 14 до 23');

    const engraving = cleanEngraving(config.engraving).trim();
    const weight = ringWeight({ metal, width, size });
    const metalCost = Math.round(weight * METALS[metal].gram);
    const stoneCost = STONES[stone].price;
    const engravingCost = engraving ? ENGRAVING_PRICE : 0;
    const total = Math.round((WORK_PRICE + metalCost + stoneCost + engravingCost) / 10) * 10;
    const days = 7 + (stone === 'none' ? 0 : 3) + (engraving ? 2 : 0);

    return { weight, metalCost, stoneCost, engravingCost, work: WORK_PRICE, total, days };
  }

  // ---------- Параметри каблучки в адресі ----------
  // Невідомі значення замінюються типовими, тому довільний текст на сторінку не потрапляє
  function ringFromQuery(search) {
    const query = new URLSearchParams(search);
    const ring = { ...DEFAULT_RING };
    const pick = (key, table) => { if (has(table, query.get(key))) ring[key] = query.get(key); };
    pick('metal', METALS);
    pick('stone', STONES);
    pick('shape', SHAPES);
    const width = Number(query.get('width'));
    const size = Number(query.get('size'));
    if (isHalfStep(width, WIDTH)) ring.width = width;
    if (isHalfStep(size, SIZE)) ring.size = size;
    ring.engraving = cleanEngraving(query.get('engraving'));
    return ring;
  }

  function ringToQuery(ring) {
    const query = new URLSearchParams({
      metal: ring.metal, stone: ring.stone, shape: ring.shape, width: ring.width, size: ring.size
    });
    const engraving = cleanEngraving(ring.engraving).trim();
    if (engraving) query.set('engraving', engraving);
    return query.toString();
  }

  function describeRing(ring) {
    const stone = ring.stone === 'none'
      ? 'без каменя'
      : `${STONES[ring.stone].name.toLowerCase()}, огранка ${SHAPES[ring.shape].toLowerCase()}`;
    const engraving = cleanEngraving(ring.engraving).trim();
    return `Каблучка: ${METALS[ring.metal].name.toLowerCase()}, ${stone}, ширина ${formatNumber(ring.width)} мм, `
      + `розмір ${formatNumber(ring.size)}${engraving ? `, гравіювання «${engraving}»` : ''}.`;
  }

  const formatNumber = (value) => String(value).replace('.', ',');
  const formatMoney = (value) => `${new Intl.NumberFormat('uk-UA').format(value)} грн`;

  // ---------- Розмір каблучки ----------
  // Банківська картка ID-1: коротший бік 53,98 мм. Коротший бік вміщується й на телефоні.
  const CARD_SHORT_MM = 53.98;
  const CARD_LONG_MM = 85.6;

  const pxPerMm = (cardWidthPx) => cardWidthPx / CARD_SHORT_MM;

  // Український розмір дорівнює внутрішньому діаметру в міліметрах, крок 0,5
  function sizeInfo(diameterMm) {
    if (!Number.isFinite(diameterMm)) return null;
    const size = Math.round(diameterMm * 2) / 2;
    if (size < SIZE.min || size > SIZE.max) return null;
    return {
      size,
      circumference: Math.round(Math.PI * size * 10) / 10, // європейська система (ISO 8653)
      us: Math.round(((size - 11.63) / 0.8128) * 2) / 2
    };
  }

  // Спосіб без каблучки: довжина паперової смужки, обгорнутої навколо пальця
  const sizeFromCircumference = (circumferenceMm) => sizeInfo(circumferenceMm / Math.PI);

  // ---------- Каталог ----------
  function filterProducts(products, filters = {}) {
    const { type = 'all', metal = 'all', maxPrice = Infinity, sort = 'default', onlyFavorites = false, favorites = [] } = filters;
    const list = products.filter((product) =>
      (type === 'all' || product.type === type)
      && (metal === 'all' || METALS[product.metal].family === metal)
      && product.price <= maxPrice
      && (!onlyFavorites || favorites.includes(product.id)));
    if (sort === 'cheap') list.sort((a, b) => a.price - b.price);
    if (sort === 'expensive') list.sort((a, b) => b.price - a.price);
    return list;
  }

  // ---------- Форма замовлення ----------
  // Маска +380 XX XXX XX XX. Приймає набір із 0, з +380 і вставлений номер.
  function formatPhone(value) {
    let digits = String(value ?? '').replace(/\D/g, '');
    if (!digits) return String(value ?? '').includes('+') ? '+380 ' : '';
    if ('380'.startsWith(digits)) return '+380 ';
    if (digits.startsWith('380')) digits = digits.slice(3);
    // Номер, вставлений після вже наявного +380
    while (digits.length > 9 && digits.startsWith('380')) digits = digits.slice(3);
    digits = digits.replace(/^0+/, '').slice(0, 9);
    const groups = [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 7), digits.slice(7, 9)];
    return `+380 ${groups.filter(Boolean).join(' ')}`;
  }

  // Повертає об'єкт помилок. Порожній об'єкт означає, що заявка правильна.
  function validateOrder({ name = '', phone = '', email = '', consent = false }) {
    const errors = {};
    if (!/^\p{L}[\p{L}' ’ʼ-]{1,49}$/u.test(name.trim())) errors.name = 'Введіть ім’я: щонайменше 2 літери, без цифр.';
    if (!/^\+380\d{9}$/.test(phone.replace(/\s/g, ''))) errors.phone = 'Введіть 9 цифр номера після +380.';
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      errors.email = 'Введіть пошту на зразок name@example.com або залиште поле порожнім.';
    }
    if (!consent) errors.consent = 'Позначте згоду, щоб перевірити заявку.';
    return errors;
  }

  // Що підставити в коментар: прикраса з каталогу, власна каблучка або розмір
  function orderPrefill(search, products = []) {
    const query = new URLSearchParams(search);

    if (query.has('product')) {
      const product = products.find((item) => item.id === query.get('product'));
      return product
        ? { product, comment: `Цікавить: ${product.name}, ${formatMoney(product.price)}.` }
        : null;
    }
    if (query.has('metal')) {
      const ring = ringFromQuery(search);
      return { ring, comment: `${describeRing(ring)} Орієнтовна ціна: ${formatMoney(priceRing(ring).total)}.` };
    }
    const size = Number(query.get('size'));
    if (isHalfStep(size, SIZE)) return { comment: `Мій орієнтовний розмір каблучки: ${formatNumber(size)}.` };
    return null;
  }

  // ---------- Огранка каменя ----------
  // Камінь вид зверху в координатах від -1 до 1. Для кожної грані: точки, напрямок і нахил.
  const polar = (degrees, radius) => {
    const angle = (degrees * Math.PI) / 180;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  };

  function facet(points, tilt, index) {
    const x = points.reduce((sum, point) => sum + point[0], 0) / points.length;
    const y = points.reduce((sum, point) => sum + point[1], 0) / points.length;
    return { points, tilt, angle: Math.atan2(y, x), index };
  }

  // Відблиски, які видно крізь майданчик: відбивають світло з протилежного боку
  function reflection(points, tilt, index) {
    const item = facet(points, tilt, index);
    return { ...item, angle: item.angle + Math.PI };
  }

  // Брильянтова огранка: майданчик, зірчасті, ромбоподібні та крайні грані
  function brilliant() {
    const table = Array.from({ length: 8 }, (_, i) => polar(i * 45, 0.55));
    const middle = Array.from({ length: 8 }, (_, i) => polar(i * 45 + 22.5, 0.76));
    const edge = Array.from({ length: 16 }, (_, i) => polar(i * 22.5, 1));
    const heart = Array.from({ length: 8 }, (_, i) => polar(i * 45 + 22.5, 0.27));
    const list = [];
    for (let i = 0; i < 8; i += 1) {
      const next = (i + 1) % 8;
      const previous = (i + 7) % 8;
      list.push(reflection([table[i], heart[i], table[next]], 0.22, list.length));
      list.push(reflection([[0, 0], heart[previous], table[i], heart[i]], 0.4, list.length));
      list.push(facet([table[i], middle[i], table[next]], 0.35, list.length));
      list.push(facet([table[i], middle[previous], edge[2 * i], middle[i]], 0.55, list.length));
      list.push(facet([middle[i], edge[2 * i], edge[2 * i + 1]], 0.8, list.length));
      list.push(facet([middle[i], edge[2 * i + 1], edge[(2 * i + 2) % 16]], 0.8, list.length));
    }
    return list;
  }

  // Смарагдова огранка: восьмикутні сходинки
  function stepCut() {
    const w = 0.74;
    const h = 1;
    const c = 0.3;
    const outline = [[-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c]];
    const rings = [1, 0.82, 0.63, 0.44].map((k) => outline.map(([x, y]) => [x * k, y * k]));
    const list = rings[3].map((point, i) => reflection([[0, 0], point, rings[3][(i + 1) % 8]], 0.3, i));
    [0.75, 0.55, 0.35].forEach((tilt, step) => {
      for (let i = 0; i < 8; i += 1) {
        const next = (i + 1) % 8;
        list.push(facet([rings[step][i], rings[step][next], rings[step + 1][next], rings[step + 1][i]], tilt, list.length));
      }
    });
    return list;
  }

  function gemFacets(shape) {
    if (shape === 'emerald') return stepCut();
    if (shape === 'oval') {
      return brilliant().map((item) => facet(item.points.map(([x, y]) => [x * 0.76, y]), item.tilt, item.index));
    }
    return brilliant();
  }

  // Освітленість грані від 0 до 1. light: напрямок на джерело світла в площині екрана.
  function facetLight({ angle, tilt, index }, light) {
    const normal = [Math.sin(tilt) * Math.cos(angle), Math.sin(tilt) * Math.sin(angle), Math.cos(tilt)];
    const length = Math.hypot(light.x, light.y, 0.75);
    const dot = Math.max(0, (normal[0] * light.x + normal[1] * light.y + normal[2] * 0.75) / length);
    const contrast = [0.1, -0.14, 0.02, -0.05][index % 4]; // сусідні грані відрізняються, як у справжнього каменя
    return Math.min(1, Math.max(0, 0.08 + 0.62 * dot ** 2 + 0.4 * dot ** 14 + contrast));
  }

  // Колір грані: нижче 0,5 темніший за камінь, вище — світліший
  function shade(hex, level) {
    const target = level < 0.5 ? 0 : 255;
    const amount = Math.abs(level - 0.5) * (level < 0.5 ? 1.35 : 1.7);
    const channels = [1, 3, 5].map((start) => {
      const value = parseInt(hex.slice(start, start + 2), 16);
      return Math.round(value + (target - value) * Math.min(1, amount));
    });
    return `#${channels.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
  }

  const api = {
    METALS, FAMILIES, STONES, SHAPES, TYPES, WIDTH, SIZE, DEFAULT_RING, ENGRAVING_LIMIT,
    CARD_SHORT_MM, CARD_LONG_MM,
    cleanEngraving, ringWeight, priceRing, ringFromQuery, ringToQuery, describeRing, formatNumber, formatMoney,
    pxPerMm, sizeInfo, sizeFromCircumference, filterProducts, formatPhone, validateOrder, orderPrefill,
    gemFacets, facetLight, shade
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(this);
