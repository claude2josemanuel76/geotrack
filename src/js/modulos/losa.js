/* ============================================================
   HINCA Suite · Módulo 3 · Losas de cimentación
   ------------------------------------------------------------
   Losa de canto constante sobre terreno elástico de Winkler-
   Pasternak, por elementos finitos: asientos, presiones sobre el
   terreno, momentos, armadura de las cuatro capas y punzonamiento
   de los pilares. El modelo es el programa «Losa» de GEO5. La
   interfaz es la de la hinca: lo común vive en ui/comun.js.
   ============================================================ */
import { SUELOS, VEHICULOS, vehiculoPorId } from '../core/catalogos.js';
import { modeloPorDefecto, migrar, validar, ESQUEMA, pilar } from '../core/losa/modelo.js';
import { calcularLosa, exigenciasLosa } from '../core/losa/calculo.js';
import { generarMalla } from '../core/losa/malla.js';
import { FORMAS, plantaDe } from '../core/losa/planta.js';
import { HORMIGONES, ACEROS_ARMAR, AMBIENTES, DIAMETROS, hormigon, acero, ambiente } from '../core/muro/materiales.js';
import { textoBarras } from '../core/muro/seccion.js';
import { plantaLosa, mapaLosa, planoArmadoLosa, corteLosa, seccionLosa, dibujoVehiculo, traficoLosa, colorVehiculo } from '../ui/losa/dibujos.js';
import { GRUPOS_VEHICULO, vehiculoNuevo, copiaVehiculo, cargaTotal } from '../core/losa/vehiculos.js';
import { corte, cortesPropuestos } from '../core/losa/cortes.js';
import { informeLosa } from '../ui/losa/informe.js';
import { losa3D, camaraLosaInicial } from '../ui/losa/vista3d.js';
import { montarOrbitaLibre, selectorTerreno } from '../ui/escena3d.js';
import { paginarInforme } from '../ui/paginar.js';
import { S, f0, f1, f2, campo, casilla, rejilla, titulo, subtitulo, ayuda, seccion, cuerpo,
         comprobaciones, dato, aviso, marcarSucio, pintarPaso, alCambiar, campoLogo } from '../ui/comun.js';
import { tablaEstratos } from '../ui/estratos.js';
import { bloqueFichas, traerTerreno } from '../ui/fichas.js';
import { abajo } from '../core/formato.js';

/* ============================================================
   Pasos
   ============================================================ */
