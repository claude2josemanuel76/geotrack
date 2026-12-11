/* ============================================================
   HINCA Suite · Codales de la pantalla corrida
   ------------------------------------------------------------
   El cálculo de la pantalla da la reacción del apoyo en kN por
   metro de muro. Para comprarlo hay que convertirlo en piezas:
   qué perfil, cada cuánto y, por tanto, cuántos por metro.

   Un codal es una barra comprimida que cruza la excavación, así
   que lo que manda es el pandeo. Se dispone con el ALMA VERTICAL
   —igual que en el foso—, de modo que el pandeo por su eje débil
   ocurre en horizontal, paralelo al fondo, que es donde se puede
   arriostrar y donde no lo agrava el peso propio. El peso sí lo
   flecta sobre el eje fuerte, y esa flexión se suma al pandeo
   (interacción lineal, del lado seguro).

   Con separación libre el programa no se queda en el perfil más
   ligero: busca el que menos acero deja por metro de muro, que
   es kg·luz/separación. Un perfil mayor permite espaciar más y
   a menudo sale más barato que uno pequeño muy repetido.
   ============================================================ */
import { VIGAS, vigaPorNombre } from './catalogos.js';
/* Pandeo por el eje débil más la flexión del peso propio: la misma
   comprobación que los codales del foso. */
import { pandeoBarra, cumplePandeo } from './foso.js';
export { pandeoBarra };

/**
 * Codales de una pantalla corrida.
 * @param {object} R   resultado del cálculo
 * @param {object} cfg m.codal: luz, sep (0 = automática), perfil, fy, sepMax
 */
export function calcularCodales(R, cfg) {
  const apoyos = (R.apoyosProyecto || []).filter(a => a.tipo !== 'anclaje');
  if (!apoyos.length) return null;

  const luz = Math.max(+cfg.luz || 0, 0.5);
  const fy = +cfg.fy || 275;
  const gM = +((R.modelo && R.modelo.acero && R.modelo.acero.gM)) || 1.05;
  const sadm = fy / gM;
  const sepMax = Math.min(Math.max(+cfg.sepMax || 6, 1), 12);
  /* GT2-24: la separación impuesta se verifica tal cual; si pasa de la máxima admitida, el
     nivel no cumple y se dice (antes se reducía a la máxima sin avisar) */
  const sepFija = +cfg.sep > 0 ? +cfg.sep : 0;
  const sepExcede = sepFija > sepMax + 1e-9;
  /* Tope de esbeltez: una barra con λ de 200 y pico cumple en el papel pero
     no se monta en obra, que se pandea al mirarla. 150 es lo corriente en
     barras principales comprimidas. */
  const lambdaMax = Math.max(+cfg.lambdaMax || 150, 50);
  const Lm = +R.inp.Lm || 0;
  const avisos = [];
  if (!(+cfg.luz > 0)) avisos.push('Sin ancho de excavación se ha tomado 0,5 m de luz: '
    + 'indícalo en el paso de apoyos para que el pandeo signifique algo.');

  const impuesto = cfg.perfil ? vigaPorNombre(cfg.perfil) : null;
  if (cfg.perfil && !impuesto) avisos.push(`El perfil «${cfg.perfil}» no figura en el `
    + 'catálogo de vigas; se ha elegido automáticamente.');

  const niveles = apoyos.map((a, i) => {
    const Rh = Math.max(a.R, 0);                         // kN por metro de muro
    /* Para cada sección, la separación máxima que admite su pandeo y el
       acero que eso deja por metro de muro. */
    const opciones = (impuesto ? [impuesto] : VIGAS).map(v => {
      const p = pandeoBarra(v, luz, sadm, fy);
      if (!p) return null;
      const sMax = Rh > 0.01 ? p.NbRdEf / Rh : sepMax;
      const sep = sepFija || Math.min(sMax, sepMax);
      if (sep < 0.99) return null;                       // menos de un metro no es practicable
      if (!impuesto && p.lambda > lambdaMax) return null;  // demasiado esbelto para montarlo
      return { v, p, sep, N: Rh * sep,
               cumple: cumplePandeo(Rh * sep, p),
               kgm: v.kg * luz / sep };                  // kg de codal por metro de muro
    }).filter(Boolean);

    const aptas = opciones.filter(x => x.cumple).sort((a, b) => a.kgm - b.kgm);
    const el = aptas[0] || opciones.sort((a, b) => b.p.NbRdEf - a.p.NbRdEf)[0] || null;
    if (!el) {
      avisos.push('Nivel ' + (i + 1) + ': ningún perfil del catálogo cruza '
        + luz.toFixed(2).replace('.', ',') + ' m con esa carga; hay que apear el codal '
        + 'a media luz o ir a celosía.');
      return { z: a.z, Rh, luz, nula: true };
    }
    if (!el.cumple) avisos.push('Nivel ' + (i + 1) + (el.p.usoM >= 1
      ? ': el perfil no aguanta ni su peso propio con ' + luz.toFixed(2).replace('.', ',') + ' m de luz (Mpp/MRd = '
        + el.p.usoM.toFixed(2).replace('.', ',') + ').'
      : ': con la separación impuesta ningún perfil aguanta; se muestra el mayor, que no cumple.'));
    if (sepExcede) avisos.push('Nivel ' + (i + 1) + ': la separación impuesta, ' + sepFija.toFixed(2).replace('.', ',')
      + ' m, pasa de la máxima admitida, ' + sepMax.toFixed(2).replace('.', ',') + ' m.');
    if (impuesto && el.p.lambda > lambdaMax) avisos.push('Nivel ' + (i + 1) + ': el perfil '
      + 'impuesto queda con esbeltez ' + Math.round(el.p.lambda) + ', por encima de '
      + lambdaMax + '; en obra no es montable.');
    return {
      z: a.z, Rh, luz, perfil: el.v, sep: el.sep, porMetro: 1 / el.sep,
      N: el.N, NbRd: el.p.NbRd, NbRdEf: el.p.NbRdEf, Mpp: el.p.Mpp, usoM: el.p.usoM,
      chi: el.p.chi, lambdaBarra: el.p.lambdaBarra,
      i: el.p.i, aprov: el.N / Math.max(el.p.NbRdEf, 1e-9), cumple: el.cumple && !sepExcede,
      cumplePandeo: el.cumple, sepExcede, sepMax,
      kgm: el.kgm, n: Lm > 0 ? Math.floor(Lm / el.sep) + 1 : null,
      kgTot: Lm > 0 ? (Math.floor(Lm / el.sep) + 1) * luz * el.v.kg : null,
      automatica: !sepFija,
    };
  });

  const utiles = niveles.filter(x => !x.nula);
  return {
    niveles, luz, fy, sadm, lambdaMax,
    /* GT2-22: un nivel sin codal posible no se descarta: el conjunto no cumple */
    cumple: niveles.length > 0 && niveles.every(x => !x.nula && x.cumple),
    kgm: utiles.reduce((s, x) => s + x.kgm, 0),
    kgTot: utiles.reduce((s, x) => s + (x.kgTot || 0), 0),
    avisos,
  };
}
