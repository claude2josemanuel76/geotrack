/* ============================================================
   GeoTrack Bulbo · Modelo del anclaje (archivo .bulbo)
   ------------------------------------------------------------
   Datos de entrada, lectura y validación del archivo, y el
   cálculo completo: adherencia admisible de cada tramo del
   bulbo y comprobación del anclaje.
   ============================================================ */
import { ABACOS, TABLA_33, TIPO_ANCLAJE, adherenciaAdmisible, comprobarAnclaje, aLimAbaco } from './core/bulbo.js';

export const FORMATO = 'geotrack-bulbo';
export const VERSION_FORMATO = 2;   // 2: varios anclajes y enlace con GeoTrack

/* Tirantes corrientes. */
export const TIRANTES = {
  c06: { nom: 'Cordón 0,6″ Y1860S7', A1: 140, fpk: 1860, fyk: 1670 },
  c05: { nom: 'Cordón 0,5″ Y1860S7', A1: 98.7, fpk: 1860, fyk: 1670 },
  barra: { nom: 'Barra (datos a mano)', A1: 804, fpk: 1050, fyk: 950 },
};

/* Terrenos: los cuatro ábacos y las dos filas de la tabla 3.3. */
export const TERRENOS = {
  arenas:       { nom: ABACOS.arenas.nom,       abaco: 'arenas',       entradas: ['N', 'pl'] },
  arcillas:     { nom: ABACOS.arcillas.nom,     abaco: 'arcillas',     entradas: ['qu', 'pl'] },
  margas:       { nom: ABACOS.margas.nom,       abaco: 'margas',       entradas: ['qu', 'pl'] },
  rocaAlterada: { nom: ABACOS.rocaAlterada.nom, abaco: 'rocaAlterada', entradas: ['qu', 'pl'] },
  granitos:     { nom: TABLA_33.granitos.nom + ' (roca sana, tabla 3.3)',  roca: 'granitos' },
  areniscas:    { nom: TABLA_33.areniscas.nom + ' (roca sana, tabla 3.3)', roca: 'areniscas' },
};
export const ENTRADAS = {
  N:  { nom: 'N del SPT', corto: 'N', ud: 'golpes' },
  pl: { nom: 'Presión límite (presiómetro)', corto: 'p<sub>l</sub>', ud: 'MPa' },
  qu: { nom: 'Compresión simple', corto: 'q<sub>u</sub>', ud: 'MPa' },
};
export const METODOS = {
  abaco:     'Ábaco o tabla 3.3',
  efectivas: 'Presiones efectivas',
  ensayo:    'Ensayos',
};

export function tramoPorDefecto(extra = {}) {
  return { nom: 'Tramo', l: 8, terreno: 'arenas', entrada: 'N', valor: 30, metodo: 'abaco',
           c: 0, phi: 32, sv: 100, ensayo: null, valorRoca: null, ...extra };
}

/** Un anclaje con los datos de partida. */
export function modeloPorDefecto() {
  return {
    obra: '', ref: 'Anclaje A-1', autor: '', notas: '',
    tipo: 'provisional',
    PN: 400,                               // kN
    tirante: { clase: 'c06', n: 4, A1: 140, fpk: 1860, fyk: 1670 },
    fck: 25,                               // MPa, lechada
    DN: 150,                               // mm
    iny: 'IR', pIny: 1.0,                  // MPa
    tramos: [tramoPorDefecto({ nom: 'Arena densa' })],
  };
}

const n = v => (v === null || v === undefined || v === '' ? NaN : +v);
const enumera = (v, lista, def) => (Object.prototype.hasOwnProperty.call(lista, v) ? v : def);
const texto = (v, max = 200) => String(v ?? '').slice(0, max);
const numOpc = v => (v === null || v === undefined || v === '' || !isFinite(+v) ? null : +v);
const numero = (v, def) => (isFinite(n(v)) ? n(v) : def);

/** El documento (archivo .bulbo): uno o varios anclajes. */
export function documentoPorDefecto() {
  return { formato: FORMATO, version: VERSION_FORMATO, origen: null, anclajes: [modeloPorDefecto()] };
}

