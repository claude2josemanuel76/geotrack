/* ============================================================
   HINCA Suite · Muros de hormigón · Nota de cálculo
   ------------------------------------------------------------
   El mismo documento A4 que la hinca —cada hoja con la cabecera
   de la obra—, con los apartados de la salida de GEO5 para el
   muro en voladizo:

     Entrada de datos
       Proyecto · Configuración · Geometría · Material · Terreno ·
       Agua · Cargas
     Resultados
       Fuerzas sobre el muro · Vuelco · Deslizamiento ·
       Excentricidad y tensiones · Hundimiento · Estabilidad global
     Dimensionado
       Alzado · Zapata · Plano de armado · Mediciones
     Verificaciones
   ============================================================ */
import { tablaTrazabilidad } from '../../core/traza.js';
import { hoja, lista, tabla, esc, fecha } from '../informe.js';
import { PLANTILLAS } from '../../core/muro/modelo.js';
import { estratoEn } from '../../core/calculo.js';
import { fasesDe } from '../../core/muro/calculo.js';
import { textoBarras } from '../../core/muro/seccion.js';
import { areaPorMetro, cuantiasMinimas, GAMMA_C, GAMMA_S } from '../../core/muro/materiales.js';
import { seccionMuro, planoArmado, esfuerzosMuro, verticalCorrida, momentoResistente,
         fuerzasMuroSVG, circuloMuroSVG } from './dibujos.js';
import { abajo, textoFS, veredictoLinea } from '../../core/formato.js';
import { nfDe } from '../../core/agua.js';
import { muro3D, camaraMuroInicial } from './vista3d.js';

const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const f0 = x => (x === null || x === undefined || !isFinite(x) ? '—' : String(Math.round(x)));

const FASE = { CP: 'corto plazo', LP: 'largo plazo' };
const cumple = ok => (ok ? 'cumple' : 'NO CUMPLE');

function figura(dibujar, n, pie) {
  let svg = '';
  try { svg = dibujar(); } catch (e) { console.error(e); }
  return `<figure class="fig">${svg}<figcaption>Fig. ${n} · ${esc(pie)}</figcaption></figure>`;
}

function textoTerreno(T) {
  if (T.forma === 'talud' && T.beta > 0) return `talud indefinido de ${f0(T.beta)}°`;
  if (T.forma === 'talud-meseta' && T.beta > 0) return `talud de ${f0(T.beta)}° y ${f2(T.ht)} m de altura, y meseta`;
  if (T.forma === 'berma-talud' && T.beta > 0) return `berma de ${f2(T.b)} m, talud de ${f0(T.beta)}° y ${f2(T.ht)} m, y meseta`;
  return 'horizontal';
}

/* ============================================================ */
export function informeMuro(R, m, version) {
  if (!R || !R.G) {
    return `<div class="informe"><p class="ayuda perfil-aviso">`
         + `Calcula el muro para poder generar la nota de cálculo.</p></div>`;
  }
  const arm = R.arm || {};
  /* una hoja por bloque, cada una dentro de su A4 */
  const paginas = [
    entradaDatos(R, m),
    datosMuro(R, m),
    fuerzas(R, m),
    estabilidad(R, m),
    figurasEstabilidad(R, m),
    ...(arm.alzado && arm.alzado.vertical ? [alzado(R, m)] : []),
    ...(arm.zapata && arm.zapata.inferior && arm.zapata.superior ? [zapata(R, m)] : []),
    mediciones(R, m),
    verificaciones(R, m, version),
    tablaTrazabilidad(R.comp, { ref: 'CTE DB SE-C (2019)', modulo: 'muro', deltaBase: +m.hip.deltaBase }),   // VI04   // GT-20
  ];
  return `<div class="informe">`
       + paginas.map(c => hoja(m, c)).join('')
       + `</div>`;
}

/* ============================================================
   1 · Entrada de datos
   ============================================================ */
