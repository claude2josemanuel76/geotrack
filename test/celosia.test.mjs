/* Pruebas de los codales de celosía del foso. Ejecutar con: npm test */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { geometriaCelosia, pandeoCelosia, chiCurva } from '../src/js/core/celosia.js';
import { calcularFoso, pandeoBarra, CODAL_CELOSIA } from '../src/js/core/foso.js';
import { modeloPorDefecto } from '../src/js/core/proyecto.js';
import { CELOSIAS, VIGAS, celosiaPorNombre, codalPorNombre, vigaPorNombre } from '../src/js/core/catalogos.js';
import { vistaPlanta, vistaFoso3D, seccionFoso } from '../src/js/ui/fosovista.js';
import { piezasCelosia, despieceCelosia, hojasPlanosCelosia } from '../src/js/ui/celosiaplano.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const cerca = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
console.log('HINCA Suite · codales de celosía\n');

const fy = 275, sadm = 275 / 1.05;
const lambda1 = Math.PI * Math.sqrt(210000 / fy);

/* 1 · el catálogo de fábrica: planas, de menos a más resistente; las cuadradas, al final */
const PLANAS = () => CELOSIAS.filter(c => c.forma === 'plana');
const CUADRADAS = () => CELOSIAS.filter(c => c.forma === 'cuadrada');
{
  const planas = PLANAS(), cuadradas = CUADRADAS();
  ok(planas.length >= 4 && cuadradas.length >= 1 && planas.length + cuadradas.length === CELOSIAS.length,
     'el catálogo de fábrica trae al menos cuatro planas y, de último recurso, cuadradas');
  ok(planas.every(c => /plana/i.test(c.nom) && c.cordon.iFuera > 0 && c.cordon.iPlano > 0 && !('iv' in c.cordon)),
     'las planas: dos cordones con sus radios de giro dentro y fuera del plano');
  ok(cuadradas.every(c => /cuadrada/i.test(c.nom) && c.cordon.iv > 0 && c.cordon.e > 0 && !('iFuera' in c.cordon)),
     'las cuadradas: cuatro angulares con su radio de giro mínimo');
  ok(CELOSIAS.findIndex(c => c.forma === 'cuadrada') > CELOSIAS.map(c => c.forma).lastIndexOf('plana'),
     'en la lista, las cuadradas van detrás de todas las planas');
  const crece = (lista, f) => lista.every((c, i) => !i || f(c) > f(lista[i - 1]));
  [planas, cuadradas].forEach(lista => {
    const forma = lista[0].forma;
    ok(crece(lista, c => c.kg) && crece(lista, c => c.h), `${forma}s ordenadas de menos a más: peso y canto crecientes`);
    [6, 10, 15, 20, 25].forEach(L => ok(crece(lista, c => pandeoCelosia(c, L, sadm, fy).NbRdEf),
      `${forma}s: con ${L} m, cada celosía resiste más que la anterior`));
  });
  ok(planas.every(c => c.familia === 'celosia' && c.cordon.b > 0 && c.cordon.h > 0 && c.diagonal.t > 0 && c.b === c.h)
     && cuadradas.every(c => c.familia === 'celosia' && c.cordon.t > 0 && c.b === c.h),
    'cada celosía trae sus perfiles completos; vista desde arriba ocupa su ancho, porque la plana va tumbada');
  ok(!VIGAS.some(v => /celos/i.test(v.nom)) && VIGAS.every(v => v.familia !== 'celosia'),
    'las celosías no se mezclan con las vigas del anillo ni con los codales de la pantalla corrida');
  ok(!vigaPorNombre(CELOSIAS[0].nom) && codalPorNombre(CELOSIAS[0].nom) === CELOSIAS[0]
     && codalPorNombre('HEB 300') === vigaPorNombre('HEB 300'), 'el codal se busca en los dos catálogos; la viga, solo en el suyo');
  /* la mayor cuadrada solo compensa en los codales muy largos */
  const P = planas[planas.length - 1], C = cuadradas[cuadradas.length - 1];
  const Nr = (c, L) => pandeoCelosia(c, L, sadm, fy).NbRdEf;
  ok(Nr(P, 10) > Nr(C, 10) && Nr(C, 30) > Nr(P, 30), 'la mayor plana gana en 10 m; la mayor cuadrada, en 30 m');
  console.log('1 catálogo →', CELOSIAS.map(c => c.nom.replace(/Celosía (plana|cuadrada) /, '').replace(/ · .*/, '') + ' ' + f1(c.kg)).join(' · '), 'kg/m');
}

