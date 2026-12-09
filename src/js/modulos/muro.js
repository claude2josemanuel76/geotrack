/* ============================================================
   HINCA Suite · Módulo 2 · Muros de hormigón en voladizo
   ------------------------------------------------------------
   Muro en ménsula de hormigón armado. Se dan la altura, el
   terreno y el hormigón, y el programa propone la zapata, el
   alzado y su armado a partir de una plantilla (puntera y talón,
   solo talón o solo puntera); las dimensiones también se pueden
   fijar a mano para comprobar un muro ya dibujado. El modelo es
   el «Muro en voladizo» de GEO5, sin sismo, sin fases
   constructivas y sin BIM. La interfaz es la de la hinca: lo
   común vive en ui/comun.js.
   ============================================================ */
import { SUELOS } from '../core/catalogos.js';
import { estratoEn } from '../core/calculo.js';
import { modeloPorDefecto, migrar, validar, ESQUEMA, PLANTILLAS, geometria } from '../core/muro/modelo.js';
import { calcularMuro, exigenciasMuro, fasesDe } from '../core/muro/calculo.js';
import { HORMIGONES, ACEROS_ARMAR, AMBIENTES, DIAMETROS, GAMMA_C, GAMMA_S,
         hormigon, acero, ambiente } from '../core/muro/materiales.js';
import { textoBarras } from '../core/muro/seccion.js';
import { seccionMuro, planoArmado, esfuerzosMuro, verticalCorrida, fuerzasMuroSVG, circuloMuroSVG } from '../ui/muro/dibujos.js';
import { informeMuro } from '../ui/muro/informe.js';
import { muro3D, camaraMuroInicial } from '../ui/muro/vista3d.js';
import { montarOrbitaLibre, selectorTerreno } from '../ui/escena3d.js';
import { S, f0, f1, f2, campo, casilla, rejilla, titulo, subtitulo, ayuda, seccion, cuerpo,
         comprobaciones, dato, aviso, marcarSucio, pintarPaso, hacerCalculo } from '../ui/comun.js';
import { tablaEstratos } from '../ui/estratos.js';
import { selectorFormaTerreno } from '../ui/formasterreno.js';
import { bloqueFichas, traerTerreno } from '../ui/fichas.js';
import { abajo } from '../core/formato.js';

/* ============================================================
   Pasos
   ============================================================ */
const PASOS = [
  { id: 'proyecto',  t: 'Obra',      pinta: pasoObra },
  { id: 'geometria', t: 'Geometría', pinta: pasoGeometria },
  { id: 'terreno',   t: 'Terreno',   pinta: pasoTerreno },
  { id: 'agua',      t: 'Agua',      pinta: pasoAgua },
  { id: 'cargas',    t: 'Cargas',    pinta: pasoCargas },
  { id: 'material',  t: 'Material',  pinta: pasoMaterial },
  { id: 'normativa', t: 'Criterios', pinta: pasoNormativa },
].map((p, i) => ({ ...p, n: i + 1 }));

const nombrePlantilla = id => (PLANTILLAS.find(p => p.id === id) || {}).nom || id;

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

/* El croquis de cada plantilla, con el terreno retenido a la izquierda. */
const CARAS_PLANTILLA = { T: [56, 66], L: [76, 86], Linv: [34, 44] };
const CONTORNO_PLANTILLA = {
  T: 'M56 10 H66 V52 H100 V62 H20 V52 H56 Z',
  L: 'M76 10 H86 V62 H20 V52 H76 Z',
  Linv: 'M34 10 H44 V52 H100 V62 H34 Z',
};
function croquisPlantilla(id, activa) {
  const [xa, xb] = CARAS_PLANTILLA[id];
  return `<svg width="124" height="68" viewBox="0 0 120 66" aria-hidden="true">
    <path d="M4 14 H${xa} V66 H4 Z" fill="#efe0b4"/>
    <path d="M${xb} 46 H116 V66 H${xb} Z" fill="#e6d39c"/>
    <path d="M4 14 H${xa} M${xb} 46 H116" stroke="#6b5f49" stroke-width="1.4" fill="none"/>
    <path d="${CONTORNO_PLANTILLA[id]}" fill="${activa ? '#9fb7d0' : '#c9d1d9'}" stroke="#4a5a6a" stroke-width="1.2"/>
  </svg>`;
}

