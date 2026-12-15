/* ============================================================
   HINCA Suite · Zapatas · Nota de cálculo
   ------------------------------------------------------------
   El documento A4 de los otros módulos:

     Entrada de datos · Terreno y cargas · Capacidad portante
     (sección, casos, hundimiento, estrato inferior, alternativas
     del dimensionado) · Asiento (planta) · Armado y punzonamiento
     · Mediciones y ficha compartida · Verificaciones
   ============================================================ */
import { tablaTrazabilidad } from '../../core/traza.js';
import { hoja, lista, tabla, esc, fecha } from '../informe.js';
import { textoBarras } from '../../core/muro/seccion.js';
import { seccionZapata, plantaZapata, armadoZapata, casoPesimo } from './dibujos.js';
import { abajo } from '../../core/formato.js';
import { nfDe } from '../../core/agua.js';
import { materialDe } from '../../core/zapata/calculo.js';
import { zapata3D, camaraZapataInicial } from './vista3d.js';

const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const f3 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(3).replace('.', ','));
const f0 = x => (x === null || x === undefined || !isFinite(x) ? '—' : String(Math.round(x)));
const cumple = ok => (ok ? 'cumple' : 'NO CUMPLE');

function figura(dibujar, n, pie) {
  let svg = '';
  try { svg = dibujar(); } catch (e) { console.error(e); }
  return `<figure class="fig">${svg}<figcaption>Fig. ${n} · ${esc(pie)}</figcaption></figure>`;
}

export function informeZapata(R, m, version) {
  if (!R || !R.V) {
    return `<div class="informe"><p class="ayuda perfil-aviso">Calcula la zapata para poder generar la nota de cálculo.</p></div>`;
  }
  const paginas = [entradaDatos(R, m), terrenoYCargas(R, m), capacidad(R, m), asiento(R, m), armado(R, m),
                   mediciones(R, m), verificaciones(R, m, version), tablaTrazabilidad(R.comp, { ref: 'CTE DB SE-C (2019)', modulo: 'zapata' })];   // GT-20
  return `<div class="informe">${paginas.filter(Boolean).map(c => hoja(m, c)).join('')}</div>`;
}

