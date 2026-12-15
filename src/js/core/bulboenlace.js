/* ============================================================
   GeoTrack · Enlace con GeoTrack Bulbo
   ------------------------------------------------------------
   GeoTrack Bulbo es la aplicación aparte que calcula la
   adherencia del bulbo con el terreno según la Guía para el
   diseño y la ejecución de anclajes al terreno en obras de
   carretera (DGC, 2001), apartado 3.2.2.2. Se intercambian
   archivos .bulbo (formato «geotrack-bulbo», versión 2):

   1 · GeoTrack → Bulbo: cada tirante del proyecto es un anclaje,
       con su carga nominal, sus cordones, el diámetro, la
       geometría y un tramo de bulbo por estrato atravesado,
       marcado con el estrato de GeoTrack del que sale (índice,
       nombre y huella).
   2 · Bulbo → GeoTrack: Bulbo guarda en la sección «enlace» la
       adherencia admisible de cada tramo marcado y el F3 del
       anclaje. GeoTrack toma τ = a_adm·F3 como rozamiento límite
       de ese estrato (y lo vuelve a minorar con su F_R, que es
       el mismo F3 de la Guía: el arrancamiento coincide con el de
       Bulbo). Si el estrato ha cambiado desde que se exportó (no
       coincide la huella), no se toca y se avisa.
   ============================================================ */
import { tramosEntre, CORDON, huellaEstrato, conBulbo } from './anclaje.js';
export { huellaEstrato, conBulbo };

export const FORMATO_BULBO = 'geotrack-bulbo';
export const VERSION_BULBO = 2;

const r4 = x => Math.round(x * 1e4) / 1e4;
const num = x => (Number.isFinite(+x) ? +x : null);


/* Tensión vertical efectiva a la profundidad z (kPa), con el nivel freático del trasdós. */
function sigmaV(estratos, z, nf) {
  let a = 0, s = 0;
  for (const [k, L] of estratos.entries()) {
    const b = k === estratos.length - 1 ? Infinity : a + (+L.e || 0);
    const hi = Math.min(b, z);
    if (hi > a) {
      const seco = Math.max(0, Math.min(hi, nf) - a), sum = Math.max(0, hi - Math.max(a, nf));
      s += seco * (+L.g || 18) + sum * Math.max((+L.gs || 20) - 9.81, 0);
    }
    if (b >= z) break;
    a = b;
  }
  return s;
}

/* Un tramo de bulbo de Bulbo a partir del estrato de GeoTrack. */
function tramoDe(L, i, l, zMedio, estratos, nf) {
  const coh = L.dr === 'coh';
  return {
    nom: String(L.n || 'Estrato ' + (i + 1)).slice(0, 80), l: r4(l),
    terreno: coh ? 'arcillas' : 'arenas',
    entrada: coh ? 'qu' : 'N',
    valor: coh ? r4(2 * (+L.cu || 0) / 1000) : num(L.N),   // q_u ≈ 2·c_u (MPa); N del SPT
    metodo: 'abaco',
    c: +L.c || 0, phi: +L.phi || 0, sv: Math.round(sigmaV(estratos, zMedio, nf)),
    ensayo: null, valorRoca: null,
    estrato: { i, n: String(L.n || '').slice(0, 120), huella: huellaEstrato(L) },
  };
}

/**
 * El documento .bulbo con los tirantes de un cálculo de pantalla.
 * @param {object} R  resultado de calcular() con R.tirantes
 * @param {object} m  modelo (para la obra y el agua)
 * @param {string} version versión de GeoTrack
 */
export function exportarBulbo(R, m, version = '') {
  const T = R && R.tirantes;
  if (!T || !T.lista || !T.lista.length) throw new Error('El proyecto no tiene tirantes que exportar.');
  const estratos = R.estratosCar || R.estratos || m.estratos || [];
  const nf = m.agua && !m.agua.sinAgua && Number.isFinite(+m.agua.nfT) ? +m.agua.nfT : 1e6;
  const obra = String((m.obra && m.obra.obra) || '').slice(0, 200);
  const anclajes = T.lista.map((t, k) => {
    const sinB = Math.sin(t.beta * Math.PI / 180);
    /* los tramos del bulbo por estrato, con su longitud medida a lo largo del bulbo */
    let tramos;
    if (sinB > 1e-9) tramos = tramosEntre(estratos, t.z1, t.z2).map(x => tramoDe(x.L, x.i, x.l / sinB, (x.z1 + x.z2) / 2, estratos, nf));
    else {
      const x = tramosEntre(estratos, t.z1, t.z1 + 1e-6)[0];
      tramos = x ? [tramoDe(x.L, x.i, t.Lb, t.z1, estratos, nf)] : [];
    }
    return {
      obra, ref: 'Tirante ' + (k + 1) + ' · z ' + String(r4(t.z)).replace('.', ',') + ' m', autor: '', notas: '',
      tipo: t.situacion === 'permanente' ? 'permanente' : 'provisional',
      PN: r4(t.PN),
      tirante: { clase: 'c06', n: t.nCord, A1: CORDON.A, fpk: CORDON.fpk, fyk: CORDON.fp01k },
      fck: 25, DN: r4(t.dp), iny: 'IR', pIny: 1.0,
      tramos,
      geo: { z: r4(t.z), beta: r4(t.beta), sh: r4(t.sh), Lw: r4(t.Lw), Lb: r4(t.Lb), z1: r4(t.z1), z2: r4(t.z2), tau: r4(t.tau) },
    };
  });
  return {
    formato: FORMATO_BULBO, version: VERSION_BULBO,
    origen: { app: ('GeoTrack ' + version).trim().slice(0, 40), fecha: new Date().toISOString().slice(0, 10), obra },
    anclajes,
  };
}