function pasoGeometria(c) {
  const g = S.m.geom;
  titulo(c, 'Geometría del muro',
    'Elige la forma del muro. Con dimensiones automáticas el programa busca la zapata y el alzado más '
    + 'económicos que cumplen todo; con manuales, comprueba las medidas que le pongas.');

  const sel = document.createElement('div');
  sel.className = 'elector';
  PLANTILLAS.forEach(pl => {
    const b = document.createElement('button');
    b.type = 'button';
    const activa = g.plantilla === pl.id;
    b.className = 'opcion plantilla' + (activa ? ' activa' : '');
    b.innerHTML = croquisPlantilla(pl.id, activa) + `<b>${pl.nom}</b><small>${pl.desc}</small>`;
    b.onclick = () => {
      if (g.plantilla === pl.id) return;
      g.plantilla = pl.id;
      marcarSucio(); pintarPaso();
    };
    sel.appendChild(b);
  });
  c.appendChild(sel);

  const r = rejilla(c);
  campo(r, 'Dimensiones', g, 'modo', { ancho: true, opciones: [
    ['auto', 'Automáticas · las busca el programa'],
    ['manual', 'Manuales · las fijo yo'],
  ]}).addEventListener('input', () => pintarPaso());
  campo(r, 'Altura del alzado H (m)', g, 'H', { tipo: 'number', paso: '0.1' });
  campo(r, 'Espesor en coronación (m)', g, 'tc', { tipo: 'number', paso: '0.05' });
  campo(r, 'Tierras delante, sobre la zapata (m)', g, 'hf', { tipo: 'number', paso: '0.1' });
  campo(r, 'Longitud del muro (m)', g, 'L', { tipo: 'number', paso: '1' });
  campo(r, 'Paramento inclinado', g, 'cara', { ancho: true, opciones: [
    ['trasdos', 'Trasdós · cara vista vertical'],
    ['intrados', 'Cara vista · trasdós vertical'],
  ]});

  if (g.modo === 'manual') {
    subtitulo(c, 'Dimensiones del muro');
    const r2 = rejilla(c);
    campo(r2, 'Espesor del alzado en la base (m)', g, 'tb', { tipo: 'number', paso: '0.05' });
    campo(r2, 'Canto de la zapata (m)', g, 'hz', { tipo: 'number', paso: '0.05' });
    if (g.plantilla !== 'Linv') campo(r2, 'Ancho de la zapata B (m)', g, 'B', { tipo: 'number', paso: '0.05' });
    if (g.plantilla !== 'L') campo(r2, 'Puntera (m)', g, 'Lp', { tipo: 'number', paso: '0.05' });
    const G = geometriaVista();
    if (G) {
      ayuda(c, G.plantilla === 'Linv'
        ? `Zapata de ${f2(G.B)} m: la puntera más el espesor del alzado.`
        : `Talón de ${f2(G.Lt)} m: el ancho de la zapata menos la puntera y el espesor del alzado.`);
    }
  } else {
    dimensionesObtenidas(c);
  }

  subtitulo(c, 'Diente');
  const dd = document.createElement('div');
  casilla(dd, 'Diente bajo la zapata, contra el deslizamiento', g.diente, 'usar');
  dd.querySelector('input').addEventListener('change', () => pintarPaso());
  c.appendChild(dd);
  if (g.diente.usar) {
    const r3 = rejilla(c);
    campo(r3, 'Ancho del diente (m)', g.diente, 'b', { tipo: 'number', paso: '0.05' });
    campo(r3, 'Altura del diente (m)', g.diente, 'h', { tipo: 'number', paso: '0.05' });
    campo(r3, 'Posición', g.diente, 'pos', { ancho: true, opciones: [
      ['talon', 'En el extremo del talón'],
      ['alzado', 'Bajo el alzado'],
    ]});
    ayuda(c, 'El deslizamiento se comprueba por la superficie de la figura 6.15 del CTE DB SE-C: de la arista '
      + 'de la puntera al pie del diente, con las cuñas de terreno bajo la zapata deslizando con el muro. El '
      + 'pasivo delante del diente no se cuenta. Rinde más en el extremo del talón.');
  }

  selectorFormaTerreno(c, g, {
    elemento: 'muro',
    notaTalud: 'Talud indefinido: empuje de Rankine con el terreno inclinado β, paralelo al talud, sobre la '
      + 'vertical por el extremo del talón. Las tierras que quedan sobre el talón pesan con el muro.',
    notaBandas: 'El terreno que asoma por encima de la coronación se reparte como bandas de sobrecarga (método '
      + 'de GEO5, ČSN 73 0037): empuja, pesa sobre el talón y entra en la estabilidad global.',
  });
}

