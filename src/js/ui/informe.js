/* ============================================================
   HINCA Suite · Nota de cálculo
   ------------------------------------------------------------
   Documento A4 con el mismo orden de apartados que la salida de
   GEO5 para verificación de pantallas:

     Entrada de datos
       Proyecto · Configuración · Geometría de la estructura ·
       Material · Módulo de reacción · Datos básicos del suelo ·
       Excavación, terreno y agua · Configuraciones generales
     Resultados del análisis
       Distribución de presiones · Gráficos · Fuerzas de apoyo ·
       Verificaciones

   Cada página lleva cabecera con los datos de la obra y pie con
   el programa, como en aquella salida.
   ============================================================ */
import { tablaTrazabilidad } from '../core/traza.js';
import { opciones } from '../core/variante.js';
import { GW, DZ, motivoAlargada, explicaAlargada } from '../core/calculo.js';
import { vistaEsfuerzos, leyesEsfuerzos } from './esfuerzos.js';
import { circuloPantalla } from './circulo.js';
import { vistaPlanta, seccionFoso, vistaFoso3D, CAMARA_FOSO0 } from './fosovista.js';
import { vista3D } from './vista3d.js';
import { nivelesFoso } from '../core/foso.js';
import { dibujarSeccion } from './dibujo.js';
import { k0Suelo, gammaSumergido } from '../core/suelos.js';
import { abajo, arriba, pareja, textoFS, veredictoLinea } from '../core/formato.js';
import { CODAL_CELOSIA, describirPunto } from '../core/foso.js';
import { huellaEstrato } from '../core/anclaje.js';
import { filasMedicion } from '../core/medicion.js';
import { hojasPlanosCelosia } from './celosiaplano.js';
import { TOL } from '../core/tolerancia.js';                 // V13: solo el error numérico

const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const f0 = x => (x === null || x === undefined || !isFinite(x) ? '—' : String(Math.round(x)));
export const esc = s => String(s === null || s === undefined ? '' : s)
  .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* GT2-03: texto llano (quien la escribe, lista(), ya escapa): solo una fecha AAAA-M-D se
   reordena; lo demás se deja como está, sin escaparlo dos veces */
export const fecha = s => {
  if (!s) return '—';
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s).trim());
  return m ? `${m[3].padStart(2, '0')}.${m[2].padStart(2, '0')}.${m[1]}` : String(s);
};

/* ============================================================ */
export function generarInforme(R, m, version, F) {
  if (!R || !R.gob) {
    return `<div class="informe"><p class="ayuda perfil-aviso">`
         + `Calcula el proyecto para poder generar la nota de cálculo.</p></div>`;
  }
  const paginas = [
    entradaDatos(R, m),
    terrenoYExcavacion(R, m),
    resultados(R, m),
    ...(R.atado ? [atado(R)] : []),
    ...(R.codales && R.codales.niveles.length ? [codales(R, m)] : []),      // GT2-22: también sin solución
    ...(R.tirantes ? [tirantes(R)] : []),
    ...graficos(R, m, F),
    ...(F && F.ok && F.vigaElegida ? [recintoDelFoso(F, m)] : []),
    ...(R.glob && R.glob.crit ? [estabilidadGlobal(R, m, F && F.ok ? (F.vigaElegida ? 5 : 4) : 3)] : []),
    verificaciones(R, m),
    tablaTrazabilidad(R.dic.R, { edicion: R.EX && R.EX.marco === 'ec7' ? R.EX.edicion : null }),   // GT-20
    /* anejo: los planos de taller de los codales de celosía */
    ...(F && F.ok ? hojasPlanosCelosia(F, m) : []),
  ];
  return `<div class="informe">`
       + paginas.map(c => hoja(m, c)).join('')
       + `</div>`;
}

/* La hoja A4 con la cabecera de la obra; la usan también los otros módulos. */
export function hoja(m, cuerpo) {
  const o = m.obra;
  return `<section class="hoja">
    <header class="hoja-cab">
      <div class="hoja-emp">
        <b>${esc(o.cliente || 'Cliente sin indicar')}</b>
        <span>${esc(o.obra || 'Obra sin indicar')}</span>
        <span>${esc(o.ubic || '')}</span>
      </div>
      <div class="hoja-doc">
        <span>${esc(o.elem || '')}</span>
        <span>${esc(o.redactor || '')}</span>
        <span>${esc(o.nnc || '')}${o.expte ? ' · expte. ' + esc(o.expte) : ''}</span>
      </div>${/^data:image\/(png|jpeg|gif|webp|bmp);base64,[A-Za-z0-9+/=]+$/.test(o.logo || '')
        ? `<img class="hoja-logo" src="${o.logo}" alt="">` : ''}
    </header>
    <div class="hoja-cuerpo">${cuerpo}</div>
  </section>`;
}

/* ============================================================
   1 · Entrada de datos
   ============================================================ */
function entradaDatos(R, m) {
  const EX = R.EX;
  const L = R.inp.H + (R.D != null ? R.D : R.gob.tab.D);

  let s = `<h1>Verificación de estructuras de hinca</h1>`;
  s += `<h2>Entrada de datos</h2>`;

  s += `<h3>Proyecto</h3>` + lista([
    ['Obra', m.obra.obra], ['Cliente', m.obra.cliente],
    ['Emplazamiento', m.obra.ubic], ['Expediente', m.obra.expte],
    ['Nota de cálculo', m.obra.nnc], ['Redactor', m.obra.redactor],
    ['Fecha', fecha(m.obra.fecha)], ['Elemento', m.obra.elem],
  ]);

  s += `<h3>Configuración</h3>`;
  s += `<p class="nota">(entrada para la tarea actual)</p>`;
  s += lista([
    ['Cálculo del empuje activo', EX.geo5 ? 'Coulomb (ČSN 73 0037): σa = σz·Ka − 2·c·Kac, con la componente horizontal σa·cos δ'
      + (EX.geo5.minimo ? '; presión mínima de dimensionamiento en los estratos con cohesión, 0,2·σz sin la sobrecarga de superficie (ČSN 73 0037)' : '')
      : 'Coulomb con rozamiento trasdós-acero'],
    ['Cálculo del empuje pasivo', EX.geo5 ? (EX.geo5.pasiva === 'coulomb' ? 'Coulomb con el rozamiento δ'
        : 'Caquot-Kérisel (ČSN 73 0037): Kp para δ = −φ reducido por ψ según δ/φ')
      + ', con la componente horizontal σp·cos δ; coeficiente de reducción de la pasiva ' + f2(EX.geo5.reduc)
      : 'Coulomb con δ ≤ φ′/3, topado en 1,5·Kp de Rankine'],
    ...(EX.geo5 ? [['Profundidad y esfuerzos', R.inp.apoyos.length
      ? (EX.geo5.pie === 'apoyado'
        ? 'pantalla anclada con el pie apoyado, método del soporte libre: momento y cortante nulos en el pie'
        : 'pantalla anclada con el pie empotrado, método de la viga equivalente (Blum): punto de carga nula, viga superior '
          + 'apoyada en los anclajes y en él, viga inferior hasta el pie y alargamiento por el equilibrio de cortantes')
      : 'pantalla en voladizo, método de Blum: punto de giro con Mresistente/Mvolcador = ' + f2(EX.pas)
        + ' y pie alargado hasta equilibrar los cortantes con la contrapresión']] : []),
    ['Módulo de reacción del suelo', 'por estrato, elastoplástico (Winkler)' + (EX.geo5 ? ', solo para los movimientos' : '')],
    ['Metodología de verificación', EX.ref],
    ...(EX.asignacion ? EX.asignacion.map(([k, v]) => ['Enfoque · ' + k, v]) : []),   // GT-10
    ['Tipo de cálculo', R.alargada ? 'dimensionado: la longitud la gobierna ' + motivoAlargada({ por: [R.alargada.gobierna] }) + ', que pide más hinca que el equilibrio de la pantalla'
      : R.porEnfoque1 ? 'dimensionado: las dos combinaciones del enfoque 1 se comprueban con la misma pantalla, la que pide la más exigente'
      : R.verif ? 'verificación de una solución dada (longitud' + (R.elemento === 'carril' ? ' y separación' : '')
      + ' fijadas por el redactor)' : 'dimensionado: el programa busca la longitud' + (R.elemento === 'carril' ? ' y la separación' : '')],
    ['Situación de diseño', EX.situa === 'ex' ? 'extraordinaria' : 'permanente o transitoria'],
  ]);

  const uno = x => Math.abs((x ?? 1) - 1) < 1e-9;
  if (EX.geo5) s += tabla(['Coeficiente', 'Símbolo', 'Valor'], [
    ...(R.inp.apoyos.length ? [] : [['Factor de seguridad sobre los momentos (voladizo)', 'FS', f2(EX.pas)]]),
    ['Coeficiente de reducción de la presión pasiva', '—', f2(EX.geo5.reduc)],
    ['Presión mínima de dimensionamiento', 'σa,mín', EX.geo5.minimo ? '0,20·σz' : 'no se considera'],
    ['Teoría del empuje pasivo', '—', EX.geo5.pasiva === 'coulomb' ? 'Coulomb' : 'Caquot-Kérisel'],
    ...(R.inp.apoyos.length ? [['Apoyo del pie', '—', EX.geo5.pie === 'apoyado' ? 'apoyado (soporte libre)' : 'empotrado (viga equivalente)']] : []),
    ['Estabilidad global exigida', 'FS', f2(EX.glo)],
    ['Sifonamiento exigido', 'FS', R.inp.conSif ? f2(EX.sif) : 'no se tiene en cuenta (decisión del redactor)'],
    ['Fondo de excavación exigido', 'FS', f2(EX.fon)],
    ['Movimiento admisible en cabeza', '—', f2(EX.des) + ' % de H'],
  ]);
  else s += tabla(['Coeficiente', 'Símbolo', 'Valor'], [
    ['Minoración de tan φ′', 'γφ′', f2(EX.gPhi)],
    ['Minoración de la cohesión', 'γc′', f2(EX.gC)],
    ['Minoración de la resistencia sin drenaje', 'γcu', f2(EX.gCu)],
    ['Mayoración de la acción permanente', 'γG', f2(EX.gG)],
    ['Mayoración de la acción variable', 'γQ', f2(EX.gQ)],
    ['Minoración del empuje pasivo', 'γR', f2(EX.gR)],
    ['Divisor adoptado sobre el pasivo', '—', f2(R.inp.FS)],
    ['Estabilidad global exigida', 'FS', f2(EX.glo)],
    ['Sifonamiento exigido', 'FS', R.inp.conSif ? f2(EX.sif) : 'no se tiene en cuenta (decisión del redactor)'],
    ['Fondo de excavación exigido', 'FS', f2(EX.fon)],
    ['Movimiento admisible en cabeza', '—', f2(EX.des) + ' % de H'],
  ]);
  if (EX.geo5) {
    s += `<p class="nota">Metodología del factor de seguridad: ni las acciones ni la resistencia del terreno se afectan `
       + `por coeficientes. En el voladizo la seguridad se exige sobre los momentos (resistente frente a volcador) y en las `
       + `pantallas ancladas la pasiva se afecta por el coeficiente de reducción; los demás mecanismos, con su factor.</p>`;
  } else if (uno(EX.gPhi) && uno(EX.gG)) {
    s += `<p class="nota">Metodología de factor de seguridad: ni las acciones ni la `
       + `resistencia del terreno se afectan por coeficientes; la seguridad se exige `
       + `como factor sobre el empuje pasivo y sobre cada mecanismo.</p>`;
  }

  s += `<h3>Geometría de la estructura</h3>`;
  s += `<p>Longitud de estructura = <b>${f2(L)} m</b> · altura libre H = <b>${f2(R.inp.H)} m</b>`
     + ` · empotramiento D = <b>${arriba(R.D != null ? R.D : R.gob.tab.D)} m</b>`
     + (R.medicion && R.medicion.cerrado ? ` · recinto cerrado de ${f2(R.medicion.longitudObra)} m de perímetro`
        : ` · longitud de pantalla = <b>${f2(R.inp.Lm)} m</b>`) + `</p>`;
  return s;
}

