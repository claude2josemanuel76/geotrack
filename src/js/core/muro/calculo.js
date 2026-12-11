/* ============================================================
   HINCA Suite · Muros de hormigón · Cálculo completo
   ------------------------------------------------------------
   Para una geometría: estabilidad (vuelco, deslizamiento,
   excentricidad, hundimiento y global), armado del alzado y de la
   zapata, mediciones y la lista de comprobaciones. Con el modo
   automático, antes se buscan las dimensiones (dimensionado.js).
   ============================================================ */
import { lector, avisosSustitucion } from '../valores.js';
import { RECUBRIMIENTO_FIJO } from '../durabilidad.js';
import { coeficientesMuro } from '../coeficientes.js';
import { hormigon, acero, ambiente } from './materiales.js';
import { geometria } from './modelo.js';
import { estabilidadMuro } from './estabilidad.js';
import { armarMuro, medirMuro } from './armado.js';
import { estabilidadGlobalMuro } from './global.js';
import { dimensionarMuro } from './dimensionado.js';
import { abajo, arriba, pareja, minimo, noFinito } from '../formato.js';
import { nfDe } from '../agua.js';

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
  const sust = [], v = lector(sust);                                  // GT-17
  if (n.marco === 'man') {
    return { ref: 'Criterios del redactor', vuelco: v(n.vuelco, 2, 'vuelco'), desliz: v(n.desliz, 1.5, 'desliz'),
             hund: v(n.hund, 3, 'hund'), glo: v(n.glo, 1.8, 'glo'), gG: v(n.gG, 1.35, 'gG'), gQ: v(n.gQ, 1.5, 'gQ'),
             excentricidad: v(n.excentricidad, 6, 'excentricidad'), armado: 'Coeficientes del redactor', sustituciones: sust };
  }
  const A = ARMADO_CTE[n.armado] || ARMADO_CTE.cte;
  return { ref: 'CTE DB SE-C, tabla 2.1 · situación persistente', vuelco: 2.0, desliz: 1.5, hund: 3.0,
           glo: 1.8, gG: A.gG, gQ: A.gQ, excentricidad: v(n.excentricidad, 6, 'excentricidad'), armado: A.nom, sustituciones: sust };
}