/* En automático: lo que salió del último cálculo, y la puerta para fijarlo. */
function dimensionesObtenidas(c) {
  subtitulo(c, 'Dimensiones obtenidas');
  const d = S.R && S.R.dims && S.R.dims.geom;
  if (!d) {
    ayuda(c, 'Pulsa Calcular: aquí aparecerán la zapata y el alzado que propone el programa.');
    return;
  }
  const G = S.R.G;
  const pares = [['Alzado', `${f2(G.tc)} m en coronación · ${f2(G.tb)} m en la base`],
                 ['Zapata', `${f2(G.B)} m de ancho · ${f2(G.hz)} m de canto`]];
  if (G.plantilla === 'T') pares.push(['Puntera · talón', `${f2(G.Lp)} · ${f2(G.Lt)} m`]);
  else if (G.plantilla === 'L') pares.push(['Talón', f2(G.Lt) + ' m']);
  else pares.push(['Puntera', f2(G.Lp) + ' m']);
  if (S.R.dims.ok) pares.push(['Manda', S.R.dims.gobierna]);
  const alt = S.R.dims.alternativas;
  if (alt && alt.length > 1) pares.push(['Canto', `el más económico de ${alt.length} probados · vuelo/canto ${f1(alt[S.R.dims.elegida].esbeltez)}`]);
  const caja = resumen(c, null, pares);
  if (S.caducado) {
    const p = document.createElement('p');
    p.textContent = 'Son las del último cálculo: pulsa Calcular para actualizarlas.';
    caja.appendChild(p);
  }
  botonesAlternativas(caja, S.R.dims);
  const bt = document.createElement('button');
  bt.className = 'accion';
  bt.textContent = 'Pasar a dimensiones manuales';
  bt.title = 'Fija estas medidas para retocarlas a mano';
  bt.style.marginTop = '8px';
  bt.onclick = pasarAManual;
  caja.appendChild(bt);
}

/* Las alternativas a una zapata que crece por el deslizamiento: diente o empuje activo. */
function botonesAlternativas(caja, dims) {
  (dims && dims.alternativas2 || []).forEach(a => {
    const b = document.createElement('button');
    b.className = 'accion';
    b.style.margin = '8px 8px 0 0';
    if (a.tipo === 'diente') {
      b.textContent = `Añadir el diente (B = ${f2(a.B)} m)`;
      b.onclick = () => { S.m.geom.diente = { ...a.diente }; marcarSucio(); pintarPaso(); hacerCalculo(); };
    } else {
      b.textContent = `Pasar a empuje activo (B = ${f2(a.B)} m)`;
      b.onclick = () => { S.m.hip.empuje = 'activo'; marcarSucio(); pintarPaso(); hacerCalculo(); };
    }
    caja.appendChild(b);
  });
}

function pasarAManual() {
  const d = S.R && S.R.dims && S.R.dims.geom;
  if (!d) return;
  Object.assign(S.m.geom, { tb: d.tb, hz: d.hz, B: d.B, Lp: d.Lp, modo: 'manual' });
  marcarSucio();
  pintarPaso();
  hacerCalculo();
}

function pasoTerreno(c) {
  tablaEstratos(c, {
    columnas: ['n', 'e', 'dr', 'g', 'gs', 'phi', 'c', 'cu'],
    ayuda: 'De arriba abajo, desde la coronación del muro, que es la del terreno retenido. El último '
      + 'estrato se prolonga hasta donde haga falta.',
  });
  bloqueFichas(c, {
    titulo: 'Terreno de una ficha',
    texto: 'Trae los estratos de una ficha de cimentación (medidos desde su superficie, que aquí es la coronación). '
      + 'Los niveles freáticos se revisan en el paso Agua.',
    acciones: [{ t: 'Traer los estratos', f: f => traerTerreno(S.m, f) }],
  });
  const G = geometriaVista();
  if (!G || !S.m.estratos.length) return;
  const L = estratoEn(S.m.estratos, G.Htot);
  if (!L) return;
  ayuda(c, `La zapata apoya a ${f2(G.Htot)} m bajo la coronación, en «${L.n}»: con él se comprueban el `
    + 'deslizamiento y el hundimiento.'
    + (fasesDe(S.m).length > 1
      ? ' Como hay estratos cohesivos, todo se comprueba a corto plazo (con cu) y a largo plazo (con c′ y φ′).'
      : ''));
}

function pasoAgua(c) {
  titulo(c, 'Niveles freáticos',
    'Profundidad del agua bajo la coronación en el trasdós, y bajo el terreno de delante en la puntera. '
    + 'Un valor mayor que la altura del muro es que no hay agua.');
  const dA = document.createElement('div');
  dA.style.marginBottom = '8px';
  casilla(dA, 'Sin nivel freático · no se considera el agua', S.m.agua, 'sinAgua');
  dA.querySelector('input').addEventListener('change', () => pintarPaso());
  c.appendChild(dA);
  if (S.m.agua.sinAgua) ayuda(c, 'El agua queda fuera del cálculo: sin presiones de agua ni subpresión, y sin nivel '
    + 'freático en los dibujos. Los niveles escritos se guardan por si se vuelve a marcar.');
  if (S.m.agua.sinAgua) return;
  const r = rejilla(c);
  campo(r, 'Agua en el trasdós, bajo la coronación (m)', S.m.agua, 'nfT', { tipo: 'number', paso: '0.1' });
  campo(r, 'Agua delante, bajo el terreno (m)', S.m.agua, 'nfI', { tipo: 'number', paso: '0.1' });
  ayuda(c, 'Con agua, el empuje lleva la presión hidrostática y la base, la subpresión, lineal entre los dos '
    + 'niveles. Un muro con el trasdós drenado se calcula con el agua por debajo de la zapata.');
}