/* 2 · la geometría y las fórmulas de EN 1993-1-1, 6.4, a mano */
{
  const c = celosiaPorNombre('Celosía plana P600 · 2 IPE 270');
  const g = geometriaCelosia(c);
  const h0 = 600 - 2 * 67.5;                                   // mm: el eje del cordón, a b/2 de la cara (alas en horizontal)
  ok(cerca(g.h0 * 1000, h0), 'h0 = h − 2·e');
  ok(cerca(g.Ieff, 0.5 * (h0 / 10) ** 2 * 45.9), 'Ieff = 0,5·h0²·Ach, con Ach la de un cordón');
  const d = Math.hypot(475, h0);
  ok(cerca(g.d * 1000, d), 'la diagonal avanza a/2');
  ok(cerca(g.kgCalc, (2 * 36.1 + 2 * d / 950 * 3.77) * 1.10), 'peso: dos cordones, dos diagonales por a, más un 10 %');
  const L = 12, N = 600, p = pandeoCelosia(c, L, sadm, fy, N);
  ok(cerca(p.Ncr, Math.PI ** 2 * 210000 * g.Ieff * 1e4 / (L * 1000) ** 2 / 1000), 'Ncr = π²·E·Ieff/L²');
  ok(cerca(p.Sv, 1 * 210000 * 480 * 950 * h0 ** 2 / (2 * d ** 3) / 1000), 'Sv = n·E·Ad·a·h0²/(2·d³), un plano');
  const MEd = (N * L / 500) / (1 - N / p.Ncr - N / p.Sv);
  ok(cerca(p.enN.MEd, MEd), 'tumbada: MEd = N·e0/(1 − N/Ncr − N/Sv), sin el peso, que flecta en vertical');
  ok(cerca(p.enN.Nch, N / 2 + MEd / (h0 / 1000)), 'Nch,Ed = N/2 + MEd/h0');
  ok(cerca(p.enN.Nd, 4 * MEd / L * d / h0), 'Nd = VEd·d/(n·h0) con VEd = 4·MEd/L');
  ok(cerca(p.NbFu, chiCurva(L * 100 / 11.2 / lambda1, 'a') * 45.9 * sadm / 10),
     'en vertical: el cordón con toda la longitud y su eje fuerte, curva a');
  const Iy = 45.9 * 11.2 ** 2, Wy = 2 * Iy / 27, NcrCh = Math.PI ** 2 * 210000 * Iy * 1e4 / (L * 1000) ** 2 / 1000;
  const Nch = N / 2 + MEd / (h0 / 1000), Mv = (p.Mpp / 2) / (1 - Nch / NcrCh);
  ok(cerca(p.Wy, Wy) && cerca(p.enN.Mv, Mv), 'cada cordón lleva la mitad del peso: Mv = (Mpp/2)/(1 − Nch/Ncr,ch)');
  ok(cerca(p.enN.uFu, Nch / p.NbFu + Mv * 1000 / (Wy * sadm)), 'en vertical: Nch/Nb,Rd + Mv/(Wy·fyd)');
  ok(cerca(p.NbPl, chiCurva(95 / 3.02 / lambda1, 'b') * 45.9 * sadm / 10),
     'en el plano: el cordón entre nudos y su eje débil, curva b');
  /* el axil útil es el que agota la pieza que manda */
  const q = pandeoCelosia(c, L, sadm, fy, p.NbRdEf);
  ok(Math.abs(q.enN.u - 1) < 1e-6, 'con N = NRd, la pieza que manda está justo en su resistencia');
  ok(p.enN.u < 1 === N < p.NbRdEf, 'cumplir con N es lo mismo que N ≤ NRd');
  ok(q.enN.manda === 'fuera', 'en una celosía plana de 12 m manda el cordón en vertical');
  console.log('2 P600 de 12 m → Ieff', f1(g.Ieff), 'cm⁴ · Ncr', f1(p.Ncr), 'kN · Sv', f1(p.Sv), 'kN · NRd', f1(p.NbRdEf),
    'kN, manda el cordón', q.enN.manda === 'fuera' ? 'en vertical' : 'en horizontal');
}

