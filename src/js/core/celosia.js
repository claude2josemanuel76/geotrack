/* ============================================================
   HINCA Suite · Codales de celosía
   ------------------------------------------------------------
   Solo para los codales del foso. Un codal largo no lo resiste
   ningún perfil laminado porque su radio de giro débil es
   pequeño; la celosía separa el acero del eje y multiplica ese
   radio sin multiplicar el peso.

   Dos formas. La habitual es la PLANA; la CUADRADA queda como
   último recurso, cuando ni los laminados ni las planas cumplen.

   Celosía PLANA, puesta TUMBADA (la de por defecto) o DE PIE.
   TUMBADA: dos cordones, uno a cada lado, en
   horizontal, y diagonales alternas en su plano, sin montantes (tipo
   W). Los cordones van con el alma vertical, de modo que:
     · en el plano (horizontal) manda la celosía: su ancho recoge el
       pandeo horizontal, que es el que no se puede arriostrar, y cada
       cordón pandea entre nudos por su eje débil;
     · fuera del plano (vertical) no hay celosía que ayude: cada cordón
       pandea con toda la longitud del codal por su eje fuerte y carga
       con la mitad del peso propio, que flecta en vertical.
   DE PIE: los cordones arriba y abajo, con el alma horizontal; en el
   plano (vertical) la celosía recoge el peso propio y el pandeo, y fuera
   del plano (horizontal) cada cordón pandea con todo el codal por su eje
   fuerte, sin peso que lo flecte.
   En cada cordón los nudos distan «a» y cada diagonal avanza a/2.

   Celosía CUADRADA: cuatro angulares de alas iguales en las
   esquinas y diagonales alternas en las cuatro caras. Es igual en
   las dos direcciones, así que no tiene un «fuera del plano»: cada
   par de angulares hace de cordón (Ach = 2 angulares, n = 2 caras)
   y el angular pandea entre nudos por su eje v-v.
     Ieff = A·h0² (A, la de un angular) · Nch,Ed = N/4 + MEd/(2·h0)
     Nd   = (VEd/2)·d/h0

   Comprobación: EN 1993-1-1, 6.4 (barras compuestas en celosía).
     e0      = L/500                                imperfección
     Ieff    = 0,5·h0²·Ach                          en el plano
     Ncr     = π²·E·Ieff/L²
     Sv      = n·E·Ad·a·h0²/(2·d³)                  n, planos de celosía
     MEd     = N·e0/(1 − N/Ncr − N/Sv)              2.º orden, en el plano
     Nch,Ed  = N/2 + MEd/h0                         cordón más comprimido
     VEd     = 4·MEd/L
     Nd      = VEd·d/(n·h0)                         por diagonal
   El cordón se comprueba dos veces: en el plano, a pandeo entre
   nudos (longitud a); fuera del plano, con toda la longitud del
   codal y Nch,Ed entero, sin contar con que el otro cordón, menos
   cargado, lo sujete, y con el momento de su mitad del peso propio
   amplificado por su propio axil:
     Mv = (Mpp/2)/(1 − Nch,Ed/Ncr,ch)      Ncr,ch = π²·E·I,y/L²
     Nch,Ed/Nb,Rd + Mv/(Wy·fyd) ≤ 1
   La diagonal, con su longitud d y su radio de giro mínimo (curva
   b). En la cuadrada el peso flecta en una de sus dos direcciones,
   que son iguales, y se suma a la imperfección: MEd = (N·e0 + Mpp)/…
   VEd = 4·MEd/L queda del lado seguro frente al π·MEd/L de la
   norma: cubre también la ley parabólica del peso propio.
   ============================================================ */

const E_ACERO = 210000;            // MPa
const KG_NUDOS = 1.10;             // cartelas y placas de testa sobre el peso de los perfiles
const ALFA = { a0: 0.13, a: 0.21, b: 0.34, c: 0.49, d: 0.76 };

/** χ de EN 1993-1-1 para la curva de pandeo dada. */
export function chiCurva(lamB, curva = 'c') {
  const alfa = ALFA[curva] || ALFA.c;
  const L = Math.max(lamB, 0);
  if (L <= 0.2) return 1;
  const phi = 0.5 * (1 + alfa * (L - 0.2) + L * L);
  return Math.min(1, 1 / (phi + Math.sqrt(Math.max(phi * phi - L * L, 0))));
}

/**
 * Geometría derivada de una celosía de catálogo. Unidades del catálogo:
 * h y a en mm; A en cm²; e e i en cm; kg en kg/m.
 */
export function geometriaCelosia(c) {
  const cuadrada = c.forma === 'cuadrada';
  const h0 = (c.h - 2 * 10 * c.cordon.e) / 1000;          // m, entre ejes de los cordones
  const a = c.a / 1000;                                    // m, entre nudos de un cordón
  const d = Math.hypot(a / 2, h0);                         // m, diagonal
  /* planos de celosía que trabajan en cada dirección; en la cuadrada, dos caras */
  const n = cuadrada ? 2 : (c.planos > 0 ? c.planos : 1);
  const nCh = cuadrada ? 4 : 2;                            // perfiles de cordón
  const Ach = (cuadrada ? 2 : 1) * c.cordon.A;             // cm², un cordón
  const A = nCh * c.cordon.A;                              // cm², todos los cordones
  const Ieff = 0.5 * (h0 * 100) ** 2 * Ach;                // cm⁴, EN 1993-1-1, 6.4.2.1
  const i = Math.sqrt(Ieff / A);                           // cm
  /* diagonales: n por plano y por a/2; en la cuadrada, en las cuatro caras */
  const caras = cuadrada ? 4 : n;
  const kgCalc = (nCh * c.cordon.kg + caras * 2 * (d / a) * c.diagonal.kg) * KG_NUDOS;
  return { forma: cuadrada ? 'cuadrada' : 'plana', h0, a, d, n, nCh, Ach, A, Ieff, i, kgCalc };
}

