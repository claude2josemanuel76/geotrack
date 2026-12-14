/* ============================================================
   HINCA Suite · Viga de atado
   ------------------------------------------------------------
   Codales y tirantes son puntuales; el empuje que les llega no.
   Entre medias va la viga de atado, que recoge la reacción
   repartida a lo largo del muro y la lleva a cada punto de
   apoyo. Sin ella cada codal tiraría de la tablestaca en un
   punto y el paramento tendría que flectar en horizontal entre
   apoyos, cosa que un perfil hincado hace muy mal.

   Eso importa más de lo que parece: el modelo de la pantalla
   trata el apoyo como un muelle REPARTIDO, en kN por metro de
   muro. Esa hipótesis solo se sostiene si hay viga de atado. Por
   eso, cuando se dice que no la hay, el programa lo advierte en
   vez de callárselo.

   La viga se calcula como continua sobre los codales o tirantes
   a lo largo de toda la pantalla, con sus vuelos en los extremos
   (vigaContinua, Auditoría VIII), con q la reacción por metro y s
   la separación entre apoyos, en envolvente con el tramo interior
   (q·s²/10 en el apoyo, q·s²/14 en el vano y 0,6·q·s): se toma el
   mayor. Sin longitud de pantalla, solo el tramo interior. Flecta en
   el plano HORIZONTAL, porque horizontal es el empuje, así que
   se tumba con el alma horizontal y trabaja sobre su eje fuerte:
   es lo que aprovecha toda la inercia del perfil.

   3.16 · Con tirantes la viga es una PAREJA de perfiles iguales
   (UPN, IPE o HEB), uno encima del otro con un hueco entre ellos
   por donde pasa el tendón: Ø de perforación + 20 mm, redondeado a
   10 mm, o el que se fije a mano. El tirante se tesa contra una
   chapa de anclaje apoyada en las alas exteriores de los dos
   perfiles, con la cuña (o la tuerca) encima. La pareja trabaja
   como dos vigas iguales con el mismo giro: doble módulo, doble
   peso y dos almas a cortante. La chapa y la cuña se dibujan y se
   miden con dimensiones tipo, sin comprobación (criterio adoptado).
   ============================================================ */
import { VIGAS, vigaPorNombre } from './catalogos.js';
import { opciones } from './variante.js';
import { comprobarViga } from './cortante.js';
import { TOL } from './tolerancia.js';                 // V13: solo el error numérico
import { numeroApoyos, vigaContinua } from './vigacontinua.js';

/* El perfil suelto de una entrada del catálogo: las «2 UPN» del catálogo son ya la pareja
   espalda con espalda, así que se parte en dos. */
export function unidadDe(v) {
  if (!v) return null;
  if ((v.almas === 2 || /^2\s/.test(v.nom)) && /^2\s/.test(v.nom)) {
    const h2 = x => (x > 0 ? x / 2 : x);
    return { ...v, nom: v.nom.replace(/^2\s+/, ''), b: h2(v.b), A: h2(v.A), Iy: h2(v.Iy), Wy: h2(v.Wy), Iz: h2(v.Iz), Wz: h2(v.Wz),
             kg: h2(v.kg), almas: 1, forma: 'U' };
  }
  return { ...v, almas: 1, forma: v.serie === 'UPN' ? 'U' : 'I' };
}

/** Dos perfiles iguales separados un hueco (mm) para el tendón. */
export function parejaDe(v, hueco) {
  const u = unidadDe(v);
  if (!u) return null;
  return { nom: '2 ' + u.nom, serie: u.serie, h: u.h, b: u.b, tw: u.tw, tf: u.tf,
           A: 2 * u.A, Iy: 2 * u.Iy, Wy: 2 * u.Wy, Wz: 2 * u.Wz, kg: 2 * u.kg, almas: 2,
           pareja: true, unidad: u, hueco };
}

/* Los perfiles sueltos del catálogo, sin repetir, para formar parejas */
const unidades = () => {
  const vistos = new Map();
  VIGAS.forEach(v => { const u = unidadDe(v); if (u && !vistos.has(u.nom)) vistos.set(u.nom, v); });
  return [...vistos.values()];
};

