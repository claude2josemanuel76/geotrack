/* ============================================================
   Estado límite de cortante de los elementos de acero (3.13.7)
   ------------------------------------------------------------
   La forma más sencilla que es correcta: el cortante de cálculo
   que ya sale del modelo (la pendiente de la ley de momentos de
   cálculo, o el del pórtico del anillo) frente a la resistencia a
   cortante de la sección, y la reducción del momento resistente
   cuando el cortante pasa de la mitad de esa resistencia.

   Resistencia, en la misma base que la flexión (σ = fy/γM):
     Vb,Rd = Av · fbv/fy · σ
   con
     fbv = fy/√3              si λw ≤ 0,83          (plástico, EN 1993-1-1 6.2.6)
     fbv = 0,48·fy/λw         si λw > 0,83          (abolladura, EN 1993-1-3 tabla 6.1,
                                                     alma sin rigidizar en el apoyo)
     λw  = 0,346 · (sw/t) · √(fy/E)                 (EN 1993-1-3 6.1.5)
   Para un alma robusta (laminados, la mayoría de tablestacas en
   caliente) λw ≤ 0,83 y queda la resistencia plástica; la fórmula
   de abolladura solo actúa en almas delgadas (conformadas en frío).

   Áreas de cortante:
     tablestaca   Av = tw·(h − tf) por alma (EN 1993-5 5.2.2(4)), y
                  Av/m = nAlmas·tw·(h − tf)·1000/b: una U (PU, GU, Larssen,
                  Omega) tiene dos almas por pila, las dos patas de la U; una
                  Z (AZ, Zeta), una. Las chapas y perfiles de forma dudosa, una,
                  del lado seguro. (3.13.11; hasta la 3.13.10, una en todas.)
                  El alma inclinada se toma a 60°: sw = (h − tf)/sen 60°.
     perfil I/H   Av = almas · (h − 2·tf) · tw  (η = 1, del lado seguro
                  frente a A − 2·b·tf + (tw + 2r)·tf de 6.2.6(3)).
     carril       Av = ea · (h − ep): el alma y la cabeza, sin el patín.

   Interacción (EN 1993-1-1 6.2.8(3) y (5), EN 1993-5 5.2.2(9)): si
   VEd > 0,5·Vb,Rd, el límite elástico se reduce a (1 − ρ)·fy SOLO EN
   EL ÁREA DE CORTANTE (el alma), con ρ = (2·VEd/Vb,Rd − 1)²; las alas
   siguen enteras. El momento resistente queda (1 − ρ·fAlma)·Mc,Rd,
   con fAlma la parte del módulo que aporta el alma:
     perfil I/H   almas·tw·hw³/(6·h) frente a Wy (módulo elástico del
                  alma, coherente con σ = M/W)
     tablestaca   tw·hw²/(4·sen α) por alma (el término ρ·Av²/(4·tw·sen α)
                  de EN 1993-5 5.2.2(9)), por metro, frente a W
     carril       ea·sw²/4 frente a W
   3.13.11: hasta la 3.13.10 se reducía la sección entera, (1 − ρ)·Mc,Rd,
   y un perfil mayor podía salir peor que uno menor (HEB 280 al 314 %
   con la HEB 260 al 106 %). Se comprueba punto a punto a lo largo de
   la ley, porque el momento y el cortante máximos no coinciden.
   ============================================================ */
import { TOL } from './tolerancia.js';                 // V13: solo el error numérico

const E_ACERO = 210000;              // MPa
const SEN_ALMA = Math.sin(Math.PI / 3);

/** fbv/fy para un alma de esbeltez sw/t con acero fy. */
export function factorAlma(sw, t, fy) {
  if (!(sw > 0) || !(t > 0)) return 1 / Math.sqrt(3);
  const lw = 0.346 * (sw / t) * Math.sqrt(fy / E_ACERO);
  return lw <= 0.83 ? 1 / Math.sqrt(3) : 0.48 / lw;
}

/**
 * Espesores de una tablestaca. Si el catálogo no los da, se estiman de W y h:
 * en una tablestaca laminada W ≈ k·t·h por metro, con k ≈ 450 mm en las Z y
 * 410 mm en las U (ajustado sobre las fichas de AZ, PU y GU), y el alma algo
 * más delgada que el ala (0,95·tf en las Z, 0,75·tf en las U y en las Z «N»).
 */
export function espesoresTablestaca(t) {
  if (t.tf > 0 && t.tw > 0) return { tf: t.tf, tw: t.tw, estimado: !!t.espesorEstimado };
  if (t.e > 0) return { tf: t.e, tw: t.e, estimado: false };
  const z = /AZ|Z/i.test(String(t.fam || t.serie || t.nom));
  const n = /N$/i.test(String(t.nom || '').trim());
  const tf = Math.min(25, Math.max(5, 1000 * t.W / ((z ? 450 : 410) * t.h)));
  const tw = tf * (z && !n ? 0.95 : 0.75);
  return { tf: Math.round(tf * 10) / 10, tw: Math.round(tw * 10) / 10, estimado: true };
}

