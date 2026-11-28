/*
 * 3D-каблучка для конструктора (WebGL2, без сторонніх бібліотек).
 * Усі розміри в міліметрах: вісь отвору — Z, камінь угорі (вісь Y).
 * Шинка, крапани й камінь будуються як сітки трикутників; камінь освітлюється
 * тією самою оптикою, що й на головній (gem3d.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root, require('./gem3d.js'));
  else root.Ring3D = factory(root, root.Gem3D);
})(this, function (root, Gem3D) {
  'use strict';

  const { gemPlanes, rotation, STONES, MAX_PLANES, STUDIO_GLSL, OPTICS_GLSL } = Gem3D;

  const THICKNESS = 1.7;                                     // товщина шинки
  const GEM_SCALE = { round: 3.15, oval: 3.5, emerald: 3.35 }; // міліметрів на одиницю огранки
  const GEM_LIFT = 2.35;                                      // центр пояска каменя над шинкою
  const BAND_STEPS = 240;
  const PROFILE_STEPS = 64;

  // Колір відбиття металу
  const METAL_TONES = {
    yellow585: [1.0, 0.77, 0.4],
    white585: [0.86, 0.84, 0.78],
    rose585: [1.0, 0.68, 0.56],
    yellow750: [1.0, 0.72, 0.29],
    silver925: [0.94, 0.95, 0.97]
  };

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
  function bandProfile(phi, inner, width) {
    const sine = Math.sin(phi);
    const round = sine >= 0 ? 0.72 : 0.3;
    return [
      inner + THICKNESS / 2 + (THICKNESS / 2) * power(sine, round),
      (width / 2) * power(Math.cos(phi), sine >= 0 ? 0.6 : 0.34)
    ];
  }

  // size — внутрішній діаметр (він же український розмір), width — ширина шинки
  function bandMesh(size, width) {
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
        const [r, z] = bandProfile(phi, inner, width);
        const [r0, z0] = bandProfile(phi - 0.02, inner, width);
        const [r1, z1] = bandProfile(phi + 0.02, inner, width);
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
  // Вершини опуклого багатогранника — точки перетину трьох площин, що не виходять за інші
  function gemPolygons(planes) {
    const points = [];
    for (let a = 0; a < planes.length; a += 1) {
      for (let b = a + 1; b < planes.length; b += 1) {
        const ab = cross(planes[a], planes[b]);
        if (dot(ab, ab) < 1e-10) continue;
        for (let c = b + 1; c < planes.length; c += 1) {
          const det = dot(ab, planes[c]);
          if (Math.abs(det) < 1e-7) continue;
          const point = times(add(add(
            times(cross(planes[b], planes[c]), planes[a][3]),
            times(cross(planes[c], planes[a]), planes[b][3])),
          times(ab, planes[c][3])), 1 / det);
          if (planes.some((p) => dot(p, point) > p[3] + 1e-6)) continue;
          if (!points.some((other) => Math.hypot(...sub(other, point)) < 2e-4)) points.push(point);
        }
      }
    }
    return planes.map((plane) => {
      const normal = [plane[0], plane[1], plane[2]];
      const own = points.filter((point) => Math.abs(dot(plane, point) - plane[3]) < 3e-4);
      if (own.length < 3) return null;
      const center = times(own.reduce(add, [0, 0, 0]), 1 / own.length);
      const right = unit(sub(own[0], center));
      const up = cross(normal, right);
      const angle = (point) => Math.atan2(dot(sub(point, center), up), dot(sub(point, center), right));
      return { normal, points: own.sort((p, q) => angle(p) - angle(q)) };
    }).filter(Boolean);
  }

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
  function addTube(mesh, controls, radius, { closed = false, round = false } = {}) {
    const path = smooth(controls, closed, 10);
    const sides = 14;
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

  // Крапанова оправа в одиницях огранки: чотири лапки та два обідки під каменем
  function settingMesh(shape) {
    const planes = gemPlanes(shape);
    const mesh = { positions: [], normals: [], indices: [] };
    // У смарагдової огранки крапани тримають зрізані кути
    const corner = Math.atan2(0.85, 0.6);
    const azimuths = shape === 'emerald'
      ? [corner, Math.PI - corner, Math.PI + corner, -corner]
      : [1, 3, 5, 7].map((k) => (k * Math.PI) / 4);

    for (const azimuth of azimuths) {
      const reach = girdleRadius(planes, azimuth);
      const point = (out, y) => [Math.cos(azimuth) * reach * out, y, Math.sin(azimuth) * reach * out];
      const tip = point(0.86, 0);
      tip[1] = crownHeight(planes, tip[0], tip[2]) + 0.06;
      addTube(mesh, [point(0.3, -0.98), point(0.72, -0.68), point(0.99, -0.34), point(1.08, 0.03), point(1.02, 0.17), tip], 0.105, { round: true });
    }

    for (const [out, y, radius] of [[0.9, -0.47, 0.075], [0.55, -0.8, 0.095]]) {
      const loop = [];
      for (let k = 0; k < 16; k += 1) {
        const azimuth = (k / 16) * Math.PI * 2;
        const reach = girdleRadius(planes, azimuth) * out;
        loop.push([Math.cos(azimuth) * reach, y, Math.sin(azimuth) * reach]);
      }
      addTube(mesh, loop, radius, { closed: true });
    }
    return mesh;
  }

  // ---------- Шейдери ----------
  const PROJECT = `uniform mat3 turn;
uniform vec3 pivot;
uniform vec4 lens;   // збільшення по x та y, відстань камери
vec4 project(vec3 world) {
  float depth = lens.z - world.z;
  return vec4(world.x * lens.x, world.y * lens.y, (-world.z / 60.0) * depth, depth);
}`;

  const METAL_VERTEX = `#version 300 es
in vec3 position;
in vec3 normal;
in vec3 uv;
uniform vec3 offset;
uniform float scale;
${PROJECT}
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;
out vec3 vUv;
void main() {
  vec3 local = offset + position * scale;
  vWorld = turn * (local - pivot);
  vNormal = turn * normal;
  vLocal = local;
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
uniform float isBand;
out vec4 color;
${STUDIO_GLSL}

// Для металу студія контрастніша: темна підлога й світлі смуги дають «живий» блиск
vec3 surroundings(vec3 d) {
  vec3 light = studio(d);
  light *= mix(0.62, 1.04, smoothstep(-0.7, 0.2, d.y));
  light *= 0.8 + 0.42 * smoothstep(-0.5, 0.6, sin(d.x * 4.2 + d.z * 2.3 + 0.7));
  // М’яке світло спереду, щоб бік, повернутий до глядача, не провалювався в темряву
  return light + vec3(0.42, 0.42, 0.44) * smoothstep(0.35, 1.0, d.z);
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 view = normalize(vec3(0.0, 0.0, lens.z) - vWorld);
  float carved = 0.0;
  vec3 spot = normalize(vec3(vLocal.xy, 0.0001));
  float inner = isBand * vUv.z;
  if (inner > 0.5) {
    carved = texture(engraving, vUv.xy).r;
    // Краї літер трохи нахиляють поверхню, тому напис виглядає вдавленим
    vec2 step = vec2(1.0 / 2048.0, 1.0 / 192.0);
    float du = texture(engraving, vUv.xy + vec2(step.x, 0.0)).r - texture(engraving, vUv.xy - vec2(step.x, 0.0)).r;
    float dv = texture(engraving, vUv.xy + vec2(0.0, step.y)).r - texture(engraving, vUv.xy - vec2(0.0, step.y)).r;
    vec3 along = turn * vec3(-spot.y, spot.x, 0.0);
    vec3 across = turn * vec3(0.0, 0.0, 1.0);
    n = normalize(n + along * du * 0.9 + across * dv * 0.9);
  }
  if (dot(n, view) < 0.0) n = normalize(n - view * 2.0 * dot(n, view));

  vec3 bounce = reflect(-view, n);
  vec3 light = surroundings(bounce);
  // Усередині кільця метал бачить переважно сам себе
  if (inner > 0.5) {
    vec3 axis = turn * vec3(0.0, 0.0, 1.0);
    float escape = smoothstep(0.05, 0.75, abs(dot(bounce, axis)));
    light = mix(tone * 0.72 + light * 0.16, light, 0.3 + 0.7 * escape);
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
${PROJECT}
out vec3 vPoint;
flat out vec3 vFace;
void main() {
  vPoint = position;
  vFace = normal;
  gl_Position = project(turn * (offset + position * scale - pivot));
}`;

  const GEM_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vPoint;
flat in vec3 vFace;
uniform mat3 turn;
uniform vec3 eye;    // камера в координатах каменя
out vec4 color;
${STUDIO_GLSL}
${OPTICS_GLSL}
void main() {
  vec3 ray = normalize(vPoint - eye);
  vec3 light = shadeGem(vPoint, ray, normalize(vFace), turn);
  vec3 toned = vec3(1.0) - exp(-light * 1.6);
  color = vec4(pow(toned, vec3(0.92)), 1.0);
}`;

  const CAMERA = 120;      // відстань камери в міліметрах
  const VIEW_HALF = 17.5;  // половина висоти кадру: вміщає й найбільший розмір

  // ---------- Керування ----------
  // Повертає каблучку або null, якщо браузер не може малювати 3D на відеокарті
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

    const shared = ['turn', 'pivot', 'lens', 'offset', 'scale', 'lamps'];
    const metal = build(METAL_VERTEX, METAL_FRAGMENT, [...shared, 'tone', 'engraving', 'isBand']);
    const stone = build(GEM_VERTEX, GEM_FRAGMENT, [...shared, 'eye', 'planes', 'planeCount', 'absorb', 'ior', 'fire']);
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
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.indices), gl.STATIC_DRAW);
        buffers.push(buffer);
      }
      gl.bindVertexArray(null);
      return {
        draw() {
          gl.bindVertexArray(array);
          if (mesh.indices) gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
          else gl.drawArrays(gl.TRIANGLES, 0, mesh.positions.length / 3);
        },
        free() {
          buffers.forEach((buffer) => gl.deleteBuffer(buffer));
          gl.deleteVertexArray(array);
        }
      };
    }

    // ---------- Гравіювання: напис малюється на 2D-полотні й накладається зсередини ----------
    const sheet = root.document.createElement('canvas');
    sheet.width = 2048;
    sheet.height = 192;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    function engrave(text, size, width) {
      const pen = sheet.getContext('2d');
      pen.fillStyle = '#000';
      pen.fillRect(0, 0, sheet.width, sheet.height);
      if (text) {
        const around = Math.PI * size;
        const across = sheet.height / width;           // точок на міліметр по ширині
        const along = sheet.width / around;            // і вздовж кола
        const height = Math.min(width * 0.62, 2.1);    // висота літер у міліметрах
        pen.font = `${height * across}px Forum, Georgia, serif`;
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        pen.fillStyle = '#fff';
        const wide = pen.measureText(text).width / across;
        const squeeze = Math.min(1, (around * 0.4) / wide);
        pen.save();
        pen.translate(sheet.width / 2, sheet.height / 2);
        pen.scale((along / across) * squeeze, 1);
        pen.fillText(text, 0, 0);
        pen.restore();
      }
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    let ring = null;
    const parts = { band: null, setting: null, gem: null };
    const keys = { band: '', setting: '', text: null };

    function replace(name, key, program, make) {
      if (keys[name] === key) return;
      keys[name] = key;
      parts[name]?.free();
      parts[name] = upload(program, make());
    }

    function setRing(next) {
      ring = { ...next };
      replace('band', `${ring.size}-${ring.width}`, metal, () => bandMesh(ring.size, ring.width));
      if (ring.stone !== 'none' && keys.setting !== ring.shape) {
        parts.gem?.free();
        parts.gem = upload(stone, gemMesh(gemPlanes(ring.shape)));
        replace('setting', ring.shape, metal, () => settingMesh(ring.shape));
      }
      const key = `${ring.engraving.trim()}|${ring.size}|${ring.width}`;
      if (keys.text !== key) {
        keys.text = key;
        engrave(ring.engraving.trim(), ring.size, ring.width);
      }
    }

    // yaw — оберт навколо вертикалі, pitch — нахил до глядача, pop — поява каменя (0…1)
    function render({ yaw, pitch, zoom = 1, pop = 1, quality = 1 }) {
      const ratio = Math.min(2, root.devicePixelRatio || 1) * quality;
      const width = Math.round(Math.min(1100, canvas.clientWidth * ratio));
      if (!width || !ring) return;
      const height = Math.round((width * canvas.clientHeight) / canvas.clientWidth);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const turn = rotation(yaw, pitch, 0);
      // GLSL читає матрицю стовпцями
      const columns = new Float32Array([0, 1, 2].flatMap((c) => turn.map((line) => line[c])));
      const lamps = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
      const top = ring.size / 2 + THICKNESS;
      const pivot = [0, 1.7, 0];
      const magnify = (CAMERA / VIEW_HALF) * zoom;
      const lens = [magnify * (height / width), magnify, CAMERA, 0];

      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);

      const prepare = (program, offset, scale) => {
        gl.useProgram(program.program);
        const u = program.uniforms;
        gl.uniformMatrix3fv(u.turn, false, columns);
        gl.uniformMatrix3fv(u.lamps, false, lamps);
        gl.uniform3fv(u.pivot, pivot);
        gl.uniform4fv(u.lens, lens);
        gl.uniform3fv(u.offset, offset);
        gl.uniform1f(u.scale, scale);
        return u;
      };

      let u = prepare(metal, [0, 0, 0], 1);
      gl.uniform3fv(u.tone, METAL_TONES[ring.metal]);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(u.engraving, 0);
      gl.uniform1f(u.isBand, 1);
      parts.band.draw();

      if (ring.stone === 'none') return;
      const scale = GEM_SCALE[ring.shape];
      const center = [0, top + GEM_LIFT * (scale / 3.15), 0];
      u = prepare(metal, center, scale);
      gl.uniform1f(u.isBand, 0);
      parts.setting.draw();

      const size = scale * pop;
      u = prepare(stone, center, size);
      const look = STONES[ring.stone];
      const planes = gemPlanes(ring.shape);
      const data = new Float32Array(MAX_PLANES * 4);
      planes.forEach((values, i) => data.set(values, i * 4));
      gl.uniform4fv(u.planes, data);
      gl.uniform1i(u.planeCount, planes.length);
      gl.uniform3fv(u.absorb, look.tint.map((value) => -Math.log(value) * look.depth));
      gl.uniform1f(u.ior, look.ior);
      gl.uniform1f(u.fire, look.fire);
      // Камера в координатах каменя: обернений поворот, потім зсув і масштаб
      const camera = [0, 1, 2].map((c) => turn[2][c] * CAMERA + pivot[c]);
      gl.uniform3fv(u.eye, times(sub(camera, center), 1 / size));
      parts.gem.draw();
    }

    // Після завантаження шрифту напис треба намалювати наново
    function redrawText() {
      keys.text = null;
      if (ring) setRing(ring);
    }

    return { setRing, render, redrawText };
  }

  return { create, bandMesh, gemMesh, gemPolygons, settingMesh, girdleRadius, crownHeight, METAL_TONES, GEM_SCALE, THICKNESS };
});
