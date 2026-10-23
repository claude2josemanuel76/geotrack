/* ============================================================
   HINCA Suite · Modelo geotécnico · El intérprete
   ------------------------------------------------------------
   Junta lo que dicen las piezas y razona como lo haría un
   ingeniero que abre un estudio por primera vez:

   1. El clasificador marca qué es cada renglón: encabezado de
      unidad, parámetro (y cuál), contacto, nivel freático, tramo
      de sondeo, bloque de parámetros recomendados.
   2. Cada parámetro se asigna a la unidad en cuya sección aparece.
      Lo que el informe RECOMIENDA para el cálculo de contenciones
      manda sobre la ficha de caracterización, y la ficha sobre lo
      que se diga de pasada.
   3. Las profundidades salen, por este orden de confianza, de las
      columnas de sondeo, de los tramos escritos y de lo que la
      prosa diga de techos, muros y espesores.
   4. El nivel freático, de las frases que lo sitúan, prefiriendo
      la profundidad medida desde la parcela a la referida a la
      calle, y la más alta si hay varias.

   Todo dato lleva su página y el texto del que sale. Lo que no se
   encuentra se queda en blanco y se dice: nunca se rellena aquí.
   ============================================================ */
import { clasificarDocumento } from './clasificador.js';
import { leerValor, profundidadesDe, numerosDe } from './valores.js';
import { columnasDelDocumento, claveUnidad, esHojaDeSondeo } from './columnas.js';
import { normalizar } from './rasgos.js';
import { rotuloPagina } from './documento.js';
import { tablasDePagina, campoDeCabecera } from './tablas.js';
import { analizarTabla } from '../geotecnico.js';

/* Puerta léxica: el clasificador decide, pero un parámetro tiene que
   nombrarse en el renglón para que se le dé por bueno. */
const LEXICO = {
  g: /densidad|peso (especifico|unitario|volumetrico)|gamma|\bpeso\b/,
  gs: /saturad|gamma ?sat|\bsat\b/,
  phi: /rozamiento|friccion|\bphi\b|\bfi\b/,
  c: /cohesion|\bc\s*'?\s*[=:(]|\bc'/,
  cu: /sin drenaje|no drenada|\bcu\b|\bsu\b|\bc\s*=\s*cu\b/,
  qu: /compresion|\bqu\b|\brcs\b/,
  N: /spt|\bn\s*30\b|\bn30\b|golpe|penetracion estandar/,
};
const CAMPOS = ['g', 'gs', 'phi', 'c', 'cu', 'qu', 'N'];
const ROM = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

const TITULO = /^\s*\d+(?:\.\d+)*\.?-?\s*\|?\s*[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑa-záéíóúñ ]{3,}/;

/* ---------- nombre y comportamiento de una unidad ---------- */
function capitalizar(s) {
  const t = String(s || '').replace(/\s+/g, ' ').trim().replace(/[.:,;]+$/, '');
  if (!t) return '';
  const bajo = t === t.toUpperCase() ? t.toLowerCase() : t;
  return bajo.charAt(0).toUpperCase() + bajo.slice(1);
}

function nombreDeEncabezado(texto, siguientes) {
  let t = String(texto || '').replace(/^\s*[•·\-–➢>]\s*\|?\s*/, '').replace(/\s*\|\s*/g, ' ');
  t = t.replace(/^\s*\d+(?:\.\d+)*\.?-?\s+/, '');
  const m = t.match(/^(?:nivel(?:\s+geot[eé]cnico)?|unidad(?:\s+geot[eé]cnica)?|u\.?\s*g\.?|estrato|capa|horizonte)\s*-?\s*(?:[IVXivx]+|\d+)[a-d]?\b\s*(?:\([^)]*\))?\s*(?:[:.,→\-–]\s*|\s+)(.*)$/i);
  let resto = m ? m[1] : '';
  /* «NIVEL 1 ARENAS: Nivel que alcanza…» → «ARENAS» */
  const dosp = resto.match(/^([^:]{2,70}):/);
  if (dosp) resto = dosp[1];
  else resto = resto.split(/\.\s|\s(?:Nivel|Se trata|Está|Presenta|Su |Este)\b/)[0];
  resto = resto.replace(/^[→\-–:\s]+/, '').trim();
  if (resto.length >= 3 && resto.length <= 90 && !/^\(?UG/i.test(resto)) return capitalizar(resto);
  /* «NIVEL GEOTÉCNICO 2 (UG-II)» y la descripción debajo: «formado por ARENAS LIMOSAS…» */
  for (const s of siguientes || []) {
    const x = s.texto.replace(/\s*\|\s*/g, ' ');
    const f = x.match(/(?:formad[oa]s? por|constituid[oa]s? por|consiste en|compuest[oa]s? por)\s+(?:una?\s+(?:delgada\s+)?(?:capa|conjunto|nivel)\s+de\s+)?(.{4,80}?)(?:\s+de colores?\b|\s+de color\b|,|\.|\s+pertenecientes|\s+con\b|$)/i);
    if (f) return capitalizar(f[1]);
    const mayus = x.match(/\b([A-ZÁÉÍÓÚÑ]{3,}(?:[\s-]+(?:[A-ZÁÉÍÓÚÑ]{2,}|y|Y|EN|CON|DE))*)\b/);
    if (mayus && mayus[1].length >= 5) return capitalizar(mayus[1]);
  }
  return '';
}

const SUELO = /(arcill|arena|grava|limo|marga|relleno|tierra|roca|caliza|calcare|arenisca|conglomerad|yeso|zahorra|fango|bolo|canto|terreno|suelo|aluvial|coluvial|terraza|sustrato|substrato|escoria|ceniza|costra|cubierta|depositos?|facies|lutita|argilita|limolita|pizarra|granito|esquisto|terciari|cuaternari|mioceno|plioceno|meteoriz|penuela)/;
/* una formación nombrada por su edad o su estado: «Terciario. Mioceno. Sano (Ts)» */
const GEOLOGIA = /terciari|cuaternari|mioceno|plioceno|pleistoceno|holoceno|jurasic|cretacic|triasic|meteoriz|penuela|alterad/;
export function pareceSuelo(t) {
  const n = normalizar(t);
  return SUELO.test(n) && (String(t).match(/\d/g) || []).length <= 2 && !/\b(define|siendo|segun|mediante|ensayo|tabla|figura|pagina)\b/.test(n);
}

export function comportamiento(nombre, textoSeccion = '') {
  /* manda el nombre —el primer suelo que nombra—; la sección solo decide si
     el nombre no dice nada (una unidad mixta lleva «(Cohesivo)» y «(Granular)») */
  const n = normalizar(nombre);
  const s = normalizar(textoSeccion);
  const primero = n.match(/(arcill|limo|marga|fango|arena|grava|relleno|zahorra|tierra vegetal|cubierta vegetal|bolo|canto|roca|caliza|arenisca|yeso)/);
  if (primero) return /arcill|limo|marga|fango/.test(primero[1]) ? 'coh' : 'gran';
  if (/\(cohesivo\)|caracter cohesivo|comportamiento cohesivo/.test(s)) return 'coh';
  if (/\(granular\)|marcadamente granular|caracter granular|se considera granular/.test(s)) return 'gran';
  return null;
}

/* ---------- el valor de un renglón ---------- */
/* la celda de unidades de una tabla «parámetro | unidad | valor»; el OCR lee
   el «º» como un cero o una «o» */
const CELDA_UNIDAD = /^\s*(º|°|0|o|-|—|%|m|kn\/m[23³²]|t\/m[23³²]|kp\/cm[2²]|kg\/cm[2²]|kpa|mpa|g\/cm[3³]|gr\/cm[3³])\s*$/i;

function partirEtiquetaValor(r, campo) {
  const re = LEXICO[campo];
  if (r.celdas.length > 1) {
    const iEt = r.celdas.findIndex(c => re.test(normalizar(c.t)));
    if (iEt >= 0) {
      const tras = r.celdas.slice(iEt + 1);
      /* «Ángulo de rozamiento efectivo | 0 | 26»: el 0 es el «º» de la columna
         de unidades; «Densidad del terreno | T/m3 | 1.9»: la unidad va aparte */
      if (tras.length === 2 && CELDA_UNIDAD.test(tras[0].t) && numerosDe(tras[1].t).nums.length) {
        const u = /^\s*(0|o|-|—)\s*$/i.test(tras[0].t) ? '' : ' ' + tras[0].t;
        return { etiqueta: r.celdas[iEt].t + u, valor: tras[1].t + u };
      }
      const valor = tras.map(c => c.t).join(' | ');
      if (/\d/.test(valor) || /^\s*(--|n\.?\s*p)/i.test(valor)) return { etiqueta: r.celdas[iEt].t, valor };
      /* el valor va en la misma celda que la etiqueta: se sigue más abajo */
      return partirEnTexto(r.celdas[iEt].t, re);
    }
  }
  return partirEnTexto(r.texto, re);
}

