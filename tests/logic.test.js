const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../src/js/logic.js');
const D = require('../src/js/draw.js');
const products = require('../src/static/data/products.json');
const Gem3D = require('../src/js/gem3d.js');

const ring = { ...L.DEFAULT_RING };

test('ціна складається з металу, каменя, роботи та гравіювання', () => {
  const price = L.priceRing({ ...ring, engraving: 'Разом' });
  assert.equal(price.stoneCost, 5200);
  assert.equal(price.engravingCost, 400);
  const sum = price.metalCost + price.stoneCost + price.work + price.engravingCost;
  assert.equal(price.total, Math.round(sum / 10) * 10);
  assert.equal(price.days, 12);
});

test('обручка без каменя й напису виготовляється найшвидше', () => {
  const price = L.priceRing({ ...ring, stone: 'none' });
  assert.equal(price.days, 7);
  assert.equal(price.stoneCost, 0);
  assert.equal(price.engravingCost, 0);
});

test('ширша й більша каблучка важча, золото 750 важче за 585', () => {
  const base = { metal: 'yellow585', width: 3, size: 17 };
  assert.ok(L.ringWeight({ ...base, width: 4 }) > L.ringWeight(base));
  assert.ok(L.ringWeight({ ...base, size: 20 }) > L.ringWeight(base));
  assert.ok(L.ringWeight({ ...base, metal: 'yellow750' }) > L.ringWeight(base));
});

test('некоректні параметри каблучки відхиляються', () => {
  for (const wrong of [{ metal: 'toString' }, { stone: 'glass' }, { shape: 'star' }, { width: 1.5 }, { width: 3.2 }, { size: 24 }, { size: NaN }]) {
    assert.throws(() => L.priceRing({ ...ring, ...wrong }), RangeError, JSON.stringify(wrong));
  }
});

test('гравіювання очищується та обрізається до 20 знаків', () => {
  assert.equal(L.cleanEngraving('<img src=x>'), 'img srcx');
  assert.equal(L.cleanEngraving('Я ♥ тебе, 2026!'), 'Я ♥ тебе, 2026');
  assert.equal([...L.cleanEngraving('а'.repeat(40))].length, 20);
  assert.equal(L.cleanEngraving(null), '');
});

test('параметри каблучки переживають перенесення через адресу', () => {
  const chosen = { ...L.DEFAULT_RING, metal: 'rose585', stone: 'ruby', shape: 'oval', width: 2.5, size: 16.5, engraving: 'М+О', mount: 'halo', finish: 'satin', profile: 'knife' };
  assert.deepEqual(L.ringFromQuery(`?${L.ringToQuery(chosen)}`), chosen);
});

test('невідомі значення з адреси замінюються типовими', () => {
  const result = L.ringFromQuery('?metal=<script>&stone=constructor&width=100&size=abc&engraving=%3Cb%3E');
  assert.deepEqual(result, { ...L.DEFAULT_RING, engraving: 'b' });
});

test('масштаб із картки та розмір каблучки', () => {
  assert.equal(L.pxPerMm(L.CARD_SHORT_MM * 4), 4);
  assert.deepEqual(L.sizeInfo(17.2), { size: 17, circumference: 53.4, us: 6.5 });
  assert.equal(L.sizeInfo(17.3).size, 17.5);
  assert.equal(L.sizeInfo(13.5), null);
  assert.equal(L.sizeInfo(24), null);
  assert.equal(L.sizeInfo(NaN), null);
});

test('спосіб зі смужкою паперу переводить довжину кола в розмір', () => {
  assert.equal(L.sizeFromCircumference(53.4).size, 17);
  assert.equal(L.sizeFromCircumference(30), null);
});

test('довжина браслета — обхват зап’ястка плюс запас, з округленням угору', () => {
  assert.deepEqual(L.braceletLength(16, 'comfort'), { length: 18, available: true });
  assert.equal(L.braceletLength(16, 'snug').length, 17);
  assert.equal(L.braceletLength(16, 'loose').length, 19);
  assert.equal(L.braceletLength(16.2).length, 18.5);
  assert.equal(L.braceletLength(16.5).length, 18.5);
  assert.equal(L.braceletLength(20.8, 'loose').available, false);
  for (const wrong of [[11], [22], [NaN], [16, 'tight'], [16, 'toString']]) assert.equal(L.braceletLength(...wrong), null);
});

