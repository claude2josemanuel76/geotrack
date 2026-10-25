/* ============================================================
   HINCA Suite · Muros de hormigón · Cálculo completo
   ------------------------------------------------------------
   Para una geometría: estabilidad (vuelco, deslizamiento,
   excentricidad, hundimiento y global), armado del alzado y de la
   zapata, mediciones y la lista de comprobaciones. Con el modo
   automático, antes se buscan las dimensiones (dimensionado.js).
   ============================================================ */
import { hormigon, acero, ambiente } from './materiales.js';
import { geometria } from './modelo.js';
import { estabilidadMuro } from './estabilidad.js';
import { armarMuro, medirMuro } from './armado.js';
import { estabilidadGlobalMuro } from './global.js';
import { dimensionarMuro } from './dimensionado.js';

/* Coeficientes de las acciones en el armado con el marco CTE: la tabla 2.1
   da γE = 1,6 para la capacidad estructural (1,8 con control de ejecución
   reducido); el Código Estructural, 1,35·G + 1,5·Q. */
export const ARMADO_CTE = {
  cte: { gG: 1.6, gQ: 1.6, nom: 'CTE DB SE-C, tabla 2.1 · γE = 1,6 (control normal o intenso)' },
  cteReducido: { gG: 1.8, gQ: 1.8, nom: 'CTE DB SE-C, tabla 2.1 · γE = 1,8 (control reducido)' },
  ce: { gG: 1.35, gQ: 1.5, nom: 'Código Estructural · 1,35·G + 1,5·Q' },
};

/** Lo que se exige, según el marco elegido. */
export function exigenciasMuro(n = {}) {
  if (n.marco === 'man') {
    return { ref: 'Criterios del redactor', vuelco: +n.vuelco || 2, desliz: +n.desliz || 1.5,
             hund: +n.hund || 3, glo: +n.glo || 1.8, gG: +n.gG || 1.35, gQ: +n.gQ || 1.5,
             excentricidad: +n.excentricidad || 6, armado: 'Coeficientes del redactor' };
  }
  const A = ARMADO_CTE[n.armado] || ARMADO_CTE.cte;
  return { ref: 'CTE DB SE-C, tabla 2.1 · situación persistente', vuelco: 2.0, desliz: 1.5, hund: 3.0,
           glo: 1.8, gG: A.gG, gQ: A.gQ, excentricidad: +n.excentricidad || 6, armado: A.nom };
}

/** El contexto de cálculo que usan empujes, estabilidad y armado. */
export function contextoMuro(m, G) {
  const H = hormigon(m.material.hormigon), A = acero(m.material.acero), amb = ambiente(m.material.ambiente);
  return {
    G, estratos: m.estratos, agua: { nfT: +m.agua.nfT, nfI: +m.agua.nfI },
    cargas: m.cargas, hip: m.hip,
    mat: { H, A, amb, rec: +m.material.rec || amb.rec, recZ: +m.material.recZ || 50,
           diametros: m.material.diametros, peso: +m.material.peso || 25 },
  };
}

export const fasesDe = m => (m.estratos.some(s => s.dr === 'coh' && s.cu > 0) ? ['CP', 'LP'] : ['LP']);

/**
 * Estabilidad de una geometría: la peor de las fases en cada comprobación.
 * @returns {{porFase: object[], vuelco, desliz, base, hund, ok}}
 */
export function verificarGeometria(m, G, EX, paso = 0.02) {
  const ctx = contextoMuro(m, G);
  const porFase = fasesDe(m).map(f => estabilidadMuro(ctx, f, EX, paso));
  const peor = (f) => porFase.reduce((a, b) => (f(b) < f(a) ? b : a));
  const v = peor(x => x.vuelco.FS), d = peor(x => x.desliz.FS);
  const b = peor(x => -Math.abs(x.base.e));
  let h;
  if (m.cimiento.modo === 'admisible') {
    /* la peor de las fases y de las disposiciones de la sobrecarga */
    const sadm = +m.cimiento.sadm;
    const util = b => Math.max(b.smax / (1.25 * sadm), b.sigmaMed / sadm);
    let peorU = null;
    porFase.forEach(pf => (pf.bases || [pf.base]).forEach(b => {
      if (!peorU || util(b) > peorU.u) peorU = { u: util(b), b, fase: pf.fase };
    }));
    h = { modo: 'admisible', sadm, smax: peorU.b.smax, sigmaMed: peorU.b.sigmaMed, util: peorU.u,
          ok: peorU.u <= 1 + 1e-9, fase: peorU.fase, conQ: peorU.b.conQ };
  } else {
    const pf = peor(x => x.hund.FS);
    h = { modo: 'analitico', ...pf.hund, ok: pf.hund.FS >= EX.hund, fase: pf.fase };
  }
  return {
    porFase, ctx,
    vuelco: { ...v.vuelco, fase: v.fase }, desliz: { ...d.desliz, fase: d.fase },
    base: { ...b.base, fase: b.fase }, hund: h,
    ok: v.vuelco.ok && d.desliz.ok && b.base.okExc && h.ok,
  };
}

const f1 = x => (isFinite(x) ? x.toFixed(1).replace('.', ',') : '∞');
const f2 = x => (isFinite(x) ? x.toFixed(2).replace('.', ',') : '∞');

