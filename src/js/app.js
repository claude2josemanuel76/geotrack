/* ============================================================
   HINCA Suite · Controlador de la interfaz
   ============================================================ */
import { cargarCatalogos, PERFILES, CARRILES, HINCADOS, SUELOS, ACEROS, VIGAS,
         ORIGENES } from './core/catalogos.js';
import { modeloPorDefecto, migrar, validar, ESQUEMA } from './core/proyecto.js';
import { calcular, exigencias } from './core/calculo.js';
import { calcularFoso } from './core/foso.js';
import { dibujarSeccion } from './ui/dibujo.js';
import { vista3D } from './ui/vista3d.js';
import { vistaPerfil } from './ui/vistaperfil.js';
import { vistaEsfuerzos } from './ui/esfuerzos.js';
import { generarInforme } from './ui/informe.js';
import { abrirImportador } from './ui/importador.js';
import { vistaPlanta, vistaFoso3D, seccionFoso } from './ui/fosovista.js';

const $ = s => document.querySelector(s);
const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const f0 = x => (x === null || x === undefined || !isFinite(x) ? '—' : String(Math.round(x)));

const S = {
  m: null,          // modelo del proyecto
  R: null,          // último resultado válido de la pared
  F: null,          // resultado del foso, cuando el proyecto es un foso
  cam: { az: 0.72, el: 0.62, zoom: 1 },      // punto de vista del foso
  camMuro: { az: null, alto: 1, zoom: 1 },   // y el de la pantalla corrida
  errores: [],
  avisos: [],
  paso: 'proyecto',
  vista: 'seccion',
  version: '',
  sucio: false,
  caducado: true,   // hay cambios sin calcular
  ruta: null,
};

/* ============================================================
   Pasos, al estilo del raíl lateral de GEO5
   ============================================================ */
const esFoso = () => !!S.m && S.m.tipo === 'foso';

/* El foso cambia dos pasos respecto de la pantalla corrida: la geometría
   lineal pasa a ser la del recinto, y los codales sueltos se sustituyen por
   el arriostramiento del anillo. El resto del raíl es común. */
const pasosDe = () => (esFoso()
  ? [
      { id: 'proyecto',  t: 'Obra',      pinta: pasoObra },
      { id: 'foso',      t: 'Foso',      pinta: pasoFoso },
      { id: 'terreno',   t: 'Terreno',   pinta: pasoTerreno },
      { id: 'agua',      t: 'Agua',      pinta: pasoAgua },
      { id: 'cargas',    t: 'Cargas',    pinta: pasoCargas },
      { id: 'material',  t: 'Material',  pinta: pasoMaterial },
      { id: 'normativa', t: 'Criterios', pinta: pasoNormativa },
    ]
  : [
      { id: 'proyecto',  t: 'Obra',        pinta: pasoObra },
      { id: 'geometria', t: 'Geometría',   pinta: pasoGeometria },
      { id: 'terreno',   t: 'Terreno',     pinta: pasoTerreno },
      { id: 'agua',      t: 'Agua',        pinta: pasoAgua },
      { id: 'cargas',    t: 'Cargas',      pinta: pasoCargas },
      { id: 'apoyos',    t: 'Codales y tirantes', pinta: pasoApoyos },
      { id: 'material',  t: 'Material',    pinta: pasoMaterial },
      { id: 'normativa', t: 'Criterios',   pinta: pasoNormativa },
    ]).map((p, i) => ({ ...p, n: i + 1 }));

/* Al cambiar de tipo de obra cambian el raíl y las pestañas: hay que
   recolocarse en un paso y una vista que sigan existiendo. */
function ajustarModo() {
  if (!pasosDe().some(p => p.id === S.paso)) S.paso = 'proyecto';
  const vs = vistasDe();
  if (!vs.some(v => v.id === S.vista)) S.vista = vs[0].id;
  pintarRail(); pintarPaso(); pintarPestanas();
}

/* ============================================================
   Utilidades de formulario
   ============================================================ */
function campo(cont, etiqueta, obj, clave, o = {}) {
  const lab = document.createElement('label');
  lab.className = 'campo' + (o.ancho ? ' ancho' : '');
  const sp = document.createElement('span');
  sp.textContent = etiqueta;
  lab.appendChild(sp);

  let ctrl;
  if (o.opciones) {
    ctrl = document.createElement('select');
    o.opciones.forEach(([v, txt]) => {
      const op = document.createElement('option');
      op.value = v; op.textContent = txt;
      if (String(obj[clave] ?? '') === String(v)) op.selected = true;
      ctrl.appendChild(op);
    });
  } else {
    ctrl = document.createElement('input');
    ctrl.type = o.tipo || 'text';
    if (o.paso) ctrl.step = o.paso;
    if (o.marcador) ctrl.placeholder = o.marcador;
    ctrl.value = obj[clave] ?? '';
  }
  ctrl.addEventListener('input', () => {
    let v = ctrl.value;
    if (o.tipo === 'number') v = v === '' ? null : +v;
    else if (o.numerico) v = v === '' ? null : +v;
    obj[clave] = o.texto === false ? v : (o.tipo === 'number' || o.numerico ? v : ctrl.value);
    marcarSucio();
    alCambiar();
  });
  lab.appendChild(ctrl);
  cont.appendChild(lab);
  return ctrl;
}

function casilla(cont, etiqueta, obj, clave) {
  const lab = document.createElement('label');
  lab.className = 'casilla';
  const i = document.createElement('input');
  i.type = 'checkbox'; i.checked = !!obj[clave];
  i.addEventListener('change', () => { obj[clave] = i.checked; marcarSucio(); alCambiar(); });
  lab.appendChild(i);
  lab.appendChild(document.createTextNode(etiqueta));
  cont.appendChild(lab);
  return i;
}

const rejilla = cont => {
  const d = document.createElement('div');
  d.className = 'rejilla';
  cont.appendChild(d);
  return d;
};

const titulo = (cont, t, ayuda) => {
  const h = document.createElement('h2');
  h.textContent = t;
  cont.appendChild(h);
  if (ayuda) {
    const p = document.createElement('p');
    p.className = 'ayuda'; p.textContent = ayuda;
    cont.appendChild(p);
  }
};

/* ============================================================
   Paneles de cada paso
   ============================================================ */
function pasoObra(c) {
  titulo(c, 'Datos de la obra');
  const rt = rejilla(c);
  campo(rt, 'Tipo de cálculo', S.m, 'tipo', { ancho: true, opciones: [
    ['pantalla', 'Pantalla corrida · un tramo recto de contención'],
    ['foso', 'Foso · perímetro cerrado con viga de coronación'],
  ]}).addEventListener('input', () => ajustarModo());

  const r = rejilla(c);
  const o = S.m.obra;
  campo(r, 'Obra', o, 'obra', { ancho: true });
  campo(r, 'Cliente', o, 'cliente', { ancho: true });
  campo(r, 'Emplazamiento', o, 'ubic', { ancho: true });
  campo(r, 'Expediente', o, 'expte');
  campo(r, 'Nº nota de cálculo', o, 'nnc');
  campo(r, 'Redactor', o, 'redactor', { ancho: true });
  campo(r, 'Fecha', o, 'fecha', { tipo: 'date' });
  campo(r, 'Elemento', o, 'elem', { ancho: true, opciones: [
    ['Pantalla provisional de contención', 'Contención provisional'],
    ['Pantalla definitiva de contención', 'Contención definitiva'],
  ]});
}