function entradaDatos(R, m) {
  const { G, EX } = R, h = m.hip;
  const fases = fasesDe(m);
  const frente = {
    ninguna: 'no se cuentan',
    reposo: 'empuje en reposo',
    reducido: `pasivo de Rankine reducido al ${f0(100 * h.redPasivo)} %`,
    pasivo: 'pasivo de Rankine completo',
  }[h.frente] || 'no se cuentan';

  let s = `<h1>Cálculo de muro de hormigón armado en voladizo</h1>`;
  s += `<h2>Entrada de datos</h2>`;

  s += `<h3>Proyecto</h3>` + lista([
    ['Obra', m.obra.obra], ['Cliente', m.obra.cliente],
    ['Emplazamiento', m.obra.ubic], ['Expediente', m.obra.expte],
    ['Nota de cálculo', m.obra.nnc], ['Redactor', m.obra.redactor],
    ['Fecha', fecha(m.obra.fecha)], ['Elemento', m.obra.elem],
  ]);

  s += `<h3>Configuración</h3>`;
  s += lista([
    ['Empuje del terreno', h.empuje === 'reposo'
      ? 'en reposo (Jaky; con talud, K0·(1 + sen β))'
      : 'activo de Rankine (con talud, paralelo a la superficie)'],
    ['Plano del empuje', 'para la estabilidad, la vertical por el extremo del talón (las tierras sobre el '
      + 'talón van con el muro); para el armado, el trasdós del alzado'],
    ['Tierras de delante', frente],
    ...(G.diente ? [['Deslizamiento con diente', 'por la superficie de la figura 6.15 del CTE DB SE-C, de la '
      + 'arista de la puntera al pie del diente; el pasivo delante del diente no se cuenta (6.3.3.2.3)']] : []),
    ['Rozamiento en la base', `tan(${f2(h.deltaBase)}·φ′)`
      + (h.adhBase > 0 ? ` y adherencia ${f2(h.adhBase)}·c′` : '')
      + (fases.includes('CP') ? `; a corto plazo, adherencia ${f2(h.adhCu)}·cu` : '')],
    ['Terreno de cimentación', m.cimiento.modo === 'admisible'
      ? `tensión admisible σadm = ${f0(m.cimiento.sadm)} kPa`
      : 'carga de hundimiento de Brinch-Hansen (CTE DB SE-C, anejo F)'
        + (h.empotramiento ? ', con factores de profundidad' : '')],
    ['Sobrecargas sobre el muro', 'no cuentan en vuelco ni en deslizamiento; la excentricidad, las tensiones, '
      + 'el hundimiento y la zapata se comprueban con su peso y sin él'],
    ['Estabilidad global', 'Bishop simplificado con círculos que pasan bajo la zapata'],
    ['Hormigón armado', 'Código Estructural (UNE-EN 1992-1-1): flexión con el diagrama rectangular, '
      + 'cortante sin armadura transversal y fisuración según 7.3.4'],
    ['Acciones en el armado', EX.armado || `${f2(EX.gG)}·G + ${f2(EX.gQ)}·Q`],
    ['Situaciones', fases.length > 1
      ? 'corto plazo (cu, tensiones totales) y largo plazo (c′ y φ′, tensiones efectivas)'
      : 'largo plazo (c′ y φ′, tensiones efectivas)'],
    ['Seguridad', EX.ref],
  ]);

  s += tabla(['Coeficiente', 'Símbolo', 'Valor'], [
    ['Seguridad al vuelco', 'FSv', f2(EX.vuelco)],
    ['Seguridad al deslizamiento', 'FSd', f2(EX.desliz)],
    ...(m.cimiento.modo === 'admisible'
      ? [['Tensión media admisible', 'σadm', f0(m.cimiento.sadm) + ' kPa'],
         ['Tensión máxima en el borde', '1,25·σadm', f0(1.25 * m.cimiento.sadm) + ' kPa']]
      : [['Seguridad al hundimiento', 'FSh', f2(EX.hund)]]),
    ['Estabilidad global', 'FS', f2(EX.glo)],
    ['Excentricidad máxima de la resultante', 'e', 'B/' + EX.excentricidad],
    ['Mayoración de la acción permanente (armado)', 'γG', f2(EX.gG)],
    ['Mayoración de la acción variable (armado)', 'γQ', f2(EX.gQ)],
    ['Minoración del hormigón', 'γc', f2(GAMMA_C)],
    ['Minoración del acero', 'γs', f2(GAMMA_S)],
    ['Casi permanente de la sobrecarga (fisuración)', 'ψ2', f2(h.psi2)],
  ]);
  s += `<p class="nota">La estabilidad se comprueba con factores de seguridad globales: ni las acciones ni el `
     + `terreno se afectan por coeficientes. El armado, en estado límite último con γG·G + γQ·Q; la `
     + `fisuración, con G + ψ2·Q.</p>`;
  return s;
}

/* ============================================================
   1 bis · Geometría, material, terreno, agua y cargas
   ============================================================ */
