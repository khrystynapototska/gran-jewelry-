/* Каталог: дані з data/products.json, фільтри та обране. */
(function () {
  'use strict';

  const { filterProducts, formatMoney } = window.Logic;
  const { loadProducts, card, el, favorites } = window.Tray;

  const form = document.getElementById('filters');
  const list = document.getElementById('products');
  const status = document.getElementById('status');
  const favoriteCount = document.getElementById('favorite-count');
  let products = [];

  function readFilters() {
    return {
      type: form.elements.type.value,
      metal: form.elements.metal.value,
      sort: form.elements.sort.value,
      maxPrice: Number(form.elements.price.value),
      onlyFavorites: form.elements.onlyFavorites.checked,
      favorites: favorites()
    };
  }

  // Плавна перестановка там, де браузер це вміє
  function swap(animate, change) {
    if (!animate || !document.startViewTransition || window.Motion.reduced()) {
      change();
      return;
    }
    // Наступна зміна фільтра скасовує попередню анімацію: це очікувано, а не помилка
    document.startViewTransition(change).ready.catch(() => {});
  }

  function render(animate = false) {
    const filters = readFilters();
    document.getElementById('price-out').textContent = formatMoney(filters.maxPrice);
    favoriteCount.textContent = favorites().length;

    const shown = filterProducts(products, filters);
    status.textContent = `Знайдено прикрас: ${shown.length}.`;
    let items;
    if (shown.length) {
      items = shown.map((product) => {
        const item = card(product, onFavorite);
        item.style.viewTransitionName = `card-${product.id}`;
        return item;
      });
    } else {
      const hint = filters.onlyFavorites && !favorites().length
        ? 'В обраному поки порожньо. Зніміть позначку «Тільки обране» й натисніть на серце біля прикраси.'
        : 'За цими умовами нічого немає. Підніміть межу ціни або скиньте фільтри.';
      items = [el('li', 'tray-note', hint)];
    }
    swap(animate, () => list.replaceChildren(...items));
    return items;
  }

  // Лоток перемальовується лише тоді, коли показано тільки обране: інакше фокус лишається на серці
  function onFavorite() {
    favoriteCount.textContent = favorites().length;
    if (form.elements.onlyFavorites.checked) {
      render();
      form.elements.onlyFavorites.focus();
    }
  }

  form.addEventListener('submit', (event) => event.preventDefault());
  document.getElementById('reset-filters').addEventListener('click', () => {
    form.reset();
    render(true);
  });

  loadProducts()
    .then((data) => {
      products = data;
      // Під час руху повзунка без анімації, щоб картки не смикалися
      form.addEventListener('input', (event) => render(event.target.type !== 'range'));
      window.Motion.reveal(render());
    })
    .catch(() => {
      status.textContent = 'Не вдалося завантажити каталог. Перевірте з’єднання та оновіть сторінку.';
    });
})();
