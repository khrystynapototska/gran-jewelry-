/*
 * 3D для конструктора (WebGL2, без сторонніх бібліотек): геометрія каблучки,
 * оправи й каменя та рендер сцен, які збирає jewels3d.js.
 * Усі розміри в міліметрах; у каблучки вісь отвору — Z, камінь угорі (вісь Y).
 * Камінь освітлюється тією самою оптикою, що й на головній (gem3d.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root, require('./gem3d.js'));
  else root.Ring3D = factory(root, root.Gem3D);
})(this, function (root, Gem3D) {
  'use strict';

  const { gemPlanes, gemPolygons, rotation, STONES, MAX_PLANES, STUDIO_GLSL, OPTICS_GLSL } = Gem3D;

  const THICKNESS = 1.7;                                     // товщина шинки
  // Міліметрів на одиницю огранки: у вузьких форм камінь довший
  const GEM_SCALE = { round: 3.15, oval: 3.5, emerald: 3.35, cushion: 3.2, princess: 3.05, pear: 3.75, marquise: 4.1, asscher: 3.15 };
  const GEM_LIFT = 2.35;                                      // центр пояска каменя над шинкою
  const BAND_STEPS = 240;
  const PROFILE_STEPS = 96;

  // Колір відбиття металу
  const METAL_TONES = {
    yellow585: [1.0, 0.77, 0.4],
    white585: [0.86, 0.84, 0.78],
    rose585: [1.0, 0.68, 0.56],
    yellow750: [1.0, 0.72, 0.29],
    silver925: [0.94, 0.95, 0.97],
    yellow375: [0.97, 0.8, 0.51],
    white750: [0.88, 0.85, 0.77],
    rose750: [1.0, 0.63, 0.5],
    platinum950: [0.8, 0.8, 0.82],
    silverGilt: [1.0, 0.76, 0.36],
    silverBlack: [0.25, 0.26, 0.29]
  };
  const FINISHES = { polished: 0, satin: 1, hammered: 2 };

  // ---------- Вектори ----------
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => times(a, 1 / (Math.hypot(...a) || 1));
  const power = (value, exponent) => Math.sign(value) * Math.abs(value) ** exponent;

  // ---------- Шинка ----------
  // Переріз: зовні випуклий, зсередини майже рівний із м'якими краями (комфортна посадка)
  // Зовнішня форма: [опуклість, округлість по ширині]; внутрішній бік у всіх однаковий
  const PROFILES = { dome: [0.72, 0.6], flat: [0.2, 0.26], knife: [1, 0.6], grooved: [0.34, 0.4] };
  function bandProfile(phi, inner, width, style = 'dome') {
    const sine = Math.sin(phi);
    const outside = sine >= 0;
    const [round, flatness] = outside ? PROFILES[style] : [0.3, 0.34];
    const across = (width / 2) * power(Math.cos(phi), flatness);
    let rise = (THICKNESS / 2) * power(sine, round);
    if (outside && style === 'knife') {
      // Два пласкі схили сходяться в ребро посередині
      rise = (THICKNESS / 2) * Math.min(1, sine * 5) * (1 - 0.55 * Math.abs(across / (width / 2)));
    }
    if (outside && style === 'grooved') {
      for (const groove of [-0.45, 0.45]) {
        rise -= 0.3 * Math.exp(-(((across / (width / 2) - groove) / 0.09) ** 2)) * Math.min(1, sine * 3);
      }
    }
    return [inner + THICKNESS / 2 + rise, across];
  }

  // size — внутрішній діаметр (він же український розмір), width — ширина шинки
  function bandMesh(size, width, style) {
    const inner = size / 2;
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i <= BAND_STEPS; i += 1) {
      // Шов шинки лежить угорі, під оправою; напис опиняється навпроти каменя
      const theta = Math.PI / 2 + (i / BAND_STEPS) * Math.PI * 2;
      const [cos, sin] = [Math.cos(theta), Math.sin(theta)];
      for (let j = 0; j <= PROFILE_STEPS; j += 1) {
        const phi = (j / PROFILE_STEPS) * Math.PI * 2;
        const [r, z] = bandProfile(phi, inner, width, style);
        const [r0, z0] = bandProfile(phi - 0.012, inner, width, style);
        const [r1, z1] = bandProfile(phi + 0.012, inner, width, style);
        const [nr, nz] = [-(z1 - z0), r1 - r0];
        const length = Math.hypot(nr, nz) || 1;
        positions.push(r * cos, r * sin, z);
        normals.push((nr / length) * cos, (nr / length) * sin, nz / length);
        // u — місце по колу, v — по ширині; третє число позначає внутрішній бік
        uvs.push(i / BAND_STEPS, z / width + 0.5, Math.sin(phi) < -0.5 ? 1 : 0);
      }
    }
    const row = PROFILE_STEPS + 1;
    for (let i = 0; i < BAND_STEPS; i += 1) {
      for (let j = 0; j < PROFILE_STEPS; j += 1) {
        const a = i * row + j;
        indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
      }
    }
    return { positions, normals, uvs, indices };
  }

  // ---------- Камінь ----------
  function gemMesh(planes) {
    const positions = [];
    const normals = [];
    for (const { normal, points } of gemPolygons(planes)) {
      for (let i = 1; i < points.length - 1; i += 1) {
        for (const point of [points[0], points[i], points[i + 1]]) {
          positions.push(...point);
          normals.push(...normal);
        }
      }
    }
    return { positions, normals };
  }

  // Наскільки далеко від осі виступає поясок каменя в напрямку azimuth
  function girdleRadius(planes, azimuth) {
    const [x, z] = [Math.cos(azimuth), Math.sin(azimuth)];
    return planes.reduce((reach, [nx, , nz, d]) => {
      const facing = nx * x + nz * z;
      return facing > 1e-6 ? Math.min(reach, d / facing) : reach;
    }, Infinity);
  }

  // Висота верхньої поверхні каменя над точкою (x, z)
  const crownHeight = (planes, x, z) => planes.reduce((height, [nx, ny, nz, d]) =>
    (ny > 1e-6 ? Math.min(height, (d - nx * x - nz * z) / ny) : height), Infinity);

  // ---------- Оправа ----------
  // Плавна крива через опорні точки (сплайн Катмулла — Рома)
  function smooth(points, closed, pieces) {
    const count = points.length;
    const at = (i) => points[closed ? (i + count) % count : Math.max(0, Math.min(count - 1, i))];
    const result = [];
    for (let i = 0; i < (closed ? count : count - 1); i += 1) {
      const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let step = 0; step < pieces; step += 1) {
        const t = step / pieces;
        result.push([0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t
          + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t
          + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t)));
      }
    }
    if (!closed) result.push(points[count - 1]);
    return result;
  }

  // Дріт круглого перерізу; round — заокруглити кінець (кінчик крапана)
  function addTube(mesh, controls, radius, { closed = false, round = false, pieces = 10, sides = 14 } = {}) {
    const path = smooth(controls, closed, pieces);
    if (closed) path.push(path[0], path[1]);
    const rings = [];
    let side = null;
    for (let i = 0; i < path.length - (closed ? 1 : 0); i += 1) {
      const before = closed && i === 0 ? path[path.length - 3] : path[Math.max(0, i - 1)];
      const after = path[Math.min(path.length - 1, i + 1)];
      const tangent = unit(sub(after, before));
      // Бічний напрямок переноситься вздовж кривої, щоб дріт не перекручувався
      const seed = side || (Math.abs(tangent[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
      side = unit(sub(seed, times(tangent, dot(seed, tangent))));
      rings.push({ center: path[i], side, other: cross(tangent, side), tangent, radius });
    }
    if (round) {
      const tip = rings[rings.length - 1];
      for (let step = 1; step <= 5; step += 1) {
        const angle = (step / 5) * (Math.PI / 2);
        rings.push({ ...tip, center: add(tip.center, times(tip.tangent, radius * Math.sin(angle))), radius: radius * Math.cos(angle), lean: angle });
      }
    }
    const start = mesh.positions.length / 3;
    for (const ring of rings) {
      for (let j = 0; j <= sides; j += 1) {
        const angle = (j / sides) * Math.PI * 2;
        const around = add(times(ring.side, Math.cos(angle)), times(ring.other, Math.sin(angle)));
        const lean = ring.lean || 0;
        mesh.positions.push(...add(ring.center, times(around, ring.radius)));
        mesh.normals.push(...unit(add(times(around, Math.cos(lean)), times(ring.tangent, Math.sin(lean)))));
      }
    }
    for (let i = 0; i < rings.length - 1; i += 1) {
      for (let j = 0; j < sides; j += 1) {
        const a = start + i * (sides + 1) + j;
        mesh.indices.push(a, a + sides + 1, a + 1, a + 1, a + sides + 1, a + sides + 2);
      }
    }
  }

  // Де стоять крапани, у градусах. У гострих форм вони обов'язково тримають вістря
  const CORNERS = Math.atan2(0.85, 0.6) * (180 / Math.PI);
  const FOUR = {
    emerald: [CORNERS, 180 - CORNERS, 180 + CORNERS, -CORNERS],
    pear: [270, 90, 10, 170],
    marquise: [270, 90, 0, 180]
  };
  const SIX = { pear: [270, 90, 20, 160, 215, 325], marquise: [270, 90, 40, 140, 220, 320] };
  function prongAzimuths(shape, mount) {
    const degrees = mount === 'prong6'
      ? SIX[shape] || [30, 90, 150, 210, 270, 330]
      : FOUR[shape] || [45, 135, 225, 315];
    return degrees.map((value) => (value * Math.PI) / 180);
  }

  // Обідок навколо каменя на відстані out від пояска
  function girdleLoop(planes, out, y, extra = 0, count = 32) {
    return Array.from({ length: count }, (_, k) => {
      const azimuth = (k / count) * Math.PI * 2;
      const reach = girdleRadius(planes, azimuth) * out + extra;
      return [Math.cos(azimuth) * reach, y, Math.sin(azimuth) * reach];
    });
  }

  // Глуха оправа: суцільна стінка, що загинається на край каменя
  function addBezel(mesh, planes) {
    const profile = [[0.955, 0.1], [1.0, 0.16], [1.07, 0.15], [1.12, 0.07], [1.12, -0.08], [1.0, -0.34], [0.72, -0.62], [0.55, -0.76]];
    const steps = 144;
    const grid = profile.map(([out, y]) => girdleLoop(planes, out, y, 0, steps));
    const start = mesh.positions.length / 3;
    for (let j = 0; j < profile.length; j += 1) {
      for (let i = 0; i <= steps; i += 1) {
        const k = i % steps;
        const around = sub(grid[j][(k + 1) % steps], grid[j][(k + steps - 1) % steps]);
        const down = sub(grid[Math.min(profile.length - 1, j + 1)][k], grid[Math.max(0, j - 1)][k]);
        mesh.positions.push(...grid[j][k]);
        mesh.normals.push(...unit(cross(down, around)));
      }
    }
    for (let j = 0; j < profile.length - 1; j += 1) {
      for (let i = 0; i < steps; i += 1) {
        const a = start + j * (steps + 1) + i;
        mesh.indices.push(a, a + 1, a + steps + 1, a + 1, a + steps + 2, a + steps + 1);
      }
    }
  }

  const HALO = { gap: 0.25, size: 0.19, step: 0.38 };
  // Де стоять дрібні камінці ореолу: рівномірно вздовж контуру
  function haloSpots(shape) {
    const loop = girdleLoop(gemPlanes(shape), 1, -0.02, HALO.gap, 360);
    const lengths = loop.map((point, i) => Math.hypot(...sub(loop[(i + 1) % 360], point)));
    const around = lengths.reduce((sum, value) => sum + value, 0);
    const count = Math.round(around / HALO.step);
    const spots = [];
    let travelled = 0;
    for (let i = 0; i < 360 && spots.length < count; i += 1) {
      if (travelled >= (spots.length * around) / count) spots.push(loop[i]);
      travelled += lengths[i];
    }
    return spots;
  }

  // Оправа в одиницях огранки: крапани або стінка, а під каменем кошик з обідків
  function settingMesh(shape, mount = 'prong4') {
    const planes = gemPlanes(shape);
    const mesh = { positions: [], normals: [], indices: [] };
    if (mount === 'bezel') {
      addBezel(mesh, planes);
      addTube(mesh, girdleLoop(planes, 0.55, -0.8, 0, 16), 0.095, { closed: true });
      return mesh;
    }
    for (const azimuth of prongAzimuths(shape, mount)) {
      const reach = girdleRadius(planes, azimuth);
      const point = (out, y) => [Math.cos(azimuth) * reach * out, y, Math.sin(azimuth) * reach * out];
      const tip = point(0.86, 0);
      tip[1] = crownHeight(planes, tip[0], tip[2]) + 0.06;
      const thick = mount === 'prong6' ? 0.088 : 0.105;
      addTube(mesh, [point(0.3, -0.98), point(0.72, -0.68), point(0.99, -0.34), point(1.08, 0.03), point(1.02, 0.17), tip], thick, { round: true });
    }
    for (const [out, y, radius] of [[0.9, -0.47, 0.075], [0.55, -0.8, 0.095]]) {
      addTube(mesh, girdleLoop(planes, out, y, 0, 16), radius, { closed: true });
    }
    // Під камінцями ореолу — власний обідок
    if (mount === 'halo') {
      addTube(mesh, girdleLoop(planes, 1, -0.17, HALO.gap, 48), 0.16, { closed: true, pieces: 6 });
      addTube(mesh, girdleLoop(planes, 1, 0, HALO.gap + 0.2, 48), 0.05, { closed: true, pieces: 6 });
    }
    return mesh;
  }

  // ---------- Шейдери ----------
  const PROJECT = `uniform mat3 turn;
uniform vec3 pivot;
uniform vec4 lens;   // збільшення по x та y, відстань камери
vec4 project(vec3 world) {
  float depth = lens.z - world.z;
  return vec4(world.x * lens.x, world.y * lens.y, (-world.z / 110.0) * depth, depth);
}`;

  const METAL_VERTEX = `#version 300 es
in vec3 position;
in vec3 normal;
in vec3 uv;
${PROJECT}
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;
out vec3 vUv;
void main() {
  vWorld = turn * (position - pivot);
  vNormal = turn * normal;
  vLocal = position;
  vUv = uv;
  gl_Position = project(vWorld);
}`;

  const METAL_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
in vec3 vUv;
uniform mat3 turn;
uniform vec4 lens;
uniform vec3 tone;
uniform sampler2D engraving;
uniform vec2 texel;  // розмір точки полотна з написом
uniform float stripes; // сила світлих смуг у відбитті
uniform int finish;     // 0 — полірована, 1 — матова, 2 — кута молотком
out vec4 color;
${STUDIO_GLSL}

// Для металу студія контрастніша: темна підлога й світлі смуги дають «живий» блиск
vec3 surroundings(vec3 d) {
  vec3 light = studio(d);
  light *= mix(0.62, 1.04, smoothstep(-0.7, 0.2, d.y));
  light *= mix(1.0, 0.8 + 0.42 * smoothstep(-0.5, 0.6, sin(d.x * 4.2 + d.z * 2.3 + 0.7)), stripes);
  // М’яке світло спереду, щоб бік, повернутий до глядача, не провалювався в темряву
  return light + vec3(0.42, 0.42, 0.44) * smoothstep(0.35, 1.0, d.z);
}

float noise(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}

// Сліди молотка: у кожній клітинці неглибока вм'ятина з центром у випадковій точці
vec3 dimple(vec3 p) {
  vec3 cell = floor(p);
  float nearest = 9.0;
  vec3 toward = vec3(0.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 other = cell + vec3(x, y, z);
    vec3 center = other + vec3(noise(other), noise(other + 7.0), noise(other + 13.0));
    float distance = dot(center - p, center - p);
    if (distance < nearest) { nearest = distance; toward = center - p; }
  }
  return toward;
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 view = normalize(vec3(0.0, 0.0, lens.z) - vWorld);
  float carved = 0.0;
  banding = stripes;
  vec3 spot = normalize(vec3(vLocal.xy, 0.0001));
  // Третя координата: 1 — внутрішній бік каблучки, 2 — плоска пластина під напис
  bool inner = vUv.z > 0.5 && vUv.z < 1.5;
  bool plate = vUv.z > 1.5;
  if (inner || plate) {
    carved = texture(engraving, vUv.xy).r;
    // Краї літер трохи нахиляють поверхню, тому напис виглядає вдавленим
    vec2 step = texel;
    float du = texture(engraving, vUv.xy + vec2(step.x, 0.0)).r - texture(engraving, vUv.xy - vec2(step.x, 0.0)).r;
    float dv = texture(engraving, vUv.xy + vec2(0.0, step.y)).r - texture(engraving, vUv.xy - vec2(0.0, step.y)).r;
    vec3 along = turn * (plate ? vec3(1.0, 0.0, 0.0) : vec3(-spot.y, spot.x, 0.0));
    vec3 across = turn * (plate ? vec3(0.0, -1.0, 0.0) : vec3(0.0, 0.0, 1.0));
    n = normalize(n + along * du * 0.9 + across * dv * 0.9);
  }
  if (finish == 2 && !inner) {
    vec3 dent = turn * dimple(vLocal * 0.85);
    n = normalize(n + (dent - n * dot(dent, n)) * 0.38);
  }
  if (dot(n, view) < 0.0) n = normalize(n - view * 2.0 * dot(n, view));

  vec3 bounce = reflect(-view, n);
  vec3 light = surroundings(bounce);
  if (finish == 1) {
    // Матова поверхня розсіює світло: відбиття розмите й з дрібним зерном
    banding = 0.0;
    vec3 soft = surroundings(normalize(mix(bounce, n, 0.55)));
    light = mix(vec3(0.66), min(soft, vec3(1.35)), 0.55) * (0.96 + 0.08 * noise(floor(vLocal * 14.0)));
  }
  // Усередині кільця метал бачить переважно сам себе
  if (inner) {
    vec3 axis = turn * vec3(0.0, 0.0, 1.0);
    float escape = smoothstep(0.05, 0.75, abs(dot(bounce, axis)));
    light = mix(tone * 0.72 + light * 0.16, light, 0.3 + 0.7 * escape);
  }
  // Пласка пластина під кутом відбивала б саму темну підлогу: напис на ній не прочитати
  if (plate && finish != 2) {
    // М'який перелив і косий відблиск, щоб поверхня лишалася блискучою
    float sheen = mix(0.6, 1.02, smoothstep(0.1, 0.95, vUv.x * 0.4 + (1.0 - vUv.y) * 0.6));
    if (finish == 0) sheen += 0.35 * exp(-pow((vUv.x * 0.75 + vUv.y * 0.35 - 0.3) * 8.0, 2.0));
    light = mix(light, max(light, vec3(sheen)), 0.88);
  }
  float edge = pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 5.0);
  vec3 reflectance = tone + (1.0 - tone) * edge;
  vec3 result = light * reflectance * 0.95 + tone * 0.05;
  result *= 1.0 - carved * 0.62;
  vec3 toned = vec3(1.0) - exp(-result * 1.85);
  color = vec4(toned, 1.0);
}`;

  const GEM_VERTEX = `#version 300 es
in vec3 position;
in vec3 normal;
uniform vec3 offset;
uniform float scale;
uniform mat3 place;  // поворот каменя в прикрасі
${PROJECT}
out vec3 vPoint;
flat out vec3 vFace;
void main() {
  vPoint = position;
  vFace = normal;
  gl_Position = project(turn * (offset + place * position * scale - pivot));
}`;

  const GEM_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vPoint;
flat in vec3 vFace;
uniform mat3 turn;
uniform mat3 place;
uniform vec3 eye;    // камера в координатах каменя
out vec4 color;
${STUDIO_GLSL}
${OPTICS_GLSL}
void main() {
  vec3 ray = normalize(vPoint - eye);
  vec3 light = shadeGem(vPoint, ray, normalize(vFace), turn * place);
  vec3 toned = vec3(1.0) - exp(-light * 1.6);
  color = vec4(pow(toned, vec3(0.92)), 1.0);
}`;

  const CAMERA = 120;      // відстань камери в міліметрах

  // ---------- Керування ----------
  // Повертає рендер або null, якщо браузер не може малювати 3D на відеокарті
  function create(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true, alpha: true, failIfMajorPerformanceCaveat: true });
    if (!gl) return null;

    function build(vertex, fragment, names) {
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
      const uniforms = Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)]));
      return { program, uniforms };
    }

    const shared = ['turn', 'pivot', 'lens', 'lamps'];
    const metal = build(METAL_VERTEX, METAL_FRAGMENT, [...shared, 'tone', 'engraving', 'texel', 'stripes', 'finish']);
    const stone = build(GEM_VERTEX, GEM_FRAGMENT, [...shared, 'offset', 'scale', 'place', 'eye', 'planes', 'planeCount', 'absorb', 'ior', 'fire']);
    if (!metal || !stone) return null;

    function upload(program, mesh) {
      const array = gl.createVertexArray();
      gl.bindVertexArray(array);
      const buffers = [];
      for (const [name, data] of [['position', mesh.positions], ['normal', mesh.normals], ['uv', mesh.uvs]]) {
        const location = gl.getAttribLocation(program.program, name);
        if (!data || location < 0) continue;
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);
        buffers.push(buffer);
      }
      if (mesh.indices) {
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh.indices), gl.STATIC_DRAW);
        buffers.push(buffer);
      }
      gl.bindVertexArray(null);
      return {
        draw() {
          gl.bindVertexArray(array);
          if (mesh.indices) gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_INT, 0);
          else gl.drawArrays(gl.TRIANGLES, 0, mesh.positions.length / 3);
        },
        free() {
          buffers.forEach((buffer) => gl.deleteBuffer(buffer));
          gl.deleteVertexArray(array);
        }
      };
    }

    // ---------- Гравіювання: напис малюється на 2D-полотні й накладається на метал ----------
    const sheet = root.document.createElement('canvas');
    sheet.width = 2048;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Довгий напис на медальйоні ділиться на два рядки біля середнього пробілу
    function splitLines(words) {
      const spaces = [...words].map((letter, i) => (letter === ' ' ? i : -1)).filter((i) => i > 0);
      if (!spaces.length) return [words];
      const middle = spaces.reduce((best, i) => (Math.abs(i - words.length / 2) < Math.abs(best - words.length / 2) ? i : best));
      return [words.slice(0, middle), words.slice(middle + 1)];
    }

    function engrave(words, face) {
      const flat = face?.kind === 'flat';
      sheet.height = flat ? 512 : 192;
      const pen = sheet.getContext('2d');
      pen.fillStyle = '#000';
      pen.fillRect(0, 0, sheet.width, sheet.height);
      if (words && face) {
        const across = sheet.height / face.across;     // точок на міліметр по висоті
        const along = sheet.width / face.along;        // і по довжині
        const letter = flat ? face.letter : Math.min(face.across * 0.62, 2.1); // висота літер у міліметрах
        const room = face.along * (flat ? face.room : 0.4);
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        pen.fillStyle = '#fff';
        const measure = (line) => {
          pen.font = `${letter * across}px Forum, Georgia, serif`;
          return pen.measureText(line).width / across;
        };
        const lines = flat && face.lines > 1 && measure(words) > room ? splitLines(words) : [words];
        const widest = Math.max(...lines.map(measure));
        const fit = Math.min(1, room / widest);
        pen.save();
        pen.translate(sheet.width / 2, sheet.height / 2);
        // На пластині літери зменшуються пропорційно, на шинці лише стискаються по колу
        pen.scale((along / across) * fit, flat ? fit : 1);
        lines.forEach((line, i) => pen.fillText(line, 0, (i - (lines.length - 1) / 2) * letter * across * 1.15));
        pen.restore();
      }
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    let scene = null;
    let look = null;
    let metalPart = null;
    const gemParts = {};
    let metalKey = '';
    let textKey = null;

    // next — сцена з jewels3d.js; style — метал, камінь і напис
    function setScene(next, style) {
      scene = next;
      look = { ...style };
      if (metalKey !== scene.key) {
        metalKey = scene.key;
        metalPart?.free();
        metalPart = upload(metal, scene.metal);
      }
      for (const { shape } of scene.gems) gemParts[shape] ||= upload(stone, gemMesh(gemPlanes(shape)));
      const key = [look.text, scene.face?.kind, scene.face?.along, scene.face?.across].join('|');
      if (textKey !== key) {
        textKey = key;
        engrave(look.text, scene.face);
      }
    }

    // yaw — оберт навколо вертикалі, pitch — нахил, focus — наближення камери до напису,
    // pop — поява каменя (0…1)
    function render({ yaw, pitch, zoom = 1, focus = 0, pop = 1, quality = 1 }) {
      const ratio = Math.min(2, root.devicePixelRatio || 1) * quality;
      const width = Math.round(Math.min(1100, canvas.clientWidth * ratio));
      if (!width || !scene) return;
      const height = Math.round((width * canvas.clientHeight) / canvas.clientWidth);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const turn = rotation(yaw, pitch, 0);
      // GLSL читає матрицю стовпцями
      const columns = (matrix) => new Float32Array([0, 1, 2].flatMap((c) => matrix.map((line) => line[c])));
      const lamps = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
      const aimed = scene.textPivot || scene.pivot;
      const pivot = scene.pivot.map((value, i) => value + (aimed[i] - value) * focus);
      const magnify = (CAMERA / scene.half) * zoom;
      const lens = [magnify * (height / width), magnify, CAMERA, 0];

      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);

      const prepare = (program) => {
        gl.useProgram(program.program);
        const u = program.uniforms;
        gl.uniformMatrix3fv(u.turn, false, columns(turn));
        gl.uniformMatrix3fv(u.lamps, false, lamps);
        gl.uniform3fv(u.pivot, pivot);
        gl.uniform4fv(u.lens, lens);
        return u;
      };

      let u = prepare(metal);
      gl.uniform3fv(u.tone, METAL_TONES[look.metal]);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(u.engraving, 0);
      gl.uniform2f(u.texel, 1 / sheet.width, 1 / sheet.height);
      gl.uniform1f(u.stripes, scene.stripes);
      gl.uniform1i(u.finish, FINISHES[look.finish] || 0);
      metalPart.draw();

      if (!scene.gems.length) return;
      u = prepare(stone);
      // Камера в координатах прикраси: обернений поворот
      const camera = [0, 1, 2].map((c) => turn[2][c] * CAMERA + pivot[c]);
      for (const gem of scene.gems) {
        const optics = STONES[gem.stone || look.stone];
        gl.uniform3fv(u.absorb, optics.tint.map((value) => -Math.log(value) * optics.depth));
        gl.uniform1f(u.ior, optics.ior);
        gl.uniform1f(u.fire, optics.fire);
        const size = gem.scale * pop;
        const planes = gemPlanes(gem.shape);
        const data = new Float32Array(MAX_PLANES * 4);
        planes.forEach((values, i) => data.set(values, i * 4));
        gl.uniform4fv(u.planes, data);
        gl.uniform1i(u.planeCount, planes.length);
        gl.uniform3fv(u.offset, gem.center);
        gl.uniform1f(u.scale, size);
        gl.uniformMatrix3fv(u.place, false, columns(gem.place));
        // Далі камера переводиться в координати самого каменя: зсув, обернений поворот, масштаб
        const away = sub(camera, gem.center);
        gl.uniform3fv(u.eye, [0, 1, 2].map((c) => (gem.place[0][c] * away[0] + gem.place[1][c] * away[1] + gem.place[2][c] * away[2]) / size));
        gemParts[gem.shape].draw();
      }
    }

    // Після завантаження шрифту напис треба намалювати наново
    function redrawText() {
      textKey = null;
      if (scene) setScene(scene, look);
    }

    return { setScene, render, redrawText };
  }

  return { create, bandMesh, gemMesh, gemPolygons, settingMesh, haloSpots, prongAzimuths, HALO, addTube, girdleRadius, crownHeight, METAL_TONES, GEM_SCALE, GEM_LIFT, THICKNESS };
});