/* El material va al principio de la segunda hoja: en la primera ya no cabe y
   se desbordaba a una página suelta, sin cabecera. */
function materialEstructura(R) {
  const esCarril = R.elemento === 'carril' && R.mejorCarril;
  const el = esCarril ? R.mejorCarril.c : R.gob.tab.perfil;
  let s = `<h3>Material de la estructura</h3>`;
  if (esCarril) {
    s += lista([
      ['Elemento', el.familia === 'perfil'
        ? 'Perfiles metálicos hincados, alma perpendicular al paramento'
        : 'Carriles hincados, patín contra el terreno'],
      ['Designación', el.nom],
      ['Separación adoptada', abajo(R.mejorCarril.s) + ' m'],
      ['Área de la sección', f1(el.A) + ' cm²'],
      ['Momento de inercia Ix', f0(el.Ix) + ' cm⁴'],
      ['Módulo resistente W', f0(el.W) + ' cm³'],
      ['Masa lineal', f1(el.kg) + ' kg/m'],
      ['Límite elástico', f0(R.inp.fyC) + ' MPa · ' + (R.EX && R.EX.gM0 ? 'γM0 = ' + f2(R.inp.gM) + ' (UNE-EN 1993-5) sobre los esfuerzos de cálculo' : 'γM = ' + f2(R.inp.gM))],
    ]);
  } else {
    s += lista([
      ['Elemento', 'Pantalla continua de tablestacas'],
      ['Designación', el ? el.nom : '—'],
      ['Serie y familia', el ? (el.serie || '—') + ' · ' + (el.fam || '—') : '—'],
      ['Ancho útil / canto / espesor', el ? `${f0(el.b)} / ${f0(el.h)} / ${el.e ? f1(el.e) : '—'} mm` : '—'],
      ['Momento de inercia I', el ? f0(el.I) + ' cm⁴/m' : '—'],
      ['Módulo resistente W', el ? f0(el.W) + ' cm³/m' : '—'],
      ['Peso', el ? f1(el.peso) + ' kg/m²' : '—'],
      ['Acero', f0(R.inp.fyT) + ' MPa · ' + (R.EX && R.EX.gM0 ? 'γM0 = ' + f2(R.inp.gM) + ' (UNE-EN 1993-5) sobre los esfuerzos de cálculo' : 'γM = ' + f2(R.inp.gM))],
      R.EX && R.EX.gM0
        ? ['Momento resistente Mc,Rd', pareja(R.gob.tab.E.Mmax, R.gob.tab.cap.M, R.gob.tab.cumple, 1)[1] + ' kN·m/m (W·fy/γM0, UNE-EN 1993-5)']
        : ['Momento admisible', pareja(R.gob.tab.E.Mmax, R.gob.tab.cap.M, R.gob.tab.cumple, 1)[1] + ' kN·m/m'
          + (R.gob.tab.cap.catalogo ? (R.gob.tab.cap.reescalado ? ' (de catálogo, llevado al γM del proyecto)' : ' (de catálogo)') : ' (W·fy/γM)')],
    ]);
  }
  return s;
}

/* ============================================================
   2 · Terreno, excavación y agua
   ============================================================ */
function terrenoYExcavacion(R, m) {
  let s = materialEstructura(R);
  s += `<h3>Datos básicos del suelo</h3>`;
  s += `<p class="nota">Valores característicos introducidos. Los de cálculo salen de `
     + `aplicarles los coeficientes del apartado de configuración.</p>`;
  /* como en GEO5: δ en grados y el peso sumergido; la clasificación, si la tiene */
  const estrCar = R.estratosCar || R.estratos;
  s += tabla(
    ['Nº', 'Nombre', 'Clase', 'Comport.', 'e [m]', 'φ′ [°]', 'c′ [kPa]', 'cu [kPa]',
     'γ [kN/m³]', 'γsu [kN/m³]', 'δ [°]', 'N SPT', 'kh [kN/m³]'],
    estrCar.map((x, i) => [
      String(i + 1), x.n, x.clase || '—', x.dr === 'coh' ? 'cohesivo' : 'granular',
      f2(x.e), f1(x.phi), f1(x.c), f1(x.cu), f1(x.g), f1(gammaSumergido(x)), f1((+x.phi || 0) * (+x.dd || 0)), f0(x.N), f0(x.kh),
    ]), 'ajustada');
  /* presión en reposo: solo si algún estrato no usa el K0 de Jaky por defecto */
  if (estrCar.some(x => x.k0)) {
    const tipo = { nocoh: 'no cohesivo · Jaky con OCR', coh: 'cohesivo · ν/(1 − ν)', dado: 'dado' };
    s += tabla(['Nº', 'Nombre', 'Tipo de cálculo de K0', 'ν', 'OCR', 'K0'],
      estrCar.map((x, i) => [String(i + 1), x.n, tipo[x.k0] || 'no cohesivo · Jaky', f2(x.nu), f2(x.OCR),
        f2(k0Suelo(x, 1 - Math.sin((+x.phi || 0) * Math.PI / 180)))]), 'ajustada');
  }

  if (R.estratos !== R.estratosCar) {
    s += `<h3>Valores de cálculo del terreno</h3>`;
    s += tabla(['Nº', 'Nombre', 'φ′d [°]', 'c′d [kPa]', 'cud [kPa]'],
      R.estratos.map((x, i) => [String(i + 1), x.n, f1(x.phi), f1(x.c), f1(x.cu)]));
  }

  s += `<h3>Excavación</h3>`;
  const T = R.inp.terreno || { forma: 'horizontal' };
  const conTalud = T.forma !== 'horizontal' && T.beta > 0;
  const formaTxt = !conTalud ? 'Detrás de la estructura el terreno es horizontal.'
    : T.forma === 'talud'
      ? `Detrás de la estructura el terreno sube desde la coronación en talud indefinido de β = <b>${f0(T.beta)}°</b>.`
      : T.forma === 'talud-meseta'
        ? `Detrás de la estructura el terreno sube desde la coronación en talud de β = <b>${f0(T.beta)}°</b> `
          + `hasta <b>${f2(T.ht)} m</b> de altura y sigue horizontal.`
        : `Detrás de la estructura hay una berma horizontal de <b>${f2(T.b)} m</b>; después el terreno sube en `
          + `talud de β = <b>${f0(T.beta)}°</b> hasta <b>${f2(T.ht)} m</b> de altura y sigue horizontal.`;
  s += `<p>El suelo del lado de la excavación está rebajado <b>${f2(R.inp.H)} m</b> `
     + `respecto de la coronación. ${formaTxt}</p>`;
  if (conTalud) {
    s += `<p class="nota">` + (T.forma === 'talud'
      ? 'Empuje activo de Coulomb (Müller-Breslau) con el ángulo del talud, estrato a estrato.'
      : 'El terreno por encima de la coronación se trata como bandas de sobrecarga de peso γ·h (γ del '
        + 'primer estrato): cada escalón actúa sobre la pantalla entre las líneas trazadas desde su borde '
        + 'con φ′ y con 45° + φ′/2 (ČSN 73 0037).')
      + ' En la estabilidad global ese terreno pesa sobre las rebanadas del trasdós sin aportar resistencia.</p>';
  }

  s += `<h3>Influencia del agua</h3>`;
  const nfT = R.inp.nfT, H = R.inp.H;
  if (R.inp.sinAgua) s += `<p>No se considera nivel freático: el agua queda fuera del cálculo, por decisión del
    redactor. No hay presiones de agua en el trasdós ni en el intradós y no procede el sifonamiento.</p>`;
  else s += `<p>` + (nfT >= H
    ? `El nivel freático del trasdós está a ${f2(nfT)} m, por debajo del fondo de excavación.`
    : `El nivel freático del trasdós está a ${f2(nfT)} m, dentro de la altura libre.`)
    + ` En el intradós, el agua se sitúa ${f2(R.inp.nfI)} m por debajo del fondo.`
    + ` Peso específico del agua γw = ${f2(GW)} kN/m³.`
    + (R.inp.conSif ? '' : ' El sifonamiento no se tiene en cuenta, por decisión del redactor: su factor de seguridad se da como información y no cuenta en el veredicto.')
    + `</p>`;

  s += `<h3>Sobrecargas</h3>`;
  s += `<p>Sobrecarga uniforme en el trasdós q = <b>${f1(+m.cargas.q)} kPa</b> (valor característico)`
     + (Math.abs(R.inp.q - (+m.cargas.q)) > 1e-6
        ? `, que entra en el cálculo como ${f1(R.inp.q)} kPa por efecto de los coeficientes.` : '.')
     + `</p>`;
  s += `<p class="nota">`
     + (m.hip.optMin ? 'Se aplica empuje activo mínimo en cohesivos (0,25·σv). ' : '')
     + (m.hip.optGrieta ? 'Se considera la grieta de tracción rellena de agua. ' : '')
     + `Adherencia trasdós-acero a/cu = ${f2(m.hip.alfa)}.</p>`;

  /* Los apoyos con que se ha calculado la pared. En el foso no son los de m.geom: son los
     niveles de arriostramiento del recinto (viga de reparto en anillo, con o sin codales). */
  const esFoso = m.tipo === 'foso' && m.foso;
  const apoyos = esFoso ? ((R.modelo && R.modelo.geom && R.modelo.geom.apoyos) || []) : (m.geom.apoyos || []);
  if (apoyos.length && esFoso) {
    const niv = nivelesFoso(m.foso);
    const tipo = z => {
      const n = niv.find(x => Math.abs(x.z - z) < 1e-6);
      if (!n) return 'Viga de reparto en anillo';
      return 'Viga de reparto en anillo'
        + (n.arriostramiento === 'codales' ? ` con codales (${+n.nB || 0} cruzando B, ${+n.nL || 0} cruzando L)` : ', sin codales')
        + (+n.escuadra > 0 ? ` y escuadras a ${f2(+n.escuadra)} m de las esquinas` : '');
    };
    s += `<h3>Apoyos</h3>`;
    s += tabla(['Nivel', 'Tipo', 'Cota z [m]', 'Rigidez'],
      apoyos.map((a, i) => [a.etiqueta || String(i + 1), tipo(+a.z), f2(+a.z), 'apoyo rígido (anillo)']));
    s += `<p class="nota">La pared se calcula apoyada en ${apoyos.length === 1 ? 'el nivel de arriostramiento' : 'los ' + apoyos.length + ' niveles de arriostramiento'} `
       + `del recinto, con todos puestos (estado final). El anillo, los codales y su pandeo se comprueban en «Recinto del foso».</p>`;
  } else if (apoyos.length) {
    s += `<h3>Apoyos</h3>`;
    s += tabla(['Nivel', 'Tipo', 'Cota z [m]', 'Rigidez k [kN/m/m]'],
      apoyos.map((a, i) => [
        String(i + 1), a.tipo === 'anclaje' ? 'Tirante o anclaje' : 'Codal o viga riostra',
        f2(+a.z), f0(+a.k)]));
  } else {
    s += `<h3>Apoyos</h3><p>Sin apoyos: la estructura trabaja en voladizo.</p>`;
  }
  return s;
}

