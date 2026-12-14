/* Auditoría IX (3.17.0) · IX-01: la reacción de cada apoyo de la viga de atado continua llega a las
   piezas que la sujetan (tirantes y codales); el equilibrio de la pantalla y el bloque de Kranz
   siguen con la resultante repartida. Los proyectos de test/a9/casos y contraste.jsonl (solución
   independiente por el método de las fuerzas) son los sintéticos de la auditoría. Ejecutar con
   A2_RAIZ=<copia 3.17.0, a8e5aa4> para ver que fallaban. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mod, ok, fin } from '../a6/_comun.mjs';
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const { leerProyecto } = await mod('src/js/core/esquema.js');
const PM = await mod('src/js/core/proyecto.js'), C = await mod('src/js/core/calculo.js');
class Svg { constructor(t) { this.tag = t; this.attrs = {}; this.children = []; this.textContent = ''; }
  setAttribute(k, v) { this.attrs[k] = v; } appendChild(n) { this.children.push(n); return n; }
  get outerHTML() { return `<${this.tag}>${this.textContent}${this.children.map(n => n.outerHTML).join('')}</${this.tag}>`; } }
globalThis.document = { createElementNS: (ns, t) => new Svg(t) };
const I = await mod('src/js/ui/informe.js');
const { opciones } = await mod('src/js/core/variante.js');
let V = null;
try { V = await mod('src/js/core/vigacontinua.js'); } catch { V = null; }
const ID = 'IX-01';
const leer = id => PM.migrar(leerProyecto(fs.readFileSync(path.join(AQUI, 'casos', id + '.hinca'), 'utf8')).datos);
const veredictos = html => [...html.matchAll(/veredicto-informe [^>]+>([^<]+)/g)].map(t => t[1]);
const cerca = (a, b, t = 1e-5) => Number.isFinite(a) && Math.abs(a - b) <= t;

/* 1 · los cinco proyectos de cierre, en las dos variantes */
for (const completo of [false, true]) {
  opciones.cortanteVigas = completo;
  const modo = completo ? 'Pruebas' : 'producción';
  for (const id of ['T8', 'C8', 'C8F', 'T10', 'C10']) {
    const m = leer(id), R = C.calcular(m), t = R.tirantes && R.tirantes.lista[0], c = R.codales && R.codales.niveles[0];
    const v = veredictos(I.generarInforme(R, m, '3.18.0')), verde = v.includes('El elemento CUMPLE') && v.includes('El sistema CUMPLE');
    if (id === 'T8') ok(t && t.Pd >= 422.80018 - 1e-5 && t.nCord === 3 && cerca(t.Lb, 6.505, 0.001) && Math.min(t.Rd, t.RdTendon, t.RdAdh) >= t.Pd - 1e-5 && verde,
      ID, `${modo} T8: Pd ${t && t.Pd.toFixed(3)} ≥ 422,800 kN con ${t && t.nCord} cordones y bulbo ${t && t.Lb.toFixed(3)} m`);
    if (id === 'C8') ok(c && c.N >= 319.32258 - 1e-5 && c.NbRdEf >= c.N && c.perfil.nom === '2 UPN 200' && verde,
      ID, `${modo} C8: N ${c && c.N.toFixed(3)} ≥ 319,323 kN con ${c && c.perfil.nom}`);
    if (id === 'C8F') ok(c && c.N >= 319.32258 - 1e-5 && c.perfil.nom === 'HEB 160' && !c.cumple && !verde && v.some(x => /NO CUMPLE/.test(x)),
      ID, `${modo} C8F: el HEB 160 impuesto (${c && c.NbRdEf.toFixed(2)} kN) se rechaza sin sustituirlo`);
    if (id === 'T10') ok(t && cerca(t.N * Math.cos(25 * Math.PI / 180), 261.87124, 1e-4) && t.nCord === 2 && verde,
      ID, `${modo} T10: se mantiene la demanda de 261,871 kN horizontales y 2 cordones`);
    if (id === 'C10') ok(c && cerca(c.N, 261.87124, 1e-4) && c.perfil.nom === 'HEB 160' && verde,
      ID, `${modo} C10: se mantiene el HEB 160 con 261,871 kN`);
  }
}
opciones.cortanteVigas = false;

/* 2 · la componente vertical y el bloque de Kranz no cambian: siguen con la carga repartida */
{ const R8 = C.calcular(leer('T8')), t = R8.tirantes.lista[0];
  ok(t.fApoyo > 1.2 && cerca(t.Nv, t.Nmed * Math.sin(t.beta * Math.PI / 180) / t.sh, 1e-9) && cerca(t.PNmed * t.fApoyo, t.PN, 1e-9),
    ID, 'T8: la componente vertical y Kranz con la repartida; la pieza con la del apoyo más cargado'); }

