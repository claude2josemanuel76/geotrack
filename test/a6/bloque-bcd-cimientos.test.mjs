/* Auditoría VI · zapatas (VI01, GT4-12, GT4-13, R63-01, GT4-08), muros (V06, V07, V08, VI04) y
   anclajes (V14, VI03, GT3-08, GT4-06). Proyectos sintéticos de la auditoría en test/a6/casos.
   Ejecutar con A2_RAIZ=<copia 3.14.1> para ver que fallaban. */
import { mod, ok, fin, caso } from './_comun.mjs';
const { leerProyecto } = await mod('src/js/core/esquema.js');
const ZM = await mod('src/js/core/zapata/modelo.js'), Z = await mod('src/js/core/zapata/calculo.js');
const MM = await mod('src/js/core/muro/modelo.js'), M = await mod('src/js/core/muro/calculo.js');
const PM = await mod('src/js/core/proyecto.js'), C = await mod('src/js/core/calculo.js');
const A = await mod('src/js/core/anclaje.js');
const IZ = await mod('src/js/ui/zapata/informe.js'), IM = await mod('src/js/ui/muro/informe.js'), I = await mod('src/js/ui/informe.js');
globalThis.document = globalThis.document || { createElementNS: (ns, tag) => ({ tag, a: {}, h: [], textContent: '', setAttribute(k, v) { this.a[k] = v; }, appendChild(n) { this.h.push(n); return n; }, get outerHTML() { return '<' + this.tag + '>' + this.textContent + this.h.map(x => x.outerHTML).join('') + '</' + this.tag + '>'; } }) };
const cargar = (id, modelo) => modelo.migrar(leerProyecto(JSON.stringify(caso(id))).datos);
const eq = (a, b, t = 1e-5) => Math.abs(a - b) < t;
const rad = x => x * Math.PI / 180;
const texto = s => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const veredicto = html => [...html.matchAll(/veredicto-informe [^>]+>([^<]+)/g)].map(x => x[1]).at(-1);

/* VI01 · axil variable negativo en el deslizamiento */
const suelo = phi => ({ n: 'Arena', e: 100, phi, c: 0, dr: 'gran', cu: 0, dd: 0, g: 18, gs: 20, E: 30, Eoed: 30, nu: .3, kh: 15000, N: 25, k: 1e-4 });
const zap = (modo, H, NQ, phi = 30) => { const m = ZM.modeloPorDefecto(); m.agua.nf = 20; m.estratos = [suelo(phi)];
  Object.assign(m.geom, { modo, B: 2, L: 2, D: 1, h: .5 }); m.cargas.casos = [{ ...ZM.caso('A', 600, NQ), HxG: H, MxG: -H * .5 }]; return m; };
for (const [modo, H, NQ] of [['manual', 110, -300], ['auto', 150, -300], ['auto', 130, -350], ['manual', 90, 100]]) {
  const m = zap(modo, H, NQ), r = Z.calcularZapata(m), { B, L, h, D } = r.geom;
  const W = 25 * h * B * L + 20 * Math.max(0, D - h) * (B * L - .16), ref = (600 + Math.min(0, NQ) + W) * Math.tan(.75 * rad(30)) / H;
  const c = r.V.casos[0];
  ok(eq(c.desliz.FS, ref) && (!r.ok || ref >= 1.5 - 1e-9), 'VI01', `${modo} H ${H} NQ ${NQ}: FS deslizamiento ${c.desliz.FS.toFixed(4)} = ${ref.toFixed(4)} con N = NG + mín(0, NQ) + W` + (r.ok ? ' y cumple' : ' y no cumple'));
}
/* GT4-12 · G aislada; GT4-13 · ninguna variante calculable; R63-01 · estrato débil en cada variante */
for (const id of ['GT4-12', 'GT4-12-G']) { const m = cargar(id, ZM), r = Z.calcularZapata(m);
  ok(!r.ok && r.comp.some(x => !x.ok && x.c.includes('Deslizamiento')), 'GT4-12', id + ': el deslizamiento con G sola no cumple'); }
{ const m = cargar('GT4-13', ZM); let r = null, e = null; try { r = Z.calcularZapata(m); IZ.informeZapata(r, m, 'x'); } catch (x) { e = x; }
  ok(!e && r && !r.ok && !r.okTerreno, 'GT4-13', 'G sola tira de la zapata: no cumple el terreno, sin excepción ' + (e ? e.message : '')); }
