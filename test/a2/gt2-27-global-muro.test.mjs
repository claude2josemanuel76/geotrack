/* GT2-27 · Global del muro con una situación sin círculo válido: no se pierde y la
   global queda sin resolver; con las dos resueltas, manda la menor. */
import { mod, ok, fin, RAIZ } from './_comun.mjs';
const G = await mod('src/js/core/muro/global.js');
const ID = 'GT2-27';
ok(typeof G.combinarFasesGlobal === 'function', ID, 'la combinación de situaciones es comprobable');
if (G.combinarFasesGlobal) {
  const c = G.combinarFasesGlobal([{ fase: 'CP', r: null }, { fase: 'LP', r: { FS: 1.9, fiable: true } }]);
  ok(c && c.sinCirculo.length === 1 && c.sinCirculo[0] === 'CP', ID, 'CP sin círculo y LP FS 1,9: CP queda registrada');
  ok(c.porFase.length === 2, ID, 'informa las dos situaciones');
  const d = G.combinarFasesGlobal([{ fase: 'CP', r: { FS: 2.4, fiable: false } }, { fase: 'LP', r: { FS: 1.7, fiable: true } }]);
  ok(d.FS === 1.7 && d.fase === 'LP' && d.fiable === false && !d.sinCirculo.length, ID, 'manda la menor y basta una no fiable');
  ok(G.combinarFasesGlobal([{ fase: 'LP', r: null }]) === null, ID, 'sin ningún círculo: null, como antes');
}
/* el dictamen del muro: con sinCirculo la global no se da por resuelta */
const src = (await import('node:fs')).readFileSync(RAIZ + '/src/js/core/muro/calculo.js', 'utf8');
ok(/sinCirculo/.test(src), ID, 'el dictamen del muro trata la situación sin círculo');
fin('GT2-27');
