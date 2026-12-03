/* ============================================================
   HINCA Suite · Muros de hormigón · Empujes del terreno
   ------------------------------------------------------------
   Rankine sobre planos verticales, que es lo habitual en muros
   en ménsula:
   · sobre el TRASDÓS VIRTUAL, la vertical por el extremo del
     talón, para la estabilidad: las tierras sobre el talón van
     con el muro;
   · sobre el trasdós del alzado, para dimensionarlo.
   Con talud indefinido, Rankine con el terreno inclinado (empuje
   paralelo al talud); con talud limitado o berma, el terreno por
   encima de la coronación como bandas de sobrecarga (las líneas
   φ′ y 45° + φ′/2, como en la hinca). A corto plazo, en los
   cohesivos, tensiones totales: σh = σv − 2·cu.
   Unidades: kN, m, kPa.
   ============================================================ */
import { k0Suelo } from '../suelos.js';
import { estratoEn, alturaTerreno } from '../calculo.js';

export const GW = 9.81;
const rad = g => g * Math.PI / 180;

/** Rankine activo con el terreno en talud: p = K·γ·z, paralelo al talud. */
export function kaRankine(phi, beta = 0) {
  if (phi <= 0) return 1;
  const b = rad(Math.min(Math.max(beta, 0), Math.max(phi - 1, 0))), f = rad(phi);
  const cb = Math.cos(b), r = Math.sqrt(Math.max(cb * cb - Math.cos(f) ** 2, 0));
  return cb * (cb - r) / (cb + r);
}
export const kpRankine = phi => (phi <= 0 ? 1 : Math.tan(rad(45 + phi / 2)) ** 2);
/** Reposo (Jaky), y con talud K0·(1 + sen β) (UNE-EN 1997-1, 9.5.2). */
export const k0 = (phi, beta = 0) => (1 - Math.sin(rad(phi))) * (1 + Math.sin(rad(Math.min(beta, phi))));

/* Cuánto de una carga que empieza a la distancia x del plano llega a la
   profundidad z: nada por encima de la línea de φ′ trazada desde su borde,
   entera por debajo de la de 45° + φ′/2 y en proporción entre ambas. */
function rampa(z, x, phi) {
  if (!(z > 0)) return 0;
  if (x <= 0) return 1;
  const tTh = Math.tan(rad(45 + phi / 2)), tPh = phi > 0 ? Math.tan(rad(phi)) : tTh;
  const za = x * tPh, zb = x * tTh;
  return z >= zb ? 1 : z <= za ? 0 : (z - za) / (zb - za);
}

/**
 * Sobrecarga que transmite a la profundidad z un perfil de terreno por
 * encima del nivel de referencia, h(d) para d ≥ 0 detrás del plano.
 */
export function sobrecargaPerfil(h, dMax, gT, z, phi) {
  if (!(z > 0) || !(gT > 0)) return 0;
  let s = h(0);
  if (dMax > 0) {
    const N = 120, dx = dMax / N;
    for (let k = 0; k < N; k++) {
      const x = (k + 0.5) * dx;
      const dh = h(x + dx / 2) - h(x - dx / 2);
      if (dh !== 0) s += dh * rampa(z, x, phi);
    }
  }
  return gT * s;
}

/** Peso específico de una capa a la profundidad z (por encima de la coronación, el del primer estrato). */
function capa(ctx, z) {
  return estratoEn(ctx.estratos, Math.max(z, 0));
}

/**
 * Empujes sobre un plano vertical situado dP metros por detrás de la arista de
 * coronación del trasdós (dP = 0 es el trasdós del alzado en coronación),
 * desde la superficie hasta la cota yBot.
 * @param {object} ctx   {G, estratos, agua, cargas, hip}
 * @param {number} dP
 * @param {number} yBot  cota inferior del plano (y desde la base de la zapata)
 * @param {'LP'|'CP'} fase
 * @returns {{nodos: object[], yTop:number, EhG:number, EhQ:number, EvG:number, EvQ:number, MyG:number, MyQ:number, beta:number}}
 *          MyG, MyQ: momentos respecto de y = 0 (cara inferior de la zapata)
 */
