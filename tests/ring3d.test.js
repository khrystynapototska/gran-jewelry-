const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../src/js/logic.js');
const Gem3D = require('../src/js/gem3d.js');
const Ring3D = require('../src/js/ring3d.js');

const triples = (list) => Array.from({ length: list.length / 3 }, (_, i) => list.slice(i * 3, i * 3 + 3));
const SHAPES = Object.keys(Logic.SHAPES);

test('3D-шинка має вибраний внутрішній діаметр і ширину в міліметрах', () => {
  for (const [size, width] of [[14, 2], [17, 3], [23, 6], [18.5, 4.5]]) {
    const points = triples(Ring3D.bandMesh(size, width).positions);
    const radii = points.map(([x, y]) => Math.hypot(x, y));
    assert.ok(Math.abs(Math.min(...radii) * 2 - size) < 0.01, `діаметр ${size}`);
    assert.ok(Math.abs(Math.max(...radii) - (size / 2 + Ring3D.THICKNESS)) < 0.01, 'товщина');
    assert.ok(Math.abs(Math.max(...points.map((p) => p[2])) * 2 - width) < 0.01, `ширина ${width}`);
  }
});

test('нормалі шинки одиничні й дивляться назовні з металу', () => {
  const mesh = Ring3D.bandMesh(17, 4);
  const points = triples(mesh.positions);
  triples(mesh.normals).forEach(([nx, ny, nz], i) => {
    assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-6);
    // Від середини перерізу до точки поверхні нормаль має дивитися в той самий бік
    const [x, y, z] = points[i];
    const radius = Math.hypot(x, y);
    const middle = 17 / 2 + Ring3D.THICKNESS / 2;
    const outward = (nx * (x / radius) + ny * (y / radius)) * (radius - middle) + nz * z;
    assert.ok(outward > 0, `вершина ${i}`);
  });
  assert.ok(points.length <= 65536 && mesh.indices.every((index) => index < points.length));
});

for (const shape of SHAPES) {
  test(`3D-камінь ${shape}: сітка замкнена, а трикутники дивляться назовні`, () => {
    const mesh = Ring3D.gemMesh(Gem3D.gemPlanes(shape));
    const points = triples(mesh.positions);
    const normals = triples(mesh.normals);
    const key = (p) => p.map((v) => v.toFixed(3)).join();
    const edges = new Map();
    for (let i = 0; i < points.length; i += 3) {
      const [a, b, c] = points.slice(i, i + 3);
      const u = b.map((v, k) => v - a[k]);
      const w = c.map((v, k) => v - a[k]);
      const face = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      assert.ok(face.reduce((sum, v, k) => sum + v * normals[i][k], 0) > -1e-9, 'трикутник вивернутий');
      for (const [from, to] of [[a, b], [b, c], [c, a]]) {
        const name = [key(from), key(to)].sort().join('|');
        edges.set(name, (edges.get(name) || 0) + 1);
      }
    }
    const open = [...edges.values()].filter((count) => count !== 2).length;
    assert.equal(open, 0, `незамкнених ребер: ${open}`);
  });

  test(`оправа для огранки ${shape} тримає камінь зверху`, () => {
    const planes = Gem3D.gemPlanes(shape);
    const mesh = Ring3D.settingMesh(shape);
    const points = triples(mesh.positions);
    assert.ok(points.length <= 65536 && mesh.indices.every((index) => index < points.length));
    assert.ok(mesh.positions.every(Number.isFinite) && mesh.normals.every(Number.isFinite));
    // Кінчики крапанів заходять на верхні грані, а не висять поруч із каменем
    const claws = points.filter(([x, y, z]) => y > Ring3D.crownHeight(planes, x, z)
      && Math.hypot(x, z) < Ring3D.girdleRadius(planes, Math.atan2(z, x)) * 0.95);
    assert.ok(claws.length > 20, String(claws.length));
  });
}

test('кожен метал, камінь і огранка конструктора мають вигляд у 3D', () => {
  for (const metal of Object.keys(Logic.METALS)) assert.ok(Ring3D.METAL_TONES[metal], metal);
  for (const stone of Object.keys(Logic.STONES).filter((name) => name !== 'none')) assert.ok(Gem3D.STONES[stone], stone);
  for (const shape of SHAPES) assert.ok(Ring3D.GEM_SCALE[shape], shape);
});
