/* ============================================================
   HINCA Suite · Vistas del foso
   ------------------------------------------------------------
   En planta se ve lo que importa de un recinto cerrado: el
   perfil realmente hincado, el anillo de coronación, dónde
   flecta, por dónde entra el axil y qué codales lo cruzan.

   En perspectiva el problema es la oclusión: con la cámara a una
   altura razonable, el terreno de delante tapa el foso. Se
   resuelve como en cualquier lámina de obra, con un CORTE EN
   CUARTO: los planos de corte pasan rasantes a las dos paredes
   más próximas, de modo que el hueco queda despejado y los
   estratos siguen viéndose en las caras cortadas. Esas dos
   paredes, al quedar descubiertas, se dibujan translúcidas para
   que no oculten el fondo.
   ============================================================ */
import { plantaTablestaca, seccionElemento, engrosar,
         ARISTA, tramaSuelo, tono } from './formas.js';
import { prisma } from './vista3d.js';
import { COLOR_GRAN, COLOR_COH } from './dibujo.js';

const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const esc = s => String(s === null || s === undefined ? '' : s)
  .replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const ACERO = '#53687A';
const VIGA = '#9c3d2e';
const CODAL = '#1f6f4a';
const COTA = '#2f5f96';

/* ------------------------------------------------------------
   Cámara con picado
   ------------------------------------------------------------
   La vista de la pantalla corrida usa una cámara nivelada, que
   mantiene verticales las verticales. Un foso hay que mirarlo
   desde arriba, y una cámara nivelada con el ojo muy alto estira
   brutalmente la parte baja de la imagen. Aquí se inclina la
   cámara de verdad: tres puntos de fuga, con la convergencia
   vertical suave de cualquier vista aérea.
   ------------------------------------------------------------ */
const norma = v => {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1],
                        a[2] * b[0] - a[0] * b[2],
                        a[0] * b[1] - a[1] * b[0]];
const esc3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function camaraFoso(obj, dist, az, el) {
  const o = { x: obj[0] - dist * Math.sin(az) * Math.cos(el),
              y: obj[1] - dist * Math.cos(az) * Math.cos(el),
              z: obj[2] + dist * Math.sin(el) };
  const d = norma([obj[0] - o.x, obj[1] - o.y, obj[2] - o.z]);
  const r = norma(cruz(d, [0, 0, 1]));
  return { o, d, r, u: cruz(r, d) };
}

function proyF(C, p) {
  const v = [p[0] - C.o.x, p[1] - C.o.y, p[2] - C.o.z];
  const prof = Math.max(esc3(v, C.d), 0.3);
  return [esc3(v, C.r) / prof, -esc3(v, C.u) / prof];
}

/* ------------------------------------------------------------
   El recinto, lado a lado
   ------------------------------------------------------------
   Cada lado lleva su marco local: u a lo largo del lado y v hacia
   afuera, al terreno retenido. Así el mismo perfil de catálogo
   sirve para la planta y para la perspectiva.
   ------------------------------------------------------------ */
function ladosDe(B, L, sx = -1, sy = -1) {
  /* El corte en cuarto se lleva los dos lados que dan a la cámara, sean
     cuales sean: así la vista puede girar sin que el terreno tape el hueco. */
  const xC = sx < 0 ? 0 : B, yC = sy < 0 ? 0 : L;
  return [
    { a: [0, 0], b: [B, 0] },
    { a: [B, 0], b: [B, L] },
    { a: [B, L], b: [0, L] },
    { a: [0, L], b: [0, 0] },
  ].map(x => {
    const vertical = Math.abs(x.a[0] - x.b[0]) < 1e-9;
    x.corte = vertical ? Math.abs(x.a[0] - xC) < 1e-9 : Math.abs(x.a[1] - yC) < 1e-9;
    return x;
  }).map(x => {
    const dx = x.b[0] - x.a[0], dy = x.b[1] - x.a[1];
    const lg = Math.hypot(dx, dy) || 1;
    const t = [dx / lg, dy / lg];
    return { ...x, lg, t, n: [t[1], -t[0]] };
  });
}
const enLado = (lado, u, v) => [lado.a[0] + u * lado.t[0] + v * lado.n[0],
                                lado.a[1] + u * lado.t[1] + v * lado.n[1]];

/**
 * Piezas de esquina. Cada lado se hinca de esquina a esquina, así que en los
 * cuatro vértices queda un hueco del canto del perfil que en obra se cierra
 * con una pieza propia. Sin ellas el recinto se ve abierto por las esquinas.
 */
function esquinasDe(B, L, h, mx = -1, my = -1) {
  const xC = mx < 0 ? 0 : B, yC = my < 0 ? 0 : L;
  return [
    { c: [0, 0], sx: -1, sy: -1 },
    { c: [B, 0], sx: 1, sy: -1 },
    { c: [B, L], sx: 1, sy: 1 },
    { c: [0, L], sx: -1, sy: 1 },
  ].map(e => ({ ...e, corte: e.c[0] === xC && e.c[1] === yC })).map(e => ({
    ...e,
    pol: [[e.c[0], e.c[1]], [e.c[0] + e.sx * h, e.c[1]],
          [e.c[0] + e.sx * h, e.c[1] + e.sy * h], [e.c[0], e.c[1] + e.sy * h]],
  }));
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
 * Caras de un sólido extruido entre dos secciones homólogas ya en 3D.
 * Las normales se orientan hacia fuera comparando con el centro de la pieza,
 * que es lo robusto cuando el marco local no es dextrógiro.
 */
function extruir(A, B, color, orden, op, trazo) {
  const n = A.length, caras = [];
  const cen = [0, 0, 0];
  [...A, ...B].forEach(q2 => { cen[0] += q2[0]; cen[1] += q2[1]; cen[2] += q2[2]; });
  cen[0] /= 2 * n; cen[1] /= 2 * n; cen[2] /= 2 * n;

  const mete = pts => {
    const u = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]];
    const v = [pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]];
    const c = cruz(u, v);
    if (Math.hypot(c[0], c[1], c[2]) < 1e-12) return;
    let nr = norma(c);
    const g = [0, 0, 0];
    pts.forEach(q2 => { g[0] += q2[0]; g[1] += q2[1]; g[2] += q2[2]; });
    g[0] /= pts.length; g[1] /= pts.length; g[2] /= pts.length;
    if (esc3(nr, [g[0] - cen[0], g[1] - cen[1], g[2] - cen[2]]) < 0) {
      nr = [-nr[0], -nr[1], -nr[2]];
    }
    const luz = 0.74 + 0.26 * Math.abs(nr[1]) + 0.24 * Math.max(0, nr[2]);
    caras.push({ pts, nor: nr, fill: tono(color, luz), orden, op, trazo });
  };

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    mete([A[i], A[j], B[j], B[i]]);
  }
  mete(A.slice().reverse());
  mete(B.slice());
  return caras;
}

