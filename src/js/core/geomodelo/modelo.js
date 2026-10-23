/* ============================================================
   HINCA Suite · Modelo geotécnico · Carga del modelo
   ------------------------------------------------------------
   El modelo que viaja con la aplicación (pesos.js) y, encima, lo
   que haya aprendido en este equipo de las correcciones del
   usuario: se vuelve a entrenar con sus ejemplos al cargar, que
   son pocos y tarda milisegundos. Así una actualización puede
   traer un modelo base mejor sin perder lo aprendido aquí.
   ============================================================ */
import base from './pesos.js';
import { Clasificador, CLASES } from './clasificador.js';
import { rasgosDe, indices } from './rasgos.js';

let cache = null;

/**
 * @param {{texto:string, celdas:object[], previo?:object, siguiente?:object, pos?:number, clase:string}[]} propios
 */
export function cargarModelo(propios = []) {
  if (cache && cache.n === propios.length) return cache.m;
  const m = Clasificador.cargar(base);
  const ej = propios.filter(e => CLASES.includes(e.clase)).map(e => ({
    idx: Int32Array.from(indices(rasgosDe({ texto: e.texto, celdas: e.celdas || [{ t: e.texto }] },
      { previo: e.previo, siguiente: e.siguiente, pos: e.pos }), m.dim)),
    y: CLASES.indexOf(e.clase), peso: 2,
  }));
  if (ej.length) m.entrenar(ej, { epocas: 3, tasa: 0.15 });
  cache = { m, n: propios.length };
  return m;
}

export const infoModelo = { entrenado: base.entrenado, informes: base.informes, ejemplos: base.ejemplos };
