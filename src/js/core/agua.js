/* ============================================================
   HINCA Suite · El agua que entra en el cálculo
   ------------------------------------------------------------
   Con la casilla «Sin nivel freático» (m.agua.sinAgua) el agua
   queda fuera del cálculo en cualquier módulo: los niveles se
   llevan muy por debajo de todo, sin presiones ni subpresión, y
   los dibujos no la pintan. Los niveles escritos se conservan en
   el proyecto por si se vuelve a desmarcar.
   ============================================================ */

/** Profundidad (m) a la que se lleva el agua cuando no se considera. */
export const SIN_AGUA = 999;

/** ¿Se deja el agua fuera del cálculo? */
export const sinAgua = m => !!(m && m.agua && m.agua.sinAgua);

/**
 * Nivel de agua con el que se calcula.
 * @param {object} m  proyecto
 * @param {string} k  'nf' (zapatas y losas), 'nfT' o 'nfI' (pantallas y muros)
 */
export const nfDe = (m, k = 'nf') => (sinAgua(m) ? SIN_AGUA : +((m && m.agua) || {})[k]);
