/* GT2-39 · NaN, +∞ y −∞ se escriben distinto: un NaN no puede leerse como seguridad ilimitada.
   GT2-41 · Un nombre con comillas no rompe el atributo data-c de la tabla de trazabilidad. */
import { mod, ok, fin } from './_comun.mjs';
const F = await mod('src/js/core/formato.js');
const T = await mod('src/js/core/traza.js');
let ID = 'GT2-39';
const a = [NaN, Infinity, -Infinity].map(x => F.abajo(x)), r = [NaN, Infinity, -Infinity].map(x => F.arriba(x));
console.log(`   abajo: ${a.join(' | ')} · arriba: ${r.join(' | ')} · pareja(NaN, 2): ${F.pareja(NaN, 2).join(' / ')}`);
ok(new Set(a).size === 3 && new Set(r).size === 3, ID, 'los tres valores se distinguen');
ok(a[1] === '∞' && r[1] === '∞', ID, '+∞ se sigue escribiendo «∞»');
ok(a[0] !== '∞' && r[0] !== '∞' && F.pareja(NaN, 2)[0] !== '∞' && F.minimo(NaN, 1.5)[0] !== '∞', ID, 'NaN no aparece como «∞»');
ok(!/∞/.test(a[2]) || /[−-]/.test(a[2]), ID, '−∞ lleva su signo');
ok(F.abajo(1.4988) === '1,49' && F.arriba(2.001) === '2,01', ID, 'los finitos, como antes');
ID = 'GT2-41';
const nombre = 'Camión "pesado" 4\'2 <ejes>';
const html = T.tablaTrazabilidad([{ c: nombre, ok: true, v: 1, e: 1 }]);
const m = html.match(/data-c="([^"]*)"/);
const deco = m ? m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') : null;
console.log(`   data-c: ${m ? m[1] : '(no encontrado)'}`);
ok(deco === nombre, ID, 'el atributo contiene el nombre entero');
ok(!/data-c="[^"]*"[^ >]*pesado/.test(html), ID, 'las comillas no cierran el atributo');
fin('GT2-39/41');
