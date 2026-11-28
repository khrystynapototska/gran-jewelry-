/* Головна: фото, що реагують на курсор, стрічка прикрас, повний перелік і камінь зі світлом. */
(function () {
  'use strict';

  const { gem, REST_LIGHT } = window.Draw;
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
  const stage = document.getElementById('gem-stage');
  const group = document.getElementById('gem-view');
  const buttons = [...document.querySelectorAll('.gem-stone')];

  let stone = 'sapphire';
  let shape = 'round';
  let light = { ...REST_LIGHT };
  let frame = 0;
  let intro = 0;

  function draw() {
    frame = 0;
    group.innerHTML = gem({ shape, stone, cx: 0, cy: 0, r: 120, light });
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };

  // Один прохід світла по колу
  function sweep() {
    cancelAnimationFrame(intro);
    const start = performance.now();
    const rest = Math.atan2(REST_LIGHT.y, REST_LIGHT.x);
    const radius = Math.hypot(REST_LIGHT.x, REST_LIGHT.y);
    function tick(now) {
      const part = Math.min(1, Math.max(0, (now - start) / 2200));
      const angle = rest - Math.PI * 2 * (1 - part) ** 3;
      light = { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
      draw();
      if (part < 1) intro = requestAnimationFrame(tick);
    }
    intro = requestAnimationFrame(tick);
  }

  function follow(event) {
    cancelAnimationFrame(intro);
    const box = stage.getBoundingClientRect();
    light = {
      x: ((event.clientX - box.left) / box.width) * 2.4 - 1.2,
      y: ((event.clientY - box.top) / box.height) * 2.4 - 1.2
    };
    schedule();
  }
  stage.addEventListener('pointermove', follow);
  stage.addEventListener('pointerdown', follow);

  buttons.forEach((button) => button.addEventListener('click', () => {
    stone = button.dataset.stone;
    shape = button.dataset.shape;
    buttons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
    if (reduced()) schedule();
    else sweep();
  }));

  draw();
  // Прохід світла починається тоді, коли камінь з'являється на екрані
  if (!reduced() && 'IntersectionObserver' in window) {
    new IntersectionObserver((entries, observer) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      sweep();
    }, { threshold: 0.4 }).observe(stage);
  }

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
      link.textContent = `${link.textContent} (${cards.length})`;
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
