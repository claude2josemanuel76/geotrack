/* ============================================================
   HINCA Suite · Zapatas · Modelo del proyecto
   ------------------------------------------------------------
   Zapata aislada bajo un pilar (B × L) o corrida bajo un muro (B,
   por metro), apoyada a D bajo la superficie del terreno, con su
   canto h y el relleno que queda encima. Las cargas, en la cabeza
   de la zapata, separadas en permanentes (G) y variables (Q), en
   uno o varios casos. El modelo es el programa «Zapata» de GEO5,
   con las comprobaciones del CTE DB SE-C.

   Ejes: x a lo largo de B, y a lo largo de L. Mx es el momento del
   plano xz, positivo cuando aprieta la cara +x (lleva la resultante
   hacia +x); My, el del plano yz. Hx y Hy, los cortantes en el
   sentido de los ejes. En la zapata corrida solo cuentan N, Mx y
   Hx, por metro de muro.
   ============================================================ */
import { validarProyecto } from '../esquema.js';
import { comprobarDurabilidad, validarAmbiente } from '../durabilidad.js';
import { validarEstratos } from '../estratos.js';
import { coeficientesZapata } from '../coeficientes.js';
import { SUELOS } from '../catalogos.js';

export const ESQUEMA = 1;

const SUELOS_INICIALES = [
  ['Relleno antrópico suelto', 0.8],
  ['Arena media densa (SP/SW)', 6.0],
  ['Arcilla firme (CL/CH)', 12.0],
];

function sueloInicial(nombre, e, i) {
  const s = SUELOS.find(x => x.n === nombre) || SUELOS[i] || SUELOS[0];
  if (!s) throw new Error('No hay catálogo de suelos cargado: llama antes a cargarCatalogos().');
  return { ...s, e };
}

export const caso = (n, NG, NQ) => ({ n, NG, NQ, MxG: 0, MxQ: 0, MyG: 0, MyQ: 0, HxG: 0, HxQ: 0, HyG: 0, HyQ: 0 });

export function modeloPorDefecto() {
  return {
    modulo: 'zapata',
    esquema: ESQUEMA,
    obra: { obra: '', cliente: '', ubic: '', expte: '', nnc: 'NC-01',
            elem: 'Zapata aislada', redactor: '',
            fecha: new Date().toISOString().slice(0, 10) },
    /* tipo: 'aislada' o 'corrida'; modo: 'auto' (el programa busca B, L y h) o
       'manual'. B y L en planta, h canto, D profundidad de la base bajo la
       superficie, cx y cy el pilar (en la corrida, cx es el espesor del muro).
       relacion: L/B que mantiene el dimensionado automático de la aislada.
       gRelleno: peso del relleno sobre la zapata (kN/m³). */
    geom: { tipo: 'aislada', modo: 'auto', B: 2.0, L: 2.0, h: 0.50, D: 1.20, cx: 0.40, cy: 0.40,
            relacion: 1, gRelleno: 20 },
    estratos: SUELOS_INICIALES.map(([n, e], i) => sueloInicial(n, e, i)),
    agua: { nf: 20 },
    /* kN y kN·m en la aislada; kN/m y kN·m/m en la corrida */
    cargas: { casos: [{ ...caso('Pilar', 600, 250), MxG: 20, MxQ: 30, HxQ: 15 }] },
    material: { hormigon: 'HA-25', acero: 'B500S', ambiente: 'XC2', rec: 50,
                diametros: [12, 16, 20, 25], peso: 25 },
    /* terreno: 'analitico' (hundimiento del CTE, anejo F) o 'admisible' (la σadm
       del estudio). empotramiento: factores de profundidad (solo con D ≥ 2 m).
       debil: comprobar el estrato más débil bajo la base por reparto 2:1. */
    cimiento: { modo: 'analitico', sadm: 200, empotramiento: false, debil: true },
    /* armado: 'ce' 1,35·G + 1,5·Q (cargas de la estructura) o 'cte' γE 1,6.
       excentricidad: 6 (toda la base comprimida), 4 o 3: e ≤ B/n.
       asiento: el admitido (mm); giro: el admitido, como denominador (1/500;
       0 = solo se informa).
       m: coeficiente de la resistencia estructural para la profundidad de
       influencia del asiento.
       GT-15: el giro es el de la propia zapata (límite propio y su justificación,
       giroRef); la distorsión angular es entre esta zapata y el apoyo vecino
       (CTE DB SE-C, tabla 2.2, según el tipo de estructura), con la luz y el
       asiento del vecino. */
    normativa: { armado: 'ce', hund: 3.0, desliz: 1.5, vuelco: 2.0, excentricidad: 6,
                 psi2: 0.3, asiento: 25, giro: 0, giroRef: '', m: 0.2,
                 estructura: 'reticulada', distorsion: 0, vecino: { luz: 0, asiento: 0 } },
  };
}

