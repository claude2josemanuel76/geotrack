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
import { plantaTablestaca, seccionCarril, engrosar,
         ARISTA, tramaSuelo, tono } from './formas.js';
import { prisma } from './vista3d.js';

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
function ladosDe(B, L) {
  return [
    { a: [0, 0], b: [B, 0], corte: true },     // frente, retirado por el corte
    { a: [B, 0], b: [B, L], corte: false },
    { a: [B, L], b: [0, L], corte: false },
    { a: [0, L], b: [0, 0], corte: true },     // izquierda, retirada por el corte
  ].map(x => {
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
function esquinasDe(B, L, h) {
  return [
    { c: [0, 0], sx: -1, sy: -1, corte: true },
    { c: [B, 0], sx: 1, sy: -1, corte: false },
    { c: [B, L], sx: 1, sy: 1, corte: false },
    { c: [0, L], sx: -1, sy: 1, corte: false },
  ].map(e => ({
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
    const sec = seccionCarril(car.c).pts;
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
    return { piezas, tipo: 'Carriles hincados · patín contra el terreno',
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

  /* La viga de coronación va debajo, con su ancho real: se tumba con el alma
     horizontal, así que en planta ocupa su canto h. Encima, el perfil hincado. */
  const unLado = ladosDe(B, L).map(l => ({ lado: l, acero: aceroEnLado(l, P) }));
  const hEl = unLado[0].acero.h;
  const tipoAcero = unLado[0].acero.tipo;
  if (R.vigaElegida) {
    const hv = (R.vigaElegida.viga.h || 300) / 1000;
    const c0 = hEl / 2;                                  // eje de la pared
    const anc = Math.max(3, hv * es);
    s += `<rect x="${px(-c0).toFixed(1)}" y="${py(-c0).toFixed(1)}"`
       + ` width="${(bx + 2 * c0 * es).toFixed(1)}" height="${(by + 2 * c0 * es).toFixed(1)}"`
       + ` fill="none" stroke="${VIGA}" stroke-width="${anc.toFixed(1)}"`
       + ` stroke-opacity=".32"/>`;
    s += `<rect x="${px(-c0).toFixed(1)}" y="${py(-c0).toFixed(1)}"`
       + ` width="${(bx + 2 * c0 * es).toFixed(1)}" height="${(by + 2 * c0 * es).toFixed(1)}"`
       + ` fill="none" stroke="${VIGA}" stroke-width="1.2" stroke-opacity=".85"/>`;
  }
  [...unLado.flatMap(x => x.acero.piezas),
   ...esquinasDe(B, L, hEl).map(e => e.pol)].forEach(pol => {
    s += `<polygon points="${pol.map(([u, v]) =>
           px(u).toFixed(1) + ',' + py(v).toFixed(1)).join(' ')}"`
       + ` fill="${tono(ACERO, 0.92)}" stroke="rgba(15,25,35,.75)" stroke-width=".9"`
       + ` stroke-linejoin="round"/>`;
  });

  /* codales */
  (R.codales || []).forEach(c => {
    for (let k = 1; k <= c.n; k++) {
      const t = k / (c.n + 1);
      if (c.direccion === 'B') {
        const y = py(L * t);
        s += linea(px(0), y, px(B), y, CODAL, 4.5);
        s += texto(px(B * 0.70), y - 8, f1(c.N) + ' kN', CODAL, 10, 'middle', 700);
      } else {
        const x = px(B * t);
        s += linea(x, py(0), x, py(L), CODAL, 4.5);
        s += textoGirado(x - 8, py(L * 0.70), f1(c.N) + ' kN', CODAL);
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
  s += texto(14, HS - 12, pie + ' El axil de cada lado es el cortante del perpendicular.',
             '#66716B', 9);
  return s + '</svg>';
}

/* ============================================================
   Perspectiva del foso · corte en cuarto
   ============================================================ */
export function vistaFoso3D(R, m) {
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

  /* --- cámara: picada sobre el centro del foso, en diagonal --- */
  const radio = Math.max(B, L) / 2 + ap;
  const dist = 3.4 * Math.max(radio, 0.8 * Zvis, 3);
  const C = camaraFoso([B / 2, L / 2, -0.40 * H], dist, 0.72, 0.62);

  const caras = [];
  const add = (pts, fill, orden, nor, op = 0.95, trazo = ARISTA) =>
    caras.push({ pts, fill, orden, nor, op, trazo });

  /* El bloque de terreno es la ele que queda al retirar el cuarto de delante:
     de x = 0 a B+ap y de y = 0 a L+ap, menos el hueco. */
  const xb = B + ap, yb = L + ap;

  /* 1 · superficie del terreno retenido. Se mete un poco por debajo del perfil
     para que entre la chapa y el terreno no quede una rendija blanca. */
  const sol = 0.06;
  add([[B - sol, 0, 0], [xb, 0, 0], [xb, yb, 0], [B - sol, yb, 0]], rell(0), 0, [0, 0, 1]);
  add([[0, L - sol, 0], [B - sol, L - sol, 0], [B - sol, yb, 0], [0, yb, 0]],
      rell(0), 0, [0, 0, 1]);

  /* 2 · caras cortadas, estrato a estrato. Detrás del foso el corte baja
     desde la superficie; delante solo hay terreno bajo el fondo. */
  let ac = 0;
  estratos.forEach((Lx, i) => {
    const z1 = -ac;
    ac += +Lx.e || 0;
    const z2 = -Math.min(ac, Zvis);
    if (-z1 >= Zvis) return;
    add([[0, L, z1], [0, yb, z1], [0, yb, z2], [0, L, z2]], rell(i), 1, [-1, 0, 0]);
    add([[B, 0, z1], [xb, 0, z1], [xb, 0, z2], [B, 0, z2]], rell(i), 1, [0, -1, 0]);
    const za = Math.min(z1, -H), zc = z2;
    if (za > zc) {
      add([[0, 0, za], [0, L, za], [0, L, zc], [0, 0, zc]], rell(i), 1, [-1, 0, 0]);
      add([[0, 0, za], [B, 0, za], [B, 0, zc], [0, 0, zc]], rell(i), 1, [0, -1, 0]);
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
  const lados = ladosDe(B, L);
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
  esquinasDe(B, L, hEl).forEach(e => hincar(e.pol, e.corte));

  /* 5 · viga de coronación, a la cota en que se haya puesto.
     Se tumba con el alma horizontal, así que en planta ocupa su canto h y en
     alzado el ancho de ala b. */
  const vg = R.vigaElegida;
  if (vg) {
    const hv = (vg.viga.h || 300) / 1000, bv = (vg.viga.b || 150) / 1000;
    const v1 = Math.max(0, hEl / 2 - hv / 2), v2 = hEl / 2 + hv / 2;
    lados.forEach(lado => {
      prisma([enLado(lado, 0, v1), enLado(lado, lado.lg, v1),
              enLado(lado, lado.lg, v2), enLado(lado, 0, v2)],
             -zv + bv / 2, -zv - bv / 2, VIGA, 6, 1, 'rgba(70,24,16,.55)')
        .forEach(c => caras.push(c));
    });
  }

  /* 6 · codales, al nivel de la viga */
  (R.codales || []).forEach(c => {
    const an = ((c.perfil && c.perfil.b) || 200) / 1000;
    const al = ((c.perfil && c.perfil.h) || 200) / 1000;
    for (let k = 1; k <= c.n; k++) {
      const t = k / (c.n + 1);
      const pol = c.direccion === 'B'
        ? [[0, L * t - an / 2], [B, L * t - an / 2], [B, L * t + an / 2], [0, L * t + an / 2]]
        : [[B * t - an / 2, 0], [B * t - an / 2, L], [B * t + an / 2, L], [B * t + an / 2, 0]];
      prisma(pol, -zv + al / 2, -zv - al / 2, CODAL, 6, 1, 'rgba(10,50,32,.55)')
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
  const escala = Math.min((W - mgIzq - mgDer) / Math.max(X1 - X0, 1e-6),
                          (HS - mgSup - mgInf) / Math.max(Y1 - Y0, 1e-6));
  const despX = mgIzq + ((W - mgIzq - mgDer) - (X1 - X0) * escala) / 2 - X0 * escala;
  const despY = (HS - (Y1 - Y0) * escala) / 2 - Y0 * escala;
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
  const refs = [0, -zv, -H, -Zvis].map(z => pr([0, yb, z]));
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
  s += texto(12, HS - 10, 'Corte en cuarto: se ha retirado el terreno de delante y las dos '
             + 'paredes descubiertas se ven translúcidas. La parte hincada, a través del terreno.'
             + (recortado ? '  * El dibujo no llega al pie: la hinca sigue por debajo.' : ''),
             '#66716B', 9);
  return s + '</svg>';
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
