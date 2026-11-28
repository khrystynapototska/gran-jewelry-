/* Конструктор прикрас. Ціна — у logic.js, 3D — у jewels3d.js і ring3d.js, запасний ескіз — у draw.js. */
(function () {
  'use strict';

  const {
    DESIGNS, priceDesign, designFromQuery, designToQuery, describeDesign, canEngrave,
    cleanEngraving, formatMoney, formatNumber
  } = window.Logic;
  const { gem, gradient, piece, METAL_COLORS } = window.Draw;

  const form = document.getElementById('builder');
  const byId = (id) => document.getElementById(id);
  const band = byId('ring-band');
  const setting = byId('ring-setting');
  const engraving = form.elements.engraving;
  const NUMBERS = ['width', 'size', 'length', 'chain'];
  const FIELDS = ['type', ...new Set(Object.values(DESIGNS).flatMap((design) => Object.keys(design)))].filter((key, i, list) => list.indexOf(key) === i);
  // Назву length у формі зайнято: form.elements.length — це кількість полів
  const field = (key) => form.elements[key === 'length' ? 'wrist' : key];
  let drawnSetting = '';

  // Градієнт створюється один раз, далі змінюються лише кольори: так перехід плавний
  byId('ring-defs').innerHTML = gradient('metal-builder', 'yellow585');
  const stops = [...byId('ring-defs').querySelectorAll('stop')];

  // Береться тільки те, що стосується вибраного виду
  function readDesign() {
    const type = form.elements.type.value;
    return Object.fromEntries(Object.keys(DESIGNS[type]).map((key) => {
      if (key === 'type') return [key, type];
      const { value } = field(key);
      if (key === 'engraving') return [key, cleanEngraving(value)];
      return [key, NUMBERS.includes(key) ? Number(value) : value];
    }));
  }

  function writeDesign(design) {
    FIELDS.filter((key) => key in design).forEach((key) => {
      field(key).value = design[key];
    });
  }

  function drawRing(ring) {
    stops.forEach((stop, i) => stop.setAttribute('stop-color', METAL_COLORS[ring.metal][i]));

    // Ширина шинки та розмір видно на ескізі
    const radius = 82 + (ring.size - 14) * 3.2;
    const stroke = 6 + ring.width * 4;
    band.setAttribute('rx', radius + 4);
    band.setAttribute('ry', radius);
    band.style.strokeWidth = `${stroke}px`;
    const shadow = byId('ring-shadow');
    shadow.setAttribute('rx', radius + 4 - stroke / 2);
    shadow.setAttribute('ry', radius - stroke / 2);
    byId('ring-ground').setAttribute('cy', 215 + radius + stroke / 2 + 4); // тінь лежить під низом каблучки

    const top = 215 - radius - stroke / 2;
    const key = `${ring.stone}-${ring.shape}-${Math.round(top)}`;
    if (ring.stone === 'none') {
      setting.innerHTML = '';
    } else {
      const cy = top - 30;
      const prongs = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
        .map(([x, y]) => `<circle cx="${200 + x * (ring.shape === 'round' ? 31 : 25)}" cy="${cy + y * 31}" r="6" fill="url(#metal-builder)"/>`)
        .join('');
      setting.innerHTML = `<path d="M168 ${top + 6} L178 ${cy + 22} H222 L232 ${top + 6} Z" fill="url(#metal-builder)"/>${gem({ shape: ring.shape, stone: ring.stone, cx: 200, cy, r: 44 })}${prongs}`;
    }
    // Коротка анімація лише тоді, коли камінь справді змінився
    if (drawnSetting && drawnSetting.split('-').slice(0, 2).join() !== key.split('-').slice(0, 2).join()) {
      setting.classList.remove('gem-enter');
      void setting.getBoundingClientRect();
      setting.classList.add('gem-enter');
    }
    drawnSetting = key;
    byId('preview-title').textContent = `Ескіз. ${describeDesign(ring)}`;
  }

  // 3D-модель; якщо браузер її не покаже, лишається ескіз
  const model = window.RingView.mount();
  if (model) {
    // Напис видно на самій моделі; текст під нею лишається тільки для читачів екрана
    byId('engraving-caption').classList.add('sr-only');
    byId('engraving-preview').classList.add('sr-only');
  }

  // Плаский ескіз: для каблучки окремий і детальніший, для решти — з draw.js
  function showSketch(design) {
    const isRing = design.type === 'ring';
    byId('ring-preview').toggleAttribute('hidden', Boolean(model) || !isRing);
    byId('piece-preview').hidden = Boolean(model) || isRing;
    if (isRing) drawRing(design);
    else if (!model) byId('piece-preview').innerHTML = piece({ ...design, uid: 'builder' });
  }

  // Коли людина пише гравіювання, камера сама повертається до напису
  engraving.addEventListener('focus', () => model?.view('text'));

  const CAPTIONS = { ring: 'Напис усередині шинки:', pendant: 'Напис на медальйоні:', bracelet: 'Напис на пластинці:' };
  const HINT = byId('engraving-hint').textContent;
  const STYLE_HINTS = {
    stud: 'Камінь прямо на мочці, ззаду застібка-«метелик».',
    screw: 'Гайка накручується на різьбу: пусети складніше загубити.',
    drop: 'Відкрита дужка: надягається найшвидше, але замка не має.',
    english: 'Дужка замикається важелем: надійно для висячих сережок.',
    hoop: 'Кільце із замком, камінь підвішений знизу.',
    thread: 'Тонкий ланцюжок проходить крізь прокол і звисає з обох боків.'
  };

  // Видно лише налаштування вибраного виду; data-when — залежність від наявності каменя
  function showFields(design) {
    const plain = design.stone === 'none';
    document.querySelectorAll('[data-for], [data-when]').forEach((node) => {
      const { for: types, when } = node.dataset;
      node.hidden = (Boolean(types) && !types.split(' ').includes(design.type))
        || (when === 'stone' && plain) || (when === 'plain' && !plain);
    });
    byId('style-hint').textContent = STYLE_HINTS[form.elements.style.value];
    const reach = { 40: 'біля основи шиї', 45: 'на ключицях', 50: 'трохи нижче ключиць', 55: 'на верхній частині грудей', 60: 'посередині грудей' };
    byId('chain-hint').textContent = `Орієнтовно сідає ${reach[form.elements.chain.value]}.`;
    byId('width-label').textContent = design.type === 'bracelet' ? 'Ширина ланцюжка' : 'Ширина шинки';
    byId('stone-label').textContent = design.type === 'earrings' ? 'Два камені' : 'Камінь';
    byId('shape-field').disabled = design.stone === 'none';
    byId('shape-field').classList.toggle('opacity-50', design.stone === 'none');

    const engravable = canEngrave(design);
    engraving.disabled = !engravable;
    byId('engraving-hint').textContent = engravable
      ? HINT
      : `Напис гравіюють на ${design.type === 'pendant' ? 'медальйоні' : 'пластинці'}: виберіть «Без каменя».`;
    for (const id of ['engraving-caption', 'engraving-preview']) byId(id).hidden = !engravable;
    byId('engraving-caption').textContent = CAPTIONS[design.type] || '';
  }

  function update() {
    const design = readDesign();
    const price = priceDesign(design);
    showFields(design);
    showSketch(design);
    model?.show(design);

    byId('width-out').textContent = `${formatNumber(Number(form.elements.width.value))} мм`;
    byId('length-out').textContent = `${formatNumber(Number(field('length').value))} см`;
    byId('size-out').textContent = formatNumber(Number(form.elements.size.value));
    byId('engraving-preview').textContent = design.engraving?.trim() || 'без напису';

    window.Motion.countTo(byId('price-total'), price.total, formatMoney);
    byId('price-spoken').textContent = formatMoney(price.total); // читач екрана чує лише кінцеву суму
    byId('price-days').textContent = `Орієнтовний термін виготовлення: ${price.days} днів.`;
    byId('weight').textContent = formatNumber(price.weight);
    byId('cost-metal').textContent = formatMoney(price.metalCost);
    byId('cost-stone').textContent = formatMoney(price.stoneCost);
    byId('cost-extras').textContent = formatMoney(price.extrasCost);
    byId('cost-work').textContent = formatMoney(price.work);
    byId('cost-engraving').textContent = formatMoney(price.engravingCost);

    byId('to-order').href = `order.html?${designToQuery(design)}`;
    byId('copy-status').textContent = '';
  }

  form.addEventListener('input', (event) => {
    if (event.target.name === 'engraving') {
      const cleaned = cleanEngraving(event.target.value);
      if (cleaned !== event.target.value) event.target.value = cleaned;
    }
    update();
  });
  // Вибір виду стоїть над формою (атрибут form), тому його подія сюди не спливає
  document.querySelectorAll('input[name="type"]').forEach((input) => input.addEventListener('input', () => {
    update();
    // Вид лишається в адресі: оновлення сторінки не повертає до каблучки
    window.history.replaceState(null, '', `?${designToQuery(readDesign())}`);
  }));
  form.addEventListener('submit', (event) => event.preventDefault());

  byId('copy-link').addEventListener('click', async () => {
    const url = new URL(window.location.href);
    url.search = designToQuery(readDesign());
    try {
      await navigator.clipboard.writeText(url.href);
      byId('copy-status').textContent = 'Посилання скопійовано. Воно відкриє прикрасу з цими параметрами.';
    } catch {
      byId('copy-status').textContent = `Браузер не дозволив копіювання. Скопіюйте вручну: ${url.href}`;
    }
  });

  writeDesign(designFromQuery(window.location.search));
  update();
})();
