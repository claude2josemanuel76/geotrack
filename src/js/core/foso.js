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
import { calcular, dictamen } from './calculo.js';
import { vigaPorNombre, codalPorNombre, VIGAS, CELOSIAS } from './catalogos.js';
import { pandeoCelosia } from './celosia.js';

const E_ACERO = 210000;            // MPa

/** Valor de «Perfil del codal» que fuerza la celosía: la más ligera que cumple. */
export const CODAL_CELOSIA = '*celosia';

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
 * Los niveles de arriostramiento del foso, de arriba abajo: la viga de
 * coronación (si la hay) y los niveles inferiores de m.foso.niveles. Cada uno
 * es un anillo de viga de reparto contra la cara interior de la pared, con o
 * sin codales que cruzan el recinto.
 */
export function nivelesFoso(F) {
  const n = [];
  if (F.viga !== false) n.push({ z: Math.max(0, +F.zViga || 0), coronacion: true,
    arriostramiento: F.arriostramiento || 'ninguno', nB: F.nB, nL: F.nL,
    perfil: F.perfil || null, perfilCodal: F.perfilCodal || null });
  (Array.isArray(F.niveles) ? F.niveles : []).forEach(x => n.push({
    z: Math.max(0, +x.z || 0), coronacion: false,
    arriostramiento: x.arriostramiento || 'ninguno', nB: x.nB, nL: x.nL,
    perfil: x.perfil || null, perfilCodal: x.perfilCodal || null }));
  return n.sort((a, b) => a.z - b.z)
    .map((x, i, t) => ({ ...x, nombre: t.length === 1 && x.coronacion ? 'Viga de coronación'
      : 'Nivel ' + (i + 1) + (x.coronacion ? ' · coronación' : '') }));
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

  /* --- 1 · la pared, con cada nivel de arriostramiento como apoyo ---
     Cada anillo se toma como apoyo rígido: es lo habitual en un recinto
     arriostrado, y deja las vigas del lado seguro. El movimiento de cabeza
     que resulta es por tanto optimista y así se advierte. La pared se
     calcula en su estado final, con todos los niveles puestos. */
  const niveles = nivelesFoso(F);
  const mPared = {
    ...m,
    geom: { ...m.geom, Lm: Math.max(B, L),
            apoyos: niveles.map(x => ({ z: x.z, tipo: 'codal', k: 5e6, etiqueta: x.nombre })) },
  };
  const R = calcular(mPared, opciones);
  if (!R.gob) return { ok: false, pared: R, avisos: ['La pared del foso no encuentra equilibrio.'] };
  /* La viga de atado y los codales de la pantalla corrida no existen en el
     foso: su papel lo hacen los anillos y sus codales, que se calculan aquí.
     Se quitan, y con ellos sus comprobaciones, que saldrían con los datos de
     una pantalla corrida que el foso ni siquiera deja editar. */
  if (R.atado || R.codales) {
    R.atado = null; R.codales = null;
    R.dic = dictamen(R);
  }

  /* --- 2 · carga que la pared pasa a cada nivel --- */
  if (!niveles.length) avisos.push('Sin viga de coronación no hay anillo que calcular: '
    + 'la pared trabaja en ménsula y solo se comprueba ella.');
  const resueltos = niveles.map(x => {
    const ap = (R.apoyosProyecto || []).find(a => Math.abs(a.z - x.z) < 1e-6);
    const r = resolverNivel(m, B, L, ap ? ap.R : 0, x);
    if (niveles.length > 1) r.avisos = r.avisos.map(a => x.nombre + ': ' + a);
    return { ...x, ...r };
  });
  /* La coronación (o, sin ella, el nivel más alto) sigue dando los datos de
     siempre en el nivel superior del resultado: con un solo nivel el foso se
     lee igual que antes. */
  const N0 = resueltos[0] || resolverNivel(m, B, L, 0, { arriostramiento: 'ninguno' });
  const perimetro = 2 * (B + L);
  const sumar = k => resueltos.reduce((t, x) => t + (x[k] || 0), 0);
  return {
    ok: true, pared: R, modeloPared: mPared, q: N0.q, B, L, perimetro,
    area: B * L, lados: N0.lados, codales: N0.codales, arriostramiento: N0.arriostramiento,
    vigaElegida: N0.vigaElegida,
    acero: niveles.length ? sumar('acero') : null,          // t de vigas de todos los niveles
    aceroCodales: sumar('aceroCodales'),
    niveles: resueltos,
    avisos: [...avisos, ...resueltos.flatMap(x => x.avisos), ...(R.avisos || [])],
  };
}

/**
 * Un nivel de arriostramiento: el anillo de viga cargado con la reacción q
 * de la pared y, si los lleva, sus codales.
 */
