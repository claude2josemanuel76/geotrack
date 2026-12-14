/* ============================================================
   HINCA Suite · Muros de hormigón · Estabilidad del muro
   ------------------------------------------------------------
   Fuerzas por metro de muro y las tres comprobaciones de CTE DB
   SE-C (tabla 2.1): vuelco, deslizamiento y hundimiento, más la
   excentricidad de la resultante.

   Convenios: fuerzas verticales V positivas hacia abajo, con su
   abscisa x; horizontales H positivas hacia delante (hacia el
   lado visto), con su cota y. Momentos respecto de la punta de
   la puntera, positivos los que estabilizan: M = V·x − H·y.

   Del lado de la seguridad:
   · en vuelco y deslizamiento no cuentan las cargas variables
     que estabilizarían (la sobrecarga sobre el talón); la
     excentricidad, las tensiones y el hundimiento se comprueban
     con ellas y sin ellas;
   · la resistencia del frente solo entra en el deslizamiento;
   · el agua de delante no empuja (sí cuenta en la subpresión).
   ============================================================ */
import { estratoEn, alturaTerreno } from '../calculo.js';
import { empujePlano, resistenciaFrente, GW } from './empujes.js';

/* V08: reparto de [a, b] en celdas de como mucho «paso», partido en los quiebros dados; cada
   celda con su centro y su ancho real (la regla del punto medio es exacta en tramos rectos) */
function celdas(cortes, paso) {
  const xs = [...new Set(cortes.filter(Number.isFinite))].sort((a, b) => a - b);
  const out = [];
  for (let i = 1; i < xs.length; i++) {
    const a = Math.max(xs[i - 1], xs[0]), b = xs[i], L = b - a;
    if (!(L > 1e-12)) continue;
    const n = Math.ceil(L / paso - 1e-9), dx = L / n;
    for (let k = 0; k < n; k++) out.push({ x: a + (k + 0.5) * dx, dx });
  }
  return out;
}
import { xTrasdos, xIntrados } from './modelo.js';

const rad = g => g * Math.PI / 180;

/* área y centroide de un polígono */
function poligono(P) {
  let A = 0, Cx = 0, Cy = 0;
  for (let i = 0; i < P.length; i++) {
    const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length];
    const k = x1 * y2 - x2 * y1;
    A += k; Cx += (x1 + x2) * k; Cy += (y1 + y2) * k;
  }
  A /= 2;
  return { A: Math.abs(A), x: A ? Cx / (6 * A) : 0, y: A ? Cy / (6 * A) : 0 };
}

/* Peso de una columna de suelo entre las cotas y1 < y2, saturado por debajo de
   la cota yw del agua (la del trasdós sobre el talón, la de delante sobre la
   puntera). */
function columna(ctx, y1, y2, yw) {
  const { G, estratos } = ctx;
  let w = 0;
  const n = Math.max(1, Math.ceil((y2 - y1) / 0.05));
  const dy = (y2 - y1) / n;
  for (let k = 0; k < n; k++) {
    const y = y1 + (k + 0.5) * dy;
    const L = estratoEn(estratos, Math.max(G.Htot - y, 0));
    w += (y < yw ? L.gs : L.g) * dy;
  }
  return w;
}

/**
 * Todas las fuerzas sobre el conjunto muro + tierras del talón, en una fase.
 * @returns {{lista: object[], E: object, xU: number, U: number}}
 */
/* ---------- GT-11 · combinaciones de las acciones variables ----------
   Una acción variable solo entra cuando perjudica. Se agrupan las que van juntas:
   · vert: las verticales sobre el talón (sobrecarga, franja y la componente vertical de
     su empuje), que pesan pero estabilizan;
   · empuje: el empuje horizontal de las sobrecargas;
   · coron: las cargas en coronación (Hc, Mc), que además pueden ser reversibles
     (cargas.reversible: actúan también con el signo contrario).
   Cada grupo está (1), falta (0) o, si es reversible, actúa al revés (−1); cada
   comprobación toma la combinación peor. */
