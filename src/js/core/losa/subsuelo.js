/* ============================================================
   HINCA Suite · Losas · Parámetros del terreno
   ------------------------------------------------------------
   El terreno bajo la losa se representa con el modelo de
   Winkler-Pasternak: C1 (kN/m³) es la rigidez frente a la flecha
   y C2 (kN/m) la de la capa de cortante que reparte la carga.
   Se pueden dar a mano, sustituir por un módulo de balasto, o
   sacarse del perfil geotécnico:

   1 · Profundidad de influencia H, por la teoría de la resistencia
       estructural: hasta donde el incremento de tensión bajo el
       centro de la losa (Steinbrenner, con la presión neta) supera
       m veces la tensión efectiva previa (m = 0,2 por defecto).
   2 · En esa profundidad, el modelo de Vlasov con la flecha
       decreciendo linealmente con la profundidad:
         C1 = (1/H²)·∫ Eoed dz          C2 = ∫ G·(1 − z/H)² dz
       con Eoed = E(1−ν)/((1+ν)(1−2ν)) y G = E/(2(1+ν)). Para un
       terreno uniforme quedan C1 = Eoed/H y C2 = G·H/3.

   Las profundidades de los estratos se miden desde la superficie
   del terreno; la base de la losa está a D bajo ella.
   ============================================================ */

export const GW = 9.81;

/** Estrato a la profundidad z (desde la superficie). */
export function estratoA(estratos, z) {
  let a = 0;
  for (const s of estratos) { if (z < a + (+s.e || 0)) return s; a += +s.e || 0; }
  return estratos[estratos.length - 1];
}

/**
 * Módulo de deformación (MPa) y Poisson de un estrato. Si no los trae, se
 * estiman: granulares por el golpeo, E ≈ 0,5·(N + 15) (Bowles); cohesivos
 * por la resistencia sin drenaje, E ≈ 0,3·cu.
 */
export function deformabilidad(s) {
  const E = +s.E, nu = +s.nu;
  const coh = s.dr === 'coh';
  let Ee = E > 0 ? E : null, est = false;
  if (!Ee) {
    est = true;
    if (coh && +s.cu > 0) Ee = Math.max(2, 0.3 * +s.cu);
    else if (+s.N > 0) Ee = Math.max(3, 0.5 * (+s.N + 15));
    else Ee = coh ? 8 : 15;
  }
  const n = nu > 0 && nu < 0.5 ? nu : (coh ? 0.35 : 0.30);
  return { E: Ee, nu: n, estimado: est || !(nu > 0 && nu < 0.5) };
}

/**
 * Tensión vertical bajo la esquina de un rectángulo B × L cargado con q, a la
 * profundidad z (Boussinesq integrado: Holl).
 */
export function tensionEsquina(q, B, L, z) {
  if (!(z > 0)) return q / 4;
  const R1 = Math.hypot(L, z), R2 = Math.hypot(B, z), R3 = Math.sqrt(L * L + B * B + z * z);
  return q / (2 * Math.PI) * (Math.atan(L * B / (z * R3)) + L * B * z / R3 * (1 / (R1 * R1) + 1 / (R2 * R2)));
}

/** Tensiones verticales previas (total y efectiva) a la profundidad z. */
export function tensionPrevia(estratos, nf, z) {
  const n = Math.max(1, Math.ceil(z / 0.05)), dz = z / n;
  let st = 0, u = 0;
  for (let k = 0; k < n; k++) {
    const zm = (k + 0.5) * dz, s = estratoA(estratos, zm);
    st += (zm > nf ? +s.gs || +s.g : +s.g) * dz;
  }
  if (z > nf) u = GW * (z - nf);
  return { total: st, efectiva: Math.max(st - u, 0) };
}

/**
 * Profundidad de influencia por la resistencia estructural.
 * @param {object} o  {q: presión media de contacto (kPa), Bx, By (m), D, estratos, nf, m}
 */
export function profundidadInfluencia(o) {
  const { q, Bx, By, D, estratos, nf } = o;
  const m = +o.m > 0 ? +o.m : 0.2;
  const qn = Math.max(q - tensionPrevia(estratos, nf, D).total, 0);
  const Hmax = Math.max(3 * Math.max(Bx, By), 10);
  if (!(qn > 0)) return { H: Math.max(1, 0.5 * Math.min(Bx, By)), qn, m, porMinimo: true };
  for (let z = 0.05; z <= Hmax; z += 0.05) {
    const ds = 4 * tensionEsquina(qn, Bx / 2, By / 2, z);
    if (ds <= m * tensionPrevia(estratos, nf, D + z).efectiva) return { H: Math.max(z, 1), qn, m, porMinimo: z < 1 };
  }
  return { H: Hmax, qn, m, porMaximo: true };
}

/**
 * C1 y C2 a partir del perfil.
 * @returns {{H, C1, C2, Emed, numed, estimados: string[], qn, m}}
 */
