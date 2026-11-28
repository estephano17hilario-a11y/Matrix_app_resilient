'use strict';
// Datos de demostración: prendas ilustradas (SVG) + catálogo inicial.
// Se generan solo la primera vez, cuando todavía no existe data/db.json.
const fs = require('fs');
const path = require('path');

const INK = '#1b1b1f';

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

const star = (cx, cy, r, fill, stroke = 'none') => {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
    d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1);
  }
  return `<path d="${d}Z" fill="${fill}" stroke="${stroke}" stroke-width="4" stroke-linejoin="round"/>`;
};
const heart = (cx, cy, s, fill) =>
  `<path d="M${cx} ${cy + s * 0.9} C${cx - s * 1.6} ${cy - s * 0.2} ${cx - s * 0.7} ${cy - s * 1.2} ${cx} ${cy - s * 0.35} C${cx + s * 0.7} ${cy - s * 1.2} ${cx + s * 1.6} ${cy - s * 0.2} ${cx} ${cy + s * 0.9}Z" fill="${fill}"/>`;

const S = `stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"`;

function dress(c, back) {
  const d = shade(c, -0.16), l = shade(c, 0.5);
  return `
  <path d="M150 40 L142 122 M250 40 L258 122" fill="none" stroke="${INK}" stroke-width="17" stroke-linecap="round"/>
  <path d="M150 40 L142 122 M250 40 L258 122" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"/>
  <g ${S}>
    <path d="M128 116 Q200 ${back ? 116 : 158} 272 116 L286 208 C318 300 352 396 372 456 Q200 500 28 456 C48 396 82 300 114 208 Z" fill="${c}"/>
    <path d="M114 208 L286 208 L291 238 L109 238 Z" fill="${l}"/>
    <path d="M28 456 Q200 500 372 456 L378 474 Q200 520 22 474 Z" fill="${d}" transform="translate(0 -14)"/>
  </g>
  <g fill="none" stroke="${d}" stroke-width="5" stroke-linecap="round" opacity=".55">
    <path d="M168 244 Q150 360 112 462"/><path d="M232 244 Q250 360 288 462"/><path d="M200 244 L200 470"/>
  </g>
  ${back ? `
  <g ${S}><path d="M200 208 C150 168 120 196 150 226 C170 240 192 226 200 208 C208 226 230 240 250 226 C280 196 250 168 200 208Z" fill="${l}"/><circle cx="200" cy="212" r="13" fill="${d}"/></g>
  <path d="M196 120 L196 205" stroke="${d}" stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round"/>`
  : `${heart(200, 168, 17, l)}<path d="M200 186 Q200 200 200 208" stroke="${INK}" stroke-width="0"/>`}
  ${star(110, 330, 14, '#fff')}${star(285, 300, 11, '#fff')}${star(250, 400, 14, '#fff')}${star(150, 420, 10, '#fff')}
  <circle cx="190" cy="330" r="7" fill="#fff"/><circle cx="318" cy="410" r="6" fill="#fff"/><circle cx="76" cy="418" r="6" fill="#fff"/>`;
}

function tee(c, back) {
  const d = shade(c, -0.18), l = shade(c, 0.55);
  return `
  <g ${S}>
    <path d="M118 78 L44 128 L78 198 L122 170 L122 452 Q200 478 278 452 L278 170 L322 198 L356 128 L282 78 Q200 126 118 78Z" fill="${c}"/>
    <path d="M60 160 L98 183 M340 160 L302 183" fill="none"/>
    <path d="M122 440 Q200 466 278 440" fill="none" stroke="${d}" stroke-width="5"/>
  </g>
  <path d="M120 80 Q200 ${back ? 112 : 150} 280 80" fill="none" stroke="${INK}" stroke-width="22" stroke-linecap="round"/>
  <path d="M120 80 Q200 ${back ? 112 : 150} 280 80" fill="none" stroke="${d}" stroke-width="10" stroke-linecap="round"/>
  ${back ? `<rect x="182" y="120" width="36" height="22" rx="5" fill="${l}" stroke="${INK}" stroke-width="4"/>`
    : `<g ${S}><circle cx="200" cy="268" r="66" fill="${l}"/></g>${star(200, 268, 46, '#ffe600', INK)}
       <g fill="${d}" opacity=".9"><circle cx="132" cy="380" r="7"/><circle cx="268" cy="380" r="7"/><circle cx="200" cy="394" r="7"/></g>`}
  <g fill="none" stroke="${d}" stroke-width="5" stroke-linecap="round" opacity=".5"><path d="M150 190 Q146 330 152 430"/><path d="M250 190 Q254 330 248 430"/></g>`;
}

function shorts(c, back) {
  const d = shade(c, -0.18), l = shade(c, 0.5);
  return `
  <g ${S}>
    <path d="M108 128 H292 L336 408 Q300 432 262 412 L200 262 L138 412 Q100 432 64 408 Z" fill="${c}"/>
    <rect x="106" y="86" width="188" height="52" rx="12" fill="${d}"/>
  </g>
  <g fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round">
    <path d="M200 262 L200 138"/>
    ${back ? `<path d="M130 190 H176 V240 H130 Z M224 190 H270 V240 H224 Z" fill="${l}"/>`
      : `<path d="M186 108 Q168 150 176 176 M214 108 Q232 150 224 176" stroke="${l}" stroke-width="6"/>`}
  </g>
  ${back ? '' : `${star(110, 300, 14, '#fff')}${star(290, 330, 12, '#fff')}${star(246, 230, 10, '#fff')}<circle cx="100" cy="360" r="6" fill="#fff"/>`}
  <path d="M68 392 Q100 412 136 396 M264 396 Q300 412 332 392" fill="none" stroke="${l}" stroke-width="6" stroke-linecap="round"/>`;
}

function skirt(c, back) {
  const d = shade(c, -0.14), l = shade(c, 0.5);
  return `
  <g ${S}>
    <path d="M122 134 H278 C318 250 350 340 374 420 Q200 480 26 420 C50 340 82 250 122 134Z" fill="${c}"/>
    <path d="M44 372 Q200 436 356 372 C362 392 368 406 374 420 Q200 480 26 420 C32 406 38 392 44 372Z" fill="${l}"/>
    <rect x="118" y="88" width="164" height="54" rx="14" fill="${d}"/>
  </g>
  <g fill="none" stroke="${d}" stroke-width="5" stroke-linecap="round" opacity=".6">
    <path d="M160 142 Q140 270 96 392"/><path d="M200 142 L200 420"/><path d="M240 142 Q260 270 304 392"/>
  </g>
  ${back ? `<path d="M200 90 L200 138" stroke="${l}" stroke-width="6" stroke-dasharray="2 8" stroke-linecap="round"/>` : `${heart(200, 116, 12, l)}`}
  ${star(100, 300, 12, '#fff')}${star(300, 310, 12, '#fff')}${star(200, 250, 10, '#fff')}<circle cx="150" cy="350" r="6" fill="#fff"/><circle cx="256" cy="360" r="6" fill="#fff"/>`;
}

const KINDS = { dress, tee, shorts, skirt };

function garmentSvg(kind, hex, back) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" width="800" height="1000">${KINDS[kind](hex, !!back)}</svg>`;
}

