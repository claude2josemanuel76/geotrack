/* ============================================================
   HINCA Suite · Módulo 4 · Zapatas y capacidad portante
   ------------------------------------------------------------
   Zapata aislada o corrida: capacidad portante del terreno
   (hundimiento, estrato inferior, deslizamiento, vuelco,
   excentricidad), asiento y giro, armado y punzonamiento, con
   dimensionado automático. Lo que sale del terreno se guarda en
   una ficha que usan los módulos de muros y de losas. El modelo
   es el programa «Zapata» de GEO5, con el CTE DB SE-C.
   ============================================================ */
import { SUELOS } from '../core/catalogos.js';
import { modeloPorDefecto, migrar, validar, ESQUEMA, caso } from '../core/zapata/modelo.js';
import { calcularZapata, exigenciasZapata } from '../core/zapata/calculo.js';
import { HORMIGONES, ACEROS_ARMAR, AMBIENTES, DIAMETROS, hormigon, acero, ambiente } from '../core/muro/materiales.js';
import { textoBarras } from '../core/muro/seccion.js';
import { seccionZapata, plantaZapata, armadoZapata } from '../ui/zapata/dibujos.js';
import { informeZapata } from '../ui/zapata/informe.js';
import { zapata3D, camaraZapataInicial } from '../ui/zapata/vista3d.js';
import { montarOrbitaLibre, selectorTerreno } from '../ui/escena3d.js';
import { paginarInforme } from '../ui/paginar.js';
import { S, f0, f1, f2, campo, casilla, rejilla, titulo, subtitulo, ayuda, seccion, cuerpo,
         comprobaciones, dato, aviso, marcarSucio, pintarPaso, alCambiar, hacerCalculo, campoLogo } from '../ui/comun.js';
import { tablaEstratos } from '../ui/estratos.js';
import { bloqueFichas, guardarFicha, exportarFicha, traerTerreno } from '../ui/fichas.js';
import { abajo } from '../core/formato.js';

/* ============================================================
   Pasos
   ============================================================ */
const PASOS = [
  { id: 'proyecto',  t: 'Obra',       pinta: pasoObra },
  { id: 'geometria', t: 'Geometría',  pinta: pasoGeometria },
  { id: 'terreno',   t: 'Terreno',    pinta: pasoTerreno },
  { id: 'cargas',    t: 'Cargas',     pinta: pasoCargas },
  { id: 'material',  t: 'Material',   pinta: pasoMaterial },
  { id: 'normativa', t: 'Criterios',  pinta: pasoNormativa },
].map((p, i) => ({ ...p, n: i + 1 }));

function pasoObra(c) {
  titulo(c, 'Datos de la obra');
  const r = rejilla(c);
  const o = S.m.obra;
  campo(r, 'Obra', o, 'obra', { ancho: true });
  campo(r, 'Cliente', o, 'cliente', { ancho: true });
  campo(r, 'Emplazamiento', o, 'ubic', { ancho: true });
  campo(r, 'Expediente', o, 'expte');
  campo(r, 'Nº nota de cálculo', o, 'nnc');
  campo(r, 'Redactor', o, 'redactor', { ancho: true });
  campo(r, 'Fecha', o, 'fecha', { tipo: 'date' });
  campoLogo(r, o);
  campo(r, 'Elemento', o, 'elem', { ancho: true });
}

