/* Auditoría · GT-02 · Coeficientes inválidos.
   Negativos, cero, NaN, infinito, texto y ψ2 fuera de [0, 1] se rechazan en los cuatro
   módulos (validar, que es lo que bloquea el cálculo en la interfaz); los valores válidos
   por debajo del mínimo del CTE se admiten con aviso; los de por defecto, sin nada. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import * as Z from '../src/js/core/zapata/modelo.js';
import * as M from '../src/js/core/muro/modelo.js';
import * as L from '../src/js/core/losa/modelo.js';
import * as P from '../src/js/core/proyecto.js';
import { calcularZapata } from '../src/js/core/zapata/calculo.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const malos = [-3, 0, NaN, Infinity, -Infinity, 'abc', ''];
const rechaza = (Mod, ajustar) => { const m = Mod.modeloPorDefecto(); ajustar(m); return Mod.validar(m).length > 0; };

for (const Mod of [Z, M, L, P]) ok(Mod.validar(Mod.modeloPorDefecto()).length === 0, 'control: el modelo por defecto es válido');

/* zapata: los del auditor y más */
for (const k of ['hund', 'desliz', 'vuelco']) for (const v of [...malos, 0.5])
  ok(rechaza(Z, m => { m.normativa[k] = v; }), `zapata ${k} = ${String(v)} se acepta`);
for (const v of [-0.1, 1.5, 2, NaN, Infinity]) ok(rechaza(Z, m => { m.normativa.psi2 = v; }), `zapata psi2 = ${v} se acepta`);
for (const v of [-25, 0, NaN]) ok(rechaza(Z, m => { m.normativa.asiento = v; }), `zapata asiento = ${v} se acepta`);
for (const v of [0, 1]) ok(!rechaza(Z, m => { m.normativa.psi2 = v; }), `zapata psi2 = ${v} (límite válido) se rechaza`);
/* excepción justificada: FS = 2,5 a hundimiento es válido, pero se avisa */
{
  const m = Z.modeloPorDefecto(); m.normativa.hund = 2.5;
  ok(Z.validar(m).length === 0, 'zapata hund = 2,5: válido');
  const R = calcularZapata(m);
  ok((R.avisos || []).some(a => /por debajo del mínimo/.test(a)), 'zapata hund = 2,5: se avisa del mínimo del CTE');
  const R0 = calcularZapata(Z.modeloPorDefecto());
  ok(!(R0.avisos || []).some(a => /por debajo del mínimo/.test(a)), 'control: sin aviso con los valores del CTE');
}
/* muro: ψ2 siempre; coeficientes solo con los criterios del redactor */
for (const v of [-0.2, 3, NaN]) ok(rechaza(M, m => { m.hip.psi2 = v; }), `muro psi2 = ${v} se acepta`);
for (const [k, v] of [['vuelco', -2], ['desliz', 0], ['glo', NaN], ['gG', 0.8], ['gQ', Infinity]])
  ok(rechaza(M, m => { m.normativa.marco = 'man'; m.normativa[k] = v; }), `muro (redactor) ${k} = ${v} se acepta`);
ok(!rechaza(M, m => { m.normativa.vuelco = -2; }), 'muro con el CTE: el vuelco guardado no se usa y no bloquea');
/* losa */
for (const [k, v] of [['psi2', 2], ['psi2', -1], ['asiento', -50], ['distorsion', 0], ['sadm', NaN], ['simplificar', -5]])
  ok(rechaza(L, m => { m.normativa[k] = v; }), `losa ${k} = ${v} se acepta`);
/* pantalla, según el marco */
for (const [marco, k, v] of [['man', 'glo', -1.8], ['man', 'pas', 0], ['asd', 'sif', NaN], ['lsd', 'gR', 0.5], ['lsd', 'gG', Infinity]])
  ok(rechaza(P, m => { m.normativa.marco = marco; m.normativa[k] = v; }), `pantalla (${marco}) ${k} = ${v} se acepta`);
ok(rechaza(P, m => { m.normativa.marco = 'geo5'; m.normativa.g5 = { ...m.normativa.g5, reduc: 1.5 }; }), 'pantalla (geo5) reducción de la pasiva 1,5 se acepta');
ok(!rechaza(P, m => { m.normativa.gR = -1; }), 'pantalla con el CTE: un γR guardado que no se usa no bloquea');

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
