/* Auditoría · GT-13 · Filtración simplificada.
   Solución analítica 1D y caso estratificado calculados aquí aparte, con su gradiente y la
   subpresión; el foso estrecho, con el modelo plano (R28: sin la cota h_a ≤ Δh); y las hipótesis, escritas. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
const F = await import('../src/js/core/filtracion.js').catch(() => ({}));
import { modeloPorDefecto } from '../src/js/core/proyecto.js';
import { calcular } from '../src/js/core/calculo.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const GW = 9.81, cerca = (a, b, t = 1e-9) => Math.abs(a - b) <= t * Math.max(1, Math.abs(b));
const arena = (e, gs = 20) => ({ n: 'Arena', dr: 'gran', e, g: 18, gs, phi: 32, c: 0, cu: 0, N: 20, dd: 0.5, kh: 20000 });
const arcilla = (e, gs = 19) => ({ n: 'Arcilla', dr: 'coh', e, g: 18, gs, phi: 22, c: 10, cu: 50, N: 8, dd: 0.5, kh: 10000 });
ok(typeof F.filtracion === 'function', 'falta el modelo de filtración con hipótesis');
if (F.filtracion) {
  /* 1 · homogéneo: H 5, D 4, nfT 1, nfI 0 → Δh 4; FS = 2·4·(20−9,81)/(9,81·4) */
  const inp = { H: 5, nfT: 1, nfI: 0 };
  const r = F.filtracion(inp, [arena(30)], 4);
  const FSref = 2 * 4 * (20 - GW) / (GW * 4);
  ok(cerca(r.FSsif, FSref), `homogéneo: FS ${r.FSsif} = ${FSref}`);
  ok(r.homogeneo && /Terzaghi/.test(r.metodo) && r.hipotesis.length >= 2, 'homogéneo: Terzaghi con sus hipótesis');
  /* 1D en serie homogéneo: hToe = Δh·D/(recorrido) = 4·4/(8 + 4) */
  ok(cerca(r.hToe, 4 * 4 / 12) && cerca(r.iSal, r.hToe / 4), `1D homogéneo: carga en la punta ${r.hToe} = 4·4/12 y gradiente de salida ${r.iSal}`);
  /* 2 · estratificado: arena hasta 6 m, arcilla de 6 a 7 (1 m bajo el fondo), arena debajo; D 4 */
  const est = [arena(6), arcilla(1), arena(30)];
  const s = F.filtracion(inp, est, 4);
  const kA = 1e-5, kC = 1e-9;
  const rUp = 5 / kA + 1 / kC + 2 / kA;          // de 1 a 9 m: arena 1–6, arcilla 6–7, arena 7–9
  const rDown = 1 / kC + 2 / kA;                // de 5 a 9: arena 5–6 (1), arcilla 6–7, arena 7–9
  const rDownOk = 1 / kA + 1 / kC + 2 / kA;
  const hT = 4 * rDownOk / (rUp + rDownOk);
  const gS = ((20 - GW) * 3 + (19 - GW) * 1) / 4;
  ok(!s.homogeneo && cerca(s.hToe, hT, 1e-9), `estratificado: carga en la punta ${s.hToe} = ${hT}`);
  ok(cerca(s.FSsif, Math.min(2 * 4 * gS / (GW * 4), 4 * gS / (GW * hT)), 1e-9), `estratificado: FS = mín(Terzaghi, 1D) = ${s.FSsif}`);
  /* subpresión bajo la arcilla (base a 7 m): U = 9,81·(7 − 1); G = 20·1 + 19·1 */
  ok(s.upl && cerca(s.upl.U, GW * 6) && cerca(s.upl.G, 20 + 19) && cerca(s.upl.FS, 39 / (GW * 6)),
    `subpresión: G ${s.upl && s.upl.G} frente a U ${s.upl && s.upl.U} → FS ${s.upl && s.upl.FS}`);
  /* 3 · foso estrecho (6 × 8 con D 4 > 6/2): R28, el mismo FS que la pantalla aislada y la limitación dicha */
  const fz = F.filtracion(inp, [arena(30)], 4, { foso: { B: 6, L: 8 } });
  ok(fz.estrecho && cerca(fz.FSsif, FSref) && fz.hipotesis.some(h => /confluencia/.test(h)), `foso estrecho: FS ${fz.FSsif} = Terzaghi ${FSref}, con la limitación dicha`);
  const fa = F.filtracion(inp, [arena(30)], 2, { foso: { B: 6, L: 8 } });
  ok(!fa.estrecho && fa.hipotesis.some(h => /esquinas/.test(h)), 'foso ancho: Terzaghi y la limitación de las esquinas dicha');
}
/* 4 · en el programa: la línea dice el método y aparece la subpresión */
{
  const m = modeloPorDefecto(); m.geom.H = 5; m.agua = { nfT: 1, nfI: 0 };
  m.estratos = [arena(6), arcilla(1), arena(30)];
  const R = calcular(m, { rapido: true });
  const l = R.dic.R.find(x => /Sifonamiento/.test(x.c)), u = R.dic.R.find(x => /Subpresión en el fondo/.test(x.c));
  ok(l && /recorrido 1D|Terzaghi/.test(l.n), 'la línea del sifonamiento escribe el método: ' + (l && l.n));
  ok(!!u, 'la subpresión bajo la arcilla está en el dictamen: ' + (u && u.v));
  ok(R.dic.R.filter(x => /Sifonamiento/.test(x.c)).length === 1, 'una sola línea de sifonamiento');
  const R0 = calcular(modeloPorDefecto(), { rapido: true });
  ok(R0.dic.R.filter(x => /Sifonamiento/.test(x.c)).length === 1 && !R0.dic.R.some(x => /Subpresión en el fondo/.test(x.c)), 'modelo por defecto (gravas y arenas): una línea de sifonamiento y sin subpresión');
}
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
