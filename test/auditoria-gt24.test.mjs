/* Auditoría · GT-24 · Terreno sustituido al migrar.
   Un proyecto sin estratos (sin la clave, vacío o null) no puede abrirse con el terreno
   de ejemplo: se abre sin terreno y el cálculo queda bloqueado por validar(). Uno válido
   se abre con su terreno tal cual (antes = después). En los cuatro módulos. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import * as Z from '../src/js/core/zapata/modelo.js';
import * as M from '../src/js/core/muro/modelo.js';
import * as L from '../src/js/core/losa/modelo.js';
import * as P from '../src/js/core/proyecto.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
for (const [nom, Mod] of Object.entries({ pantalla: P, muro: M, zapata: Z, losa: L })) {
  const ejemplo = JSON.stringify(Mod.modeloPorDefecto().estratos);
  for (const [caso, poner] of [['sin la clave', p => { delete p.estratos; }], ['vacío', p => { p.estratos = []; }], ['null', p => { p.estratos = null; }]]) {
    const p = JSON.parse(JSON.stringify(Mod.modeloPorDefecto())); poner(p);
    let m, err = null; try { m = Mod.migrar(p); } catch (e) { err = e; }
    ok(!err, `${nom} ${caso}: migrar lanza ${err && err.message}`);
    if (!m) continue;
    ok(Array.isArray(m.estratos) && m.estratos.length === 0, `${nom} ${caso}: se le ha puesto terreno (${m.estratos && m.estratos.length} estratos)`);
    ok(JSON.stringify(m.estratos) !== ejemplo, `${nom} ${caso}: tiene el terreno de ejemplo`);
    ok(Mod.validar(m).some(e => /al menos un estrato/.test(e)), `${nom} ${caso}: el cálculo no queda bloqueado`);
  }
  /* válido: antes = después */
  const p = JSON.parse(JSON.stringify(Mod.modeloPorDefecto()));
  p.estratos = [{ ...p.estratos[0], n: 'Arcilla de obra', e: 7.25, phi: 21, c: 12 }];
  const antes = JSON.stringify(p.estratos), m = Mod.migrar(JSON.parse(JSON.stringify(p)));
  ok(JSON.stringify(m.estratos) === antes, `${nom}: el terreno válido cambia al migrar`);
}
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
