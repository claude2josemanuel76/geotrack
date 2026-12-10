/* Auditoría · GT-08 · Winkler no fiable.
   Excavación de 3 m con hinca D = 0,1, 0,5, 1, 2 y 3 m (voladizo y con codal): ningún resultado
   salido de un Winkler sin converger o no representativo en servicio puede darse por bueno.
   Y si la iteración se agota (forzado), la pantalla no cumple. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { modeloPorDefecto } from '../src/js/core/proyecto.js';
import * as Calc from '../src/js/core/calculo.js';
const { calcular } = Calc, OPC_WINKLER = Calc.OPC_WINKLER || { maxIt: 80 };

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const modelo = (D, codal, el = 'tablestaca') => {
  const m = modeloPorDefecto(); m.geom.H = 3; m.acero.elemento = el;
  if (codal) m.geom.apoyos = [{ z: codal, tipo: 'codal', k: 1e6 }];
  if (D != null) m.verif = { activa: true, L: 3 + D, s: el === 'carril' ? 1 : null };
  return m;
};
/* R29: solo los Winkler de cálculo limitan; el estado de servicio no entra en la valoración final */
const winklers = R => [R.gob.tab && R.gob.tab.E, R.mejorCarril && R.mejorCarril.E].filter(w => w && typeof w.conv === 'boolean');
const aceptado = R => R.dic.todo;

for (const codal of [null, 0.5, 1.5]) for (const el of ['tablestaca', 'carril']) for (const D of [0.1, 0.5, 1, 2, 3, null]) {
  const R = calcular(modelo(D, codal, el), { rapido: true });
  const ws = winklers(R);
  const sinConv = ws.some(w => !w.conv);
  ok(!(aceptado(R) && sinConv), `codal ${codal} ${el} D ${D ?? 'auto'}: aceptado con Winkler sin converger`);
  if (ws.length) ok(R.dic.R.some(x => /Modelo de Winkler \(convergencia\)/.test(x.c)), `codal ${codal} ${el} D ${D ?? 'auto'}: falta la línea de convergencia de Winkler`);
  /* R29: la línea de servicio es de servicio (els) y el dictamen no depende de ninguna línea de servicio */
  const ls = R.dic.R.find(x => /de servicio \(convergencia\)/.test(x.c));
  if (R.desp && typeof R.desp.conv === 'boolean') ok(ls && ls.els === true, `codal ${codal} ${el} D ${D ?? 'auto'}: la convergencia de servicio debe ser informativa`);
  ok(R.dic.todo === R.dic.R.filter(x => !x.els && !x.info && !x.off && !x.recom).every(x => x.ok), `codal ${codal} ${el} D ${D ?? 'auto'}: el servicio entra en el dictamen`);
}

/* H = 5 m con codal a 0,5 m: el Winkler de servicio plastifica más del 60 % y no puede darse por bueno */
for (const el of ['tablestaca', 'carril']) {
  const m = modelo(null, 0.5, el); m.geom.H = 5;
  const R = calcular(m, { rapido: true }), d = R.despElem || R.desp;
  /* R26: el redactor retira la comprobación de representatividad en servicio; queda informada */
  ok(Number.isFinite(d.plast) && !R.dic.R.some(x => /Representatividad/.test(x.c)),
    `H 5 m ${el}: la representatividad en servicio ya no es una comprobación (plastifica el ${Math.round(100 * d.plast)} %)`);
}

/* agotamiento forzado: con 2 iteraciones ningún Winkler converge; la pantalla con codal no puede cumplir */
{
  const R0 = calcular(modelo(null, 0.5), { rapido: true });
  ok(R0.dic.todo, 'control: la pantalla de 3 m con codal cumple');
  const ant = OPC_WINKLER.maxIt; OPC_WINKLER.maxIt = 2;
  let R1; try { R1 = calcular(modelo(null, 0.5), { rapido: true }); } finally { OPC_WINKLER.maxIt = ant; }
  const l = R1.dic.R.find(x => /Modelo de Winkler \(convergencia\)/.test(x.c));
  ok(l && !l.ok && !R1.dic.todo, 'con la iteración agotada la pantalla no cumple: ' + (l ? l.v : 'sin línea'));
  console.log('forzado →', l && l.v);
}
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
