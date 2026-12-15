/* ============================================================
   HINCA Suite · Tirantes anclados al terreno
   ------------------------------------------------------------
   El cálculo de la pantalla da la reacción del apoyo, en kN por
   metro de muro. Un tirante no se queda ahí: hay que decir con
   qué inclinación sale, hasta dónde llega la longitud libre y
   cuánto bulbo hace falta para que el terreno lo sujete.

   Tres cosas gobiernan la geometría:

   1 · La CUÑA ACTIVA. El bulbo tiene que empezar por detrás del
       plano de rotura que arranca en la punta de la pantalla y
       sube hacia el trasdós con 45° + φ′/2. Si se queda dentro,
       el tirante se ancla en el propio terreno que empuja y no
       sujeta nada.
   2 · La LONGITUD LIBRE MÍNIMA. EN 1537 pide 5 m en tirantes de
       cordones y 3 m en los de barra, para que la deformación
       elástica del tendón no se coma el pretensado.
   3 · El ROZAMIENTO DEL BULBO. De él sale la longitud de bulbo,
       que EN 1537 mantiene entre 3 y 10 m: más corto no es
       fiable y más largo deja de movilizarse entero.

   El rozamiento unitario que se usa aquí es PRESUNTIVO, deducido
   del N SPT o de la cu del estrato. Sirve para dimensionar y para
   medir, pero la longitud de bulbo se confirma con los ensayos de
   idoneidad y aceptación de EN 1537: ningún tirante se da por
   bueno sin tirar de él.
   ============================================================ */
import { TOL } from './tolerancia.js';                 // V13: solo el error numérico
import { factorApoyo } from './vigacontinua.js';
/* Se repite aquí en vez de importarla del motor: el motor va a importar
   este módulo, y una dependencia cruzada por una función de tres líneas no
   compensa. */
function estratoEn(estratos, z) {
  let a = 0;
  for (const s of estratos) { if (z < a + s.e) return s; a += s.e; }
  return estratos[estratos.length - 1];
}

/* Cordón de 0,6" Y1860S7, que es lo corriente. */
export const CORDON = { nom: '0,6" Y1860S7', A: 140, fpk: 1860, fp01k: 1670, phi: 15.2 };

/* GT-09 · Coeficientes de los anclajes (CTE DB SE-C, anclajes al terreno, y Guía para el
   diseño y la ejecución de anclajes al terreno en obras de carretera, Ministerio de Fomento):
   la carga nominal P_N se mayora una sola vez, P_d = F·P_N, con F = 1,20 en provisionales y
   1,50 en permanentes; el arrancamiento del bulbo se minora con F_R = 1,45 / 1,65; el tendón,
   con f_pk/1,30 y f_p0,1k/1,15. La adherencia del tendón con la lechada, con f_bpd de
   UNE-EN 1992-1-1 8.10.2.3 (cordón de 7 alambres, η_p2 = 1,2) y lechada de 25 MPa. */
export const SITUACION_ANCLAJE = {
  provisional: { nom: 'provisional', F: 1.20, FR: 1.45, kranz: 1.3 },
  permanente:  { nom: 'permanente',  F: 1.50, FR: 1.65, kranz: 1.5 },
};
export const fdTendon = () => Math.min(CORDON.fpk / 1.30, CORDON.fp01k / 1.15);     // MPa
export const fbpdLechada = (fck = 25) => 1.2 * 1.0 * 0.7 * 0.30 * Math.pow(fck, 2 / 3) / 1.5;  // MPa
const E_ACERO = 195000;        // MPa, módulo del cordón de pretensado

/**
 * Rozamiento unitario límite del bulbo, en kPa.
 * Valores presuntivos de inyección repetitiva corriente (IGU), del lado
 * prudente; en cohesivos con la mitad de la resistencia sin drenaje y en
 * granulares a partir del golpeo.
 */