export function empujePlano(ctx, dP, yBot, fase, paso = 0.01) {
  const { G, agua, cargas, hip } = ctx;
  const T = G.terreno;
  const talud = T.forma === 'talud' && T.beta > 0;
  const beta = talud ? T.beta : 0;
  const gT = capa(ctx, 0).g;
  const h0 = alturaTerreno(T, dP);
  /* con talud indefinido el plano empieza en la superficie; si no, en el nivel
     de coronación, y lo que asoma por encima es sobrecarga */
  const yTop = G.Htot + (talud ? h0 : 0);
  const ywT = G.Htot - agua.nfT;
  /* el perfil del terreno sobre la coronación, visto desde el plano */
  const perfil = d => (talud ? 0 : alturaTerreno(T, dP + d));
  let dMax = 0;
  if (!talud && T.forma !== 'horizontal' && T.beta > 0) {
    const x0 = T.forma === 'berma-talud' ? T.b : 0;
    dMax = Math.max(x0 + T.ht / Math.tan(rad(T.beta)) - dP, 0) + 0.01;
  }
  const q = +cargas.q || 0;
  const F = cargas.franja || {};
  const qf = +F.q || 0, a1 = (+F.a || 0) - dP, a2 = (+F.a || 0) + (+F.b || 0) - dP;
  const n = Math.max(2, Math.ceil((yTop - yBot) / paso) + 1);
  const dy = (yTop - yBot) / (n - 1);
  const cb = Math.cos(rad(beta)), sb = Math.sin(rad(beta));
  const nodos = [];
  let sv = 0, EhG = 0, EhQ = 0, EvG = 0, EvQ = 0, MyG = 0, MyQ = 0, prev = null;
  for (let i = 0; i < n; i++) {
    const y = yTop - i * dy;
    const z = G.Htot - y;                              // profundidad bajo la coronación
    if (i > 0) {
      const zm = z - dy / 2;
      const L = capa(ctx, zm);
      sv += ((G.Htot - zm) < ywT ? L.gs : L.g) * dy;
    }
    const zr = yTop - y;                               // bajo el arranque del plano
    const L = capa(ctx, z);
    const u = y < ywT ? GW * (ywT - y) : 0;
    const und = fase === 'CP' && L.dr === 'coh' && L.cu > 0;
    /* sobrecargas: el terreno de encima (permanente) y las variables */
    const phiR = und ? 0 : L.phi;
    const dqG = talud ? 0 : sobrecargaPerfil(perfil, dMax, gT, zr, phiR);
    let dqQ = q > 0 && zr > 0 ? q : 0;
    if (qf > 0 && a2 > 0) dqQ += qf * (rampa(zr, Math.max(a1, 0), phiR) - rampa(zr, a2, phiR));
    let pG, pT, pu;
    if (und) {
      const K2 = 2 * L.cu;
      pG = Math.max(sv + dqG - K2, 0);
      pT = Math.max(sv + dqG + dqQ - K2, 0);
      if (hip.optMin) { pG = Math.max(pG, 0.25 * (sv + dqG)); pT = Math.max(pT, pG); }
      pu = 0;
    } else {
      const K = hip.empuje === 'reposo'
        ? k0Suelo(L, 1 - Math.sin(rad(L.phi))) * (1 + Math.sin(rad(Math.min(beta, L.phi)))) : kaRankine(L.phi, beta);
      const svE = Math.max(sv - u, 0);
      const coh = hip.empuje === 'reposo' ? 0 : 2 * L.c * Math.sqrt(K);
      pG = Math.max(K * (svE + dqG) - coh, 0);
      pT = Math.max(K * (svE + dqG + dqQ) - coh, 0);
      if (hip.optMin && L.dr === 'coh') { pG = Math.max(pG, 0.25 * (svE + dqG)); pT = Math.max(pT, pG); }
      pu = u;
    }
    /* Rankine con talud: el empuje va paralelo a la superficie; el agua, horizontal */
    const fh = talud && hip.empuje !== 'reposo' ? cb : 1;
    const fv = talud && hip.empuje !== 'reposo' ? sb : 0;
    const nodo = { y, z, ehG: pG * fh + pu, ehQ: (pT - pG) * fh, evG: pG * fv, evQ: (pT - pG) * fv, u: pu };
    if (prev) {
      const m = (a, b) => (a + b) / 2 * dy;
      const ym = (prev.y + y) / 2;
      EhG += m(prev.ehG, nodo.ehG); EhQ += m(prev.ehQ, nodo.ehQ);
      EvG += m(prev.evG, nodo.evG); EvQ += m(prev.evQ, nodo.evQ);
      MyG += m(prev.ehG, nodo.ehG) * ym; MyQ += m(prev.ehQ, nodo.ehQ) * ym;
    }
    nodos.push(nodo);
    prev = nodo;
  }
  return { nodos, yTop, EhG, EhQ, EvG, EvQ, MyG, MyQ, beta };
}

/**
 * Resistencia de las tierras de delante, de la superficie (yF) a la cota yBot.
 * @param {'reposo'|'pasivo'|'reducido'|'ninguna'} modo
 * @returns {{E:number, M:number}}  E horizontal (hacia el trasdós), M respecto de y = 0
 */
export function resistenciaFrente(ctx, modo, yTop, yBot, fase, red = 0.5, paso = 0.01) {
  if (modo === 'ninguna' || !(yTop > yBot)) return { E: 0, M: 0 };
  const { G, agua } = ctx;
  const ywF = G.yF - agua.nfI;
  const n = Math.max(2, Math.ceil((yTop - yBot) / paso) + 1);
  const dy = (yTop - yBot) / (n - 1);
  let sv = 0, E = 0, M = 0, prev = null;
  for (let i = 0; i < n; i++) {
    const y = yTop - i * dy;
    if (i > 0) {
      const zm = G.Htot - (y + dy / 2);
      const L = capa(ctx, zm);
      sv += (y + dy / 2 < ywF ? L.gs : L.g) * dy;
    }
    const L = capa(ctx, G.Htot - y);
    const u = y < ywF ? GW * (ywF - y) : 0;
    const und = fase === 'CP' && L.dr === 'coh' && L.cu > 0;
    let p;
    if (und) p = modo === 'reposo' ? sv : sv + 2 * L.cu;
    else {
      const svE = Math.max(sv - u, 0);
      if (modo === 'reposo') p = k0Suelo(L, k0(L.phi)) * svE;
      else { const K = kpRankine(L.phi); p = K * svE + 2 * L.c * Math.sqrt(K); }
    }
    if (modo === 'reducido') p *= red;
    if (prev !== null) {
      const ym = y + dy / 2;
      E += (prev + p) / 2 * dy; M += (prev + p) / 2 * dy * ym;
    }
    prev = p;
  }
  return { E, M };
}
