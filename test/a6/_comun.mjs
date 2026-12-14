/* Auditoría VI (3.14.2) · utilidades comunes de las pruebas de test/a6. Como las de test/a2, se
   pueden ejecutar contra otra copia del programa con A2_RAIZ=<carpeta> (la 3.14.1 auditada,
   aa56bf5) para comprobar que el defecto existía. Los proyectos de test/a6/casos son los
   sintéticos de la auditoría (sin datos de obra). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export * from '../a2/_comun.mjs';
const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const caso = id => JSON.parse(fs.readFileSync(path.join(AQUI, 'casos', id + '.hinca'), 'utf8'));