/* 2 bis · la cuadrada: cuatro angulares, igual en las dos direcciones */
{
  const c = celosiaPorNombre('Celosía cuadrada C600 · 4 L 100×10');
  const g = geometriaCelosia(c);
  const h0 = 600 - 2 * 28.2;
  ok(cerca(g.h0 * 1000, h0) && g.n === 2 && g.nCh === 4 && cerca(g.Ach, 2 * 19.2), 'h0 = h − 2·e; cada cordón, dos angulares; dos caras');
  ok(cerca(g.Ieff, (h0 / 10) ** 2 * 19.2), 'Ieff = A·h0², con A la de un angular');
  const d = Math.hypot(550, h0);
  ok(cerca(g.kgCalc, (4 * 15.0 + 8 * d / 1100 * 5.42) * 1.10), 'peso: cuatro angulares, diagonales en las cuatro caras, más un 10 %');
  const L = 26, N = 1500, p = pandeoCelosia(c, L, sadm, fy, N);
  ok(cerca(p.Sv, 2 * 210000 * 691 * 1100 * h0 ** 2 / (2 * d ** 3) / 1000), 'Sv con dos caras');
  const MEd = (N * L / 500 + p.Mpp) / (1 - N / p.Ncr - N / p.Sv);
  ok(cerca(p.enN.MEd, MEd), 'MEd igual que en la plana');
  ok(cerca(p.enN.Nch, N / 4 + MEd / (2 * h0 / 1000)), 'Nch,Ed = N/4 + MEd/(2·h0), un angular');
  ok(cerca(p.enN.Nd, 4 * MEd / L * d / (2 * h0)), 'Nd = (VEd/2)·d/h0');
  ok(cerca(p.NbPl, chiCurva(110 / 1.95 / lambda1, 'b') * 19.2 * sadm / 10), 'el angular entre nudos, por su eje v-v, curva b');
  ok(p.NbFu === null && p.enN.uFu === 0 && p.enN.manda !== 'fuera', 'no tiene pandeo fuera del plano');
  const q = pandeoCelosia(c, L, sadm, fy, p.NbRdEf);
  ok(Math.abs(q.enN.u - 1) < 1e-6, 'con N = NRd, la pieza que manda está justo en su resistencia');
  console.log('2 bis C600 de 26 m → Ieff', f1(g.Ieff), 'cm⁴ · NRd', f1(p.NbRdEf), 'kN, manda', q.enN.manda);
}

/* 3 · resiste menos cuanto más larga, y nunca más que sus dos cordones */
{
  const c = PLANAS()[2];
  const N = [4, 8, 12, 16, 20].map(L => pandeoCelosia(c, L, sadm, fy).NbRdEf);
  ok(N.every((x, i) => !i || x < N[i - 1]), 'el axil útil baja con la longitud');
  ok(N.every((x, i) => x < 2 * pandeoCelosia(c, [4, 8, 12, 16, 20][i], sadm, fy).NbFu + 1e-9),
     'nunca más que los dos cordones a pandeo fuera del plano');
  ok(!pandeoCelosia(c, 2 * c.a / 1000, sadm, fy).aplicable && pandeoCelosia(c, 3 * c.a / 1000, sadm, fy).aplicable,
     'con menos de tres recuadros el método no es aplicable');
  console.log('3', c.nom, '→ NRd', N.map(f1).join(' · '), 'kN de 4 a 20 m');
}

/* 4 · el foso: la celosía solo entra cuando ningún laminado resiste el pandeo */
/* q = 30 kPa: con la rótula en el fondo de la excavación, el anillo de un solo nivel recibe
   menos empuje, y hace falta más sobrecarga para llegar a las celosías */