export function grupoQ(x) {
  if (x.clase !== 'Q') return null;
  if (x.tipo === 'carga') return 'coron';
  if (x.tipo === 'empuje' && x.H !== undefined) return 'empuje';
  return 'vert';
}
export const pesoQ = (x, c) => { const g = grupoQ(x); return g ? c[g] : 1; };
export function combinacionesQ(L, cargas = {}) {
  const hay = g => L.some(x => grupoQ(x) === g);
  const op = { vert: hay('vert') ? [1, 0] : [1], empuje: hay('empuje') ? [1, 0] : [1],
               coron: hay('coron') ? (cargas.reversible ? [1, 0, -1] : [1, 0]) : [1] };
  const out = [];
  for (const vert of op.vert) for (const empuje of op.empuje) for (const coron of op.coron) out.push({ vert, empuje, coron });
  return out;
}

export function fuerzasMuro(ctx, fase, paso = 0.02) {
  const { G, cargas, hip, mat } = ctx;
  const gc = mat.peso || 25;
  const lista = [];
  const add = (f) => { lista.push(f); return f; };

  /* pesos propios (yc, la cota del centro de gravedad, solo sirve para dibujarlos) */
  const alz = poligono([[G.xF0, G.hz], [G.xB0, G.hz], [G.xB1, G.Htot], [G.xF1, G.Htot]]);
  add({ n: 'Peso del alzado', V: alz.A * gc, x: alz.x, yc: alz.y, clase: 'G', tipo: 'peso' });
  add({ n: 'Peso de la zapata', V: G.B * G.hz * gc, x: G.B / 2, yc: G.hz / 2, clase: 'G', tipo: 'peso' });
  if (G.diente) add({ n: 'Peso del diente', V: G.diente.b * G.diente.h * gc, x: (G.diente.x0 + G.diente.x1) / 2,
                      yc: -G.diente.h / 2, clase: 'G', tipo: 'peso' });

  /* tierras sobre el talón: hasta el plano por el extremo del talón y hasta la
     superficie del terreno, con su forma */
  {
    let W = 0, Mx = 0, My = 0;
    /* V08 (Auditoría VI): celdas que acaban justo en el borde del talón y en los quiebros de
       la sección (antes la última celda de 2 cm se contaba entera aunque sobresaliera) */
    for (const { x, dx } of celdas([G.xB1, G.B, ...(G.xB0 > G.xB1 && G.xB0 < G.B ? [G.xB0] : [])], 0.02)) {
      const yb = x >= G.xB0 ? G.hz : G.hz + (G.xB0 - x) / Math.max(G.xB0 - G.xB1, 1e-9) * G.H;
      const yt = G.Htot + alturaTerreno(G.terreno, x - G.xB1);
      if (yt <= yb) continue;
      const w = columna(ctx, yb, yt, G.Htot - ctx.agua.nfT) * dx;
      W += w; Mx += w * x; My += w * (yb + yt) / 2;
    }
    if (W > 0) add({ n: 'Tierras sobre el talón', V: W, x: Mx / W, yc: My / W, clase: 'G', tipo: 'tierras' });
  }
  /* tierras sobre la puntera, si se cuentan */
  if (hip.tierrasPuntera && G.hf > 0 && G.xF0 > 0) {
    let W = 0, Mx = 0, My = 0;
    const xMax = xIntrados(G, G.yF);
    for (const { x, dx } of celdas([0, xMax, ...(G.xF0 > 0 && G.xF0 < xMax ? [G.xF0] : [])], 0.02)) {   // V08
      const yb = x <= G.xF0 ? G.hz : G.hz + (x - G.xF0) / Math.max(G.xF1 - G.xF0, 1e-9) * G.H;
      if (yb >= G.yF) continue;
      const w = columna(ctx, yb, G.yF, G.yF - ctx.agua.nfI) * dx;
      W += w; Mx += w * x; My += w * (yb + G.yF) / 2;
    }
    if (W > 0) add({ n: 'Tierras sobre la puntera', V: W, x: Mx / W, yc: My / W, clase: 'G', tipo: 'tierras' });
  }

  /* cargas en coronación */
  const xc = (G.xF1 + G.xB1) / 2;
  if (+cargas.N) add({ n: 'Carga vertical en coronación', V: +cargas.N, x: xc, yc: G.Htot, clase: 'G', tipo: 'carga' });
  if (+cargas.Hc) add({ n: 'Fuerza horizontal en coronación', H: +cargas.Hc, y: G.Htot, clase: 'Q', tipo: 'carga' });
  if (+cargas.Mc) add({ n: 'Momento en coronación', M: +cargas.Mc, clase: 'Q', tipo: 'carga' });

  /* sobrecargas sobre el talón (variables: solo cuentan cuando perjudican) */
  {
    const L0 = G.B - G.xB1;
    const q = +cargas.q || 0;
    const ys = x => G.Htot + alturaTerreno(G.terreno, x - G.xB1);
    if (q > 0 && L0 > 0) add({ n: 'Sobrecarga sobre el talón', V: q * L0, x: (G.xB1 + G.B) / 2, yc: ys((G.xB1 + G.B) / 2),
                               clase: 'Q', tipo: 'sobrecarga' });
    const F = cargas.franja || {};
    if (+F.q > 0) {
      const a = G.xB1 + (+F.a || 0), b = a + (+F.b || 0);
      const x1 = Math.max(a, G.xB1), x2 = Math.min(b, G.B);
      if (x2 > x1) add({ n: 'Sobrecarga en franja sobre el talón', V: +F.q * (x2 - x1), x: (x1 + x2) / 2, yc: ys((x1 + x2) / 2),
                         clase: 'Q', tipo: 'sobrecarga' });
    }
  }

  /* empuje sobre el trasdós virtual */
  const dP = G.B - G.xB1;
  const E = empujePlano(ctx, dP, 0, fase, paso);
  if (E.EhG > 0) add({ n: 'Empuje del terreno y del agua', H: E.EhG, y: E.MyG / E.EhG, clase: 'G', tipo: 'empuje' });
  if (E.EhQ > 0) add({ n: 'Empuje de las sobrecargas', H: E.EhQ, y: E.MyQ / E.EhQ, clase: 'Q', tipo: 'empuje' });
  if (E.EvG > 0) add({ n: 'Componente vertical del empuje', V: E.EvG, x: G.B, yc: E.EhG > 0 ? E.MyG / E.EhG : 0,
                       clase: 'G', tipo: 'empuje' });
  if (E.EvQ > 0) add({ n: 'Componente vertical del empuje de sobrecargas', V: E.EvQ, x: G.B, yc: E.EhQ > 0 ? E.MyQ / E.EhQ : 0,
                       clase: 'Q', tipo: 'empuje' });

  /* subpresión: lineal entre el agua de delante (punta) y la de detrás (talón) */
  const ywT = G.Htot - ctx.agua.nfT, ywF = G.yF - ctx.agua.nfI;
  const uT = Math.max(ywT, 0) * GW, uP = Math.max(Math.min(ywF, G.yF), 0) * GW;
  let U = 0, xU = 0;
  if (uT + uP > 0) {
    U = (uT + uP) / 2 * G.B;
    xU = G.B * (uP + 2 * uT) / (3 * (uP + uT));
    add({ n: 'Subpresión', V: -U, x: xU, yc: 0, clase: 'G', tipo: 'agua' });
  }

  /* resistencia del frente, si se cuenta, hasta la arista inferior de la puntera.
     El diente no suma el pasivo de delante (CTE DB SE-C 6.3.3.2.3, apartado 5):
     trabaja por la superficie de deslizamiento de la figura 6.15. */
  const Rf = resistenciaFrente(ctx, hip.frente, G.yF, 0, fase, hip.redPasivo, paso);
  if (Rf.E > 0) add({ n: 'Resistencia de las tierras de delante', H: -Rf.E, y: Rf.M / Rf.E, clase: 'G', tipo: 'frente' });
  return { lista, E, U, xU };
}

