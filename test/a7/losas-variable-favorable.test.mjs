/* Auditoría VII (3.15.0) · losas con una acción variable que puede faltar. Los proyectos de
   test/a7/casos son los sintéticos de la auditoría (L1…L5, sin datos de obra), cada uno con su
   pareja: _G (solo la permanente) y _GQ (con la variable). Ejecutar con A2_RAIZ=<copia 3.15.0,
   9e68243> para ver que fallaban.
   VII-01 armado, cortante y punzonamiento con G sola · VII-02 deslizamiento con el reparto de G
   con el pilote · VII-03 tensión media con G sola · VII-04 carga del pilote en servicio con G sola ·
   VII-05 el par de un momento no es levantamiento. Más las reservas V11 y V12 en la nota. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mod, ok, fin } from '../a6/_comun.mjs';
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const { leerProyecto } = await mod('src/js/core/esquema.js');
const LM = await mod('src/js/core/losa/modelo.js'), L = await mod('src/js/core/losa/calculo.js');
const cargar = id => LM.migrar(leerProyecto(fs.readFileSync(path.join(AQUI, 'casos', id + '.hinca'), 'utf8')).datos);
const calc = id => L.calcularLosa(cargar(id));
const cerca = (a, b, t) => Number.isFinite(a) && Math.abs(a - b) <= t;
const falla = (r, c) => r.comp.some(x => !x.ok && x.c.startsWith(c));
const pareja = id => [calc(id + '_G'), calc(id + '_GQ')];

/* VII-01 · pilar de 1.000 kN permanentes y −400 kN variables: con G sola, 1.600 kN de cálculo */
{ const [g, q] = pareja('L1_1000');
  for (const [r, n] of [[g, 'G'], [q, 'G+Q']]) {
    ok(!r.ok && falla(r, 'Punzonamiento') && falla(r, 'Cortante'), 'VII-01', `${n}: la losa no cumple por cortante y punzonamiento`);
    ok(cerca(r.punz[0].VEd, 1600, 1e-6) && cerca(r.punz[0].vEd, 1.164116, 0.002), 'VII-01',
      `${n}: VEd ${r.punz[0].VEd.toFixed(1)} kN = 1.600 y vEd ${r.punz[0].vEd.toFixed(4)} ≈ 1,1641 MPa`);
    ok(cerca(r.cortante.util, 1.5497465, 0.002), 'VII-01', `${n}: uso a cortante ${r.cortante.util.toFixed(4)} ≈ 1,5497`);
  }
  ok(q.arm.capas.every((c, i) => cerca(c.AsTotal, g.arm.capas[i].AsTotal, 1e-6)), 'VII-01', 'G+Q se arma igual que G sola (la envolvente)');
}
/* VII-02 · pilote y pilar en lados opuestos, H permanente de 280 kN: N del terreno con el reparto de G */
for (const id of ['L2_280', 'L2_-280']) {
  const [g, q] = pareja(id), Rg = g.pilotes[0].Rcar, ref = (1000 - Rg) * Math.tan(0.75 * 35 * Math.PI / 180) / 280;
  ok(cerca(ref, 1.40587, 0.001), 'VII-02', `${id}: referencia ${ref.toFixed(5)} con ${Rg.toFixed(2)} kN en el pilote`);
  for (const [r, n] of [[g, 'G'], [q, 'G+Q']]) {
    ok(!r.ok && falla(r, 'Deslizamiento') && cerca(r.desliz.FS, ref, 1e-5) && cerca(r.desliz.N, 1000 - Rg, 1e-5), 'VII-02',
      `${id} ${n}: FS ${r.desliz.FS.toFixed(5)} con N ${r.desliz.N.toFixed(2)} kN y no cumple`);
  }
}
/* VII-03 · 115 kPa con G sola frente a 105 admisibles, aunque con la succión variable sean 100 */
{ const [g, q] = pareja('L3_105');
  for (const [r, n] of [[g, 'G'], [q, 'G+Q']]) {
    ok(!r.ok && falla(r, 'Tensión media') && cerca(r.presiones.pmed, 115, 1e-5), 'VII-03', `${n}: σmed ${r.presiones.pmed.toFixed(2)} kPa = 115 y no cumple`);
  }
  ok(q.presiones.combMedia === 'G', 'VII-03', 'la media que manda se dice: G');
}
/* VII-04 · pilote centrado de 450 kN: con G sola llega a 484,84 kN (aviso de servicio, no limita) */
{ const [g, q] = pareja('L4_450');
  for (const [r, n] of [[g, 'G'], [q, 'G+Q']]) {
    ok(r.ok && !r.okServicio && falla(r, 'Carga del pilote') && cerca(r.pilotes[0].Rcar, 484.8384, 0.01), 'VII-04',
      `${n}: ${r.pilotes[0].Rcar.toFixed(2)} kN en servicio > 450: aviso de servicio y la losa cumple`);
  }
  ok(q.pilotes[0].combR === 'G', 'VII-04', 'la reacción que manda se dice: G');
}
/* VII-05 · 150 kN·m de momento variable sin agua ni axil variable: no hay levantamiento */
for (const id of ['L5_0.4', 'L5_0.8']) {
  for (const r of pareja(id)) {
    ok(Math.abs(r.cQ.total) < 1e-6 && r.U === 0 && !(r.flotacion && r.flotacion.Qup > 1e-6) && !falla(r, 'Subpresión'), 'VII-05',
      `${id}: sin subpresión ficticia (Q↑ ${r.flotacion ? r.flotacion.Qup.toFixed(2) : 0} kN)`);
  }
}
/* VII-05 · la succión real sigue contando: −6 kPa en toda la losa */
{ const m = cargar('L5_0.4_GQ');
  m.cargas.uniforme.Q = -6; m.agua = { ...(m.agua || {}) };
  const r = L.calcularLosa(m);
  ok(r.flotacion && cerca(r.flotacion.Qup, 6 * 20, 1e-6), 'VII-05', `succión real con momento: Q↑ ${r.flotacion && r.flotacion.Qup.toFixed(2)} = 120 kN (solo la succión)`);
}
/* testigos favorables: la variable desfavorable o nula no cambia nada */
{ const m = cargar('L3_105_GQ'); m.normativa.sadm = 120; const r = L.calcularLosa(m);
  ok(r.ok && !falla(r, 'Tensión media'), 'testigo', 'L3 con σadm 120: cumple'); }