function pasoGeometria(c) {
  const g = S.m.geom, corrida = g.tipo === 'corrida';
  titulo(c, 'Zapata', 'Aislada bajo un pilar o corrida bajo un muro. En automático, el programa busca el menor ancho que '
    + 'cumple el terreno y el asiento, y el canto más económico.');
  const r = rejilla(c);
  campo(r, 'Tipo', g, 'tipo', { ancho: true, opciones: [['aislada', 'Aislada, bajo pilar'], ['corrida', 'Corrida, bajo muro (por metro)']] })
    .addEventListener('input', () => { S.m.obra.elem = g.tipo === 'corrida' ? 'Zapata corrida' : 'Zapata aislada'; pintarPaso(); });
  campo(r, 'Dimensiones', g, 'modo', { ancho: true, opciones: [['auto', 'Las busca el programa'], ['manual', 'Las doy yo']] })
    .addEventListener('input', () => pintarPaso());
  campo(r, 'Profundidad de la base bajo la superficie D (m)', g, 'D', { tipo: 'number', paso: '0.05' });
  campo(r, corrida ? 'Espesor del muro (m)' : 'Pilar en x, cx (m)', g, 'cx', { tipo: 'number', paso: '0.05' });
  if (!corrida) campo(r, 'Pilar en y, cy (m)', g, 'cy', { tipo: 'number', paso: '0.05' });
  campo(r, 'Peso del relleno sobre la zapata (kN/m³)', g, 'gRelleno', { tipo: 'number', paso: '0.5' });
  if (g.modo === 'manual') {
    subtitulo(c, 'Dimensiones');
    const r2 = rejilla(c);
    campo(r2, 'Ancho B, en x (m)', g, 'B', { tipo: 'number', paso: '0.05' });
    if (!corrida) campo(r2, 'Longitud L, en y (m)', g, 'L', { tipo: 'number', paso: '0.05' });
    campo(r2, 'Canto h (m)', g, 'h', { tipo: 'number', paso: '0.05' });
  } else if (!corrida) {
    const r2 = rejilla(c);
    campo(r2, 'Relación L/B que se mantiene', g, 'relacion', { tipo: 'number', paso: '0.05' });
  }
  const R = S.R;
  if (g.modo === 'auto' && R && R.dimsAuto && R.dimsAuto.geom) {
    const d = R.dimsAuto.geom;
    subtitulo(c, 'Dimensiones obtenidas');
    const caja = document.createElement('div');
    caja.className = 'resumen-marco';
    caja.innerHTML = `<dl><dt>Zapata</dt><dd>${corrida ? `B = ${f2(d.B)} m` : `${f2(d.B)} × ${f2(d.L)} m`} · h = ${f2(d.h)} m</dd>`
      + (R.dimsAuto.alternativas && R.dimsAuto.alternativas.length > 1
        ? `<dt>Canto</dt><dd>el más económico de ${R.dimsAuto.alternativas.length} probados</dd>` : '') + '</dl>';
    if (S.caducado) { const p = document.createElement('p'); p.textContent = 'Son las del último cálculo: pulsa Calcular para actualizarlas.'; caja.appendChild(p); }
    const bt = document.createElement('button');
    bt.className = 'accion'; bt.textContent = 'Pasar a dimensiones manuales'; bt.style.marginTop = '8px';
    bt.onclick = () => { Object.assign(g, { B: d.B, L: d.L, h: d.h, D: d.D, modo: 'manual' }); marcarSucio(); pintarPaso(); hacerCalculo(); };
    caja.appendChild(bt);
    c.appendChild(caja);
  }
  ayuda(c, 'Ejes: x a lo largo de B y y a lo largo de L. La base queda a D bajo la superficie del terreno; el relleno entre la '
    + 'cara superior de la zapata y la superficie pesa sobre ella.').style.marginTop = '8px';
}

function pasoTerreno(c) {
  tablaEstratos(c, {
    columnas: ['n', 'e', 'dr', 'g', 'gs', 'phi', 'c', 'cu', 'E', 'nu', 'Cc', 'Cs', 'e0', 'OCR'],
    ayuda: 'De arriba abajo, desde la superficie del terreno. φ′, c′ y cu dan el hundimiento y el deslizamiento; E y ν, el '
      + 'asiento (si faltan se estiman del golpeo o de cu); en las arcillas, Cc, e0 y OCR dan la consolidación.',
  });
  const dA = document.createElement('div');
  dA.style.marginBottom = '8px';
  casilla(dA, 'Sin nivel freático · no se considera el agua', S.m.agua, 'sinAgua');
  dA.querySelector('input').addEventListener('change', () => pintarPaso());
  c.appendChild(dA);
  if (S.m.agua.sinAgua) ayuda(c, 'El agua queda fuera del cálculo: sin presiones de agua ni subpresión, y sin nivel '
    + 'freático en los dibujos. Los niveles escritos se guardan por si se vuelve a marcar.');
  if (!S.m.agua.sinAgua) campo(rejilla(c), 'Nivel freático bajo la superficie (m)', S.m.agua, 'nf', { tipo: 'number', paso: '0.1' });
  bloqueFichas(c, {
    titulo: 'Terreno de una ficha',
    texto: 'Trae el perfil y el agua de una ficha guardada en este equipo o importada de un archivo.',
    acciones: [{ t: 'Traer el terreno', f: f => traerTerreno(S.m, f, nf => { S.m.agua.nf = nf; if (nf < 50) S.m.agua.sinAgua = false; }) }],
  });
}