/** Lo que define un estrato a efectos del bulbo (enlace con GeoTrack Bulbo): si cambia, la adherencia traída ya no vale. */
export function huellaEstrato(L) {
  if (!L) return '';
  return [L.n, L.dr, L.e, L.phi, L.c, L.cu, L.N, L.g, L.gs].map(v => (v === undefined || v === null ? '' : String(v))).join('|').slice(0, 200);
}
/** El estrato tiene la adherencia de GeoTrack Bulbo y sigue siendo el mismo que cuando se trajo. */
export const conBulbo = L => !!L && +L.tauBulbo > 0 && L.tauBulboHuella === huellaEstrato(L);

export function tauLimite(L) {
  if (!L) return 60;
  /* Enlace con GeoTrack Bulbo: el rozamiento límite equivalente de la Guía de anclajes de la DGC
     (τ = a_adm·F3), traído del archivo .bulbo; manda sobre el presuntivo mientras el estrato no cambie */
  if (conBulbo(L)) return +L.tauBulbo;
  if (L.dr === 'coh') {
    const cu = +L.cu || 0;
    return Math.max(25, Math.min(120, 0.5 * cu));
  }
  const N = +L.N || 0;
  return Math.max(40, Math.min(200, 8 * N));
}

/** Un estrato vale para bulbo si no es ni una arcilla blanda ni una arena floja. */
export function aptoParaBulbo(L) {
  if (!L) return false;
  return L.dr === 'coh' ? (+L.cu || 0) >= 50 : (+L.N || 0) >= 10;
}

/**
 * Plano de rotura de la cuña activa: arranca en la punta de la pantalla y
 * sube hacia el trasdós con 45° + φ′/2, con el φ′ medio pesado por espesores
 * hasta esa profundidad.
 * @returns {{theta: number, phi: number}} ángulo con la horizontal, en grados
 */
export function planoRotura(estratos, zPie) {
  let suma = 0, z = 0;
  const lim = Math.max(zPie, 0.1);
  (estratos || []).forEach(L => {
    const e = Math.max(+L.e || 0, 0);
    const tramo = Math.max(0, Math.min(z + e, lim) - z);
    suma += tramo * (+L.phi || 0);
    z += e;
  });
  if (z < lim && estratos && estratos.length) {
    suma += (lim - z) * (+estratos[estratos.length - 1].phi || 0);
  }
  const phi = suma / lim;
  return { theta: 45 + phi / 2, phi };
}

/* GT2-26: los tramos de cada estrato entre dos profundidades, por intersección exacta (antes,
   12 muestras: una capa más fina que el paso no se veía). El último estrato sigue hacia abajo. */
export function tramosEntre(estratos, z1, z2) {
  const out = [];
  if (!estratos || !estratos.length) return out;
  let a = 0;
  estratos.forEach((L, i) => {
    const b = i === estratos.length - 1 ? Infinity : a + (+L.e || 0);
    const lo = Math.max(a, z1), hi = Math.min(b, z2);
    if (hi > lo + 1e-9) out.push({ L, l: hi - lo, i, z1: lo, z2: hi });
    a = b;
  });
  return out;
}

/** Estratos que atraviesa el bulbo, con su rozamiento. */
function estratosDelBulbo(estratos, z1, z2) {
  const vistos = new Map();
  const t = z2 - z1 > 0 ? tramosEntre(estratos, z1, z2) : [{ L: estratoEn(estratos, z1) }];
  for (const { L } of t) if (L && !vistos.has(L)) vistos.set(L, L);
  return [...vistos.values()];
}

/**
 * Geometría y comprobación de un tirante.
 *
 * @param {object} o
 *   z       cota del tirante en la pantalla, m
 *   Rh      reacción horizontal del apoyo, kN por metro de muro
 *   zPie    profundidad de la punta de la pantalla, m
 *   H       altura libre de excavación, m
 *   beta    inclinación sobre la horizontal, grados
 *   sh      separación horizontal entre tirantes, m
 *   dp      diámetro de perforación, mm
 *   tau     rozamiento unitario impuesto, kPa; null para deducirlo
 *   gA      coeficiente de seguridad al arrancamiento
 *   libreMin longitud libre mínima, m
 *   estratos
 */