/* ============================================================
   3 · Resultados
   ============================================================ */
function resultados(R, m) {
  const esCarril = R.elemento === 'carril' && R.mejorCarril;
  const D = R.D != null ? R.D : R.gob.tab.D;

  let s = `<h2>Resultados del análisis</h2>`;
  s += `<p class="nota">Fase determinante: ${R.gob.fase === 'CP'
    ? 'corto plazo (tensiones totales, cu)' : 'largo plazo (tensiones efectivas, φ′ y c′)'}.`
     /* 3.21.0 */
     + (R.soloCortoPlazo ? ' Se considera solo la situación a corto plazo por tratarse de una obra provisional de '
       + 'corta duración: el largo plazo (drenado) no se ha comprobado. Corresponde al redactor justificar que la '
       + 'excavación permanece abierta menos tiempo del que tarda el terreno cohesivo en consolidar.' : '')
     + `</p>`;

  s += `<h3>${R.verif && !R.alargada && !R.porEnfoque1 ? 'Solución verificada' : 'Solución adoptada'}</h3>`;
  if (R.alargada) s += `<p class="nota">${esc(explicaAlargada(R.alargada, R.EX))}</p>`;
  else if (R.porEnfoque1) s += `<p class="nota">Enfoque 1 de EN 1997: ${R.verif.Dv > R.porEnfoque1.Dpropia + 0.005 ? `esta combinación pedía D = ${f2(R.porEnfoque1.Dpropia)} m y la ${R.porEnfoque1.otra} pide más. ` : ''}Las dos combinaciones se han comprobado con la misma pantalla, D = ${f2(R.verif.Dv)} m, longitud ${f2(R.inp.H + R.verif.Dv)} m, y se presenta la que gobierna.</p>`;
  else if (R.verif) s += `<p class="nota">Verificación de la longitud dada, L = ${f2(R.inp.H + R.verif.Dv)} m: hinca D = ${f2(R.verif.Dv)} m `
    + `frente a ${isFinite(R.verif.Dnec) ? f2(R.verif.Dnec) + ' m necesarios' : 'ninguna que equilibre'}`
    + (R.verif.FSalc != null ? `; con ella, ${R.EX.teoria === 'lsd' ? 'hay equilibrio con el pasivo dividido hasta ' : 'el factor de seguridad sobre el pasivo es '}${f2(R.verif.FSalc)} (exigido ${f2(R.inp.FS)})` : '')
    + '.</p>';
  if (esCarril) {
    const c = R.mejorCarril;
    const nEl = c.c.familia === 'perfil' ? 'perfil' : 'carril';
    s += lista([
      [nEl === 'perfil' ? 'Perfil hincado' : 'Carril', c.c.nom],
      ['Profundidad de hinca D', arriba(c.D) + ' m'],
      ['Longitud por ' + nEl, arriba(c.L) + ' m'],
      ['Separación entre ' + nEl + 'es', abajo(c.s) + ' m'],
      [R.EX && R.EX.geo5 ? 'Reducción de las presiones bajo el fondo' : 'Ancho eficaz del pasivo',
        (R.EX && R.EX.geo5 ? '(1,5·b + 0,5 m)/s ≤ 1' : 'mín(3·b, s)') + ' → factor ' + f2(c.f)],
      ['Momento de cálculo', pareja(c.M, c.c.W * R.sadmC / 1000, c.M <= c.c.W * R.sadmC / 1000 * TOL, 1)[0] + ' kN·m por ' + nEl],
      [R.EX && R.EX.gM0 ? 'Momento resistente Mc,Rd' : 'Momento admisible', pareja(c.M, c.c.W * R.sadmC / 1000, c.M <= c.c.W * R.sadmC / 1000 * TOL, 1)[1] + ' kN·m por ' + nEl],
      ...filasMedicion(R.medicion),
    ]);
  } else {
    const t = R.gob.tab;
    s += lista([
      ['Tablestaca', t.perfil ? t.perfil.nom : '—'],
      ['Profundidad de hinca D', arriba(D) + ' m'],
      ['Longitud total', arriba(R.inp.H + D) + ' m'],
      ['Momento de cálculo', pareja(t.E.Mmax, t.cap.M, t.cumple, 1)[0] + ' kN·m/m'],
      [R.EX && R.EX.gM0 ? 'Momento resistente Mc,Rd' : 'Momento admisible', pareja(t.E.Mmax, t.cap.M, t.cumple, 1)[1] + ' kN·m/m'],
      ['Aprovechamiento', f0(100 * t.E.Mmax / Math.max(t.cap.M, 1e-9)) + ' %'],
      ...filasMedicion(R.medicion).filter(([k]) => k !== 'Longitud de cada tablestaca'),
    ]);
  }

  s += `<h3>Distribución de presiones y esfuerzos a lo largo de la estructura</h3>`;
  s += tabla(['Profundidad [m]', 'Activo σa [kPa]', 'Agua u [kPa]',
              'Pasivo σp [kPa]', 'Neto [kPa]',
              esCarril ? 'Cortante [kN]' : 'Cortante [kN/m]', esCarril ? 'Momento [kN·m]' : 'Momento [kN·m/m]'],
    muestreoPresiones(R), 'numerica');
  s += `<p class="nota">Neto: activo y agua menos el pasivo dividido por ${f2(R.inp.FS)}. Cortante y momento de `
     + `cálculo${esCarril ? ', por elemento,' : ''} del modelo de la estructura sobre el terreno.</p>`;

  if ((R.apoyosProyecto || []).length) {
    s += `<h3>Fuerzas en los apoyos</h3>`;
    s += tabla(['Nivel', 'Tipo', 'Cota z [m]', 'Winkler [kN/m]',
                'Áreas tributarias [kN/m]', 'De cálculo [kN/m]'],
      R.apoyosProyecto.map((a, i) => [
        String(i + 1), a.tipo === 'anclaje' ? 'Tirante' : 'Codal',
        f2(a.z), f1(a.Rw), f1(a.Rt), f1(a.R)]));
    s += `<p class="nota">Se adopta la mayor de las dos estimaciones.</p>`;
  }

  const desp = R.despElem || R.desp;
  if (desp) {
    s += `<h3>Movimientos en servicio</h3>`;
    s += lista([
      ['Movimiento en cabeza', (desp.vHead < 0 ? '-' : '') + arriba(Math.abs(desp.vHead), 1) + ' mm'],
      ['Movimiento máximo', f1(desp.vMax) + ' mm a ' + f2(desp.zMax) + ' m'],
      ['Empotramiento plastificado', f0(100 * (desp.plast || 0)) + ' %'],
      ['Representatividad del modelo', desp.fiable ? 'aceptable' : 'baja, resultado orientativo'],
    ]);
  }
  return s;
}

/** Toma de las leyes una muestra legible a lo largo de la estructura, con los
    puntos singulares. En cada apoyo el cortante salta: se da justo encima y
    justo debajo, como dos filas a la misma profundidad. */
function muestreoPresiones(R) {
  const P = R.gob.P, n = P.n;
  const D = R.D != null ? R.D : R.gob.tab.D;
  const zMax = Math.min((n - 1) * DZ, R.inp.H + D);
  const marcas = new Set([0, R.inp.H, +zMax.toFixed(2)]);
  let ac = 0;
  R.estratos.forEach(s => { ac += +s.e || 0; if (ac < zMax) marcas.add(+ac.toFixed(2)); });
  if (R.inp.nfT < zMax) marcas.add(+(+R.inp.nfT).toFixed(2));
  const paso = Math.max(0.25, Math.ceil(zMax / 12 * 4) / 4);
  for (let z = 0; z <= zMax + 1e-9; z += paso) marcas.add(+z.toFixed(2));
  const apoyos = new Set((R.apoyosProyecto || []).map(a => +(+a.z).toFixed(2)));
  apoyos.forEach(z => marcas.add(z));

  /* el momento, interpolado; el cortante, la pendiente de la ley de momentos en
     el tramo de encima (lado −1) o en el de debajo (lado +1) */
  const ley = leyesEsfuerzos(R);
  const tramo = (z, lado) => {
    const zs = ley.zs;
    let k = 1;
    while (k < zs.length - 1 && (lado < 0 ? zs[k] < z - 1e-9 : zs[k] <= z + 1e-9)) k++;
    return k;
  };
  const enLey = (z, lado) => {
    if (!ley || z > ley.zs[ley.zs.length - 1] + 1e-6) return null;
    const { zs, Ms } = ley, k = tramo(z, lado), dz = zs[k] - zs[k - 1];
    const t = dz > 0 ? Math.min(Math.max((z - zs[k - 1]) / dz, 0), 1) : 0;
    return { M: Ms[k - 1] + (Ms[k] - Ms[k - 1]) * t, V: dz > 0 ? (Ms[k] - Ms[k - 1]) / dz : 0 };
  };
  const filas = [];
  [...marcas].filter(z => z >= 0 && z <= zMax + 1e-9).sort((a, b) => a - b).forEach(z => {
    const i = Math.min(Math.round(z / DZ), n - 1);
    const pa = P.pa[i], u = P.uw[i], pp = i >= P.iH ? P.pp[i] : 0;
    (apoyos.has(z) ? [-1, 1] : [z > 0 ? 1 : -1]).forEach(lado => {
      const e = enLey(z, lado);
      filas.push([f2(z), f1(pa), f1(u), f1(pp), f1(pa + u - pp / R.inp.FS),
                  e ? f1(e.V) : '—', e ? f1(e.M) : '—']);
    });
  });
  return filas;
}