/**
 * Barra horizontal de sección dada, de a a b en planta.
 * @param secc poligonal (v, w) de la sección
 * @param dirV dirección horizontal del eje v
 * @param zc   cota del eje de la barra
 * @param v0   desplazamiento del origen de v
 */
function barra(secc, a, b, dirV, zc, v0, color, orden, op, trazo) {
  const en = q2 => ([v, w]) => [q2[0] + (v0 + v) * dirV[0], q2[1] + (v0 + v) * dirV[1], zc + w];
  return extruir(secc.map(en(a)), secc.map(en(b)), color, orden, op, trazo);
}

/** Nombre del elemento hincado, para rotular. */
const elementoDe = P => (P.elemento === 'carril' && P.mejorCarril
  ? P.mejorCarril.c.nom
  : (P.gob && P.gob.tab.perfil ? P.gob.tab.perfil.nom : '—'));

/**
 * Piezas de acero de un lado, ya en coordenadas del recinto.
 * Con tablestaca sale una sola poligonal cerrada, la del perfil repetido a
 * lo largo del lado; con carriles, una por carril, separadas lo que diga el
 * cálculo. Es la misma geometría que dibuja la sección del perfil.
 */
function aceroEnLado(lado, P) {
  const car = P.elemento === 'carril' ? P.mejorCarril : null;
  if (car) {
    const sec = seccionElemento(car.c).pts;
    const hEl = (car.c.h || 160) / 1000;
    const sep = +car.s > 0 ? +car.s : 0.6;
    const n = Math.max(1, Math.round(lado.lg / sep));
    const piezas = [];
    for (let k = 0; k < n; k++) {
      const u0 = (k + 0.5) * lado.lg / n;
      /* el patín contra el terreno retenido, como en el cálculo, y el canto
         entero por fuera de la luz libre: B y L son medidas interiores */
      piezas.push(sec.map(([u, w]) => enLado(lado, u0 + u, hEl / 2 - w)));
    }
    return { piezas,
             tipo: car.c.familia === 'perfil'
               ? 'Perfiles hincados · alma perpendicular al muro'
               : 'Carriles hincados · patín contra el terreno',
             n, h: hEl, sep };
  }
  const t = P.gob && P.gob.tab.perfil;
  const orient = (P.modelo && P.modelo.acero && P.modelo.acero.orientacion) || 'intrados';
  const b = Math.max(0.15, ((t && t.b) || 600) / 1000);
  const hEl = ((t && t.h) || 300) / 1000;
  const n = Math.max(1, Math.round(lado.lg / b));
  const k = lado.lg / (n * b);                       // se ajusta para cerrar el lado
  const r = plantaTablestaca(t, n, orient);
  const e = Math.max((t && t.e ? t.e : 9) / 1000, 0.006);
  const pol = engrosar(r.pts.map(([u, v]) => [u * k, v]), e);
  return { piezas: [pol.map(([u, v]) => enLado(lado, u, v + hEl / 2))],
           tipo: r.tipo, n, h: hEl, sep: b };
}

/* ============================================================
   Planta
   ============================================================ */
