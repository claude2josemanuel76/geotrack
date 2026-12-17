/* ============================================================
   HINCA Suite · Formas reales de los perfiles
   ------------------------------------------------------------
   De aquí salen tanto la sección del elemento como la coronación
   que se ve en la vista 3D, para que las dos dibujen lo mismo.

   Las tablestacas se describen por su poligonal en planta: es la
   sección del muro cortado por un plano horizontal, que es como
   las dan los catálogos. Los carriles, por su silueta en el plano
   vertical.
   ============================================================ */

/**
 * Poligonal en planta de una tablestaca, repetida nPasos veces.
 * Coordenadas en metros: u a lo largo del muro, v hacia el trasdós.
 * @returns {{pts: number[][], tipo: string}}
 */
const nudos = (n, b, v) => Array.from({ length: n + 1 }, (_, k) => [k * b, v(k)]);

/**
 * @param {object} t        perfil del catálogo
 * @param {number} nPasos   repeticiones del perfil
 * @param {string} orient   hacia dónde mira la cara ancha del sombrero:
 *                          'intrados' (a la excavación, por defecto) o 'trasdos'
 */
export function plantaTablestaca(t, nPasos, orient = 'intrados') {
  const giro = orient === 'trasdos' ? 1 : -1;
  const vuelta = r => (giro === 1 ? r : {
    ...r,
    pts: r.pts.map(([u, v]) => [u, -v]),
    nudos: (r.nudos || []).map(([u, v]) => [u, -v]),
  });
  return vuelta(plantaBase(t, nPasos));
}