function pasoGeometria(c) {
  titulo(c, 'Geometría de la excavación',
    'La altura libre H es el desnivel entre la coronación del terreno retenido y el fondo de la excavación.');
  const r = rejilla(c);
  campo(r, 'Altura libre H (m)', S.m.geom, 'H', { tipo: 'number', paso: '0.1' });
  campo(r, 'Longitud de pantalla (m)', S.m.geom, 'Lm', { tipo: 'number', paso: '1' });

  /* Forma del terreno detrás de la pantalla: los cuatro casos del croquis.
     El fondo de la excavación es siempre horizontal. */
  subtitulo(c, 'Terreno del trasdós');
  const T = S.m.geom.terreno = { forma: 'horizontal', beta: 20, ht: 2, b: 1, ...(S.m.geom.terreno || {}) };
  const FORMAS = [
    ['horizontal', 'Horizontal', 'M6 22 H52'],
    ['talud', 'Talud', 'M6 6 L52 22'],
    ['talud-meseta', 'Talud y meseta', 'M6 8 H26 L52 22'],
    ['berma-talud', 'Berma, talud y meseta', 'M6 8 H20 L36 22 H52'],
  ];
  const fila = document.createElement('div');
  fila.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin:2px 0 10px';
  FORMAS.forEach(([id, nom, d]) => {
    const b = document.createElement('button');
    b.type = 'button';
    const sel = T.forma === id;
    b.title = nom;
    b.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 8px;'
      + 'background:' + (sel ? 'var(--azul-claro)' : 'var(--panel)') + ';cursor:pointer;border-radius:3px;'
      + 'border:1px solid ' + (sel ? 'var(--azul)' : 'var(--borde)') + ';min-width:104px';
    /* el croquis: terreno a la izquierda, pantalla a la derecha y el fondo de
       la excavación más abajo, como en los planos */
    b.innerHTML = `<svg width="88" height="46" viewBox="0 0 88 46" aria-hidden="true">
      <path d="${d} H56 V40 H6 Z" transform="translate(0,0)" fill="#e9dcc4" stroke="none"/>
      <path d="${d}" fill="none" stroke="#8a6a3a" stroke-width="1.6"/>
      <rect x="54" y="20" width="4" height="24" fill="${sel ? 'var(--azul)' : '#5d6a7a'}"/>
      <path d="M58 34 H84" stroke="#8a6a3a" stroke-width="1.6"/>
      <path d="M58 34 H84 V40 H58 Z" fill="#e9dcc4"/></svg>
      <span style="font-size:11px;color:var(--texto)">${nom}</span>`;
    b.onclick = () => { T.forma = id; marcarSucio(); pintarPaso(); alCambiar(); };
    fila.appendChild(b);
  });
  c.appendChild(fila);
  if (T.forma !== 'horizontal') {
    const r2 = rejilla(c);
    campo(r2, 'Ángulo del talud β (°)', T, 'beta', { tipo: 'number', paso: '1' });
    if (T.forma !== 'talud') campo(r2, 'Altura del talud (m)', T, 'ht', { tipo: 'number', paso: '0.1' });
    if (T.forma === 'berma-talud') campo(r2, 'Ancho de la berma (m)', T, 'b', { tipo: 'number', paso: '0.1' });
    const p = document.createElement('p');
    p.className = 'nota';
    p.style.cssText = 'font-size:11.5px;color:var(--texto-tenue);margin:6px 0 0';
    p.textContent = T.forma === 'talud'
      ? 'Talud indefinido: empuje de Coulomb con el ángulo β del terreno. H se mide desde la coronación de la pantalla.'
      : 'El terreno por encima de la coronación se reparte como bandas de sobrecarga (método de GEO5, ČSN 73 0037) '
        + 'y pesa en la estabilidad global. H se mide desde la coronación de la pantalla.';
    c.appendChild(p);
  }
}

function pasoTerreno(c) {
  titulo(c, 'Estratos',
    'De arriba abajo, desde la coronación del terreno retenido. El último se prolonga hasta donde haga falta.');

  const añadir = document.createElement('div');
  añadir.style.cssText = 'display:flex;gap:8px;align-items:center;margin-bottom:9px;flex-wrap:wrap';
  const sel = document.createElement('select');
  sel.style.cssText = 'padding:4px 6px;border:1px solid var(--borde);border-radius:2px;min-width:230px';
  SUELOS.forEach((s, i) => {
    const op = document.createElement('option');
    op.value = i; op.textContent = s.n;
    sel.appendChild(op);
  });
  const bt = document.createElement('button');
  bt.className = 'accion'; bt.textContent = 'Añadir estrato';
  bt.onclick = () => {
    S.m.estratos.push({ ...SUELOS[+sel.value], e: 2.0 });
    marcarSucio(); pintarPaso(); alCambiar();
  };
  const btImp = document.createElement('button');
  btImp.className = 'accion';
  btImp.textContent = 'Importar estudio geotécnico…';
  btImp.onclick = importarGeotecnico;
  añadir.append(sel, bt, btImp);
  c.appendChild(añadir);

  const COLS = [
    ['Estrato', 'n', 'texto', 200],
    ['Espesor (m)', 'e', 'num', 78],
    ['Comport.', 'dr', 'dr', 92],
    ['γ (kN/m³)', 'g', 'num', 72],
    ['γsat', 'gs', 'num', 68],
    ['φ′ (°)', 'phi', 'num', 64],
    ['c′ (kPa)', 'c', 'num', 68],
    ['cu (kPa)', 'cu', 'num', 70],
    ['N SPT', 'N', 'num', 62],
    ['δ/φ′', 'dd', 'num', 60],
    ['kh (kN/m³)', 'kh', 'num', 86],
  ];
  const tab = document.createElement('table');
  tab.className = 'datos';
  const thead = document.createElement('thead');
  const trh = document.createElement('tr');
  COLS.forEach(([t, , , w]) => {
    const th = document.createElement('th');
    th.textContent = t; th.style.width = w + 'px';
    trh.appendChild(th);
  });
  trh.appendChild(document.createElement('th'));
  thead.appendChild(trh); tab.appendChild(thead);

  const tb = document.createElement('tbody');
  S.m.estratos.forEach((s, i) => {
    const tr = document.createElement('tr');
    COLS.forEach(([, k, tipo]) => {
      const td = document.createElement('td');
      let ctrl;
      if (tipo === 'dr') {
        ctrl = document.createElement('select');
        [['gran', 'Granular'], ['coh', 'Cohesivo']].forEach(([v, t]) => {
          const op = document.createElement('option');
          op.value = v; op.textContent = t;
          if (s.dr === v) op.selected = true;
          ctrl.appendChild(op);
        });
      } else {
        ctrl = document.createElement('input');
        if (tipo === 'num') { ctrl.type = 'number'; ctrl.step = 'any'; }
        ctrl.value = s[k] ?? '';
      }
      ctrl.addEventListener('input', () => {
        s[k] = tipo === 'num' ? (ctrl.value === '' ? null : +ctrl.value) : ctrl.value;
        marcarSucio(); alCambiar();
      });
      td.appendChild(ctrl);
      tr.appendChild(td);
    });
    const tdx = document.createElement('td');
    const x = document.createElement('button');
    x.className = 'quitar'; x.textContent = '×'; x.title = 'Quitar estrato';
    x.onclick = () => { S.m.estratos.splice(i, 1); marcarSucio(); pintarPaso(); alCambiar(); };
    tdx.appendChild(x); tr.appendChild(tdx);
    tb.appendChild(tr);
  });
  tab.appendChild(tb);
  c.appendChild(tab);

  /* --- la viga de atado, que es lo que hace continuo el apoyo --- */
  {
    subtitulo(c, 'Viga de atado');
    const V = S.m.atado;
    const d0 = document.createElement('div');
    d0.className = 'ancho';
    casilla(d0, 'Hay viga de atado repartiendo la reacción entre apoyos', V, 'usar');
    d0.querySelector('input').addEventListener('change', () => { pintarPaso(); alCambiar(); });
    c.appendChild(d0);

    if (V.usar !== false) {
      const r4 = rejilla(c);
      campo(r4, 'Límite elástico fy (MPa)', V, 'fy', { tipo: 'number', paso: '5' });
      campo(r4, 'Perfil de la viga', V, 'perfil', { ancho: true, opciones: [
        ['', 'Automático · la más ligera que cumple'],
        ...VIGAS.map(v => [v.nom, v.nom + ' · Wy ' + v.Wy + ' cm³ · ' + f1(v.kg) + ' kg/m']),
      ]});
      const n3 = document.createElement('p');
      n3.className = 'ayuda';
      n3.textContent = 'Recoge la reacción repartida del muro y la lleva a cada codal o '
        + 'tirante. Se calcula como viga continua sobre ellos, M = q·s²/10, y se tumba con '
        + 'el alma horizontal porque el empuje es horizontal: así flecta sobre su eje fuerte.';
      c.appendChild(n3);
    } else {
      const n3 = document.createElement('p');
      n3.className = 'ayuda';
      n3.textContent = 'Ojo: el cálculo de la pantalla trata el apoyo como un muelle '
        + 'repartido en kN por metro de muro, y esa hipótesis necesita la viga de atado. '
        + 'Sin ella hay que comprobar aparte la flexión horizontal del paramento entre '
        + 'apoyos y el aplastamiento local en cada cabeza.';
      c.appendChild(n3);
    }

    const A2 = S.R && S.R.atado;
    if (A2 && A2.usar && A2.niveles.some(x => !x.nula)) {
      const g = document.createElement('div');
      g.className = 'resumen-marco';
      const b = document.createElement('b');
      b.textContent = 'Lo que resulta';
      g.appendChild(b);
      const dl = document.createElement('dl');
      A2.niveles.filter(x => !x.nula).forEach((x, i) => {
        const dt = document.createElement('dt');
        dt.textContent = 'Nivel ' + (i + 1) + ' · z ' + f2(x.z) + ' m';
        const dd = document.createElement('dd');
        dd.textContent = x.viga.nom + ' · M ' + f1(x.M) + ' kN·m con ' + f2(x.s)
          + ' m entre apoyos · ' + f1(x.kgm) + ' kg/m de muro';
        dl.append(dt, dd);
      });
      g.appendChild(dl);
      c.appendChild(g);
    }
  }

  /* --- los codales: de la reacción por metro a las piezas --- */
  if (S.m.geom.apoyos.some(a => a.tipo !== 'anclaje')) {
    subtitulo(c, 'Codales');
    const K = S.m.codal;
    const r3 = rejilla(c);
    campo(r3, 'Luz libre que cruzan (m)', K, 'luz', { tipo: 'number', paso: '0.5' });
    campo(r3, 'Separación entre codales (m)', K, 'sep',
          { tipo: 'number', paso: '0.5', marcador: 'automática' });
    campo(r3, 'Separación máxima admitida (m)', K, 'sepMax', { tipo: 'number', paso: '0.5' });
    campo(r3, 'Límite elástico fy (MPa)', K, 'fy', { tipo: 'number', paso: '5' });
    campo(r3, 'Perfil del codal', K, 'perfil', { ancho: true, opciones: [
      ['', 'Automático · el que menos acero deja por metro de muro'],
      ...VIGAS.map(v => [v.nom, v.nom + ' · iz ' + f1(Math.sqrt(v.Iz / v.A)) + ' cm · '
        + f1(v.kg) + ' kg/m']),
    ]});

    const n2 = document.createElement('p');
    n2.className = 'ayuda';
    n2.textContent = 'La luz libre es el ancho de la excavación, que es lo que el codal tiene '
      + 'que cruzar y lo que fija su pandeo. Con la separación en blanco no se busca el perfil '
      + 'más ligero sino el que menos acero deja por metro de muro: uno mayor permite '
      + 'espaciarlos más y suele salir más barato que uno pequeño muy repetido.';
    c.appendChild(n2);

    const K2 = S.R && S.R.codales;
    if (K2 && K2.niveles.some(x => !x.nula)) {
      const g = document.createElement('div');
      g.className = 'resumen-marco';
      const b = document.createElement('b');
      b.textContent = 'Lo que hace falta';
      g.appendChild(b);
      const dl = document.createElement('dl');
      K2.niveles.filter(x => !x.nula).forEach((x, i) => {
        const dt = document.createElement('dt');
        dt.textContent = 'Nivel ' + (i + 1) + ' · z ' + f2(x.z) + ' m';
        const dd = document.createElement('dd');
        dd.textContent = x.perfil.nom + ' cada ' + f2(x.sep) + ' m · '
          + f2(x.porMetro) + ' codales por metro de muro'
          + (x.n ? ' · ' + x.n + ' en los ' + f1(S.m.geom.Lm) + ' m' : '');
        dl.append(dt, dd);
      });
      g.appendChild(dl);
      c.appendChild(g);
    }
  }

  /* --- lo que no sale del cálculo de la pantalla: el anclaje en el terreno --- */
  if (S.m.geom.apoyos.some(a => a.tipo === 'anclaje')) {
    subtitulo(c, 'Anclaje de los tirantes al terreno');
    const A = S.m.anclaje;
    const r2 = rejilla(c);
    campo(r2, 'Inclinación β sobre la horizontal (°)', A, 'beta',
          { tipo: 'number', paso: '5' });
    campo(r2, 'Separación horizontal (m)', A, 'sh', { tipo: 'number', paso: '0.5' });
    campo(r2, 'Diámetro de perforación (mm)', A, 'dp', { tipo: 'number', paso: '10' });
    campo(r2, 'Rozamiento del bulbo τ (kPa)', A, 'tau',
          { tipo: 'number', paso: '10', marcador: 'del estrato' });
    campo(r2, 'Seguridad al arrancamiento', A, 'gA', { tipo: 'number', paso: '0.05' });
    campo(r2, 'Longitud libre mínima (m)', A, 'libreMin', { tipo: 'number', paso: '0.5' });

    const n = document.createElement('p');
    n.className = 'ayuda';
    n.textContent = 'El bulbo tiene que empezar por detrás de la cuña activa, que arranca en '
      + 'la punta de la pantalla y sube con 45° + φ′/2. Dejando τ en blanco se deduce del '
      + 'estrato que atraviesa, con valores presuntivos: la longitud de bulbo se confirma '
      + 'con los ensayos de idoneidad y aceptación de UNE-EN 1537.';
    c.appendChild(n);

    const t = S.R && S.R.tirantes;
    if (t) {
      const g = document.createElement('div');
      g.className = 'resumen-marco';
      const b = document.createElement('b');
      b.textContent = 'Geometría que resulta';
      g.appendChild(b);
      const dl = document.createElement('dl');
      t.lista.forEach((x, i) => {
        const dt = document.createElement('dt');
        dt.textContent = 'Tirante ' + (i + 1) + ' · z ' + f2(x.z) + ' m';
        const dd = document.createElement('dd');
        dd.textContent = f1(x.N) + ' kN · libre ' + f1(x.Lw) + ' + bulbo ' + f1(x.Lb)
          + ' = ' + f1(x.Ltot) + ' m · ' + x.nCord + ' cordones de 0,6"'
          + (x.recomendado !== x.beta ? ' · β más económica: ' + x.recomendado + '°' : '');
        dl.append(dt, dd);
      });
      const dt2 = document.createElement('dt');
      dt2.textContent = 'Rigidez sugerida';
      const dd2 = document.createElement('dd');
      dd2.textContent = t.lista.map(x => Math.round(x.kh)).join(' · ') + ' kN/m/m, '
        + 'de E·A·cos²β / (longitud libre · separación)';
      dl.append(dt2, dd2);
      g.appendChild(dl);
      c.appendChild(g);
    }
  }
}