const COLUMNAS_CASO = [['NG', 'N G'], ['NQ', 'N Q'], ['MxG', 'Mx G'], ['MxQ', 'Mx Q'], ['MyG', 'My G'], ['MyQ', 'My Q'],
  ['HxG', 'Hx G'], ['HxQ', 'Hx Q'], ['HyG', 'Hy G'], ['HyQ', 'Hy Q']];

function pasoCargas(c) {
  const corrida = S.m.geom.tipo === 'corrida';
  titulo(c, 'Cargas en la cabeza de la zapata',
    `Permanentes (G) y variables (Q), en kN y kN·m${corrida ? ' por metro de muro' : ''}. Mx es el momento del plano xz, `
    + 'positivo cuando aprieta la cara +x; My, el del plano yz. Los cortantes, en el sentido de los ejes.');
  const casos = S.m.cargas.casos;
  const bt = document.createElement('button');
  bt.className = 'accion'; bt.textContent = 'Añadir caso'; bt.style.marginBottom = '6px';
  bt.onclick = () => { casos.push(caso('Caso ' + (casos.length + 1), 0, 0)); marcarSucio(); pintarPaso(); alCambiar(); };
  c.appendChild(bt);
  const cols = corrida ? COLUMNAS_CASO.filter(([k]) => !/^(My|Hy)/.test(k)) : COLUMNAS_CASO;
  const tab = document.createElement('table');
  tab.className = 'datos';
  const trh = document.createElement('tr');
  [['Caso', 110], ...cols.map(([, t]) => [t, 0]), ['', 30]].forEach(([t, w]) => {
    const th = document.createElement('th'); th.textContent = t; if (w) th.style.width = w + 'px'; trh.appendChild(th);
  });
  const thead = document.createElement('thead'); thead.appendChild(trh); tab.appendChild(thead);
  const tb = document.createElement('tbody');
  casos.forEach((cs, i) => {
    const tr = document.createElement('tr');
    const td0 = document.createElement('td');
    const nom = document.createElement('input');
    nom.value = cs.n || ''; nom.addEventListener('input', () => { cs.n = nom.value; marcarSucio(); });
    td0.appendChild(nom); tr.appendChild(td0);
    cols.forEach(([k]) => {
      const td = document.createElement('td');
      const inp = document.createElement('input');
      inp.type = 'number'; inp.step = 'any'; inp.value = cs[k] ?? '';
      inp.addEventListener('input', () => { cs[k] = inp.value === '' ? 0 : +inp.value; marcarSucio(); alCambiar(); });
      td.appendChild(inp); tr.appendChild(td);
    });
    const tdx = document.createElement('td');
    if (casos.length > 1) {
      const x = document.createElement('button');
      x.className = 'quitar'; x.textContent = '×'; x.title = 'Quitar';
      x.onclick = () => { casos.splice(i, 1); marcarSucio(); pintarPaso(); alCambiar(); };
      tdx.appendChild(x);
    }
    tr.appendChild(tdx);
    tb.appendChild(tr);
  });
  tab.appendChild(tb);
  c.appendChild(tab);
  ayuda(c, 'Cada caso se comprueba con G + Q, y también sin el axil variable, que puede ser lo peor para la excentricidad, '
    + 'el deslizamiento y el vuelco. El asiento, con G + ψ2·Q del caso de más axil; el armado, con las cargas mayoradas.')
    .style.marginTop = '8px';
}