export function vistaPlanta(R) {
  if (!R || !R.ok || !R.pared || !R.pared.gob) {
    return vacio(R && R.avisos && R.avisos[0] ? R.avisos[0]
      : 'Calcula para ver el foso en planta.');
  }

  const { B, L } = R;
  const P = R.pared;
  const W = 900, HS = 560, mg = 112;
  const es = Math.min((W - 2 * mg) / B, (HS - 2 * mg) / L);
  const bx = B * es, by = L * es;
  const x0 = (W - bx) / 2, y0 = (HS - by) / 2;
  const px = u => x0 + u * es;
  const py = v => y0 + v * es;
  const sb = 38;                                     // banda de terreno alrededor

  const tr = tramaSuelo(2, 'gran', 'plt');
  let s = `<svg viewBox="0 0 ${W} ${HS}" preserveAspectRatio="xMidYMid meet" role="img"`
        + ` aria-label="Planta del foso">`
        + `<defs>${tr.def}</defs>`
        + `<rect x="0" y="0" width="${W}" height="${HS}" fill="#ffffff"/>`;

  /* terreno retenido, como banda alrededor del recinto */
  const sx = x0 - sb, sy = y0 - sb;
  const sw = bx + 2 * sb, sh = by + 2 * sb;
  s += `<rect x="${sx.toFixed(1)}" y="${sy.toFixed(1)}" width="${sw.toFixed(1)}"`
     + ` height="${sh.toFixed(1)}" fill="url(#${tr.id})" stroke="${ARISTA}" stroke-width=".7"/>`;

  /* empuje del terreno: flechas hacia dentro en los cuatro lados */
  const flecha = (x, y, dx, dy) => {
    const lg = 22, pt = 7;
    const x1 = x - dx * lg, y1 = y - dy * lg;
    const xp = x - dx * pt, yp = y - dy * pt;
    const nx = -dy, ny = dx;
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${xp.toFixed(1)}"`
         + ` y2="${yp.toFixed(1)}" stroke="#4a5c70" stroke-width="1.2"/>`
         + `<polygon points="${(xp + nx * 3.2).toFixed(1)},${(yp + ny * 3.2).toFixed(1)} `
         + `${(xp - nx * 3.2).toFixed(1)},${(yp - ny * 3.2).toFixed(1)} `
         + `${x.toFixed(1)},${y.toFixed(1)}" fill="#4a5c70"/>`;
  };
  for (let k = 0; k < 4; k++) {
    const u = (k + 0.5) * B / 4, v = (k + 0.5) * L / 4;
    s += flecha(px(u), y0 - 9, 0, 1);
    s += flecha(px(u), y0 + by + 9, 0, -1);
    s += flecha(x0 - 9, py(v), 1, 0);
    s += flecha(x0 + bx + 9, py(v), -1, 0);
  }

  /* hueco de la excavación */
  s += `<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${bx.toFixed(1)}"`
     + ` height="${by.toFixed(1)}" fill="#fbfcfd" stroke="none"/>`;

  /* Primero el perfil hincado y encima la viga de coronación, que es lo que
     se ve desde arriba: va apoyada sobre las cabezas. Se deja algo de
     transparencia para que por debajo siga leyéndose la greca del perfil. */
  const unLado = ladosDe(B, L).map(l => ({ lado: l, acero: aceroEnLado(l, P) }));
  const hEl = unLado[0].acero.h;
  const tipoAcero = unLado[0].acero.tipo;
  [...unLado.flatMap(x => x.acero.piezas),
   ...esquinasDe(B, L, hEl).map(e => e.pol)].forEach(pol => {
    s += `<polygon points="${pol.map(([u, v]) =>
           px(u).toFixed(1) + ',' + py(v).toFixed(1)).join(' ')}"`
       + ` fill="${tono(ACERO, 0.92)}" stroke="rgba(15,25,35,.75)" stroke-width=".9"`
       + ` stroke-linejoin="round"/>`;
  });
  /* La viga va POR DENTRO del recinto, contra la cara interior del perfil:
     es donde se suelda y contra donde topan los codales. */
  const hv = R.vigaElegida ? (R.vigaElegida.viga.h || 300) / 1000 : 0;
  if (R.vigaElegida) {
    const anillo = (d, trazo, op) =>
      `<rect x="${px(-d).toFixed(1)}" y="${py(-d).toFixed(1)}"`
      + ` width="${(bx + 2 * d * es).toFixed(1)}" height="${(by + 2 * d * es).toFixed(1)}"`
      + ` fill="none" stroke="${VIGA}" stroke-width="${trazo}" stroke-opacity="${op}"/>`;
    s += anillo(-hv / 2, Math.max(3, hv * es).toFixed(1), '.55');   // ancho de la viga
    s += anillo(0, '1.5', '.95');                                   // cara contra el perfil
    s += anillo(-hv, '1.5', '.95');                                 // cara vista
  }

  /* codales, topando contra la viga */
  (R.codales || []).forEach(c => {
    for (let k = 1; k <= c.n; k++) {
      const t = k / (c.n + 1);
      /* con el alma vertical, en planta se ve el ancho de ala */
      const an = Math.max(3.5, ((c.perfil && c.perfil.b) || 200) / 1000 * es);
      if (c.direccion === 'B') {
        const y = py(L * t);
        s += linea(px(hv), y, px(B - hv), y, CODAL, an);
        s += texto(px(B * 0.70), y - an / 2 - 6, f1(c.N) + ' kN', CODAL, 10, 'middle', 700);
      } else {
        const x = px(B * t);
        s += linea(x, py(hv), x, py(L - hv), CODAL, an);
        s += textoGirado(x - an / 2 - 6, py(L * 0.70), f1(c.N) + ' kN', CODAL);
      }
    }
  });

  /* esfuerzos de cada lado, dentro del hueco y junto a su propio lado */
  const lados = R.lados || [];
  const ladoB = lados.find(x => Math.abs(x.largo - B) < 1e-6) || lados[0];
  const ladoL = lados.find(x => Math.abs(x.largo - L) < 1e-6) || lados[0];
  if (ladoB) {
    s += texto(px(B / 2), y0 + 22, 'M ' + f1(ladoB.M) + ' kN·m', VIGA, 11, 'middle', 700);
    s += texto(px(B / 2), y0 + 36, 'N ' + f1(ladoB.N) + ' kN', VIGA, 10, 'middle', 500);
  }
  if (ladoL) {
    s += textoGirado(x0 + 22, py(L / 2), 'M ' + f1(ladoL.M) + ' kN·m', VIGA, 11, 700);
    s += textoGirado(x0 + 36, py(L / 2), 'N ' + f1(ladoL.N) + ' kN', VIGA, 10, 500);
  }

  /* cotas, siempre por fuera de la banda de terreno */
  s += cota(x0, sy - 34, x0 + bx, sy - 34, 'B = ' + f2(B) + ' m', 'h');
  s += cota(sx - 30, y0, sx - 30, y0 + by, 'L = ' + f2(L) + ' m', 'v');
  s += texto(sx + sw, sy + sh + 20, 'q = ' + f1(R.q) + ' kN/m del terreno sobre la viga',
             '#3b4a5c', 10, 'end', 600);

  /* rótulos */
  s += texto(14, 22, 'PLANTA DEL FOSO', '#1E3A32', 13, 'start', 700);
  s += texto(14, 40, f2(B) + ' × ' + f2(L) + ' m · ' + f1(R.area) + ' m² excavados · perímetro '
             + f2(R.perimetro) + ' m', '#66716B', 10, 'start');
  s += texto(14, 56, elementoDe(P) + ' · ' + tipoAcero
             + (P.elemento === 'carril' ? ' · separación ' + f2(unLado[0].acero.sep) + ' m'
                                        : ''), ACERO, 10, 'start', 600);
  const v = R.vigaElegida;
  s += texto(W - 14, 22, v ? 'Viga de coronación ' + v.viga.nom : 'Sin viga de coronación',
             v ? VIGA : '#8c98a6', 11.5, 'end', 700);
  if (R.codales && R.codales.length) {
    s += texto(W - 14, 40, R.codales.map(c => c.n + ' que cruza' + (c.n > 1 ? 'n ' : ' ')
               + c.direccion).join(' · ')
               + (R.codales[0].perfil ? ' · ' + R.codales[0].perfil.nom : ''),
               CODAL, 10, 'end', 600);
  }
  const pie = lados.length && lados[0].conCodales
    ? 'Con codales cada lado es viga continua: M = q·s²/10 en el apoyo y q·s²/14 en el vano.'
    : 'El anillo se resuelve como pórtico cerrado: los lados se empotran entre sí en las esquinas.';
  s += texto(14, HS - 12, pie + ' El axil de cada lado es el cortante del perpendicular. '
             + 'La viga va por dentro, con el alma horizontal, y los codales topan contra ella.',
             '#66716B', 9);
  return s + '</svg>';
}

