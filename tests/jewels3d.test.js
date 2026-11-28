const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../src/js/logic.js');
const Jewels3D = require('../src/js/jewels3d.js');

const variants = Object.values(Logic.DESIGNS).flatMap((design) => ['sapphire', 'none'].flatMap((stone) =>
  (design.type === 'earrings' ? ['stud', 'drop'] : [undefined]).map((style) =>
    ({ ...design, stone, ...(style && { style }) }))));

for (const design of variants) {
  const name = [design.type, design.style, design.stone].filter(Boolean).join(' ');
  test(`3D-сцена «${name}»: коректна сітка, камені й місце для напису`, () => {
    const scene = Jewels3D.scene(design);
    const { positions, normals, uvs, indices } = scene.metal;
    const vertices = positions.length / 3;
    assert.ok(vertices > 1000);
    assert.equal(normals.length, positions.length);
    assert.equal(uvs.length, positions.length);
    assert.ok([positions, normals, uvs].every((list) => list.every(Number.isFinite)));
    assert.ok(indices.every((index) => index < vertices));
    const pairs = design.type === 'earrings' ? 2 : 1;
    assert.equal(scene.gems.length, design.stone === 'none' ? 0 : pairs);
    // Напис можливий тоді й лише тоді, коли його дозволяє конструктор
    assert.equal(Boolean(scene.face), Logic.canEngrave(design));
    assert.equal(uvs.some((value, i) => i % 3 === 2 && value > 0), Logic.canEngrave(design));
  });
}

test('довший браслет ширший, а довший ланцюжок підвіски спускається крутіше', () => {
  const extent = (design) => {
    const { positions } = Jewels3D.scene(design).metal;
    return Math.max(...positions.filter((_, i) => i % 3 === 0));
  };
  const { bracelet, pendant } = Logic.DESIGNS;
  assert.ok(extent({ ...bracelet, length: 21 }) > extent({ ...bracelet, length: 16 }) + 7);
  assert.ok(extent({ ...pendant, chain: 55 }) < extent({ ...pendant, chain: 40 }) - 5);
});

test('метал і напис не перебудовують модель, а форма — перебудовує', () => {
  const { bracelet } = Logic.DESIGNS;
  assert.equal(Jewels3D.shapeKey(bracelet), Jewels3D.shapeKey({ ...bracelet, metal: 'silver925', engraving: 'так' }));
  assert.notEqual(Jewels3D.shapeKey(bracelet), Jewels3D.shapeKey({ ...bracelet, length: 20 }));
  assert.notEqual(Jewels3D.shapeKey(bracelet), Jewels3D.shapeKey({ ...bracelet, stone: 'none' }));
});