function partirEnTexto(texto, re) {
  /* se trabaja sobre el texto normalizado: las posiciones del nombre del
     parámetro salen de ahí, y las unidades sobreviven a la normalización */
  const n = normalizar(String(texto).replace(/^\s*[•·\-–➢>]\s*\|?\s*/, ''));
  const m = re.exec(n);
  if (!m) return { etiqueta: '', valor: n };
  /* El valor va detrás del nombre del parámetro, pero no siempre tras los dos
     puntos: «Cohesión (c’) ≤ 0,00 Kp/cm2: se considera granular» lo lleva
     antes. Se toma el primer trozo que tenga cifras de verdad (no un «N30»). */
  const tras = n.slice(m.index + m[0].length);
  const partes = tras.split(/[:=]/);
  let valor = partes.find(p => numerosDe(p).nums.length || /^\s*(--|n\.?\s*p\b)/.test(p));
  /* «…un valor medio representativo de 26 golpes»: la cifra va delante del
     nombre; se toma de lo de antes solo si da un valor medio explícito */
  if (valor === undefined) {
    const antes = numerosDe(n.slice(0, m.index));
    valor = antes.medio !== null ? n.slice(0, m.index) : tras;
  }
  return { etiqueta: n.slice(0, m.index + m[0].length) + ' ' + (partes[0] || ''), valor };
}

/** Todos los parámetros que nombra un renglón de prosa («γ = 19 kN/m³, φ = 28º y c′ = 5 kPa»). */
function variosEnUnRenglon(r) {
  const out = [];
  const t = r.texto;
  const n = normalizar(t);
  const pos = [];
  for (const campo of CAMPOS) {
    const re = new RegExp(LEXICO[campo].source, 'g');
    let m;
    while ((m = re.exec(n))) pos.push({ campo, i: m.index, f: m.index + m[0].length });
  }
  pos.sort((a, b) => a.i - b.i);
  /* «cohesión sin drenaje» no es además una «cohesión» */
  const sueltas = pos.filter((p, k) => !pos.some((q, j) => j !== k && q.i <= p.i && q.f >= p.f && (q.f - q.i) > (p.f - p.i)));
  /* «Densidad aparente: γ = 2,0 t/m3» nombra el mismo parámetro dos veces:
     es una sola mención, y el valor va detrás de la última */
  const limpias = [];
  sueltas.forEach(p => {
    const u = limpias[limpias.length - 1];
    if (u && u.campo === p.campo && !/\d/.test(n.slice(u.f, p.i))) u.f = p.f;
    else limpias.push({ ...p });
  });
  /* se corta sobre el texto normalizado: sus posiciones son las de la búsqueda */
  limpias.forEach((p, k) => {
    const fin = k + 1 < limpias.length ? limpias[k + 1].i : n.length;
    out.push({ campo: p.campo, etiqueta: n.slice(p.i, p.f), valor: n.slice(p.f, fin) });
  });
  return out;
}

/* ---------- profundidades dichas en prosa ---------- */
/* Palabras que, puestas delante de una cota, dicen qué es: el techo de la
   unidad («a partir de 5,40 m»), su muro («hasta 3,20 m», «alcanzan una
   profundidad de 12 a 14 m», «contacto basal… a 2,20 m») o su espesor. */
const CLAVE_TECHO = /(a partir de|desde (?:los?|unos?)?|bajo|por debajo de|techo|aparece[n]?|se (?:localiza|reconoce|identifica|encuentra)[n]?|comienza)\b[^.;]{0,40}$/;
const CLAVE_MURO = /(hasta|alcanza[n]?|llega[n]?|contactos? (?:basal|de muro|inferior|neto)|\bmuro\b|\bbase\b|pasa[n]?|profundidades? (?:entre|de)|oscila[n]?|su base)[^.;]{0,50}$/;
const CLAVE_ESPESOR = /(espesor|potencia)[^.;]{0,40}$/;

export function contactosDeTexto(texto, previo = '') {
  const out = { techo: null, muro: null, espesor: null };
  /* «previo» es el renglón de encima: da contexto («…con excepción del sondeo
     S-1 donde» + «se alcanzan 11,5 metros») pero sus cotas no se cuentan */
  const SEP = '⁣';
  const t = ((previo ? previo + ' ' + SEP + ' ' : '') + String(texto || '')).replace(/\(\s*[SCP]\s*-?\s*\d+[^)]*\)/gi, ' ').replace(/(\d)\s*m\s*\(/g, '$1 m (')
    /* «oscilan entre los 2.90 del sondeo SR-01 hasta los 3.95 del sondeo SR-04»:
       un rango con el nombre del sondeo en medio de cada cota */
    .replace(/entre\s+(?:los\s+)?(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:m\b\.?|metros)?\s*(?:del?\s+(?:sondeo|ensayo|punto|penetr\S*)\s+\S+\s+)?(?:y|hasta|a)\s+(?:los\s+)?(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:m\b\.?|metros)?(?!\s*(?:golpes|kpa|%))/gi, 'entre $1 y $2 m ');
  /* la «m» puede faltar si la cota va justo detrás de «profundidad de» */
  const re = /(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:m\.?\s*)?(?:(?:-|–|y|a)\s*(\d{1,3}(?:[.,]\d{1,2})?))?\s*(?:m\b|m\.|metros|(?=\s+(?:se|de|y|,)\b))/gi;
  const inicio = previo ? t.indexOf(SEP) + 1 : 0;
  let m;
  while ((m = re.exec(t))) {
    if (m.index < inicio) continue;
    const sinM = !/m\b|m\.|metros/i.test(m[0]);
    if (sinM && !/profundidad(?:es)?\s+(?:de|entre)\s*$/i.test(t.slice(Math.max(0, m.index - 30), m.index))) continue;
    const a = parseFloat(m[1].replace(',', '.'));
    const b = m[2] ? parseFloat(m[2].replace(',', '.')) : a;
    if (!(a >= 0 && a < 200) || b < a) continue;
    const v = { v: (a + b) / 2, rango: a !== b ? [a, b] : null };
    const antes = normalizar(t.slice(Math.max(0, m.index - 70), m.index));
    /* «…entre 1 y 4 metros, con excepción del sondeo S-1 donde se alcanzan
       11,5 metros»: lo excepcional no es la cota de la unidad */
    if (/(excepcion|salvo|excepto|exceptuando|puntualmente|localmente)[^.;]{0,60}$/.test(antes)) continue;
    /* ni lo que pasa en un sondeo concreto («el sondeo S-1, donde se alcanzan 7 m») */
    if (/(sondeo|calicata|penetr\w*|punto)\s+\S+[^.;]{0,30}\bdonde\b[^.;]{0,30}$/.test(antes)) continue;
    if (CLAVE_ESPESOR.test(antes)) { if (!out.espesor || v.v > out.espesor.v) out.espesor = v; }
    else if (CLAVE_MURO.test(antes) && !/a partir de[^.;]{0,25}$/.test(antes)) { if (!out.muro) out.muro = v; }
    else if (CLAVE_TECHO.test(antes)) { if (!out.techo) out.techo = v; }
  }
  /* «se extiende desde la superficie hasta…»: el techo es la superficie */
  if (out.techo && out.muro && out.techo.v >= out.muro.v) out.techo = null;
  return out;
}

/* ---------- nivel freático ---------- */
function freaticoDeTexto(texto) {
  const t = String(texto || '');
  const n = normalizar(t);
  if (/no se (ha )?(detectado|cortado|encontrado|alcanzado|observado|localizado)|ausencia de (nivel|agua)|no ha aparecido|no se detecto/.test(n)) {
    return { ninguno: true };
  }
  /* «no es previsible encontrar agua subterránea por encima de los 10 m»: la
     cota es un límite por debajo del cual podría estar, no un nivel medido */
  if (/(no es previsible|no se (espera|prevé|preve)|no cabe esperar|no se ha de esperar)[^.]{0,60}(agua|freatic|nivel)/.test(n)) {
    return { ninguno: true };
  }
  const i = n.search(/freatico|piezometrico|\bn\.?\s*f\.|agua/);
  const re = /-?\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:-\s*(\d{1,3}(?:[.,]\d{1,2})?))?\s*(?:m\b|m\.|metros)/gi;
  let m, mejor = null;
  while ((m = re.exec(t))) {
    const a = parseFloat(m[1].replace(',', '.'));
    const b = m[2] ? parseFloat(m[2].replace(',', '.')) : a;
    if (!(a >= 0 && a < 60)) continue;
    const d = i >= 0 ? (m.index >= i ? m.index - i : (i - m.index) * 3) : m.index;
    if (!mejor || d < mejor.d) mejor = { v: Math.min(a, b), d };
  }
  if (!mejor) return null;
  const respecto = /calle|vial|acera/.test(n) && !/parcela|boca|embocadura|terreno actual|superficie/.test(n) ? 'calle' : 'terreno';
  return { v: mejor.v, respecto };
}

