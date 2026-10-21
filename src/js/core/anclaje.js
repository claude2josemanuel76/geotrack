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
/* Se repite aquí en vez de importarla del motor: el motor va a importar
   este módulo, y una dependencia cruzada por una función de tres líneas no
   compensa. */
function estratoEn(estratos, z) {
  let a = 0;
  for (const s of estratos) { if (z < a + s.e) return s; a += s.e; }
  return estratos[estratos.length - 1];
}

/* Cordón de 0,6" Y1860S7, que es lo corriente. */
export const CORDON = { nom: '0,6" Y1860S7', A: 140, fpk: 1860, fp01k: 1670 };
const E_ACERO = 195000;        // MPa, módulo del cordón de pretensado

/**
 * Rozamiento unitario límite del bulbo, en kPa.
 * Valores presuntivos de inyección repetitiva corriente (IGU), del lado
 * prudente; en cohesivos con la mitad de la resistencia sin drenaje y en
 * granulares a partir del golpeo.
 */
export function tauLimite(L) {
  if (!L) return 60;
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

/** Media del rozamiento unitario entre dos profundidades. */
function tauMedio(estratos, z1, z2) {
  const n = 12, dz = (z2 - z1) / n;
  if (!(dz > 0)) return tauLimite(estratoEn(estratos, z1));
  let s = 0;
  for (let i = 0; i < n; i++) s += tauLimite(estratoEn(estratos, z1 + (i + 0.5) * dz));
  return s / n;
}

/** Estratos que atraviesa el bulbo, con su rozamiento. */
function estratosDelBulbo(estratos, z1, z2) {
  const vistos = new Map();
  const n = 12, dz = Math.max((z2 - z1) / n, 1e-6);
  for (let i = 0; i < n; i++) {
    const L = estratoEn(estratos, z1 + (i + 0.5) * dz);
    if (L && !vistos.has(L.n)) vistos.set(L.n, L);
  }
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
  const gA = Math.max(+o.gA || 1.35, 1);
  const libreMin = Math.max(+o.libreMin || 0, 0);
  const rb = beta * Math.PI / 180;
  const cosB = Math.cos(rb), sinB = Math.sin(rb);

  /* --- esfuerzo en el tirante --- */
  const N = Math.max(+o.Rh || 0, 0) * sh / Math.max(cosB, 0.05);   // kN por tirante
  const Nv = N * sinB / sh;                                        // kN/m de muro, hacia abajo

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

  /* --- longitud de bulbo: del rozamiento del terreno que atraviesa --- */
  let Lb = 6, tau = 0;
  for (let i = 0; i < 6; i++) {
    const z1 = o.z + Lw * sinB, z2 = o.z + (Lw + Lb) * sinB;
    tau = +o.tau > 0 ? +o.tau : tauMedio(o.estratos, z1, Math.max(z2, z1 + 0.05));
    const nuevo = N * gA / Math.max(Math.PI * dp * tau, 1e-6);
    if (Math.abs(nuevo - Lb) < 0.01) { Lb = nuevo; break; }
    Lb = 0.5 * Lb + 0.5 * nuevo;
  }
  /* Cierre exacto con el rozamiento del tramo definitivo, y el mínimo
     constructivo de EN 1537 antes de calcular lo que el bulbo aguanta: lo
     que se comprueba tiene que ser lo que se va a ejecutar. */
  const z1 = o.z + Lw * sinB;
  tau = +o.tau > 0 ? +o.tau
    : tauMedio(o.estratos, z1, Math.max(o.z + (Lw + Lb) * sinB, z1 + 0.05));
  Lb = Math.max(3, N * gA / Math.max(Math.PI * dp * tau, 1e-6));
  const z2 = o.z + (Lw + Lb) * sinB;
  const capas = estratosDelBulbo(o.estratos, z1, Math.max(z2, z1 + 0.05));
  const Rk = Math.PI * dp * Lb * tau;                  // arrancamiento característico, kN
  const Rd = Rk / gA;

  /* --- tendón --- */
  const Ap = N * 1.15 * 1000 / CORDON.fp01k;           // mm², con γM del acero de pretensado
  const nCord = Math.max(1, Math.ceil(Ap / CORDON.A));
  /* rigidez horizontal que aporta el tirante, para el modelo de muelles */
  const kh = E_ACERO * nCord * CORDON.A * cosB * cosB / (Math.max(Lw, 0.5) * 1000 * sh);

  /* --- avisos --- */
  const porMinimo = Lb <= 3.0001;
  if (porMinimo) avisos.push('El bulbo lo fija el mínimo de 3 m de EN 1537, no el '
    + 'arrancamiento: para el esfuerzo que lleva bastaría con menos.');
  if (Lb > 10) avisos.push('El bulbo pasa de 10 m y a partir de ahí deja de movilizarse '
    + 'entero: conviene bajar la separación entre tirantes o buscar un estrato mejor.');
  const malos = capas.filter(L => !aptoParaBulbo(L));
  if (malos.length) avisos.push('El bulbo atraviesa terreno flojo ('
    + malos.map(L => L.n).join(', ') + '): hay que llevarlo a un estrato competente, '
    + 'inclinándolo más o bajando el tirante.');
  if (beta < 10) avisos.push('Con menos de 10° el tirante es casi horizontal y la inyección '
    + 'no retiene la lechada.');
  if (beta > 45) avisos.push('Con más de 45° la componente vertical castiga mucho la punta '
    + 'de la pantalla.');

  return {
    z: o.z, zPie: o.zPie, beta, sh, dp: dp * 1000, tau, gA,
    N, Nv, theta, phi, aPlano, resguardo,
    Lw, Lb, Ltot: Lw + Lb, porMinimo,
    z1, z2, capas: capas.map(L => L.n), Rk, Rd,
    /* Vale cuando el bulbo da el esfuerzo, se puede ejecutar y está en
       terreno competente: la longitud sale del arrancamiento, así que lo
       que de verdad se comprueba son las otras dos. */
    cumple: Rd >= N * 0.999 && Lb <= 10.001 && !malos.length,
    aprov: N / Math.max(Rd, 1e-9),
    Ap, nCord, kh,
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
    gA: cfg.gA, libreMin: cfg.libreMin,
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
