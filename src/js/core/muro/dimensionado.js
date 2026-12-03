/* ============================================================
   HINCA Suite · Muros de hormigón · Dimensionado automático
   ------------------------------------------------------------
   A partir de la plantilla elegida (puntera y talón, solo talón o
   solo puntera), de la altura y del espesor en coronación, busca
   las dimensiones más económicas que cumplen todo:

   1. el espesor del alzado en la base, el menor que resiste el
      empuje con una cuantía razonable (la máxima de los criterios,
      0,6 % por defecto), sin armadura de cortante y con la fisura
      limitada;
   2. el ancho de la zapata y el reparto entre puntera y talón, el
      menor ancho con el que pasan vuelco, deslizamiento,
      excentricidad y hundimiento (a igualdad, el reparto con más
      margen);
   3. el canto de la zapata y su ancho a la vez: desde el menor
      canto con el que puntera y talón no necesitan armadura de
      cortante y el alzado se ancla, se prueban cantos mayores (cada
      uno con su ancho mínimo y su armado) y se queda la pareja que
      cuesta menos con unos precios de referencia: un canto escaso
      ahorra hormigón pero pide más acero y, a veces, más ancho.
   Todo en múltiplos de 5 cm, que es como se encofra.
   ============================================================ */
import { geometria } from './modelo.js';
import { verificarGeometria, contextoMuro, fasesDe } from './calculo.js';
import { armarMuro, medirMuro } from './armado.js';
import { estabilidadGlobalMuro } from './global.js';

const r5 = x => Math.round(x * 20) / 20;

/* margen normalizado de una geometría: ≥ 1 si cumple todo */
function margen(V, EX) {
  const m = [
    V.vuelco.FS / EX.vuelco,
    V.desliz.FS / EX.desliz,
    Math.abs(V.base.e) > 1e-9 ? V.base.eLim / Math.abs(V.base.e) : 10,
    V.hund.modo === 'admisible' ? 1 / Math.max(V.hund.util, 1e-9) : V.hund.FS / EX.hund,
  ];
  return Math.min(...m);
}

/** Espesor del alzado en la base: el menor con la cuantía de arranque por
    debajo de la máxima fijada en los criterios. */
function espesorBase(m, EX) {
  const g = m.geom;
  const fases = fasesDe(m);
  const rhoMax = (+m.hip.rhoMax || 0.6) / 100;
  let ultimo = null;
  for (let tb = r5(Math.max(+g.tc, 0.25)); tb <= 2.0 + 1e-9; tb = r5(tb + 0.05)) {
    const G = geometria({ ...g, tb, hz: 0.6, Lp: g.plantilla === 'L' ? 0 : 0.8, B: tb + (g.plantilla === 'Linv' ? 0.8 : 2.0) });
    const ctx = contextoMuro(m, G);
    const arm = armarMuro(ctx, fases, EX);
    ultimo = arm;
    const A = arm.alzado;
    if (!A || !A.vertical) continue;
    const rho = A.AsFlexBase / (1000 * A.dBase);
    const ok = arm.comp.filter(x => x.g === 'alzado' && !/Anclaje/.test(x.c)).every(x => x.ok);
    if (ok && rho <= rhoMax) return { tb, arm };
  }
  return { tb: null, arm: ultimo };
}

/** Mejor reparto puntera/talón para un ancho B. */
function mejorReparto(m, EX, tb, hz, B) {
  const g = m.geom;
  const candidatos = [];
  /* con puntera y talón, cada uno al menos un 20 % del ancho (y 30 cm): quien no
     quiera puntera tiene la plantilla «solo talón» */
  const minimo = Math.max(0.30, 0.2 * B);
  if (g.plantilla === 'L') candidatos.push(0);
  else if (g.plantilla === 'Linv') candidatos.push(r5(B - tb));
  else {
    for (let Lp = r5(minimo); Lp <= B - tb - minimo + 1e-9; Lp = r5(Lp + 0.10)) candidatos.push(r5(Lp));
  }
  let mejor = null;
  const prueba = Lp => {
    if (Lp < 0 || (g.plantilla === 'T' && (Lp < minimo - 1e-9 || B - tb - Lp < minimo - 1e-9))) return;
    const G = geometria({ ...g, tb, hz, B, Lp });
    const V = verificarGeometria(m, G, EX, 0.04);
    const mg = margen(V, EX);
    if (!mejor || mg > mejor.mg) mejor = { Lp, mg, V };
  };
  candidatos.forEach(prueba);
  if (mejor && g.plantilla === 'T') { prueba(r5(mejor.Lp - 0.05)); prueba(r5(mejor.Lp + 0.05)); }
  return mejor;
}