/* 3 · equilibrio y contraste con la solución independiente de la auditoría (132 geometrías) */
if (!V) ok(false, ID, 'falta el módulo de reacciones de la viga continua');
else {
  let peorEq = 0, peorR = 0, nDist = 0, n = 0;
  for (const l of fs.readFileSync(path.join(AQUI, 'contraste.jsonl'), 'utf8').trim().split(/\r?\n/)) {
    const x = JSON.parse(l); if (x.id !== 'serie') continue; n++;
    const r = V.reaccionesViga(x.q, x.s, x.L);
    if (r.n !== x.n) { nDist++; continue; }
    const suma = r.R.reduce((a, b) => a + b, 0), mom = r.R.reduce((a, b, i) => a + b * r.x[i], 0);
    peorEq = Math.max(peorEq, Math.abs(suma - x.q * x.L), Math.abs(mom - x.q * x.L * x.L / 2));
    r.R.forEach((v, i) => { peorR = Math.max(peorR, Math.abs(v - x.R[i])); });
  }
  ok(n === 132 && !nDist && peorEq < 1e-8 && peorR < 1e-8, ID, `${n} geometrías: ΣR = q·L y ΣR·x = q·L²/2 (residuo ${peorEq.toExponential(1)}), R igual a la independiente (${peorR.toExponential(1)})`);
  /* un apoyo; tres apoyos con la fórmula del plan; sin longitud */
  const u = V.reaccionesViga(10, 3, 2.5);
  ok(u.n === 1 && cerca(u.R[0], 25, 1e-12), ID, 'un apoyo: R = q·L');
  const s = 3.5, a = 0.5, t3 = V.reaccionesViga(1, s, 8);
  ok(t3.n === 3 && cerca(t3.R[1], 5 * s / 4 - 3 * a * a / (2 * s), 1e-12) && t3.iMax === 1, ID, 'tres apoyos: Rcentral = q·(5s/4 − 3a²/(2s))');
  ok(V.factorApoyo(3.5, 0).f === 1 && V.factorApoyo(3.5, 10).f === 1, ID, 'sin longitud, o cuando ningún apoyo pasa de q·s: el mínimo q·s');
  /* cambios de n: el factor se recalcula con la separación */
  const fs1 = [2, 2.5, 3, 3.5, 4].map(sep => V.factorApoyo(sep, 8));
  ok(fs1.every((x, k) => x.f >= 1 && x.n === V.numeroApoyos(8, [2, 2.5, 3, 3.5, 4][k])) && new Set(fs1.map(x => x.n)).size > 2 && new Set(fs1.map(x => x.f.toFixed(6))).size > 2,
    ID, 'el número de apoyos cambia con la separación y el reparto se rehace (' + fs1.map(x => x.n + '→' + x.f.toFixed(3)).join(', ') + ')');
}

/* 4 · separación automática: la separación elegida aguanta con el reparto de la separación final */
{ const m = leer('C8'); m.codal.sep = 0; const R = C.calcular(m), c = R.codales.niveles[0];
  const f = V ? V.factorApoyo(c.sep, 8).f : 1;
  ok(c.automatica && cerca(c.N, f * c.Rh * c.sep, 1e-9) && c.N <= c.NbRdEf + 1e-6 && c.cumple, ID,
    `C8 con separación automática: ${c.perfil.nom} cada ${c.sep.toFixed(2)} m, N ${c.N.toFixed(1)} ≤ ${c.NbRdEf.toFixed(1)} kN con el reparto de esa separación`); }

/* 5 · dos niveles: cada uno con su reparto */
{ const m = leer('T8'); m.geom.H = 7; m.geom.apoyos = [{ z: 1.5, tipo: 'anclaje', k: 20000 }, { z: 4, tipo: 'anclaje', k: 20000 }];
  const R = C.calcular(m), L = R.tirantes ? R.tirantes.lista : [];
  ok(L.length === 2 && L.every(t => cerca(t.fApoyo, V ? V.factorApoyo(t.sh, 8).f : 1, 1e-12) && cerca(t.N, t.fApoyo * t.Nmed, 1e-9)), ID, 'dos niveles de tirantes: cada uno con el reparto de la viga'); }

/* 6 · sin viga de atado no hay reparto: cada pieza recoge su ancho tributario */
{ const m = leer('C8'); m.atado.usar = false; const c = C.calcular(m).codales.niveles[0];
  ok(cerca(c.N, c.Rh * c.sep, 1e-9), ID, 'sin viga de atado, N = R·s'); }
fin(ID);