/* ============================================================
   4 · Gráficos
   ============================================================ */
/* Los tirantes, cuando los hay: lo que hay que perforar. */
function tirantes(R) {
  const T = R.tirantes;
  let s = `<h3>Tirantes anclados al terreno</h3>`;
  s += `<p class="nota">El bulbo arranca por detrás de la cuña activa, que sube desde la punta
    de la pantalla con 45° + φ′/2 = ${f1(T.lista[0].theta)}°, con un resguardo del mayor valor
    entre 1,5 m y H/5. La longitud libre respeta además el mínimo de UNE-EN 1537. El bulbo
    admisible mide de 3 a 10 m, que es donde se moviliza entero; la longitud obtenida de cada
    tirante es la de la tabla.</p>`;
  /* VI03: la longitud obtenida fuera del intervalo admisible se dice aparte */
  T.lista.forEach((t, i) => { if (t.Lb > 10 + 1e-9) s += `<p class="nota mal">Tirante ${i + 1}: el bulbo necesario `
    + `(${f2(t.Lb)} m) pasa de los 10 m admisibles: no cumple.</p>`; });
  s += tabla(['Nivel', 'z (m)', 'β (°)', 'PN (kN)', 'Pd (kN)', 'Libre (m)', 'Bulbo (m)', 'Total (m)',
              'τ (kPa)', 'Ra,d (kN)', 'Tendón (kN)', 'Adherencia (kN)'],
    T.lista.map((t, i) => ['Tirante ' + (i + 1), f2(t.z), f0(t.beta), f1(t.PN), f1(t.Pd),
      f2(t.Lw), f2(t.Lb), f2(t.Ltot), f0(t.tau), f1(t.Rd), f1(t.RdTendon), f1(t.RdAdh)]));
  s += lista([
    ['Separación horizontal', f2(T.lista[0].sh) + ' m'],
    ['Diámetro de perforación', f0(T.lista[0].dp) + ' mm'],
    ['Situación del anclaje', T.lista[0].situacion + ' · Pd = ' + f2(T.lista[0].F) + '·PN · arrancamiento con FR = '
      + f2(T.lista[0].FR) + ' · tendón con fpk/1,30 y fp0,1k/1,15 · adherencia con fbpd = ' + f2(T.lista[0].fbpd) + ' MPa (UNE-EN 1992-1-1 8.10.2.3)'],
    ...T.lista.map((t, i) => ['Tirante ' + (i + 1),
      t.nCord + (t.nCord > 1 ? ' cordones' : ' cordón') + ' de 0,6" Y1860S7 · bulbo en '
      + (t.capas.join(' + ') || '—')]),
    ['Componente vertical sobre la pantalla', f1(T.Nv) + ' kN/m'],
    /* IX-01: el reparto de la viga de atado continua */
    ...(T.lista.some(t => t.fApoyo > 1 + 1e-9) ? [['Reparto en la viga de atado', T.lista.map((t, i) => (T.lista.length > 1 ? 'tirante ' + (i + 1) + ': ' : '')
      + 'el más cargado de ' + t.apoyos + ' recibe ' + f2(t.fApoyo) + ' veces la carga repartida (PN ' + f1(t.PN) + ' frente a ' + f1(t.PNmed) + ' kN)').join(' · ')]] : []),
  ]);
  if (T.lista.some(t => t.fApoyo > 1 + 1e-9)) s += `<p class="nota">La viga de atado es continua sobre los tirantes: cada uno recibe la reacción de su
    apoyo, que en el más cargado puede pasar de la carga repartida por la separación. PN, Pd, el bulbo, el
    tendón y la adherencia se calculan con la del más cargado; la componente vertical y el bloque de Kranz,
    con la repartida.</p>`;
  /* VI03: el origen de τ, el de cada tirante (dato del proyecto o estimado del terreno) */
  const manual = T.lista.every(t => t.tauOrigen === 'manual'), estimado = T.lista.every(t => t.tauOrigen === 'estimado');
  const deBulbo = T.lista.every(t => t.tauOrigen === 'bulbo');
  /* enlace con GeoTrack Bulbo: los estratos con su adherencia de la Guía de la DGC */
  const conBulbo = (R.estratosCar || R.estratos || []).filter(L => +L.tauBulbo > 0 && L.tauBulboHuella === huellaEstrato(L));
  s += `<p class="nota">${manual ? `El rozamiento unitario del bulbo (τ = ${f0(T.lista[0].tau)} kPa) es un dato del proyecto, `
      + `impuesto por el usuario; no se ha deducido del terreno.`
    : deBulbo ? `El rozamiento unitario del bulbo es la adherencia admisible de la Guía para el
    diseño y la ejecución de anclajes al terreno en obras de carretera (DGC, 2001), apartado 3.2.2.2, por el F3 del
    anclaje (τ = a<sub>adm</sub>·F3), que aquí se vuelve a minorar con el mismo F<sub>R</sub>.`
    : estimado ? `El rozamiento unitario del bulbo es un valor estimado, deducido del
    golpeo o de la resistencia sin drenaje del estrato.`
    : 'El rozamiento unitario del bulbo es, en cada tirante, el dato del proyecto, el de la Guía de anclajes de la DGC o el estimado del terreno.'}${conBulbo.length && !manual
      ? ' Estratos con la adherencia de la Guía de anclajes de la DGC: ' + conBulbo.map(L => esc(L.n) + ' (τ = ' + f0(L.tauBulbo) + ' kPa)').join('; ') + '.' : ''} La longitud definitiva se fija con los
    ensayos de idoneidad y de aceptación de UNE-EN 1537: ningún tirante se da por bueno sin
    tirar de él. La componente vertical se ha incluido en el equilibrio vertical de la
    pantalla.</p>`;
  T.lista.forEach((t, i) => t.avisos.forEach(a => {
    s += `<p class="nota">Tirante ${i + 1}: ${esc(a)}</p>`;
  }));

  if (R.kranz) {
    const K = R.kranz;
    s += `<h3>Estabilidad del conjunto anclado</h3>`;
    s += `<p class="nota">Cada tirante puede cumplir por separado y caerse el conjunto: si
      desliza el macizo que contiene los bulbos, se lleva por delante la pantalla. El bloque
      de Kranz va de la pantalla al pie, sube por una recta hasta el centro del bulbo y cierra
      con una vertical hasta la superficie; sobre él actúan su peso con la sobrecarga, el
      empuje que la pantalla le devuelve, el activo de la cara trasera, la reacción del plano
      con el rozamiento agotado y el propio tirante. Se compara el esfuerzo que el bloque
      podría dar con el que de verdad lleva.</p>`;
    s += tabla(['Bloque hasta', 'x del bulbo (m)', 'z del bulbo (m)', 'Plano (°)',
                'Peso (kN/m)', 'A posible (kN/m)', 'A real (kN/m)', 'FS', 'Veredicto'],
      K.niveles.map(k => ['Tirante ' + k.nivel, f2(k.xM), f2(k.zM), f1(k.theta),
        f1(k.W), f1(k.Apos), f1(k.A), abajo(k.FS), k.cumple ? 'CUMPLE' : 'NO CUMPLE']));
    s += `<p class="nota">Seguridad exigida ${f2(K.exigido)} según DIN 4125, que pide 1,5 en
      obra definitiva y admite 1,3 en provisional. Parámetros medios hasta la punta:
      φ′ = ${f1(K.phi)}° y c′ = ${f1(K.c)} kPa. Los empujes son los efectivos del propio
      diagrama de la pantalla; no se añaden presiones de agua sobre las caras del bloque, que
      con nivel freático horizontal se compensan en buena medida.</p>`;
  }
  return s;
}