/* ---------- 1 · entrada de datos ---------- */
function entradaDatos(R, m) {
  const { EX, dims: d } = R, g = R.geom;
  const mat = R.arm.mat || materialDe(m);          // GT4-13: también sin armado
  let s = `<h1>Cálculo de zapata ${d.corrida ? 'corrida' : 'aislada'}</h1><h2>Entrada de datos</h2>`;
  s += `<h3>Proyecto</h3>` + lista([
    ['Obra', m.obra.obra], ['Cliente', m.obra.cliente], ['Emplazamiento', m.obra.ubic], ['Expediente', m.obra.expte],
    ['Nota de cálculo', m.obra.nnc], ['Redactor', m.obra.redactor], ['Fecha', fecha(m.obra.fecha)], ['Elemento', m.obra.elem],
  ]);
  s += `<h3>Configuración</h3>` + lista([
    ['Terreno', m.cimiento.modo === 'admisible'
      ? `tensión admisible del estudio, σadm = ${f0(+m.cimiento.sadm)} kPa (σmed ≤ σadm y σmáx ≤ 1,25·σadm)`
      : 'presión de hundimiento de Brinch-Hansen (CTE DB SE-C, anejo F), con el ancho equivalente B* × L* (4.3.1.3), '
        + 'factores de forma e inclinación' + (m.cimiento.empotramiento ? ' y, con D ≥ 2 m, de profundidad' : '')
        + (m.cimiento.debil !== false ? '; estrato inferior con reparto 2:1' : '')],
    ['Tensiones de contacto', 'reparto lineal sin tracciones, con despegue si la resultante sale del núcleo central'],
    ['Deslizamiento', 'CTE DB SE-C 4.2.3.1 (4): δ = ¾·φ′ y a′ = 0 con drenaje; a = cu sin drenaje; sin el empuje pasivo'],
    ['Asiento', `combinación casi permanente G + ${f2(EX.psi2)}·Q: incremento de tensión de la presión neta (Holl), `
      + `integrado hasta la profundidad de la resistencia estructural (m = ${f2(EX.m)}) con el módulo edométrico `
      + '(o la consolidación en los estratos con Cc)'],
    ['Armado', `${EX.armado}; zapata rígida (vuelo ≤ 2h) por bielas y tirantes, flexible por flexión en la sección S1 `
      + '(Código Estructural, art. 58); punzonamiento UNE-EN 1992-1-1 6.4.4(2)'],
  ]);
  s += `<h3>Exigencias</h3>` + tabla(['Comprobación', 'Valor'], [
    ...(m.cimiento.modo === 'admisible' ? [] : [['Hundimiento', f2(EX.hund)]]),
    ['Deslizamiento', f2(EX.desliz)], ['Vuelco', f2(EX.vuelco)],
    ['Excentricidad', EX.excentricidad === 6 ? 'núcleo central (toda la base comprimida)' : `e ≤ B/${EX.excentricidad}`],
    ['Asiento admitido', f0(EX.asiento) + ' mm'], ...(EX.giro > 0 ? [['Giro admitido', `1/${EX.giro}`]] : []),
  ]);
  s += `<h3>Geometría</h3>` + lista([
    ['Tipo', d.corrida ? 'zapata corrida bajo muro (por metro)' : 'zapata aislada bajo pilar'],
    ['Dimensiones', d.corrida ? `B = ${f2(d.B)} m · h = ${f2(d.h)} m` : `B × L = ${f2(d.B)} × ${f2(d.L)} m · h = ${f2(d.h)} m`],
    [d.corrida ? 'Muro' : 'Pilar', d.corrida ? `${f2(d.cx)} m de espesor` : `${f2(d.cx)} × ${f2(d.cy)} m`],
    ['Base de la zapata', `a ${f2(d.D)} m bajo la superficie · relleno encima de ${f1(d.gR)} kN/m³`],
    ['Dimensiones obtenidas', g.modo === 'auto' ? 'por el programa: el ancho mínimo que lo cumple todo y el canto más económico' : 'dadas'],
  ]);
  s += `<h3>Material</h3>` + lista([
    ['Hormigón', `${mat.H.nom} · fck ${f0(mat.H.fck)} MPa · fcd ${f1(mat.H.fcd)} MPa`],
    ['Acero', `${mat.A.id} · fyk ${f0(mat.A.fyk)} MPa`],
    ['Recubrimiento', `${f0(mat.rec)} mm`], ['Peso del hormigón', `${f1(mat.peso)} kN/m³`],
  ]);
  return s;
}