/* --------- hundimiento: CTE DB SE-C, anejo F.1 (Brinch-Hansen) --------- */
/**
 * @returns {{qh:number, Bs:number, Nq?:number, Nc?:number, Ng?:number, iq?:number, ig?:number, ic?:number}}
 */
export function cargaHundimiento({ B, e, V, H, D, suelo, q0, gamma, und, empotramiento }) {
  const Bs = B - 2 * Math.abs(e);
  if (!(Bs > 0) || !(V > 0)) return { qh: 0, Bs: Math.max(Bs, 0) };
  const tD = Math.max(H, 0) / V;
  /* factores de profundidad (F.1.1.1.1): no con menos de 2 m de tierras
     sobre la base, y con D no mayor que 2·B*; dc el de la figura F.2 */
  const conD = !!empotramiento && D >= 2;
  const aD = conD ? Math.atan(Math.min(D, 2 * Bs) / Bs) : 0;
  if (und) {
    const cu = suelo.cu;
    const ic = 0.5 * (1 + Math.sqrt(Math.max(1 - Math.max(H, 0) / (Bs * cu), 0)));
    const dc = 1 + 0.34 * aD;
    return { qh: (2 + Math.PI) * cu * dc * ic + q0, Bs, Nc: 2 + Math.PI, ic, dc, conD };
  }
  const f = rad(suelo.phi);
  const Nq = Math.exp(Math.PI * Math.tan(f)) * Math.tan(Math.PI / 4 + f / 2) ** 2;
  const Nc = f > 0 ? (Nq - 1) / Math.tan(f) : 2 + Math.PI;
  const Ng = 1.5 * (Nq - 1) * Math.tan(f);
  const iq = Math.max(1 - 0.7 * tD, 0) ** 3, ig = Math.max(1 - tD, 0) ** 3;
  const ic = Nq > 1 ? (iq * Nq - 1) / (Nq - 1) : 1;
  let dq = 1, dc = 1;
  if (conD && f > 0) {
    dq = 1 + 2 * Math.tan(f) * (1 - Math.sin(f)) ** 2 * aD;
    dc = 1 + 0.34 * aD;
  }
  const qh = suelo.c * Nc * dc * Math.max(ic, 0) + q0 * Nq * dq * iq + 0.5 * Bs * gamma * Ng * ig;
  return { qh, Bs, Nq, Nc, Ng, iq, ig, ic, dq, dc, conD };
}

