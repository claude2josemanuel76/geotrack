/* 3.13.5 · Órbita libre con desplazamiento en las cuatro perspectivas (pantalla, foso, muro,
   zapata): con cualquier giro, picado de −1,30 a 1,50 rad, zoom y desplazamiento, el dibujo
   sale sin valores no finitos; el desplazamiento mueve el dibujo y la pantalla recuerda el
   acimut y el picado con que ha dibujado. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import * as P from '../src/js/core/proyecto.js';
import { calcular } from '../src/js/core/calculo.js';
import { calcularFoso } from '../src/js/core/foso.js';
import { vista3D } from '../src/js/ui/vista3d.js';
import { vistaFoso3D, PICADO_FOSO } from '../src/js/ui/fosovista.js';
import { PICADO_LIBRE } from '../src/js/ui/escena3d.js';
import * as Mu from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';
import { muro3D, camaraMuroInicial } from '../src/js/ui/muro/vista3d.js';
import * as Za from '../src/js/core/zapata/modelo.js';
import { calcularZapata } from '../src/js/core/zapata/calculo.js';
import { zapata3D, camaraZapataInicial } from '../src/js/ui/zapata/vista3d.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const malo = s => /NaN|Infinity|undefined/.test(s);
const primerPunto = s => (s.match(/<polygon points="([-\d.]+),([-\d.]+)/) || []).slice(1).map(Number);
/* 3.20.0: el picado ya no baja de −15°. Desde debajo del terreno la vista confundía (se veía
   la cimentación por abajo y el terreno del revés) y no enseñaba nada que no se vea desde el
   nivel del suelo; antes llegaba a −74°. */
ok(PICADO_LIBRE[0] < -0.2 && PICADO_LIBRE[0] > -0.3 && PICADO_LIBRE[1] >= 1.45 && PICADO_FOSO === PICADO_LIBRE, 'picado de −15° a casi cenital');
const cams = [{ az: 0.6, el: PICADO_LIBRE[0], zoom: 1 }, { az: 3.5, el: PICADO_LIBRE[1], zoom: 6, px: 300, py: -200 },
              { az: -2, el: 0, zoom: 0.3, px: -500, py: 400 }, { az: 1.2, el: 0.4, zoom: 1.5 }];

const mp = P.modeloPorDefecto(), RP = calcular(mp);
const mf = P.modeloPorDefecto(); mf.tipo = 'foso'; mf.geom.H = 5; mf.foso = { ...mf.foso, B: 6, L: 8, arriostramiento: 'codales', nB: 1, nL: 1 };
const F = calcularFoso(mf);
const mm = Mu.modeloPorDefecto(), RM = calcularMuro(mm);
const mz = Za.modeloPorDefecto(), RZ = calcularZapata(mz);
const vistas = {
  pantalla: K => vista3D(RP, K),
  foso: K => vistaFoso3D(F, mf, K),
  muro: K => muro3D(mm, RM.G, { ...camaraMuroInicial(), ...K }, 'transparente'),
  zapata: K => zapata3D(mz, RZ, { ...camaraZapataInicial(), ...K }, 'opaco'),
};
for (const [n, f] of Object.entries(vistas)) {
  for (const c of cams) ok(!malo(f({ ...c })), `${n}: dibujo sin valores no finitos con ${JSON.stringify(c)}`);
  const a = primerPunto(f({ az: 0.7, el: 0.5, zoom: 1, px: 0, py: 0 })), b = primerPunto(f({ az: 0.7, el: 0.5, zoom: 1, px: 40, py: -25 }));
  ok(Math.abs(b[0] - a[0] - 40) < 0.2 && Math.abs(b[1] - a[1] + 25) < 0.2, `${n}: el desplazamiento mueve el dibujo 40 y −25 (${a} → ${b})`);
}
const c0 = {}; vista3D(RP, c0);
ok(Number.isFinite(c0.azUsado) && c0.elUsado > 0.1 && c0.elUsado < 0.8, 'pantalla: recuerda el acimut y el picado de partida');
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
