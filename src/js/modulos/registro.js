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
import zapataModulo from './zapata.js';

/* El módulo de zapatas ya se puede usar, pero está en pruebas: así lo dicen su
   tarjeta de inicio, su panel de resultados y su nota de cálculo. */
const losa = losaModulo;
const zapata = { ...zapataModulo, enPruebas: true };

export const MODULOS = [hinca, muro, losa, zapata];

export const moduloPorId = id => MODULOS.find(m => m.id === id) || null;