/** Reparto de tensiones bajo la zapata (trapecio o triángulo). */
export function tensionesBase(V, e, B) {
  if (!(V > 0)) return { smax: 0, smin: 0, contacto: 0 };
  const ae = Math.abs(e);
  if (ae <= B / 6) return { smax: V / B * (1 + 6 * ae / B), smin: V / B * (1 - 6 * ae / B), contacto: B };
  const c = 3 * (B / 2 - ae);
  return { smax: c > 0 ? 2 * V / c : Infinity, smin: 0, contacto: Math.max(c, 0) };
}

/**
 * Vuelco, deslizamiento, excentricidad y hundimiento en una fase.
 * @param {object} EX  exigencias: {vuelco, desliz, hund, excentricidad}
 */
export function estabilidadMuro(ctx, fase, EX, paso = 0.02) {
  const { G, estratos, hip, agua } = ctx;
  const F = fuerzasMuro(ctx, fase, paso);
  const L0 = F.lista;
  const esV = x => x.V !== undefined, esH = x => x.H !== undefined;
  /* GT-11: cada combinación de las acciones variables, con su peso (1, 0 o −1) */
  const combs = combinacionesQ(L0, ctx.cargas);
  const conPeso = c => L0.map(x => {
    const w = pesoQ(x, c);
    return w === 1 ? x : { ...x, ...(esV(x) ? { V: w * x.V } : {}), ...(esH(x) ? { H: w * x.H } : {}), ...(x.M !== undefined ? { M: w * x.M } : {}) };
  }).filter(x => !(x.clase === 'Q' && pesoQ(x, c) === 0));
  const listas = combs.map(c => ({ c, L: conPeso(c) }));
  const L = L0;
  const sumL = (Lx, f, filtro) => Lx.filter(filtro).reduce((s, x) => s + f(x), 0);
  const sum = (f, filtro) => sumL(L, f, filtro);

  /* --- vuelco: alrededor de la punta, en la combinación peor ---
     estabilizan los pesos, las horizontales hacia atrás (no la resistencia del
     frente, que solo entra en el deslizamiento) y los momentos negativos */
  const vuelcoDe = Lx => {
    const Mstb = sumL(Lx, x => x.V * x.x, x => esV(x) && x.V > 0)
      + sumL(Lx, x => -x.H * x.y, x => esH(x) && x.H < 0 && x.tipo !== 'frente')
      + sumL(Lx, x => -x.M, x => x.M !== undefined && x.M < 0);
    const Mdst = sumL(Lx, x => x.H * x.y, x => esH(x) && x.H > 0)
      + sumL(Lx, x => x.M, x => x.M !== undefined && x.M > 0)
      + sumL(Lx, x => -x.V * x.x, x => esV(x) && x.V < 0);         // subpresión
    return { Mstb, Mdst, FS: Mdst > 0 ? Mstb / Mdst : Infinity };
  };
  const vue = listas.map(({ c, L: Lx }) => ({ c, ...vuelcoDe(Lx) })).reduce((a, b) => (b.FS < a.FS ? b : a));
  const { Mstb, Mdst } = vue, FSv = vue.FS;

  /* --- resultante sobre la base ---
     Las cargas variables verticales (la sobrecarga sobre el talón) pesan, pero
     también llevan la resultante hacia el talón: se comprueba con ellas y sin
     ellas, y en cada comprobación manda la disposición peor. */
  const eLim = G.B / (EX.excentricidad || 6);
  /* GT-11: la resultante en cada combinación; las horizontales hacia atrás de las cargas
     (no la resistencia del frente) también cuentan, con su signo */
  const resultanteDe = (Lx, c) => {
    const Vb = sumL(Lx, x => x.V, esV);
    const Mo = sumL(Lx, x => x.V * x.x, esV) - sumL(Lx, x => x.H * x.y, x => esH(x) && (x.H > 0 || x.tipo !== 'frente'))
      - sumL(Lx, x => x.M, x => x.M !== undefined);
    const xR = Vb > 0 ? Mo / Vb : 0;
    const e = G.B / 2 - xR;
    const H = sumL(Lx, x => x.H, x => esH(x) && x.tipo !== 'frente');
    return { V: Vb, Mo, xR, e, eLim, ...tensionesBase(Vb, e, G.B), sigmaMed: Vb / G.B,
             okExc: Math.abs(e) <= eLim + 1e-9, conQ: c.vert === 1, comb: c, H: Math.max(H, 0) };
  };
  /* sin repetir combinaciones que dan lo mismo */
  const vistas = new Set();
  const bases = listas.map(({ c, L: Lx }) => resultanteDe(Lx, c)).filter(b => {
    const k = [b.V, b.Mo, b.H].map(v => v.toFixed(6)).join('|');
    if (vistas.has(k)) return false; vistas.add(k); return true;
  });
  const base = bases.reduce((a, b) => (Math.abs(b.e) > Math.abs(a.e) + 1e-9 ? b : a));
  const Hd = Math.max(...bases.map(b => b.H));

  /* --- deslizamiento por la base: sin las variables que estabilizan, y la
     adherencia solo en el ancho que aprieta (con e > B/6 parte de la base
     se despega) --- */
  const zb = G.Htot;                                                  // profundidad de la base
  const Lb = estratoEn(estratos, zb);
  const und = fase === 'CP' && Lb.dr === 'coh' && Lb.cu > 0;
  /* GT-11: resiste solo el frente (no una carga variable hacia atrás, que puede faltar);
     en cada combinación, su empuje, su normal y su ancho comprimido, y manda la peor */
  const Rfr = -sum(x => x.H, x => esH(x) && x.H < 0 && x.tipo === 'frente');
  const deslizDe = (Lx, c) => {
    const Nn = sumL(Lx, x => x.V, esV);                               // con la subpresión restada
    const Hx = sumL(Lx, x => x.H, x => esH(x) && x.tipo !== 'frente');
    const b = resultanteDe(Lx, c);
    const Bc = Math.min(G.B, Number.isFinite(b.contacto) ? b.contacto : G.B);
    const Rbase = und
      ? hip.adhCu * Lb.cu * Bc
      : Math.max(Nn, 0) * Math.tan(rad(hip.deltaBase * Lb.phi)) + Math.min(hip.adhBase * Lb.c, 50) * Bc;          // c* ≤ 0,05 MPa (CTE 6.19)
    return { Nn, H: Hx, Bc, Rbase, FS: Hx > 0 ? (Rbase + Rfr) / Hx : Infinity, c };
  };
  const des = listas.map(({ c, L: Lx }) => deslizDe(Lx, c)).reduce((a, b) => (b.FS < a.FS ? b : a));
  const { Nn, Bc, Rbase } = des, FSd = des.FS, HdD = des.H;
  /* V06 (Auditoría VI): con diente, también en cada combinación (con su ancho comprimido, sus
     horizontales con signo y sus verticales); antes solo con las horizontales positivas de la
     lista sin combinar y una fuerza reversible escrita en negativo no se probaba hacia fuera */
  const desliz = G.diente
    ? { ...listas.map(({ c, L: Lx }) => {
          const b = resultanteDe(Lx, c);
          const Bcc = Math.min(G.B, Number.isFinite(b.contacto) ? b.contacto : G.B);
          return deslizamientoDiente(ctx, fase, F, Bcc, EX, paso, Lx, c);
        }).reduce((a, b) => (b.FS < a.FS ? b : a)),
        sinDiente: { FS: FSd, R: Rbase + Rfr, H: HdD } }
    : { FS: FSd, R: Rbase + Rfr, Rbase, Rfrente: Rfr, H: HdD, N: Nn, und, suelo: Lb.n, Bc,
        ok: FSd >= EX.desliz };

  /* --- hundimiento (CTE DB SE-C, anejo F) --- */
  const ywF = G.yF - agua.nfI, ywT = G.Htot - agua.nfT;
  /* tierras al nivel de la base, del lado de delante: en efectivas con
     drenaje y en totales sin drenaje (F.1.1.2.3) */
  let q0E = 0, q0T = 0;
  {
    const n = Math.max(1, Math.ceil(G.yF / 0.05)), dy = G.yF / n;
    for (let k = 0; k < n; k++) {
      const y = (k + 0.5) * dy;
      const Lq = estratoEn(estratos, G.Htot - y);
      q0E += (y < ywF ? Lq.gs - GW : Lq.g) * dy;
      q0T += (y < ywF ? Lq.gs : Lq.g) * dy;
    }
  }
  /* el peso bajo la base (F.16), con el agua más alta de las dos: sumergido si
     llega a la base, aparente si queda a más de B* por debajo, y entre medias
     interpolado */
  const yw = Math.max(ywF, ywT), gSum = Lb.gs - GW;
  const gammaBajo = Bs => (yw >= 0 ? gSum : -yw >= Bs ? Lb.g : gSum + (-yw / Bs) * (Lb.g - gSum));
  const hunds = bases.map(b => {
    /* sin drenaje, en tensiones totales: la carga sin descontar la subpresión */
    const V = und ? b.V + F.U : b.V;
    const e = und ? G.B / 2 - (V > 0 ? (b.Mo + F.U * F.xU) / V : 0) : b.e;
    const q0 = und ? q0T : q0E;
    const gamma = gammaBajo(Math.max(G.B - 2 * Math.abs(e), 0.01));
    const h = cargaHundimiento({ B: G.B, e, V, H: b.H, D: G.yF, suelo: Lb, q0, gamma,
                                 und, empotramiento: hip.empotramiento });
    const sigmaRef = h.Bs > 0 ? V / h.Bs : Infinity;
    return { ...h, q0, gamma, sigmaRef, und, suelo: Lb.n, V, e, conQ: b.conQ,
             totales: und && F.U > 0, FS: sigmaRef > 0 ? h.qh / sigmaRef : Infinity };
  });
  const hund = hunds.reduce((a, b) => (b.FS < a.FS ? b : a));

  return {
    fase, fuerzas: L, E: F.E, U: F.U, combinaciones: combs.length,
    vuelco: { FS: FSv, Mstb, Mdst, ok: FSv >= EX.vuelco, comb: vue.c },
    desliz,
    base, bases, hund,
    Hb: Hd,
  };
}

