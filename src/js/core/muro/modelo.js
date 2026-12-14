/* ============================================================
   HINCA Suite · Muros de hormigón · Modelo del proyecto
   ------------------------------------------------------------
   Un muro en ménsula: alzado sobre una zapata corrida. La forma
   sale de una PLANTILLA (diseño parametrizable) y sus dimensiones
   las pone el programa (modo automático) o el usuario (manual).

   Ejes de cálculo: x horizontal desde la punta de la puntera hacia
   el terreno retenido; y vertical desde la cara inferior de la
   zapata. Las profundidades z de los estratos y del agua se miden,
   como en la hinca, desde la coronación del terreno retenido (que
   es la del muro).
   ============================================================ */
import { validarProyecto } from '../esquema.js';
import { validarEstratos } from '../estratos.js';
import { coeficientesMuro } from '../coeficientes.js';
import { SUELOS } from '../catalogos.js';
import { terrenoDe } from '../calculo.js';

export const ESQUEMA = 2;                 // 2: V07, δ de la base 2/3 exacto

export const PLANTILLAS = [
  { id: 'T', nom: 'Puntera y talón', desc: 'T invertida: la forma más económica cuando hay sitio a los dos lados.' },
  { id: 'L', nom: 'Solo talón', desc: 'Sin puntera: el paramento visto va a ras de un lindero o de un vial.' },
  { id: 'Linv', nom: 'Solo puntera', desc: 'Sin talón: el trasdós va contra un lindero o un terreno que no se puede excavar.' },
];

const SUELOS_INICIALES = [
  ['Relleno antrópico suelto', 1.0],
  ['Arena media densa (SP/SW)', 6.0],
];

function sueloInicial(nombre, e, i) {
  const s = SUELOS.find(x => x.n === nombre) || SUELOS[i] || SUELOS[0];
  if (!s) throw new Error('No hay catálogo de suelos cargado: llama antes a cargarCatalogos().');
  return { ...s, e };
}

export function modeloPorDefecto() {
  return {
    modulo: 'muro',
    esquema: ESQUEMA,
    obra: { obra: '', cliente: '', ubic: '', expte: '', nnc: 'NC-01',
            elem: 'Muro de contención de hormigón armado', redactor: '',
            fecha: new Date().toISOString().slice(0, 10) },
    /* modo: 'auto' (el programa dimensiona) o 'manual'. cara: el paramento
       que se inclina para pasar de tc a tb, 'trasdos' o 'intrados'. */
    geom: {
      plantilla: 'T', modo: 'auto',
      H: 3.0, hf: 0.5, tc: 0.30, cara: 'trasdos', L: 10,
      tb: 0.40, B: 2.20, Lp: 0.60, hz: 0.50,
      diente: { usar: false, b: 0.40, h: 0.40, pos: 'talon' },
      terreno: { forma: 'horizontal', beta: 20, ht: 2.0, b: 1.0 },
    },
    estratos: SUELOS_INICIALES.map(([n, e], i) => sueloInicial(n, e, i === 0 ? 0 : 3)),
    /* nfT: profundidad del agua bajo la coronación del trasdós; nfI: bajo el
       terreno de delante del muro. Grandes = sin agua. */
    agua: { nfT: 20, nfI: 20 },
    /* q: sobrecarga uniforme en el trasdós; franja: sobrecarga en banda a una
       distancia a del muro y de ancho b; N, Hc, Mc: en coronación (N
       permanente, Hc y Mc variables: barandillas, vallas, impactos). */
    cargas: { q: 10, franja: { q: 0, a: 1.0, b: 2.0 }, N: 0, Hc: 0, Mc: 0, reversible: false },
    material: { hormigon: 'HA-30', acero: 'B500S', ambiente: 'XC2', rec: 35, recZ: 50,
                diametros: [10, 12, 16, 20, 25], peso: 25 },
    /* frente: resistencia de las tierras de delante, 'ninguna', 'reposo',
       'pasivo' o 'reducido' (pasivo por redPasivo). empuje: 'activo' o
       'reposo' (muro que no puede girar). */
    /* rhoMax: cuantía máxima (%) de la armadura vertical en el arranque del
       alzado con que el dimensionado automático da por bueno un espesor; 0,6 %
       deja espesores del orden de H/12, los habituales. caraVista: la vertical de
       la cara vista, 'igual' que la del trasdós, a su 'separacion' con el diámetro
       de su cuantía, o 'auto' (el mismo diámetro si añade poco acero) */
    hip: { empuje: 'activo', frente: 'ninguna', redPasivo: 0.5, deltaBase: 2 / 3, adhBase: 0,
           adhCu: 0.5, tierrasPuntera: true, empotramiento: false, optMin: true,
           psi2: 0.3, juntas: true, rhoMax: 0.6, caraVista: 'auto' },
    cimiento: { modo: 'analitico', sadm: 200 },
    /* armado (con el marco CTE): 'cte' γE 1,6 de la tabla 2.1 (control normal
       o intenso), 'cteReducido' 1,8 (control reducido) o 'ce' 1,35·G + 1,5·Q
       del Código Estructural */
    normativa: { marco: 'cte', vuelco: 2.0, desliz: 1.5, hund: 3.0, glo: 1.8, excentricidad: 6,
                 gG: 1.35, gQ: 1.50, armado: 'cte' },
  };
}

