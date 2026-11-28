/*
 * Тривимірні сцени конструктора: з чого складається каблучка, сережки, підвіска й браслет.
 * Усі розміри в міліметрах: камера дивиться вздовж осі Z, вісь Y — угору.
 * Сцена — це одна сітка металу, перелік каменів і місце для гравіювання; малює її ring3d.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./ring3d.js'), require('./gem3d.js'));
  else root.Jewels3D = factory(root.Ring3D, root.Gem3D);
})(this, function (Ring3D, Gem3D) {
  'use strict';

  const { bandMesh, settingMesh, haloSpots, HALO, addTube, girdleRadius, GEM_SCALE, GEM_LIFT, THICKNESS } = Ring3D;

  // Як повернути камінь: рядки матриці «координати огранки → координати прикраси»
  const UP = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // Майданчик дивиться на глядача й нахилений угору на кут lift
  const facing = (lift = 0) => [[1, 0, 0], [0, Math.sin(lift), -Math.cos(lift)], [0, Math.cos(lift), Math.sin(lift)]];

  const apply = (matrix, v) => matrix.map((line) => line[0] * v[0] + line[1] * v[1] + line[2] * v[2]);
  const unit = (v) => {
    const length = Math.hypot(...v) || 1;
    return v.map((value) => value / length);
  };
  const emptyMesh = () => ({ positions: [], normals: [], uvs: [], indices: [] });

  // Додає частину в спільну сітку: збільшує, повертає й переносить на місце
  function merge(target, source, { offset = [0, 0, 0], scale = 1, place = UP } = {}) {
    const start = target.positions.length / 3;
    for (let i = 0; i < source.positions.length; i += 3) {
      const point = apply(place, source.positions.slice(i, i + 3));
      target.positions.push(...point.map((value, k) => value * scale + offset[k]));
      target.normals.push(...apply(place, source.normals.slice(i, i + 3)));
      target.uvs.push(...(source.uvs ? source.uvs.slice(i, i + 3) : [0, 0, 0]));
    }
    for (const index of source.indices) target.indices.push(start + index);
    return target;
  }

  // Дріт одразу в спільну сітку
  function wire(target, controls, radius, options) {
    const part = { positions: [], normals: [], indices: [] };
    addTube(part, controls, radius, options);
    merge(target, part);
  }

  // Кільце з дроту: u та v — два взаємно перпендикулярні напрямки його площини
  function hoop(target, center, u, v, [ru, rv], radius, detail) {
    const controls = Array.from({ length: 12 }, (_, i) => {
      const angle = (i / 12) * Math.PI * 2;
      return center.map((value, k) => value + u[k] * Math.cos(angle) * ru + v[k] * Math.sin(angle) * rv);
    });
    wire(target, controls, radius, { closed: true, pieces: 4, sides: 12, ...detail });
  }

  // Тіло обертання. profile — точки [радіус, висота] згори донизу
  function lathe(profile, steps = 48) {
    const mesh = { positions: [], normals: [], indices: [] };
    profile.forEach(([r, h], j) => {
      const [r0, h0] = profile[Math.max(0, j - 1)];
      const [r1, h1] = profile[Math.min(profile.length - 1, j + 1)];
      const [nr, nh] = unit([h0 - h1, r1 - r0]);
      for (let i = 0; i <= steps; i += 1) {
        const angle = (i / steps) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        mesh.positions.push(r * cos, h, r * sin);
        mesh.normals.push(nr * cos, nh, nr * sin);
      }
    });
    const row = steps + 1;
    for (let j = 0; j < profile.length - 1; j += 1) {
      for (let i = 0; i < steps; i += 1) {
        const a = j * row + i;
        mesh.indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
      }
    }
    return mesh;
  }

  const ball = (radius, rows = 32, columns = 48) => lathe(Array.from({ length: rows + 1 }, (_, j) => {
    const angle = (j / rows) * Math.PI;
    return [radius * Math.sin(angle), radius * Math.cos(angle)];
  }), columns);

  // Крапля: гострий верх і круглий низ
  const teardrop = () => lathe(Array.from({ length: 41 }, (_, j) => {
    const angle = (j / 40) * Math.PI;
    return [6 * Math.sin(angle) * ((1 - Math.cos(angle)) / 2) ** 0.9, -5.6 * (1 - Math.cos(angle))];
  }));

  // Пластина з заокругленим бортиком. Передній бік ледь опуклий і приймає гравіювання.
  // outline(k, out) — точка контуру: k від 0 до 1 по колу, out — відступ назовні в мм
  function plaque(outline, half, depth) {
    const steps = 96;
    const mesh = emptyMesh();
    const bevel = depth * 0.8;
    const row = steps + 1;
    const stitch = (start, rings) => {
      for (let j = 0; j < rings - 1; j += 1) {
        for (let i = 0; i < steps; i += 1) {
          const a = start + j * row + i;
          mesh.indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
        }
      }
    };
    // Обидві поверхні — вкладені контури від середини до краю
    for (const side of [1, -1]) {
      const start = mesh.positions.length / 3;
      const rings = 10;
      for (let j = 0; j < rings; j += 1) {
        const share = j / (rings - 1);
        for (let i = 0; i <= steps; i += 1) {
          const [x, y] = outline(i / steps, 0).map((value) => value * share);
          mesh.positions.push(x, y, side * (depth + (side > 0 ? 0.22 * (1 - share * share) : 0)));
          mesh.normals.push(...unit([x * 0.012, y * 0.03, side]));
          if (side > 0) mesh.uvs.push(0.5 + x / (2 * half[0]), 0.5 - y / (2 * half[1]), 2);
          else mesh.uvs.push(0, 0, 0);
        }
      }
      stitch(start, rings);
    }
    // Бортик: півколо між передом і задом
    const start = mesh.positions.length / 3;
    const turns = 12;
    for (let j = 0; j <= turns; j += 1) {
      const angle = (j / turns) * Math.PI;
      for (let i = 0; i <= steps; i += 1) {
        const [x, y] = outline(i / steps, bevel * Math.sin(angle));
        const [ex, ey] = outline(i / steps, 0);
        const [ox, oy] = outline(i / steps, 1);
        const [nx, ny] = unit([ox - ex, oy - ey]);
        mesh.positions.push(x, y, depth * Math.cos(angle));
        mesh.normals.push(nx * Math.sin(angle), ny * Math.sin(angle), Math.cos(angle));
        mesh.uvs.push(0, 0, 0);
      }
    }
    stitch(start, turns + 1);
    return mesh;
  }

  const circle = (radius) => (k, out) => {
    const angle = k * Math.PI * 2;
    return [Math.cos(angle) * (radius + out), Math.sin(angle) * (radius + out)];
  };
  // Прямокутник із круглими кутами
  const rounded = (hw, hh, corner) => (k, out) => {
    const angle = k * Math.PI * 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return [
      Math.sign(Math.round(cos * 1e6)) * (hw - corner) + cos * (corner + out),
      Math.sign(Math.round(sin * 1e6)) * (hh - corner) + sin * (corner + out)
    ];
  };

  const crossed = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // Іде вздовж ламаної й викликає place у точках; place повертає відстань до наступної
  function walk(path, first, side, place) {
    let next = first;
    let covered = 0;
    let count = 0;
    for (let i = 1; i < path.length; i += 1) {
      const from = path[i - 1];
      const step = path[i].map((value, k) => value - from[k]);
      const distance = Math.hypot(...step);
      const along = unit(step);
      while (next <= covered + distance) {
        const share = (next - covered) / distance;
        const center = from.map((value, k) => value + step[k] * share);
        const flat = unit(side(center, along));
        next += place({ center, along, flat, upright: crossed(along, flat), count, at: next });
        count += 1;
      }
      covered += distance;
    }
    return count;
  }

  // Ланцюжок уздовж кривої. width — ширина плетіння в мм, side — напрямок «упоперек» у площині прикраси
  function chain(mesh, path, { weave = 'anchor', width, side }) {
    const detail = { pieces: 2, sides: 8 };
    if (weave === 'bead') {
      const bead = ball(width * 0.42, 12, 14);
      wire(mesh, path.filter((_, i) => i % 3 === 0), width * 0.13, { pieces: 2, sides: 6 });
      return walk(path, width * 0.45, side, ({ center }) => {
        merge(mesh, bead, { offset: center });
        return width * 0.9;
      });
    }
    if (weave === 'rope') {
      // Два пасма, перекручені одне навколо одного
      const strands = [[], []];
      const step = width * 0.2;
      const count = walk(path, 0, side, ({ center, flat, upright, at }) => {
        strands.forEach((strand, s) => {
          const turn = (at / (width * 2.1)) * Math.PI * 2 + s * Math.PI;
          strand.push(center.map((value, k) => value + (flat[k] * Math.cos(turn) + upright[k] * Math.sin(turn)) * width * 0.23));
        });
        return step;
      });
      for (const strand of strands) wire(mesh, strand, width * 0.24, { pieces: 2, sides: 8, round: true });
      return count;
    }
    const thread = width * (weave === 'curb' ? 0.22 : 0.19);
    // [довжина, ширина] ланки з номером i; у «фігаро» після трьох коротких одна довга
    const size = (i) => {
      if (weave === 'rolo') return [width * 1.08, width];
      if (weave === 'curb') return [width * 1.4, width];
      if (weave === 'figaro') return [width * (i % 4 === 3 ? 2.5 : 1.2), width];
      return [width * 1.67, width];
    };
    return walk(path, size(0)[0] / 2, side, ({ center, along, flat, upright, count }) => {
      const [length, wide] = size(count);
      let across = count % 2 ? upright : flat;
      if (weave === 'curb') {
        // Панцирні ланки скручені: лежать пласко, нахиляючись по черзі в різні боки
        const lean = count % 2 ? 0.62 : -0.62;
        across = flat.map((value, k) => value * Math.cos(lean) + upright[k] * Math.sin(lean));
      }
      hoop(mesh, center, along, across, [length / 2, wide / 2], thread, detail);
      if (weave === 'curb') return length * 0.55;
      return (length + size(count + 1)[0]) / 2 - thread * 2.5;
    });
  }

  // Камінь і оправа навколо нього
  function setStone(scene, { shape, mount = 'prong4' }, base, center, place) {
    const scale = base * (GEM_SCALE[shape] / GEM_SCALE.round);
    merge(scene.metal, settingMesh(shape, mount), { offset: center, scale, place });
    scene.gems.push({ shape, center, scale, place });
    if (mount === 'halo') {
      for (const spot of haloSpots(shape)) {
        const at = apply(place, spot).map((value, k) => value * scale + center[k]);
        scene.gems.push({ shape: 'round', stone: 'zirconia', center: at, scale: HALO.size * scale, place });
      }
    }
    return scale;
  }
  // Наскільки оправа виступає за поясок, в одиницях огранки
  const MOUNT_EDGE = { prong4: 0.12, prong6: 0.12, bezel: 0.14, halo: 0.45 };
  // Від центра до краю каменя разом з оправою; azimuth: -90° — верх, 0° — правий бік
  const reachTo = ({ shape, mount = 'prong4' }, scale, degrees) => {
    const radius = girdleRadius(Gem3D.gemPlanes(shape), (degrees * Math.PI) / 180);
    return (radius * (mount === 'bezel' ? 1.12 : 1) + (mount === 'bezel' ? 0 : MOUNT_EDGE[mount] - 0.1)) * scale;
  };

  // ---------- Форми медальйона ----------
  const heart = (k, out) => {
    // Класична крива-серце, зменшена до ширини близько 17 мм
    const at = (part) => {
      const t = part * Math.PI * 2 + Math.PI / 2;
      return [16 * Math.sin(t) ** 3 * 0.52, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) * 0.52];
    };
    const [x, y] = at(k);
    if (!out) return [x, y];
    const length = Math.hypot(x, y) || 1;
    return [x + (x / length) * out, y + (y / length) * out];
  };
  const ellipse = (rx, ry) => (k, out) => {
    const angle = k * Math.PI * 2;
    return [Math.cos(angle) * (rx + out), Math.sin(angle) * (ry + out)];
  };
  // top — відстань від центра до верхнього краю, face — місце під напис
  const MEDALS = {
    circle: { outline: circle(7.6), half: [7.6, 7.6], top: 7.6, face: { room: 0.84, letter: 2.6, lines: 2 } },
    oval: { outline: ellipse(6.4, 8.4), half: [6.4, 8.4], top: 8.4, face: { room: 0.82, letter: 2.5, lines: 2 } },
    tag: { outline: rounded(5.8, 9.4, 2.4), half: [5.8, 9.4], top: 9.4, face: { room: 0.84, letter: 2.4, lines: 2 } },
    heart: { outline: heart, half: [8.4, 8.4], top: 4.4, face: { room: 0.72, letter: 2.4, lines: 2 } }
  };

  // ---------- Кріплення сережок ----------
  // Плаский вигин позаду сережки: depth — відстань назад, y — висота. Площина трохи повернута
  const bend = (x) => (depth, y) => [x + depth * 0.72, y, -depth * 0.69];

  // Штифт позаду пусета й застібка: «метелик» або гайка на різьбі
  function post(scene, x, screw) {
    wire(scene.metal, [[x, 0, -2.4], [x, 0, -6], [x, 0, -11]], 0.45, { pieces: 4, round: true });
    if (!screw) {
      for (const lean of [-1, 1]) hoop(scene.metal, [x + lean * 1.3, 0, -8.6], [1, 0, 0], [0, 1, 0], [1.2, 1.5], 0.32);
      hoop(scene.metal, [x, 0, -8.6], [1, 0, 0], [0, 1, 0], [0.75, 0.75], 0.38);
      return;
    }
    const thread = Array.from({ length: 73 }, (_, i) => {
      const turn = (i / 12) * Math.PI * 2;
      return [x + Math.cos(turn) * 0.5, Math.sin(turn) * 0.5, -6.4 - i * 0.062];
    });
    wire(scene.metal, thread, 0.13, { pieces: 2, sides: 6 });
    // Шестигранна гайка з круглим фланцем
    const alongZ = [[1, 0, 0], [0, 0, -1], [0, 1, 0]];
    merge(scene.metal, lathe([[0, 1], [1.45, 1], [1.7, 0.7], [1.7, -0.7], [1.45, -1], [0, -1]], 6), { offset: [x, 0, -8.8], place: alongZ });
    merge(scene.metal, lathe([[0, 0.25], [2.1, 0.25], [2.2, 0], [2.1, -0.25], [0, -0.25]], 36), { offset: [x, 0, -7.6], place: alongZ });
  }

  // Підвішує камінь або металеву краплю так, щоб верх опинився на висоті top
  function charm(scene, design, x, top, base) {
    if (design.stone === 'none') {
      merge(scene.metal, teardrop(), { offset: [x, top + 0.4, 0] });
      return;
    }
    const scale = base * (GEM_SCALE[design.shape] / GEM_SCALE.round);
    setStone(scene, design, base, [x, top - reachTo(design, scale, -90), 0], facing());
  }

  const EARRINGS = {
    stud: { frame: [11.5, [0, 0, -2.5]], x: 7, make: studs(false) },
    screw: { frame: [11.5, [0, 0, -3]], x: 7, make: studs(true) },
    drop: {
      frame: [19, [0, 2.5, -1]],
      x: 8,
      make(scene, design, x) {
        const back = bend(x);
        wire(scene.metal, [back(0, 2.4), back(0, 7), back(0.1, 11), back(1.8, 14.4), back(4.8, 15), back(7, 12.6), back(7.4, 8), back(6.6, 5)], 0.38, { sides: 10, round: true });
        hoop(scene.metal, [x, 1.5, 0], [0, 1, 0], [0.7, 0, 0.71], [1.25, 1.05], 0.3);
        charm(scene, design, x, 0.2, 3.6);
      }
    },
    english: {
      frame: [18, [0, 2, -2.5]],
      x: 8.5,
      make(scene, design, x) {
        const back = bend(x);
        // Дужка йде вгору крізь вухо й опускається до шарніра
        wire(scene.metal, [back(0, 0.6), back(-0.1, 5), back(0.6, 9.6), back(3.2, 12), back(6.2, 11.2), back(7.8, 7.6), back(7.7, 3.4)], 0.42, { sides: 10 });
        // Важіль-замок: пружна петля від шарніра назад до передньої частини
        wire(scene.metal, [back(7.7, 3.4), back(6.1, 5.9), back(3.4, 5.2), back(0.4, 3.4), back(3.2, 3.1), back(6, 2.8)], 0.34, { closed: true, pieces: 8, sides: 10 });
        merge(scene.metal, ball(0.75, 12, 16), { offset: back(7.7, 3.4) });
        merge(scene.metal, ball(0.62, 12, 16), { offset: back(0, 2.1) });
        charm(scene, design, x, 0.4, 3.5);
      }
    },
    hoop: {
      frame: [18, [0, 1, 0]],
      x: 9.5,
      make(scene, design, x) {
        const aside = [0.62, 0, -0.78];
        const radius = 7.4;
        const middle = 6.4;
        hoop(scene.metal, [x, middle, 0], aside, [0, 1, 0], [radius, radius], 0.95, { pieces: 8, sides: 18 });
        // Муфта замка на задньому боці кільця
        const seam = (angle) => [x + aside[0] * Math.cos(angle) * radius, middle + Math.sin(angle) * radius, aside[2] * Math.cos(angle) * radius];
        wire(scene.metal, [seam(0.12), seam(0.26), seam(0.4)], 1.2, { sides: 18 });
        hoop(scene.metal, [x, middle - radius - 1.5, 0], [0, 1, 0], [0.7, 0, 0.71], [1.2, 1], 0.3);
        charm(scene, design, x, middle - radius - 2.7, 3.1);
      }
    },
    thread: {
      frame: [19, [0, 1, -1]],
      x: 7.5,
      make(scene, design, x) {
        const back = bend(x);
        // Тонкий ланцюжок проходить крізь вухо; позаду на ньому стрижень, щоб не вислизав
        const path = [[0, -0.6], [0, 4], [0, 9], [0.5, 12.2], [2.2, 13.6], [3.9, 12.2], [4.5, 9], [4.6, 4], [4.6, -1.5], [4.6, -5]]
          .map(([depth, y]) => back(depth, y));
        chain(scene.metal, path, { weave: 'anchor', width: 0.75, side: () => [0.72, 0, -0.69] });
        wire(scene.metal, [back(4.6, -5), back(4.6, -9), back(4.6, -13)], 0.34, { pieces: 4, round: true });
        hoop(scene.metal, [x, -0.8, 0], [0, 1, 0], [0.7, 0, 0.71], [0.75, 0.65], 0.24);
        charm(scene, design, x, -1.3, 3.2);
      }
    }
  };

  function studs(screw) {
    return (scene, design, x) => {
      if (design.stone === 'none') merge(scene.metal, ball(3.6), { offset: [x, 0, 0] });
      else setStone(scene, design, 3.3, [x, 0, 0], facing());
      post(scene, x, screw);
    };
  }

  // ---------- Застібка браслета ----------
  // Стоїть ззаду кола; повертає половину свого розміру вздовж ланцюжка
  function addClasp(scene, { clasp = 'lobster', width }, radius) {
    const at = [0, 0, -radius];
    const along = [1, 0, 0];
    const flat = [0, 0, 1];
    const thread = 0.24 + width * 0.09;
    if (clasp === 'toggle') {
      const ring = width * 0.8 + 1.6;
      hoop(scene.metal, [ring * 0.7, 0, -radius], along, flat, [ring, ring], thread + 0.2, { pieces: 8 });
      wire(scene.metal, [[-ring * 0.2, 0, -radius - ring * 1.25], [-ring * 0.2, 0, -radius], [-ring * 0.2, 0, -radius + ring * 1.25]], thread + 0.25, { round: true });
      hoop(scene.metal, [-ring * 0.75, 0, -radius], along, [0, 1, 0], [ring * 0.5, width * 0.45], thread);
      return ring * 1.7;
    }
    if (clasp === 'spring') {
      const ring = width * 0.65 + 1.5;
      hoop(scene.metal, at, along, [0, 1, 0], [ring, ring], thread + 0.3, { pieces: 8 });
      merge(scene.metal, ball(thread + 0.65, 12, 16), { offset: [0, ring + 0.4, -radius] });
      hoop(scene.metal, [ring + width * 0.5, 0, -radius], along, flat, [width * 0.65, width * 0.45], thread);
      return ring + width;
    }
    // Карабін: витягнута краплеподібна дужка з язичком і кільцем-вертлюгом
    const long = width * 1.1 + 2.4;
    const high = width * 0.5 + 1.1;
    const shape = [[-long, 0], [-long * 0.6, high * 0.75], [0, high], [long * 0.75, high * 0.8], [long, 0], [long * 0.55, -high * 0.8], [-long * 0.1, -high * 0.65], [-long * 0.65, -high * 0.5]];
    wire(scene.metal, shape.map(([u, v]) => [u, v, -radius]), thread + 0.35, { closed: true, pieces: 8, sides: 14 });
    wire(scene.metal, [[-long * 0.35, high * 0.2, -radius], [long * 0.25, high * 0.55, -radius], [long * 0.75, high * 0.75, -radius]], thread, { round: true });
    merge(scene.metal, ball(thread + 0.45, 12, 16), { offset: [-long * 0.3, high * 1.15, -radius] });
    hoop(scene.metal, [-long - width * 0.35, 0, -radius], along, [0, 1, 0], [width * 0.55, width * 0.55], thread);
    return long + width * 0.7;
  }

  const BUILDERS = {
    ring(scene, design) {
      merge(scene.metal, bandMesh(design.size, design.width, design.profile));
      scene.face = { kind: 'ring', along: Math.PI * design.size, across: design.width };
      scene.pivot = [0, 1.7, 0];
      if (design.stone !== 'none') {
        // Широка оправа трохи вища, щоб не врізатися в шинку
        const top = design.size / 2 + THICKNESS + GEM_LIFT * (GEM_SCALE[design.shape] / GEM_SCALE.round);
        setStone(scene, design, GEM_SCALE.round, [0, top, 0], UP);
      }
    },

    earrings(scene, design) {
      const kind = EARRINGS[design.style];
      [scene.half, scene.pivot] = kind.frame;
      // На великих гладких кульках і краплях смуги відбиття виглядали б малюнком
      if (design.stone === 'none') scene.stripes = 0;
      for (const side of [-1, 1]) kind.make(scene, design, side * kind.x);
    },

    pendant(scene, design) {
      scene.half = 20;
      scene.pivot = [0, 0, 0];
      let top;
      if (design.stone === 'none') {
        const medal = MEDALS[design.medal || 'circle'];
        const center = [0, -0.6 - medal.top, 0];
        merge(scene.metal, plaque(medal.outline, medal.half, 0.75), { offset: center });
        top = center[1] + medal.top + 0.4;
        scene.face = { kind: 'flat', along: medal.half[0] * 2, across: medal.half[1] * 2, ...medal.face };
        scene.textPivot = center;
        // Медальйон довший за камінь: камера опускається, щоб його низ не обрізався
        scene.pivot = [0, -2.2, 0];
        scene.stripes = 0.2;
      } else {
        const scale = 4.4 * (GEM_SCALE[design.shape] / GEM_SCALE.round);
        setStone(scene, design, 4.4, [0, -6.4, 0], facing());
        top = -6.4 + reachTo(design, scale, -90);
      }
      // Вушко, крізь яке проходить ланцюжок
      const bail = top + 1.5;
      hoop(scene.metal, [0, bail, 0], [0, 1, 0], [0, 0, 1], [1.9, 1.15], 0.42);
      // Довший ланцюжок спускається крутіше
      const spread = 21 - (design.chain - 40) * 0.5;
      for (const side of [-1, 1]) {
        const path = Array.from({ length: 61 }, (_, i) => {
          const t = i / 60;
          return [side * spread * t ** 0.85, bail + 0.7 + (30 - bail) * t ** 1.3, 0];
        });
        chain(scene.metal, path, { weave: design.link, width: 1.5, side: (center, along) => [-along[1], along[0], 0] });
      }
    },

    bracelet(scene, design) {
      const { width } = design;
      const radius = (design.length * 10) / (Math.PI * 2);
      scene.half = 36;
      scene.pivot = [0, 0, 0];
      // Спереду — пластина для напису або камінь; ланцюжок їх обходить
      let reach;
      if (design.stone === 'none') {
        const half = [14, Math.max(3.2, width * 0.75 + 1.2)];
        merge(scene.metal, plaque(rounded(half[0], half[1], half[1] * 0.7), half, 0.7), { offset: [0, 0, radius] });
        scene.face = { kind: 'flat', along: half[0] * 2, across: half[1] * 2, room: 0.86, letter: half[1] * 1.15, lines: 1 };
        scene.textPivot = [0, 0, radius];
        scene.stripes = 0.35;
        reach = half[0] + 0.6;
      } else {
        const scale = setStone(scene, design, 3.9, [0, 0, radius + 1.2], facing(0.55));
        reach = Math.max(reachTo(design, scale, 0), scale) + (design.mount === 'halo' ? 0.4 : 0);
      }
      const thread = 0.24 + width * 0.1;
      // Кут на колі, з якого починається ланцюжок; пластина пряма, тому кут рахуємо по хорді
      const gap = Math.asin(Math.min(0.9, (reach + 1.2) / radius));
      const back = addClasp(scene, design, radius) / radius;
      const point = (angle) => [Math.sin(angle) * radius, 0, Math.cos(angle) * radius];
      for (const [from, to] of [[gap, Math.PI - back], [Math.PI + back, Math.PI * 2 - gap]]) {
        const path = Array.from({ length: 121 }, (_, i) => point(from + (i / 120) * (to - from)));
        // Плоскі ланки лежать у горизонтальній площині: поперек напрямку ланцюжка — радіус
        chain(scene.metal, path, { weave: design.link, width: width * 0.96, side: (center) => [center[0], 0, center[2]] });
      }
      // Перемички, що тримають середню частину
      for (const sign of [-1, 1]) {
        const from = point(sign * gap);
        const to = [sign * (reach - 0.6), 0, radius + (design.stone === 'none' ? 0 : 0.2)];
        hoop(scene.metal, from.map((value, k) => (value + to[k]) / 2),
          unit(to.map((value, k) => value - from[k])), [0, 1, 0],
          [Math.hypot(...to.map((value, k) => value - from[k])) / 2 + 0.5, width * 0.42 + 0.3], thread);
      }
    }
  };

  // Параметри, від яких залежить форма. Метал, колір каменя й напис сітку не змінюють
  const shapeKey = (design) => [design.type, design.stone === 'none' ? 'plain' : [design.shape, design.mount],
    design.width, design.size, design.style, design.chain, design.length, design.profile, design.link, design.clasp,
    design.stone === 'none' ? design.medal : ''].join('|');

  function scene(design) {
    if (!Object.hasOwn(BUILDERS, design.type)) throw new RangeError('Невідома прикраса');
    const result = { key: shapeKey(design), metal: emptyMesh(), gems: [], face: null, stripes: 1, half: 17.5, pivot: [0, 0, 0], textPivot: null };
    BUILDERS[design.type](result, design);
    return result;
  }

  return { scene, shapeKey, MEDALS: Object.keys(MEDALS), EARRINGS: Object.keys(EARRINGS) };
});