/**
 * @returns {{ok:boolean, geom?:{tb,hz,B,Lp}, motivo?:string, gobierna?:string}}
 */
/* La búsqueda integra los empujes cada 4 cm, que es rápido; la comprobación final, cada
   1 cm. Un ancho que pasa justo con el paso grueso puede no pasar con el fino (FS 1,502
   frente a 1,499): antes de aceptarlo se confirma con el paso de la comprobación final. */
function confirmado(m, EX, tb, hz, B, r) {
  if (!r || r.mg < 1) return false;
  const G = geometria({ ...m.geom, tb, hz, B, Lp: r.Lp });
  return margen(verificarGeometria(m, G, EX, 0.01), EX) >= 1 - 1e-9;
}

/* El primer ancho que cumple: de 25 en 25 cm y luego afinando de 5 en 5
   (ensanchar casi siempre ayuda, así que basta con barrer hacia arriba). */
function primerAncho(m, EX, tb, hz, Bmin, Bmax) {
  let ultimo = null, Bok = null, rOk = null;
  for (let B = r5(Bmin); B <= Bmax + 1e-9; B = r5(B + 0.25)) {
    const r = mejorReparto(m, EX, tb, hz, B);
    if (r) ultimo = { B, Lp: r.Lp, V: r.V };
    if (confirmado(m, EX, tb, hz, B, r)) { Bok = B; rOk = r; break; }
  }
  if (Bok === null) return { sol: null, ultimo };
  for (let B = r5(Math.max(Bmin, Bok - 0.20)); B < Bok - 1e-9; B = r5(B + 0.05)) {
    const r = mejorReparto(m, EX, tb, hz, B);
    if (confirmado(m, EX, tb, hz, B, r)) return { sol: { B, Lp: r.Lp, V: r.V } };
  }
  return { sol: { B: Bok, Lp: rOk.Lp, V: rOk.V } };
}

/* Precios de referencia (€/ud.), solo para comparar soluciones entre sí: hormigón
   armado puesto en obra, hormigón de limpieza, acero colocado, encofrado y excavación
   de la zanja de la zapata (con 0,50 m de resguardo a cada lado). */
export const PRECIOS_MURO = { hormigon: 110, limpieza: 75, acero: 1.3, encofrado: 25, excavacion: 12 };

/** Coste de referencia por metro de muro y su desglose. */
export function costeMuro(G, med, P = PRECIOS_MURO) {
  const excavacion = (G.B + 1.0) * (G.hz + 0.10) + (G.diente ? G.diente.b * G.diente.h : 0);
  const partes = {
    hormigon: med.hormigon * P.hormigon, limpieza: med.limpieza * P.limpieza, acero: med.acero * P.acero,
    encofrado: med.encofrado * P.encofrado, excavacion: excavacion * P.excavacion,
  };
  return { total: Object.values(partes).reduce((a, b) => a + b, 0), partes, excavacion };
}

const zapataBien = arm => !!arm.zapata
  && arm.comp.filter(x => x.g === 'zapata' || /Anclaje/.test(x.c)).every(x => x.ok);