const foso = (B, L, H, extra = {}) => {
  const m = modeloPorDefecto();
  m.tipo = 'foso'; m.geom.H = H; m.cargas.q = 30;
  m.foso = { ...m.foso, B, L, zViga: 0.5, arriostramiento: 'codales', nB: 1, nL: 1, ...extra };
  return calcularFoso(m);
};
const gM = 1.5;   // el de modeloPorDefecto
{
  const R = foso(6, 8, 4);
  ok(R.codales.every(c => c.perfil && c.perfil.familia !== 'celosia' && c.pandeo.cumple),
     'un foso corriente lleva codales laminados');
  ok(!R.avisos.some(a => /celos/i.test(a)), 'y no habla de celosías');

  const G = foso(12, 16, 6, { nB: 3, nL: 2 });
  const largo = G.codales.find(c => c.direccion === 'L'), corto = G.codales.find(c => c.direccion === 'B');
  ok(corto.perfil.familia !== 'celosia' && largo.perfil.familia === 'celosia' && largo.pandeo.cumple,
     'en el mismo foso, el codal de 12 m va laminado y el de 16 m en celosía');
  const laminados = VIGAS.filter(v => largo.N <= pandeoBarra(v, largo.longitud, 275 / gM, 275).NbRdEf * 1.001);
  ok(!laminados.length, 'es verdad que ningún laminado resiste el de 16 m');
  const mas = PLANAS().filter(k => k.kg < largo.perfil.kg
    && largo.N <= pandeoCelosia(k, largo.longitud, 275 / gM, 275, largo.N).NbRdEf * 1.001);
  ok(largo.perfil.forma === 'plana' && !mas.length, 'y es la celosía plana más ligera que cumple');
  ok(G.avisos.some(a => /Ningún perfil laminado .* celosía plana más ligera/.test(a)), 'aviso de que se ha ido a la celosía plana');
  ok(!G.avisos.some(a => /cuadrada/.test(a)), 'sin hablar de las cuadradas');
  ok(cerca(G.aceroCodales, G.codales.reduce((t, c) => t + c.perfil.kg * c.longitud * c.n / 1000, 0)),
     'el acero de codales cuenta el peso de la celosía');

  /* tan largo que ninguna plana llega: la cuadrada, de último recurso */
  const X = foso(24, 28, 7);
  ok(X.codales.every(c => c.perfil.forma === 'cuadrada' && c.pandeo.cumple), 'en 24×28 los dos codales van en celosía cuadrada y cumplen');
  X.codales.forEach(c => {
    const vale = k => pandeoCelosia(k, c.longitud, 275 / gM, 275, c.N).aplicable
      && c.N <= pandeoCelosia(k, c.longitud, 275 / gM, 275, c.N).NbRdEf * 1.001;
    ok(!VIGAS.some(v => c.N <= pandeoBarra(v, c.longitud, 275 / gM, 275).NbRdEf * 1.001) && !PLANAS().some(vale),
       `es verdad que ni laminados ni planas resisten el de ${c.longitud} m`);
    ok(!CUADRADAS().some(k => k.kg < c.perfil.kg && vale(k)), `y lleva la cuadrada más ligera que cumple (${c.longitud} m)`);
  });
  ok(X.avisos.some(a => /Ni los perfiles laminados ni las celosías planas .* último recurso .* celosía cuadrada más ligera/.test(a)),
     'aviso de que la cuadrada es el último recurso');

  const Y = foso(28, 32, 8);
  const sin = Y.codales.find(c => !c.pandeo.cumple);
  ok(sin && Y.avisos.some(a => /ni siquiera en celosía/.test(a)), 'si tampoco la mayor cuadrada llega, se dice');
  console.log('4 foso 6×8 →', R.codales.map(c => c.perfil.nom).join(' · '), '| 12×16 →',
    G.codales.map(c => c.direccion + ' ' + c.perfil.nom.replace('Celosía plana ', '') + ' ' + f1(c.N) + '/' + f1(c.pandeo.NbRdEf)).join(' · '),
    '| 24×28 →', X.codales.map(c => c.direccion + ' ' + c.perfil.nom.replace('Celosía cuadrada ', '') + ' ' + f1(c.N) + '/' + f1(c.pandeo.NbRdEf)).join(' · '),
    '| 28×32 no llega a', f1(sin && sin.N), 'kN');
}

