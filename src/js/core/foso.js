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
import { resolverAnillo } from './anillo.js';
import { comprobarViga } from './cortante.js';
import { opciones } from './variante.js';
import { medicion } from './medicion.js';
import { TOL } from './tolerancia.js';                 // V13: solo el error numérico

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
/**
 * GT2-21 · Una barra comprimida cumple si N ≤ Nb,Rd·(1 − Mpp/MRd) Y su peso propio no agota
 * ya la flexión (Mpp/MRd < 1). Antes NbRdEf se acotaba en 0 y con N = 0 salía «cumple»
 * aunque la barra no aguantara ni su peso.
 * GT2-20 · Una celosía con menos de tres recuadros queda fuera del método de EN 1993-1-1, 6.4:
 * no se afirma que cumpla (antes, impuesta, podía salir «cumple» con un aviso al lado).
 */
/* GT4-05 (Auditoría VI): una pieza que no resiste ni su propio peso (axil útil nulo: la celosía
   agotada con N = 0) no cumple aunque el axil sea cero; antes 0 ≤ 0 la daba por buena */
export const cumplePandeo = (N, p) => !!p && p.aplicable !== false && !(p.usoM >= 1) && p.NbRdEf > 0 && N <= p.NbRdEf * TOL;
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
    perfil: F.perfil || null, perfilCodal: F.perfilCodal || null, posCelosia: F.posCelosia || '',
    escuadra: +F.escuadra || 0, perfilEscuadra: F.perfilEscuadra || null });
  (Array.isArray(F.niveles) ? F.niveles : []).forEach(x => n.push({
    z: Math.max(0, +x.z || 0), coronacion: false,
    arriostramiento: x.arriostramiento || 'ninguno', nB: x.nB, nL: x.nL,
    perfil: x.perfil || null, perfilCodal: x.perfilCodal || null, posCelosia: x.posCelosia || '',
    escuadra: +x.escuadra || 0, perfilEscuadra: x.perfilEscuadra || null }));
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
    /* el perímetro: los carriles se eligen por su peso en todo el recinto */
    geom: { ...m.geom, Lm: 2 * (B + L),
            apoyos: niveles.map(x => ({ z: x.z, tipo: 'codal', k: 5e6, etiqueta: x.nombre })) },
  };
  const R = calcular(mPared, { ...opciones, rotulaFondo: true });
  if (!R.gob) return { ok: false, pared: R, avisos: ['La pared del foso no encuentra equilibrio.'] };
  /* piezas y acero del recinto cerrado: lado a lado, con las cuatro esquinas */
  R.medicion = medicion(R, { cerrado: true, B, L });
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
    /* las dos cargas, y cuál manda: la interacción suelo-pared o el reparto
       tributario (con la rótula en el fondo para el último nivel) */
    const carga = ap ? { Rw: ap.Rw, Rt: ap.Rt, manda: ap.Rw >= ap.Rt ? 'interaccion' : 'tributario',
                         rotula: !!(R.tributario || []).find(t => Math.abs(t.z - x.z) < 1e-6 && t.rotula) } : null;
    return { ...x, ...r, carga };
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
    carga: N0.carga || null,
    escuadras: N0.escuadras || [], escuadra: N0.escuadra || 0, anillo: N0.anillo || null,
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

  /* --- 3 · el anillo, como pórtico cerrado ---
     Codales y escuadras son bielas del marco (anillo.js): cada lado ve sus
     apoyos reales y la continuidad con los lados perpendiculares, con sus
     propios codales. El axil de cada lado es el que le llega de verdad. */
  const arr = cfg.arriostramiento || 'ninguno';
  const nB = arr === 'codales' ? Math.max(0, Math.round(+cfg.nB || 0)) : 0;   // codales que cruzan la luz B
  const nL = arr === 'codales' ? Math.max(0, Math.round(+cfg.nL || 0)) : 0;
  const fmt = x => x.toFixed(2).replace('.', ',');
  let esc = hayAnillo ? Math.max(0, +cfg.escuadra || 0) : 0;
  const escMax = 0.45 * Math.min(B, L);
  if (esc > escMax) {
    avisos.push(`Las escuadras a ${fmt(esc)} m de la esquina no caben en un lado de ${fmt(Math.min(B, L))} m: `
      + `se toman a ${fmt(escMax)} m.`);
    esc = escMax;
  }
  /* Con escuadras, los codales se reparten en vanos iguales entre ellas (anillo.js):
     nunca se cruzan, pero con muchos codales pueden quedar demasiado juntos. */
  if (esc > 0) {
    const pasos = [...(nB ? [(L - 2 * esc) / (nB + 1)] : []), ...(nL ? [(B - 2 * esc) / (nL + 1)] : [])];
    if (pasos.some(x => x < 1)) avisos.push(`Entre las escuadras los codales quedan a ${fmt(Math.min(...pasos))} m `
      + 'unos de otros: demasiado juntos para montarlos. Conviene quitar codales o acercar las escuadras a la esquina.');
  }
  const anillo = hayAnillo ? resolverAnillo({ B, L, q, nB, nL, esc }) : null;
  if (anillo && anillo.singular) avisos.push('El anillo no se ha podido resolver: su sistema es singular o está mal '
    + 'condicionado (codales o escuadras casi en el mismo punto). Mueve un poco los codales o las escuadras; '
    + 'mientras tanto la viga no se da por buena.');
  const nudos = anillo ? anillo.nudos : [];
  const mx = (t, k) => t.reduce((a, x) => Math.max(a, x[k] || 0), 0);
  /* Lados: los dos de longitud L (1 y 3) reciben los codales que cruzan B, y al revés. */
  const lados = [
    { ids: [1, 3], largo: L, n: nB, perp: B },
    { ids: [0, 2], largo: B, n: nL, perp: L },
  ].map(x => {
    const ns = nudos.filter(p => x.ids.includes(p.lado));
    /* en los apoyos el momento tracciona una cara; en los vanos, la contraria */
    const apo = ns.filter(p => p.apoyo);
    const signo = Math.sign(apo.reduce((a, p) => (p.M > a.M ? p : a), { M: -1, Mf: 1 }).Mf) || 1;
    const van = ns.filter(p => Math.sign(p.Mf) === -signo);
    return { nombre: 'Lados de ' + fmt(x.largo) + ' m', largo: x.largo, n: x.n, perp: x.perp, ids: x.ids,
             conCodales: x.n > 0, conEscuadras: esc > 0,
             luz: mx(ns, 'tramo'),                         // el tramo más largo entre apoyos
             Mesq: mx(ns.filter(p => p.esquina), 'M'),     // en la esquina
             Mapoyo: mx(apo, 'M'),                         // en esquinas, codales y escuadras
             Mvano: mx(van, 'M'),
             M: mx(ns, 'M'), N: mx(ns, 'N'), V: Math.max(mx(ns, 'V'), mx(ns, 'Vfin')) };
  });

  /* --- 4 · codales interiores y escuadras, con el axil que les da el marco --- */
  const bielas = anillo ? anillo.bielas : [];
  const codales = [];
  if (hayAnillo && arr === 'codales') {
    const axil = dir => bielas.filter(b => b.tipo === 'codal' && b.direccion === dir).map(b => b.N);
    /* pos: dónde va cada codal a lo largo del lado que cruza, para los dibujos */
    const pos = dir => bielas.filter(b => b.tipo === 'codal' && b.direccion === dir).map(b => b.pos);
    if (nB > 0) codales.push({ pieza: 'codal', direccion: 'B', longitud: B, n: nB, trib: (L - 2 * esc) / (nB + 1),
                               pos: pos('B'), Ns: axil('B'), N: Math.max(0, ...axil('B')) });
    if (nL > 0) codales.push({ pieza: 'codal', direccion: 'L', longitud: L, n: nL, trib: (B - 2 * esc) / (nL + 1),
                               pos: pos('L'), Ns: axil('L'), N: Math.max(0, ...axil('L')) });
    if (!nB && !nL) avisos.push('Se ha elegido arriostramiento con codales pero no se ha '
      + 'puesto ninguno: el anillo se resuelve sin ellos.');
  }
  const escuadras = [];
  if (hayAnillo && esc > 0) {
    const Ne = bielas.filter(b => b.tipo === 'escuadra').map(b => b.N);
    escuadras.push({ pieza: 'escuadra', direccion: 'esquina', d: esc, longitud: esc * Math.SQRT2, n: 4,
                     Ns: Ne, N: Math.max(0, ...Ne) });
  }

  /* --- 5 · comprobación de la viga, punto a punto del perímetro --- */
  const fy = +F.fy || 275, gM = +m.acero.gM || 1.05;
  const sadm = fy / gM;                              // MPa = N/mm²
  const viga = cfg.perfil ? vigaPorNombre(cfg.perfil) : null;
  if (cfg.perfil && !viga) avisos.push(`La viga «${cfg.perfil}» no figura en el catálogo; `
    + 'se ha elegido automáticamente.');

  /* En cada punto, flexión y compresión. El axil lleva su pandeo en el plano
     del anillo —el eje fuerte, el mismo de la flexión— con la luz del tramo
     entre apoyos que contiene el punto; fuera del plano lo sujetan las
     tablestacas. El punto pésimo es el de mayor tensión. */
  const lambda1 = Math.PI * Math.sqrt(E_ACERO / fy);
  const comprueba = v => {
    if (!v || !(v.A > 0) || !(v.Wy > 0) || !nudos.length) return null;
    const iy = Math.sqrt((v.Iy || v.Wy * v.h / 20) / v.A);   // cm
    let p = null;
    nudos.forEach(x => {
      const chi = x.N > 0 ? chiPandeo((x.tramo * 100 / iy) / lambda1) : 1;
      /* σ = M/W + N/(χ·A), en MPa: M en kN·m con W en cm³ → ×1000; N en kN con A en cm² → ×10 */
      const sM = x.M * 1000 / v.Wy, sN = Math.abs(x.N) * 10 / (chi * v.A);
      if (!p || sM + sN > p.s + 1e-9) p = { x, chi, sM, sN, s: sM + sN };
    });
    const lado = lados.find(l => l.ids.includes(p.x.lado));
    const largoLado = p.x.lado % 2 ? L : B;
    const punto = { ...p.x, nombre: lado.nombre, aEsquina: Math.min(p.x.s, largoLado - p.x.s), largoLado };
    /* 3.13.7: cortante del pórtico (el mayor del anillo) frente a Vb,Rd de la viga, con la
       reducción del momento resistente si pasa de 0,5·Vb,Rd (cortante.js) */
    /* 3.13.10: solo en la variante de pruebas (variante.js); en producción, la viga se
       comprueba a flexión y axil como hasta la 3.13.6 */
    const cortante = opciones.cortanteVigas
      ? comprobarViga(v, nudos.map(x => {
          const chi = x.N > 0 ? chiPandeo((x.tramo * 100 / iy) / lambda1) : 1;
          return { V: Math.max(Math.abs(x.V), x.Vfin == null ? 0 : Math.abs(x.Vfin)), sM:   // GT3-02: NaN no es cero
                    x.M * 1000 / v.Wy, sN: Math.abs(x.N) * 10 / (chi * v.A) };
        }), fy, sadm) : null;
    return { viga: v, sM: p.sM, sN: p.sN, s: p.s, chi: p.chi, sadm, singular: !!(anillo && anillo.singular),
             /* GT2-19: con el anillo singular no hay esfuerzos de los que fiarse */
             cumple: !(anillo && anillo.singular) && p.s <= sadm * TOL && (!cortante || cortante.cumple),
             aprov: cortante ? Math.max(p.s / sadm, cortante.usoV, cortante.usoMV) : p.s / sadm, cortante,
             peor: { ...lado, M: p.x.M, N: p.x.N, luz: p.x.tramo }, punto };
  };

  let elegida = hayAnillo && viga ? comprueba(viga) : null;
  if (hayAnillo && !viga) {
    const aptas = VIGAS.map(comprueba).filter(x => x && x.cumple)
      .sort((a, b) => a.viga.kg - b.viga.kg);
    elegida = aptas[0] || null;
    if (!elegida && VIGAS.length) {
      avisos.push('Ninguna viga del catálogo aguanta el anillo con esta geometría: '
        + 'hay que arriostrar (más codales o escuadras en las esquinas), reducir la luz o ir a una sección armada.');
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
    ? pandeoCelosia(v, c.longitud, sadm, fy, c.N, cfg.posCelosia === 'pie')
    : pandeoBarra(v, c.longitud, sadm, fy));
  const conVeredicto = (c, p) => p && { ...p, cumple: cumplePandeo(c.N, p),
    aprov: c.N / Math.max(p.NbRdEf, 1e-9) };
  const largo = c => c.longitud.toFixed(2).replace('.', ',') + ' m';

  const elDe = c => (c.pieza === 'escuadra' ? 'la escuadra de ' : 'el codal de ') + largo(c);
  const ElDe = c => (c.pieza === 'escuadra' ? 'La escuadra de ' : 'El codal de ') + largo(c);
  const dimensionar = (piezas, pedido, nombre) => {
  const forzada = pedido === CODAL_CELOSIA;
  const codalPedido = pedido && !forzada ? codalPorNombre(pedido) : null;
  if (pedido && !forzada && !codalPedido) avisos.push(`${nombre} «${pedido}» no figura en `
    + 'el catálogo; se ha elegido automáticamente.');
  if (forzada && !CELOSIAS.length && piezas.length) avisos.push(`Se ha pedido ${nombre.toLowerCase()} de celosía pero no hay celosías `
    + 'en el catálogo: se ha elegido un perfil laminado.');

  piezas.forEach(c => {
    if (codalPedido) {
      c.perfil = codalPedido;
      c.pandeo = conVeredicto(c, resiste(codalPedido, c));
      if (c.pandeo && c.pandeo.celosia && !c.pandeo.aplicable)
        avisos.push(`${ElDe(c)} en «${codalPedido.nom}» tiene menos de tres recuadros `
          + `(${c.pandeo.recuadros.toFixed(1).replace('.', ',')}): el método de EN 1993-1-1, 6.4, `
          + 'no es aplicable y conviene un perfil laminado.');
      return;
    }
    /* las celosías a las que les vale el método: tres recuadros o más */
    const celosias = CELOSIAS.map(v => ({ v, p: resiste(v, c) }))
      .filter(x => x.p && x.p.aplicable);
    const conCelosia = forzada && celosias.length > 0;
    if (forzada && CELOSIAS.length && !celosias.length)
      avisos.push(`${ElDe(c)} es demasiado corto para las celosías del catálogo `
        + '(menos de tres recuadros): va en perfil laminado.');
    const aptos = conCelosia ? [] : VIGAS.map(v => ({ v, p: resiste(v, c) }))
      .filter(x => x.p && cumplePandeo(c.N, x.p))
      .sort((a, b) => a.v.kg - b.v.kg);
    if (aptos.length) {
      c.perfil = aptos[0].v;
      c.pandeo = conVeredicto(c, aptos[0].p);
      return;
    }
    /* Ningún laminado lo resiste, o se fuerza: es el caso de la celosía.
       Primero la plana más ligera que cumple; la cuadrada, solo si no hay. */
    const ligera = forma => celosias
      .filter(x => (x.v.forma === 'cuadrada') === (forma === 'cuadrada') && cumplePandeo(c.N, x.p))
      .sort((a, b) => a.v.kg - b.v.kg)[0];
    const plana = ligera('plana');
    const celosia = plana || ligera('cuadrada');
    if (celosia) {
      c.perfil = celosia.v;
      c.pandeo = conVeredicto(c, celosia.p);
      if (plana) {
        if (!conCelosia) avisos.push(`Ningún perfil laminado del catálogo resiste a pandeo ${elDe(c)}: `
          + `se ha ido a la celosía plana más ligera que cumple, «${celosia.v.nom}».`);
      } else {
        /* que ninguna plana valga puede ser por débil o por corta (menos de
           tres recuadros): el aviso dice cuál */
        const planasCortas = !celosias.some(x => x.v.forma !== 'cuadrada');
        const motivo = planasCortas
          ? (conCelosia ? `${ElDe(c)} es demasiado corto para las celosías planas del catálogo`
                        : `Ningún perfil laminado del catálogo resiste a pandeo ${elDe(c)}, que es `
                          + 'demasiado corto para las celosías planas')
            + ' (menos de tres recuadros)'
          : (conCelosia ? 'Ninguna celosía plana del catálogo resiste'
                        : 'Ni los perfiles laminados ni las celosías planas del catálogo resisten')
            + ` a pandeo ${elDe(c)}`;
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
      ? `Ninguna celosía del catálogo resiste ${elDe(c)} a compresión: hay que `
        + 'acortarlo con un apoyo intermedio, arriostrarlo en horizontal o ir a una celosía mayor.'
      : `Ningún perfil del catálogo resiste ${elDe(c)} a compresión, `
        + (CELOSIAS.length ? 'ni siquiera en celosía' : 'y no hay celosías en el catálogo')
        + ': hay que acortarlo con un apoyo intermedio o ir a una celosía mayor.');
  });
  };
  dimensionar(codales, cfg.perfilCodal, 'El codal');
  dimensionar(escuadras, cfg.perfilEscuadra, 'La escuadra');

  const perimetro = 2 * (B + L);
  return {
    q, lados, codales, escuadras, escuadra: esc, arriostramiento: arr,
    anillo: anillo ? { nudos: anillo.nudos, bielas: anillo.bielas } : null,
    vigaElegida: elegida,
    acero: elegida ? elegida.viga.kg * perimetro / 1000 : null,   // t de viga
    aceroCodales: [...codales, ...escuadras].reduce((t, c) =>
      t + (c.perfil ? c.perfil.kg * c.longitud * c.n / 1000 : 0), 0),
    avisos,
  };
}

/** Dónde está un punto del anillo, dicho como en obra: lado y distancia a la esquina. */
export function describirPunto(p, escuadra = 0) {
  if (!p) return '';
  const f = x => x.toFixed(2).replace('.', ',');
  const que = p.esquina ? 'en la esquina'
    : 'a ' + f(p.aEsquina) + ' m de la esquina'
      + (p.apoyo ? (escuadra > 0 && Math.abs(p.aEsquina - escuadra) < 1e-6 ? ', en la escuadra' : ', en un codal') : '');
  return p.nombre.replace(/^Lados/, 'Lado') + ', ' + que;
}
