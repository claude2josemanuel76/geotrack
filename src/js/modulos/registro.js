/* ============================================================
   HINCA Suite · Los módulos
   ------------------------------------------------------------
   Al arrancar se elige con qué módulo se trabaja. Cada proyecto
   guarda el suyo («modulo» en el archivo); los guardados antes de
   que hubiera módulos son de la hinca de muros pantalla.
   ============================================================ */
import hinca from './hinca.js';
import muro from './muro.js';

const losa = {
  id: 'losa',
  nombre: 'Losas y losas de cimentación',
  corto: 'Losas',
  descripcion: 'Losas de forjado y de cimentación sobre terreno elástico: esfuerzos, '
    + 'armado y asientos.',
  proximamente: true,
};

export const MODULOS = [hinca, muro, losa];

export const moduloPorId = id => MODULOS.find(m => m.id === id) || null;