const MIGRACIONES = {
  /* 1 → 2 · V07 (Auditoría VI): el 0,67 que traían por defecto era 2/3 redondeado y con φ′ = 33°
     daba 22,11° en vez de 22°. Solo se cambia ese valor exacto; uno distinto lo puso el usuario. */
  1: p => { if (p.hip && p.hip.deltaBase === 0.67) p.hip.deltaBase = 2 / 3; return p; },
};

export function migrar(p) {
  validarProyecto(p, { modulo: 'muro', ESQUEMA, secciones: ['obra', 'geom', 'agua', 'cargas', 'acero', 'hip', 'foso', 'anclaje', 'codal', 'atado', 'normativa', 'verif', 'material', 'cimiento', 'subsuelo'], listas: ['estratos'] });   // GT-25
  let v = p.esquema || 1;
  if (v > ESQUEMA) throw new Error(
    `El proyecto es de una versión más moderna del módulo de muros (esquema ${v}, esta lee hasta el `
    + `${ESQUEMA}). Actualiza GeoTrack para abrirlo.`);
  while (v < ESQUEMA) { p = MIGRACIONES[v](p); v++; }
  /* lo que falte se completa con los valores por defecto */
  const d = modeloPorDefecto();
  const fusion = (a, b) => {
    for (const k of Object.keys(b)) {
      if (b[k] === undefined) continue;
      if (a[k] === undefined || a[k] === null) a[k] = b[k];
      else if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && typeof a[k] === 'object') fusion(a[k], b[k]);
    }
    return a;
  };
  p = fusion(p, { ...d, estratos: undefined });
  if (!Array.isArray(p.estratos)) p.estratos = [];          // GT-24: sin terreno de ejemplo
  p.esquema = ESQUEMA;
  p.modulo = 'muro';
  return p;
}