/* 5 · forzar la celosía: la plana más ligera que cumple, aunque un laminado valga */
{
  const R = foso(6, 8, 4, { perfilCodal: CODAL_CELOSIA });
  ok(R.codales.every(c => c.perfil.forma === 'plana' && c.pandeo.cumple), 'forzada, todos los codales van en celosía plana y cumplen');
  R.codales.forEach(c => {
    const mas = PLANAS().filter(k => k.kg < c.perfil.kg
      && pandeoCelosia(k, c.longitud, 275 / gM, 275, c.N).aplicable
      && c.N <= pandeoCelosia(k, c.longitud, 275 / gM, 275, c.N).NbRdEf * 1.001);
    ok(!mas.length, `forzada, el codal de ${c.longitud} m lleva la celosía plana más ligera que cumple`);
  });
  ok(!R.avisos.some(a => /Ningún perfil laminado/.test(a)), 'forzada, no dice que ningún laminado resista: es una elección');
  const dos = foso(2, 2.2, 3, { perfilCodal: CODAL_CELOSIA });
  ok(dos.codales.every(c => c.perfil.forma === 'cuadrada' && c.pandeo.cumple)
     && dos.avisos.some(a => /demasiado corto para las celosías planas .* último recurso/.test(a)),
     'si es corto para las planas pero no para la cuadrada pequeña, la cuadrada, y se dice por qué');
  const corto = foso(1.4, 1.6, 3, { perfilCodal: CODAL_CELOSIA });
  ok(corto.codales.every(c => c.perfil.familia !== 'celosia')
     && corto.avisos.some(a => /demasiado corto para las celosías del catálogo/.test(a)),
     'si el codal es tan corto que ninguna celosía tiene tres recuadros, va laminado y se avisa');
  const X = foso(24, 28, 7, { perfilCodal: CODAL_CELOSIA });
  ok(X.codales.every(c => c.perfil.forma === 'cuadrada' && c.pandeo.cumple)
     && X.avisos.some(a => /^Ninguna celosía plana del catálogo resiste .* último recurso/.test(a)),
     'forzada y sin plana que llegue, la cuadrada, con aviso');
  const Y = foso(28, 32, 8, { perfilCodal: CODAL_CELOSIA });
  ok(Y.avisos.some(a => /Ninguna celosía del catálogo resiste/.test(a)), 'forzada y sin celosía que llegue, se dice');
  const N2 = foso(6, 8, 6, { niveles: [{ z: 3.5, arriostramiento: 'codales', nB: 1, nL: 1, perfilCodal: CODAL_CELOSIA }] });
  ok(N2.niveles[0].codales.every(c => c.perfil.familia !== 'celosia')
     && N2.niveles[1].codales.every(c => c.perfil.familia === 'celosia'), 'se fuerza nivel a nivel');
  console.log('5 forzada en 6×8 →', R.codales.map(c => c.perfil.nom.replace('Celosía plana ', '') + ' ' + f1(c.N) + '/' + f1(c.pandeo.NbRdEf)).join(' · '));
}

/* 6 · impuesta a mano; corta, con aviso; la viga nunca es celosía */
{
  const nom = PLANAS()[1].nom;
  const R = foso(6, 8, 4, { perfilCodal: nom });
  ok(R.codales.every(c => c.perfil.nom === nom && c.pandeo.celosia), 'la celosía impuesta es la que se calcula');
  const corto = foso(2, 2.5, 3, { perfilCodal: PLANAS()[5].nom });
  ok(corto.avisos.some(a => /menos de tres recuadros/.test(a)), 'en un codal corto avisa de que el método no vale');
  const N2 = foso(6, 8, 6, { niveles: [{ z: 3.5, arriostramiento: 'codales', nB: 1, nL: 1, perfilCodal: nom }] });
  ok(N2.niveles[1].codales.every(c => c.perfil.nom === nom), 'y en un nivel inferior');
  ok(N2.niveles.every(x => !x.vigaElegida || x.vigaElegida.viga.familia !== 'celosia'), 'la viga del anillo nunca es una celosía');
  const cu = CUADRADAS()[3].nom, Q = foso(6, 8, 4, { perfilCodal: cu });
  ok(Q.codales.every(c => c.perfil.nom === cu && c.pandeo.forma === 'cuadrada'), 'una cuadrada también se puede imponer a mano');
  console.log('6 impuesta →', nom, '· N', R.codales.map(c => f1(c.N) + '/' + f1(c.pandeo.NbRdEf)).join(' · '));
}

