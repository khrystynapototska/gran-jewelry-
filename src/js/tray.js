/* Спільне для головної й каталогу: завантаження data.json, обране та картка прикраси. */
(function (root) {
  'use strict';

  const { METALS, STONES, formatMoney, ringToQuery, DEFAULT_RING } = root.Logic;
  const KEY = 'gran-favorites';

  function readFavorites() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : [];
    } catch {
      return [];
    }
  }

  let favorites = readFavorites();

  function toggleFavorite(id) {
    favorites = favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id];
    try {
      localStorage.setItem(KEY, JSON.stringify(favorites));
    } catch { /* обране діятиме до перезавантаження сторінки */ }
  }

  async function loadProducts() {
    const response = await fetch('data/products.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function link(className, href, text) {
    const node = el('a', className, text);
    node.href = href;
    return node;
  }

  // Фото прикраси: на вузьких картках браузер бере менший файл
  function photo(product) {
    const img = el('img');
    img.alt = product.name;
    img.width = 480;
    img.height = 480;
    img.loading = 'lazy';
    img.sizes = '(min-width: 1024px) 260px, (min-width: 640px) 45vw, 90vw';
    const base = `images/products/${encodeURIComponent(product.id)}`;
    img.srcset = `${base}-small.webp 480w, ${base}.webp 800w`;
    img.src = `${base}-small.webp`;
    return img;
  }

  // Відділення лотка з однією прикрасою
  function card(product, onFavorite, headingTag = 'h3') {
    const item = el('li');
    const heart = el('button', 'fav');
    heart.type = 'button';
    heart.setAttribute('aria-label', `В обране: ${product.name}`);
    const showHeart = () => {
      const saved = favorites.includes(product.id);
      heart.setAttribute('aria-pressed', String(saved));
      heart.textContent = saved ? '♥' : '♡';
    };
    heart.addEventListener('click', () => {
      toggleFavorite(product.id);
      showHeart();
      heart.classList.remove('pop');
      void heart.offsetWidth; // щоб анімація почалася знову
      heart.classList.add('pop');
      onFavorite?.();
    });
    showHeart();

    const art = el('div', 'tray-art cut');
    art.append(photo(product));

    const stone = product.stone === 'none' ? 'без каменя' : STONES[product.stone].name.toLowerCase();
    const actions = el('div', 'mt-auto flex flex-wrap items-center justify-between gap-2 pt-4');
    actions.append(link('btn btn-line', `order.html?product=${encodeURIComponent(product.id)}`, 'Замовити'));
    if (product.type === 'ring') {
      const query = ringToQuery({ ...DEFAULT_RING, ...product, engraving: '' });
      actions.append(link('text-link', `constructor.html?${query}`, 'Змінити'));
    }

    item.append(
      heart,
      art,
      el(headingTag, 'tray-name', product.name),
      el('p', 'mt-1 text-sm text-ink/70', `${METALS[product.metal].name}, ${stone}`),
      el('p', 'mt-2 text-ink/85', product.description),
      el('p', 'mt-3 text-xl font-semibold text-accent', formatMoney(product.price)),
      actions
    );
    return item;
  }

  root.Tray = { loadProducts, card, photo, el, favorites: () => favorites };
})(this);