/* V11 y V12 (reservas de la auditoría VII): los criterios, también en la nota de cálculo */
{ class Svg { constructor(t) { this.tag = t; this.attrs = {}; this.children = []; this.textContent = ''; }
    setAttribute(k, v) { this.attrs[k] = v; } appendChild(n) { this.children.push(n); return n; }
    get outerHTML() { return `<${this.tag}>${this.textContent}${this.children.map(n => n.outerHTML).join('')}</${this.tag}>`; } }
  globalThis.document = { createElementNS: (ns, t) => new Svg(t) };
  const IL = await mod('src/js/ui/losa/informe.js');
  const m = cargar('L3_105_GQ'); m.agua = { ...(m.agua || {}), nf: 0 };
  m.estratos = m.estratos.map(e => ({ ...e, dr: 'coh', cu: 60 }));
  const r = L.calcularLosa(m), n = r.comp.find(x => x.n && x.n.includes('neta de subpresión'));
  const html = IL.informeLosa(r, m, 'prueba').replace(/<[^>]+>/g, ' ');
  ok(!!n && html.includes('neta de subpresión'), 'V11', 'la nota del criterio de corto plazo sale en el informe de la losa');
  const pm = await mod('src/js/core/proyecto.js'), C = await mod('src/js/core/calculo.js');
  const suelo = { n: 'Arena', e: 100, phi: 32, c: 0, dr: 'gran', cu: 0, dd: 0, g: 18, gs: 20, E: 30, Eoed: 30, nu: 0.3, kh: 15000, N: 25, k: 1e-4 };
  for (const k of [1, 8, 20]) {
    const p = pm.modeloPorDefecto(); p.geom.H = 3; p.geom.apoyos = [];
    p.agua = { ...p.agua, nfT: 0, nfI: 0, sif: true }; p.verif = { activa: true, L: 7, s: 1 };
    p.estratos = [{ ...suelo, e: 3 }, { ...suelo, e: 0.2, k: 1e-4 / k }, suelo];
    const s = C.calcular(p).dic.R.find(t => t.c.includes('Sifonamiento'));
    ok(s && /gradiente local/.test(s.n) === (k > 1), 'V12', `contraste ${k}: ${k > 1 ? 'se declara' : 'no hace falta declarar'} el límite del gradiente medio`);
  }
}
fin('Auditoría VII · losas con variable favorable');
