/* ============================================================
   HINCA Suite · Módulo 1 · Hinca de muros pantalla
   ------------------------------------------------------------
   Tablestacas, carriles y perfiles hincados: pantalla corrida o
   foso de perímetro cerrado. Es la aplicación de siempre, puesta
   como un módulo más del conjunto: sus pasos, sus vistas y su
   panel de resultados. Lo común —el ciclo de cálculo, los campos
   del formulario, los archivos— vive en ui/comun.js.
   ============================================================ */
import { PERFILES, CARRILES, HINCADOS, SUELOS, ACEROS, VIGAS, CELOSIAS } from '../core/catalogos.js';
import { modeloPorDefecto, migrar, validar, ESQUEMA } from '../core/proyecto.js';
import { calcular, exigencias, motivoAlargada, explicaAlargada } from '../core/calculo.js';
import { calcularFoso, CODAL_CELOSIA, describirPunto } from '../core/foso.js';
import { filasMedicion } from '../core/medicion.js';
import { dibujarSeccion } from '../ui/dibujo.js';
import { vista3D } from '../ui/vista3d.js';
import { vistaPerfil } from '../ui/vistaperfil.js';
import { vistaEsfuerzos } from '../ui/esfuerzos.js';
import { circuloPantalla } from '../ui/circulo.js';
import { generarInforme, hoja } from '../ui/informe.js';
import { paginarInforme } from '../ui/paginar.js';
import { hojasPlanosCelosia } from '../ui/celosiaplano.js';
import { vistaPlanta, vistaFoso3D, seccionFoso } from '../ui/fosovista.js';
import { montarOrbitaRaton, selectorTerreno } from '../ui/escena3d.js';
import { S, $, f0, f1, f2, campo, casilla, rejilla, titulo, subtitulo, envolver, ayuda,
         seccion, cuerpo, comprobaciones, dato, marcarSucio, alCambiar, pintarPaso,
         ajustarModo, campoLogo } from '../ui/comun.js';
import { tablaEstratos } from '../ui/estratos.js';
import { selectorFormaTerreno } from '../ui/formasterreno.js';
import { abajo, arriba, pareja } from '../core/formato.js';
import { TOL } from '../core/tolerancia.js';                 // V13: solo el error numérico
import { exportarBulbo, leerEnlaceBulbo, aplicarEnlaceBulbo, quitarEnlaceBulbo, conBulbo as estratoConBulbo } from '../core/bulboenlace.js';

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
      { id: 'verif',     t: 'Verificación', pinta: pasoVerificacion },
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
      { id: 'verif',     t: 'Verificación', pinta: pasoVerificacion },
      { id: 'normativa', t: 'Criterios',   pinta: pasoNormativa },
    ]).map((p, i) => ({ ...p, n: i + 1 }));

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
  campoLogo(r, o);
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
  selectorFormaTerreno(c, S.m.geom, {
    notaTalud: 'Talud indefinido: empuje de Coulomb con el ángulo β del terreno. H se mide desde la coronación de la pantalla.',
    notaBandas: 'El terreno por encima de la coronación se reparte como bandas de sobrecarga (método de GEO5, ČSN 73 0037) '
      + 'y pesa en la estabilidad global. H se mide desde la coronación de la pantalla.',
  });
}


function pasoTerreno(c) {
  tablaEstratos(c);
}

function pasoAgua(c) {
  titulo(c, 'Niveles freáticos',
    'Profundidad del agua medida desde la coronación en el trasdós y desde el fondo en el intradós.');
  const d0 = document.createElement('div');
  d0.style.marginBottom = '10px';
  casilla(d0, 'Sin nivel freático · no se considera el agua', S.m.agua, 'sinAgua');
  d0.querySelector('input').addEventListener('change', () => pintarPaso());
  c.appendChild(d0);
  if (S.m.agua.sinAgua) {
    ayuda(c, 'El agua queda fuera del cálculo: sin presiones de agua en el trasdós ni en el intradós, sin '
      + 'sifonamiento y sin nivel freático en los dibujos. Los niveles escritos se guardan por si se vuelve a marcar.');
    return;
  }
  const r = rejilla(c);
  campo(r, 'Nivel freático en trasdós (m)', S.m.agua, 'nfT', { tipo: 'number', paso: '0.1' });
  campo(r, 'Agua bajo el fondo, intradós (m)', S.m.agua, 'nfI', { tipo: 'number', paso: '0.1' });
  if (S.m.agua.sif === undefined) S.m.agua.sif = true;
  const d = document.createElement('div');
  d.style.marginTop = '10px';
  casilla(d, 'Tener en cuenta el sifonamiento', S.m.agua, 'sif');
  c.appendChild(d);
}

