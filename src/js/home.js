/* Головна: фото, що реагують на курсор, стрічка прикрас, повний перелік і камінь зі світлом. */
(function () {
  'use strict';

  const { loadProducts, card, photo } = window.Tray;
  const { reduced, reveal } = window.Motion;

  // ---------- Фото на першому екрані трохи зсуваються за курсором ----------
  const hero = document.getElementById('hero');
  const media = document.getElementById('hero-media');
  function shift(x, y) {
    media.style.setProperty('--px', x.toFixed(3));
    media.style.setProperty('--py', y.toFixed(3));
  }
  hero.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || reduced()) return;
    const box = hero.getBoundingClientRect();
    shift(((event.clientX - box.left) / box.width) * 2 - 1, ((event.clientY - box.top) / box.height) * 2 - 1);
  });
  hero.addEventListener('pointerleave', () => shift(0, 0));

  // ---------- Камінь ----------
  const section = document.getElementById('gem-section');
  const stage = document.getElementById('gem-stage');
  const canvas = document.getElementById('gem-canvas');
  const spinButton = document.getElementById('gem-toggle');
  const buttons = [...document.querySelectorAll('.gem-stone')];

  let model = null;
  let chosen = buttons[0];
  let visible = false;
  let spinning = true;
  let frame = 0;
  let last = 0;
  let turn = 0.2;      // власний поворот каменя
  let push = 0;        // додатковий розгін після зміни каменя
  let quality = 1;
  let slowFrames = 0;
  const aim = { x: 0, y: 0 };  // куди показує курсор, від -1 до 1
  const pose = { x: 0, y: 0 };

  const autoSpin = () => spinning && !reduced();

  function paint() {
    model.render({
      spin: turn + pose.x * 0.7,
      tilt: 1.02 + pose.y * 0.38,
      roll: -pose.x * 0.16,
      lightX: pose.x * 0.9,
      lightY: -pose.y * 0.6,
      quality
    });
  }

  function tick(now) {
    frame = 0;
    if (!model || !visible) return;
    const passed = last ? Math.min(100, now - last) : 16;
    last = now;
    if (autoSpin()) turn += passed * (0.00032 + push);
    push *= 0.95 ** (passed / 16);
    const follow = reduced() ? 1 : 1 - 0.88 ** (passed / 16);
    pose.x += (aim.x - pose.x) * follow;
    pose.y += (aim.y - pose.y) * follow;
    paint();
    // Якщо відеокарта не встигає, камінь малюється трохи менш чітко
    slowFrames = passed > 40 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 20 && quality > 0.5) {
      quality -= 0.25;
      slowFrames = 0;
    }
    // Коли камінь стоїть і дійшов до курсора, кадри більше не рахуються
    if (autoSpin() || Math.abs(aim.x - pose.x) + Math.abs(aim.y - pose.y) > 0.002) frame = requestAnimationFrame(tick);
    else last = 0;
  }
  const wake = () => { if (!frame && model && visible) frame = requestAnimationFrame(tick); };

  const showStone = () => model.setStone(chosen.dataset.stone, chosen.dataset.shape);

  function start() {
    model = window.Gem3D.create(canvas);
    if (!model) {
      section.hidden = true;
      return false;
    }
    showStone();
    return true;
  }

  function point(event) {
    const box = stage.getBoundingClientRect();
    const clamp = (value) => Math.max(-1, Math.min(1, value));
    aim.x = clamp(((event.clientX - box.left) / box.width) * 2 - 1);
    aim.y = clamp(((event.clientY - box.top) / box.height) * 2 - 1);
    wake();
  }
  stage.addEventListener('pointermove', point);
  stage.addEventListener('pointerdown', point);
  stage.addEventListener('pointerleave', () => {
    aim.x = 0;
    aim.y = 0;
    wake();
  });

  buttons.forEach((button) => button.addEventListener('click', () => {
    chosen = button;
    buttons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
    if (!model) return;
    showStone();
    push = 0.006;
    paint();
    wake();
  }));

  spinButton.addEventListener('click', () => {
    spinning = !spinning;
    spinButton.setAttribute('aria-pressed', String(!spinning));
    spinButton.textContent = spinning ? 'Зупинити обертання' : 'Запустити обертання';
    wake();
  });
  spinButton.hidden = reduced(); // за «меншого руху» камінь і так не крутиться

  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    if (start()) wake();
  });

  // Модель створюється, коли розділ наближається, і малюється лише поки його видно
  new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    if (!visible) {
      last = 0;
      return;
    }
    if (!model && !start()) return;
    paint();
    wake();
  }, { rootMargin: '200px 0px' }).observe(section);
  window.addEventListener('resize', () => { if (model && visible) paint(); });

  // ---------- Стрічка прикрас ----------
  const strip = document.getElementById('strip');
  const track = document.getElementById('strip-track');
  const toggle = document.getElementById('strip-toggle');
  toggle.addEventListener('click', () => {
    const paused = strip.classList.toggle('paused');
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.textContent = paused ? 'Запустити стрічку' : 'Зупинити стрічку';
  });

  // Під курсором стрічка не стає, а плавно сповільнюється.
  // Міняється швидкість самої анімації, тому стрічка не стрибає з місця
  const SLOW_RATE = 0.25;
  let rate = 1;
  let easing = 0;
  function easeStripTo(target) {
    cancelAnimationFrame(easing);
    const [animation] = track.getAnimations();
    if (!animation) return; // «зменшити рух»: стрічка стоїть
    const from = rate;
    const began = performance.now();
    function tick(now) {
      const part = Math.min(1, Math.max(0, (now - began) / 500));
      rate = from + (target - from) * (1 - (1 - part) ** 2);
      animation.updatePlaybackRate(rate);
      if (part < 1) easing = requestAnimationFrame(tick);
    }
    easing = requestAnimationFrame(tick);
  }
  strip.addEventListener('pointerenter', () => easeStripTo(SLOW_RATE));
  strip.addEventListener('pointerleave', () => easeStripTo(1));
  strip.addEventListener('pointercancel', () => easeStripTo(1));

  const STRIP_SIZE = 12;
  function fillStrip(products) {
    // У стрічку йде лише частина колекції, взята рівномірно, щоб вона не мчала надто швидко
    const count = Math.min(STRIP_SIZE, products.length);
    const chosen = Array.from({ length: count }, (_, i) => products[Math.floor((i * products.length) / count)]);
    // Два однакові набори поспіль дають безшовне коло
    for (const product of [...chosen, ...chosen]) {
      const img = photo(product);
      img.alt = '';
      img.sizes = '208px';
      track.append(img);
    }
    toggle.hidden = false;
  }

  // ---------- Перелік усіх прикрас ----------
  const status = document.getElementById('collection-status');
  const links = [...document.querySelectorAll('.coll-link')];

  function fillCollection(products) {
    const items = [];
    for (const link of links) {
      const type = link.hash.replace('#coll-', '');
      const cards = products.filter((product) => product.type === type).map((product) => card(product, null, 'h4'));
      document.getElementById(`list-${type}`).replaceChildren(...cards);
      link.querySelector('.coll-count').textContent = String(cards.length);
      items.push(...cards);
    }
    status.textContent = `Прикрас у колекції: ${products.length}.`;
    reveal(items);
  }

  // Підсвічує вид прикрас, який зараз на екрані
  if ('IntersectionObserver' in window) {
    const spy = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const link = links.find((item) => item.hash === `#${entry.target.id}`);
        if (!entry.isIntersecting) {
          link.removeAttribute('aria-current');
          continue;
        }
        link.setAttribute('aria-current', 'true');
        // На вузькому екрані кнопки не вміщаються: панель сама показує поточну (сторінку не чіпає)
        const row = link.closest('ul');
        row.scrollBy({ left: link.getBoundingClientRect().left - row.getBoundingClientRect().left - 16, behavior: reduced() ? 'auto' : 'smooth' });
      }
    }, { rootMargin: '-40% 0px -59% 0px' });
    document.querySelectorAll('.coll-group').forEach((group) => spy.observe(group));
  }

  loadProducts()
    .then((products) => {
      fillStrip(products);
      fillCollection(products);
    })
    .catch(() => {
      status.textContent = 'Не вдалося завантажити прикраси. Оновіть сторінку або відкрийте каталог пізніше.';
    });
})();
