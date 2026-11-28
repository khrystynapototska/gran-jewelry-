/*
 * Ограновий камінь, у якому світло прораховується наживо (WebGL2).
 * Камінь — це опуклий багатогранник: кожна грань задана площиною [nx, ny, nz, d].
 * Для кожної точки екрана промінь заходить у камінь, кілька разів відбивається
 * всередині й виходить назовні, де бачить «студію» з джерелами світла.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root, require('./logic.js'));
  else root.Gem3D = factory(root, root.Logic);
})(this, function (root, Logic) {
  'use strict';

  const MAX_PLANES = 80;
  const RAD = Math.PI / 180;

  // ---------- Геометрія огранок ----------
  function plane(azimuth, tilt, radius, height, down) {
    // Грань, нахилена під кутом tilt до горизонту, проходить через точку (radius, height)
    const flat = Math.sin(tilt * RAD);
    const up = Math.cos(tilt * RAD) * (down ? -1 : 1);
    return [flat * Math.cos(azimuth * RAD), up, flat * Math.sin(azimuth * RAD), flat * radius + up * height];
  }

  // Кругла діамантова огранка: майданчик, корона, пояс і павільйон
  function brilliant() {
    const girdle = 0.03;
    const table = 0.57;
    const crown = 0.3;
    const top = girdle + crown;
    const crownTilt = Math.atan(crown / (1 - table)) / RAD;
    const planes = [[0, 1, 0, top]];
    for (let k = 0; k < 8; k += 1) {
      planes.push(plane(k * 45, crownTilt, 1, girdle));
      planes.push(plane(k * 45 + 22.5, 22, table * Math.cos(22.5 * RAD), top));
      planes.push(plane(k * 45, 40.75, 1, -girdle, true));
    }
    for (let k = 0; k < 16; k += 1) {
      const azimuth = k * 22.5 + 11.25;
      planes.push(plane(azimuth, 41.5, 0.985, girdle));
      planes.push(plane(azimuth, 42, 0.982, -girdle, true));
      planes.push([Math.cos(azimuth * RAD), 0, Math.sin(azimuth * RAD), 0.983]);
    }
    return planes;
  }

  // Овальна огранка — та сама кругла, стиснута по ширині
  function oval() {
    const squeeze = 0.76;
    return brilliant().map(([x, y, z, d]) => {
      const length = Math.hypot(x / squeeze, y, z);
      return [x / squeeze / length, y / length, z / length, d / length];
    });
  }

  // Смарагдова огранка (і квадратний ашер): прямокутник зі зрізаними кутами та грані сходинками
  function stepCut(halfWidth = 0.74, halfLength = 1, corner = 0.3) {
    const girdle = 0.03;
    // [відступ від краю, висота] для кожної сходинки
    const crown = [[0, girdle], [0.07, 0.13], [0.17, 0.22], [0.31, 0.28]];
    const pavilion = [[0, -girdle], [0.11, -0.23], [0.3, -0.46], [0.6, -0.64]];
    const diagonal = (halfWidth + halfLength - corner) * Math.SQRT1_2;
    const sides = [0, 45, 90, 135, 180, 225, 270, 315].map((azimuth) => ({
      azimuth,
      reach: azimuth % 90 ? diagonal : (azimuth % 180 ? halfLength : halfWidth)
    }));
    const planes = [[0, 1, 0, crown[3][1]]];
    for (const { azimuth, reach } of sides) {
      const x = Math.cos(azimuth * RAD);
      const z = Math.sin(azimuth * RAD);
      planes.push([x, 0, z, reach]);
      for (const [profile, down] of [[crown, false], [pavilion, true]]) {
        for (let i = 0; i < 3; i += 1) {
          const [inset, height] = profile[i];
          const [nextInset, nextHeight] = profile[i + 1];
          const tilt = Math.atan(Math.abs(nextHeight - height) / (nextInset - inset)) / RAD;
          planes.push(plane(azimuth, tilt, reach - inset, height, down));
        }
      }
    }
    return planes;
  }

  // ---------- Вершини багатогранника ----------
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => times(a, 1 / (Math.hypot(...a) || 1));

  // Вершини опуклого багатогранника — точки перетину трьох площин, що не виходять за інші.
  // Повертає по багатокутнику на кожну площину або null, якщо вона не виходить на поверхню
  function planeFaces(planes) {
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
    });
  }
  const gemPolygons = (planes) => planeFaces(planes).filter(Boolean);

  const area = ({ points }) => points.slice(1, -1).reduce((sum, point, i) =>
    sum + Math.hypot(...cross(sub(point, points[0]), sub(points[i + 2], points[0]))) / 2, 0);

  // Огранка за контуром: поясок, два яруси корони й павільйону вздовж кожної сторони
  function outlineCut(shape) {
    const outline = Logic.cutOutline(shape);
    // [відступ від краю, висота]
    const crown = [[0, 0.03], [0.14, 0.15], [0.31, 0.235]];
    const pavilion = [[0, -0.03], [0.13, -0.165], [0.3, -0.33]];
    const planes = [[0, 1, 0, crown[2][1]]];
    outline.forEach(([x0, z0], i) => {
      const [x1, z1] = outline[(i + 1) % outline.length];
      const length = Math.hypot(x1 - x0, z1 - z0);
      const [nx, nz] = [(z1 - z0) / length, -(x1 - x0) / length];
      const reach = nx * x0 + nz * z0;
      const azimuth = Math.atan2(nz, nx) / RAD;
      planes.push([nx, 0, nz, reach]);
      for (const [profile, down] of [[crown, false], [pavilion, true]]) {
        for (let tier = 0; tier < 2; tier += 1) {
          const [inset, height] = profile[tier];
          const [nextInset, nextHeight] = profile[tier + 1];
          const tilt = Math.atan(Math.abs(nextHeight - height) / (nextInset - inset)) / RAD;
          planes.push(plane(azimuth, tilt, reach - inset, height, down));
        }
      }
    });
    // Біля гострих кутів частина граней ховається за сусідніми: такі не потрібні
    const faces = planeFaces(planes);
    return planes.filter((_, i) => faces[i] && area(faces[i]) > 0.002);
  }

  const CUTS = {
    round: brilliant,
    oval,
    emerald: () => stepCut(),
    asscher: () => stepCut(0.9, 0.9, 0.34),
    cushion: () => outlineCut('cushion'),
    princess: () => outlineCut('princess'),
    pear: () => outlineCut('pear'),
    marquise: () => outlineCut('marquise')
  };
  const cache = new Map();
  function gemPlanes(shape) {
    if (!Object.hasOwn(CUTS, shape)) throw new RangeError('Невідома огранка');
    if (!cache.has(shape)) cache.set(shape, CUTS[shape]());
    return cache.get(shape);
  }

  // ---------- Камені ----------
  // tint — колір світла після проходження каменя, ior — заломлення, fire — розклад на кольори
  const STONES = {
    sapphire: { tint: [0.24, 0.43, 0.93], ior: 1.77, fire: 0.018, depth: 0.74 },
    emerald: { tint: [0.16, 0.83, 0.54], ior: 1.58, fire: 0.014, depth: 0.68 },
    ruby: { tint: [0.93, 0.14, 0.28], ior: 1.77, fire: 0.018, depth: 0.7 },
    diamond: { tint: [0.965, 0.982, 1.0], ior: 2.42, fire: 0.06, depth: 0.35 },
    zirconia: { tint: [0.93, 0.965, 0.985], ior: 2.16, fire: 0.045, depth: 0.4 },
    amethyst: { tint: [0.66, 0.38, 0.9], ior: 1.55, fire: 0.013, depth: 0.7 },
    citrine: { tint: [0.98, 0.72, 0.18], ior: 1.55, fire: 0.013, depth: 0.62 },
    garnet: { tint: [0.7, 0.1, 0.17], ior: 1.79, fire: 0.02, depth: 0.86 },
    peridot: { tint: [0.65, 0.88, 0.22], ior: 1.67, fire: 0.018, depth: 0.6 },
    topaz: { tint: [0.2, 0.7, 0.95], ior: 1.62, fire: 0.014, depth: 0.62 },
    aquamarine: { tint: [0.62, 0.9, 0.93], ior: 1.58, fire: 0.013, depth: 0.6 },
    morganite: { tint: [0.98, 0.7, 0.66], ior: 1.58, fire: 0.013, depth: 0.55 },
    tanzanite: { tint: [0.42, 0.34, 0.9], ior: 1.69, fire: 0.019, depth: 0.74 },
    spinel: { tint: [0.1, 0.095, 0.12], ior: 1.72, fire: 0.01, depth: 0.95 }
  };

  // Спільне для каменя на головній і 3D-каблучки (ring3d.js): джерела світла
  const STUDIO_GLSL = `uniform mat3 lamps;     // поворот джерел світла
float banding = 1.0;    // сила темних смуг тла
float panel(vec3 d, vec3 center, float inner, float outer) {
  return smoothstep(outer, inner, 1.0 - dot(d, normalize(center)));
}

// Студія: м'яке тло, темні смуги для контрасту та кілька яскравих ламп
vec3 studio(vec3 world) {
  vec3 d = lamps * world;
  vec3 light = mix(vec3(0.17, 0.18, 0.26), vec3(0.98, 0.99, 1.05), smoothstep(-0.55, 0.85, d.y));
  light *= mix(0.89, 0.66 + 0.46 * smoothstep(-0.25, 0.35, sin(atan(d.z, d.x) * 7.0 + d.y * 3.0)), banding);
  light += vec3(3.6, 3.5, 3.3) * panel(d, vec3(-0.55, 0.65, 0.52), 0.025, 0.075);
  light += vec3(2.4, 2.5, 2.9) * panel(d, vec3(0.72, 0.28, 0.40), 0.012, 0.045);
  light += vec3(2.8, 2.6, 2.4) * panel(d, vec3(0.10, 0.92, -0.38), 0.018, 0.055);
  light += vec3(1.8, 1.9, 2.2) * panel(d, vec3(-0.80, -0.10, -0.30), 0.010, 0.040);
  light += vec3(5.0) * panel(d, vec3(0.28, 0.45, 0.85), 0.002, 0.010);
  light += vec3(4.0) * panel(d, vec3(-0.30, -0.25, 0.92), 0.002, 0.009);
  return light;
}`;

  // Спільна оптика каменя. Потребує STUDIO_GLSL перед собою
  const OPTICS_GLSL = `#define MAX_PLANES ${MAX_PLANES}
uniform vec4 planes[MAX_PLANES];
uniform int planeCount;
uniform vec3 absorb;
uniform float ior;
uniform float fire;

float fresnel(float cosine) {
  float base = pow((ior - 1.0) / (ior + 1.0), 2.0);
  return base + (1.0 - base) * pow(1.0 - clamp(cosine, 0.0, 1.0), 5.0);
}

float leave(vec3 from, vec3 ray, out vec3 normal) {
  float far = 1e9;
  for (int i = 0; i < MAX_PLANES; i++) {
    if (i >= planeCount) break;
    float facing = dot(ray, planes[i].xyz);
    if (facing <= 1e-6) continue;
    float t = (planes[i].w - dot(from, planes[i].xyz)) / facing;
    if (t < far) { far = t; normal = planes[i].xyz; }
  }
  return max(far, 0.0);
}

// Промінь уже на поверхні каменя: частина відбивається, решта кілька разів гуляє всередині
vec3 shadeGem(vec3 point, vec3 ray, vec3 normal, mat3 toWorld) {
  float shine = fresnel(-dot(ray, normal));
  vec3 result = shine * studio(toWorld * reflect(ray, normal));
  vec3 strength = vec3(1.0 - shine);
  vec3 inside = refract(ray, normal, 1.0 / ior);

  for (int bounce = 0; bounce < 6; bounce++) {
    vec3 face;
    float travel = leave(point, inside, face);
    point += inside * travel;
    strength *= exp(-absorb * travel);
    vec3 outward = refract(inside, -face, ior);
    if (dot(outward, outward) > 0.0) {
      // Червоний, зелений і синій заломлюються трохи по-різному: це «гра вогню»
      vec3 red = refract(inside, -face, ior - fire);
      vec3 blue = refract(inside, -face, ior + fire);
      if (dot(red, red) == 0.0) red = outward;
      if (dot(blue, blue) == 0.0) blue = outward;
      vec3 seen = vec3(studio(toWorld * red).r, studio(toWorld * outward).g, studio(toWorld * blue).b);
      float back = fresnel(dot(outward, face));
      result += strength * (1.0 - back) * seen;
      strength *= back;
    }
    inside = reflect(inside, face);
  }
  return result + strength * studio(toWorld * inside) * 0.7;
}`;

  const VERTEX = `#version 300 es
in vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }`;

  const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;
uniform mat3 toGem;     // зі світу в координати каменя
out vec4 color;
${STUDIO_GLSL}
${OPTICS_GLSL}

bool enter(vec3 from, vec3 ray, out float near, out vec3 normal) {
  near = -1e9;
  float far = 1e9;
  for (int i = 0; i < MAX_PLANES; i++) {
    if (i >= planeCount) break;
    float facing = dot(ray, planes[i].xyz);
    float gap = planes[i].w - dot(from, planes[i].xyz);
    if (abs(facing) < 1e-6) {
      if (gap < 0.0) return false;
      continue;
    }
    float t = gap / facing;
    if (facing < 0.0) {
      if (t > near) { near = t; normal = planes[i].xyz; }
    } else {
      far = min(far, t);
    }
  }
  return near < far && near > 0.0;
}

vec3 trace(vec3 from, vec3 ray, out bool hit) {
  float t;
  vec3 normal;
  hit = enter(from, ray, t, normal);
  if (!hit) return vec3(0.0);
  return shadeGem(from + ray * t, ray, normal, transpose(toGem));
}

void main() {
  vec3 total = vec3(0.0);
  float covered = 0.0;
  // Чотири промені на точку згладжують краї граней
  for (int sampleIndex = 0; sampleIndex < 4; sampleIndex++) {
    vec2 offset = vec2(float(sampleIndex % 2), float(sampleIndex / 2)) * 0.5 - 0.25;
    vec2 uv = ((gl_FragCoord.xy + offset) * 2.0 - size) / min(size.x, size.y);
    vec3 eye = vec3(0.0, 0.0, 7.0);
    vec3 ray = normalize(vec3(uv * 1.24, 0.0) - eye);
    bool hit;
    vec3 light = trace(toGem * eye + vec3(0.0, -0.16, 0.0), toGem * ray, hit);
    if (hit) {
      vec3 toned = vec3(1.0) - exp(-light * 1.6);
      total += pow(toned, vec3(0.92));
      covered += 1.0;
    }
  }
  color = vec4(total / 4.0, covered / 4.0);
}`;

  // Матриця повороту: спершу навколо власної осі каменя, потім нахил до глядача
  function rotation(spin, tilt, roll) {
    const [cs, ss] = [Math.cos(spin), Math.sin(spin)];
    const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
    const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
    const multiply = (a, b) => a.map((row) => b[0].map((_, j) => row.reduce((sum, value, k) => sum + value * b[k][j], 0)));
    const aroundY = [[cs, 0, ss], [0, 1, 0], [-ss, 0, cs]];
    const aroundX = [[1, 0, 0], [0, ct, -st], [0, st, ct]];
    const aroundZ = [[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]];
    return multiply(aroundZ, multiply(aroundX, aroundY));
  }

  // Повертає керування каменем або null, якщо браузер не вміє WebGL2
  function create(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: true, alpha: true, failIfMajorPerformanceCaveat: true });
    if (!gl) return null;

    const shader = (type, source) => {
      const made = gl.createShader(type);
      gl.shaderSource(made, source);
      gl.compileShader(made);
      return made;
    };
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const at = (name) => gl.getUniformLocation(program, name);
    const uniforms = {
      planes: at('planes'), planeCount: at('planeCount'), size: at('size'), toGem: at('toGem'),
      lamps: at('lamps'), absorb: at('absorb'), ior: at('ior'), fire: at('fire')
    };
    // WebGL чекає стовпці; транспонована матриця повороту є оберненою
    const rows = (matrix) => new Float32Array(matrix.flat());

    function setStone(stone, shape) {
      const look = STONES[stone];
      const planes = gemPlanes(shape);
      const data = new Float32Array(MAX_PLANES * 4);
      planes.forEach((values, i) => data.set(values, i * 4));
      gl.uniform4fv(uniforms.planes, data);
      gl.uniform1i(uniforms.planeCount, planes.length);
      gl.uniform3fv(uniforms.absorb, look.tint.map((value) => -Math.log(value) * look.depth));
      gl.uniform1f(uniforms.ior, look.ior);
      gl.uniform1f(uniforms.fire, look.fire);
    }

    function render({ spin, tilt, roll, lightX, lightY, quality = 1 }) {
      // Не більше 760 точок по стороні: цього досить для чіткості й не перевантажує відеокарту
      const side = Math.round(Math.min(760, canvas.clientWidth * Math.min(2, root.devicePixelRatio || 1)) * quality);
      if (!side) return;
      if (canvas.width !== side) {
        canvas.width = side;
        canvas.height = side;
      }
      gl.viewport(0, 0, side, side);
      gl.uniform2f(uniforms.size, side, side);
      // Рядки матриці, записані як стовпці, дають обернений поворот (світ → камінь)
      gl.uniformMatrix3fv(uniforms.toGem, false, rows(rotation(spin, tilt, roll)));
      gl.uniformMatrix3fv(uniforms.lamps, false, rows(rotation(lightX, lightY, 0)));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    return { setStone, render };
  }

  return { gemPlanes, gemPolygons, create, rotation, STONES, MAX_PLANES, STUDIO_GLSL, OPTICS_GLSL };
});
