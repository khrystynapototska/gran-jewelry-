/* Форма консультації: маска телефону, перевірки з logic.js, перенесений вибір. */
(function () {
  'use strict';

  const { formatPhone, validateOrder, orderPrefill, METALS } = window.Logic;

  const form = document.getElementById('order-form');
  const phone = form.elements.phone;
  const dialog = document.getElementById('success');
  const FIELDS = ['name', 'phone', 'email', 'consent'];
  let submitted = false;

  const readForm = () => ({
    name: form.elements.name.value,
    phone: phone.value,
    email: form.elements.email.value,
    consent: form.elements.consent.checked
  });

  function showError(field, message) {
    form.elements[field].setAttribute('aria-invalid', String(Boolean(message)));
    document.getElementById(`${field}-error`).textContent = message || '';
  }

  // ---------- Маска телефону ----------
  // Курсор лишається після тієї самої кількості цифр, що й до форматування
  function applyMask() {
    const before = phone.value;
    const caret = phone.selectionStart ?? before.length;
    const formatted = formatPhone(before);
    if (formatted === before) return;
    const atEnd = caret >= before.length;
    const digitsBefore = before.slice(0, caret).replace(/\D/g, '').length;
    phone.value = formatted;
    if (atEnd) return;
    let position = 0;
    for (let seen = 0; position < formatted.length && seen < digitsBefore; position += 1) {
      if (/\d/.test(formatted[position])) seen += 1;
    }
    phone.setSelectionRange(position, position);
  }
  phone.addEventListener('input', applyMask);
  phone.addEventListener('focus', () => { if (!phone.value) phone.value = '+380 '; });
  phone.addEventListener('blur', () => { if (phone.value.trim() === '+380') phone.value = ''; });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submitted = true;
    const errors = validateOrder(readForm());
    FIELDS.forEach((field) => showError(field, errors[field]));
    const firstInvalid = FIELDS.find((field) => errors[field]);
    if (firstInvalid) {
      form.elements[firstInvalid].focus();
      return;
    }
    // textContent не виконує HTML, тому введене ім'я безпечно показувати
    document.getElementById('success-text').textContent =
      `Дякуємо, ${form.elements.name.value.trim()}! Усі поля заповнено правильно. Це демонстрація, тому заявку нікуди не надіслано.`;
    dialog.showModal();
    form.reset();
    submitted = false;
  });

  // Після першої спроби помилки зникають одразу під час виправлення
  form.addEventListener('input', (event) => {
    const field = event.target.name;
    if (submitted && FIELDS.includes(field)) showError(field, validateOrder(readForm())[field]);
  });

  document.getElementById('order-submit').disabled = false;

  // ---------- Вибір, переданий з інших сторінок ----------
  function showChoice(prefill) {
    if (!prefill) return;
    form.elements.comment.value = prefill.comment;
    form.elements.comment.defaultValue = prefill.comment; // лишається після form.reset()
    document.getElementById('choice-text').textContent = prefill.comment;

    const art = document.getElementById('choice-art');
    if (prefill.product) {
      const img = document.createElement('img');
      img.className = 'cut mt-4 aspect-square w-full object-cover';
      img.width = 480;
      img.height = 480;
      img.alt = prefill.product.name;
      img.src = `images/products/${encodeURIComponent(prefill.product.id)}-small.webp`;
      art.replaceChildren(img);
    } else if (prefill.ring && Object.hasOwn(METALS, prefill.ring.metal)) {
      // Для власної каблучки фото немає: показуємо ескіз
      art.innerHTML = window.Draw.piece({ ...prefill.ring, type: 'ring', uid: 'choice' });
    }
  }

  const { search } = window.location;
  if (new URLSearchParams(search).has('product')) {
    // Назву й ціну беремо тільки з нашого каталогу, а не з адреси
    fetch('data/products.json')
      .then((response) => (response.ok ? response.json() : []))
      .then((products) => showChoice(orderPrefill(search, products)))
      .catch(() => {
        document.getElementById('choice-text').textContent = 'Не вдалося завантажити дані прикраси. Напишіть її назву в коментарі.';
      });
  } else {
    showChoice(orderPrefill(search));
  }
})();