const SIZES_KIDS = ['2', '4', '6', '8', '10', '12'];
const PALETTE = {
  Rosa: '#ff6fa8', Fucsia: '#ff1f7a', Lila: '#c9a8ee', Celeste: '#5cc8f2', Amarillo: '#ffd800',
  Naranja: '#ff8a1f', Lima: '#9be21b', Verde: '#4fcf6a', Azul: '#2f8cff', Durazno: '#ffa26b', Menta: '#6fe3c1',
};

function buildSeed(uploadsDir) {
  fs.mkdirSync(uploadsDir, { recursive: true });
  const now = Date.now();
  let n = 0;
  const mkColor = (kind, name, stock) => {
    const hex = PALETTE[name], key = `seed-${kind}-${hex.slice(1)}`;
    fs.writeFileSync(path.join(uploadsDir, key + '-f.svg'), garmentSvg(kind, hex, false));
    fs.writeFileSync(path.join(uploadsDir, key + '-b.svg'), garmentSvg(kind, hex, true));
    return {
      id: 'c' + (++n), name, hex,
      front: `/uploads/${key}-f.svg`, frontThumb: `/uploads/${key}-f.svg`, back: `/uploads/${key}-b.svg`,
      stock: Object.fromEntries(SIZES_KIDS.map((s, i) => [s, stock[i] ?? 0])),
    };
  };
  let order = 0;
  const prod = (o) => ({
    desc: '', oldPrice: null, isNew: false, featured: false, visible: true, sizes: SIZES_KIDS,
    createdAt: now - (++order) * 3600e3, updatedAt: now, ...o, id: 'p' + order,
  });

  const models = [
    { id: 'm1', name: 'Vestidos', emoji: '👗', subs: [{ id: 's1', name: 'Casual' }, { id: 's2', name: 'Fiesta' }] },
    { id: 'm2', name: 'Polos', emoji: '👕', subs: [{ id: 's3', name: 'Estampados' }, { id: 's4', name: 'Básicos' }] },
    { id: 'm3', name: 'Shorts', emoji: '🩳', subs: [{ id: 's5', name: 'Aventura' }, { id: 's6', name: 'Playa' }] },
    { id: 'm4', name: 'Faldas', emoji: '🎀', subs: [{ id: 's7', name: 'Tutú' }, { id: 's8', name: 'Plisadas' }] },
  ];

  const products = [
    prod({
      name: 'Vestido Fresita', audience: 'girl', modelId: 'm1', subId: 's1', price: 59.9, oldPrice: 79.9, isNew: true, featured: true,
      desc: 'Vestido de algodón suave con estrellitas y corazón. Ideal para el cole, el parque y los cumpleaños.',
      colors: [mkColor('dress', 'Rosa', [4, 6, 5, 3, 2, 1]), mkColor('dress', 'Lila', [2, 3, 0, 4, 1, 0]), mkColor('dress', 'Celeste', [0, 2, 3, 2, 0, 1])],
    }),
    prod({
      name: 'Vestido Estrellita Fiesta', audience: 'girl', modelId: 'm1', subId: 's2', price: 74.9, isNew: true,
      desc: 'Para brillar en todas las fiestas. Falda con vuelo y lazo en la espalda.',
      colors: [mkColor('dress', 'Fucsia', [3, 4, 4, 2, 2, 0]), mkColor('dress', 'Amarillo', [1, 2, 3, 3, 0, 0])],
    }),
    prod({
      name: 'Falda Tutú Arcoíris', audience: 'girl', modelId: 'm4', subId: 's7', price: 49.9, featured: true,
      desc: 'Tutú esponjoso con elástico cómodo. Combina con todo y gira de maravilla.',
      colors: [mkColor('skirt', 'Rosa', [5, 5, 4, 3, 2, 2]), mkColor('skirt', 'Lila', [3, 3, 2, 0, 0, 0]), mkColor('skirt', 'Menta', [2, 2, 2, 2, 1, 1])],
    }),
    prod({
      name: 'Polo Super Star', audience: 'unisex', modelId: 'm2', subId: 's3', price: 34.9,
      desc: 'Polo 100% algodón con estrella gigante. Para peques que son las estrellas del día.',
      colors: [mkColor('tee', 'Naranja', [6, 6, 5, 4, 3, 2]), mkColor('tee', 'Lima', [4, 4, 3, 2, 2, 0]), mkColor('tee', 'Celeste', [3, 3, 4, 4, 1, 1])],
    }),
    prod({
      name: 'Polo Explorador', audience: 'boy', modelId: 'm2', subId: 's3', price: 36.9, isNew: true,
      desc: 'Polo fresquito y resistente para aventuras al aire libre.',
      colors: [mkColor('tee', 'Verde', [3, 4, 4, 3, 2, 1]), mkColor('tee', 'Azul', [5, 5, 4, 4, 3, 2])],
    }),
    prod({
      name: 'Short Aventura', audience: 'boy', modelId: 'm3', subId: 's5', price: 39.9,
      desc: 'Short con cordón ajustable y bolsillos. Listo para correr, saltar y jugar.',
      colors: [mkColor('shorts', 'Azul', [4, 4, 3, 3, 2, 2]), mkColor('shorts', 'Naranja', [2, 3, 2, 0, 0, 0])],
    }),
    prod({
      name: 'Short Mini Flores', audience: 'girl', modelId: 'm3', subId: 's6', price: 37.9, oldPrice: 44.9,
      desc: 'Short ligero de verano con estrellitas. Suave, fresco y súper cómodo.',
      colors: [mkColor('shorts', 'Amarillo', [3, 3, 3, 2, 1, 1]), mkColor('shorts', 'Rosa', [0, 0, 0, 0, 0, 0])],
    }),
    prod({
      name: 'Vestido Mariposa', audience: 'girl', modelId: 'm1', subId: 's1', price: 64.9,
      desc: 'Vestido ligero con lazo atrás, perfecto para pasear.',
      colors: [mkColor('dress', 'Menta', [3, 3, 3, 3, 2, 1]), mkColor('dress', 'Durazno', [2, 2, 2, 1, 1, 0])],
    }),
  ];

  return {
    version: 1,
    rev: 0,
    settings: {
      storeName: 'Comikids',
      whatsapp: '51927781412',
      tagline: 'Ropa divertida para peques con mucha onda',
      announcement: '✨ Nueva colección ✨ Pide por WhatsApp ✨ Envíos a todo el Perú ✨ Moda para niñas y niños ✨',
      greeting: '¡Hola Comikids! 👋',
      currency: 'S/',
    },
    models,
    products,
  };
}

module.exports = { buildSeed, garmentSvg };