/* ============================================================
   Perspectiva del foso · corte en cuarto
   ============================================================ */
export function vistaFoso3D(R, m, cam) {
  if (!R || !R.ok || !R.pared || !R.pared.gob) {
    return vacio('Calcula para ver el foso en perspectiva.');
  }
  const { B, L } = R;
  const P = R.pared;
  const F = (m && m.foso) || (P.modelo && P.modelo.foso) || {};
  const H = P.inp.H;
  const D = P.D != null ? P.D : P.gob.tab.D;
  const Zvis = Math.min(H + D, H + Math.max(2.0, 0.8 * H));
  /* Cota del arriostramiento: la viga y los codales van donde se hayan puesto,
     no en coronación. */
  const zv = Math.min(Math.max(0, +F.zViga || 0), 0.94 * H);
  const estratos = P.estratos;
  const ap = Math.max(1.2, 0.22 * Math.max(B, L));   // terreno retenido que se dibuja

  const TR = estratos.map((x, i) => tramaSuelo(i, x.dr, 'f3'));
  const rell = i => 'url(#' + TR[Math.min(Math.max(i, 0), TR.length - 1)].id + ')';
  const estratoEn = z => {
    let a = 0;
    for (let i = 0; i < estratos.length; i++) {
      a += +estratos[i].e || 0;
      if (z <= a + 1e-9) return i;
    }
    return estratos.length - 1;
  };

  /* --- cámara: picada sobre el centro del foso, orbitable --- */
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const az = num(cam && cam.az, 0.72);
  const el = Math.min(Math.max(num(cam && cam.el, 0.62), 0.10), 1.42);
  const zoom = Math.min(Math.max(num(cam && cam.zoom, 1), 0.35), 4);
  const radio = Math.max(B, L) / 2 + ap;
  const dist = 3.4 * Math.max(radio, 0.8 * Zvis, 3);
  const C = camaraFoso([B / 2, L / 2, -0.40 * H], dist, az, el);
  /* Hacia qué cuadrante mira: de ahí se retira el terreno. */
  const sx = C.o.x < B / 2 ? -1 : 1;
  const sy = C.o.y < L / 2 ? -1 : 1;

  const caras = [];
  const add = (pts, fill, orden, nor, op = 0.95, trazo = ARISTA) =>
    caras.push({ pts, fill, orden, nor, op, trazo });

  /* El bloque de terreno es la ele que queda al retirar el cuarto que da a la
     cámara. Los planos de corte son x = xC e y = yC, y el bloque se extiende
     hacia el lado contrario, hasta xF e yF. */
  const xC = sx < 0 ? 0 : B, xP = sx < 0 ? B : 0, xF = sx < 0 ? B + ap : -ap;
  const yC = sy < 0 ? 0 : L, yP = sy < 0 ? L : 0, yF = sy < 0 ? L + ap : -ap;
  const quad = (x1, x2, y1, y2, z) => [[x1, y1, z], [x2, y1, z], [x2, y2, z], [x1, y2, z]];

  /* 1 · superficie del terreno retenido. Se mete un poco por debajo del perfil
     para que entre la chapa y el terreno no quede una rendija blanca. */
  const sol = 0.06;
  add(quad(xP + sol * sx, xF, yC, yF, 0), rell(0), 0, [0, 0, 1]);
  add(quad(xC, xP + sol * sx, yP + sol * sy, yF, 0), rell(0), 0, [0, 0, 1]);

  /* 2 · caras cortadas, estrato a estrato. Por detrás del foso el corte baja
     desde la superficie; por delante solo hay terreno bajo el fondo. */
  const nx = [sx, 0, 0], ny = [0, sy, 0];
  const plX = (ya, yb2, z1, z2) => [[xC, ya, z1], [xC, yb2, z1], [xC, yb2, z2], [xC, ya, z2]];
  const plY = (xa, xb2, z1, z2) => [[xa, yC, z1], [xb2, yC, z1], [xb2, yC, z2], [xa, yC, z2]];
  let ac = 0;
  estratos.forEach((Lx, i) => {
    const z1 = -ac;
    ac += +Lx.e || 0;
    const z2 = -Math.min(ac, Zvis);
    if (-z1 >= Zvis) return;
    add(plX(yP, yF, z1, z2), rell(i), 1, nx);
    add(plY(xP, xF, z1, z2), rell(i), 1, ny);
    const za = Math.min(z1, -H), zc = z2;
    if (za > zc) {
      add(plX(0, L, za, zc), rell(i), 1, nx);
      add(plY(0, B, za, zc), rell(i), 1, ny);
    }
  });

  /* 3 · fondo de la excavación */
  const fondo = [[0, 0, -H], [B, 0, -H], [B, L, -H], [0, L, -H]];
  add(fondo, '#f6f8f4', 2, [0, 0, 1], 1);
  add(fondo, rell(estratoEn(H)), 2.2, [0, 0, 1], 0.5);   // aclarado: es fondo, no corte

  /* 4 · el elemento hincado, con su sección real en los cuatro lados.
     Las dos paredes que el corte deja descubiertas se dibujan translúcidas:
     opacas taparían justo lo que hay que ver. Y la parte hincada, siempre
     translúcida, porque está dentro del terreno. */
  const lados = ladosDe(B, L, sx, sy);
  let hEl = 0.3;
  const hincar = (pol, corte) => {
    prisma(pol, 0, -H, ACERO, corte ? 8 : 3, corte ? 0.17 : 1,
           corte ? 'rgba(40,56,70,.30)' : 'rgba(0,0,0,.34)').forEach(c => caras.push(c));
    prisma(pol, -H, -Zvis, ACERO, corte ? 9 : 8.5, corte ? 0.20 : 0.42,
           corte ? 'rgba(40,56,70,.30)' : 'rgba(40,56,70,.55)').forEach(c => caras.push(c));
  };
  const conCarriles = P.elemento === 'carril' && P.mejorCarril;
  lados.forEach(lado => {
    const a = aceroEnLado(lado, P);
    hEl = a.h;
    /* entre carriles no se entiba: detrás de los vanos hay terreno */
    if (conCarriles && !lado.corte) {
      const q1 = enLado(lado, 0, a.h / 2), q2 = enLado(lado, lado.lg, a.h / 2);
      let az = 0;
      estratos.forEach((Lx, i) => {
        const z1 = -az, z2 = -Math.min(az + (+Lx.e || 0), H);
        az += +Lx.e || 0;
        if (-z1 >= H) return;
        add([[q1[0], q1[1], z1], [q2[0], q2[1], z1], [q2[0], q2[1], z2], [q1[0], q1[1], z2]],
            rell(i), 2.5, [-lado.n[0], -lado.n[1], 0], 1);
      });
    }
    a.piezas.forEach(pol => hincar(pol, lado.corte));
  });
  esquinasDe(B, L, hEl, sx, sy).forEach(e => hincar(e.pol, e.corte));

  /* 5 · viga de coronación, a la cota en que se haya puesto.
     Se tumba con el alma horizontal, así que en planta ocupa su canto h y en
     alzado el ancho de ala b. */
  /* La viga se dispone con el ALMA HORIZONTAL: el empuje es horizontal, así
     que el anillo flecta en el plano horizontal y de ese modo lo hace sobre
     su eje fuerte, que es lo que maximiza la inercia. Y va por dentro del
     recinto, contra la cara interior del perfil. */
  const vg = R.vigaElegida;
  const hv = vg ? seccionDobleTe(vg.viga).h : 0;
  if (vg) {
    const sec = seccionDobleTe(vg.viga);
    lados.forEach(lado => {
      barra(sec.pts, enLado(lado, -sec.h / 2, 0), enLado(lado, lado.lg + sec.h / 2, 0),
            lado.n, -zv, -sec.h, VIGA, 6, 1, 'rgba(70,24,16,.5)')
        .forEach(c => caras.push(c));
    });
  }

  /* 6 · codales, al nivel de la viga */
  /* El codal se coloca con el ALMA VERTICAL. Así su eje débil es el
     vertical y el pandeo, que es por ese eje, ocurre en horizontal: paralelo
     al fondo de la excavación, que es donde se puede arriostrar y donde no
     lo empeora el peso propio. Tumbado sería al revés. */
  (R.codales || []).forEach(c => {
    const sec = seccionDobleTe(c.perfil);
    const dePie = sec.pts.map(([v, w]) => [w, v - sec.h / 2]);
    for (let k = 1; k <= c.n; k++) {
      const t = k / (c.n + 1);
      /* topan contra la cara vista de la viga, no contra la pared */
      const a = c.direccion === 'B' ? [hv, L * t] : [B * t, hv];
      const b = c.direccion === 'B' ? [B - hv, L * t] : [B * t, L - hv];
      const dirV = c.direccion === 'B' ? [0, 1] : [1, 0];
      barra(dePie, a, b, dirV, -zv, 0, CODAL, 6, 1, 'rgba(10,50,32,.5)')
        .forEach(x => caras.push(x));
    }
  });

  /* ---------- proyección ---------- */
  const visible = c => {
    let gx = 0, gy = 0, gz = 0;
    c.pts.forEach(p => { gx += p[0]; gy += p[1]; gz += p[2]; });
    const n = c.pts.length;
    return c.nor[0] * (C.o.x - gx / n) + c.nor[1] * (C.o.y - gy / n)
         + c.nor[2] * (C.o.z - gz / n) > 0;
  };
  const pintables = caras.filter(visible);
  if (!pintables.length) return vacio('No hay nada que representar.');

  const W = 900, mgIzq = 112, mgDer = 68, mgSup = 52, mgInf = 46;
  const todos = [];
  pintables.forEach(c => c.pts.forEach(p => todos.push(proyF(C, p))));
  const xs = todos.map(p => p[0]), ys = todos.map(p => p[1]);
  const X0 = Math.min(...xs), X1 = Math.max(...xs);
  const Y0 = Math.min(...ys), Y1 = Math.max(...ys);
  const HS = Math.round(Math.max(430, Math.min(660,
    (W - mgIzq - mgDer) * (Y1 - Y0) / Math.max(X1 - X0, 1e-6) + mgSup + mgInf)));
  const escala = zoom * Math.min((W - mgIzq - mgDer) / Math.max(X1 - X0, 1e-6),
                                 (HS - mgSup - mgInf) / Math.max(Y1 - Y0, 1e-6));
  const despX = (mgIzq + W - mgDer) / 2 - (X0 + X1) / 2 * escala;
  const despY = HS / 2 - (Y0 + Y1) / 2 * escala;
  const pr = p => {
    const q = proyF(C, p);
    return [despX + q[0] * escala, despY + q[1] * escala];
  };
  const poly = pts => pts.map(p => pr(p).map(v => v.toFixed(1)).join(',')).join(' ');
  const dist3 = c => c.pts.reduce((d, p) =>
    d + Math.hypot(p[0] - C.o.x, p[1] - C.o.y, p[2] - C.o.z), 0) / c.pts.length;

  let s = `<svg viewBox="0 0 ${W} ${HS}" preserveAspectRatio="xMidYMid meet" role="img"`
        + ` aria-label="Perspectiva del foso">`
        + `<defs>${TR.map(t => t.def).join('')}</defs>`
        + `<rect x="0" y="0" width="${W}" height="${HS}" fill="#ffffff"/>`;

  pintables.map(c => ({ c, d: dist3(c) }))
           .sort((a, b) => a.c.orden - b.c.orden || b.d - a.d)
           .forEach(({ c }) => {
             s += `<polygon points="${poly(c.pts)}" fill="${c.fill}" fill-opacity="${c.op}"`
                + ` stroke="${c.trazo}" stroke-width="0.5" stroke-linejoin="round"/>`;
           });

  /* ---------- cotas ----------
     Van junto a la arista izquierda del bloque, que es la única vertical que
     se ve entera de arriba abajo. Y van EN PERSPECTIVA: en una cónica las
     verticales no son verticales, de modo que una línea de cota recta en
     pantalla se separa de lo que mide. Cada extremo se lleva al mismo
     desplazamiento lateral del punto proyectado, con lo que la línea hereda
     la convergencia de la arista, y el rótulo gira con ella. */
  /* La arista de referencia es la del extremo libre de una de las dos caras
     cortadas: se toma la que quede más a la izquierda en la lámina. */
  const cand = [[xC, yF], [xF, yC]];
  const refXY = pr([cand[0][0], cand[0][1], 0])[0] <= pr([cand[1][0], cand[1][1], 0])[0]
    ? cand[0] : cand[1];
  const refs = [0, -zv, -H, -Zvis].map(z => pr([refXY[0], refXY[1], z]));
  const hueco = 22;
  const llamada = (q, sep) =>
    `<line x1="${(q[0] - sep).toFixed(1)}" y1="${q[1].toFixed(1)}" x2="${(q[0] - 3).toFixed(1)}"`
    + ` y2="${q[1].toFixed(1)}" stroke="#b9c2cc" stroke-width=".7" stroke-dasharray="3 3"/>`;
  const tramo = (pa, pb, txt, col, sep) => {
    const qa = [pa[0] - sep, pa[1]], qb = [pb[0] - sep, pb[1]];
    const ang = Math.atan2(qb[1] - qa[1], qb[0] - qa[0]);
    const nx = Math.sin(ang), ny = -Math.cos(ang);     // normal a la línea de cota
    const t = 5;
    let g = `<line x1="${qa[0].toFixed(1)}" y1="${qa[1].toFixed(1)}"`
          + ` x2="${qb[0].toFixed(1)}" y2="${qb[1].toFixed(1)}"`
          + ` stroke="${col}" stroke-width="1"/>`;
    [qa, qb].forEach(q => {
      g += linea(q[0] - nx * t, q[1] - ny * t, q[0] + nx * t, q[1] + ny * t, col, 1);
    });
    const mx = (qa[0] + qb[0]) / 2 - nx * 8, my = (qa[1] + qb[1]) / 2 - ny * 8;
    const giro = ang * 180 / Math.PI - 180;
    g += `<text x="${mx.toFixed(1)}" y="${my.toFixed(1)}" font-size="10" fill="${col}"`
       + ` font-weight="600" text-anchor="middle"`
       + ` transform="rotate(${giro.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)})"${HALO}>`
       + `${esc(txt)}</text>`;
    return g;
  };

  s += llamada(refs[0], hueco) + llamada(refs[2], hueco) + llamada(refs[3], hueco);
  s += tramo(refs[0], refs[2], 'H = ' + f2(H) + ' m', '#16211E', hueco);
  const recortado = Zvis < H + D - 0.05;
  s += tramo(refs[2], refs[3], 'D = ' + f2(D) + ' m' + (recortado ? ' *' : ''),
             '#B23A1E', hueco);
  if (vg && zv > 0.03) {
    s += llamada(refs[0], hueco + 28) + llamada(refs[1], hueco + 28);
    s += tramo(refs[0], refs[1], 'viga z = ' + f2(zv) + ' m', VIGA, hueco + 28);
  }

  s += texto(12, 22, 'FOSO ' + f2(B) + ' × ' + f2(L) + ' m · '
             + esc(elementoDe(P)).toUpperCase(), '#1E3A32', 13.5, 'start', 700);
  s += texto(W - 12, 22, (vg ? 'coronación ' + vg.viga.nom + ' a ' + f2(zv) + ' m' : 'sin viga')
             + (R.codales.length && R.codales[0].perfil
                ? ' · codales ' + R.codales[0].perfil.nom : ''),
             '#66716B', 9.5, 'end');
  s += texto(12, HS - 10, 'Arrastra para girar · rueda para acercar · doble clic para volver '
             + 'a la vista inicial. El corte en cuarto gira con la cámara: el terreno que se '
             + 'retira es siempre el de delante.'
             + (recortado ? '  * El dibujo no llega al pie: la hinca sigue por debajo.' : ''),
             '#66716B', 9);
  s += texto(W - 12, 38, 'giro ' + Math.round(az * 180 / Math.PI) + '° · picado '
             + Math.round(el * 180 / Math.PI) + '°'
             + (Math.abs(zoom - 1) > 0.02 ? ' · ×' + zoom.toFixed(2).replace('.', ',') : ''),
             '#9aa6b4', 9, 'end');
  return s + '</svg>';
}