/* ---------- 2 · terreno y cargas ---------- */
function terrenoYCargas(R, m) {
  let s = `<h2>Terreno y cargas</h2><h3>Perfil del terreno</h3>`;
  let z = 0;
  s += tabla(['Estrato', 'Desde (m)', 'Hasta (m)', 'Comportamiento', 'γ (kN/m³)', 'φ′ (°)', 'c′ (kPa)', 'cu (kPa)', 'E (MPa)'],
    m.estratos.map((st, i) => {
      const a = z; z += +st.e || 0;
      return [st.n, f2(a), i === m.estratos.length - 1 ? '…' : f2(z), st.dr === 'coh' ? 'cohesivo' : 'granular', f1(+st.g),
              f1(+st.phi), f1(+st.c), st.dr === 'coh' ? f1(+st.cu) : '—', +st.E > 0 ? f1(+st.E) : 'estimado'];
    }), 'numerica');
  s += lista([['Nivel freático', nfDe(m) < 50 ? `a ${f2(nfDe(m))} m bajo la superficie` : 'no se considera']]);
  const u = R.dims.corrida ? '/m' : '';
  s += `<h3>Cargas en la cabeza de la zapata</h3>`;
  s += tabla(['Caso', `N (kN${u})`, `Mx (kN·m${u})`, `My (kN·m${u})`, `Hx (kN${u})`, `Hy (kN${u})`],
    m.cargas.casos.flatMap((c, i) => [
      [`${c.n || 'Caso ' + (i + 1)} · G`, f1(+c.NG), f1(+c.MxG), R.dims.corrida ? '—' : f1(+c.MyG), f1(+c.HxG), R.dims.corrida ? '—' : f1(+c.HyG)],
      [`${c.n || 'Caso ' + (i + 1)} · Q`, f1(+c.NQ), f1(+c.MxQ), R.dims.corrida ? '—' : f1(+c.MyQ), f1(+c.HxQ), R.dims.corrida ? '—' : f1(+c.HyQ)],
    ]), 'numerica');
  s += `<p class="nota">Mx, momento del plano xz, positivo cuando aprieta la cara +x; My, el del plano yz. Los cortantes, en el `
     + `sentido de los ejes, actúan en la cara superior y dan en la base un momento H·h. Sobre la base actúan además el peso `
     + `de la zapata (${f1(R.V.P.Wz)} kN${u}) y el del relleno (${f1(R.V.P.Wr)} kN${u})`
     + (R.V.P.U > 0 ? `, y la subpresión (${f1(R.V.P.U)} kN${u})` : '') + '.</p>';
  /* 3.14.2: la perspectiva de la zapata, como se ve en la vista inicial */
  s += `<div class="junto"><h3>Perspectiva de la zapata</h3>`
     + figura(() => zapata3D(m, R, { ...camaraZapataInicial(), informe: true }, 'transparente') || '', 1,
              `Perspectiva de la zapata ${R.dims.corrida ? 'corrida' : 'aislada'} a su profundidad, con el terreno por estratos en transparencia.`)
     + `</div>`;
  return s;
}