export function validar(m) {
  const err = [];
  const g = m.geom;
  if (!(g.H > 0)) err.push('La altura del alzado H debe ser mayor que cero.');
  if (!(g.tc >= 0.15)) err.push('El espesor en coronación debe ser de 15 cm o más.');
  if (!(g.hf >= 0)) err.push('Las tierras sobre la puntera no pueden ser negativas.');
  if (g.hf >= g.H) err.push('Las tierras de delante no pueden llegar a la coronación del muro.');
  if (g.modo === 'manual') {
    if (!(g.tb >= g.tc)) err.push('El espesor en la base del alzado debe ser al menos el de coronación.');
    if (!(g.hz >= 0.25)) err.push('El canto de la zapata debe ser de 25 cm o más.');
    if (g.plantilla !== 'L' && !(g.Lp > 0)) err.push('La puntera debe tener longitud.');
    if (g.plantilla !== 'Linv' && !(g.B - (g.plantilla === 'L' ? 0 : g.Lp) - g.tb > 0))
      err.push('El talón no tiene longitud: amplía la zapata B o reduce la puntera.');
  }
  if (g.diente && g.diente.usar && (!(g.diente.b >= 0.2) || !(g.diente.h > 0)))
    err.push('El diente necesita un ancho de 20 cm o más y una altura.');
  /* GT-22: esquema común de los estratos */
  err.push(...validarEstratos(m.estratos, ['e', 'g', 'gs', 'phi', 'c'], { cuCoh: true }));
  (m.estratos || []).forEach((s, i) => { if (s && s.dr === undefined) err.push(`Estrato ${i + 1}: comportamiento no definido.`); });
  const T = g.terreno || {};
  if (T.forma && T.forma !== 'horizontal') {
    if (!(+T.beta > 0) || +T.beta > 60) err.push('Terreno del trasdós: el ángulo del talud β debe estar entre 0 y 60°.');
    if ((T.forma === 'talud-meseta' || T.forma === 'berma-talud') && !(+T.ht > 0))
      err.push('Terreno del trasdós: falta la altura del talud.');
    if (T.forma === 'berma-talud' && !(+T.b > 0)) err.push('Terreno del trasdós: falta el ancho de la berma.');
  }
  if (g.modo === 'auto' && !(+m.hip.rhoMax >= 0.3 && +m.hip.rhoMax <= 2))
    err.push('La cuantía máxima del alzado en automático debe estar entre 0,3 y 2 %.');
  if (m.cimiento.modo === 'admisible' && !(m.cimiento.sadm > 0))
    err.push('Falta la tensión admisible del terreno de cimentación.');
  const ex = +m.normativa.excentricidad;
  if (![3, 4, 6].includes(ex)) err.push('La excentricidad límite debe ser B/6, B/4 o B/3.');
  err.push(...coeficientesMuro(m).errores);                       // GT-02
  return err;
}

/**
 * Geometría resuelta a partir de las dimensiones (de la plantilla y del
 * usuario o del dimensionado automático).
 * @param {object} g   {plantilla, H, hf, tc, cara, tb, B, Lp, hz, diente, terreno}
 */
export function geometria(g) {
  const tb = Math.max(+g.tb, +g.tc);
  const Lp = g.plantilla === 'L' ? 0 : Math.max(+g.Lp, 0);
  const B = g.plantilla === 'Linv' ? Lp + tb : Math.max(+g.B, Lp + tb);
  const H = +g.H, hz = +g.hz, tc = +g.tc, hf = +g.hf;
  const Htot = H + hz;
  const delante = g.cara === 'intrados';
  const G = {
    plantilla: g.plantilla, cara: delante ? 'intrados' : 'trasdos',
    /* el talón, redondeado: sin talón la resta puede dejar un residuo de coma flotante */
    H, hz, hf, tc, tb, B, Lp, Lt: Math.max(Math.round((B - Lp - tb) * 1e6) / 1e6, 0), Htot,
    /* caras del alzado en la base (0) y en coronación (1) */
    xF0: Lp, xF1: delante ? Lp + (tb - tc) : Lp,
    xB0: Lp + tb, xB1: delante ? Lp + tb : Lp + tc,
    yF: hz + hf,                                     // superficie del terreno de delante
    terreno: terrenoDe(g),
    diente: null,
  };
  const d = g.diente || {};
  if (d.usar && d.b > 0 && d.h > 0) {
    const x0 = d.pos === 'alzado' ? Lp : B - d.b;
    G.diente = { b: +d.b, h: +d.h, x0, x1: x0 + +d.b, pos: d.pos === 'alzado' ? 'alzado' : 'talon' };
  }
  return G;
}

/** Cara del trasdós del alzado a la altura y (y ≥ hz). */
export const xTrasdos = (G, y) => G.xB0 + (G.xB1 - G.xB0) * Math.min(Math.max((y - G.hz) / G.H, 0), 1);
/** Cara vista del alzado a la altura y. */
export const xIntrados = (G, y) => G.xF0 + (G.xF1 - G.xF0) * Math.min(Math.max((y - G.hz) / G.H, 0), 1);
/** Espesor del alzado a s metros bajo la coronación. */
export const espesorAlzado = (G, s) => G.tc + (G.tb - G.tc) * Math.min(Math.max(s / G.H, 0), 1);