/* ============================================================
   Sección transversal del recinto
   ------------------------------------------------------------
   Un foso no es una pantalla corrida recortada: la sección lleva
   las DOS paredes y, entre ellas, la viga de coronación y el
   codal que cruce esa luz. Se secciona por la luz B.
   ============================================================ */
export function seccionFoso(R, m) {
  if (!R || !R.ok || !R.pared || !R.pared.gob) {
    return vacio(R && R.avisos && R.avisos[0] ? R.avisos[0]
      : 'Calcula para ver la sección del foso.');
  }
  const P = R.pared;
  const F = (m && m.foso) || (P.modelo && P.modelo.foso) || {};
  const Bs = R.B;
  const H = Math.max(+P.inp.H || 0, 0.1);
  const D = P.D != null ? P.D : P.gob.tab.D;
  const zv = Math.min(Math.max(0, +F.zViga || 0), 0.94 * H);

  const W = 900, A = 560, izq = 92, der = 104, arr = 62, aba = 48;
  const esp = (m.estratos || []).reduce((a, e) => a + (+e.e || 0), 0);
  const zMax = Math.max(H + D + Math.max(0.6, 0.12 * H), esp, H + 1.2);
  const y0 = arr, alto = A - arr - aba;
  const yz = z => y0 + (z / zMax) * alto;
  const yFondo = yz(H), yPunta = yz(H + D);
  const pz = v => v * alto / zMax;                    // metros verticales → pixeles

  /* Las paredes van por fuera de la luz libre, igual que en planta. */
  const esCarril = P.elemento === 'carril' && P.mejorCarril;
  const hEl = ((esCarril ? P.mejorCarril.c.h
                         : (P.gob.tab.perfil && P.gob.tab.perfil.h)) || 300) / 1000;
  const margen = Math.max(1.6, 0.35 * Bs);
  const escX = (W - izq - der) / (Bs + 2 * hEl + 2 * margen);
  const x = u => izq + (u + hEl + margen) * escX;     // u = 0 en la cara interior izquierda

  let s = `<svg viewBox="0 0 ${W} ${A}" preserveAspectRatio="xMidYMid meet" role="img"`
        + ` aria-label="Sección transversal del foso">`
        + `<rect x="0" y="0" width="${W}" height="${A}" fill="#ffffff"/>`;

  /* ---------- estratos, de lado a lado ---------- */
  let z = 0, iG = 0, iC = 0;
  const capas = [];
  (m.estratos || []).forEach(e => {
    const g = Math.max(+e.e || 0, 0);
    if (g <= 0) return;
    capas.push({ ...e, z1: z, z2: Math.min(z + g, zMax),
                 color: e.dr === 'coh' ? COLOR_COH[iC++ % COLOR_COH.length]
                                       : COLOR_GRAN[iG++ % COLOR_GRAN.length] });
    z += g;
  });
  if (z < zMax && capas.length) capas[capas.length - 1].z2 = zMax;

  capas.forEach(c => {
    const yA = yz(c.z1), yB = yz(c.z2);
    s += `<rect x="${izq}" y="${yA.toFixed(1)}" width="${(W - izq - der).toFixed(1)}"`
       + ` height="${Math.max(yB - yA, 0).toFixed(1)}" fill="${c.color}"`
       + ` stroke="#9c8f76" stroke-width=".6"/>`;
  });

  /* hueco de la excavación */
  s += `<rect x="${x(0).toFixed(1)}" y="${y0}" width="${(Bs * escX).toFixed(1)}"`
     + ` height="${(yFondo - y0).toFixed(1)}" fill="#f6f8fa"/>`;
  capas.forEach(c => {
    const yA = yz(c.z1), yB = yz(c.z2);
    if (yB - yA > 13) s += texto(izq + 6, (yA + yB) / 2 + 4, c.n || 'Estrato', '#5b5141', 10.5);
  });

  /* ---------- agua ---------- */
  const nivel = (zn, x1, x2) => {
    if (!(zn >= 0) || zn > zMax) return '';
    const y = yz(zn);
    return `<line x1="${x1.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x2.toFixed(1)}"`
         + ` y2="${y.toFixed(1)}" stroke="#2a7fb8" stroke-width="1.3" stroke-dasharray="7 4"/>`
         + `<path d="M${(x1 + 16).toFixed(1)} ${(y - 8).toFixed(1)} l10 0 l-5 8 z" fill="#2a7fb8"/>`;
  };
  s += nivel(+m.agua.nfT, izq, x(-hEl));
  s += nivel(+m.agua.nfT, x(Bs + hEl), W - der);
  if (+m.agua.nfI >= 0) s += nivel(H + +m.agua.nfI, x(0), x(Bs));

  /* ---------- sobrecarga, a los dos lados ---------- */
  const q = +(m.cargas && m.cargas.q) || 0;
  if (q > 0) {
    [[izq, x(-hEl)], [x(Bs + hEl), W - der]].forEach(([a, b]) => {
      for (let xx = a + 8; xx < b - 6; xx += 26) {
        s += `<line x1="${xx.toFixed(1)}" y1="${y0 - 22}" x2="${xx.toFixed(1)}" y2="${y0 - 4}"`
           + ` stroke="#4a5c70" stroke-width="1.1"/>`
           + `<path d="M${(xx - 3).toFixed(1)} ${y0 - 9} L${xx.toFixed(1)} ${y0 - 3}`
           + ` L${(xx + 3).toFixed(1)} ${y0 - 9} z" fill="#4a5c70"/>`;
      }
      s += `<line x1="${a.toFixed(1)}" y1="${y0 - 22}" x2="${(b - 6).toFixed(1)}" y2="${y0 - 22}"`
         + ` stroke="#4a5c70" stroke-width="1.1"/>`;
    });
    /* a la derecha: a la izquierda choca con el rótulo del elemento */
    s += texto(W - der, y0 - 28, 'q = ' + f1(q) + ' kPa', '#3b4a5c', 11, 'end', 600);
  }

  /* ---------- las dos paredes ---------- */
  const anchoP = Math.max(5, hEl * escX);
  [-hEl, Bs].forEach(u1 => {
    const px0 = x(u1);
    s += `<rect x="${px0.toFixed(1)}" y="${y0}" width="${anchoP.toFixed(1)}"`
       + ` height="${(yPunta - y0).toFixed(1)}" fill="${esCarril ? '#8a6a3c' : '#4a5a6a'}"`
       + ` stroke="#2b3642" stroke-width="1"/>`;
    s += `<rect x="${px0.toFixed(1)}" y="${yFondo.toFixed(1)}" width="${anchoP.toFixed(1)}"`
       + ` height="${(yPunta - yFondo).toFixed(1)}" fill="#ffffff" fill-opacity=".22"/>`;
  });

  /* ---------- líneas de terreno ---------- */
  s += linea(izq, y0, x(-hEl), y0, '#6b5f49', 1.6);
  s += linea(x(Bs + hEl), y0, W - der, y0, '#6b5f49', 1.6);
  s += linea(x(0), yFondo, x(Bs), yFondo, '#6b5f49', 1.6);

  /* ---------- viga de coronación y codal ---------- */
  const vg = R.vigaElegida;
  if (vg) {
    const yv = yz(zv);
    const altoV = Math.max(6, pz((vg.viga.b || 150) / 1000));
    const anchoV = Math.max(5, ((vg.viga.h || 300) / 1000) * escX);
    /* El codal se dispone con el alma vertical: su eje débil queda vertical y
       por tanto pandea en horizontal, paralelo al fondo de la excavación. En
       la sección se ve por tanto su canto h. Va por debajo de la viga, que es
       contra quien apoya. */
    const hvm = (vg.viga.h || 300) / 1000;
    const cod = (R.codales || []).find(c => c.direccion === 'B');
    if (cod) {
      const altoC = Math.max(4, pz(((cod.perfil && cod.perfil.h) || 200) / 1000));
      s += `<rect x="${x(hvm).toFixed(1)}" y="${(yv - altoC / 2).toFixed(1)}"`
         + ` width="${((Bs - 2 * hvm) * escX).toFixed(1)}" height="${altoC.toFixed(1)}"`
         + ` fill="${CODAL}" stroke="#0d3d28" stroke-width=".8"/>`;
      s += texto(x(Bs / 2), yv - altoC / 2 - 7,
                 (cod.perfil ? cod.perfil.nom + ' · ' : '') + 'N ' + f1(cod.N) + ' kN',
                 CODAL, 10.5, 'middle', 700);
    }
    /* la viga, por dentro del recinto y por delante de todo */
    [hvm / 2, Bs - hvm / 2].forEach(uc => {
      s += `<rect x="${(x(uc) - anchoV / 2).toFixed(1)}" y="${(yv - altoV / 2).toFixed(1)}"`
         + ` width="${anchoV.toFixed(1)}" height="${altoV.toFixed(1)}" fill="${VIGA}"`
         + ` stroke="#5e1d12" stroke-width="1.2"/>`;
    });
    s += texto(x(Bs / 2), yv + Math.max(18, altoV), 'Viga de coronación ' + vg.viga.nom
               + ' · ' + f1(R.q) + ' kN/m', VIGA, 10.5, 'middle', 600);
  }

  /* ---------- acotaciones ---------- */
  s += cotaRecta(W - der + 30, y0, W - der + 30, yFondo, 'H = ' + f2(H) + ' m', '#2f5f96', 'v');
  s += cotaRecta(W - der + 62, yFondo, W - der + 62, yPunta, 'D = ' + f2(D) + ' m', '#9c3d2e', 'v');
  if (vg && zv > 0.03) {
    s += cotaRecta(izq - 26, y0, izq - 26, yz(zv), 'z = ' + f2(zv) + ' m', VIGA, 'v');
  }
  s += cotaRecta(x(0), y0 - (q > 0 ? 46 : 22), x(Bs), y0 - (q > 0 ? 46 : 22),
                 'B = ' + f2(Bs) + ' m', '#2f5f96', 'h');

  /* ---------- rótulos ---------- */
  if (yFondo - y0 > 26) {
    s += `<text x="${x(Bs / 2).toFixed(1)}" y="${(yFondo - 12).toFixed(1)}" font-size="11"`
       + ` fill="#9aa6b4" text-anchor="middle" letter-spacing="1.5">EXCAVACIÓN</text>`;
  }
  const nombre = esCarril ? P.mejorCarril.c.nom
                          : (P.gob.tab.perfil && P.gob.tab.perfil.nom);
  const nEl = esCarril && P.mejorCarril.c.familia === 'perfil' ? 'perfil' : 'carril';
  s += texto(14, 22, 'SECCIÓN POR LA LUZ B', '#1E3A32', 13, 'start', 700);
  s += texto(14, 40, (nombre || '—')
             + (esCarril ? ' · cada ' + f2(P.mejorCarril.s) + ' m' : '')
             + ' · ' + (esCarril ? 'longitud por ' + nEl + ' ' : 'longitud total ')
             + f2(H + D) + ' m', '#2b3642', 10.5, 'start', 600);
  s += texto(14, A - 12, 'Recinto de ' + f2(R.B) + ' × ' + f2(R.L) + ' m. Los codales que '
             + 'cruzan L quedan perpendiculares al papel.', '#66716B', 9);
  return s + '</svg>';
}