function pasoAgua(c) {
  titulo(c, 'Niveles freáticos',
    'Profundidad del agua medida desde la coronación en el trasdós y desde el fondo en el intradós.');
  const r = rejilla(c);
  campo(r, 'Nivel freático en trasdós (m)', S.m.agua, 'nfT', { tipo: 'number', paso: '0.1' });
  campo(r, 'Agua bajo el fondo, intradós (m)', S.m.agua, 'nfI', { tipo: 'number', paso: '0.1' });
}

function pasoCargas(c) {
  titulo(c, 'Cargas en el trasdós');
  const r = rejilla(c);
  campo(r, 'Sobrecarga uniforme q (kPa)', S.m.cargas, 'q', { tipo: 'number', paso: '1' });
  const d = document.createElement('div');
  d.style.cssText = 'display:flex;gap:18px;flex-wrap:wrap;margin-top:10px';
  casilla(d, 'Empuje activo mínimo en cohesivos (0,25·σv)', S.m.hip, 'optMin');
  casilla(d, 'Grieta de tracción rellena de agua', S.m.hip, 'optGrieta');
  c.appendChild(d);
}

function pasoApoyos(c) {
  titulo(c, 'Codales, vigas riostras y tirantes',
    'Tantos niveles como haga falta. Los apoyos son unilaterales: nunca resultan traccionados.');

  const bt = document.createElement('button');
  bt.className = 'accion'; bt.textContent = 'Añadir apoyo';
  bt.style.marginBottom = '9px';
  bt.onclick = () => {
    const H = +S.m.geom.H || 3;
    S.m.geom.apoyos.push({ z: Math.min(1, H / 3), tipo: 'codal', k: 1e6 });
    marcarSucio(); pintarPaso(); alCambiar();
  };
  c.appendChild(bt);

  if (!S.m.geom.apoyos.length) {
    const p = document.createElement('p');
    p.className = 'ayuda';
    p.textContent = 'Sin apoyos: la pantalla trabaja en voladizo.';
    c.appendChild(p);
    return;
  }

  /* Las anchuras se fijan por CSSOM: un style= dentro de innerHTML lo bloquea
     la política de seguridad y las columnas se quedaban sin ancho. */
  const tab = document.createElement('table');
  tab.className = 'datos';
  const thead = document.createElement('thead');
  const trh = document.createElement('tr');
  [['Nivel', 70], ['Cota z (m)', 120], ['Tipo', 170],
   ['Rigidez k (kN/m/m)', 160], ['Reacción de cálculo', null], ['', 34]]
  .forEach(([t, w]) => {
    const th = document.createElement('th');
    th.textContent = t;
    if (w) th.style.width = w + 'px';
    trh.appendChild(th);
  });
  thead.appendChild(trh);
  tab.appendChild(thead);
  const tb = document.createElement('tbody');

  S.m.geom.apoyos.forEach((a, i) => {
    const tr = document.createElement('tr');

    const tdN = document.createElement('td');
    tdN.textContent = 'Nivel ' + (i + 1);
    tdN.style.paddingLeft = '8px';
    tr.appendChild(tdN);

    const tdZ = document.createElement('td');
    const iz = document.createElement('input');
    iz.type = 'number'; iz.step = '0.1'; iz.value = a.z;
    iz.addEventListener('input', () => { a.z = iz.value === '' ? null : +iz.value; marcarSucio(); alCambiar(); });
    tdZ.appendChild(iz); tr.appendChild(tdZ);

    const tdT = document.createElement('td');
    const st = document.createElement('select');
    [['codal', 'Codal / viga riostra'], ['anclaje', 'Tirante o anclaje']].forEach(([v, t]) => {
      const op = document.createElement('option');
      op.value = v; op.textContent = t;
      if (a.tipo === v) op.selected = true;
      st.appendChild(op);
    });
    st.addEventListener('input', () => { a.tipo = st.value; marcarSucio(); alCambiar(); });
    tdT.appendChild(st); tr.appendChild(tdT);

    const tdK = document.createElement('td');
    const ik = document.createElement('input');
    ik.type = 'number'; ik.step = '10000'; ik.value = a.k;
    ik.addEventListener('input', () => { a.k = ik.value === '' ? null : +ik.value; marcarSucio(); alCambiar(); });
    tdK.appendChild(ik); tr.appendChild(tdK);

    const tdR = document.createElement('td');
    const ap = S.R && S.R.apoyosProyecto && S.R.apoyosProyecto[i];
    tdR.textContent = ap ? `${f1(ap.R)} kN/m` : '—';
    tdR.style.cssText = 'padding-left:8px;font-variant-numeric:tabular-nums';
    tr.appendChild(tdR);

    const tdX = document.createElement('td');
    const x = document.createElement('button');
    x.className = 'quitar'; x.textContent = '×'; x.title = 'Quitar apoyo';
    x.onclick = () => { S.m.geom.apoyos.splice(i, 1); marcarSucio(); pintarPaso(); alCambiar(); };
    tdX.appendChild(x); tr.appendChild(tdX);

    tb.appendChild(tr);
  });
  tab.appendChild(tb);
  c.appendChild(tab);
}

