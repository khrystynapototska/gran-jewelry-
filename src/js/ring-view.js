/* Керування 3D-каблучкою: обертання, ракурси, наближення та кадри анімації. */
(function () {
  'use strict';

  const { reduced } = window.Motion;

  // [оберт навколо вертикалі, нахил до глядача, наближення]
  const VIEWS = {
    start: [-0.55, 0.38, 1],
    front: [0, 0.06, 1],
    side: [Math.PI / 2, 0.1, 1],
    top: [0, 1.48, 1.15],
    text: [0, 0.98, 1.42] // дивимося крізь кільце на внутрішній бік навпроти каменя
  };
  const PITCH_LIMIT = 1.5;
  const ZOOM = { min: 0.75, max: 2 };
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  // Повертає { show(ring), view(name) } або null, якщо 3D намалювати нічим
  function mount() {
    const box = document.getElementById('ring-3d');
    const canvas = document.getElementById('ring-canvas');
    let model = window.Ring3D.create(canvas);
    if (!model) return null;
    box.hidden = false;

    const spinButton = document.getElementById('ring-spin');
    const viewButtons = [...document.querySelectorAll('.ring-view')];
    const [yaw, pitch, zoom] = VIEWS.start;
    const aim = { yaw, pitch, zoom };
    const now = { yaw, pitch, zoom };
    let spinning = !reduced();
    let visible = true;
    let frame = 0;
    let last = 0;
    let popStart = 0;
    let quality = 1;
    let slowFrames = 0;
    let current = null;
    let dragging = null;

    function paintSpinButton() {
      spinButton.setAttribute('aria-pressed', String(!spinning));
      spinButton.setAttribute('aria-label', spinning ? 'Зупинити обертання' : 'Запустити обертання');
      spinButton.hidden = reduced();
    }

    function tick(time) {
      frame = 0;
      if (!visible || !current) return;
      const passed = last ? Math.min(100, time - last) : 16;
      last = time;
      if (spinning && !dragging) aim.yaw += passed * 0.00045;
      const follow = reduced() ? 1 : 1 - 0.85 ** (passed / 16);
      for (const key of ['yaw', 'pitch', 'zoom']) now[key] += (aim[key] - now[key]) * follow;
      const grow = popStart ? Math.min(1, (time - popStart) / 450) : 1;
      if (grow === 1) popStart = 0;
      // Камінь «виростає» з легким перельотом
      const pop = 0.4 + 0.6 * (1 + 2.4 * (grow - 1) ** 3 + 1.4 * (grow - 1) ** 2);
      model.render({ ...now, pop: grow === 1 ? 1 : pop, quality });
      // Якщо відеокарта не встигає, модель малюється трохи менш чітко
      slowFrames = passed > 40 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames > 20 && quality > 0.5) {
        quality -= 0.25;
        slowFrames = 0;
      }
      const moving = ['yaw', 'pitch', 'zoom'].some((key) => Math.abs(aim[key] - now[key]) > 0.001);
      // Нерухома модель не перемальовується: батарея й відеокарта відпочивають
      if (moving || popStart || (spinning && !dragging)) frame = requestAnimationFrame(tick);
      else last = 0;
    }
    const wake = () => { if (!frame && visible && current) frame = requestAnimationFrame(tick); };

    function stopSpin() {
      if (!spinning) return;
      spinning = false;
      paintSpinButton();
    }
    const unmark = () => viewButtons.forEach((button) => button.setAttribute('aria-pressed', 'false'));

    function view(name) {
      stopSpin();
      const [nextYaw, nextPitch, nextZoom] = VIEWS[name];
      // Повертаємося найкоротшим шляхом, а не розкручуємо всі накопичені оберти
      const turns = Math.round((now.yaw - nextYaw) / (Math.PI * 2));
      aim.yaw = nextYaw + turns * Math.PI * 2;
      aim.pitch = nextPitch;
      aim.zoom = nextZoom;
      viewButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === name)));
      wake();
    }

    function turn(dYaw, dPitch) {
      stopSpin();
      unmark();
      aim.yaw += dYaw;
      aim.pitch = clamp(aim.pitch + dPitch, -PITCH_LIMIT, PITCH_LIMIT);
      wake();
    }

    function magnify(step) {
      aim.zoom = clamp(aim.zoom * (step > 0 ? 1.2 : 1 / 1.2), ZOOM.min, ZOOM.max);
      wake();
    }

    canvas.addEventListener('pointerdown', (event) => {
      dragging = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      const [dx, dy] = [event.clientX - dragging.x, event.clientY - dragging.y];
      dragging = { x: event.clientX, y: event.clientY };
      if (dx || dy) turn(dx * 0.011, dy * 0.009);
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(name, () => {
        dragging = null;
        wake();
      });
    }

    const keys = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.16], ArrowDown: [0, 0.16] };
    canvas.addEventListener('keydown', (event) => {
      if (keys[event.key]) turn(...keys[event.key]);
      else if (event.key === '+' || event.key === '=') magnify(1);
      else if (event.key === '-') magnify(-1);
      else return;
      event.preventDefault();
    });

    viewButtons.forEach((button) => button.addEventListener('click', () => view(button.dataset.view)));
    document.querySelectorAll('.ring-zoom').forEach((button) =>
      button.addEventListener('click', () => magnify(Number(button.dataset.zoom))));
    spinButton.addEventListener('click', () => {
      spinning = !spinning;
      if (spinning) {
        unmark();
        aim.pitch = VIEWS.start[1];
        aim.zoom = 1;
      }
      paintSpinButton();
      wake();
    });
    paintSpinButton();

    new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      last = 0;
      wake();
    }).observe(canvas);
    new ResizeObserver(() => wake()).observe(canvas);

    canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => {
      model = window.Ring3D.create(canvas);
      if (model && current) model.setRing(current);
      wake();
    });
    document.fonts?.load('40px Forum').then(() => {
      model.redrawText();
      wake();
    }).catch(() => { /* лишиться запасний шрифт */ });

    function show(ring) {
      if (current && (current.stone !== ring.stone || current.shape !== ring.shape)) popStart = performance.now();
      current = ring;
      model.setRing(ring);
      wake();
    }

    return { show, view };
  }

  window.RingView = { mount };
})();
