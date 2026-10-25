/* ============================================================
   HINCA Suite · Módulo 3 · Losas de cimentación
   ------------------------------------------------------------
   Losa de canto constante sobre terreno elástico de Winkler-
   Pasternak, por elementos finitos: asientos, presiones sobre el
   terreno, momentos, armadura de las cuatro capas y punzonamiento
   de los pilares. El modelo es el programa «Losa» de GEO5. La
   interfaz es la de la hinca: lo común vive en ui/comun.js.
   ============================================================ */
import { SUELOS } from '../core/catalogos.js';
import { modeloPorDefecto, migrar, validar, ESQUEMA, pilar } from '../core/losa/modelo.js';
import { calcularLosa, exigenciasLosa } from '../core/losa/calculo.js';
import { generarMalla } from '../core/losa/malla.js';
import { HORMIGONES, ACEROS_ARMAR, AMBIENTES, DIAMETROS, hormigon, acero, ambiente } from '../core/muro/materiales.js';
import { textoBarras } from '../core/muro/seccion.js';
import { plantaLosa, mapaLosa, planoArmadoLosa, corteLosa } from '../ui/losa/dibujos.js';
import { corte, cortesPropuestos } from '../core/losa/cortes.js';
import { informeLosa } from '../ui/losa/informe.js';
import { S, f0, f1, f2, campo, casilla, rejilla, titulo, subtitulo, ayuda, seccion, cuerpo,
         comprobaciones, dato, aviso, marcarSucio, pintarPaso, alCambiar } from '../ui/comun.js';
import { tablaEstratos } from '../ui/estratos.js';

/* ============================================================
   Pasos
   ============================================================ */
const PASOS = [
  { id: 'proyecto',  t: 'Obra',      pinta: pasoObra },
  { id: 'geometria', t: 'Planta',    pinta: pasoGeometria },
  { id: 'terreno',   t: 'Terreno',   pinta: pasoTerreno },
  { id: 'subsuelo',  t: 'Subsuelo',  pinta: pasoSubsuelo },
  { id: 'cargas',    t: 'Cargas',    pinta: pasoCargas },
  { id: 'material',  t: 'Material',  pinta: pasoMaterial },
  { id: 'normativa', t: 'Criterios', pinta: pasoNormativa },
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
  campo(r, 'Elemento', o, 'elem', { ancho: true });
}

/* Una tabla editable de filas (rectángulos, pilares, muros, zonas): cada celda
   escribe en su objeto y cada fila se puede quitar. Sin «nueva», la tabla no
   añade ni quita filas: edita otros datos de filas que viven en otra tabla. */
function tablaFilas(c, filas, columnas, nueva, textoAñadir, o = {}) {
  if (nueva) {
    const bt = document.createElement('button');
    bt.className = 'accion'; bt.textContent = textoAñadir;
    bt.style.marginBottom = '6px';
    bt.onclick = () => { filas.push(nueva(filas)); marcarSucio(); pintarPaso(); alCambiar(); };
    c.appendChild(bt);
  }
  if (!filas.length) return;
  const tab = document.createElement('table');
  tab.className = 'datos';
  const trh = document.createElement('tr');
  [['Nº', 34], ...columnas.map(([t, , w]) => [t, w]), ...(nueva ? [['', 30]] : [])].forEach(([t, w]) => {
    const th = document.createElement('th'); th.textContent = t; th.style.width = w + 'px'; trh.appendChild(th);
  });
  const thead = document.createElement('thead'); thead.appendChild(trh); tab.appendChild(thead);
  const tb = document.createElement('tbody');
  filas.forEach((f, i) => {
    const tr = document.createElement('tr');
    const td0 = document.createElement('td'); td0.textContent = o.rotulo ? o.rotulo(i) : String(i + 1); tr.appendChild(td0);
    columnas.forEach(([, k]) => {
      const td = document.createElement('td');
      const inp = document.createElement('input');
      inp.type = 'number'; inp.step = 'any'; inp.value = f[k] ?? '';
      inp.addEventListener('input', () => { f[k] = inp.value === '' ? null : +inp.value; marcarSucio(); alCambiar(); });
      td.appendChild(inp); tr.appendChild(td);
    });
    if (nueva) {
      const tdx = document.createElement('td');
      const x = document.createElement('button');
      x.className = 'quitar'; x.textContent = '×'; x.title = 'Quitar';
      x.onclick = () => { filas.splice(i, 1); marcarSucio(); pintarPaso(); alCambiar(); };
      tdx.appendChild(x); tr.appendChild(tdx);
    }
    tb.appendChild(tr);
  });
  tab.appendChild(tb);
  c.appendChild(tab);
}