const GEO = ['z', 'beta', 'sh', 'Lw', 'Lb', 'z1', 'z2', 'tau'];
function normalizarGeo(g) {
  if (!g || typeof g !== 'object') return null;
  const r = {}; for (const k of GEO) r[k] = numOpc(g[k]);
  return r;
}
function normalizarEstrato(e) {
  if (!e || typeof e !== 'object' || !Number.isInteger(+e.i) || +e.i < 0) return null;
  return { i: +e.i, n: texto(e.n, 120), huella: texto(e.huella, 200) };
}

/** Normaliza un documento leído de archivo (versión 1: un anclaje suelto). */
export function normalizar(doc) {
  if (!doc || typeof doc !== 'object') throw new Error('El archivo no contiene un anclaje.');
  if (doc.formato !== FORMATO) throw new Error('El archivo no es de GeoTrack Bulbo.');
  if (+doc.version > VERSION_FORMATO) throw new Error('El archivo es de una versión más moderna de GeoTrack Bulbo.');
  const lista = +doc.version >= 2 ? (Array.isArray(doc.anclajes) ? doc.anclajes : []) : [doc];
  const o = doc.origen && typeof doc.origen === 'object' ? doc.origen : null;
  const r = {
    formato: FORMATO, version: VERSION_FORMATO,
    origen: o ? { app: texto(o.app, 40), fecha: texto(o.fecha, 40), obra: texto(o.obra) } : null,
    anclajes: lista.slice(0, 100).map(normalizarAnclaje),
  };
  if (!r.anclajes.length) r.anclajes = [modeloPorDefecto()];
  return r;
}

/** Normaliza un anclaje: lo que falte o no valga, por defecto. */
export function normalizarAnclaje(m) {
  const d = modeloPorDefecto();
  if (!m || typeof m !== 'object') m = {};
  const t = m.tirante || {};
  const r = {
    obra: texto(m.obra), ref: texto(m.ref), autor: texto(m.autor), notas: texto(m.notas, 4000),
    tipo: enumera(m.tipo, { provisional: 1, permanente: 1 }, d.tipo),
    PN: numero(m.PN, d.PN),
    tirante: { clase: enumera(t.clase, TIRANTES, 'c06'), n: numero(t.n, 1),
               A1: numero(t.A1, d.tirante.A1), fpk: numero(t.fpk, d.tirante.fpk), fyk: numero(t.fyk, d.tirante.fyk) },
    fck: numero(m.fck, d.fck), DN: numero(m.DN, d.DN),
    iny: enumera(m.iny, { IU: 1, IR: 1, IRS: 1 }, d.iny), pIny: numero(m.pIny, 0),
    tramos: (Array.isArray(m.tramos) ? m.tramos : []).slice(0, 50).map(x => {
      const terreno = enumera(x && x.terreno, TERRENOS, 'arenas');
      const ents = TERRENOS[terreno].entradas || ['pl'];
      return {
        nom: texto(x.nom, 80), l: numero(x.l, 0), terreno,
        entrada: ents.includes(x.entrada) ? x.entrada : ents[0], valor: numOpc(x.valor),
        metodo: enumera(x.metodo, METODOS, 'abaco'),
        c: numero(x.c, 0), phi: numero(x.phi, 0), sv: numero(x.sv, 0),
        ensayo: numOpc(x.ensayo), valorRoca: numOpc(x.valorRoca),
        ...(normalizarEstrato(x.estrato) ? { estrato: normalizarEstrato(x.estrato) } : {}),
      };
    }),
  };
  if (normalizarGeo(m.geo)) r.geo = normalizarGeo(m.geo);
  if (!r.tramos.length) r.tramos = [tramoPorDefecto()];
  return r;
}

export const leerTexto = t => { let j; try { j = JSON.parse(t); } catch { throw new Error('El archivo está dañado: no es JSON.'); } return normalizar(j); };
/** El archivo lleva, además de los datos, los resultados que lee GeoTrack (sección «enlace»). */
export const aTexto = doc => JSON.stringify({ ...doc, enlace: enlace(doc) }, null, 2);