/* ---------- el documento entero ---------- */
/**
 * @param {{paginas:object[]}} doc  renglones por página (geomodelo/documento.js)
 * @param {import('./clasificador.js').Clasificador} modelo
 */
export function interpretarDocumento(doc, modelo, op = {}) {
  const avisos = [];
  const clas = clasificarDocumento(modelo, doc);
  const hojaLog = new Set((doc.paginas || []).filter(esHojaDeSondeo).map(p => p.n));

  /* 1 · recorrido: unidades, contexto y candidatos */
  const unidades = new Map();          // clave → {clave, nombres:[], cand:{campo:[...]}, contactos:[], seccion:''}
  const unidad = k => {
    if (!unidades.has(k)) unidades.set(k, { clave: k, nombres: [], cand: {}, contactos: [], seccion: '', orden: unidades.size });
    return unidades.get(k);
  };
  const freaticos = [];
  let actual = null, recomendado = false, desde = 0, desdeRec = 0, columnasT = null;
  /* la unidad ya vista cuyo nombre —o descripción— más se parece a un texto */
  const raices = s => normalizar(s).split(/[^a-z]+/).filter(w => w.length > 3 && !/^(nivel|unidad|estrato|terreno|colores?|tonos?|condiciones|cimentacion|para|entre)$/.test(w)).map(w => w.slice(0, 5));
  const masParecida = texto => {
    const a = new Set(raices(texto));
    let mejor = null, ms = 0;
    for (const u of unidades.values()) {
      const s = new Set(raices(u.nombres.join(' ') + ' ' + (u.texto || '')));
      const k = [...a].filter(w => s.has(w)).length;
      if (k > ms) { ms = k; mejor = u; }
    }
    return ms >= 1 ? mejor : null;
  };

  const porPagina = new Map();
  clas.forEach(c => { if (!porPagina.has(c.pagina)) porPagina.set(c.pagina, []); porPagina.get(c.pagina).push(c); });
  const textoPagina = new Map((doc.paginas || []).map(p => [p.n, normalizar((p.renglones || []).map(r => r.texto).join(' '))]));

  /* Las tablas leídas por columnas (tablas.js), por el renglón donde empiezan.
     Las filas que una tabla ya ha leído no se vuelven a leer sueltas. */
  const tablasEn = new Map(), filaDeTabla = new Set();
  for (const p of doc.paginas || []) {
    if (hojaLog.has(p.n)) continue;
    for (const t of tablasDePagina(p)) {
      /* un gráfico: sus cifras de los ejes no son de nadie */
      if (t.figura) { t.saltar.forEach(i => filaDeTabla.add(p.n + ':' + i)); continue; }
      tablasEn.set(p.n + ':' + t.desde, t);
      t.filas.forEach(f => filaDeTabla.add(p.n + ':' + f.i));
    }
  }
  /* lo que propone para contenciones manda sobre los parámetros de cálculo
     generales, y estos sobre los de una tabla sin más */
  const PRIORIDAD_TABLA = { contencion: 3.6, recomendado: 3.2, pilotes: 2.9, tabla: 2.6 };
  let recLocal = null;                 // unidad cuya sección trae sus propios «parámetros recomendados»
  const leerTabla = (t, pag) => {
    for (const f of t.filas) {
      let k = f.clave || (unidades.has(f.nombre.trim()) ? f.nombre.trim() : null);
      let prioridad = PRIORIDAD_TABLA[t.tipo] || 2.6;
      if (!k) {
        /* sin código, la tabla es de la unidad en cuya sección está; una de
           pilotes sin unidades no dice de quién es */
        if (!actual || t.tipo === 'pilotes') continue;
        k = actual;
        if (recLocal === actual || unidad(k).recomendada) prioridad = Math.max(prioridad, 3.2);
      }
      /* una fila sin ningún parámetro (solo un espesor) no crea una unidad */
      if (!Object.keys(f.valores).some(c => CAMPOS.includes(c))) continue;
      const u = unidad(k);
      if (f.nombre && pareceSuelo(f.nombre)) u.nombres.push(capitalizar(f.nombre));
      for (const [campo, v] of Object.entries(f.valores)) {
        if (campo === 'espesor' || !CAMPOS.includes(campo)) continue;
        (u.cand[campo] ||= []).push({ ...v, prioridad, pagina: pag,
          texto: (t.titulo ? t.titulo.replace(/\s*\|\s*/g, ' ') + ' · ' : '') + f.texto });
      }
    }
  };
  /* parámetros sueltos fuera de toda sección («Hipótesis de cálculo» con la
     densidad y el rozamiento del terreno de apoyo): se guardan para la
     unidad portante */
  const huerfanos = [];
  let tablaColSondeo = null, colPrior = 2, pasoColumnas = -1e9, unidadesDelSondeo = null;

  let paso = 0;
  for (const [pag, lista] of porPagina) {
    const esLog = hojaLog.has(pag);
    /* Al pasar de página la sección sigue solo si acababa de empezar: una
       ficha de unidad cabe en una hoja, y lo que venga muchas páginas después
       (un cálculo de cimentación con «NSPT» en la fórmula) ya no es suyo. */
    if (actual && paso - desde > 120) actual = null;
    /* una tabla con las unidades en columnas no sigue en la página siguiente
       sin repetir su cabecera */
    columnasT = null;
    for (let j = 0; j < lista.length; j++) {
      const c = lista[j];
      const r = c.r;
      const n = normalizar(r.texto);
      paso++;
      const tab = tablasEn.get(pag + ':' + c.i);
      if (tab) leerTabla(tab, pag);
      if (filaDeTabla.has(pag + ':' + c.i)) continue;
      /* las fórmulas nombran parámetros sin dar ninguno */
      if (/[⋅⎢⎥⎜⎟⎛⎞⎝⎠√∑∫]/.test(r.texto) || /\b(?:q\s*d|q\s*adm|q\s*h|q\s*p|q\s*b|tau\s*f)\s*=/.test(n)
          || /\b[a-z]{1,3}\s*=\s*[\d.,]+\s*[⋅·*×]\s*[a-z]/i.test(r.texto)
          /* «se adopta la siguiente correlación: Nspt = …, qu = Nspt/7,5» */
          || (/correlaci[oó]n|expresi[oó]n|f[oó]rmula/.test(n) && /=/.test(n))) continue;

      /* títulos numerados: cierran la sección en curso… salvo que nombren un
         nivel por su material («3.2.1.- Condiciones de cimentación para el
         nivel de arcillas limo-arenosas»): entonces lo que sigue es de él */
      /* un título es corto y no lleva más cifras que su número: «30. El valor
         medio es 43, aunque…» es una frase partida que empieza por una cifra */
      const esTitulo = TITULO.test(r.texto) && r.texto.length <= 130
        && !/\d/.test(r.texto.replace(/^\s*\d+(?:\.\d+)*\.?-?\s*\|?\s*/, ''));
      if (esTitulo && c.clase !== 'unidad' && !/^\s*[\d.]+-?\s*(nivel|unidad|ug)\b/.test(n)) {
        const delNivel = /(nivel|unidad|estrato|terreno)\s+(de\s+)?(las?\s+|los?\s+)?(arcill|arena|grava|limo|marga|relleno|roca|caliza)/.test(n);
        const u = delNivel ? masParecida(r.texto) : null;
        if (u) { actual = u.clave; desde = paso; columnasT = null; continue; }
        if (!/parametros|geotecnic|caracteriz/.test(n)) { actual = null; recomendado = false; columnasT = null; }
      }

      /* unidades en lista numerada: «1) Rellenos antrópicos: …» */
      const lista1 = r.texto.match(/^\s*(\d{1,2})\)\s+([^:]{3,70}):/);
      if (lista1 && /(arcill|arena|grava|limo|marga|relleno|roca|caliza|terreno|tierra|suelo|nivel)/i.test(lista1[2]) && !esLog) {
        actual = lista1[1]; desde = paso; columnasT = null;
        const u = unidad(actual);
        u.nombres.push(capitalizar(lista1[2]));
        u.texto = (u.texto || '') + ' ' + lista.slice(j, j + 4).map(x => x.r.texto).join(' ');
        const ct = contactosDeTexto(lista.slice(j, j + 4).map(x => x.r.texto).join(' '));
        if (ct.muro || ct.techo || ct.espesor) u.contactos.push({ ...ct, pagina: pag, texto: r.texto });
        continue;
      }
      if (paso - desde > 160) actual = null;
      if (paso - desdeRec > 140) recomendado = false;

      if (c.clase === 'recomendado' && c.p > 0.5) {
        /* «Los parámetros de cálculo propuestos para caracterizar la unidad…»
           dentro de la sección de una unidad: lo que sigue es suyo y es lo
           recomendado. Manda la sección aunque el título de la tabla nombre
           otra unidad: hay informes con el título copiado de tabla en tabla. */
        if (actual && paso - desde < 120) { recLocal = actual; continue; }
        recomendado = true; desdeRec = paso; actual = null; continue;
      }

      /* encabezados con otra forma: la formación por su código —«Suelo
         aluvial (Qa)», «Terciario. Mioceno. Meteorizado (Ta)»— o un romano y
         un guion —«I-Relleno», «II-Limos arcillosos, arenas y conglomerados» */
      if (!esLog && r.celdas.length <= 2) {
        const t1 = r.texto.replace(/\s*\|\s*/g, ' ').trim();
        const mc = t1.length <= 70 && t1.match(/^([A-ZÁÉÍÓÚÑ][^()]{3,60}?)\s*\(([A-Z][a-z0-9]{0,3})\)$/);
        const mr = t1.length <= 90 && t1.match(/^(I{1,3}|IV|VI{0,3}|Il|ll)\s*[-–]\s*([A-ZÁÉÍÓÚÑ][^.;:]{2,80})$/);
        let k = null, nom = '';
        if (mc && (pareceSuelo(mc[1]) || GEOLOGIA.test(normalizar(mc[1])))) { k = mc[2]; nom = mc[1]; }
        else if (mr && pareceSuelo(mr[2])) { const ix = ROM.indexOf(mr[1].replace(/l/g, 'I')); if (ix > 0) { k = String(ix); nom = mr[2]; } }
        if (k) {
          actual = k; desde = paso; columnasT = null;
          const u = unidad(k);
          u.nombres.push(capitalizar(nom.replace(/[.\s]+$/, '')));
          const bloque = lista.slice(j, j + 4).map(x => x.r.texto).join(' ');
          u.texto = (u.texto || '') + ' ' + bloque;
          const ct = contactosDeTexto(bloque);
          if (ct.muro || ct.techo || ct.espesor) u.contactos.push({ ...ct, pagina: pag, texto: r.texto });
          if (recomendado) u.recomendada = true;
          continue;
        }
      }

      /* cabecera de una tabla con las unidades en columnas */
      const claves = r.celdas.map(x => claveUnidad(x.t));
      /* basta con que la mitad de las columnas sean unidades: «RX - TV» o
         «TsBC12 - TERCIARIO» no tienen código reconocible, y sus columnas se
         quedan sin leer, pero las demás sí */
      const nClaves = claves.filter(Boolean).length;
      if (nClaves >= Math.max(2, Math.ceil((r.celdas.length - 1) / 2))) {
        /* una segunda línea de la misma cabecera («nivel 1. ARCILLAS | nivel 3.
           ARENAS…» debajo de «QT3 - NIVEL 1 | QT3 - NIVEL 2 | …») no la sustituye */
        if (columnasT && nClaves <= columnasT.length && paso - pasoColumnas < 12) continue;
        pasoColumnas = paso;
        /* Una tabla por sondeo («Parámetros Geotécnicos ST-1», «… SM-01»): se
           queda la primera. Las de otros puntos dan otro perfil, y un mismo
           «H2» es arena en uno y roca en otro. */
        const encima = lista.slice(Math.max(0, j - 3), j).map(x => x.r.texto).join(' ');
        const ms = encima.match(/(?:par[aá]metros\s+geot[eé]cnicos|sondaje|sondeo)\s+([A-Z]{1,3})\s?-?\s?(\d{1,3})\b/i);
        const sondeoT = ms ? ms[1].toUpperCase() + (+ms[2]) : null;
        if (sondeoT && tablaColSondeo && sondeoT !== tablaColSondeo) { columnasT = null; continue; }
        columnasT = r.celdas.map((x, i) => ({ k: claves[i], x: x.x, x2: x.x2 })).filter(x => x.k);
        if (sondeoT && !tablaColSondeo) unidadesDelSondeo = new Set(columnasT.map(x => x.k));
        if (sondeoT) tablaColSondeo = sondeoT;
        columnasT.forEach(x => unidad(x.k).nombres.push(capitalizar(r.celdas.find(q => claveUnidad(q.t) === x.k).t.replace(/^.*?(?:nivel|ug|unidad)\s*-?\s*\S+\s*/i, ''))));
        /* el cuadro de parámetros PARA EL CÁLCULO manda sobre los de ensayos */
        colPrior = /modelo geotecnico|parametros (geotecnicos )?(de|para el) calculo|valores de calculo|parametros (geotecnicos )?(adoptados|considerados|de diseno|recomendados|representativos)/.test(textoPagina.get(pag) || '') ? 3 : 2;
        continue;
      }
      /* en esa tabla, la fila de potencias: «Potencia | 0 – 24,3 | 24,3 – 32,48» */
      if (columnasT && r.celdas.length >= 2 && /^(potencia|espesor|profundidad|cotas?)\b/.test(normalizar(r.celdas[0].t))) {
        for (const col of columnasT) {
          const cel = r.celdas.slice(1).find(x => Math.min(x.x2, col.x2) - Math.max(x.x, col.x) > 0);
          const m = cel && cel.t.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*[-–]\s*(\d{1,3}(?:[.,]\d{1,2})?)/);
          if (!m) continue;
          const a = parseFloat(m[1].replace(',', '.')), b = parseFloat(m[2].replace(',', '.'));
          if (b > a) unidad(col.k).contactos.push({ techo: { v: a, rango: null }, muro: { v: b, rango: null }, espesor: null, pagina: pag, texto: r.texto, firme: true });
        }
        continue;
      }

      /* Un encabezado lleva el código de la unidad al principio. «…presentan
         un contacto basal con el nivel UG-II a 2,20 m…» nombra la unidad de
         debajo pero sigue hablando de la de encima: no abre sección. */
      const alPrincipio = /^\s*(?:[•·\-–➢>]\s*\|?\s*)?(?:\d+(?:\.\d+)*\.?-?\s*\|?\s*)?(?:nivel|unidad|u\.?\s*g\.?|ug|n\.?\s*g\.?|estrato|capa|horizonte|formaci[oó]n|fm\.)/i.test(r.texto)
        || (r.celdas.length > 1 && claveUnidad(r.celdas[0].t));
      if (c.clase === 'unidad' && !alPrincipio && actual) {
        const ct = contactosDeTexto(r.texto + ' ' + ((lista[j + 1] || {}).r || { texto: '' }).texto, ((lista[j - 1] || {}).r || { texto: '' }).texto);
        if (ct.muro || ct.techo || ct.espesor) unidad(actual).contactos.push({ ...ct, pagina: pag, texto: r.texto });
        continue;
      }
      /* «6.1.4 | Unidad Geotécnica III: Arcillas…» es un encabezado aunque el
         clasificador dude: lo dice su forma */
      const formaDeEncabezado = /^\s*(?:\d+(?:\.\d+)*\.?-?\s*\|?\s*)?(?:unidad|nivel)\s+geot[eé]cnic[oa]\s+(?:[IVX]+|\d+)[a-d]?\s*[:.\-–]\s*\S/i.test(r.texto) && r.texto.length < 110;
      /* «NIVEL 4 | 0.0» en una hoja de asientos es una fila de tabla, no el
         encabezado de una unidad: tras el código no hay nombre, solo cifras */
      const soloCifras = r.celdas.length > 1 && r.celdas.slice(1).every(x => /^[\d.,\s\-–]+$/.test(x.t));
      /* «…puentear las zonas de menor resistencia detectadas en la» + «unidad
         geotécnica UG-I.»: el final de una frase partida empieza en minúscula
         y el renglón de encima no acaba en punto. No es un encabezado. */
      const previoT = ((lista[j - 1] || {}).r || { texto: '' }).texto;
      const finDeFrase = /^[a-záéíóúñ]/.test(r.texto.replace(/^[\s|•·\-–➢>]+/, '')) && previoT.length > 40 && !/[.:;]\s*$/.test(previoT);
      if (((c.clase === 'unidad' && c.p > 0.45) || formaDeEncabezado) && !esLog && alPrincipio && !soloCifras && !finDeFrase) {
        const k = claveUnidad(r.texto);
        if (k) {
          actual = k; desde = paso; columnasT = null;
          const u = unidad(k);
          const nom = nombreDeEncabezado(r.texto, lista.slice(j + 1, j + 4).map(x => x.r));
          if (nom) u.nombres.push(nom);
          u.texto = (u.texto || "") + " " + lista.slice(j, j + 4).map(x => x.r.texto).join(" ");
          /* «Horizonte 1 (0,0 – 24,3 m): Limo…»: el encabezado ya da techo y muro */
          const rg = r.texto.match(/\(\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*[-–]\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*m\s*\)/);
          if (rg && parseFloat(rg[2].replace(',', '.')) > parseFloat(rg[1].replace(',', '.'))) {
            u.contactos.push({ techo: { v: parseFloat(rg[1].replace(',', '.')), rango: null }, muro: { v: parseFloat(rg[2].replace(',', '.')), rango: null },
                               espesor: null, pagina: pag, texto: r.texto, firme: true });
          }
          const ct = contactosDeTexto([r.texto, ...lista.slice(j + 1, j + 3).map(x => x.r.texto)].join(' '));
          if (ct.muro || ct.techo || ct.espesor) u.contactos.push({ ...ct, pagina: pag, texto: r.texto });
          if (recomendado) u.recomendada = true;
          continue;
        }
      }

      if (c.clase === 'freatico' || (/freatico|piezometrico|\bn\.\s*f\./.test(n) && c.p < 0.8)) {
        const txt = r.texto + ' ' + ((lista[j + 1] || {}).r || { texto: '' }).texto;
        /* el agua se nombra: «Profundidad: 9,00 m» en la cabecera de una hoja de
           sondeo no es el nivel freático aunque el clasificador lo crea */
        if (!/freatic|piezom|agua|\bn\.?\s*f\b|napa|acuifer/.test(normalizar(txt))) continue;
        const f = freaticoDeTexto(c.clase === 'freatico' ? txt : r.texto);
        if (f && (c.clase === 'freatico' || f.v !== undefined)) freaticos.push({ ...f, pagina: pag, texto: r.texto });
        continue;
      }

      if (esLog) continue;                       // en las hojas de sondeo, los ensayos son de muestras

      /* contactos: los que marca el clasificador y, por si se le escapan, las
         frases de la sección que dan una cota con «alcanza», «hasta», «a
         partir de», «contacto»… y no hablan de agua, de excavar ni de muestras */
      const pareceContacto = actual && c.clase !== 'contacto' && !c.clase.startsWith('p_') && r.celdas.length <= 2
        && /\d\s*(?:m\b|m\.|metros)|profundidad de \d/.test(n)
        && /(alcanza|hasta|a partir de|contacto|muro|techo|espesor|potencia|oscila|se localiza)/.test(n)
        && !/(freatic|piezom|excavaci|cimentaci|sotano|muestra|zapata|losa|pilote|alcanzaron|sondeos? (que )?(alcanz|llegar)|profundidad (investigada|alcanzada|de investigacion))/.test(n);
      if ((c.clase === 'contacto' || pareceContacto) && actual) {
        const ct = contactosDeTexto(r.texto + ' ' + ((lista[j + 1] || {}).r || { texto: '' }).texto, ((lista[j - 1] || {}).r || { texto: '' }).texto);
        if (ct.muro || ct.techo || ct.espesor) unidad(actual).contactos.push({ ...ct, pagina: pag, texto: r.texto });
        continue;
      }

      /* En una tabla con las unidades en columnas, cada fila dice en su
         primera celda qué parámetro es («Angulo de fricción, φ (º)», «Golpeo
         N30 medio»): no hace falta que el clasificador lo reconozca. */
      if (columnasT && r.celdas.length >= 2) {
        const cT = campoDeCabecera(r.celdas[0].t);
        if (cT && cT !== 'espesor') {
          for (const col of columnasT) {
            const cel = r.celdas.slice(1).find(x => Math.min(x.x2, col.x2) - Math.max(x.x, col.x) > 0);
            if (!cel) continue;
            let v = leerValor(cT, cel.t, r.celdas[0].t);
            if (v && cT === 'gsum') {
              const gs = Math.round((v.v + 9.81) * 100) / 100;
              v = gs >= 14 && gs <= 28 ? { ...v, v: gs, criterio: `γsat = γ′ + γw (γ′ = ${String(v.v).replace('.', ',')})` } : null;
            }
            if (v) (unidad(col.k).cand[cT === 'gsum' ? 'gs' : cT] ||= []).push({ ...v, prioridad: Math.max(recomendado ? 3 : 2, colPrior), pagina: pag, texto: r.texto });
          }
          continue;
        }
      }

      /* El golpeo se cuenta en un párrafo («Los ensayos SPT… han arrojado
         valores comprendidos entre los 22-32 golpes, si bien… un mínimo de
         12… pudiendo asignar un valor medio representativo de 26 golpes»): si
         el párrafo da un valor medio o representativo, ese es el del nivel y
         no el menor de los citados. Se mira en cualquier frase que hable del
         SPT, la marque o no el clasificador. */
      let medioDelParrafo = false;
      if (actual && r.celdas.length <= 2 && /\bspt\b|golpe|\bn\s*30\b/.test(n) && !/dpsh|penetracion dinamica|\bn\s*20\b/.test(n)) {
        let parrafo = r.texto;
        for (let q = j + 1; q < Math.min(lista.length, j + 5) && !/\.\s*$/.test(parrafo); q++) {
          if (filaDeTabla.has(pag + ':' + lista[q].i) || lista[q].r.celdas.length > 2) break;
          parrafo += ' ' + lista[q].r.texto;
        }
        const nm = numerosDe(parrafo.split(/\.\s/).slice(0, 3).join('. '));
        if (nm.medio !== null && nm.medio >= 1 && nm.medio <= 100) {
          const u0 = unidad(actual);
          (u0.cand.N ||= []).push({ v: nm.medio, crudo: parrafo.slice(0, 80), unidad: '', criterio: 'valor medio o representativo que da el informe',
                                    prioridad: (recomendado || u0.recomendada || recLocal === actual ? 3 : 2) + 0.1, pagina: pag, texto: parrafo });
          medioDelParrafo = true;
        }
      }
      /* «se asume una cohesión efectiva nula», «35º sin cohesión»: un cero
         dicho con palabras, de poco peso (manda cualquier valor escrito) */
      if (actual && r.celdas.length <= 2 && /cohesion (efectiva |drenada )?(nula|cero|despreciable)|\bsin cohesion\b(?! y)/.test(n)
          && !/terrenos sin cohesion|suelos sin cohesion|asiento/.test(n)) {
        (unidad(actual).cand.c ||= []).push({ v: 0, crudo: r.texto.slice(0, 60), unidad: '', criterio: 'cohesión nula según el informe',
                                             prioridad: 1.5, pagina: pag, texto: r.texto });
      }
      /* parámetros. Una fila «parámetro | unidad | valor» lo es aunque el
         clasificador no la conozca: lo dice su primera celda */
      let campoFila = null;
      if ((!c.clase.startsWith('p_') || c.clase === 'p_otro') && r.celdas.length >= 2 && r.celdas.length <= 3) {
        const cf = campoDeCabecera(r.celdas[0].t);
        if (cf && CAMPOS.includes(cf) && numerosDe(r.celdas[r.celdas.length - 1].t).nums.length) campoFila = cf;
      }
      if (!campoFila && (!c.clase.startsWith('p_') || c.clase === 'p_otro')) {
        if (actual && r.texto.length < 200) unidad(actual).seccion += ' ' + r.texto;
        continue;
      }
      let campo = campoFila || c.clase.slice(2);
      if (!campoFila && !LEXICO[campo].test(n)) {
        /* el clasificador acierta el tipo de renglón y duda del parámetro:
           se prueba el siguiente más probable que sí se nombre */
        const orden = modelo.clases.map((k, i) => ({ k, p: c.dist[i] }))
          .filter(x => x.k.startsWith('p_') && x.k !== 'p_otro' && LEXICO[x.k.slice(2)].test(n))
          .sort((a, b) => b.p - a.p);
        if (!orden.length) continue;
        campo = orden[0].k.slice(2);
      }
      if (campo === 'c' && LEXICO.cu.test(n) && /sin drenaje|no drenada|\bc\s*=\s*cu\b|cohesion\s+cu\b|\bcu\s*\(/.test(n)) campo = 'cu';
      if (campo === 'g' && /saturad/.test(n)) campo = 'gs';
      /* ni el rozamiento lateral de un penetrómetro ni el del fuste de un
         pilote son el ángulo de rozamiento del suelo; ni los golpeos de un
         penetrómetro dinámico son el N del SPT */
      if (campo === 'phi' && /rozamiento (lateral|negativo|por fuste|de fuste|del fuste)|friccion lateral|\bfuste\b/.test(n)) continue;
      if (campo === 'N' && /dpsh|\bn\s*20\b|penetracion dinamica|borros/.test(n) && !/\bspt\b|\bn\s*30\b/.test(n)) continue;
      /* la densidad sumergida es γ′; el saturado es γ′ + γw */
      const sumergida = (campo === 'g' || campo === 'gs') && /sumergid/.test(n);
      const leer = (cp, texto, etiqueta) => {
        if (!sumergida) return leerValor(cp, texto, etiqueta);
        const v = leerValor('gsum', texto, etiqueta);
        const gs = v && Math.round((v.v + 9.81) * 100) / 100;
        return gs >= 14 && gs <= 28 ? { ...v, v: gs, criterio: `γsat = γ′ + γw (γ′ = ${String(v.v).replace('.', ',')})` } : null;
      };
      if (sumergida) campo = 'gs';

      /* tabla con las unidades en columnas: un valor por columna */
      if (columnasT && r.celdas.length >= 2) {
        for (const col of columnasT) {
          const cel = r.celdas.slice(1).find(x => Math.min(x.x2, col.x2) - Math.max(x.x, col.x) > 0);
          if (!cel) continue;
          const v = leer(campo, cel.t, r.celdas[0].t);
          if (v) (unidad(col.k).cand[campo] ||= []).push({ ...v, prioridad: Math.max(recomendado ? 3 : 2, colPrior), pagina: pag, texto: r.texto });
        }
        continue;
      }
      if (!actual) {
        if (/hipotesis de calculo|parametros (geotecnicos )?(de calculo|de diseno)|datos de calculo/.test(textoPagina.get(pag) || '')) {
          const pv = partirEtiquetaValor(r, campo);
          const v = leer(campo, pv.valor, pv.etiqueta);
          if (v) huerfanos.push({ campo, v, pagina: pag, texto: r.texto });
        }
        continue;
      }
      const u = unidad(actual);
      /* Una fila de tabla o una línea «etiqueta: valor» es un dato que el
         informe da; una frase larga suele contar un ensayo suelto («se ha
         obtenido una cu igual a 58 kPa»). A igualdad de sección, gana la fila. */
      const esFila = r.celdas.length >= 2 || (r.texto.length < 90 && /[:=]/.test(r.texto));
      const esFrase = !esFila && r.texto.length > 80;
      const prioridad = (recomendado || u.recomendada || recLocal === actual ? 3 : 2) + (esFila ? 0.4 : 0) - (esFrase ? 0.4 : 0);
      if (campo === 'N' && medioDelParrafo) continue;     // ya leído entero, más arriba
      /* «…pudiendo asignar un valor medio» + «representativo de 26 golpes»: la
         frase sigue en este renglón y se lee entera */
      const previo = (lista[j - 1] || {}).r;
      const rl = campo === 'N' && previo && /valor\s+(medio|representativo|caracter[ií]stico)\s*$/i.test(previo.texto)
        ? { ...r, texto: previo.texto + ' ' + r.texto, celdas: [{ ...r.celdas[0], t: previo.texto + ' ' + r.texto }] } : r;
      const varios = sumergida ? [] : variosEnUnRenglon(rl);
      const partes = varios.length > 1 ? varios : [{ campo, ...partirEtiquetaValor(rl, campo) }];
      for (const pt of partes) {
        let cp = pt.campo;
        if (cp === 'c' && /sin drenaje|no drenada|\bcu\b/.test(normalizar(pt.etiqueta))) cp = 'cu';
        let v = leer(cp, pt.valor, pt.etiqueta);
        /* el valor se fue al renglón de al lado (tablas con la celda partida),
           salvo que ese renglón sea el eje de un gráfico */
        if (!v && partes.length === 1) {
          for (const vec of [lista[j - 1], lista[j + 1]]) {
            if (vec && !filaDeTabla.has(pag + ':' + vec.i) && /^\s*[\d<>≤≥]/.test(vec.r.texto) && vec.r.texto.length < 40 && vec.clase === 'otro') {
              v = leerValor(cp, vec.r.texto, pt.etiqueta);
              if (v) break;
            }
          }
        }
        if (v) (u.cand[cp] ||= []).push({ ...v, prioridad, pagina: pag, texto: r.texto });
      }
    }
  }

  /* 1 bis · los parámetros sueltos, a la unidad portante: la que el informe
     dice que recibe la cimentación («…empotrado en los limos arcillosos del
     nivel geotécnico II») o, si no lo dice, la única que no es relleno. Solo
     rellenan lo que esa unidad no tenga. */
  if (huerfanos.length && unidades.size) {
    let k = null;
    for (const t of textoPagina.values()) {
      const m = t.match(/(?:apoy\w*|empotrad\w*|cimentar\w*|cimentacion)[^.]{0,90}?(?:nivel|unidad|u\.?\s*g\.?)\s*(?:geotecnic[oa]\s*)?-?\s*([ivxl]+|\d+)\b/);
      if (m) { k = claveUnidad('UG-' + m[1].toUpperCase().replace(/L/g, 'I')); if (k && unidades.has(k)) break; k = null; }
    }
    if (!k) {
      const portantes = [...unidades.values()].filter(u => !/relleno|tierra vegetal|antropic|vertido/.test(normalizar(u.nombres.join(' '))));
      if (portantes.length === 1) k = portantes[0].clave;
    }
    if (k) {
      const u = unidad(k);
      huerfanos.forEach(h => {
        /* manda sobre lo dicho de pasada en la sección (un ensayo suelto), no
           sobre una tabla o una línea de valores */
        if ((u.cand[h.campo] || []).some(x => !x.huerfano && x.prioridad >= 2.2)) return;
        (u.cand[h.campo] ||= []).push({ ...h.v, prioridad: 2.2, pagina: h.pagina, texto: h.texto, huerfano: true,
          criterio: [h.v.criterio, `de las hipótesis de cálculo, para ${etiqueta(k)}, la unidad de apoyo`].filter(Boolean).join(' · ') });
      });
    }
  }

  /* 2 · columnas de sondeo */
  const columnas = columnasDelDocumento(doc);
  const catal = [...unidades.values()];
  /* areniscas, argilitas, margas… son el «sustrato rocoso» aunque no repitan la palabra */
  const ROCA = /arenisca|argilita|lutita|limolita|caliza|dolomia|marga|pizarra|granito|esquisto|conglomerad|roca|rocos|sustrato|substrato|basamento/;
  const similar = (texto, u) => {
    const a = new Set(normalizar(texto).split(/[^a-z]+/).filter(w => w.length > 3).map(w => w.slice(0, 5)));
    const b = normalizar(u.nombres.join(' ')).split(/[^a-z]+/).filter(w => w.length > 3).map(w => w.slice(0, 5));
    const comunes = b.filter(w => a.has(w)).length;
    const roca = ROCA.test(normalizar(u.nombres.join(' '))) && ROCA.test(normalizar(texto)) ? 1 : 0;
    return comunes + roca;
  };
  columnas.forEach(col => {
    col.tramos.forEach(t => {
      if (t.unidad && unidades.has(t.unidad)) return;
      if (t.unidad && !catal.length) return;
      let mejor = null, ms = 0;
      catal.forEach(u => { const s = similar(t.texto || '', u); if (s > ms) { ms = s; mejor = u; } });
      if (mejor) t.unidad = mejor.clave;
      else if (!t.unidad) t.unidad = null;
    });
    /* dos tramos seguidos de la misma unidad son uno: «Tierra vegetal. Limos
       arenosos» y «Arenas…», los dos de la unidad de arenas y limos */
    col.tramos = col.tramos.reduce((acc, t) => {
      const u = acc[acc.length - 1];
      if (u && t.unidad && u.unidad === t.unidad && u.hasta !== null && u.hasta !== undefined && Math.abs(u.hasta - t.desde) < 0.05) {
        acc[acc.length - 1] = { ...u, hasta: t.hasta, texto: (u.texto || '') + ' · ' + (t.texto || '') };
      } else acc.push(t);
      return acc;
    }, []);
    const conUnidad = col.tramos.filter(t => t.unidad);
    /* la que más unidades recoge; a igualdad, la primera del informe */
    col.puntos = new Set(conUnidad.map(t => t.unidad)).size - col.pagina * 1e-5;
  });
  columnas.sort((a, b) => b.puntos - a.puntos);
  /* el perfil lo puede elegir el usuario: un sondeo concreto, la tabla del
     informe o lo que diga el texto («op.perfil»: nombre de sondeo, «tabla» o «texto») */
  const elegible = c => c.tramos.filter(t => t.unidad).length >= Math.min(2, Math.max(1, catal.length));
  const pedido = op.perfil && !["tabla", "texto"].includes(op.perfil) ? columnas.find(c => c.nombre === op.perfil) : null;
  const col = op.perfil === "tabla" || op.perfil === "texto" ? null : (pedido || columnas.find(elegible));

  /* 3 · cada unidad, sus valores */
  const elegir = lista => (lista || []).slice().sort((a, b) => b.prioridad - a.prioridad || a.pagina - b.pagina)[0] || null;
  const fichas = new Map();
  for (const u of unidades.values()) {
    /* un nombre tiene que parecer un suelo: con el OCR se cuelan frases de la
       página («Define como FÁCIL…», «25- 320 1.90-2.10») que no lo son */
    const nombre = u.nombres.filter(x => x && pareceSuelo(x)).sort((a, b) => b.length - a.length)
      .find(x => x.length <= 70) || '';
    const f = { clave: u.clave, nombre, fuentes: {}, contactos: u.contactos };
    for (const campo of CAMPOS) {
      const e = elegir(u.cand[campo]);
      if (!e) continue;
      f[campo] = e.v;
      f.fuentes[campo] = { pagina: e.pagina, texto: e.texto.slice(0, 160), unidad: e.unidad, criterio: e.criterio,
                           recomendado: e.prioridad >= 3 };
    }
    /* cu = qu/2 es cosa de suelos cohesivos: en una roca («sustrato rocoso»,
       areniscas…) o con una compresión simple de roca (más de 1 MPa) no da
       un parámetro de suelo */
    if (f.cu === undefined && f.qu !== undefined && f.qu <= 1000
        && !/roca|rocos|sustrato|substrato|arenisca|caliza|pizarra|granito|conglomerad/.test(normalizar(nombre))) {
      f.cu = Math.round(f.qu / 2);
      f.fuentes.cu = { ...f.fuentes.qu, criterio: 'cu = qu/2, de la compresión simple' };
    }
    f.dr = comportamiento(nombre, u.seccion) || (f.cu > 0 && !(f.phi > 0) ? 'coh' : null);
    fichas.set(u.clave, f);
  }

  /* 3 · subniveles: si hay «IIa» y «IIb», el «II» es su padre y no un estrato
     más; los hijos heredan de él lo que no traigan */
  for (const [k, f] of [...fichas]) {
    if (!/^\d+$/.test(k)) continue;
    const hijos = [...fichas.keys()].filter(x => new RegExp('^' + k + '[a-d]$').test(x));
    if (!hijos.length) continue;
    hijos.forEach(h => {
      const fh = fichas.get(h);
      for (const campo of CAMPOS) {
        if (fh[campo] === undefined && f[campo] !== undefined) { fh[campo] = f[campo]; fh.fuentes[campo] = { ...f.fuentes[campo], criterio: `del nivel ${etiqueta(k)}, que lo engloba` }; }
      }
      if (!fh.dr) fh.dr = f.dr;
    });
    fichas.delete(k);
  }

  /* 3 bis · tablas con una fila por estrato. Si el informe trae su MODELO
     GEOTÉCNICO DE CÁLCULO —unidad, espesor, γ, φ′, c′ en una tabla—, eso es
     lo que el geotécnico propone para calcular, y manda sobre todo lo demás. */
  let tabla = null;
  for (const p of doc.paginas || []) {
    if (hojaLog.has(p.n)) continue;
    const filas = (p.renglones || []).filter(r => r.celdas.length >= 2).map(r => r.celdas.map(c => c.t));
    if (filas.length < 3) continue;
    let r;
    try { r = analizarTabla(filas); } catch { continue; }
    if (!r || !r.estratos || r.estratos.length < 2 || !r.cabecera) continue;
    const params = ['g', 'gs', 'phi', 'c', 'cu'].filter(k => r.cabecera[k] !== undefined);
    if (params.length < 2) continue;
    /* Cortafuegos: una tabla con valores imposibles no es de estratos. La de
       capacidad de pilotes («γ» de 650, cotas de 800 m) tiene filas y
       columnas de número, pero ningún suelo pesa eso ni llega tan hondo. */
    const fuera = (v, a, b) => v !== null && v !== undefined && !(v >= a && v <= b);
    const imposible = r.estratos.some(e => fuera(e.g, 10, 27) || fuera(e.gs, 12, 28) || fuera(e.phi, 0, 50)
      || fuera(e.c, 0, 500) || fuera(e.cu, 0, 2000) || fuera(e.hasta, 0, 100) || fuera(e.e, 0, 60));
    const nombrados = r.estratos.filter(e => claveUnidad(e.nombre || '') || pareceSuelo(e.nombre || '')).length;
    if (imposible || nombrados < r.estratos.length / 2) continue;
    const textoPag = normalizar(p.renglones.map(x => x.texto).join(' '));
    const deCalculo = /modelo geotecnico|parametros (geotecnicos )?de calculo|perfil (geotecnico )?de calculo|valores de calculo|parametros (adoptados|considerados|de diseno)/.test(textoPag);
    const conProf = r.estratos.every(e => e.e > 0);
    const puntos = r.estratos.length * params.length * (deCalculo ? 3 : 1) * (conProf ? 2 : 1);
    if (!tabla || puntos > tabla.puntos) tabla = { r, pagina: p.n, puntos, deCalculo, conProf, params };
  }
  if (tabla) {
    tabla.r.estratos.forEach(e => {
      const k = claveUnidad(e.nombre);
      const f = k && fichas.get(k);
      if (!f) return;
      for (const campo of ['g', 'gs', 'phi', 'c', 'cu', 'N']) {
        if (e[campo] === null || e[campo] === undefined) continue;
        if (f[campo] === undefined || (tabla.deCalculo && !(f.fuentes[campo] || {}).recomendado)) {
          f[campo] = e[campo];
          f.fuentes[campo] = { pagina: tabla.pagina, texto: `tabla de estratos de la página ${rotuloPagina(tabla.pagina)}`,
                               criterio: tabla.deCalculo ? 'modelo geotécnico de cálculo del informe' : '', recomendado: tabla.deCalculo };
        }
      }
    });
  }

  /* 4 · la columna estratigráfica */
  let estratos = [];
  let origen = '';
  const orden = k => {
    const m = String(k).match(/^(\d+)([a-z]?)$/);
    return m ? +m[1] + (m[2] ? (m[2].charCodeAt(0) - 96) / 10 : 0) : 100 + [...fichas.keys()].indexOf(k);
  };
  let usado = 'texto';
  /* Una tabla con espesores solo da el perfil si empieza por arriba: la de
     cálculo de pilotes deja fuera los rellenos («no se considera la UG-0») y,
     contada desde la superficie, pondría el aluvial donde están ellos. */
  const k0 = tabla && claveUnidad(tabla.r.estratos[0].nombre || '');
  const faltaArriba = !!k0 && [...fichas.values()].some(f => orden(f.clave) < orden(k0)
    && (f.g !== undefined || f.phi !== undefined || f.c !== undefined || f.cu !== undefined));
  const tablaPerfil = tabla && tabla.conProf && !faltaArriba;
  if (tablaPerfil && op.perfil !== "texto" && !pedido && (tabla.deCalculo || !col || op.perfil === "tabla")) {
    usado = 'tabla';
    origen = `${tabla.deCalculo ? 'modelo geotécnico de cálculo' : 'tabla de estratos'} del informe (página ${rotuloPagina(tabla.pagina)})`;
    let z = 0;
    estratos = tabla.r.estratos.map(e => {
      const k = claveUnidad(e.nombre);
      const f = (k && fichas.get(k)) || {};
      const desde = e.desde !== null && e.desde !== undefined ? e.desde : z;
      const hasta = e.hasta !== null && e.hasta !== undefined ? e.hasta : desde + e.e;
      z = hasta;
      /* los valores, los de la ficha de la unidad (que ya ha tomado de la
         tabla lo que debía); la tabla solo pone lo que la ficha no tenga */
      const fuentes = { ...(f.fuentes || {}) };
      const v = {};
      for (const campo of ['g', 'gs', 'phi', 'c', 'cu', 'N']) {
        v[campo] = f[campo] ?? e[campo] ?? undefined;
        if ((f[campo] === undefined || f[campo] === null) && e[campo] !== null && e[campo] !== undefined) {
          fuentes[campo] = { pagina: tabla.pagina, texto: `tabla de la página ${rotuloPagina(tabla.pagina)}`, recomendado: tabla.deCalculo };
        }
      }
      return { ...f, nombre: f.nombre || capitalizar(e.nombre), unidad: k || null, desde, hasta, ...v,
               dr: f.dr || comportamiento(e.nombre), fuentes,
               fuenteProf: { pagina: tabla.pagina, texto: `tabla de la página ${rotuloPagina(tabla.pagina)}` } };
    });
  } else if (col) {
    usado = col.nombre;
    origen = `columna del sondeo ${col.nombre} (página ${rotuloPagina(col.pagina)})`;
    estratos = col.tramos.filter(t => t.unidad || t.texto).map(t => {
      const f = fichas.get(t.unidad) || { nombre: capitalizar(t.texto || ''), fuentes: {} };
      return { ...f, unidad: t.unidad, desde: t.desde, hasta: t.hasta,
               fuenteProf: { pagina: t.pagina, texto: t.fuente } };
    });
    const faltan = [...fichas.values()].filter(f => !col.tramos.some(t => t.unidad === f.clave)
      && (f.phi !== undefined || f.g !== undefined));
    if (faltan.length) {
      avisos.push(`El sondeo ${col.nombre} no atraviesa ${faltan.map(f => etiqueta(f.clave)).join(', ')}, `
        + 'que el informe sí describe. Si en tu obra aparecen, añádelas.');
    }
  } else if (fichas.size) {
    origen = 'profundidades leídas en el texto del informe';
    /* una unidad sin nombre, sin parámetros y sin profundidades es un código
       suelto que se ha colado: no es un estrato */
    const conDatos = f => CAMPOS.some(k => f[k] !== undefined);
    const algo = f => f.nombre || f.contactos.length || conDatos(f);
    /* con una tabla por sondeo, el perfil es el del primero: los horizontes que
       solo describen otros sondeos, y sin datos, no son de este */
    const delPerfil = f => !unidadesDelSondeo || unidadesDelSondeo.has(f.clave) || conDatos(f);
    const lista = [...fichas.values()].filter(f => algo(f) && delPerfil(f)).sort((a, b) => orden(a.clave) - orden(b.clave));
    const prof = lista.map(f => {
      const ct = { techo: null, muro: null, espesor: null };
      /* primero las cotas firmes —las de una tabla o las del propio encabezado,
         «Horizonte 1 (0,0 – 24,3 m)»— y luego las que cuenta la prosa */
      const orden2 = [...f.contactos.filter(c => c.firme), ...f.contactos.filter(c => !c.firme)];
      for (const c of orden2) for (const k of ['techo', 'muro', 'espesor']) if (c[k] && !ct[k]) ct[k] = { ...c[k], pagina: c.pagina, texto: c.texto };
      return ct;
    });
    let z = 0;
    lista.forEach((f, i) => {
      const p = prof[i], sig = prof[i + 1];
      const techo = i === 0 ? 0 : (p.techo ? p.techo.v : z);
      let muro = p.muro ? p.muro.v : (sig && sig.techo ? sig.techo.v : (p.espesor ? techo + p.espesor.v : null));
      if (muro !== null && muro <= techo) muro = null;
      const fuente = p.muro || (sig && sig.techo) || p.espesor;
      estratos.push({ ...f, unidad: f.clave, desde: techo, hasta: muro,
        fuenteProf: fuente ? { pagina: fuente.pagina, texto: fuente.texto, rango: fuente.rango } : null });
      z = muro !== null ? muro : techo;
    });
  }

  /* 5 · nivel freático */
  let freatico = null;
  const medidos = freaticos.filter(f => f.v !== undefined);
  if (medidos.length) {
    const delTerreno = medidos.filter(f => f.respecto === 'terreno');
    const base = delTerreno.length ? delTerreno : medidos;
    const cuenta = new Map();
    base.forEach(f => { const k = Math.round(f.v * 20) / 20; cuenta.set(k, (cuenta.get(k) || 0) + 1); });
    const max = Math.max(...cuenta.values());
    const v = Math.min(...[...cuenta.entries()].filter(([, n]) => n === max).map(([k]) => k));
    const f = base.find(x => Math.round(x.v * 20) / 20 === v);
    freatico = { v, pagina: f.pagina, texto: f.texto.slice(0, 160),
                 criterio: base.length > 1 ? `el más repetido de ${base.length} menciones${cuenta.size > 1 ? ' (y el más alto entre los empatados)' : ''}` : '' };
  } else if (freaticos.some(f => f.ninguno)) {
    const f = freaticos.find(x => x.ninguno);
    freatico = { v: null, ninguno: true, pagina: f.pagina, texto: f.texto.slice(0, 160) };
  }

  /* 6 · resultado en el formato del importador */
  const salida = estratos.map((e, i) => ({
    nombre: e.nombre || (e.unidad ? etiqueta(e.unidad) : 'Estrato ' + (i + 1)),
    unidad: e.unidad || null,
    desde: e.desde ?? null, hasta: e.hasta ?? null,
    espesor: e.desde !== null && e.hasta !== null && e.hasta > e.desde ? Math.round((e.hasta - e.desde) * 100) / 100 : null,
    dr: e.dr || null,
    g: e.g ?? null, gs: e.gs ?? null, phi: e.phi ?? null, c: e.c ?? null, cu: e.cu ?? null, N: e.N ?? null,
    fuentes: { ...(e.fuentes || {}), ...(e.fuenteProf ? { espesor: e.fuenteProf } : {}) },
  }));
  if (salida.length && salida[salida.length - 1].espesor === null) {
    avisos.push('No se ha encontrado hasta dónde llega el último estrato: se prolonga en profundidad.');
  }
  const encontrados = salida.reduce((s, e) => s + ['g', 'phi'].filter(k => e[k] !== null).length
    + (e.c !== null || e.cu !== null ? 1 : 0) + (e.espesor !== null ? 1 : 0), 0);
  const confianza = salida.length ? encontrados / (salida.length * 4) : 0;

  return {
    estratos: salida, freatico, origen, avisos, confianza,
    columnas: columnas.map(c => ({ nombre: c.nombre, pagina: c.pagina,
      tramos: c.tramos.map(t => ({ unidad: t.unidad, desde: t.desde, hasta: t.hasta, texto: t.texto || "" })) })),
    columnaElegida: col ? col.nombre : null,
    /* los perfiles entre los que puede escoger el usuario */
    perfil: usado,
    perfiles: [
      ...(tablaPerfil ? [{ id: 'tabla', nombre: (tabla.deCalculo ? 'Modelo de cálculo del informe' : 'Tabla de estratos') + ` (pág. ${rotuloPagina(tabla.pagina)})` }] : []),
      ...columnas.filter(elegible).slice(0, 40).map(c => ({ id: c.nombre, nombre: `Sondeo ${c.nombre} (pág. ${rotuloPagina(c.pagina)})` })),
      ...(fichas.size ? [{ id: 'texto', nombre: 'Profundidades del texto del informe' }] : []),
    ],
    unidades: [...fichas.values()].map(f => ({ clave: f.clave, nombre: f.nombre, dr: f.dr,
      g: f.g, gs: f.gs, phi: f.phi, c: f.c, cu: f.cu, N: f.N, fuentes: f.fuentes })),
    paginasClave: [...new Set(clas.filter(c => c.clase !== 'otro' && c.p > 0.6).map(c => c.pagina))],
  };
}

export function etiqueta(clave) {
  if (/^\d+[a-z]?$/.test(String(clave))) {
    const m = String(clave).match(/^(\d+)([a-z]?)$/);
    return 'UG-' + (ROM[+m[1]] || m[1]) + (m[2] || '');
  }
  return String(clave);
}