function pasoMaterial(c) {
  const M = S.m.material;
  titulo(c, 'Hormigón y acero');
  const r = rejilla(c);
  campo(r, 'Hormigón', M, 'hormigon', { opciones: HORMIGONES.map(h => [h, h]) });
  campo(r, 'Acero de armar', M, 'acero', { opciones: ACEROS_ARMAR.map(a => [a.id, a.id]) });
  ayuda(c, 'Recubrimiento fijo de 50 mm en todas las caras. La clase de exposición no interviene en el cálculo; la fisura se limita a wmáx = 0,3 mm.');
  campo(r, 'Peso del hormigón armado (kN/m³)', M, 'peso', { tipo: 'number', paso: '0.5' });
  subtitulo(c, 'Diámetros que se pueden emplear');
  const fila = document.createElement('div');
  fila.style.cssText = 'display:flex;gap:14px;flex-wrap:wrap';
  DIAMETROS.forEach(phi => {
    const lab = document.createElement('label');
    lab.className = 'casilla';
    const i = document.createElement('input');
    i.type = 'checkbox'; i.checked = (M.diametros || []).includes(phi);
    i.addEventListener('change', () => {
      const s = new Set(M.diametros || []);
      if (i.checked) s.add(phi); else s.delete(phi);
      M.diametros = [...s].sort((a, b) => a - b);
      marcarSucio();
    });
    lab.append(i, document.createTextNode('Ø' + phi));
    fila.appendChild(lab);
  });
  c.appendChild(fila);
  const H = hormigon(M.hormigon), A = acero(M.acero), amb = ambiente(M.ambiente);
  resumen(c, `${H.nom} · ${A.id} · ${amb.id}`, [
    ['Hormigón', `fck ${f0(H.fck)} · fcd ${f1(H.fcd)} MPa`],
    ['Acero', `fyk ${f0(A.fyk)} · fyd ${f1(A.fyd)} MPa (≤ 400 en el tirante de una zapata rígida)`],
  ]);
}