/* --------- deslizamiento con diente: CTE DB SE-C 6.3.3.2.3, apartado 6 ---------
   La superficie de la figura 6.15 baja de la arista inferior de la puntera a la
   esquina delantera del pie del diente, sigue por su cara inferior y, si el diente
   no está en el extremo del talón, sube a la arista del talón. Desliza todo lo que
   queda encima: el muro, las tierras del talón y las cuñas de terreno bajo la
   zapata. N y T son las componentes de la resultante sobre el plano de la puntera
   al pie del diente, inclinado α (6.16: «sobre el plano de la base»), con el
   rozamiento y la adherencia de la base. Con el diente en el extremo del talón, el
   empuje llega hasta su pie. Si el diente está en la arista de delante no hay
   puntera que lo preceda: el plano es el horizontal de su pie y la resistencia del
   frente, si se cuenta, llega hasta él. El agua empuja normal a la superficie. */
export function deslizamientoDiente(ctx, fase, F, Bc, EX, paso = 0.02, Lc = null, comb = null) {
  const { G, estratos, hip, agua } = ctx;
  const D = G.diente, h = D.h;
  const enPunta = D.x0 < 0.05;
  const alTalon = D.x1 >= G.B - 1e-6;
  const alfa = enPunta ? 0 : Math.atan2(h, D.x0);
  const S = enPunta ? [[0, -h], [D.x1, -h]] : [[0, 0], [D.x0, -h], [D.x1, -h]];
  if (!alTalon) S.push([G.B, 0]);
  const yS = x => {
    for (let i = 0; i < S.length - 1; i++) {
      const [xa, ya] = S[i], [xb, yb] = S[i + 1];
      if (x <= xb + 1e-12) return ya + (yb - ya) * (x - xa) / Math.max(xb - xa, 1e-12);
    }
    return S[S.length - 1][1];
  };
  /* la piezométrica de la subpresión, lineal entre la de delante y la de detrás */
  const ywF = Math.min(G.yF - agua.nfI, G.yF), ywT = G.Htot - agua.nfT;
  const yw = x => ywF + (ywT - ywF) * Math.min(Math.max(x / G.B, 0), 1);

  /* cuñas de terreno entre la cara inferior de la zapata y la superficie */
  let Wc = 0, MWc = 0;
  const dx = 0.01;
  for (let x = dx / 2; x < G.B; x += dx) {
    if (x > D.x0 && x < D.x1) continue;                       // el diente, ya pesado
    const y1 = yS(x);
    if (y1 >= -1e-9) continue;
    const w = columna(ctx, y1, 0, yw(x)) * dx;
    Wc += w; MWc += w * x;
  }
  /* el agua sobre la superficie, normal a cada tramo y hacia el cuerpo que desliza */
  let Hw = 0, Vw = 0;
  for (let i = 0; i < S.length - 1; i++) {
    const [xa, ya] = S[i], [xb, yb] = S[i + 1], n = 40;
    const ddx = (xb - xa) / n, ddy = (yb - ya) / n;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, u = GW * Math.max(yw(xa + (xb - xa) * t) - (ya + (yb - ya) * t), 0);
      Hw += u * ddy;                                          // hacia delante, positiva
      Vw -= u * ddx;                                          // hacia abajo, positiva
    }
  }
  /* empuje: hasta el pie del diente si este cierra el talón */
  const esEmpuje = x => x.tipo === 'empuje';
  let Hact, Vg, Ealto = null;
  if (Lc) {
    /* V06: la combinación dada, con signo; el empuje, el de la lista o, si el diente cierra el
       talón, el de hasta su pie con el peso de la combinación para el de las sobrecargas */
    const sumaH = Lc.filter(x => x.H !== undefined && !esEmpuje(x) && x.tipo !== 'frente' && (x.tipo !== 'agua' || x.H > 0))
      .reduce((s, x) => s + x.H, 0);                  // el agua de delante, como antes, no se cuenta a favor
    const sumaV = Lc.filter(x => x.V !== undefined && x.tipo !== 'agua' && !esEmpuje(x)).reduce((s, x) => s + x.V, 0);
    if (alTalon) {
      const E = empujePlano(ctx, G.B - G.xB1, -h, fase, paso);
      Hact = sumaH + E.EhG + (comb ? comb.empuje : 1) * E.EhQ; Ealto = E.EhG + E.EhQ;
      Vg = sumaV + E.EvG;
    } else {
      Hact = sumaH + Lc.filter(x => esEmpuje(x) && x.H !== undefined).reduce((s, x) => s + x.H, 0);
      Vg = sumaV + Lc.filter(x => esEmpuje(x) && x.V !== undefined && x.clase === 'G').reduce((s, x) => s + x.V, 0);
    }
  } else {
    const L = F.lista;
    const E = alTalon ? empujePlano(ctx, G.B - G.xB1, -h, fase, paso) : F.E;
    Hact = L.filter(x => x.H > 0 && !esEmpuje(x)).reduce((s, x) => s + x.H, 0) + E.EhG + E.EhQ;
    if (alTalon) Ealto = E.EhG + E.EhQ;
    Vg = L.filter(x => x.V !== undefined && x.clase === 'G' && x.tipo !== 'agua' && !esEmpuje(x))
      .reduce((s, x) => s + x.V, 0) + E.EvG;
  }
  const Rx = Hact + Hw, Ry = Vg + Wc + Vw;
  const N = Rx * Math.sin(alfa) + Ry * Math.cos(alfa);
  const T = Rx * Math.cos(alfa) - Ry * Math.sin(alfa);

  /* las tierras de delante, si se cuentan */
  const Rf = resistenciaFrente(ctx, hip.frente, G.yF, enPunta ? -h : 0, fase, hip.redPasivo, paso).E;
  /* el terreno que corta la superficie: de los que atraviesa, el que menos resiste */
  const Lp = Bc / Math.cos(alfa);
  const Nn = Math.max(N - Rf * Math.sin(alfa), 0);
  const candidatos = [...new Set([estratoEn(estratos, G.Htot), estratoEn(estratos, G.Htot + h * 0.999)])];
  const resiste = Ls => {
    const und = fase === 'CP' && Ls.dr === 'coh' && Ls.cu > 0;
    const Rb = und ? hip.adhCu * Ls.cu * Lp
      : Nn * Math.tan(rad(hip.deltaBase * Ls.phi)) + Math.min(hip.adhBase * Ls.c, 50) * Lp;
    return { Ls, und, Rb };
  };
  const r = candidatos.map(resiste).reduce((a, b) => (b.Rb < a.Rb ? b : a));
  const R = r.Rb + Rf * Math.cos(alfa);
  const FS = T > 1e-9 ? R / T : Infinity;
  return {
    FS, R, Rbase: r.Rb, Rfrente: Rf, H: T, N, und: r.und, suelo: r.Ls.n, Bc, ok: FS >= EX.desliz,
    diente: { alfa: alfa * 180 / Math.PI, enPunta, alTalon, S, Wc, xWc: Wc > 0 ? MWc / Wc : 0,
              Hact, Vg, Hw, Vw, Rx, Ry, Lp, Ealto },
  };
}
