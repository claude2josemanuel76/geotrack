/* Pruebas del enlace con GeoTrack Bulbo: exportar los tirantes, calcularlos en
   Bulbo y volver con la adherencia de cada estrato. Ejecutar con: npm test */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { calcular } from '../src/js/core/calculo.js';
import { modeloPorDefecto } from '../src/js/core/proyecto.js';
import { tauLimite } from '../src/js/core/anclaje.js';
import { exportarABulbo, leerAdherenciasBulbo, aplicarAdherencias, quitarAdherencias, huellaEstrato,
         tauBulbo, sigmaV } from '../src/js/core/enlaceBulbo.js';
import { normalizar, aTexto, leerTexto } from '../bulbo/src/js/modelo.js';
import { aLimAbaco } from '../bulbo/src/js/core/bulbo.js';

let fallos = 0, total = 0;
const ok = (c, m) => { total++; if (!c) { fallos++; console.log('  FALLO:', m); } };
const cerca = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, `${m}: ${a} frente a ${b}`);
console.log('GeoTrack · enlace con GeoTrack Bulbo\n');

const m = modeloPorDefecto();
m.geom.H = 6;
m.geom.apoyos = [{ z: 1.5, tipo: 'anclaje', k: 20000 }];
const R = calcular(m);
const t = R.tirantes.lista[0];
ok(t.tauOrigen === 'estimado', 'sin enlace, rozamiento presuntivo');

/* 1 · exportar */
const doc = exportarABulbo(m, R);
const a = doc.anclajes[0];
ok(doc.formato === 'geotrack-bulbo' && doc.version === 2 && doc.anclajes.length === 1, 'documento .bulbo con un anclaje');
cerca(a.PN, t.PN, 1e-3, 'carga nominal');
ok(a.tirante.n === t.nCord && a.DN === t.dp && a.tipo === t.situacion, 'cordones, diámetro y situación');
cerca(a.tramos.reduce((s, x) => s + x.l, 0), t.Lb, 1e-2, 'los tramos suman el bulbo');
ok(a.tramos.every(x => x.estrato && m.estratos[x.estrato.i].n === x.estrato.n), 'cada tramo sabe de qué estrato viene');
a.tramos.forEach(x => {
  const s = m.estratos[x.estrato.i];
  ok(s.dr === 'coh' ? x.terreno === 'arcillas' && Math.abs(x.valor - 2 * s.cu / 1000) < 1e-3
                    : x.terreno === 'arenas' && x.valor === s.N, `${s.n}: terreno y dato del ábaco`);
});
cerca(sigmaV([{ e: 3, g: 18, gs: 20 }, { e: 10, g: 19, gs: 21 }], 8, 2), 2 * 18 + 1 * (20 - 9.81) + 5 * (21 - 9.81), 1e-9, 'σ′v');
cerca(sigmaV([{ e: 3, g: 18 }], 5, 99), 90, 1e-9, 'σ′v por debajo del último estrato');

/* 2 · GeoTrack Bulbo lo abre, lo calcula y lo guarda con la sección de enlace */
const enBulbo = normalizar(JSON.parse(JSON.stringify(doc)));
ok(enBulbo.anclajes[0].geo && enBulbo.anclajes[0].tramos[0].estrato, 'Bulbo conserva la geometría y el origen');
const guardado = JSON.parse(aTexto(enBulbo));
ok(guardado.enlace.tramos.length === a.tramos.length, 'Bulbo devuelve un resultado por tramo');
ok(JSON.stringify(leerTexto(aTexto(enBulbo))) === JSON.stringify(enBulbo), 'y lo vuelve a abrir igual');

/* 3 · importar en GeoTrack */
const res = leerAdherenciasBulbo(guardado, m.estratos, m.anclaje.situacion);
ok(res.lista.length >= 1, 'hay adherencias para los estratos del bulbo');
const x0 = res.lista[0], s0 = m.estratos[x0.i], tr0 = a.tramos.find(x => x.estrato.i === x0.i);
const aLim = aLimAbaco(tr0.terreno, 'IU', { [tr0.entrada]: tr0.valor }).aLim;
cerca(x0.tau, aLim * 1000, 1e-6, 'por el ábaco, τ equivalente = a_lim (a_adm · F3)');
m.estratos = aplicarAdherencias(m.estratos, res.lista, 'prueba.bulbo');
ok(tauBulbo(m.estratos[x0.i]) === Math.round(x0.tau * 10) / 10 && tauLimite(m.estratos[x0.i]) === tauBulbo(m.estratos[x0.i]),
   'el estrato usa la adherencia de Bulbo');
const R2 = calcular(m);
const t2 = R2.tirantes.lista[0];
ok(['bulbo', 'mixto'].includes(t2.tauOrigen), 'el tirante dice de dónde sale τ');
console.log('  ', s0.n, '· τ presuntivo', tauLimite({ ...s0, bulbo: undefined }), 'kPa → Bulbo', tauBulbo(m.estratos[x0.i]),
  'kPa · bulbo', t.Lb.toFixed(2), '→', t2.Lb.toFixed(2), 'm');

/* 4 · si el estrato cambia, la adherencia deja de valer */
const cambiado = m.estratos.map((s, i) => (i === x0.i ? { ...s, N: (+s.N || 0) + 5, cu: (+s.cu || 0) + 5 } : s));
ok(tauBulbo(cambiado[x0.i]) === null, 'con otro N o cu, la adherencia importada no se usa');
ok(m.estratos[x0.i].bulbo.huella === huellaEstrato(s0), 'la huella es la del estrato importado');
const otro = leerAdherenciasBulbo(guardado, cambiado, m.anclaje.situacion);
ok(!otro.lista.some(x => x.i === x0.i) && otro.avisos.some(v => v.includes('no corresponden')), 'tramos ajenos se descartan y se avisa');

/* 5 · quitar y errores */
m.estratos = quitarAdherencias(m.estratos);
ok(m.estratos.every(s => !s.bulbo) && calcular(m).tirantes.lista[0].tauOrigen === 'estimado', 'quitar vuelve al presuntivo');
let e1 = null; try { leerAdherenciasBulbo({ formato: 'geotrack-bulbo', anclajes: [] }, m.estratos); } catch (e) { e1 = e.message; }
ok(/guárdalo/.test(e1), 'archivo sin resultados: pide guardarlo en Bulbo');
let e2 = null; try { exportarABulbo(m, { tirantes: null }); } catch (e) { e2 = e.message; }
ok(/tirantes/.test(e2), 'sin tirantes no se exporta');
const sit = leerAdherenciasBulbo(guardado, quitarAdherencias(m.estratos), 'permanente');
ok(sit.avisos.some(v => v.includes('permanente')), 'situación distinta: aviso');

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