function pasoNormativa(c) {
  const n = S.m.normativa, ci = S.m.cimiento;
  titulo(c, 'Criterios de comprobación');
  subtitulo(c, 'Terreno de cimentación');
  const r1 = rejilla(c);
  campo(r1, 'Comprobación del terreno', ci, 'modo', { ancho: true, opciones: [
    ['analitico', 'Hundimiento · Brinch-Hansen (CTE, anejo F)'],
    ['admisible', 'Tensión admisible del estudio'],
  ]}).addEventListener('input', () => pintarPaso());
  if (ci.modo === 'admisible') campo(r1, 'Tensión admisible σadm (kPa)', ci, 'sadm', { tipo: 'number', paso: '10' });
  else {
    campo(r1, 'Seguridad al hundimiento ≥', n, 'hund', { tipo: 'number', paso: '0.1' });
    const d = document.createElement('div');
    d.style.cssText = 'grid-column:1/-1';
    casilla(d, 'Contar la profundidad del cimiento (solo con 2 m o más de tierras sobre la base)', ci, 'empotramiento');
    casilla(d, 'Comprobar el estrato más débil bajo la base (reparto 2:1)', ci, 'debil');
    r1.appendChild(d);
  }
  subtitulo(c, 'Estabilidad y asiento');
  const r2 = rejilla(c);
  campo(r2, 'Deslizamiento ≥', n, 'desliz', { tipo: 'number', paso: '0.1' });
  campo(r2, 'Vuelco ≥', n, 'vuelco', { tipo: 'number', paso: '0.1' });
  campo(r2, 'Excentricidad máxima', n, 'excentricidad', { ancho: true, numerico: true, opciones: [
    [6, 'Núcleo central · toda la base comprimida'],
    [4, 'e ≤ B/4 · despega parte de la base'],
    [3, 'e ≤ B/3 · roca o terreno muy firme'],
  ]});
  campo(r2, 'Asiento admitido (mm)', n, 'asiento', { tipo: 'number', paso: '5' });
  campo(r2, 'Giro de la propia zapata admitido, 1/n (0 = solo informar)', n, 'giro', { tipo: 'number', paso: '50' });
  campo(r2, 'Justificación del límite de giro', n, 'giroRef', { ancho: true });
  /* GT-15: distorsión angular entre apoyos (CTE DB SE-C, tabla 2.2) */
  if (!n.vecino) n.vecino = { luz: 0, asiento: 0 };
  campo(r2, 'Tipo de estructura (distorsión angular)', n, 'estructura', { ancho: true, opciones: [
    ['isostatica', 'Isostática o muro de contención · 1/300'],
    ['reticulada', 'Reticulada con tabiquería · 1/500'],
    ['paneles', 'Paneles prefabricados · 1/700'],
    ['cargaArriba', 'Muros de carga sin armar, flexión hacia arriba · 1/1000'],
    ['cargaAbajo', 'Muros de carga sin armar, flexión hacia abajo · 1/2000'],
  ]});
  campo(r2, 'Distorsión admitida propia, 1/n (0 = la del CTE)', n, 'distorsion', { tipo: 'number', paso: '50' });
  campo(r2, 'Luz al apoyo vecino (m, 0 = no se comprueba)', n.vecino, 'luz', { tipo: 'number', paso: '0.5' });
  campo(r2, 'Asiento del apoyo vecino (mm)', n.vecino, 'asiento', { tipo: 'number', paso: '1' });
  campo(r2, 'ψ2 de las cargas variables', n, 'psi2', { tipo: 'number', paso: '0.1' });
  campo(r2, 'Resistencia estructural m (asiento)', n, 'm', { tipo: 'number', paso: '0.05' });
  subtitulo(c, 'Armado');
  const r3 = rejilla(c);
  campo(r3, 'Acciones en el armado', n, 'armado', { ancho: true, opciones: [
    ['ce', 'Código Estructural · 1,35·G + 1,5·Q'],
    ['cte', 'CTE · γE 1,6 (control normal)'],
    ['cteReducido', 'CTE · γE 1,8 (control reducido)'],
  ]}).addEventListener('input', () => pintarPaso());
  const EX = exigenciasZapata(n);
  resumen(c, EX.ref, [
    ['Terreno', ci.modo === 'admisible' ? `σmed ≤ ${f0(ci.sadm)} kPa · σmáx ≤ ${f0(1.25 * ci.sadm)} kPa` : `hundimiento ${f2(EX.hund)}`],
    ['Estabilidad', `deslizamiento ${f2(EX.desliz)} (δ = ¾·φ′) · vuelco ${f2(EX.vuelco)}`],
    ['Asiento', `≤ ${f0(EX.asiento)} mm` + (EX.giro > 0 ? ` · giro ≤ 1/${EX.giro}` : '')],
    ['Armado', `${f2(EX.gG)}·G + ${f2(EX.gQ)}·Q`],
  ]);
}

function resumen(c, cab, pares) {
  const caja = document.createElement('div');
  caja.className = 'resumen-marco';
  if (cab) { const b = document.createElement('b'); b.textContent = cab; caja.appendChild(b); }
  const dl = document.createElement('dl');
  pares.forEach(([k, v]) => {
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd'); dd.textContent = v;
    dl.append(dt, dd);
  });
  caja.appendChild(dl);
  c.appendChild(caja);
  return caja;
}

/* ============================================================
   Vistas
   ============================================================ */
const VISTAS = [
  { id: 'seccion', t: 'Sección' },
  { id: '3d',      t: 'Perspectiva 3D' },
  { id: 'planta',  t: 'Planta y asientos' },
  { id: 'armado',  t: 'Plano de armado' },
  { id: 'informe', t: 'Nota de cálculo' },
];