function pasoMaterial(c) {
  titulo(c, 'Con qué se resuelve la contención');

  /* --- elección del elemento: manda sobre todo lo demás --- */
  const sel = document.createElement('div');
  sel.className = 'elector';
  [['tablestaca', 'Tablestacas', 'Pantalla continua de perfiles'],
   ['carril', 'Carriles hincados',
    'Elementos discretos: solo en cohesivos sin agua, el terreno arquea entre ellos'],
   ['perfil', 'Perfiles metálicos',
    'IPE, IPN, HEA y HEB hincados, con el alma perpendicular al muro']]
  .forEach(([v, t, d]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'opcion' + (S.m.acero.elemento === v ? ' activa' : '');
    b.innerHTML = `<b>${t}</b><small>${d}</small>`;
    b.onclick = () => {
      if (S.m.acero.elemento === v) return;
      S.m.acero.elemento = v;
      marcarSucio(); pintarPaso();
    };
    sel.appendChild(b);
  });
  c.appendChild(sel);

  const esPerfil = S.m.acero.elemento === 'perfil';
  const esCarril = S.m.acero.elemento === 'carril' || esPerfil;
  const r = rejilla(c);
  const a = S.m.acero;

  /* --- modelo concreto, solo el del elemento elegido --- */
  if (esCarril) {
    /* Carriles y perfiles metálicos se calculan igual —son elementos
       discretos con el terreno arqueando entre ellos—, así que comparten
       campos y solo cambia el catálogo del que se elige. */
    const clave = esPerfil ? 'perfilH' : 'carril';
    const lista = esPerfil ? HINCADOS : CARRILES;
    const nEl = esPerfil ? 'perfil' : 'carril';
    const s = document.createElement('select');
    const auto = document.createElement('option');
    auto.value = ''; auto.textContent = 'Automático · el más ligero que cumple';
    if (!a[clave]) auto.selected = true;
    s.appendChild(auto);
    lista.forEach(x => {
      const op = document.createElement('option');
      op.value = x.nom;
      op.textContent = `${x.nom} · W ${x.W} cm³ · ${x.kg} kg/m`;
      if (a[clave] === x.nom) op.selected = true;
      s.appendChild(op);
    });
    s.addEventListener('input', () => { a[clave] = s.value || null; marcarSucio(); });
    envolver(r, esPerfil ? 'Perfil metálico' : 'Carril', s);
    campo(r, 'Separación máxima entre ' + nEl + 'es (m)', a, 'sMax',
          { tipo: 'number', paso: '0.1' });
    campo(r, 'Límite elástico del ' + nEl + ' (MPa)', a, 'fyC',
          { tipo: 'number', paso: '10' });
    if (esPerfil) {
      const n = document.createElement('p');
      n.className = 'ayuda';
      n.textContent = 'El perfil se hinca con el alma perpendicular al paramento: así el '
        + 'empuje lo flecta sobre su eje fuerte y el ancho eficaz del empuje pasivo es el '
        + 'del ala. Valen las mismas condiciones que para el carril, porque entre perfiles '
        + 'tampoco se entiba.';
      c.appendChild(n);
    }
  } else {
    const s = document.createElement('select');
    const auto = document.createElement('option');
    auto.value = ''; auto.textContent = 'Automático · la más ligera que cumple';
    if (!a.perfil) auto.selected = true;
    s.appendChild(auto);
    const grupo = (etiqueta, lista) => {
      if (!lista.length) return;
      const g = document.createElement('optgroup');
      g.label = etiqueta;
      lista.forEach(t => {
        const op = document.createElement('option');
        op.value = t.nom;
        op.textContent = `${t.nom} · W ${t.W} cm³/m · ${t.peso} kg/m²`;
        if (a.perfil === t.nom) op.selected = true;
        g.appendChild(op);
      });
      s.appendChild(g);
    };
    grupo('Catálogo propio', PERFILES.filter(t => t.propio));
    grupo('Catálogo general', PERFILES.filter(t => !t.propio));
    s.addEventListener('input', () => { a.perfil = s.value || null; marcarSucio(); });
    envolver(r, 'Tablestaca', s);
    campo(r, 'Grado de acero', a, 'fyT', { numerico: true, opciones: ACEROS.map(x => [x.fy, x.nom]) });
    campo(r, 'Cara ancha del perfil', a, 'orientacion', { ancho: true, opciones: [
      ['intrados', 'Hacia la excavación · enclavamientos al terreno'],
      ['trasdos',  'Contra el terreno · enclavamientos a la excavación'],
    ]});
    const d = document.createElement('div');
    d.style.cssText = 'grid-column:1/-1;margin-top:2px';
    casilla(d, 'Limitar la elección automática al catálogo propio', a, 'soloSBH');
    r.appendChild(d);
  }

  campo(r, 'Coeficiente del material γM', a, 'gM', { tipo: 'number', paso: '0.05' });
}

/* Mete un control ya construido en una etiqueta ancha de la rejilla. */
function envolver(r, etiqueta, ctrl) {
  const l = document.createElement('label');
  l.className = 'campo ancho';
  const s = document.createElement('span');
  s.textContent = etiqueta;
  l.append(s, ctrl);
  r.appendChild(l);
  return l;
}

function pasoFoso(c) {
  const F = S.m.foso;
  titulo(c, 'Recinto del foso',
    'Perímetro cerrado, normalmente cuadrilátero. B y L son las luces libres en '
    + 'planta, medidas entre caras interiores de la tablestaca o del carril.');
  const r = rejilla(c);
  campo(r, 'Altura libre H (m)', S.m.geom, 'H', { tipo: 'number', paso: '0.1' });
  campo(r, 'Luz B (m)', F, 'B', { tipo: 'number', paso: '0.1' });
  campo(r, 'Luz L (m)', F, 'L', { tipo: 'number', paso: '0.1' });

  subtitulo(c, 'Viga de coronación');
  const r2 = rejilla(c);
  const d0 = document.createElement('div');
  d0.className = 'ancho';
  casilla(d0, 'Hay viga de coronación arriostrando la cabeza', F, 'viga');
  d0.querySelector('input').addEventListener('change', () => { pintarPaso(); });
  r2.appendChild(d0);

  if (F.viga !== false) {
    campo(r2, 'Cota de la viga z (m)', F, 'zViga', { tipo: 'number', paso: '0.05' });
    campo(r2, 'Límite elástico fy (MPa)', F, 'fy', { tipo: 'number', paso: '5' });
    campo(r2, 'Perfil de la viga', F, 'perfil', { ancho: true, opciones: [
      ['', 'Automático · el más ligero que cumple'],
      ...VIGAS.map(v => [v.nom, v.nom + ' · Wy ' + v.Wy + ' cm³ · ' + f1(v.kg) + ' kg/m']),
    ]});

    subtitulo(c, 'Arriostramiento interior');
    const r3 = rejilla(c);
    campo(r3, 'Disposición', F, 'arriostramiento', { ancho: true, opciones: [
      ['ninguno', 'Solo el anillo · los lados se empotran en las esquinas'],
      ['codales', 'Codales interiores cruzando el foso, con el alma vertical'],
    ]}).addEventListener('input', () => { pintarPaso(); });

    if (F.arriostramiento === 'codales') {
      campo(r3, 'Codales que cruzan B', F, 'nB', { tipo: 'number', paso: '1' });
      campo(r3, 'Codales que cruzan L', F, 'nL', { tipo: 'number', paso: '1' });
      campo(r3, 'Perfil del codal', F, 'perfilCodal', { ancho: true, opciones: [
        ['', 'Automático · el más ligero que no pandea'],
        ...VIGAS.map(v => [v.nom, v.nom + ' · iz ' + f1(Math.sqrt(v.Iz / v.A)) + ' cm']),
      ]});
    }
  } else {
    const p = document.createElement('p');
    p.className = 'ayuda';
    p.textContent = 'Sin viga de coronación la pared trabaja en ménsula y no hay anillo '
      + 'que calcular: solo se comprueba el elemento hincado.';
    c.appendChild(p);
  }

  const d = document.createElement('p');
  d.className = 'ayuda';
  d.textContent = 'La viga se dispone con el alma horizontal y por dentro del recinto, '
    + 'contra la cara interior del perfil hincado: el empuje es horizontal, de modo que el '
    + 'anillo flecta en el plano horizontal y lo hace sobre su eje fuerte, que es la '
    + 'disposición que aprovecha toda la inercia del perfil. Los codales topan contra ella y '
    + 'van con el alma vertical, para que su pandeo sea horizontal, paralelo al fondo.';
  c.appendChild(d);

  const n = document.createElement('p');
  n.className = 'ayuda';
  n.textContent = 'El empuje se obtiene en deformación plana, sin descontar el arqueo '
    + 'tridimensional del terreno: en un foso estrecho y profundo eso queda del lado '
    + 'seguro. La viga se toma como apoyo rígido de la pared, de modo que el movimiento '
    + 'de cabeza que resulta es optimista.';
  c.appendChild(n);
}

