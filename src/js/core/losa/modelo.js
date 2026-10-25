/* ============================================================
   HINCA Suite · Losas · Modelo del proyecto
   ------------------------------------------------------------
   Losa de cimentación de canto constante sobre terreno elástico.
   La planta es una unión de rectángulos (formas en L, T o U) con
   huecos rectangulares. Las cargas, en dos grupos —permanentes y
   variables—: pilares con su sección, muros como cargas lineales,
   zonas cargadas y una carga repartida en toda la losa.

   Coordenadas en planta en metros; los estratos se miden desde la
   superficie del terreno, y la cara inferior de la losa queda a D
   bajo ella.
   ============================================================ */
import { SUELOS } from '../catalogos.js';

export const ESQUEMA = 1;

const SUELOS_INICIALES = [
  ['Relleno antrópico suelto', 1.0],
  ['Arena media densa (SP/SW)', 6.0],
  ['Arcilla firme (CL/CH)', 12.0],
];

function sueloInicial(nombre, e, i) {
  const s = SUELOS.find(x => x.n === nombre) || SUELOS[i] || SUELOS[0];
  if (!s) throw new Error('No hay catálogo de suelos cargado: llama antes a cargarCatalogos().');
  return { ...s, e };
}

/* Una planta de tres por dos pilares: lo corriente bajo un edificio pequeño. */
const pilar = (x, y, G, Q) => ({ x, y, bx: 0.40, by: 0.40, G, Q });

export function modeloPorDefecto() {
  return {
    modulo: 'losa',
    esquema: ESQUEMA,
    obra: { obra: '', cliente: '', ubic: '', expte: '', nnc: 'NC-01',
            elem: 'Losa de cimentación', redactor: '',
            fecha: new Date().toISOString().slice(0, 10) },
    /* h canto (m), D profundidad de la cara inferior bajo la superficie (m),
       malla tamaño objetivo de los elementos (m) */
    geom: {
      partes: [{ x0: 0, y0: 0, x1: 14, y1: 10 }],
      huecos: [],
      h: 0.60, D: 1.0, malla: 0.50,
    },
    estratos: SUELOS_INICIALES.map(([n, e], i) => sueloInicial(n, e, i)),
    agua: { nf: 20 },
    /* modelo: 'perfil' (C1 y C2 del perfil), 'c1c2' (dados), 'balasto'
       (Winkler con el módulo k) o 'placa' (ensayo de carga con placa).
       m: coeficiente de la resistencia estructural.
       placa: Dp diámetro (mm); entrada 'modulos' (Ev1 y Ev2, MPa) o
       'categoria' (explanada E1, E2 o E3 de la 6.1-IC); ciclo con que se
       calcula ('Ev1' o 'Ev2'); terreno 'auto', 'granular' o 'cohesivo'. */
    subsuelo: { modelo: 'perfil', m: 0.2, C1: 10000, C2: 5000, k: 20000,
                sinTraccion: true, borde: true,
                placa: { Dp: 300, entrada: 'modulos', Ev1: 40, Ev2: 100, categoria: 'E2',
                         ciclo: 'Ev1', terreno: 'auto' } },
    /* G y Q: kN en pilares, kN/m en líneas, kPa en zonas y en la uniforme */
    cargas: {
      pilares: [pilar(2, 2, 600, 200), pilar(7, 2, 1000, 400), pilar(12, 2, 600, 200),
                pilar(2, 8, 600, 200), pilar(7, 8, 1000, 400), pilar(12, 8, 600, 200)],
      lineas: [],
      zonas: [],
      uniforme: { G: 0, Q: 5 },
    },
    material: { hormigon: 'HA-30', acero: 'B500S', ambiente: 'XC2',
                recInf: 50, recSup: 35, diametros: [12, 16, 20, 25], peso: 25, nu: 0.2 },
    /* armado: 'cte' γE 1,6 · 'cteReducido' 1,8 · 'ce' 1,35·G + 1,5·Q.
       sadm: tensión admisible (kPa); distorsion: límite de distorsión angular,
       como denominador (500 = 1/500); asiento: asiento máximo admitido (mm). */
    normativa: { armado: 'cte', sadm: 200, psi2: 0.3, distorsion: 500, asiento: 50 },
  };
}