/** El contexto de cálculo que usan empujes, estabilidad y armado. */
export function contextoMuro(m, G) {
  const H = hormigon(m.material.hormigon), A = acero(m.material.acero), amb = ambiente(m.material.ambiente);
  const sustM = [], lee = lector(sustM);                               // GT-17
  return {
    G, estratos: m.estratos, agua: { nfT: nfDe(m, 'nfT'), nfI: nfDe(m, 'nfI') },
    cargas: m.cargas, hip: m.hip,
    mat: { H, A, amb, rec: RECUBRIMIENTO_FIJO, recZ: RECUBRIMIENTO_FIJO,   // R27: 50 mm siempre
           diametros: m.material.diametros, peso: lee(m.material.peso, 25, 'material.peso'), sustituciones: sustM },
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

const f1 = x => (isFinite(x) ? x.toFixed(1).replace('.', ',') : noFinito(x));   // GT2-39
const f2 = x => (isFinite(x) ? x.toFixed(2).replace('.', ',') : noFinito(x));   // GT2-39

/** Cálculo completo del muro. */
/* Las dos alternativas a una zapata que crece por el deslizamiento. */
function alternativasDeslizamiento(m, G) {
  const out = [];
  const ahorro = B => `${Math.round(100 * (1 - B / G.B))} %`;
  const g = m.geom;
  if (!(g.diente && g.diente.usar)) {
    let mejor = null;
    for (const pos of ['alzado', 'talon']) {
      const b = Math.max(0.30, Math.round(G.tb * 20) / 20), h = Math.max(0.30, Math.round(G.hz * 20) / 20);
      const m2 = { ...m, geom: { ...g, diente: { usar: true, b, h, pos } } };
      const R2 = calcularMuro(m2, { sinAlternativas: true });
      if (R2.ok && R2.G && R2.G.B < G.B - 0.10 && (!mejor || R2.G.B < mejor.B)) mejor = { tipo: 'diente', B: R2.G.B, diente: m2.geom.diente };
    }
    if (mejor) {
      const d = mejor.diente;
      mejor.texto = `Con un diente de ${f2(d.b)} × ${f2(d.h)} m ${d.pos === 'alzado' ? 'bajo el alzado' : 'en el extremo del talón'} `
        + `la zapata bajaría a B = ${f2(mejor.B)} m (${ahorro(mejor.B)} menos).`;
      out.push(mejor);
    }
  }
  if (m.hip.empuje === 'reposo') {
    const R2 = calcularMuro({ ...m, hip: { ...m.hip, empuje: 'activo' } }, { sinAlternativas: true });
    if (R2.ok && R2.G && R2.G.B < G.B - 0.10) {
      out.push({ tipo: 'activo', B: R2.G.B, texto: `El empuje en reposo es bastante mayor que el activo; si el muro puede girar `
        + `lo bastante (lo normal en un muro en voladizo), con empuje activo saldría B = ${f2(R2.G.B)} m (${ahorro(R2.G.B)} menos).` });
    }
  }
  return out;
}

export function calcularMuro(m, opciones = {}) {
  const EX = exigenciasMuro(m.normativa);
  const avisos = [...coeficientesMuro(m).avisos, ...avisosSustitucion(EX.sustituciones)];   // GT-02, GT-17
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
  const [vuF, vuE] = minimo(V.vuelco.FS, EX.vuelco, V.vuelco.ok);
  comp.push({ g: 'estabilidad', c: 'Vuelco alrededor de la puntera', ok: V.vuelco.ok,
    v: `FS = ${vuF} · Mest ${f1(V.vuelco.Mstb)} / Mvol ${f1(V.vuelco.Mdst)} kN·m/m`, e: '≥ ' + vuE });
  const Dd = V.desliz.diente;
  const [deF, deE] = minimo(V.desliz.FS, EX.desliz, V.desliz.ok);
  comp.push({ g: 'estabilidad', ok: V.desliz.ok, e: '≥ ' + deE,
    c: Dd ? 'Deslizamiento con diente (CTE, figura 6.15)' : 'Deslizamiento por la base',
    v: Dd && !isFinite(V.desliz.FS)
      ? `el muro no puede subir por el plano de la puntera al pie del diente (α = ${f1(Dd.alfa)}°)`
      : `FS = ${deF} · resiste ${f1(V.desliz.R)} frente a ${f1(V.desliz.H)} kN/m`
        + (Dd && !Dd.enPunta ? ` · plano a ${f1(Dd.alfa)}°` : '') });
  if (Dd && !isFinite(V.desliz.FS)) {
    avisos.push(`El plano de la puntera al pie del diente sale a ${f1(Dd.alfa)}° y el muro no puede deslizar `
      + 'subiendo por él, así que el CTE (figura 6.15) da el deslizamiento por resuelto. Sin contar el diente, '
      + `por la cara inferior de la zapata, el coeficiente sería ${f2(V.desliz.sinDiente.FS)}.`);
  }
  const [eT, eLT] = pareja(Math.abs(V.base.e), V.base.eLim, V.base.okExc);
  comp.push({ g: 'estabilidad', c: 'Excentricidad de la resultante', ok: V.base.okExc,
    v: `e = ${eT} m · límite B/${EX.excentricidad} = ${eLT} m`, e: 'dentro del límite' });
  if (V.hund.modo === 'admisible') {
    comp.push({ g: 'estabilidad', c: 'Tensión sobre el terreno', ok: V.hund.ok,
      v: `σmáx ${arriba(V.hund.smax, 1)} y σmed ${arriba(V.hund.sigmaMed, 1)} kPa · σadm ${f1(V.hund.sadm)} kPa`,
      e: 'σmed ≤ σadm · σmáx ≤ 1,25·σadm' });
  } else {
    const [hF, hE] = minimo(V.hund.FS, EX.hund, V.hund.ok);
    comp.push({ g: 'estabilidad', c: 'Hundimiento del cimiento', ok: V.hund.ok,
      v: `FS = ${hF} · qh ${f1(V.hund.qh)} frente a ${f1(V.hund.sigmaRef)} kPa en B* = ${f2(V.hund.Bs)} m`,
      e: '≥ ' + hE });
  }
  /* GT-06: un pésimo con círculos sin converger por debajo no se da por bueno */
  /* GT-14: el pésimo en el borde del dominio ampliado no se da por bueno */
  /* GT2-27: una situación sin círculo válido deja la global sin resolver, aunque otra lo tenga */
  if (glob && glob.sinCirculo && glob.sinCirculo.length) comp.push({ g: 'global', c: 'Estabilidad global (Bishop)', ok: false, noResuelto: true,
    v: 'sin círculo válido en ' + glob.sinCirculo.join(', ') + (glob.porFase.some(x => x.FS != null) ? ' (en '
      + glob.porFase.filter(x => x.FS != null).map(x => x.fase + ' FS = ' + abajo(x.FS)).join(', ') + ')' : ''),
    e: '≥ ' + String(EX.glo).replace('.', ','), n: 'Una situación sin resultado no se puede dar por buena' });
  else if (glob && glob.enBorde) comp.push({ g: 'global', c: 'Estabilidad global (Bishop)', ok: false, noResuelto: true,
    v: `No fiable: el pésimo (FS ${f2(glob.FS)}) sigue en el borde de la zona de búsqueda ampliada`, e: '≥ ' + f2(EX.glo) });
  else if (glob && glob.fiable === false) comp.push({ g: 'global', c: 'Estabilidad global (Bishop)', ok: false, noResuelto: true,
    v: `No fiable: ${glob.noConv} círculos sin converger, alguno con FS estimado ${f2(glob.minNoConv)} por debajo del pésimo`,
    e: '≥ ' + f2(EX.glo) });
  /* GT-26: fuera de [0,05, 30] la iteración no converge a un FS: se escribe la cota */
  else if (glob && glob.acotado === 'colapso') comp.push({ g: 'global', c: 'Estabilidad global (Bishop)', ok: false,
    v: 'FS < 0,05 (el círculo pésimo desliza)', e: '≥ ' + f2(EX.glo) });
  else if (glob && glob.acotado === 'alto') comp.push({ g: 'global', c: 'Estabilidad global (Bishop)', ok: EX.glo <= 30,
    v: 'FS > 30 (todos los círculos, muy estables)', e: '≥ ' + f2(EX.glo) });
  else if (glob) { const [gF, gE] = minimo(glob.FS, EX.glo);
    comp.push({ g: 'global', c: 'Estabilidad global (Bishop)', ok: glob.FS >= EX.glo, v: `FS = ${gF}`, e: '≥ ' + gE }); }
  /* GT-05: sin círculo válido la global queda sin resolver, y eso no es cumplir */
  else comp.push({ g: 'global', c: 'Estabilidad global (Bishop)', ok: false, noResuelto: true,
    v: 'No resuelta: ningún círculo válido y convergido bajo el muro', e: '≥ ' + f2(EX.glo) });
  arm.comp.forEach(x => comp.push(x));

  if (dims && dims.globalSinResolver) {
    avisos.push('La estabilidad global no llega a lo exigido y ensanchar la zapata no la arregla: el círculo pésimo '
      + 'pasa por el terreno, no por el muro. Hay que mejorar el terreno, rebajar el talud o drenar.');
  }
  /* Si en automático manda el deslizamiento, se dimensiona aparte con diente y, si el
     empuje es en reposo, con empuje activo: son las dos causas habituales de una
     zapata ancha, y el redactor decide con los números delante. */
  if (dims && dims.ok && dims.gobierna === 'deslizamiento' && !opciones.sinAlternativas) {
    dims.alternativas2 = alternativasDeslizamiento(m, G);
  }
  const alt2 = (dims && dims.alternativas2) || [];
  if (G.B > 1.2 * G.Htot || alt2.length) {
    const desliz = V.desliz.FS / EX.desliz <= Math.min(V.vuelco.FS / EX.vuelco, 1.15) || alt2.length;
    avisos.push((G.B > 1.2 * G.Htot ? `La zapata sale muy ancha (B = ${f2(G.B)} m, ${f1(G.B / G.Htot)} veces la altura). ` : '')
      + (desliz
        ? 'Manda el deslizamiento, con δ = ' + f2(+m.hip.deltaBase) + '·φ′ en la base (CTE 6.3.3.2.3) y sin el pasivo de delante. '
          + (alt2.length ? alt2.map(a => a.texto).join(' ') : 'Un diente bajo la zapata la reduciría.')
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
  avisos.push(...avisosSustitucion(ctx.mat.sustituciones));   // GT-17: material

  return {
    modelo: m, EX, G, dims, V, arm, glob, med, comp, avisos,
    /* R30 (decisión del redactor, 2026-12-10): el estado de servicio (fisuración) no limita la
       valoración final: las líneas els se informan y no cuentan */
    okEstabilidad: comp.filter(x => !x.els && (x.g === 'estabilidad' || x.g === 'global')).every(x => x.ok),
    okAlzado: comp.filter(x => !x.els && x.g === 'alzado').every(x => x.ok),
    okZapata: comp.filter(x => !x.els && x.g === 'zapata').every(x => x.ok),
    ok: comp.filter(x => !x.els).every(x => x.ok),
    okServicio: comp.filter(x => x.els).every(x => x.ok),
  };
}
