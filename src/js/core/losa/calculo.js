/* ============================================================
   HINCA Suite · Losas · Cálculo completo
   ------------------------------------------------------------
   1 · Malla, canto de cada elemento y parámetros del terreno.
   2 · Cargas por grupos: los pilares reparten en su sección su
       axil y sus momentos (con el del cortante por el semicanto);
       el agua por encima de la cara inferior empuja hacia arriba.
       Pilotes como muelles y muros con altura como vigas que
       rigidizan la losa. Tres combinaciones, cada una resuelta
       aparte (con el terreno sin tracciones no vale superponer):
       ELU para el armado y el punzonamiento; característica para
       tensiones, asientos, despegue y pilotes; casi permanente
       para la fisuración y la consolidación.
   3 · Comprobaciones, plano de armado y mediciones.
   ============================================================ */
import { lector, avisosSustitucion } from '../valores.js';
import { RECUBRIMIENTO_FIJO } from '../durabilidad.js';
import { hormigon, acero, ambiente, cuantiasMinimas } from '../muro/materiales.js';
import { cortanteSinArmadura } from '../muro/seccion.js';
import { ARMADO_CTE } from '../muro/calculo.js';
import { generarMalla, dentroDeLosa, areaLosa, cajaLosa, poligonoDe } from './malla.js';
import { calcularPlaca, sistemaPlaca, camposPlaca, localizar, esfuerzosEn, memoriaPlaca, LIMITE_MEMORIA_LOSA } from './placa.js';
import { parametrosDelPerfil, balastoDePlaca, categoriaExplanada, EXPLANADAS, estratoA,
         hundimientoLosa, GW } from './subsuelo.js';
import { woodArmer, armarLosa, punzonamiento, cantoUtil, CAPAS, ESQUEMAS } from './armado.js';
import { consolidacion } from './consolidacion.js';
import { planoArmado } from './plano.js';
import { plantaDe } from './planta.js';
import { envolventeTrafico, punzonamientoTrafico, wa4 } from './trafico.js';
import { abajo, arriba, pareja, minimo, noFinito } from '../formato.js';
import { nfDe } from '../agua.js';

const f1 = x => (isFinite(x) ? x.toFixed(1).replace('.', ',') : noFinito(x));   // GT2-39
const f2 = x => (isFinite(x) ? x.toFixed(2).replace('.', ',') : noFinito(x));   // GT2-39
const f0 = x => (isFinite(x) ? String(Math.round(x)) : noFinito(x));   // GT2-39
const rad = g => g * Math.PI / 180;

/** Lo que se exige y los coeficientes de las acciones. */
export function exigenciasLosa(n = {}) {
  const A = ARMADO_CTE[n.armado] || ARMADO_CTE.cte;
  const sust = [], v = lector(sust);                                  // GT-17
  return { gG: A.gG, gQ: A.gQ, armado: A.nom, sadm: v(n.sadm, 200, 'sadm'), psi2: v(n.psi2, 0.3, 'psi2', { cero: true, max: 1 }),
           distorsion: v(n.distorsion, 500, 'distorsion'), asiento: v(n.asiento, 50, 'asiento'), sustituciones: sust, picos: n.picos === 'pico' ? 'pico' : 'cara',
           simplificar: isFinite(+n.simplificar) && n.simplificar !== null && n.simplificar !== '' ? Math.max(+n.simplificar, 0) : 25,
           esquema: ESQUEMAS.includes(n.esquema) ? n.esquema : 'auto' };
}

/* Cantos que se prueban al calcularlo: de 0,30 a 2,50 m, de 5 en 5 cm. */
export const CANTOS = Array.from({ length: 45 }, (_, i) => Math.round((0.30 + 0.05 * i) * 100) / 100);

/** ¿Vale el canto? La estructura: flexión y fisura, cortante y punzonamiento (sin cercos, si se pide). */
export function cantoCumple(R, sinCercos) {
  const estructura = R.comp.filter(x => x.g === 'armado' || x.g === 'punzonamiento').every(x => x.ok);
  const cercos = [...R.punz, ...R.punzPilotes, ...R.punzRecrecidos, ...(R.punzRuedas || [])].some(z => !z.sinArmadura);
  return estructura && !(sinCercos && cercos);
}

/**
 * Cálculo completo de la losa. Con el canto «a calcular», el menor de CANTOS con el
 * que cumple la estructura: se empieza por el canto dado y se busca hacia arriba o
 * hacia abajo, con pasos que se duplican y luego a medias (con más canto todo
 * mejora). El terreno se comprueba después con ese canto, porque más canto no lo
 * arregla.
 */
/* GT3-06 (Auditoría VI): de dos comprobaciones de punzonamiento, la peor: la que no cumple (por
   cualquier causa, también la compresión en la cara) antes que la que cumple, y entre iguales la de
   menos margen. Antes mandaba solo el margen r y un fallo de cara quedaba tapado por otra posición. */
export function peorPunz(a, b) {
  if (!b) return true;
  if (!a) return false;
  if (!!a.ok !== !!b.ok) return !a.ok;
  return (a.r ?? Infinity) < (b.r ?? Infinity);
}

export function calcularLosa(m) {
  if (m.geom.canto !== 'calcular') return calcularConCanto(m);
  const sinCercos = m.geom.sinCercos !== false;
  /* las zonas de canto conservan lo que sobresalen (o lo que les falta) respecto del canto de partida */
  const h0 = +m.geom.h || 0.6;
  const conCanto = h => ({ ...m.geom, h, zonas: (m.geom.zonas || []).map(z =>
    ({ ...z, h: Math.max(Math.round((h + (+z.h - h0)) * 100) / 100, 0.25) })) });
  /* con tráfico, primero el canto sin él (que es más rápido de buscar) y desde ahí hacia arriba con
     el tráfico: los vehículos solo añaden carga, así que el canto no puede bajar */
  const conTrafico = !!(m.trafico && m.trafico.activo && (m.trafico.vehiculos || []).length);
  const n = CANTOS.length;
  const probados = [], hechos = new Map();
  const prueba = (i, trafico) => {
    const clave = i + (trafico ? 't' : '');
    if (hechos.has(clave)) return hechos.get(clave);
    const mi = { ...m, geom: conCanto(CANTOS[i]), ...(trafico ? {} : { trafico: { ...(m.trafico || {}), activo: false } }) };
    const R = calcularConCanto(mi);
    const r = { R, ok: cantoCumple(R, sinCercos) };
    probados.push({ h: CANTOS[i], ok: r.ok, trafico: !!trafico });
    hechos.set(clave, r);
    return r;
  };
  const ordenados = () => probados.slice().sort((a, b) => a.h - b.h || (a.trafico ? 1 : -1));
  const i0 = Math.min(Math.max(Math.round(((+m.geom.h || 0.6) - CANTOS[0]) / 0.05), 0), n - 1);
  /* el menor que vale sin el tráfico: lo, el mayor que se sabe que no vale (−1 si ninguno); hi, el menor que vale */
  let lo = -1, hi = -1;
  if (prueba(i0, false).ok) {
    hi = i0;
    for (let paso = 1; hi > 0; paso *= 2) {
      const j = Math.max(hi - paso, 0);
      if (prueba(j, false).ok) hi = j; else { lo = j; break; }
    }
  } else {
    lo = i0;
    for (let paso = 1; ; paso *= 2) {
      const j = Math.min(lo + paso, n - 1);
      if (prueba(j, false).ok) { hi = j; break; }
      lo = j;
      if (j === n - 1) break;
    }
  }
  const sinSolucion = (i, trafico) => {
    const Rf = prueba(i, trafico).R;
    Rf.avisos.push(`Ni con ${f2(CANTOS[n - 1])} m de canto cumple la estructura${trafico ? ' con el tráfico' : ''}`
      + `${sinCercos ? ' sin cercos de punzonamiento' : ''}: `
      + 'revisa las cargas, añade recrecidos bajo los pilares o admite armadura de punzonamiento.');
    Rf.canto = { modo: 'calcular', h: CANTOS[i], sinCercos, probados: ordenados(), ok: false };
    return Rf;
  };
  if (hi < 0) return sinSolucion(n - 1, false);
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (prueba(mid, false).ok) hi = mid; else lo = mid;
  }
  if (conTrafico) {
    /* con el tráfico, desde ese canto hacia arriba: a pasos que se duplican y luego a medias */
    let loT = hi - 1, hiT = -1;
    if (prueba(hi, true).ok) hiT = hi;
    else {
      loT = hi;
      for (let paso = 1; ; paso *= 2) {
        const j = Math.min(loT + paso, n - 1);
        if (prueba(j, true).ok) { hiT = j; break; }
        loT = j;
        if (j === n - 1) break;
      }
    }
    if (hiT < 0) return sinSolucion(n - 1, true);
    while (hiT - loT > 1) {
      const mid = (loT + hiT) >> 1;
      if (prueba(mid, true).ok) hiT = mid; else loT = mid;
    }
    hi = hiT;
  }
  const R = prueba(hi, conTrafico).R;
  R.canto = { modo: 'calcular', h: CANTOS[hi], sinCercos, probados: ordenados(), ok: true,
              zonas: (R.geom.zonas || []).map(z => z.h) };
  return R;
}

/**
 * Esquinas donde la placa tiene picos que no son reales: las entrantes del contorno y
 * de los huecos (más de media vuelta de losa alrededor) y las de las zonas de canto.
 * @returns {{x, y, tipo}[]}
 */
export function esquinasSingulares(g) {
  const out = [], visto = new Set();
  const añade = (x, y, tipo) => {
    const k = Math.round(x * 1000) + ',' + Math.round(y * 1000);
    if (!visto.has(k)) { visto.add(k); out.push({ x, y, tipo }); }
  };
  /* losa alrededor del punto: en ocho direcciones que no caen sobre los lados */
  const alrededor = (x, y) => {
    let n = 0;
    for (let k = 0; k < 8; k++) {
      const t = (k + 0.5) * Math.PI / 4;
      if (dentroDeLosa(g, x + 0.02 * Math.cos(t), y + 0.02 * Math.sin(t))) n++;
    }
    return n;
  };
  const esquinasDe = r => [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]].map(([x, y]) => [+x, +y]);
  const candidatos = [...(g.partes || []).flatMap(esquinasDe), ...(g.huecos || []).flatMap(esquinasDe),
                      ...(poligonoDe(g) || []).map(v => [v.x, v.y])];
  candidatos.forEach(([x, y]) => { if (alrededor(x, y) >= 5) añade(x, y, 'entrante'); });
  (g.zonas || []).forEach(z => esquinasDe(z).forEach(([x, y]) => { if (alrededor(x, y) >= 1) añade(x, y, 'zona'); }));
  return out;
}