function pasoNormativa(c) {
  const n = S.m.normativa;
  titulo(c, 'Marco de verificación');

  /* --- elección del marco --- */
  const r0 = rejilla(c);
  campo(r0, 'Metodología', n, 'marco', { ancho: true, opciones: [
    ['cte', 'CTE DB SE-C, tabla 2.1'],
    ['ec7', 'UNE-EN 1997-1 · Eurocódigo 7'],
    ['man', 'Criterios del redactor'],
  ]}).addEventListener('input', () => pintarPaso());

  const marco = n.marco || 'cte';

  /* --- parámetros propios de cada marco --- */
  if (marco === 'cte') {
    const r = rejilla(c);
    campo(r, 'Situación', n, 'situa', { opciones: [
      ['pt', 'Persistente o transitoria'], ['ex', 'Extraordinaria'],
    ]}).addEventListener('input', () => pintarPaso());
    const d = document.createElement('div');
    d.style.cssText = 'grid-column:1/-1';
    casilla(d, 'Hay edificios o servicios sensibles próximos', n, 'sensibles');
    d.querySelector('input').addEventListener('change', () => pintarPaso());
    r.appendChild(d);
  }

  if (marco === 'man' || marco === 'asd') {
    const r = rejilla(c);
    campo(r, 'Coeficiente sobre el pasivo', n, 'pas', { tipo: 'number', paso: '0.01' });
    campo(r, 'Estabilidad global ≥', n, 'glo', { tipo: 'number', paso: '0.1' });
    campo(r, 'Sifonamiento ≥', n, 'sif', { tipo: 'number', paso: '0.1' });
    campo(r, 'Fondo de excavación ≥', n, 'fon', { tipo: 'number', paso: '0.1' });
  }

  if (marco === 'lsd') {
    subtitulo(c, 'Coeficientes parciales del terreno');
    const r1 = rejilla(c);
    campo(r1, 'γφ′ sobre tan φ′', n, 'gPhi', { tipo: 'number', paso: '0.05' });
    campo(r1, 'γc′ sobre la cohesión', n, 'gC', { tipo: 'number', paso: '0.05' });
    campo(r1, 'γcu sobre la resistencia sin drenaje', n, 'gCu', { tipo: 'number', paso: '0.05' });
    subtitulo(c, 'Acciones y resistencia');
    const r2 = rejilla(c);
    campo(r2, 'γG acción permanente', n, 'gG', { tipo: 'number', paso: '0.05' });
    campo(r2, 'γQ acción variable', n, 'gQ', { tipo: 'number', paso: '0.05' });
    campo(r2, 'γR resistencia pasiva', n, 'gR', { tipo: 'number', paso: '0.05' });
    campo(r2, 'Estabilidad global ≥', n, 'glo', { tipo: 'number', paso: '0.1' });
    campo(r2, 'Sifonamiento ≥', n, 'sif', { tipo: 'number', paso: '0.1' });
    campo(r2, 'Fondo de excavación ≥', n, 'fon', { tipo: 'number', paso: '0.1' });
  }

  if (marco === 'ec7') {
    const r = rejilla(c);
    campo(r, 'Enfoque de proyecto', n, 'da', { ancho: true, opciones: [
      ['1',   'Enfoque 1 · se comprueban las dos combinaciones'],
      ['1-1', 'Enfoque 1, combinación 1 · A1 + M1 + R1'],
      ['1-2', 'Enfoque 1, combinación 2 · A2 + M2 + R1'],
      ['2',   'Enfoque 2 · A1 + M1 + R2'],
      ['3',   'Enfoque 3 · A2 + M2 + R3'],
    ]}).addEventListener('input', () => pintarPaso());
  }

  /* --- siempre: aptitud al servicio --- */
  const rs = rejilla(c);
  campo(rs, 'Desplazamiento máximo en cabeza (% de H)', n, 'des', { tipo: 'number', paso: '0.1' });

  /* --- resumen de lo que se va a aplicar --- */
  resumenMarco(c, n);
}

function subtitulo(c, t) {
  const h = document.createElement('h3');
  h.className = 'subtitulo';
  h.textContent = t;
  c.appendChild(h);
}

/* Enseña los coeficientes que realmente van a entrar en el cálculo,
   vengan de la norma o los haya puesto el redactor. */
function resumenMarco(c, nor) {
  let EX;
  try { EX = exigencias(nor); } catch { return; }
  const uno = x => Math.abs((x ?? 1) - 1) < 1e-9;
  const pares = [];
  if (!uno(EX.gPhi) || !uno(EX.gC) || !uno(EX.gCu))
    pares.push(['Terreno', `γφ′ ${f2(EX.gPhi)} · γc′ ${f2(EX.gC)} · γcu ${f2(EX.gCu)}`]);
  else pares.push(['Terreno', 'sin minorar']);
  if (!uno(EX.gG) || !uno(EX.gQ))
    pares.push(['Acciones', `γG ${f2(EX.gG)} · γQ ${f2(EX.gQ)}`]);
  else pares.push(['Acciones', 'sin mayorar']);
  pares.push(['Empuje pasivo', 'dividido por ' + f2(EX.pas)]);
  pares.push(['Seguridad exigida',
    `global ${f2(EX.glo)} · sifonamiento ${f2(EX.sif)} · fondo ${f2(EX.fon)}`]);

  const caja = document.createElement('div');
  caja.className = 'resumen-marco';
  const h = document.createElement('b');
  h.textContent = EX.ref;
  caja.appendChild(h);
  const ul = document.createElement('dl');
  pares.forEach(([k, v]) => {
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd'); dd.textContent = v;
    ul.append(dt, dd);
  });
  caja.appendChild(ul);
  if (EX.teoria === 'lsd') {
    const p = document.createElement('p');
    p.textContent = 'Con valores de cálculo la comprobación es acción ≤ resistencia, de ahí que '
      + 'los factores de seguridad exigidos bajen a la unidad. El sifonamiento se mantiene como '
      + 'estado límite HYD, con γG,dst/γG,stb = 1,35/0,90.';
    caja.appendChild(p);
  }
  c.appendChild(caja);
}

/* ============================================================
   Panel de resultados
   ------------------------------------------------------------
   Dos bloques separados, porque son decisiones distintas:
     · el elemento  → qué tablestaca o qué carril, y si aguanta
     · el sistema   → si el conjunto elemento + terreno se sostiene
   ============================================================ */