for (const [id, fs] of [['R63-01-principal', 2.346796976105069], ['R63-01-segundo', 2.894657148155803]]) {
  const m = cargar(id, ZM), r = Z.calcularZapata(m);
  ok(!r.ok && eq(r.V.casos[0].debil.FS, fs, 1e-6), 'R63-01', `${id}: estrato inferior con la variante que gobierna, FS ${r.V.casos[0].debil.FS.toFixed(4)}`); }
/* GT4-08 · asiento envolvente de los casos */
{ const m = cargar('GT4-08-A', ZM), r = Z.calcularZapata(m);
  ok(r.ok && !r.okServicio && r.as.sChar * 1000 > 8, 'GT4-08', `el asiento es el mayor de los casos (${(r.as.sChar * 1000).toFixed(1)} mm) y no cumple el servicio`); }
/* V06 · fuerza reversible con diente: los dos signos, el mismo FS y falla */
{ const a = M.calcularMuro(cargar('V06-H-10', MM)), b = M.calcularMuro(cargar('V06-H10', MM));
  ok(!a.ok && !b.ok && eq(a.V.desliz.FS, b.V.desliz.FS), 'V06', `Hc = −10 y +10 kN/m reversible: FS ${a.V.desliz.FS.toFixed(4)} y ${b.V.desliz.FS.toFixed(4)}, no cumplen`); }
/* V07 · 2/3 exacto, también en los proyectos guardados con 0,67 */
{ const m = cargar('V07-dato', MM), r = M.calcularMuro(m), d = r.V.desliz;
  ok(Math.abs(m.hip.deltaBase - 2 / 3) < 1e-12 && !r.ok && eq(d.FS, d.N * Math.tan(rad(22)) / d.H), 'V07', `0,67 guardado se lee como 2/3: δ = 22°, FS ${d.FS.toFixed(4)}, no cumple`); }
/* V08 · peso del relleno con la última celda recortada */
for (const [id, B] of [['V08-corto', 2.651], ['V08-largo', 2.669]]) {
  const r = M.calcularMuro(cargar(id, MM)), N = 25 * (3 * .4 + B * .5) + 18 * (.6 * .5 + 3 * (B - 1));
  ok(eq(r.V.desliz.N, N), 'V08', `${id}: N = ${r.V.desliz.N.toFixed(4)} kN/m frente a ${N.toFixed(4)} por áreas`); }
/* VI04 · la nota del muro cita el deslizamiento de muros con su δ */
{ const m = cargar('V07-exacto', MM), html = IM.informeMuro(M.calcularMuro(m), m, 'x'), t = texto(html);
  ok(!t.includes('¾·φ′') && /Deslizamiento[^<]*<\/td>(<td>[^<]*<\/td>){5}<td>[^<]*6\.3\.3\.2\.3/.test(html.replace(/\s+/g, ' ').replace(/> </g, '><')) || (!t.includes('¾·φ′') && t.includes('6.3.3.2.3')), 'VI04', 'la nota del muro no cita δ = ¾·φ′ y remite a 6.3.3.2.3'); }
/* V14 · el anclaje con la reacción de servicio cuando es mayor */
/* IX-01 (Auditoría IX): además, el tirante recibe la reacción del apoyo más cargado de la viga de atado
   continua: f del reparto (contrastado con la solución independiente de la auditoría IX; 1 sin ella) */