function datosMuro(R, m) {
  const { G } = R, mat = R.V.ctx.mat;
  const pl = PLANTILLAS.find(p => p.id === G.plantilla) || { nom: G.plantilla };
  let s = `<h3>Geometría del muro</h3>`;
  s += `<p>${esc(pl.nom)} · dimensiones ${R.dims
    ? `obtenidas por el programa, en múltiplos de 5 cm, con el alzado a no más del `
      + `${f1(+m.hip.rhoMax || 0.6)} % de cuantía en el arranque`
    : 'fijadas por el redactor'}.</p>`;
  const inclinado = G.tb <= G.tc + 1e-9 ? 'ninguno: espesor constante'
    : (G.cara === 'intrados' ? 'la cara vista' : 'el trasdós');
  s += tabla(['Dimensión', 'Símbolo', 'Valor'], [
    ['Altura del alzado', 'H', f2(G.H) + ' m'],
    ['Espesor del alzado en coronación', 'tc', f2(G.tc) + ' m'],
    ['Espesor del alzado en la base', 'tb', f2(G.tb) + ' m'],
    ['Paramento inclinado', '—', inclinado],
    ['Ancho de la zapata', 'B', f2(G.B) + ' m'],
    ['Puntera', 'Lp', f2(G.Lp) + ' m'],
    ['Talón', 'Lt', f2(G.Lt) + ' m'],
    ['Canto de la zapata', 'hz', f2(G.hz) + ' m'],
    ['Altura total', 'H + hz', f2(G.Htot) + ' m'],
    ['Tierras delante, sobre la zapata', 'hf', f2(G.hf) + ' m'],
    ...(G.diente ? [['Diente (ancho × altura)', '—', `${f2(G.diente.b)} × ${f2(G.diente.h)} m, `
      + (G.diente.pos === 'alzado' ? 'bajo el alzado' : 'en el extremo del talón')]] : []),
    ['Longitud del muro', 'L', f2(+m.geom.L || 0) + ' m'],
  ], 'numerica');

  s += `<h3>Material del muro</h3>`;
  s += lista([
    ['Hormigón', `${mat.H.nom} · fck ${f0(mat.H.fck)} MPa · fcd ${f1(mat.H.fcd)} MPa · fctm ${f2(mat.H.fctm)} MPa`],
    ['Acero de armar', `${mat.A.id} · fyk ${f0(mat.A.fyk)} MPa · fyd ${f1(mat.A.fyd)} MPa`],
    ['Durabilidad', mat.amb.nom],
    ['Recubrimientos nominales', `alzado ${f0(mat.rec)} mm · zapata ${f0(mat.recZ)} mm`],
    ['Abertura de fisura máxima', `${f1(mat.amb.wmax)} mm en combinación casi permanente`],
    ['Diámetros admitidos', (mat.diametros && mat.diametros.length ? mat.diametros : [10, 12, 16, 20, 25])
      .map(p => 'Ø' + p).join(' · ')],
    ['Peso del hormigón armado', `${f1(mat.peso)} kN/m³`],
  ]);

  s += `<h3>Terreno</h3>`;
  let z = 0;
  const filas = m.estratos.map((e, i) => {
    const z0 = z;
    z += +e.e || 0;
    return [e.n, f2(z0), i === m.estratos.length - 1 ? '…' : f2(z), e.dr === 'coh' ? 'cohesivo' : 'granular',
            f1(+e.g), f1(+e.gs), f1(+e.phi), f1(+e.c), e.dr === 'coh' ? f1(+e.cu) : '—'];
  });
  s += tabla(['Estrato', 'Desde (m)', 'Hasta (m)', 'Comportamiento', 'γ (kN/m³)', 'γsat (kN/m³)',
              'φ′ (°)', 'c′ (kPa)', 'cu (kPa)'], filas, 'numerica ajustada');
  const Lb = estratoEn(m.estratos, G.Htot);
  s += lista([
    ['Terreno del trasdós', textoTerreno(G.terreno)],
    ['Apoyo de la zapata', `a ${f2(G.Htot)} m bajo la coronación, en «${Lb ? Lb.n : '—'}»`],
  ]);
  s += `<p class="nota">Profundidades desde la coronación del muro, que es la del terreno retenido. El último `
     + `estrato se prolonga indefinidamente.</p>`;

  const nfT = nfDe(m, 'nfT'), nfI = nfDe(m, 'nfI');
  s += `<h3>Agua</h3>` + (m.agua && m.agua.sinAgua ? `<p>No se considera nivel freático: el agua queda fuera del cálculo, por decisión del redactor.</p>` : lista([
    ['En el trasdós', nfT < G.Htot ? `a ${f2(nfT)} m bajo la coronación` : 'por debajo de la zapata'],
    ['Delante del muro', nfI < G.yF ? `a ${f2(nfI)} m bajo el terreno` : 'por debajo de la zapata'],
  ]));

  const k = m.cargas, F = k.franja || {};
  s += `<h3>Cargas</h3>`;
  s += tabla(['Carga', 'Valor', 'Naturaleza'], [
    ['Sobrecarga uniforme en el trasdós', f1(+k.q || 0) + ' kPa', 'variable'],
    ...(+F.q > 0 ? [['Sobrecarga en franja',
      `${f1(+F.q)} kPa, de ${f2(+F.a || 0)} a ${f2((+F.a || 0) + (+F.b || 0))} m del trasdós`, 'variable']] : []),
    ...(+k.N ? [['Carga vertical en coronación', f1(+k.N) + ' kN/m', 'permanente']] : []),
    ...(+k.Hc ? [['Fuerza horizontal en coronación', f1(+k.Hc) + ' kN/m', 'variable']] : []),
    ...(+k.Mc ? [['Momento en coronación', f1(+k.Mc) + ' kN·m/m', 'variable']] : []),
  ]);
  /* 3.14.2: la perspectiva del muro, como se ve en la vista inicial */
  s += `<div class="junto"><h3>Perspectiva del muro</h3>`
     + figura(() => muro3D(m, R.G, { ...camaraMuroInicial(), informe: true }, 'transparente'), 1,
              'Perspectiva de un tramo del muro, con el terreno por estratos en transparencia.') + `</div>`;
  return s;
}

/* ============================================================
   2 · Resultados: la sección y las fuerzas
   ============================================================ */