function pintarResultados() {
  const p = $('#panelResultados');
  p.textContent = '';

  if (S.caducado) {
    const d = document.createElement('div');
    d.className = 'caducado';
    d.textContent = 'Has cambiado datos. Pulsa Calcular para actualizar el resultado.';
    p.appendChild(d);
  }

  if (S.errores.length) {
    const d = document.createElement('div');
    d.className = 'error-lista';
    const b = document.createElement('b');
    b.textContent = 'Faltan datos o hay incoherencias:';
    d.appendChild(b);
    const ul = document.createElement('ul');
    S.errores.forEach(e => {
      const li = document.createElement('li');
      li.textContent = e;
      ul.appendChild(li);
    });
    d.appendChild(ul);
    p.appendChild(d);
    return;
  }

  const R = S.R;
  if (!R) {
    const d = document.createElement('div');
    d.className = 'aviso';
    d.textContent = 'Todavía no hay resultado. Pulsa Calcular.';
    p.appendChild(d);
    return;
  }
  if (!R.gob) {
    const d = document.createElement('div');
    d.className = 'aviso';
    d.textContent = 'No se ha encontrado una solución de equilibrio con estos datos. '
      + 'Prueba a añadir un apoyo, reducir la altura de excavación o revisar el terreno '
      + 'de empotramiento.';
    p.appendChild(d);
    return;
  }

  const dic = R.dic;
  const esCarril = R.elemento === 'carril';
  const car = R.mejorCarril;
  const nEl = R.familia === 'perfil' ? 'perfil' : 'carril';
  const H = +S.m.geom.H, Lm = +S.m.geom.Lm;

  /* ---------- bloque 1 · el elemento hincado ---------- */
  seccion(p, esCarril ? 'El ' + nEl : 'La tablestaca', dic.okElemento);
  const b1 = cuerpo(p);
  if (esCarril && car) {
    dato(b1, nEl === 'perfil' ? 'Perfil' : 'Carril', car.c.nom);
    dato(b1, 'Profundidad de hinca D', f2(car.D) + ' m', true);
    dato(b1, 'Longitud por ' + nEl, f2(car.L) + ' m');
    dato(b1, 'Separación', f2(car.s) + ' m');
    dato(b1, 'Momento por ' + nEl, f1(car.M) + ' kN·m');
    dato(b1, 'Admisible del ' + nEl, f1(car.c.W * R.sadmC / 1000) + ' kN·m');
    dato(b1, 'Número de ' + nEl + 'es', car.nCarr + ' en ' + f1(Lm) + ' m');
    dato(b1, 'Acero total', (car.kgTot / 1000).toFixed(2).replace('.', ',') + ' t');
  } else if (R.gob.tab.perfil) {
    const t = R.gob.tab.perfil;
    const kg = t.peso * (H + R.gob.tab.D) * Lm / 1000;
    dato(b1, 'Tablestaca', t.nom);
    dato(b1, 'Profundidad de hinca D', f2(R.gob.tab.D) + ' m', true);
    dato(b1, 'Longitud total', f2(H + R.gob.tab.D) + ' m');
    dato(b1, 'Momento de cálculo', f1(R.gob.tab.E.Mmax) + ' kN·m/m');
    dato(b1, 'Momento admisible', f1(R.gob.tab.cap.M) + ' kN·m/m'
      + (R.gob.tab.cap.catalogo ? (R.gob.tab.cap.reescalado ? ' (catálogo, llevado a γM)' : ' (catálogo)') : ' (W·fy/γM)'));
    dato(b1, 'Módulo resistente W', t.W + ' cm³/m');
    dato(b1, 'Peso', f1(t.peso) + ' kg/m²');
    dato(b1, 'Acero total', kg.toFixed(2).replace('.', ',') + ' t');
  }
  comprobaciones(b1, dic.R.filter(x => x.g === 'elemento'));

  /* ---------- bloque 2 · el conjunto con el terreno ---------- */
  seccion(p, 'El sistema con el terreno', dic.okSistema);
  const b2 = cuerpo(p);
  if (R.glob) dato(b2, 'Estabilidad global', 'FS = ' + f2(R.glob.crit.FS));
  if (dic.C.FSsif !== null) dato(b2, 'Sifonamiento', 'FS = ' + f2(dic.C.FSsif));
  if (dic.C.FSlev !== null) dato(b2, 'Fondo de excavación', 'FS = ' + f2(dic.C.FSlev));
  const desp = R.despElem || R.desp;
  if (desp) dato(b2, 'Movimiento en cabeza', f1(desp.vHead) + ' mm');
  (R.apoyosProyecto || []).forEach((a, i) => dato(b2,
    (a.tipo === 'anclaje' ? 'Tirante ' : 'Codal ') + (i + 1) + ' · z ' + f2(a.z) + ' m',
    f1(a.R) + ' kN/m'));
  comprobaciones(b2, dic.R.filter(x => x.g === 'sistema'));

  /* ---------- la viga de atado ---------- */
  if (R.atado && R.atado.usar && R.atado.niveles.some(x => !x.nula)) bloqueAtado(p, R.atado);

  /* ---------- los codales, si los hay ---------- */
  if (R.codales && R.codales.niveles.some(x => !x.nula)) bloqueCodales(p, R.codales);

  /* ---------- los tirantes, si los hay ---------- */
  if (R.tirantes) bloqueTirantes(p, R.tirantes, R.kranz);

  /* ---------- bloque 3 · el anillo de coronación ---------- */
  if (esFoso() && S.F && S.F.ok && S.m.foso.viga !== false) bloqueFoso(p, S.F);

  /* ---------- avisos del cálculo ---------- */
  ((esFoso() && S.F ? S.F.avisos : R.avisos) || []).forEach(a => {
    const d = document.createElement('div');
    d.className = 'aviso';
    d.textContent = a;
    p.appendChild(d);
  });
}

/* La viga de atado: lo que convierte la reacción repartida en apoyos puntuales. */
function bloqueAtado(p, A) {
  const utiles = A.niveles.filter(x => !x.nula);
  seccion(p, utiles.length > 1 ? 'Las vigas de atado' : 'La viga de atado', A.cumple);
  const b = cuerpo(p);
  utiles.forEach((x, i) => {
    if (utiles.length > 1) {
      const h = document.createElement('h3');
      h.textContent = 'Nivel ' + (i + 1) + ' · z ' + f2(x.z) + ' m';
      h.style.marginTop = i ? '12px' : '2px';
      b.appendChild(h);
    }
    dato(b, 'Perfil', x.viga.nom + (x.impuesta ? ' (impuesto)' : ''), true);
    dato(b, 'Carga repartida q', f1(x.q) + ' kN/m');
    dato(b, 'Separación entre apoyos', f2(x.s) + ' m');
    dato(b, 'Momento de cálculo', f1(x.M) + ' kN·m · vano ' + f1(x.Mvano) + ' kN·m');
    dato(b, 'Cortante en el apoyo', f1(x.V) + ' kN');
    dato(b, 'σ = M/Wy', f1(x.sig) + ' de ' + f1(x.sadm) + ' MPa');
    dato(b, 'Aprovechamiento', Math.round(100 * x.aprov) + ' %');
    dato(b, 'Acero', f1(x.kgm) + ' kg/m de muro'
      + (x.kgTot ? ' · ' + f2(x.kgTot / 1000) + ' t' : ''));
  });
  A.avisos.forEach(a => {
    const d = document.createElement('div');
    d.className = 'aviso'; d.textContent = a;
    b.appendChild(d);
  });
}

/* Los codales: de la reacción por metro a las piezas que hay que comprar. */
function bloqueCodales(p, K) {
  const utiles = K.niveles.filter(x => !x.nula);
  seccion(p, utiles.length > 1 ? 'Los codales' : 'El codal', K.cumple);
  const b = cuerpo(p);
  dato(b, 'Luz libre que cruzan', f2(K.luz) + ' m');
  utiles.forEach((x, i) => {
    if (utiles.length > 1) {
      const h = document.createElement('h3');
      h.textContent = 'Nivel ' + (i + 1) + ' · z ' + f2(x.z) + ' m';
      h.style.marginTop = i ? '12px' : '2px';
      b.appendChild(h);
    }
    dato(b, 'Perfil', x.perfil.nom, true);
    dato(b, 'Separación', f2(x.sep) + ' m' + (x.automatica ? ' (elegida)' : ' (impuesta)'));
    dato(b, 'Codales por metro de muro', f2(x.porMetro), true);
    if (x.n) dato(b, 'Número de codales', x.n + ' en ' + f1(S.m.geom.Lm) + ' m');
    dato(b, 'Axil por codal', f1(x.N) + ' kN');
    dato(b, 'Resistencia a pandeo Nb,Rd', f1(x.NbRd) + ' kN');
    dato(b, 'Esbeltez reducida · χ', f2(x.lambdaBarra) + ' · ' + f2(x.chi));
    dato(b, 'Acero', f1(x.kgm) + ' kg por metro de muro'
      + (x.kgTot ? ' · ' + f2(x.kgTot / 1000) + ' t en total' : ''));
  });
  K.avisos.forEach(a => {
    const d = document.createElement('div');
    d.className = 'aviso'; d.textContent = a;
    b.appendChild(d);
  });
}

/* Los tirantes: lo que hay que perforar y en qué terreno agarra el bulbo. */
function bloqueTirantes(p, T, K) {
  seccion(p, T.lista.length > 1 ? 'Los tirantes' : 'El tirante', T.cumple);
  const b = cuerpo(p);
  T.lista.forEach((x, i) => {
    if (T.lista.length > 1) {
      const h = document.createElement('h3');
      h.textContent = 'Tirante ' + (i + 1) + ' · z ' + f2(x.z) + ' m';
      h.style.marginTop = i ? '12px' : '2px';
      b.appendChild(h);
    }
    dato(b, 'Esfuerzo por tirante', f1(x.N) + ' kN', true);
    dato(b, 'Inclinación adoptada', f1(x.beta) + '°'
      + (x.recomendado !== x.beta ? ' · más económica ' + x.recomendado + '°' : ''));
    dato(b, 'Separación horizontal', f2(x.sh) + ' m');
    dato(b, 'Longitud libre', f2(x.Lw) + ' m');
    dato(b, 'Longitud de bulbo', f2(x.Lb) + ' m', true);
    dato(b, 'Longitud total', f2(x.Ltot) + ' m');
    dato(b, 'Bulbo entre', f2(x.z1) + ' y ' + f2(x.z2) + ' m de profundidad');
    dato(b, 'Terreno del bulbo', x.capas.join(', ') || '—');
    dato(b, 'Rozamiento τ adoptado', f0(x.tau) + ' kPa');
    dato(b, 'Arrancamiento Ra,d', f1(x.Rd) + ' kN');
    dato(b, 'Tendón', x.nCord + (x.nCord > 1 ? ' cordones' : ' cordón')
      + ' de 0,6" · ' + f0(x.nCord * 140) + ' mm²');
  });
  dato(b, 'Carga vertical sobre la pantalla', f1(T.Nv) + ' kN/m');
  if (K) {
    dato(b, 'Conjunto anclado (Kranz)', 'FS = ' + f2(K.FS) + ' · exigido ' + f2(K.exigido), true);
  }
  T.lista.forEach((x, i) => x.avisos.forEach(a => {
    const d = document.createElement('div');
    d.className = 'aviso';
    d.textContent = (T.lista.length > 1 ? 'Tirante ' + (i + 1) + ': ' : '') + a;
    b.appendChild(d);
  }));
}