function plantaBase(t, nPasos) {
  const b = (t ? t.b : 600) / 1000, h = (t ? t.h : 300) / 1000;
  const fam = ((t && (t.fam || t.serie)) || '').toLowerCase();
  const p = [], add = (u, v) => p.push([u, v]);

  /* Chapa KANALA KD: no es un sombrero sino una chapa grecada con DOS valles
     por ancho útil y los enclavamientos curvados en los dos extremos. Reparto
     del ancho, simétrico y con los valles más largos que las crestas:
       0,05 cresta · 0,09 alma · 0,22 valle · 0,09 alma · 0,10 cresta ·
       0,09 alma · 0,22 valle · 0,09 alma · 0,05 cresta                 */
  if (fam.includes('kanala') || /^kd\b/i.test((t && t.nom) || '')) {
    const T = h / 2, F = -h / 2, lab = 0.11 * h;
    for (let k = 0; k < nPasos; k++) {
      const o = k * b;
      add(o + 0.02 * b, T + lab);                    // labio de enclavamiento
      add(o + 0.05 * b, T);
      add(o + 0.14 * b, F); add(o + 0.36 * b, F);    // primer valle
      add(o + 0.45 * b, T); add(o + 0.55 * b, T);    // cresta central
      add(o + 0.64 * b, F); add(o + 0.86 * b, F);    // segundo valle
      add(o + 0.95 * b, T);
      add(o + 0.98 * b, T + lab);                    // labio de enclavamiento
    }
    return {
      pts: p,
      tipo: 'Chapa grecada de dos valles · KANALA KD',
      nudos: nudos(nPasos, b, () => T + lab),
    };
  }

  /* KL de Ischebeck: sombrero de cresta estrecha y almas a 60º, con alas
     anchas a cada lado (KL III: 700 de ancho, 150 de canto) */
  if (fam.includes('kl ')) {
    const alma = h / Math.tan(60 * Math.PI / 180), cresta = 0.23 * b;
    const ala = (b - cresta - 2 * alma) / 2;
    for (let k = 0; k < nPasos; k++) {
      const o = k * b;
      add(o, -h / 2);
      add(o + ala, -h / 2);
      add(o + ala + alma, h / 2);
      add(o + ala + alma + cresta, h / 2);
      add(o + b - ala, -h / 2);
    }
    add(nPasos * b, -h / 2);
    return { pts: p, tipo: 'Sombrero trapecial · KL Ischebeck', nudos: nudos(nPasos, b, () => -h / 2) };
  }

  /* Sombrero trapecial: cara ancha plana, dos almas inclinadas y dos alas
     cortas con el enclavamiento en la punta. Es la forma de las tres familias
     del catálogo SBH / Iguazuri —chapa KANALA KD, perfil ligero LP y OMEGA—,
     que solo se diferencian en lo profundo del sombrero. */
  if (fam.includes('omega') || fam.includes('kanala') || fam.includes('ligero')
      || /^(kd|lp)\b/i.test(t && t.nom || '')) {
    const ala = 0.10 * b, alma = 0.12 * b;        // desarrollo horizontal de cada tramo
    for (let k = 0; k < nPasos; k++) {
      const o = k * b;
      add(o, -h / 2);                              // punta del ala, con el enclavamiento
      add(o + ala, -h / 2);                        // ala
      add(o + ala + alma, h / 2);                  // alma inclinada
      add(o + b - ala - alma, h / 2);              // cara ancha
      add(o + b - ala, -h / 2);                    // alma opuesta
    }
    add(nPasos * b, -h / 2);
    const nom = (t && t.fam) || '';
    return {
      pts: p,
      tipo: nom.toLowerCase().includes('kanala') ? 'Sombrero trapecial · chapa KANALA'
          : nom.toLowerCase().includes('ligero') ? 'Sombrero trapecial · perfil ligero LP'
          : 'Sombrero trapecial · OMEGA',
      nudos: nudos(nPasos, b, () => -h / 2),
    };
  }
  if (fam.includes('zeta') || fam.startsWith('az')) { // Z, enclavamiento en las alas
    for (let k = 0; k < nPasos; k++) {
      const o = k * b;
      if (k % 2 === 0) { add(o, -h / 2); add(o + 0.35 * b, -h / 2); add(o + 0.65 * b, h / 2); }
      else { add(o, h / 2); add(o + 0.35 * b, h / 2); add(o + 0.65 * b, -h / 2); }
    }
    add(nPasos * b, nPasos % 2 === 0 ? -h / 2 : h / 2);
    return { pts: p, tipo: 'Z (enclavamiento en las alas)',
             nudos: nudos(nPasos, b, k => (k % 2 === 0 ? -h / 2 : h / 2)) };
  }
  if (fam.includes('gu') || fam.includes('pu') || fam.includes('larssen')) {
    for (let k = 0; k < nPasos; k++) {
      const o = k * b, s = (k % 2 === 0) ? 1 : -1;
      add(o, 0); add(o + 0.20 * b, s * h / 2); add(o + 0.80 * b, s * h / 2);
    }
    add(nPasos * b, 0);
    return { pts: p, tipo: 'U (enclavamiento en el eje)', nudos: nudos(nPasos, b, () => 0) };
  }
  for (let k = 0; k < nPasos; k++) {                  // forma de reserva, trapecial simple
    const o = k * b;
    add(o, -h / 2); add(o + 0.18 * b, h / 2); add(o + 0.82 * b, h / 2);
  }
  add(nPasos * b, -h / 2);
  return { pts: p, tipo: 'Trapecial', nudos: nudos(nPasos, b, () => -h / 2) };
}

/**
 * Silueta de un carril en el plano vertical, centrada en el origen.
 * Se construye con las cotas de catálogo: canto, ancho de patín, ancho de
 * cabeza, espesor de alma y espesor de patín. Si alguna falta se estima
 * con proporciones del tipo correspondiente, pero los catálogos de fábrica
 * las traen todas.
 *
 * Vignole (EN 13674): patín ancho y delgado, alma esbelta, cabeza alta.
 * Grúa (DIN 536): casi simétrico, alma muy gruesa y cabeza ancha y plana.
 *
 * Coordenadas en metros: u transversal, w vertical hacia arriba.
 * @returns {{pts: number[][], tipo: string, cotas: object}}
 */