/* la perspectiva: su punto de vista y cómo se ve el terreno */
const cam3D = camaraZapataInicial();
let terreno3D = 'transparente';
const en3D = () => !!S.mod && S.mod.id === 'zapata' && S.vista === '3d';
function pintar3D(c) {
  const R = S.R && S.R.V && !S.caducado ? S.R : null;
  const svg = zapata3D(S.m, R, cam3D, terreno3D);
  if (!svg) { c.innerHTML = '<div class="informe"><p class="ayuda perfil-aviso">Faltan las dimensiones de la zapata.</p></div>'; return; }
  c.innerHTML = `<div class="esfuerzos">${selectorTerreno(terreno3D)}${svg}</div>`;
  c.style.cursor = 'grab'; c.style.touchAction = 'none';
  c.querySelectorAll('[data-terreno]').forEach(b => { b.onclick = () => { terreno3D = b.dataset.terreno; pintar3D(c); }; });
}

function pintarVista(c) {
  c.style.cursor = ''; c.style.touchAction = '';
  const R = S.R && S.R.V ? S.R : null;
  if (S.vista === '3d') { pintar3D(c); return; }
  if (S.vista === 'informe') { c.innerHTML = informeZapata(R, S.m, S.version); paginarInforme(c.querySelector('.informe')); return; }
  const Rv = S.caducado ? null : R;
  if (S.vista === 'seccion') c.innerHTML = seccionZapata(S.m, Rv);
  else if (S.vista === 'planta') c.innerHTML = plantaZapata(S.m, Rv);
  else if (S.vista === 'armado') c.innerHTML = Rv ? armadoZapata(S.m, Rv)
    : '<div class="informe"><p class="ayuda perfil-aviso">Calcula la zapata para ver su armado.</p></div>';
}

/* ============================================================
   Panel de resultados
   ============================================================ */
function cabecera(p, t) {
  const h = document.createElement('div');
  h.className = 'seccion neutra';
  const n = document.createElement('span');
  n.className = 'nombre'; n.textContent = t;
  h.appendChild(n);
  p.appendChild(h);
}