/* Cota recta, para los dibujos sin perspectiva. */
function cotaRecta(xA, yA, xB, yB, t, col, orient) {
  let g = linea(xA, yA, xB, yB, col, 1);
  if (orient === 'h') {
    g += linea(xA, yA - 5, xA, yA + 5, col, 1) + linea(xB, yB - 5, xB, yB + 5, col, 1);
    g += texto((xA + xB) / 2, yA - 7, t, col, 11, 'middle', 600);
  } else {
    g += linea(xA - 5, yA, xA + 5, yA, col, 1) + linea(xB - 5, yB, xB + 5, yB, col, 1);
    /* si el tramo es muy corto el rótulo no cabe dentro: se saca por debajo */
    const corto = Math.abs(yB - yA) < 46;
    g += textoGirado(xA - 7, corto ? Math.max(yA, yB) + 30 : (yA + yB) / 2, t, col, 11, 600);
  }
  return g;
}

/* ============================================================
   Primitivas
   ============================================================ */
const linea = (x1, y1, x2, y2, col, w) =>
  `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"`
  + ` stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;

/* Los rótulos caen sobre tramas y sobre el acero: se perfilan en blanco. */
const HALO = ' paint-order="stroke" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"';

const texto = (x, y, t, col, tam = 10, anc = 'start', peso = 400) =>
  `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${tam}" fill="${col}"`
  + ` text-anchor="${anc}" font-weight="${peso}"${HALO}>${esc(t)}</text>`;