/* La viga de atado, que es la que hace continuo el apoyo. */
function atado(R) {
  const A = R.atado;
  let s = `<h3>Viga de atado</h3>`;
  if (!A.usar) {
    s += `<p class="nota">No se dispone viga de atado. Conviene recordar que el cálculo de la
      pantalla trata el apoyo como un muelle repartido, en kN por metro de muro, y que esa
      hipótesis la sostiene precisamente la viga: sin ella hay que comprobar aparte la flexión
      horizontal del paramento entre apoyos y el aplastamiento local en cada cabeza.</p>`;
    return s;
  }
  const utiles = A.niveles.filter(x => !x.nula);
  s += `<p class="nota">Recoge la reacción repartida del muro y la lleva a cada codal o
    tirante. Se calcula como viga continua sobre ellos a lo largo de toda la pantalla, con los
    apoyos centrados y vuelos iguales en los dos extremos (ecuación de los tres momentos): se
    toman el mayor momento de apoyos, vanos y arranque de los vuelos, y el mayor cortante, en
    envolvente con el tramo interior (q·s²/10, q·s²/14 y 0,6·q·s), por si la viga tiene empalmes. Sin
    longitud de pantalla se usa el tramo interior, q·s²/10, que no vale para los extremos.${utiles.some(x => !x.cortanteComprobado)
    ? ' El cortante de la viga no se comprueba: queda comprobada solo a flexión.' : ''} El empuje es horizontal, así que flecta en el plano horizontal y se tumba con el
    alma horizontal para hacerlo sobre su eje fuerte, que es lo que aprovecha toda su
    inercia.</p>`;
  if (utiles.some(x => x.pareja)) s += `<p class="nota">Con tirantes la viga son dos perfiles iguales, uno
    encima del otro, separados un hueco por donde pasa el tendón (Ø de perforación + 20 mm, redondeado a
    10 mm, salvo que se fije otro). Trabajan juntos: doble módulo resistente y dos almas a cortante. El
    tirante se tesa contra una chapa de anclaje apoyada en las alas exteriores de los dos perfiles, con
    la cuña de apoyo que da la inclinación. La chapa y la cuña tienen dimensiones tipo, sin
    comprobación: se miden, pero hay que dimensionarlas con el sistema de anclaje elegido.</p>`;
  /* GT2-23: los niveles sin viga dimensionada siguen en la tabla, con su número */
  s += tabla(['Nivel', 'z (m)', 'q (kN/m)', 'Separación (m)', 'M apoyo (kN·m)',
              'M vano (kN·m)', 'V de cálculo (kN)', 'Perfil', 'σ (MPa)', 'kg/m'],
    A.niveles.map((x, i) => x.nula
      ? ['Nivel ' + (i + 1), f2(x.z), '—', '—', '—', '—', '—', 'SIN SOLUCIÓN: ' + (x.motivo || ''), '—', '—']
      : ['Nivel ' + (i + 1), f2(x.z), f1(x.q), f2(x.s), f1(x.Mapoyo),
      f1(x.Mvano), f1(x.V), x.viga.nom + (x.pareja ? ' · hueco ' + x.hueco + ' mm' : ''), f1(x.sig), f1(x.kgm)]));
  const conChapa = utiles.filter(x => x.chapa);
  if (conChapa.length) s += tabla(['Nivel', 'Chapa de anclaje (mm)', 'kg por chapa', 'Chapas', 'kg', 'Cuñas'],
    conChapa.map(x => ['Nivel ' + (A.niveles.indexOf(x) + 1), x.chapa.a + ' × ' + x.chapa.a + ' × ' + x.chapa.t, f1(x.chapa.kg),
      x.chapa.n ? f0(x.chapa.n) : '—', x.kgChapas ? f1(x.kgChapas) : '—', x.chapa.n ? f0(x.chapa.n) + ' ud' : '—']));
  s += lista([
    ['Tensión admisible', f1(A.sadm) + ' MPa · fy ' + f0(A.fy) + ' MPa'],
    ['Acero de atado', f1(A.kgm) + ' kg por metro de muro'
      + (A.kgTot ? ' · ' + f2(A.kgTot / 1000) + ' t en total' : '')],
    ...(A.kgmChapas > 0 ? [['Chapas de anclaje', f1(A.kgmChapas) + ' kg por metro de muro'
      + (A.kgChapas ? ' · ' + f2(A.kgChapas / 1000) + ' t en total' : '')]] : []),
  ]);
  A.avisos.forEach(a => { s += `<p class="nota">${esc(a)}</p>`; });
  return s;
}

/* Los codales, cuando los hay: perfil, separación y cuántos salen. */
function codales(R, m) {
  const K = R.codales;
  const utiles = K.niveles.filter(x => !x.nula);
  let s = `<h3>Codales</h3>`;
  s += `<p class="nota">La reacción del apoyo sale en kN por metro de muro; aquí se convierte
    en piezas. El codal es una barra comprimida que cruza ${f2(K.luz)} m de excavación, así que
    manda el pandeo por su eje débil, con la luz libre entre paramentos y la curva c de
    EN 1993-1-1. Se dispone con el alma vertical para que ese pandeo sea horizontal, paralelo
    al fondo. El peso propio lo flecta sobre el eje fuerte y se suma con la interacción
    N/Nb,Rd + M/MRd ≤ 1, de modo que el axil resistente es Nb,Rd·(1 − M/MRd).</p>`;
  if (utiles.some(x => x.fApoyo > 1 + 1e-9)) s += `<p class="nota">Con viga de atado continua cada codal recibe la
    reacción de su apoyo: N es la del más cargado (${utiles.filter(x => x.fApoyo > 1 + 1e-9).map(x => f2(x.fApoyo) + ' veces R·s').join(', ')}),
    que en la separación automática se vuelve a calcular para cada separación candidata.</p>`;
  s += tabla(['Nivel', 'z (m)', 'R (kN/m)', 'Perfil', 'Separación (m)', 'Por metro',
              'N del más cargado (kN)', 'Nb,Rd (kN)', 'N resistente (kN)', 'χ', 'kg/m de muro'],
    K.niveles.map((x, i) => x.nula      // GT2-22: el nivel sin codal posible sigue, con su número
      ? ['Nivel ' + (i + 1), f2(x.z), f1(x.Rh), 'SIN SOLUCIÓN', '—', '—', '—', '—', '—', '—', '—']
      : ['Nivel ' + (i + 1), f2(x.z), f1(x.Rh), x.perfil.nom,
      f2(x.sep), f2(x.porMetro), pareja(x.N, x.NbRdEf, x.cumple, 1)[0], f1(x.NbRd), pareja(x.N, x.NbRdEf, x.cumple, 1)[1], f2(x.chi), f1(x.kgm)]));
  if (utiles.some(x => x.n)) {
    s += lista([
      ['Codales necesarios', K.niveles.map((x, i) => x.nula ? null : (K.niveles.length > 1 ? 'nivel ' + (i + 1) + ': ' : '')
        + x.n + ' en ' + f1(R.inp.Lm) + ' m de pantalla').filter(Boolean).join(' · ')],
      ['Acero de codales', f2(K.kgTot / 1000) + ' t'],
    ]);
  }
  if (utiles.some(x => x.automatica)) {
    s += `<p class="nota">Con la separación libre no se ha buscado el perfil más ligero sino el
      que menos acero deja por metro de muro: un perfil mayor permite espaciarlos más y suele
      salir más barato que uno pequeño muy repetido.</p>`;
  }
  K.avisos.forEach(a => { s += `<p class="nota">${esc(a)}</p>`; });
  return s;
}

function graficos(R, m, F) {
  let s = '', n = 1;
  /* Foso: antes de la sección, la perspectiva de la vista inicial (picado sobre la esquina,
     con el cuarto de terreno de delante retirado), sin los textos de manejo. */
  /* 3.14.2: también la pantalla corrida, con su vista inicial */
  let juntas = false;
  if (F && F.ok) {
    let p3 = '';
    try { p3 = vistaFoso3D(F, m, { ...CAMARA_FOSO0, informe: true }); } catch { /* sin la figura */ }
    if (p3) {
      juntas = true;
      s += `<div class="junto"><h3>Perspectiva del foso</h3>`
         + `<figure class="fig mitad">${p3}<figcaption>Fig. ${n++} · Perspectiva del recinto con el terreno cortado `
         + `por un cuarto: pared hincada, ${nivelesFoso(m.foso || {}).length > 1 ? 'niveles de arriostramiento' : 'viga de reparto'}`
         + `${(F.codales && F.codales.length) || (F.niveles || []).some(x => (x.codales || []).length) ? ' y codales' : ''}.</figcaption></figure>`;
    }
  } else if (R && R.gob) {
    let p3 = '';
    try { p3 = vista3D(R, { az: null, el: null, zoom: 1, px: 0, py: 0, informe: true }); } catch { /* sin la figura */ }
    if (p3 && !/Calcula para ver/.test(p3)) {
      juntas = true;
      const disc = R.elemento === 'carril' && R.mejorCarril;
      s += `<div class="junto"><h3>Perspectiva de la pantalla</h3>`
         + `<figure class="fig mitad">${p3}<figcaption>Fig. ${n++} · Perspectiva de un tramo de la pantalla `
         + `(${disc ? (R.mejorCarril.c.familia === 'perfil' ? 'perfiles hincados' : 'carriles hincados') : 'tablestacas'})`
         + `${(R.inp.apoyos || []).length ? ' con sus apoyos' : ''}, en el terreno.</figcaption></figure>`;
    }
  }
  s += `<h3>Sección transversal</h3>`;
  let fig = '';
  if (F && F.ok) {
    try { fig = seccionFoso(F, m); } catch { /* el informe sigue sin la figura */ }
  } else {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 900 560');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    try { dibujarSeccion(svg, m, R); fig = svg.outerHTML; } catch { fig = ''; }
  }
  s += `<figure class="fig${juntas ? ' mitad' : ''}">${fig}<figcaption>Fig. ${n++} · Sección transversal`
     + (F && F.ok ? ' del recinto, con las dos paredes, la viga de coronación y el codal.'
                  : ' con estratos, niveles freáticos, sobrecarga y apoyos.')
     + `</figcaption></figure>` + (juntas ? `</div>` : '');
  /* La perspectiva y la sección comparten hoja (las dos a media hoja) y los esfuerzos pasan
     a la siguiente: así ninguna figura se parte entre páginas. */
  const paginas = [];
  if (juntas) { paginas.push(s); s = ''; }

  s += `<h3>Leyes de esfuerzos y deformada</h3>`;
  s += `<figure class="fig">${vistaEsfuerzos(R).replace(/^<div class="esfuerzos">|<\/div>$/g, '')}`
     + `<figcaption>Fig. ${n++} · Presión neta del modelo sobre la estructura, momento y cortante de cálculo, `
     + `y deformada en servicio.</figcaption></figure>`;
  paginas.push(s);
  return paginas;
}

/* ============================================================
   4 bis · Estabilidad global, con el círculo pésimo dibujado
   ============================================================ */
function estabilidadGlobal(R, m, n) {
  const c = R.glob.crit;
  const lg = R.dic && R.dic.R ? R.dic.R.find(x => x.c === 'Estabilidad global del conjunto') : null;
  let s = `<h2>Estabilidad global</h2>`;
  let fig = '';
  try { fig = circuloPantalla(m, R, { alto: 500 }); } catch { /* el informe sigue sin la figura */ }
  if (fig) s += `<figure class="fig">${fig}<figcaption>Fig. ${n} · Círculo pésimo de Bishop simplificado, `
     + `con la pantalla y ${R.tirantes ? 'los tirantes' : 'los estratos'} a escala.</figcaption></figure>`;
  s += lista([
    ['Método', 'Bishop simplificado, con círculos que pasan por debajo de la punta de la pantalla'],
    ['Círculo pésimo', `centro x = ${f2(c.xc)} m, y = ${f2(c.yc)} m · radio ${f2(c.R)} m`],
    ['Círculos probados', f0(R.glob.n)],
    ['Seguridad', `${textoFS(c)} · exigido ${f2(R.EX.glo)} · ${veredictoLinea(lg)}`],   // GT2-37: el del dictamen
  ]);
  if (lg && lg.noResuelto) s += `<p class="nota">${esc(lg.v)}${lg.n ? '. ' + esc(lg.n) : ''}</p>`;
  s += `<p class="nota">Centro medido desde la pantalla hacia la excavación (x) y desde la coronación hacia `
     + `arriba (y). ${R.tirantes ? 'Los tirantes no se cuentan en el equilibrio del círculo, del lado de la '
     + 'seguridad; su bulbo debe quedar fuera de él.' : ''}</p>`;
  return s;
}

