/* ============================================================
   HINCA Suite · Modelo geotécnico · Tablas leídas por columnas
   ------------------------------------------------------------
   Los valores que un geotécnico propone para calcular casi
   siempre van en una tabla, y en las tablas lo que dice qué es
   cada número no está en su renglón sino ENCIMA: la cabecera de
   su columna, partida a veces en cuatro o cinco líneas
   («Peso / específico / natural / (kN/m3)»). Aquí se lee una
   tabla como la leería una persona: se buscan las filas de datos,
   se agrupan sus celdas en columnas por su posición, y a cada
   columna se le apila lo que tiene encima hasta el título.

   Salen dos tipos de tabla útiles:

   · con una FILA POR UNIDAD: una celda dice de qué unidad es la
     fila («18,0 | 0 | 24 | UG-0», con la unidad al principio o al
     final);
   · de UNA SOLA UNIDAD: una o dos filas de datos sin código, que
     son de la unidad en cuya sección está la tabla.

   Las tablas de resultados de ensayos —una fila por muestra, con
   su sondeo y su profundidad, y luego máximo, mínimo y media— se
   reconocen y se dejan: son datos de laboratorio, no valores para
   calcular.
   ============================================================ */
import { normalizar } from './rasgos.js';
import { leerValor, numerosDe } from './valores.js';
import { claveUnidad } from './columnas.js';