/* Los cantos probados en el dimensionado automático, con su ancho, su armado y su coste. */
function optimizacion(D) {
  const alt = D.alternativas;
  if (!alt || alt.length < 2) return '';
  const P = D.precios;
  let s = `<h3>Canto y ancho de la zapata</h3>`;
  s += `<p>Desde el menor canto con el que puntera y talón no necesitan armadura de cortante y el alzado se ancla, `
     + `se han probado cantos mayores, cada uno con el menor ancho que cumple la estabilidad y con su armado. Se `
     + `queda el que cuesta menos.</p>`;
  s += tabla(['Canto (m)', 'Ancho B (m)', 'Vuelo / canto', 'Hormigón (m³/m)', 'Acero (kg/m)', 'Coste relativo'],
    alt.map((a, i) => [(i === D.elegida ? '► ' : '') + f2(a.hz), f2(a.B), f1(a.esbeltez), f2(a.hormigon), f1(a.acero),
      f2(a.coste / alt[D.elegida].coste)]), 'numerica');
  s += `<p class="nota">Coste con precios de referencia, que solo sirven para comparar: hormigón ${f0(P.hormigon)} €/m³, `
     + `limpieza ${f0(P.limpieza)} €/m³, acero ${f2(P.acero)} €/kg, encofrado ${f0(P.encofrado)} €/m² y excavación de la `
     + `zanja ${f0(P.excavacion)} €/m³. Vuelo / canto: el mayor de puntera y talón entre el canto; hasta 2 la zapata es `
     + `rígida.</p>`;
  return s;
}

function fuerzas(R, m) {
  const { G, V } = R;
  let s = `<h2>Resultados del análisis</h2>`;
  s += figura(() => seccionMuro(m, G, R), 2,
    'Sección del muro con los estratos, el agua y las cargas; empuje sobre el trasdós virtual y tensiones bajo la zapata.');
  if (R.dims) {
    s += R.dims.ok
      ? `<p>Dimensiones obtenidas por el programa: las más ajustadas que cumplen todas las comprobaciones, con la `
        + `zapata y el alzado sin armadura de cortante. Manda ${esc(R.dims.gobierna)}.</p>`
        + optimizacion(R.dims)
      : `<p>No se ha encontrado una geometría que lo cumpla todo: se presenta la mejor de las probadas.</p>`;
  }

  const pf = V.porFase.find(f => f.fase === V.vuelco.fase) || V.porFase[0];
  s += `<h3>Fuerzas sobre el muro${V.porFase.length > 1 ? ' · ' + FASE[pf.fase] : ''}</h3>`;
  s += tabla(['Fuerza', 'Naturaleza', 'V (kN/m)', 'x (m)', 'H (kN/m)', 'y (m)'], pf.fuerzas.map(x => [
    x.n, x.clase === 'Q' ? 'variable' : 'permanente',
    x.V !== undefined ? f1(x.V) : '—', x.V !== undefined ? f2(x.x) : '—',
    x.H !== undefined ? f1(x.H) : (x.M !== undefined ? `M ${f1(x.M)} kN·m/m` : '—'),
    x.H !== undefined ? f2(x.y) : '—',
  ]), 'numerica ajustada');
  s += `<p class="nota">x, brazo desde la punta de la puntera; y, altura sobre la cara inferior de la zapata. `
     + `Las fuerzas horizontales positivas empujan hacia el lado visto. Las variables no se cuentan cuando `
     + `estabilizan.</p>`;
  return s;
}

/* ============================================================
   2 bis · Resultados: estabilidad
   ============================================================ */
