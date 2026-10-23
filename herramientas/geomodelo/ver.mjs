/* Renglones de unas páginas de un informe de entrenamiento, con un filtro.
     node herramientas/geomodelo/ver.mjs <trozo del nombre> <págs: 3 | 3-7> [regex] */
import { documentos } from './etiquetar.mjs';
const [nom, pags, filtro] = process.argv.slice(2);
const d = documentos().find(x => x.nombre.toLowerCase().includes(nom.toLowerCase()));
const [a, b] = String(pags).split('-').map(Number);
const re = filtro ? new RegExp(filtro, 'i') : null;
for (let n = a; n <= (b || a); n++) {
  const p = d.paginas[n - 1];
  if (!p) continue;
  p.renglones.forEach((r, i) => { if (!re || re.test(r.texto)) console.log(`p${n}:${i}`.padEnd(8) + r.texto.slice(0, 130)); });
}