/* ============================================================
   3 bis · El recinto cerrado
   ------------------------------------------------------------
   Solo aparece en los proyectos de foso. Lo que cambia respecto
   de una pantalla corrida es la coronación: deja de ser una
   viga aislada y pasa a ser un anillo.
   ============================================================ */
function recintoDelFoso(F, m) {
  return F.niveles && F.niveles.length > 1 ? recintoVariosNiveles(F, m) : recintoUnNivel(F, m);
}

const filaCarga = c => (c ? [['Origen de la carga', 'interacción suelo-pared ' + f1(c.Rw)
  + ' kN/m · reparto tributario' + (c.rotula ? ' con rótula en el fondo ' : ' ') + f1(c.Rt)
  + ' kN/m · se toma la mayor: ' + (c.manda === 'interaccion' ? 'la interacción' : 'el tributario')]] : []);
const NOTA_CARGA = `<p class="nota">La carga del anillo es la mayor de dos: la reacción del apoyo en el
    modelo de interacción suelo-pared y el reparto por áreas tributarias. En el reparto, el tramo entre el
    último nivel y el fondo de la excavación se toma como un vano entre ese nivel y una rótula en el fondo:
    el nivel recoge la parte que le corresponde y el resto lo lleva el terreno bajo el fondo, como en los
    métodos de presión aparente. Los codales se reparten en vanos iguales entre las escuadras.</p>`;

/* Varios niveles de arriostramiento: un resumen y, nivel a nivel, el anillo y sus codales. */
function recintoVariosNiveles(F, m) {
  let s = `<h2>Recinto cerrado y niveles de arriostramiento</h2>`;
  s += `<p class="nota">El recinto se arriostra en ${F.niveles.length} niveles. En cada uno, un
    anillo de viga contra la cara interior de la pared trabaja como un pórtico cerrado: los lados
    se empotran entre sí en las esquinas y el cortante de cada lado entra como axil en el
    perpendicular. La pared se calcula con todos los niveles como apoyos rígidos, en su estado
    final de excavación; la carga de cada nivel es la mayor entre la reacción del modelo elástico
    y el reparto por áreas tributarias, con una rótula en el fondo de la excavación para el último
    nivel. Las fases intermedias de excavación, con los niveles
    inferiores aún sin colocar, no se comprueban. El empuje se obtiene en deformación plana, sin
    descontar el arqueo tridimensional del terreno, del lado de la seguridad.</p>`;
  s += `<h3>Geometría del recinto</h3>`;
  s += lista([
    ['Luces libres en planta', f2(F.B) + ' × ' + f2(F.L) + ' m'],
    ['Superficie excavada', f1(F.area) + ' m²'],
    ['Perímetro hincado', f2(F.perimetro) + ' m'],
  ]);
  s += `<h3>Niveles de arriostramiento</h3>`;
  s += tabla(['Nivel', 'Cota z (m)', 'Arriostramiento', 'q (kN/m)', 'Viga', 'Aprov.', 'Codales', 'Veredicto'],
    F.niveles.map(x => {
      const ok = !!(x.vigaElegida && x.vigaElegida.cumple)
        && [...x.codales, ...(x.escuadras || [])].every(c => c.pandeo && c.pandeo.cumple);
      return [x.nombre, f2(x.z), x.arriostramiento === 'codales' ? 'codales interiores' : 'solo el anillo',
        f1(x.q), x.vigaElegida ? x.vigaElegida.viga.nom : '—',
        x.vigaElegida ? f0(100 * x.vigaElegida.aprov) + ' %' : '—',
        [...x.codales.map(c => c.n + ' × ' + (c.perfil ? c.perfil.nom : '—')),
         ...(x.escuadras || []).map(c => '4 escuadras ' + (c.perfil ? c.perfil.nom : '—'))].join(' · ') || '—',
        ok ? 'CUMPLE' : 'NO CUMPLE'];
    }));
  s += lista([
    ['Acero de los anillos', f2(F.acero) + ' t'],
    ['Acero de codales', f2(F.aceroCodales) + ' t'],
  ]);
  F.niveles.forEach(x => {
    const v = x.vigaElegida;
    s += `<h3>${x.nombre} · z = ${f2(x.z)} m · q = ${f1(x.q)} kN/m</h3>`;
    if (x.carga) s += lista(filaCarga(x.carga));
    s += tabla(['Lado', 'Tramo mayor entre apoyos (m)', 'M en apoyos y esquinas (kN·m)', 'M en vano (kN·m)',
                'M máximo (kN·m)', 'Axil máximo (kN)'],
      x.lados.map(l => [l.nombre, f2(l.luz), f1(l.Mapoyo != null ? l.Mapoyo : l.Mesq), f1(l.Mvano), f1(l.M), f1(l.N)]));
    if (v) s += lista([
      ['Viga', v.viga.nom + (x.perfil ? ' (impuesta)' : ' (la más ligera que cumple)')
        + ' · alma horizontal, contra la cara interior del perfil hincado'],
      ...(v.punto ? [['Punto más desfavorable', describirPunto(v.punto, x.escuadra)
        + ' · M ' + f1(v.punto.M) + ' kN·m · N ' + f1(v.punto.N) + ' kN · pandeo con ' + f2(v.punto.tramo) + ' m']] : []),
      ['Tensiones M/Wy + N/(χ·A)', f1(v.sM) + ' + ' + f1(v.sN) + ' = ' + pareja(v.s, v.sadm, v.s <= v.sadm * TOL, 1).join(' MPa frente a ')
        + ' MPa · χ = ' + f2(v.chi)],
      ...((v.cortante) ? [['Cortante VEd / Vb,Rd', pareja(v.cortante.VEd, v.cortante.VRd, v.cortante.usoV <= TOL, 1).join(' kN frente a ')
        + ' kN (' + f0(100 * v.cortante.usoV) + ' %) · Av = ' + (v.viga.almas > 1 ? v.viga.almas + '·' : '') + '(h − 2·tf)·tw = ' + f0(v.cortante.Av) + ' mm²'
        + (v.cortante.rho > 0 ? ' · ρ = ' + f2(v.cortante.rho) + ', límite elástico del alma reducido a (1 − ρ)·fy' : ' · sin reducción del momento (VEd ≤ 0,5·Vb,Rd)')]] : []),
      ['Aprovechamiento', f0(100 * v.aprov) + ' % · ' + (v.cumple ? 'CUMPLE' : 'NO CUMPLE')],
      ['Acero del anillo', f2(x.acero) + ' t'],
    ]);
    if (x.codales.length || (x.escuadras || []).length) s += tabla(['Pieza', 'Número', 'Longitud (m)', 'Banda tributaria (m)',
                'Perfil', 'N (kN)', 'N resistente (kN)', 'Veredicto'],
      [...x.codales, ...(x.escuadras || [])].map(c => [
        c.pieza === 'escuadra' ? 'Escuadras a ' + f2(c.d) + ' m de la esquina' : 'Cruzan ' + c.direccion,
        f0(c.n), f2(c.longitud), c.pieza === 'escuadra' ? '—' : f2(c.trib),
        c.perfil ? c.perfil.nom : '—', c.pandeo ? pareja(c.N, c.pandeo.NbRdEf, c.pandeo.cumple, 1)[0] : f1(c.N),
        c.pandeo ? pareja(c.N, c.pandeo.NbRdEf, c.pandeo.cumple, 1)[1] : '—',
        c.pandeo && c.pandeo.cumple ? 'CUMPLE' : c.pandeo && c.pandeo.aplicable === false ? 'NO VERIFICABLE' : 'NO CUMPLE']));
    s += codalesCelosia(x.codales, x.nombre, x.perfilCodal);
    s += codalesCelosia(x.escuadras || [], x.nombre, x.perfilEscuadra);
  });
  s += `<p class="nota">El anillo se resuelve como pórtico cerrado por rigidez: la viga con su flexión y su
    axil, cargada hacia dentro con la reacción q de la pared, y los codales y las escuadras como bielas
    que unen dos puntos del marco. Así cada lado ve sus apoyos reales y la continuidad con los lados
    perpendiculares y sus codales; el momento de esquina y el axil de cada lado salen del equilibrio del
    conjunto, y el axil de cada codal y de cada escuadra es el que le da el marco (se dimensiona con el
    mayor de su dirección). La viga se comprueba en todo el perímetro, punto a punto, con
    σ = M/Wy + N/(χ·A); χ es el del pandeo en el plano del anillo con el tramo entre apoyos que
    contiene el punto. El punto más desfavorable es el de mayor σ.</p>`;
  s += `<p class="nota">Los codales y las escuadras se
    comprueban a pandeo por su eje débil con la luz libre del recinto (curva c de EN 1993-1-1), con
    el alma vertical, y con la flexión de su peso propio (N/Nb,Rd + M/MRd ≤ 1).</p>`;
  if (F.niveles.some(x => x.codales.some(c => c.pandeo && c.pandeo.celosia))) s += notaCelosia();
  s += `<figure class="fig">${vistaPlanta(F)}<figcaption>Fig. 4 · Planta del recinto, con el
    perfil hincado, el anillo del nivel más cargado y los esfuerzos de cada lado.</figcaption></figure>`;
  return s;
}

