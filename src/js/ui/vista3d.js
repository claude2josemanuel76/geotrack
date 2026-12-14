/* ============================================================
   HINCA Suite · Perspectiva cónica
   ------------------------------------------------------------
   Cámara en órbita libre alrededor del centro del muro (3.13.5):
   acimut y picado sin topes, con desplazamiento. Arranca desde
   dentro de la excavación, con el ojo a la altura de la antigua
   vista nivelada; al picar, las verticales fugan.

   Cada sólido se construye cerrado y se descartan sus caras
   ocultas antes de pintar, para que no asome el interior de un
   perfil ni aparezcan caras por delante de lo que deben tapar.

   Ejes del modelo: x recorre el muro, y entra hacia el terreno
   retenido, z hacia arriba (coronación en z = 0).
   ============================================================ */
import { alturaTerreno } from '../core/calculo.js';
import { plantaTablestaca, seccionElemento, engrosar, seccionDobleTe, tono,
         CAPAS, ARISTA, tramaSuelo } from './formas.js';

const f1 = x => x.toFixed(1).replace('.', ',');
const f2 = x => x.toFixed(2).replace('.', ',');
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const ACERO = '#53687A';
const OPACO = 0.9;

/** Tramas de los estratos presentes. */
const tramas = estratos => estratos.map((L, i) => tramaSuelo(i, L.dr));

/* ============================================================
   Cámara
   ============================================================ */
export function crearCamara(B, Zvis, angulo, picado) {
  /* Órbita libre alrededor del centro del muro: acimut y picado sin topes. El picado
     inicial deja el ojo a la altura de antes (0,46·Zvis + 1,4 sobre la coronación),
     así que la vista de partida es la de siempre; al picar, las verticales fugan. */
  const dist = 3.1 * Math.max(B, Zvis, 3.5);
  const az = angulo === undefined ? 0.60 : angulo;   // ~34° respecto de la normal al muro
  const T = [B / 2, 0, -0.40 * Zvis];
  const el = picado === undefined || picado === null ? picadoInicial(B, Zvis) : picado;
  const o = { x: T[0] - dist * Math.sin(az) * Math.cos(el),
              y: T[1] - dist * Math.cos(az) * Math.cos(el),   // negativo: dentro de la excavación
              z: T[2] + dist * Math.sin(el) };
  const d = norma([T[0] - o.x, T[1] - o.y, T[2] - o.z]);
  const r0 = cruz(d, [0, 0, 1]);
  const r = Math.hypot(...r0) > 1e-6 ? norma(r0) : [Math.cos(az), -Math.sin(az), 0];
  return { o, d, r, u: cruz(r, d), el };
}

/** Picado con el que el ojo queda a la altura de la vista nivelada de antes. */
export function picadoInicial(B, Zvis) {
  const dist = 3.1 * Math.max(B, Zvis, 3.5);
  return Math.asin(Math.min(0.95, (0.46 * Zvis + 1.4 + 0.40 * Zvis) / dist));
}

/** Punto del modelo al plano de imagen. Devuelve [x, y, profundidad]. */
export function proyectar(C, p) {
  const v = [p[0] - C.o.x, p[1] - C.o.y, p[2] - C.o.z];
  const prof = esc3(v, C.d);
  const z = Math.max(prof, 0.3);
  return [esc3(v, C.r) / z, -esc3(v, C.u) / z, prof];
}

/* ============================================================
   Sólidos
   ============================================================ */