/**
 * Codal de celosía de longitud L (m) con axil N (kN).
 * Devuelve el axil útil (NbRdEf, el que agota la pieza más cargada) y
 * el estado de cada pieza con el axil de cálculo.
 */
export function pandeoCelosia(c, L, sadm, fy, N = 0, dePie = false) {
  if (!c || !c.cordon || !c.diagonal || !(L > 0)) return null;
  const g = geometriaCelosia(c);
  if (!(g.h0 > 0) || !(g.a > 0)) return null;
  const lambda1 = Math.PI * Math.sqrt(E_ACERO / fy);
  const ch = c.cordon;

  /* rigideces de la barra completa en su plano, en kN */
  const Ncr = Math.PI ** 2 * E_ACERO * g.Ieff * 1e4 / (L * 1000) ** 2 / 1000;
  const Sv = g.n * E_ACERO * c.diagonal.A * 100 * (g.a * 1000) * (g.h0 * 1000) ** 2
           / (2 * (g.d * 1000) ** 3) / 1000;
  const e0 = L / 500;                                      // m
  const kg = c.kg > 0 ? c.kg : g.kgCalc;
  const Mpp = kg * 9.81 / 1000 * L * L / 8;                // kN·m

  /* resistencias a pandeo de las piezas, en kN */
  const cuadrada = g.forma === 'cuadrada';
  /* la plana de pie lleva el peso en su plano, como la cuadrada */
  const pie = !cuadrada && !!dePie;
  const tumbada = !cuadrada && !pie;
  const lamPl = (g.a * 100) / (cuadrada ? ch.iv : ch.iPlano);   // cordón entre nudos
  const chiPl = chiCurva(lamPl / lambda1, cuadrada ? 'b' : ch.curvaPlano);
  const NbPl = chiPl * ch.A * sadm / 10;
  /* fuera del plano, solo la plana: el cordón con toda la longitud, en
     vertical, con la mitad del peso propio */
  const lamFu = cuadrada ? null : (L * 100) / ch.iFuera;
  const chiFu = cuadrada ? null : chiCurva(lamFu / lambda1, ch.curvaFuera);
  const NbFu = cuadrada ? null : chiFu * ch.A * sadm / 10;
  const Iy = cuadrada ? null : ch.A * ch.iFuera ** 2;                    // cm⁴
  const Wy = cuadrada ? null : 2 * Iy / ((ch.h > 0 ? ch.h : 40 * ch.e) / 10);   // cm³
  const NcrCh = cuadrada ? null : Math.PI ** 2 * E_ACERO * Iy * 1e4 / (L * 1000) ** 2 / 1000;   // kN
  /* el peso flecta en el plano de la celosía en la cuadrada y en la plana de pie */
  const Mplano = tumbada ? 0 : Mpp;
  const lamD = (g.d * 100) / c.diagonal.iv;
  const chiD = chiCurva(lamD / lambda1, 'b');
  const NbD = chiD * c.diagonal.A * sadm / 10;

  const estado = n => {
    const den = 1 - n / Ncr - n / Sv;
    if (den <= 0) return { inestable: true, u: Infinity, n };
    const MEd = (n * e0 + Mplano) / den;
    /* el perfil de cordón más comprimido: en la cuadrada, un angular de los cuatro */
    const Nch = cuadrada ? n / 4 + MEd / (2 * g.h0) : n / 2 + MEd / g.h0;
    const VEd = 4 * MEd / L;
    const Nd = VEd * g.d / (g.n * g.h0);
    /* la plana, fuera del plano: pandeo del cordón; tumbada, más su mitad del peso */
    let Mv = 0, uFu = pie ? Nch / NbFu : 0;
    if (tumbada) {
      if (Nch >= NcrCh) return { inestable: true, u: Infinity, n };
      Mv = (Mpp / 2) / (1 - Nch / NcrCh);
      uFu = Nch / NbFu + Mv * 1000 / (Wy * sadm);
    }
    const uPl = Nch / NbPl, uD = Nd / NbD;
    const u = Math.max(uPl, uFu, uD);
    return { n, MEd, Nch, VEd, Nd, Mv, uPl, uFu, uD, u,
             manda: u === uD ? 'diagonal' : u === uFu ? 'fuera' : 'plano' };
  };

  /* El axil útil: el que lleva la pieza más cargada justo a su resistencia.
     El aprovechamiento crece con N, así que basta una bisección. */
  const techo = 1 / (1 / Ncr + 1 / Sv);
  let NbRdEf = 0;
  if (estado(0).u < 1) {
    let lo = 0, hi = techo;
    for (let k = 0; k < 80; k++) {
      const mid = (lo + hi) / 2;
      if (estado(mid).u <= 1) lo = mid; else hi = mid;
    }
    NbRdEf = lo;
  }
  const enN = estado(Math.max(+N || 0, 0));
  const recuadros = L / g.a;
  return {
    celosia: true, ...g, kg, L, Ncr, Sv, e0, Mpp, dePie: pie, tumbada,
    lambda: (L * 100) / g.i, lambdaBarra: (L * 100) / g.i / lambda1,
    lamPl, chiPl, NbPl, lamFu, chiFu, NbFu, Wy, NcrCh, lamD, chiD, NbD,
    NbRdEf, NbRd: NbRdEf,
    /* EN 1993-1-1, 6.4.1(1): el método vale con tres recuadros como mínimo */
    aplicable: recuadros >= 3 - 1e-9, recuadros,
    enN,
  };
}