const RECT = [['x0 (m)', 'x0', 70], ['y0 (m)', 'y0', 70], ['x1 (m)', 'x1', 70], ['y1 (m)', 'y1', 70]];

function pasoGeometria(c) {
  const g = S.m.geom;
  titulo(c, 'Planta y canto',
    'La planta es la unión de los rectángulos, menos los huecos; coordenadas en metros. Las formas en L, T o U '
    + 'se componen con varios rectángulos.');
  const r = rejilla(c);
  campo(r, 'Canto de la losa (m)', g, 'h', { tipo: 'number', paso: '0.05' });
  campo(r, 'Cara inferior bajo el terreno (m)', g, 'D', { tipo: 'number', paso: '0.1' });
  campo(r, 'Tamaño de la malla (m)', g, 'malla', { tipo: 'number', paso: '0.05' });
  subtitulo(c, 'Rectángulos de la losa');
  tablaFilas(c, g.partes, RECT, () => ({ x0: 0, y0: 0, x1: 4, y1: 4 }), 'Añadir rectángulo');
  subtitulo(c, 'Contorno con lados inclinados');
  g.poligono = g.poligono || [];
  tablaFilas(c, g.poligono, [['x (m)', 'x', 80], ['y (m)', 'y', 80]],
    f => (f.length ? { x: +f[f.length - 1].x + 2, y: +f[f.length - 1].y } : { x: 0, y: 0 }), 'Añadir vértice');
  ayuda(c, 'Vértices de un polígono, en orden, que se suma a los rectángulos. La malla escalona los lados inclinados '
    + 'a su paso, con el terreno y las cargas de cada elemento en la parte que queda dentro.');
  subtitulo(c, 'Huecos');
  tablaFilas(c, g.huecos, RECT, () => ({ x0: 1, y0: 1, x1: 2, y1: 2 }), 'Añadir hueco');
  subtitulo(c, 'Zonas de canto distinto');
  g.zonas = g.zonas || [];
  tablaFilas(c, g.zonas, [...RECT, ['h (m)', 'h', 64]], () => ({ x0: 1, y0: 1, x1: 3, y1: 3, h: +g.h + 0.3 }), 'Añadir zona');
  ayuda(c, 'Recrecidos bajo pilares, bandas bajo muros o fosos de ascensor: la cara superior sigue a la cota general y la '
    + 'inferior baja lo que crece el canto. Un recrecido bajo pilares se comprueba también a punzonamiento por fuera.');
  ayuda(c, 'La malla se afina sola alrededor de pilares y pilotes, a la mitad del tamaño elegido.').style.marginTop = '8px';
}

function pasoTerreno(c) {
  tablaEstratos(c, {
    columnas: ['n', 'e', 'dr', 'g', 'gs', 'phi', 'c', 'cu', 'N', 'E', 'nu', 'Cc', 'Cs', 'e0', 'OCR'],
    ayuda: 'De arriba abajo, desde la superficie del terreno. φ′, c′ y cu dan el hundimiento; E (módulo de '
      + 'deformación) y ν, los parámetros C1 y C2 del perfil, y sin ellos se estiman del golpeo o de cu. En las '
      + 'arcillas, Cc, e0 y OCR (y Cs, que si falta se toma Cc/6) dan el asiento de consolidación a largo plazo. '
      + 'Un ensayo de carga con placa se introduce en el paso Subsuelo.',
  });
  const r = rejilla(c);
  campo(r, 'Nivel freático bajo la superficie (m)', S.m.agua, 'nf', { tipo: 'number', paso: '0.1' });
  ayuda(c, 'Si el agua queda por encima de la cara inferior de la losa, empuja hacia arriba (subpresión): se descuenta '
    + 'de la presión sobre el terreno, carga la losa y se comprueba el equilibrio, 0,9·G ≥ U (CTE 7.4.3).').style.marginTop = '8px';
}

