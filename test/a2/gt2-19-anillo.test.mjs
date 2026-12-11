/* GT2-19 · Anillo del foso con nudos casi coincidentes: B 12,31, L 34,70–34,75, q 100, nB 6,
   nL 2, escuadras de 3,5 m. Sin picos espurios, resultados finitos y singularidad señalada. */
import { mod, ok, fin } from './_comun.mjs';
const { resolverAnillo } = await mod('src/js/core/anillo.js');
const ID = 'GT2-19';
const Ls = [34.70, 34.71, 34.72, 34.725, 34.73, 34.735, 34.74, 34.75];
const res = Ls.map(L => {
  const A = resolverAnillo({ B: 12.31, L, q: 100, nB: 6, nL: 2, esc: 3.5 });
  return { L, A, M: Math.max(...A.nudos.map(n => n.M)), N: A.bielas.reduce((t, b) => t + b.N, 0) };
});
console.log('   Mmáx (kN·m):', res.map(r => r.L.toFixed(3) + ' → ' + (r.M < 1e6 ? r.M.toFixed(1) : r.M.toExponential(1))).join(' · '));
res.forEach(r => ok(Number.isFinite(r.M) && r.M < 1e4 && r.A.nudos.every(n => Number.isFinite(n.M) && Number.isFinite(n.N)), ID, `L ${r.L}: esfuerzos finitos y del orden esperado (Mmáx ${r.M.toExponential(2)})`));
for (let i = 1; i < res.length; i++) ok(Math.abs(res[i].M - res[i - 1].M) < 0.01 * res[i - 1].M, ID, `de L ${res[i - 1].L} a ${res[i].L}: sin salto`);
/* el anillo bien planteado no es singular; si lo fuera, se diría */
ok(res.every(r => r.A.singular === false), ID, 'ninguno singular, y el resultado lo dice (singular = false)');
/* nudos: ningún tramo de viga de menos de un cuarto de paso, salvo entre dos apoyos */
const A = res[0].A, n = A.nudos;
const corto = n.map((p, i) => [p, n[(i + 1) % n.length]]).filter(([p, q]) => Math.hypot(q.u - p.u, q.v - p.v) < A.paso / 4 - 1e-9 && !(p.apoyo && q.apoyo));
ok(!corto.length, ID, `sin tramos cortos junto a los apoyos (${corto.length})`);
/* y se detecta cuando no hay solución de la que fiarse (carga infinita) */
ok(resolverAnillo({ B: 10, L: 10, q: Infinity, nB: 1, nL: 1, esc: 0 }).singular === true, ID, 'sin solución finita (carga infinita): singular = true');
fin(ID);