/* 7 · un catálogo propio con el mismo formato; lo que falta, se avisa */
{
  const base = CELOSIAS.length;
  const propio = { id: 'mias', nombre: 'Celosías del parque', tipo: 'celosias', celosias: [
    { nom: 'Mía 700', h: 700, a: 1000,
      cordon: { nom: '2 UPN 160', A: 48.0, e: 6.5, iFuera: 6.21, iPlano: 4.5 },
      diagonal: { nom: 'L 50×5', A: 4.80, iv: 0.98 } },
    { nom: 'Mía cuadrada', forma: 'cuadrada', h: 900, a: 1600,
      cordon: { nom: 'L 120×12', A: 27.5, e: 3.40, iv: 2.35 },
      diagonal: { nom: 'L 60×6', A: 6.91, iv: 1.17 } },
    { nom: 'Rota', h: 450, a: 800, cordon: { nom: 'IPE 200', A: 28.5, e: 5 }, diagonal: { A: 4.8, iv: 0.98 } },
    { nom: 'Rota cuadrada', forma: 'cuadrada', h: 450, a: 800, cordon: { A: 9.4, iv: 1.36 }, diagonal: { A: 4.8, iv: 0.98 } },
  ] };
  const { avisos } = cargarFabrica([propio]);
  const k = celosiaPorNombre('Mía 700'), q = celosiaPorNombre('Mía cuadrada');
  ok(k && k.kg > 0 && k.cordon.kg > 0 && k.cordon.b > 0 && k.forma === 'plana', 'la propia se carga, plana si no se dice, y su peso se calcula');
  ok(k && k.cordon.curvaFuera === 'c' && k.cordon.curvaPlano === 'c' && k.planos === 1,
     'sin curvas, la c; sin planos, uno');
  ok(q && q.forma === 'cuadrada' && q.kg > 0 && q.cordon.b > 0 && q.cordon.t > 0 && q.b === 900,
     'la cuadrada propia también, con el angular dibujado aunque no traiga b y t');
  ok(!celosiaPorNombre('Rota') && avisos.some(a => a.includes('Rota') && a.includes('iFuera')),
     'la plana que no tiene radios de giro se omite con aviso');
  ok(!celosiaPorNombre('Rota cuadrada') && avisos.some(a => a.includes('Rota cuadrada') && /A, e o iv/.test(a)),
     'la cuadrada sin la e de sus angulares, también');
  ok(CELOSIAS.length === base + 2, 'se suman a las de fábrica');
  cargarFabrica();
  console.log('7 catálogo propio → «Mía 700»', f1(k && k.kg), 'kg/m · «Mía cuadrada»', f1(q && q.kg), 'kg/m · omitidas «Rota» y «Rota cuadrada»');
}

/* 7 bis · la plana de pie: el canto lleva el peso; fuera del plano, el cordón sin peso */
{
  const c = celosiaPorNombre('Celosía plana P600 · 2 IPE 270');
  const L = 12, N = 600, t = pandeoCelosia(c, L, sadm, fy, N), p = pandeoCelosia(c, L, sadm, fy, N, true);
  ok(t.tumbada && !t.dePie && p.dePie && !p.tumbada, 'tumbada por defecto; de pie si se pide');
  ok(cerca(p.enN.MEd, (N * L / 500 + p.Mpp) / (1 - N / p.Ncr - N / p.Sv)), 'de pie: MEd = (N·e0 + Mpp)/(1 − N/Ncr − N/Sv)');
  ok(cerca(p.enN.uFu, p.enN.Nch / p.NbFu) && p.enN.Mv === 0, 'de pie: fuera del plano, el cordón sin peso');
  ok(pandeoCelosia(celosiaPorNombre('Celosía cuadrada C600 · 4 L 100×10'), 20, sadm, fy, 0, true).NbRdEf
     === pandeoCelosia(celosiaPorNombre('Celosía cuadrada C600 · 4 L 100×10'), 20, sadm, fy, 0).NbRdEf, 'a la cuadrada no le afecta');
  const T = foso(12, 16, 6, { nB: 3, nL: 2 }), P = foso(12, 16, 6, { nB: 3, nL: 2, posCelosia: 'pie' });
  const lt = T.codales.find(x => x.direccion === 'L'), lp = P.codales.find(x => x.direccion === 'L');
  ok(lt.pandeo.tumbada && lp.pandeo.dePie && lp.perfil.forma === 'plana' && lp.pandeo.cumple, 'el foso calcula la celosía en la posición elegida');
  const N2 = foso(6, 8, 6, { niveles: [{ z: 3.5, arriostramiento: 'codales', nB: 1, nL: 1, perfilCodal: CODAL_CELOSIA, posCelosia: 'pie' }] });
  ok(N2.niveles[1].codales.every(x => x.pandeo.dePie), 'y nivel a nivel');
  const m = modeloPorDefecto(); m.tipo = 'foso'; m.geom.H = 6; m.cargas.q = 30;
  m.foso = { ...m.foso, B: 12, L: 16, zViga: 0.5, arriostramiento: 'codales', nB: 3, nL: 2, posCelosia: 'pie' };
  const pl = vistaPlanta(P), se = seccionFoso(P, m);
  ok(/stroke-opacity=".38"/.test(pl) && !/NaN/.test(pl + se + vistaFoso3D(P, m)), 'de pie, en planta se ve su cordón de arriba');
  console.log('7 bis P700 en 16 m → tumbada', f1(lt.pandeo.NbRdEf), 'kN · de pie', f1(lp.pandeo.NbRdEf), 'kN');
}