/** Cálculo completo del muro. */
export function calcularMuro(m) {
  const EX = exigenciasMuro(m.normativa);
  const avisos = [];
  let dims = null, G;
  if (m.geom.modo === 'auto') {
    dims = dimensionarMuro(m, EX);
    if (!dims.ok) {
      avisos.push(dims.motivo);
      if (!dims.geom) return { modelo: m, EX, ok: false, avisos, dims };
    }
    G = geometria({ ...m.geom, ...dims.geom });
  } else {
    G = geometria(m.geom);
  }
  const V = verificarGeometria(m, G, EX, 0.01);
  const ctx = V.ctx;
  const arm = armarMuro(ctx, fasesDe(m), EX);
  const glob = estabilidadGlobalMuro(ctx, fasesDe(m));
  const med = medirMuro(G, arm, ctx.mat);

  const comp = [];
  comp.push({ g: 'estabilidad', c: 'Vuelco alrededor de la puntera', ok: V.vuelco.ok,
    v: `FS = ${f2(V.vuelco.FS)} · Mest ${f1(V.vuelco.Mstb)} / Mvol ${f1(V.vuelco.Mdst)} kN·m/m`, e: '≥ ' + f2(EX.vuelco) });
  const Dd = V.desliz.diente;
  comp.push({ g: 'estabilidad', ok: V.desliz.ok, e: '≥ ' + f2(EX.desliz),
    c: Dd ? 'Deslizamiento con diente (CTE, figura 6.15)' : 'Deslizamiento por la base',
    v: Dd && !isFinite(V.desliz.FS)
      ? `el muro no puede subir por el plano de la puntera al pie del diente (α = ${f1(Dd.alfa)}°)`
      : `FS = ${f2(V.desliz.FS)} · resiste ${f1(V.desliz.R)} frente a ${f1(V.desliz.H)} kN/m`
        + (Dd && !Dd.enPunta ? ` · plano a ${f1(Dd.alfa)}°` : '') });
  if (Dd && !isFinite(V.desliz.FS)) {
    avisos.push(`El plano de la puntera al pie del diente sale a ${f1(Dd.alfa)}° y el muro no puede deslizar `
      + 'subiendo por él, así que el CTE (figura 6.15) da el deslizamiento por resuelto. Sin contar el diente, '
      + `por la cara inferior de la zapata, el coeficiente sería ${f2(V.desliz.sinDiente.FS)}.`);
  }
  comp.push({ g: 'estabilidad', c: 'Excentricidad de la resultante', ok: V.base.okExc,
    v: `e = ${f2(Math.abs(V.base.e))} m · límite B/${EX.excentricidad} = ${f2(V.base.eLim)} m`, e: 'dentro del límite' });
  if (V.hund.modo === 'admisible') {
    comp.push({ g: 'estabilidad', c: 'Tensión sobre el terreno', ok: V.hund.ok,
      v: `σmáx ${f1(V.hund.smax)} y σmed ${f1(V.hund.sigmaMed)} kPa · σadm ${f1(V.hund.sadm)} kPa`,
      e: 'σmed ≤ σadm · σmáx ≤ 1,25·σadm' });
  } else {
    comp.push({ g: 'estabilidad', c: 'Hundimiento del cimiento', ok: V.hund.ok,
      v: `FS = ${f2(V.hund.FS)} · qh ${f1(V.hund.qh)} frente a ${f1(V.hund.sigmaRef)} kPa en B* = ${f2(V.hund.Bs)} m`,
      e: '≥ ' + f2(EX.hund) });
  }
  if (glob) comp.push({ g: 'global', c: 'Estabilidad global (Bishop)', ok: glob.FS >= EX.glo,
    v: `FS = ${f2(glob.FS)}`, e: '≥ ' + f2(EX.glo) });
  arm.comp.forEach(x => comp.push(x));

  if (dims && dims.globalSinResolver) {
    avisos.push('La estabilidad global no llega a lo exigido y ensanchar la zapata no la arregla: el círculo pésimo '
      + 'pasa por el terreno, no por el muro. Hay que mejorar el terreno, rebajar el talud o drenar.');
  }
  if (G.B > 1.2 * G.Htot) {
    avisos.push(`La zapata sale muy ancha (B = ${f2(G.B)} m, ${f1(G.B / G.Htot)} veces la altura). `
      + (V.desliz.FS / EX.desliz <= Math.min(V.vuelco.FS / EX.vuelco, 1.15)
        ? 'Manda el deslizamiento: un diente bajo la zapata o contar con la resistencia de las tierras de delante la reducirían.'
        : 'Revisa si otra plantilla aprovecha mejor el peso de las tierras.'));
  }
  if (G.terreno.forma !== 'horizontal' && G.terreno.beta > 0) {
    const flojos = m.estratos.filter(s => s.phi > 0 && s.phi <= G.terreno.beta);
    if (flojos.length) avisos.push(`El talud del trasdós (${G.terreno.beta}º) es más empinado que el rozamiento de `
      + `${flojos.map(s => s.n).join(', ')}: se ha calculado con β = φ − 1º y hay que revisar el talud aparte.`);
  }
  if (m.hip.empotramiento && m.cimiento.modo !== 'admisible' && G.yF < 2) {
    avisos.push('No se aplican los factores de profundidad del hundimiento: el CTE (F.1.1.1.1) no los '
      + `admite con menos de 2 m de tierras sobre la base (aquí ${f2(G.yF)} m).`);
  }
  arm.avisos.forEach(a => avisos.push(a));

  return {
    modelo: m, EX, G, dims, V, arm, glob, med, comp, avisos,
    okEstabilidad: comp.filter(x => x.g === 'estabilidad' || x.g === 'global').every(x => x.ok),
    okAlzado: comp.filter(x => x.g === 'alzado').every(x => x.ok),
    okZapata: comp.filter(x => x.g === 'zapata').every(x => x.ok),
    ok: comp.every(x => x.ok),
  };
}
