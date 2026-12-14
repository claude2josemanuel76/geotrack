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

   La viga se calcula como continua sobre los codales o tirantes:
   M = q·s²/10 en el apoyo y q·s²/14 en el vano, con q la
   reacción por metro y s la separación entre apoyos. Flecta en
   el plano HORIZONTAL, porque horizontal es el empuje, así que
   se tumba con el alma horizontal y trabaja sobre su eje fuerte:
   es lo que aprovecha toda la inercia del perfil.
   ============================================================ */
import { VIGAS, vigaPorNombre } from './catalogos.js';
import { opciones } from './variante.js';
import { comprobarViga } from './cortante.js';
import { TOL } from './tolerancia.js';                 // V13: solo el error numérico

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

  const fy = +cfg.fy || 275;
  const gM = +((R.modelo && R.modelo.acero && R.modelo.acero.gM)) || 1.05;
  const sadm = fy / gM;
  const Lm = +R.inp.Lm || 0;
  const impuesta = cfg.perfil ? vigaPorNombre(cfg.perfil) : null;
  if (cfg.perfil && !impuesta) avisos.push(`La viga «${cfg.perfil}» no figura en el catálogo; `
    + 'se ha elegido automáticamente.');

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
    const M = q * s * s / 10, Mvano = q * s * s / 14, V = q * s / 2;

    /* M2-21: en la variante de pruebas, como las vigas del foso, el cortante frente a Vb,Rd con
       la interacción con la flexión (cortante.js). El cortante del apoyo de una viga continua,
       coherente con M = q·s²/10: 0,6·q·s (el V = q·s/2 de la tabla es el de un vano aislado) */
    const Vapoyo = 0.6 * q * s;
    const comprueba = v => {
      if (!v || !(v.Wy > 0)) return null;
      const sig = M * 1000 / v.Wy;
      const cortante = opciones.cortanteVigas ? comprobarViga(v, [{ V: Vapoyo, sM: sig, sN: 0 }], fy, sadm) : null;
      return { v, sig, cortante, cumple: sig <= sadm * TOL && (!cortante || cortante.cumple),
               aprov: cortante ? Math.max(sig / sadm, cortante.usoV, cortante.usoMV) : sig / sadm };
    };
    let el = impuesta ? comprueba(impuesta) : null;
    if (!impuesta) {
      const aptas = VIGAS.map(comprueba).filter(x => x && x.cumple)
        .sort((a2, b2) => a2.v.kg - b2.v.kg);
      el = aptas[0] || null;
      if (!el && VIGAS.length) {
        avisos.push('Nivel ' + (i + 1) + ': ninguna viga del catálogo aguanta el reparto con '
          + s.toFixed(2).replace('.', ',') + ' m entre apoyos; hay que juntarlos más o ir a '
          + 'una sección armada.');
        el = comprueba(VIGAS.slice().sort((a2, b2) => b2.Wy - a2.Wy)[0]);
      }
    }
    if (!el) return { z: a.z, tipo: a.tipo, nula: true, motivo: 'ninguna viga del catálogo' };

    return {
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
    avisos,
  };
}
