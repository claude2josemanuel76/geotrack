/* ============================================================
   Enlace con GeoTrack Bulbo
   ------------------------------------------------------------
   GeoTrack Bulbo es una aplicación aparte que calcula la
   adherencia del bulbo con el terreno según la Guía de anclajes
   al terreno en obras de carretera (DGC, 2001). El enlace va en
   los dos sentidos, siempre por archivo .bulbo:

   1 · GeoTrack → Bulbo: los tirantes calculados (carga nominal,
       cordones, diámetro, inclinación y el bulbo partido por los
       estratos que atraviesa, con N, cu, c′, φ′ y σ′v).
   2 · Bulbo → GeoTrack: la adherencia admisible de cada estrato.
       GeoTrack la guarda en el estrato como rozamiento límite
       equivalente, τ = a_adm · F3, porque él mismo la vuelve a
       dividir por F_R (= F3 de la Guía) al dimensionar el bulbo.

   Cada adherencia importada lleva la huella del estrato (tipo, N,
   cu, c′, φ′): si después se cambia el estrato, deja de usarse y
   vuelve el valor presuntivo, sin arrastrar un dato que ya no le
   corresponde.
   ============================================================ */
export const FORMATO_BULBO = 'geotrack-bulbo';
export const VERSION_BULBO = 2;
const GW = 9.81;

/** Lo que identifica a un estrato a efectos de su adherencia. */
export function huellaEstrato(s) {
  const r = v => (isFinite(+v) ? Math.round(+v * 1000) / 1000 : 0);
  return [s.dr === 'coh' ? 'coh' : 'gran', r(s.N), r(s.cu), r(s.c), r(s.phi)].join('|');
}

/** Rozamiento límite del estrato que viene de GeoTrack Bulbo (kPa), o null si no hay o ya no vale. */
export function tauBulbo(s) {
  const b = s && s.bulbo;
  if (!b || !(+b.tau > 0)) return null;
  return b.huella === huellaEstrato(s) ? +b.tau : null;
}

/** Tramos de estrato entre dos profundidades: [{i, s, dz}] */
function tramosEstratos(estratos, z1, z2) {
  const out = []; let a = 0;
  estratos.forEach((s, i) => {
    const b = a + (+s.e || 0);
    const ult = i === estratos.length - 1;
    const lo = Math.max(a, z1), hi = ult ? z2 : Math.min(b, z2);
    if (hi - lo > 1e-9) out.push({ i, s, z1: lo, z2: hi });
    a = b;
  });
  return out;
}

/** Tensión vertical efectiva (kPa) a la profundidad z, con el nivel freático a nf. */
export function sigmaV(estratos, z, nf) {
  let s = 0, a = 0;
  estratos.forEach((E, i) => {
    const b = i === estratos.length - 1 ? Math.max(a + (+E.e || 0), z) : a + (+E.e || 0);
    const hi = Math.min(b, z);
    if (hi > a) {
      const seco = Math.max(0, Math.min(hi, nf) - a), sat = (hi - a) - seco;
      s += seco * (+E.g || 0) + sat * ((+E.gs || +E.g || 0) - GW);
    }
    a = b;
  });
  return s;
}

const r3 = v => Math.round(v * 1000) / 1000;

/**
 * Documento .bulbo con los tirantes de un cálculo de pantalla.
 * @param {object} m  proyecto de GeoTrack (módulo de pantallas)
 * @param {object} R  resultado del cálculo (R.tirantes)
 */