function estabilidad(R, m) {
  const { G, V, EX } = R;
  let s = `<h2>Estabilidad</h2>`;

  if (V.porFase.length > 1) {
    const adm = V.hund.modo === 'admisible';
    s += `<h3>Resumen por situación</h3>`;
    s += tabla(['Situación', 'Vuelco', 'Deslizamiento', 'e (m)', 'σmáx (kPa)', adm ? 'σmed (kPa)' : 'Hundimiento'],
      V.porFase.map(f => [FASE[f.fase], abajo(f.vuelco.FS), abajo(f.desliz.FS), f2(Math.abs(f.base.e)),
                          f1(f.base.smax), adm ? f1(f.base.sigmaMed) : abajo(f.hund.FS)]), 'numerica');
  }

  s += `<h3>Vuelco alrededor de la punta</h3>` + lista([
    ['Momento estabilizador', f1(V.vuelco.Mstb) + ' kN·m/m'],
    ['Momento volcador', f1(V.vuelco.Mdst) + ' kN·m/m'],
    ['Seguridad', `FS = ${abajo(V.vuelco.FS)} · exigido ${f2(EX.vuelco)} · ${cumple(V.vuelco.ok)}`],
  ]);

  const D = V.desliz, Dd = D.diente, h = m.hip;
  if (Dd) {
    s += `<h3>Deslizamiento con diente</h3>`;
    s += `<p>Superficie de la figura 6.15 del CTE DB SE-C (6.3.3.2.3, apartado 6): `
       + (Dd.enPunta
         ? 'el diente está en la arista de delante, así que es el plano horizontal de su pie.'
         : `de la arista inferior de la puntera a la esquina delantera del pie del diente, con α = ${f1(Dd.alfa)}°`
           + (Dd.alTalon ? ', y el empuje llega hasta el pie del diente.' : '; detrás del diente sube a la arista del talón.'))
       + ' Con el muro deslizan las tierras del talón y las cuñas de terreno bajo la zapata; N y T son las '
       + 'componentes de la resultante sobre ese plano.</p>';
    s += lista([
      ['Estrato que corta', D.suelo + (D.und ? ', a corto plazo con cu' : '')],
      ['Cuñas de terreno bajo la zapata', f1(Dd.Wc) + ' kN/m'],
      ...(Dd.alTalon ? [['Empuje hasta el pie del diente', f1(Dd.Ealto) + ' kN/m']] : []),
      ...(Math.abs(Dd.Vw) > 0.05 ? [['Agua sobre la superficie',
        `${f1(-Dd.Vw)} kN/m hacia arriba y ${f1(Math.abs(Dd.Hw))} kN/m hacia ${Dd.Hw >= 0 ? 'delante' : 'el trasdós'}`]] : []),
      ['Resultante', `V = ${f1(Dd.Ry)} kN/m · H = ${f1(Dd.Rx)} kN/m`],
      ['Sobre el plano', `N = ${f1(D.N)} kN/m · T = ${f1(D.H)} kN/m`],
      ['Resistencia del plano', `${f1(D.Rbase)} kN/m · ` + (D.und ? `${f2(h.adhCu)}·cu·L`
        : `N·tan(${f2(h.deltaBase)}·φ′)` + (h.adhBase > 0 ? ` + ${f2(h.adhBase)}·c′·L` : ''))
        + (D.und || h.adhBase > 0 ? `, L = ${f2(Dd.Lp)} m` : '')],
      ['Resistencia de las tierras de delante', f1(D.Rfrente) + ' kN/m'],
      ['Seguridad', isFinite(D.FS) ? `FS = ${abajo(D.FS)} · exigido ${f2(EX.desliz)} · ${cumple(D.ok)}`
        : `T ≤ 0: el muro no puede subir por el plano · ${cumple(true)}`],
      ['Sin contar el diente', `por la cara inferior de la zapata, FS = ${abajo(D.sinDiente.FS)}`],
    ]);
  } else s += `<h3>Deslizamiento</h3>` + lista([
    ['Estrato de la base', D.suelo + (D.und ? ', a corto plazo con cu' : '')],
    ['Fuerza normal en la base', f1(D.N) + ' kN/m'],
    ['Resistencia de la base', f1(D.Rbase) + ' kN/m'],
    ['Resistencia de las tierras de delante', f1(D.Rfrente) + ' kN/m'],
    ['Fuerza que hace deslizar', f1(D.H) + ' kN/m'],
    ['Seguridad', `FS = ${abajo(D.FS)} · exigido ${f2(EX.desliz)} · ${cumple(D.ok)}`],
  ]);

  const B0 = V.base;
  const sobre = b => (b.conQ ? 'con el peso de la sobrecarga sobre el talón' : 'sin el peso de la sobrecarga sobre el talón');
  s += `<h3>Excentricidad y tensiones en la base</h3>`;
  const pfB = V.porFase.find(f => f.fase === B0.fase) || V.porFase[0];
  if ((pfB.bases || []).length > 1) {
    s += tabla(['Disposición', 'V (kN/m)', 'e (m)', 'σmáx (kPa)', 'σmín (kPa)'], pfB.bases.map(b => [
      sobre(b), f1(b.V), f2(Math.abs(b.e)), f1(b.smax), f1(b.smin)]), 'numerica');
    s += `<p class="nota">Manda la disposición ${B0.conQ ? 'con' : 'sin'} el peso de la sobrecarga, que es la `
       + `de más excentricidad.</p>`;
  }
  s += lista([
    ['Resultante vertical', f1(B0.V) + ' kN/m'],
    ['Punto de paso, desde la punta', f2(B0.xR) + ' m'],
    ['Excentricidad', `e = ${f2(Math.abs(B0.e))} m hacia ${B0.e >= 0 ? 'la puntera' : 'el talón'} · máxima `
      + `B/${EX.excentricidad} = ${f2(B0.eLim)} m · ${cumple(B0.okExc)}`],
    ['Tensiones en los bordes', `σmáx ${f1(B0.smax)} kPa · σmín ${f1(B0.smin)} kPa`],
    ['Ancho comprimido', `${f2(B0.contacto)} m de ${f2(G.B)} m`],
    ['Tensión media', f1(B0.sigmaMed) + ' kPa'],
  ]);

  const Hd = V.hund;
  const conSobre = (pfB.bases || []).length > 1;
  if (Hd.modo === 'admisible') {
    s += `<h3>Tensión sobre el terreno</h3>` + lista([
      ...(conSobre && Hd.conQ !== undefined ? [['Disposición pésima', sobre(Hd)]] : []),
      ['Tensión media', `${f1(Hd.sigmaMed)} kPa frente a σadm = ${f0(Hd.sadm)} kPa`],
      ['Tensión máxima', `${f1(Hd.smax)} kPa frente a 1,25·σadm = ${f0(1.25 * Hd.sadm)} kPa`],
      ['Aprovechamiento', `${f0(100 * Hd.util)} % · ${cumple(Hd.ok)}`],
    ]);
  } else {
    s += `<h3>Hundimiento</h3>` + lista([
      ['Estrato de apoyo', Hd.suelo + (Hd.und ? ', a corto plazo con cu' : '')],
      ...(Hd.und ? [['Análisis', 'sin drenaje, en tensiones totales: q0 total y la carga sin descontar '
        + 'la subpresión (CTE F.1.1.2)']] : []),
      ...(conSobre && Hd.conQ !== undefined ? [['Disposición pésima', sobre(Hd)]] : []),
      ['Ancho equivalente', `B* = B − 2e = ${f2(Hd.Bs)} m`],
      ['Tierras al nivel de la base, delante', `q0 = ${f1(Hd.q0)} kPa`],
      ['Peso específico bajo la base', `γ = ${f1(Hd.gamma)} kN/m³`],
      Hd.und
        ? ['Factores', `Nc = ${f2(Hd.Nc)} · ic ${f2(Hd.ic)} · dc ${f2(Hd.dc)}`]
        : ['Factores de capacidad', `Nq ${f2(Hd.Nq)} · Nc ${f2(Hd.Nc)} · Nγ ${f2(Hd.Ng)}`],
      ...(Hd.und ? [] : [['Factores de inclinación', `iq ${f2(Hd.iq)} · ic ${f2(Hd.ic)} · iγ ${f2(Hd.ig)}`]]),
      ['Carga de hundimiento', `qh = ${f1(Hd.qh)} kPa`],
      ['Tensión actuante', `V/B* = ${f1(Hd.sigmaRef)} kPa`],
      ['Seguridad', `FS = ${abajo(Hd.FS)} · exigido ${f2(EX.hund)} · ${cumple(Hd.ok)}`],
    ]);
  }

  s += `<h3>Estabilidad global</h3>`;
  const lg = (R.comp || []).find(x => x.g === 'global' && x.c === 'Estabilidad global (Bishop)');   // GT2-37
  if (R.glob) {
    s += lista([
      ['Método', 'Bishop simplificado; el muro desliza con el terreno como un cuerpo rígido'],
      ['Círculo pésimo', `centro x = ${f2(R.glob.xc)} m, y = ${f2(R.glob.yc)} m · radio ${f2(R.glob.R)} m`],
      ['Situación', FASE[R.glob.fase] || '—'],
      ['Seguridad', `${textoFS(R.glob)} · exigido ${f2(EX.glo)} · ${veredictoLinea(lg)}`],   // GT2-37: el del dictamen
    ]);
    if (lg && lg.noResuelto) s += `<p class="nota">${esc(lg.v)}${lg.n ? '. ' + esc(lg.n) : ''}</p>`;
    s += `<p class="nota">Centro medido desde la punta de la puntera hacia el trasdós (x) y desde la cara `
       + `inferior de la zapata hacia arriba (y).</p>`;
  } else {
    s += `<p>No se ha encontrado ningún círculo con movimiento hacia el lado visto.</p>`;
  }
  return s;
}

