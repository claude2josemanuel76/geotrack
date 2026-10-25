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
import { GW, DZ } from '../core/calculo.js';
import { vistaEsfuerzos, leyesEsfuerzos } from './esfuerzos.js';
import { circuloPantalla } from './circulo.js';
import { vistaPlanta, seccionFoso } from './fosovista.js';
import { dibujarSeccion } from './dibujo.js';

const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const f0 = x => (x === null || x === undefined || !isFinite(x) ? '—' : String(Math.round(x)));
export const esc = s => String(s === null || s === undefined ? '' : s)
  .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const fecha = s => {
  if (!s) return '—';
  const p = String(s).split('-');
  return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : esc(s);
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
    ...(R.codales && R.codales.niveles.some(x => !x.nula) ? [codales(R, m)] : []),
    ...(R.tirantes ? [tirantes(R)] : []),
    graficos(R, m, F),
    ...(F && F.ok && F.vigaElegida ? [recintoDelFoso(F, m)] : []),
    ...(R.glob && R.glob.crit ? [estabilidadGlobal(R, m, F && F.ok && F.vigaElegida ? 4 : 3)] : []),
    verificaciones(R, m),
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
      </div>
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
    ['Cálculo del empuje activo', 'Coulomb con rozamiento trasdós-acero'],
    ['Cálculo del empuje pasivo', 'Coulomb con δ ≤ φ′/3, topado en 1,5·Kp de Rankine'],
    ['Módulo de reacción del suelo', 'por estrato, elastoplástico (Winkler)'],
    ['Metodología de verificación', EX.ref],
    ['Situación de diseño', EX.situa === 'ex' ? 'extraordinaria' : 'permanente o transitoria'],
  ]);

  const uno = x => Math.abs((x ?? 1) - 1) < 1e-9;
  s += tabla(['Coeficiente', 'Símbolo', 'Valor'], [
    ['Minoración de tan φ′', 'γφ′', f2(EX.gPhi)],
    ['Minoración de la cohesión', 'γc′', f2(EX.gC)],
    ['Minoración de la resistencia sin drenaje', 'γcu', f2(EX.gCu)],
    ['Mayoración de la acción permanente', 'γG', f2(EX.gG)],
    ['Mayoración de la acción variable', 'γQ', f2(EX.gQ)],
    ['Minoración del empuje pasivo', 'γR', f2(EX.gR)],
    ['Divisor adoptado sobre el pasivo', '—', f2(R.inp.FS)],
    ['Estabilidad global exigida', 'FS', f2(EX.glo)],
    ['Sifonamiento exigido', 'FS', f2(EX.sif)],
    ['Fondo de excavación exigido', 'FS', f2(EX.fon)],
    ['Movimiento admisible en cabeza', '—', f2(EX.des) + ' % de H'],
  ]);
  if (uno(EX.gPhi) && uno(EX.gG)) {
    s += `<p class="nota">Metodología de factor de seguridad: ni las acciones ni la `
       + `resistencia del terreno se afectan por coeficientes; la seguridad se exige `
       + `como factor sobre el empuje pasivo y sobre cada mecanismo.</p>`;
  }

  s += `<h3>Geometría de la estructura</h3>`;
  s += `<p>Longitud de estructura = <b>${f2(L)} m</b> · altura libre H = <b>${f2(R.inp.H)} m</b>`
     + ` · empotramiento D = <b>${f2(R.D != null ? R.D : R.gob.tab.D)} m</b>`
     + ` · longitud de pantalla = <b>${f2(R.inp.Lm)} m</b></p>`;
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
      ['Separación adoptada', f2(R.mejorCarril.s) + ' m'],
      ['Área de la sección', f1(el.A) + ' cm²'],
      ['Momento de inercia Ix', f0(el.Ix) + ' cm⁴'],
      ['Módulo resistente W', f0(el.W) + ' cm³'],
      ['Masa lineal', f1(el.kg) + ' kg/m'],
      ['Límite elástico', f0(R.inp.fyC) + ' MPa · γM = ' + f2(R.inp.gM)],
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
      ['Acero', f0(R.inp.fyT) + ' MPa · γM = ' + f2(R.inp.gM)],
      ['Momento admisible', f1(R.gob.tab.cap.M) + ' kN·m/m'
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
  s += tabla(
    ['Nº', 'Nombre', 'Comport.', 'e [m]', 'φ′ [°]', 'c′ [kPa]', 'cu [kPa]',
     'γ [kN/m³]', 'γsat [kN/m³]', 'δ/φ′', 'N SPT', 'kh [kN/m³]'],
    (R.estratosCar || R.estratos).map((x, i) => [
      String(i + 1), x.n, x.dr === 'coh' ? 'cohesivo' : 'granular',
      f2(x.e), f1(x.phi), f1(x.c), f1(x.cu), f1(x.g), f1(x.gs), f2(x.dd), f0(x.N), f0(x.kh),
    ]), 'ajustada');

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
        + 'con φ′ y con 45° + φ′/2 (ČSN 73 0037, el método de GEO5).')
      + ' En la estabilidad global ese terreno pesa sobre las rebanadas del trasdós sin aportar resistencia.</p>';
  }

  s += `<h3>Influencia del agua</h3>`;
  const nfT = R.inp.nfT, H = R.inp.H;
  s += `<p>` + (nfT >= H
    ? `El nivel freático del trasdós está a ${f2(nfT)} m, por debajo del fondo de excavación.`
    : `El nivel freático del trasdós está a ${f2(nfT)} m, dentro de la altura libre.`)
    + ` En el intradós, el agua se sitúa ${f2(R.inp.nfI)} m por debajo del fondo.`
    + ` Peso específico del agua γw = ${f2(GW)} kN/m³.</p>`;

  s += `<h3>Sobrecargas</h3>`;
  s += `<p>Sobrecarga uniforme en el trasdós q = <b>${f1(+m.cargas.q)} kPa</b> (valor característico)`
     + (Math.abs(R.inp.q - (+m.cargas.q)) > 1e-6
        ? `, que entra en el cálculo como ${f1(R.inp.q)} kPa por efecto de los coeficientes.` : '.')
     + `</p>`;
  s += `<p class="nota">`
     + (m.hip.optMin ? 'Se aplica empuje activo mínimo en cohesivos (0,25·σv). ' : '')
     + (m.hip.optGrieta ? 'Se considera la grieta de tracción rellena de agua. ' : '')
     + `Adherencia trasdós-acero a/cu = ${f2(m.hip.alfa)}.</p>`;

  if ((m.geom.apoyos || []).length) {
    s += `<h3>Apoyos</h3>`;
    s += tabla(['Nivel', 'Tipo', 'Cota z [m]', 'Rigidez k [kN/m/m]'],
      m.geom.apoyos.map((a, i) => [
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
    ? 'corto plazo (tensiones totales, cu)' : 'largo plazo (tensiones efectivas, φ′ y c′)'}.</p>`;

  s += `<h3>Solución adoptada</h3>`;
  if (esCarril) {
    const c = R.mejorCarril;
    const nEl = c.c.familia === 'perfil' ? 'perfil' : 'carril';
    s += lista([
      [nEl === 'perfil' ? 'Perfil hincado' : 'Carril', c.c.nom],
      ['Profundidad de hinca D', f2(c.D) + ' m'],
      ['Longitud por ' + nEl, f2(c.L) + ' m'],
      ['Separación entre ' + nEl + 'es', f2(c.s) + ' m'],
      ['Ancho eficaz del pasivo', 'mín(3·b, s) → factor ' + f2(c.f)],
      ['Momento de cálculo', f1(c.M) + ' kN·m por ' + nEl],
      ['Momento admisible', f1(c.c.W * R.sadmC / 1000) + ' kN·m por ' + nEl],
      ['Número de ' + nEl + 'es', f0(c.nCarr) + ' en ' + f1(R.inp.Lm) + ' m'],
      ['Acero total', f2(c.kgTot / 1000) + ' t'],
    ]);
  } else {
    const t = R.gob.tab;
    s += lista([
      ['Tablestaca', t.perfil ? t.perfil.nom : '—'],
      ['Profundidad de hinca D', f2(D) + ' m'],
      ['Longitud total', f2(R.inp.H + D) + ' m'],
      ['Momento de cálculo', f1(t.E.Mmax) + ' kN·m/m'],
      ['Momento admisible', f1(t.cap.M) + ' kN·m/m'],
      ['Aprovechamiento', f0(100 * t.E.Mmax / Math.max(t.cap.M, 1e-9)) + ' %'],
      ['Acero total', t.perfil
        ? f2(t.perfil.peso * (R.inp.H + D) * R.inp.Lm / 1000) + ' t' : '—'],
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
      ['Movimiento en cabeza', f1(desp.vHead) + ' mm'],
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
    entre 1,5 m y H/5. La longitud libre respeta además el mínimo de UNE-EN 1537 y la de bulbo
    se mantiene entre 3 y 10 m, que es donde se moviliza entera.</p>`;
  s += tabla(['Nivel', 'z (m)', 'β (°)', 'N (kN)', 'Libre (m)', 'Bulbo (m)', 'Total (m)',
              'τ (kPa)', 'Ra,d (kN)'],
    T.lista.map((t, i) => ['Tirante ' + (i + 1), f2(t.z), f0(t.beta), f1(t.N),
      f2(t.Lw), f2(t.Lb), f2(t.Ltot), f0(t.tau), f1(t.Rd)]));
  s += lista([
    ['Separación horizontal', f2(T.lista[0].sh) + ' m'],
    ['Diámetro de perforación', f0(T.lista[0].dp) + ' mm'],
    ['Seguridad al arrancamiento', f2(T.lista[0].gA)],
    ...T.lista.map((t, i) => ['Tirante ' + (i + 1),
      t.nCord + (t.nCord > 1 ? ' cordones' : ' cordón') + ' de 0,6" Y1860S7 · bulbo en '
      + (t.capas.join(' + ') || '—')]),
    ['Componente vertical sobre la pantalla', f1(T.Nv) + ' kN/m'],
  ]);
  s += `<p class="nota">El rozamiento unitario del bulbo es un valor presuntivo deducido del
    golpeo o de la resistencia sin drenaje del estrato. La longitud definitiva se fija con los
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
        f1(k.W), f1(k.Apos), f1(k.A), f2(k.FS), k.cumple ? 'CUMPLE' : 'NO CUMPLE']));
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
    tirante. Se calcula como viga continua sobre ellos: M = q·s²/10 en el apoyo y q·s²/14 en
    el vano. El empuje es horizontal, así que flecta en el plano horizontal y se tumba con el
    alma horizontal para hacerlo sobre su eje fuerte, que es lo que aprovecha toda su
    inercia.</p>`;
  s += tabla(['Nivel', 'z (m)', 'q (kN/m)', 'Separación (m)', 'M apoyo (kN·m)',
              'M vano (kN·m)', 'V (kN)', 'Perfil', 'σ (MPa)', 'kg/m'],
    utiles.map((x, i) => ['Nivel ' + (i + 1), f2(x.z), f1(x.q), f2(x.s), f1(x.M),
      f1(x.Mvano), f1(x.V), x.viga.nom, f1(x.sig), f1(x.kgm)]));
  s += lista([
    ['Tensión admisible', f1(A.sadm) + ' MPa · fy ' + f0(A.fy) + ' MPa'],
    ['Acero de atado', f1(A.kgm) + ' kg por metro de muro'
      + (A.kgTot ? ' · ' + f2(A.kgTot / 1000) + ' t en total' : '')],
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
  s += tabla(['Nivel', 'z (m)', 'R (kN/m)', 'Perfil', 'Separación (m)', 'Por metro',
              'N (kN)', 'Nb,Rd (kN)', 'N resistente (kN)', 'χ', 'kg/m de muro'],
    utiles.map((x, i) => ['Nivel ' + (i + 1), f2(x.z), f1(x.Rh), x.perfil.nom,
      f2(x.sep), f2(x.porMetro), f1(x.N), f1(x.NbRd), f1(x.NbRdEf), f2(x.chi), f1(x.kgm)]));
  if (utiles.some(x => x.n)) {
    s += lista([
      ['Codales necesarios', utiles.map((x, i) => (utiles.length > 1 ? 'nivel ' + (i + 1) + ': ' : '')
        + x.n + ' en ' + f1(R.inp.Lm) + ' m de pantalla').join(' · ')],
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
  let s = `<h3>Sección transversal</h3>`;
  let fig = '';
  if (F && F.ok) {
    try { fig = seccionFoso(F, m); } catch { /* el informe sigue sin la figura */ }
  } else {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 900 560');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    try { dibujarSeccion(svg, m, R); fig = svg.outerHTML; } catch { fig = ''; }
  }
  s += `<figure class="fig">${fig}<figcaption>Fig. 1 · Sección transversal`
     + (F && F.ok ? ' del recinto, con las dos paredes, la viga de coronación y el codal.'
                  : ' con estratos, niveles freáticos, sobrecarga y apoyos.')
     + `</figcaption></figure>`;

  s += `<h3>Leyes de esfuerzos y deformada</h3>`;
  s += `<figure class="fig">${vistaEsfuerzos(R).replace(/^<div class="esfuerzos">|<\/div>$/g, '')}`
     + `<figcaption>Fig. 2 · Presión neta del modelo sobre la estructura, momento y cortante de cálculo, `
     + `y deformada en servicio.</figcaption></figure>`;
  return s;
}

/* ============================================================
   4 bis · Estabilidad global, con el círculo pésimo dibujado
   ============================================================ */
function estabilidadGlobal(R, m, n) {
  const c = R.glob.crit;
  let s = `<h2>Estabilidad global</h2>`;
  let fig = '';
  try { fig = circuloPantalla(m, R, { alto: 500 }); } catch { /* el informe sigue sin la figura */ }
  if (fig) s += `<figure class="fig">${fig}<figcaption>Fig. ${n} · Círculo pésimo de Bishop simplificado, `
     + `con la pantalla y ${R.tirantes ? 'los tirantes' : 'los estratos'} a escala.</figcaption></figure>`;
  s += lista([
    ['Método', 'Bishop simplificado, con círculos que pasan por debajo de la punta de la pantalla'],
    ['Círculo pésimo', `centro x = ${f2(c.xc)} m, y = ${f2(c.yc)} m · radio ${f2(c.R)} m`],
    ['Círculos probados', f0(R.glob.n)],
    ['Seguridad', `FS = ${f2(c.FS)} · exigido ${f2(R.EX.glo)} · ${c.FS >= R.EX.glo - 0.005 ? 'cumple' : 'NO CUMPLE'}`],
  ]);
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
  const v = F.vigaElegida;
  let s = `<h2>Recinto cerrado y anillo de coronación</h2>`;
  s += `<p class="nota">El perímetro cerrado hace que la viga de coronación trabaje como un
    pórtico: los lados se empotran entre sí en las esquinas y el cortante de cada lado entra
    como axil en el perpendicular. El empuje de cada paño se obtiene en deformación plana, sin
    descontar el arqueo tridimensional del terreno, lo que queda del lado de la seguridad en un
    foso estrecho y profundo. La viga se supone apoyo rígido de la pared.</p>`;

  s += `<h3>Geometría del recinto</h3>`;
  s += lista([
    ['Luces libres en planta', f2(F.B) + ' × ' + f2(F.L) + ' m'],
    ['Superficie excavada', f1(F.area) + ' m²'],
    ['Perímetro hincado', f2(F.perimetro) + ' m'],
    ['Cota de la viga de coronación', f2(+m.foso.zViga) + ' m bajo coronación'],
    ['Arriostramiento interior', F.arriostramiento === 'codales'
      ? 'codales interiores' : 'ninguno · solo el anillo'],
    ['Reacción de la pared sobre la viga', f2(F.q) + ' kN/m'],
  ]);

  s += `<h3>Esfuerzos en el anillo</h3>`;
  s += tabla(['Lado', 'Luz de cálculo (m)', 'M esquina (kN·m)', 'M vano (kN·m)',
              'M de cálculo (kN·m)', 'Axil (kN)'],
    F.lados.map(l => [l.nombre, f2(l.luz), f1(l.Mesq), f1(l.Mvano), f1(l.M), f1(l.N)]));
  s += `<p class="nota">${F.lados[0] && F.lados[0].conCodales
    ? 'Con codales cada lado es viga continua sobre apoyos: M = q·s²/10 en el apoyo y q·s²/14 en el vano.'
    : 'Sin arriostrar, el momento de esquina del anillo rectangular es q·(a³+b³)/[12·(a+b)], que para un recinto cuadrado se reduce al conocido q·a²/12.'}</p>`;

  s += `<h3>Comprobación de la viga de coronación</h3>`;
  s += `<p class="nota">El empuje del terreno es horizontal, así que el anillo flecta en el
    plano horizontal. La viga se tumba con el alma horizontal para que esa flexión sea sobre
    su eje fuerte: es la disposición que aprovecha toda la inercia del perfil, y por eso el
    módulo que gobierna es Wy.</p>`;
  s += lista([
    ['Perfil', v.viga.nom + (m.foso.perfil ? ' (impuesto)' : ' (el más ligero que cumple)')],
    ['Disposición', 'alma horizontal, por dentro del recinto y contra la cara interior '
      + 'del perfil hincado'],
    ['Módulo resistente Wy', f1(v.viga.Wy) + ' cm³ · eje fuerte, que es el que trabaja'],
    ['Área', f1(v.viga.A) + ' cm²'],
    ['Tensión por flexión M/Wy', f1(v.sM) + ' MPa'],
    ['Tensión por axil con su pandeo N/(χ·A)', f1(v.sN) + ' MPa · χ = ' + f2(v.chi)
      + ', en el plano del anillo con la luz del lado'],
    ['Tensión total', f1(v.s) + ' MPa frente a ' + f1(v.sadm) + ' MPa admisibles'],
    ['Aprovechamiento', f0(100 * v.aprov) + ' %'],
    ['Veredicto', v.cumple ? 'CUMPLE' : 'NO CUMPLE'],
    ['Acero del anillo', f2(F.acero) + ' t'],
  ]);

  if (F.codales.length) {
    s += `<h3>Codales interiores</h3>`;
    s += tabla(['Dirección', 'Número', 'Longitud (m)', 'Banda tributaria (m)',
                'Perfil', 'N (kN)', 'N resistente (kN)', 'Veredicto'],
      F.codales.map(c => [
        'Cruzan ' + c.direccion, f0(c.n), f2(c.longitud), f2(c.trib),
        c.perfil ? c.perfil.nom : '—', f1(c.N),
        c.pandeo ? f1(c.pandeo.NbRdEf) : '—',
        c.pandeo && c.pandeo.cumple ? 'CUMPLE' : 'NO CUMPLE']));
    s += `<p class="nota">El codal se comprueba a pandeo por su eje débil con la luz libre del
      recinto, sin descontar el canto de las vigas contra las que topa, lo que queda del lado
      seguro; curva c de EN 1993-1-1. Se dispone con el alma vertical, de modo que
      ese pandeo ocurre en horizontal, paralelo al fondo de la excavación, que es donde se
      puede arriostrar. El peso propio lo flecta sobre el eje fuerte y se suma al pandeo
      (N/Nb,Rd + M/MRd ≤ 1). Acero de codales: ${f2(F.aceroCodales)} t.</p>`;
  }

  s += `<figure class="fig">${vistaPlanta(F)}<figcaption>Fig. 3 · Planta del recinto, con el
    perfil hincado, el anillo de coronación y los esfuerzos de cada lado.</figcaption></figure>`;
  return s;
}

/* ============================================================
   5 · Verificaciones
   ============================================================ */
function verificaciones(R) {
  const dic = R.dic;
  let s = `<h2>Verificaciones</h2>`;

  const filas = g => dic.R.filter(x => x.g === g).map(x => [
    x.c, x.v, x.e, x.ok ? 'CUMPLE' : 'NO CUMPLE', x.n || '']);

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
     + `estudio geotécnico. No se comprueban el dimensionamiento estructural de codales, `
     + `vigas riostras y anclajes, su pandeo, los movimientos inducidos en estructuras `
     + `vecinas, la clase de sección del perfil conformado en frío ni el estado límite de `
     + `cortante. Los datos de catálogo deben contrastarse con la ficha del suministrador.</p>`;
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
             ? (String(c) === 'CUMPLE' ? ' class="ok"' : ' class="mal"') : '';
           return `<td${cl}>${esc(c)}</td>`;
         }).join('')}</tr>`).join('')}</tbody></table>`;
}