export function dimensionarMuro(m, EX) {
  const g = m.geom;
  const { tb } = espesorBase(m, EX);
  if (tb === null) {
    return { ok: false, motivo: 'No hay espesor de alzado razonable (hasta 2 m) que resista este empuje con los diámetros admitidos.' };
  }
  const fases = fasesDe(m);
  let ultimo = null;
  /* cada canto que vale, con su ancho mínimo, su armado y su coste */
  const alternativas = [];
  let hzOk = null, subidas = 0, mejorCoste = Infinity;
  for (let hz = r5(Math.max(0.30, Math.min(tb, 1.0))); hz <= 2.0 + 1e-9; hz = r5(hz + 0.05)) {
    const Ht = +g.H + hz;
    const Bmin = g.plantilla === 'Linv' ? tb + 0.30 : Math.max(tb + 0.4, 0.35 * Ht);
    const { sol, ultimo: u } = primerAncho(m, EX, tb, hz, Bmin, 3 * Ht);
    if (!sol) { if (u && !alternativas.length) ultimo = { ...u, hz }; break; }   // más canto no lo va a arreglar
    /* el canto: puntera y talón sin armadura de cortante y el alzado anclado */
    const G = geometria({ ...g, tb, hz, B: sol.B, Lp: sol.Lp });
    const ctx = contextoMuro(m, G);
    const arm = armarMuro(ctx, fases, EX);
    if (!zapataBien(arm)) {
      if (!alternativas.length) { ultimo = { ...sol, hz }; continue; }
      if (++subidas >= 3) break;
      continue;
    }
    const med = medirMuro(G, arm, ctx.mat);
    const coste = costeMuro(G, med);
    const vuelo = Math.max(G.Lp, G.Lt);
    alternativas.push({ ...sol, hz, coste: coste.total, partes: coste.partes, hormigon: med.hormigon, acero: med.acero,
                        vuelo, esbeltez: vuelo / hz });
    if (hzOk === null) hzOk = hz;
    /* se sigue subiendo mientras abarate; tres cantos seguidos sin mejorar, o 60 cm por
       encima del primero que vale, y se para */
    if (coste.total < mejorCoste - 1e-9) { mejorCoste = coste.total; subidas = 0; }
    else if (++subidas >= 3) break;
    if (hz >= hzOk + 0.60 - 1e-9) break;
  }
  if (alternativas.length) {
    const sol = alternativas.reduce((a, b) => (b.coste < a.coste - 1e-9 ? b : a));
    const hz = sol.hz, Ht = +g.H + hz;
    const G = geometria({ ...g, tb, hz, B: sol.B, Lp: sol.Lp });
    const ctx = contextoMuro(m, G);

    /* la estabilidad global: si no llega, se prueba a ensanchar la zapata */
    let elegido = sol, nota = '';
    const glob0 = estabilidadGlobalMuro(ctx, fases);
    if (glob0 && glob0.FS < EX.glo) {
      let arreglado = false;
      for (let B = r5(sol.B + 0.25); B <= 3 * Ht + 1e-9; B = r5(B + 0.25)) {
        const r = mejorReparto(m, EX, tb, hz, B);
        if (!confirmado(m, EX, tb, hz, B, r)) continue;
        const G2 = geometria({ ...g, tb, hz, B, Lp: r.Lp });
        const c2 = contextoMuro(m, G2);
        const gl = estabilidadGlobalMuro(c2, fases);
        if (gl && gl.FS >= EX.glo && zapataBien(armarMuro(c2, fases, EX))) {
          elegido = { B, Lp: r.Lp, V: r.V }; arreglado = true; break;
        }
        if (gl && gl.FS < glob0.FS - 0.02) break;                // ensanchar empeora: no es la solución
      }
      nota = arreglado ? 'global' : 'global sin resolver';
    }
    const V = elegido.V;
    const ratios = { vuelco: V.vuelco.FS / EX.vuelco, deslizamiento: V.desliz.FS / EX.desliz,
                     excentricidad: Math.abs(V.base.e) > 1e-9 ? V.base.eLim / Math.abs(V.base.e) : 10,
                     hundimiento: V.hund.modo === 'admisible' ? 1 / V.hund.util : V.hund.FS / EX.hund };
    const gobierna = nota === 'global' ? 'estabilidad global'
      : Object.entries(ratios).sort((a, b) => a[1] - b[1])[0][0];
    return { ok: true, geom: { tb, hz, B: elegido.B, Lp: elegido.Lp }, gobierna,
             globalSinResolver: nota === 'global sin resolver',
             alternativas, elegida: alternativas.indexOf(sol), precios: PRECIOS_MURO };
  }
  if (ultimo) {
    return { ok: false, geom: { tb, hz: ultimo.hz, B: ultimo.B, Lp: ultimo.Lp },
             motivo: 'No se ha encontrado una geometría que cumpla todas las comprobaciones con zapatas de hasta 3 veces la altura: '
               + 'se enseña la mejor que se ha probado. Prueba con un diente, con otra plantilla o revisa el terreno de cimentación.' };
  }
  return { ok: false, motivo: 'No se ha encontrado ninguna geometría válida.' };
}
