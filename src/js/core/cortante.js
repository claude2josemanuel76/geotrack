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
     tablestaca   Av = tw·(h − tf) por alma, un alma por cada ancho b
                  de pila (EN 1993-5 5.2.2(4)): Av/m = tw·(h − tf)·1000/b.
                  El alma inclinada se toma a 60°: sw = (h − tf)/sen 60°.
     perfil I/H   Av = almas · (h − 2·tf) · tw  (η = 1, del lado seguro
                  frente a A − 2·b·tf + (tw + 2r)·tf de 6.2.6(3)).
     carril       Av = ea · (h − ep): el alma y la cabeza, sin el patín.

   Interacción (EN 1993-1-1 6.2.8, EN 1993-5 5.2.2(9)): si VEd >
   0,5·Vb,Rd, el momento resistente se reduce a (1 − ρ)·Mc,Rd con
   ρ = (2·VEd/Vb,Rd − 1)². Se comprueba punto a punto a lo largo de
   la ley, porque el momento y el cortante máximos no coinciden.
   ============================================================ */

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
export function vRdTablestaca(t, fy, sadm) {
  const { tf, tw, estimado } = espesoresTablestaca(t);
  const hw = Math.max(t.h - tf, 0.5 * t.h);
  const Av = tw * hw * 1000 / t.b;                         // mm²/m
  const k = factorAlma(hw / SEN_ALMA, tw, fy);
  return { VRd: Av * k * sadm / 1000, Av, tf, tw, estimado,
           abolla: k < 1 / Math.sqrt(3) - 1e-9, k };
}

/** Resistencia a cortante de un elemento discreto (perfil I/H o carril), en kN por elemento. */
export function vRdElemento(c, fy, sadm) {
  let Av, estimado = false, sw, t;
  if (c.familia === 'carril') {
    const ea = c.ea > 0 ? c.ea : (estimado = true, 0.10 * c.h);
    const ep = c.ep > 0 ? c.ep : (estimado = true, 0.09 * c.h);
    Av = ea * (c.h - ep); sw = c.h - ep; t = ea;
  } else {
    const tw = c.tw > 0 ? c.tw : (estimado = true, 0.03 * c.h + 2);
    const tf = c.tf > 0 ? c.tf : (estimado = true, 0.05 * c.h + 3);
    const almas = c.almas > 0 ? c.almas : 1;
    sw = c.h - 2 * tf; t = tw;
    Av = almas * sw * tw;
  }
  const k = factorAlma(sw, t, fy);
  return { VRd: Av * k * sadm / 1000, Av, estimado, abolla: k < 1 / Math.sqrt(3) - 1e-9, k };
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
export function comprobarLey(E, VRd, MRd, escala = 1) {
  const zs = (E && E.zs) || [], Ms = (E && E.Ms) || [];
  const Vs = E && Array.isArray(E.Vs) && E.Vs.length === Ms.length ? E.Vs : null;
  const n = Math.min(zs.length, Ms.length);
  const valida = n >= 2 && zs.length === Ms.length && escala > 0 && VRd > 0 && isFinite(VRd) && MRd > 0
    && zs.every((z, i) => isFinite(z) && (i === 0 || z > zs[i - 1])) && Ms.every(isFinite) && (!Vs || Vs.every(isFinite));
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
    const uso = rho <= 0 ? 0 : V >= VRd ? V / VRd : M / ((1 - rho) * MRd);
    if (rho > 0 && (!peor || uso > peor.uso)) peor = { z: (zs[i] + zs[i - 1]) / 2, V, M, rho, uso };
  }
  const usoV = Vmax / VRd;
  const cumple = usoV <= 1.001 && (!peor || peor.uso <= 1.001);
  return { VEd: Vmax, zV, VRd, usoV, interaccion: peor, cumple, exacto: !!Vs };
}

/** Cortante en la viga de reparto del anillo: el mayor del pórtico frente a Vb,Rd. */
export function comprobarViga(v, VEd, fy, sadm, s) {
  const R = vRdElemento(v, fy, sadm);
  const usoV = VEd / Math.max(R.VRd, 1e-9);
  const rho = VEd > 0.5 * R.VRd ? Math.min(1, (2 * usoV - 1) ** 2) : 0;
  /* del lado seguro: la reducción se aplica a la tensión pésima del anillo; con
     VEd ≥ Vb,Rd manda el cortante (ρ acotado en 1, ver comprobarLey) */
  const usoMV = rho <= 0 ? 0 : usoV >= 1 ? usoV : s / ((1 - rho) * sadm);
  return { ...R, VEd, usoV, rho, usoMV,
           cumple: VEd <= R.VRd * 1.001 && usoMV <= 1.001 };
}