function areaFirmada(pol) {
  let a = 0;
  for (let i = 0, n = pol.length; i < n; i++) {
    const p = pol[i], q = pol[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

/** Polígono en sentido antihorario, para que las normales salgan hacia fuera. */
const antihorario = pol => (areaFirmada(pol) < 0 ? pol.slice().reverse() : pol.slice());

/** Extruye un polígono horizontal entre dos cotas, con la normal de cada cara. */
export function prisma(pol2d, zSup, zInf, color, orden, op, trazo) {
  const pol = antihorario(pol2d);
  const caras = [];
  for (let i = 0, n = pol.length; i < n; i++) {
    const a = pol[i], b = pol[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy);
    if (l < 1e-9) continue;
    const nor = [dy / l, -dx / l, 0];
    caras.push({
      pts: [[a[0], a[1], zSup], [b[0], b[1], zSup], [b[0], b[1], zInf], [a[0], a[1], zInf]],
      nor, fill: tono(color, 0.72 + 0.32 * Math.abs(nor[1])), orden, op, trazo,
    });
  }
  caras.push({
    pts: pol.map(p => [p[0], p[1], zSup]),
    nor: [0, 0, 1], fill: tono(color, 1.24), orden, op, trazo,
  });
  return caras;
}

/* Vectores, para las piezas que no se extruyen en vertical. */
export const norma = v => {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
export const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1],
                               a[2] * b[0] - a[0] * b[2],
                               a[0] * b[1] - a[1] * b[0]];
export const esc3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Caras de un sólido extruido entre dos secciones homólogas ya en 3D.
 * Las normales se orientan hacia fuera comparando con el centro de la pieza,
 * que es lo robusto cuando el marco local no es dextrógiro.
 */
export function extruir(A, B, color, orden, op, trazo) {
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
export function barra(secc, a, b, dirV, zc, v0, color, orden, op, trazo) {
  const en = q2 => ([v, w]) => [q2[0] + (v0 + v) * dirV[0], q2[1] + (v0 + v) * dirV[1], zc + w];
  return extruir(secc.map(en(a)), secc.map(en(b)), color, orden, op, trazo);
}

/* ============================================================ */
export function vista3D(R, cam = {}) {
  if (!R || !R.gob) return svgVacio('Calcula para ver la perspectiva.');

  const { inp, gob } = R;
  /* el último estrato sigue hacia abajo: se alarga hasta donde haga falta
     dibujar (con tirantes, por debajo del bulbo) */
  const estratos = (R.estratos || []).map(L => ({ ...L }));
  if (estratos.length) estratos[estratos.length - 1].e = 1e3;
  const esCarril = R.elemento === 'carril' && R.mejorCarril;
  const car = esCarril ? R.mejorCarril.c : null;
  const nomEl = car && car.familia === 'perfil' ? 'perfil' : 'carril';
  const t0 = esCarril ? null : gob.tab.perfil;
  const orient = (R.modelo && R.modelo.acero && R.modelo.acero.orientacion) || 'intrados';

  const H = inp.H, D = R.D != null ? R.D : gob.tab.D, Ztot = H + D;
  const sep = esCarril ? R.mejorCarril.s : 0;
  const hEl = (esCarril ? car.h : (t0 ? t0.h : 300)) / 1000;
  const bEl = (esCarril ? car.b : (t0 ? t0.b : 600)) / 1000;

  let secciones = [], tipo = '', nEl = 0, B = 0, coronacion = null;
  if (esCarril) {
    nEl = Math.max(3, Math.min(10, Math.round(5.2 / Math.max(sep, 0.25))));
    B = nEl * sep;
    tipo = car.familia === 'perfil'
      ? 'Perfiles hincados · alma perpendicular al muro'
      : 'Carriles hincados · patín contra el terreno';
    /* El carril se hinca con el patín apoyado contra el terreno retenido y la
       cabeza hacia la excavación: así la inercia que resiste el empuje es Ix y
       el ancho eficaz del pasivo es el del patín, que es lo que usa el cálculo. */
    const { pts } = seccionElemento(car);
    for (let k = 0; k < nEl; k++) {
      const x0 = k * sep + sep / 2;
      secciones.push(pts.map(([u, w]) => [x0 + u, -w]));
    }
  } else {
    nEl = Math.max(3, Math.min(7, Math.round(5.2 / bEl)));
    const r = plantaTablestaca(t0, nEl, orient);
    tipo = r.tipo;
    B = nEl * bEl;
    coronacion = r.pts;
    secciones = [engrosar(r.pts, Math.max((t0 && t0.e ? t0.e : 9) / 1000, 0.006))];
  }

  /* Con tirantes hace falta ver el trasdós: se profundiza el bloque de
     terreno hasta donde llega una buena parte del anclaje y se gira la
     cámara, porque de frente el tirante se escorza a nada. */
  const tirantes = (R.tirantes && R.tirantes.lista) || [];
  /* El bloque de terreno baja por debajo del extremo de los anclajes: antes
     se cortaba poco más allá de la punta de la pantalla y el bulbo, que es
     lo que agarra, se salía del terreno por abajo. */
  const fondoAnclajes = tirantes.reduce((m, t) =>
    Math.max(m, t.z + t.Ltot * Math.sin(t.beta * Math.PI / 180) + 0.8), 0);
  const Zvis = Math.max(Math.min(Ztot, H + Math.max(1.5, 0.6 * H)), fondoAnclajes);
  /* hasta dónde se dibuja el elemento: entero si cabe en el bloque */
  const Zel = Math.min(Ztot, Zvis);
  const recortado = Zel < Ztot - 0.05;
  const oblicua = tirantes.length > 0;
  const alcance = tirantes.reduce((t, x) =>
    Math.max(t, x.Ltot * Math.cos(x.beta * Math.PI / 180)), 0);
  /* Con tirantes el bloque tiene que llegar MÁS ALLÁ del bulbo: recortarlo
     antes dejaba fuera justo lo que hay que ver, que es dónde agarra. */
  const Yd = oblicua
    ? Math.max(2.4, alcance + 0.8)
    : Math.min(2.4, Math.max(1.3, 0.24 * Zvis));
  const Yex = 0.45 * Math.min(Yd, 2.4);
  const yT = hEl / 2, yI = -hEl / 2;

  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const az = num(cam.az, oblicua ? 0.95 : 0.60);
  const zoom = Math.min(Math.max(num(cam.zoom, 1), 0.3), 6);
  const px = num(cam.px, 0), py = num(cam.py, 0);   // desplazamiento, en unidades del dibujo
  /* el terreno que sube por detrás también tiene que entrar en el encuadre:
     la cámara se aleja y se eleva lo que asoma sobre la coronación */
  const hAsoma = alturaTerreno(inp.terreno, Yd);
  const C = crearCamara(B, Zvis + hAsoma, az, typeof cam.el === 'number' && isFinite(cam.el) ? Math.min(Math.max(cam.el, -1.30), 1.50) : null);
  /* la cámara recuerda desde dónde se ha dibujado: el giro sigue desde ahí */
  if (cam && typeof cam === 'object') { cam.azUsado = az; cam.elUsado = C.el; }
  const caras = [];
  const add = (pts, fill, orden, nor, op = 1, trazo = ARISTA) =>
    caras.push({ pts, fill, orden, nor, op, trazo });

  const TR = tramas(estratos);
  const relleno = i => 'url(#' + TR[Math.min(i, TR.length - 1)].id + ')';

  /* --- 1 · superficie del terreno retenido ---
     Tiene que llegar hasta el contorno real del elemento, no hasta una recta:
     si no, los valles del perfil y los vanos entre carriles quedan como
     huecos blancos. Con tablestaca se sigue la planta del perfil; con
     carriles, el terreno llega hasta la cara de excavación y cada carril
     tapa después su propia huella. */
  /* Con talud, berma o meseta el terreno sube detrás de la pantalla: la
     franja plana llega solo hasta la cara del trasdós y desde ahí la
     superficie sigue el perfil, en tiras paralelas al muro. */
  const Tt = inp.terreno || { forma: 'horizontal' };
  const conTalud = Tt.forma !== 'horizontal' && Tt.beta > 0;
  const hT = y => alturaTerreno(Tt, y - yT);
  const yPlano = conTalud ? yT + 0.002 : Yd;
  const borde = coronacion
    ? [...coronacion.map(([u, v]) => [u, v, 0]), [B, yPlano, 0], [0, yPlano, 0]]
    : [[0, yI, 0], [B, yI, 0], [B, yPlano, 0], [0, yPlano, 0]];
  add(borde, relleno(0), 0, [0, 0, 1], OPACO);
  if (conTalud) {
    const N = 40, ys = Array.from({ length: N + 1 }, (_, k) => yPlano + (Yd - yPlano) * k / N);
    /* puntos donde el perfil quiebra, para que las esquinas salgan vivas */
    const tb = Math.tan(Tt.beta * Math.PI / 180);
    const x0 = Tt.forma === 'berma-talud' ? Tt.b : 0;
    [x0, x0 + (Tt.ht || 0) / tb].forEach(d => { if (yT + d > yPlano && yT + d < Yd) ys.push(yT + d); });
    ys.sort((a, b) => a - b);
    for (let k = 0; k + 1 < ys.length; k++) {
      const ya = ys[k], yb = ys[k + 1], ha = hT(ya), hb = hT(yb);
      const nz = yb - ya, ny = -(hb - ha), nn = Math.hypot(ny, nz) || 1;
      /* sin arista entre tiras: solo se ve la superficie, y el perfil lo
         marcan los lados del bloque */
      add([[0, ya, ha], [B, ya, ha], [B, yb, hb], [0, yb, hb]], relleno(0), 0, [0, ny / nn, nz / nn], OPACO, 'none');
    }
    /* los lados y el fondo del terreno que asoma por encima de la coronación */
    const perfil = ys.map(y => [y, hT(y)]);
    add([[0, yPlano, 0], ...perfil.map(([y, h]) => [0, y, h]), [0, Yd, 0]], relleno(0), 1, [-1, 0, 0], OPACO);
    add([[B, yPlano, 0], ...perfil.map(([y, h]) => [B, y, h]), [B, Yd, 0]], relleno(0), 1, [1, 0, 0], OPACO);
    const hD = hT(Yd);
    if (hD > 0) add([[0, Yd, 0], [B, Yd, 0], [B, Yd, hD], [0, Yd, hD]], relleno(0), 1, [0, 1, 0], OPACO);
  }

  /* Borde cercano del bloque en el plano de corte. Tiene que coincidir con el
     de la superficie: si la cara de corte arrancaba más atrás, entre las dos
     quedaba una franja vacía que se veía como una banda blanca en el lateral. */
  const yCorte = coronacion ? coronacion[0][1] : yI;

  /* --- 2 · cara de corte en x = 0 --- */
  let ac = 0;
  estratos.forEach((L, i) => {
    const z1 = -ac, z2 = -Math.min(ac + L.e, Zvis); ac += L.e;
    if (-z1 >= Zvis) return;
    /* Las dos caras laterales y la del fondo del trasdós: el bloque tiene
       que estar cerrado por todos lados para que la vista pueda girar sin
       enseñar el interior hueco. El descarte de caras ocultas se encarga de
       que solo se pinte la que mira a la cámara. */
    add([[0, yCorte, z1], [0, Yd, z1], [0, Yd, z2], [0, yCorte, z2]],
        relleno(i), 1, [-1, 0, 0], OPACO);
    add([[B, yCorte, z1], [B, Yd, z1], [B, Yd, z2], [B, yCorte, z2]],
        relleno(i), 1, [1, 0, 0], OPACO);
    add([[0, Yd, z1], [B, Yd, z1], [B, Yd, z2], [0, Yd, z2]],
        relleno(i), 1, [0, 1, 0], OPACO);
    if (z2 < -H) {
      const za = Math.min(z1, -H);
      add([[0, yT, za], [0, -Yex, za], [0, -Yex, z2], [0, yT, z2]], relleno(i), 1, [-1, 0, 0], OPACO);
      add([[B, yT, za], [B, -Yex, za], [B, -Yex, z2], [B, yT, z2]], relleno(i), 1, [1, 0, 0], OPACO);
      /* frente de la caja bajo la excavación: es lo que la cierra y le da
         el aspecto de bloque de GEO5 en vez de una lámina suelta */
      add([[0, -Yex, za], [B, -Yex, za], [B, -Yex, z2], [0, -Yex, z2]],
          relleno(i), 1, [0, -1, 0], OPACO);
    }
  });

  /* --- 3 · fondo de la excavación --- */
  let acc = 0, Lf = estratos[0], j = 0;
  estratos.forEach((L, i) => { if (H >= acc && H < acc + L.e) { Lf = L; j = i; } acc += L.e; });
  add([[0, yT, -H], [B, yT, -H], [B, -Yex, -H], [0, -Yex, -H]], relleno(j), 2, [0, 0, 1], 0.82);

  /* --- 4 · entre carriles no se entiba: queda el terreno arqueando ---
     Una sola banda por estrato a lo largo de todo el muro, y los carriles
     se pintan encima tapando su huella. Dibujarla tramo a tramo dejaba una
     costura en cada vano y un borde dentado en el fondo de excavación. */
  if (esCarril) {
    let za = 0;
    estratos.forEach((L, i) => {
      const z1 = -za, z2 = -Math.min(za + L.e, H); za += L.e;
      if (-z1 >= H) return;
      add([[0, yI, z1], [B, yI, z1], [B, yI, z2], [0, yI, z2]],
          relleno(i), 3, [0, -1, 0], OPACO);
    });
  }

  /* --- 5 · el elemento hincado --- */
  secciones.forEach(pol => {
    prisma(pol, 0, -H, ACERO, 6, 1, 'rgba(0,0,0,.34)').forEach(c => caras.push(c));
    /* parte enterrada: se ve a través del terreno, con su contorno marcado */
    prisma(pol, -H, -Zel, ACERO, 10, 0.42, 'rgba(40,56,70,.55)').forEach(c => caras.push(c));
  });

  /* La parte enterrada se ve a través del terreno (bloque 5). Aquí había
     además una banda maciza de acero en el plano de corte, de cuando esa
     transparencia no existía: tapaba el terreno con color de perfil y, con
     carriles, era directamente falsa, porque en ese plano no hay ninguno. */

  /* ---------- caras ocultas ---------- */
  /* Las caras que miran hacia el otro lado se descartan SIEMPRE, también en
     lo translúcido: si no, las de detrás se pintan bajo las de delante y dos
     capas al 42 % acaban casi opacas, que es la franja oscura del pie. */
  const visible = c => {
    let gx = 0, gy = 0, gz = 0;
    c.pts.forEach(p => { gx += p[0]; gy += p[1]; gz += p[2]; });
    const n = c.pts.length;
    return c.nor[0] * (C.o.x - gx / n) + c.nor[1] * (C.o.y - gy / n)
         + c.nor[2] * (C.o.z - gz / n) > 0;
  };
  const pintables = caras.filter(visible);
  if (!pintables.length) return svgVacio('No hay nada que representar.');

  /* ---------- encuadre ---------- */
  const W = 900, mgIzq = 138, mgDer = 92, mgSup = 40, mgInf = 42;
  const todos = [];
  pintables.forEach(c => c.pts.forEach(p => todos.push(proyectar(C, p))));
  /* La sobrecarga se dibuja por encima del terreno, así que entra en el
     encuadre: así le queda sitio sin tener que moverla de su posición. */
  const Q_ALTO = 0.95, Q_Y = Yd * 0.70, Q_N = 7;
  if (inp.q > 0) {
    for (let k = 0; k < Q_N; k++) {
      todos.push(proyectar(C, [(k + 0.5) * B / Q_N, Q_Y, hT(Q_Y) + Q_ALTO]));
    }
  }
  const xs = todos.map(p => p[0]), ys = todos.map(p => p[1]);
  const x0 = Math.min(...xs), x1m = Math.max(...xs);
  const y0 = Math.min(...ys), y1m = Math.max(...ys);
  const HS = Math.round(Math.max(440, Math.min(690,
    (W - mgIzq - mgDer) * (y1m - y0) / Math.max(x1m - x0, 1e-6) + mgSup + mgInf)));
  const es = zoom * Math.min((W - mgIzq - mgDer) / Math.max(x1m - x0, 1e-6),
                             (HS - mgSup - mgInf) / Math.max(y1m - y0, 1e-6));
  /* centrado en el hueco útil, para que el zoom crezca desde el medio */
  const dx0 = (mgIzq + W - mgDer) / 2 - (x0 + x1m) / 2 * es + px;
  const dy0 = HS / 2 - (y0 + y1m) / 2 * es + py;
  const pr = p => {
    const q = proyectar(C, p);
    return [dx0 + q[0] * es, dy0 + q[1] * es];
  };
  const poly = pts => pts.map(p => pr(p).map(v => v.toFixed(1)).join(',')).join(' ');
  const dist = c => {
    let d = 0;
    c.pts.forEach(p => {
      d += Math.hypot(p[0] - C.o.x, p[1] - C.o.y, p[2] - C.o.z);
    });
    return d / c.pts.length;
  };

  let s = `<svg viewBox="0 0 ${W} ${HS}" preserveAspectRatio="xMidYMid meet" role="img"`
        + ` aria-label="Perspectiva cónica del elemento hincado y del terreno">`;
  s += '<defs>' + TR.map(t => t.def).join('') + '</defs>';
  s += `<rect x="0" y="0" width="${W}" height="${HS}" fill="#ffffff"/>`;

  /* pintor: por grupos, y dentro de cada grupo de lo lejano a lo cercano */
  pintables.map(c => ({ c, d: dist(c) }))
           .sort((a, b) => a.c.orden - b.c.orden || b.d - a.d)
           .forEach(({ c }) => {
             s += `<polygon points="${poly(c.pts)}" fill="${c.fill}" fill-opacity="${c.op}"`
                + ` stroke="${c.trazo}" stroke-width="0.55" stroke-linejoin="round"/>`;
           });

  /* --- coronación de la tablestaca --- */
  if (coronacion) {
    const linea = coronacion.map(([u, v]) => pr([u, v, 0]).map(q => q.toFixed(1)).join(',')).join(' ');
    s += `<polyline points="${linea}" fill="none" stroke="#CBD8E0" stroke-width="1.5"`
       + ` stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>`;
  }

  /* --- nivel freático --- */
  if (inp.nfT < Ztot) {
    const a = pr([0, yT, -inp.nfT]), c = pr([0, Yd, -inp.nfT]);
    s += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${c[0].toFixed(1)}"`
       + ` y2="${c[1].toFixed(1)}" stroke="#1F7A8C" stroke-width="1.6" stroke-dasharray="6 3"/>`;
    const mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2;
    s += `<polygon points="${(mx - 6).toFixed(1)},${(my - 8).toFixed(1)} `
       + `${(mx + 6).toFixed(1)},${(my - 8).toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)}" fill="#1F7A8C"/>`;
  }

  /* --- sobrecarga sobre el trasdós --- */
  if (inp.q > 0) {
    /* Cada flecha en su sitio y con su largo: el encuadre ya ha reservado el
       hueco, así que no hace falta recortarlas ni moverlas. */
    const haz = [];
    for (let k = 0; k < Q_N; k++) {
      const x = (k + 0.5) * B / Q_N;
      haz.push({ a: pr([x, Q_Y, hT(Q_Y) + Q_ALTO]), b: pr([x, Q_Y, hT(Q_Y) + 0.02]) });
    }
    haz.forEach(({ a, b }) => {
      s += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}"`
         + ` y2="${b[1].toFixed(1)}" stroke="#4a5c70" stroke-width="1.2"/>`;
      s += `<polygon points="${(b[0] - 3.4).toFixed(1)},${(b[1] - 7).toFixed(1)} `
         + `${(b[0] + 3.4).toFixed(1)},${(b[1] - 7).toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}"`
         + ` fill="#4a5c70"/>`;
    });
    /* línea de reparto: es lo que la lee como carga uniforme */
    const p0 = haz[0], pN = haz[haz.length - 1];
    s += `<line x1="${p0.a[0].toFixed(1)}" y1="${p0.a[1].toFixed(1)}"`
       + ` x2="${pN.a[0].toFixed(1)}" y2="${pN.a[1].toFixed(1)}"`
       + ` stroke="#4a5c70" stroke-width="1.2"/>`;
    s += `<text x="${(p0.a[0] - 9).toFixed(1)}" y="${(p0.a[1] + 3).toFixed(1)}"`
       + ` text-anchor="end" font-size="10" font-weight="600" fill="#3b4a5c">`
       + `q = ${f1(inp.q)} kPa</text>`;
  }

  /* --- viga de atado: corre a lo largo del muro por la cara de excavación,
         y es contra ella contra la que topan codales y tirantes --- */
  const VIGA_AT = '#9c3d2e';
  /* Las caras se pintan de lejos a cerca, como el resto, pero sueltas: van
     por delante del terreno porque la viga está en la excavación. */
  const pintar = (caras2, op) => {
    caras2.filter(visible)
      .map(c => ({ c, d: c.pts.reduce((t, q) =>
        t + Math.hypot(q[0] - C.o.x, q[1] - C.o.y, q[2] - C.o.z), 0) / c.pts.length }))
      .sort((a2, b2) => b2.d - a2.d)
      .forEach(({ c }) => {
        s += `<polygon points="${c.pts.map(q => pr(q).map(v => v.toFixed(1)).join(',')).join(' ')}"`
           + ` fill="${c.fill}" fill-opacity="${op === undefined ? c.op : op}"`
           + ` stroke="${c.trazo}" stroke-width="0.5" stroke-linejoin="round"/>`;
      });
  };

  (R.atado && R.atado.usar ? R.atado.niveles : []).forEach(x => {
    if (x.nula) return;
    const hv = x.viga.h / 1000;
    if (x.pareja) {
      /* 3.16 · con tirantes, la pareja: dos perfiles con el hueco del tendón entre ellos, y en
         cada tirante la chapa de anclaje sobre sus alas exteriores */
      const u = x.viga.unidad, g2 = x.hueco / 2000, bu = u.b / 1000, tf = (u.tf || 0.08 * u.h) / 1000, tw = (u.tw || 0.05 * u.h) / 1000;
      [1, -1].forEach(sg => {
        let pts;
        if (u.forma === 'U') {
          /* UPN tumbada, con la espalda hacia el hueco */
          pts = [[0, 0], [hv, 0], [hv, bu], [hv - tf, bu], [hv - tf, tw], [tf, tw], [tf, bu], [0, bu]].map(([v, w]) => [v, sg * (g2 + w)]);
        } else {
          pts = seccionDobleTe(u).pts.map(([v, w]) => [v, sg * (g2 + bu / 2) + w]);
        }
        pintar(barra(pts, [0, yI], [B, yI], [0, -1], -x.z, 0, VIGA_AT, 7, 1, 'rgba(70,24,16,.5)'));
      });
      if (x.chapa) {
        const ac = x.chapa.a / 1000, tc = x.chapa.t / 1000;
        const rect = [[hv, -ac / 2], [hv + tc, -ac / 2], [hv + tc, ac / 2], [hv, ac / 2]];
        [0.3, 0.7].forEach(fx => pintar(barra(rect, [B * fx - ac / 2, yI], [B * fx + ac / 2, yI], [0, -1], -x.z, 0,
          '#5e1d12', 8, 1, 'rgba(40,12,8,.6)')));
      }
    } else {
    /* Con su sección: alma horizontal, que es como trabaja. */
    const sec = seccionDobleTe(x.viga);
    pintar(barra(sec.pts, [0, yI], [B, yI], [0, -1], -x.z, 0,
                 VIGA_AT, 7, 1, 'rgba(70,24,16,.5)'));
    }
    /* el rótulo, por el extremo libre del muro: encima de la viga se perdía */
    const et = pr([B + 0.15, yI - hv, -x.z]);
    s += `<text x="${(et[0] + 6).toFixed(1)}" y="${(et[1] - 3).toFixed(1)}" font-size="9.5"`
       + ` fill="${VIGA_AT}">atado ${esc(x.viga.nom)}${x.pareja ? ' · hueco ' + x.hueco + ' mm' : ''}</text>`;
  });

  /* --- codales y tirantes ---
     El tirante va por DETRÁS del paramento, metido en el terreno retenido.
     Pintado opaco encima de todo parecía estar delante, así que se dibuja
     con la convención de delineación para lo que queda oculto: la longitud
     libre a trazos y el bulbo como un trazo grueso y suave. Lo que de
     verdad lo arregla, de todos modos, es la cámara: de frente al muro el
     tirante se escorza a nada, y por eso la vista gira al trasdós. */
  (R.apoyosProyecto || []).forEach(ap => {
    const col = ap.tipo === 'anclaje' ? '#9c3d2e' : '#B23A1E';
    const tir = ap.tipo === 'anclaje' && R.tirantes
      ? R.tirantes.lista.find(t => Math.abs(t.z - ap.z) < 0.02) : null;

    [0.3, 0.7].forEach(fx => {
      if (tir) {
        const rb = tir.beta * Math.PI / 180;
        const cb = Math.cos(rb), sb = Math.sin(rb);
        const en = Lt => [B * fx, yI + Lt * cb, -ap.z - Lt * sb];
        /* se recorta en el borde del bloque dibujado */
        const Lmax = Math.max((Yd - yI) / Math.max(cb, 1e-6), 0.4);
        const Lw = Math.min(tir.Lw, Lmax), Lt = Math.min(tir.Ltot, Lmax);
        {
          const a2 = pr(en(0)), b2 = pr(en(Lw)), c2 = pr(en(Lt));
          s += `<line x1="${a2[0].toFixed(1)}" y1="${a2[1].toFixed(1)}"`
             + ` x2="${b2[0].toFixed(1)}" y2="${b2[1].toFixed(1)}" stroke="${col}"`
             + ` stroke-width="2.2" stroke-dasharray="7 5" opacity=".75"/>`;
          if (Lt > Lw) {
            /* el bulbo: la lechada en grueso y suave, con el tendón marcado
               dentro para que se distinga de una mancha */
            s += `<line x1="${b2[0].toFixed(1)}" y1="${b2[1].toFixed(1)}"`
               + ` x2="${c2[0].toFixed(1)}" y2="${c2[1].toFixed(1)}" stroke="${col}"`
               + ` stroke-width="9" stroke-linecap="round" opacity=".45"/>`;
            s += `<line x1="${b2[0].toFixed(1)}" y1="${b2[1].toFixed(1)}"`
               + ` x2="${c2[0].toFixed(1)}" y2="${c2[1].toFixed(1)}" stroke="${col}"`
               + ` stroke-width="1.6" opacity=".85"/>`;
          }
        }
        const a3 = pr(en(0));
        s += `<circle cx="${a3[0].toFixed(1)}" cy="${a3[1].toFixed(1)}" r="3.4" fill="${col}"/>`;
      } else {
        const a = pr([B * fx, yI, -ap.z]);
        const c = pr([B * fx, -Yex * 0.85, -ap.z]);
        s += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${c[0].toFixed(1)}"`
           + ` y2="${c[1].toFixed(1)}" stroke="${col}" stroke-width="4.5" stroke-linecap="round"/>`;
        s += `<circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="3" fill="${col}"/>`;
      }
    });
    const et = pr([B + 0.15, yI, -ap.z]);
    s += `<text x="${(et[0] + 6).toFixed(1)}" y="${(et[1] + 11).toFixed(1)}" font-size="9.5"`
       + ` fill="${col}">${f1(ap.R)} kN/m${tir ? ' · ' + f1(tir.Ltot) + ' m' : ''}</text>`;
  });

  /* --- rótulos de estrato, al margen --- */
  ac = 0;
  estratos.forEach((L, iL) => {
    const z1 = -ac, z2 = -Math.min(ac + L.e, Zvis); ac += L.e;
    if (-z1 >= Zvis) return;
    const p = pr([0, Yd, (z1 + z2) / 2]);
    s += `<line x1="10" y1="${p[1].toFixed(1)}" x2="${p[0].toFixed(1)}" y2="${p[1].toFixed(1)}"`
       + ` stroke="#9aa39b" stroke-width=".7" stroke-dasharray="3 2"/>`;
    s += `<rect x="${(p[0] - 3).toFixed(1)}" y="${(p[1] - 3).toFixed(1)}" width="6" height="6"`
       + ` fill="${TR[Math.min(iL, TR.length - 1)].col}" stroke="${ARISTA}" stroke-width=".6"/>`;
    s += `<text x="10" y="${(p[1] - 2).toFixed(1)}" font-size="10" fill="#3F3A2B">${esc(L.n)}</text>`;
    s += `<text x="10" y="${(p[1] + 9).toFixed(1)}" font-size="8.5" fill="#66716B">`
       + (iL === estratos.length - 1 ? `desde ${f1(-z1)} m · ` : `${f1(-z1)}–${f1(-z2)} m · `)
       + `${L.dr === 'coh' ? 'cu = ' + Math.round(L.cu) + ' kPa' : 'φ′ = ' + L.phi.toFixed(0) + '°'}`
       + `</text>`;
  });

  /* --- cotas H y D --- */
  const cot = (za, zb, txt, col) => {
    const a = pr([B, yI, za]), c = pr([B, yI, zb]);
    const x = Math.max(a[0], c[0]) + 18;
    return `<line x1="${x.toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${x.toFixed(1)}"`
         + ` y2="${c[1].toFixed(1)}" stroke="${col}" stroke-width="1"/>`
         + `<line x1="${(x - 5).toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${(x + 5).toFixed(1)}"`
         + ` y2="${a[1].toFixed(1)}" stroke="${col}"/>`
         + `<line x1="${(x - 5).toFixed(1)}" y1="${c[1].toFixed(1)}" x2="${(x + 5).toFixed(1)}"`
         + ` y2="${c[1].toFixed(1)}" stroke="${col}"/>`
         + `<text x="${(x + 8).toFixed(1)}" y="${((a[1] + c[1]) / 2 + 3).toFixed(1)}" font-size="10"`
         + ` fill="${col}">${txt}</text>`;
  };
  s += cot(0, -H, 'H = ' + f2(H) + ' m', '#16211E');
  s += cot(-H, -Zel, 'D = ' + f2(D) + ' m' + (recortado ? ' (recortada)' : ''), '#B23A1E');

  if (recortado) {
    const a = pr([0, -Yex, -Zvis]), c = pr([0, Yd, -Zvis]);
    let zz = '';
    for (let k = 0; k <= 14; k++) {
      const t = k / 14;
      zz += `${(a[0] + (c[0] - a[0]) * t).toFixed(1)},`
          + `${(a[1] + (c[1] - a[1]) * t + (k % 2 ? 6 : -2)).toFixed(1)} `;
    }
    s += `<polyline points="${zz}" fill="none" stroke="#8A7B5C" stroke-width="1.5"`
       + ` stroke-linejoin="round"/>`;
  }

  /* --- rótulos generales --- */
  const nombre = esCarril ? car.nom : (t0 ? t0.nom : 'PANTALLA');
  s += `<text x="12" y="18" font-size="14" letter-spacing="1" font-weight="600" fill="#1E3A32">`
     + `${esc(nombre.toUpperCase())} · ${esc(tipo.toUpperCase())}</text>`;
  s += `<text x="${W - 12}" y="18" text-anchor="end" font-size="9.5" fill="#66716B">`
     + (esCarril
        ? `canto ${car.h} mm · ${nomEl === 'perfil' ? 'ala' : 'patín'} ${car.b} mm · cada ${f2(sep)} m · ${nEl} ${nomEl}es`
        : `ancho ${t0 ? t0.b : '—'} mm · canto ${t0 ? t0.h : '—'} mm · ${nEl} tablestacas`
          + (tipo.startsWith('Sombrero')
             ? ` · cara ancha hacia ${orient === 'trasdos' ? 'el terreno' : 'la excavación'}` : ''))
     + `</text>`;
  /* en la nota de cálculo (cam.informe) no van las instrucciones de manejo ni el ángulo */
  const pieArqueo = esCarril ? 'Entre ' + nomEl + 'es no se entiba: el terreno salva el vano por arqueo.' : '';
  if (!cam.informe || pieArqueo) s += `<text x="12" y="${HS - 8}" font-size="9" fill="#66716B">`
     + (cam.informe ? '' : `Arrastra para girar · botón derecho o Mayús para desplazar · rueda para acercar · `
     + `doble clic para la vista inicial. `)
     + pieArqueo
     + `</text>`;
  if (!cam.informe) s += `<text x="${W - 12}" y="${HS - 8}" font-size="9" fill="#9aa6b4" text-anchor="end">`
     + `giro ${Math.round(az * 180 / Math.PI)}° · picado ${Math.round(C.el * 180 / Math.PI)}°`
     + (Math.abs(zoom - 1) > 0.02 ? ' · ×' + zoom.toFixed(2).replace('.', ',') : '')
     + `</text>`;

  return s + '</svg>';
}

function svgVacio(texto) {
  return `<svg viewBox="0 0 900 430" preserveAspectRatio="xMidYMid meet">`
       + `<text x="450" y="215" text-anchor="middle" font-size="13" fill="#8c98a6">`
       + `${esc(texto)}</text></svg>`;
}