function recintoUnNivel(F, m) {
  const v = F.vigaElegida;
  let s = `<h2>Recinto cerrado y anillo de coronación</h2>`;
  s += `<p class="nota">El perímetro cerrado hace que la viga de coronación trabaje como un
    pórtico cerrado, con los codales y las escuadras como apoyos. El empuje de cada paño se obtiene en deformación plana, sin
    descontar el arqueo tridimensional del terreno, lo que queda del lado de la seguridad en un
    foso estrecho y profundo. La viga se supone apoyo rígido de la pared.</p>`;

  s += `<h3>Geometría del recinto</h3>`;
  s += lista([
    ['Luces libres en planta', f2(F.B) + ' × ' + f2(F.L) + ' m'],
    ['Superficie excavada', f1(F.area) + ' m²'],
    ['Perímetro hincado', f2(F.perimetro) + ' m'],
    ['Cota de la viga de coronación', f2(F.niveles && F.niveles[0] ? F.niveles[0].z : +m.foso.zViga)
      + ' m bajo coronación'],
    ['Arriostramiento interior', F.arriostramiento === 'codales'
      ? 'codales interiores' : 'ninguno · solo el anillo'],
    ['Reacción de la pared sobre la viga', f2(F.q) + ' kN/m'],
    ...filaCarga(F.carga),
  ]);
  s += NOTA_CARGA;

  s += `<h3>Esfuerzos en el anillo</h3>`;
  s += tabla(['Lado', 'Tramo mayor entre apoyos (m)', 'M en apoyos y esquinas (kN·m)', 'M en vano (kN·m)',
                'M máximo (kN·m)', 'Axil máximo (kN)'],
      F.lados.map(l => [l.nombre, f2(l.luz), f1(l.Mapoyo != null ? l.Mapoyo : l.Mesq), f1(l.Mvano), f1(l.M), f1(l.N)]));
  s += `<p class="nota">El anillo se resuelve como pórtico cerrado por rigidez: la viga con su flexión y su
    axil, cargada hacia dentro con la reacción q de la pared, y los codales y las escuadras como bielas
    que unen dos puntos del marco. Así cada lado ve sus apoyos reales y la continuidad con los lados
    perpendiculares y sus codales; el momento de esquina y el axil de cada lado salen del equilibrio del
    conjunto, y el axil de cada codal y de cada escuadra es el que le da el marco (se dimensiona con el
    mayor de su dirección). La viga se comprueba en todo el perímetro, punto a punto, con
    σ = M/Wy + N/(χ·A); χ es el del pandeo en el plano del anillo con el tramo entre apoyos que
    contiene el punto. El punto más desfavorable es el de mayor σ.</p>`;

  s += `<h3>Comprobación de la viga de coronación</h3>`;
  s += `<p class="nota">El empuje del terreno es horizontal, así que el anillo flecta en el
    plano horizontal. La viga se tumba con el alma horizontal para que esa flexión sea sobre
    su eje fuerte: es la disposición que aprovecha toda la inercia del perfil, y por eso el
    módulo que gobierna es Wy.</p>`;
  s += lista([
    ['Perfil', v.viga.nom + ((F.niveles && F.niveles[0] ? F.niveles[0].perfil : m.foso.perfil)
      ? ' (impuesto)' : ' (el más ligero que cumple)')],
    ['Disposición', 'alma horizontal, por dentro del recinto y contra la cara interior '
      + 'del perfil hincado'],
    ['Módulo resistente Wy', f1(v.viga.Wy) + ' cm³ · eje fuerte, que es el que trabaja'],
    ['Área', f1(v.viga.A) + ' cm²'],
    ['Tensión por flexión M/Wy', f1(v.sM) + ' MPa'],
    ...(v.punto ? [['Punto más desfavorable', describirPunto(v.punto, F.escuadra)
      + ' · M ' + f1(v.punto.M) + ' kN·m · N ' + f1(v.punto.N) + ' kN']] : []),
    ['Tensión por axil con su pandeo N/(χ·A)', f1(v.sN) + ' MPa · χ = ' + f2(v.chi)
      + ', en el plano del anillo con el tramo de ' + f2(v.peor.luz) + ' m entre apoyos'],
    ['Tensión total', f1(v.s) + ' MPa frente a ' + f1(v.sadm) + ' MPa admisibles'],
    ...((v.cortante) ? [['Cortante VEd / Vb,Rd', pareja(v.cortante.VEd, v.cortante.VRd, v.cortante.usoV <= TOL, 1).join(' kN frente a ')
        + ' kN (' + f0(100 * v.cortante.usoV) + ' %) · Av = ' + (v.viga.almas > 1 ? v.viga.almas + '·' : '') + '(h − 2·tf)·tw = ' + f0(v.cortante.Av) + ' mm²'
        + (v.cortante.rho > 0 ? ' · ρ = ' + f2(v.cortante.rho) + ', límite elástico del alma reducido a (1 − ρ)·fy' : ' · sin reducción del momento (VEd ≤ 0,5·Vb,Rd)')]] : []),
    ['Aprovechamiento', f0(100 * v.aprov) + ' %'],
    ['Veredicto', v.cumple ? 'CUMPLE' : 'NO CUMPLE'],
    ['Acero del anillo', f2(F.acero) + ' t'],
  ]);

  if (F.codales.length || (F.escuadras || []).length) {
    s += `<h3>${(F.escuadras || []).length ? 'Codales interiores y escuadras' : 'Codales interiores'}</h3>`;
    s += tabla(['Pieza', 'Número', 'Longitud (m)', 'Banda tributaria (m)',
                'Perfil', 'N (kN)', 'N resistente (kN)', 'Veredicto'],
      [...F.codales, ...(F.escuadras || [])].map(c => [
        c.pieza === 'escuadra' ? 'Escuadras a ' + f2(c.d) + ' m de la esquina' : 'Cruzan ' + c.direccion,
        f0(c.n), f2(c.longitud), c.pieza === 'escuadra' ? '—' : f2(c.trib),
        c.perfil ? c.perfil.nom : '—', c.pandeo ? pareja(c.N, c.pandeo.NbRdEf, c.pandeo.cumple, 1)[0] : f1(c.N),
        c.pandeo ? pareja(c.N, c.pandeo.NbRdEf, c.pandeo.cumple, 1)[1] : '—',
        c.pandeo && c.pandeo.cumple ? 'CUMPLE' : c.pandeo && c.pandeo.aplicable === false ? 'NO VERIFICABLE' : 'NO CUMPLE']));
    s += `<p class="nota">El codal se comprueba a pandeo por su eje débil con la luz libre del
      recinto, sin descontar el canto de las vigas contra las que topa, lo que queda del lado
      seguro; curva c de EN 1993-1-1. Se dispone con el alma vertical, de modo que
      ese pandeo ocurre en horizontal, paralelo al fondo de la excavación, que es donde se
      puede arriostrar. El peso propio lo flecta sobre el eje fuerte y se suma al pandeo
      (N/Nb,Rd + M/MRd ≤ 1). Acero de codales: ${f2(F.aceroCodales)} t.</p>`;
    if (F.codales.some(c => c.pandeo && c.pandeo.celosia))
      s += codalesCelosia(F.codales, '', F.niveles && F.niveles[0] ? F.niveles[0].perfilCodal : m.foso.perfilCodal) + notaCelosia();
    if ((F.escuadras || []).some(c => c.pandeo && c.pandeo.celosia))
      s += codalesCelosia(F.escuadras, '', m.foso.perfilEscuadra);
  }

  s += `<figure class="fig">${vistaPlanta(F)}<figcaption>Fig. 4 · Planta del recinto, con el
    perfil hincado, el anillo de coronación y los esfuerzos de cada lado.</figcaption></figure>`;
  return s;
}