/* El anillo de coronación: la viga a flexión y compresión, los codales a pandeo. */
function bloqueFoso(p, F) {
  const vg = F.vigaElegida;
  const codalesOk = F.codales.every(c => c.pandeo && c.pandeo.cumple);
  seccion(p, 'El anillo de coronación', !!(vg && vg.cumple) && codalesOk);
  const b = cuerpo(p);
  dato(b, 'Recinto en planta', f2(F.B) + ' × ' + f2(F.L) + ' m · ' + f1(F.area) + ' m²');
  dato(b, 'Perímetro hincado', f2(F.perimetro) + ' m');
  dato(b, 'Carga de la pared sobre la viga', f1(F.q) + ' kN/m', true);
  if (vg) {
    dato(b, 'Viga de coronación', vg.viga.nom, true);
    dato(b, 'Momento de cálculo', f1(vg.peor.M) + ' kN·m');
    dato(b, 'Axil de cálculo', f1(Math.max(...F.lados.map(x => x.N))) + ' kN');
    dato(b, 'σ = M/Wy + N/A', f1(vg.s) + ' de ' + f1(vg.sadm) + ' MPa');
    dato(b, 'Aprovechamiento', Math.round(100 * vg.aprov) + ' %');
    dato(b, 'Acero del anillo', f2(F.acero) + ' t');
  }
  F.lados.forEach(l => dato(b, l.nombre + (l.conCodales ? ' · luz ' + f2(l.luz) + ' m' : ''),
    'M ' + f1(l.M) + ' kN·m · N ' + f1(l.N) + ' kN'));
  F.codales.forEach(c => dato(b,
    c.n + (c.n > 1 ? ' codales de ' : ' codal de ') + f2(c.longitud) + ' m'
      + (c.perfil ? ' · ' + c.perfil.nom : ''),
    'N ' + f1(c.N) + (c.pandeo ? ' de ' + f1(c.pandeo.NbRd) + ' kN' : ' kN')));
  if (F.aceroCodales > 0) dato(b, 'Acero de codales', f2(F.aceroCodales) + ' t');
}

/* Cabecera de bloque con su propio veredicto. */
function seccion(p, t, ok) {
  const h = document.createElement('div');
  h.className = 'seccion ' + (ok ? 'ok' : 'mal');
  const n = document.createElement('span');
  n.className = 'nombre'; n.textContent = t;
  const v = document.createElement('span');
  v.className = 'sello'; v.textContent = ok ? '✔ Cumple' : '✖ No cumple';
  h.append(n, v);
  p.appendChild(h);
  return h;
}

function cuerpo(p) {
  const d = document.createElement('div');
  d.className = 'bloque';
  p.appendChild(d);
  return d;
}

function comprobaciones(cont, lista) {
  if (!lista.length) return;
  const h = document.createElement('h3');
  h.textContent = 'Comprobaciones';
  h.style.marginTop = '10px';
  cont.appendChild(h);
  lista.forEach(x => {
    const d = document.createElement('div');
    d.className = 'comprob ' + (x.ok ? 'ok' : 'mal');
    const cab = document.createElement('div');
    cab.className = 'cab';
    const mk = document.createElement('span');
    mk.className = 'marca'; mk.textContent = x.ok ? '✔' : '✖';
    const cc = document.createElement('span');
    cc.className = 'c'; cc.textContent = x.c + (x.els ? ' (servicio)' : '');
    cab.append(mk, cc);
    const vv = document.createElement('div');
    vv.className = 'v';
    vv.textContent = x.v + (x.e && x.e !== '—' ? ' · exigido ' + x.e : '');
    d.append(cab, vv);
    cont.appendChild(d);
  });
}

function dato(cont, etiqueta, valor, grande) {
  const d = document.createElement('div');
  d.className = 'dato' + (grande ? ' grande' : '');
  const s = document.createElement('span');
  s.textContent = etiqueta;
  const b = document.createElement('b');
  b.textContent = valor;
  d.append(s, b);
  cont.appendChild(d);
  return d;
}

/* ============================================================
   Ciclo de cálculo
   ------------------------------------------------------------
   Al teclear solo se redibuja la sección y el resultado queda
   marcado como caducado: el cálculo lo lanza el usuario.
   ============================================================ */
let pendiente = null;

function alCambiar() {
  S.caducado = true;
  clearTimeout(pendiente);
  pendiente = setTimeout(() => {
    pintarVista();
    $('#nombreObra').textContent = S.m.obra.obra || 'Proyecto sin título';
    pintarResultados();
    pintarBotonCalcular();
  }, 120);
}

function hacerCalculo() {
  clearTimeout(pendiente);
  S.errores = validar(S.m);
  if (!S.errores.length) {
    try {
      if (esFoso()) {
        S.F = calcularFoso(S.m);
        S.R = S.F.pared || null;
        if (!S.F.ok && !S.R) S.errores = (S.F.avisos || []).slice();
      } else {
        S.F = null;
        S.R = calcular(S.m);
      }
    } catch (e) {
      S.R = null; S.F = null;
      S.errores = ['Error en el cálculo: ' + e.message];
    }
  } else {
    S.R = null; S.F = null;
  }
  S.caducado = false;
  pintarVista();
  pintarResultados();
  pintarBotonCalcular();
  if (S.paso === 'apoyos') pintarPaso();        // la tabla enseña las reacciones
  $('#nombreObra').textContent = S.m.obra.obra || 'Proyecto sin título';
}

function pintarBotonCalcular() {
  const b = $('#btCalcular');
  if (!b) return;
  b.classList.toggle('pendiente', S.caducado);
  b.textContent = S.caducado ? 'Calcular · F9' : 'Calculado';
  b.disabled = !S.caducado;
}

/* ============================================================
   Pasos e interfaz
   ============================================================ */
const vistasDe = () => (esFoso()
  ? [
      { id: 'planta',    t: 'Planta del foso' },
      { id: '3d',        t: 'Perspectiva 3D' },
      { id: 'seccion',   t: 'Sección transversal' },
      { id: 'esfuerzos', t: 'Esfuerzos y deformada' },
      { id: 'perfil',    t: 'Sección del perfil' },
      { id: 'informe',   t: 'Nota de cálculo' },
    ]
  : [
      { id: 'seccion',   t: 'Sección transversal' },
      { id: '3d',        t: 'Perspectiva 3D' },
      { id: 'esfuerzos', t: 'Esfuerzos y deformada' },
      { id: 'perfil',    t: 'Sección del perfil' },
      { id: 'informe',   t: 'Nota de cálculo' },
    ]);

function pintarPestanas() {
  const nav = $('#vistas');
  nav.textContent = '';
  vistasDe().forEach(v => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pestana' + (v.id === S.vista ? ' activa' : '');
    b.textContent = v.t;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', v.id === S.vista ? 'true' : 'false');
    b.onclick = () => { S.vista = v.id; pintarPestanas(); pintarVista(); };
    nav.appendChild(b);
  });
}

/* Cada vista se dibuja entera al mostrarse: no hay estado que mantener,
   salvo el punto de vista de la perspectiva del foso. */
function pintarVista() {
  const c = $('#lienzoContenido');
  if (!c) return;
  c.style.cursor = orbitable() ? 'grab' : '';
  c.style.touchAction = orbitable() ? 'none' : '';
  if (S.vista === 'planta') {
    c.innerHTML = vistaPlanta(S.F);
  } else if (S.vista === '3d') {
    c.innerHTML = esFoso() ? vistaFoso3D(S.F, S.m, S.cam) : vista3D(S.R, S.camMuro);
  } else if (S.vista === 'esfuerzos') {
    c.innerHTML = vistaEsfuerzos(S.R);
  } else if (S.vista === 'perfil') {
    c.innerHTML = vistaPerfil(S.R);
  } else if (S.vista === 'informe') {
    c.innerHTML = generarInforme(S.R, S.m, S.version, S.F);
  } else if (esFoso()) {
    c.innerHTML = seccionFoso(S.F, S.m);
  } else {
    c.innerHTML = '<svg id="seccion" viewBox="0 0 900 560" preserveAspectRatio="xMidYMid meet"></svg>';
    dibujarSeccion($('#seccion'), S.m, S.R);
  }
}

/* ============================================================
   Órbita de la perspectiva del foso
   ------------------------------------------------------------
   Girar es recalcular la lámina entera, así que se repinta una
   vez por fotograma como mucho. El corte en cuarto gira con la
   cámara, de modo que el terreno retirado es siempre el de
   delante y el hueco nunca queda tapado.
   ============================================================ */
const CAMARA0 = { az: 0.72, el: 0.62, zoom: 1 };
const CAMARA0_MURO = { az: null, alto: 1, zoom: 1 };
/* Las dos perspectivas se giran igual, pero no con los mismos mandos: el foso
   se mira desde arriba y admite picado; la pantalla se mira de frente y su
   cámara es nivelada, así que lo que sube y baja es el ojo, no la mirada.
   De ese modo las verticales siguen verticales, que es como se pidió. */
const orbitable = () => S.vista === '3d'
  && (esFoso() ? !!(S.F && S.F.ok) : !!(S.R && S.R.gob));

let repintando = false;
function repintarPerspectiva() {
  if (repintando) return;
  repintando = true;
  requestAnimationFrame(() => {
    repintando = false;
    if (!orbitable()) return;
    $('#lienzoContenido').innerHTML = esFoso()
      ? vistaFoso3D(S.F, S.m, S.cam)
      : vista3D(S.R, S.camMuro);
  });
}