/** El parámetro que nombra la cabecera de una columna, o null. */
export function campoDeCabecera(texto) {
  const n = normalizar(texto);
  if (!n) return null;
  /* columnas que hablan de otra cosa aunque nombren un parámetro: «Asiento
     máximo · terrenos sin cohesión», «Presión de hinchamiento», «Módulo» */
  if (/asiento|admisible|hundimiento|tension|\bcarga|modulo|presion|balasto|permeabilidad|indice|limite|humedad|contenido|plasticidad|granulometr|poisson|fuste|\bpunta\b|sin cohesion|coeficiente|rozamiento lateral|rozamiento negativo|friccion lateral/.test(n)) return null;
  if (/\b(potencia|espesor)\b/.test(n)) return 'espesor';
  if (/densidad|peso|gamma/.test(n)) {
    /* ni la densidad seca, ni la de las partículas, ni la relativa son la del terreno */
    if (/\bseca\b|particulas|solidos|relativa|maxima|proctor|\bseco\b/.test(n)) return null;
    if (/sumergid/.test(n)) return 'gsum';
    if (/saturad/.test(n)) return 'gs';
    if (/densidad|peso (especifico|unitario|volumetrico|aparente)|\bpeso\b|gamma/.test(n)) return 'g';
  }
  if (/sin drenaje|no drenad|\bsu\b|\bcu\b|corte sin/.test(n)) return 'cu';
  if (/cohesion/.test(n) && /\btotal(es)?\b/.test(n)) return 'cu';
  if (/rozamien|friccion|\bfricc|\bphi\b/.test(n)) return /\btotal(es)?\b|sin drenaje/.test(n) ? null : 'phi';
  if (/cohesion/.test(n)) return 'c';
  if (/compresion (simple|no confinada)|\bqu\b|\brcs\b/.test(n)) return 'qu';
  /* el golpeo del SPT; el de un penetrómetro dinámico (DPSH, N20) es otra cosa */
  if (/dpsh|\bn\s*20\b|penetracion dinamica|borros|\bdpl\b/.test(n)) return null;
  if (/n\s*spt|\bspt\b|\bn\s*30\b|\bn30\b|golpeo|penetracion estandar/.test(n)) return 'N';
  /* cabeceras de solo símbolo y unidad (la letra griega se pierde a menudo al
     sacar el texto del PDF): «c´ kPa», «cu kPa», «’ º» */
  const s = String(texto).trim();
  if (/^(c\s*u|s\s*u)\b/i.test(s)) return 'cu';
  if (/^c\s*[´'’]/i.test(s) || /^c\s*\(?\s*kpa\b/i.test(s)) return 'c';
  if (/^[φϕ]/.test(s) || /^[’'´]?\s*\(?\s*[º°]\s*\)?$/.test(s)) return 'phi';
  if (/^[γ]/.test(s)) return /sat/i.test(s) ? 'gs' : 'g';
  /* «(efectivas) (º)», «(efectivas) (kPa)»: la palabra se fue a otra columna */
  if (/\(\s*[º°]\s*\)/.test(s) && !/inclinaci|talud|pendiente/.test(n)) return 'phi';
  if (/efectiv/.test(n) && /k\s*pa|kn\s*\/\s*m\s*2|k[pg]\s*\/\s*cm|t\s*\/\s*m\s*2/i.test(s)) return 'c';
  /* «específi. natural (kN/m3)»: la unidad basta para saber que es un peso */
  if (/k\s*n\s*\/\s*m\s*[3³]|\bt\s*\/\s*m\s*[3³]|g\s*r?\s*\/\s*cm\s*[3³]/i.test(s)) return 'g';
  return null;
}

const NUM = /^[<>≤≥~±]?\s*\(?\d+(?:[.,]\d+)?(?:\s*\(?[\d*]\)?)?\s*(?:[-–]\s*\d+(?:[.,]\d+)?(?:\s*\(\d\))?)?\s*\)?$/;
const VACIO = /^\s*(--+|—|–|-|n\.?\s*p\.?|np|nc)\s*$/i;
/* «3)» o «2)» son el final de «(kN/m3)» partido en dos renglones, no cifras */
const esNumero = t => {
  const s = String(t).trim();
  if ((s.match(/\(/g) || []).length !== (s.match(/\)/g) || []).length) return false;
  return NUM.test(s.replace(/\s+/g, ' ')) || /^rechazo$/i.test(s);
};
const ROMANO = /^\s*(I{1,3}|IV|VI{0,3}|IX|X|Il|ll|lI)\s*$/;
const ROM = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 };
const claveRomana = t => { const r = String(t).trim().replace(/l/g, 'I'); return ROM[r] ? String(ROM[r]) : null; };
const esVacio = t => VACIO.test(String(t));
/* «S-3», «SR-01», «SPT-1», «MI-2», «M-4», «TP 3», «C-2»: la fila es de una muestra */
const MUESTRA = /^\s*(S[RDM]?|SPT|MI|MA|M|TP|C|P|CAT|CAL|SC|SM|PE?)\s*-?\s*\d+[A-Z]?\s*$/i;
const ESTADISTICA = /^\s*(n[ºo°]?\s*de\s*datos|m[aá]ximo|m[ií]nimo|media|promedio|desv|n[uú]mero de)/i;

function centro(c) { return (c.x + c.x2) / 2; }

/** ¿Es este renglón una fila de datos? Devuelve sus celdas clasificadas o null. */
function filaDeDatos(r) {
  const cs = r.celdas;
  if (cs.length < 2) return null;
  /* la unidad de la fila: un código en cualquier celda, o un romano solo en la
     primera («I | Arenas y limos | 14,61 | …», con «NIVEL» de cabecera) */
  const clave = cs.find(c => !esNumero(c.t) && claveUnidad(c.t) && c.t.length <= 40)
    || (ROMANO.test(cs[0].t) ? cs[0] : null);
  const nums = cs.filter(c => esNumero(c.t) || esVacio(c.t));
  const otras = cs.filter(c => !nums.includes(c) && c !== clave);
  if (nums.filter(c => esNumero(c.t)).length < (clave ? 1 : 2)) return null;
  /* a lo sumo una celda de texto además de la clave: el código USCS («SC»), el
     nombre del material o el de la fila; más, y es prosa partida */
  if (otras.length > 1 && !(otras.length <= 2 && otras.every(c => c.t.length <= 30))) return null;
  if (nums.length < otras.length + (clave ? 0 : 1)) return null;
  return { r, clave, nums, otras };
}

/**
 * Las tablas de una página.
 * @returns {{pagina:number, desde:number, hasta:number, titulo:string, contexto:string,
 *            tipo:string, columnas:{campo:string, cabecera:string}[],
 *            filas:{i:number, clave:string|null, nombre:string, valores:object, texto:string}[]}[]}
 */
export function tablasDePagina(pagina) {
  const R = pagina.renglones || [];
  const out = [];
  /* una hoja de cálculo de pilotes numera sus capas a su manera («NIVEL 3»
     no es la UG-III): de ahí no se sacan parámetros */
  if (/calculo de la carga de hundimiento|tope estructural/.test(normalizar(R.slice(0, 40).map(r => r.texto).join(' ')))) return out;
  let i = 0;
  while (i < R.length) {
    const f0 = filaDeDatos(R[i]);
    if (!f0) { i++; continue; }
    /* el bloque de filas de datos seguidas (con algún renglón suelto en medio:
       una nota, los trozos de una celda partida en tres líneas) */
    const filas = [{ ...f0, i }];
    let j = i + 1, sueltos = 0;
    while (j < R.length && sueltos <= 2) {
      const f = filaDeDatos(R[j]);
      if (f) { filas.push({ ...f, i: j }); sueltos = 0; }
      else if (R[j].celdas.length <= 2 && R[j].texto.length < 30) sueltos++;
      else break;
      j++;
    }
    const hasta = filas[filas.length - 1].i;
    /* Una celda de varias líneas centra su cifra en vertical y la fila queda
       partida: «Arenas y limos | 14,61» encima de «I | -- | 30 (*)». Las cifras
       del renglón de al lado que caen en una columna libre de la fila son de
       ella. */
    const usados = new Set(filas.map(f => f.i));
    let k = i - 1;
    filas.forEach(f => {
      const h = R[f.i].h || 10;
      for (const q of [f.i - 1, f.i + 1]) {
        if (q < 0 || q >= R.length || usados.has(q) || filaDeDatos(R[q])) continue;
        if (R[q].celdas.length > 3 || Math.abs(R[q].y - R[f.i].y) > 1.8 * h) continue;
        const libres = R[q].celdas.filter(c => esNumero(c.t)
          && !f.r.celdas.some(o => Math.min(o.x2, c.x2) - Math.max(o.x, c.x) > 0));
        if (!libres.length) continue;
        f.nums = [...f.nums, ...libres];
        usados.add(q);
        if (q === k && f === filas[0]) k--;
      }
    });
    /* la cabecera: hacia arriba hasta el título, una frase o nueve renglones */
    const cab = [];
    let titulo = '', contexto = '';
    for (let q = k, n = 0; q >= 0 && n < 10; q--, n++) {
      const t = R[q].texto;
      const nq = normalizar(t);
      if (/^\s*(tabla|cuadro|table)\s*(n[ºo°.]*\s*)?\d/i.test(t) || /^-?\s*cuadro\./i.test(t)) { titulo = t; break; }
      const prosa = R[q].celdas.length === 1 && t.length > 55 && /\s\S+\s\S+\s/.test(t);
      /* «Tipo de pilote | - | Hormigonado in situ»: un par etiqueta-valor de
         la parte de arriba de la tabla, no un trozo de cabecera */
      const cq = R[q].celdas;
      const parEtiquetaValor = cq.length >= 2 && cq.length <= 3 && cq[0].t.length >= 15
        && cq[cq.length - 1].t.trim().split(/\s+/).length >= 2 && !campoDeCabecera(cq[cq.length - 1].t);
      if (prosa || parEtiquetaValor || filaDeDatos(R[q])) { contexto = t; break; }
      /* una frase que acaba en punto o dos puntos («…los siguientes:»); no un
         renglón de cabecera con abreviaturas («rozamien. | rozamien.») */
      if (cq.length <= 2 && /[.:]$/.test(t.trim()) && t.length > 40) { contexto = t; break; }
      cab.unshift(R[q]);
      if (nq.length > 140) break;
    }
    /* lo que se dice justo antes o justo después da el sentido de la tabla */
    const ini = Math.max(0, k - cab.length - 4);
    const alrededor = [titulo, contexto, ...R.slice(ini, Math.max(ini, k - cab.length + 1)).map(x => x.texto),
                       ...R.slice(hasta + 1, hasta + 3).map(x => x.texto)].join(' ');
    out.push(armar(pagina, filas, cab, titulo, contexto, alrededor, i, hasta));
    i = hasta + 1;
  }
  return out.filter(Boolean);
}

function armar(pagina, filas, cab, titulo, contexto, alrededor, desde, hasta) {
  /* Los ejes de un gráfico («0 | 10 | 15» sobre «Figura 11.- N30 respecto a la
     profundidad») también son filas de cifras. No se leen, y se marcan para
     que nadie más las lea: del rótulo del eje («SPT vs Prof.», «N30») al pie. */
  const R = pagina.renglones;
  const n = normalizar(alrededor);
  let pie = -1;
  for (let q = hasta + 1; q < Math.min(R.length, hasta + 16); q++) {
    if (/^\s*(figura|gr[aá]fico|fig\.)\s/i.test(R[q].texto)) { pie = q; break; }
    if (R[q].texto.length > 14) break;
  }
  const ejeCero = filas.length === 1 && !filas[0].clave && !filas[0].otras.length && /^\s*0(?:[.,]0+)?\s*$/.test(filas[0].nums[0].t);
  if (!titulo && (pie >= 0 || ejeCero || /\bfigura\b|\bgrafico\b|\bvs\.?\s*prof/.test(n))) {
    let ini = desde;
    while (ini > 0 && desde - ini < 3 && R[ini - 1].texto.length <= 20) ini--;
    const fin = pie >= 0 ? pie : hasta;
    return { figura: true, pagina: pagina.n, desde, hasta, filas: [], saltar: Array.from({ length: fin - ini + 1 }, (_, q) => ini + q) };
  }
  /* las unidades en columnas («Parámetros | H1 | H2») son cosa de otro lector */
  if (cab.some(r => r.celdas.filter(c => claveUnidad(c.t)).length >= 2)) return null;
  /* filas de muestras o de estadísticas, una cabecera con sondeo y profundidad
     o un título de ensayos: tabla de resultados de ensayo */
  const textoCab = normalizar(cab.map(r => r.texto).join(' '));
  const ensayo = filas.some(f => f.r.celdas.slice(0, 2).some(c => MUESTRA.test(c.t))
    || ESTADISTICA.test(f.r.celdas[0].t))
    || (!filas.some(f => f.clave) && /\bsondeo\b|\bprof\b|profundidad|muestra|\bcota\b/.test(textoCab))
    || (/\b(ensayos?|resultados)\b/.test(normalizar(titulo)) && !/parametro/.test(normalizar(titulo)))
    /* «TABLA 14. Niveles considerados SM-01»: la tabla es de una prueba concreta */
    || /\b(S[RMDP]?|P|DPSH|C)\s*-\s*\d+/.test(titulo)
    || filas.some(f => f.otras.some(c => /ensayo|\bcota\b|piezom|profundidad|sondeo|muestra/i.test(c.t)));
  let tipo = 'tabla';
  if (ensayo) tipo = 'ensayos';
  else if (/contencion|empujes?|muros?\b|pantalla|entibaci|tablestaca/.test(n)) tipo = 'contencion';
  else if (/punta y fuste|pilote/.test(n)) tipo = 'pilotes';
  else if (/recomendad|caracteristic|de calculo|de diseno|adoptad|representativ|propuest|modelo geotecnico|considerad/.test(n)) tipo = 'recomendado';
  if (tipo === 'ensayos') return null;

  /* columnas: las celdas de las filas, agrupadas por posición */
  const cols = [];
  filas.forEach(f => [...f.nums, ...(f.clave ? [f.clave] : []), ...f.otras].forEach(c => {
    const xc = centro(c);
    let col = cols.find(k => xc >= k.x - 6 && xc <= k.x2 + 6) || cols.find(k => Math.abs(centro(k) - xc) < 14);
    if (!col) { col = { x: c.x, x2: c.x2, celdas: [] }; cols.push(col); }
    col.x = Math.min(col.x, c.x); col.x2 = Math.max(col.x2, c.x2);
    col.celdas.push({ f, c });
  }));
  cols.sort((a, b) => a.x - b.x);
  /* a cada columna, lo que tiene encima: una celda de cabecera es de la
     columna con la que más solapa; si abarca varias (un rótulo de grupo),
     de todas */
  cols.forEach(k => { k.cab = []; });
  cab.forEach(rc => rc.celdas.forEach(c => {
    const sol = cols.map(k => Math.max(0, Math.min(c.x2, k.x2 + 4) - Math.max(c.x, k.x - 4)));
    const tocan = sol.filter(s => s > 0).length;
    if (!tocan) {
      /* sin solape: a la columna más cercana, si está cerca */
      let mejor = null, d = Infinity;
      cols.forEach(k => { const dd = Math.abs(centro(k) - centro(c)); if (dd < d) { d = dd; mejor = k; } });
      if (mejor && d < Math.max(20, (mejor.x2 - mejor.x) * 1.2)) mejor.cab.push(c.t);
      return;
    }
    const ancho = c.x2 - c.x;
    if (tocan > 1 && ancho > 1.6 * Math.max(...cols.filter((k, ix) => sol[ix] > 0).map(k => k.x2 - k.x))) {
      cols.forEach((k, ix) => { if (sol[ix] > 0) k.cab.push(c.t); });
    } else {
      cols[sol.indexOf(Math.max(...sol))].cab.push(c.t);
    }
  }));
  cols.forEach(k => {
    k.cabecera = k.cab.join(' ').replace(/\s+/g, ' ').trim();
    k.esClave = k.celdas.every(({ f, c }) => f.clave === c);
    k.campo = k.esClave ? null : campoDeCabecera(k.cabecera);
  });
  const conCampo = cols.filter(k => k.campo);
  if (!conCampo.length) return null;

  const salida = filas.map(f => {
    const valores = {};
    cols.filter(k => k.campo).forEach(k => {
      const e = k.celdas.find(x => x.f === f);
      if (!e || esVacio(e.c.t)) return;
      if (k.campo === 'espesor') {
        const { nums } = numerosDe(e.c.t);
        if (nums.length && nums[0] > 0 && nums[0] < 80) valores.espesor = { v: nums[0], crudo: e.c.t };
        return;
      }
      const campo = k.campo;
      const v = leerValor(campo, e.c.t, k.cabecera);
      if (!v) return;
      if (k.campo === 'gsum') {
        /* la densidad sumergida es γ′: la saturada es γ′ + γw */
        const gs = Math.round((v.v + 9.81) * 100) / 100;
        if (gs >= 14 && gs <= 28 && !valores.gs) valores.gs = { ...v, v: gs, criterio: `γsat = γ′ + γw (γ′ = ${String(v.v).replace('.', ',')})` };
        return;
      }
      if (!valores[campo]) valores[campo] = v;
    });
    return { i: f.i, clave: f.clave ? (claveUnidad(f.clave.t) || claveRomana(f.clave.t)) : null,
             nombre: f.otras.map(c => c.t).join(' '), valores, texto: f.r.texto };
  }).filter(x => Object.keys(x.valores).length);
  if (!salida.length) return null;
  return { pagina: pagina.n, desde, hasta, titulo, contexto, tipo,
           columnas: cols.map(k => ({ campo: k.campo, cabecera: k.cabecera, clave: k.esClave })),
           filas: salida, cabeceras: cab.map(r => r.texto) };
}