export function calcularTirante(o) {
  const avisos = [];
  const beta = Math.min(Math.max(+o.beta || 0, 0), 60);
  const sh = Math.max(+o.sh || 1, 0.5);
  const dp = Math.max(+o.dp || 150, 60) / 1000;        // m
  /* GT-09: situación del anclaje y coeficientes; gF es el factor que ya lleva Rh (el de las
     acciones del marco elegido): se quita para volver a la carga nominal */
  const SIT = SITUACION_ANCLAJE[o.situacion] || SITUACION_ANCLAJE.provisional;
  const gF = Math.max(+o.gF || 1, 1);
  const gA = SIT.FR;
  const libreMin = Math.max(+o.libreMin || 0, 0);
  const rb = beta * Math.PI / 180;
  const cosB = Math.cos(rb), sinB = Math.sin(rb);

  /* --- esfuerzo en el tirante --- */
  /* IX-01 (Auditoría IX): el tirante recibe la reacción de su apoyo en la viga de atado continua,
     que en el más cargado pasa de q·sh (con tres apoyos, el central hasta un 22 % más). La pieza
     se dimensiona con esa; el equilibrio de la pantalla y el bloque de Kranz siguen con la
     resultante repartida (Nmed), sin multiplicar el máximo por el número de tirantes. */
  const rep = factorApoyo(sh, +o.Lm || 0);
  const Nmed = Math.max(+o.Rh || 0, 0) * sh / Math.max(cosB, 0.05); // kN por tirante, repartido
  const N = rep.f * Nmed;                                          // kN en el tirante más cargado
  const Nv = Nmed * sinB / sh;                                     // kN/m de muro, hacia abajo
  const PN = N / gF;                                               // carga nominal del tirante
  const PNmed = Nmed / gF;
  const Pd = SIT.F * PN;                                           // GT-09: mayorada una sola vez

  /* --- longitud libre: más allá de la cuña activa --- */
  const { theta, phi } = planoRotura(o.estratos, o.zPie);
  const tTheta = Math.tan(theta * Math.PI / 180);
  const dz = Math.max(o.zPie - o.z, 0);
  /* el tirante corta el plano de rotura a esta distancia de la cabeza */
  const aPlano = dz / Math.max(sinB + cosB * tTheta, 1e-6);
  /* resguardo tras el plano: lo mayor entre 1,5 m y H/5 */
  const resguardo = Math.max(1.5, 0.2 * (+o.H || 0));
  const Lw = Math.max(aPlano + resguardo, libreMin);
  if (Lw > aPlano + resguardo + 0.01) {
    avisos.push('La longitud libre la fija el mínimo de ' + libreMin.toFixed(1).replace('.', ',')
      + ' m, no la cuña activa.');
  }

  /* --- longitud de bulbo: del rozamiento del terreno que atraviesa ---
     GT3-08 · GT4-06 (Auditoría VI): el rozamiento se integra por estratos a lo largo de la
     trayectoria real del bulbo y sobre la longitud que se adopta al final (antes se tomaba la
     media de un tramo anterior y, al alargar por la adherencia o el mínimo de 3 m, la resistencia
     no se volvía a integrar; casi horizontal, un mínimo ficticio de 5 cm alcanzaba otra capa). */
  const z1 = o.z + Lw * sinB;
  const rozamiento = L => {                            // ∫ τ dl sobre el bulbo de longitud L, kN/m
    if (+o.tau > 0) return +o.tau * L;
    if (!(sinB > 1e-9)) return tauLimite(estratoEn(o.estratos, z1)) * L;
    return tramosEntre(o.estratos, z1, z1 + L * sinB).reduce((t, x) => t + tauLimite(x.L) * x.l / sinB, 0);
  };
  const RdDe = L => Math.PI * dp * rozamiento(L) / gA;
  /* la menor longitud con RdDe(L) ≥ Pd desde «desde» (RdDe crece con L) */
  const longitudPara = desde => {
    if (RdDe(desde) >= Pd) return desde;
    let lo = desde, hi = Math.max(desde, 1) * 2;
    while (RdDe(hi) < Pd && hi < 200) { lo = hi; hi *= 2; }
    if (RdDe(hi) < Pd) return Infinity;
    for (let k = 0; k < 80 && hi - lo > 1e-9; k++) { const mid = (lo + hi) / 2; if (RdDe(mid) >= Pd) hi = mid; else lo = mid; }
    return hi;
  };
  const LbArr = longitudPara(0);
  /* --- tendón: P_d ≤ A_p·f_d --- */
  const fd = fdTendon();
  const Ap = Pd * 1000 / fd;                           // mm²
  const nCord = Math.max(1, Math.ceil(Ap / CORDON.A));
  const RdTendon = nCord * CORDON.A * fd / 1000;       // kN
  /* --- adherencia del tendón con la lechada a lo largo del bulbo --- */
  const fbpd = fbpdLechada();
  const LbAdh = Pd / Math.max(nCord * Math.PI * CORDON.phi / 1000 * fbpd * 1000, 1e-6);
  let Lb = longitudPara(Math.max(3, LbAdh));
  if (!Number.isFinite(Lb)) Lb = Math.max(3, LbAdh, 200);     // ni con 200 m: no cumple y lo dice
  const RdAdh = nCord * Math.PI * CORDON.phi / 1000 * Lb * fbpd * 1000;
  const z2 = z1 + Lb * sinB;
  const capas = estratosDelBulbo(o.estratos, z1, z2);
  const Rk = Math.PI * dp * rozamiento(Lb);            // arrancamiento característico, kN, con la longitud adoptada
  const Rd = Rk / gA;
  const tau = Rk / Math.max(Math.PI * dp * Lb, 1e-12);  // τ medio del bulbo adoptado

  /* rigidez horizontal que aporta el tirante, para el modelo de muelles */
  const kh = E_ACERO * nCord * CORDON.A * cosB * cosB / (Math.max(Lw, 0.5) * 1000 * sh);

  /* --- avisos --- */
  const porMinimo = Lb <= 3.0001;
  if (LbAdh > LbArr && LbAdh > 3) avisos.push('El bulbo lo fija la adherencia del tendón con la lechada, no el arrancamiento.');
  if (porMinimo) avisos.push('El bulbo lo fija el mínimo de 3 m de EN 1537, no el '
    + 'arrancamiento: para el esfuerzo que lleva bastaría con menos.');
  if (Lb > 10) avisos.push('El bulbo pasa de 10 m y a partir de ahí deja de movilizarse '
    + 'entero: conviene bajar la separación entre tirantes o buscar un estrato mejor.');
  const malos = capas.filter(L => !aptoParaBulbo(L));
  if (malos.length) avisos.push('El bulbo atraviesa terreno flojo ('
    + malos.map(L => L.n).join(', ') + '): hay que llevarlo a un estrato competente, '
    + 'inclinándolo más o bajando el tirante.');
  const caducos = capas.filter(L => +L.tauBulbo > 0 && !conBulbo(L));
  if (!(+o.tau > 0) && caducos.length) avisos.push('El estrato ' + caducos.map(L => L.n).join(', ') + ' ha cambiado desde que se calculó '
    + 'su adherencia con la Guía de anclajes de la DGC: se usa el rozamiento presuntivo hasta volver a calcularla.');
  if (beta < 10) avisos.push('Con menos de 10° el tirante es casi horizontal y la inyección '
    + 'no retiene la lechada.');
  if (beta > 45) avisos.push('Con más de 45° la componente vertical castiga mucho la punta '
    + 'de la pantalla.');

  return {
    z: o.z, zPie: o.zPie, beta, sh, dp: dp * 1000, tau, gA,
    tauOrigen: +o.tau > 0 ? 'manual' : capas.length && capas.every(conBulbo) ? 'bulbo'
      : capas.some(conBulbo) ? 'mixto' : 'estimado',   // VI03: de dónde sale τ
    N, Nv, PN, Pd, Nmed, PNmed, fApoyo: rep.f, apoyos: rep.n, apoyoMax: rep.iMax, F: SIT.F, FR: SIT.FR, situacion: SIT.nom, gF, theta, phi, aPlano, resguardo,
    Lw, Lb, Ltot: Lw + Lb, porMinimo,
    z1, z2, capas: capas.map(L => L.n), flojos: malos.map(L => L.n), Rk, Rd,
    /* Vale cuando el bulbo da el esfuerzo, se puede ejecutar y está en
       terreno competente: la longitud sale del arrancamiento, así que lo
       que de verdad se comprueba son las otras dos. */
    cumple: Rd * TOL >= Pd && RdTendon * TOL >= Pd && RdAdh * TOL >= Pd && Lb <= 10.001 && !malos.length,
    aprov: Pd / Math.max(Math.min(Rd, RdTendon, RdAdh), 1e-9),
    Ap, nCord, kh, fd, RdTendon, fbpd, RdAdh, LbArr, LbAdh,
    avisos,
  };
}

