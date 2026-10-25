/* ============================================================
   HINCA Suite · Foso de perímetro cerrado
   ------------------------------------------------------------
   Un foso no es una pantalla larga recortada: la coronación
   forma un ANILLO CERRADO, y eso cambia dos cosas.

   1 · Cada lado de la viga de coronación no es una viga aislada
       sino un miembro de un pórtico cerrado: los lados contiguos
       se empotran entre sí en las esquinas.
   2 · El cortante de cada lado entra como AXIL en el lado
       perpendicular, de modo que la viga trabaja a flexión y a
       compresión a la vez.

   Lo que NO se hace, y conviene tenerlo presente: no se reduce
   el empuje por efecto tridimensional. En un foso estrecho y
   profundo el terreno arquea y empuja menos que en deformación
   plana; aquí cada pared se calcula como si fuera indefinida,
   que es del lado seguro.
   ============================================================ */
import { calcular } from './calculo.js';
import { vigaPorNombre, VIGAS } from './catalogos.js';

const E_ACERO = 210000;            // MPa

/**
 * Momento en las esquinas de un anillo rectangular con carga uniforme
 * hacia dentro. Para un cuadrado se reduce a q·a²/12, que es el caso
 * conocido de la viga biempotrada.
 */
export function momentoEsquina(q, a, b) {
  if (!(a > 0) || !(b > 0)) return 0;
  return q * (a * a * a + b * b * b) / (12 * (a + b));
}

/** Coeficiente de pandeo χ de EN 1993-1-1, curva c (perfiles laminados H). */
export function chiPandeo(lambdaBarra) {
  const a = 0.49;
  const L = Math.max(lambdaBarra, 0);
  if (L <= 0.2) return 1;
  const phi = 0.5 * (1 + a * (L - 0.2) + L * L);
  return Math.min(1, 1 / (phi + Math.sqrt(Math.max(phi * phi - L * L, 0))));
}

/**
 * Codal biapoyado: pandeo por el eje débil (curva c) y, con el alma vertical,
 * la flexión de su peso propio sobre el eje fuerte. Las dos se suman con la
 * interacción lineal N/Nb,Rd + M/MRd ≤ 1 (del lado seguro respecto de EN
 * 1993-1-1, 6.3.3), de modo que el axil útil es NbRdEf = Nb,Rd·(1 − M/MRd).
 */
export function pandeoBarra(v, longitud, sadm, fy) {
  if (!v || !(v.Iz > 0) || !(v.A > 0)) return null;
  const i = Math.sqrt(v.Iz / v.A);                       // cm
  const lambda1 = Math.PI * Math.sqrt(E_ACERO / fy);
  const lam = (longitud * 100) / i;
  const lamB = lam / lambda1;
  const chi = chiPandeo(lamB);
  const NbRd = chi * v.A * 100 * sadm / 1000;            // kN
  const Mpp = (+v.kg || 0) * 9.81 / 1000 * longitud * longitud / 8;   // kN·m
  const MRd = v.Wy > 0 ? v.Wy * sadm / 1000 : Infinity;  // kN·m
  const usoM = Mpp / MRd;
  return { i, lambda: lam, lambdaBarra: lamB, chi, NbRd, Mpp, MRd, usoM,
           NbRdEf: NbRd * Math.max(1 - usoM, 0) };
}

/**
 * Resuelve el foso completo.
 * @param {object} m  modelo de proyecto, con m.foso
 * @returns {object}  resultado, con R del cálculo de pared dentro
 */