const MIGRACIONES = {};

export function migrar(p) {
  validarProyecto(p, { modulo: 'zapata', ESQUEMA, secciones: ['obra', 'geom', 'agua', 'cargas', 'acero', 'hip', 'foso', 'anclaje', 'codal', 'atado', 'normativa', 'verif', 'material', 'cimiento', 'subsuelo'], listas: ['estratos'] });   // GT-25
  let v = p.esquema || 1;
  if (v > ESQUEMA) throw new Error(
    `El proyecto es de una versión más moderna del módulo de zapatas (esquema ${v}, esta lee hasta el `
    + `${ESQUEMA}). Actualiza GeoTrack para abrirlo.`);
  while (v < ESQUEMA) { p = MIGRACIONES[v](p); v++; }
  const d = modeloPorDefecto();
  const fusion = (a, b) => {
    for (const k of Object.keys(b)) {
      if (b[k] === undefined) continue;
      if (a[k] === undefined || a[k] === null) a[k] = b[k];
      else if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && typeof a[k] === 'object') fusion(a[k], b[k]);
    }
    return a;
  };
  p = fusion(p, { ...d, estratos: undefined });
  if (!Array.isArray(p.estratos)) p.estratos = [];          // GT-24: sin terreno de ejemplo
  p.esquema = ESQUEMA;
  p.modulo = 'zapata';
  return p;
}

/** GT-21: las cargas, tal como las necesita el motor (lista de casos con N > 0 y esfuerzos finitos). */
export function erroresCargasZapata(m) {
  const cs = m && m.cargas && m.cargas.casos;
  if (!m || !m.cargas || typeof m.cargas !== 'object') return ['Faltan las cargas de la zapata.'];
  if (!Array.isArray(cs)) return ['Faltan los casos de carga (no hay lista de casos).'];
  if (!cs.length) return ['Hace falta al menos un caso de carga.'];
  const err = [];
  cs.forEach((c, i) => {
    if (!c || typeof c !== 'object') { err.push(`Caso ${i + 1}: no es un caso de carga.`); return; }
    for (const k of ['NG', 'NQ', 'MxG', 'MxQ', 'MyG', 'MyQ', 'HxG', 'HxQ', 'HyG', 'HyQ'])
      if (c[k] != null && c[k] !== '' && !Number.isFinite(+c[k])) err.push(`Caso ${i + 1}: ${k} no es un número.`);
    if (!((+c.NG || 0) + (+c.NQ || 0) > 0)) err.push(`Caso ${i + 1}: la carga vertical debe ser mayor que cero.`);
  });
  return err;
}

export function validar(m) {
  const err = [];
  err.push(...validarAmbiente(m.material && m.material.ambiente));   // GT-16
  const g = m.geom, corrida = g.tipo === 'corrida';
  if (g.modo === 'manual') {
    if (!(+g.B > 0)) err.push('Falta el ancho B de la zapata.');
    if (!corrida && !(+g.L > 0)) err.push('Falta la longitud L de la zapata.');
    if (+g.B > 0 && +g.cx >= +g.B) err.push('El pilar (o el muro) no puede ser más ancho que la zapata.');
    if (!corrida && +g.L > 0 && +g.cy >= +g.L) err.push('El pilar no puede ser más largo que la zapata.');
    if (!(+g.h >= 0.25)) err.push('El canto de la zapata debe ser de 25 cm o más (Código Estructural, 58.8.1).');
  } else if (!corrida && !(+g.relacion >= 1 && +g.relacion <= 4)) {
    err.push('La relación L/B de la zapata debe estar entre 1 y 4.');
  }
  if (!(+g.cx > 0) || (!corrida && !(+g.cy > 0))) err.push('Falta la sección del pilar o el espesor del muro.');
  if (!(+g.D >= 0)) err.push('La profundidad de la base no puede ser negativa.');
  if (g.modo === 'manual' && +g.D < +g.h - 1e-9) err.push('La base no puede quedar por encima de la cara superior: D ≥ h.');
  /* GT-22: esquema común de los estratos (la zapata usa φ′, c′ y cu para el hundimiento) */
  err.push(...validarEstratos(m.estratos, ['e', 'g'], { cuCoh: true }));
  err.push(...erroresCargasZapata(m));                              // GT-21
  if (m.cimiento.modo === 'admisible' && !(+m.cimiento.sadm > 0)) err.push('Falta la tensión admisible del terreno.');
  err.push(...coeficientesZapata(m.normativa).errores);           // GT-02
  return err;
}
