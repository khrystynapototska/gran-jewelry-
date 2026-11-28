/* Чиста логіка без DOM: ціна прикраси, розмір, каталог, форма, огранка каменя.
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
    silver925: { name: 'Срібло 925', family: 'silver', density: 10.4, gram: 120 },
    yellow375: { name: 'Жовте золото 375', family: 'gold', density: 11.1, gram: 2300 },
    white750: { name: 'Біле золото 750', family: 'white', density: 15.8, gram: 4700 },
    rose750: { name: 'Рожеве золото 750', family: 'rose', density: 15.2, gram: 4600 },
    platinum950: { name: 'Платина 950', family: 'platinum', density: 21.4, gram: 4200 },
    silverGilt: { name: 'Позолочене срібло 925', family: 'silver', density: 10.4, gram: 170 },
    silverBlack: { name: 'Чорнене срібло 925', family: 'silver', density: 10.4, gram: 140 }
  };
  const FAMILIES = { gold: 'Жовте золото', white: 'Біле золото', rose: 'Рожеве золото', silver: 'Срібло', platinum: 'Платина' };

  const STONES = {
    none: { name: 'Без каменя', price: 0, color: null },
    zirconia: { name: 'Фіаніт', price: 300, color: '#CFE0EC' },
    amethyst: { name: 'Аметист', price: 1200, color: '#8E5BD0' },
    sapphire: { name: 'Сапфір', price: 5200, color: '#2F55C8' },
    ruby: { name: 'Рубін', price: 6100, color: '#C3294E' },
    emerald: { name: 'Смарагд', price: 6800, color: '#149467' },
    diamond: { name: 'Діамант', price: 14500, color: '#BFE0FF' },
    citrine: { name: 'Цитрин', price: 1400, color: '#E3A021' },
    garnet: { name: 'Гранат', price: 1300, color: '#8E1F35' },
    peridot: { name: 'Хризоліт', price: 1500, color: '#8DB82E' },
    topaz: { name: 'Топаз', price: 1600, color: '#2E9FD8' },
    aquamarine: { name: 'Аквамарин', price: 3200, color: '#8FD3DA' },
    morganite: { name: 'Морганіт', price: 4100, color: '#EBA7A0' },
    tanzanite: { name: 'Танзаніт', price: 7600, color: '#5A4FC0' },
    spinel: { name: 'Чорна шпінель', price: 1100, color: '#34323E' }
  };

  const SHAPES = {
    round: 'Кругла', oval: 'Овальна', emerald: 'Смарагдова', cushion: 'Кушон',
    princess: 'Принцеса', pear: 'Крапля', marquise: 'Маркіз', asscher: 'Ашер'
  };
  const TYPES = { ring: 'Каблучки', earrings: 'Сережки', pendant: 'Підвіски', bracelet: 'Браслети' };

  const WIDTH = { min: 2, max: 6 };
  const SIZE = { min: 14, max: 23 };
  const WORK_PRICE = 1800;
  const ENGRAVING_PRICE = 400;
  const ENGRAVING_LIMIT = 20;

  // ---------- Оздоблення. [назва, доплата в гривнях]; перший варіант — типовий ----------
  const OPTIONS = {
    finish: { polished: ['Полірована', 0], satin: ['Матова', 200], hammered: ['Кута молотком', 500] },
    mount: { prong4: ['4 крапани', 0], prong6: ['6 крапанів', 300], bezel: ['Глуха', 500], halo: ['Ореол із камінців', 1400] },
    profile: { dome: ['Напівкругла', 0], flat: ['Пласка', 0], knife: ['З ребром', 200], grooved: ['З канавками', 350] },
    style: {
      stud: ['Пусети', 0], screw: ['Пусети на гвинті', 150], drop: ['Гачок', 0],
      english: ['Англійський замок', 350], hoop: ['Конго', 300], thread: ['Протяжки', 200]
    },
    medal: { circle: ['Коло', 0], oval: ['Овал', 0], tag: ['Жетон', 0], heart: ['Серце', 250] },
    link: {
      anchor: ['Якірне', 0], curb: ['Панцирне', 150], figaro: ['Фігаро', 250],
      rolo: ['Ролло', 100], bead: ['Кулькове', 200], rope: ['Мотузка', 400]
    },
    clasp: { lobster: ['Карабін', 0], spring: ['Пружинне кільце', 0], toggle: ['Тогл', 250] }
  };
  const standard = (key) => Object.keys(OPTIONS[key])[0];
  const optionName = (key, value) => OPTIONS[key][value][0];
  // Оправа є лише там, де є камінь, а форма медальйона — лише там, де його немає
  const optionFits = (key, { stone }) => !(key === 'mount' && stone === 'none') && !(key === 'medal' && stone !== 'none');

  const DEFAULT_RING = {
    metal: 'yellow585', stone: 'sapphire', shape: 'round', width: 3, size: 17, engraving: '',
    finish: 'polished', mount: 'prong4', profile: 'dome'
  };
  const RING_OPTIONS = ['finish', 'mount', 'profile'];

  // ---------- Конструктор: чотири види прикрас ----------
  const CHAINS = [40, 45, 50, 55, 60];     // довжина ланцюжка підвіски, см
  const LENGTH = { min: 15, max: 22 };     // довжина браслета, см
  const WORK_PRICES = { ring: WORK_PRICE, earrings: 2200, pendant: 1500, bracelet: 2600 };
  const BASE = { metal: 'yellow585', stone: 'sapphire', shape: 'round', finish: 'polished', mount: 'prong4' };
  // Типовий виріб кожного виду; його поля — це й перелік налаштувань виду
  const DESIGNS = {
    ring: { type: 'ring', ...DEFAULT_RING },
    earrings: { type: 'earrings', ...BASE, style: 'stud' },
    pendant: { type: 'pendant', ...BASE, medal: 'circle', link: 'anchor', chain: 45, engraving: '' },
    bracelet: { type: 'bracelet', ...BASE, link: 'anchor', clasp: 'lobster', width: 3, length: 18, engraving: '' }
  };
  const optionKeys = (type) => Object.keys(DESIGNS[type]).filter((key) => has(OPTIONS, key));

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
    const extrasCost = optionsCost({ ...config, type: 'ring' }, RING_OPTIONS);

    const engraving = cleanEngraving(config.engraving).trim();
    const weight = ringWeight({ metal, width, size });
    const metalCost = Math.round(weight * METALS[metal].gram);
    const stoneCost = STONES[stone].price;
    const engravingCost = engraving ? ENGRAVING_PRICE : 0;
    const total = Math.round((WORK_PRICE + metalCost + stoneCost + engravingCost + extrasCost) / 10) * 10;
    const days = 7 + (stone === 'none' ? 0 : 3) + (engraving ? 2 : 0);

    return { weight, metalCost, stoneCost, engravingCost, extrasCost, work: WORK_PRICE, total, days };
  }

  // Доплата за оздоблення. Пропущене значення означає типове
  function optionsCost(design, keys) {
    return keys.reduce((sum, key) => {
      const value = design[key] ?? standard(key);
      if (!has(OPTIONS[key], value)) throw new RangeError(`Невідомий варіант: ${key}`);
      if (!optionFits(key, design)) return sum;
      // У сережках оправ дві
      return sum + OPTIONS[key][value][1] * (key === 'mount' && design.type === 'earrings' ? 2 : 1);
    }, 0);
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
    RING_OPTIONS.forEach((key) => pick(key, OPTIONS[key]));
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
    // Типове оздоблення в адресу не пишеться: старі посилання лишаються короткими
    for (const key of RING_OPTIONS) {
      if (ring[key] && ring[key] !== standard(key) && optionFits(key, ring)) query.set(key, ring[key]);
    }
    const engraving = cleanEngraving(ring.engraving).trim();
    if (engraving) query.set('engraving', engraving);
    return query.toString();
  }

  function describeRing(ring) {
    const stone = ring.stone === 'none'
      ? 'без каменя'
      : `${STONES[ring.stone].name.toLowerCase()}, огранка ${SHAPES[ring.shape].toLowerCase()}`;
    const engraving = cleanEngraving(ring.engraving).trim();
    const extras = describeOptions({ ...ring, type: 'ring' }, RING_OPTIONS).map((part) => `, ${part}`).join('');
    return `Каблучка: ${METALS[ring.metal].name.toLowerCase()}, ${stone}, ширина ${formatNumber(ring.width)} мм, `
      + `розмір ${formatNumber(ring.size)}${extras}${engraving ? `, гравіювання «${engraving}»` : ''}.`;
  }

  // Нетипове оздоблення словами
  const OPTION_WORDS = { finish: 'поверхня', mount: 'оправа', profile: 'профіль', medal: 'форма', link: 'плетіння', clasp: 'застібка' };
  const describeOptions = (design, keys) => keys
    .filter((key) => design[key] && design[key] !== standard(key) && optionFits(key, design))
    .map((key) => `${OPTION_WORDS[key]}: ${optionName(key, design[key]).toLowerCase()}`);

  // ---------- Будь-яка прикраса з конструктора ----------
  // У підвіски й браслета напис гравіюють на металевій пластині, тому лише без каменя
  const canEngrave = ({ type, stone }) =>
    type === 'ring' || ((type === 'pendant' || type === 'bracelet') && stone === 'none');
  const engravingOf = (design) => (canEngrave(design) ? cleanEngraving(design.engraving).trim() : '');

  // Орієнтовний об'єм металу в мм³ для сережок (пара), підвіски та браслета.
  // Для сережок: [з каменями, без каменів]; щільніші плетіння важчі
  const EARRING_VOLUME = { stud: [110, 170], screw: [130, 190], drop: [190, 260], english: [260, 330], hoop: [380, 420], thread: [160, 220] };
  const LINK_WEIGHT = { anchor: 1, curb: 1.25, figaro: 1.15, rolo: 1.1, bead: 1.2, rope: 1.35 };

  function metalVolume({ type, stone, style = 'stud', link = 'anchor', chain, width, length }) {
    const plain = stone === 'none';
    if (type === 'earrings') return EARRING_VOLUME[style][plain ? 1 : 0];
    if (type === 'pendant') return chain * 3.2 * LINK_WEIGHT[link] + (plain ? 170 : 45);
    return length * width * 6 * LINK_WEIGHT[link] + (plain ? 170 : 45);
  }

  function priceDesign(design) {
    if (!has(DESIGNS, design.type)) throw new RangeError('Невідомий вид прикраси');
    if (design.type === 'ring') return priceRing(design);
    const { type, metal, stone, shape } = design;
    if (!has(METALS, metal)) throw new RangeError('Невідомий метал');
    if (!has(STONES, stone)) throw new RangeError('Невідомий камінь');
    if (!has(SHAPES, shape)) throw new RangeError('Невідома огранка');
    if (type === 'pendant' && !CHAINS.includes(design.chain)) throw new RangeError('Ланцюжок: від 40 до 60 см');
    if (type === 'bracelet' && !isHalfStep(design.width, WIDTH)) throw new RangeError('Ширина: від 2 до 6 мм');
    if (type === 'bracelet' && !isHalfStep(design.length, LENGTH)) throw new RangeError('Довжина: від 15 до 22 см');
    const extrasCost = optionsCost(design, optionKeys(type));

    const weight = Math.round((metalVolume(design) * METALS[metal].density) / 100) / 10;
    const metalCost = Math.round(weight * METALS[metal].gram);
    const stoneCost = STONES[stone].price * (type === 'earrings' ? 2 : 1);
    const engravingCost = engravingOf(design) ? ENGRAVING_PRICE : 0;
    const work = WORK_PRICES[type];
    const total = Math.round((work + metalCost + stoneCost + engravingCost + extrasCost) / 10) * 10;
    const days = 7 + (stone === 'none' ? 0 : 3) + (engravingCost ? 2 : 0);

    return { weight, metalCost, stoneCost, engravingCost, extrasCost, work, total, days };
  }

  // Адреси старих посилань не мають type: це каблучки
  function designFromQuery(search) {
    const query = new URLSearchParams(search);
    const type = has(DESIGNS, query.get('type')) ? query.get('type') : 'ring';
    if (type === 'ring') return { type, ...ringFromQuery(search) };
    const design = { ...DESIGNS[type] };
    const pick = (key, table) => { if (key in design && has(table, query.get(key))) design[key] = query.get(key); };
    const number = (key, fits) => { if (key in design && fits(Number(query.get(key)))) design[key] = Number(query.get(key)); };
    pick('metal', METALS);
    pick('stone', STONES);
    pick('shape', SHAPES);
    optionKeys(type).forEach((key) => pick(key, OPTIONS[key]));
    number('chain', (value) => CHAINS.includes(value));
    number('width', (value) => isHalfStep(value, WIDTH));
    number('length', (value) => isHalfStep(value, LENGTH));
    if ('engraving' in design) design.engraving = cleanEngraving(query.get('engraving'));
    return design;
  }

  function designToQuery(design) {
    if (design.type === 'ring') return ringToQuery(design);
    const query = new URLSearchParams();
    for (const key of Object.keys(DESIGNS[design.type])) {
      if (key === 'engraving') continue;
      // Вид сережок пишеться завжди, решта оздоблення — лише нетипове й доречне
      if (has(OPTIONS, key) && key !== 'style' && (design[key] === standard(key) || !optionFits(key, design))) continue;
      query.set(key, design[key]);
    }
    const engraving = engravingOf(design);
    if (engraving) query.set('engraving', engraving);
    return query.toString();
  }

  function describeDesign(design) {
    if (design.type === 'ring') return describeRing(design);
    const { type, metal, stone, shape } = design;
    const parts = [METALS[metal].name.toLowerCase()];
    parts.push(stone === 'none'
      ? 'без каменя'
      : `${STONES[stone].name.toLowerCase()}, огранка ${SHAPES[shape].toLowerCase()}`);
    let title = 'Підвіска';
    if (type === 'earrings') title = `Сережки (${optionName('style', design.style).toLowerCase()})`;
    if (type === 'pendant') parts.push(`ланцюжок ${design.chain} см`);
    if (type === 'bracelet') {
      title = 'Браслет';
      parts.push(`ширина ${formatNumber(design.width)} мм`, `довжина ${formatNumber(design.length)} см`);
    }
    parts.push(...describeOptions(design, optionKeys(type).filter((key) => key !== 'style')));
    const engraving = engravingOf(design);
    if (engraving) parts.push(`гравіювання «${engraving}»`);
    return `${title}: ${parts.join(', ')}.`;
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

  // ---------- Довжина браслета ----------
  // Запас до обхвату зап'ястка в сантиметрах залежно від бажаної посадки
  const FITS = { snug: 1, comfort: 2, loose: 3 };
  const WRIST = { min: 12, max: 21 };

  function braceletLength(wristCm, fit = 'comfort') {
    if (!Number.isFinite(wristCm) || wristCm < WRIST.min || wristCm > WRIST.max || !has(FITS, fit)) return null;
    // Округлення до пів сантиметра: проміжний розмір — у більший бік
    const length = Math.ceil(Math.round((wristCm + FITS[fit]) * 10) / 5) / 2;
    return { length, available: length >= LENGTH.min && length <= LENGTH.max };
  }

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

  // Що підставити в коментар: прикраса з каталогу, власний виріб або розмір
  function orderPrefill(search, products = []) {
    const query = new URLSearchParams(search);

    if (query.has('product')) {
      const product = products.find((item) => item.id === query.get('product'));
      return product
        ? { product, comment: `Цікавить: ${product.name}, ${formatMoney(product.price)}.` }
        : null;
    }
    if (query.has('metal')) {
      const design = designFromQuery(search);
      return { design, comment: `${describeDesign(design)} Орієнтовна ціна: ${formatMoney(priceDesign(design).total)}.` };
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

  // Контури огранок вид зверху: опуклі, в межах від -1 до 1. Ними ж користується 3D
  function cutOutline(shape) {
    if (shape === 'cushion') {
      return Array.from({ length: 12 }, (_, i) => {
        const angle = ((i * 30 + 15) * Math.PI) / 180;
        const bend = (value) => Math.sign(value) * Math.abs(value) ** (2 / 3.2);
        return [bend(Math.cos(angle)) * 0.92, bend(Math.sin(angle))];
      });
    }
    if (shape === 'princess') {
      const side = [[0.94, -0.85], [0.975, 0], [0.94, 0.85]];
      return [0, 1, 2, 3].flatMap((turn) => side.map(([x, y]) =>
        [[x, y], [-y, x], [-x, -y], [y, -x]][turn]));
    }
    if (shape === 'pear') {
      const bottom = [-20, 10, 40, 70, 90, 110, 140, 170, 200].map((degrees) => {
        const angle = (degrees * Math.PI) / 180;
        return [Math.cos(angle) * 0.66, 0.34 + Math.sin(angle) * 0.66];
      });
      return [[0, -1], [0.18, -0.76], [0.4, -0.4], ...bottom, [-0.4, -0.4], [-0.18, -0.76]];
    }
    if (shape === 'marquise') {
      const right = [-0.7, -0.36, 0, 0.36, 0.7].map((y) => [Math.sqrt(1.5625 - y * y) - 0.75, y]);
      return [[0, -1], ...right, [0, 1], ...right.map(([x, y]) => [-x, -y])];
    }
    throw new RangeError('Невідома огранка');
  }

  // Грані для плоского ескізу: два пояси трикутників навколо майданчика
  function outlineFacets(outline) {
    const rings = [1, 0.76, 0.5].map((k) => outline.map(([x, y]) => [x * k, y * k]));
    const list = rings[2].map((point, i) => reflection([[0, 0], point, rings[2][(i + 1) % outline.length]], 0.3, i));
    [0.78, 0.5].forEach((tilt, level) => {
      for (let i = 0; i < outline.length; i += 1) {
        const next = (i + 1) % outline.length;
        list.push(facet([rings[level][i], rings[level][next], rings[level + 1][i]], tilt, list.length));
        list.push(facet([rings[level][next], rings[level + 1][next], rings[level + 1][i]], tilt - 0.14, list.length));
      }
    });
    return list;
  }

  // Смарагдова огранка та ашер: восьмикутні сходинки
  function stepCut(w = 0.74, h = 1, c = 0.3) {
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
    if (shape === 'asscher') return stepCut(0.9, 0.9, 0.34);
    if (shape === 'oval') {
      return brilliant().map((item) => facet(item.points.map(([x, y]) => [x * 0.76, y]), item.tilt, item.index));
    }
    if (shape === 'round') return brilliant();
    return outlineFacets(cutOutline(shape));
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
    DESIGNS, OPTIONS, optionName, optionFits, cutOutline, CHAINS, LENGTH, canEngrave, priceDesign, designFromQuery, designToQuery, describeDesign,
    CARD_SHORT_MM, CARD_LONG_MM,
    cleanEngraving, ringWeight, priceRing, ringFromQuery, ringToQuery, describeRing, formatNumber, formatMoney,
    pxPerMm, sizeInfo, sizeFromCircumference, braceletLength, filterProducts, formatPhone, validateOrder, orderPrefill,
    gemFacets, facetLight, shade
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(this);