function pasoSubsuelo(c) {
  const s = S.m.subsuelo;
  titulo(c, 'Modelo del terreno',
    'Winkler-Pasternak: C1 responde a la flecha y C2 reparte la carga a los lados, como hace el terreno real. '
    + 'Con el balasto solo hay C1.');
  const r = rejilla(c);
  campo(r, 'Parámetros del terreno', s, 'modelo', { ancho: true, opciones: [
    ['perfil', 'C1 y C2 calculados del perfil'],
    ['c1c2', 'C1 y C2 dados'],
    ['balasto', 'Módulo de balasto (Winkler)'],
    ['placa', 'Ensayo de carga con placa'],
  ]}).addEventListener('input', () => pintarPaso());
  if (s.modelo === 'placa') { pasoPlaca(c, r, s); return; }
  if (s.modelo === 'perfil') campo(r, 'Coeficiente de resistencia estructural m', s, 'm', { tipo: 'number', paso: '0.05' });
  if (s.modelo === 'c1c2') {
    campo(r, 'C1 (kN/m³)', s, 'C1', { tipo: 'number', paso: '500' });
    campo(r, 'C2 (kN/m)', s, 'C2', { tipo: 'number', paso: '500' });
  }
  if (s.modelo === 'balasto') campo(r, 'Módulo de balasto k (kN/m³)', s, 'k', { tipo: 'number', paso: '1000' });
  const d = document.createElement('div');
  d.style.cssText = 'display:flex;gap:18px;flex-wrap:wrap;margin-top:10px';
  casilla(d, 'El terreno no trabaja a tracción', s, 'sinTraccion');
  if (s.modelo !== 'balasto') casilla(d, 'Contar el terreno de fuera de la losa', s, 'borde');
  c.appendChild(d);
  pasoPilotes(c, s);
  if (s.modelo === 'perfil') {
    ayuda(c, 'La profundidad de influencia H llega hasta donde el incremento de tensión bajo el centro de la losa '
      + 'iguala m veces la tensión efectiva previa (resistencia estructural). Con ella, C1 = Eoed/H y '
      + 'C2 = G·H/3 (modelo de Vlasov con la flecha decreciendo linealmente).').style.marginTop = '8px';
    const R = S.R && S.R.sub && S.R.sub.modelo === 'perfil' ? S.R.sub : null;
    if (R) resumen(c, 'Del último cálculo', [
      ['Profundidad de influencia', `H = ${f2(R.H)} m · presión neta ${f1(R.qn)} kPa`],
      ['Deformabilidad media', `E = ${f1(R.Emed)} MPa · ν = ${f2(R.numed)}`],
      ['Parámetros', `C1 = ${f0(R.C1)} kN/m³ · C2 = ${f0(R.C2)} kN/m`],
    ]);
  }
}

/* El ensayo de carga con placa: sus módulos (o la categoría de explanada)
   dan el balasto de la losa y la tensión admisible por asiento. */
function pasoPlaca(c, r, s) {
  const P = s.placa = { Dp: 300, entrada: 'modulos', Ev1: 40, Ev2: 100, categoria: 'E2', ciclo: 'Ev1', terreno: 'auto',
                        ...(s.placa || {}) };
  campo(r, 'Diámetro de la placa', P, 'Dp', { numerico: true, opciones: [[300, '300 mm'], [600, '600 mm'], [762, '762 mm']] });
  campo(r, 'Datos del ensayo', P, 'entrada', { opciones: [['modulos', 'Módulos Ev'],
    ['categoria', 'Explanada']] }).addEventListener('input', () => pintarPaso());
  if (P.entrada === 'categoria') {
    campo(r, 'Categoría (Norma 6.1-IC)', P, 'categoria', { opciones: [
      ['E1', 'E1 · Ev2 ≥ 60 MPa'], ['E2', 'E2 · Ev2 ≥ 120 MPa'], ['E3', 'E3 · Ev2 ≥ 300 MPa']] });
  } else {
    campo(r, 'Ev1, primer ciclo (MPa)', P, 'Ev1', { tipo: 'number', paso: '1' });
    campo(r, 'Ev2, segundo ciclo (MPa)', P, 'Ev2', { tipo: 'number', paso: '1' });
  }
  campo(r, 'Módulo con que se calcula', P, 'ciclo', { opciones: [['Ev1', 'Ev1 (seguro)'], ['Ev2', 'Ev2']] });
  campo(r, 'Terreno bajo la losa', P, 'terreno', { opciones: [['auto', 'Según estrato'],
    ['granular', 'Granular'], ['cohesivo', 'Cohesivo']] });
  const d = document.createElement('div');
  d.style.cssText = 'display:flex;gap:18px;flex-wrap:wrap;margin-top:10px';
  casilla(d, 'El terreno no trabaja a tracción', s, 'sinTraccion');
  c.appendChild(d);
  pasoPilotes(c, s);
  ayuda(c, 'Del ensayo sale el balasto de la placa, kp = Ev/(1,5·r), y de él el de la losa con las conversiones '
    + 'del CTE (E.6 a E.10 y la corrección de forma E.8). La tensión admisible es la que produce el asiento admitido '
    + '(σ = ks·s, el asiento se fija en Criterios), sin pasar de la de hundimiento del estrato de apoyo con factor 3. '
    + 'Con la categoría de explanada se toma el Ev2 mínimo de la norma y Ev1 = Ev2/2,2.').style.marginTop = '8px';
  const R = S.R && S.R.sub && S.R.sub.modelo === 'placa' ? S.R.sub : null;
  if (R) resumen(c, 'Del último cálculo', [
    ['Ensayo', `Ev1 ${f1(R.Ev1)} · Ev2 ${R.Ev2 ? f1(R.Ev2) : '—'} MPa` + (R.K ? ` · Ev2/Ev1 = ${f2(R.K)}` : '')
      + (R.categoria ? ` · explanada ${R.categoria}` : '')],
    ['Balasto', `placa ${f0(R.kp / 1000)} · losa ${f0(R.ksBL / 1000)} MN/m³ (terreno ${R.granular ? 'granular' : 'cohesivo'})`],
    ['Tensión admisible', `${f0(Math.min(R.sadmAsiento, R.sadmHund))} kPa · por asiento ${f0(R.sadmAsiento)}, `
      + `por hundimiento ${f0(R.sadmHund)} kPa`],
  ]);
}

