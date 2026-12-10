/* Auditoría · GT-17 · Valores por defecto silenciosos.
   Cero legítimo, null, NaN, texto y campo ausente: se distinguen; el inválido se sustituye
   solo para poder calcular y se avisa; el ausente queda anotado como «por defecto». */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
const V = await import('../src/js/core/valores.js').catch(() => ({}));
import { modeloPorDefecto } from '../src/js/core/proyecto.js';
import { calcular, exigencias } from '../src/js/core/calculo.js';
import * as Za from '../src/js/core/zapata/modelo.js';
import { calcularZapata, exigenciasZapata } from '../src/js/core/zapata/calculo.js';
import * as Lo from '../src/js/core/losa/modelo.js';
import { calcularLosa } from '../src/js/core/losa/calculo.js';
import * as Mu from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
ok(typeof V.lector === 'function', 'falta el lector con registro');
if (V.lector) {
  const reg = [], v = V.lector(reg);
  ok(v(0, 0.3, 'a', { cero: true }) === 0 && reg.length === 0, 'cero legítimo: se conserva sin anotar');
  ok(v(0, 2, 'b') === 2 && reg.at(-1).tipo === 'sustituido' && /cero/.test(reg.at(-1).motivo), 'cero no admitido: sustituido y anotado');
  ok(v(null, 2, 'c') === 2 && reg.at(-1).motivo === 'vacío', 'null: sustituido como vacío');
  ok(v(NaN, 2, 'd') === 2 && reg.at(-1).motivo === 'no es un número', 'NaN: sustituido');
  ok(v('abc', 2, 'e') === 2 && reg.at(-1).tipo === 'sustituido', 'texto: sustituido');
  ok(v('1,7', 2, 'f') === 1.7, 'texto con coma decimal válido: se lee');
  ok(v(undefined, 2, 'g') === 2 && reg.at(-1).tipo === 'por defecto', 'ausente: por defecto, anotado aparte');
  ok(V.avisosSustitucion(reg).length === 1 && !/ g =/.test(V.avisosSustitucion(reg)[0]), 'solo los inválidos generan aviso');
}
/* pantalla: un FS de sifonamiento inválido (null) en el marco del redactor se avisa */
{
  const m = modeloPorDefecto(); m.normativa.marco = 'asd'; m.normativa.sif = null; m.normativa.glo = 1.6;
  const EX = exigencias(m.normativa);
  ok(EX.sif === 2.0 && (EX.sustituciones || []).some(r => r.campo === 'sif' && r.tipo === 'sustituido'), 'pantalla: sif null → 2,0 anotado');
  const R = calcular(m, { rapido: true });
  ok(R.avisos.some(a => /sif = null/.test(a)), 'pantalla: el cálculo lo avisa');
}
/* zapata: ψ2 = 0 legítimo; asiento NaN avisado */
{
  const z = Za.modeloPorDefecto(); z.normativa.psi2 = 0; z.normativa.asiento = NaN;
  const EX = exigenciasZapata(z.normativa);
  ok(EX.psi2 === 0, 'zapata: ψ2 = 0 se conserva');
  const R = calcularZapata(z);
  ok(R.avisos.some(a => /asiento = null|asiento = NaN|asiento =/.test(a)), 'zapata: asiento NaN avisado');
}
/* losa: Poisson 0 legítimo (antes se cambiaba por 0,2 sin decir nada) */
{
  const l = Lo.modeloPorDefecto(); l.material.nu = 0;
  const R = calcularLosa(l);
  ok(R.mat ? R.mat.nu === 0 : !R.avisos.some(a => /material\.nu/.test(a)), 'losa: ν = 0 se conserva');
  const l2 = Lo.modeloPorDefecto(); l2.material.phiPunz = '';
  ok(calcularLosa(l2).avisos.some(a => /material\.phiPunz/.test(a)), 'losa: diámetro de los cercos vacío avisado');
}
/* muro: recubrimiento texto */
{
  const m = Mu.modeloPorDefecto(); m.geom.modo = 'manual'; m.material.peso = 'x';
  ok(calcularMuro(m).avisos.some(a => /material\.peso = "x"/.test(a)), 'muro: peso «x» avisado');
  const m0 = Mu.modeloPorDefecto(); m0.geom.modo = 'manual';
  ok(!calcularMuro(m0).avisos.some(a => /sustituidos/.test(a)), 'modelo por defecto: ninguna sustitución');
}
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
