/* Auditoría · GT-09 · Anclajes según el CTE.
   150 kN/m, separación 2,5 m, 25°: carga nominal 413,77 kN. Pd = 1,20·PN (provisional) o
   1,50·PN (permanente), una sola vez, también cuando la reacción llega ya mayorada por el
   marco (EC7, γG 1,35). Tendón, adherencia tendón-lechada y arrancamiento comprobados con Pd. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { calcularTirante, CORDON } from '../src/js/core/anclaje.js';
import { modeloPorDefecto, migrar } from '../src/js/core/proyecto.js';
import { calcular } from '../src/js/core/calculo.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const cerca = (a, b, t = 0.01) => Math.abs(a - b) <= t;
const m0 = modeloPorDefecto();
const est = m0.estratos;
const base = { z: 1, zPie: 9, H: 6, estratos: est, beta: 25, sh: 2.5, dp: 150, libreMin: 5 };

const PN = 150 * 2.5 / Math.cos(25 * Math.PI / 180);
ok(cerca(PN, 413.77), 'nominal de referencia 413,77 kN');
for (const [sit, F, FR] of [['provisional', 1.2, 1.45], ['permanente', 1.5, 1.65]]) {
  for (const gF of [1, 1.35]) {
    const t = calcularTirante({ ...base, Rh: 150 * gF, gF, situacion: sit });
    ok(t.PN !== undefined && cerca(t.PN, 413.77), `${sit}, Rh ×${gF}: PN = ${t.PN} (413,77)`);
    ok(t.Pd !== undefined && cerca(t.Pd, F * 413.77, 0.02), `${sit}, Rh ×${gF}: Pd = ${t.Pd} (${(F * 413.77).toFixed(2)}): una sola mayoración`);
    ok(cerca(t.Rd, t.Rk / FR, 1e-6) && t.Rd >= t.Pd * 0.999, `${sit}: arrancamiento Ra,d = Rk/${FR} ≥ Pd`);
    const fd = Math.min(CORDON.fpk / 1.3, CORDON.fp01k / 1.15);
    ok(t.RdTendon !== undefined && t.nCord * CORDON.A * fd / 1000 >= t.Pd * 0.999 && (t.nCord - 1) * CORDON.A * fd / 1000 < t.Pd,
      `${sit}: tendón justo con ${t.nCord} cordones`);
    ok(t.RdAdh !== undefined && t.RdAdh >= t.Pd * 0.999, `${sit}: adherencia tendón-lechada ${t.RdAdh} ≥ Pd`);
    console.log(`${sit} ×${gF}: PN ${t.PN?.toFixed(2)} · Pd ${t.Pd?.toFixed(2)} · ${t.nCord} cordones · bulbo ${t.Lb.toFixed(2)} m · Ra,d ${t.Rd.toFixed(1)} · tendón ${t.RdTendon?.toFixed(1)} · adherencia ${t.RdAdh?.toFixed(1)}`);
  }
}
/* en el programa: pantalla con tirante, EC7 (γG 1,35) frente a CTE: el bulbo no puede salir 1,35 veces más largo por duplicar */
{
  const mk = marco => { const m = modeloPorDefecto(); m.geom.H = 5; m.geom.apoyos = [{ z: 1, tipo: 'anclaje', k: 1e5 }]; m.normativa.marco = marco; return m; };
  const Rc = calcular(mk('cte'), { rapido: true }), Re = calcular(mk('ec7'), { rapido: true });
  const tc = Rc.tirantes.lista[0], te = Re.tirantes.lista[0];
  ok(te.gF === 1.35 && cerca(te.Pd, 1.2 * te.N / 1.35, 0.01), 'EC7: Pd = 1,20 × (N / 1,35)');
  ok(Rc.dic.R.some(x => /Arrancamiento del tirante/.test(x.c) && /PN = .*Pd = /.test(x.v)), 'el dictamen escribe PN y Pd');
  console.log('CTE: N', tc.N.toFixed(1), 'PN', tc.PN?.toFixed(1), 'Pd', tc.Pd?.toFixed(1), '· EC7: N', te.N.toFixed(1), 'PN', te.PN?.toFixed(1), 'Pd', te.Pd?.toFixed(1));
}
/* situación por defecto: la del elemento en los proyectos anteriores */
{
  const p = modeloPorDefecto(); delete p.anclaje.situacion; p.obra.elem = 'Pantalla definitiva de contención';
  ok(migrar(p).anclaje.situacion === 'permanente', 'proyecto anterior de contención definitiva: anclaje permanente');
  const q = modeloPorDefecto(); delete q.anclaje.situacion;
  ok(migrar(q).anclaje.situacion === 'provisional', 'proyecto anterior provisional: anclaje provisional');
}
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