/** Resistencia a cortante de una tablestaca, en kN por metro de pantalla. */
/** Almas por pila: 2 en las U, 1 en las Z y en lo demás (del lado seguro). */
export function almasTablestaca(t) {
  const txt = [t.fam, t.serie, t.nom].map(x => String(x || '')).join(' ');
  if (/\bA?Z|Zeta/i.test(txt)) return 1;
  return /\b(PU|GU|Larssen|Omega|U)\b|\bPU|\bGU/i.test(txt) ? 2 : 1;
}

export function vRdTablestaca(t, fy, sadm) {
  const { tf, tw, estimado } = espesoresTablestaca(t);
  const hw = Math.max(t.h - tf, 0.5 * t.h);
  const nAlmas = almasTablestaca(t);
  const Av = nAlmas * tw * hw * 1000 / t.b;                // mm²/m
  const k = factorAlma(hw / SEN_ALMA, tw, fy);
  /* módulo del alma por metro (mm³/m) frente a W (cm³/m) */
  const fAlma = Math.min(1, nAlmas * (tw * hw * hw / (4 * SEN_ALMA)) * (1000 / t.b) / (t.W * 1000)) || 1;
  return { VRd: Av * k * sadm / 1000, Av, tf, tw, estimado, fAlma, nAlmas,
           abolla: k < 1 / Math.sqrt(3) - 1e-9, k };
}

/** Resistencia a cortante de un elemento discreto (perfil I/H o carril), en kN por elemento. */
export function vRdElemento(c, fy, sadm) {
  let Av, estimado = false, sw, t, Walma;
  if (c.familia === 'carril') {
    const ea = c.ea > 0 ? c.ea : (estimado = true, 0.10 * c.h);
    const ep = c.ep > 0 ? c.ep : (estimado = true, 0.09 * c.h);
    Av = ea * (c.h - ep); sw = c.h - ep; t = ea;
    Walma = ea * sw * sw / 4;
  } else {
    const tw = c.tw > 0 ? c.tw : (estimado = true, 0.03 * c.h + 2);
    const tf = c.tf > 0 ? c.tf : (estimado = true, 0.05 * c.h + 3);
    const almas = c.almas > 0 ? c.almas : 1;
    sw = c.h - 2 * tf; t = tw;
    Av = almas * sw * tw;
    Walma = almas * tw * sw ** 3 / (6 * c.h);
  }
  const k = factorAlma(sw, t, fy);
  const W = c.Wy > 0 ? c.Wy : c.W;                                    // cm³
  const fAlma = W > 0 ? Math.min(1, Walma / (W * 1000)) : 1;
  /* fracción del área que es alma, para el axil de la viga (cm² → mm²) */
  const fArea = c.A > 0 ? Math.min(1, Av / (c.A * 100)) : 1;
  return { VRd: Av * k * sadm / 1000, Av, estimado, abolla: k < 1 / Math.sqrt(3) - 1e-9, k, fAlma, fArea };
}

/**
 * Comprobación a lo largo de la ley de cálculo (por metro o por elemento, según la
 * escala).
 * 3.13.9: el cortante es el que integra el propio modelo (E.Vs: en cada punto guardado,
 * el de mayor valor del tramo desde el anterior). La pendiente de la ley de momentos
 * guardada, que se usaba antes, es un promedio del tramo y se queda corta donde la
 * presión cambia deprisa; solo se usa si la ley no trae Vs.
 * Una ley vacía, con valores no finitos o mal ordenada no da un resultado favorable.
 * @param E      {zs, Ms, Vs?} de cálculo (kN·m/m, kN/m)
 * @param VRd    resistencia a cortante (misma unidad que escala·V)
 * @param MRd    momento resistente (misma unidad que escala·M)
 * @param escala 1 por metro; s (m) para un elemento discreto
 */
/**
 * GT3-01: uso de la interacción M–V (EN 1993-1-1 6.2.8) sin saltos. Es el mayor del cortante
 * (uV = VEd/VRd) y de la flexión con el límite elástico reducido en el alma, uM/(1 − ρ·f). Antes,
 * al llegar VEd a VRd el uso pasaba de golpe al del cortante solo (de 1,496 a 1,000). Con la
 * resistencia residual nula (1 − ρ·f ≤ 0) y momento presente, el uso es infinito.
 */
export function usoInteraccion(uV, uM, rhoF) {
  const resto = 1 - rhoF;
  const flex = uM <= 0 ? 0 : resto > 1e-12 ? uM / resto : Infinity;
  return Math.max(uV, flex);
}

