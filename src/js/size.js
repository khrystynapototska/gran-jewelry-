/* Сторінка «Розмір»: калібрування карткою, смужка паперу та довжина браслета. */
(function () {
  'use strict';

  const { pxPerMm, sizeInfo, sizeFromCircumference, braceletLength, formatNumber, CARD_SHORT_MM, CARD_LONG_MM } = window.Logic;
  const byId = (id) => document.getElementById(id);

  const cardWidth = byId('card-width');
  const cardShape = byId('card-shape');
  const diameter = byId('diameter');
  const circle = byId('circle');
  const measure = byId('measure');
  const KEY = 'gran-card-width';

  // Ширина, яку обрала людина. Тимчасово вузьке вікно не повинно її «забути».
  let wanted = Number(cardWidth.value);

  // Прямокутник не може бути ширшим за екран
  function fitSlider() {
    const room = Math.floor(byId('card-area').clientWidth);
    if (room < Number(cardWidth.min)) return; // сторінку ще не розкладено
    cardWidth.max = String(Math.min(460, room));
    cardWidth.value = String(wanted);
  }

  function drawCard() {
    const width = Number(cardWidth.value);
    cardShape.style.width = `${width}px`;
    cardShape.style.height = `${(width * CARD_LONG_MM) / CARD_SHORT_MM}px`;
    cardWidth.setAttribute('aria-valuetext', `${width} пікселів`);
  }

  function drawCircle() {
    const mm = Number(diameter.value);
    const px = mm * pxPerMm(Number(cardWidth.value));
    circle.style.width = `${px}px`;
    circle.style.height = `${px}px`;
    const text = `${formatNumber(mm.toFixed(1))} мм`;
    diameter.setAttribute('aria-valuetext', text);
    byId('size-diameter').textContent = text;

    const info = sizeInfo(mm);
    byId('size-result').textContent = formatNumber(info.size);
    byId('size-eu').textContent = `${formatNumber(info.circumference)} мм`;
    byId('size-us').textContent = formatNumber(info.us);
    byId('size-to-builder').href = `constructor.html?size=${info.size}&metal=yellow585`;
    byId('size-to-order').href = `order.html?size=${info.size}`;
  }

  function nudge(input, step) {
    const next = Math.min(Number(input.max), Math.max(Number(input.min), Number(input.value) + step));
    input.value = String(Math.round(next * 10) / 10);
    input.dispatchEvent(new Event('input'));
  }

  document.querySelectorAll('.card-step').forEach((button) =>
    button.addEventListener('click', () => nudge(cardWidth, Number(button.dataset.step))));
  document.querySelectorAll('.diameter-step').forEach((button) =>
    button.addEventListener('click', () => nudge(diameter, Number(button.dataset.step))));

  cardWidth.addEventListener('input', () => {
    wanted = Number(cardWidth.value);
    drawCard();
    if (!measure.hidden) drawCircle();
  });
  diameter.addEventListener('input', drawCircle);

  byId('calibrated').addEventListener('click', () => {
    try {
      localStorage.setItem(KEY, cardWidth.value);
    } catch { /* масштаб доведеться налаштувати знову */ }
    measure.hidden = false;
    drawCircle();
    byId('measure-title').focus();
  });

  // ---------- Спосіб зі смужкою паперу ----------
  byId('thread').addEventListener('input', (event) => {
    const output = byId('thread-result');
    const info = sizeFromCircumference(Number(event.target.value));
    output.textContent = event.target.value && info
      ? `Орієнтовний розмір: ${formatNumber(info.size)}.`
      : 'Введіть довжину від 44 до 72 мм.';
  });

  // ---------- Довжина браслета ----------
  const wrist = byId('wrist-size');
  function showBracelet() {
    const fit = document.querySelector('input[name="fit"]:checked').value;
    const found = wrist.value ? braceletLength(Number(wrist.value), fit) : null;
    const builder = byId('wrist-to-builder');
    const address = 'constructor.html?type=bracelet';
    builder.setAttribute('href', address);
    if (!found) {
      byId('wrist-result').textContent = 'Введіть обхват від 12 до 21 см.';
      return;
    }
    const length = `${formatNumber(found.length)} см`;
    byId('wrist-result').textContent = found.available
      ? `Орієнтовна довжина браслета: ${length}.`
      : `Орієнтовна довжина браслета: ${length}. У конструкторі є 15–22 см, тож обговоріть її з майстром.`;
    if (found.available) builder.setAttribute('href', `${address}&length=${found.length}`);
  }
  wrist.addEventListener('input', showBracelet);
  document.querySelectorAll('input[name="fit"]').forEach((input) => input.addEventListener('input', showBracelet));
  showBracelet();

  try {
    const saved = Number(localStorage.getItem(KEY));
    if (saved >= Number(cardWidth.min) && saved <= 460) wanted = saved;
  } catch { /* лишається типова ширина */ }

  // Спрацьовує і після першого розкладання сторінки, і після зміни ширини вікна
  new ResizeObserver(() => {
    fitSlider();
    drawCard();
    if (!measure.hidden) drawCircle();
  }).observe(byId('card-area'));
})();