/* Los codales de celosía, con la comprobación de EN 1993-1-1, 6.4, escrita entera. */
function codalesCelosia(codales, nivel, pedido) {
  return codales.filter(c => c.pandeo && c.pandeo.celosia && c.perfil).map(c => {
    const p = c.pandeo, e = p.enN, k = c.perfil, ch = k.cordon;
    const cuadrada = k.forma === 'cuadrada', pie = !cuadrada && !!p.dePie;
    const forzada = pedido === CODAL_CELOSIA;
    const eleccion = pedido && !forzada ? 'impuesta en el proyecto'
      : !p.cumple ? (forzada ? 'forzada en celosía' : 'automática')
        + ': nada del catálogo resiste el codal; se da la pieza más resistente'
      : cuadrada ? (forzada ? 'forzada en celosía: ninguna plana cumple'
                            : 'automática: ni los perfiles laminados ni las celosías planas del catálogo resisten el pandeo')
        + '; como último recurso, la celosía cuadrada más ligera que cumple'
      : forzada ? 'forzada en celosía: la plana más ligera que cumple'
      : 'automática: ningún perfil laminado del catálogo resiste el pandeo; la celosía plana más ligera que cumple';
    let s = `<h3>${esc((nivel ? nivel + ' · ' : '') + (c.pieza === 'escuadra' ? 'Escuadras de celosía' : 'Codal de celosía que cruza ' + c.direccion)
      + ' · ' + k.nom)}</h3>`;
    const f3 = x => x.toFixed(3).replace('.', ',');
    const filas = [
      ['Elección', eleccion],
      ['Sección', cuadrada
        ? 'celosía cuadrada de ' + f0(k.h) + ' mm de canto: cuatro angulares ' + ch.nom
          + ' en las esquinas y diagonales ' + k.diagonal.nom + ' alternas en las cuatro caras, sin montantes'
        : pie ? 'celosía plana de pie, de ' + f0(k.h) + ' mm de canto: cordones ' + ch.nom
          + ' arriba y abajo, con el alma horizontal, y diagonales ' + k.diagonal.nom + ' alternas en '
          + (p.n > 1 ? 'dos planos' : 'su plano') + ', sin montantes'
        : 'celosía plana tumbada, de ' + f0(k.h) + ' mm de ancho: cordones ' + ch.nom
          + ' uno a cada lado, con el alma vertical, y diagonales ' + k.diagonal.nom + ' alternas en '
          + (p.n > 1 ? 'dos planos horizontales, arriba y abajo' : 'el plano horizontal, sobre las alas de arriba')
          + ', sin montantes'],
      ['Geometría', 'h0 = ' + f0(p.h0 * 1000) + ' mm entre ejes de los cordones · nudos de un cordón cada a = '
        + f2(p.a) + ' m · diagonal d = ' + f2(p.d) + ' m · ' + f1(p.recuadros) + ' recuadros en ' + f2(c.longitud) + ' m'
        + (p.aplicable ? '' : ' · MENOS DE TRES: EN 1993-1-1, 6.4, NO ES APLICABLE')],
      ['Peso', f1(k.kg) + ' kg/m · ' + f2(k.kg * c.longitud * c.n / 1000) + ' t'
        + (c.n > 1 ? ' los ' + f0(c.n) : '')],
      [cuadrada ? 'En cada dirección' : pie ? 'En su plano, vertical' : 'En su plano, horizontal', 'Ieff = 0,5·h0²·Ach = ' + f0(p.Ieff) + ' cm⁴'
        + (cuadrada ? ', con Ach = 2 angulares' : '') + ' · i = ' + f1(p.i) + ' cm · λ = ' + f0(p.lambda)
        + ' · Ncr = π²·E·Ieff/L² = ' + f0(p.Ncr) + ' kN · Sv = n·E·Ad·a·h0²/(2·d³) = ' + f0(p.Sv)
        + ' kN, con n = ' + p.n + (cuadrada ? ' caras' : '')],
    ];
    if (e.inestable) {
      filas.push(['Segundo orden', 'N = ' + f1(c.N) + ' kN no deja margen: 1 − N/Ncr − N/Sv ≤ 0. La celosía es inestable con este axil.']);
    } else {
      filas.push(
        cuadrada || pie
          ? ['Momento de segundo orden', 'MEd = (N·e0 + Mpp)/(1 − N/Ncr − N/Sv) = (' + f1(c.N) + ' · '
            + f3(p.e0) + ' + ' + f2(p.Mpp) + ')/(1 − ' + f3(c.N / p.Ncr) + ' − ' + f3(c.N / p.Sv) + ') = ' + f1(e.MEd)
            + ' kN·m · imperfección e0 = L/500 = ' + f0(p.e0 * 1000) + ' mm y Mpp, el momento de su peso, '
            + (pie ? 'los dos en el plano de la celosía' : 'en el mismo plano, que es el pésimo')]
          : ['Momento de segundo orden', 'MEd = N·e0/(1 − N/Ncr − N/Sv) = ' + f1(c.N) + ' · '
            + f3(p.e0) + '/(1 − ' + f3(c.N / p.Ncr) + ' − ' + f3(c.N / p.Sv) + ') = ' + f1(e.MEd)
            + ' kN·m, en horizontal · imperfección e0 = L/500 = ' + f0(p.e0 * 1000) + ' mm · el peso propio '
            + 'flecta en vertical y lo lleva cada cordón (abajo)'],
        ...(cuadrada ? [
          ['Angular más comprimido', 'Nch,Ed = N/4 + MEd/(2·h0) = ' + arriba(e.Nch, 1) + ' kN'],
          ['Angular entre nudos', 'a pandeo con a = ' + f2(p.a) + ' m por su eje v-v: λ = ' + f0(p.lamPl)
            + ', χ = ' + f2(p.chiPl) + ' (curva b) · ' + pareja(e.Nch, p.NbPl, e.uPl <= TOL, 1).join(' kN frente a ')
            + ' kN de Nb,Rd'],
        ] : [
          ['Cordón más comprimido', 'Nch,Ed = N/2 + MEd/h0 = ' + arriba(e.Nch, 1) + ' kN'],
          [pie ? 'Cordón en su plano' : 'Cordón en horizontal', 'a pandeo entre nudos, con a = ' + f2(p.a) + ' m y su eje débil: λ = ' + f0(p.lamPl)
            + ', χ = ' + f2(p.chiPl) + ' (curva ' + ch.curvaPlano + ') · ' + pareja(e.Nch, p.NbPl, e.uPl <= TOL, 1).join(' kN frente a ')
            + ' kN de Nb,Rd'],
          pie ? ['Cordón fuera del plano', 'a pandeo con toda la longitud del codal, ' + f2(c.longitud) + ' m, y su eje fuerte: λ = '
            + f0(p.lamFu) + ', χ = ' + f2(p.chiFu) + ' (curva ' + ch.curvaFuera + ') · '
            + pareja(e.Nch, p.NbFu, e.uFu <= TOL, 1).join(' kN frente a ') + ' kN de Nb,Rd']
          : ['Cordón en vertical', 'a pandeo con toda la longitud del codal, ' + f2(c.longitud) + ' m, y su eje fuerte: λ = '
            + f0(p.lamFu) + ', χ = ' + f2(p.chiFu) + ' (curva ' + ch.curvaFuera + '), Nb,Rd = ' + f1(p.NbFu)
            + ' kN · con la mitad del peso: Mv = (Mpp/2)/(1 − Nch,Ed/Ncr,ch) = (' + f2(p.Mpp) + '/2)/(1 − '
            + f3(e.Nch / p.NcrCh) + ') = ' + f2(e.Mv) + ' kN·m, Wy = ' + f0(p.Wy) + ' cm³ · Nch,Ed/Nb,Rd + Mv/(Wy·fyd) = '
            + pareja(e.uFu, 1, e.uFu <= TOL, 2).join(' ≤ ')],
        ]),
        ['Diagonal', 'VEd = 4·MEd/L = ' + f1(e.VEd) + ' kN · Nd = VEd·d/(n·h0) = '
          + pareja(e.Nd, p.NbD, e.uD <= TOL, 1).join(' kN frente a ') + ' kN de Nb,Rd · λ = ' + f0(p.lamD)
          + ', χ = ' + f2(p.chiD) + ' (curva b)'],
      );
    }
    const manda = (cuadrada ? { diagonal: 'la diagonal', plano: 'el angular entre nudos' }
      : pie ? { diagonal: 'la diagonal', fuera: 'el cordón fuera del plano', plano: 'el cordón en su plano' }
      : { diagonal: 'la diagonal', fuera: 'el cordón en vertical, con su peso', plano: 'el cordón en horizontal, entre nudos' })[e.manda]
      || 'la pieza más cargada';
    filas.push(['Axil útil', 'NRd = ' + pareja(c.N, p.NbRdEf, p.cumple, 1)[1] + ' kN: el axil que lleva '
      + manda + ' a su resistencia · N = ' + pareja(c.N, p.NbRdEf, p.cumple, 1)[0] + ' kN · '
      + (p.cumple ? 'CUMPLE' : 'NO CUMPLE')]);
    return s + lista(filas);
  }).join('');
}

function notaCelosia() {
  return `<p class="nota">Las celosías solo se usan como codales del foso: en automático, cuando
    ningún perfil laminado del catálogo resiste el pandeo, o siempre que el proyecto lo fuerce. Son
    planas y van tumbadas, con un cordón a cada lado y el alma vertical: el ancho de la celosía
    recoge el pandeo horizontal, que es el que no se puede arriostrar, y en vertical cada cordón
    pandea por su eje fuerte con toda la longitud del codal y lleva la mitad del peso propio, que lo
    flecta y se amplifica con su axil. En su plano se
    comprueban como barras compuestas en celosía según EN 1993-1-1, 6.4: imperfección e0 = L/500,
    momento de segundo orden con la carga crítica de la inercia eficaz y la rigidez a cortante de
    las diagonales, axil en el cordón más comprimido y su pandeo entre nudos, y axil en la diagonal
    con el cortante VEd = 4·MEd/L, que queda del lado seguro frente al π·MEd/L de la norma. En
    vertical, el cordón más comprimido se comprueba con su axil entero, sin contar con que el otro,
    menos cargado, lo sujete: Nch,Ed/Nb,Rd + Mv/(Wy·fyd) ≤ 1. Si el codal se apoya en vertical en
    algún punto intermedio, la comprobación queda del lado seguro. Si el proyecto la pone de pie,
    con los cordones arriba y abajo y el alma horizontal, el canto recoge el peso propio junto con
    la imperfección, MEd = (N·e0 + Mpp)/(1 − N/Ncr − N/Sv), y fuera del plano, que entonces es el
    horizontal, el cordón se comprueba a pandeo con todo el codal, sin peso que lo flecte. Las celosías cuadradas, de cuatro angulares con diagonales en las cuatro caras,
    son el último recurso: solo se usan si ninguna plana cumple. Son iguales en las dos direcciones;
    cada par de angulares hace de cordón y el angular más comprimido, N/4 + MEd/(2·h0), se comprueba
    entre nudos por su eje v-v. No se comprueban las uniones de las diagonales ni las placas de testa.</p>`;
}

/* ============================================================
   5 · Verificaciones
   ============================================================ */
function verificaciones(R) {
  const dic = R.dic;
  let s = `<h2>Verificaciones</h2>`;

  const filas = g => dic.R.filter(x => x.g === g).map(x => [
    x.c, x.v, x.e, x.off ? 'NO SE TIENE EN CUENTA' : x.ok ? 'CUMPLE' : x.recom ? 'RECOMENDACIÓN' : 'NO CUMPLE', x.n || '']);

  s += `<h3>El elemento hincado</h3>`;
  s += tabla(['Comprobación', 'Obtenido', 'Exigido', 'Resultado', 'Referencia'],
             filas('elemento'), 'verif');
  s += `<p class="veredicto-informe ${dic.okElemento ? 'ok' : 'mal'}">`
     + `${dic.okElemento ? 'El elemento CUMPLE' : 'El elemento NO CUMPLE'}</p>`;

  s += `<h3>El sistema con el terreno</h3>`;
  s += tabla(['Comprobación', 'Obtenido', 'Exigido', 'Resultado', 'Referencia'],
             filas('sistema'), 'verif');
  s += `<p class="veredicto-informe ${dic.okSistema ? 'ok' : 'mal'}">`
     + `${dic.okSistema ? 'El sistema CUMPLE' : 'El sistema NO CUMPLE'}</p>`;

  if ((R.avisos || []).length) {
    s += `<h3>Avisos del cálculo</h3><ul class="avisos-informe">`
       + R.avisos.map(a => `<li>${esc(a)}</li>`).join('') + `</ul>`;
  }

  s += `<h3>Alcance</h3>`;
  s += `<p class="nota">Herramienta de predimensionamiento. No sustituye al proyecto ni al `
     + `estudio geotécnico. Se comprueban la pared, los codales, las vigas de reparto y `
     + `los anclajes, con el pandeo de los elementos comprimidos, y el cortante de la pared `
     + (opciones.cortanteVigas
       ? `y de las vigas de reparto con su interacción con la flexión. No se comprueban los `
         + `movimientos inducidos en estructuras vecinas, la clase de sección del perfil ni la `
         + `carga concentrada del codal sobre el alma de la viga. `
       : `(tablestacas, carriles o perfiles) con su interacción con la flexión. No se comprueban `
         + `el cortante de las vigas de reparto y de los codales, los movimientos inducidos en `
         + `estructuras vecinas ni la clase de sección del perfil. `)
     + `Los datos de catálogo deben `
     + `contrastarse con la ficha del suministrador.</p>`;
  return s;
}

/* ============================================================
   Utilidades de maquetación
   ============================================================ */
export function lista(pares) {
  return `<dl class="datos-informe">`
       + pares.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v || '—')}</dd>`).join('')
       + `</dl>`;
}

export function tabla(cab, filas, clase = '') {
  if (!filas.length) return '';
  return `<table class="tabla-informe ${clase}">`
       + `<thead><tr>${cab.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>`
       + `<tbody>${filas.map(f => `<tr>${f.map((c, i) => {
           const cl = i === 3 && clase === 'verif'
             ? (String(c) === 'CUMPLE' ? ' class="ok"' : String(c) === 'NO SE TIENE EN CUENTA' ? ' class="nc"' : String(c) === 'RECOMENDACIÓN' ? ' class="rec"' : ' class="mal"') : '';
           return `<td${cl}>${esc(c)}</td>`;
         }).join('')}</tr>`).join('')}</tbody></table>`;
}