export function exportarABulbo(m, R) {
  const lista = R && R.tirantes && R.tirantes.lista;
  if (!lista || !lista.length) throw new Error('El cálculo no tiene tirantes que exportar.');
  const estratos = m.estratos || [];
  const nf = m.agua && isFinite(+m.agua.nfT) ? +m.agua.nfT : Infinity;
  const anclajes = lista.map((t, k) => {
    const sinB = Math.sin(t.beta * Math.PI / 180);
    const z2 = t.z1 + t.Lb * sinB;
    const partes = sinB > 1e-6 ? tramosEstratos(estratos, t.z1, z2)
      : tramosEstratos(estratos, t.z1, t.z1 + 1e-6).map(x => ({ ...x, z2: x.z1 }));
    const tramos = partes.map(x => {
      const coh = x.s.dr === 'coh';
      const l = sinB > 1e-6 ? (x.z2 - x.z1) / sinB : t.Lb;
      return {
        nom: x.s.n || `Estrato ${x.i + 1}`, l: r3(l),
        terreno: coh ? 'arcillas' : 'arenas', entrada: coh ? 'qu' : 'N',
        valor: coh ? r3(2 * (+x.s.cu || 0) / 1000) : (+x.s.N || 0),
        metodo: 'abaco', c: +x.s.c || 0, phi: +x.s.phi || 0,
        sv: Math.round(sigmaV(estratos, (x.z1 + x.z2) / 2, nf) * 10) / 10,
        ensayo: null, valorRoca: null,
        estrato: { i: x.i, n: x.s.n || '', huella: huellaEstrato(x.s) },
      };
    });
    return {
      obra: (m.obra && m.obra.obra) || '', ref: `Tirante ${k + 1} · z = ${t.z.toFixed(2).replace('.', ',')} m`,
      autor: (m.obra && m.obra.redactor) || '',
      notas: 'Importado de GeoTrack. Revisar el procedimiento de inyección (se propone IU, el más prudente), '
        + 'la presión de inyección y el terreno de cada tramo: los cohesivos se leen en el ábaco de arcillas '
        + 'con q_u = 2·c_u y los granulares en el de arenas con N.',
      tipo: t.situacion === 'permanente' ? 'permanente' : 'provisional',
      PN: r3(t.PN),
      tirante: { clase: 'c06', n: t.nCord, A1: 140, fpk: 1860, fyk: 1670 },
      fck: 25, DN: t.dp, iny: 'IU', pIny: 0, tramos,
      geo: { z: t.z, beta: t.beta, sh: t.sh, Lw: r3(t.Lw), Lb: r3(t.Lb), z1: r3(t.z1), z2: r3(z2), tau: r3(t.tau) },
    };
  });
  return {
    formato: FORMATO_BULBO, version: VERSION_BULBO,
    origen: { app: 'GeoTrack', fecha: new Date().toISOString().slice(0, 10), obra: (m.obra && m.obra.obra) || '' },
    anclajes,
  };
}

/**
 * Adherencias por estrato que trae un .bulbo guardado por GeoTrack Bulbo.
 * Solo cuentan los tramos que vinieron de este proyecto (índice, nombre y huella
 * del estrato iguales) y con resultado; si un estrato sale en varios tirantes,
 * se toma el menor.
 * @returns {{lista: {i:number, n:string, tau:number, aAdm:number, metodos:string[], refs:string[]}[], avisos: string[]}}
 */
export function leerAdherenciasBulbo(doc, estratos, situacion) {
  if (!doc || doc.formato !== FORMATO_BULBO) throw new Error('El archivo no es de GeoTrack Bulbo.');
  const en = doc.enlace;
  if (!en || !Array.isArray(en.tramos)) throw new Error('El archivo no trae resultados: ábrelo en GeoTrack Bulbo y guárdalo para que los calcule.');
  const avisos = [], porI = new Map();
  let ajenos = 0;
  for (const t of en.tramos) {
    const e = t.estrato, s = e && estratos[e.i];
    if (!s || s.n !== e.n || huellaEstrato(s) !== e.huella) { ajenos++; continue; }
    if (!(+t.aAdm > 0) || !(+t.F3 > 0)) { avisos.push(`${s.n}: sin adherencia admisible en ${t.ref}.`); continue; }
    if (situacion && t.tipo !== situacion)
      avisos.push(`${t.ref} se calculó como ${t.tipo} y el proyecto es ${situacion}.`);
    const tau = +t.aAdm * 1000 * +t.F3;
    const p = porI.get(e.i);
    if (!p) porI.set(e.i, { i: e.i, n: s.n, tau, aAdm: +t.aAdm, metodos: [t.metodo], refs: [t.ref] });
    else {
      if (tau < p.tau) { p.tau = tau; p.aAdm = +t.aAdm; }
      if (!p.metodos.includes(t.metodo)) p.metodos.push(t.metodo);
      if (!p.refs.includes(t.ref)) p.refs.push(t.ref);
    }
  }
  if (ajenos) avisos.push(`${ajenos} tramo(s) no corresponden a los estratos actuales del proyecto y no se usan.`);
  return { lista: [...porI.values()].sort((a, b) => a.i - b.i), avisos: [...new Set(avisos)] };
}

/** Guarda las adherencias en los estratos (devuelve una copia). */
export function aplicarAdherencias(estratos, lista, archivo = '') {
  const out = estratos.map(s => ({ ...s }));
  for (const x of lista) {
    const s = out[x.i];
    s.bulbo = { tau: Math.round(x.tau * 10) / 10, aAdm: x.aAdm, metodos: x.metodos, refs: x.refs,
                huella: huellaEstrato(s), archivo: String(archivo).slice(0, 200) };
  }
  return out;
}

/** Quita las adherencias de GeoTrack Bulbo de todos los estratos (devuelve una copia). */
export function quitarAdherencias(estratos) {
  return estratos.map(s => { const c = { ...s }; delete c.bulbo; return c; });
}