export function seccionCarril(c) {
  const grua = c && c.tipo === 'grua';
  const b  = (c && c.b  ? c.b  : 150) / 1000;                   // ancho de patín
  const h  = (c && c.h  ? c.h  : 160) / 1000;                   // canto total
  const bc = (c && c.cab ? c.cab : (grua ? 0.50 : 0.47) * b * 1000) / 1000;
  const ea = (c && c.ea  ? c.ea  : (grua ? 0.26 : 0.11) * b * 1000) / 1000;
  const ep = (c && c.ep  ? c.ep  : (grua ? 0.24 : 0.09) * h * 1000) / 1000;

  const hc = (grua ? 0.34 : 0.30) * h;        // altura de cabeza
  const hAlma = h - ep - hc;                  // tramo recto de alma
  const w0 = -h / 2;                          // cara inferior del patín
  const rc = (grua ? 0.10 : 0.16) * bc;       // retranqueo del redondeo de cabeza

  /* Medio contorno, del patín hacia arriba. Se refleja después. */
  const medio = [
    [b / 2,              w0],                                   // punta del patín
    [b / 2,              w0 + 0.42 * ep],                       // canto del patín
    [ea / 2 + 0.10 * b,  w0 + ep],                              // final del chaflán
    [ea / 2,             w0 + ep + 0.22 * hAlma],               // acuerdo con el alma
    [ea / 2,             w0 + ep + 0.78 * hAlma],               // alma recta
    [bc / 2,             w0 + ep + hAlma + 0.18 * hc],          // bajo la cabeza
    [bc / 2,             w0 + h - 0.30 * hc],                   // costado de la cabeza
    [bc / 2 - rc,        w0 + h],                               // coronación
  ];
  const pts = [...medio, ...medio.slice().reverse().map(([u, w]) => [-u, w])];
  return {
    pts,
    tipo: grua ? 'Carril de grúa (DIN 536)' : 'Carril Vignole (EN 13674)',
    cotas: { b: b * 1000, h: h * 1000, cab: bc * 1000, ea: ea * 1000, ep: ep * 1000 },
  };
}

/**
 * Silueta de un perfil metálico hincado —IPE, IPN, HEA o HEB— en el mismo
 * marco que la del carril: u transversal al muro y w hacia la excavación.
 *
 * Se hinca con el ALMA PERPENDICULAR al paramento, de modo que las alas
 * quedan paralelas al muro y el empuje lo flecta sobre el eje fuerte. Por eso
 * el ancho que se ve a lo largo del muro es el del ala, b, y el canto h va
 * de trasdós a intradós.
 *
 * Los espesores vienen de tabla. Las IPN llevan las alas con la conicidad
 * del 14 % de la DIN 1025-1: el espesor tabulado es el de b/4, así que la
 * cara interior se abre hacia el alma y se adelgaza hacia la punta.
 *
 * Coordenadas en metros.
 * @returns {{pts: number[][], tipo: string, cotas: object}}
 */
export function seccionPerfilI(p) {
  const b = Math.max((p && p.b) || 100, 20) / 1000;
  const h = Math.max((p && p.h) || 100, 20) / 1000;
  const tf = Math.max((p && p.tf) || 0.09 * h * 1000, 2) / 1000;
  const tw = Math.max((p && p.tw) || 0.6 * tf * 1000, 2) / 1000;
  const con = ((p && p.conicidad) || 0) / 100;          // 0,14 en las IPN

  /* Espesor del ala junto al alma y en la punta. Sin conicidad, los dos
     valen lo tabulado. */
  const tAlma = tf + con * (b / 4 - tw / 2);
  const tPunta = Math.max(tf - con * (b / 4), 0.5 * tf);

  const u2 = b / 2, w2 = h / 2, a2 = tw / 2;
  const pts = [
    [-u2, -w2], [u2, -w2],                              // cara exterior del ala trasera
    [u2, -w2 + tPunta], [a2, -w2 + tAlma],              // cara interior, con conicidad
    [a2, w2 - tAlma], [u2, w2 - tPunta],                // alma y ala delantera
    [u2, w2], [-u2, w2],
    [-u2, w2 - tPunta], [-a2, w2 - tAlma],
    [-a2, -w2 + tAlma], [-u2, -w2 + tPunta],
  ];
  const serie = (p && p.serie) || '';
  return {
    pts,
    tipo: 'Perfil ' + (serie || 'en doble te')
      + (con ? ' · alas cónicas al ' + Math.round(con * 100) + ' %' : ' · alas paralelas'),
    cotas: { b: b * 1000, h: h * 1000, tf: tf * 1000, tw: tw * 1000,
             tAlma: tAlma * 1000, tPunta: tPunta * 1000 },
  };
}

