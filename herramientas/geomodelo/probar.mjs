/* Pasa el modelo por los informes de entrenamiento y enseña lo que saca.
     node herramientas/geomodelo/probar.mjs [trozo del nombre] */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargarFabrica } from '../../test/catalogos-prueba.mjs';
cargarFabrica();
import { Clasificador } from '../../src/js/core/geomodelo/clasificador.js';
import { interpretarDocumento } from '../../src/js/core/geomodelo/interprete.js';
import { documentos } from './etiquetar.mjs';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { cargarModelo } = await import('../../src/js/core/geomodelo/modelo.js');
const modelo = cargarModelo();
const filtro = (process.argv[2] || '').toLowerCase();
const f1 = x => (x === null || x === undefined ? '—' : String(Math.round(x * 10) / 10).replace('.', ','));
for (const d of documentos()) {
  if (filtro && !d.nombre.toLowerCase().includes(filtro)) continue;
  const t0 = Date.now();
  const r = interpretarDocumento(d, modelo);
  console.log(`\n== ${d.nombre} · ${((Date.now() - t0) / 1000).toFixed(1)} s · confianza ${(100 * r.confianza).toFixed(0)} % · ${r.origen}`);
  r.estratos.forEach(e => console.log(`   ${(e.unidad || '?').padEnd(5)} ${String(e.nombre).slice(0, 34).padEnd(34)} ${f1(e.desde)}–${f1(e.hasta)} m`
    + `  ${e.dr || '·'}  γ ${f1(e.g)}  γs ${f1(e.gs)}  φ ${f1(e.phi)}  c ${f1(e.c)}  cu ${f1(e.cu)}  N ${f1(e.N)}`));
  if (r.freatico) console.log(`   NF ${r.freatico.ninguno ? 'no detectado' : f1(r.freatico.v) + ' m'} (p${r.freatico.pagina})`);
  if (r.columnas.length) console.log(`   columnas: ${r.columnas.map(c => c.nombre).slice(0, 8).join(', ')}${r.columnaElegida ? ' → ' + r.columnaElegida : ''}`);
  r.avisos.forEach(a => console.log('   aviso: ' + a));
  if (process.argv.includes('--fuentes')) r.estratos.forEach(e => Object.entries(e.fuentes || {}).forEach(([k, f]) =>
    console.log('     ' + (e.unidad || '?') + ' ' + k.padEnd(7) + ' p' + f.pagina + '  ' + String(f.texto || '').slice(0, 100) + (f.criterio ? '  [' + f.criterio + ']' : ''))));
}
