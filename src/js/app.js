/* ============================================================
   HINCA Suite · Controlador de la interfaz
   ============================================================ */
import { cargarCatalogos, PERFILES, CARRILES, SUELOS, ACEROS, ORIGENES } from './core/catalogos.js';
import { modeloPorDefecto, migrar, validar, ESQUEMA } from './core/proyecto.js';
import { calcular } from './core/calculo.js';
import { dibujarSeccion } from './ui/dibujo.js';

const $ = s => document.querySelector(s);
const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));

const S = {
  m: null,          // modelo del proyecto
  R: null,          // último resultado válido
  errores: [],
  avisos: [],
  paso: 'proyecto',
  sucio: false,
  ruta: null,
};

/* ============================================================
   Pasos, al estilo del raíl lateral de GEO5
   ============================================================ */
const PASOS = [
  { id: 'proyecto',  n: 1, t: 'Obra',        pinta: pasoObra },
  { id: 'geometria', n: 2, t: 'Geometría',   pinta: pasoGeometria },
  { id: 'terreno',   n: 3, t: 'Terreno',     pinta: pasoTerreno },
  { id: 'agua',      n: 4, t: 'Agua',        pinta: pasoAgua },
  { id: 'cargas',    n: 5, t: 'Cargas',      pinta: pasoCargas },
  { id: 'apoyos',    n: 6, t: 'Codales y tirantes', pinta: pasoApoyos },
  { id: 'material',  n: 7, t: 'Material',    pinta: pasoMaterial },
  { id: 'normativa', n: 8, t: 'Criterios',   pinta: pasoNormativa },
];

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
    ctrl.value = obj[clave] ?? '';
  }
  ctrl.addEventListener('input', () => {
    let v = ctrl.value;
    if (o.tipo === 'number') v = v === '' ? null : +v;
    else if (o.numerico) v = v === '' ? null : +v;
    obj[clave] = o.texto === false ? v : (o.tipo === 'number' || o.numerico ? v : ctrl.value);
    marcarSucio();
    recalcular();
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
  i.addEventListener('change', () => { obj[clave] = i.checked; marcarSucio(); recalcular(); });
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
    marcarSucio(); pintarPaso(); recalcular();
  };
  añadir.append(sel, bt);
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
        marcarSucio(); recalcular();
      });
      td.appendChild(ctrl);
      tr.appendChild(td);
    });
    const tdx = document.createElement('td');
    const x = document.createElement('button');
    x.className = 'quitar'; x.textContent = '×'; x.title = 'Quitar estrato';
    x.onclick = () => { S.m.estratos.splice(i, 1); marcarSucio(); pintarPaso(); recalcular(); };
    tdx.appendChild(x); tr.appendChild(tdx);
    tb.appendChild(tr);
  });
  tab.appendChild(tb);
  c.appendChild(tab);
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
    marcarSucio(); pintarPaso(); recalcular();
  };
  c.appendChild(bt);

  if (!S.m.geom.apoyos.length) {
    const p = document.createElement('p');
    p.className = 'ayuda';
    p.textContent = 'Sin apoyos: la pantalla trabaja en voladizo.';
    c.appendChild(p);
    return;
  }

  const tab = document.createElement('table');
  tab.className = 'datos';
  tab.innerHTML = '<thead><tr><th style="width:70px">Nivel</th>'
    + '<th style="width:120px">Cota z (m)</th><th style="width:170px">Tipo</th>'
    + '<th style="width:160px">Rigidez k (kN/m/m)</th>'
    + '<th>Reacción de cálculo</th><th style="width:34px"></th></tr></thead>';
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
    iz.addEventListener('input', () => { a.z = iz.value === '' ? null : +iz.value; marcarSucio(); recalcular(); });
    tdZ.appendChild(iz); tr.appendChild(tdZ);

    const tdT = document.createElement('td');
    const st = document.createElement('select');
    [['codal', 'Codal / viga riostra'], ['anclaje', 'Tirante o anclaje']].forEach(([v, t]) => {
      const op = document.createElement('option');
      op.value = v; op.textContent = t;
      if (a.tipo === v) op.selected = true;
      st.appendChild(op);
    });
    st.addEventListener('input', () => { a.tipo = st.value; marcarSucio(); recalcular(); });
    tdT.appendChild(st); tr.appendChild(tdT);

    const tdK = document.createElement('td');
    const ik = document.createElement('input');
    ik.type = 'number'; ik.step = '10000'; ik.value = a.k;
    ik.addEventListener('input', () => { a.k = ik.value === '' ? null : +ik.value; marcarSucio(); recalcular(); });
    tdK.appendChild(ik); tr.appendChild(tdK);

    const tdR = document.createElement('td');
    const ap = S.R && S.R.apoyosProyecto && S.R.apoyosProyecto[i];
    tdR.textContent = ap ? `${f1(ap.R)} kN/m` : '—';
    tdR.style.cssText = 'padding-left:8px;font-variant-numeric:tabular-nums';
    tr.appendChild(tdR);

    const tdX = document.createElement('td');
    const x = document.createElement('button');
    x.className = 'quitar'; x.textContent = '×'; x.title = 'Quitar apoyo';
    x.onclick = () => { S.m.geom.apoyos.splice(i, 1); marcarSucio(); pintarPaso(); recalcular(); };
    tdX.appendChild(x); tr.appendChild(tdX);

    tb.appendChild(tr);
  });
  tab.appendChild(tb);
  c.appendChild(tab);
}