test('каталог фільтрується й сортується, не змінюючи вихідний список', () => {
  const order = products.map((item) => item.id);
  const rings = L.filterProducts(products, { type: 'ring', sort: 'cheap' });
  assert.ok(rings.length > 1 && rings.every((item) => item.type === 'ring'));
  assert.deepEqual(rings.map((item) => item.price), rings.map((item) => item.price).sort((a, b) => a - b));
  assert.ok(L.filterProducts(products, { metal: 'silver', maxPrice: 2000 }).every((item) => item.metal === 'silver925' && item.price <= 2000));
  assert.deepEqual(L.filterProducts(products, { onlyFavorites: true, favorites: ['ring-lis'] }).map((item) => item.id), ['ring-lis']);
  L.filterProducts(products, { sort: 'expensive' });
  assert.deepEqual(products.map((item) => item.id), order);
});

test('дані каталогу коректні, а ціни каблучок збігаються з конструктором', () => {
  assert.equal(new Set(products.map((item) => item.id)).size, products.length);
  for (const item of products) {
    assert.ok(L.TYPES[item.type] && L.METALS[item.metal] && L.STONES[item.stone] && L.SHAPES[item.shape], item.id);
    assert.ok(item.price >= 1000 && item.price <= 40000, `${item.id}: ціна поза повзунком фільтра`);
    if (item.type === 'ring') assert.equal(item.price, L.priceRing({ ...item, size: 17, engraving: '' }).total, item.id);
  }
});

test('маска телефону: набір із 0, з +380 і вставлений номер', () => {
  const expected = '+380 67 123 45 67';
  for (const input of ['0671234567', '+380671234567', '380671234567', '+380 (67) 123-45-67', '+380 0671234567', '+380 +380671234567', '671234567']) {
    assert.equal(L.formatPhone(input), expected, input);
  }
  assert.equal(L.formatPhone(`${expected}999`), expected);
});

test('маска телефону не заважає набирати й стирати', () => {
  let value = '+380 ';
  for (const digit of '671234567') value = L.formatPhone(value + digit);
  assert.equal(value, '+380 67 123 45 67');
  while (value.length > 5) value = L.formatPhone(value.slice(0, -1));
  assert.equal(value, '+380 ');
  assert.equal(L.formatPhone('+380'), '+380 ');
  assert.equal(L.formatPhone(''), '');
});

test('перевірка форми замовлення', () => {
  assert.deepEqual(L.validateOrder({ name: 'Мар’яна', phone: '+380 67 123 45 67', email: '', consent: true }), {});
  assert.deepEqual(Object.keys(L.validateOrder({})).sort(), ['consent', 'name', 'phone']);
  assert.deepEqual(Object.keys(L.validateOrder({ name: 'Іван2', phone: '+380 67', email: 'a@b', consent: true })).sort(), ['email', 'name', 'phone']);
});

test('у коментар потрапляють лише відомі дані', () => {
  assert.match(L.orderPrefill('?product=ring-lis', products).comment, /^Цікавить: Каблучка «Ліс», 19/);
  assert.equal(L.orderPrefill('?product=hack', products), null);
  assert.match(L.orderPrefill('?size=17.5').comment, /17,5/);
  assert.equal(L.orderPrefill('?size=99'), null);
  assert.equal(L.orderPrefill('?comment=hack'), null);
  assert.match(L.orderPrefill('?metal=silver925&stone=none&size=18').comment, /срібло 925, без каменя/);
});

test('грані каменя лежать у межах і мають освітленість від 0 до 1', () => {
  for (const shape of Object.keys(L.SHAPES)) {
    const facets = L.gemFacets(shape);
    assert.ok(facets.length >= 25, shape);
    for (const facet of facets) {
      assert.ok(facet.points.flat().every((value) => Math.abs(value) <= 1.0001), shape);
      for (const light of [{ x: 0, y: 0 }, { x: -1, y: -1 }, { x: 1.2, y: 0.3 }]) {
        const level = L.facetLight(facet, light);
        assert.ok(level >= 0 && level <= 1);
      }
    }
  }
});