function pasoCargas(c) {
  titulo(c, 'Cargas en el trasdós');
  const r = rejilla(c);
  campo(r, 'Sobrecarga uniforme q (kPa)', S.m.cargas, 'q', { tipo: 'number', paso: '1' });
  const d = document.createElement('div');
  d.style.cssText = 'display:flex;gap:18px;flex-wrap:wrap;margin-top:10px';
  casilla(d, 'Empuje activo mínimo en cohesivos (0,25·σv)', S.m.hip, 'optMin');
  casilla(d, 'Grieta de tracción rellena de agua', S.m.hip, 'optGrieta');
  casilla(d, 'Obra provisional de corta duración (cohesivos: solo corto plazo)', S.m.hip, 'cortaDuracion');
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

  /* Lo que cuelga de los apoyos: la viga de atado que los reparte, los codales
     como piezas y el anclaje de los tirantes en el terreno. Estaba, por error,
     en el paso del terreno. */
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
      campo(r4, 'Hueco entre los dos perfiles con tirantes (mm)', V, 'hueco', { tipo: 'number', paso: '10',
        marcador: 'Automático · Ø perforación + 20 mm' });
      const n3 = document.createElement('p');
      n3.className = 'ayuda';
      n3.textContent = 'Recoge la reacción repartida del muro y la lleva a cada codal o '
        + 'tirante. Se calcula como viga continua sobre ellos en toda la pantalla, con vuelos en los extremos, y se tumba con '
        + 'el alma horizontal porque el empuje es horizontal: así flecta sobre su eje fuerte. '
        + 'Con tirantes son dos perfiles iguales, uno encima del otro, con un hueco entre ellos '
        + 'por donde pasa el tendón; el tirante se tesa contra una chapa de anclaje apoyada en los dos.';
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
    if (A2 && A2.usar && A2.niveles.length) {
      const g = document.createElement('div');
      g.className = 'resumen-marco';
      const b = document.createElement('b');
      b.textContent = 'Lo que resulta';
      g.appendChild(b);
      const dl = document.createElement('dl');
      A2.niveles.forEach((x, i) => {                 // GT2-23: con su número real
        const dt = document.createElement('dt');
        dt.textContent = 'Nivel ' + (i + 1) + ' · z ' + f2(x.z) + ' m';
        const dd = document.createElement('dd');
        if (x.nula) { dd.textContent = 'Sin solución: ' + (x.motivo || 'no se ha podido dimensionar'); dd.className = 'mal'; dl.append(dt, dd); return; }
        dd.textContent = x.viga.nom + (x.pareja ? ' con hueco de ' + x.hueco + ' mm' : '') + ' · M ' + f1(x.M) + ' kN·m con ' + f2(x.s)
          + ' m entre apoyos · ' + f1(x.kgm) + ' kg/m de muro'
          + (x.chapa ? ' · chapa ' + x.chapa.a + '×' + x.chapa.a + '×' + x.chapa.t + ' mm por tirante' : '');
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
    if (K2 && K2.niveles.length) {
      const g = document.createElement('div');
      g.className = 'resumen-marco';
      const b = document.createElement('b');
      b.textContent = 'Lo que hace falta';
      g.appendChild(b);
      const dl = document.createElement('dl');
      K2.niveles.forEach((x, i) => {                 // GT2-22: con su número real
        const dt = document.createElement('dt');
        dt.textContent = 'Nivel ' + (i + 1) + ' · z ' + f2(x.z) + ' m';
        const dd = document.createElement('dd');
        if (x.nula) { dd.textContent = 'Sin solución: ningún perfil del catálogo cruza ' + f2(x.luz || 0) + ' m con esa carga'; dd.className = 'mal'; dl.append(dt, dd); return; }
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
    campo(r2, 'Situación del anclaje', A, 'situacion', { opciones: [
      ['provisional', 'Provisional · F 1,20 · FR 1,45'], ['permanente', 'Permanente · F 1,50 · FR 1,65']] });
    campo(r2, 'Longitud libre mínima (m)', A, 'libreMin', { tipo: 'number', paso: '0.5' });

    const n = document.createElement('p');
    n.className = 'ayuda';
    n.textContent = 'El bulbo tiene que empezar por detrás de la cuña activa, que arranca en '
      + 'la punta de la pantalla y sube con 45° + φ′/2. Dejando τ en blanco se deduce del '
      + 'estrato que atraviesa, con valores presuntivos: la longitud de bulbo se confirma '
      + 'con los ensayos de idoneidad y aceptación de UNE-EN 1537.';
    c.appendChild(n);

    bloqueBulbo(c);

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

/* Enlace con GeoTrack Bulbo: los tirantes salen a un .bulbo y la adherencia de la Guía de la DGC
   vuelve a los estratos (τ = a_adm·F3). */
function bloqueBulbo(c) {
  subtitulo(c, 'Enlace con GeoTrack Bulbo');
  const caja = document.createElement('div');
  caja.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 8px';
  const boton = (t, fn, desactivado) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'accion'; b.textContent = t; b.disabled = !!desactivado;
    b.onclick = async () => { try { await fn(); } catch (e) { alert(e.message || String(e)); } };
    caja.appendChild(b);
  };
  const hay = !!(window.hinca && window.hinca.bulboExportar);
  const conTirantes = !!(S.R && S.R.tirantes && S.R.tirantes.lista.length);
  boton('Exportar tirantes a GeoTrack Bulbo…', async () => {
    const doc = exportarBulbo(S.R, S.m, S.version);
    const nombre = ((S.m.obra && S.m.obra.obra) || 'tirantes') + ' · tirantes';
    const r = await window.hinca.bulboExportar(JSON.stringify(doc, null, 2), nombre);
    if (r && r.ruta) alert(doc.anclajes.length + (doc.anclajes.length > 1 ? ' tirantes exportados' : ' tirante exportado')
      + ' a ' + r.ruta + '.\n\nÁbrelo en GeoTrack Bulbo, revisa el terreno de cada tramo, calcula y guarda; después, «Traer adherencia de GeoTrack Bulbo…».');
  }, !hay || !conTirantes);
  boton('Traer adherencia de GeoTrack Bulbo…', async () => {
    const r = await window.hinca.bulboImportar();
    if (!r) return;
    const lec = leerEnlaceBulbo(r.datos, S.m.estratos);
    if (!lec.cambios.length) { alert('No se ha cambiado ningún estrato.' + (lec.avisos.length ? '\n\n' + lec.avisos.join('\n') : '')); return; }
    const txt = lec.cambios.map(x => '· ' + x.n + ': τ = ' + f0(x.tau) + ' kPa').join('\n');
    if (!confirm('Rozamiento del bulbo de GeoTrack Bulbo (τ = a_adm·F3):\n\n' + txt
      + (lec.avisos.length ? '\n\nAvisos:\n' + lec.avisos.join('\n') : '') + '\n\n¿Ponerlo en esos estratos?')) return;
    aplicarEnlaceBulbo(S.m.estratos, lec);
    marcarSucio(); pintarPaso(); alCambiar();
  }, !hay);
  const conBulbo = (S.m.estratos || []).filter(L => +L.tauBulbo > 0);
  const vigentes = conBulbo.filter(estratoConBulbo), caducos = conBulbo.filter(L => !estratoConBulbo(L));
  if (conBulbo.length) boton('Volver al rozamiento presuntivo', () => {
    if (!confirm('¿Quitar la adherencia de GeoTrack Bulbo de ' + conBulbo.length + (conBulbo.length > 1 ? ' estratos' : ' estrato') + '?')) return;
    quitarEnlaceBulbo(S.m.estratos); marcarSucio(); pintarPaso(); alCambiar();
  });
  c.appendChild(caja);
  const n = document.createElement('p');
  n.className = 'ayuda';
  n.textContent = conBulbo.length
    ? (vigentes.length ? 'Estratos con la adherencia de GeoTrack Bulbo (Guía de anclajes de la DGC): '
      + vigentes.map(L => L.n + ' τ = ' + f0(L.tauBulbo) + ' kPa').join(' · ') : '')
      + (caducos.length ? (vigentes.length ? '. ' : '') + 'Han cambiado desde que se trajo la adherencia, y usan el valor presuntivo: '
        + caducos.map(L => L.n).join(', ') : '')
      + (+S.m.anclaje.tau > 0 ? '. Atención: el τ impuesto arriba manda sobre todos los estratos; déjalo en blanco para usar estos.' : '.')
    : 'Exporta los tirantes a GeoTrack Bulbo para calcular la adherencia del bulbo con la Guía de anclajes de la DGC (2001); '
      + 'al traerla, cada estrato que atraviesa el bulbo toma τ = a_adm·F3 en lugar del valor presuntivo.';
  c.appendChild(n);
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
    const d2 = document.createElement('div');
    d2.style.cssText = 'grid-column:1/-1;margin-top:2px';
    casilla(d2, 'Elegir el perfil también por el desplazamiento', a, 'porDesp');
    r.appendChild(d);
    r.appendChild(d2);
  }

  if ((S.m.normativa.marco || 'cte') === 'ec7') {
    ayuda(c, 'Con los Eurocódigos 7 y 3 el acero se comprueba con UNE-EN 1993-5: γM0 = 1,00 sobre los esfuerzos de '
      + 'cálculo del enfoque. El coeficiente γM de aquí solo se usa con el CTE o con criterios propios.').style.marginTop = '8px';
  } else campo(r, 'Coeficiente del material γM', a, 'gM', { tipo: 'number', paso: '0.05' });
}

/* Dimensionar o verificar: con la verificación, la longitud (y la separación de
   carriles y perfiles) las fija el redactor y el programa las comprueba. */
function pasoVerificacion(c) {
  const V = S.m.verif = S.m.verif || { activa: false, L: null, s: null };
  const a = S.m.acero, discreto = a.elemento !== 'tablestaca';
  const nEl = a.elemento === 'perfil' ? 'perfil' : a.elemento === 'carril' ? 'carril' : 'tablestaca';
  titulo(c, 'Dimensionar o verificar',
    'Al dimensionar, el programa busca ' + (discreto ? 'la longitud y la separación que hacen falta' : 'la longitud que hace falta') + '. Al verificar, '
    + 'las das tú y el programa comprueba la solución: la hinca frente a la necesaria, el factor sobre el pasivo que se '
    + 'alcanza, los esfuerzos y todo lo que depende de la longitud.');
  const sel = document.createElement('div');
  sel.className = 'elector';
  [[false, 'Dimensionar', 'El programa calcula la longitud' + (discreto ? ' y la separación' : '')],
   [true, 'Verificar una solución', discreto ? 'Doy la longitud y la separación de los ' + nEl + 'es' : 'Doy la longitud de la tablestaca']]
  .forEach(([v, t, d]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'opcion' + (!!V.activa === v ? ' activa' : '');
    b.innerHTML = `<b>${t}</b><small>${d}</small>`;
    b.onclick = () => {
      if (!!V.activa === v) return;
      V.activa = v;
      /* al pasar a verificar se parte de lo último que se dimensionó, redondeado */
      const R = S.R;
      if (v && R && R.gob && R.D != null) {
        if (!(+V.L > 0)) V.L = Math.ceil((+S.m.geom.H + R.D) * 20 - 1e-9) / 20;
        if (discreto && !(+V.s > 0) && R.mejorCarril) V.s = Math.max(0.30, Math.floor(R.mejorCarril.s * 20 + 1e-9) / 20);
      }
      marcarSucio(); pintarPaso(); alCambiar();
    };
    sel.appendChild(b);
  });
  c.appendChild(sel);
  if (!V.activa) return;
  const r = rejilla(c);
  campo(r, discreto ? 'Longitud de cada ' + nEl + ' L (m)' : 'Longitud de la tablestaca L (m)', V, 'L', { tipo: 'number', paso: '0.05' });
  if (discreto) campo(r, 'Separación entre ' + nEl + 'es s (m)', V, 's', { tipo: 'number', paso: '0.05' });
  const H = +S.m.geom.H;
  const D = +V.L - H;
  ayuda(c, `Altura libre H = ${f2(H)} m: la hinca que se comprueba es D = L − H = ${D > 0 ? f2(D) + ' m' : '—'}. `
    + (discreto ? `El ${nEl} es el elegido en el paso Material o, en automático, el más ligero que cumple con esta longitud y separación.`
      : 'La tablestaca es la elegida en el paso Material o, en automático, la más ligera que aguanta el momento.')).style.marginTop = '8px';
  const R = S.R;
  if (R && R.verif && !S.caducado) {
    const Vr = R.verif;
    resumenVerif(c, [
      ['Hinca dada', f2(Vr.Dv) + ' m'],
      ['Hinca necesaria', isFinite(Vr.Dnec) ? f2(Vr.Dnec) + ' m' : 'no hay equilibrio'],
      ...(Vr.FSalc != null ? [[R.EX.teoria === 'lsd' ? 'Divisor del pasivo alcanzado' : 'FS alcanzado sobre el pasivo',
        f2(Vr.FSalc) + ' (exigido ' + f2(R.inp.FS) + ')']] : []),
      ['Resultado', R.dic.todo ? 'la solución cumple' : 'la solución NO cumple: revisa las comprobaciones'],
    ]);
  }
}

function resumenVerif(c, pares) {
  const caja = document.createElement('div');
  caja.className = 'resumen-marco';
  const h = document.createElement('b'); h.textContent = 'Último cálculo'; caja.appendChild(h);
  const dl = document.createElement('dl');
  pares.forEach(([k, v]) => {
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd'); dd.textContent = v;
    dl.append(dt, dd);
  });
  caja.appendChild(dl);
  c.appendChild(caja);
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
      campo(r3, 'Perfil del codal', F, 'perfilCodal', { ancho: true, opciones: opcionesCodal() });
      campoPosCelosia(r3, F);
    }
    camposEscuadra(r3, F);
  } else {
    const p = document.createElement('p');
    p.className = 'ayuda';
    p.textContent = (F.niveles || []).length
      ? 'Sin viga de coronación la cabeza queda libre y la pared se sujeta solo en los '
        + 'niveles de arriostramiento de abajo.'
      : 'Sin viga de coronación la pared trabaja en ménsula y no hay anillo '
        + 'que calcular: solo se comprueba el elemento hincado.';
    c.appendChild(p);
  }

  nivelesInferiores(c, F);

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

/* El codal del foso: perfiles laminados y, aparte, las celosías, que el
   cálculo automático solo usa cuando ningún laminado resiste el pandeo. */
function opcionesCodal() {
  return [
    ['', 'Automático · el laminado más ligero que no pandea; si ninguno, celosía'],
    ...(CELOSIAS.length ? [[CODAL_CELOSIA, 'Automático · siempre en celosía: la plana más ligera que cumple; si ninguna, cuadrada']] : []),
    { grupo: 'Perfiles laminados', opciones: VIGAS.map(v =>
      [v.nom, v.nom + ' · iz ' + f1(Math.sqrt(v.Iz / v.A)) + ' cm · ' + f1(v.kg) + ' kg/m']) },
    ...grupoCelosias('Celosías planas · solo para codales', CELOSIAS.filter(c => c.forma !== 'cuadrada'),
      c => ' · canto ' + c.h + ' mm · i fuera del plano ' + f1(c.cordon.iFuera) + ' cm'),
    ...grupoCelosias('Celosías cuadradas · último recurso', CELOSIAS.filter(c => c.forma === 'cuadrada'),
      c => ' · canto ' + c.h + ' mm · i ' + f1((c.h / 10 - 2 * c.cordon.e) / 2) + ' cm'),   // i = h0/2
  ];
}

function grupoCelosias(grupo, lista, dato) {
  return lista.length
    ? [{ grupo, opciones: lista.map(c => [c.nom, c.nom + dato(c) + ' · ' + f1(c.kg) + ' kg/m']) }] : [];
}

/* Niveles de arriostramiento por debajo de la coronación: en cada uno, un
   anillo de viga de reparto contra la pared y, si se quiere, codales que
   cruzan el recinto. La pared los toma todos como apoyos. */
function nivelesInferiores(c, F) {
  if (!Array.isArray(F.niveles)) F.niveles = [];
  subtitulo(c, 'Niveles de arriostramiento inferiores');
  const ay = document.createElement('p');
  ay.className = 'ayuda';
  ay.textContent = 'Para excavaciones profundas: cada nivel es otro anillo de viga de reparto, '
    + 'con o sin codales, a la cota que se indique. Se calculan con la pared terminada y todos '
    + 'los niveles puestos; las fases de excavación intermedias no se comprueban.';
  c.appendChild(ay);

  const bt = document.createElement('button');
  bt.className = 'accion'; bt.type = 'button'; bt.textContent = 'Añadir nivel';
  bt.style.marginBottom = '9px';
  bt.onclick = () => {
    const H = +S.m.geom.H || 3;
    const zs = [...(F.viga !== false ? [+F.zViga || 0] : [0]), ...F.niveles.map(x => +x.z || 0)];
    const arriba = Math.max(...zs);
    const z = Math.round(Math.min(arriba + Math.max((H - arriba) / 2, 0.5), H - 0.5) * 10) / 10;
    F.niveles.push({ z, arriostramiento: F.arriostramiento || 'ninguno',
                     nB: +F.nB || 0, nL: +F.nL || 0, perfil: null, perfilCodal: null,
                     posCelosia: F.posCelosia || '', escuadra: +F.escuadra || 0, perfilEscuadra: null });
    F.niveles.sort((a, b) => (+a.z || 0) - (+b.z || 0));
    marcarSucio(); pintarPaso(); alCambiar();
  };
  c.appendChild(bt);

  F.niveles.forEach((x, i) => {
    const cab = document.createElement('div');
    cab.className = 'nivel-foso';
    const h = document.createElement('h3');
    h.className = 'subtitulo';
    h.textContent = 'Nivel ' + (i + 1 + (F.viga !== false ? 1 : 0)) + ' · bajo la coronación';
    const quitar = document.createElement('button');
    quitar.type = 'button'; quitar.className = 'accion'; quitar.textContent = 'Quitar';
    quitar.onclick = () => { F.niveles.splice(i, 1); marcarSucio(); pintarPaso(); alCambiar(); };
    cab.append(h, quitar);
    c.appendChild(cab);

    const r = rejilla(c);
    campo(r, 'Cota del nivel z (m)', x, 'z', { tipo: 'number', paso: '0.1' });
    campo(r, 'Perfil de la viga', x, 'perfil', { ancho: true, opciones: [
      ['', 'Automático · el más ligero que cumple'],
      ...VIGAS.map(v => [v.nom, v.nom + ' · Wy ' + v.Wy + ' cm³ · ' + f1(v.kg) + ' kg/m']),
    ]});
    campo(r, 'Disposición', x, 'arriostramiento', { ancho: true, opciones: [
      ['ninguno', 'Solo el anillo · los lados se empotran en las esquinas'],
      ['codales', 'Codales interiores cruzando el foso, con el alma vertical'],
    ]}).addEventListener('input', () => { pintarPaso(); });
    if (x.arriostramiento === 'codales') {
      campo(r, 'Codales que cruzan B', x, 'nB', { tipo: 'number', paso: '1' });
      campo(r, 'Codales que cruzan L', x, 'nL', { tipo: 'number', paso: '1' });
      campo(r, 'Perfil del codal', x, 'perfilCodal', { ancho: true, opciones: opcionesCodal() });
      campoPosCelosia(r, x);
    }
    camposEscuadra(r, x);
  });
}

/* Escuadras en las cuatro esquinas del anillo: una biela a 45° que une los dos
   lados a la distancia dada de la esquina. Acortan el vano de los dos lados y
   quitan casi todo el momento de esquina. */
function camposEscuadra(r, x) {
  campo(r, 'Escuadras en las esquinas, a (m) de la esquina · 0 sin escuadras', x, 'escuadra',
    { tipo: 'number', paso: '0.25', ancho: true })
    .addEventListener('change', () => { pintarPaso(); });
  if (+x.escuadra > 0) campo(r, 'Perfil de la escuadra', x, 'perfilEscuadra', { ancho: true, opciones: opcionesCodal() });
}

/* Cómo va la celosía plana, si el codal la lleva: tumbada (por defecto) o de pie. */
function campoPosCelosia(r, x) {
  if (!CELOSIAS.length) return;
  campo(r, 'Celosía plana del codal', x, 'posCelosia', { ancho: true, opciones: [
    ['', 'Tumbada · los cordones a los lados, el ancho frena el pandeo horizontal'],
    ['pie', 'De pie · los cordones arriba y abajo, el canto lleva el peso propio'],
  ]});
}

function pasoNormativa(c) {
  const n = S.m.normativa;
  titulo(c, 'Marco de verificación');

  /* --- elección del marco --- */
  const r0 = rejilla(c);
  campo(r0, 'Metodología', n, 'marco', { ancho: true, opciones: [
    ['cte', 'CTE DB SE-C, tabla 2.1'],
    ['ec7', 'UNE-EN 1997-1 + UNE-EN 1993-5 · Eurocódigos 7 y 3'],
    ['geo5', 'GEO5 · Diseño de muros pantalla (factor de seguridad)'],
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
    campo(r, 'Enfoque de la estabilidad global', n, 'daGlobal', { ancho: true, opciones: [
      ['3', 'Enfoque 3 · A2 + M2 + R3 (Anejo Nacional español)'],
      ['1', 'Enfoque 1, combinación 2 · A2 + M2 + R1'],
      ['2', 'Enfoque 2 · A1 + M1 + R2 con γR;e = 1,1'],
    ]});
    ayuda(c, 'Se usan los dos de forma conjunta. Eurocódigo 7 (UNE-EN 1997-1): empujes, profundidad de empotramiento y '
      + 'esfuerzos de cálculo con los coeficientes del enfoque. Eurocódigo 3 (UNE-EN 1993-5): con esos esfuerzos se '
      + 'comprueba el perfil, Mc,Rd = W·fy/γM0 con γM0 = 1,00.').style.marginTop = '8px';
  }

  if (marco === 'geo5') {
    const G = n.g5 = n.g5 || {};
    ayuda(c, 'Los criterios de GEO5 «Diseño de muros pantalla» con la configuración Estándar: activa de Coulomb y pasiva de '
      + 'Caquot-Kérisel con sus componentes horizontales, presión mínima de dimensionamiento, coeficiente de reducción de la '
      + 'pasiva, voladizo con el FS sobre los momentos y el pie alargado por el equilibrio de cortantes, y ancladas por la '
      + 'viga equivalente (pie empotrado) o el soporte libre (pie apoyado).');
    const r = rejilla(c);
    campo(r, 'Factor de seguridad del voladizo (Mres/Mvol)', G, 'fs', { tipo: 'number', paso: '0.05' });
    campo(r, 'Coeficiente de reducción de la pasiva', G, 'reduc', { tipo: 'number', paso: '0.01' });
    campo(r, 'Presión pasiva', G, 'pasiva', { opciones: [['caquot', 'Caquot-Kérisel'], ['coulomb', 'Coulomb']] });
    campo(r, 'Pie de las pantallas ancladas', G, 'pie', { opciones: [['empotrado', 'Empotrado · viga equivalente'], ['apoyado', 'Apoyado · soporte libre']] });
    const d = document.createElement('div');
    d.style.cssText = 'grid-column:1/-1';
    casilla(d, 'Presión mínima de dimensionamiento (0,2·σz sin la sobrecarga, en los estratos con cohesión)', G, 'minimo');
    r.appendChild(d);
    subtitulo(c, 'Comprobaciones que GEO5 no hace en este programa');
    const r2 = rejilla(c);
    campo(r2, 'Estabilidad global ≥', G, 'glo', { tipo: 'number', paso: '0.1' });
    campo(r2, 'Sifonamiento ≥', G, 'sif', { tipo: 'number', paso: '0.1' });
    campo(r2, 'Fondo de excavación ≥', G, 'fon', { tipo: 'number', paso: '0.1' });
    ayuda(c, 'Coeficiente de reducción de la pasiva, según GEO5: 0,67 reduce la deformación a la mitad, aproximadamente; '
      + '0,5 equivale a cargar con la activa aumentada; 0,33, con la presión en reposo.').style.marginTop = '8px';
  }

  /* --- siempre: aptitud al servicio --- */
  const rs = rejilla(c);
  campo(rs, 'Desplazamiento máximo en cabeza (% de H)', n, 'des', { tipo: 'number', paso: '0.1' });

  /* --- resumen de lo que se va a aplicar --- */
  resumenMarco(c, n);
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
  if (EX.geo5) {
    pares.push(['Presiones', 'activa de Coulomb · pasiva de ' + (EX.geo5.pasiva === 'coulomb' ? 'Coulomb' : 'Caquot-Kérisel')
      + ' · componentes horizontales' + (EX.geo5.minimo ? ' · presión mínima 0,2·σz' : '')]);
    pares.push(['Empuje pasivo', 'por ' + f2(EX.geo5.reduc) + ' (reducción) · voladizo con FS = ' + f2(EX.pas) + ' sobre momentos']);
    pares.push(['Ancladas', EX.geo5.pie === 'apoyado' ? 'pie apoyado · soporte libre' : 'pie empotrado · viga equivalente']);
  } else pares.push(['Empuje pasivo', 'dividido por ' + f2(EX.pas)]);
  if (EX.gM0) pares.push(['Acero', 'UNE-EN 1993-5 · γM0 = ' + f2(EX.gM0) + ' sobre los esfuerzos de cálculo']);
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
/* Lo común —caducado, errores— ya lo ha pintado ui/comun.js. */
function pintarResultados(p) {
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
  const H = +S.m.geom.H;

  const igualada = R.porEnfoque1 && R.verif && R.verif.Dv > R.porEnfoque1.Dpropia + 0.005;
  const dada = R.alargada ? ' (por ' + motivoAlargada({ por: [R.alargada.gobierna] }, true) + ')'
    : R.porEnfoque1 ? (igualada ? ' (por la combinación ' + R.porEnfoque1.otra + ')' : ' (común a las dos combinaciones)')
    : R.verif ? ' (dada)' : '';
  const nNec = R.alargada || R.porEnfoque1 ? 'Hinca por equilibrio' : 'Hinca necesaria';
  if (R.porEnfoque1) {
    const d = document.createElement('div');
    d.className = 'aviso';
    d.textContent = 'Enfoque 1 de EN 1997: esta combinación pedía D = ' + f2(R.porEnfoque1.Dpropia) + ' m y la '
      + R.porEnfoque1.otra + ' pide más; las dos se han comprobado con la misma pantalla, D = ' + f2(R.verif.Dv) + ' m.';
    if (!igualada) d.textContent = 'Enfoque 1 de EN 1997: las dos combinaciones se han comprobado con la misma pantalla, D = '
      + f2(R.verif.Dv) + ' m' + (esCarril && car ? ' y separación ' + f2(car.s) + ' m' : '') + '.';
    p.appendChild(d);
  } else if (R.alargada) {
    const d = document.createElement('div');
    d.className = 'aviso';
    d.textContent = explicaAlargada(R.alargada, R.EX);
    p.appendChild(d);
  } else if (R.verif) {
    const d = document.createElement('div');
    d.className = 'aviso';
    d.textContent = 'Verificación de una solución dada: L = ' + f2(H + R.verif.Dv) + ' m'
      + (esCarril && car ? ' y separación ' + f2(car.s) + ' m' : '') + '. El programa no busca la longitud: la comprueba.';
    p.appendChild(d);
  }

  /* ---------- bloque 1 · el elemento hincado ---------- */
  seccion(p, esCarril ? 'El ' + nEl : 'La tablestaca', dic.okElemento);
  const b1 = cuerpo(p);
  if (esCarril && car) {
    dato(b1, nEl === 'perfil' ? 'Perfil' : 'Carril', car.c.nom);
    dato(b1, 'Profundidad de hinca D', arriba(car.D) + ' m' + dada, true);
    if (R.verif) dato(b1, nNec, isFinite(R.verif.Dnec) ? arriba(R.verif.Dnec) + ' m' : 'no hay equilibrio');
    dato(b1, 'Longitud por ' + nEl, arriba(car.L) + ' m');
    dato(b1, 'Separación', abajo(car.s) + ' m' + (R.verif && !R.alargada && !R.porEnfoque1 ? ' (dada)' : ''));
    const [tMc, tMa] = pareja(car.M, car.c.W * R.sadmC / 1000, car.M <= car.c.W * R.sadmC / 1000 * TOL, 1);
    dato(b1, 'Momento por ' + nEl, tMc + ' kN·m');
    dato(b1, 'Admisible del ' + nEl, tMa + ' kN·m');
    filasMedicion(R.medicion).forEach(([k, v]) => dato(b1, k, v));
  } else if (R.gob.tab.perfil) {
    const t = R.gob.tab.perfil;
    dato(b1, 'Tablestaca', t.nom);
    dato(b1, 'Profundidad de hinca D', arriba(R.gob.tab.D) + ' m' + dada, true);
    if (R.verif) dato(b1, nNec, arriba(R.verif.Dnec) + ' m');
    dato(b1, 'Longitud total', arriba(H + R.gob.tab.D) + ' m');
    const [tMd, tMr] = pareja(R.gob.tab.E.Mmax, R.gob.tab.cap.M, R.gob.tab.cumple, 1);
    dato(b1, 'Momento de cálculo', tMd + ' kN·m/m');
    if (R.EX && R.EX.gM0) dato(b1, 'Momento resistente Mc,Rd', tMr + ' kN·m/m (UNE-EN 1993-5, γM0 = '
      + f2(R.EX.gM0) + ')');
    else dato(b1, 'Momento admisible', tMr + ' kN·m/m'
      + (R.gob.tab.cap.catalogo ? (R.gob.tab.cap.reescalado ? ' (catálogo, llevado a γM)' : ' (catálogo)') : ' (W·fy/γM)'));
    dato(b1, 'Módulo resistente W', t.W + ' cm³/m');
    dato(b1, 'Peso', f1(t.peso) + ' kg/m²');
    filasMedicion(R.medicion).filter(([k]) => k !== 'Longitud de cada tablestaca').forEach(([k, v]) => dato(b1, k, v));
  }
  comprobaciones(b1, dic.R.filter(x => x.g === 'elemento'));

  /* ---------- bloque 2 · el conjunto con el terreno ---------- */
  seccion(p, 'El sistema con el terreno', dic.okSistema);
  const b2 = cuerpo(p);
  if (R.glob) dato(b2, 'Estabilidad global', 'FS = ' + abajo(R.glob.crit.FS));
  if (dic.C.FSsif !== null) dato(b2, R.inp.conSif ? 'Sifonamiento' : 'Sifonamiento (no se tiene en cuenta)', 'FS = ' + abajo(dic.C.FSsif));
  if (dic.C.FSlev !== null) dato(b2, 'Fondo de excavación', 'FS = ' + abajo(dic.C.FSlev));
  const desp = R.despElem || R.desp;
  if (desp) dato(b2, 'Movimiento en cabeza', (desp.vHead < 0 ? '-' : '') + arriba(Math.abs(desp.vHead), 1) + ' mm');
  (R.apoyosProyecto || []).forEach((a, i) => dato(b2,
    (esFoso() ? 'Nivel ' : a.tipo === 'anclaje' ? 'Tirante ' : 'Codal ') + (i + 1) + ' · z ' + f2(a.z) + ' m',
    f1(a.R) + ' kN/m'));
  comprobaciones(b2, dic.R.filter(x => x.g === 'sistema'));

  /* ---------- la viga de atado ---------- */
  if (R.atado && R.atado.usar && R.atado.niveles.some(x => !x.nula)) bloqueAtado(p, R.atado);

  /* ---------- los codales, si los hay ---------- */
  if (R.codales && R.codales.niveles.some(x => !x.nula)) bloqueCodales(p, R.codales);

  /* ---------- los tirantes, si los hay ---------- */
  if (R.tirantes) bloqueTirantes(p, R.tirantes, R.kranz);

  /* ---------- bloque 3 · el anillo de coronación ---------- */
  if (esFoso() && S.F && S.F.ok && S.F.niveles && S.F.niveles.length) bloqueFoso(p, S.F);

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
    dato(b, 'Perfil', x.viga.nom + (x.pareja ? ', dos perfiles con hueco de ' + x.hueco + ' mm para el tendón' : '') + (x.impuesta ? ' (impuesto)' : ''), true);
    dato(b, 'Carga repartida q', f1(x.q) + ' kN/m');
    dato(b, 'Separación entre apoyos', f2(x.s) + ' m');
    if (x.esquema) dato(b, 'Esquema', 'continua de ' + f2(x.esquema.L) + ' m, ' + x.esquema.n + ' apoyos, vuelos de ' + f2(x.esquema.a) + ' m');
    dato(b, 'Momento de cálculo', f1(x.M) + ' kN·m · apoyo ' + f1(x.Mapoyo) + ' · vano ' + f1(x.Mvano) + ' kN·m');
    dato(b, 'Cortante de cálculo', f1(x.V) + ' kN' + (x.esquema ? ' (' + x.esquema.enV + ')' : '') + (x.cortanteComprobado ? '' : ' · no se comprueba en esta versión'));
    dato(b, 'σ = M/Wy', pareja(x.sig, x.sadm, x.cumple, 1).join(' de ') + ' MPa');
    dato(b, 'Aprovechamiento', Math.round(100 * x.aprov) + ' %');
    dato(b, 'Acero', f1(x.kgm) + ' kg/m de muro'
      + (x.kgTot ? ' · ' + f2(x.kgTot / 1000) + ' t' : ''));
    if (x.chapa) dato(b, 'Chapas de anclaje', (x.chapa.n ? x.chapa.n + ' × ' : '') + x.chapa.a + '×' + x.chapa.a + '×' + x.chapa.t + ' mm · '
      + f1(x.chapa.kg) + ' kg cada una' + (x.kgChapas ? ' · ' + f1(x.kgChapas) + ' kg' : '') + ', con su cuña de apoyo (dimensiones tipo)');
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
    const [tN, tNr] = pareja(x.N, x.NbRdEf, x.cumple, 1);
    dato(b, 'Axil por codal', tN + ' kN' + (x.fApoyo > 1 + 1e-9 ? ' en el más cargado de la viga de atado (' + f2(x.fApoyo) + ' veces R·s)' : ''));
    dato(b, 'Resistencia a pandeo Nb,Rd', f1(x.NbRd) + ' kN');
    dato(b, 'Con la flexión del peso propio', tNr + ' kN');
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
    dato(b, 'Esfuerzo por tirante', f1(x.N) + ' kN' + (x.fApoyo > 1 + 1e-9 ? ' en el más cargado de la viga de atado (' + f2(x.fApoyo) + ' veces el repartido, ' + f1(x.Nmed) + ' kN)' : ''), true);
    dato(b, 'Inclinación adoptada', f1(x.beta) + '°'
      + (x.recomendado !== x.beta ? ' · más económica ' + x.recomendado + '°' : ''));
    dato(b, 'Separación horizontal', f2(x.sh) + ' m');
    dato(b, 'Longitud libre', f2(x.Lw) + ' m' + (x.porKranz ? ' (alargada por Kranz desde ' + f2(x.porKranz.LwCuna) + ' m)' : ''));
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
    dato(b, 'Conjunto anclado (Kranz)', 'FS = ' + abajo(K.FS) + ' · exigido ' + f2(K.exigido), true);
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
  const niveles = F.niveles && F.niveles.length ? F.niveles : [F];
  const varios = niveles.length > 1;
  const nivelOk = x => !!(x.vigaElegida && x.vigaElegida.cumple)
    && [...x.codales, ...(x.escuadras || [])].every(c => c.pandeo && c.pandeo.cumple);
  seccion(p, varios ? 'Los anillos de arriostramiento'
    : (niveles[0].coronacion === false ? 'El anillo de arriostramiento' : 'El anillo de coronación'),
    niveles.every(nivelOk));
  const b = cuerpo(p);
  dato(b, 'Recinto en planta', f2(F.B) + ' × ' + f2(F.L) + ' m · ' + f1(F.area) + ' m²');
  dato(b, 'Perímetro hincado', f2(F.perimetro) + ' m');
  niveles.forEach((x, i) => {
    const vg = x.vigaElegida;
    if (varios) {
      const h = document.createElement('h3');
      h.textContent = x.nombre + ' · z ' + f2(x.z) + ' m';
      h.style.marginTop = i ? '12px' : '6px';
      b.appendChild(h);
    }
    dato(b, 'Carga de la pared sobre la viga', f1(x.q) + ' kN/m', true);
    if (x.carga) dato(b, 'De dónde sale', 'interacción suelo-pared ' + f1(x.carga.Rw) + ' kN/m · tributario'
      + (x.carga.rotula ? ' con rótula en el fondo ' : ' ') + f1(x.carga.Rt) + ' kN/m · manda '
      + (x.carga.manda === 'interaccion' ? 'la interacción' : 'el tributario'));
    if (vg) {
      dato(b, varios || x.coronacion === false ? 'Viga de reparto' : 'Viga de coronación', vg.viga.nom, true);
      if (vg.punto) dato(b, 'Punto más desfavorable', describirPunto(vg.punto, x.escuadra), true);
      dato(b, 'Momento de cálculo', f1(vg.peor.M) + ' kN·m');
      dato(b, 'Axil de cálculo', f1(vg.peor.N) + ' kN · pandeo con ' + f2(vg.peor.luz) + ' m, χ ' + f2(vg.chi));
      dato(b, 'σ = M/Wy + N/(χ·A)', pareja(vg.s, vg.sadm, vg.s <= vg.sadm * TOL, 1).join(' de ') + ' MPa');
      if (vg.cortante) dato(b, 'Cortante VEd / Vb,Rd', pareja(vg.cortante.VEd, vg.cortante.VRd, vg.cortante.usoV <= TOL, 1).join(' de ')
        + ' kN (' + Math.round(100 * vg.cortante.usoV) + ' %)' + (vg.cortante.rho > 0 ? ' · ρ ' + f2(vg.cortante.rho) : ''));
      dato(b, 'Aprovechamiento', Math.round(100 * vg.aprov) + ' %');
      dato(b, 'Acero del anillo', f2(x.acero) + ' t');
    }
    x.lados.forEach(l => dato(b, l.nombre + ' · tramo mayor ' + f2(l.luz) + ' m',
      'M ' + f1(l.M) + ' kN·m · N ' + f1(l.N) + ' kN'));
    [...x.codales, ...(x.escuadras || [])].forEach(c => {
      dato(b, c.pieza === 'escuadra'
          ? '4 escuadras de ' + f2(c.longitud) + ' m, a ' + f2(c.d) + ' m de la esquina' + (c.perfil ? ' · ' + c.perfil.nom : '')
          : c.n + (c.n > 1 ? ' codales de ' : ' codal de ') + f2(c.longitud) + ' m'
          + (c.perfil ? ' · ' + c.perfil.nom : ''),
        'N ' + (c.pandeo ? pareja(c.N, c.pandeo.NbRdEf, c.pandeo.cumple, 1).join(' de ') + ' kN' : f1(c.N) + ' kN'));
      /* la celosía: lo que la agota es el cordón entre nudos o la diagonal */
      const p = c.pandeo, e = p && p.celosia ? p.enN : null;
      if (e && !e.inestable) {
        const plana = p.forma !== 'cuadrada', pie = !!p.dePie;
        dato(b, (plana ? 'Cordón ' : 'Angular ') + c.perfil.cordon.nom
          + (!plana ? '' : pie ? ' · de pie, en su plano' : ' · tumbada, en horizontal') + ', entre nudos ' + f2(p.a) + ' m',
          'Nch ' + pareja(e.Nch, p.NbPl, e.uPl <= TOL, 1).join(' de ') + ' kN');
        /* de pie: fuera del plano, el cordón con todo el codal; tumbada,
           en vertical, además con su mitad del peso */
        if (plana && pie) dato(b, 'Cordón ' + c.perfil.cordon.nom + ' · fuera del plano, ' + f2(c.longitud) + ' m',
          'Nch ' + pareja(e.Nch, p.NbFu, e.uFu <= TOL, 1).join(' de ') + ' kN');
        if (plana && !pie) dato(b, 'Cordón ' + c.perfil.cordon.nom + ' · en vertical, ' + f2(c.longitud) + ' m, con su peso',
          'Nch ' + f1(e.Nch) + ' kN + M ' + f1(e.Mv) + ' kN·m · '
          + pareja(e.uFu * 100, 100, e.uFu <= TOL, 0)[0] + ' %');
        dato(b, 'Diagonal ' + c.perfil.diagonal.nom + ' · ' + f2(p.d) + ' m',
          'Nd ' + pareja(e.Nd, p.NbD, e.uD <= TOL, 1).join(' de ') + ' kN');
      }
    });
    if (x.aceroCodales > 0) dato(b, 'Acero de codales', f2(x.aceroCodales) + ' t');
  });
  if (varios) {
    const h = document.createElement('h3');
    h.textContent = 'Total';
    h.style.marginTop = '12px';
    b.appendChild(h);
    dato(b, 'Acero de los anillos', f2(F.acero) + ' t', true);
    if (F.aceroCodales > 0) dato(b, 'Acero de codales', f2(F.aceroCodales) + ' t', true);
  }
}

/* ============================================================
   Pasos e interfaz
   ============================================================ */
/* La pestaña de los planos de taller solo sale si algún codal va en celosía. */
const hayCelosias = () => !!(S.F && S.F.ok && (S.F.niveles || [{ codales: S.F.codales || [] }])
  .some(x => (x.codales || []).some(c => c.pandeo && c.pandeo.celosia)));

const vistasDe = () => (esFoso()
  ? [
      { id: 'planta',    t: 'Planta del foso' },
      { id: '3d',        t: 'Perspectiva 3D' },
      { id: 'seccion',   t: 'Sección transversal' },
      { id: 'esfuerzos', t: 'Esfuerzos y deformada' },
      { id: 'global',    t: 'Estabilidad global' },
      { id: 'perfil',    t: 'Sección del perfil' },
      ...(hayCelosias() ? [{ id: 'taller', t: 'Planos de celosía' }] : []),
      { id: 'informe',   t: 'Nota de cálculo' },
    ]
  : [
      { id: 'seccion',   t: 'Sección transversal' },
      { id: '3d',        t: 'Perspectiva 3D' },
      { id: 'esfuerzos', t: 'Esfuerzos y deformada' },
      { id: 'global',    t: 'Estabilidad global' },
      { id: 'perfil',    t: 'Sección del perfil' },
      { id: 'informe',   t: 'Nota de cálculo' },
    ]);

/* 3.20.0: el terreno de la perspectiva, opaco, transparente u oculto, como en muros,
   zapatas y losas. La nota de cálculo no pasa por aquí: sigue con el transparente. */
let terreno3D = 'transparente';
function perspectiva() {
  const cam = esFoso() ? S.cam : S.camMuro;
  cam.terreno = terreno3D;
  const svg = esFoso() ? vistaFoso3D(S.F, S.m, cam) : vista3D(S.R, cam);
  return orbitable() ? `<div class="esfuerzos">${selectorTerreno(terreno3D)}${svg}</div>` : svg;
}
function enlazarTerreno(c) {
  c.querySelectorAll('[data-terreno]').forEach(b => {
    b.onclick = () => { terreno3D = b.dataset.terreno; c.innerHTML = perspectiva(); enlazarTerreno(c); };
  });
}

/* Cada vista se dibuja entera al mostrarse: no hay estado que mantener,
   salvo el punto de vista de la perspectiva del foso. */
function pintarVista(c) {
  c.style.cursor = orbitable() ? 'grab' : '';
  c.style.touchAction = orbitable() ? 'none' : '';
  if (S.vista === 'planta') {
    c.innerHTML = vistaPlanta(S.F);
  } else if (S.vista === '3d') {
    c.innerHTML = perspectiva();
    enlazarTerreno(c);
  } else if (S.vista === 'esfuerzos') {
    c.innerHTML = vistaEsfuerzos(S.R);
  } else if (S.vista === 'global') {
    c.innerHTML = circuloPantalla(S.m, S.R)
      || '<div class="esfuerzos"><p class="ayuda perfil-aviso">Calcula para ver el círculo pésimo de la estabilidad global.</p></div>';
  } else if (S.vista === 'perfil') {
    c.innerHTML = vistaPerfil(S.R);
  } else if (S.vista === 'taller') {
    const hojas = esFoso() ? hojasPlanosCelosia(S.F, S.m) : [];
    c.innerHTML = hojas.length
      ? '<div class="informe">' + hojas.map(h => hoja(S.m, h)).join('') + '</div>'
      : '<div class="informe"><p class="ayuda perfil-aviso">Ningún codal del foso va en celosía.</p></div>';
  } else if (S.vista === 'informe') {
    c.innerHTML = generarInforme(S.R, S.m, S.version, S.F);
    paginarInforme(c.querySelector('.informe'));   // 3.13.6: hojas llenas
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
const CAMARA0 = { az: 0.72, el: 0.62, zoom: 1, px: 0, py: 0 };
const CAMARA0_MURO = { az: null, el: null, zoom: 1, px: 0, py: 0 };
/* 3.13.5: las dos perspectivas se manejan igual (órbita libre con desplazamiento, el
   manejo común de escena3d). La pantalla arranca con acimut y picado nulos: los decide
   el dibujo y, al empezar a girar, se toman los que ha usado. */
const orbitable = () => !!S.mod && S.mod.id === 'hinca' && S.vista === '3d'
  && (esFoso() ? !!(S.F && S.F.ok) : !!(S.R && S.R.gob));

let repintando = false;
function repintarPerspectiva() {
  if (repintando) return;
  repintando = true;
  requestAnimationFrame(() => {
    repintando = false;
    if (!orbitable()) return;
    const c = $('#lienzoContenido');
    c.innerHTML = perspectiva();
    enlazarTerreno(c);
  });
}

/* El acimut de partida de la pantalla no es fijo: con tirantes la vista
   arranca girada al trasdós. Hasta que se toca, se deja en null para que lo
   decida el dibujo; al girar hay que partir de ese mismo valor. */
const arranqueMuro = () => (S.R && S.R.tirantes && S.R.tirantes.lista.length ? 0.95 : 0.60);

function montarOrbita() {
  montarOrbitaRaton({
    lienzo: $('#lienzoContenido'),
    activa: orbitable,
    camara: () => (esFoso() ? S.cam : S.camMuro),
    alGirar: K => {
      if (esFoso()) return;
      if (K.az === null || K.az === undefined) K.az = K.azUsado ?? arranqueMuro();
      if (K.el === null || K.el === undefined) K.el = K.elUsado ?? 0.3;
    },
    reiniciar: () => { if (esFoso()) S.cam = { ...CAMARA0 }; else S.camMuro = { ...CAMARA0_MURO }; },
    repintar: repintarPerspectiva,
  });
}

/* ============================================================
   El módulo
   ============================================================ */
function calcularHinca() {
  if (esFoso()) {
    S.F = calcularFoso(S.m);
    S.R = S.F.pared || null;
    if (!S.F.ok && !S.R) S.errores = (S.F.avisos || []).slice();
  } else {
    S.F = null;
    S.R = calcular(S.m);
  }
}

export default {
  id: 'hinca',
  nombre: 'Hinca de muros pantalla',
  corto: 'Muros pantalla',
  descripcion: 'Tablestacas, carriles y perfiles hincados: profundidad de hinca, perfil, '
    + 'codales y tirantes, estabilidad global y fosos de perímetro cerrado.',
  ESQUEMA,
  modeloPorDefecto,
  migrar,
  validar,
  pasos: pasosDe,
  vistas: vistasDe,
  vistaInicial: 'seccion',
  vistaInforme: 'informe',
  calcular: calcularHinca,
  pintarVista,
  pintarResultados,
  montarOrbita,
  /* las reacciones de los apoyos salen en su tabla */
  trasCalcular: () => { if (S.paso === 'apoyos') pintarPaso(); },
  /* El nivel freático del estudio: en el intradós el agua queda por debajo del
     fondo lo que le falte al nivel para llegar a él. */
  aplicarFreatico(f) {
    if (f.ninguno) S.m.agua.nfT = Math.max(50, S.m.agua.nfT || 0);
    else if (isFinite(f.v)) {
      S.m.agua.nfT = Math.round(f.v * 100) / 100;
      S.m.agua.nfI = Math.max(0, Math.round((f.v - (+S.m.geom.H || 0)) * 100) / 100);
      S.m.agua.sinAgua = false;   /* el estudio da agua: no se deja fuera sin que se vea */
    }
  },
  textoCatalogos: () => `${PERFILES.length} tablestacas · ${CARRILES.length} carriles · `
    + `${HINCADOS.length} perfiles · ${SUELOS.length} suelos`,
};