/* Pilotes bajo la losa: muelles con la rigidez de su cabeza */
function pasoPilotes(c, s) {
  subtitulo(c, 'Pilotes bajo la losa');
  s.pilotes = s.pilotes || [];
  tablaFilas(c, s.pilotes, [['x (m)', 'x', 62], ['y (m)', 'y', 62], ['D (m)', 'D', 58], ['K (MN/m)', 'K', 72],
    ['Radm (kN)', 'Radm', 76]], () => ({ x: 1, y: 1, D: 0.6, K: 150, Radm: 0 }), 'Añadir pilote');
  ayuda(c, 'K es la rigidez de la cabeza del pilote (carga entre asiento, de su cálculo o de una prueba de carga). La '
    + 'losa y el terreno se reparten la carga con los pilotes según sus rigideces; con Radm se comprueba la carga de '
    + 'cada pilote en servicio, y la reacción de cálculo punzona la losa hacia arriba.');
}

const CARGA = [['x0 (m)', 'x0', 62], ['y0 (m)', 'y0', 62], ['x1 (m)', 'x1', 62], ['y1 (m)', 'y1', 62],
               ['G', 'G', 66], ['Q', 'Q', 66]];

function pasoCargas(c) {
  const k = S.m.cargas;
  titulo(c, 'Cargas', 'G permanente y Q variable, en valor característico. El peso propio de la losa se añade solo.');
  const r = rejilla(c);
  campo(r, 'Repartida en toda la losa G (kPa)', k.uniforme, 'G', { tipo: 'number', paso: '1' });
  campo(r, 'Repartida en toda la losa Q (kPa)', k.uniforme, 'Q', { tipo: 'number', paso: '1' });
  subtitulo(c, 'Pilares · axil en kN');
  tablaFilas(c, k.pilares, [['x (m)', 'x', 62], ['y (m)', 'y', 62], ['bx (m)', 'bx', 58], ['by (m)', 'by', 58],
    ['G (kN)', 'G', 68], ['Q (kN)', 'Q', 68]], f => pilar(1, 1, 500, 150), 'Añadir pilar');
  if (k.pilares.length) {
    subtitulo(c, 'Momentos y cortantes en la base de los pilares');
    tablaFilas(c, k.pilares, [['Mx G', 'MxG', 60], ['My G', 'MyG', 60], ['Mx Q', 'MxQ', 60], ['My Q', 'MyQ', 60],
      ['Hx G', 'HxG', 58], ['Hy G', 'HyG', 58], ['Hx Q', 'HxQ', 58], ['Hy Q', 'HyQ', 58]], null, '', { rotulo: i => 'P' + (i + 1) });
    ayuda(c, 'Momentos en kN·m: Mx el del plano xz, positivo cuando aprieta la cara +x del pilar; My el del plano yz, '
      + 'positivo cuando aprieta la cara +y. Cortantes en kN, en el sentido de los ejes: suman su momento por el '
      + 'semicanto y entran en el deslizamiento de la losa.');
  }
  subtitulo(c, 'Muros · carga lineal en kN/m');
  tablaFilas(c, k.lineas, [...CARGA, ['t (m)', 't', 54], ['hw (m)', 'hw', 58]],
    () => ({ x0: 0, y0: 0, x1: 4, y1: 0, G: 80, Q: 20, t: 0, hw: 0 }), 'Añadir muro');
  ayuda(c, 'Con espesor t y altura hw, un muro paralelo a los ejes rigidiza la losa a lo largo de su línea, como una viga '
    + 'de inercia t·hw³/12; con hw = 0 solo es carga.');
  subtitulo(c, 'Zonas cargadas · kPa');
  tablaFilas(c, k.zonas, CARGA, () => ({ x0: 0, y0: 0, x1: 2, y1: 2, G: 10, Q: 5 }), 'Añadir zona');
}