function pasoCargas(c) {
  const k = S.m.cargas;
  titulo(c, 'Cargas',
    'Las sobrecargas del trasdós son variables: cuentan cuando empujan y no cuando estabilizan.');
  const r = rejilla(c);
  campo(r, 'Sobrecarga uniforme en el trasdós q (kPa)', k, 'q', { tipo: 'number', paso: '1' });

  subtitulo(c, 'Sobrecarga en franja');
  const r2 = rejilla(c);
  campo(r2, 'Carga de la franja (kPa)', k.franja, 'q', { tipo: 'number', paso: '1' });
  campo(r2, 'Distancia al trasdós en coronación (m)', k.franja, 'a', { tipo: 'number', paso: '0.1' });
  campo(r2, 'Ancho de la franja (m)', k.franja, 'b', { tipo: 'number', paso: '0.1' });

  subtitulo(c, 'En la coronación del muro');
  const r3 = rejilla(c);
  campo(r3, 'Carga vertical permanente N (kN/m)', k, 'N', { tipo: 'number', paso: '1' });
  campo(r3, 'Fuerza horizontal variable H (kN/m)', k, 'Hc', { tipo: 'number', paso: '1' });
  campo(r3, 'Momento variable M (kN·m/m)', k, 'Mc', { tipo: 'number', paso: '1' });
  /* GT-11: una carga de coronación que puede actuar en los dos sentidos (viento, tiro…) */
  casilla(c, 'Las cargas variables de coronación son reversibles (actúan también al revés)', k, 'reversible');
  ayuda(c, 'H y M representan barandillas, vallas o impactos, y empujan hacia el lado visto.');

  const d = document.createElement('div');
  d.style.cssText = 'margin-top:10px';
  casilla(d, 'Empuje activo mínimo en cohesivos (0,25·σv)', S.m.hip, 'optMin');
  c.appendChild(d);
}

function pasoMaterial(c) {
  const M = S.m.material;
  titulo(c, 'Hormigón y acero');
  const r = rejilla(c);
  campo(r, 'Hormigón', M, 'hormigon', { opciones: HORMIGONES.map(h => [h, h]) })
    .addEventListener('input', () => pintarPaso());
  campo(r, 'Acero de armar', M, 'acero', { opciones: ACEROS_ARMAR.map(a => [a.id, a.id]) })
    .addEventListener('input', () => pintarPaso());
  /* el recubrimiento sigue a la clase de exposición; luego se puede retocar */
  campo(r, 'Clase de exposición', M, 'ambiente', { ancho: true, opciones: AMBIENTES.map(a => [a.id, a.nom]) })
    .addEventListener('input', () => { M.rec = ambiente(M.ambiente).rec; pintarPaso(); });
  campo(r, 'Recubrimiento del alzado (mm)', M, 'rec', { tipo: 'number', paso: '5' });
  campo(r, 'Recubrimiento de la zapata (mm)', M, 'recZ', { tipo: 'number', paso: '5' });
  campo(r, 'Peso del hormigón armado (kN/m³)', M, 'peso', { tipo: 'number', paso: '0.5' });
  ayuda(c, 'La zapata hormigonada sobre hormigón de limpieza necesita 40 mm de recubrimiento o más; '
    + 'contra el terreno, 75 mm.').style.marginTop = '10px';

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

  /* lo que de verdad entra en el cálculo */
  const H = hormigon(M.hormigon), A = acero(M.acero), amb = ambiente(M.ambiente);
  resumen(c, `${H.nom} · ${A.id} · ${amb.id}`, [
    ['Hormigón', `fck ${f0(H.fck)} · fcd ${f1(H.fcd)} · fctm ${f2(H.fctm)} MPa (γc ${f2(GAMMA_C)})`],
    ['Acero', `fyk ${f0(A.fyk)} · fyd ${f1(A.fyd)} MPa (γs ${f2(GAMMA_S)})`],
    ['Fisura máxima', `wk ≤ ${f1(amb.wmax)} mm en combinación casi permanente`],
    ['Recubrimiento', `${f0(amb.rec)} mm recomendados para ${amb.id} (50 años)`],
  ]);
}