/* ============================================================
   2 ter · Las dos figuras de la estabilidad: el equilibrio de
   fuerzas y el círculo pésimo
   ============================================================ */
function figurasEstabilidad(R, m) {
  let s = `<h2>Equilibrio y estabilidad global</h2>`;
  s += figura(() => fuerzasMuroSVG(m, R, { alto: 470 }), 3,
    'Fuerzas sobre el muro (kN/m) y su resultante en la base, con la excentricidad respecto del centro'
    + (R.V.desliz.diente ? '; en trazos, la superficie de deslizamiento con diente (CTE DB SE-C, figura 6.15).' : '.'));
  if (R.glob) {
    s += figura(() => circuloMuroSVG(m, R, { alto: 470 }), 4,
      `Círculo pésimo de la estabilidad global (Bishop simplificado), FS = ${abajo(R.glob.FS)}.`);
  }
  return s;
}

/* ============================================================
   3 · Dimensionado del alzado
   ============================================================ */
function alzado(R, m) {
  const { G, EX } = R, Az = R.arm.alzado, mat = R.V.ctx.mat;
  const Mu = momentoResistente(R) || [];
  let s = `<h2>Dimensionado del alzado</h2>`;
  s += `<p>El alzado trabaja como una ménsula empotrada en la zapata, con el empuje sobre su propio trasdós. `
     + `Esfuerzos de cálculo con ${f2(EX.gG)}·G + ${f2(EX.gQ)}·Q, envolvente de las situaciones calculadas; `
     + `fisuración con G + ${f2(m.hip.psi2)}·Q.</p>`;

  /* cuatro secciones: a la cuarta parte, a la mitad, a tres cuartos y en el arranque */
  const filas = [0.25, 0.5, 0.75, 1].map(fr => {
    const sv = fr * G.H;
    let i = 0;
    Az.s.forEach((x, k) => { if (Math.abs(x - sv) < Math.abs(Az.s[i] - sv)) i = k; });
    const t = G.tc + (G.tb - G.tc) * Math.min(Az.s[i] / G.H, 1);
    return [fr === 1 ? `${f2(Az.s[i])} m · arranque` : `${f2(Az.s[i])} m`, f2(t),
            f1(Az.Md[i]), f1(Az.Vd[i]), f1(Az.Mqp[i]), f1(Mu[i])];
  });
  s += tabla(['Sección bajo la coronación', 'Espesor (m)', 'Md (kN·m/m)', 'Vd (kN/m)', 'Mqp (kN·m/m)',
              'Mu dispuesto (kN·m/m)'], filas, 'numerica');

  s += `<h3>Armadura</h3>`;
  const v = verticalCorrida(Az);
  s += tabla(['Posición', 'Armadura', 'As (mm²/m)', 'Disposición'], [
    ['Vertical del trasdós', textoBarras(v), f0(areaPorMetro(v.phi, v.s)), 'toda la altura, con patilla en la zapata'],
    ...(Az.refuerzo ? [['Refuerzo de arranque, trasdós', textoBarras(Az.refuerzo),
      f0(areaPorMetro(Az.refuerzo.phi, Az.refuerzo.s)), `intercalado, hasta ${f2(Az.refuerzo.h)} m sobre la zapata`]] : []),
    ['Vertical de la cara vista', textoBarras(Az.frente), f0(Az.frente.As),
      (Az.frente.phi === v.phi && Az.frente.s === v.s ? 'igual que el trasdós' : 'a la separación del trasdós')
      + `, toda la altura (mínima ${f0(Az.AsFrenteMin)} mm²/m)`],
    ...(Az.horiz ? [['Horizontal, en cada cara', textoBarras(Az.horiz), f0(Az.horiz.As),
      `cuantía total ${f1(1000 * Az.rhoH)} ‰` + (m.hip.juntas ? ', con juntas a 7,5 m o menos' : '')]] : []),
    ...(Az.coronacion ? [['Coronación, longitudinal', `${Az.coronacion.n} Ø${Az.coronacion.phi}`, '—',
      `en las esquinas de las patillas de ${f0(Az.coronacion.patilla)} mm de las dos caras`]] : []),
  ]);
  s += `<p class="nota">Armado unificado: la cara vista, la horizontal, la parrilla de la zapata y su reparto `
     + `van a la separación de la vertical del trasdós (${String(Az.vertical.s).replace('.', ',')} cm en el arranque) `
     + `o a su doble o su mitad, para que las barras se aten en los mismos puntos y las esperas caigan sobre las `
     + `de la zapata. Las verticales de las dos caras se doblan en patilla hacia la otra cara en la coronación y `
     + `dos redondos longitudinales cierran la cabeza.</p>`;

  const iB = Az.s.length - 1;
  s += `<h3>Sección de arranque</h3>` + lista([
    ['Canto útil', `d = ${f0(Az.dBase)} mm, con ${f0(G.tb * 1000)} mm de espesor`],
    ['Armadura necesaria', `${f0(Az.AsNecBase)} mm²/m (por flexión, ${f0(Az.AsFlexBase)} mm²/m; incluye las mínimas)`],
    ['Armadura dispuesta', `${textoBarras(Az.vertical)} · ${f0(Az.vertical.As)} mm²/m`],
    ['Cortante', `Vd = ${f1(Az.Vd[iB])} kN/m · VRd,c = ${f1(Az.VRd)} kN/m`],
    ['Fisuración', `wk = ${f2(Az.fisura.wk)} mm con σs = ${f0(Az.fisura.sigmaS)} MPa · máxima ${f1(mat.amb.wmax)} mm`],
    ['Anclaje en la zapata', `${f0(Az.anclaje.necesario)} mm con patilla · caben ${f0(Az.anclaje.disponible)} mm`],
    ['Solape de las esperas', `${f0(Az.solape)} mm`],
  ]);

  s += figura(() => esfuerzosMuro(m, R, { alto: 470 }), R.glob ? 5 : 4,
    'Empuje, momento y cortante de cálculo en el alzado, con el momento resistente de la armadura dispuesta; '
    + 'tensiones bajo la zapata en estado límite último.');
  return s;
}

