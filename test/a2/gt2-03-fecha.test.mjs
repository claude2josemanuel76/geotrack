/* GT2-03 · La fecha de la memoria: una válida se escribe dd.mm.aaaa y una malformada se escribe tal
   cual, sin romper el HTML (lista() ya escapa: no había inyección) y sin escaparse dos veces. */
import { mod, ok, fin } from './_comun.mjs';
globalThis.document = globalThis.document || { createElementNS: () => ({ setAttribute() {}, appendChild() {}, outerHTML: '' }) };
const I = await mod('src/js/ui/informe.js');
const ID = 'GT2-03';
const dd = v => { const h = I.lista([['Fecha', I.fecha(v)]]); return h.match(/<dd>([\s\S]*?)<\/dd>/)[1]; };
const casos = [['2026-12-11', '11.12.2026'], ['', '—'], ['mañana', 'mañana'],
  ['<b>1</b>-2-3', '&lt;b&gt;1&lt;/b&gt;-2-3'], ['A&B', 'A&amp;B'], ['2026-1-5', '05.01.2026'], ['1-2-3', '1-2-3']];
for (const [v, esperado] of casos) {
  const r = dd(v);
  console.log(`   «${v}» → ${r}`);
  ok(r === esperado, ID, `«${v}» se escribe ${esperado}`);
  ok(!/<(?!\/?dd)/.test(r), ID, `«${v}» no mete etiquetas`);
}
fin(ID);
