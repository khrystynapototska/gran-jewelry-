/* Меню, перемикач теми та спільні анімації. Підключається на кожній сторінці. */
(function (root) {
  'use strict';

  // ---------- Мобільне меню ----------
  const menuButton = document.getElementById('menu-button');
  const nav = document.getElementById('nav');
  const backdrop = document.getElementById('menu-backdrop');
  function setMenu(open) {
    nav.classList.toggle('hidden', !open);
    backdrop.hidden = !open;
    menuButton.setAttribute('aria-expanded', String(open));
  }
  menuButton.addEventListener('click', () => setMenu(menuButton.getAttribute('aria-expanded') !== 'true'));
  backdrop.addEventListener('click', () => setMenu(false));
  // Після переходу чи повороту телефона меню не лишається відкритим
  nav.addEventListener('click', (event) => { if (event.target.closest('a')) setMenu(false); });
  root.matchMedia('(min-width: 1024px)').addEventListener('change', () => setMenu(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menuButton.focus();
    }
  });

  // ---------- Тема ----------
  const themeButton = document.getElementById('theme-button');
  const page = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  function showTheme() {
    const dark = page.dataset.theme === 'dark';
    themeButton.setAttribute('aria-pressed', String(dark));
    themeColor.content = dark ? '#161622' : '#FAF9FC';
  }
  function toggleTheme() {
    const dark = page.dataset.theme !== 'dark';
    if (dark) page.dataset.theme = 'dark';
    else delete page.dataset.theme;
    try {
      localStorage.setItem('gran-mode', dark ? 'dark' : 'light');
    } catch { /* вибір не збережеться, але тема зміниться */ }
    showTheme();
  }
  // Стара тема плавно переходить у нову: браузер накладає два знімки сторінки.
  // Де цього не вміють або просять менше руху, тема змінюється одразу
  let lastSwitch = null;
  themeButton.addEventListener('click', () => {
    if (!document.startViewTransition || root.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      toggleTheme();
      return;
    }
    page.classList.add('theme-switch');
    const transition = document.startViewTransition(toggleTheme);
    lastSwitch = transition;
    // Повторне натискання скасовує попередній перехід: це очікувано
    transition.ready.catch(() => {});
    transition.finished.finally(() => {
      if (lastSwitch === transition) page.classList.remove('theme-switch');
    });
  });
  showTheme();

  // ---------- Анімації ----------
  const reducedQuery = root.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => reducedQuery.matches;

  const observer = 'IntersectionObserver' in root
    ? new IntersectionObserver((entries) => {
      let order = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        // Елементи, що з'явилися разом, виходять по черзі
        entry.target.style.setProperty('--i', String(order++));
        entry.target.classList.add('reveal-in');
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.12 })
    : null;

  // Ховає елементи лише тоді, коли точно є чим показати їх назад
  function reveal(nodes) {
    if (!observer || reduced()) return;
    for (const node of nodes) {
      node.classList.add('reveal');
      node.addEventListener('animationend', function done(event) {
        if (event.target !== node) return;
        node.classList.remove('reveal', 'reveal-in');
        node.removeEventListener('animationend', done);
      });
      observer.observe(node);
    }
  }

  // Плавно «докручує» число від попереднього значення до нового
  const running = new WeakMap();
  function countTo(node, target, format) {
    const state = running.get(node) || {};
    cancelAnimationFrame(state.frame);
    const start = state.value ?? target;
    if (reduced() || start === target) {
      running.set(node, { value: target });
      node.textContent = format(target);
      return;
    }
    const began = performance.now();
    function tick(now) {
      const part = Math.min(1, Math.max(0, (now - began) / 450));
      const value = part === 1 ? target : Math.round((start + (target - start) * (1 - (1 - part) ** 3)) / 10) * 10;
      node.textContent = format(value);
      running.set(node, { value, frame: part < 1 ? requestAnimationFrame(tick) : 0 });
    }
    running.set(node, { value: start, frame: requestAnimationFrame(tick) });
  }

  root.Motion = { reduced, reveal, countTo };
  reveal(document.querySelectorAll('[data-reveal]'));
})(this);