/* ============================================================
   4 · Dimensionado de la zapata
   ============================================================ */
function zapata(R, m) {
  const { G } = R, Z = R.arm.zapata, mat = R.V.ctx.mat;
  const cm = cuantiasMinimas(mat.A.id);
  let s = `<h2>Dimensionado de la zapata</h2>`;
  s += `<p>Puntera y talón como ménsulas empotradas en las caras del alzado. La puntera flecta hacia arriba por `
     + `la reacción del terreno (armadura inferior); el talón, hacia abajo por el peso de las tierras y de las `
     + `sobrecargas, descontada la reacción (armadura superior). El cortante se comprueba a un canto útil de la `
     + `cara del alzado.</p>`;
  s += tabla(['Sección', 'Md (kN·m/m)', 'Vd (kN/m)', 'Mqp (kN·m/m)', 'Armadura', 'VRd,c (kN/m)'], [
    ...(G.Lp > 0 ? [['Puntera', f1(Z.puntera.Md), f1(Z.puntera.Vd), f1(Z.puntera.Mqp),
      textoBarras(Z.inferior) + ' inferior', f1(Z.VRp)]] : []),
    ...(G.Lt > 0 ? [['Talón', f1(Z.talon.Md), f1(Z.talon.Vd), f1(Z.talon.Mqp),
      textoBarras(Z.superior) + ' superior', f1(Z.VRt)]] : []),
  ], 'numerica');

  s += `<h3>Armadura</h3>`;
  s += tabla(['Posición', 'Armadura', 'As (mm²/m)', 'Necesaria (mm²/m)'], [
    ['Inferior, transversal', textoBarras(Z.inferior), f0(Z.inferior.As), f0(Z.inferior.nec)],
    ['Superior, transversal', textoBarras(Z.superior), f0(Z.superior.As), f0(Z.superior.nec)],
    ['Reparto longitudinal, cada cara', textoBarras(Z.repartoInf), f0(Z.repartoInf && Z.repartoInf.As), '—'],
  ]);
  s += `<p class="nota">Cantos útiles de ${f0(Z.inferior.d)} mm abajo y ${f0(Z.superior.d)} mm arriba, con `
     + `${f0(mat.recZ)} mm de recubrimiento. Cuantía geométrica mínima de ${f1(1000 * cm.zapataCara)} ‰ en cada `
     + `cara y dirección; el reparto, además, con la quinta parte de la armadura principal.</p>`;

  s += figura(() => planoArmado(m, R, { alto: 470 }), R.glob ? 6 : 5, 'Plano de armado de la sección tipo.');
  return s;
}