function pasoNormativa(c) {
  const n = S.m.normativa, h = S.m.hip, ci = S.m.cimiento;
  titulo(c, 'Criterios de comprobación');
  const r0 = rejilla(c);
  campo(r0, 'Coeficientes de seguridad', n, 'marco', { ancho: true, opciones: [
    ['cte', 'CTE DB SE-C, tabla 2.1'],
    ['man', 'Criterios del redactor'],
  ]}).addEventListener('input', () => pintarPaso());
  if (n.marco === 'man') {
    const r = rejilla(c);
    campo(r, 'Vuelco ≥', n, 'vuelco', { tipo: 'number', paso: '0.1' });
    campo(r, 'Deslizamiento ≥', n, 'desliz', { tipo: 'number', paso: '0.1' });
    campo(r, 'Hundimiento ≥', n, 'hund', { tipo: 'number', paso: '0.1' });
    campo(r, 'Estabilidad global ≥', n, 'glo', { tipo: 'number', paso: '0.1' });
    campo(r, 'γG del armado', n, 'gG', { tipo: 'number', paso: '0.05' });
    campo(r, 'γQ del armado', n, 'gQ', { tipo: 'number', paso: '0.05' });
  }
  const rx = rejilla(c);
  campo(rx, 'Excentricidad máxima de la resultante', n, 'excentricidad', { ancho: true, numerico: true, opciones: [
    [6, 'B/6 · toda la base comprimida'],
    [4, 'B/4 · despega parte de la base'],
    [3, 'B/3 · roca o terreno muy firme'],
  ]});

  subtitulo(c, 'Terreno de cimentación');
  const r1 = rejilla(c);
  campo(r1, 'Comprobación del terreno', ci, 'modo', { ancho: true, opciones: [
    ['analitico', 'Hundimiento · Brinch-Hansen (CTE)'],
    ['admisible', 'Tensión admisible del estudio'],
  ]}).addEventListener('input', () => pintarPaso());
  if (ci.modo === 'admisible') campo(r1, 'Tensión admisible σadm (kPa)', ci, 'sadm', { tipo: 'number', paso: '10' });
  else {
    const d = document.createElement('div');
    d.style.cssText = 'grid-column:1/-1';
    casilla(d, 'Contar la profundidad del cimiento (solo con 2 m o más de tierras sobre la base)', h, 'empotramiento');
    r1.appendChild(d);
  }

  bloqueFichas(c, {
    titulo: 'Tensión admisible de una ficha',
    texto: 'Las fichas las crea el módulo de zapatas con la capacidad portante del terreno. Su σadm vale para una '
      + 'cimentación de tamaño y profundidad parecidos a los de la zapata del muro.',
    acciones: [{ t: 'Usar su σadm', f: f => { if (f.sadm > 0) { ci.modo = 'admisible'; ci.sadm = f.sadm; } } }],
  });

  subtitulo(c, 'Empujes y rozamiento en la base');
  const r2 = rejilla(c);
  campo(r2, 'Empuje en el trasdós', h, 'empuje', { ancho: true, opciones: [
    ['activo', 'Activo · el muro puede girar'],
    ['reposo', 'En reposo · muro coaccionado'],
  ]});
  campo(r2, 'Tierras de delante', h, 'frente', { ancho: true, opciones: [
    ['ninguna', 'No se cuentan: se pueden excavar'],
    ['reposo', 'Empuje en reposo'],
    ['reducido', 'Pasivo reducido'],
    ['pasivo', 'Pasivo completo'],
  ]}).addEventListener('input', () => pintarPaso());
  if (h.frente === 'reducido') {
    campo(r2, 'Fracción del pasivo que se cuenta', h, 'redPasivo', { tipo: 'number', paso: '0.05' });
  }
  campo(r2, 'Rozamiento en la base δ/φ′', h, 'deltaBase', { tipo: 'number', paso: '0.05' });
  campo(r2, 'Adherencia en la base a/c′', h, 'adhBase', { tipo: 'number', paso: '0.05' });
  campo(r2, 'Adherencia a corto plazo a/cu', h, 'adhCu', { tipo: 'number', paso: '0.05' });
  const d2 = document.createElement('div');
  d2.style.cssText = 'grid-column:1/-1';
  casilla(d2, 'Contar el peso de las tierras sobre la puntera', h, 'tierrasPuntera');
  r2.appendChild(d2);

  subtitulo(c, 'Armado');
  const r3 = rejilla(c);
  if (n.marco !== 'man') {
    campo(r3, 'Acciones en el armado', n, 'armado', { ancho: true, opciones: [
      ['cte', 'CTE · γE 1,6 (control normal)'],
      ['cteReducido', 'CTE · γE 1,8 (control reducido)'],
      ['ce', 'Código Estructural · 1,35 / 1,5'],
    ]}).addEventListener('input', () => pintarPaso());
  }
  campo(r3, 'ψ2 de las sobrecargas (fisuración)', h, 'psi2', { tipo: 'number', paso: '0.1' });
  campo(r3, 'Vertical de la cara vista', h, 'caraVista', { ancho: true, opciones: [
    ['auto', 'Como el trasdós si añade poco acero; si no, a su separación'],
    ['igual', 'Mismo diámetro y separación que el trasdós'],
    ['separacion', 'Misma separación, diámetro según cuantía'],
  ]});
  if (S.m.geom.modo === 'auto') {
    campo(r3, 'Cuantía máxima en el arranque del alzado (%)', h, 'rhoMax', { tipo: 'number', paso: '0.1' });
  }
  const d3 = document.createElement('div');
  d3.style.cssText = 'grid-column:1/-1';
  casilla(d3, 'Juntas verticales de contracción a 7,5 m o menos (la mitad de cuantía horizontal)', h, 'juntas');
  r3.appendChild(d3);

  const EX = exigenciasMuro(n);
  resumen(c, EX.ref, [
    ['Estabilidad', `vuelco ${f2(EX.vuelco)} · deslizamiento ${f2(EX.desliz)} · global ${f2(EX.glo)}`],
    ['Terreno', ci.modo === 'admisible'
      ? `σmed ≤ ${f0(ci.sadm)} kPa · σmáx ≤ ${f0(1.25 * ci.sadm)} kPa`
      : `hundimiento ${f2(EX.hund)}`],
    ['Excentricidad', `e ≤ B/${EX.excentricidad}`],
    ['Armado', `${f2(EX.gG)}·G + ${f2(EX.gQ)}·Q · fisuración con G + ${f2(h.psi2)}·Q`],
  ]);
}

