/* Pruebas de la forma del terreno del trasdós: horizontal, talud indefinido,
   talud con meseta y berma con talud y meseta. Ejecutar con: npm test */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { calcular, KaCo, terrenoDe, alturaTerreno, sobrecargaTerreno } from '../src/js/core/calculo.js';
import { modeloPorDefecto, migrar, validar, ESQUEMA } from '../src/js/core/proyecto.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const cerca = (a, b, t = 0.005) => Math.abs(a - b) <= t;

console.log('HINCA Suite · forma del terreno del trasdós\n');

/* 1 · Coulomb con talud: valores de tabla (δ = 0, muro vertical) */
ok(cerca(KaCo(30, 0), 0.3333), 'φ 30, horizontal: Ka = 1/3');
ok(cerca(KaCo(30, 0, 20), 0.4408), 'φ 30, β 20: Ka = 0,441 (Müller-Breslau): ' + KaCo(30, 0, 20).toFixed(4));
ok(cerca(KaCo(30, 0, 10), 0.3737), 'φ 30, β 10: Ka = 0,75/(1 + 0,4167)² = 0,374');
ok(KaCo(30, 0, 40) === KaCo(30, 0, 29), 'un talud más empinado que φ se limita a φ − 1º');
console.log('1 Coulomb con talud →', KaCo(30, 0).toFixed(3), '·', KaCo(30, 0, 10).toFixed(3), '·', KaCo(30, 0, 20).toFixed(3));

/* 2 · geometría del perfil */
const tm = terrenoDe({ terreno: { forma: 'talud-meseta', beta: 45, ht: 2 } });
const bt = terrenoDe({ terreno: { forma: 'berma-talud', beta: 45, ht: 2, b: 1 } });
ok(cerca(alturaTerreno(tm, 1), 1) && cerca(alturaTerreno(tm, 5), 2), 'talud y meseta: sube a 45º y se queda en 2 m');
ok(alturaTerreno(bt, 0.5) === 0 && cerca(alturaTerreno(bt, 2), 1) && cerca(alturaTerreno(bt, 9), 2), 'berma de 1 m y luego el talud');
ok(terrenoDe({}).forma === 'horizontal' && terrenoDe({ terreno: { forma: 'otra' } }).forma === 'horizontal', 'sin forma o con una desconocida, horizontal');
console.log('2 perfil → meseta a', alturaTerreno(tm, 5), 'm · berma', alturaTerreno(bt, 0.5), 'm junto al muro');

/* 3 · bandas de sobrecarga: una meseta muy lejana y muy profunda da γ·ht entero;
       arriba, nada; una berma retrasa el efecto */
const T3 = terrenoDe({ terreno: { forma: 'talud-meseta', beta: 20, ht: 2 } });
ok(cerca(sobrecargaTerreno(T3, 18, 40, 30), 36, 0.1), 'muy abajo se nota la meseta entera, γ·ht = 36 kPa: ' + sobrecargaTerreno(T3, 18, 40, 30).toFixed(2));
ok(sobrecargaTerreno(T3, 18, 0, 30) === 0, 'en la coronación no se nota');
const T4 = terrenoDe({ terreno: { forma: 'berma-talud', beta: 20, ht: 2, b: 2 } });
ok(sobrecargaTerreno(T4, 18, 1, 30) < sobrecargaTerreno(T3, 18, 1, 30), 'con berma el talud empuja menos arriba');
ok(sobrecargaTerreno(T3, 18, 3, 0) >= sobrecargaTerreno(T3, 18, 3, 30), 'sin rozamiento (corto plazo) la carga llega antes');
console.log('3 bandas →', [1, 2, 4, 8].map(z => sobrecargaTerreno(T3, 18, z, 30).toFixed(1)).join(' · '), 'kPa a 1, 2, 4 y 8 m');

/* 4 · cálculo completo: cada forma empuja más que la horizontal, y la berma menos que sin ella */
const conForma = t => { const m = modeloPorDefecto(); m.geom.terreno = { beta: 20, ht: 2, b: 1.5, ...t }; return calcular(m); };
const R0 = conForma({ forma: 'horizontal' }), R1 = conForma({ forma: 'talud' }),
      R2 = conForma({ forma: 'talud-meseta' }), R3 = conForma({ forma: 'berma-talud' });
const M = R => R.gob.tab.E.Mmax;
ok(M(R1) > M(R0) && M(R2) > M(R0) && M(R3) > M(R0), 'cualquier talud aumenta el momento');
ok(M(R3) < M(R2), 'la berma alivia: ' + M(R3).toFixed(1) + ' < ' + M(R2).toFixed(1));
ok(R1.glob && R0.glob && R1.glob.crit.FS < R0.glob.crit.FS, 'el talud baja la estabilidad global');
const R5 = conForma({ forma: 'talud', beta: 35 });
ok(R5.avisos.some(a => /más empinado que el rozamiento/.test(a)), 'avisa si el talud supera el rozamiento de algún estrato');
console.log('4 cálculo → Mmax', [R0, R1, R2, R3].map(M).map(x => x.toFixed(1)).join(' · '), 'kN·m/m');

/* 5 · proyectos antiguos y validación */
const viejo = modeloPorDefecto(); viejo.esquema = 13; delete viejo.geom.terreno;
const mig = migrar(viejo);
ok(mig.esquema === ESQUEMA && mig.geom.terreno.forma === 'horizontal', 'un proyecto del esquema 13 se abre con terreno horizontal');
const malo = modeloPorDefecto(); malo.geom.terreno = { forma: 'berma-talud', beta: 20, ht: 0, b: 0 };
ok(validar(malo).length === 2, 'sin altura ni berma, dos avisos: ' + validar(malo).join(' / '));
const foso = modeloPorDefecto(); foso.tipo = 'foso'; foso.geom.terreno = { forma: 'talud', beta: 20 };
ok(calcular(foso).inp.terreno.forma === 'horizontal', 'en un foso el terreno se toma horizontal');
console.log('5 proyectos → migración 13 → ' + ESQUEMA + ' y validación');

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
