/* SVG-ілюстрації прикрас. Повертає рядки розмітки, тому працює і без DOM.
   Тільки атрибути, без style="": політика безпеки сайту забороняє вбудовані стилі. */
(function (root) {
  'use strict';

  const Logic = typeof module !== 'undefined' && module.exports ? require('./logic.js') : root.Logic;
  const { gemFacets, facetLight, shade, STONES, METALS } = Logic;

  const REST_LIGHT = { x: -0.55, y: -0.65 };

  // Чотири відтінки металу: тінь, основний, відблиск, перехід
  const METAL_COLORS = {
    yellow585: ['#6F5118', '#DDB65E', '#FFF1C2', '#A77F2E'],
    yellow750: ['#7D530A', '#EDBC42', '#FFE89A', '#B5811A'],
    white585: ['#737B83', '#D9DFE4', '#FFFFFF', '#9BA4AD'],
    rose585: ['#7E4839', '#DF9F89', '#FFDDCF', '#AF6B58'],
    silver925: ['#5F676E', '#BFC6CB', '#F4F7F8', '#868E95'],
    yellow375: ['#6E5A2A', '#D6BD7E', '#F8ECC4', '#9E8647'],
    white750: ['#767E86', '#DDE2E6', '#FFFFFF', '#A0A9B1'],
    rose750: ['#824331', '#E29880', '#FFD6C6', '#B26650'],
    platinum950: ['#6A7078', '#CDD2D8', '#F7F9FB', '#949BA3'],
    silverGilt: ['#74561A', '#E3BF67', '#FFF0BC', '#AD8734'],
    silverBlack: ['#1F2226', '#585E66', '#A9B0B8', '#34383E']
  };

  const round = (value) => Math.round(value * 100) / 100;

  function gradient(id, metal) {
    const offsets = [0, 0.34, 0.52, 1];
    const colors = METAL_COLORS[metal];
    return `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${offsets
      .map((offset, i) => `<stop offset="${offset}" stop-color="${colors[i]}"/>`)
      .join('')}</linearGradient>`;
  }

  // Камінь із гранями. Кожна грань отримує колір залежно від напрямку світла.
  function gem({ shape = 'round', stone, cx, cy, r, light = REST_LIGHT }) {
    const { color } = STONES[stone];
    return gemFacets(shape).map((item) => {
      const points = item.points.map(([x, y]) => `${round(cx + x * r)},${round(cy + y * r)}`).join(' ');
      const fill = shade(color, facetLight(item, light));
      return `<polygon points="${points}" fill="${fill}" stroke="${fill}" stroke-width=".4" stroke-linejoin="round"/>`;
    }).join('');
  }

  // Камінь в оправі з чотирма крапанами
  function setStone({ shape, stone, cx, cy, r, paint }) {
    const prongs = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
      .map(([x, y]) => `<circle cx="${round(cx + x * r * (shape === 'round' ? 0.72 : 0.58))}" cy="${round(cy + y * r * 0.72)}" r="${round(r * 0.14)}" fill="${paint}"/>`)
      .join('');
    return `${gem({ shape, stone, cx, cy, r })}${prongs}`;
  }

  const band = (cx, cy, rx, ry, width, paint) =>
    `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${paint}" stroke-width="${width}"/>`;

  const PIECES = {
    ring({ paint, stone, shape }) {
      const body = band(100, 122, 52, 50, 13, paint)
        + '<ellipse cx="100" cy="122" rx="46" ry="44" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="1.5"/>';
      if (stone === 'none') return body;
      return `${body}<path d="M80 76 L87 60 H113 L120 76 Z" fill="${paint}"/>${setStone({ shape, stone, cx: 100, cy: 57, r: 23, paint })}`;
    },
    earrings({ paint, stone, shape }) {
      return [62, 138].map((x) => {
        const hook = `<path d="M${x} 78 V52 C${x} 28 ${x + 24} 30 ${x + 22} 52" fill="none" stroke="${paint}" stroke-width="3.5" stroke-linecap="round"/>`;
        const drop = stone === 'none'
          ? band(x, 112, 25, 32, 8, paint)
          : `${band(x, 112, 24, 31, 4, paint)}${setStone({ shape, stone, cx: x, cy: 112, r: 21, paint })}`;
        return hook + drop;
      }).join('');
    },
    pendant({ paint, stone, shape }) {
      const chain = `<path d="M34 18 C44 70 74 92 100 98 C126 92 156 70 166 18" fill="none" stroke="${paint}" stroke-width="3" stroke-dasharray="7 2.5" stroke-linecap="round"/>`;
      const bail = band(100, 106, 6, 9, 3.5, paint);
      const charm = stone === 'none'
        ? `<path d="M100 114 C130 140 132 172 100 176 C68 172 70 140 100 114 Z" fill="${paint}"/>`
        : `${band(100, 144, 29, 31, 5, paint)}${setStone({ shape, stone, cx: 100, cy: 144, r: 26, paint })}`;
      return chain + bail + charm;
    },
    bracelet({ paint, stone, shape }) {
      const links = Array.from({ length: 22 }, (_, i) => {
        const angle = (i / 22) * Math.PI * 2;
        const x = round(100 + Math.cos(angle) * 72);
        const y = round(104 + Math.sin(angle) * 46);
        const turn = round((Math.atan2(Math.cos(angle) * 46, -Math.sin(angle) * 72) * 180) / Math.PI);
        return `<ellipse cx="${x}" cy="${y}" rx="11" ry="6" fill="none" stroke="${paint}" stroke-width="3.6" transform="rotate(${turn} ${x} ${y})"/>`;
      }).join('');
      return stone === 'none' ? links : links + setStone({ shape, stone, cx: 100, cy: 150, r: 17, paint });
    }
  };

  // id градієнта має бути унікальним на сторінці, тому передається uid
  function piece({ type, metal, stone = 'none', shape = 'round', uid }) {
    if (!Object.hasOwn(PIECES, type) || !Object.hasOwn(METALS, metal)) throw new RangeError('Невідома прикраса');
    const id = `metal-${uid}`;
    return `<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false"><defs>${gradient(id, metal)}</defs>${PIECES[type]({ paint: `url(#${id})`, stone, shape })}</svg>`;
  }

  const api = { gem, gradient, piece, METAL_COLORS, REST_LIGHT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Draw = api;
})(this);
