/* ============================================================
   Evalúa el modelo contra los valores comprobados a mano
   ------------------------------------------------------------
     node herramientas/geomodelo/evaluar.mjs [--detalle]

   entrenamiento/privado/verdad.json guarda, para cada informe, lo
   que de verdad dice (comprobado contra el PDF). Aquí se pasa el
   modelo y se cuenta qué acierta, qué no encuentra y qué saca mal.
   Lo que sale mal es lo grave: lo que falta lo rellena la
   biblioteca de suelos y se marca; lo erróneo, no.
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargarFabrica } from '../../test/catalogos-prueba.mjs';
cargarFabrica();
import { Clasificador } from '../../src/js/core/geomodelo/clasificador.js';
import { interpretarDocumento } from '../../src/js/core/geomodelo/interprete.js';
import { documentos, PRIVADO } from './etiquetar.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const detalle = process.argv.includes('--detalle');
const pesosArg = process.argv.slice(2).find(a => /[.]json$/.test(a) && !a.includes("verdad"));
const modelo = pesosArg ? Clasificador.cargar(JSON.parse(fs.readFileSync(pesosArg, 'utf8'))) : (await import('../../src/js/core/geomodelo/modelo.js')).cargarModelo();
const verdad = JSON.parse(fs.readFileSync(path.join(PRIVADO, 'verdad.json'), 'utf8'));
const TOL = { g: 0.6, gs: 0.6, phi: 1, c: x => Math.max(3, 0.1 * x), cu: x => Math.max(5, 0.1 * x), N: 1 };
const tol = (k, x) => (typeof TOL[k] === 'function' ? TOL[k](x) : TOL[k]);

const tot = { bien: 0, falta: 0, mal: 0 };
const porTipo = {};
const anota = (tipo, res, msg) => {
  tot[res]++;
  const t = porTipo[tipo] || (porTipo[tipo] = { bien: 0, falta: 0, mal: 0 });
  t[res]++;
  if (detalle && res !== 'bien') console.log(`     ${res.toUpperCase().padEnd(5)} ${msg}`);
};

const docs = documentos();
for (const [nombre, v] of Object.entries(verdad)) {
  if (nombre.startsWith('_')) continue;
  const d = docs.find(x => x.nombre === nombre);
  if (!d) { console.log('  falta el documento: ' + nombre); continue; }
  const r = interpretarDocumento(d, modelo);
  const antes = { ...tot };
  if (detalle) console.log(`\n== ${nombre}`);
  for (const [k, campos] of Object.entries(v.unidades || {})) {
    const u = r.unidades.find(x => x.clave === k);
    for (const [campo, esperado] of Object.entries(campos)) {
      const obt = u ? u[campo] : undefined;
      if (obt === undefined || obt === null) anota(campo, 'falta', `UG ${k} ${campo}: esperado ${esperado}`);
      else if (Math.abs(obt - esperado) <= tol(campo, esperado)) anota(campo, 'bien');
      else anota(campo, 'mal', `UG ${k} ${campo}: esperado ${esperado}, sale ${obt}`);
    }
  }
  for (const [nom, tramos] of Object.entries(v.columnas || {})) {
    const col = r.columnas.find(c => c.nombre.replace(/\s/g, '').toUpperCase() === nom.replace(/\s/g, '').toUpperCase());
    for (const [k, a, b] of tramos) {
      const t = col && col.tramos.find(x => x.unidad === k);
      if (!t) anota('columna', 'falta', `${nom} UG ${k} ${a}–${b}: no aparece`);
      else if (Math.abs(t.desde - a) <= 0.15 && Math.abs((t.hasta ?? 99) - b) <= 0.35) anota('columna', 'bien');
      else anota('columna', 'mal', `${nom} UG ${k}: esperado ${a}–${b}, sale ${t.desde}–${t.hasta}`);
    }
  }
  for (const [k, [a, b]] of Object.entries(v.profundidades || {})) {
    const e = r.estratos.find(x => x.unidad === k);
    if (!e || e.desde === null || e.hasta === null) anota('profundidad', 'falta', `UG ${k} ${a}–${b}`);
    else if (Math.abs(e.desde - a) <= 0.3 && Math.abs(e.hasta - b) <= 0.3) anota('profundidad', 'bien');
    else anota('profundidad', 'mal', `UG ${k}: esperado ${a}–${b}, sale ${e.desde}–${e.hasta}`);
  }
  /* un documento que no es un informe —o que no da parámetros— no debe dar estratos */
  if (v.negativo) anota('negativo', r.estratos.length ? 'mal' : 'bien', `no debería salir nada y salen ${r.estratos.length} estratos`);
  if ('freatico' in v) {
    const f = r.freatico;
    if (v.freatico === null) anota('freático', !f || f.ninguno ? 'bien' : 'mal', `esperado sin nivel, sale ${f && f.v}`);
    else if (!f || f.v === null || f.v === undefined) anota('freático', 'falta', `esperado ${v.freatico}`);
    else anota('freático', Math.abs(f.v - v.freatico) <= 0.15 ? 'bien' : 'mal', `esperado ${v.freatico}, sale ${f.v}`);
  }
  const n = (tot.bien - antes.bien) + (tot.falta - antes.falta) + (tot.mal - antes.mal);
  console.log(`  ${nombre.slice(0, 52).padEnd(52)} ${String(tot.bien - antes.bien).padStart(3)}/${n} bien · `
    + `${tot.falta - antes.falta} faltan · ${tot.mal - antes.mal} mal`);
}
const N = tot.bien + tot.falta + tot.mal;
console.log(`\n  TOTAL ${tot.bien}/${N} bien (${(100 * tot.bien / N).toFixed(0)} %) · ${tot.falta} faltan · ${tot.mal} mal`);
console.log('  por dato: ' + Object.entries(porTipo).map(([k, t]) => `${k} ${t.bien}/${t.bien + t.falta + t.mal}`).join(' · '));