/**
 * Elige la inclinación más económica: la que da menor longitud total entre
 * las que dejan el bulbo entero en terreno competente. Si ninguna lo
 * consigue, devuelve la de bulbo menos malo.
 */
export function anguloRecomendado(o) {
  const pruebas = [15, 20, 25, 30, 35, 40, 45].map(beta => ({
    beta, r: calcularTirante({ ...o, beta }),
  }));
  const buenas = pruebas.filter(x => x.r.capas.length
    && !x.r.avisos.some(a => a.includes('terreno flojo')));
  const lista = buenas.length ? buenas : pruebas;
  return lista.reduce((a, b) => (b.r.Ltot < a.r.Ltot ? b : a)).beta;
}

/**
 * Todos los tirantes de un cálculo. Devuelve la lista y la componente
 * vertical total que descargan sobre la pantalla.
 */
export function calcularTirantes(R, cfg) {
  const apoyos = (R.apoyosProyecto || []).filter(a => a.tipo === 'anclaje');
  if (!apoyos.length) return null;
  const zPie = R.inp.H + (R.D != null ? R.D : R.gob.tab.D);
  const base = {
    zPie, H: R.inp.H, estratos: R.estratosCar || R.estratos,
    beta: cfg.beta, sh: cfg.sh, dp: cfg.dp, tau: cfg.tau,
    situacion: cfg.situacion, gF: R.inp.gAccion || 1, libreMin: cfg.libreMin,
    Lm: +R.inp.LmViga || 0,                                         // IX-01: reparto en la viga de atado
  };
  const lista = apoyos.map(a => {
    const t = calcularTirante({ ...base, z: a.z, Rh: a.R });
    t.recomendado = anguloRecomendado({ ...base, z: a.z, Rh: a.R });
    return t;
  });
  return {
    lista,
    Nv: lista.reduce((s, t) => s + t.Nv, 0),
    cumple: lista.every(t => t.cumple),
    acero: lista.reduce((s, t) => s + t.nCord * CORDON.A / 1e6 * 7850 * t.Ltot / t.sh, 0),
  };
}