function pasoMaterial(c) {
  const M = S.m.material;
  titulo(c, 'Hormigón y acero');
  const r = rejilla(c);
  campo(r, 'Hormigón', M, 'hormigon', { opciones: HORMIGONES.map(h => [h, h]) });
  campo(r, 'Acero de armar', M, 'acero', { opciones: ACEROS_ARMAR.map(a => [a.id, a.id]) });
  campo(r, 'Clase de exposición', M, 'ambiente', { ancho: true, opciones: AMBIENTES.map(a => [a.id, a.nom]) })
    .addEventListener('input', () => { M.recSup = ambiente(M.ambiente).rec; pintarPaso(); });
  campo(r, 'Recubrimiento inferior (mm)', M, 'recInf', { tipo: 'number', paso: '5' });
  campo(r, 'Recubrimiento superior (mm)', M, 'recSup', { tipo: 'number', paso: '5' });
  campo(r, 'Peso del hormigón armado (kN/m³)', M, 'peso', { tipo: 'number', paso: '0.5' });
  campo(r, 'Cercos de punzonamiento, si hacen falta', M, 'phiPunz', { numerico: true, opciones: [8, 10, 12, 16].map(p => [p, 'Ø' + p]) });
  ayuda(c, 'La cara inferior, hormigonada sobre hormigón de limpieza, necesita 40 mm de recubrimiento o más.')
    .style.marginTop = '10px';
  subtitulo(c, 'Diámetros que se pueden emplear');
  const fila = document.createElement('div');
  fila.style.cssText = 'display:flex;gap:14px;flex-wrap:wrap';
  DIAMETROS.forEach(phi => {
    const lab = document.createElement('label');
    lab.className = 'casilla';
    const i = document.createElement('input');
    i.type = 'checkbox';
    i.checked = (M.diametros || []).includes(phi);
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
    ['Hormigón', `fck ${f0(H.fck)} · Ecm ${f0(H.Ecm)} MPa`],
    ['Acero', `fyk ${f0(A.fyk)} · fyd ${f1(A.fyd)} MPa`],
    ['Fisura máxima', `wk ≤ ${f1(amb.wmax)} mm en combinación casi permanente`],
  ]);
}