function resolverNivel(m, B, L, q, cfg) {
  const F = m.foso || {};
  const avisos = [];
  const hayAnillo = q > 0 || cfg.z !== undefined;

  /* --- 3 · el anillo --- */
  const arr = cfg.arriostramiento || 'ninguno';
  const nB = Math.max(0, Math.round(+cfg.nB || 0));   // codales que cruzan la luz B
  const nL = Math.max(0, Math.round(+cfg.nL || 0));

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
  const viga = cfg.perfil ? vigaPorNombre(cfg.perfil) : null;
  if (cfg.perfil && !viga) avisos.push(`La viga «${cfg.perfil}» no figura en el catálogo; `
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
     flexión. Se le busca la suya: primero un perfil laminado; si ninguno
     resiste el pandeo, una celosía plana (celosia.js), y solo si tampoco
     ninguna plana cumple, una cuadrada, que es el último recurso. Si el
     proyecto fuerza la celosía, se salta el laminado. */
  const resiste = (v, c) => (v.familia === 'celosia'
    ? pandeoCelosia(v, c.longitud, sadm, fy, c.N)
    : pandeoBarra(v, c.longitud, sadm, fy));
  const conVeredicto = (c, p) => p && { ...p, cumple: c.N <= p.NbRdEf * 1.001,
    aprov: c.N / Math.max(p.NbRdEf, 1e-9) };
  const largo = c => c.longitud.toFixed(2).replace('.', ',') + ' m';

  const forzada = cfg.perfilCodal === CODAL_CELOSIA;
  const codalPedido = cfg.perfilCodal && !forzada ? codalPorNombre(cfg.perfilCodal) : null;
  if (cfg.perfilCodal && !forzada && !codalPedido) avisos.push(`El codal «${cfg.perfilCodal}» no figura en `
    + 'el catálogo; se ha elegido automáticamente.');
  if (forzada && !CELOSIAS.length) avisos.push('Se ha pedido codal de celosía pero no hay celosías '
    + 'en el catálogo: se ha elegido un perfil laminado.');

  codales.forEach(c => {
    if (codalPedido) {
      c.perfil = codalPedido;
      c.pandeo = conVeredicto(c, resiste(codalPedido, c));
      if (c.pandeo && c.pandeo.celosia && !c.pandeo.aplicable)
        avisos.push(`El codal de ${largo(c)} en «${codalPedido.nom}» tiene menos de tres recuadros `
          + `(${c.pandeo.recuadros.toFixed(1).replace('.', ',')}): el método de EN 1993-1-1, 6.4, `
          + 'no es aplicable y conviene un perfil laminado.');
      return;
    }
    /* las celosías a las que les vale el método: tres recuadros o más */
    const celosias = CELOSIAS.map(v => ({ v, p: resiste(v, c) }))
      .filter(x => x.p && x.p.aplicable);
    const conCelosia = forzada && celosias.length > 0;
    if (forzada && CELOSIAS.length && !celosias.length)
      avisos.push(`El codal de ${largo(c)} es demasiado corto para las celosías del catálogo `
        + '(menos de tres recuadros): va en perfil laminado.');
    const aptos = conCelosia ? [] : VIGAS.map(v => ({ v, p: resiste(v, c) }))
      .filter(x => x.p && c.N <= x.p.NbRdEf * 1.001)
      .sort((a, b) => a.v.kg - b.v.kg);
    if (aptos.length) {
      c.perfil = aptos[0].v;
      c.pandeo = conVeredicto(c, aptos[0].p);
      return;
    }
    /* Ningún laminado lo resiste, o se fuerza: es el caso de la celosía.
       Primero la plana más ligera que cumple; la cuadrada, solo si no hay. */
    const ligera = forma => celosias
      .filter(x => (x.v.forma === 'cuadrada') === (forma === 'cuadrada') && c.N <= x.p.NbRdEf * 1.001)
      .sort((a, b) => a.v.kg - b.v.kg)[0];
    const plana = ligera('plana');
    const celosia = plana || ligera('cuadrada');
    if (celosia) {
      c.perfil = celosia.v;
      c.pandeo = conVeredicto(c, celosia.p);
      if (plana) {
        if (!conCelosia) avisos.push(`Ningún perfil laminado del catálogo resiste a pandeo el codal de ${largo(c)}: `
          + `se ha ido a la celosía plana más ligera que cumple, «${celosia.v.nom}».`);
      } else {
        /* que ninguna plana valga puede ser por débil o por corta (menos de
           tres recuadros): el aviso dice cuál */
        const planasCortas = !celosias.some(x => x.v.forma !== 'cuadrada');
        const motivo = planasCortas
          ? (conCelosia ? `El codal de ${largo(c)} es demasiado corto para las celosías planas del catálogo`
                        : `Ningún perfil laminado del catálogo resiste a pandeo el codal de ${largo(c)}, que es `
                          + 'demasiado corto para las celosías planas')
            + ' (menos de tres recuadros)'
          : (conCelosia ? 'Ninguna celosía plana del catálogo resiste'
                        : 'Ni los perfiles laminados ni las celosías planas del catálogo resisten')
            + ` a pandeo el codal de ${largo(c)}`;
        avisos.push(`${motivo}: como último recurso se ha ido a la celosía cuadrada más ligera que cumple, `
          + `«${celosia.v.nom}».`);
      }
      return;
    }
    const mejor = [...(conCelosia ? [] : VIGAS.map(v => ({ v, p: resiste(v, c) }))), ...celosias]
      .filter(x => x.p).sort((a, b) => b.p.NbRdEf - a.p.NbRdEf)[0];
    c.perfil = mejor ? mejor.v : null;
    c.pandeo = mejor ? conVeredicto(c, mejor.p) : null;
    avisos.push(conCelosia
      ? `Ninguna celosía del catálogo resiste el codal de ${largo(c)} a compresión: hay que `
        + 'acortarlo con un apoyo intermedio, arriostrarlo en horizontal o ir a una celosía mayor.'
      : `Ningún perfil del catálogo resiste el codal de ${largo(c)} a compresión, `
        + (CELOSIAS.length ? 'ni siquiera en celosía' : 'y no hay celosías en el catálogo')
        + ': hay que acortarlo con un apoyo intermedio o ir a una celosía mayor.');
  });

  const perimetro = 2 * (B + L);
  return {
    q, lados, codales, arriostramiento: arr,
    vigaElegida: elegida,
    acero: elegida ? elegida.viga.kg * perimetro / 1000 : null,   // t de viga
    aceroCodales: codales.reduce((t, c) =>
      t + (c.perfil ? c.perfil.kg * c.longitud * c.n / 1000 : 0), 0),
    avisos,
  };
}