/* ============================================================
   Estabilidad del conjunto anclado · bloque de Kranz
   ------------------------------------------------------------
   Cada tirante por separado puede cumplir y el conjunto caerse
   igual: si el macizo que contiene los bulbos desliza, se lleva
   por delante la pantalla y los anclajes con ella. Lo que se
   comprueba aquí no es el tirante, es ese bloque.

   El bloque va de la pantalla al punto profundo —aquí, la punta,
   que es la hipótesis de apoyo libre en pie—, sube por una recta
   hasta el centro del bulbo y cierra con una vertical hasta la
   superficie. Sobre él actúan su peso con la sobrecarga, el
   empuje activo que la pantalla le devuelve, el empuje activo de
   la cara trasera, la reacción del plano de deslizamiento —con
   rozamiento y cohesión movilizados— y el propio tirante.

   Resolviendo las dos ecuaciones de equilibrio con el rozamiento
   agotado sale el esfuerzo máximo que el bloque puede dar, A_pos.
   La seguridad es A_pos / A, que DIN 4125 pide 1,5 en definitivo
   y 1,3 en provisional.

   Dos simplificaciones, dichas aquí y en la nota de cálculo: los
   empujes se toman con sus valores efectivos y no se añaden las
   presiones de agua sobre las caras, que con nivel freático
   horizontal se compensan en buena medida; y el rozamiento del
   trasdós no se aplica a la cara trasera del bloque, que es un
   plano imaginario dentro del terreno.
   ============================================================ */

/** Empuje activo efectivo acumulado entre dos profundidades, del propio
    diagrama de la pantalla: así el bloque y el muro hablan del mismo suelo. */
