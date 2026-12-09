/* Auditoría · GT-11 · Acciones variables favorables.
   Una acción variable solo cuenta cuando perjudica: favorable, desfavorable, ausente y
   reversible. La envolvente se comprueba aparte, combinando a mano las mismas fuerzas. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import * as Muro from '../src/js/core/muro/modelo.js';
import { calcularMuro, contextoMuro, exigenciasMuro } from '../src/js/core/muro/calculo.js';
import { estabilidadMuro, fuerzasMuro } from '../src/js/core/muro/estabilidad.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const modelo = (cargas = {}) => { const m = Muro.modeloPorDefecto(); m.geom.modo = 'manual'; Object.assign(m.cargas, cargas); return m; };
const est = m => { const R = calcularMuro(m); return { R, S: estabilidadMuro(R.V.ctx, 'LP', exigenciasMuro(m.normativa), 0.02) }; };

/* envolvente independiente: vuelco y deslizamiento con cada carga de coronación presente o no */
const aMano = (m, H, M) => {
  const R = calcularMuro(m), F = fuerzasMuro(R.V.ctx, 'LP', 0.02);
  const G = F.lista.filter(x => x.clase === 'G');
  const Hs = G.filter(x => x.H > 0), Vs = G.filter(x => x.V > 0), Us = G.filter(x => x.V < 0);
  const Ht = R.V.ctx.G.Htot, EhQ = F.lista.find(x => x.tipo === 'empuje' && x.clase === 'Q' && x.H !== undefined);
  let peor = Infinity;
  for (const [h, mm] of [[0, 0], [H, M]]) for (const eq of EhQ ? [0, 1] : [0]) {
    const Mstb = Vs.reduce((s, x) => s + x.V * x.x, 0) + (h < 0 ? -h * Ht : 0) + (mm < 0 ? -mm : 0);
    const Mdst = Hs.reduce((s, x) => s + x.H * x.y, 0) + (h > 0 ? h * Ht : 0) + (mm > 0 ? mm : 0)
      + Us.reduce((s, x) => s - x.V * x.x, 0) + (eq && EhQ ? EhQ.H * EhQ.y : 0);
    peor = Math.min(peor, Mdst > 0 ? Mstb / Mdst : Infinity);
  }
  return peor;
};

const s0 = est(modelo());
/* 1 · ausente: control */
ok(Number.isFinite(s0.S.vuelco.FS), 'control: sin cargas de coronación');
/* 2 · desfavorable (Hc > 0): baja el vuelco */
const sD = est(modelo({ Hc: 10 }));
ok(sD.S.vuelco.FS < s0.S.vuelco.FS, 'Hc = +10 desfavorable: el vuelco baja');
ok(Math.abs(sD.S.vuelco.FS - aMano(modelo({ Hc: 10 }), 10, 0)) < 1e-6, `Hc = +10: envolvente a mano ${aMano(modelo({ Hc: 10 }), 10, 0).toFixed(4)} = ${sD.S.vuelco.FS.toFixed(4)}`);
/* 3 · favorable (Hc < 0, Mc < 0): no puede mejorar nada */
const sF = est(modelo({ Hc: -10, Mc: -20 }));
ok(sF.S.vuelco.FS <= s0.S.vuelco.FS + 1e-9, `Hc −10 y Mc −20 favorables: el vuelco no mejora (${sF.S.vuelco.FS.toFixed(3)} frente a ${s0.S.vuelco.FS.toFixed(3)})`);
ok(sF.S.desliz.FS <= s0.S.desliz.FS + 1e-9, `y el deslizamiento tampoco (${sF.S.desliz.FS.toFixed(3)} frente a ${s0.S.desliz.FS.toFixed(3)}): una carga variable no es resistencia del frente`);
ok(Math.abs(sF.S.base.e) >= Math.abs(s0.S.base.e) - 1e-9, 'ni la excentricidad');
/* 4 · reversible: Hc −10 reversible equivale a +10 desfavorable */
const sR = est(modelo({ Hc: -10, reversible: true }));
ok(Math.abs(sR.S.vuelco.FS - sD.S.vuelco.FS) < 1e-9, `reversible: Hc −10 al revés es +10 (${sR.S.vuelco.FS.toFixed(4)} = ${sD.S.vuelco.FS.toFixed(4)})`);
/* 5 · armado de la zapata: con la carga favorable el armado no puede salir menor */
const aF = calcularMuro(modelo({ Mc: -30 })), a0 = calcularMuro(modelo());
const z = R => R.arm.zapata;
ok(z(aF).talon.Md >= z(a0).talon.Md - 1e-6 && z(aF).puntera.Md >= z(a0).puntera.Md - 1e-6,
  `zapata con Mc −30 favorable: talón ${z(aF).talon.Md.toFixed(1)} ≥ ${z(a0).talon.Md.toFixed(1)} y puntera ${z(aF).puntera.Md.toFixed(1)} ≥ ${z(a0).puntera.Md.toFixed(1)}`);
console.log('vuelco · sin', s0.S.vuelco.FS.toFixed(3), '· Hc +10', sD.S.vuelco.FS.toFixed(3), '· favorables', sF.S.vuelco.FS.toFixed(3), '· reversible', sR.S.vuelco.FS.toFixed(3));
console.log('deslizamiento · sin', s0.S.desliz.FS.toFixed(3), '· favorables', sF.S.desliz.FS.toFixed(3), '· combinaciones', sR.S.combinaciones);
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