export function parametrosDelPerfil(o) {
  const inf = profundidadInfluencia(o);
  const { H } = inf;
  const n = Math.max(20, Math.ceil(H / 0.05)), dz = H / n;
  let C1 = 0, C2 = 0, Es = 0, ns = 0;
  const estimados = new Set();
  for (let k = 0; k < n; k++) {
    const z = (k + 0.5) * dz, s = estratoA(o.estratos, o.D + z);
    const d = deformabilidad(s);
    if (d.estimado) estimados.add(s.n);
    const E = d.E * 1000, nu = d.nu;                           // kPa
    const Eoed = E * (1 - nu) / ((1 + nu) * (1 - 2 * nu)), G = E / (2 * (1 + nu));
    C1 += Eoed / (H * H) * dz;
    C2 += G * (1 - z / H) ** 2 * dz;
    Es += d.E * dz; ns += nu * dz;
  }
  return { ...inf, C1, C2, Emed: Es / H, numed: ns / H, estimados: [...estimados] };
}

/* ============================================================
   Ensayo de carga con placa
   ------------------------------------------------------------
   De los módulos de deformación del ensayo (DIN 18134, UNE 103808),
   Ev = 1,5·r·Δσ/Δs, sale el módulo de balasto de la placa,
   kp = Ev/(1,5·r), y de él el de la losa con las conversiones del
   CTE DB SE-C, anejo E.5 (E.6 a E.10, generalizadas al diámetro de
   la placa), más la corrección de forma E.8.
   ============================================================ */

/** Categoría de explanada por el módulo del segundo ciclo (Norma 6.1-IC). */
export const EXPLANADAS = [['E3', 300], ['E2', 120], ['E1', 60]];
export const categoriaExplanada = Ev2 => (EXPLANADAS.find(([, v]) => Ev2 >= v - 1e-9) || [null])[0];

/**
 * Balasto de la losa a partir de un ensayo de placa.
 * @param {object} o  {Dp: diámetro de la placa (mm), Ev (MPa), granular, B, L (m, lados de la losa)}
 * @returns {{kp, ksB, ksBL}}  en kN/m³
 */
export function balastoDePlaca({ Dp, Ev, granular, B, L }) {
  const bp = (+Dp || 300) / 1000, r = bp / 2;
  const kp = Ev * 1000 / (1.5 * r);                            // kN/m³ (Ev en MPa)
  const b = Math.min(B, L), l = Math.max(B, L);
  const ksB = granular
    ? kp * ((b + 0.3) / (2 * b)) ** 2 / ((bp + 0.3) / (2 * bp)) ** 2   // E.7 y E.10
    : kp * bp / b;                                                       // E.6 y E.9
  return { kp, ksB, ksBL: ksB * (1 + b / (2 * l)) / 1.5 };              // E.8
}

/** Módulo de balasto de la losa a partir del de placa de 30 cm (k30, kN/m³). */
export function balastoDeLosa(k30, B, L, cohesivo) {
  return balastoDePlaca({ Dp: 300, Ev: k30 * 1.5 * 0.15 / 1000, granular: !cohesivo, B, L }).ksBL;
}

/* ============================================================
   Hundimiento de la losa (CTE DB SE-C, anejo F)
   ------------------------------------------------------------
   La losa entera como una cimentación directa B × L a la
   profundidad D, con el ancho equivalente de la excentricidad
   de la resultante y los coeficientes de forma (F.3 a F.5). Sin
   drenaje, en tensiones totales (F.1.1.2); con drenaje, en
   efectivas, con el peso bajo la base interpolado con el agua
   (F.16). Sin coeficientes de profundidad (F.1.1.1.1.3).
   ============================================================ */
export function hundimientoLosa({ estratos, D, nf, B, L, eB = 0, eL = 0, V }) {
  const Bs = Math.max(B - 2 * Math.abs(eB), 0.01), Ls = Math.max(L - 2 * Math.abs(eL), 0.01);
  const b = Math.min(Bs, Ls), l = Math.max(Bs, Ls);
  const s = estratoA(estratos, D + 0.01);
  const sigma = V / (b * l);
  const casos = [];
  /* sin drenaje, si el estrato de apoyo es cohesivo */
  if (s.dr === 'coh' && +s.cu > 0) {
    const q0 = tensionPrevia(estratos, nf, D).total;
    const sc = 1 + 0.2 * b / l;
    const qh = (2 + Math.PI) * +s.cu * sc + q0;
    casos.push({ fase: 'CP', qh, q0, sc, und: true, FS: qh / sigma });
  }
  /* con drenaje */
  {
    const f = (+s.phi || 0) * Math.PI / 180, c = +s.c || 0;
    const Nq = Math.exp(Math.PI * Math.tan(f)) * Math.tan(Math.PI / 4 + f / 2) ** 2;
    const Nc = f > 0 ? (Nq - 1) / Math.tan(f) : 2 + Math.PI;
    const Ng = 1.5 * (Nq - 1) * Math.tan(f);
    const q0 = tensionPrevia(estratos, nf, D).efectiva;
    const gSum = (+s.gs || +s.g) - GW, z = nf - D;                       // agua bajo la base
    const gamma = z <= 0 ? gSum : z >= b ? +s.g : gSum + (z / b) * (+s.g - gSum);
    const sc = 1 + 0.2 * b / l, sq = 1 + 1.5 * Math.tan(f) * b / l, sg = 1 - 0.3 * b / l;
    const qh = c * Nc * sc + q0 * Nq * sq + 0.5 * b * gamma * Ng * sg;
    casos.push({ fase: 'LP', qh, q0, gamma, Nq, Nc, Ng, sc, sq, sg, und: false, FS: qh / sigma });
  }
  const peor = casos.reduce((a, c2) => (c2.FS < a.FS ? c2 : a));
  return { ...peor, casos, Bs: b, Ls: l, sigma, estrato: s.n };
}
