/* Керування 3D-моделлю в конструкторі: обертання, ракурси, наближення та кадри анімації. */
(function () {
  'use strict';

  const { reduced } = window.Motion;

  // [оберт навколо вертикалі, нахил до глядача, наближення, наведення на напис]
  const VIEWS = {
    ring: {
      start: [-0.55, 0.38, 1],
      front: [0, 0.06, 1],
      side: [Math.PI / 2, 0.1, 1],
      top: [0, 1.48, 1.15],
      text: [0, 0.98, 1.42] // дивимося крізь кільце на внутрішній бік навпроти каменя
    },
    earrings: { start: [-0.35, 0.14, 1], front: [0, 0.04, 1], side: [Math.PI / 2, 0.06, 1], top: [0, 1.3, 1] },
    pendant: { start: [-0.35, 0.12, 1], front: [0, 0.03, 1], side: [Math.PI / 2, 0.06, 1], top: [0, 1.3, 1], text: [0, 0.03, 1.9, 1] },
    bracelet: { start: [-0.5, 0.62, 1], front: [0, 0.2, 1], side: [Math.PI / 2, 0.2, 1], top: [0, 1.48, 0.9], text: [0, 0.14, 1.75, 1] }
  };
  // Пласкі прикраси не крутяться по колу, а похитуються, щоб лишатися обличчям до глядача
  const SWAYS = new Set(['earrings', 'pendant']);
  const KEYS = ['yaw', 'pitch', 'zoom', 'focus'];
  const PITCH_LIMIT = 1.5;
  const ZOOM = { min: 0.75, max: 2.4 };
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  // Повертає { show(design), view(name) } або null, якщо 3D намалювати нічим
  function mount() {
    const box = document.getElementById('ring-3d');
    const canvas = document.getElementById('ring-canvas');
    let model = window.Ring3D.create(canvas);
    if (!model) return null;
    box.hidden = false;

    const spinButton = document.getElementById('ring-spin');
    const viewButtons = [...document.querySelectorAll('.ring-view')];
    const [yaw, pitch, zoom] = VIEWS.ring.start;
    const aim = { yaw, pitch, zoom, focus: 0 };
    const now = { yaw, pitch, zoom, focus: 0 };
    let type = 'ring';
    let phase = -0.5;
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
      if (spinning && !dragging) {
        if (SWAYS.has(type)) {
          phase += passed * 0.0007;
          aim.yaw = Math.round(now.yaw / (Math.PI * 2)) * Math.PI * 2 + Math.sin(phase) * 0.6;
        } else {
          aim.yaw += passed * 0.00045;
        }
      }
      const follow = reduced() ? 1 : 1 - 0.85 ** (passed / 16);
      for (const key of KEYS) now[key] += (aim[key] - now[key]) * follow;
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
      const moving = KEYS.some((key) => Math.abs(aim[key] - now[key]) > 0.001);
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

    function moveTo(name) {
      const [nextYaw, nextPitch, nextZoom, nextFocus = 0] = VIEWS[type][name];
      // Повертаємося найкоротшим шляхом, а не розкручуємо всі накопичені оберти
      const turns = Math.round((now.yaw - nextYaw) / (Math.PI * 2));
      Object.assign(aim, { yaw: nextYaw + turns * Math.PI * 2, pitch: nextPitch, zoom: nextZoom, focus: nextFocus });
    }

    function view(name) {
      if (!VIEWS[type][name]) return;
      stopSpin();
      moveTo(name);
      viewButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === name)));
      wake();
    }

    function turn(dYaw, dPitch) {
      stopSpin();
      unmark();
      aim.focus = 0;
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
        Object.assign(aim, { pitch: VIEWS[type].start[1], zoom: 1, focus: 0 });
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
      if (model && current) model.setScene(current.scene, current.style);
      wake();
    });
    document.fonts?.load('40px Forum').then(() => {
      model.redrawText();
      wake();
    }).catch(() => { /* лишиться запасний шрифт */ });

    function show(design) {
      const { canEngrave, cleanEngraving } = window.Logic;
      const engravable = canEngrave(design);
      const before = current?.design;
      if (before && ['type', 'stone', 'shape', 'style', 'mount'].some((key) => before[key] !== design[key])) popStart = performance.now();
      if (type !== design.type) {
        // Новий вид прикраси показується зі свого початкового ракурсу
        type = design.type;
        unmark();
        moveTo('start');
      } else if (!engravable && aim.focus) {
        unmark();
        moveTo('start');
      }
      viewButtons.forEach((button) => {
        if (button.dataset.view === 'text') button.hidden = !engravable;
      });
      const next = {
        design,
        scene: window.Jewels3D.scene(design),
        style: { metal: design.metal, stone: design.stone, finish: design.finish, text: engravable ? cleanEngraving(design.engraving).trim() : '' }
      };
      current = next;
      model.setScene(next.scene, next.style);
      wake();
    }

    return { show, view };
  }

  window.RingView = { mount };
})();
