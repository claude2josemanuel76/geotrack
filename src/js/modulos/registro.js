/* ============================================================
   HINCA Suite · Los módulos
   ------------------------------------------------------------
   Al arrancar se elige con qué módulo se trabaja. Cada proyecto
   guarda el suyo («modulo» en el archivo); los guardados antes de
   que hubiera módulos son de la hinca de muros pantalla.
   ============================================================ */
import hinca from './hinca.js';
import muro from './muro.js';
import losaModulo from './losa.js';

/* El módulo de losas está en desarrollo: en la aplicación instalada sale como
   «Próximamente», salvo que se active el modo de desarrollo
   (localStorage «hinca-desarrollo» = «1»). */
const enDesarrollo = (() => {
  try { return !!globalThis.localStorage && globalThis.localStorage.getItem('hinca-desarrollo') === '1'; } catch { return false; }
})();
const losa = { ...losaModulo, proximamente: !enDesarrollo };

export const MODULOS = [hinca, muro, losa];

export const moduloPorId = id => MODULOS.find(m => m.id === id) || null;
