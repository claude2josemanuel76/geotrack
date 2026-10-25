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
import { xTrasdos, xIntrados } from './modelo.js';

const rad = g => g * Math.PI / 180;

/* área y centroide (x) de un polígono */
function poligono(P) {
  let A = 0, Cx = 0;
  for (let i = 0; i < P.length; i++) {
    const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length];
    const k = x1 * y2 - x2 * y1;
    A += k; Cx += (x1 + x2) * k;
  }
  A /= 2;
  return { A: Math.abs(A), x: A ? Cx / (6 * A) : 0 };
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
export function fuerzasMuro(ctx, fase, paso = 0.02) {
  const { G, cargas, hip, mat } = ctx;
  const gc = mat.peso || 25;
  const lista = [];
  const add = (f) => { lista.push(f); return f; };

  /* pesos propios */
  const alz = poligono([[G.xF0, G.hz], [G.xB0, G.hz], [G.xB1, G.Htot], [G.xF1, G.Htot]]);
  add({ n: 'Peso del alzado', V: alz.A * gc, x: alz.x, clase: 'G', tipo: 'peso' });
  add({ n: 'Peso de la zapata', V: G.B * G.hz * gc, x: G.B / 2, clase: 'G', tipo: 'peso' });
  if (G.diente) add({ n: 'Peso del diente', V: G.diente.b * G.diente.h * gc, x: (G.diente.x0 + G.diente.x1) / 2, clase: 'G', tipo: 'peso' });

  /* tierras sobre el talón: hasta el plano por el extremo del talón y hasta la
     superficie del terreno, con su forma */
  {
    const xi = Math.min(G.xB1, G.xB0), dx = 0.02;
    let W = 0, Mx = 0;
    for (let x = xi + dx / 2; x < G.B; x += dx) {
      const yb = x >= G.xB0 ? G.hz : G.hz + (G.xB0 - x) / Math.max(G.xB0 - G.xB1, 1e-9) * G.H;
      if (x < G.xB1) continue;                        // aún es hormigón
      const yt = G.Htot + alturaTerreno(G.terreno, x - G.xB1);
      if (yt <= yb) continue;
      const w = columna(ctx, yb, yt, G.Htot - ctx.agua.nfT) * dx;
      W += w; Mx += w * x;
    }
    if (W > 0) add({ n: 'Tierras sobre el talón', V: W, x: Mx / W, clase: 'G', tipo: 'tierras' });
  }
  /* tierras sobre la puntera, si se cuentan */
  if (hip.tierrasPuntera && G.hf > 0 && G.xF0 > 0) {
    const dx = 0.02;
    let W = 0, Mx = 0;
    const xMax = xIntrados(G, G.yF);
    for (let x = dx / 2; x < xMax; x += dx) {
      const yb = x <= G.xF0 ? G.hz : G.hz + (x - G.xF0) / Math.max(G.xF1 - G.xF0, 1e-9) * G.H;
      if (yb >= G.yF) continue;
      const w = columna(ctx, yb, G.yF, G.yF - ctx.agua.nfI) * dx;
      W += w; Mx += w * x;
    }
    if (W > 0) add({ n: 'Tierras sobre la puntera', V: W, x: Mx / W, clase: 'G', tipo: 'tierras' });
  }

  /* cargas en coronación */
  const xc = (G.xF1 + G.xB1) / 2;
  if (+cargas.N) add({ n: 'Carga vertical en coronación', V: +cargas.N, x: xc, clase: 'G', tipo: 'carga' });
  if (+cargas.Hc) add({ n: 'Fuerza horizontal en coronación', H: +cargas.Hc, y: G.Htot, clase: 'Q', tipo: 'carga' });
  if (+cargas.Mc) add({ n: 'Momento en coronación', M: +cargas.Mc, clase: 'Q', tipo: 'carga' });

  /* sobrecargas sobre el talón (variables: solo cuentan cuando perjudican) */
  {
    const L0 = G.B - G.xB1;
    const q = +cargas.q || 0;
    if (q > 0 && L0 > 0) add({ n: 'Sobrecarga sobre el talón', V: q * L0, x: (G.xB1 + G.B) / 2, clase: 'Q', tipo: 'sobrecarga' });
    const F = cargas.franja || {};
    if (+F.q > 0) {
      const a = G.xB1 + (+F.a || 0), b = a + (+F.b || 0);
      const x1 = Math.max(a, G.xB1), x2 = Math.min(b, G.B);
      if (x2 > x1) add({ n: 'Sobrecarga en franja sobre el talón', V: +F.q * (x2 - x1), x: (x1 + x2) / 2, clase: 'Q', tipo: 'sobrecarga' });
    }
  }

  /* empuje sobre el trasdós virtual */
  const dP = G.B - G.xB1;
  const E = empujePlano(ctx, dP, 0, fase, paso);
  if (E.EhG > 0) add({ n: 'Empuje del terreno y del agua', H: E.EhG, y: E.MyG / E.EhG, clase: 'G', tipo: 'empuje' });
  if (E.EhQ > 0) add({ n: 'Empuje de las sobrecargas', H: E.EhQ, y: E.MyQ / E.EhQ, clase: 'Q', tipo: 'empuje' });
  if (E.EvG > 0) add({ n: 'Componente vertical del empuje', V: E.EvG, x: G.B, clase: 'G', tipo: 'empuje' });
  if (E.EvQ > 0) add({ n: 'Componente vertical del empuje de sobrecargas', V: E.EvQ, x: G.B, clase: 'Q', tipo: 'empuje' });

  /* subpresión: lineal entre el agua de delante (punta) y la de detrás (talón) */
  const ywT = G.Htot - ctx.agua.nfT, ywF = G.yF - ctx.agua.nfI;
  const uT = Math.max(ywT, 0) * GW, uP = Math.max(Math.min(ywF, G.yF), 0) * GW;
  let U = 0, xU = 0;
  if (uT + uP > 0) {
    U = (uT + uP) / 2 * G.B;
    xU = G.B * (uP + 2 * uT) / (3 * (uP + uT));
    add({ n: 'Subpresión', V: -U, x: xU, clase: 'G', tipo: 'agua' });
  }

  /* resistencia del frente (con diente, al menos el pasivo reducido delante de él) */
  const yBot = G.diente ? -G.diente.h : 0;
  let Rf = resistenciaFrente(ctx, hip.frente, G.yF, yBot, fase, hip.redPasivo, paso);
  if (hip.frente === 'ninguna' && G.diente) Rf = resistenciaFrente(ctx, 'reducido', 0, yBot, fase, hip.redPasivo, paso);
  if (Rf.E > 0) add({ n: hip.frente === 'ninguna' ? 'Pasivo delante del diente' : 'Resistencia de las tierras de delante',
                      H: -Rf.E, y: Rf.M / Rf.E, clase: 'G', tipo: 'frente' });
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
  const L = F.lista;
  const sum = (f, filtro) => L.filter(filtro).reduce((s, x) => s + f(x), 0);
  const esV = x => x.V !== undefined, esH = x => x.H !== undefined;

  /* --- vuelco: alrededor de la punta --- */
  const Mstb = sum(x => x.V * x.x, x => esV(x) && x.V > 0 && x.clase === 'G');
  const Mdst = sum(x => x.H * x.y, x => esH(x) && x.H > 0)
    + sum(x => x.M, x => x.M !== undefined)
    + sum(x => -x.V * x.x, x => esV(x) && x.V < 0);                 // subpresión
  const FSv = Mdst > 0 ? Mstb / Mdst : Infinity;

  /* --- resultante sobre la base ---
     Las cargas variables verticales (la sobrecarga sobre el talón) pesan, pero
     también llevan la resultante hacia el talón: se comprueba con ellas y sin
     ellas, y en cada comprobación manda la disposición peor. */
  const Hd = sum(x => x.H, x => esH(x) && x.H > 0);
  const eLim = G.B / (EX.excentricidad || 6);
  const resultante = conQ => {
    const cuenta = x => esV(x) && (conQ || !(x.clase === 'Q' && x.V > 0));
    const Vb = sum(x => x.V, cuenta);
    const Mo = sum(x => x.V * x.x, cuenta) - sum(x => x.H * x.y, x => esH(x) && x.H > 0)
      - sum(x => x.M, x => x.M !== undefined);
    const xR = Vb > 0 ? Mo / Vb : 0;
    const e = G.B / 2 - xR;
    return { V: Vb, Mo, xR, e, eLim, ...tensionesBase(Vb, e, G.B), sigmaMed: Vb / G.B,
             okExc: Math.abs(e) <= eLim + 1e-9, conQ };
  };
  const bases = [resultante(true)];
  if (L.some(x => esV(x) && x.clase === 'Q' && x.V > 0)) bases.push(resultante(false));
  const base = bases.reduce((a, b) => (Math.abs(b.e) > Math.abs(a.e) + 1e-9 ? b : a));

  /* --- deslizamiento por la base: sin las variables que estabilizan, y la
     adherencia solo en el ancho que aprieta (con e > B/6 parte de la base
     se despega) --- */
  const zb = G.Htot;                                                  // profundidad de la base
  const Lb = estratoEn(estratos, zb);
  const und = fase === 'CP' && Lb.dr === 'coh' && Lb.cu > 0;
  const Nn = sum(x => x.V, x => esV(x) && x.clase === 'G');           // con la subpresión restada
  const Rfr = -sum(x => x.H, x => esH(x) && x.H < 0);
  const sinQv = bases[bases.length - 1];
  const Bc = Math.min(G.B, Number.isFinite(sinQv.contacto) ? sinQv.contacto : G.B);
  const Rbase = und
    ? hip.adhCu * Lb.cu * Bc
    : Math.max(Nn, 0) * Math.tan(rad(hip.deltaBase * Lb.phi)) + hip.adhBase * Lb.c * Bc;
  const FSd = Hd > 0 ? (Rbase + Rfr) / Hd : Infinity;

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
    const h = cargaHundimiento({ B: G.B, e, V, H: Hd, D: G.yF, suelo: Lb, q0, gamma,
                                 und, empotramiento: hip.empotramiento });
    const sigmaRef = h.Bs > 0 ? V / h.Bs : Infinity;
    return { ...h, q0, gamma, sigmaRef, und, suelo: Lb.n, V, e, conQ: b.conQ,
             totales: und && F.U > 0, FS: sigmaRef > 0 ? h.qh / sigmaRef : Infinity };
  });
  const hund = hunds.reduce((a, b) => (b.FS < a.FS ? b : a));

  return {
    fase, fuerzas: L, E: F.E, U: F.U,
    vuelco: { FS: FSv, Mstb, Mdst, ok: FSv >= EX.vuelco },
    desliz: { FS: FSd, R: Rbase + Rfr, Rbase, Rfrente: Rfr, H: Hd, N: Nn, und, suelo: Lb.n, Bc,
              ok: FSd >= EX.desliz },
    base, bases, hund,
    Hb: Hd,
  };
}