/** Errores de entrada que impiden calcular. */
export function errores(m) {
  const e = [];
  if (!(m.PN > 0)) e.push('La carga nominal P_N tiene que ser mayor que cero.');
  if (!(m.tirante.n >= 1) || !Number.isInteger(m.tirante.n)) e.push('El número de cordones o barras tiene que ser un entero ≥ 1.');
  if (!(m.tirante.A1 > 0)) e.push('La sección de cada elemento del tirante tiene que ser mayor que cero.');
  if (!(m.tirante.fpk > 0) && !(m.tirante.fyk > 0)) e.push('Falta f_pk o f_yk del tirante.');
  if (!(m.fck > 0)) e.push('Falta la resistencia de la lechada f_ck.');
  if (!(m.DN > 0)) e.push('El diámetro del bulbo D_N tiene que ser mayor que cero.');
  if (!(m.pIny >= 0)) e.push('La presión de inyección no puede ser negativa.');
  m.tramos.forEach((t, i) => {
    const q = `Tramo ${i + 1}${t.nom ? ` (${t.nom})` : ''}`;
    if (!(t.l > 0)) e.push(`${q}: la longitud tiene que ser mayor que cero.`);
    if (t.metodo === 'efectivas' && !(t.phi >= 0 && t.phi < 60)) e.push(`${q}: φ′ fuera de rango.`);
    if (t.metodo === 'efectivas' && !(t.sv >= 0)) e.push(`${q}: σ′v no puede ser negativa.`);
  });
  return e;
}

/** Entrada de adherenciaAdmisible para un tramo. */
export function entradaTramo(m, t) {
  const T = TERRENOS[t.terreno];
  const o = { tipo: m.tipo, metodo: t.metodo };
  if (T.abaco) o.abaco = { terreno: T.abaco, iny: m.iny, [t.entrada]: t.valor };
  if (T.roca) { o.tabla33 = { roca: T.roca, valor: t.valorRoca }; if (t.metodo === 'abaco') o.metodo = 'tabla33'; }
  if (t.metodo === 'efectivas') o.efectivas = { c: t.c, phi: t.phi, sv: t.sv, pIny: m.pIny * 1000 };
  if (t.metodo === 'ensayo') o.ensayo = { aAdm: t.ensayo };
  return o;
}

/** Cálculo completo. */
export function calcular(m) {
  const err = errores(m);
  if (err.length) return { ok: false, errores: err };
  const avisos = [];
  const tramos = m.tramos.map((t, i) => {
    const T = TERRENOS[t.terreno];
    const a = adherenciaAdmisible(entradaTramo(m, t));
    const lect = T.abaco ? aLimAbaco(T.abaco, m.iny, { [t.entrada]: t.valor }) : null;
    if (T.roca && m.iny !== 'IU') a.avisos.push('La tabla 3.3 es para inyección única global IU.');
    a.avisos.forEach(x => avisos.push(`Tramo ${i + 1}: ${x}`));
    return { ...t, ...a, lectura: lect };
  });
  const sinValor = tramos.filter(t => !(t.aAdm > 0));
  const AT = m.tirante.n * m.tirante.A1;
  const comp = comprobarAnclaje({
    tipo: m.tipo, PN: m.PN, AT, fpk: m.tirante.fpk, fyk: m.tirante.fyk, fck: m.fck,
    DN: m.DN / 1000, tramos: tramos.map(t => ({ l: t.l, aAdm: t.aAdm > 0 ? t.aAdm : 0 })),
  });
  if (sinValor.length) avisos.push(`Sin adherencia admisible en ${sinValor.length} tramo(s): no cuentan en el arrancamiento.`);
  avisos.push(...comp.avisos);
  return { ok: true, AT, tramos, comp, avisos, cumple: comp.cumple && !sinValor.length };
}

/**
 * Resultados para GeoTrack: la adherencia admisible de cada tramo que vino de un
 * estrato de GeoTrack, con el F3 del anclaje para que GeoTrack pueda volver al
 * rozamiento límite equivalente (τ = a_adm · F3).
 */
export function enlace(doc) {
  const tramos = [];
  doc.anclajes.forEach((a, k) => {
    if (!a.tramos.some(t => t.estrato)) return;
    const r = calcular(a);
    a.tramos.forEach((t, j) => {
      if (!t.estrato) return;
      const x = r.ok ? r.tramos[j] : null;
      tramos.push({ ref: a.ref || `Anclaje ${k + 1}`, tipo: a.tipo, estrato: t.estrato, metodo: x ? x.metodo : t.metodo,
        aAdm: x && x.aAdm > 0 ? x.aAdm : null, aLim: x ? x.tope : null, F3: TIPO_ANCLAJE[a.tipo].F3 });
    });
  });
  return { fecha: new Date().toISOString().slice(0, 10), tramos };
}