function empujeEntre(P, dz, z1, z2) {
  let E = 0;
  const i1 = Math.max(0, Math.round(z1 / dz)), i2 = Math.min(P.pa.length - 1, Math.round(z2 / dz));
  for (let i = i1; i < i2; i++) E += 0.5 * (P.pa[i] + P.pa[i + 1]) * dz;
  return Math.max(E, 0);
}

/** Peso del bloque, con los pesos efectivos por estrato y la sobrecarga. */
function pesoBloque(estratos, nfT, q, xM, zD, zM) {
  const n = 24, dx = xM / n;
  let W = 0;
  for (let k = 0; k < n; k++) {
    const x = (k + 0.5) * dx;
    const zb = zD - (x / xM) * (zD - zM);              // cota del plano bajo esa vertical
    const m = 24, dz = zb / m;
    for (let j = 0; j < m; j++) {
      const z = (j + 0.5) * dz;
      let a = 0, L = estratos[estratos.length - 1];
      for (const s of estratos) { if (z < a + s.e) { L = s; break; } a += s.e; }
      const g = z > nfT ? (L.gs - 9.81) : L.g;          // efectivo bajo el agua
      W += g * dz * dx;
    }
  }
  return W + q * xM;
}

/**
 * Bloque de Kranz de un nivel de tirantes.
 * @param {object} o  P, dz, estratos, nfT, q, zPie, phi, c, beta, zM, xM, A
 * @returns {object}
 */
export function bloqueKranz(o) {
  const { P, dz, estratos, nfT, q, zPie } = o;
  const xM = Math.max(o.xM, 0.3), zM = Math.max(Math.min(o.zM, zPie - 0.1), 0);
  const L = Math.hypot(xM, zPie - zM);
  const cosT = xM / L, sinT = (zPie - zM) / L;          // inclinación del plano
  const theta = Math.atan2(zPie - zM, xM) * 180 / Math.PI;

  const W = pesoBloque(estratos, nfT, q, xM, zPie, zM);
  const Ea = empujeEntre(P, dz, 0, zPie);               // lo que la pantalla devuelve al bloque
  const E1 = empujeEntre(P, dz, 0, zM);                 // activo en la cara trasera vertical
  const phi = o.phi * Math.PI / 180, rb = o.beta * Math.PI / 180;
  const tdif = Math.tan(phi - Math.atan2(zPie - zM, xM));
  const C = o.c * L;

  /* ΣFx y ΣFz con el rozamiento agotado, despejando el esfuerzo posible. */
  const den = Math.cos(rb) + tdif * Math.sin(rb);
  const num = Ea - E1 + tdif * W + C * (cosT - tdif * sinT);
  /* Un esfuerzo posible negativo quiere decir que el bloque no se sostiene ni
     sin tirante —plano más tendido que el rozamiento y sin cohesión que lo
     supla—; ahí no hay seguridad que repartir. */
  const Apos = Math.max(den > 1e-6 ? num / den : 0, 0);

  return {
    xM, zM, zPie, L, theta, W, Ea, E1, C, Apos,
    FS: o.A > 0.01 ? Apos / o.A : 99,
    A: o.A,
  };
}

/**
 * Comprueba el conjunto anclado nivel a nivel. Para cada tirante el bloque
 * llega hasta el centro de su bulbo y recoge el esfuerzo de todos los
 * tirantes cuyo bulbo queda dentro, que es lo que sostiene ese macizo.
 */
