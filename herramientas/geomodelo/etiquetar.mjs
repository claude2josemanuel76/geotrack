/* ============================================================
   Etiquetas de entrenamiento para los informes reales
   ------------------------------------------------------------
   Reglas escritas por un geotécnico para decir qué es cada
   renglón. NO es lo que usa la aplicación: es el punto de partida
   de las etiquetas con las que se entrena el modelo. Sus fallos se
   corrigen a mano en entrenamiento/privado/correcciones.json, con
   la forma {"<informe>": {"<página>:<renglón>": "<clase>"}}.

     node herramientas/geomodelo/etiquetar.mjs [clase] [informe]

   sin argumentos resume cuántos renglones de cada clase hay; con
   una clase, enseña los renglones que la llevan, para revisarlos.
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { normalizar } from '../../src/js/core/geomodelo/rasgos.js';
import { fusionarFilasPartidas, prepararPaginas } from '../../src/js/core/geomodelo/documento.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PRIVADO = path.join(RAIZ, 'entrenamiento', 'privado');

const NUM = /\d/;
const VALOR = /\d|(?:^|\|)\s*(?:--+|n\.?\s*p\.?)\s*(?:$|\|)/i;
const FORMULA = /[τσ]\s*f\b|\bq\s*h\s*=|\bq\s*adm\b|n\s*[cqγ]\s*[,=·]|\bsiendo\b|factores? de|=\s*\d+\s*[*·x]\s*[a-zτ]|\bcoeficientes?\s+[a-z]\s*=|\b(nc|nq|sc|sq|dc|dq|ic|iq)\b/i;

const esLog = p => {
  const t = p.renglones.slice(0, 25).map(r => normalizar(r.texto)).join(' ');
  return /columna (lito|estratigr)|registro de sondeo|sondeo n|parte de sondeo|hoja de sondeo|designacion/.test(t)
    && /(sondeo|calicata)/.test(t);
};

/** Clase experta de un renglón (o null si no se quiere usar para entrenar). */
export function etiquetaExperta(p, i, r) {
  const t = r.texto;
  const n = normalizar(t);
  if (!n) return null;
  const largo = n.length;

  /* columnas de sondeo y calicata: las lee la geometría, no el clasificador */
  if (p.__log === undefined) p.__log = esLog(p);

  if (/^(?:[•·\-–]\s*\|?\s*)?(de|desde)\s+\d+(?:[.,]\d+)?\s*(?:m\.?\s*)?(?:a|-|hasta)\s*\d+(?:[.,]\d+)?\s*m\b/.test(n)
      && !/muestra|intervalo/.test(n)) return 'tramo';

  if (/(nivel (freatico|piezometrico)|\bn\.?\s*f\.|aguas? subterranea|agua freatica)/.test(n)) {
    if (/no se (ha )?(detectado|cortado|encontrado|alcanzado|observado|localizado)|ausencia de (nivel|agua)|no (se )?ha aparecido/.test(n)) return 'freatico';
    if (/\d+(?:[.,]\d+)?\s*m\b|\d+(?:[.,]\d+)?\s*m\./.test(n) && !/permeabil|sulfat|mg\/l|analisis/.test(n)) return 'freatico';
  }
  if (/(nivel freatico|nivel piezometrico)/.test(n) && !/\d+(?:[.,]\d+)?\s*m\b/.test(n)
      && /\d+(?:[.,]\d+)?\s*m\b/.test(normalizar((p.renglones[i + 1] || {}).texto || '').slice(0, 70))
      && !/ascenso|avenida|subpresion/.test(n)) return 'freatico';
  if (/(ascensos?|avenidas?|oscilacion|subpresion).{0,40}(freatico|piezometrico)|(freatico|piezometrico).{0,40}(ascensos?|avenidas?)/.test(n)) return 'otro';

  /* el bloque de parámetros RECOMENDADOS para el cálculo (no la ficha de la
     unidad, «los parámetros característicos de esta unidad son:») */
  if (/(parametros|valores)/.test(n) && largo < 260 && (!NUM.test(n) || /:\s*$/.test(n))
      && /(se recomienda|recomendamos|se proponen?|se adopta|adoptar|emplear|utilizar|a considerar|de calculo|de diseno|recomendados|considerados|dimensionamiento|contencion|muros?)/.test(n)
      && !/caracteristicos de esta|ensayos? (de|realizados)|objetivo|determinar los/.test(n)) return 'recomendado';

  /* «4.5. NIVEL V: ARENISCAS…»: el número de apartado delante no quita que sea un encabezado */
  const sinApartado = n.replace(/^\s*\d+(?:\.\d+)*\.?-?\s*\|?\s*/, '');
  if (/^(?:[•·\-–➢]\s*\|?\s*)?nivel\s+geotecnico\s+(\d+|[ivx]+)[a-d]?\b/.test(sinApartado)) return 'unidad';
  if (/^(?:[•·\-–➢]\s*\|?\s*)?nivel\s+(\d+|[ivxl]+)[a-d]?\b\s*(?:\||:|\.|-|–|—|→)?\s*[a-z(]/.test(sinApartado) && largo < 400
      && !/^nivel\s+\d+\s+de\b/.test(sinApartado)) return 'unidad';
  if (/^(?:[•·\-–➢]\s*\|?\s*)?(unidad(?: geotecnica)?|u\.\s*g\.|ug)\s*-?\s*([ivx]+|\d+|[a-z]{1,3}\s?-?\d+(?:-\d)?)\s*(?:\||:|\.|-|–|\(|$)/.test(sinApartado)
      && !p.__log) return 'unidad';
  if (/^(estrato|capa|horizonte)\s+h?(\d+|[ivx]+)\s*(?:\||:|\.|-|–|\()/.test(n)) return 'unidad';
  /* «Suelo aluvial (Qg)», «Terciario. Mioceno. Sano (Ts)»: la formación por su código */
  if (largo <= 70 && /^[A-ZÁÉÍÓÚÑ][^()]{3,60}?\s*\([A-Z][a-z0-9]{0,3}\)$/.test(t.replace(/\s*\|\s*/g, ' ').trim())
      && /(arcill|arena|grava|limo|marga|relleno|roca|caliza|suelo|aluvial|coluvial|terraza|terciari|cuaternari|mioceno|meteoriz|penuela)/.test(n)) return 'unidad';
  /* «I-Relleno», «II-Limos arcillosos, arenas y conglomerados» */
  if (largo <= 90 && /^(i{1,3}|iv|vi{0,3}|il|ll)\s*[-–]\s*(relleno|arcill|arena|grava|limo|marga|roca|caliza|tierra|suelo|sustrato)/.test(n)) return 'unidad';
  /* el rótulo del eje de un gráfico («N30», «SPT vs Prof.») no da ningún valor */
  if (/^\s*(n\s*30|n\s*spt|spt|n\s*20)\s*$/.test(n) || /\bvs\.?\s*prof/.test(n)) return 'otro';
  if (/(?:^|\|)\s*nivel\s+\d+\s*\|\s*nivel\s+\d+/.test(n)) return 'unidad';

  if (FORMULA.test(t) && !/densidad|cohesion|rozamiento/.test(n)) return largo < 200 ? 'otro' : null;
  const conValor = VALOR.test(t) && largo < 240;

  if (conValor && /(densidad|peso especifico|peso unitario|gamma).{0,25}(saturad|sat\b)|gamma\s*sat/.test(n)) return 'p_gs';
  if (conValor && /(densidad|peso especifico|peso unitario|\bgamma\b)/.test(n)
      && !/(seca|maxima|proctor|sumergid|relativa|particulas|solidos|humedad optima|\bd\b\s*\()/.test(n)) return 'p_g';
  if (conValor && /(angulo de (rozamiento|friccion)|rozamiento interno|friccion interna|\bphi\b\s*'?\s*(?:\)|=|:|\()|^\s*phi\b)/.test(n)) return 'p_phi';
  if (conValor && /(cohesion sin drenaje|resistencia al corte sin drenaje|cohesion no drenada|\bcu\s*[=:)]|\bc\s*=\s*cu\b|\bsu\s*=)/.test(n)) return 'p_cu';
  if (conValor && /cohesion/.test(n)) return 'p_c';
  if (conValor && /(resistencia a (la )?compresion simple|compresion(es)? simples?|\bqu\s*[=:]|\brcs\b)/.test(n)) return 'p_qu';
  if (conValor && /(golpeos?\s*n\s*spt|\bn\s*spt|\bn\s*30\b|ensayo de penetracion s\.?p\.?t|\bspt\b)/.test(n) && !/dpsh|n\s*20/.test(n)) return 'p_N';
  if (conValor && /(limite (liquido|plastico)|indice de plasticidad|% ?(gravas|arenas|finos)|permeabilidad|sulfatos|excavabilidad|ripabilidad|estabilidad de taludes|compacidad|consistencia|clasificacion|s\.?u\.?c\.?s|modulo de (deformacion|elasticidad)|balasto|k\s*30|humedad|dpsh|\bn\s*20|densidad seca|proctor|cbr|hinchamiento|colapso|materia organica|carbonatos|yeso|acidez|atterberg|granulometr)/.test(n)) return 'p_otro';

  /* contactos: profundidades de una unidad, en prosa */
  if (/\d+(?:[.,]\d+)?\s*(?:m\b|m\.|metros)/.test(n)
      && /(contacto|muro|techo|base|hasta|alcanza|espesor|potencia|a partir de|aparece|oscila|se extiende|profundidad)/.test(n)
      && /(nivel|unidad|ug|estrato|capa|materiales|rellenos|arcillas|arenas|gravas|limos|margas|tierra vegetal)/.test(n)
      && !/(muestra|intervalo|procedencia|excavacion|cimentacion|sotano|zapata|losa|freatico|piezometr|tuberia)/.test(n)) return 'contacto';

  return 'otro';
}

export function cargarCorrecciones() {
  try { return JSON.parse(fs.readFileSync(path.join(PRIVADO, 'correcciones.json'), 'utf8')); }
  catch { return {}; }
}

/** Etiquetado completo de un documento: reglas y, encima, las correcciones a mano. */
export function etiquetador(doc, correcciones = cargarCorrecciones()) {
  const mias = correcciones[doc.nombre] || {};
  return (p, i, r) => {
    const k = p.n + ':' + i;
    if (mias[k] !== undefined) return mias[k] || null;
    return etiquetaExperta(p, i, r);
  };
}

export function documentos() {
  return fs.readdirSync(PRIVADO).filter(f => f.endsWith('.doc.json')).sort()
    .map(f => JSON.parse(fs.readFileSync(path.join(PRIVADO, f), 'utf8')))
    /* los extraídos antes de que existiera la fusión de filas partidas, al día */
    .map(d => { d.paginas.forEach(p => { p.renglones = fusionarFilasPartidas(p.renglones || [], p.ancho || 0); }); d.paginas = prepararPaginas(d.paginas); return d; });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [clase, filtro] = process.argv.slice(2);
  const corr = cargarCorrecciones();
  for (const d of documentos()) {
    if (filtro && !d.nombre.toLowerCase().includes(filtro.toLowerCase())) continue;
    const et = etiquetador(d, corr);
    const cuenta = {};
    for (const p of d.paginas) p.renglones.forEach((r, i) => {
      const c = et(p, i, r) || '—';
      cuenta[c] = (cuenta[c] || 0) + 1;
      if (clase && c === clase) console.log(`  [${d.nombre.slice(0, 18)} ${p.n}:${i}] ${r.texto.slice(0, 150)}`);
    });
    if (!clase) console.log(d.nombre.padEnd(52) + Object.entries(cuenta).filter(([k]) => k !== 'otro')
      .map(([k, v]) => k + ' ' + v).join(' · ') + ' · otro ' + (cuenta.otro || 0));
  }
}