const solape = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
const enRect = (r, x, y) => x > Math.min(r.x0, r.x1) && x < Math.max(r.x0, r.x1) && y > Math.min(r.y0, r.y1) && y < Math.max(r.y0, r.y1);

/** Canto en un punto de la planta: el de la última zona que lo contiene, o el general. */
export function cantoEn(geom, x, y) {
  let h = +geom.h;
  for (const z of geom.zonas || []) if (enRect(z, x, y)) h = +z.h;
  return h;
}

/** Fuerzas de un pilar en un grupo: axil y momentos, con el del cortante por el semicanto. */
export function fuerzasPilar(p, grupo, h) {
  return { P: +p[grupo] || 0,
           Mx: (+p['Mx' + grupo] || 0) + (+p['Hx' + grupo] || 0) * h / 2,
           My: (+p['My' + grupo] || 0) + (+p['Hy' + grupo] || 0) * h / 2 };
}

/**
 * Cargas de un grupo ('G' o 'Q') en la malla: uniformes por elemento y puntuales.
 * @param {Float64Array|null} pesoEl  peso propio de cada elemento (kPa), solo en G
 */
export function cargasDeGrupo(m, malla, grupo, pesoEl = null) {
  const c = m.cargas, g = plantaDe(m.geom);
  const uni = +((c.uniforme || {})[grupo]) || 0;
  const qe = Float64Array.from(malla.elementos.map((e, ie) => uni + (pesoEl ? pesoEl[ie] : 0)));
  for (const z of c.zonas || []) {
    const v = +z[grupo] || 0;
    if (!v) continue;
    malla.elementos.forEach((e, ie) => {
      const ox = solape(e.x0, e.x0 + e.a, Math.min(z.x0, z.x1), Math.max(z.x0, z.x1));
      const oy = solape(e.y0, e.y0 + e.b, Math.min(z.y0, z.y1), Math.max(z.y0, z.y1));
      if (ox > 0 && oy > 0) qe[ie] += v * ox * oy / (e.a * e.b);
    });
  }
  const puntos = [];
  let fuera = 0, fueraM = 0;
  /* GT2-33: la parte de una zona de carga que cae fuera de la losa (o en un hueco) */
  for (const z of c.zonas || []) {
    const v = +z[grupo] || 0;
    if (!v) continue;
    const Az = Math.abs(z.x1 - z.x0) * Math.abs(z.y1 - z.y0);
    let dentroZ = 0;
    malla.elementos.forEach(e => {
      const ox = solape(e.x0, e.x0 + e.a, Math.min(z.x0, z.x1), Math.max(z.x0, z.x1));
      const oy = solape(e.y0, e.y0 + e.b, Math.min(z.y0, z.y1), Math.max(z.y0, z.y1));
      if (ox > 0 && oy > 0) dentroZ += ox * oy * (e.frac ?? 1);
    });
    if (Az - dentroZ > 1e-6) fuera += v * (Az - dentroZ);
  }
  /* el pilar reparte en su sección el axil y, linealmente, los momentos */
  for (const [ip, p] of (c.pilares || []).entries()) {
    const F = fuerzasPilar(p, grupo, cantoEn(g, p.x, p.y));
    if (!F.P && !F.Mx && !F.My) continue;
    const n = 6, pts = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      pts.push({ x: p.x - p.bx / 2 + (i + 0.5) * p.bx / n, y: p.y - p.by / 2 + (j + 0.5) * p.by / n });
    }
    /* GT-07: si el pilar asoma por el borde, su carga entera (axil y momentos respecto de su
       centro) se reparte linealmente sobre la parte de la huella que queda dentro; solo se
       pierde, y bloquea, si su centro cae fuera de la losa */
    const dentro = pts.filter(q => dentroDeLosa(g, q.x, q.y));
    if (!dentro.length || !dentroDeLosa(g, p.x, p.y)) { fuera += Math.abs(F.P); fueraM += Math.abs(F.Mx) + Math.abs(F.My); continue; }
    const k = dentro.length;
    const xm = dentro.reduce((t, q) => t + q.x, 0) / k, ym = dentro.reduce((t, q) => t + q.y, 0) / k;
    let Sxx = 0, Syy = 0, Sxy = 0;
    for (const q of dentro) { Sxx += (q.x - xm) ** 2; Syy += (q.y - ym) ** 2; Sxy += (q.x - xm) * (q.y - ym); }
    const rx = F.Mx - F.P * (xm - p.x), ry = F.My - F.P * (ym - p.y);
    const det = Sxx * Syy - Sxy * Sxy;
    let bx = 0, by = 0;
    if (det > 1e-12) { bx = (rx * Syy - ry * Sxy) / det; by = (ry * Sxx - rx * Sxy) / det; }
    else if (Sxx > 1e-12) bx = rx / Sxx;
    else if (Syy > 1e-12) by = ry / Syy;
    for (const q of dentro) puntos.push({ x: q.x, y: q.y, P: F.P / k + bx * (q.x - xm) + by * (q.y - ym), pilar: ip });
  }
  for (const l of c.lineas || []) {
    const v = +l[grupo] || 0;
    if (!v) continue;
    const L = Math.hypot(l.x1 - l.x0, l.y1 - l.y0), ns = Math.max(2, Math.ceil(L / 0.1));
    for (let k = 0; k < ns; k++) {
      const t = (k + 0.5) / ns, x = l.x0 + t * (l.x1 - l.x0), y = l.y0 + t * (l.y1 - l.y0);
      if (dentroDeLosa(g, x, y)) puntos.push({ x, y, P: v * L / ns }); else fuera += v * L / ns;
    }
  }
  let total = puntos.reduce((s, p) => s + p.P, 0);
  malla.elementos.forEach((e, ie) => { total += qe[ie] * e.a * e.b * (e.frac ?? 1); });
  return { qe, puntos, total, fuera, fueraM };
}

/* Campos en los nodos (promedio de los elementos que concurren) y en el
   centro de cada elemento. */
export function campos(malla, sol) {
  return camposPlaca(malla, sol);
}

const extremos = (arr, nodos) => {
  let iMax = 0, iMin = 0;
  for (let i = 1; i < arr.length; i++) { if (arr[i] > arr[iMax]) iMax = i; if (arr[i] < arr[iMin]) iMin = i; }
  return { max: arr[iMax], min: arr[iMin], enMax: nodos[iMax], enMin: nodos[iMin] };
};

/* La distorsión angular pésima entre pilares vecinos (los que distan hasta 1,25
   veces el más cercano), con los asientos que se den. */
function distorsion(pil, w) {
  let dist = null;
  pil.forEach((a, i) => {
    const otros = pil.map((b, j) => ({ j, L: Math.hypot(b.x - a.x, b.y - a.y) })).filter(o => o.j !== i);
    if (!otros.length) return;
    const Lmin = Math.min(...otros.map(o => o.L));
    otros.filter(o => o.L <= 1.25 * Lmin + 1e-9).forEach(o => {
      const beta = Math.abs(w[i] - w[o.j]) / o.L;
      if (!dist || beta > dist.beta) dist = { beta, i, j: o.j, L: o.L };
    });
  });
  return dist;
}