/* La caja con lo que de verdad va a entrar en el cálculo. */
function resumen(c, cab, pares) {
  const caja = document.createElement('div');
  caja.className = 'resumen-marco';
  if (cab) {
    const b = document.createElement('b');
    b.textContent = cab;
    caja.appendChild(b);
  }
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
  { id: 'seccion',     t: 'Sección del muro' },
  { id: '3d',          t: 'Perspectiva 3D' },
  { id: 'estabilidad', t: 'Fuerzas y estabilidad' },
  { id: 'armado',      t: 'Plano de armado' },
  { id: 'esfuerzos',   t: 'Esfuerzos' },
  { id: 'informe',     t: 'Nota de cálculo' },
];

/* La geometría que se dibuja: la del cálculo si está al día; si no, la de los
   datos (en automático, con las últimas dimensiones obtenidas). */
function geometriaVista() {
  const g = S.m.geom;
  const d = g.modo === 'auto' && S.R && S.R.dims && S.R.dims.geom;
  try {
    const G = geometria(d ? { ...g, ...d } : g);
    return [G.H, G.hz, G.B, G.tb, G.tc].every(v => isFinite(v) && v > 0) ? G : null;
  } catch {
    return null;
  }
}

const vacio = t => `<div class="informe"><p class="ayuda perfil-aviso">${t}</p></div>`;
let laminaEstabilidad = 'fuerzas';

/* la perspectiva: su punto de vista y cómo se ve el terreno */
const cam3D = camaraMuroInicial();
let terreno3D = 'transparente';
const en3D = () => !!S.mod && S.mod.id === 'muro' && S.vista === '3d';
function pintar3D(c) {
  const R = S.R && S.R.G ? S.R : null;
  const G = R && !S.caducado ? R.G : geometriaVista();
  if (!G) { c.innerHTML = vacio('Completa la geometría para ver el muro en perspectiva.'); return; }
  c.innerHTML = `<div class="esfuerzos">${selectorTerreno(terreno3D)}${muro3D(S.m, G, cam3D, terreno3D)}</div>`;
  c.style.cursor = 'grab'; c.style.touchAction = 'none';
  c.querySelectorAll('[data-terreno]').forEach(b => { b.onclick = () => { terreno3D = b.dataset.terreno; pintar3D(c); }; });
}

