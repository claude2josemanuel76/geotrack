/* Auditoría · GT-25 · Esquema de proyecto: tipo desconocido, versión futura, lista, null, texto,
   secciones con forma equivocada y proyecto válido; errores claros antes de migrar. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
const E = await import('../src/js/core/esquema.js').catch(() => ({}));
import * as P from '../src/js/core/proyecto.js';
import * as Mu from '../src/js/core/muro/modelo.js';
import * as Za from '../src/js/core/zapata/modelo.js';
import * as Lo from '../src/js/core/losa/modelo.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const msg = f => { try { f(); return null; } catch (e) { return e instanceof TypeError ? 'TypeError: ' + e.message : e.message; } };
const MODS = [['pantalla', P, 'hinca'], ['muro', Mu, 'muro'], ['zapata', Za, 'zapata'], ['losa', Lo, 'losa']];
for (const [n, M, id] of MODS) {
  const valido = { ...M.modeloPorDefecto(), modulo: id, esquema: M.ESQUEMA };
  ok(msg(() => M.migrar(JSON.parse(JSON.stringify(valido)))) === null, `${n}: proyecto válido se abre`);
  const malos = {
    null: null, lista: [1, 2], texto: 'hola', número: 7,
    'versión futura': { ...valido, esquema: M.ESQUEMA + 1 },
    'versión texto': { ...valido, esquema: 'abc' },
    'versión decimal': { ...valido, esquema: 1.5 },
    'versión cero': { ...valido, esquema: 0 },
    'tipo desconocido': { ...valido, modulo: 'presa' },
    'sección como texto': { ...valido, geom: 'abc' },
    'sección como lista': { ...valido, obra: [1] },
    'estratos no lista': { ...valido, estratos: { a: 1 } },
  };
  for (const [k, p] of Object.entries(malos)) {
    const m = msg(() => M.migrar(p));
    ok(m && !/^TypeError/.test(m) && m.length > 20, `${n} · ${k}: error claro → ${m}`);
  }
  const otro = MODS.find(x => x[2] !== id)[2];
  ok(/módulo de/.test(msg(() => M.migrar({ ...valido, modulo: otro })) || ''), `${n}: un proyecto de otro módulo se rechaza`);
}
if (E.leerProyecto) {
  ok(/no es JSON válido/.test(msg(() => E.leerProyecto('{roto'))), 'texto que no es JSON');
  ok(/null/.test(msg(() => E.leerProyecto('null'))), 'JSON null');
  ok(/lista/.test(msg(() => E.leerProyecto('[]'))), 'JSON lista');
  ok(E.leerProyecto(JSON.stringify({ modulo: 'muro', esquema: 1 })).modulo === 'muro' && E.leerProyecto('{}').modulo === 'hinca', 'módulo por defecto: pantallas');
} else ok(false, 'falta leerProyecto');
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