/**
 * Lee la sección «enlace» de un .bulbo y la cruza con los estratos del proyecto.
 * Devuelve, por estrato, el τ que se le pondría y los avisos; no cambia nada.
 */
export function leerEnlaceBulbo(texto, estratos) {
  let d;
  try { d = JSON.parse(texto); } catch { throw new Error('El archivo está dañado: no es JSON.'); }
  if (!d || typeof d !== 'object' || d.formato !== FORMATO_BULBO) throw new Error('El archivo no es de GeoTrack Bulbo.');
  if (!(+d.version >= 2)) throw new Error('El archivo es de la versión 1 de GeoTrack Bulbo: no trae el enlace con GeoTrack.');
  const tramos = d.enlace && Array.isArray(d.enlace.tramos) ? d.enlace.tramos : null;
  if (!tramos) throw new Error('El archivo no trae resultados para GeoTrack: ábrelo en GeoTrack Bulbo, calcula y guárdalo.');
  const avisos = [], porEstrato = new Map();
  for (const x of tramos.slice(0, 500)) {
    const e = x && x.estrato, i = e && Number.isInteger(+e.i) ? +e.i : -1, L = estratos[i];
    const quien = String((x && x.ref) || 'anclaje').slice(0, 80);
    if (!L) { avisos.push(`${quien}: el estrato ${i + 1} ya no existe en el proyecto.`); continue; }
    if (String(e.huella || '') !== huellaEstrato(L)) {
      avisos.push(`${quien}: el estrato ${i + 1} (${L.n}) ha cambiado desde que se exportó; no se toca. Vuelve a exportar los tirantes.`); continue;
    }
    const aAdm = +x.aAdm, F3 = +x.F3;
    if (!(aAdm > 0) || !(F3 > 0)) { avisos.push(`${quien}: GeoTrack Bulbo no da adherencia para el estrato ${i + 1} (${L.n}).`); continue; }
    const tau = aAdm * F3 * 1000;                                   // MPa → kPa, rozamiento límite equivalente
    const p = porEstrato.get(i);
    if (!p) porEstrato.set(i, { i, n: L.n, tau, refs: [quien], tipos: [x.tipo] });
    else {
      if (Math.abs(p.tau - tau) > 1e-6) avisos.push(`Estrato ${i + 1} (${L.n}): los anclajes dan adherencias distintas; se toma la menor.`);
      p.tau = Math.min(p.tau, tau); p.refs.push(quien); p.tipos.push(x.tipo);
    }
  }
  const fecha = String((d.enlace && d.enlace.fecha) || '').slice(0, 10);
  return { cambios: [...porEstrato.values()].map(c => ({ ...c, tau: r4(c.tau) })), avisos, fecha };
}

/** Pone en los estratos el τ leído (y su origen). Devuelve cuántos ha cambiado. */
export function aplicarEnlaceBulbo(estratos, lectura) {
  for (const c of lectura.cambios) {
    const L = estratos[c.i];
    if (!L) continue;
    L.tauBulbo = c.tau;
    L.tauBulboHuella = huellaEstrato(L);
    L.tauBulboOrigen = 'GeoTrack Bulbo' + (lectura.fecha ? ' ' + lectura.fecha : '');
  }
  return lectura.cambios.length;
}

/** Quita la adherencia de Bulbo de todos los estratos: vuelve el valor presuntivo. */
export function quitarEnlaceBulbo(estratos) {
  let n = 0;
  for (const L of estratos || []) if (L && ('tauBulbo' in L)) { delete L.tauBulbo; delete L.tauBulboOrigen; delete L.tauBulboHuella; n++; }
  return n;
}