export function calcularFoso(m, opciones = {}) {
  const F = m.foso || {};
  const B = +F.B || 0, L = +F.L || 0;
  const avisos = [];

  if (!(B > 0) || !(L > 0)) {
    return { ok: false, avisos: ['El foso necesita sus dos dimensiones en planta.'] };
  }

  /* --- 1 · la pared, con la viga de coronación como apoyo ---
     La viga se toma como apoyo rígido: es lo habitual en una coronación
     arriostrada, y deja la viga del lado seguro. El movimiento de cabeza
     que resulta es por tanto optimista y así se advierte. */
  const zViga = Math.max(0, +F.zViga || 0);
  const mPared = {
    ...m,
    geom: { ...m.geom, Lm: Math.max(B, L),
            apoyos: F.viga === false ? []
              : [{ z: zViga, tipo: 'codal', k: 5e6, etiqueta: 'Viga de coronación' }] },
  };
  const R = calcular(mPared, opciones);
  if (!R.gob) return { ok: false, pared: R, avisos: ['La pared del foso no encuentra equilibrio.'] };

  /* --- 2 · carga que la pared pasa a la coronación --- */
  const ap = (R.apoyosProyecto || [])[0];
  const q = ap ? ap.R : 0;                       // kN por metro de viga
  const hayAnillo = !!ap;
  if (!hayAnillo) avisos.push('Sin viga de coronación no hay anillo que calcular: '
    + 'la pared trabaja en ménsula y solo se comprueba ella.');

  /* --- 3 · el anillo --- */
  const arr = F.arriostramiento || 'ninguno';
  const nB = Math.max(0, Math.round(+F.nB || 0));   // codales que cruzan la luz B
  const nL = Math.max(0, Math.round(+F.nL || 0));

  /* Lados: los dos de longitud L reciben los codales que cruzan B, y al revés. */
  const lados = [
    { nombre: 'Lados de ' + L.toFixed(2).replace('.', ',') + ' m', largo: L, n: nB, perp: B },
    { nombre: 'Lados de ' + B.toFixed(2).replace('.', ',') + ' m', largo: B, n: nL, perp: L },
  ].map(x => {
    const conCodales = arr === 'codales' && x.n > 0;
    const luz = conCodales ? x.largo / (x.n + 1) : x.largo;
    /* Sin codales, el anillo cerrado; con codales, viga continua sobre ellos. */
    const Mesq = conCodales ? q * luz * luz / 10 : momentoEsquina(q, L, B);
    const Mvano = conCodales ? q * luz * luz / 14 : Math.max(q * x.largo * x.largo / 8 - Mesq, 0);
    return { ...x, conCodales, luz,
             M: Math.max(Mesq, Mvano), Mesq, Mvano,
             N: q * x.perp / 2,                    // cortante del lado perpendicular
             V: q * luz / 2 };
  });

  /* --- 4 · codales interiores --- */
  const codales = [];
  if (hayAnillo && arr === 'codales') {
    if (nB > 0) codales.push({ direccion: 'B', longitud: B, n: nB,
                               trib: L / (nB + 1), N: q * L / (nB + 1) });
    if (nL > 0) codales.push({ direccion: 'L', longitud: L, n: nL,
                               trib: B / (nL + 1), N: q * B / (nL + 1) });
    if (!nB && !nL) avisos.push('Se ha elegido arriostramiento con codales pero no se ha '
      + 'puesto ninguno: el anillo se resuelve sin ellos.');
  }

  /* --- 5 · comprobación de la viga --- */
  const fy = +F.fy || 275, gM = +m.acero.gM || 1.05;
  const sadm = fy / gM;                              // MPa = N/mm²
  const viga = F.perfil ? vigaPorNombre(F.perfil) : null;
  if (F.perfil && !viga) avisos.push(`La viga «${F.perfil}» no figura en el catálogo; `
    + 'se ha elegido automáticamente.');

  /* Cada lado a flexión y compresión. El axil lleva su pandeo en el plano del
     anillo —el eje fuerte, el mismo de la flexión— con la luz del lado o la
     del vano entre codales; fuera del plano lo sujetan las tablestacas. */
  const lambda1 = Math.PI * Math.sqrt(E_ACERO / fy);
  const comprueba = v => {
    if (!v || !(v.A > 0) || !(v.Wy > 0)) return null;
    const iy = Math.sqrt((v.Iy || v.Wy * v.h / 20) / v.A);   // cm
    const porLado = lados.map(x => {
      const chi = chiPandeo((x.luz * 100 / iy) / lambda1);
      /* σ = M/W + N/(χ·A), en MPa: M en kN·m con W en cm³ → ×1000; N en kN con A en cm² → ×10 */
      const sM = x.M * 1000 / v.Wy, sN = x.N * 10 / (chi * v.A);
      return { x, chi, sM, sN, s: sM + sN };
    });
    const p = porLado.reduce((a, b) => (b.s > a.s ? b : a));
    return { viga: v, sM: p.sM, sN: p.sN, s: p.s, chi: p.chi, sadm, cumple: p.s <= sadm * 1.001,
             aprov: p.s / sadm, peor: p.x };
  };

  let elegida = hayAnillo && viga ? comprueba(viga) : null;
  if (hayAnillo && !viga) {
    const aptas = VIGAS.map(comprueba).filter(x => x && x.cumple)
      .sort((a, b) => a.viga.kg - b.viga.kg);
    elegida = aptas[0] || null;
    if (!elegida && VIGAS.length) {
      avisos.push('Ninguna viga del catálogo aguanta el anillo con esta geometría: '
        + 'hay que arriostrar, reducir la luz o ir a una sección armada.');
      elegida = comprueba(VIGAS.slice().sort((a, b) => b.Wy - a.Wy)[0]);
    }
  }

  /* --- 6 · los codales, con sección propia ---
     Un codal de varios metros pandea por el eje débil y además flecta con su
     peso: no puede dimensionarse con la sección de la viga, que trabaja a
     flexión. Se le busca la suya. */
  const resistePandeo = (v, longitud) => pandeoBarra(v, longitud, sadm, fy);

  const codalPedido = F.perfilCodal ? vigaPorNombre(F.perfilCodal) : null;
  if (F.perfilCodal && !codalPedido) avisos.push(`El codal «${F.perfilCodal}» no figura en `
    + 'el catálogo; se ha elegido automáticamente.');

  codales.forEach(c => {
    if (codalPedido) {
      const p = resistePandeo(codalPedido, c.longitud);
      c.perfil = codalPedido;
      c.pandeo = p && { ...p, cumple: c.N <= p.NbRdEf * 1.001, aprov: c.N / Math.max(p.NbRdEf, 1e-9) };
      return;
    }
    const aptos = VIGAS.map(v => ({ v, p: resistePandeo(v, c.longitud) }))
      .filter(x => x.p && c.N <= x.p.NbRdEf * 1.001)
      .sort((a, b) => a.v.kg - b.v.kg);
    if (aptos.length) {
      c.perfil = aptos[0].v;
      c.pandeo = { ...aptos[0].p, cumple: true, aprov: c.N / aptos[0].p.NbRdEf };
    } else {
      const mejor = VIGAS.map(v => ({ v, p: resistePandeo(v, c.longitud) }))
        .filter(x => x.p).sort((a, b) => b.p.NbRdEf - a.p.NbRdEf)[0];
      c.perfil = mejor ? mejor.v : null;
      c.pandeo = mejor ? { ...mejor.p, cumple: false, aprov: c.N / Math.max(mejor.p.NbRdEf, 1e-9) } : null;
      avisos.push('Ningún perfil del catálogo resiste el codal de '
        + c.longitud.toFixed(2).replace('.', ',') + ' m a compresión: hay que acortarlo con '
        + 'un apoyo intermedio, usar tubo o ir a una celosía.');
    }
  });

  const perimetro = 2 * (B + L);
  return {
    ok: true, pared: R, modeloPared: mPared, q, B, L, perimetro,
    area: B * L, lados, codales, arriostramiento: arr,
    vigaElegida: elegida,
    acero: elegida ? elegida.viga.kg * perimetro / 1000 : null,   // t de viga
    aceroCodales: codales.reduce((t, c) =>
      t + (c.perfil ? c.perfil.kg * c.longitud * c.n / 1000 : 0), 0),
    avisos: [...avisos, ...(R.avisos || [])],
  };
}