const textoGirado = (x, y, t, col, tam = 10, peso = 700) =>
  `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${tam}" fill="${col}" font-weight="${peso}"`
  + ` text-anchor="middle" transform="rotate(-90 ${x.toFixed(1)} ${y.toFixed(1)})"${HALO}>`
  + `${esc(t)}</text>`;

function cota(x1, y1, x2, y2, t, orient) {
  let s = linea(x1, y1, x2, y2, COTA, 1);
  if (orient === 'h') {
    s += linea(x1, y1 - 5, x1, y1 + 5, COTA, 1) + linea(x2, y2 - 5, x2, y2 + 5, COTA, 1);
    s += texto((x1 + x2) / 2, y1 - 7, t, COTA, 11, 'middle', 600);
  } else {
    s += linea(x1 - 5, y1, x1 + 5, y1, COTA, 1) + linea(x2 - 5, y2, x2 + 5, y2, COTA, 1);
    s += textoGirado(x1 - 7, (y1 + y2) / 2, t, COTA, 11, 600);
  }
  return s;
}

function vacio(t) {
  return `<svg viewBox="0 0 900 430" preserveAspectRatio="xMidYMid meet">`
       + `<text x="450" y="215" text-anchor="middle" font-size="13" fill="#8c98a6">`
       + `${esc(t)}</text></svg>`;
}