/** Sección del elemento hincado discreto, sea carril o perfil metálico. */
export function seccionElemento(c) {
  return c && c.familia === 'perfil' ? seccionPerfilI(c) : seccionCarril(c);
}

/**
 * Sección de un perfil en doble te, tumbado con el alma horizontal, que es
 * como se dispone la viga de coronación: así flecta en el plano horizontal
 * sobre su eje fuerte.
 *
 * El catálogo trae canto, ancho y área, pero no espesores. Se deducen del
 * área con la proporción habitual tw ≈ 0,62·tf, resolviendo
 *   A = 2·b·tf + (h − 2·tf)·tw
 * que en los HEB y los IPE cae a menos de un milímetro de la tabla.
 *
 * Devuelve la poligonal en el plano (v, w): v a través del muro, de 0 a h,
 * y w en vertical, de −b/2 a +b/2.
 */
/**
 * 3.20.2 · Las piezas de la sección de un perfil, para extruirlas. Una doble te es una sola
 * pieza; las «2 UPN» del catálogo son DOS U espalda con espalda (b es el ancho de las dos),
 * cada una con su alma y sus alas inclinadas al 8 % por dentro, como las UPN laminadas:
 * dibujadas como una doble te no se distinguían de un IPE. Mismo marco que seccionDobleTe:
 * v de 0 a h por el canto, w centrado en el ancho.
 */
export function seccionesPerfil(perfil) {
  const s = seccionDobleTe(perfil);
  const dosU = perfil && perfil.serie === 'UPN' && (perfil.almas === 2 || /^2\s/.test(perfil.nom || ''));
  if (!dosU) return { ...s, piezas: [s.pts], dosU: false };
  const h = s.h, bu = s.b / 2;
  const tw = Math.min(Math.max((perfil.tw || 0) / 1000 || s.tw, 0.003), 0.45 * bu);
  const tf = Math.min(Math.max((perfil.tf || 0) / 1000 || s.tf, 0.004), 0.2 * h);
  const ip = 0.08 * (bu - tw) / 2;                     // el 8 % de inclinación, medido a media ala
  const tR = Math.min(tf + ip, 0.45 * h), tP = Math.max(tf - ip, 0.5 * tf);
  const u = sg => [[0, 0], [0, bu], [tP, bu], [tR, tw], [h - tR, tw], [h - tP, bu], [h, bu], [h, 0]]
    .map(([v, w]) => [v, sg * w]);
  return { ...s, tw, tf, piezas: [u(1), u(-1)], dosU: true };
}

export function seccionDobleTe(perfil) {
  const h = Math.max((perfil && perfil.h) || 300, 40) / 1000;
  const b = Math.max((perfil && perfil.b) || 150, 30) / 1000;
  const A = Math.max((perfil && perfil.A) || 100, 1) / 1e4;
  const k = 0.62;
  const q = 2 * b + k * h;
  const disc = q * q - 8 * k * A;
  let tf = disc > 0 ? (q - Math.sqrt(disc)) / (4 * k) : 0.10 * h;
  tf = Math.min(Math.max(tf, 0.004), 0.22 * h);
  const tw = Math.min(Math.max(k * tf, 0.003), 0.55 * b);
  const w2 = b / 2, t2 = tw / 2;
  return {
    h, b, tf, tw,
    pts: [[0, -w2], [tf, -w2], [tf, -t2], [h - tf, -t2], [h - tf, -w2], [h, -w2],
          [h, w2], [h - tf, w2], [h - tf, t2], [tf, t2], [tf, w2], [0, w2]],
  };
}