/* 8 · los dibujos la pintan como celosía */
{
  const m = modeloPorDefecto();
  m.tipo = 'foso'; m.geom.H = 6; m.cargas.q = 30;
  m.foso = { ...m.foso, B: 12, L: 14, zViga: 0.5, arriostramiento: 'codales', nB: 2, nL: 2, perfilCodal: CODAL_CELOSIA };
  const R = calcularFoso(m);
  const pl = vistaPlanta(R), se = seccionFoso(R, m), v3 = vistaFoso3D(R, m);
  ok(/stroke-opacity=".38"/.test(se), 'en la sección, de frente, el cordón tumbado de canto');
  ok(/<polyline/.test(pl), 'en planta, tumbada, se ven los cordones y las diagonales');
  ok(!/NaN/.test(pl + se + v3), 'sin cotas imposibles');
  const R0 = calcularFoso({ ...m, foso: { ...m.foso, perfilCodal: 'HEB 400' } });
  const caras = s => (s.match(/<polygon/g) || []).length;
  ok(caras(v3) > caras(vistaFoso3D(R0, m)), 'en perspectiva, cordones y diagonales');
  const mc = { ...m, geom: { ...m.geom, H: 7 }, foso: { ...m.foso, B: 24, L: 28, nB: 1, nL: 1, perfilCodal: '' } };
  const Rc = calcularFoso(mc);
  const plc = vistaPlanta(Rc), sec = seccionFoso(Rc, mc), v3c = vistaFoso3D(Rc, mc);
  ok(Rc.codales.every(c => c.perfil.forma === 'cuadrada'), 'el foso de 24×28 lleva cuadradas');
  ok(/<polyline/.test(plc), 'en planta, la cuadrada se ve con su celosía');
  ok(/<polyline/.test(sec) && !/NaN/.test(plc + sec + v3c), 'en la sección, sus diagonales; sin cotas imposibles');
  const Rl = calcularFoso({ ...mc, foso: { ...mc.foso, perfilCodal: 'HEB 400' } });
  ok(caras(v3c) > caras(vistaFoso3D(Rl, mc)), 'en perspectiva, los cuatro angulares y las diagonales');
  console.log('8 dibujos → plana con', caras(v3), 'caras · cuadrada con', caras(v3c), 'caras');
}

