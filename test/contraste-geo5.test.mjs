/* Contraste con GEO5 «Diseño de muros pantalla»: cada resultado de GEO5 ya anotado en
   herramientas/contraste-geo5/resultados-geo5.json debe coincidir con GeoTrack (Criterios:
   GEO5) con la tolerancia del 2 %. Lo que aún no se ha calculado en GEO5 queda pendiente
   y no cuenta. Ejecutar con: npm test */
import { contrastar } from '../herramientas/contraste-geo5.mjs';

const { filas, tolerancia } = contrastar();
let fallos = 0, total = 0;
console.log('HINCA Suite · contraste con GEO5\n');
const pendientes = filas.filter(r => r.dif == null).length;
for (const r of filas.filter(x => x.dif != null)) {
  total++;
  const ok = Math.abs(r.dif) <= tolerancia;
  if (!ok) { fallos++; console.log(`  FALLO: ${r.caso} ${r.magnitud} GeoTrack ${r.geotrack.toFixed(3)} frente a GEO5 ${r.geo5} (${(100 * r.dif).toFixed(1)} %)`); }
}
/* los casos tienen que calcularse aunque falten los de GEO5 */
const sinCalculo = filas.filter(r => r.geotrack == null && ['D', 'L', 'Mmax'].includes(r.magnitud));
total++;
if (sinCalculo.length) { fallos++; console.log('  FALLO: GeoTrack no calcula', [...new Set(sinCalculo.map(r => r.caso))].join(', ')); }
console.log(`${pendientes} magnitudes pendientes de calcular en GEO5`);
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
