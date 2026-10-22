/* Entrena sin un informe y enseña en qué discrepa del etiquetado de ese
   informe: sirve para encontrar errores del modelo… y de las etiquetas.
     node herramientas/geomodelo/diferencias.mjs <trozo del nombre> [clase] */
import { Clasificador, ejemplosDe, CLASES } from '../../src/js/core/geomodelo/clasificador.js';
import { documentos, etiquetador } from './etiquetar.mjs';
import { corpusSintetico, crearAzar } from './sintetico.mjs';
const [filtro, solo] = process.argv.slice(2);
const DIM = 1 << 16, PESO = { otro: 0.35 };
const az = crearAzar(5);
const reales = documentos();
const objetivo = reales.find(d => d.nombre.toLowerCase().includes(filtro.toLowerCase()));
const train = corpusSintetico(300).flatMap(({ doc, etiquetas }) => ejemplosDe(doc, (p, i) => etiquetas[p.n + ':' + i], DIM, PESO));
for (const d of reales) if (d !== objetivo) {
  const e = ejemplosDe(d, etiquetador(d), DIM, PESO);
  const o = CLASES.indexOf('otro');
  train.push(...e.filter(x => x.y !== o), ...e.filter(x => x.y === o).filter(() => az() < 0.3));
}
const m = new Clasificador({ dim: DIM }).entrenar(train, { epocas: 5 });
const et = etiquetador(objetivo);
for (const p of objetivo.paginas) p.renglones.forEach((r, i, R) => {
  const y = et(p, i, r);
  const c = m.clasificar(r, { previo: R[i - 1], siguiente: R[i + 1], pos: i / Math.max(R.length - 1, 1) });
  if (y && c.clase !== y && (!solo || c.clase === solo || y === solo))
    console.log(`  ${p.n}:${i} etiqueta ${y.padEnd(11)} modelo ${c.clase.padEnd(11)} ${(c.p * 100).toFixed(0).padStart(3)} %  ${r.texto.slice(0, 110)}`);
});
