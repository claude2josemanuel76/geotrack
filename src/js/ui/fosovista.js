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
import { plantaTablestaca, seccionElemento, engrosar, seccionDobleTe,
         ARISTA, tramaSuelo, tono } from './formas.js';
import { prisma, extruir, barra, norma, cruz, esc3 } from './vista3d.js';
import { montarOrbitaRaton, PICADO_LIBRE } from './escena3d.js';
import { COLOR_GRAN, COLOR_COH } from './dibujo.js';
import { abajo, arriba } from '../core/formato.js';

const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const esc = s => String(s === null || s === undefined ? '' : s)
  .replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const ACERO = '#53687A';
const VIGA = '#9c3d2e';
const CODAL = '#1f6f4a';
const COTA = '#2f5f96';
const PESIMO = '#d0201a';
/* posición relativa (0..1) del codal k (desde 1) a lo largo del lado que cruza */
const posRel = (c, k, B, L) => (c.pos && c.pos.length >= k
  ? c.pos[k - 1] / (c.direccion === 'B' ? L : B) : k / (c.n + 1));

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
function camaraFoso(obj, dist, az, el) {
  const o = { x: obj[0] - dist * Math.sin(az) * Math.cos(el),
              y: obj[1] - dist * Math.cos(az) * Math.cos(el),
              z: obj[2] + dist * Math.sin(el) };
  const d = norma([obj[0] - o.x, obj[1] - o.y, obj[2] - o.z]);
  /* mirando casi en vertical, la derecha se toma del acimut para que no salte */
  const r0 = cruz(d, [0, 0, 1]);
  const r = Math.hypot(...r0) > 1e-6 ? norma(r0) : [Math.cos(az), -Math.sin(az), 0];
  return { o, d, r, u: cruz(r, d) };
}

/* Órbita libre: el picado va de mirar desde abajo a casi cenital. */
export const PICADO_FOSO = PICADO_LIBRE;
export const CAMARA_FOSO0 = Object.freeze({ az: 0.72, el: 0.62, zoom: 1, px: 0, py: 0 });