/**
 * Convierte una poligonal abierta en el contorno cerrado de una chapa de
 * espesor e, desplazando la línea media a un lado y a otro. Es lo que
 * permite dibujar la tablestaca como sección de verdad y no como un trazo.
 * El inglete se limita para que los quiebros agudos no disparen la punta.
 */
export function engrosar(pts, e) {
  const n = pts.length;
  if (n < 2 || !(e > 0)) return pts.slice();
  const d = e / 2;

  const normal = (a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    return [-dy / l, dx / l];
  };

  const lado = signo => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const nAnt = i > 0 ? normal(pts[i - 1], pts[i]) : null;
      const nSig = i < n - 1 ? normal(pts[i], pts[i + 1]) : null;
      let nx, ny, k = 1;
      if (!nAnt) { nx = nSig[0]; ny = nSig[1]; }
      else if (!nSig) { nx = nAnt[0]; ny = nAnt[1]; }
      else {
        nx = nAnt[0] + nSig[0]; ny = nAnt[1] + nSig[1];
        const l = Math.hypot(nx, ny);
        if (l < 1e-9) { nx = nAnt[0]; ny = nAnt[1]; }
        else {
          nx /= l; ny /= l;
          /* 1/cos(θ/2) para que el espesor se mantenga en el quiebro */
          k = Math.min(3, 1 / Math.max(nx * nAnt[0] + ny * nAnt[1], 0.34));
        }
      }
      out.push([pts[i][0] + signo * d * k * nx, pts[i][1] + signo * d * k * ny]);
    }
    return out;
  };

  return [...lado(1), ...lado(-1).reverse()];
}

/** Caja envolvente de una lista de puntos [[a,b], …]. */
export function envolvente(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs),
           y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** Aclara (f > 1) u oscurece (f < 1) un color hexadecimal. */
export function tono(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const m = v => Math.max(0, Math.min(255, Math.round(v)));
  const r = m(((n >> 16) & 255) * f), g = m(((n >> 8) & 255) * f), b = m((n & 255) * f);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

/* ============================================================
   Colores y tramas de estrato
   ------------------------------------------------------------
   Un color por capa y la trama según el comportamiento, al modo
   de los cuadros geotécnicos: punteado en granulares y rayado
   corto en cohesivos. Lo comparten la perspectiva y los gráficos
   de esfuerzos para que una capa sea siempre del mismo color.
   ============================================================ */
export const CAPAS = ['#F3CBCB', '#CDE6C4', '#C8D7F0', '#F4E9B4',
                      '#E9CCEA', '#F8DCC2', '#CCE8E6'];
export const ARISTA = '#5A6672';

/** @returns {{id: string, col: string, def: string}} patrón SVG de la capa i */
export function tramaSuelo(i, dr, prefijo = 'suelo') {
  const col = CAPAS[i % CAPAS.length];
  const tinta = tono(col, 0.55);
  const id = prefijo + i;
  const marca = dr === 'coh'
    ? '<line x1="1" y1="4" x2="7" y2="4" stroke="' + tinta + '" stroke-width="1"/>'
    : '<circle cx="4" cy="4" r="1.1" fill="' + tinta + '"/>';
  return { id, col,
    def: '<pattern id="' + id + '" width="9" height="9" patternUnits="userSpaceOnUse">'
       + '<rect width="9" height="9" fill="' + col + '"/>' + marca + '</pattern>' };
}