test('світло змінює освітленість грані, а відтінок лишається кольором', () => {
  const facet = L.gemFacets('round')[3];
  assert.notEqual(L.facetLight(facet, { x: 1, y: 0 }), L.facetLight(facet, { x: -1, y: 0 }));
  for (const level of [0, 0.5, 1]) assert.match(L.shade('#2F55C8', level), /^#[0-9a-f]{6}$/);
  assert.equal(L.shade('#2f55c8', 0.5), '#2f55c8');
});

test('кожна прикраса з каталогу малюється без вбудованих стилів', () => {
  for (const item of products) {
    const svg = D.piece({ ...item, uid: item.id });
    assert.ok(svg.startsWith('<svg') && !svg.includes('NaN') && !svg.includes('undefined') && !svg.includes('style='), item.id);
    assert.ok(svg.includes(`id="metal-${item.id}"`));
  }
  assert.throws(() => D.piece({ type: 'crown', metal: 'yellow585', uid: 'x' }), RangeError);
});

// Камінь — опуклий багатогранник: промінь із центра в будь-який бік має впертися в одну з граней
for (const shape of Object.keys(L.SHAPES)) {
  test(`огранка ${shape}: замкнений камінь без зайвих граней`, () => {
    const planes = Gem3D.gemPlanes(shape);
    assert.ok(planes.length <= Gem3D.MAX_PLANES, String(planes.length));
    for (const [x, y, z, d] of planes) {
      assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-9, "нормаль не одинична");
      assert.ok(d > 0, "центр каменя опинився зовні грані");
    }
    const used = new Set();
    const count = 40000;
    for (let i = 0; i < count; i += 1) {
      const y = 1 - (2 * (i + 0.5)) / count;
      const angle = i * Math.PI * (3 - Math.sqrt(5));
      const ray = [Math.cos(angle) * Math.sqrt(1 - y * y), y, Math.sin(angle) * Math.sqrt(1 - y * y)];
      let nearest = Infinity;
      let face = -1;
      planes.forEach(([nx, ny, nz, d], index) => {
        const facing = nx * ray[0] + ny * ray[1] + nz * ray[2];
        if (facing > 1e-9 && d / facing < nearest) { nearest = d / facing; face = index; }
      });
      assert.ok(nearest < 2, "у камені є дірка");
      used.add(face);
    }
    const hidden = planes.map((_, i) => i).filter((i) => !used.has(i));
    assert.deepEqual(hidden, [], "ці грані не виходять на поверхню");
  });
}

test("невідома огранка відхиляється", () => {
  assert.throws(() => Gem3D.gemPlanes("heart"), RangeError);
});

test("для кожної кнопки каменя на головній є вигляд і огранка", () => {
  const home = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "src", "pages", "index.html"), "utf8");
  const buttons = [...home.matchAll(/data-stone="(\w+)" data-shape="(\w+)"/g)];
  assert.equal(buttons.length, 4);
  for (const [, stone, shape] of buttons) {
    assert.ok(Object.hasOwn(Gem3D.STONES, stone), stone);
    assert.ok(Gem3D.gemPlanes(shape).length > 0, shape);
  }
});

test('кожен вид прикраси має ціну, а пара сережок — два камені', () => {
  for (const design of Object.values(L.DESIGNS)) {
    const price = L.priceDesign(design);
    assert.equal(price.total % 10, 0, design.type);
    assert.ok(price.weight > 0 && price.total > price.work, design.type);
    assert.ok(L.priceDesign({ ...design, metal: 'silver925' }).total < price.total, design.type);
  }
  assert.equal(L.priceDesign(L.DESIGNS.earrings).stoneCost, L.STONES.sapphire.price * 2);
  assert.equal(L.priceDesign(L.DESIGNS.ring).total, L.priceRing(L.DEFAULT_RING).total);
});

test('некоректні параметри інших прикрас відхиляються', () => {
  const { earrings, pendant, bracelet } = L.DESIGNS;
  for (const wrong of [{ type: 'crown' }, { ...earrings, style: 'clip' }, { ...pendant, chain: 43 },
    { ...bracelet, length: 30 }, { ...bracelet, width: 9 }, { ...pendant, metal: 'toString' }]) {
    assert.throws(() => L.priceDesign(wrong), RangeError, JSON.stringify(wrong));
  }
});