/* El acimut de partida de la pantalla no es fijo: con tirantes la vista
   arranca girada al trasdós. Hasta que se toca, se deja en null para que lo
   decida el dibujo; al girar hay que partir de ese mismo valor. */
const arranqueMuro = () => (S.R && S.R.tirantes && S.R.tirantes.lista.length ? 0.95 : 0.60);

function montarOrbita() {
  const c = $('#lienzoContenido');
  if (!c) return;
  let gira = false, ux = 0, uy = 0;

  c.addEventListener('pointerdown', e => {
    if (!orbitable() || e.button !== 0) return;
    gira = true; ux = e.clientX; uy = e.clientY;
    try { c.setPointerCapture(e.pointerId); } catch { /* ratón sin captura */ }
    c.style.cursor = 'grabbing';
  });
  c.addEventListener('pointermove', e => {
    if (!gira) return;
    const dx = e.clientX - ux, dy = e.clientY - uy;
    if (esFoso()) {
      S.cam.az += dx * 0.008;
      S.cam.el = Math.min(Math.max(S.cam.el + dy * 0.006, 0.10), 1.42);
    } else {
      const K = S.camMuro;
      K.az = (K.az === null ? arranqueMuro() : K.az) + dx * 0.008;
      K.alto = Math.min(Math.max(K.alto + dy * 0.004, 0.15), 3);
    }
    ux = e.clientX; uy = e.clientY;
    repintarPerspectiva();
  });
  const soltar = e => {
    if (!gira) return;
    gira = false;
    try { c.releasePointerCapture(e.pointerId); } catch { /* ya liberado */ }
    c.style.cursor = orbitable() ? 'grab' : '';
  };
  c.addEventListener('pointerup', soltar);
  c.addEventListener('pointercancel', soltar);

  c.addEventListener('wheel', e => {
    if (!orbitable()) return;
    e.preventDefault();
    const K = esFoso() ? S.cam : S.camMuro;
    K.zoom = Math.min(Math.max(K.zoom * Math.exp(-e.deltaY * 0.0012), 0.35), 4);
    repintarPerspectiva();
  }, { passive: false });

  c.addEventListener('dblclick', () => {
    if (!orbitable()) return;
    if (esFoso()) S.cam = { ...CAMARA0 };
    else S.camMuro = { ...CAMARA0_MURO };
    repintarPerspectiva();
  });
}

function pintarRail() {
  const nav = $('#pasos');
  nav.textContent = '';
  pasosDe().forEach(p => {
    const b = document.createElement('button');
    b.className = p.id === S.paso ? 'activo' : '';
    const n = document.createElement('span');
    n.className = 'n'; n.textContent = p.n;
    b.append(n, document.createTextNode(p.t));
    b.onclick = () => { S.paso = p.id; pintarRail(); pintarPaso(); };
    nav.appendChild(b);
  });
}

function pintarPaso() {
  const c = $('#entrada');
  c.textContent = '';
  (pasosDe().find(p => p.id === S.paso) || pasosDe()[0]).pinta(c);
}

/* Para imprimir se cambia a la nota de cálculo y se oculta todo lo demás:
   printToPDF captura la ventana entera, así que la página ha de ser el informe. */
async function exportarPDF() {
  if (S.caducado || !S.R) hacerCalculo();
  const vistaPrevia = S.vista;
  S.vista = 'informe';
  pintarPestanas(); pintarVista();
  document.body.classList.add('imprimiendo');
  await new Promise(r => setTimeout(r, 350));
  try { await window.hinca.pdf((S.m.obra.nnc || 'nota-de-calculo') + '.pdf'); }
  finally {
    document.body.classList.remove('imprimiendo');
    S.vista = vistaPrevia;
    pintarPestanas(); pintarVista();
  }
}

/* Reconocer un estudio escaneado lleva su tiempo —una página por segundo,
   más o menos—, así que mientras tanto hay que decir en qué va. */
function avisoLectura(p) {
  let caja = $('#avisoLectura');
  if (!p) { if (caja) caja.remove(); return; }
  if (!caja) {
    caja = document.createElement('div');
    caja.id = 'avisoLectura';
    caja.className = 'modal-fondo';
    caja.innerHTML = '<div class="modal estrecho"><h2>Leyendo el estudio</h2>'
      + '<p class="ayuda" id="avisoLecturaTexto"></p></div>';
    document.body.appendChild(caja);
  }
  const verbo = p.fase === 'pintando' ? 'Pintando la página' : 'Reconociendo el texto de la página';
  $('#avisoLecturaTexto').textContent = `${verbo} ${p.n} de ${p.total}…`;
}

/* El estudio geotécnico se lee, se revisa y solo entonces entra en el
   proyecto: nada de volcar en silencio lo que diga un PDF. */
async function importarGeotecnico() {
  let origen = null;
  try { origen = await window.hinca.geotecnico(); }
  catch (e) { alert('No se ha podido abrir el estudio: ' + e.message); return; }
  finally { avisoLectura(null); }
  if (!origen) return;
  const r = await abrirImportador(origen);
  const aceptados = Array.isArray(r) ? r : (r && r.estratos);
  if (!aceptados || !aceptados.length) return;
  S.m.estratos = aceptados;
  /* El nivel freático, si el usuario lo dejó marcado. En el intradós el agua
     queda por debajo del fondo lo que le falte al nivel para llegar a él. */
  if (r && r.freatico) {
    if (r.freatico.ninguno) S.m.agua.nfT = Math.max(50, S.m.agua.nfT || 0);
    else if (isFinite(r.freatico.v)) {
      S.m.agua.nfT = Math.round(r.freatico.v * 100) / 100;
      S.m.agua.nfI = Math.max(0, Math.round((r.freatico.v - (+S.m.geom.H || 0)) * 100) / 100);
    }
  }
  marcarSucio();
  pintarPaso();
  hacerCalculo();
}

function marcarSucio() {
  S.sucio = true;
  $('#estadoArchivo').textContent = (S.ruta ? S.ruta : 'Sin guardar') + ' •';
  alCambiar();                       // el resultado deja de valer hasta recalcular
}

/* ============================================================
   Archivo
   ============================================================ */
const serializar = () => JSON.stringify({ ...S.m, esquema: ESQUEMA }, null, 2);

async function guardar(comoNuevo) {
  const r = await window.hinca.guardar(serializar(), comoNuevo);
  if (!r) return;
  S.ruta = r.ruta; S.sucio = false;
  $('#estadoArchivo').textContent = r.ruta;
}

function cargarTexto(texto, ruta) {
  try {
    S.m = migrar(JSON.parse(texto));
    S.ruta = ruta || null;
    S.sucio = false;
    $('#estadoArchivo').textContent = ruta || 'Sin guardar';
    ajustarModo();
    hacerCalculo();
  } catch (e) {
    alert('No se ha podido abrir el proyecto:\n' + e.message);
  }
}

async function abrir() {
  const r = await window.hinca.abrir();
  if (r) cargarTexto(r.datos, r.ruta);
}

/* ============================================================
   Catálogos
   ============================================================ */
async function cargarLosCatalogos() {
  const info = await window.hinca.catalogos();
  const { avisos } = cargarCatalogos(info.catalogos);
  S.avisos = [...(info.avisos || []), ...avisos];
  const propios = ORIGENES.filter(o => o.usuario).length;
  $('#estadoCatalogos').textContent =
    `${PERFILES.length} tablestacas · ${CARRILES.length} carriles · `
    + `${HINCADOS.length} perfiles · ${SUELOS.length} suelos`
    + (propios ? ` · ${propios} catálogo${propios > 1 ? 's' : ''} propio${propios > 1 ? 's' : ''}` : '');
  if (S.avisos.length) console.warn('Catálogos:', S.avisos);
}

/* ============================================================
   Arranque
   ============================================================ */
async function arrancar() {
  S.version = await window.hinca.version();
  $('#version').textContent = 'v' + S.version;
  await cargarLosCatalogos();

  S.m = modeloPorDefecto();
  pintarPestanas();
  pintarRail();
  pintarPaso();
  montarOrbita();

  $('#btCalcular').addEventListener('click', hacerCalculo);
  document.addEventListener('keydown', e => {
    if (e.key === 'F9') { e.preventDefault(); hacerCalculo(); }
  });

  const ini = await window.hinca.proyectoInicial();
  if (ini) cargarTexto(ini.datos, ini.ruta);
  else hacerCalculo();

  window.hinca.onAbrirProyecto(p => cargarTexto(p.datos, p.ruta));
  window.hinca.onGeoProgreso(p => avisoLectura(p));
  window.hinca.onMenu(async acc => {
    switch (acc) {
      case 'nuevo':
        S.m = modeloPorDefecto(); S.ruta = null; S.sucio = false;
        $('#estadoArchivo').textContent = 'Sin guardar';
        ajustarModo(); hacerCalculo();
        break;
      case 'calcular': hacerCalculo(); break;
      case 'abrir': await abrir(); break;
      case 'geotecnico': await importarGeotecnico(); break;
      case 'guardar': await guardar(false); break;
      case 'guardarComo': await guardar(true); break;
      case 'pdf': await exportarPDF(); break;
      case 'recargarCatalogos':
        await cargarLosCatalogos(); pintarPaso(); hacerCalculo();
        break;
    }
  });
}

arrancar();