function pasoMaterial(c) {
  titulo(c, 'Material a hincar');
  const r = rejilla(c);
  const a = S.m.acero;

  campo(r, 'Grado de acero', a, 'fyT', { numerico: true,
    opciones: ACEROS.map(x => [x.fy, x.nom]) });
  campo(r, 'Coef. del material γM', a, 'gM', { tipo: 'number', paso: '0.05' });

  const propios = PERFILES.filter(t => t.propio), otros = PERFILES.filter(t => !t.propio);
  const selPerfil = document.createElement('select');
  const grupo = (etiqueta, lista) => {
    if (!lista.length) return;
    const g = document.createElement('optgroup');
    g.label = etiqueta;
    lista.forEach(t => {
      const op = document.createElement('option');
      op.value = t.nom;
      op.textContent = `${t.nom} · W ${t.W} cm³/m`;
      if (a.perfil === t.nom) op.selected = true;
      g.appendChild(op);
    });
    selPerfil.appendChild(g);
  };
  const opAuto = document.createElement('option');
  opAuto.value = ''; opAuto.textContent = 'Automático · la más ligera que cumple';
  if (!a.perfil) opAuto.selected = true;
  selPerfil.appendChild(opAuto);
  grupo('Catálogo propio', propios);
  grupo('Catálogo general', otros);
  selPerfil.addEventListener('input', () => {
    a.perfil = selPerfil.value || null; marcarSucio(); recalcular();
  });
  const lp = document.createElement('label');
  lp.className = 'campo ancho';
  const spp = document.createElement('span');
  spp.textContent = 'Tablestaca';
  lp.append(spp, selPerfil);
  r.appendChild(lp);

  const selCarril = document.createElement('select');
  const opAutoC = document.createElement('option');
  opAutoC.value = ''; opAutoC.textContent = 'Comparar todos · el más ligero';
  if (!a.carril) opAutoC.selected = true;
  selCarril.appendChild(opAutoC);
  CARRILES.forEach(x => {
    const op = document.createElement('option');
    op.value = x.nom; op.textContent = x.nom;
    if (a.carril === x.nom) op.selected = true;
    selCarril.appendChild(op);
  });
  selCarril.addEventListener('input', () => {
    a.carril = selCarril.value || null; marcarSucio(); recalcular();
  });
  const lc = document.createElement('label');
  lc.className = 'campo ancho';
  const spc = document.createElement('span');
  spc.textContent = 'Carril';
  lc.append(spc, selCarril);
  r.appendChild(lc);

  campo(r, 'Separación máxima entre carriles (m)', a, 'sMax', { tipo: 'number', paso: '0.1' });
  campo(r, 'Entibación entre carriles', a, 'sigEnt', { numerico: true, opciones: [
    [10, 'Madera C24 (σ 10 MPa)'], [160, 'Chapa de acero (σ 160 MPa)'],
  ]});

  const d = document.createElement('div');
  d.style.cssText = 'display:flex;gap:18px;flex-wrap:wrap;margin-top:10px';
  casilla(d, 'Limitar la elección automática al catálogo propio', S.m.acero, 'soloSBH');
  c.appendChild(d);
}