/* ---------- 3 · capacidad portante ---------- */
function capacidad(R, m) {
  const { EX, dims: d } = R;
  let s = `<h2>Capacidad portante</h2>`;
  s += figura(() => seccionZapata(m, R, { alto: 430 }), 2,
    'Sección por el eje x con el terreno, la zapata, las tensiones de contacto del caso pésimo y la profundidad de influencia del asiento.');
  const u = d.corrida ? '/m' : '';
  s += tabla(['Caso', `V (kN${u})`, 'eB (m)', 'eL (m)', 'σmed (kPa)', 'σmáx (kPa)', 'Contacto', m.cimiento.modo === 'admisible' ? 'Uso' : 'FS hund.',
              'FS desliz.', 'FS vuelco'],
    R.V.casos.map((c, i) => {
      const H = c.peorH;
      return [c.caso.n || `Caso ${i + 1}`, f1(H.r.N), f2(H.r.ex), d.corrida ? '—' : f2(H.r.ey), f1(H.T.smed), f1(H.T.smax),
              f0(100 * H.T.contacto) + ' %', m.cimiento.modo === 'admisible' ? f0(100 * H.util) + ' %' : H.hund ? abajo(H.hund.FS) : '—',
              abajo(c.desliz.FS), abajo(c.vuelco.FS)];
    }), 'numerica');
  s += `<p class="nota">Combinaciones características de cada caso: G + Q, G sola y G + Q sin el axil variable. Cada `
     + `comprobación toma la pésima, con su axil, sus horizontales y sus momentos concomitantes.</p>`;
  const c = casoPesimo(R);
  if (c && m.cimiento.modo !== 'admisible' && c.peorH.hund && c.peorH.hund.qh > 0) {
    const h = c.peorH.hund;
    s += `<h3>Hundimiento del caso pésimo${R.V.casos.length > 1 ? ' · ' + esc(c.caso.n || '') : ''}</h3>`;
    s += lista([
      ['Estrato de apoyo', h.estrato + (h.fase === 'CP' ? ' · sin drenaje, en tensiones totales' : ' · con drenaje, en efectivas')],
      ['Ancho equivalente', d.corrida ? `B* = ${f2(h.Bs)} m` : `B* × L* = ${f2(h.Bs)} × ${f2(h.Ls)} m`],
      ['Sobrecarga al nivel de la base', `q0 = ${f1(h.q0)} kPa` + (h.gamma ? ` · γ bajo la base ${f2(h.gamma)} kN/m³` : '')],
      ['Factores de capacidad', `Nc ${f2(h.Nc)} · Nq ${f2(h.Nq)} · Nγ ${f2(h.Ng)}`],
      ['Forma', `sc ${f3(h.sc)} · sq ${f3(h.sq)} · sγ ${f3(h.sg)}`],
      ['Inclinación', `ic ${f3(h.ic)} · iq ${f3(h.iq)} · iγ ${f3(h.ig)}`],
      ...(h.conD ? [['Profundidad', `dc ${f3(h.dc)} · dq ${f3(h.dq)}`]] : []),
      ['Presión de hundimiento', `qh = ${f1(h.qh)} kPa`],
      ['Tensión actuante', `V/(B*·L*) = ${f1(h.sigma)} kPa`],
      ['Seguridad', `FS = ${abajo(h.FS)} · exigido ${f2(EX.hund)} · ${cumple(h.FS >= EX.hund - 1e-9)}`],
    ]);
    if (c.debil) s += `<p>Estrato inferior «${esc(c.debil.nombre)}», a ${f2(c.debil.z)} m bajo la base: zapata ficticia de `
       + `${f2(c.debil.B2)}${d.corrida ? '' : ' × ' + f2(c.debil.L2)} m con la carga repartida 2:1, qh = ${f1(c.debil.qh)} kPa frente a `
       + `${f1(c.debil.sigma)} kPa · FS = ${abajo(c.debil.FS)} (${cumple(c.debil.FS >= EX.hund - 1e-9)}).</p>`;
  }
  const D = R.dimsAuto;
  if (D && D.alternativas && D.alternativas.length > 1) {
    s += `<h3>Canto y ancho</h3>`;
    s += tabla(['Canto (m)', d.corrida ? 'B (m)' : 'B × L (m)', 'Tipo', 'Hormigón (m³)', 'Acero (kg)', 'Coste relativo'],
      D.alternativas.map((a, i) => [(i === D.elegida ? '► ' : '') + f2(a.h), d.corrida ? f2(a.B) : `${f2(a.B)} × ${f2(a.L)}`,
        a.rigida ? 'rígida' : 'flexible', f2(a.hormigon), f1(a.acero), f2(a.coste / D.alternativas[D.elegida].coste)]), 'numerica');
    s += `<p class="nota">Para cada canto, el menor ancho que cumple el terreno y el asiento, con su armado. Precios de referencia `
       + `para comparar: hormigón ${f0(D.precios.hormigon)} €/m³, acero ${f2(D.precios.acero)} €/kg, encofrado, limpieza y excavación.</p>`;
  }
  return s;
}

/* ---------- 4 · asiento ---------- */
function asiento(R, m) {
  if (!R.as) return '';
  const { EX } = R;
  let s = `<h2>Asiento y giro</h2>`;
  s += figura(() => plantaZapata(m, R, { alto: 400 }), 3,
    'Planta con las tensiones de contacto del caso pésimo, el área equivalente, la resultante y los asientos.');
  s += tabla(['Punto', 'x (m)', 'y (m)', 'Asiento (mm)'],
    R.as.puntos.map(p => [p.nombre, f2(p.x), f2(p.y), f1(p.s * 1000)]), 'numerica');
  const giro = Math.max(R.as.giroX, R.as.giroY);
  s += lista([
    ['Caso', `${R.as.caso.n || '—'} · G + ${f2(EX.psi2)}·Q` + (R.as.casoGiro && R.as.casoGiro !== R.as.caso
      ? ` (el giro, con ${R.as.casoGiro.n || 'otro caso'})` : '') + (m.cargas.casos.length > 1 ? ' · el mayor de todos los casos' : '')],
    ['Presión neta media', `${f1(R.as.qn)} kPa`],
    ['Profundidad de influencia', `${f2(R.as.H)} m bajo la base (resistencia estructural, m = ${f2(EX.m)})`],
    ['Asiento característico', `${f1(R.as.sChar * 1000)} mm · admitido ${f0(EX.asiento)} mm · ${cumple(R.as.sChar * 1000 <= EX.asiento + 1e-9)}`],
    ['Giro', giro > 1e-9 ? `1/${f0(1 / giro)}` + (EX.giro > 0 ? ` · admitido 1/${EX.giro}` : ' (informativo)') : 'sin giro'],
    ['Balasto equivalente', R.ficha.balasto ? `${f0(R.ficha.balasto)} kN/m³ (presión media / asiento característico)` : '—'],
  ]);
  s += `<p class="nota">El punto característico, a 0,37·B y 0,37·L del centro, da el asiento de una zapata rígida. El giro es `
     + `la diferencia de asiento entre los bordes opuestos dividida por el ancho.</p>`;
  return s;
}

