/* ============================================================
   Contraste de GeoTrack con GEO5 «Diseño de muros pantalla»
   ------------------------------------------------------------
   Calcula con GeoTrack (Criterios: GEO5) los casos de
   contraste-geo5/casos.json, los compara con los resultados de
   GEO5 de contraste-geo5/resultados-geo5.json y marca lo que se
   separa más de la tolerancia (2 %). Deja el resultado en
   docs/contraste-geo5.md.

   Uso:  node herramientas/contraste-geo5.mjs
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { cargarFabrica } = await import(pathToFileURL(path.join(raiz, 'test', 'catalogos-prueba.mjs')).href);
cargarFabrica();
const { modeloPorDefecto } = await import(pathToFileURL(path.join(raiz, 'src', 'js', 'core', 'proyecto.js')).href);
const { calcular } = await import(pathToFileURL(path.join(raiz, 'src', 'js', 'core', 'calculo.js')).href);

const dir = path.join(raiz, 'herramientas', 'contraste-geo5');
const casos = JSON.parse(fs.readFileSync(path.join(dir, 'casos.json'), 'utf8'));
const geo5 = JSON.parse(fs.readFileSync(path.join(dir, 'resultados-geo5.json'), 'utf8'));

/** Resultados de GeoTrack de un caso, en las magnitudes de GEO5. */
export function calcularCaso(c) {
  const d = c.geotrack;
  const m = modeloPorDefecto();
  Object.assign(m.geom, { H: d.H, apoyos: d.apoyos || [] });
  m.cargas.q = d.q;
  m.agua = { nfT: d.nfT, nfI: d.nfI };
  m.estratos = d.estratos.map(s => ({ ...s }));
  m.normativa = { ...m.normativa, marco: 'geo5', g5: { ...m.normativa.g5, ...d.g5 } };
  const R = calcular(m);
  if (!R.gob) return null;
  const E = R.gob.tab.E, P = R.gob.P;
  let Vmax = E.Vmax;
  if (Vmax == null) {
    Vmax = 0;
    for (let i = 1; i < E.zs.length; i++) {
      const dz = E.zs[i] - E.zs[i - 1];
      if (dz > 1e-9) Vmax = Math.max(Vmax, Math.abs((E.Ms[i] - E.Ms[i - 1]) / dz));
    }
  }
  const g = R.gob.tab.geo5 || {};
  /* GEO5 da la hinca del equilibrio; GeoTrack la alarga si la estabilidad global o el sifonamiento no llegan */
  const Deq = R.alargada ? R.alargada.Deq : R.D;
  const r = {
    D: Deq, L: d.H + Deq, Mmax: E.Mmax, Vmax,
    F: (E.reacciones || [])[0] ? E.reacciones[0].R : null,
    u: g.u != null ? g.u : null,
    zGiro: g.zGiro != null ? g.zGiro : null,
    pFondo: P.pa[P.iH] + P.uw[P.iH],
    detalle: g,
  };
  /* presiones de la tabla de distribución: pa@z (activa) y pp@z (pasiva) a la profundidad z,
     interpoladas entre los puntos del perfil (fuera de los contactos entre estratos) */
  r.presion = k => {
    const m = /^(pa|pp)@([\d.]+)$/.exec(k);
    if (!m) return undefined;
    const t = Math.min(+m[2] / 0.02, P.n - 1), i = Math.floor(t), f = t - i, a = P[m[1]];
    return i >= P.n - 1 ? a[P.n - 1] : a[i] * (1 - f) + a[i + 1] * f;
  };
  return r;
}

/** Comparación de todos los casos: filas {caso, magnitud, geotrack, geo5, dif}. */
export function contrastar() {
  const filas = [];
  for (const c of casos.casos) {
    const gt = calcularCaso(c), g5 = (geo5.casos || {})[c.id] || {};
    for (const k of Object.keys(g5)) {
      const vG = !gt ? null : k.includes('@') ? gt.presion(k) : gt[k], v5 = g5[k];
      const dif = v5 != null && vG != null && Math.abs(v5) > 1e-9 ? (vG - v5) / Math.abs(v5) : null;
      filas.push({ caso: c.id, nombre: c.nombre, magnitud: k, geotrack: vG, geo5: v5, dif });
    }
  }
  return { filas, tolerancia: casos.tolerancia || 0.02 };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { filas, tolerancia } = contrastar();
  const f = (x, n = 2) => (x == null ? '—' : (+x).toFixed(n).replace('.', ','));
  const lineas = ['# Contraste de GeoTrack con GEO5 · Diseño de muros pantalla', '',
    `Tolerancia: ${f(100 * tolerancia, 0)} %. Origen de los resultados de GEO5: ${geo5.origen || 'pendiente de calcular'}.`, '',
    '| Caso | Magnitud | GeoTrack | GEO5 | Diferencia |', '|---|---|---|---|---|'];
  let fuera = 0, pendientes = 0;
  for (const r of filas) {
    const marca = r.dif == null ? 'pendiente' : (Math.abs(r.dif) <= tolerancia ? '' : ' ⚠');
    if (r.dif == null) pendientes++; else if (Math.abs(r.dif) > tolerancia) fuera++;
    lineas.push(`| ${r.caso} · ${r.nombre} | ${r.magnitud} | ${f(r.geotrack)} | ${f(r.geo5)} | ${r.dif == null ? marca : f(100 * r.dif, 1) + ' %' + marca} |`);
  }
  lineas.push('', `Fuera de tolerancia: ${fuera} · pendientes: ${pendientes} de ${filas.length}.`);
  const md = lineas.join('\n') + '\n';
  fs.writeFileSync(path.join(raiz, 'docs', 'contraste-geo5.md'), md, 'utf8');
  console.log(md);
}