function pasoNormativa(c) {
  const n = S.m.normativa;
  titulo(c, 'Criterios de comprobación');
  const r = rejilla(c);
  campo(r, 'Acciones en el armado', n, 'armado', { ancho: true, opciones: [
    ['cte', 'CTE · γE 1,6 (control normal)'],
    ['cteReducido', 'CTE · γE 1,8 (control reducido)'],
    ['ce', 'Código Estructural · 1,35 / 1,5'],
  ]}).addEventListener('input', () => pintarPaso());
  const conPlaca = S.m.subsuelo.modelo === 'placa';
  if (!conPlaca) campo(r, 'Tensión admisible σadm (kPa)', n, 'sadm', { tipo: 'number', paso: '10' });
  campo(r, 'Asiento máximo (mm)', n, 'asiento', { tipo: 'number', paso: '5' });
  campo(r, 'Distorsión angular límite', n, 'distorsion', { ancho: true, numerico: true, opciones: [
    [300, '1/300 · estructuras isostáticas y muros de contención'],
    [500, '1/500 · estructuras reticuladas con tabiquería'],
    [700, '1/700 · estructuras de paneles prefabricados'],
    [1000, '1/1000 · muros de carga con flexión hacia arriba'],
    [2000, '1/2000 · muros de carga con flexión hacia abajo'],
  ]});
  campo(r, 'ψ2 de las cargas variables', n, 'psi2', { tipo: 'number', paso: '0.1' });
  campo(r, 'Momentos bajo pilares y pilotes', n, 'picos', { ancho: true, opciones: [
    ['cara', 'Los de la cara del apoyo (EC2 5.3.2.2)'],
    ['pico', 'Los de pico, sin recortar'],
  ]});
  const EX = exigenciasLosa(n);
  if (conPlaca) ayuda(c, 'La tensión admisible sale del ensayo de placa: la del asiento máximo de aquí arriba, sin pasar de '
    + 'la de hundimiento.').style.marginTop = '8px';
  resumen(c, 'CTE DB SE-C', [
    ['Terreno', conPlaca ? 'σadm del ensayo de placa · hundimiento con factor 3'
      : `σmed ≤ ${f0(EX.sadm)} kPa · σmáx ≤ ${f0(1.25 * EX.sadm)} kPa · hundimiento con factor 3`],
    ['Asientos', `≤ ${f0(EX.asiento)} mm · distorsión ≤ 1/${f0(EX.distorsion)} (tabla 2.2)`],
    ['Armado', `${f2(EX.gG)}·G + ${f2(EX.gQ)}·Q · fisuración con G + ${f2(EX.psi2)}·Q`],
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
  { id: 'planta',    t: 'Planta' },
  { id: 'asientos',  t: 'Asientos' },
  { id: 'momentos',  t: 'Momentos' },
  { id: 'presiones', t: 'Presiones' },
  { id: 'cortes',    t: 'Cortes' },
  { id: 'armado',    t: 'Armado' },
  { id: 'plano',     t: 'Plano de armado' },
  { id: 'informe',   t: 'Nota de cálculo' },
];

const vacio = t => `<div class="informe"><p class="ayuda perfil-aviso">${t}</p></div>`;
let campoMomento = 'mx', capaArmado = 'xb', caraPlano = 'inf', corteElegido = 0;

function selector(opciones, actual, atributo) {
  return `<div class="selector-mapa">${opciones.map(([id, t]) =>
    `<button type="button" data-${atributo}="${id}" class="${id === actual ? 'activo' : ''}">${t}</button>`).join('')}</div>`;
}

function pintarVista(c) {
  c.style.cursor = ''; c.style.touchAction = '';
  const R = S.R && S.R.malla ? S.R : null;
  if (S.vista === 'informe') { c.innerHTML = informeLosa(R, S.m, S.version); return; }
  if (S.vista === 'planta') {
    let malla = null;
    try { malla = R && !S.caducado ? R.malla : generarMalla(S.m.geom, S.m.cargas, { pilotes: S.m.subsuelo.pilotes || [] }); } catch { malla = null; }
    c.innerHTML = plantaLosa(S.m, malla);
    return;
  }
  if (!R) { c.innerHTML = vacio('Calcula la losa para ver sus resultados.'); return; }
  if (S.vista === 'asientos') {
    c.innerHTML = mapaLosa(S.m, R, R.C.CAR.campos.nodo.w, { factor: 1000, unidad: 'mm', rampa: 'azul',
      titulo: 'Asientos con las cargas de servicio (combinación característica)' });
  } else if (S.vista === 'presiones') {
    c.innerHTML = mapaLosa(S.m, R, R.C.CAR.campos.nodo.p, { unidad: 'kPa', rampa: 'naranja', umbral: R.EX.sadm,
      rotuloUmbral: 'σadm', titulo: 'Presión sobre el terreno con las cargas de servicio' });
  } else if (S.vista === 'momentos') {
    const nom = { mx: 'mx', my: 'my', mxy: 'mxy' };
    c.innerHTML = `<div class="esfuerzos">${selector([['mx', 'mx'], ['my', 'my'], ['mxy', 'mxy']], campoMomento, 'campo')}`
      + mapaLosa(S.m, R, R.C.ELU.campos.nodo[campoMomento], { unidad: 'kN·m/m', divergente: true,
        titulo: `Momento ${nom[campoMomento]} de cálculo (ELU) · positivo con tracción abajo` }) + '</div>';
    c.querySelectorAll('[data-campo]').forEach(b => { b.onclick = () => { campoMomento = b.dataset.campo; pintarVista(c); }; });
  } else if (S.vista === 'armado') {
    const capa = R.arm.capas.find(x => x.id === capaArmado) || R.arm.capas[0];
    const v = Float64Array.from(capa.req.map(x => (isFinite(x) ? x : 0)));
    c.innerHTML = `<div class="esfuerzos">${selector(R.arm.capas.map(x => [x.id, x.nom]), capa.id, 'capa')}`
      + mapaLosa(S.m, R, v, { unidad: 'mm²/m', rampa: 'verde', umbral: R.arm.base.As, rotuloUmbral: 'base',
        titulo: `Armadura necesaria · ${capa.nom} (malla base ${textoBarras(R.arm.base)} = ${f0(R.arm.base.As)} mm²/m)` }) + '</div>';
    c.querySelectorAll('[data-capa]').forEach(b => { b.onclick = () => { capaArmado = b.dataset.capa; pintarVista(c); }; });
  } else if (S.vista === 'plano') {
    c.innerHTML = `<div class="esfuerzos">${selector([['inf', 'Cara inferior'], ['sup', 'Cara superior']], caraPlano, 'cara')}`
      + planoArmadoLosa(S.m, R, caraPlano) + '</div>';
    c.querySelectorAll('[data-cara]').forEach(b => { b.onclick = () => { caraPlano = b.dataset.cara; pintarVista(c); }; });
  } else if (S.vista === 'cortes') {
    const L = cortesPropuestos(S.m);
    if (!L.length) { c.innerHTML = vacio('No hay ejes que cortar.'); return; }
    corteElegido = Math.min(corteElegido, L.length - 1);
    const k = L[corteElegido];
    c.innerHTML = `<div class="esfuerzos">${selector(L.map((x, i) => [String(i), x.nombre]), String(corteElegido), 'corte')}`
      + corteLosa(S.m, R, corte(R, k.dir, k.pos)) + '</div>';
    c.querySelectorAll('[data-corte]').forEach(b => { b.onclick = () => { corteElegido = +b.dataset.corte; pintarVista(c); }; });
  }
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
  if (!R || !R.malla) { aviso(p, 'Todavía no hay resultado. Pulsa Calcular.'); return; }
  const terreno = R.comp.filter(x => x.g === 'terreno'), armado = R.comp.filter(x => x.g === 'armado');
  const punz = R.comp.filter(x => x.g === 'punzonamiento');

  seccion(p, 'La losa', R.ok && R.okServicio);
  const b1 = cuerpo(p);
  dato(b1, 'Superficie · canto', `${f1(R.A)} m² · ${f2(+S.m.geom.h)} m`);
  dato(b1, 'Asiento máximo', f1(R.asientos.wmax * 1000) + ' mm', true);
  dato(b1, 'Presión máxima', f1(R.presiones.pmax) + ' kPa');
  dato(b1, 'Terreno', R.sub.modelo === 'placa' ? `ensayo de placa · k ${f0(R.sub.C1 / 1000)} MN/m³`
    : R.sub.modelo === 'balasto' ? `k = ${f0(R.sub.C1)} kN/m³`
    : `C1 ${f0(R.sub.C1)} kN/m³ · C2 ${f0(R.sub.C2)} kN/m`);
  if (R.sub.modelo === 'perfil') dato(b1, 'Profundidad de influencia', f2(R.sub.H) + ' m');
  if ((S.m.geom.zonas || []).length) dato(b1, 'Zonas de canto', (S.m.geom.zonas || []).map(z => f2(+z.h)).join(' · ') + ' m');
  if (R.pilotes.length) dato(b1, 'Pilotes', `${R.pilotes.length} · llevan el ${f0(100 * R.repartoPilotes)} % de la carga`);
  if (R.vigas.length) dato(b1, 'Muros rígidos', R.vigas.map(v => 'M' + (v.muro + 1)).join(', '));
  dato(b1, 'Malla', `${R.malla.nodos.length} nodos · ${R.malla.elementos.length} elementos`);

  seccion(p, 'El terreno', terreno.every(x => x.ok));
  const b2 = cuerpo(p);
  dato(b2, 'Tensión admisible', `${f0(R.presiones.sadm)} kPa · ${{ estudio: 'del estudio',
    asiento: 'ensayo de placa, por asiento', hundimiento: 'por hundimiento' }[R.presiones.origenSadm]}`);
  dato(b2, 'Tensión media · máxima', `${f1(R.presiones.pmed)} · ${f1(R.presiones.pmax)} kPa`);
  dato(b2, 'Hundimiento', `FS = ${f2(R.hund.FS)}`);
  if (R.desliz) dato(b2, 'Deslizamiento', `FS = ${f2(R.desliz.FS)}`);
  if (R.flotacion) dato(b2, 'Subpresión', `U = ${f0(R.flotacion.U)} kN · 0,9·G/U = ${f2(R.flotacion.FS)}`);
  if (R.asientos.dist) dato(b2, 'Distorsión angular', `1/${f0(1 / Math.max(R.asientos.dist.beta, 1e-9))}`);
  if (R.cons) dato(b2, 'Asiento a largo plazo', `${f1(R.cons.wmax * 1000)} mm, con la consolidación`);
  if (R.C.CAR.sol.reaccionBorde > 0) dato(b2, 'Reacción en el borde', `${f0(100 * R.C.CAR.sol.reaccionBorde / R.C.CAR.total)} % de la carga`);
  if (R.despegue.CAR > 0) dato(b2, 'Superficie despegada', f1(100 * R.despegue.CAR) + ' %');
  R.pilotes.forEach(q => dato(b2, `Pilote ${q.i + 1}`, `${f0(q.Rcar)} kN en servicio` + (q.Radm > 0 ? ` · ${f0(100 * q.util)} %` : '')));
  comprobaciones(b2, terreno);

  seccion(p, 'El armado', armado.every(x => x.ok));
  const b3 = cuerpo(p);
  dato(b3, 'Malla base, cuatro capas', textoBarras(R.arm.base), true);
  R.arm.capas.forEach(cp => dato(b3, cp.nom, cp.refuerzo
    ? `+ ${textoBarras(cp.refuerzo)} en ${R.plano.zonas.filter(z => z.capa === cp.id).length} zonas` : 'solo la base'));
  if (R.picos.length) dato(b3, 'Bajo los pilares', 'momento de la cara del pilar');
  comprobaciones(b3, armado);

  seccion(p, 'Punzonamiento', punz.every(x => x.ok));
  const b4 = cuerpo(p);
  R.punz.forEach(z => dato(b4, `P${z.i + 1} · ${z.posicion}`, z.armadura
    ? `cercos ${z.armadura.ramas} × ${z.armadura.perimetros} Ø${z.armadura.phi}` : `${f0(100 * z.vEd / z.vRd)} % · VEd ${f0(z.VEd)} kN`));
  R.punzPilotes.forEach(z => dato(b4, `Pilote ${z.i + 1}`, z.armadura
    ? `cercos ${z.armadura.ramas} × ${z.armadura.perimetros} Ø${z.armadura.phi}` : `${f0(100 * z.vEd / z.vRd)} % · VEd ${f0(z.VEd)} kN`));
  comprobaciones(b4, punz.filter(x => !x.ok));

  cabecera(p, 'Mediciones');
  const b5 = cuerpo(p);
  dato(b5, 'Hormigón', `${f1(R.med.hormigon)} m³`, true);
  dato(b5, 'Acero, con solapes', `${f0(R.med.acero)} kg · ${f0(R.med.cuantia)} kg/m³`);
  if (R.med.acePunz > 0) dato(b5, 'Cercos de punzonamiento', `${f0(R.med.acePunz)} kg`);
  dato(b5, 'Hormigón de limpieza', `${f1(R.med.limpieza)} m³`);

  (R.avisos || []).forEach(a => aviso(p, a));
}

/* ============================================================
   El módulo
   ============================================================ */
export default {
  id: 'losa',
  nombre: 'Losas de cimentación',
  corto: 'Losas',
  descripcion: 'Losas de cimentación sobre terreno elástico, por elementos finitos: asientos, presiones, '
    + 'esfuerzos, armado, punzonamiento y plano de armado; con recrecidos, pilotes y muros rígidos.',
  ESQUEMA,
  modeloPorDefecto,
  migrar,
  validar,
  pasos: () => PASOS,
  vistas: () => VISTAS,
  vistaInicial: 'planta',
  vistaInforme: 'informe',
  calcular() { S.F = null; S.R = calcularLosa(S.m); },
  pintarVista,
  pintarResultados,
  trasCalcular: () => { if (S.paso === 'subsuelo') pintarPaso(); },
  /* el nivel freático del estudio, medido desde la superficie */
  aplicarFreatico(f) {
    if (f.ninguno) S.m.agua.nf = Math.max(50, S.m.agua.nf || 0);
    else if (isFinite(f.v)) S.m.agua.nf = Math.round(f.v * 100) / 100;
  },
  textoCatalogos: () => `${SUELOS.length} suelos · ${HORMIGONES.length} hormigones`,
};
