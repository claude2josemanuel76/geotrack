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
import { plantaTablestaca, seccionElemento, engrosar, seccionDobleTe, seccionesPerfil, tono,
         CAPAS, ARISTA, tramaSuelo } from './formas.js';
import { prepararEscena, pintarEscena, tapado, colocarRotulos, cota3D, flecha, brujula } from './pintor3d.js';

const f1 = x => x.toFixed(1).replace('.', ',');
const f2 = x => x.toFixed(2).replace('.', ',');
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const ACERO = '#53687A';
const OPACO = 0.9;
/* 3.20.0: el terreno transparente, igual que en muros, zapatas y losas (escena3d.OP_TERRENO) */
const OP_TERRENO = 0.62;   // 3.20.3: menos transparente (0,34 en 3.20.0; 0,48 en 3.20.1)

/**
 * Barra de sección circular (ocho caras) de a a b: el tendón y el bulbo de los tirantes.
 * Cerrada, con sus tapas, para que el pintor común la ordene con todo lo demás.
 */
export function cilindro(a, b, r, color, trazo = 'rgba(60,20,12,.35)', nLados = 8, r2 = r) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
  if (!(L > 1e-9) || !(r > 0)) return [];
  const u = norma(d), t0 = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const e1 = norma(cruz(u, t0)), e2 = cruz(u, e1);
  const anillo = (c, rr = r) => Array.from({ length: nLados }, (_, k) => {
    const g = 2 * Math.PI * k / nLados, cs = Math.cos(g) * rr, sn = Math.sin(g) * rr;
    return [c[0] + e1[0] * cs + e2[0] * sn, c[1] + e1[1] * cs + e2[1] * sn, c[2] + e1[2] * cs + e2[2] * sn];
  });
  const A = anillo(a), Bq = anillo(b, r2), out = [];
  for (let k = 0; k < nLados; k++) {
    const j = (k + 1) % nLados, g = 2 * Math.PI * (k + 0.5) / nLados;
    const nor = norma([e1[0] * Math.cos(g) + e2[0] * Math.sin(g), e1[1] * Math.cos(g) + e2[1] * Math.sin(g), e1[2] * Math.cos(g) + e2[2] * Math.sin(g)]);
    const luz = 0.78 + 0.22 * Math.max(nor[2], 0) + 0.12 * Math.abs(nor[1]);
    /* sin aristas a lo largo: se lee como una barra redonda, no como un prisma */
    out.push({ pts: [A[k], A[j], Bq[j], Bq[k]], nor, fill: tono(color, luz), op: 1, trazo, aristas: [true, false, true, false] });
  }
  out.push({ pts: Bq.slice(), nor: u, fill: tono(color, 1.05), op: 1, trazo });
  out.push({ pts: A.slice().reverse(), nor: [-u[0], -u[1], -u[2]], fill: tono(color, 1.05), op: 1, trazo });
  return out;
}