export function kranz(R, exigido, dz) {
  const T = R.tirantes;
  if (!T || !T.lista.length || !R.gob) return null;
  const inp = R.inp;
  const zPie = inp.H + (R.D != null ? R.D : R.gob.tab.D);
  const estratos = R.estratos;
  /* φ′ y c′ medios hasta la punta, los mismos que fijan la cuña activa */
  let sp = 0, sc = 0, z = 0;
  estratos.forEach(Lx => {
    const e = Math.max(+Lx.e || 0, 0);
    const tramo = Math.max(0, Math.min(z + e, zPie) - z);
    sp += tramo * (+Lx.phi || 0); sc += tramo * (+Lx.c || 0); z += e;
  });
  const phi = sp / zPie, c = sc / zPie;

  const centros = T.lista.map(t => {
    const rb = t.beta * Math.PI / 180;
    const Lmed = t.Lw + t.Lb / 2;
    return { x: Lmed * Math.cos(rb), z: t.z + Lmed * Math.sin(rb) };
  });

  const niveles = T.lista.map((t, i) => {
    const xM = centros[i].x;
    /* esfuerzo de los tirantes anclados dentro de este bloque, por metro */
    const A = T.lista.reduce((s, u, j) =>
      s + (centros[j].x <= xM + 1e-6 ? (u.PNmed ?? u.PN ?? u.N) / u.sh : 0), 0);   // GT-09: con la carga nominal; IX-01: la repartida
    const b = bloqueKranz({ P: R.gob.P, dz, estratos,
      nfT: inp.nfT, q: inp.q, zPie, phi, c, beta: t.beta,
      zM: centros[i].z, xM, A });
    return { nivel: i + 1, z: t.z, ...b, cumple: b.FS >= exigido - 1e-9 };
  });

  return {
    niveles, exigido, phi, c,
    FS: Math.min(...niveles.map(x => x.FS)),
    cumple: niveles.every(x => x.cumple),
  };
}

/**
 * Kranz con los tirantes alargados si hace falta. Si el bloque de un nivel no
 * llega a lo exigido, se alarga la longitud libre de ese tirante de 0,5 en
 * 0,5 m, que aleja el bulbo y agranda el bloque, hasta cumplir o hasta 30 m
 * de longitud libre. Cambia R.tirantes en su sitio y devuelve el Kranz final.
 */
export function kranzAlargando(R, cfg, exigido, dz) {
  const T = R.tirantes;
  let K = kranz(R, exigido, dz);
  if (!K || K.cumple || !T) return K;
  const apoyos = (R.apoyosProyecto || []).filter(a => a.tipo === 'anclaje');
  const zPie = R.inp.H + (R.D != null ? R.D : R.gob.tab.D);
  /* GT2-25: los mismos datos que el cálculo de partida (situación, γF y longitud libre mínima);
     antes faltaban y un anclaje permanente se rehacía con los coeficientes de provisional */
  const base = { zPie, H: R.inp.H, estratos: R.estratosCar || R.estratos,
    beta: cfg.beta, sh: cfg.sh, dp: cfg.dp, tau: cfg.tau, gA: cfg.gA,
    situacion: cfg.situacion, gF: R.inp.gAccion || 1, libreMin: cfg.libreMin, Lm: +R.inp.LmViga || 0 };
  const inicial = T.lista.map(t => t.Lw);
  for (let it = 0; it < 120 && !K.cumple; it++) {
    const i = K.niveles.findIndex(x => !x.cumple);
    const t = T.lista[i];
    if (!t || !apoyos[i] || t.Lw >= 30 - 1e-9) break;
    const nuevo = calcularTirante({ ...base, z: t.z, Rh: apoyos[i].R, libreMin: Math.min(Math.max(t.Lw + 0.5, +cfg.libreMin || 0), 30) });
    nuevo.recomendado = t.recomendado;
    T.lista[i] = nuevo;
    K = kranz(R, exigido, dz);
  }
  const f1 = x => x.toFixed(1).replace('.', ',');
  T.lista.forEach((t, i) => {
    if (t.Lw <= inicial[i] + 1e-6) return;
    t.porKranz = { LwCuna: inicial[i] };
    t.avisos = t.avisos.filter(a => !a.includes('La longitud libre la fija el mínimo'));
    t.avisos.push('La longitud libre se ha alargado de ' + f1(inicial[i]) + ' a ' + f1(t.Lw)
      + ' m para que el bloque de Kranz llegue a FS ≥ ' + exigido.toFixed(2).replace('.', ',') + '.');
  });
  T.cumple = T.lista.every(t => t.cumple);
  T.acero = T.lista.reduce((s, t) => s + t.nCord * CORDON.A / 1e6 * 7850 * t.Ltot / t.sh, 0);
  if (!K.cumple) K.sinResolver = true;
  return K;
}