function pasoNormativa(c) {
  titulo(c, 'Criterios de comprobación');
  const r = rejilla(c);
  const n = S.m.normativa;
  campo(r, 'Marco', n, 'marco', { ancho: true, opciones: [
    ['cte', 'CTE DB SE-C, tabla 2.1'], ['man', 'Criterios del redactor'],
  ]});
  campo(r, 'Situación', n, 'situa', { opciones: [
    ['pt', 'Persistente o transitoria'], ['ex', 'Extraordinaria'],
  ]});
  campo(r, 'Coef. sobre el pasivo', n, 'pas', { tipo: 'number', paso: '0.01' });
  campo(r, 'Estabilidad global ≥', n, 'glo', { tipo: 'number', paso: '0.1' });
  campo(r, 'Sifonamiento ≥', n, 'sif', { tipo: 'number', paso: '0.1' });
  campo(r, 'Fondo de excavación ≥', n, 'fon', { tipo: 'number', paso: '0.1' });
  campo(r, 'Desplazamiento máx. (% de H)', n, 'des', { tipo: 'number', paso: '0.1' });
  const d = document.createElement('div');
  d.style.marginTop = '10px';
  casilla(d, 'Hay edificios o servicios sensibles próximos', n, 'sensibles');
  c.appendChild(d);
}

/* ============================================================
   Panel de resultados
   ============================================================ */