const MIGRACIONES = {};

export function migrar(p) {
  let v = p.esquema || 1;
  if (v > ESQUEMA) throw new Error(
    `El proyecto es de una versión más moderna del módulo de losas (esquema ${v}, esta lee hasta el `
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
  p.esquema = ESQUEMA;
  p.modulo = 'losa';
  return p;
}

const rect = r => [r.x0, r.y0, r.x1, r.y1].every(v => isFinite(+v)) && +r.x1 > +r.x0 && +r.y1 > +r.y0;

export function validar(m) {
  const err = [];
  const g = m.geom;
  if (!(g.partes || []).length) err.push('La losa necesita al menos un rectángulo en planta.');
  (g.partes || []).forEach((r, i) => { if (!rect(r)) err.push(`Rectángulo ${i + 1} de la losa: x1 > x0 e y1 > y0.`); });
  (g.huecos || []).forEach((r, i) => { if (!rect(r)) err.push(`Hueco ${i + 1}: x1 > x0 e y1 > y0.`); });
  if (!(+g.h >= 0.25)) err.push('El canto de la losa debe ser de 25 cm o más.');
  if (!(+g.D >= 0)) err.push('La profundidad de la cara inferior no puede ser negativa.');
  if (!(+g.malla >= 0.1 && +g.malla <= 2)) err.push('El tamaño de la malla debe estar entre 0,1 y 2 m.');
  if (!m.estratos.length) err.push('Debe definirse al menos un estrato.');
  m.estratos.forEach((s, i) => {
    if (!(+s.e > 0)) err.push(`Estrato ${i + 1}: el espesor debe ser mayor que cero.`);
    if (!(+s.g > 0)) err.push(`Estrato ${i + 1}: falta el peso específico.`);
    if (s.E != null && s.E !== '' && !(+s.E > 0)) err.push(`Estrato ${i + 1}: el módulo E debe ser positivo.`);
  });
  const S = m.subsuelo;
  if (S.modelo === 'c1c2' && !(+S.C1 > 0)) err.push('Falta C1 del terreno.');
  if (S.modelo === 'balasto' && !(+S.k > 0)) err.push('Falta el módulo de balasto.');
  if (S.modelo === 'perfil' && !(+S.m > 0 && +S.m < 1)) err.push('El coeficiente de resistencia estructural m debe estar entre 0 y 1.');
  if (S.modelo === 'placa') {
    const P = S.placa || {};
    if (!(+P.Dp >= 150)) err.push('El diámetro de la placa de carga debe ser de 150 mm o más.');
    if (P.entrada !== 'categoria') {
      if (!(+P.Ev1 > 0)) err.push('Falta el módulo Ev1 del primer ciclo del ensayo de placa.');
      if (P.ciclo === 'Ev2' && !(+P.Ev2 > 0)) err.push('Falta el módulo Ev2 del segundo ciclo del ensayo de placa.');
      if (+P.Ev2 > 0 && +P.Ev1 > 0 && +P.Ev2 < +P.Ev1) err.push('En el ensayo de placa, Ev2 no puede ser menor que Ev1.');
    } else if (!['E1', 'E2', 'E3'].includes(P.categoria)) err.push('La categoría de explanada debe ser E1, E2 o E3.');
  }
  const c = m.cargas;
  (c.pilares || []).forEach((p, i) => {
    if (![p.x, p.y].every(v => isFinite(+v))) err.push(`Pilar ${i + 1}: faltan sus coordenadas.`);
    if (!(+p.bx > 0 && +p.by > 0)) err.push(`Pilar ${i + 1}: falta su sección.`);
  });
  (c.lineas || []).forEach((l, i) => {
    if (![l.x0, l.y0, l.x1, l.y1].every(v => isFinite(+v))) err.push(`Muro ${i + 1}: faltan sus extremos.`);
  });
  (c.zonas || []).forEach((z, i) => { if (!rect(z)) err.push(`Zona cargada ${i + 1}: x1 > x0 e y1 > y0.`); });
  /* con el ensayo de placa la admisible sale de él */
  if (S.modelo !== 'placa' && !(+m.normativa.sadm > 0)) err.push('Falta la tensión admisible del terreno.');
  return err;
}
