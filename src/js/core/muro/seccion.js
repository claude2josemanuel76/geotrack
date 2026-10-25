/* ============================================================
   HINCA Suite · Muros de hormigón · Secciones de hormigón armado
   ------------------------------------------------------------
   Por metro de ancho (b = 1000 mm). Código Estructural / EC2:
   · flexión simple con el diagrama rectangular (λ = 0,8, η = 1);
   · armadura mínima mecánica 0,26·fctm/fyk·b·d ≥ 0,0013·b·d;
   · cortante sin armadura transversal, con los valores del anejo
     nacional español (vmín = 0,075/γc·ξ^1,5·fck^0,5);
   · abertura de fisura por el método del apartado 7.3.4.
   Unidades de entrada: kN·m/m, kN/m, mm, MPa.
   ============================================================ */
import { DIAMETROS, SEPARACIONES, areaPorMetro, ES, GAMMA_C } from './materiales.js';

const B = 1000;                                      // mm, un metro de ancho

/* Profundidad relativa límite x/d de la sección dúctil sin armadura de compresión
   (εcu = 3,5 ‰ y εyd del acero): con B500S, 0,617. */
export const xdLimite = A => 3.5 / (3.5 + A.fyd / ES * 1000);

/**
 * Armadura de tracción necesaria para un momento de cálculo Md.
 * @returns {{As:number, mu:number, xd:number, ok:boolean}}  As en mm²/m
 */
export function armaduraFlexion(Md, d, H, A) {
  if (!(Md > 0)) return { As: 0, mu: 0, xd: 0, ok: true };
  const mu = Md * 1e6 / (B * d * d * H.fcd);
  const omegaLim = 0.8 * xdLimite(A);
  const muLim = omegaLim * (1 - omegaLim / 2);
  if (mu > muLim) return { As: Infinity, mu, xd: Infinity, ok: false };
  const omega = 1 - Math.sqrt(1 - 2 * mu);
  return { As: omega * B * d * H.fcd / A.fyd, mu, xd: omega / 0.8, ok: true };
}

/** Momento último de una sección con As (mm²/m) a canto útil d. */
export function momentoUltimo(As, d, H, A) {
  const x = As * A.fyd / (0.8 * B * H.fcd);
  return As * A.fyd * (d - 0.4 * x) / 1e6;           // kN·m/m
}

/** Armadura mínima mecánica a tracción por flexión (EC2 9.2.1.1). */
export const minimaMecanica = (d, H, A) => Math.max(0.26 * H.fctm / A.fyk, 0.0013) * B * d;

/**
 * Cortante resistido sin armadura transversal (EC2 6.2.2, anejo nacional).
 * @param {number} As  armadura longitudinal de tracción anclada (mm²/m)
 * @returns {number} kN/m
 */
export function cortanteSinArmadura(d, As, H, sigmaCp = 0) {
  const xi = Math.min(1 + Math.sqrt(200 / d), 2);
  const rho = Math.min(As / (B * d), 0.02);
  const v = 0.18 / GAMMA_C * xi * Math.pow(100 * rho * H.fck, 1 / 3) + 0.15 * sigmaCp;
  const vmin = 0.075 / GAMMA_C * Math.pow(xi, 1.5) * Math.sqrt(H.fck) + 0.15 * sigmaCp;
  return Math.max(v, vmin) * B * d / 1000;
}

/**
 * Abertura de fisura característica (EC2 7.3.4) en flexión simple.
 * @param {number} Mqp  momento en combinación casi permanente (kN·m/m)
 * @param {number} h    canto total (mm)
 * @param {number} d    canto útil (mm)
 * @param {number} c    recubrimiento de la barra traccionada (mm)
 * @param {number} phi  diámetro (mm)
 * @param {number} s    separación (cm)
 * @returns {{wk:number, sigmaS:number, x:number}}
 */
export function aberturaFisura(Mqp, h, d, c, phi, s, H) {
  const As = areaPorMetro(phi, s);
  if (!(Mqp > 0) || !(As > 0)) return { wk: 0, sigmaS: 0, x: 0 };
  /* sección fisurada, comportamiento elástico; αe con el módulo a largo plazo
     (fluencia φ ≈ 2), como es habitual para cargas casi permanentes */
  const alfa = ES / (H.Ecm / 3);
  const n = alfa * As;
  const x = (-n + Math.sqrt(n * n + 2 * B * n * d)) / B;
  const z = d - x / 3;
  const sigmaS = Mqp * 1e6 / (As * z);
  const hcef = Math.min(2.5 * (h - d), (h - x) / 3, h / 2);
  const rhoEf = As / (B * hcef);
  const kt = 0.4, alfaE = ES / H.Ecm;
  const eps = Math.max((sigmaS - kt * H.fctm / rhoEf * (1 + alfaE * rhoEf)) / ES, 0.6 * sigmaS / ES);
  const sr = s * 10 <= 5 * (c + phi / 2)
    ? 3.4 * c + 0.8 * 0.5 * 0.425 * phi / rhoEf
    : 1.3 * (h - x);
  return { wk: sr * eps, sigmaS, x };
}

/**
 * Elige un emparrillado (φ, s) por metro que cubra As y, si se pide, la fisura.
 * Gana el de menos acero; a igualdad, el más separado (menos barras que atar).
 * @param {number} AsNec   mm²/m
 * @param {{diametros?: number[], separaciones?: number[], sMax?: number, fisura?: (phi, s) => boolean}} o
 * @returns {{phi:number, s:number, As:number}|null}
 */
export function elegirBarras(AsNec, o = {}) {
  const phis = (o.diametros && o.diametros.length ? o.diametros : DIAMETROS).slice().sort((a, b) => a - b);
  const seps = (o.separaciones || SEPARACIONES).filter(s => s <= (o.sMax || 30));
  let mejor = null;
  for (const phi of phis) {
    for (const s of seps) {
      if (s * 10 - phi < 20) continue;                 // hueco libre entre barras ≥ 20 mm
      const As = areaPorMetro(phi, s);
      if (As < AsNec) continue;
      if (o.fisura && !o.fisura(phi, s)) continue;
      const peso = As + (s < 15 ? 0.04 * As : 0);    // las mallas muy densas se castigan un poco
      if (!mejor || peso < mejor.peso - 1e-9 || (Math.abs(peso - mejor.peso) < 1e-9 && s > mejor.s)) {
        mejor = { phi, s, As, peso };
      }
    }
  }
  if (!mejor) return null;
  const { peso, ...r } = mejor;
  return r;
}

export const textoBarras = b => (b ? `Ø${b.phi} c/${String(b.s).replace('.', ',')}` : '—');
