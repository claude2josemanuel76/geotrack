/* Auditoría II (3.14.0) · utilidades comunes de las pruebas GT2-xx.
   Cada prueba se puede ejecutar contra otra copia del programa con A2_RAIZ=<carpeta>
   (por ejemplo la 3.13.7 de referencia) para comprobar que el defecto existía. */
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
export const RAIZ = process.env.A2_RAIZ || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const mod = rel => import(pathToFileURL(path.join(RAIZ, rel)).href);
const { cargarFabrica } = await mod('test/catalogos-prueba.mjs');
cargarFabrica();
let total = 0, fallos = 0;
export const ok = (c, id, msg) => { total++; if (!c) { fallos++; console.log(`  FALLO ${id}: ${msg}`); } else if (process.env.A2_VERBOSO) console.log(`  ok ${id}: ${msg}`); };
export const cerca = (a, b, t = 1e-6) => Math.abs(a - b) <= t * Math.max(1, Math.abs(b));
export const fin = nombre => { console.log(`\n${nombre}: ${total - fallos}/${total} comprobaciones correctas`); if (fallos) process.exit(1); };
