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

/* El módulo de losas ya se puede usar, pero está en pruebas: así lo dicen su
   tarjeta de inicio, su panel de resultados y su nota de cálculo. */
const losa = { ...losaModulo, enPruebas: true };

export const MODULOS = [hinca, muro, losa];

export const moduloPorId = id => MODULOS.find(m => m.id === id) || null;