/** Posiciones a lo largo del tramo dibujado (B) de piezas cada «sep»: las de verdad, no dos fijas. */
export function posicionesEn(B, sep) {
  if (!(sep > 0) || sep >= B * 0.95) return [B / 2];
  const n = Math.max(1, Math.floor(B / sep + 1e-6)), x0 = (B - (n - 1) * sep) / 2;
  return Array.from({ length: n }, (_, k) => x0 + k * sep);
}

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
  /* 3.20.1: la normal de cada cara sale del sentido de giro de la sección, no de «alejarse
     del centro de la pieza». Con una doble te, las caras interiores de las alas miran hacia
     el alma (hacia el centro): se daban la vuelta, se descartaban y el ala de abajo de un
     codal se veía solo como dos rayas. */
  const cA = [0, 0, 0], cB = [0, 0, 0];
  A.forEach(q => { cA[0] += q[0] / n; cA[1] += q[1] / n; cA[2] += q[2] / n; });
  B.forEach(q => { cB[0] += q[0] / n; cB[1] += q[1] / n; cB[2] += q[2] / n; });
  const e = norma([cB[0] - cA[0], cB[1] - cA[1], cB[2] - cA[2]]);
  /* normal de Newell de la sección A, en el sentido de su giro */
  const nw = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const p = A[i], q = A[(i + 1) % n];
    nw[0] += (p[1] - q[1]) * (p[2] + q[2]); nw[1] += (p[2] - q[2]) * (p[0] + q[0]); nw[2] += (p[0] - q[0]) * (p[1] + q[1]);
  }
  if (Math.hypot(...nw) < 1e-15) return caras;
  const nW = norma(nw);
  const mete = (pts, nr) => {
    const u = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]];
    const v = [pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]];
    if (Math.hypot(...cruz(u, v)) < 1e-12) return;
    const luz = 0.74 + 0.26 * Math.abs(nr[1]) + 0.24 * Math.max(0, nr[2]);
    caras.push({ pts, nor: nr, fill: tono(color, luz), orden, op, trazo });
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const d = [A[j][0] - A[i][0], A[j][1] - A[i][1], A[j][2] - A[i][2]];
    if (Math.hypot(...d) < 1e-12) continue;
    /* con giro antihorario respecto de nW, el lado de fuera queda a la derecha (d × nW); la
       normal es la de la propia cara, con ese sentido */
    const fuera = cruz(d, nW), g = [B[i][0] - A[i][0], B[i][1] - A[i][1], B[i][2] - A[i][2]];
    let nc = cruz(d, g);
    if (Math.hypot(...nc) < 1e-12) continue;
    nc = norma(nc);
    if (esc3(nc, fuera) < 0) nc = [-nc[0], -nc[1], -nc[2]];
    mete([A[i], A[j], B[j], B[i]], nc);
  }
  mete(A.slice().reverse(), [-e[0], -e[1], -e[2]]);
  mete(B.slice(), e);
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
  /* 3.20.0: el tramo dibujado da para dos apoyos a su separación de cálculo (tirantes o
     codales), con media separación a cada lado: así se ve la separación que se ha puesto */
  const sepApoyos = Math.max(0, ...((R.tirantes && R.tirantes.lista) || []).map(t => +t.sh || 0),
    ...((R.codales && R.codales.niveles) || []).filter(n => !n.nula).map(n => +n.sep || 0));
  const anchoTramo = Math.max(5.2, Math.min(2 * sepApoyos, 14));
  if (esCarril) {
    nEl = Math.max(3, Math.min(30, Math.round(anchoTramo / Math.max(sep, 0.25))));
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
    nEl = Math.max(3, Math.min(20, anchoTramo > 5.2 ? Math.ceil(anchoTramo / bEl - 1e-9) : Math.round(5.2 / bEl)));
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
  const C = crearCamara(B, Zvis + hAsoma, az, typeof cam.el === 'number' && isFinite(cam.el) ? Math.min(Math.max(cam.el, -0.26), 1.50) : null);
  /* la cámara recuerda desde dónde se ha dibujado: el giro sigue desde ahí */
  if (cam && typeof cam === 'object') { cam.azUsado = az; cam.elUsado = C.el; }
  const caras = [];
  /* 3.20.0: el terreno, opaco, transparente u oculto, como en las demás perspectivas */
  const modo = cam.terreno === 'opaco' || cam.terreno === 'oculto' ? cam.terreno : 'transparente';
  const OPS = modo === 'opaco' ? 1 : OP_TERRENO;
  const add = (pts, fill, orden, nor, op = 1, trazo = ARISTA) => {
    if (op === OPACO || op === 0.82) {           // es terreno
      if (modo === 'oculto') return;
      op = OPS;
      if (trazo === ARISTA) trazo = modo === 'opaco' ? ARISTA : 'rgba(90,102,114,.32)';
    }
    caras.push({ pts, fill, orden, nor, op, trazo });
  };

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
    : [[0, yT, 0], [B, yT, 0], [B, yPlano, 0], [0, yPlano, 0]];   // 3.20.3: desde el patín, detrás del carril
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
  const yCorte = coronacion ? coronacion[0][1] : yT;   // 3.20.3: con carriles, detrás de ellos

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
      /* 3.20.3: la cara del terreno, en el plano de los patines, por detrás de los carriles;
         antes iba en la cara de excavación y los carriles quedaban metidos en el terreno */
      add([[0, yT, z1], [B, yT, z1], [B, yT, z2], [0, yT, z2]],
          relleno(i), 3, [0, -1, 0], OPACO);
    });
  }

  /* --- 5 · el elemento hincado --- */
  /* 3.20.0: el acero, opaco entero. La parte hincada se ve a través del terreno transparente;
     antes era ella la translúcida (al 42 %) y parecía de cristal. Una sola pieza de la
     coronación a la punta: la junta en el fondo de excavación no es una arista del perfil. */
  secciones.forEach(pol => {
    prisma(pol, 0, -Zel, ACERO, 6, 1, 'rgba(0,0,0,.34)').forEach(c => caras.push(c));
  });

  /* La parte enterrada se ve a través del terreno (bloque 5). Aquí había
     además una banda maciza de acero en el plano de corte, de cuando esa
     transparencia no existía: tapaba el terreno con color de perfil y, con
     carriles, era directamente falsa, porque en ese plano no hay ninguno. */

  /* --- viga de atado, codales y tirantes: sólidos, en el mismo orden que todo lo demás ---
     Antes se pintaban sueltos y por encima: los tirantes, que van por detrás del paramento,
     salían por delante de la pantalla. */
  const VIGA_AT = '#9c3d2e', TENDON = '#7a2e22', LECHADA = '#c9a395', CODAL_C = '#2f6b4f';
  const lineas = [], rotulosNiv = [], sepsCota = [], tirCota = [];
  const atados = (R.atado && R.atado.usar ? R.atado.niveles : []).filter(x => !x.nula);
  const cuelga = new Map();                        // rótulo de cada nivel (atado + apoyo)
  atados.forEach(x => {
    const hv = x.viga.h / 1000;
    if (x.pareja) {
      /* 3.16 · con tirantes, la pareja: dos perfiles con el hueco del tendón entre ellos, y en
         cada tirante la chapa de anclaje sobre sus alas exteriores */
      const u = x.viga.unidad, g2 = x.hueco / 2000, bu = u.b / 1000, tf = (u.tf || 0.08 * u.h) / 1000, tw = (u.tw || 0.05 * u.h) / 1000;
      [1, -1].forEach(sg => {
        let pts;
        if (u.forma === 'U') {
          pts = [[0, 0], [hv, 0], [hv, bu], [hv - tf, bu], [hv - tf, tw], [tf, tw], [tf, bu], [0, bu]].map(([v, w]) => [v, sg * (g2 + w)]);
        } else {
          pts = seccionDobleTe(u).pts.map(([v, w]) => [v, sg * (g2 + bu / 2) + w]);
        }
        barra(pts, [0, yI], [B, yI], [0, -1], -x.z, 0, VIGA_AT, 7, 1, 'rgba(70,24,16,.55)').forEach(c => caras.push(c));
      });
    } else {
      /* con su sección: alma horizontal, que es como trabaja */
      seccionesPerfil(x.viga).piezas.forEach(pz => barra(pz, [0, yI], [B, yI], [0, -1], -x.z, 0, VIGA_AT, 7, 1, 'rgba(70,24,16,.55)').forEach(c => caras.push(c)));
    }
    cuelga.set(Math.round(x.z * 100), { x, hv });
  });

  (R.apoyosProyecto || []).forEach(ap => {
    const tir = ap.tipo === 'anclaje' && R.tirantes ? R.tirantes.lista.find(t => Math.abs(t.z - ap.z) < 0.02) : null;
    const at = cuelga.get(Math.round(ap.z * 100));
    const hv = at ? at.hv : 0;
    if (tir) {
      const rb = tir.beta * Math.PI / 180, cb = Math.cos(rb), sb = Math.sin(rb);
      const Lmax = Math.max((Yd - yI) / Math.max(cb, 1e-6) - 0.05, 0.4);
      const Lw = Math.min(tir.Lw, Lmax), Lt = Math.min(tir.Ltot, Lmax);
      /* 3.20.0 · el tirante a escala: el haz de cordones de 0,6" (Ø 15,2 mm), en la longitud
         libre dentro de su vaina; el bulbo con el diámetro de perforación del cálculo, de
         lechada (gris de cemento, no del color del terreno), con sus extremos en transición. */
      const nC = Math.max(1, +tir.nCord || 1);
      const rHaz = 0.0152 * Math.sqrt(nC) * 0.62, rT = Math.max(rHaz + 0.008, 0.022);
      const rB = Math.max((+tir.dp || 150) / 2000, rT + 0.02);
      const VAINA = '#3f4852', LECH = '#b3ada0', CABEZA = '#2d3238';
      const xs0 = posicionesEn(B, +tir.sh || 0);
      if (xs0.length > 1) sepsCota.push({ a: xs0[0], b: xs0[1], z: -ap.z, y: yI - hv - 0.03, t: 'sh = ' + f2(+tir.sh) + ' m', color: '#9c3d2e' });
      xs0.forEach(x0 => {
        const en = L => [x0, yI + L * cb, -ap.z - L * sb];
        /* la longitud libre, enfundada, desde la cara de la chapa hasta el bulbo */
        const cab = [x0, yI - hv - 0.03, -ap.z];
        cilindro(cab, en(Lw), rT, VAINA, 'rgba(20,24,28,.35)', 10).forEach(c => caras.push(c));
        if (Lt > Lw) {
          const tr = Math.min(0.3, (Lt - Lw) / 4);
          cilindro(en(Lw), en(Lw + tr), rT, LECH, 'rgba(80,74,64,.45)', 12, rB).forEach(c => caras.push(c));
          cilindro(en(Lw + tr), en(Lt - tr), rB, LECH, 'rgba(80,74,64,.45)', 12).forEach(c => caras.push(c));
          cilindro(en(Lt - tr), en(Lt), rB, LECH, 'rgba(80,74,64,.45)', 12, rT * 0.8).forEach(c => caras.push(c));
        }
        /* la cabeza de anclaje (bloque de cuñas) en el eje del tendón, y la cola de cordones */
        const fuera = L => [x0, cab[1] - L * cb, cab[2] + L * sb];
        cilindro(cab, fuera(0.07), Math.max(0.055, rT * 2.2), CABEZA, 'rgba(0,0,0,.45)', 10).forEach(c => caras.push(c));
        cilindro(fuera(0.07), fuera(0.2), rHaz, '#8d949b', 'rgba(0,0,0,.35)', 8).forEach(c => caras.push(c));
        if (x0 === xs0[0]) tirCota.push({ cab, en, Lw, Lt, sb, cb, recorte: tir.Ltot > Lmax + 1e-6, tir });
        /* cabeza: la chapa de anclaje apoyada en las alas de fuera de la viga. Con dos perfiles
           abarca los dos, por encima y por debajo del hueco por el que pasa el tendón; sin viga,
           una placa de reparto contra la pantalla. Encima, la tuerca. */
        const tp = 0.03, yp = yI - hv;
        const x = at && at.x, u = x && x.viga && x.viga.unidad;
        const semiZ = x && x.pareja ? x.hueco / 2000 + (u.b || 100) / 1000 + 0.03
          : x ? (x.viga.b || 150) / 2000 + 0.03 : 0.10;
        const semiX = Math.max(0.12, semiZ * 0.75);
        caras.push(...prismaY([x0 - semiX, x0 + semiX], [yp - tp, yp], [-ap.z - semiZ, -ap.z + semiZ], '#5e1d12'));
      });
    } else {
      /* codal: con su perfil, de la viga hacia la excavación, cortado donde acaba el bloque */
      const nivel = R.codales && (R.codales.niveles || []).find(n => Math.abs(n.z - ap.z) < 0.02 && !n.nula);
      const perfil = nivel && nivel.perfil;
      /* hasta el borde del dibujo por el lado de la excavación, con la testa de corte */
      const yA = yI - hv, yB = -Yex - 0.02;
      const xs1 = posicionesEn(B, nivel ? +nivel.sep : 0);
      if (xs1.length > 1) sepsCota.push({ a: xs1[0], b: xs1[1], z: -ap.z, y: -Yex, t: 's = ' + f2(+nivel.sep) + ' m', color: '#2f6b4f' });
      xs1.forEach(x0 => {
        if (perfil && perfil.h) {
          /* 3.20.2: las 2 UPN, como dos U espalda con espalda */
          const sec = seccionesPerfil(perfil);
          sec.piezas.forEach(pz => barra(pz.map(([v, w]) => [w, v - sec.h / 2]), [x0, yA - 0.02], [x0, yB], [1, 0], -ap.z, 0,
            CODAL_C, 7, 1, 'rgba(10,50,32,.5)').forEach(c => caras.push(c)));
          /* chapa de testa contra la viga */
          const cb2 = sec.b / 2 + 0.03, ch2 = sec.h / 2 + 0.03;
          caras.push(...prismaY([x0 - cb2, x0 + cb2], [yA - 0.02, yA], [-ap.z - ch2, -ap.z + ch2], '#244f3a'));
        } else {
          caras.push(...prismaY([x0 - 0.1, x0 + 0.1], [yB, yA], [-ap.z - 0.1, -ap.z + 0.1], CODAL_C));
        }
      });
    }
    rotulosNiv.push({ ap, tir, at });
  });

  /* --- líneas en el mismo orden: coronación, nivel freático y reparto de la sobrecarga --- */
  if (coronacion) {
    for (let k = 0; k + 1 < coronacion.length; k++) {
      lineas.push({ a: [coronacion[k][0], coronacion[k][1], 0.002], b: [coronacion[k + 1][0], coronacion[k + 1][1], 0.002], color: '#CBD8E0', ancho: 1.5 });
    }
  }
  const conNF = inp.nfT < Ztot && modo !== 'oculto';
  if (conNF) {
    [-0.004, B + 0.004].forEach(x => lineas.push({ a: [x, yT, -inp.nfT], b: [x, Yd, -inp.nfT], color: '#1F7A8C', ancho: 1.6, discontinua: '6 3' }));
  }
  /* 3.20.0 · la sobrecarga de uso como lo que es, una carga repartida sobre el terreno
     retenido: la superficie cargada en color, y encima el bloque de carga (su contorno) con
     flechas en retícula hasta la superficie. Antes era una fila de flechas colgando de una
     barra, que de lado parecía una valla y no se sabía dónde actuaba. */
  const Q_ALTO = Math.max(0.6, Math.min(1.1, 0.12 * Zvis)), Q_COL = '#c0661d';
  const qY0 = yT + 0.08, qY1 = Yd, qNy = 8;
  const qYs = Array.from({ length: qNy + 1 }, (_, k) => qY0 + (qY1 - qY0) * k / qNy);
  const qFil = [0.12, 0.45, 0.8].map(f => qY0 + (qY1 - qY0) * f), qCol = Math.max(3, Math.round(B / 1.2));
  const qXs = Array.from({ length: qCol }, (_, k) => (k + 0.5) * B / qCol);
  if (inp.q > 0) {
    for (let k = 0; k < qNy; k++) {
      const ya = qYs[k], yb = qYs[k + 1];
      caras.push({ pts: [[0, ya, hT(ya) + 0.015], [B, ya, hT(ya) + 0.015], [B, yb, hT(yb) + 0.015], [0, yb, hT(yb) + 0.015]],
        nor: [0, -(hT(yb) - hT(ya)), yb - ya], fill: '#f2a65a', op: 0.42, trazo: 'rgba(192,102,29,.6)',
        aristas: [k === 0, true, k === qNy - 1, true], noTapa: true, dosCaras: true });
    }
    /* el contorno de arriba del bloque de carga */
    const arriba = y => hT(y) + Q_ALTO;
    for (let k = 0; k < qNy; k++) [0, B].forEach(x => lineas.push({ a: [x, qYs[k], arriba(qYs[k])], b: [x, qYs[k + 1], arriba(qYs[k + 1])], color: Q_COL, ancho: 1.1 }));
    [qY0, qY1].forEach(y => lineas.push({ a: [0, y, arriba(y)], b: [B, y, arriba(y)], color: Q_COL, ancho: 1.1 }));
  }

  const ojo = [C.o.x, C.o.y, C.o.z];
  const E = prepararEscena(caras, lineas, ojo);
  if (!E.visibles.length) return svgVacio('No hay nada que representar.');

  /* ---------- encuadre ---------- */
  const W = 900, mgIzq = 138, mgDer = 92, mgSup = 40, mgInf = 42;
  const todos = [];
  E.visibles.forEach(v => v.c.pts.forEach(p => todos.push(proyectar(C, p))));
  /* La sobrecarga se dibuja por encima del terreno, así que entra en el encuadre */
  if (inp.q > 0) {
    [qY0, qY1].forEach(y => [0, B].forEach(x => todos.push(proyectar(C, [x, y, hT(y) + Q_ALTO]))));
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

  let s = `<svg viewBox="0 0 ${W} ${HS}" preserveAspectRatio="xMidYMid meet" role="img"`
        + ` aria-label="Perspectiva cónica del elemento hincado y del terreno">`;
  s += '<defs>' + TR.map(t => t.def).join('') + '</defs>';
  s += `<rect x="0" y="0" width="${W}" height="${HS}" fill="#ffffff"/>`;
  s += pintarEscena(E, pr);

  /* --- marca del nivel freático, en la cara de corte que se vea --- */
  if (conNF) {
    const xv = [0, B].find(x => !tapado(E, [x + (x ? 0.01 : -0.01), (yT + Yd) / 2, -inp.nfT]));
    if (xv !== undefined) {
      const m = pr([xv, (yT + Yd) / 2, -inp.nfT]);
      s += `<polygon points="${(m[0] - 6).toFixed(1)},${(m[1] - 8).toFixed(1)} ${(m[0] + 6).toFixed(1)},${(m[1] - 8).toFixed(1)} ${m[0].toFixed(1)},${m[1].toFixed(1)}" fill="#1F7A8C"/>`;
    }
  }

  /* --- sobrecarga: cada flecha, si su punta se ve --- */
  const rot = [], ocupado = [[0, 0, W, 26]];
  if (inp.q > 0) {
    qFil.forEach(y => qXs.forEach(x => { s += flecha(E, pr, [x, y, hT(y) + Q_ALTO], [x, y, hT(y) + 0.03], Q_COL); }));
    /* el rótulo, en la esquina del bloque más alta en la lámina */
    const esq = [[0, qY0], [B, qY0], [0, qY1], [B, qY1]].map(([x, y]) => pr([x, y, hT(y) + Q_ALTO]));
    const p0 = esq.reduce((a, b) => (b[1] < a[1] ? b : a));
    rot.push({ x: p0[0], y: p0[1] - 8, t: `q = ${f1(inp.q)} kPa`, lineas: ['sobrecarga de uso, repartida'], anc: 'middle', tam: 10, color: Q_COL, prio: 30 });
  }
  /* las dos longitudes del tirante, acotadas sobre el primero: libre y bulbo */
  tirCota.forEach(({ cab, en, Lw, Lt, sb, cb, recorte, tir }) => {
    const o = [0, sb * 0.45, cb * 0.45], o2 = o.map(v => -v);
    const k1 = cota3D(E, pr, [{ a: cab, b: en(Lw), off: o }, { a: cab, b: en(Lw), off: o2 }],
      'libre ' + f1(tir.Lw) + ' m', { color: '#3f4852', prio: 3, minPx: 30 });
    const k2 = Lt > Lw ? cota3D(E, pr, [{ a: en(Lw), b: en(Lt), off: o }, { a: en(Lw), b: en(Lt), off: o2 }],
      'bulbo ' + f1(tir.Lb) + ' m · Ø ' + Math.round(+tir.dp || 150) + (recorte ? ' (recortado)' : ''), { color: '#6b6457', prio: 3, minPx: 30 }) : null;
    [k1, k2].forEach(k => { if (k) { s += k.svg; ocupado.push(k.caja); rot.push(k.rotulo); } });
  });
  /* la separación de los tirantes y de los codales, acotada entre dos de ellos */
  sepsCota.forEach(c => {
    const k = cota3D(E, pr, [{ a: [c.a, c.y, c.z], b: [c.b, c.y, c.z], off: [0, 0, 0.45] }, { a: [c.a, c.y, c.z], b: [c.b, c.y, c.z], off: [0, 0, -0.45] }],
      c.t, { color: c.color, prio: 4, minPx: 20 });
    if (k) { s += k.svg; ocupado.push(k.caja); rot.push(k.rotulo); }
  });

  /* --- cotas H y D, en el extremo del tramo que se vea --- */
  const extremos = [[B, 1], [0, -1]];
  const ctH = cota3D(E, pr, extremos.map(([x, sg]) => ({ a: [x, yI, 0], b: [x, yI, -H], off: [sg * 0.45, -0.15, 0] })), 'H = ' + f2(H) + ' m', { prio: 5 });
  const ctD = cota3D(E, pr, extremos.map(([x, sg]) => ({ a: [x, yI, -H], b: [x, yI, -Zel], off: [sg * 0.45, -0.15, 0] })),
    'D = ' + f2(D) + ' m' + (recortado ? ' (recortada)' : ''), { color: '#B23A1E', prio: 5, siempre: false });
  [ctH, ctD].forEach(c => { if (c) { s += c.svg; ocupado.push(c.caja); rot.push(c.rotulo); } });

  /* --- rótulo de cada nivel: atado y apoyo en un mismo bloque, junto al extremo de la viga --- */
  rotulosNiv.forEach(({ ap, tir, at }) => {
    const col = ap.tipo === 'anclaje' ? '#9c3d2e' : '#2f6b4f';
    /* en la prolongación de la viga, más allá de su extremo visible: así no cae encima */
    const fin = [B + 0.1, yI - (at ? at.hv : 0), -ap.z], ini = [-0.1, yI - (at ? at.hv : 0), -ap.z];
    const pv = !tapado(E, fin) ? fin : !tapado(E, ini) ? ini : null;
    if (!pv) return;
    const otro = pv === fin ? ini : fin, q0 = pr(pv), q1 = pr(otro);
    const dl = Math.hypot(q0[0] - q1[0], q0[1] - q1[1]) || 1;
    const ux = (q0[0] - q1[0]) / dl, uy = (q0[1] - q1[1]) / dl;
    const q = [q0[0] + ux * 6, q0[1] + uy * 6 + (Math.abs(ux) < 0.5 ? 0 : 0)];
    const l1 = at ? 'atado ' + at.x.viga.nom + (at.x.pareja ? ' · hueco ' + at.x.hueco + ' mm' : '') : (tir ? 'tirante' : 'codal');
    const l2 = f1(ap.R) + ' kN/m' + (tir ? ' · ' + f1(tir.Ltot) + ' m' : '');
    rot.push({ x: q[0] + (ux >= 0 ? 4 : -4), y: q[1] + (uy > 0.5 ? 12 : uy < -0.5 ? -14 : -4), t: l1, lineas: [l2], color: col, tam: 9.5, anc: ux > 0.35 ? 'start' : ux < -0.35 ? 'end' : 'middle', prio: 20 });
  });

  /* --- estratos: leyenda al margen, con su trama (antes, rótulos con guías que cruzaban el dibujo) --- */
  let yl = 40;
  ac = 0;
  estratos.forEach((L, iL) => {
    const z1 = -ac, z2 = -Math.min(ac + L.e, Zvis); ac += L.e;
    if (-z1 >= Zvis) return;
    s += `<rect x="12" y="${yl - 8}" width="10" height="10" fill="${TR[Math.min(iL, TR.length - 1)].col}" stroke="${ARISTA}" stroke-width=".6"/>`;
    s += `<text x="27" y="${yl}" font-size="10" fill="#3F3A2B">${esc(L.n)}</text>`;
    s += `<text x="27" y="${yl + 11}" font-size="8.5" fill="#66716B">`
       + (iL === estratos.length - 1 ? `desde ${f1(-z1)} m · ` : `${f1(-z1)}–${f1(-z2)} m · `)
       + `${L.dr === 'coh' ? 'cu = ' + Math.round(L.cu) + ' kPa' : 'φ′ = ' + L.phi.toFixed(0) + '°'}</text>`;
    ocupado.push([8, yl - 10, 12 + Math.max(anchoAprox(L.n, 10), 120), yl + 14]);
    yl += 28;
  });
  s += colocarRotulos(rot, W, HS, ocupado);

  if (recortado && modo !== 'oculto') {
    const a = pr([0, -Yex, -Zvis]), c = pr([0, Yd, -Zvis]);
    let zz = '';
    for (let k = 0; k <= 14; k++) {
      const t = k / 14;
      zz += `${(a[0] + (c[0] - a[0]) * t).toFixed(1)},`
          + `${(a[1] + (c[1] - a[1]) * t + (k % 2 ? 6 : -2)).toFixed(1)} `;
    }
    s += `<polyline points="${zz}" fill="none" stroke="#8A7B5C" stroke-width="1.5" stroke-linejoin="round"/>`;
  }
  s += brujula(C, 84, HS - 62, [{ v: [0, 1, 0], t: 'terreno', color: '#8a4b12' }, { v: [0, -1, 0], t: 'excavación', color: '#2f5f96' }, { v: [0, 0, 1], t: 'z', color: '#4a5c70' }]);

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

const anchoAprox = (t, tam) => String(t).length * tam * 0.55;

/** Caja alineada con los ejes, de [x0, x1] × [y0, y1] × [z0, z1]. */
function prismaY([x0, x1], [y0, y1], [z0, z1], color, trazo = 'rgba(30,10,6,.5)') {
  return prisma([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z1, z0, color, 7, 1, trazo).concat([{
    pts: [[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]], nor: [0, 0, -1], fill: tono(color, 0.7), op: 1, trazo }]);
}

function svgVacio(texto) {
  return `<svg viewBox="0 0 900 430" preserveAspectRatio="xMidYMid meet">`
       + `<text x="450" y="215" text-anchor="middle" font-size="13" fill="#8c98a6">`
       + `${esc(texto)}</text></svg>`;
}