/* ---------- 5 · armado ---------- */
function armado(R, m) {
  const a = R.arm;
  let s = `<h2>Armado</h2>`;
  if (!a.barrasX) return s + `<p>No se ha podido armar: ${esc(a.motivo || '')}.</p>`;
  const d = R.dims;
  s += `<p>Zapata ${a.rigida ? 'rígida: el vuelo no pasa de dos veces el canto. Se arma por el método de bielas y tirantes '
    + `(Código Estructural, 58.4.1.1): Td = R1d·(x1 − 0,25·a)/(0,85·d), con fyd ≤ 400 MPa.`
    : 'flexible: el vuelo pasa de dos veces el canto. Se arma por flexión en la sección S1, a 0,15 del lado del pilar dentro de su '
      + 'cara (58.4.2.1.1), y se comprueba el cortante a un canto de la cara.'} Cargas de cálculo del pilar, sin los pesos.</p>`;
  const fila = (nom, D, b) => [nom, a.rigida ? `Td ${f1(D.Td)} kN` : `Md ${f1(D.Md)} kN·m`, f2(D.d), f0(D.AsCalc), f0(D.AsMin),
                               textoBarras(b), f0(b.As)];
  s += tabla(['Dirección', 'Esfuerzo', 'd (m)', 'As cálc. (mm²/m)', 'As mín. (mm²/m)', 'Armadura', 'As disp. (mm²/m)'], [
    fila(d.corrida ? 'Transversal' : 'x (barras paralelas a B)', a.X, a.barrasX),
    ...(a.Y ? [fila('y (barras paralelas a L)', a.Y, a.barrasY)] : [['Reparto', '—', '—', '—', '—', textoBarras(a.barrasY), f0(a.barrasY.As)]]),
  ], 'numerica');
  if (a.punz) {
    const p = a.punz;
    s += `<h3>Punzonamiento</h3>` + lista([
      ['Canto útil medio', `d = ${f3(p.d)} m · ρ = ${f2(100 * p.rho)} %`],
      ['Perímetro pésimo', p.a ? `a ${f2(p.a)} m de la cara · u = ${f2(p.u)} m` : '—'],
      ['Reacción descontada', p.dV ? `${f1(p.dV)} kN dentro del perímetro` : '—'],
      ['Tensión', p.vEd !== undefined ? `vEd = ${f2(p.vEd)} MPa (β ${f2(p.beta)}) frente a vRd,c = ${f2(p.vRd)} MPa` : '—'],
      ['Cara del pilar', `vEd,0 = ${f2(p.vEd0)} MPa frente a vRd,máx = ${f2(p.vRdMax)} MPa`],
    ]);
  }
  s += figura(() => armadoZapata(m, R, { alto: 430 }), 4, 'Plano de armado: sección por el eje x y parrilla inferior en planta.');
  return s;
}

