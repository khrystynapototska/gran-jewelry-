/* Конструктор каблучки. Ціна — у logic.js, 3D-модель — у ring3d.js, запасний ескіз — у draw.js. */
(function () {
  'use strict';

  const { priceRing, ringFromQuery, ringToQuery, describeRing, cleanEngraving, formatMoney, formatNumber } = window.Logic;
  const { gem, gradient, METAL_COLORS } = window.Draw;

  const form = document.getElementById('builder');
  const byId = (id) => document.getElementById(id);
  const band = byId('ring-band');
  const setting = byId('ring-setting');
  let drawnSetting = '';

  // Градієнт створюється один раз, далі змінюються лише кольори: так перехід плавний
  byId('ring-defs').innerHTML = gradient('metal-builder', 'yellow585');
  const stops = [...byId('ring-defs').querySelectorAll('stop')];

  function readRing() {
    const data = new FormData(form);
    return {
      metal: data.get('metal'),
      stone: form.elements.stone.value,
      shape: form.querySelector('input[name="shape"]:checked').value,
      width: Number(data.get('width')),
      size: Number(data.get('size')),
      engraving: cleanEngraving(data.get('engraving'))
    };
  }

  function writeRing(ring) {
    ['metal', 'stone', 'shape', 'width', 'size', 'engraving'].forEach((key) => {
      form.elements[key].value = ring[key];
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
    byId('preview-title').textContent = `Ескіз. ${describeRing(ring)}`;
  }

  // 3D-модель; якщо браузер її не покаже, лишається ескіз
  const model = window.RingView.mount();
  if (model) {
    byId('ring-preview').setAttribute('hidden', '');
    // Напис видно на самій каблучці; текст під нею лишається тільки для читачів екрана
    byId('engraving-caption').classList.add('sr-only');
    byId('engraving-preview').classList.add('sr-only');
  }

  // Коли людина пише гравіювання, камера сама повертається до напису
  form.elements.engraving.addEventListener('focus', () => model?.view('text'));

  function update() {
    const ring = readRing();
    const price = priceRing(ring);
    drawRing(ring);
    model?.show(ring);

    byId('width-out').textContent = `${formatNumber(ring.width)} мм`;
    byId('size-out').textContent = formatNumber(ring.size);
    byId('engraving-preview').textContent = ring.engraving.trim() || 'без напису';
    byId('shape-field').disabled = ring.stone === 'none';
    byId('shape-field').classList.toggle('opacity-50', ring.stone === 'none');

    window.Motion.countTo(byId('price-total'), price.total, formatMoney);
    byId('price-spoken').textContent = formatMoney(price.total); // читач екрана чує лише кінцеву суму
    byId('price-days').textContent = `Орієнтовний термін виготовлення: ${price.days} днів.`;
    byId('weight').textContent = formatNumber(price.weight);
    byId('cost-metal').textContent = formatMoney(price.metalCost);
    byId('cost-stone').textContent = formatMoney(price.stoneCost);
    byId('cost-work').textContent = formatMoney(price.work);
    byId('cost-engraving').textContent = formatMoney(price.engravingCost);

    byId('to-order').href = `order.html?${ringToQuery(ring)}`;
    byId('copy-status').textContent = '';
  }

  form.addEventListener('input', (event) => {
    if (event.target.name === 'engraving') {
      const cleaned = cleanEngraving(event.target.value);
      if (cleaned !== event.target.value) event.target.value = cleaned;
    }
    update();
  });
  form.addEventListener('submit', (event) => event.preventDefault());

  byId('copy-link').addEventListener('click', async () => {
    const url = new URL(window.location.href);
    url.search = ringToQuery(readRing());
    try {
      await navigator.clipboard.writeText(url.href);
      byId('copy-status').textContent = 'Посилання скопійовано. Воно відкриє каблучку з цими параметрами.';
    } catch {
      byId('copy-status').textContent = `Браузер не дозволив копіювання. Скопіюйте вручну: ${url.href}`;
    }
  });

  writeRing(ringFromQuery(window.location.search));
  update();
})();