/* ============================================================
   5 · Mediciones
   ============================================================ */
function mediciones(R, m) {
  const med = R.med, mat = R.V.ctx.mat, L = +m.geom.L || 0;
  let s = `<h2>Mediciones por metro de muro</h2>`;
  s += tabla(['Partida', 'Armadura', 'Barras por metro', 'Longitud (m)', 'Peso (kg/m)'],
    med.partidas.map(p => [p.nombre, p.s ? textoBarras(p) : `${f0(p.porMetro)} Ø${p.phi}`, f2(p.porMetro), f2(p.largo), f1(p.kg)]), 'numerica');
  const kgBarras = med.partidas.reduce((a, p) => a + p.kg, 0);
  s += lista([
    ['Acero en barras', f1(kgBarras) + ' kg/m'],
    ['Acero con solapes y despuntes (+10 %)', f1(med.acero) + ' kg/m'],
    ['Hormigón ' + mat.H.nom, f2(med.hormigon) + ' m³/m'],
    ['Hormigón de limpieza, 10 cm', f2(med.limpieza) + ' m³/m'],
    ['Encofrado: caras del alzado y cantos', f2(med.encofrado) + ' m²/m'],
    ['Cuantía de acero', f0(med.cuantia) + ' kg/m³'],
  ]);
  if (L > 0) {
    s += `<h3>Total para ${f0(L)} m de muro</h3>`;
    s += tabla(['Partida', 'Cantidad'], [
      ['Hormigón ' + mat.H.nom, f1(med.hormigon * L) + ' m³'],
      ['Hormigón de limpieza', f1(med.limpieza * L) + ' m³'],
      ['Acero ' + mat.A.id, f0(med.acero * L) + ' kg'],
      ['Encofrado', f1(med.encofrado * L) + ' m²'],
    ], 'numerica');
  }
  s += `<p class="nota">Mediciones teóricas de la sección tipo, sin remates, juntas ni esperas especiales en los `
     + `extremos del muro.</p>`;
  return s;
}

/* ============================================================
   6 · Verificaciones
   ============================================================ */
function verificaciones(R, m, version) {
  let s = `<h2>Verificaciones</h2>`;
  const filas = f => R.comp.filter(f).map(x => [
    x.c + (x.els ? ' (servicio)' : ''), x.v, x.e, x.ok ? 'CUMPLE' : 'NO CUMPLE']);
  const veredicto = (ok, quien) => `<p class="veredicto-informe ${ok ? 'ok' : 'mal'}">`
    + `${quien} ${ok ? 'CUMPLE' : 'NO CUMPLE'}</p>`;
  const CAB = ['Comprobación', 'Obtenido', 'Exigido', 'Resultado'];

  s += `<h3>Estabilidad</h3>`;
  s += tabla(CAB, filas(x => x.g === 'estabilidad' || x.g === 'global'), 'verif');
  s += veredicto(R.okEstabilidad, 'La estabilidad');
  s += `<h3>El alzado</h3>`;
  s += tabla(CAB, filas(x => x.g === 'alzado'), 'verif');
  s += veredicto(R.okAlzado, 'El alzado');
  s += `<h3>La zapata</h3>`;
  s += tabla(CAB, filas(x => x.g === 'zapata'), 'verif');
  s += veredicto(R.okZapata, 'La zapata');
  s += veredicto(R.ok, 'El muro');
  if (!R.okServicio) s += `<p class="nota">Hay comprobaciones de servicio sin cumplir: se informan y no limitan la valoración final.</p>`;   // R30

  if ((R.avisos || []).length) {
    s += `<h3>Avisos del cálculo</h3><ul class="avisos-informe">`
       + R.avisos.map(a => `<li>${esc(a)}</li>`).join('') + `</ul>`;
  }

  s += `<h3>Alcance</h3>`;
  s += `<p class="nota">Herramienta de predimensionamiento y comprobación. No sustituye al proyecto ni al estudio `
     + `geotécnico, del que deben salir los parámetros del terreno. No se consideran el sismo, las fases de `
     + `construcción, los asientos ni la socavación delante del muro. El drenaje del trasdós, las juntas y los `
     + `detalles de armado deben definirse en el proyecto.</p>`;
  if (version) s += `<p class="nota">Versión del cálculo ${esc(version)} · Muros de hormigón en voladizo.</p>`;
  return s;
}