function pintarResultados() {
  const p = $('#panelResultados');
  p.textContent = '';

  if (S.errores.length) {
    const d = document.createElement('div');
    d.className = 'error-lista';
    d.innerHTML = '<b>Faltan datos o hay incoherencias:</b>';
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
  if (!R || !R.gob) {
    const d = document.createElement('div');
    d.className = 'aviso';
    d.textContent = 'No se ha encontrado una solución de equilibrio con estos datos. '
      + 'Prueba a añadir un apoyo, reducir la altura o mejorar el terreno de empotramiento.';
    p.appendChild(d);
    return;
  }

  const dic = R.dic;
  /* La resistencia (ELU) manda en el veredicto; el servicio se señala aparte para
     que un desplazamiento alto no se confunda con un fallo resistente, ni se pierda. */
  const estado = !dic.todo ? 'mal' : (dic.serv ? 'ok' : 'aviso');
  const vered = document.createElement('div');
  vered.className = 'veredicto ' + estado;
  const icono = { ok: '✔', aviso: '!', mal: '✖' }[estado];
  const leyenda = { ok: 'Cumple las comprobaciones',
                    aviso: 'Cumple en resistencia · revisar servicio',
                    mal: 'No cumple' }[estado];
  vered.innerHTML = `<span class="icono">${icono}</span><span>${leyenda}</span>`;
  p.appendChild(vered);

  /* --- lo esencial --- */
  const b1 = bloque(p, 'Solución');
  dato(b1, 'Profundidad de hinca D', `${f2(R.gob.tab.D)} m`, true);
  dato(b1, 'Longitud total', `${f2(+S.m.geom.H + R.gob.tab.D)} m`);
  if (R.gob.tab.perfil) {
    dato(b1, 'Tablestaca', R.gob.tab.perfil.nom);
    dato(b1, 'Peso', `${f1(R.gob.tab.perfil.peso)} kg/m²`);
  }
  if (R.mejorCarril) {
    dato(b1, 'Carril', R.mejorCarril.c.nom);
    dato(b1, 'Separación entre carriles', `${f2(R.mejorCarril.s)} m`);
    dato(b1, 'Longitud por carril', `${f2(R.mejorCarril.L)} m`);
  }

  /* --- esfuerzos --- */
  const b2 = bloque(p, 'Esfuerzos y movimientos');
  dato(b2, 'Momento máximo', `${f1(R.gob.tab.E.Mmax)} kN·m/m`);
  dato(b2, 'Momento admisible', `${f1(R.gob.tab.cap.M)} kN·m/m`
    + (R.gob.tab.cap.catalogo ? ' (catálogo)' : ' (W·fy/γM)'));
  if (R.desp) dato(b2, 'Movimiento en cabeza', `${f1(R.desp.vHead)} mm`);
  if (R.glob) dato(b2, 'Estabilidad global', `FS = ${f2(R.glob.crit.FS)}`);

  /* --- apoyos --- */
  if (R.apoyosProyecto && R.apoyosProyecto.length) {
    const b3 = bloque(p, 'Reacciones de apoyo');
    R.apoyosProyecto.forEach((a, i) => dato(b3,
      `${a.tipo === 'anclaje' ? 'Tirante' : 'Codal'} ${i + 1} · z ${f2(a.z)} m`,
      `${f1(a.R)} kN/m`));
  }

  /* --- comprobaciones --- */
  const b4 = bloque(p, 'Comprobaciones');
  dic.R.forEach(x => {
    const d = document.createElement('div');
    d.className = 'comprob ' + (x.ok ? 'ok' : 'mal');
    const cab = document.createElement('div');
    cab.className = 'cab';
    const mk = document.createElement('span');
    mk.className = 'marca'; mk.textContent = x.ok ? '✔' : '✖';
    const cc = document.createElement('span');
    cc.className = 'c'; cc.textContent = x.c;
    cab.append(mk, cc);
    const vv = document.createElement('div');
    vv.className = 'v';
    vv.textContent = `${x.v}${x.e && x.e !== '—' ? ' · exigido ' + x.e : ''}`;
    d.append(cab, vv);
    b4.appendChild(d);
  });

  /* --- avisos del cálculo --- */
  (R.avisos || []).forEach(a => {
    const d = document.createElement('div');
    d.className = 'aviso';
    d.textContent = a;
    p.appendChild(d);
  });
}

function bloque(p, t) {
  const d = document.createElement('div');
  d.className = 'bloque';
  const h = document.createElement('h3');
  h.textContent = t;
  d.appendChild(h);
  p.appendChild(d);
  return d;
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
   ============================================================ */
let pendiente = null;
function recalcular() {
  clearTimeout(pendiente);
  pendiente = setTimeout(hacerCalculo, 120);
}

function hacerCalculo() {
  S.errores = validar(S.m);
  if (!S.errores.length) {
    try { S.R = calcular(S.m); }
    catch (e) { S.R = null; S.errores = ['Error en el cálculo: ' + e.message]; }
  } else {
    S.R = null;
  }
  dibujarSeccion($('#seccion'), S.m, S.R);
  pintarResultados();
  $('#nombreObra').textContent = S.m.obra.obra || 'Proyecto sin título';
}

/* ============================================================
   Pasos e interfaz
   ============================================================ */
function pintarRail() {
  const nav = $('#pasos');
  nav.textContent = '';
  PASOS.forEach(p => {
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
  (PASOS.find(p => p.id === S.paso) || PASOS[0]).pinta(c);
}

function marcarSucio() {
  S.sucio = true;
  $('#estadoArchivo').textContent = (S.ruta ? S.ruta : 'Sin guardar') + ' •';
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
    pintarPaso();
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
    `${PERFILES.length} tablestacas · ${CARRILES.length} carriles · ${SUELOS.length} suelos`
    + (propios ? ` · ${propios} catálogo${propios > 1 ? 's' : ''} propio${propios > 1 ? 's' : ''}` : '');
  if (S.avisos.length) console.warn('Catálogos:', S.avisos);
}

/* ============================================================
   Arranque
   ============================================================ */
async function arrancar() {
  $('#version').textContent = 'v' + await window.hinca.version();
  await cargarLosCatalogos();

  S.m = modeloPorDefecto();
  pintarRail();
  pintarPaso();

  const ini = await window.hinca.proyectoInicial();
  if (ini) cargarTexto(ini.datos, ini.ruta);
  else hacerCalculo();

  window.hinca.onAbrirProyecto(p => cargarTexto(p.datos, p.ruta));
  window.hinca.onMenu(async acc => {
    switch (acc) {
      case 'nuevo':
        S.m = modeloPorDefecto(); S.ruta = null; S.sucio = false;
        $('#estadoArchivo').textContent = 'Sin guardar';
        pintarPaso(); hacerCalculo();
        break;
      case 'abrir': await abrir(); break;
      case 'guardar': await guardar(false); break;
      case 'guardarComo': await guardar(true); break;
      case 'pdf': await window.hinca.pdf((S.m.obra.nnc || 'nota-de-calculo') + '.pdf'); break;
      case 'recargarCatalogos':
        await cargarLosCatalogos(); pintarPaso(); hacerCalculo();
        break;
    }
  });
}

arrancar();