function pintarVista(c) {
  c.style.cursor = '';
  c.style.touchAction = '';
  const R = S.R && S.R.G ? S.R : null;
  if (S.vista === '3d') { pintar3D(c); return; }
  if (S.vista === 'informe') {
    c.innerHTML = informeMuro(R, S.m, S.version);
  } else if (S.vista === 'estabilidad') {
    if (!R || !R.V) { c.innerHTML = vacio('Calcula el muro para ver sus fuerzas y su estabilidad global.'); return; }
    if (!R.glob) laminaEstabilidad = 'fuerzas';
    const opciones = [['fuerzas', 'Fuerzas y resultante'], ...(R.glob ? [['circulo', 'Círculo pésimo']] : [])];
    c.innerHTML = `<div class="esfuerzos"><div class="selector-mapa">${opciones.map(([id, t]) =>
      `<button type="button" data-lamina="${id}" class="${id === laminaEstabilidad ? 'activo' : ''}">${t}</button>`).join('')}</div>`
      + (laminaEstabilidad === 'circulo' ? circuloMuroSVG(S.m, R) : fuerzasMuroSVG(S.m, R)) + '</div>';
    c.querySelectorAll('[data-lamina]').forEach(b => { b.onclick = () => { laminaEstabilidad = b.dataset.lamina; pintarVista(c); }; });
  } else if (S.vista === 'armado') {
    c.innerHTML = R && R.arm ? planoArmado(S.m, R) : vacio('Calcula el muro para ver su armado.');
  } else if (S.vista === 'esfuerzos') {
    c.innerHTML = R && R.arm ? `<div class="esfuerzos">${esfuerzosMuro(S.m, R)}</div>`
      : vacio('Calcula el muro para ver sus esfuerzos.');
  } else {
    /* la sección sigue a los datos mientras se teclea; los empujes, solo si están al día */
    const alDia = R && !S.caducado;
    const G = alDia ? R.G : geometriaVista();
    c.innerHTML = G ? seccionMuro(S.m, G, alDia ? R : null) : vacio('Completa la geometría para dibujar el muro.');
  }
}

/* ============================================================
   Panel de resultados
   ------------------------------------------------------------
   El muro (las dimensiones), la estabilidad con el terreno, el
   alzado y la zapata, cada uno con su veredicto; las mediciones
   y los avisos al final.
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
  if (!R) {
    aviso(p, 'Todavía no hay resultado. Pulsa Calcular.');
    return;
  }
  if (!R.G) {
    (R.avisos.length ? R.avisos : ['No se ha encontrado una geometría válida.']).forEach(a => aviso(p, a));
    return;
  }
  const G = R.G, V = R.V, auto = !!R.dims;

  /* ---------- el muro ---------- */
  seccion(p, 'El muro', R.ok);
  const b1 = cuerpo(p);
  dato(b1, 'Plantilla', nombrePlantilla(G.plantilla));
  dato(b1, 'Ancho de la zapata B', f2(G.B) + ' m', true);
  if (G.plantilla === 'T') dato(b1, 'Puntera · talón', `${f2(G.Lp)} · ${f2(G.Lt)} m`);
  else if (G.plantilla === 'L') dato(b1, 'Talón', f2(G.Lt) + ' m');
  else dato(b1, 'Puntera', f2(G.Lp) + ' m');
  dato(b1, 'Canto de la zapata', f2(G.hz) + ' m');
  dato(b1, 'Alzado, coronación · base', `${f2(G.tc)} · ${f2(G.tb)} m`);
  if (G.diente) dato(b1, 'Diente', `${f2(G.diente.b)} × ${f2(G.diente.h)} m`);
  if (auto && R.dims.ok) dato(b1, 'Manda', R.dims.gobierna);
  if (auto) {
    const bt = document.createElement('button');
    bt.className = 'accion';
    bt.textContent = 'Pasar a dimensiones manuales';
    bt.style.marginTop = '8px';
    bt.onclick = pasarAManual;
    b1.appendChild(bt);
    botonesAlternativas(b1, R.dims);
  }

  /* ---------- estabilidad ---------- */
  seccion(p, 'Estabilidad', R.okEstabilidad);
  const b2 = cuerpo(p);
  dato(b2, 'Vuelco', 'FS = ' + abajo(V.vuelco.FS));
  dato(b2, 'Deslizamiento', 'FS = ' + abajo(V.desliz.FS));
  dato(b2, 'Excentricidad', `${f2(Math.abs(V.base.e))} m · límite ${f2(V.base.eLim)} m`);
  dato(b2, 'Tensiones en la base', `${f1(V.base.smax)} · ${f1(V.base.smin)} kPa`);
  if (V.hund.modo === 'admisible') dato(b2, 'Uso de la tensión admisible', f0(100 * V.hund.util) + ' %');
  else dato(b2, 'Hundimiento', 'FS = ' + abajo(V.hund.FS));
  if (R.glob) dato(b2, 'Estabilidad global', 'FS = ' + abajo(R.glob.FS));
  comprobaciones(b2, R.comp.filter(x => x.g === 'estabilidad' || x.g === 'global'));

  /* ---------- el alzado ---------- */
  const Az = R.arm && R.arm.alzado;
  seccion(p, 'El alzado', R.okAlzado);
  const b3 = cuerpo(p);
  if (Az && Az.vertical) {
    dato(b3, 'Vertical del trasdós', textoBarras(verticalCorrida(Az)), true);
    if (Az.refuerzo) dato(b3, 'Refuerzo de arranque', `${textoBarras(Az.refuerzo)} · ${f2(Az.refuerzo.h)} m`);
    dato(b3, 'Vertical de la cara vista', textoBarras(Az.frente));
    dato(b3, 'Horizontal, cada cara', textoBarras(Az.horiz));
    if (Az.coronacion) dato(b3, 'Coronación', `patillas de ${f0(Az.coronacion.patilla)} mm · ${Az.coronacion.n} Ø${Az.coronacion.phi}`);
    dato(b3, 'Md en el arranque', f1(Az.Md[Az.Md.length - 1]) + ' kN·m/m');
    dato(b3, 'Vd en el arranque', f1(Az.Vd[Az.Vd.length - 1]) + ' kN/m');
  }
  comprobaciones(b3, R.comp.filter(x => x.g === 'alzado'));

  /* ---------- la zapata ---------- */
  const Z = R.arm && R.arm.zapata;
  seccion(p, 'La zapata', R.okZapata);
  const b4 = cuerpo(p);
  if (Z && Z.inferior && Z.superior) {
    dato(b4, 'Inferior, transversal', textoBarras(Z.inferior), true);
    dato(b4, 'Superior, transversal', textoBarras(Z.superior));
    const ri = textoBarras(Z.repartoInf), rs = textoBarras(Z.repartoSup);
    dato(b4, 'Reparto longitudinal', ri === rs ? `${ri}, cada cara` : `${ri} abajo · ${rs} arriba`);
    if (G.Lp > 0) dato(b4, 'Md en la puntera', f1(Z.puntera.Md) + ' kN·m/m');
    if (G.Lt > 0) dato(b4, 'Md en el talón', f1(Z.talon.Md) + ' kN·m/m');
  }
  comprobaciones(b4, R.comp.filter(x => x.g === 'zapata'));

  /* ---------- mediciones ---------- */
  cabecera(p, 'Mediciones');
  const b5 = cuerpo(p);
  const med = R.med, L = +S.m.geom.L || 0;
  dato(b5, 'Hormigón', f2(med.hormigon) + ' m³/m', true);
  dato(b5, 'Acero, con solapes', `${f0(med.acero)} kg/m · ${f0(med.cuantia)} kg/m³`);
  dato(b5, 'Encofrado', f2(med.encofrado) + ' m²/m');
  dato(b5, 'Hormigón de limpieza', f2(med.limpieza) + ' m³/m');
  if (L > 0) dato(b5, `En ${f0(L)} m de muro`, `${f1(med.hormigon * L)} m³ · ${f0(med.acero * L)} kg`);

  (R.avisos || []).forEach(a => aviso(p, a));
}