/* 9 · planos de taller: medidas que cuadran con el cálculo */
{
  const modelo = extra => { const m = modeloPorDefecto(); m.tipo = 'foso'; m.geom.H = 6; m.cargas.q = 30;
    m.foso = { ...m.foso, B: 12, L: 16, zViga: 0.5, arriostramiento: 'codales', nB: 3, nL: 2, ...extra }; return m; };
  const m = modelo({}), F = calcularFoso(m);
  const piezas = piezasCelosia(F);
  ok(piezas.length === 1 && piezas[0].marca === 'CL-1' && piezas[0].c.direccion === 'L', 'una marca por codal de celosía distinto');
  const { c, x } = piezas[0], g = despieceCelosia(c, x, m);
  const hV = F.vigaElegida.viga.h;
  ok(g.Lfab <= c.longitud * 1000 - 2 * hV - 20 && g.Lfab > c.longitud * 1000 - 2 * hV - 30, 'longitud: luz menos vigas y calzos');
  ok(cerca(g.Lc, g.Lfab - 2 * g.tp) && cerca(g.mitades * g.medio, g.Lc), 'los nudos reparten el cordón entre placas');
  ok(g.medio <= c.perfil.a / 2 + 1e-9 && g.mitades >= 6, 'el paso no pasa del de cálculo');
  ok(cerca(g.dEje, Math.hypot(g.medio, g.h0)) && g.dEje <= c.pandeo.d * 1000 + 1e-6, 'la diagonal no es más larga que la calculada');
  ok(g.lc > 0 && cerca(g.lc, Math.floor(g.dEje - 2 * g.s)), 'corte de la diagonal: entre ejes menos los dos huecos');
  /* el hueco entre las dos diagonales de un nudo, al menos 20 mm */
  const w = g.bd / 2, hueco = 2 * (g.s * Math.cos(g.th) - w * Math.sin(g.th));
  ok(hueco >= 20 - 1e-6, 'las dos diagonales de un nudo no se tocan');
  ok(g.aw >= 3 && g.aw <= 0.7 * Math.min(g.td, g.tg) + 1e-9, 'garganta entre 3 mm y 0,7 del espesor menor');
  ok(2 * g.solape * g.aw * g.fvw / 1000 >= g.NdUnion - 1e-6 && g.NdUnion >= c.pandeo.enN.Nd, 'la soldadura resiste lo que la diagonal');
  ok(cerca(g.fvw, 430 / (Math.sqrt(3) * 0.85 * 1.5)), 'fvw de EN 1993-1-8 con S275 y el γM del proyecto');
  ok(g.Lg < 2 * g.medio && g.Hg > 0, 'las cartelas de un cordón no se pisan');
  ok(g.nDiag === g.mitades && g.nCart + g.nCartExt === g.mitades + 1, 'una diagonal por medio recuadro y una cartela por nudo');
  ok(Math.abs(g.kg / (g.Lfab / 1000) - c.perfil.kg) / c.perfil.kg < 0.08, 'el peso del despiece cuadra con el de catálogo');
  const hojas = hojasPlanosCelosia(F, m);
  ok(hojas.length === 1 && /Plano de taller CL-1/.test(hojas[0]) && !/NaN|undefined|Infinity/.test(hojas[0]), 'la hoja sale completa');
  const P = calcularFoso(modelo({ posCelosia: 'pie' })), hp = hojasPlanosCelosia(P, modelo({ posCelosia: 'pie' }));
  ok(/de pie/.test(hp[0]) && /Alzado/.test(hp[0]) && !/NaN|undefined/.test(hp[0]), 'de pie: alzado y cartelas sobre el alma');
  const mc = modelo({ B: 24, L: 28, nB: 1, nL: 1 }); mc.geom.H = 7;
  const hc = hojasPlanosCelosia(calcularFoso(mc), mc);
  ok(hc.length === 2 && hc.every(h => /cuadrada/.test(h) && /4 L [0-9]+×[0-9]+/.test(h) && !/NaN|undefined/.test(h)), 'cuadradas: una hoja por dirección');
  const N2 = calcularFoso(modelo({ niveles: [{ z: 3.5, arriostramiento: 'codales', nB: 3, nL: 2 }] }));
  ok(piezasCelosia(N2).every(p => /Nivel/.test(p.nivel)), 'con varios niveles, cada marca dice el suyo');
  ok(!hojasPlanosCelosia(calcularFoso(modelo({ B: 6, L: 8, nB: 1, nL: 1 })), m).length, 'sin celosías, sin planos');
  console.log('9 taller P700 →', g.Lfab, 'mm ·', g.mitades, '×', f1(g.medio), '· diagonal', g.lc, 'mm · cartela', g.Lg + '×' + g.Hg + '×' + g.tg,
    '· a' + g.aw, '×', g.solape, '·', Math.round(g.kg), 'kg');
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