let VC = null; try { VC = await mod('src/js/core/vigacontinua.js'); } catch { VC = null; }
{ const m = cargar('V14-H8', PM), r = C.calcular(m);
  const f = VC ? VC.factorApoyo(m.anclaje.sh, m.geom.Lm).f : 1;
  const ok14 = r.tirantes.lista.every((t, i) => { const a = r.apoyosProyecto[i], e = r.despElem.reacciones[i].R;
    const Pd = f * Math.max(e, a.Rw, a.Rt) * m.anclaje.sh / Math.cos(rad(m.anclaje.beta)) * t.F;
    return eq(t.Pd, Pd, 1e-6) && (!t.cumple || Math.min(t.Rd, t.RdTendon, t.RdAdh) + 1e-6 >= Pd); });
  ok(r.despElem.conv && ok14, 'V14', 'H8: Pd de cada tirante con la mayor reacción de estabilidad y de servicio (2.º nivel ' + r.tirantes.lista[1].Pd.toFixed(2) + ' kN)'); }
/* VI03 · origen de τ y longitud fuera del intervalo */
for (const id of ['VI03-t50', 'VI03-t120']) { const m = cargar(id, PM), r = C.calcular(m), t = texto(I.generarInforme(r, m, 'x'));
  ok(!t.includes('valor presuntivo deducido') && t.includes('dato del proyecto') && !t.includes('se mantiene entre 3 y 10 m'), 'VI03', id + ': τ impuesto rotulado como dato del proyecto, sin «se mantiene entre 3 y 10 m»'); }
/* GT3-08 · resistencia reintegrada sobre la longitud definitiva; GT4-06 · trayectoria real */
{ const est = [{ n: 'Relleno', e: 3, phi: 28, c: 0, dr: 'gran', N: 8, g: 18, gs: 20 }, { n: 'Arena', e: 2.5, phi: 32, c: 0, dr: 'gran', N: 30, g: 19, gs: 21 }, { n: 'Grava', e: 50, phi: 36, c: 0, dr: 'gran', N: 50, g: 20, gs: 22 }];
  let peor = Infinity, n = 0;
  for (const z of [1, 2, 3]) for (const beta of [10, 15, 20, 25, 30, 35]) for (const Rh of [60, 120, 200, 300]) {
    const t = A.calcularTirante({ z, Rh, zPie: 9, H: 6, estratos: est, beta, sh: 2.5, dp: 150, libreMin: 5 });
    const sinB = Math.sin(rad(beta)); let rk = 0, a = 0;
    for (const L of est) { const b = a + L.e, lo = Math.max(a, t.z1), hi = Math.min(b, t.z1 + t.Lb * sinB); if (hi > lo) rk += A.tauLimite(L) * (hi - lo) / sinB; a = b; }
    peor = Math.min(peor, Math.PI * .15 * rk / t.FR / t.Pd); n++;
  }
  ok(peor >= 1 - 1e-9, 'GT3-08', `${n} tirantes: la resistencia integrada por estratos sobre el bulbo adoptado llega siempre a Pd (mínimo ${peor.toFixed(4)})`);
  /* 0,5°: un bulbo corto (3 m) que acaba 1–4 cm por encima de la grava: la base sumaba 5 cm ficticios */
  const estG = [{ n: 'Arcilla', e: 3, phi: 0, c: 0, dr: 'coh', cu: 20, N: 3, g: 18, gs: 19 }, { n: 'Grava', e: 50, phi: 38, c: 0, dr: 'gran', N: 50, g: 20, gs: 22 }];
  const sinB = Math.sin(rad(.5));
  let t0 = null;
  for (let z = 2.80; z < 3 && !t0; z += 0.0005) {
    const t = A.calcularTirante({ z, Rh: 10, zPie: 9, H: 6, estratos: estG, beta: 0.5, sh: 2.5, dp: 150, libreMin: 0 });
    const zfin = t.z1 + t.Lb * sinB;
    if (zfin < 2.995 && zfin > 2.985) t0 = t;
  }
  const tauReal = A.tauLimite(estG[0]);
  ok(!!t0 && eq(t0.tau, tauReal, 1e-6) && t0.capas.length === 1, 'GT4-06', t0 ? `0,5°: el bulbo de ${t0.z1.toFixed(3)} a ${(t0.z1 + t0.Lb * sinB).toFixed(3)} m toma solo la arcilla (τ ${t0.tau.toFixed(1)} frente a ${tauReal.toFixed(1)} kPa)` : 'no se ha encontrado el caso');
}
fin('Auditoría VI · cimientos, muros y anclajes');