/** Cálculo de la losa con el canto dado. */
function calcularConCanto(m, op = {}) {
  const EX = exigenciasLosa(m.normativa);
  const g = plantaDe(m.geom), h = +g.h, D0 = +g.D, nf = nfDe(m);
  const sustM = [], v = lector(sustM);                                // GT-17
  const mat = {
    H: hormigon(m.material.hormigon), A: acero(m.material.acero), amb: ambiente(m.material.ambiente),
    recInf: RECUBRIMIENTO_FIJO, recSup: RECUBRIMIENTO_FIJO,   // R27: 50 mm siempre
    diametros: m.material.diametros, peso: v(m.material.peso, 25, 'material.peso', { cero: true }),
    /* el coeficiente de Poisson 0 es legítimo: antes se cambiaba en silencio por 0,2 */
    nu: v(m.material.nu, 0.2, 'material.nu', { cero: true, max: 0.5 }),
    phiPunz: v(m.material.phiPunz, 10, 'material.phiPunz'),
  };
  const avisos = [...avisosSustitucion(EX.sustituciones), ...avisosSustitucion(sustM)];
  const S = m.subsuelo;
  const pilotes = (S.pilotes || []).filter(p => isFinite(+p.x) && isFinite(+p.y) && +p.K > 0)
    .map((p, i) => ({ i, x: +p.x, y: +p.y, D: v(p.D, 0.6, `pilote ${i + 1}.D`), K: +p.K, Radm: v(p.Radm, 0, `pilote ${i + 1}.Radm`, { cero: true }) }));
  avisos.push(...avisosSustitucion(sustM.filter(r => r.campo.startsWith('pilote'))));
  /* GT2-42: antes de mallar, una estimación con la rejilla regular de la caja (sin el afinado),
     que solo frena mallas desorbitadas (más de 4 veces el límite: en una planta en L o con huecos
     sobrestima); con la malla hecha, la de verdad decide. Si no cabe se dice, con la malla que cabría */
  const mallaPedida = Math.max(+g.malla || 0.5, 0.1), cj = cajaLosa(g);
  const rechazar = bytes => {
    const prop = Math.ceil(mallaPedida * Math.cbrt(bytes / LIMITE_MEMORIA_LOSA) * 20) / 20;
    const e = new Error(`La malla de ${f2(mallaPedida)} m en una losa de ${f2(cj.x1 - cj.x0)} × ${f2(cj.y1 - cj.y0)} m pediría unos `
      + `${(bytes / 1e9).toFixed(1).replace('.', ',')} GB de memoria y el límite es ${(LIMITE_MEMORIA_LOSA / 1e9).toFixed(1).replace('.', ',')} GB: `
      + `usa una malla de ${f2(prop)} m o mayor.`);
    e.codigo = 'MEMORIA'; e.mallaPropuesta = prop;
    throw e;
  };
  {
    const nx = Math.ceil((cj.x1 - cj.x0) / mallaPedida) + 1, ny = Math.ceil((cj.y1 - cj.y0) / mallaPedida) + 1;
    const cota = 3 * 8 * 4 * nx * ny * (4 * (Math.min(nx, ny) + 1) + 4);
    if (cota > 4 * LIMITE_MEMORIA_LOSA) rechazar(cota);
  }
  const malla = generarMalla(g, m.cargas, { pilotes });
  { const mem = memoriaPlaca(malla); if (mem.bytes > LIMITE_MEMORIA_LOSA) rechazar(mem.bytes); }
  const A = areaLosa(g), caja = cajaLosa(g);
  const pil = m.cargas.pilares || [];

  /* canto, rigidez a flexión, peso propio y subpresión de cada elemento: una zona
     más gruesa tiene la cara inferior más honda, con la superior a la cota general */
  const hEl = Float64Array.from(malla.elementos.map(e => cantoEn(g, e.x0 + e.a / 2, e.y0 + e.b / 2)));
  const Del = hEl.map(he => mat.H.Ecm * 1000 * he ** 3 / (12 * (1 - mat.nu ** 2)));    // kN·m
  const D = mat.H.Ecm * 1000 * h ** 3 / (12 * (1 - mat.nu ** 2));
  const uEl = hEl.map(he => GW * Math.max(D0 + (he - h) - nf, 0));
  const hNodo = new Float64Array(malla.nodos.length).fill(Infinity);
  malla.elementos.forEach((e, ie) => e.n.forEach(nd => { hNodo[nd] = Math.min(hNodo[nd], hEl[ie]); }));
  let Amalla = 0, volumen = 0, U = 0;
  malla.elementos.forEach((e, ie) => {
    const ae = e.a * e.b * (e.frac ?? 1);
    Amalla += ae; volumen += ae * hEl[ie]; U += ae * uEl[ie];
  });
  if (poligonoDe(g) && Math.abs(Amalla - A) > 0.02 * A) {
    avisos.push(`La malla cubre ${f1(Amalla)} m² de los ${f1(A)} m² de la planta: con lados inclinados, una malla más fina `
      + 'se ajusta mejor al contorno.');
  }

  /* cargas por grupo; el agua, con las permanentes y su mismo coeficiente */
  const cG = cargasDeGrupo(m, malla, 'G', Float64Array.from(hEl, he => mat.peso * he));
  const cQ = cargasDeGrupo(m, malla, 'Q');
  cG.totalBruto = cG.total;
  if (U > 0) {
    malla.elementos.forEach((e, ie) => { cG.qe[ie] -= uEl[ie]; });
    cG.total -= U;
  }
  if (Math.abs(cG.fuera + cQ.fuera) > 0.5) avisos.push(`Hay ${f0(cG.fuera + cQ.fuera)} kN de cargas fuera de la losa: no se han tenido en cuenta.`);
  /* GT2-33: una carga que no se ha podido aplicar (fuera de la losa, también un pilar solo
     con momento) no deja aprobar la losa como si se hubiera aplicado */
  const noRepresentadas = { P: Math.abs(cG.fuera) + Math.abs(cQ.fuera), M: (cG.fueraM || 0) + (cQ.fueraM || 0) };

  /* terreno */
  let sub;
  const Bx = caja.x1 - caja.x0, By = caja.y1 - caja.y0;
  if (S.modelo === 'c1c2') sub = { modelo: 'c1c2', C1: +S.C1, C2: +S.C2 || 0 };
  else if (S.modelo === 'balasto') sub = { modelo: 'balasto', C1: +S.k, C2: 0 };
  else if (S.modelo === 'placa') {
    /* ensayo de carga con placa: el balasto de la placa, llevado a la losa (CTE E.5) */
    const P = S.placa || {};
    const porCategoria = P.entrada === 'categoria';
    const Ev2 = porCategoria ? (EXPLANADAS.find(([c]) => c === P.categoria) || ['', 60])[1] : +P.Ev2 || null;
    const Ev1 = porCategoria ? Ev2 / 2.2 : +P.Ev1;
    const Ev = P.ciclo === 'Ev2' && Ev2 ? Ev2 : Ev1;
    const apoyo = estratoA(m.estratos, D0 + 0.01);
    const granular = P.terreno === 'granular' ? true : P.terreno === 'cohesivo' ? false : apoyo.dr !== 'coh';
    const k = balastoDePlaca({ Dp: +P.Dp || 300, Ev, granular, B: Bx, L: By });
    sub = { modelo: 'placa', C1: k.ksBL, C2: 0, ...k, Dp: +P.Dp || 300, Ev, Ev1, Ev2, ciclo: Ev === Ev2 ? 'Ev2' : 'Ev1',
            K: Ev1 && Ev2 ? Ev2 / Ev1 : null, categoria: Ev2 ? categoriaExplanada(Ev2) : null, porCategoria, granular,
            apoyo: apoyo.n };
    avisos.push('El balasto sale de un ensayo de placa pequeño frente a la losa: el CTE (E.5.9) recomienda contrastarlo '
      + 'con la deformabilidad del terreno en toda la zona de influencia, sobre todo si hay estratos blandos bajo el ensayado.');
  } else {
    const qCar = (cG.total + cQ.total) / A;
    sub = { modelo: 'perfil', ...parametrosDelPerfil({ q: qCar, Bx, By, D: D0, estratos: m.estratos, nf, m: +S.m }), qCar };
    if (sub.estimados.length) avisos.push(`Sin módulo de deformación en ${sub.estimados.join(', ')}: se ha estimado `
      + 'con el golpeo o la resistencia sin drenaje. Conviene tomarlo del estudio geotécnico.');
  }

  /* pilotes: un muelle en el nodo de su eje */
  const apoyos = [];
  pilotes.forEach(p => {
    let k = -1, dmin = Infinity;
    malla.nodos.forEach((nd, j) => { const d = Math.hypot(nd.x - p.x, nd.y - p.y); if (d < dmin) { dmin = d; k = j; } });
    if (k < 0 || dmin > 1e-3) { avisos.push(`El pilote ${p.i + 1} queda fuera de la losa: no se ha tenido en cuenta.`); return; }
    p.nodo = k; p.ap = apoyos.length;
    apoyos.push({ nodo: k, gdl: 0, k: p.K * 1000 });
  });

  /* muros con altura: vigas a lo largo de su línea */
  const vigas = [];
  (m.cargas.lineas || []).forEach((l, i) => {
    if (!(+l.hw > 0 && +l.t > 0)) return;
    const enX = Math.abs(l.y1 - l.y0) < 1e-6, enY = Math.abs(l.x1 - l.x0) < 1e-6;
    if (!enX && !enY) { avisos.push(`El muro M${i + 1} no es paralelo a los ejes: cuenta su carga, pero no su rigidez.`); return; }
    const a = enX ? Math.min(l.x0, l.x1) : Math.min(l.y0, l.y1), b = enX ? Math.max(l.x0, l.x1) : Math.max(l.y0, l.y1);
    const nodos = malla.nodos.map((nd, k) => ({ nd, k }))
      .filter(({ nd }) => (enX ? Math.abs(nd.y - l.y0) < 1e-6 && nd.x >= a - 1e-6 && nd.x <= b + 1e-6
                               : Math.abs(nd.x - l.x0) < 1e-6 && nd.y >= a - 1e-6 && nd.y <= b + 1e-6))
      .sort((p, q) => (enX ? p.nd.x - q.nd.x : p.nd.y - q.nd.y)).map(o => o.k);
    if (nodos.length >= 2) vigas.push({ nodos, giro: enX ? 1 : 2, EI: mat.H.Ecm * 1000 * +l.t * (+l.hw) ** 3 / 12, muro: i });
  });

  /* las tres combinaciones, con la misma rigidez: si la zona apoyada coincide,
     se factoriza una vez para las tres */
  const opPlaca = { D: (e, ie) => Del[ie], nu: mat.nu, C1: sub.C1, C2: sub.C2, apoyos, vigas,
                    sinTraccion: S.sinTraccion !== false, borde: S.borde !== false && sub.C2 > 0, maxIter: S.maxIter };
  const sistema = sistemaPlaca(malla, opPlaca);
  const combinar = (fG, fQ) => {
    const qe = cG.qe.map((v, i) => fG * v + fQ * cQ.qe[i]);
    const puntos = [...cG.puntos.map(p => ({ ...p, P: fG * p.P })), ...cQ.puntos.map(p => ({ ...p, P: fQ * p.P }))];
    const sol = calcularPlaca(malla, { ...opPlaca, qElemento: (e, ie) => qe[ie], puntos, sistema });
    const total = fG * cG.total + fQ * cQ.total;
    return { fG, fQ, sol, total, campos: campos(malla, sol) };
  };
  const C = {
    ELU: combinar(EX.gG, EX.gQ),
    CAR: combinar(1, 1),
    CP: combinar(1, EX.psi2),
  };
  /* V02 · V04 (Auditoría VI): G sola, si hay acción variable que pueda faltar (un Q horizontal o un
     momento favorable con el que la losa se queda corta sin él); solo para el terreno */
  /* VIII-01 (Auditoría VIII): también una variable repartida cuya suma es cero (zonas que se
     compensan): se mira cada celda, no solo el total */
  const hayQ = Math.abs(cQ.total) > 1e-9 || cQ.puntos.some(p => Math.abs(p.P) > 1e-9) || cQ.qe.some(v => Math.abs(v) > 1e-9)
    || pil.some(p => ['HxQ', 'HyQ', 'MxQ', 'MyQ'].some(k => Math.abs(+p[k] || 0) > 1e-9));
  const CG = hayQ ? combinar(1, 0) : null;
  /* VII-01 (Auditoría VII): la acción variable puede faltar (DB SE 4.2.2: favorable, γQ = 0). El ELU
     estructural es la envolvente de G + Q y de G sola con su γG: armado, cortante y punzonamiento */
  const CGu = hayQ ? combinar(EX.gG, 0) : null;
  const combsELU = [C.ELU, ...(CGu ? [CGu] : [])];
  Object.values(C).concat(CG ? [CG, CGu] : []).forEach(c => { if (!c.sol.convergido) avisos.push('El reparto del terreno sin tracciones no ha terminado de estabilizarse.'); });

  /* --- el tráfico rodado: cada vehículo en sus posiciones pésimas, sumado a las tres
     combinaciones con la misma factorización; la envolvente sustituye a los campos --- */
  /* GT4-14 (Auditoría VI): el canto útil medio con el diámetro que de verdad se arma (antes, siempre
     Ø16: con Ø25 el canto real es menor y el punzonamiento quedaba del lado inseguro). Hasta tener el
     armado vale Ø16 para la geometría del tráfico; después, el diámetro elegido. */
  let phiD = 16;
  const dMedio = hc => (cantoUtil(CAPAS[0], hc, mat, phiD) + cantoUtil(CAPAS[1], hc, mat, phiD)) / 2000;
  const pilConNodo = pilotes.filter(p => p.ap !== undefined);
  const T = envolventeTrafico({ m, g, malla, mat, EX, C, Del, h, cantoEn: (x, y) => cantoEn(g, x, y), dMedio,
                                pilotes: pilConNodo, esquinas: esquinasSingulares(g) });
  if (T) avisos.push(...T.avisos);
  /* GT2-35: donde el tráfico haría despegar la losa, la superposición con la zona apoyada sin
     tráfico deja de valer. Se rehacen con el contacto completo, en las tres combinaciones, las
     posiciones con despegue de cada vehículo: todas si son 30 o menos y, si no, las 12 de más
     momento de la carga y las 4 de más momento positivo, negativo y presión en la superposición
     (hasta 48 en total). La envolvente se queda con el mayor de los dos resultados: solo puede
     crecer. Con _contactoTodas se rehacen todas */
  if (T && T.despegues && T.despegues.length) {
    const porV = new Map();
    T.despegues.forEach(d => { if (!porV.has(d.vehiculo)) porV.set(d.vehiculo, []); porV.get(d.vehiculo).push(d); });
    /* GT3-03 (Auditoría VI): un cupo por vehículo (antes un tope global de 48 que dejaba al tercer
       vehículo sin ninguna posición revisada: 24/24/0) */
    const sel = [];
    const cupo = Math.max(8, Math.ceil(48 / Math.max(porV.size, 1)));
    porV.forEach(l => {
      if (l.length <= cupo) { sel.push(...l); return; }
      const top = (f, n) => l.slice().sort((a, b) => f(b) - f(a)).slice(0, n);
      const cr = clave => x => (x.crit && x.crit[clave]) || 0;
      const n = Math.max(2, Math.floor(cupo / 4));
      sel.push(...[...new Set([...top(x => x.M, cupo - 3 * n), ...top(cr('abajo'), n), ...top(cr('arriba'), n), ...top(cr('p'), n)])].slice(0, cupo));
    });
    const elegidas = m.trafico && m.trafico._contactoTodas ? T.despegues : sel;
    const ruedas = (d, f) => d.huellas.flatMap(hh => {
      const pts = [];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const x = hh.x + (i - 1) * hh.sx / 3, y = hh.y + (j - 1) * hh.sy / 3;
        if (dentroDeLosa(g, x, y)) pts.push({ x, y, P: f * hh.P / 9 });
      }
      return pts;
    });
    /* GT3-03: con la carga repartida del vehículo en su zona (antes solo las ruedas) */
    const resolverCon = (fG, fQ, extra, qRep = 0) => {
      const qe = cG.qe.map((v, i) => fG * v + fQ * cQ.qe[i] + (qRep && T.qZona ? qRep * T.qZona[i] : 0));
      const puntos = [...cG.puntos.map(p => ({ ...p, P: fG * p.P })), ...cQ.puntos.map(p => ({ ...p, P: fQ * p.P })), ...extra];
      return campos(malla, calcularPlaca(malla, { ...opPlaca, qElemento: (e, ie) => qe[ie], puntos, sistema })).nodo;
    };
    const env = T.env, tmp = new Float64Array(4), nn = malla.nodos.length;
    const escE = Math.max(1e-9, ...env.E.map(a => Math.max(...a.map(Math.abs))));
    let aumento = 0;
    for (const d of elegidas) {
      const qd = +d.q || 0;
      const E = resolverCon(EX.gG, EX.gQ, ruedas(d, EX.gQ), EX.gQ * qd), K = resolverCon(1, 1, ruedas(d, 1), qd);
      const Q = d.psi2 > 0 ? resolverCon(1, EX.psi2, ruedas(d, d.psi2), d.psi2 * qd) : null;
      for (let j = 0; j < nn; j++) {
        wa4(E.mx[j], E.my[j], E.mxy[j], tmp);
        for (let r = 0; r < 4; r++) {
          const peor = r < 2 ? tmp[r] > env.E[r][j] : tmp[r] < env.E[r][j];
          if (peor) { aumento = Math.max(aumento, Math.abs(tmp[r] - env.E[r][j]) / escE); env.E[r][j] = tmp[r]; }
        }
        if (Q) {
          wa4(Q.mx[j], Q.my[j], Q.mxy[j], tmp);
          for (let r = 0; r < 4; r++) if (r < 2 ? tmp[r] > env.Q[r][j] : tmp[r] < env.Q[r][j]) env.Q[r][j] = tmp[r];
        }
        const pK = K.w[j] > 0 ? K.p[j] : 0;
        if (pK > env.p[j]) env.p[j] = pK;
      }
    }
    T.contacto = { despegues: T.despegues.length, revisadas: elegidas.length, aumento };
    T.vehiculos.filter(v => v.despega).forEach(v => avisos.push(`Con «${v.nombre}» en alguna posición la losa despegaría en algún punto: `
      + `se han rehecho con el contacto completo ${elegidas.filter(d => d.nombre === v.nombre).length} posiciones`
      + (v.q > 0 ? ' (con su carga repartida)' : '')
      + (aumento > 0.005 ? `; la envolvente de momentos ha subido hasta un ${Math.round(100 * aumento)} % del máximo.` : '; la envolvente no cambia.')));
  }

  /* --- capacidad portante: hundimiento de la losa como una cimentación B × L
     (CTE anejo F), con la excentricidad de la resultante de las cargas de
     servicio; en una planta que no es rectangular, el rectángulo de su misma
     superficie y proporción. Lo que toman los pilotes no carga el terreno. --- */
  let Ax = 0, Ay = 0;
  malla.elementos.forEach(e => { const ae = e.a * e.b * (e.frac ?? 1); Ax += ae * (e.x0 + e.a / 2); Ay += ae * (e.y0 + e.b / 2); });
  const fEq = Math.sqrt(A / (Bx * By));
  /* V04 (Auditoría VI): la resultante sobre el terreno es la de las cargas menos la fuerza y el
     momento de cada pilote (antes se restaba solo la fuerza y la excentricidad quedaba en la de
     las cargas); V01: con sus horizontales, que inclinan la carga */
  const pilAp = pilotes.filter(p => p.ap !== undefined);
  const resultanteTerreno = (cmb, fG, fQ) => {
    let Px = 0, Py = 0, Pt = 0;
    for (const [cg, f] of [[cG, fG], [cQ, fQ]]) {
      if (!f) continue;
      cg.puntos.forEach(p => { Px += f * p.P * p.x; Py += f * p.P * p.y; Pt += f * p.P; });
      malla.elementos.forEach((e, ie) => {
        const F = f * cg.qe[ie] * e.a * e.b * (e.frac ?? 1);
        Px += F * (e.x0 + e.a / 2); Py += F * (e.y0 + e.b / 2); Pt += F;
      });
    }
    pilAp.forEach(p => { const R = cmb.sol.reaccionesApoyo[p.ap] || 0; Px -= R * +p.x; Py -= R * +p.y; Pt -= R; });
    let Hx = 0, Hy = 0;
    pil.forEach(p => { Hx += fG * (+p.HxG || 0) + fQ * (+p.HxQ || 0); Hy += fG * (+p.HyG || 0) + fQ * (+p.HyQ || 0); });
    return { Px, Py, Pt, Hx, Hy };
  };
  const hundDe = (rt, extra = {}) => hundimientoLosa({ estratos: m.estratos, D: D0, nf, B: Bx * fEq, L: By * fEq,
    eB: rt.Pt > 0 ? rt.Px / rt.Pt - Ax / Amalla : 0, eL: rt.Pt > 0 ? rt.Py / rt.Pt - Ay / Amalla : 0,
    V: Math.max(rt.Pt, 1e-6), HB: rt.Hx, HL: rt.Hy, ...extra });
  const rtCAR = resultanteTerreno(C.CAR, 1, 1);
  const combsTerreno = [{ comb: 'G + Q', rt: rtCAR }, ...(CG ? [{ comb: 'G', rt: resultanteTerreno(CG, 1, 0) }] : [])];
  const hund0 = combsTerreno.map(c => ({ ...hundDe(c.rt), comb: c.comb })).reduce((a, b) => (b.FS < a.FS ? b : a));
  /* con el tráfico, cada posición calculada con su carga y su excentricidad (el reparto con los
     pilotes, el de la combinación sin tráfico: el incremento lo toma entero el terreno) */
  let hund = hund0;
  const casoTrafico = cs => {
    const extra = cs.q * T.Azona + cs.V;
    return { Pt: rtCAR.Pt + extra, Px: rtCAR.Px + cs.q * T.Azona * T.xgZona + cs.Mx, Py: rtCAR.Py + cs.q * T.Azona * T.ygZona + cs.My,
             Hx: rtCAR.Hx, Hy: rtCAR.Hy };
  };
  if (T) {
    const vistos = new Set();
    for (const cs of T.casos) {
      const k = cs.vehiculo + '|' + Math.round(cs.x * 2) + '|' + Math.round(cs.y * 2);
      if (vistos.has(k)) continue;
      vistos.add(k);
      const h2 = hundDe(casoTrafico(cs));
      if (h2.FS < hund.FS) hund = { ...h2, comb: 'G + Q', conTrafico: T.vehiculos[cs.vehiculo].nombre };
    }
  }
  /* la admisible: la del estudio, o con el ensayo de placa, la del asiento
     admitido (σ = ks·s) sin pasar de la de hundimiento con factor 3 */
  let sadm = EX.sadm, origenSadm = 'estudio';
  if (sub.modelo === 'placa') {
    sub.sadmAsiento = sub.ksBL * EX.asiento / 1000;
    sub.sadmHund = hund0.qh / 3;
    sadm = Math.min(sub.sadmAsiento, sub.sadmHund);
    origenSadm = sub.sadmAsiento <= sub.sadmHund ? 'asiento' : 'hundimiento';
  }

  /* --- tensiones del terreno (característica). La máxima, la mayor entre la del modelo
     y la del reparto lineal de la carga con la excentricidad de su resultante, que es la
     que el CTE limita a 1,25·σadm: con el terreno de fuera de la losa, el borde recoge
     parte de la carga como una reacción lineal y la presión del modelo bajo la losa
     puede quedar por debajo de la media. --- */
  const car = C.CAR.campos.nodo;
  /* VII-03/04 (Auditoría VII): en servicio, la envolvente de G + Q y de G sola (la variable puede faltar) */
  const envMax = (a, b) => (b ? Float64Array.from(a, (x, i) => Math.max(x, b[i])) : a);
  const pE = extremos(envMax(T ? T.env.p : car.p, CG && CG.campos.nodo.p), malla.nodos);
  const wE = extremos(envMax(car.w, CG && CG.campos.nodo.w), malla.nodos);
  /* la media, con la mayor carga de tráfico que pueda haber a la vez; VII-03: también con G sola,
     cada estado con su propia resultante (antes solo la de G + Q: una variable favorable la rebajaba) */
  const extraTrafico = T && T.casos.length ? Math.max(...T.casos.map(cs => cs.q * T.Azona + cs.V)) : 0;
  const medias = combsTerreno.map(c => ({ comb: c.comb, p: Math.max(c.rt.Pt + (c.comb === 'G + Q' ? extraTrafico : 0), 0) / A }));
  const mediaGob = medias.reduce((a, b) => (b.p > a.p + 1e-9 ? b : a));
  const pmed = mediaGob.p;
  const xg = Ax / Amalla, yg = Ay / Amalla;
  let Ixx = 0, Iyy = 0, Ixy = 0;
  malla.elementos.forEach(e => {
    const ae = e.a * e.b * (e.frac ?? 1), dx = e.x0 + e.a / 2 - xg, dy = e.y0 + e.b / 2 - yg;
    Ixx += ae * (dy * dy + e.b * e.b / 12); Iyy += ae * (dx * dx + e.a * e.a / 12); Ixy += ae * dx * dy;
  });
  const sigmaLineal = (N0, PX, PY, PT) => {
    const N = Math.max(N0, 0), My = PT > 0 ? N * (PX / PT - xg) : 0, Mx = PT > 0 ? N * (PY / PT - yg) : 0;
    const det = Ixx * Iyy - Ixy * Ixy;
    let max = -Infinity, en = null;
    malla.nodos.forEach(nd => {
      const s = N / Amalla + ((My * Ixx - Mx * Ixy) * (nd.x - xg) + (Mx * Iyy - My * Ixy) * (nd.y - yg)) / det;
      if (s > max) { max = s; en = nd; }
    });
    return { max, en };
  };
  /* V04: con la resultante que queda para el terreno (sin lo que toman los pilotes) y en cada combinación */
  let lineal = { max: -Infinity, en: null };
  for (const rt of [...combsTerreno.map(c => c.rt), ...(T ? T.casos.map(casoTrafico) : [])]) {
    const l2 = sigmaLineal(rt.Pt, rt.Px, rt.Py, rt.Pt);
    if (l2.max > lineal.max) lineal = l2;
  }
  const porLineal = lineal.max > pE.max;
  const pmax = porLineal ? lineal.max : pE.max, enMax = porLineal ? lineal.en : pE.enMax;
  const presiones = { pmax, enMax, porLineal, pmaxModelo: pE.max, pmaxLineal: lineal.max, pmin: pE.min, pmed, combMedia: mediaGob.comb, medias, sadm, origenSadm,
                      ok: pmed <= sadm + 1e-9 && pmax <= 1.25 * sadm + 1e-9 };
  /* --- asientos y distorsión entre pilares (característica) --- */
  const wEn = (x, y, cmb = C.CAR) => {
    const r = localizar(malla, x, y);
    return r ? esfuerzosEn(malla, cmb.sol, r.ie, r.xi, r.eta).w : 0;
  };
  /* VIII-04 (Auditoría VIII): la distorsión de cada estado con sus propios asientos (nunca mezclando
     estados), y la mayor, con su combinación */
  const dist = [[C.CAR, 'G + Q'], ...(CG ? [[CG, 'G']] : [])].map(([cmb, comb]) => {
    const d = distorsion(pil, pil.map(p => wEn(p.x, p.y, cmb)));
    return d ? { ...d, comb, wi: wEn(pil[d.i].x, pil[d.i].y, cmb), wj: wEn(pil[d.j].x, pil[d.j].y, cmb) } : null;
  }).filter(Boolean).reduce((a, b) => (!a || b.beta > a.beta + 1e-15 ? b : a), null);
  const asientos = { wmax: wE.max, enMax: wE.enMax, wmin: wE.min, dist,
                     ok: wE.max * 1000 <= EX.asiento + 1e-9 && (!dist || dist.beta <= 1 / EX.distorsion + 1e-12) };
  const despegue = { CAR: C.CAR.sol.despegue, ELU: C.ELU.sol.despegue };
  if (despegue.CAR > 0.005) avisos.push(`Con las cargas de servicio se despega el ${f1(100 * despegue.CAR)} % de la losa: `
    + 'el terreno no trabaja a tracción y en esa zona no apoya.');

  /* --- asiento a largo plazo por consolidación de las arcillas (casi permanente) --- */
  const cx = (caja.x0 + caja.x1) / 2, cy = (caja.y0 + caja.y1) / 2;
  const puntosCons = pil.map((p, i) => ({ x: p.x, y: p.y, nombre: 'P' + (i + 1), w: wEn(p.x, p.y, C.CP) }));
  if (dentroDeLosa(g, cx, cy)) puntosCons.push({ x: cx, y: cy, nombre: 'centro', w: wEn(cx, cy, C.CP) });
  const cons = consolidacion({ malla, presion: C.CP.campos.centro.p, estratos: m.estratos, nf, D: D0, puntos: puntosCons });
  if (cons) {
    cons.wmax = Math.max(...cons.puntos.map(q => q.wLp));
    cons.dist = distorsion(pil, cons.puntos.slice(0, pil.length).map(q => q.wLp));
    if (cons.superaSigmaP.length) avisos.push(`En ${cons.superaSigmaP.join(', ')} la carga supera la presión de preconsolidación: `
      + 'el CTE (F.1.2.4) pide para esa cimentación un estudio especializado. El asiento de consolidación es solo orientativo.');
  }

  /* --- momentos de cálculo en cada nodo; bajo pilares y pilotes, con el criterio
     elegido: el de la cara (EC2 5.3.2.2) o el de pico --- */
  const elu = C.ELU.campos.nodo, cp = C.CP.campos.nodo;
  /* VII-01: envolvente con G sola (γG en ELU; casi permanente sin la variable para la fisura) */
  const envWA = (a, b) => (b ? { xb: Math.max(a.xb, b.xb), yb: Math.max(a.yb, b.yb), xt: Math.min(a.xt, b.xt), yt: Math.min(a.yt, b.yt) } : a);
  const eluG = CGu && CGu.campos.nodo, cpG = CG && CG.campos.nodo;
  const Atrib = new Float64Array(malla.nodos.length);
  malla.elementos.forEach(e => e.n.forEach(nd => { Atrib[nd] += e.a * e.b * (e.frac ?? 1) / 4; }));
  const nodosM = malla.nodos.map((nd, i) => ({
    ...nd, A: Atrib[i], h: isFinite(hNodo[i]) ? hNodo[i] : h,
    wa: envWA(T ? { xb: T.env.E[0][i], yb: T.env.E[1][i], xt: T.env.E[2][i], yt: T.env.E[3][i] } : woodArmer(elu.mx[i], elu.my[i], elu.mxy[i]),
              eluG && woodArmer(eluG.mx[i], eluG.my[i], eluG.mxy[i])),
    wq: envWA(T ? { xb: T.env.Q[0][i], yb: T.env.Q[1][i], xt: T.env.Q[2][i], yt: T.env.Q[3][i] } : woodArmer(cp.mx[i], cp.my[i], cp.mxy[i]),
              cpG && woodArmer(cpG.mx[i], cpG.my[i], cpG.mxy[i])),
  }));
  const huellas = [...pil.map((p, i) => ({ nombre: 'P' + (i + 1), x: p.x, y: p.y, bx: p.bx, by: p.by })),
                   ...pilotes.filter(p => p.nodo !== undefined).map(p => ({ nombre: 'Pt' + (p.i + 1), x: p.x, y: p.y, bx: 0.886 * p.D, by: 0.886 * p.D }))];
  const picos = [];
  if (EX.picos === 'cara') {
    huellas.forEach(hu => {
      const dentroH = [], bordeH = [];
      nodosM.forEach((nd, k) => {
        const dx = Math.abs(nd.x - hu.x), dy = Math.abs(nd.y - hu.y);
        if (dx < hu.bx / 2 - 1e-6 && dy < hu.by / 2 - 1e-6) dentroH.push(k);
        else if (dx <= hu.bx / 2 + 1e-6 && dy <= hu.by / 2 + 1e-6) bordeH.push(k);
      });
      if (!dentroH.length || !bordeH.length) return;
      /* lo que se recorta se mide en la cara traccionada bajo el apoyo: la inferior
         en los pilares, la superior en los pilotes */
      const caras = hu.nombre.startsWith('Pt') ? ['xt', 'yt'] : ['xb', 'yb'];
      let pico = 0, cara = 0;
      for (const clave of ['wa', 'wq']) for (const c of ['xb', 'yb', 'xt', 'yt']) {
        const abajo = c.endsWith('b');
        const lim = abajo ? Math.max(...bordeH.map(k => nodosM[k][clave][c])) : Math.min(...bordeH.map(k => nodosM[k][clave][c]));
        dentroH.forEach(k => {
          const v = nodosM[k][clave][c];
          if (clave === 'wa' && caras.includes(c) && Math.abs(v) > pico) pico = Math.abs(v);
          nodosM[k][clave] = { ...nodosM[k][clave], [c]: abajo ? Math.min(v, lim) : Math.max(v, lim) };
        });
        if (clave === 'wa' && caras.includes(c)) cara = Math.max(cara, Math.abs(lim));
      }
      picos.push({ nombre: hu.nombre, pico, cara: Math.min(cara, pico) });
    });
  }
  /* en las esquinas entrantes del contorno y de los huecos, y en las de las zonas de
     canto, la placa da picos que crecen al afinar la malla (son singularidades del
     modelo): con el mismo criterio que en la cara de los pilares, dentro de un radio
     igual al canto se toma el valor de esa distancia */
  const esquinas = EX.picos === 'cara' ? esquinasSingulares(g) : [];
  esquinas.forEach(s => {
    const r = Math.max(cantoEn(g, s.x, s.y), h, 0.3), paso = Math.max(+g.malla || 0.5, 0.1);
    const dentroS = [], bordeS = [];
    nodosM.forEach((nd, k) => {
      const d = Math.hypot(nd.x - s.x, nd.y - s.y);
      if (d < r - 1e-6) dentroS.push(k); else if (d <= r + paso + 1e-6) bordeS.push(k);
    });
    if (!dentroS.length || !bordeS.length) return;
    for (const clave of ['wa', 'wq']) for (const c of ['xb', 'yb', 'xt', 'yt']) {
      const abajo = c.endsWith('b');
      const lim = abajo ? Math.max(...bordeS.map(k => nodosM[k][clave][c])) : Math.min(...bordeS.map(k => nodosM[k][clave][c]));
      dentroS.forEach(k => { const v = nodosM[k][clave][c]; nodosM[k][clave] = { ...nodosM[k][clave], [c]: abajo ? Math.min(v, lim) : Math.max(v, lim) }; });
    }
    s.r = r;
  });
  /* los momentos con que se arma, ya recortados (con tráfico, la envolvente), para los mapas */
  const momentosCalculo = Object.fromEntries(['xb', 'yb', 'xt', 'yt'].map(k => [k, Float64Array.from(nodosM, nd => nd.wa[k])]));

  /* --- armado (ELU para la flexión, casi permanente para la fisura): el esquema más
     sencillo cuyo acero no pase del del más ajustado más el porcentaje admitido --- */
  const rhoCara = cuantiasMinimas(mat.A.id).zapataCara;
  const kgM2 = As => As * 1e-6 * 7850;                                   // kg por m² de losa y capa
  const variantes = ESQUEMAS.map(esq => {
    const a = armarLosa(nodosM, mat, h, rhoCara, esq);
    const p = a.capas.every(c => c.base) ? planoArmado(malla, a, mat, g) : { zonas: [], kg: 0 };
    const kgBase = a.capas.reduce((t, c) => t + (c.base ? kgM2(c.base.As) : 0), 0) * A;
    return { esquema: esq, arm: a, plano: p, kgBase, kg: (kgBase + p.kg) * 1.10 };
  });
  const ajustada = variantes.find(v => v.esquema === 'capas');
  const tope = ajustada.kg * (1 + EX.simplificar / 100);
  /* el esquema que se pida, aunque no cumpla (así se ve por qué), o el automático */
  const elegida = (EX.esquema !== 'auto' && variantes.find(v => v.esquema === EX.esquema))
    || variantes.find(v => v.arm.ok && v.kg <= tope + 1e-6) || ajustada;
  const arm = elegida.arm, plano = elegida.plano;
  phiD = arm.phiCanto || 16;                                            // GT4-14
  arm.comparacion = variantes.map(v => ({ esquema: v.esquema, ok: v.arm.ok, kg: v.kg,
    mallas: v.arm.mallas, refuerzos: v.arm.capas.filter(c => c.refuerzo).length }));
  arm.kgAjustado = ajustada.kg; arm.kg = elegida.kg;

  /* --- punzonamiento en cada pilar (ELU) y de cada pilote hacia arriba --- */
  const dentro = (x, y) => dentroDeLosa(g, x, y);
  const presionDe = sol => (x, y) => {
    const r = localizar(malla, x, y);
    if (!r) return 0;
    const v = esfuerzosEn(malla, sol, r.ie, r.xi, r.eta);
    return v.w > 0 ? v.p : 0;
  };
  const presionELU = presionDe(C.ELU.sol);
  const rhoDe = (cara, hc) => {
    const [cx2, cy2] = arm.capas.filter(c => c.cara === cara);
    const dx = cantoUtil(CAPAS[cara === 'inf' ? 0 : 2], hc, mat, arm.phiCanto) / 1000, dy = cantoUtil(CAPAS[cara === 'inf' ? 1 : 3], hc, mat, arm.phiCanto) / 1000;
    return Math.sqrt((cx2.AsTotal / (1e6 * dx)) * (cy2.AsTotal / (1e6 * dy)));
  };
  const pesoLosa = hc => EX.gG * (mat.peso * hc - GW * Math.max(D0 + (hc - h) - nf, 0));
  const punzPilar = (i, presion, cargaSup = null, fQ = EX.gQ) => {
    const p = pil[i], hc = cantoEn(g, p.x, p.y), Fg = fuerzasPilar(p, 'G', hc), Fq = fuerzasPilar(p, 'Q', hc);
    const VEd = EX.gG * Fg.P + fQ * Fq.P;
    const M = { x: EX.gG * Fg.Mx + fQ * Fq.Mx, y: EX.gG * Fg.My + fQ * Fq.My };
    return { i, p, VEd, M, hc, ...(fQ === EX.gQ ? {} : { comb: 'G' }), ...punzonamiento({ p, VEd, M, presion, pesoLosa: pesoLosa(hc), dentro, d: dMedio(hc), h: hc,
      rho: rhoDe('inf', hc), H: mat.H, phiCerco: mat.phiPunz, fyk: mat.A.fyk, ...(cargaSup ? { cargaSup } : {}) }) };
  };
  /* VII-01: en cada pilar, el peor de G + Q y de G sola, cada uno con su presión */
  const presionG = CGu ? presionDe(CGu.sol) : null;
  const punzE = pil.map((p, i) => punzPilar(i, presionELU));
  const punzG = presionG ? pil.map((p, i) => punzPilar(i, presionG, null, 0)) : null;
  const punz = punzE.map((z, i) => (punzG && peorPunz(punzG[i], z) ? punzG[i] : z));
  /* con el tráfico: bajo cada rueda (y las que van juntas) en sus posiciones pésimas, y en
     los pilares con ruedas al lado, que cargan dentro de su perímetro */
  let punzRuedas = [];
  if (T) {
    const PT = punzonamientoTrafico(T, { m, g, malla, mat, EX, C, cantoEn: (x, y) => cantoEn(g, x, y), dMedio, rhoDe, pesoLosa, punzPilar });
    punzRuedas = PT.ruedas.map(z => ({ ...z, ok: z.sinArmadura && z.vEd0 <= z.vRdMax + 1e-9 }));
    PT.pilares.forEach(z => {
      const b = punz[z.pilar];
      if (peorPunz(z, b)) punz[z.pilar] = { ...z, i: z.pilar, conTrafico: T.vehiculos[z.vehiculo].nombre };   // GT3-06
    });
    T.reps.forEach(r => { delete r.pE; });
    delete T.uZonaE;
  }
  /* un recrecido bajo pilares es un capitel: además del punzonamiento dentro de él,
     el de la losa general alrededor del recrecido (EC2 6.4.2(9)) */
  const punzRecrecidos = (g.zonas || []).filter(z => +z.h > h + 1e-9).map(z => {
    const cols = pil.map((p, i) => i).filter(i => enRect(z, pil[i].x, pil[i].y));
    if (!cols.length) return null;
    const pz = { x: (+z.x0 + +z.x1) / 2, y: (+z.y0 + +z.y1) / 2, bx: Math.abs(z.x1 - z.x0), by: Math.abs(z.y1 - z.y0) };
    const u0 = GW * Math.max(D0 - nf, 0);
    /* VII-01: con cada combinación, sus axiles y su presión */
    const de = (lista, presion, comb) => {
      const VEd = cols.reduce((t, i) => t + lista[i].VEd, 0);
      return { zona: z, cols, VEd, p: pz, ...(comb ? { comb } : {}), ...punzonamiento({ p: pz, VEd, presion, pesoLosa: EX.gG * (mat.peso * h - u0),
        dentro, d: dMedio(h), h, rho: rhoDe('inf', h), H: mat.H, phiCerco: mat.phiPunz, fyk: mat.A.fyk }) };
    };
    const a = de(punzE, presionELU), b = punzG ? de(punzG, presionG, 'G') : null;
    return b && peorPunz(b, a) ? b : a;
  }).filter(Boolean);
  const punzPilotes = pilotes.filter(p => p.ap !== undefined).map(p => {
    const hc = cantoEn(g, p.x, p.y);
    const VEd = Math.max(...combsELU.map(c => c.sol.reaccionesApoyo[p.ap]), T ? T.pilotes.Relu[pilConNodo.indexOf(p)] : 0, 0);
    const pp = { x: p.x, y: p.y, bx: 0.886 * p.D, by: 0.886 * p.D };
    return { i: p.i, p: pp, VEd, hc, ...punzonamiento({ p: pp, VEd, presion: () => 0, pesoLosa: 0, dentro, d: dMedio(hc), h: hc,
      rho: rhoDe('sup', hc), H: mat.H, phiCerco: mat.phiPunz, fyk: mat.A.fyk }) };
  });

  /* --- cortante fuera de las zonas de punzonamiento (ELU), con el canto de cada
     elemento; junto a un muro rígido es el muro el que recoge la carga --- */
  const lineasRigidas = vigas.map(v => m.cargas.lineas[v.muro]);
  const cercaMuro = (x, y, r) => lineasRigidas.some(l => {
    const dx = l.x1 - l.x0, dy = l.y1 - l.y0, L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? Math.min(Math.max(((x - l.x0) * dx + (y - l.y0) * dy) / L2, 0), 1) : 0;
    return Math.hypot(x - (l.x0 + t * dx), y - (l.y0 + t * dy)) < r;
  });
  const apoyosPunz = [...huellas, ...punzRecrecidos.map(z => z.p)];
  let vMax = 0, vEn = null, uMax = 0, VRdEn = 0;
  malla.elementos.forEach((e, ie) => {
    const xc = e.x0 + e.a / 2, yc = e.y0 + e.b / 2, dloc = dMedio(hEl[ie]);
    if (apoyosPunz.some(p => Math.max(Math.abs(xc - p.x) - p.bx / 2, 0) ** 2 + Math.max(Math.abs(yc - p.y) - p.by / 2, 0) ** 2 < (2 * dloc) ** 2)) return;
    if (cercaMuro(xc, yc, 2 * dloc)) return;
    if (esquinas.some(s => Math.hypot(xc - s.x, yc - s.y) < Math.max(s.r || 0, dloc))) return;
    const v = Math.max(...combsELU.map(c => Math.max(Math.abs(c.campos.centro.qx[ie]), Math.abs(c.campos.centro.qy[ie]))), T ? T.env.v[ie] : 0);
    const VRd = cortanteSinArmadura(Math.min(cantoUtil(CAPAS[0], hEl[ie], mat, arm.phiCanto), cantoUtil(CAPAS[1], hEl[ie], mat, arm.phiCanto)), arm.base.As, mat.H);
    if (v / VRd > uMax) { uMax = v / VRd; vMax = v; vEn = { x: xc, y: yc }; VRdEn = VRd; }
  });
  const cortante = { vMax, vEn, VRd: VRdEn || cortanteSinArmadura(Math.min(cantoUtil(CAPAS[0], h, mat, arm.phiCanto), cantoUtil(CAPAS[1], h, mat, arm.phiCanto)), arm.base.As, mat.H),
                     util: uMax, ok: uMax <= 1 + 1e-9 };

  /* --- pilotes: lo que lleva cada uno en servicio y en cálculo --- */
  const resPilotes = pilotes.filter(p => p.ap !== undefined).map(p => {
    const it = pilConNodo.indexOf(p);
    const RcarQ = T ? T.pilotes.Rcar[it] : C.CAR.sol.reaccionesApoyo[p.ap], Rcp = C.CP.sol.reaccionesApoyo[p.ap];
    const ReluQ = T ? T.pilotes.Relu[it] : C.ELU.sol.reaccionesApoyo[p.ap];
    /* VII-04 (Auditoría VII): en servicio y en cálculo, también con G sola (la variable puede faltar) */
    const RG = CG ? CG.sol.reaccionesApoyo[p.ap] : -Infinity, RGu = CGu ? CGu.sol.reaccionesApoyo[p.ap] : -Infinity;
    const Rcar = Math.max(RcarQ, RG), Relu = Math.max(ReluQ, RGu), combR = RG > RcarQ + 1e-9 ? 'G' : 'G + Q';
    /* GT2-34: con tráfico, también la reacción mínima (un vehículo al otro lado puede levantarlo) */
    const RcarMin = Math.min(T && T.pilotes.RcarMin ? T.pilotes.RcarMin[it] : RcarQ, CG ? RG : Infinity);
    const ReluMin = Math.min(T && T.pilotes.ReluMin ? T.pilotes.ReluMin[it] : ReluQ, CGu ? RGu : Infinity);
    /* VIII-05: el asiento del mismo estado que la reacción que manda */
    return { ...p, Rcar, Rcp, Relu, RcarMin, ReluMin, combR, w: wEn(p.x, p.y, combR === 'G' ? CG : C.CAR), util: p.Radm > 0 ? Rcar / p.Radm : null,
             ok: (!(p.Radm > 0) || Rcar <= p.Radm + 1e-9) && RcarMin >= -1e-6 };
  });
  resPilotes.filter(p => p.RcarMin < -1e-6).forEach(p => avisos.push(`El pilote ${p.i + 1} trabaja a tracción en servicio `
    + `(${f0(p.RcarMin)} kN${p.RcarMin !== p.Rcar ? ', con el tráfico en la posición más desfavorable; a compresión llega a ' + f0(p.Rcar) + ' kN' : ''}): `
    + `hay que comprobar su resistencia al arrancamiento.`));
  const repartoPilotes = pilotes.length ? (C.CAR.sol.reaccionApoyos || 0) / Math.max(C.CAR.total, 1e-9) : 0;

  /* --- equilibrio frente a la subpresión (CTE 7.4.3: 0,9·G ≥ U + 1,5·Q ascendente) ---
     V05 (Auditoría VI): una carga variable hacia arriba (succión) desestabiliza con su 1,5 y nunca
     cuenta como lastre; antes solo se comparaba con U */
  /* VII-05 (Auditoría VII): la acción ascendente física, antes de repartir los momentos. Un pilar
     cuenta por su axil (la resultante de sus puntos: el par de un momento suma cero); antes cada
     punto negativo del par contaba como levantamiento. El momento sigue en el contacto y el armado */
  let Qup = 0;
  const porPilar = new Map();
  cQ.puntos.forEach(p => {
    if (p.pilar !== undefined) porPilar.set(p.pilar, (porPilar.get(p.pilar) || 0) + p.P);
    else if (p.P < 0) Qup -= p.P;
  });
  porPilar.forEach(P => { if (P < -1e-9) Qup -= P; });
  malla.elementos.forEach((e, ie) => { const F = cQ.qe[ie] * e.a * e.b * (e.frac ?? 1); if (F < 0) Qup -= F; });
  const destab = U + 1.5 * Qup;
  const flotacion = destab > 0.01 ? { U, Qup, destab, G: cG.totalBruto, u: Math.max(0, ...uEl), FS: 0.9 * cG.totalBruto / destab,
                                      ok: 0.9 * cG.totalBruto >= destab - 1e-9 } : null;

  /* --- deslizamiento con los cortantes de los pilares (CTE 4.2.3.1: δ = 3/4·φ′, a = cu sin drenaje)
     V02 (Auditoría VI): en cada combinación con sus esfuerzos concomitantes: G + Q, G + Q sin la
     vertical variable y G sola (antes G + Q en horizontal y la variable favorable la anulaba) --- */
  const Hde = (fG, fQ) => {
    let hx = 0, hy = 0;
    pil.forEach(p => { hx += fG * (+p.HxG || 0) + fQ * (+p.HxQ || 0); hy += fG * (+p.HyG || 0) + fQ * (+p.HyQ || 0); });
    return Math.hypot(hx, hy);
  };
  /* VII-02 (Auditoría VII): la normal sobre el terreno de cada combinación, con su propio reparto
     con los pilotes (antes la fracción de G + Q aplicada a G: con un pilote excéntrico cambia) */
  const NCAR = C.CAR.total - (C.CAR.sol.reaccionApoyos || 0);
  const NGt = CG ? CG.total - (CG.sol.reaccionApoyos || 0) : NCAR;
  const combsDesliz = [{ comb: 'G + Q', N: NCAR, H: Hde(1, 1) }, { comb: 'G + Q sin la vertical variable', N: NGt, H: Hde(1, 1) },
                       { comb: 'G', N: NGt, H: Hde(1, 0) }].filter(c => c.H > 0.01);
  let desliz = null;
  if (combsDesliz.length) {
    const ap = estratoA(m.estratos, D0 + 0.01);
    desliz = combsDesliz.map(c => {
      const N = Math.max(c.N, 0);
      const Rdr = N * Math.tan(rad(0.75 * (+ap.phi || 0)));
      const Rund = ap.dr === 'coh' && +ap.cu > 0 ? +ap.cu * A : Infinity;
      const R = Math.min(Rdr, Rund);
      return { H: c.H, N, R, FS: R / c.H, und: Rund < Rdr, estrato: ap.n, ok: R / c.H >= 1.5 - 1e-9, comb: c.comb };
    }).reduce((a, b) => (b.FS < a.FS - 1e-12 ? b : a));
  }

  /* --- tabla por pilar --- */
  const presionHuella = (p) => {
    const ks = malla.nodos.map((nd, k) => k).filter(k => Math.abs(malla.nodos[k].x - p.x) <= p.bx / 2 + 1e-6
      && Math.abs(malla.nodos[k].y - p.y) <= p.by / 2 + 1e-6);
    return ks.length ? ks.reduce((t, k) => t + car.p[k], 0) / ks.length : 0;
  };
  const tablaPilares = pil.map((p, i) => ({
    nombre: 'P' + (i + 1), x: p.x, y: p.y, N: (+p.G || 0) + (+p.Q || 0),
    Mx: (+p.MxG || 0) + (+p.MxQ || 0), My: (+p.MyG || 0) + (+p.MyQ || 0),
    Hx: (+p.HxG || 0) + (+p.HxQ || 0), Hy: (+p.HyG || 0) + (+p.HyQ || 0),
    w: wEn(p.x, p.y), wLp: cons ? cons.puntos[i].wLp : null, p: presionHuella(p), punz: punz[i],
  }));

  /* --- mediciones --- */
  const aceroBase = arm.capas.reduce((t, c) => t + kgM2((c.base || arm.base).As), 0) * A;
  const aceroRef = plano.kg;
  const acePunz = [...punz, ...punzPilotes, ...punzRecrecidos].reduce(   // GT4-15: también los cercos de los recrecidos
   (t, z) => t + (z.armadura ? z.armadura.kg : 0), 0);
  const med = { area: A, hormigon: volumen * (Amalla > 0 ? A / Amalla : 1), limpieza: A * 0.10,
                acero: (aceroBase + aceroRef) * 1.10 + acePunz, aceroBase, aceroRef, acePunz };
  med.cuantia = med.acero / med.hormigon;

  /* --- comprobaciones --- */
  const comp = [];

  /* GT-07: el contacto con el terreno tiene que haber convergido y equilibrar la carga (1 %)
     en las tres combinaciones; si no, ningún resultado de la losa es fiable */
  {
    const cs = Object.entries({ ...C, ...(CG ? { G: CG, 'ELU G': CGu } : {}) }).map(([k, c]) => ({ k, conv: c.sol.convergido, sing: c.sol.singular, err: c.sol.errorEquilibrio ?? 0, it: c.sol.iter }));
    const malos = cs.filter(x => !x.conv || x.err > 0.01);
    const peor = Math.max(...cs.map(x => x.err));
    comp.push({ g: 'terreno', c: 'Contacto con el terreno (convergencia y equilibrio)', ok: !malos.length,
      v: malos.length
        ? 'No resuelto en ' + malos.map(x => `${x.k} (${x.sing ? 'sistema singular: la losa no tiene sustentación suficiente' : x.conv ? 'equilibrio ' + f1(100 * x.err) + ' %' : 'sin converger en ' + x.it + ' iteraciones'})`).join(', ')
        : `Convergido · error de equilibrio ${(100 * peor).toFixed(3).replace('.', ',')} %`,
      e: 'convergido y error ≤ 1 %', residuo: peor });   // GT-20: error de equilibrio relativo
  }
  const deDonde = { estudio: 'del estudio', asiento: 'del ensayo de placa, por asiento', hundimiento: 'por hundimiento' }[origenSadm];
  const conT = T ? ', con el tráfico' : '';
  const [pmT, saT] = pareja(pmed, sadm, pmed <= sadm + 1e-9, 1), [pxT, sxT] = pareja(pmax, 1.25 * sadm, pmax <= 1.25 * sadm + 1e-9, 1);
  if (noRepresentadas.P > 0.5 || noRepresentadas.M > 0.5) comp.push({ g: 'terreno', c: 'Cargas aplicadas en la losa', ok: false,
    v: 'quedan fuera de la losa y no se han calculado: ' + [noRepresentadas.P > 0.5 ? f0(noRepresentadas.P) + ' kN' : '',
      noRepresentadas.M > 0.5 ? f0(noRepresentadas.M) + ' kN·m de momento' : ''].filter(Boolean).join(' y '),
    e: 'todas dentro', n: 'Una carga que no se representa no se comprueba: hay que corregir su posición o la planta de la losa' });
  comp.push({ g: 'terreno', c: 'Tensión media sobre el terreno', ok: pmed <= sadm + 1e-9,
    v: `σmed ${pmT} kPa${mediaGob.comb === 'G + Q' ? conT : ''}` + (medias.length > 1 ? ` (${mediaGob.comb})` : ''), e: `≤ σadm ${saT} kPa (${deDonde})` });
  comp.push({ g: 'terreno', c: 'Tensión máxima sobre el terreno', ok: pmax <= 1.25 * sadm + 1e-9,
    v: `σmáx ${pxT} kPa en (${f2(enMax.x)}; ${f2(enMax.y)})${porLineal ? ', reparto lineal con la excentricidad' : ''}${conT}`,
    e: `≤ 1,25·σadm ${sxT} kPa` });
  /* el canto no arregla el hundimiento (más canto solo añade peso): hay que decirlo */
  if (hund.FS < 3 - 1e-9) avisos.push(`El hundimiento no llega (FS = ${abajo(hund.FS)} frente a 3,00) y no depende del canto: `
    + 'más canto solo añade peso. Hay que ampliar la losa, mejorar el terreno o pasar a pilotes.');
  comp.push({ g: 'terreno', c: 'Hundimiento de la losa (CTE anejo F)', ok: hund.FS >= 3 - 1e-9,
    v: `FS = ${abajo(hund.FS)} · qh ${f0(hund.qh)} frente a ${f1(hund.sigma)} kPa en ${f2(hund.Bs)} × ${f2(hund.Ls)} m`
      + (hund.fase === 'CP' ? ', sin drenaje' : '') + (hund.conTrafico ? `, con «${hund.conTrafico}»` : '')
      + (combsTerreno.length > 1 && hund.comb ? ` (${hund.comb})` : ''), e: '≥ 3,00',
    /* V11 (Auditoría VI): el criterio de corto plazo se mantiene y se declara */
    ...(hund.fase === 'CP' && nf < D0 ? { n: 'Sin drenaje: la presión de cálculo es la neta de subpresión y la resistencia, en tensiones totales (q0 total), criterio adoptado' } : {}) });
  if (desliz) comp.push({ g: 'terreno', c: 'Deslizamiento de la losa (CTE 4.2.3.1)', ok: desliz.ok,
    v: `FS = ${abajo(desliz.FS)} · resiste ${f0(desliz.R)} frente a ${f0(desliz.H)} kN` + (desliz.und ? ', sin drenaje' : '')
      + (combsDesliz.length > 1 ? ` (${desliz.comb})` : ''), e: '≥ 1,50' });
  if (flotacion) comp.push({ g: 'terreno', c: 'Subpresión (CTE 7.4.3)', ok: flotacion.ok,
    v: `0,9·G = ${minimo(0.9 * flotacion.G, flotacion.destab, flotacion.ok, 0).join(' kN frente a ' + (flotacion.Qup > 0.01 ? 'U + 1,5·Q↑' : 'U') + ' = ')} kN`,
    e: flotacion.Qup > 0.01 ? '0,9·G ≥ U + 1,5·Q ascendente' : '0,9·G ≥ U' });
  const [wT, wL] = pareja(wE.max * 1000, EX.asiento, wE.max * 1000 <= EX.asiento + 1e-9, 1);
  comp.push({ g: 'terreno', c: 'Asiento máximo', ok: wE.max * 1000 <= EX.asiento + 1e-9, els: true, comb: CG ? 'servicio (característica, envolvente de G + Q y G)' : 'servicio (característica)',
    v: `${wT} mm en (${f2(wE.enMax.x)}; ${f2(wE.enMax.y)})`, e: `≤ ${wL} mm` });
  if (dist) comp.push({ g: 'terreno', c: 'Distorsión angular entre pilares', ok: dist.beta <= 1 / EX.distorsion + 1e-12, els: true,
    v: `1/${Math.floor(1 / Math.max(dist.beta, 1e-9) + 1e-9)} entre P${dist.i + 1} y P${dist.j + 1}` + (CG ? ` (${dist.comb})` : ''), e: `≤ 1/${f0(EX.distorsion)}`,
    comb: 'servicio (característica, ' + dist.comb + ')' });
  if (cons) {
    const [cT, cL] = pareja(cons.wmax * 1000, EX.asiento, cons.wmax * 1000 <= EX.asiento + 1e-9, 1);
    comp.push({ g: 'terreno', c: 'Asiento a largo plazo, con la consolidación', ok: cons.wmax * 1000 <= EX.asiento + 1e-9, els: true,
      v: `${cT} mm`, e: `≤ ${cL} mm` });
    if (cons.dist) comp.push({ g: 'terreno', c: 'Distorsión angular a largo plazo', ok: cons.dist.beta <= 1 / EX.distorsion + 1e-12, els: true,
      v: `1/${Math.floor(1 / Math.max(cons.dist.beta, 1e-9) + 1e-9)} entre P${cons.dist.i + 1} y P${cons.dist.j + 1}`, e: `≤ 1/${f0(EX.distorsion)}` });
  }
  resPilotes.forEach(p => { if (p.Radm > 0) comp.push({ g: 'terreno', c: `Carga del pilote ${p.i + 1}`, ok: p.ok, els: true,
    comb: 'servicio (característica, ' + p.combR + ')',
    v: `${pareja(p.Rcar, p.Radm, p.ok, 0)[0]} kN en servicio` + (CG ? ` (${p.combR})` : ''), e: `≤ ${pareja(p.Rcar, p.Radm, p.ok, 0)[1]} kN` }); });
  arm.capas.forEach(c => comp.push({ g: 'armado', c: 'Flexión · ' + c.nom, ok: !!c.base && c.AsTotal >= c.AsMax - 1e-6 && isFinite(c.AsMax),   // GT4-11: sin malla no cumple
    v: `As nec ${pareja(c.AsMax, c.AsTotal, c.AsTotal >= c.AsMax - 1e-6, 0).join(' mm²/m, dispuesta ')} mm²/m`, e: 'As ≥ As nec' }));
  arm.capas.forEach(c => { if (c.Mqp > 0) comp.push({ g: 'armado', c: 'Fisuración · ' + c.nom, ok: c.wk <= mat.amb.wmax + 1e-9, els: true,
    v: `wk ${pareja(c.wk, mat.amb.wmax, c.wk <= mat.amb.wmax + 1e-9)[0]} mm`, e: `≤ ${pareja(c.wk, mat.amb.wmax, c.wk <= mat.amb.wmax + 1e-9)[1]} mm` }); });
  comp.push({ g: 'armado', c: 'Cortante fuera de pilares y pilotes', ok: cortante.ok,
    v: `Vd ${pareja(vMax, cortante.VRd, cortante.ok, 1).join(' kN/m frente a VRd,c ')} kN/m`, e: 'sin armadura transversal' });
  const textoPunz = z => (z.armadura && z.armadura.maxOk === false
    ? `en u1 vEd ${f2(z.armadura.vEd1)} > 1,5·vRd,c = ${f2(z.armadura.vRdMaxCercos)} MPa: los cercos no bastan, hace falta más canto`
    : z.armadura
    ? `con cercos: ${z.armadura.ramas} ramas Ø${z.armadura.phi} por perímetro, ${z.armadura.perimetros} perímetros a ${f2(z.armadura.sr)} m`
    : `vEd ${pareja(z.vEd, z.vRd).join(' frente a vRd ')} MPa a ${f2(z.a)} m`);
  punz.forEach(z => comp.push({ g: 'punzonamiento', c: `Punzonamiento del pilar P${z.i + 1} (${z.posicion}${z.conTrafico ? ', con ruedas al lado' : ''})`, ok: z.ok,
    v: z.ok || z.vEd0 <= z.vRdMax ? textoPunz(z) : `en la cara vEd ${pareja(z.vEd0, z.vRdMax).join(' > vRd,máx ')} MPa: hace falta más canto`,
    e: z.armadura ? 'vEd ≤ vRd,cs' : 'vEd ≤ vRd' }));
  punzRecrecidos.forEach(z => comp.push({ g: 'punzonamiento', ok: z.ok,
    c: `Punzonamiento alrededor del recrecido de ${z.cols.map(i => 'P' + (i + 1)).join(', ')}`,
    v: textoPunz(z), e: z.armadura ? 'vEd ≤ vRd,cs' : 'vEd ≤ vRd' }));
  punzPilotes.forEach(z => comp.push({ g: 'punzonamiento', c: `Punzonamiento del pilote ${z.i + 1}`, ok: z.ok,
    v: textoPunz(z), e: z.armadura ? 'vEd ≤ vRd,cs' : 'vEd ≤ vRd' }));

  /* bajo las ruedas, la peor de cada vehículo: aquí no caben cercos, que tendrían que ir en toda
     la zona de paso, así que manda el hormigón */
  /* GT2-32: un vehículo activo que no cabe en ninguna posición no se ha comprobado: no es
     favorable (antes solo había un aviso y el dictamen no lo nombraba) */
  if (T) T.vehiculos.forEach(vh => {
    if (vh.sinSitio) comp.push({ g: 'punzonamiento', c: `Tráfico · ${vh.nombre}`, ok: false, trafico: true, noResuelto: true,
      v: 'no cabe en ninguna posición de la losa' + ((T.zonas || []).length ? ' ni de sus zonas de circulación' : '') + ': no se ha comprobado',
      e: 'vehículo comprobado', n: 'Si el vehículo no puede circular por la losa, quítalo del tráfico; si puede, revisa sus medidas o las zonas de circulación' });
  });
  if (T) T.vehiculos.forEach((vh, vi) => {
    const zs = punzRuedas.filter(z => z.vehiculo === vi);
    if (!zs.length) return;
    const z = zs.reduce((a, b) => (peorPunz(b, a) ? b : a));                // GT3-06
    vh.punz = z;
    const ori = vh.orientaciones.find(oo => oo.ang === z.ang) || {};
    vh.criticas.punz = { valor: z.vEd / Math.max(z.vRd, 1e-9), x: z.x, y: z.y, gx: ori.gx || 1, gy: ori.gy || 1, huellas: z.posHuellas };
    comp.push({ g: 'punzonamiento', c: `Punzonamiento bajo las ruedas · ${vh.nombre}`, ok: z.ok, trafico: true,
      v: z.vEd0 > z.vRdMax ? `en la huella vEd ${f2(z.vEd0)} > vRd,máx ${f2(z.vRdMax)} MPa: hace falta más canto`
        : `vEd ${pareja(z.vEd, z.vRd).join(' frente a vRd ')} MPa a ${f2(z.a)} m · ${z.grupo ? 'ruedas juntas' : 'una rueda'}, ${z.posicion}`,
      e: 'vEd ≤ vRd, sin cercos' });
  });

  /* las factorizaciones no se guardan con el resultado: pesan lo que la banda entera */
  Object.values(C).concat(CG ? [CG, CGu] : []).forEach(c => { delete c.sol.factor; delete c.sol.sistema; });
  sistema.memoria.clear();

  return {
    modelo: m, geom: g, h, EX, mat, malla, A, Amalla, D, hEl, sub, C, CG, CGu, presiones, hund, asientos, despegue, arm, plano, punz, punzPilotes, punzRecrecidos,
    punzRuedas, trafico: T, momentosCalculo,
    cortante, med, comp, avisos, cG, cQ, U, flotacion, desliz, cons, picos, esquinas, pilotes: resPilotes, repartoPilotes, vigas, tablaPilares,
    ok: comp.filter(x => !x.els).every(x => x.ok),
    okServicio: comp.filter(x => x.els).every(x => x.ok),
  };
}