export function comprobarLey(E, VRd, MRd, escala = 1, fAlma = 1) {
  /* GT3-02: listas o vectores tipados; un Vs presente pero con otra longitud o con valores no
     finitos es un dato inválido (antes se pasaba en silencio a la pendiente de M) */
  const lista = x => Array.isArray(x) || ArrayBuffer.isView(x);
  const zs = E && lista(E.zs) ? Array.from(E.zs) : [], Ms = E && lista(E.Ms) ? Array.from(E.Ms) : [];
  const traeVs = !!E && E.Vs != null;
  const Vs = traeVs && lista(E.Vs) ? Array.from(E.Vs) : null;
  const n = Math.min(zs.length, Ms.length);
  const valida = n >= 2 && zs.length === Ms.length && escala > 0 && VRd > 0 && isFinite(VRd) && MRd > 0
    && zs.every((z, i) => isFinite(z) && (i === 0 || z > zs[i - 1])) && Ms.every(isFinite)
    && (!traeVs || (Vs && Vs.length === Ms.length && Vs.every(isFinite)));
  if (!valida) return { VEd: NaN, zV: NaN, VRd, usoV: NaN, interaccion: null, cumple: false, noResuelto: true };
  let Vmax = 0, zV = 0, peor = null;
  for (let i = 1; i < n; i++) {
    const dz = zs[i] - zs[i - 1];
    const V = (Vs ? Math.abs(Vs[i]) : Math.abs((Ms[i] - Ms[i - 1]) / dz)) * escala;
    const M = Math.max(Math.abs(Ms[i]), Math.abs(Ms[i - 1])) * escala;
    if (V > Vmax) { Vmax = V; zV = (zs[i] + zs[i - 1]) / 2; }
    /* con VEd ≥ Vb,Rd la sección ya no cumple por cortante: ρ se acota en 1 y el uso de
       la interacción es el del cortante (sin esto, (1 − ρ) ≤ 0 daba usos absurdos) */
    const rho = V > 0.5 * VRd ? Math.min(1, (2 * V / VRd - 1) ** 2) : 0;
    const uso = rho <= 0 ? 0 : usoInteraccion(V / VRd, M / MRd, rho * fAlma);
    if (rho > 0 && (!peor || uso > peor.uso)) peor = { z: (zs[i] + zs[i - 1]) / 2, V, M, rho, uso };
  }
  const usoV = Vmax / VRd;
  const cumple = usoV <= TOL && (!peor || peor.uso <= TOL);
  return { VEd: Vmax, zV, VRd, usoV, interaccion: peor, cumple, exacto: !!Vs };
}

/**
 * Cortante en la viga de reparto del anillo, punto a punto: en cada nudo su cortante
 * (el mayor de las barras que llegan) y su tensión de flexión y de axil, con el límite
 * elástico reducido solo en el alma (fAlma para la flexión, fArea para el axil).
 * @param puntos [{V, sM, sN}] con V en kN y tensiones en MPa
 */
export function comprobarViga(v, puntos, fy, sadm) {
  const R = vRdElemento(v, fy, sadm);
  const VRd = Math.max(R.VRd, 1e-9);
  /* GT3-02: sin puntos, o con un cortante o una tensión no finitos, la comprobación no se ha
     hecho (antes una lista vacía cumplía y un V = NaN contaba como cero) */
  const fin = x => x == null || Number.isFinite(x);
  if (!Array.isArray(puntos) || !puntos.length || !(R.VRd > 0)
      || puntos.some(p => !p || !Number.isFinite(p.V) || !fin(p.sM) || !fin(p.sN)))
    return { ...R, VEd: NaN, usoV: NaN, rho: 0, usoMV: NaN, punto: null, cumple: false, noResuelto: true };
  let VEd = 0, peor = null;
  puntos.forEach(p => {
    const V = Math.abs(p.V);
    VEd = Math.max(VEd, V);
    const rho = V > 0.5 * VRd ? Math.min(1, (2 * V / VRd - 1) ** 2) : 0;
    if (rho <= 0) return;
    const sM = Math.abs(p.sM || 0), sN = Math.abs(p.sN || 0);
    /* GT3-01: el uso es el mayor del cortante y de la flexión con el límite reducido; con la
       resistencia residual nula (1 − ρ·f ≤ 0) y tensión presente, no cumple */
    const uM = sM <= 0 ? 0 : 1 - rho * R.fAlma > 1e-12 ? sM / (1 - rho * R.fAlma) / sadm : Infinity;
    const uN = sN <= 0 ? 0 : 1 - rho * R.fArea > 1e-12 ? sN / (1 - rho * R.fArea) / sadm : Infinity;
    const uso = Math.max(V / VRd, uM + uN);
    if (!peor || uso > peor.uso) peor = { ...p, V, rho, uso };
  });
  const usoV = VEd / VRd;
  const usoMV = peor ? peor.uso : 0;
  return { ...R, VEd, usoV, rho: peor ? peor.rho : 0, usoMV, punto: peor,
           cumple: VEd <= R.VRd * TOL && usoMV <= TOL };
}