/** Manejo con el ratón de la perspectiva del foso: el común de las cuatro perspectivas. */
export function montarOrbitaFoso(o) {
  montarOrbitaRaton({ ...o, picado: PICADO_FOSO });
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
    /* como en la medición: un carril en cada esquina (la pieza de esquina) y
       los intermedios a separación igual, lado/⌈lado/s⌉ ≤ s */
    const n = Math.max(1, Math.ceil(lado.lg / sep - 1e-9));
    const piezas = [];
    for (let k = 1; k < n; k++) {
      const u0 = k * lado.lg / n;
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
  const n = Math.max(1, Math.ceil(lado.lg / b - 1e-9));   // las mismas que la medición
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
export function vistaPlanta(R0) {
  if (!R0 || !R0.ok || !R0.pared || !R0.pared.gob) {
    return vacio(R0 && R0.avisos && R0.avisos[0] ? R0.avisos[0]
      : 'Calcula para ver el foso en planta.');
  }
  /* Con varios niveles la planta enseña el más cargado, que es el que manda. */
  const varios = R0.niveles && R0.niveles.length > 1;
  const iN = varios ? R0.niveles.reduce((a, x, i, t) => (x.q > t[a].q ? i : a), 0) : 0;
  const R = varios ? { ...R0, ...R0.niveles[iN] } : R0;
  const rotuloNivel = varios ? R.nombre + ' de ' + R0.niveles.length + ', el más cargado · z '
    + f2(R.z) + ' m' : '';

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

  /* Los rótulos van en el centro de un vano entre codales, no encima de uno. */
  const nCod = d => ((R.codales || []).find(c => c.direccion === d) || { n: 0 }).n;
  const nB = nCod('B'), nL = nCod('L');
  const tRotB = nL > 0 ? 1 - 0.5 / (nL + 1) : 0.70;   // fuerza de los codales que cruzan B
  const tRotL = nB > 0 ? 1 - 0.5 / (nB + 1) : 0.70;   // y de los que cruzan L
  const tLadoB = nL > 0 ? 0.5 / (nL + 1) : 0.5;        // esfuerzos del lado de B
  const tLadoL = nB > 0 ? 1 - 0.5 / (nB + 1) : 0.5;    // y del de L, abajo: arriba ya va el de B

  /* codales, topando contra la viga */
  (R.codales || []).forEach(c => {
    for (let k = 1; k <= c.n; k++) {
      const t = posRel(c, k, B, L);
      /* con el alma vertical, en planta se ve el ancho de ala */
      const an = Math.max(3.5, ((c.perfil && c.perfil.b) || 200) / 1000 * es);
      const celo = c.perfil && c.perfil.familia === 'celosia';
      /* tumbada, o cuadrada, desde arriba se ven los dos cordones y las
         diagonales; la plana de pie enseña solo su cordón de arriba */
      const dePie = celo && c.pandeo && c.pandeo.dePie;
      const pieza = (x1, y1, x2, y2) => (!celo ? linea(x1, y1, x2, y2, CODAL, an)
        : dePie ? cordonPlanta(x1, y1, x2, y2, Math.max(5, c.perfil.cordon.h / 1000 * es))
        : celosiaPlano(x1, y1, x2, y2, Math.max(an, 8), c.perfil.a / 2000 * es,
                       Math.max(1.4, c.perfil.cordon.b / 1000 * es)));
      if (c.direccion === 'B') {
        const y = py(L * t);
        s += pieza(px(hv), y, px(B - hv), y);
        s += texto(px(B * tRotB), y - Math.max(an, celo ? 8 : 0) / 2 - 6, f1(c.N) + ' kN', CODAL, 10, 'middle', 700);
      } else {
        const x = px(B * t);
        s += pieza(x, py(hv), x, py(L - hv));
        s += textoGirado(x - Math.max(an, celo ? 8 : 0) / 2 - 6, py(L * tRotL), f1(c.N) + ' kN', CODAL);
      }
    }
  });

  /* escuadras de las esquinas, de cara a cara de la viga */
  (R.escuadras || []).forEach(c => {
    const d = c.d;
    const an = Math.max(3.5, ((c.perfil && c.perfil.b) || 200) / 1000 * es);
    const celo = c.perfil && c.perfil.familia === 'celosia';
    const pieza = (x1, y1, x2, y2) => (!celo ? linea(x1, y1, x2, y2, CODAL, an)
      : celosiaPlano(x1, y1, x2, y2, Math.max(an, 8), c.perfil.a / 2000 * es,
                     Math.max(1.4, c.perfil.cordon.b / 1000 * es)));
    [[0, 0, 1, 1], [B, 0, -1, 1], [B, L, -1, -1], [0, L, 1, -1]].forEach(([u0, v0, su, sv]) => {
      s += pieza(px(u0 + su * d), py(v0 + sv * hv), px(u0 + su * hv), py(v0 + sv * d));
    });
  });

  /* el punto más desfavorable de la viga, y sus simétricos */
  const pp = R.vigaElegida && R.vigaElegida.punto;
  if (pp) {
    const pts = [[pp.u, pp.v], [B - pp.u, pp.v], [pp.u, L - pp.v], [B - pp.u, L - pp.v]]
      .filter((q, i, t) => t.findIndex(r => Math.hypot(r[0] - q[0], r[1] - q[1]) < 1e-6) === i);
    /* sobre el eje de la viga: medio canto hacia dentro del perímetro */
    const dentro = ([u, v]) => [u + (u < 1e-6 ? hv / 2 : u > B - 1e-6 ? -hv / 2 : 0),
                                v + (v < 1e-6 ? hv / 2 : v > L - 1e-6 ? -hv / 2 : 0)];
    pts.map(dentro).forEach(([u, v]) => {
      s += `<circle cx="${px(u).toFixed(1)}" cy="${py(v).toFixed(1)}" r="9" fill="none" stroke="${PESIMO}" stroke-width="2.2"/>`
         + `<circle cx="${px(u).toFixed(1)}" cy="${py(v).toFixed(1)}" r="3" fill="${PESIMO}"/>`;
    });
    /* el rótulo, fuera del recinto y a la derecha, para no pisar las cifras de los codales */
    const [u1, v1] = pts.map(dentro).reduce((a, q) => (q[0] > a[0] + 1e-6 || (Math.abs(q[0] - a[0]) < 1e-6 && q[1] < a[1]) ? q : a));
    const vg = R.vigaElegida;
    const xr = x0 + bx + sb + 12, yr = py(v1);
    s += linea(px(u1) + 9, yr, xr - 3, yr, PESIMO, 1.2);
    s += texto(xr, yr - 2, 'Punto pésimo', PESIMO, 10.5, 'start', 700);
    s += texto(xr, yr + 11, 'σ ' + f1(vg.s) + ' de ' + f1(vg.sadm) + ' MPa', PESIMO, 10, 'start', 600);
  }

  /* esfuerzos de cada lado, dentro del hueco y junto a su propio lado */
  const lados = R.lados || [];
  const ladoB = lados.find(x => Math.abs(x.largo - B) < 1e-6) || lados[0];
  const ladoL = lados.find(x => Math.abs(x.largo - L) < 1e-6) || lados[0];
  if (ladoB) {
    s += texto(px(B * tLadoB), y0 + 22, 'M ' + f1(ladoB.M) + ' kN·m', VIGA, 11, 'middle', 700);
    s += texto(px(B * tLadoB), y0 + 36, 'N ' + f1(ladoB.N) + ' kN', VIGA, 10, 'middle', 500);
  }
  if (ladoL) {
    s += textoGirado(x0 + 22, py(L * tLadoL), 'M ' + f1(ladoL.M) + ' kN·m', VIGA, 11, 700);
    s += textoGirado(x0 + 36, py(L * tLadoL), 'N ' + f1(ladoL.N) + ' kN', VIGA, 10, 500);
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
  s += texto(W - 14, 22, v ? (varios || R.coronacion === false ? 'Viga de reparto ' : 'Viga de coronación ')
               + v.viga.nom : 'Sin viga de coronación',
             v ? VIGA : '#8c98a6', 11.5, 'end', 700);
  if (R.codales && R.codales.length) {
    rotuloCodales(R.codales).forEach((t, i) => { s += texto(W - 14, 40 + 14 * i, t, CODAL, 10, 'end', 600); });
  }
  const yNivel = 40 + 14 * (R.codales && R.codales.length ? rotuloCodales(R.codales).length : 0)
               + (R.codales && R.codales.length ? 2 : 0);
  const escR = (R.escuadras || [])[0];
  const yEsc = yNivel + (escR ? 14 : 0);
  if (escR) s += texto(W - 14, yNivel, 'escuadras a ' + f2(escR.d) + ' m de la esquina'
    + (escR.perfil ? ' · ' + escR.perfil.nom.replace(/ · .*/, '') : '') + ' · ' + f1(escR.N) + ' kN', CODAL, 10, 'end', 600);
  if (varios) s += texto(W - 14, yEsc, rotuloNivel,
                         '#3b4a5c', 10, 'end', 600);
  s += texto(14, HS - 12, 'El anillo se resuelve como pórtico cerrado, con codales y escuadras como bielas. '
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
  const el = Math.min(Math.max(num(cam && cam.el, 0.62), PICADO_FOSO[0]), PICADO_FOSO[1]);
  const zoom = Math.min(Math.max(num(cam && cam.zoom, 1), 0.35), 6);
  const px = num(cam && cam.px, 0), py = num(cam && cam.py, 0);   // desplazamiento, en unidades del dibujo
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
  /* Un anillo por nivel de arriostramiento: la coronación y los de abajo. */
  const niveles = R.niveles && R.niveles.length ? R.niveles
    : (R.vigaElegida ? [{ ...R, z: zv }] : []);
  niveles.forEach(N => {
    const zN = Math.min(Math.max(0, +N.z || 0), 0.94 * H);
    const vg = N.vigaElegida;
    const hv = vg ? seccionDobleTe(vg.viga).h : 0;
    if (vg) {
      const sec = seccionDobleTe(vg.viga);
      lados.forEach(lado => {
        barra(sec.pts, enLado(lado, -sec.h / 2, 0), enLado(lado, lado.lg + sec.h / 2, 0),
              lado.n, -zN, -sec.h, VIGA, 6, 1, 'rgba(70,24,16,.5)')
          .forEach(c => caras.push(c));
      });
    }

    /* 6 · codales, al nivel de su viga */
    /* El codal se coloca con el ALMA VERTICAL. Así su eje débil es el
       vertical y el pandeo, que es por ese eje, ocurre en horizontal: paralelo
       al fondo de la excavación, que es donde se puede arriostrar y donde no
       lo empeora el peso propio. Tumbado sería al revés. */
    (N.codales || []).forEach(c => {
      if (!c.perfil) return;
      if (c.perfil.familia === 'celosia') {
        for (let k = 1; k <= c.n; k++) {
          const t = posRel(c, k, B, L);
          const a = c.direccion === 'B' ? [hv, L * t] : [B * t, hv];
          const b = c.direccion === 'B' ? [B - hv, L * t] : [B * t, L - hv];
          (c.perfil.forma === 'cuadrada' ? celosiaCuadrada3D
            : c.pandeo && c.pandeo.dePie ? celosiaDePie3D : celosia3D)(c.perfil, a, b, -zN)
            .forEach(x => caras.push(x));
        }
        return;
      }
      const sec = seccionDobleTe(c.perfil);
      const dePie = sec.pts.map(([v, w]) => [w, v - sec.h / 2]);
      for (let k = 1; k <= c.n; k++) {
        const t = posRel(c, k, B, L);
        /* topan contra la cara vista de la viga, no contra la pared */
        const a = c.direccion === 'B' ? [hv, L * t] : [B * t, hv];
        const b = c.direccion === 'B' ? [B - hv, L * t] : [B * t, L - hv];
        const dirV = c.direccion === 'B' ? [0, 1] : [1, 0];
        barra(dePie, a, b, dirV, -zN, 0, CODAL, 6, 1, 'rgba(10,50,32,.5)')
          .forEach(x => caras.push(x));
      }
    });
  });

  /* 7 · escuadras de las esquinas, al nivel de su viga */
  const marcas = [];
  niveles.forEach(N => {
    const zN = Math.min(Math.max(0, +N.z || 0), 0.94 * H);
    const vg = N.vigaElegida;
    const hv = vg ? seccionDobleTe(vg.viga).h : 0;
    (N.escuadras || []).forEach(c => {
      if (!c.perfil) return;
      const d = c.d;
      [[0, 0, 1, 1], [B, 0, -1, 1], [B, L, -1, -1], [0, L, 1, -1]].forEach(([u0, v0, su, sv]) => {
        const a = [u0 + su * d, v0 + sv * hv], b = [u0 + su * hv, v0 + sv * d];
        if (c.perfil.familia === 'celosia') {
          (c.perfil.forma === 'cuadrada' ? celosiaCuadrada3D
            : c.pandeo && c.pandeo.dePie ? celosiaDePie3D : celosia3D)(c.perfil, a, b, -zN)
            .forEach(x => caras.push(x));
          return;
        }
        const sec = seccionDobleTe(c.perfil);
        const dePie = sec.pts.map(([v, w]) => [w, v - sec.h / 2]);
        const lg = Math.hypot(b[0] - a[0], b[1] - a[1]);
        barra(dePie, a, b, [-(b[1] - a[1]) / lg, (b[0] - a[0]) / lg], -zN, 0, CODAL, 6, 1, 'rgba(10,50,32,.5)')
          .forEach(x => caras.push(x));
      });
    });
    /* el punto más desfavorable de la viga de este nivel, y sus simétricos */
    const pp = vg && vg.punto;
    if (pp) {
      [[pp.u, pp.v], [B - pp.u, pp.v], [pp.u, L - pp.v], [B - pp.u, L - pp.v]]
        .filter((q, i, t) => t.findIndex(r => Math.hypot(r[0] - q[0], r[1] - q[1]) < 1e-6) === i)
        .forEach(([u, v], i) => marcas.push({
          p: [u + (u < 1e-6 ? hv / 2 : u > B - 1e-6 ? -hv / 2 : 0), v + (v < 1e-6 ? hv / 2 : v > L - 1e-6 ? -hv / 2 : 0), -zN],
          primero: i === 0, vg, N }));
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
  const despX = (mgIzq + W - mgDer) / 2 - (X0 + X1) / 2 * escala + px;
  const despY = HS / 2 - (Y0 + Y1) / 2 * escala + py;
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

  /* ---------- punto más desfavorable de la viga ----------
     Encima de todo, para que no lo tape el terreno: es lo que se busca.
     Con varios niveles se rotula el de mayor aprovechamiento. */
  const peorNivel = marcas.reduce((a, x) => (!a || x.vg.aprov > a.vg.aprov ? x : a), null);
  marcas.forEach(x => {
    const [cx, cy] = pr(x.p);
    s += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="10" fill="none" stroke="${PESIMO}" stroke-width="2.4"/>`
       + `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.4" fill="${PESIMO}"/>`;
  });
  if (peorNivel) {
    const x = marcas.find(k => k.N === peorNivel.N && k.primero) || peorNivel;
    const [cx, cy] = pr(x.p);
    const vg = x.vg, lx = Math.min(Math.max(cx + 18, 20), W - 260), ly = Math.max(cy - 34, 60);
    s += linea(cx, cy, lx, ly + 4, PESIMO, 1.2);
    s += texto(lx + 3, ly, 'Punto pésimo' + (niveles.length > 1 ? ' · ' + x.N.nombre : '') + ' · '
      + (vg.punto.esquina ? 'esquina' : f2(vg.punto.aEsquina) + ' m de la esquina'), PESIMO, 11, 'start', 700);
    s += texto(lx + 3, ly + 14, 'M ' + f1(vg.punto.M) + ' kN·m · N ' + f1(vg.punto.N) + ' kN · σ '
      + f1(vg.s) + ' de ' + f1(vg.sadm) + ' MPa', PESIMO, 10, 'start', 600);
  }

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
  /* Cota de cada nivel, de coronación hacia abajo, en escalera hacia fuera. */
  niveles.filter(N => N.vigaElegida).forEach((N, i) => {
    const zN = Math.min(Math.max(0, +N.z || 0), 0.94 * H);
    if (zN <= 0.03) return;
    const sep = hueco + 28 * (i + 1);
    const rN = pr([refXY[0], refXY[1], -zN]);
    s += llamada(refs[0], sep) + llamada(rN, sep);
    s += tramo(refs[0], rN, (niveles.length > 1 ? 'nivel ' + (i + 1) : 'viga') + ' z = ' + f2(zN) + ' m',
               VIGA, sep);
  });

  s += texto(12, 22, 'FOSO ' + f2(B) + ' × ' + f2(L) + ' m · '
             + esc(elementoDe(P)).toUpperCase(), '#1E3A32', 13.5, 'start', 700);
  const vg = R.vigaElegida;
  s += texto(W - 12, 22, niveles.length > 1
               ? niveles.length + ' niveles de arriostramiento · '
                 + niveles.map(N => (N.vigaElegida ? N.vigaElegida.viga.nom : '—') + ' a ' + f2(N.z) + ' m').join(' · ')
               : (vg ? (niveles[0] && niveles[0].coronacion === false ? 'anillo ' : 'coronación ')
                   + vg.viga.nom + ' a ' + f2(niveles[0] ? niveles[0].z : zv) + ' m' : 'sin viga')
                 + (R.codales.length ? ' · codales ' + nombresCodales(R.codales) : ''),
             '#66716B', 9.5, 'end');
  /* en la nota de cálculo no van las instrucciones de manejo ni el giro */
  const informe = !!(cam && cam.informe);
  if (!informe || recortado) {
    s += texto(12, HS - 10, (informe ? '' : 'Arrastra para girar · botón derecho o Mayús para desplazar · rueda para acercar · '
               + 'doble clic para volver. El corte en cuarto gira con la cámara: el terreno que se '
               + 'retira es siempre el de delante.')
               + (recortado ? (informe ? '' : '  ') + '* El dibujo no llega al pie: la hinca sigue por debajo.' : ''),
               '#66716B', 9);
  }
  if (!informe) {
    s += texto(W - 12, 38, 'giro ' + Math.round(az * 180 / Math.PI) + '° · picado '
               + Math.round(el * 180 / Math.PI) + '°'
               + (Math.abs(zoom - 1) > 0.02 ? ' · ×' + zoom.toFixed(2).replace('.', ',') : ''),
               '#9aa6b4', 9, 'end');
  }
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
                 color: e.color || (e.dr === 'coh' ? COLOR_COH[iC++ % COLOR_COH.length]
                                                   : COLOR_GRAN[iG++ % COLOR_GRAN.length]) });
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
  if (!m.agua.sinAgua) {
    s += nivel(+m.agua.nfT, izq, x(-hEl));
    s += nivel(+m.agua.nfT, x(Bs + hEl), W - der);
    if (+m.agua.nfI >= 0) s += nivel(H + +m.agua.nfI, x(0), x(Bs));
  }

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
  /* Un anillo por nivel: la viga a cada lado y el codal que cruza B, si lo hay. */
  const niveles = R.niveles && R.niveles.length ? R.niveles
    : (R.vigaElegida ? [{ ...R, z: zv }] : []);
  const varios = niveles.length > 1;
  niveles.forEach((N, i) => {
    const vg = N.vigaElegida;
    if (!vg) return;
    const zN = Math.min(Math.max(0, +N.z || 0), 0.94 * H);
    const yv = yz(zN);
    const altoV = Math.max(6, pz((vg.viga.b || 150) / 1000));
    const anchoV = Math.max(5, ((vg.viga.h || 300) / 1000) * escX);
    /* El codal se dispone con el alma vertical: su eje débil queda vertical y
       por tanto pandea en horizontal, paralelo al fondo de la excavación. En
       la sección se ve por tanto su canto h. Va por debajo de la viga, que es
       contra quien apoya. */
    const hvm = (vg.viga.h || 300) / 1000;
    const cod = (N.codales || []).find(c => c.direccion === 'B');
    let bajoCodal = 0;                 // lo que baja el codal por debajo del eje, para el rótulo
    if (cod) {
      /* la celosía plana va tumbada: de frente se ve un cordón de canto,
         con el alma vertical, que tapa al otro */
      const plana = cod.perfil && cod.perfil.familia === 'celosia' && cod.perfil.forma !== 'cuadrada'
        && !(cod.pandeo && cod.pandeo.dePie);
      const altoC = Math.max(4, pz(((plana ? cod.perfil.cordon.h : cod.perfil && cod.perfil.h) || 200) / 1000));
      bajoCodal = altoC / 2;
      if (plana) {
        s += cordonPlanta(x(hvm), yv, x(Bs - hvm), yv, altoC);
      } else if (cod.perfil && cod.perfil.familia === 'celosia') {
        s += celosiaPlano(x(hvm), yv, x(Bs - hvm), yv, Math.max(altoC, 8),
                          cod.perfil.a / 2000 * escX, Math.max(1.4, pz(((cod.perfil.forma === 'cuadrada'
                            ? cod.perfil.cordon.b : cod.perfil.cordon.h) || 100) / 1000)));
      } else {
        s += `<rect x="${x(hvm).toFixed(1)}" y="${(yv - altoC / 2).toFixed(1)}"`
           + ` width="${((Bs - 2 * hvm) * escX).toFixed(1)}" height="${altoC.toFixed(1)}"`
           + ` fill="${CODAL}" stroke="#0d3d28" stroke-width=".8"/>`;
      }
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
    s += texto(x(Bs / 2), yv + Math.max(18, altoV, bajoCodal + 13),
               (varios ? 'Nivel ' + (i + 1) + ' · ' : N.coronacion === false ? 'Viga de reparto ' : 'Viga de coronación ')
               + vg.viga.nom + ' · ' + f1(N.q) + ' kN/m', VIGA, 10.5, 'middle', 600);
    /* su cota, en escalera hacia fuera para que no se pisen */
    if (zN > 0.03) s += cotaRecta(izq - 26 - (varios ? 22 * (niveles.length - 1 - i) : 0), y0,
      izq - 26 - (varios ? 22 * (niveles.length - 1 - i) : 0), yv, 'z = ' + f2(zN) + ' m', VIGA, 'v');
  });

  /* ---------- acotaciones ---------- */
  s += cotaRecta(W - der + 30, y0, W - der + 30, yFondo, 'H = ' + f2(H) + ' m', '#2f5f96', 'v');
  s += cotaRecta(W - der + 62, yFondo, W - der + 62, yPunta, 'D = ' + f2(D) + ' m', '#9c3d2e', 'v');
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
             + (esCarril ? ' · cada ' + abajo(P.mejorCarril.s) + ' m' : '')
             + ' · ' + (esCarril ? 'longitud por ' + nEl + ' ' : 'longitud total ')
             + arriba(H + D) + ' m', '#2b3642', 10.5, 'start', 600);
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
/* Los perfiles de los codales: uno si todos son iguales; si no, cada dirección con el suyo. */
function nombresCodales(cs) {
  const noms = [...new Set(cs.map(c => (c.perfil ? c.perfil.nom : '—')))];
  return noms.length === 1 ? noms[0]
    : cs.map(c => c.direccion + ' ' + (c.perfil ? c.perfil.nom : '—')).join(' · ');
}
/* En planta, una línea; dos si cada dirección lleva un perfil distinto. */
function rotuloCodales(cs) {
  const noms = [...new Set(cs.map(c => (c.perfil ? c.perfil.nom : '—')))];
  const cuantos = c => c.n + ' que cruza' + (c.n > 1 ? 'n ' : ' ') + c.direccion;
  return noms.length > 1
    ? cs.map(c => cuantos(c) + ' · ' + (c.perfil ? c.perfil.nom : '—'))
    : [cs.map(cuantos).join(' · ') + (cs[0].perfil ? ' · ' + noms[0] : '')];
}

/**
 * Celosía vista de frente o desde arriba: los dos cordones de una cara y sus
 * diagonales alternas, del punto 1 al 2 con el ancho dado (todo en píxeles).
 * paso es lo que avanza cada diagonal; cuerda, el grueso del cordón.
 */
function celosiaPlano(x1, y1, x2, y2, ancho, paso, cuerda) {
  const lg = Math.hypot(x2 - x1, y2 - y1);
  if (!(lg > 0)) return '';
  const ux = (x2 - x1) / lg, uy = (y2 - y1) / lg, nx = -uy, ny = ux;
  const w = Math.max(ancho / 2 - cuerda / 2, 1);
  const m = Math.max(2, Math.round(lg / Math.max(paso, 4)));
  const pts = [];
  for (let k = 0; k <= m; k++) {
    const sg = k % 2 ? 1 : -1, d = lg * k / m;
    pts.push((x1 + ux * d + nx * w * sg).toFixed(1) + ',' + (y1 + uy * d + ny * w * sg).toFixed(1));
  }
  let s = `<polyline points="${pts.join(' ')}" fill="none" stroke="${CODAL}" stroke-width="1.1"`
        + ` stroke-linejoin="round"/>`;
  [-1, 1].forEach(sg => {
    s += linea(x1 + nx * w * sg, y1 + ny * w * sg, x2 + nx * w * sg, y2 + ny * w * sg, CODAL, cuerda);
  });
  return s;
}

/* El cordón de una celosía tumbada visto de frente: el canto del perfil,
   claro, con sus dos bordes. Así no se confunde con un laminado. */
function cordonPlanta(x1, y1, x2, y2, ancho) {
  const lg = Math.hypot(x2 - x1, y2 - y1);
  if (!(lg > 0)) return '';
  const nx = -(y2 - y1) / lg * ancho / 2, ny = (x2 - x1) / lg * ancho / 2;
  return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"`
       + ` stroke="${CODAL}" stroke-opacity=".38" stroke-width="${ancho.toFixed(1)}"/>`
       + linea(x1 + nx, y1 + ny, x2 + nx, y2 + ny, CODAL, 1.3)
       + linea(x1 - nx, y1 - ny, x2 - nx, y2 - ny, CODAL, 1.3);
}

/**
 * Codal de celosía plana en perspectiva, de a a b en planta y con su eje a
 * la cota zc. La celosía va tumbada: los dos cordones uno a cada lado, con
 * el alma vertical, y las diagonales alternas en el plano horizontal, sobre
 * las alas de arriba (y las de abajo, si tiene dos planos).
 */
function celosia3D(k, a, b, zc) {
  const out = [];
  const lg = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(lg > 0)) return out;
  const u = [(b[0] - a[0]) / lg, (b[1] - a[1]) / lg], v = [-u[1], u[0]];
  const P = (s, vv, w) => [a[0] + u[0] * s + v[0] * vv, a[1] + u[1] * s + v[1] * vv, zc + w];
  const ch = k.cordon, trazo = 'rgba(10,50,32,.5)';
  const h0 = k.h / 1000 - 2 * ch.e / 100;
  /* el cordón, una doble te de pie: su canto en vertical y sus alas en horizontal */
  const sec = seccionDobleTe({ h: ch.h, b: ch.b, A: ch.A });
  const dePie = sec.pts.map(([p, q]) => [q, p - sec.h / 2]);
  [1, -1].forEach(sg => barra(dePie, a, b, v, zc, sg * h0 / 2, CODAL, 6, 1, trazo)
    .forEach(x => out.push(x)));
  /* las diagonales, de ala a ala de los cordones, en horizontal */
  const bd = Math.max(k.diagonal.b / 1000, 0.03);
  const r = Math.max(h0 / 2 - sec.b / 2, 0.02);
  const m = Math.max(2, Math.round(lg / (k.a / 2000)));
  const arriba = sec.h / 2 + bd / 2;
  const planos = k.planos === 2 ? [arriba, -arriba] : [arriba];
  planos.forEach(w => {
    for (let j = 0; j < m; j++) {
      const s0 = lg * j / m, s1 = lg * (j + 1) / m;
      const v0 = j % 2 ? r : -r, v1 = -v0;
      /* normal a la diagonal dentro de su plano, para darle ancho */
      const ds = s1 - s0, dv = v1 - v0, nd = Math.hypot(ds, dv);
      const ns = -dv / nd * bd / 2, nv = ds / nd * bd / 2;
      const esq = (s, vv) => [[-1, -1], [1, -1], [1, 1], [-1, 1]]
        .map(([p, q]) => P(s + p * ns, vv + p * nv, w + q * bd / 2));
      extruir(esq(s0, v0), esq(s1, v1), CODAL, 6, 1, trazo).forEach(x => out.push(x));
    }
  });
  return out;
}

/**
 * Codal de celosía plana DE PIE en perspectiva: los dos cordones arriba y
 * abajo, con el alma horizontal, y las diagonales alternas en su plano.
 */
function celosiaDePie3D(k, a, b, zc) {
  const out = [];
  const lg = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(lg > 0)) return out;
  const u = [(b[0] - a[0]) / lg, (b[1] - a[1]) / lg], v = [-u[1], u[0]];
  const P = (s, vv, w) => [a[0] + u[0] * s + v[0] * vv, a[1] + u[1] * s + v[1] * vv, zc + w];
  const ch = k.cordon, trazo = 'rgba(10,50,32,.5)';
  const h0 = k.h / 1000 - 2 * ch.e / 100;
  /* el cordón, una doble te tumbada: su canto en horizontal y sus alas en vertical */
  const sec = seccionDobleTe({ h: ch.h, b: ch.b, A: ch.A });
  const tumbada = sec.pts.map(([p, q]) => [p - sec.h / 2, q]);
  [1, -1].forEach(sg => barra(tumbada, a, b, v, zc + sg * h0 / 2, 0, CODAL, 6, 1, trazo)
    .forEach(x => out.push(x)));
  /* las diagonales, de cara interior a cara interior de los cordones */
  const bd = Math.max(k.diagonal.b / 1000, 0.03);
  const r = Math.max(h0 / 2 - sec.b / 2, 0.02);
  const m = Math.max(2, Math.round(lg / (k.a / 2000)));
  const planos = k.planos === 2 ? [-(sec.h / 2 - bd / 2), sec.h / 2 - bd / 2] : [0];
  planos.forEach(off => {
    for (let j = 0; j < m; j++) {
      const s0 = lg * j / m, s1 = lg * (j + 1) / m;
      const w0 = j % 2 ? r : -r, w1 = -w0;
      /* normal a la diagonal dentro de su plano, para darle grueso */
      const ds = s1 - s0, dw = w1 - w0, nd = Math.hypot(ds, dw);
      const ns = -dw / nd * bd / 2, nw = ds / nd * bd / 2;
      const esq = (s, w) => [[-1, -1], [1, -1], [1, 1], [-1, 1]]
        .map(([p, q]) => P(s + p * ns, off + q * bd / 2, w + p * nw));
      extruir(esq(s0, w0), esq(s1, w1), CODAL, 6, 1, trazo).forEach(x => out.push(x));
    }
  });
  return out;
}

/**
 * Codal de celosía cuadrada en perspectiva, de a a b en planta y con su eje
 * a la cota zc: los cuatro angulares en las esquinas, con el talón hacia
 * fuera, y las diagonales alternas de cada cara como cintas, que se ven por
 * los dos lados.
 */
function celosiaCuadrada3D(k, a, b, zc) {
  const out = [];
  const lg = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(lg > 0)) return out;
  const u = [(b[0] - a[0]) / lg, (b[1] - a[1]) / lg], v = [-u[1], u[0]];
  const P = (s, vv, w) => [a[0] + u[0] * s + v[0] * vv, a[1] + u[1] * s + v[1] * vv, zc + w];
  const h = k.h / 1000, bl = k.cordon.b / 1000, tl = Math.max(k.cordon.t / 1000, 0.006);
  const trazo = 'rgba(10,50,32,.5)';
  [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sv, sw]) => {
    const ang = [[0, 0], [bl, 0], [bl, tl], [tl, tl], [tl, bl], [0, bl]]
      .map(([p, q]) => [sv * (h / 2 - p), sw * (h / 2 - q)]);
    extruir(ang.map(([vv, w]) => P(0, vv, w)), ang.map(([vv, w]) => P(lg, vv, w)),
            CODAL, 6, 1, trazo).forEach(x => out.push(x));
  });
  const bd = Math.max(k.diagonal.b / 1000, 0.02);
  const m = Math.max(2, Math.round(lg / (k.a / 2000)));
  const r = h / 2 - bl / 2, fuera = h / 2 + 0.003;
  const cara = (pts, nor) => {
    const luz = n => 0.74 + 0.26 * Math.abs(n[1]) + 0.24 * Math.max(0, n[2]);
    const inv = [-nor[0], -nor[1], -nor[2]];
    out.push({ pts, nor, fill: tono(CODAL, luz(nor)), orden: 6, op: 1, trazo });
    out.push({ pts: pts.slice().reverse(), nor: inv, fill: tono(CODAL, luz(inv)), orden: 6, op: 1, trazo });
  };
  [1, -1].forEach(sg => {
    for (let j = 0; j < m; j++) {
      const s0 = lg * j / m, s1 = lg * (j + 1) / m;
      const q0 = j % 2 ? r : -r, q1 = -q0;
      /* caras de arriba y de abajo: la diagonal va de un lado al otro en v */
      cara([P(s0 - bd / 2, q0, sg * fuera), P(s0 + bd / 2, q0, sg * fuera),
            P(s1 + bd / 2, q1, sg * fuera), P(s1 - bd / 2, q1, sg * fuera)], [0, 0, sg]);
      /* caras laterales: de arriba abajo en w */
      cara([P(s0 - bd / 2, sg * fuera, q0), P(s0 + bd / 2, sg * fuera, q0),
            P(s1 + bd / 2, sg * fuera, q1), P(s1 - bd / 2, sg * fuera, q1)], [v[0] * sg, v[1] * sg, 0]);
    }
  });
  return out;
}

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