/* ---------- 6 · mediciones y ficha ---------- */
function mediciones(R, m) {
  const med = R.med, d = R.dims;
  const u = d.corrida ? ' por metro' : '';
  let s = `<h2>Mediciones${u}</h2>`;
  s += tabla(['Partida', 'Armadura', 'Barras', 'Longitud (m)', 'Peso (kg)'],
    med.partidas.map(p => [p.nombre, textoBarras(p), f0(p.n), f2(p.largo), f1(p.kg)]), 'numerica');
  s += lista([
    ['Hormigón ' + (R.arm.mat || materialDe(m)).H.nom, f2(med.hormigon) + ' m³'], ['Hormigón de limpieza, 10 cm', f2(med.limpieza) + ' m³'],
    ['Acero con solapes y despuntes (+10 %)', f1(med.acero) + ' kg'], ['Encofrado de los cantos', f2(med.encofrado) + ' m²'],
    ['Cuantía', f0(med.cuantia) + ' kg/m³'],
  ]);
  const F = R.ficha;
  s += `<h3>Ficha de cimentación para los otros módulos</h3>`;
  s += lista([
    ['Tensión admisible', F.sadm ? `${f0(F.sadm)} kPa` : '—'],
    ['Por hundimiento', F.sadmHundimiento ? `${f0(F.sadmHundimiento)} kPa (qh/${f2(R.EX.hund)} del caso pésimo)` : '—'],
    ['Por asiento', F.sadmAsiento ? `${f0(F.sadmAsiento)} kPa (la que da ${f0(F.asientoAdmisible)} mm)` : '—'],
    ['Balasto equivalente', F.balasto ? `${f0(F.balasto)} kN/m³` : '—'],
    ['Válida para', `zapata ${F.zapata.tipo} de ${f2(F.zapata.B)}${F.zapata.L ? ' × ' + f2(F.zapata.L) : ''} m a ${f2(F.zapata.D)} m`],
  ]);
  s += `<p class="nota">La tensión admisible y el balasto dependen del tamaño y de la profundidad de la cimentación: al usarlos `
     + `en otro elemento, hay que comprobar que sus dimensiones son parecidas.</p>`;
  return s;
}

/* ---------- 7 · verificaciones ---------- */
function verificaciones(R, m, version) {
  let s = `<h2>Verificaciones</h2>`;
  const filas = f => R.comp.filter(f).map(x => [x.c + (x.els ? ' (servicio)' : ''), x.v, x.e, x.ok ? 'CUMPLE' : 'NO CUMPLE']);
  const veredicto = (ok, quien) => `<p class="veredicto-informe ${ok ? 'ok' : 'mal'}">${quien} ${ok ? 'CUMPLE' : 'NO CUMPLE'}</p>`;
  const CAB = ['Comprobación', 'Obtenido', 'Exigido', 'Resultado'];
  s += `<h3>El terreno</h3>` + tabla(CAB, filas(x => x.g === 'terreno'), 'verif') + veredicto(R.okTerreno, 'El terreno');
  s += `<h3>El asiento</h3>` + tabla(CAB, filas(x => x.g === 'asiento'), 'verif') + veredicto(R.okAsiento, 'El asiento (servicio, no limita)');
  s += `<h3>El armado</h3>` + tabla(CAB, filas(x => x.g === 'armado'), 'verif') + veredicto(R.okArmado, 'El armado');
  /* VII (reserva V11): las notas de las comprobaciones (criterios adoptados) también en la nota de cálculo */
  const conNota = R.comp.filter(x => x.n);
  if (conNota.length) s += `<h3>Criterios de las comprobaciones</h3>` + conNota.map(x => `<p class="nota"><b>${esc(x.c)}.</b> ${esc(x.n)}.</p>`).join('');
  s += veredicto(R.ok, 'La zapata');
  if (!R.okServicio) s += `<p class="nota">Hay comprobaciones de servicio sin cumplir: se informan y no limitan la valoración final.</p>`;   // R30
  if ((R.avisos || []).length) {
    s += `<h3>Avisos del cálculo</h3><ul class="avisos-informe">` + R.avisos.map(a => `<li>${esc(a)}</li>`).join('') + `</ul>`;
  }
  s += `<h3>Alcance</h3><p class="nota">Herramienta de predimensionamiento y comprobación. No sustituye al proyecto ni al estudio `
     + `geotécnico, del que deben salir los parámetros del terreno. No se consideran el sismo, las zapatas vecinas, los taludes `
     + `próximos ni la armadura superior. El módulo de zapatas está en pruebas: sus resultados deben contrastarse antes de usarlos en un proyecto.</p>`;
  if (version) s += `<p class="nota">Versión del cálculo ${esc(version)} · Zapatas (en pruebas).</p>`;
  return s;
}
