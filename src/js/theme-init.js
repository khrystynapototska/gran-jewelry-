/* Застосовує збережену тему ще до показу сторінки. Типова тема світла. */
(function () {
  'use strict';
  try {
    if (localStorage.getItem('gran-mode') === 'dark') document.documentElement.dataset.theme = 'dark';
  } catch { /* сховище недоступне: лишається світла тема */ }
})();