function pintarResultados(p) {
  const R = S.R;
  const prueba = document.createElement('p');
  prueba.className = 'en-pruebas-aviso';
  prueba.innerHTML = '<b>En pruebas</b>Contrasta los resultados antes de usarlos en un proyecto.';
  p.appendChild(prueba);
  if (!R || !R.V) { aviso(p, 'Todavía no hay resultado. Pulsa Calcular.'); (R && R.avisos || []).forEach(a => aviso(p, a)); return; }
  const d = R.dims;
  seccion(p, 'La zapata', R.ok);
  const b1 = cuerpo(p);
  dato(b1, d.corrida ? 'Ancho B' : 'B × L', d.corrida ? f2(d.B) + ' m' : `${f2(d.B)} × ${f2(d.L)} m`, true);
  dato(b1, 'Canto · profundidad', `${f2(d.h)} · ${f2(d.D)} m`);
  if (R.arm && R.arm.barrasX) dato(b1, 'Tipo', R.arm.rigida ? 'rígida (vuelo ≤ 2h)' : 'flexible');

  const terreno = R.comp.filter(x => x.g === 'terreno');
  seccion(p, 'El terreno', R.okTerreno);
  const b2 = cuerpo(p);
  const c = R.V.casos.reduce((a, b) => (b.peorH.util > a.peorH.util ? b : a));
  dato(b2, 'σmáx · σmed', `${f1(c.peorH.T.smax)} · ${f1(c.peorH.T.smed)} kPa`);
  if (c.peorH.hund) {
    dato(b2, 'Hundimiento', `FS = ${abajo(c.peorH.hund.FS)}`, true);
    dato(b2, 'Presión de hundimiento', `qh = ${f0(c.peorH.hund.qh)} kPa`);
  }
  else dato(b2, 'Uso de σadm', f0(100 * c.peorH.util) + ' %', true);
  dato(b2, 'Deslizamiento', `FS = ${abajo(Math.min(...R.V.casos.map(k => k.desliz.FS)))}`);
  comprobaciones(b2, terreno);

  seccion(p, 'El asiento (servicio, no limita)', R.okAsiento);
  const b3 = cuerpo(p);
  if (R.as) {
    dato(b3, 'Asiento característico', f1(R.as.sChar * 1000) + ' mm', true);
    dato(b3, 'Centro', f1(R.as.sCentro * 1000) + ' mm');
    const giro = Math.max(R.as.giroX, R.as.giroY);
    dato(b3, 'Giro', giro > 1e-9 ? '1/' + f0(1 / giro) : 'sin giro');
    dato(b3, 'Influencia', f2(R.as.H) + ' m bajo la base');
  }
  comprobaciones(b3, R.comp.filter(x => x.g === 'asiento'));

  seccion(p, 'El armado', R.okArmado);
  const b4 = cuerpo(p);
  if (R.arm && R.arm.barrasX) {
    dato(b4, d.corrida ? 'Transversal' : 'Inferior en x', textoBarras(R.arm.barrasX), true);
    dato(b4, d.corrida ? 'Reparto' : 'Inferior en y', textoBarras(R.arm.barrasY));
    if (R.arm.punz) dato(b4, 'Punzonamiento', `${f0(100 * (R.arm.punz.vEd || 0) / Math.max(R.arm.punz.vRd || 1, 1e-9))} % de vRd,c`);
  }
  comprobaciones(b4, R.comp.filter(x => x.g === 'armado'));

  cabecera(p, 'Ficha para los otros módulos');
  const b5 = cuerpo(p);
  const F = R.ficha;
  dato(b5, 'Tensión admisible', F.sadm ? f0(F.sadm) + ' kPa' : '—', true);
  dato(b5, 'Por hundimiento · por asiento', `${F.sadmHundimiento ? f0(F.sadmHundimiento) : '—'} · ${F.sadmAsiento ? f0(F.sadmAsiento) : '—'} kPa`);
  if (F.balasto) dato(b5, 'Balasto equivalente', f0(F.balasto) + ' kN/m³');
  const fila = document.createElement('div');
  fila.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-top:6px';
  const b = (t, fn) => { const x = document.createElement('button'); x.className = 'accion'; x.textContent = t; x.onclick = fn; fila.appendChild(x); return x; };
  const g = b('Guardar ficha', () => { if (guardarFicha(F)) { g.textContent = 'Ficha guardada ✓'; } });
  b('Exportar…', () => exportarFicha(F));
  b5.appendChild(fila);

  cabecera(p, 'Mediciones');
  const b6 = cuerpo(p);
  dato(b6, 'Hormigón', f2(R.med.hormigon) + ' m³', true);
  dato(b6, 'Acero, con solapes', `${f1(R.med.acero)} kg · ${f0(R.med.cuantia)} kg/m³`);
  dato(b6, 'Hormigón de limpieza', f2(R.med.limpieza) + ' m³');
  (R.avisos || []).forEach(a => aviso(p, a));
}

/* ============================================================
   El módulo
   ============================================================ */
export default {
  id: 'zapata',
  nombre: 'Zapatas y capacidad portante',
  corto: 'Zapatas',
  descripcion: 'Zapatas aisladas y corridas: hundimiento, deslizamiento, vuelco, asiento y giro, armado y punzonamiento, '
    + 'con dimensionado automático. La capacidad portante se comparte con los muros y las losas.',
  ESQUEMA,
  modeloPorDefecto,
  migrar,
  validar,
  pasos: () => PASOS,
  vistas: () => VISTAS,
  vistaInicial: 'seccion',
  vistaInforme: 'informe',
  calcular() { S.F = null; S.R = calcularZapata(S.m); },
  pintarVista,
  pintarResultados,
  montarOrbita: () => montarOrbitaLibre({ activa: en3D, camara: () => cam3D, inicial: camaraZapataInicial,
    repintar: () => pintar3D(document.querySelector('#lienzoContenido')) }),
  trasCalcular: () => { if (S.paso === 'geometria') pintarPaso(); },
  aplicarFreatico(f) {
    if (f.ninguno) S.m.agua.nf = Math.max(50, S.m.agua.nf || 0);
    else if (isFinite(f.v)) { S.m.agua.nf = Math.round(f.v * 100) / 100; S.m.agua.sinAgua = false; }
  },
  textoCatalogos: () => `${SUELOS.length} suelos · ${HORMIGONES.length} hormigones`,
};