/* ============================================================
   El módulo
   ============================================================ */
export default {
  id: 'muro',
  nombre: 'Muros de hormigón en voladizo',
  corto: 'Muros de hormigón',
  descripcion: 'Muros de contención de hormigón armado en ménsula: dimensiones del cimiento '
    + 'y del alzado, estabilidad y armado a partir de diseños parametrizables.',
  ESQUEMA,
  modeloPorDefecto,
  migrar,
  validar,
  pasos: () => PASOS,
  vistas: () => VISTAS,
  vistaInicial: 'seccion',
  vistaInforme: 'informe',
  calcular() { S.F = null; S.R = calcularMuro(S.m); },
  pintarVista,
  pintarResultados,
  montarOrbita: () => montarOrbitaLibre({ activa: en3D, camara: () => cam3D, inicial: camaraMuroInicial,
    repintar: () => pintar3D(document.querySelector('#lienzoContenido')) }),
  /* las dimensiones obtenidas y el estrato de apoyo salen en sus pasos */
  trasCalcular: () => { if (S.paso === 'geometria' || S.paso === 'terreno') pintarPaso(); },
  /* El nivel freático del estudio, medido desde la coronación: delante queda
     por debajo del terreno lo que le falte para llegar a él. */
  aplicarFreatico(f) {
    if (f.ninguno) {
      S.m.agua.nfT = Math.max(50, S.m.agua.nfT || 0);
      S.m.agua.nfI = Math.max(50, S.m.agua.nfI || 0);
    } else if (isFinite(f.v)) {
      const g = S.m.geom;
      S.m.agua.nfT = Math.round(f.v * 100) / 100;
      S.m.agua.nfI = Math.max(0, Math.round((f.v - ((+g.H || 0) - (+g.hf || 0))) * 100) / 100);
      S.m.agua.sinAgua = false;   /* el estudio da agua: no se deja fuera sin que se vea */
    }
  },
  textoCatalogos: () => `${SUELOS.length} suelos · ${HORMIGONES.length} hormigones · `
    + `${ACEROS_ARMAR.length} aceros de armar`,
};