test('напис у підвіски й браслета можливий лише без каменя', () => {
  for (const type of ['pendant', 'bracelet']) {
    const withStone = { ...L.DESIGNS[type], engraving: 'Мама' };
    assert.equal(L.priceDesign(withStone).engravingCost, 0, type);
    assert.doesNotMatch(L.describeDesign(withStone), /Мама/);
    assert.doesNotMatch(L.designToQuery(withStone), /engraving/);
    const plain = { ...withStone, stone: 'none' };
    assert.equal(L.priceDesign(plain).engravingCost, 400, type);
    assert.match(L.describeDesign(plain), /гравіювання «Мама»/);
  }
  assert.equal(L.canEngrave(L.DESIGNS.earrings), false);
});

test('будь-який виріб переживає перенесення через адресу та потрапляє в замовлення', () => {
  const { ring: baseRing, earrings, pendant, bracelet } = L.DESIGNS;
  const chosen = [
    { ...baseRing, metal: 'rose585', stone: 'ruby', shape: 'oval', width: 2.5, size: 16.5, engraving: 'М+О', mount: 'bezel' },
    { ...earrings, metal: 'white585', stone: 'emerald', shape: 'emerald', style: 'english', mount: 'halo', finish: 'hammered' },
    { ...pendant, metal: 'silver925', stone: 'none', medal: 'heart', link: 'rope', chain: 60, engraving: 'Дім' },
    { ...bracelet, metal: 'platinum950', stone: 'none', link: 'figaro', clasp: 'toggle', width: 4.5, length: 15.5, engraving: 'Разом' }
  ];
  for (const design of chosen) {
    const query = `?${L.designToQuery(design)}`;
    assert.deepEqual(L.designFromQuery(query), design);
    assert.ok(L.orderPrefill(query).comment.startsWith(L.describeDesign(design)), design.type);
  }
  assert.deepEqual(L.designFromQuery('?type=<script>&metal=hack'), { type: 'ring', ...L.DEFAULT_RING });
  assert.deepEqual(L.designFromQuery('?type=bracelet&length=99&width=x&style=drop'), L.DESIGNS.bracelet);
});

test('кожен варіант оздоблення має назву, ціну й впливає на суму', () => {
  for (const design of Object.values(L.DESIGNS)) {
    for (const key of Object.keys(design).filter((name) => L.OPTIONS[name])) {
      const base = L.priceDesign({ ...design, stone: key === 'medal' ? 'none' : design.stone });
      for (const [value, [name, extra]] of Object.entries(L.OPTIONS[key])) {
        assert.ok(name && extra >= 0, key);
        const price = L.priceDesign({ ...design, stone: key === 'medal' ? 'none' : design.stone, [key]: value });
        assert.ok(price.extrasCost >= base.extrasCost, `${design.type} ${key} ${value}`);
        assert.equal(price.extrasCost - base.extrasCost, extra * (key === 'mount' && design.type === 'earrings' ? 2 : 1));
      }
      assert.throws(() => L.priceDesign({ ...design, [key]: 'toString' }), RangeError, key);
    }
  }
});

test('оправа без каменя не оплачується й не потрапляє в адресу', () => {
  const plain = { ...L.DESIGNS.ring, stone: 'none', mount: 'halo' };
  assert.equal(L.priceDesign(plain).extrasCost, 0);
  assert.doesNotMatch(L.designToQuery(plain), /mount/);
  assert.doesNotMatch(L.describeDesign(plain), /ореол/i);
  assert.match(L.describeDesign({ ...plain, stone: 'ruby' }), /оправа: ореол із камінців/);
});

test('кожен камінь і метал мають колір для ескізу та вигляд у 3D', () => {
  const Ring3D = require('../src/js/ring3d.js');
  for (const key of Object.keys(L.METALS)) assert.ok(D.METAL_COLORS[key] && Ring3D.METAL_TONES[key], key);
  for (const [key, stone] of Object.entries(L.STONES)) if (key !== 'none') assert.ok(stone.color && Gem3D.STONES[key], key);
});