/* Chapa de anclaje tipo (criterio adoptado, sin comprobación): cuadrada, cubre las dos alas y el
   hueco; espesor por la carga de cálculo del tirante */
export function chapaTipo(b, hueco, Pd) {
  const a = Math.ceil((2 * b + hueco) / 10) * 10;
  const t = Pd <= 300 ? 20 : Pd <= 600 ? 25 : Pd <= 900 ? 30 : Pd <= 1300 ? 35 : 40;
  return { a, t, kg: a * a * t * 7850e-9 };
}

/* VIII-02, VIII-08 e IX-01: la geometría de la viga continua, compartida con tirantes y codales */
export { numeroApoyos, vigaContinua, reaccionesViga, factorApoyo } from './vigacontinua.js';

/**
 * @param {object} R    resultado, ya con R.codales y R.tirantes
 * @param {object} cfg  m.atado: usar, perfil, fy
 */
export function calcularAtado(R, cfg) {
  const apoyos = R.apoyosProyecto || [];
  if (!apoyos.length) return null;

  const avisos = [];
  if (cfg.usar === false) {
    return { usar: false, niveles: [], kgm: 0, kgTot: 0, cumple: true, avisos: [
      'Sin viga de atado el apoyo deja de ser continuo: el cálculo de la pantalla lo '
      + 'trata como un muelle repartido en kN por metro, y eso solo vale si hay viga. '
      + 'Sin ella hay que comprobar aparte la flexión horizontal del paramento entre '
      + 'apoyos y el aplastamiento local en cada cabeza.',
    ] };
  }

  /* VIII-07: solo un valor vacío toma el de defecto (un cero lo rechaza la validación) */
  const fy = cfg.fy == null || cfg.fy === '' ? 275 : +cfg.fy;
  const gM = +((R.modelo && R.modelo.acero && R.modelo.acero.gM)) || 1.05;
  const sadm = fy / gM;
  const Lm = +R.inp.Lm || 0;
  const impuesta = cfg.perfil ? vigaPorNombre(cfg.perfil) : null;
  if (cfg.perfil && !impuesta) avisos.push(`La viga «${cfg.perfil}» no figura en el catálogo; `
    + 'se ha elegido automáticamente.');

  const huecoFijo = +cfg.hueco > 0 ? +cfg.hueco : null;
  const niveles = apoyos.map((a, i) => {
    const esTirante = a.tipo === 'anclaje';
    /* La separación es la de las piezas que la viga ata. */
    const pieza = esTirante
      ? (R.tirantes && R.tirantes.lista.find(t => Math.abs(t.z - a.z) < 0.02))
      : (R.codales && R.codales.niveles.find(x => !x.nula && Math.abs(x.z - a.z) < 0.02));
    const s = esTirante ? (pieza && pieza.sh) : (pieza && pieza.sep);
    if (!(s > 0)) {
      avisos.push('Nivel ' + (i + 1) + ': sin separación de ' + (esTirante ? 'tirantes' : 'codales')
        + ' no se puede dimensionar su viga de atado.');
      return { z: a.z, tipo: a.tipo, nula: true, motivo: 'sin separación de ' + (esTirante ? 'tirantes' : 'codales') };
    }
    const q = Math.max(a.R, 0);                       // kN por metro de muro
    /* VIII-02: con la longitud del muro, la viga continua exacta con sus vuelos; sin ella, el tramo
       interior de una viga continua (q·s²/10, q·s²/14 y 0,6·q·s), solo válido lejos de los extremos */
    /* Criterio del usuario (2026-12-14): envolvente del cálculo exacto y del tramo interior, para que
       ningún resultado baje respecto a la 3.16.0 (la viga puede tener empalmes y no ser continua) */
    const vc = Lm > 0 ? vigaContinua(q, s, Lm) : null;
    const Mapoyo = Math.max(vc ? vc.Mapoyo : 0, q * s * s / 10), Mvano = Math.max(vc ? vc.Mvano : 0, q * s * s / 14);
    const M = Math.max(Mapoyo, Mvano);
    /* M2-21 y VIII-06: un solo cortante, el que se comprueba y el que se escribe */
    const Vapoyo = Math.max(vc ? vc.V : 0, 0.6 * q * s), V = Vapoyo;
    const gobierna = vc && (vc.Mapoyo > q * s * s / 10 + 1e-9 ? 'vuelo extremo' : 'tramo interior');
    /* con tirantes, la pareja con su hueco */
    const hueco = esTirante ? (huecoFijo || Math.ceil(((+pieza.dp || 150) + 20) / 10) * 10) : null;
    if (esTirante && huecoFijo && huecoFijo < (+pieza.dp || 0)) avisos.push('Nivel ' + (i + 1) + ': el hueco entre los '
      + 'perfiles (' + huecoFijo + ' mm) es menor que la perforación (' + Math.round(pieza.dp) + ' mm): hay que '
      + 'comprobar que pasan el tendón y su trompeta.');
    const forma = v => (esTirante ? parejaDe(v, hueco) : v);
    const comprueba = v0 => {
      const v = forma(v0);
      if (!v || !(v.Wy > 0)) return null;
      const sig = M * 1000 / v.Wy;
      const cortante = opciones.cortanteVigas ? comprobarViga(v, [{ V: Vapoyo, sM: sig, sN: 0 }], fy, sadm) : null;
      return { v, sig, cortante, cumple: sig <= sadm * TOL && (!cortante || cortante.cumple),
               aprov: cortante ? Math.max(sig / sadm, cortante.usoV, cortante.usoMV) : sig / sadm };
    };
    let el = impuesta ? comprueba(impuesta) : null;
    if (!impuesta) {
      const aptas = (esTirante ? unidades() : VIGAS).map(comprueba).filter(x => x && x.cumple)
        .sort((a2, b2) => a2.v.kg - b2.v.kg);
      el = aptas[0] || null;
      if (!el && VIGAS.length) {
        avisos.push('Nivel ' + (i + 1) + ': ninguna viga del catálogo aguanta el reparto con '
          + s.toFixed(2).replace('.', ',') + ' m entre apoyos; hay que juntarlos más o ir a '
          + 'una sección armada.');
        el = comprueba((esTirante ? unidades() : VIGAS).slice().sort((a2, b2) => b2.Wy - a2.Wy)[0]);
      }
    }
    if (!el) return { z: a.z, tipo: a.tipo, nula: true, motivo: 'ninguna viga del catálogo' };

    /* chapas de anclaje y cuñas: una por tirante */
    const chapa = esTirante ? { ...chapaTipo(el.v.b, hueco, +pieza.Pd || 0), n: Lm > 0 ? numeroApoyos(Lm, s) : null } : null;
    return {
      esquema: vc ? { n: vc.n, a: vc.a, L: vc.L, enV: vc.V >= 0.6 * q * s - 1e-9 ? vc.enV : 'tramo interior, 0,6·q·s', gobierna } : null, Mapoyo,
      cortanteComprobado: !!el.cortante,
      pareja: esTirante, hueco, chapa, kgmChapas: chapa ? chapa.kg / s : 0,
      kgChapas: chapa && chapa.n ? chapa.kg * chapa.n : null,
      z: a.z, tipo: a.tipo, q, s, M, Mvano, V,
      viga: el.v, sig: el.sig, sadm, cumple: el.cumple, aprov: el.aprov, cortante: el.cortante, Vapoyo,
      impuesta: !!impuesta,
      kgm: el.v.kg, kgTot: Lm > 0 ? el.v.kg * Lm : null,
    };
  });

  const utiles = niveles.filter(x => !x.nula);
  return {
    usar: true, niveles, sadm, fy,
    /* GT2-23: un nivel sin viga dimensionada no se descarta: el conjunto no cumple */
    cumple: niveles.length > 0 && niveles.every(x => !x.nula && x.cumple),
    kgm: utiles.reduce((t, x) => t + x.kgm, 0),
    kgTot: utiles.reduce((t, x) => t + (x.kgTot || 0), 0),
    kgmChapas: utiles.reduce((t, x) => t + (x.kgmChapas || 0), 0),
    kgChapas: utiles.reduce((t, x) => t + (x.kgChapas || 0), 0),
    avisos,
  };
}