const PASOS = [
  { id: 'proyecto',  t: 'Obra',      pinta: pasoObra },
  { id: 'geometria', t: 'Planta',    pinta: pasoGeometria },
  { id: 'terreno',   t: 'Terreno',   pinta: pasoTerreno },
  { id: 'subsuelo',  t: 'Subsuelo',  pinta: pasoSubsuelo },
  { id: 'cargas',    t: 'Cargas',    pinta: pasoCargas },
  { id: 'trafico',   t: 'Tráfico',   pinta: pasoTrafico },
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
  campoLogo(r, o);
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
/* huecos y zonas, por su centro y sus medidas, como los pilares */
const CENTRO = [['x (m)', 'x', 64], ['y (m)', 'y', 64], ['bx (m)', 'bx', 64], ['by (m)', 'by', 64]];

/* medidas y posición de cada forma de plantilla */
const MEDIDAS_FORMA = {
  L: { lado: ['Esquina recortada', [['ne', 'Arriba a la derecha'], ['no', 'Arriba a la izquierda'], ['se', 'Abajo a la derecha'], ['so', 'Abajo a la izquierda']]],
       a: 'Recorte en x, a (m)', b: 'Recorte en y, b (m)' },
  T: { lado: ['Lado del ala', [['n', 'Arriba'], ['s', 'Abajo'], ['e', 'A la derecha'], ['o', 'A la izquierda']]],
       a: 'Ancho del alma, a (m)', b: 'Canto del ala, b (m)' },
  U: { lado: ['Lado abierto', [['n', 'Arriba'], ['s', 'Abajo'], ['e', 'A la derecha'], ['o', 'A la izquierda']]],
       a: 'Ancho de la entalla, a (m)', b: 'Profundidad de la entalla, b (m)' },
};

function pasoGeometria(c) {
  const g = S.m.geom;
  titulo(c, 'Planta y canto',
    'Elige la forma de la planta y da sus medidas, en metros, con el origen en la esquina inferior izquierda. '
    + 'La vista Planta la dibuja al momento, con los pilares encima.');
  const r = rejilla(c);
  const formas = [...FORMAS, ...(g.forma === 'rectangulos' ? [['rectangulos', 'Varios rectángulos (proyecto anterior)']] : [])];
  campo(r, 'Forma de la planta', g, 'forma', { ancho: true, opciones: formas }).addEventListener('input', () => {
    /* el contorno empieza con el rectángulo de las medidas que había */
    if (g.forma === 'contorno' && !(g.contorno || []).length) {
      const Lx = +g.Lx || 10, Ly = +g.Ly || 8;
      g.contorno = [{ x: 0, y: 0 }, { x: Lx, y: 0 }, { x: Lx, y: Ly }, { x: 0, y: Ly }];
    }
    if (['L', 'T', 'U'].includes(g.forma)) {
      const lados = MEDIDAS_FORMA[g.forma].lado[1].map(([v]) => v);
      if (!lados.includes(g.lado)) g.lado = lados[0];
    }
    pintarPaso();
  });
  if (['rect', 'L', 'T', 'U'].includes(g.forma)) {
    campo(r, 'Largo en x, Lx (m)', g, 'Lx', { tipo: 'number', paso: '0.05' });
    campo(r, 'Ancho en y, Ly (m)', g, 'Ly', { tipo: 'number', paso: '0.05' });
    const F = MEDIDAS_FORMA[g.forma];
    if (F) {
      campo(r, F.lado[0], g, 'lado', { opciones: F.lado[1] });
      campo(r, F.a, g, 'a', { tipo: 'number', paso: '0.05' });
      campo(r, F.b, g, 'b', { tipo: 'number', paso: '0.05' });
    }
  } else if (g.forma === 'contorno') {
    g.contorno = g.contorno || [];
    subtitulo(c, 'Vértices del contorno');
    tablaFilas(c, g.contorno, [['x (m)', 'x', 80], ['y (m)', 'y', 80]],
      f => (f.length ? { x: +f[f.length - 1].x + 2, y: +f[f.length - 1].y } : { x: 0, y: 0 }), 'Añadir vértice');
    ayuda(c, 'En orden, recorriendo el contorno. Con lados inclinados, la malla los escalona a su paso y cuenta en cada '
      + 'elemento el terreno y las cargas de la parte que queda dentro.');
  } else {
    subtitulo(c, 'Rectángulos de la losa');
    tablaFilas(c, g.partes = g.partes || [], RECT, () => ({ x0: 0, y0: 0, x1: 4, y1: 4 }), 'Añadir rectángulo');
    subtitulo(c, 'Polígono que se suma a los rectángulos');
    tablaFilas(c, g.poligono = g.poligono || [], [['x (m)', 'x', 80], ['y (m)', 'y', 80]],
      f => (f.length ? { x: +f[f.length - 1].x + 2, y: +f[f.length - 1].y } : { x: 0, y: 0 }), 'Añadir vértice');
  }

  subtitulo(c, 'Canto');
  const rc = rejilla(c);
  campo(rc, 'El canto', g, 'canto', { ancho: true, opciones: [['verificar', 'Lo doy yo y se comprueba'],
    ['calcular', 'Lo calcula el programa: el menor que cumple']] }).addEventListener('input', () => pintarPaso());
  const calcula = g.canto === 'calcular';
  campo(rc, calcula ? 'Canto de partida (m)' : 'Canto de la losa h (m)', g, 'h', { tipo: 'number', paso: '0.05' });
  campo(rc, 'Cara inferior bajo el terreno D (m)', g, 'D', { tipo: 'number', paso: '0.1' });
  campo(rc, 'Tamaño de la malla (m)', g, 'malla', { tipo: 'number', paso: '0.05' });
  if (calcula) {
    const d = document.createElement('div');
    d.style.cssText = 'margin-top:8px';
    casilla(d, 'Sin armadura de punzonamiento (sin cercos)', g, 'sinCercos');
    c.appendChild(d);
    ayuda(c, 'Se prueban cantos de 5 en 5 cm, de 0,30 a 2,50 m, y se queda el menor con el que cumplen la flexión, la '
      + 'fisuración, el cortante y el punzonamiento. El terreno se comprueba luego con ese canto.').style.marginTop = '6px';
    const Rc = S.R && S.R.canto;
    if (Rc && !S.caducado) resumen(c, 'Del último cálculo', [
      ['Canto', `${f2(Rc.h)} m${Rc.ok ? '' : ' (no cumple ni así)'}`],
      ['Probados', Rc.probados.map(p => `${f2(p.h)}${p.trafico ? ' con tráfico' : ''} ${p.ok ? '✓' : '✗'}`).join(' · ')],
    ]);
  }

  subtitulo(c, 'Huecos');
  tablaFilas(c, g.huecos = g.huecos || [], CENTRO, () => ({ x: 2, y: 2, bx: 1, by: 1 }), 'Añadir hueco');
  ayuda(c, 'Por su centro (x, y) y sus medidas (bx, by), como los pilares.');
  subtitulo(c, 'Zonas de canto distinto');
  g.zonas = g.zonas || [];
  tablaFilas(c, g.zonas, [...CENTRO, ['h (m)', 'h', 60]], () => ({ x: 2, y: 2, bx: 2, by: 2, h: Math.round((+g.h + 0.3) * 100) / 100 }), 'Añadir zona');
  const pil = S.m.cargas.pilares || [];
  if (pil.length) {
    const bt = document.createElement('button');
    bt.className = 'accion'; bt.textContent = 'Un recrecido bajo cada pilar';
    bt.style.cssText = 'margin:6px 0';
    bt.title = 'Añade una zona de canto bajo cada pilar que aún no la tenga';
    bt.onclick = () => {
      const hz = Math.round((+g.h + 0.3) * 100) / 100;
      pil.forEach(p => {
        if (g.zonas.some(z => Math.abs(+z.x - +p.x) < 1e-6 && Math.abs(+z.y - +p.y) < 1e-6)) return;
        const lado = Math.round((Math.max(+p.bx, +p.by) + 2 * (+g.h + 0.3)) * 20) / 20;
        g.zonas.push({ x: +p.x, y: +p.y, bx: lado, by: lado, h: hz });
      });
      marcarSucio(); pintarPaso(); alCambiar();
    };
    c.appendChild(bt);
  }
  ayuda(c, 'Recrecidos bajo pilares, bandas bajo muros o fosos de ascensor, por su centro y medidas: la cara superior sigue '
    + 'a la cota general y la inferior baja lo que crece el canto. Un recrecido bajo pilares se comprueba también a '
    + 'punzonamiento por fuera.');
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
  const dA = document.createElement('div');
  dA.style.marginBottom = '8px';
  casilla(dA, 'Sin nivel freático · no se considera el agua', S.m.agua, 'sinAgua');
  dA.querySelector('input').addEventListener('change', () => pintarPaso());
  c.appendChild(dA);
  if (S.m.agua.sinAgua) ayuda(c, 'El agua queda fuera del cálculo: sin presiones de agua ni subpresión, y sin nivel '
    + 'freático en los dibujos. Los niveles escritos se guardan por si se vuelve a marcar.');
  if (!S.m.agua.sinAgua) {
    campo(rejilla(c), 'Nivel freático bajo la superficie (m)', S.m.agua, 'nf', { tipo: 'number', paso: '0.1' });
    ayuda(c, 'Si el agua queda por encima de la cara inferior de la losa, empuja hacia arriba (subpresión): se descuenta '
      + 'de la presión sobre el terreno, carga la losa y se comprueba el equilibrio, 0,9·G ≥ U (CTE 7.4.3).').style.marginTop = '8px';
  }
  bloqueFichas(c, {
    titulo: 'Terreno de una ficha',
    texto: 'Trae el perfil y el agua de una ficha de cimentación del módulo de zapatas, o su tensión admisible '
      + '(que vale para una cimentación de tamaño parecido: en una losa grande suele mandar el asiento).',
    acciones: [
      { t: 'Traer el terreno', f: f => traerTerreno(S.m, f, nf => { S.m.agua.nf = nf; if (nf < 50) S.m.agua.sinAgua = false; }) },
      { t: 'Usar su σadm', f: f => { if (f.sadm > 0) S.m.normativa.sadm = f.sadm; } },
    ],
  });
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

/* ---------- tráfico rodado ---------- */
const boton = (t, f, titulo) => {
  const b = document.createElement('button');
  b.className = 'accion'; b.type = 'button'; b.textContent = t;
  if (titulo) b.title = titulo;
  b.onclick = f;
  return b;
};

function pasoTrafico(c) {
  const T = S.m.trafico = S.m.trafico || { activo: false, vehiculos: [], zonas: [], direccion: 'ambas', margen: 0, pavimento: 0, paso: null };
  T.vehiculos = T.vehiculos || []; T.zonas = T.zonas || [];
  titulo(c, 'Tráfico rodado',
    'Vehículos que circulan por encima de la losa. El programa coloca cada uno en todas las posiciones en que cabe, '
    + 'a lo largo de x y de y y en los dos sentidos, y se queda con lo peor de cada punto: momentos, presión sobre el '
    + 'terreno, cortante, y punzonamiento bajo las ruedas y en los pilares. Los vehículos se comprueban de uno en uno.');
  const d = document.createElement('div');
  d.style.cssText = 'margin:2px 0 8px';
  casilla(d, 'Comprobar el tráfico rodado sobre la losa', T, 'activo').addEventListener('change', () => pintarPaso());
  c.appendChild(d);
  if (!T.activo) {
    ayuda(c, 'Con la casilla marcada, aquí se eligen los vehículos (del catálogo o propios: camiones, carretillas, grúas, '
      + 'maquinaria, cualquier disposición de ruedas, orugas o estabilizadores) y por dónde circulan.');
    return;
  }

  subtitulo(c, 'Vehículos');
  const fila = document.createElement('div');
  fila.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 8px';
  const sel = document.createElement('select');
  sel.setAttribute('aria-label', 'Vehículo del catálogo');
  sel.style.cssText = 'flex:1 1 320px;min-width:0';
  GRUPOS_VEHICULO.forEach(gr => {
    const vs = VEHICULOS.filter(v => v.grupo === gr);
    if (!vs.length) return;
    const og = document.createElement('optgroup');
    og.label = gr;
    vs.forEach(v => { const op = document.createElement('option'); op.value = v.id; op.textContent = v.nombre; og.appendChild(op); });
    sel.appendChild(og);
  });
  fila.append(sel,
    boton('Añadir del catálogo', () => { const v = vehiculoPorId(sel.value); if (!v) return; T.vehiculos.push(copiaVehiculo(v)); marcarSucio(); pintarPaso(); }),
    boton('Vehículo propio', () => { T.vehiculos.push(vehiculoNuevo()); marcarSucio(); pintarPaso(); },
      'Uno nuevo para definir a mano: por ejes o por huellas libres'));
  c.appendChild(fila);
  if (!T.vehiculos.length) ayuda(c, 'Elige un vehículo del catálogo o define uno propio.');
  T.vehiculos.forEach((v, i) => fichaVehiculo(c, v, i, T));

  subtitulo(c, 'Por dónde circulan');
  const r = rejilla(c);
  campo(r, 'Sentido de la marcha', T, 'direccion', { ancho: true, opciones: [
    ['ambas', 'A lo largo de x y de y, en los dos sentidos'], ['x', 'Solo a lo largo de x'], ['y', 'Solo a lo largo de y']] });
  campo(r, 'Distancia mínima de las ruedas al borde (m)', T, 'margen', { tipo: 'number', paso: '0.05' });
  campo(r, 'Pavimento sobre la losa (m)', T, 'pavimento', { tipo: 'number', paso: '0.01' });
  campo(r, 'Paso entre posiciones calculadas (m)', T, 'paso', { tipo: 'number', paso: '0.25', marcador: 'automático' });
  subtitulo(c, 'Zonas de circulación');
  const caja = cajaLosaActual();
  tablaFilas(c, T.zonas, CENTRO, () => ({ x: caja ? Math.round((caja.x0 + caja.x1) * 50) / 100 : 5,
    y: caja ? Math.round((caja.y0 + caja.y1) * 50) / 100 : 5, bx: 3, by: caja ? Math.round((caja.y1 - caja.y0) * 100) / 100 : 10 }),
    'Añadir zona de circulación');
  ayuda(c, 'Sin zonas, los vehículos pueden ir por toda la losa; con zonas (por su centro y medidas), solo por ellas: un carril, '
    + 'la banda de 5 m de los bomberos, el pasillo de las carretillas. Las ruedas no pisan huecos, y ni ellas ni el gálibo del '
    + 'vehículo pisan pilares ni muros.');
  ayuda(c, 'Cada huella se reparte a 45° por el pavimento y hasta el plano medio de la losa. Las posiciones se calculan con la '
    + 'misma rigidez que la losa sin tráfico, y entre dos posiciones el vehículo se traslada con su efecto, así que la envolvente '
    + 'no deja huecos. La carga repartida de cada vehículo actúa a la vez en las zonas de circulación, además de las cargas del '
    + 'paso anterior. El tráfico entra en el armado, la fisuración (con su ψ2), el cortante, el punzonamiento y la presión sobre '
    + 'el terreno; no en los asientos ni en la distorsión entre pilares, que son de las cargas que se quedan.').style.marginTop = '8px';
  const RT = S.R && S.R.trafico;
  if (RT && !S.caducado) resumen(c, 'Del último cálculo', RT.vehiculos.map(vh => [vh.nombre, vh.sinSitio ? 'no cabe en la losa'
    : `${vh.posiciones} posiciones calculadas de ${vh.posibles} posibles · paso ${f2(vh.paso)} m`
      + (vh.punz ? ` · punzonamiento bajo las ruedas ${f0(100 * vh.punz.vEd / vh.punz.vRd)} %` : '')]).concat([['Tiempo', `${f1(RT.tiempo / 1000)} s`]]));
}

function cajaLosaActual() {
  try {
    const g = plantaDe(S.m.geom);
    const xs = (g.partes || []).flatMap(r => [+r.x0, +r.x1]), ys = (g.partes || []).flatMap(r => [+r.y0, +r.y1]);
    if (!xs.length) return null;
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  } catch { return null; }
}

/* De ejes a huellas sueltas, para no empezar de cero al cambiar de modo. */
function huellasDesdeEjes(v) {
  const out = [];
  (v.ejes || []).forEach(e => {
    const via = +e.via || 0, gem = !!e.gemelas, sep = Math.max(+e.sep || 0.35, +e.b || 0.2);
    const lados = via > 0 ? [via / 2, -via / 2] : [0], porLado = gem ? [sep / 2, -sep / 2] : [0];
    lados.forEach(yl => porLado.forEach(yg => out.push({ x: +e.x, y: Math.round((yl + yg) * 1000) / 1000, l: +e.l, b: +e.b,
      P: Math.round((+e.P / (lados.length * porLado.length)) * 100) / 100 })));
  });
  return out;
}

/* La ficha de un vehículo: sus datos, sus ejes o huellas y su planta, que se redibuja al teclear. */
function fichaVehiculo(c, v, i, T) {
  const caja = document.createElement('div');
  caja.className = 'ficha-vehiculo';
  caja.style.borderLeftColor = colorVehiculo(i);
  const cab = document.createElement('div');
  cab.className = 'ficha-cab';
  const num = document.createElement('b');
  num.textContent = `${i + 1}`;
  num.style.color = colorVehiculo(i);
  const nom = document.createElement('input');
  nom.type = 'text'; nom.value = v.nombre || ''; nom.className = 'ficha-nombre';
  nom.addEventListener('input', () => { v.nombre = nom.value; marcarSucio(); });
  const msg = document.createElement('span');
  msg.className = 'ficha-msg';
  cab.append(num, nom, msg);
  if (window.hinca && window.hinca.vehiculoGuardar) {
    cab.appendChild(boton('Guardar en mi catálogo', async () => {
      const r = await window.hinca.vehiculoGuardar(copiaVehiculo({ ...v, grupo: 'Propios' }));
      if (r && r.ok) {
        v.id = r.id;
        const nuevo = { ...copiaVehiculo(v), grupo: 'Propios', origen: 'Vehículos propios' };
        const k = VEHICULOS.findIndex(x => x.id === r.id);
        if (k >= 0) VEHICULOS[k] = nuevo; else VEHICULOS.push(nuevo);
        msg.textContent = `Guardado en «Vehículos propios» (${r.total}).`;
      } else msg.textContent = 'No se ha podido guardar: ' + ((r && r.error) || 'error desconocido');
    }, 'Para usarlo en otros proyectos'));
  }
  const x = document.createElement('button');
  x.className = 'quitar'; x.textContent = '×'; x.title = 'Quitar este vehículo';
  x.onclick = () => { T.vehiculos.splice(i, 1); marcarSucio(); pintarPaso(); };
  cab.appendChild(x);
  caja.appendChild(cab);
  [v.fuente, v.nota].filter(Boolean).forEach(t => { const p = document.createElement('p'); p.className = 'ayuda ficha-fuente'; p.textContent = t; caja.appendChild(p); });

  const cuerpoF = document.createElement('div');
  cuerpoF.className = 'ficha-cuerpo';
  const izq = document.createElement('div');
  const dib = document.createElement('div');
  dib.className = 'ficha-dibujo';
  const redibujar = () => {
    dib.innerHTML = dibujoVehiculo(v);
    msg.textContent = `${f1(cargaTotal(v))} kN · φ ${f2(+v.phi || 1)}`;
  };
  const r = rejilla(izq);
  campo(r, 'Coeficiente de impacto φ', v, 'phi', { tipo: 'number', paso: '0.05' });
  campo(r, 'ψ2 (casi permanente)', v, 'psi2', { tipo: 'number', paso: '0.1' });
  campo(r, 'Repartida a la vez en la zona q (kN/m²)', v, 'q', { tipo: 'number', paso: '0.5' });
  campo(r, 'Se define', v, 'modo', { opciones: [['ejes', 'Por ejes'], ['huellas', 'Por huellas libres']] })
    .addEventListener('input', () => {
      if (v.modo === 'huellas' && !(v.huellas || []).length) v.huellas = huellasDesdeEjes(v);
      if (v.modo === 'ejes' && !(v.ejes || []).length) v.ejes = [{ x: 1, P: 50, via: 1.8, gemelas: false, sep: 0.35, l: 0.2, b: 0.2 }];
      pintarPaso();
    });
  campo(r, 'Largo del vehículo (m)', v, 'largo', { tipo: 'number', paso: '0.1', marcador: 'el de las ruedas' });
  campo(r, 'Ancho del vehículo (m)', v, 'ancho', { tipo: 'number', paso: '0.05', marcador: 'el de las ruedas' });
  r.addEventListener('input', redibujar);
  if ((v.modo || 'ejes') === 'huellas') {
    v.huellas = v.huellas || [];
    tablaVehiculo(izq, v.huellas, [['x desde el frontal (m)', 'x'], ['y desde el eje (m)', 'y'], ['Largo l (m)', 'l'], ['Ancho b (m)', 'b'],
      ['Carga P (kN)', 'P']], () => ({ x: 1, y: 0, l: 0.3, b: 0.3, P: 50 }), 'Añadir huella', redibujar);
    ayuda(izq, 'Cada huella con su centro (x desde el frontal, y desde el eje del vehículo, positiva a la izquierda), su largo en '
      + 'el sentido de la marcha, su ancho y su carga estática: ruedas sueltas, orugas, zapatas de estabilizadores…');
  } else {
    v.ejes = v.ejes || [];
    tablaVehiculo(izq, v.ejes, [['x desde el frontal (m)', 'x'], ['Carga del eje (kN)', 'P'], ['Vía (m)', 'via'], ['Gemelas', 'gemelas', 'casilla'],
      ['Entre gemelas (m)', 'sep'], ['Huella l (m)', 'l'], ['Huella b (m)', 'b']],
      f => ({ x: f.length ? Math.round((+f[f.length - 1].x + 1.35) * 100) / 100 : 1, P: 50, via: 1.8, gemelas: false, sep: 0.35, l: 0.2, b: 0.25 }),
      'Añadir eje', redibujar);
    ayuda(izq, 'Cada eje con su distancia al frontal, su carga estática total, la vía (entre centros de ruedas; 0 para una rueda '
      + 'centrada) y la huella de cada rueda (l en la marcha, b de ancho). Con gemelas, dos ruedas a cada lado.');
  }
  cuerpoF.append(izq, dib);
  caja.appendChild(cuerpoF);
  c.appendChild(caja);
  redibujar();
}

/* Tabla de ejes o huellas: números y casillas, con filas que se añaden y se quitan. */
function tablaVehiculo(c, filas, columnas, nueva, textoAñadir, alCambiarFila) {
  const bt = boton(textoAñadir, () => { filas.push(nueva(filas)); marcarSucio(); pintarPaso(); });
  bt.style.margin = '6px 0';
  c.appendChild(bt);
  if (!filas.length) return;
  const tab = document.createElement('table');
  tab.className = 'datos';
  const trh = document.createElement('tr');
  ['Nº', ...columnas.map(([t]) => t), ''].forEach(t => { const th = document.createElement('th'); th.textContent = t; trh.appendChild(th); });
  const thead = document.createElement('thead'); thead.appendChild(trh); tab.appendChild(thead);
  const tb = document.createElement('tbody');
  filas.forEach((f, i) => {
    const tr = document.createElement('tr');
    const td0 = document.createElement('td'); td0.textContent = String(i + 1); tr.appendChild(td0);
    columnas.forEach(([, k, tipo]) => {
      const td = document.createElement('td');
      const inp = document.createElement('input');
      if (tipo === 'casilla') {
        inp.type = 'checkbox'; inp.checked = !!f[k];
        inp.addEventListener('change', () => { f[k] = inp.checked; marcarSucio(); alCambiarFila(); });
        td.style.textAlign = 'center';
      } else {
        inp.type = 'number'; inp.step = 'any'; inp.value = f[k] ?? '';
        inp.addEventListener('input', () => { f[k] = inp.value === '' ? null : +inp.value; marcarSucio(); alCambiarFila(); });
      }
      td.appendChild(inp); tr.appendChild(td);
    });
    const tdx = document.createElement('td');
    const x = document.createElement('button');
    x.className = 'quitar'; x.textContent = '×'; x.title = 'Quitar';
    x.onclick = () => { filas.splice(i, 1); marcarSucio(); pintarPaso(); };
    tdx.appendChild(x); tr.appendChild(tdx);
    tb.appendChild(tr);
  });
  tab.appendChild(tb);
  c.appendChild(tab);
}

function pasoMaterial(c) {
  const M = S.m.material;
  titulo(c, 'Hormigón y acero');
  const r = rejilla(c);
  campo(r, 'Hormigón', M, 'hormigon', { opciones: HORMIGONES.map(h => [h, h]) });
  campo(r, 'Acero de armar', M, 'acero', { opciones: ACEROS_ARMAR.map(a => [a.id, a.id]) });
  ayuda(c, 'Recubrimiento fijo de 50 mm en todas las caras. La clase de exposición no interviene en el cálculo; la fisura se limita a wmáx = 0,3 mm.');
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
  campo(r, 'Armado', n, 'esquema', { ancho: true, opciones: [
    ['auto', 'El más sencillo que no pase del porcentaje de acero de más'],
    ['unica', 'La misma malla en las dos caras, en x y en y'],
    ['caras', 'Una malla por cara, igual en x y en y'],
    ['refuerzo', 'Malla base y un refuerzo por cara, igual en x y en y'],
    ['capas', 'Malla base y un refuerzo en cada capa (el más ajustado)'],
  ]}).addEventListener('input', () => pintarPaso());
  if ((n.esquema || 'auto') === 'auto') campo(r, 'Acero de más admitido para simplificar el armado (%)', n, 'simplificar', { tipo: 'number', paso: '5' });
  ayuda(c, 'De más sencillo a más ajustado: la misma malla en las dos caras; una malla por cara, igual en x y en y; la malla '
    + 'base con un mismo refuerzo en x y en y en cada cara; o la base con un refuerzo distinto en cada capa. En automático '
    + 'se elige el más sencillo que no pase del acero del más ajustado más el porcentaje.').style.marginTop = '8px';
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
  { id: 'seccion',   t: 'Sección transversal' },
  { id: '3d',        t: 'Perspectiva 3D' },
  { id: 'asientos',  t: 'Asientos' },
  { id: 'momentos',  t: 'Momentos' },
  { id: 'presiones', t: 'Presiones' },
  { id: 'trafico',   t: 'Tráfico' },
  { id: 'cortes',    t: 'Cortes' },
  { id: 'armado',    t: 'Armado' },
  { id: 'plano',     t: 'Plano de armado' },
  { id: 'informe',   t: 'Nota de cálculo' },
];

const vacio = t => `<div class="informe"><p class="ayuda perfil-aviso">${t}</p></div>`;
let campoMomento = 'mx', capaArmado = 'xb', caraPlano = 'inf', corteElegido = 0, seccionElegida = 0;

function selector(opciones, actual, atributo) {
  return `<div class="selector-mapa">${opciones.map(([id, t]) =>
    `<button type="button" data-${atributo}="${id}" class="${id === actual ? 'activo' : ''}">${t}</button>`).join('')}</div>`;
}

/* la perspectiva (3.14.2): su punto de vista y cómo se ve el terreno */
const cam3D = camaraLosaInicial();
let terreno3D = 'transparente';
const en3D = () => !!S.mod && S.mod.id === 'losa' && S.vista === '3d';
function pintar3D(c) {
  const R = S.R && S.R.malla && !S.caducado ? S.R : null;
  const svg = losa3D(S.m, R, cam3D, terreno3D);
  if (!svg) { c.innerHTML = vacio('Faltan las dimensiones de la losa.'); return; }
  c.innerHTML = `<div class="esfuerzos">${selectorTerreno(terreno3D)}${svg}</div>`;
  c.style.cursor = 'grab'; c.style.touchAction = 'none';
  c.querySelectorAll('[data-terreno]').forEach(b => { b.onclick = () => { terreno3D = b.dataset.terreno; pintar3D(c); }; });
}

function pintarVista(c) {
  c.style.cursor = ''; c.style.touchAction = '';
  if (S.vista === '3d') { pintar3D(c); return; }
  const R = S.R && S.R.malla ? S.R : null;
  if (S.vista === 'informe') { c.innerHTML = informeLosa(R, S.m, S.version); paginarInforme(c.querySelector('.informe')); return; }
  if (S.vista === 'planta') {
    let malla = null;
    try { malla = R && !S.caducado ? R.malla : generarMalla(plantaDe(S.m.geom), S.m.cargas, { pilotes: S.m.subsuelo.pilotes || [] }); } catch { malla = null; }
    c.innerHTML = plantaLosa(R && !S.caducado && R.canto ? { ...S.m, geom: R.modelo.geom } : S.m, malla);
    return;
  }
  /* la sección sigue a los datos mientras se teclea; las armaduras, con el cálculo al día */
  if (S.vista === 'seccion') {
    const alDia = R && !S.caducado;
    const Ms = alDia && R.canto ? { ...S.m, geom: R.modelo.geom } : S.m;
    let L = [];
    try { L = cortesPropuestos(Ms); } catch { L = []; }
    if (!L.length) { c.innerHTML = vacio('Completa la planta para dibujar su sección.'); return; }
    seccionElegida = Math.min(seccionElegida, L.length - 1);
    let svg = '';
    try { svg = seccionLosa(Ms, alDia ? R : null, L[seccionElegida]); } catch { svg = vacio('Completa la planta para dibujar su sección.'); }
    c.innerHTML = `<div class="esfuerzos">${selector(L.map((x, i) => [String(i), x.nombre]), String(seccionElegida), 'seccion')}${svg}</div>`;
    c.querySelectorAll('[data-seccion]').forEach(b => { b.onclick = () => { seccionElegida = +b.dataset.seccion; pintarVista(c); }; });
    return;
  }
  if (S.vista === 'trafico') {
    const alDia = R && !S.caducado;
    if (!(S.m.trafico && S.m.trafico.activo)) { c.innerHTML = vacio('Activa el tráfico rodado en el paso Tráfico para elegir vehículos y ver sus posiciones pésimas.'); return; }
    let svg = '';
    try { svg = traficoLosa(alDia && R.canto ? { ...S.m, geom: R.modelo.geom } : S.m, alDia ? R : null); } catch (e) { console.error(e); svg = vacio('Completa la planta para dibujar el tráfico.'); }
    c.innerHTML = `<div class="esfuerzos">${svg}</div>`;
    return;
  }
  if (!R) { c.innerHTML = vacio('Calcula la losa para ver sus resultados.'); return; }
  /* con el canto calculado, los dibujos con ese canto y sus zonas */
  const M = R.canto ? { ...S.m, geom: R.modelo.geom } : S.m;
  if (S.vista === 'asientos') {
    c.innerHTML = mapaLosa(M, R, R.C.CAR.campos.nodo.w, { factor: 1000, unidad: 'mm', rampa: 'azul',
      titulo: 'Asientos con las cargas de servicio (combinación característica)' });
  } else if (S.vista === 'presiones') {
    c.innerHTML = mapaLosa(M, R, R.trafico ? R.trafico.env.p : R.C.CAR.campos.nodo.p, { unidad: 'kPa', rampa: 'naranja', umbral: R.EX.sadm,
      rotuloUmbral: 'σadm', titulo: R.trafico ? 'Presión máxima sobre el terreno con las cargas de servicio y el tráfico (envolvente)'
        : 'Presión sobre el terreno con las cargas de servicio' });
  } else if (S.vista === 'momentos') {
    const nom = { mx: 'mx', my: 'my', mxy: 'mxy' };
    /* con tráfico, además, la envolvente de los momentos de cálculo de Wood-Armer */
    const ENV = { exb: ['xb', 'inferior en x'], eyb: ['yb', 'inferior en y'], ext: ['xt', 'superior en x'], eyt: ['yt', 'superior en y'] };
    const opciones = [['mx', 'mx'], ['my', 'my'], ['mxy', 'mxy'], ...(R.trafico ? [['exb', 'Envolvente abajo x'], ['eyb', 'Envolvente abajo y'],
      ['ext', 'Envolvente arriba x'], ['eyt', 'Envolvente arriba y']] : [])];
    if (!opciones.some(([k]) => k === campoMomento)) campoMomento = 'mx';
    const env = ENV[campoMomento];
    c.innerHTML = `<div class="esfuerzos">${selector(opciones, campoMomento, 'campo')}`
      + (env ? mapaLosa(M, R, R.momentosCalculo[env[0]], { unidad: 'kN·m/m', divergente: true,
          titulo: `Momento de cálculo ${env[1]} con que se arma (Wood-Armer), envolvente con el tráfico` })
        : mapaLosa(M, R, R.C.ELU.campos.nodo[campoMomento], { unidad: 'kN·m/m', divergente: true,
          titulo: `Momento ${nom[campoMomento]} de cálculo (ELU)${R.trafico ? ' sin el tráfico' : ''} · positivo con tracción abajo` })) + '</div>';
    c.querySelectorAll('[data-campo]').forEach(b => { b.onclick = () => { campoMomento = b.dataset.campo; pintarVista(c); }; });
  } else if (S.vista === 'armado') {
    const capa = R.arm.capas.find(x => x.id === capaArmado) || R.arm.capas[0];
    const v = Float64Array.from(capa.req.map(x => (isFinite(x) ? x : 0)));
    const m0 = capa.base || R.arm.base;
    c.innerHTML = `<div class="esfuerzos">${selector(R.arm.capas.map(x => [x.id, x.nom]), capa.id, 'capa')}`
      + mapaLosa(M, R, v, { unidad: 'mm²/m', rampa: 'verde', umbral: m0.As, rotuloUmbral: 'malla',
        titulo: `Armadura necesaria · ${capa.nom} (malla ${textoBarras(m0)} = ${f0(m0.As)} mm²/m)` }) + '</div>';
    c.querySelectorAll('[data-capa]').forEach(b => { b.onclick = () => { capaArmado = b.dataset.capa; pintarVista(c); }; });
  } else if (S.vista === 'plano') {
    c.innerHTML = `<div class="esfuerzos">${selector([['inf', 'Cara inferior'], ['sup', 'Cara superior']], caraPlano, 'cara')}`
      + planoArmadoLosa(M, R, caraPlano) + '</div>';
    c.querySelectorAll('[data-cara]').forEach(b => { b.onclick = () => { caraPlano = b.dataset.cara; pintarVista(c); }; });
  } else if (S.vista === 'cortes') {
    const L = cortesPropuestos(S.m);
    if (!L.length) { c.innerHTML = vacio('No hay ejes que cortar.'); return; }
    corteElegido = Math.min(corteElegido, L.length - 1);
    const k = L[corteElegido];
    c.innerHTML = `<div class="esfuerzos">${selector(L.map((x, i) => [String(i), x.nombre]), String(corteElegido), 'corte')}`
      + corteLosa(M, R, corte(R, k.dir, k.pos)) + '</div>';
    c.querySelectorAll('[data-corte]').forEach(b => { b.onclick = () => { corteElegido = +b.dataset.corte; pintarVista(c); }; });
  }
}

/* ============================================================
   Panel de resultados
   ============================================================ */
const ESQUEMA_ARMADO = {
  unica: 'la misma malla en las dos caras, en x y en y',
  caras: 'una malla por cara, igual en x y en y',
  refuerzo: 'malla base y un refuerzo por cara, igual en x y en y',
  capas: 'malla base y un refuerzo en cada capa',
};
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
  if (!R || !R.malla) { aviso(p, 'Todavía no hay resultado. Pulsa Calcular.'); return; }
  const terreno = R.comp.filter(x => x.g === 'terreno'), armado = R.comp.filter(x => x.g === 'armado');
  const punz = R.comp.filter(x => x.g === 'punzonamiento');

  seccion(p, 'La losa', R.ok);   // R30: el servicio no limita
  const b1 = cuerpo(p);
  dato(b1, 'Superficie · canto', `${f1(R.A)} m² · ${f2(R.h)} m${R.canto ? ' (calculado)' : ''}`);
  if (R.canto) dato(b1, 'Canto calculado', R.canto.ok
    ? `el menor que cumple la estructura${R.canto.sinCercos ? ' sin cercos' : ''}, de ${R.canto.probados.length} probados`
    : 'ni con el mayor cumple la estructura', true);
  dato(b1, 'Asiento máximo', f1(R.asientos.wmax * 1000) + ' mm', true);
  dato(b1, 'Presión máxima', f1(R.presiones.pmax) + ' kPa');
  dato(b1, 'Terreno', R.sub.modelo === 'placa' ? `ensayo de placa · k ${f0(R.sub.C1 / 1000)} MN/m³`
    : R.sub.modelo === 'balasto' ? `k = ${f0(R.sub.C1)} kN/m³`
    : `C1 ${f0(R.sub.C1)} kN/m³ · C2 ${f0(R.sub.C2)} kN/m`);
  if (R.sub.modelo === 'perfil') dato(b1, 'Profundidad de influencia', f2(R.sub.H) + ' m');
  if ((R.geom.zonas || []).length) dato(b1, 'Zonas de canto', (R.geom.zonas || []).map(z => f2(+z.h)).join(' · ') + ' m');
  if (R.pilotes.length) dato(b1, 'Pilotes', `${R.pilotes.length} · llevan el ${f0(100 * R.repartoPilotes)} % de la carga`);
  if (R.vigas.length) dato(b1, 'Muros rígidos', R.vigas.map(v => 'M' + (v.muro + 1)).join(', '));
  dato(b1, 'Malla', `${R.malla.nodos.length} nodos · ${R.malla.elementos.length} elementos`);

  seccion(p, 'El terreno', terreno.every(x => x.ok));
  const b2 = cuerpo(p);
  dato(b2, 'Tensión admisible', `${f0(R.presiones.sadm)} kPa · ${{ estudio: 'del estudio',
    asiento: 'ensayo de placa, por asiento', hundimiento: 'por hundimiento' }[R.presiones.origenSadm]}`);
  dato(b2, 'Tensión media · máxima', `${f1(R.presiones.pmed)} · ${f1(R.presiones.pmax)} kPa`);
  dato(b2, 'Hundimiento', `FS = ${abajo(R.hund.FS)}`);
  if (R.desliz) dato(b2, 'Deslizamiento', `FS = ${abajo(R.desliz.FS)}`);
  if (R.flotacion) dato(b2, 'Subpresión', `${R.flotacion.Qup > 0.01 ? 'U + 1,5·Q↑' : 'U'} = ${f0(R.flotacion.destab)} kN · FS = ${abajo(R.flotacion.FS)}`);
  if (R.asientos.dist) dato(b2, 'Distorsión angular', `1/${f0(1 / Math.max(R.asientos.dist.beta, 1e-9))}`);
  if (R.cons) dato(b2, 'Asiento a largo plazo', `${f1(R.cons.wmax * 1000)} mm, con la consolidación`);
  if (R.C.CAR.sol.reaccionBorde > 0) dato(b2, 'Reacción en el borde', `${f0(100 * R.C.CAR.sol.reaccionBorde / R.C.CAR.total)} % de la carga`);
  if (R.despegue.CAR > 0) dato(b2, 'Superficie despegada', f1(100 * R.despegue.CAR) + ' %');
  R.pilotes.forEach(q => dato(b2, `Pilote ${q.i + 1}`, `${f0(q.Rcar)} kN en servicio` + (q.Radm > 0 ? ` · ${f0(100 * q.util)} %` : '')));
  comprobaciones(b2, terreno);

  seccion(p, 'El armado', armado.every(x => x.ok));
  const b3 = cuerpo(p);
  const a = R.arm;
  dato(b3, 'Esquema', ESQUEMA_ARMADO[a.esquema] || a.esquema);
  for (const cara of ['inf', 'sup']) {
    const cs = a.capas.filter(cp => cp.cara === cara), m0 = (a.mallas || {})[cara] || a.base;
    const ref = cs.filter(cp => cp.refuerzo);
    const zonas = R.plano.zonas.filter(z => z.cara === cara).length;
    dato(b3, cara === 'inf' ? 'Cara inferior, x e y' : 'Cara superior, x e y', textoBarras(m0)
      + (!ref.length ? '' : a.esquema === 'capas'
        ? ' + ' + ref.map(cp => `${textoBarras(cp.refuerzo)} en ${cp.dir}`).join(', ') + ` (${zonas} zonas)`
        : ` + ${textoBarras(ref[0].refuerzo)} en ${zonas} zonas`), true);
  }
  if (a.kgAjustado) dato(b3, 'Acero de las mallas y refuerzos', `${f0(a.kg)} kg · el armado más ajustado, ${f0(a.kgAjustado)} kg`
    + (a.kg > a.kgAjustado + 0.5 ? ` (+${f0(100 * (a.kg / a.kgAjustado - 1))} %)` : ''));
  if (R.picos.length) dato(b3, 'Bajo los pilares', 'momento de la cara del pilar');
  comprobaciones(b3, armado);

  seccion(p, 'Punzonamiento', punz.every(x => x.ok));
  const b4 = cuerpo(p);
  R.punz.forEach(z => dato(b4, `P${z.i + 1} · ${z.posicion}`, z.armadura
    ? `cercos ${z.armadura.ramas} × ${z.armadura.perimetros} Ø${z.armadura.phi}` : `${f0(100 * z.vEd / z.vRd)} % · VEd ${f0(z.VEd)} kN`));
  R.punzPilotes.forEach(z => dato(b4, `Pilote ${z.i + 1}`, z.armadura
    ? `cercos ${z.armadura.ramas} × ${z.armadura.perimetros} Ø${z.armadura.phi}` : `${f0(100 * z.vEd / z.vRd)} % · VEd ${f0(z.VEd)} kN`));
  comprobaciones(b4, punz.filter(x => !x.ok));

  if (R.trafico) {
    const ct = R.comp.filter(x => x.trafico);
    seccion(p, 'El tráfico', ct.every(x => x.ok) && !R.trafico.vehiculos.some(v => v.sinSitio));
    const bt = cuerpo(p);
    R.trafico.vehiculos.forEach((vh, i) => dato(bt, `${i + 1} · ${vh.nombre}`, vh.sinSitio ? 'no cabe en la losa'
      : `${f0(vh.total)} kN con el impacto · ${vh.posiciones} posiciones`
        + (vh.punz ? ` · bajo las ruedas ${f0(100 * vh.punz.vEd / vh.punz.vRd)} %` : '')));
    dato(bt, 'Envolvente', 'momentos, fisuración, cortante, presión sobre el terreno y punzonamiento');
    comprobaciones(bt, ct);
  }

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
    + 'esfuerzos, armado, punzonamiento y plano de armado; con recrecidos, pilotes, muros rígidos y tráfico rodado.',
  ESQUEMA,
  modeloPorDefecto,
  migrar,
  validar,
  pasos: () => PASOS,
  vistas: () => VISTAS,
  vistaInicial: 'planta',
  vistaInforme: 'informe',
  calcular() { S.F = null; S.R = calcularLosa(S.m); },
  /* con vehículos o con el canto a buscar el cálculo tarda: se avisa antes */
  calculoLargo: m => m.geom.canto === 'calcular' || !!(m.trafico && m.trafico.activo && (m.trafico.vehiculos || []).length),
  pintarVista,
  pintarResultados,
  montarOrbita: () => montarOrbitaLibre({ activa: en3D, camara: () => cam3D, inicial: camaraLosaInicial,
    repintar: () => pintar3D(document.querySelector('#lienzoContenido')) }),
  trasCalcular: () => { if (S.paso === 'subsuelo' || S.paso === 'trafico') pintarPaso(); },
  /* el nivel freático del estudio, medido desde la superficie */
  aplicarFreatico(f) {
    if (f.ninguno) S.m.agua.nf = Math.max(50, S.m.agua.nf || 0);
    else if (isFinite(f.v)) { S.m.agua.nf = Math.round(f.v * 100) / 100; S.m.agua.sinAgua = false; }
  },
  textoCatalogos: () => `${SUELOS.length} suelos · ${HORMIGONES.length} hormigones · ${VEHICULOS.length} vehículos`,
};
