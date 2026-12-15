/* ============================================================
   HINCA Suite · Losas · Nota de cálculo
   ------------------------------------------------------------
   El documento A4 de los otros módulos, con la cabecera de la
   obra en cada hoja:

     Entrada de datos · Terreno · Cargas (con la planta)
     Resultados: terreno (asientos y presiones), pilares, pilotes
     y asientos a largo plazo, cortes, momentos, armado y
     punzonamiento, refuerzos y plano de armado · Verificaciones
   ============================================================ */
import { tablaTrazabilidad } from '../../core/traza.js';
import { hoja, lista, tabla, esc, fecha } from '../informe.js';
import { textoBarras } from '../../core/muro/seccion.js';
import { cuantiasMinimas } from '../../core/muro/materiales.js';
import { poligonoDe } from '../../core/losa/malla.js';
import { plantaDe } from '../../core/losa/planta.js';
import { corte } from '../../core/losa/cortes.js';
import { plantaLosa, mapaLosa, planoArmadoLosa, corteLosa, dibujoVehiculo, traficoLosa } from './dibujos.js';
import { huellasDe, cargaTotal, galiboDe } from '../../core/losa/vehiculos.js';
import { abajo } from '../../core/formato.js';
import { nfDe } from '../../core/agua.js';
import { losa3D, camaraLosaInicial } from './vista3d.js';

const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const f0 = x => (x === null || x === undefined || !isFinite(x) ? '—' : String(Math.round(x)));
const cumple = ok => (ok ? 'cumple' : 'NO CUMPLE');

function figura(dibujar, n, pie) {
  let svg = '';
  try { svg = dibujar(); } catch (e) { console.error(e); }
  return `<figure class="fig">${svg}<figcaption>Fig. ${n} · ${esc(pie)}</figcaption></figure>`;
}

export function informeLosa(R, m, version) {
  if (!R || !R.malla) {
    return `<div class="informe"><p class="ayuda perfil-aviso">Calcula la losa para poder generar la nota de cálculo.</p></div>`;
  }
  /* con el canto calculado, el proyecto con ese canto y sus zonas */
  if (R.modelo && R.canto) m = { ...m, geom: R.modelo.geom };
  const paginas = [entradaDatos(R, m), datosTerreno(R, m), cargasYPlanta(R, m), ...trafico(R, m), terreno(R, m), pilaresYPilotes(R, m),
                   cortes(R, m), momentos(R, m), armado(R, m), refuerzos(R, m), plano(R, m), ...verificaciones(R, m, version),
                   tablaTrazabilidad(R.comp, { ref: 'CTE DB SE-C (2019)', modulo: 'losa' })];   // GT-20
  return `<div class="informe">${paginas.filter(Boolean).map(c => hoja(m, c)).join('')}</div>`;
}

/* ---------- 1 · entrada de datos ---------- */
function entradaDatos(R, m) {
  const { EX, mat } = R, g = m.geom;
  let s = `<h1>Cálculo de losa de cimentación</h1><h2>Entrada de datos</h2>`;
  s += `<h3>Proyecto</h3>` + lista([
    ['Obra', m.obra.obra], ['Cliente', m.obra.cliente], ['Emplazamiento', m.obra.ubic], ['Expediente', m.obra.expte],
    ['Nota de cálculo', m.obra.nnc], ['Redactor', m.obra.redactor], ['Fecha', fecha(m.obra.fecha)], ['Elemento', m.obra.elem],
  ]);
  const modelo = { perfil: 'Winkler-Pasternak con C1 y C2 calculados del perfil geotécnico',
                   c1c2: 'Winkler-Pasternak con C1 y C2 dados', balasto: 'Winkler con módulo de balasto',
                   placa: 'Winkler con el balasto de un ensayo de carga con placa' }[R.sub.modelo];
  s += `<h3>Configuración</h3>` + lista([
    ['Método', 'elementos finitos de placa delgada (Kirchhoff), rectangulares conformes de Bogner-Fox-Schmit, '
      + `${R.malla.elementos.length} elementos y ${R.malla.nodos.length} nodos`],
    ['Terreno', modelo + (m.subsuelo.sinTraccion !== false ? ', sin tracciones' : '')
      + (m.subsuelo.borde !== false && R.sub.C2 > 0 ? '; el terreno de fuera de la losa, como muelle √(C1·C2) en el borde' : '')
      + (R.pilotes.length ? `; ${R.pilotes.length} pilotes como muelles` : '')],
    ['Combinaciones', `ELU ${f2(EX.gG)}·G + ${f2(EX.gQ)}·Q (armado y punzonamiento) · característica G + Q `
      + `(terreno, asientos y pilotes) · casi permanente G + ${f2(EX.psi2)}·Q (fisuración y consolidación)`
      + (R.trafico ? '; el tráfico, como acción variable con su coeficiente de impacto, en la envolvente de las tres (en la casi permanente, con su ψ2)' : '')
      + (R.CG ? `; la variable puede faltar (DB SE 4.2.2): envolvente con ${f2(EX.gG)}·G sola en ELU y con G sola en el terreno, los asientos, la distorsión y los pilotes, y en cada resultado se indica el estado que manda` : '')],
    ['Acciones en el armado', EX.armado],
    ['Armado', 'momentos de Wood-Armer en las cuatro capas; flexión con el diagrama rectangular y fisuración según '
      + 'el apartado 7.3.4 del Código Estructural (UNE-EN 1992-1-1)'
      + (EX.picos === 'cara' ? '; bajo pilares y pilotes, con el momento de la cara del apoyo (5.3.2.2), y en las esquinas '
        + 'entrantes y en las de las zonas de canto, con el de una distancia igual al canto, sin los picos del modelo' : '')],
    ['Punzonamiento', 'UNE-EN 1992-1-1, 6.4.4(2) para losas de cimentación: se descuenta la reacción del terreno '
      + 'dentro del perímetro de control, buscando el pésimo entre la cara del pilar y 2d; β de 6.4.3 y, si hace falta, '
      + 'cercos según 6.4.5 y 9.4.3'],
  ]);
  s += `<h3>Geometría</h3>`;
  const G = R.geom || plantaDe(g), P = poligonoDe(G);
  const lados = { ne: 'arriba a la derecha', no: 'arriba a la izquierda', se: 'abajo a la derecha', so: 'abajo a la izquierda',
                  n: 'arriba', s: 'abajo', e: 'a la derecha', o: 'a la izquierda' };
  const forma = {
    rect: () => `rectangular, ${f2(+g.Lx)} × ${f2(+g.Ly)} m`,
    L: () => `en L, ${f2(+g.Lx)} × ${f2(+g.Ly)} m con la esquina ${lados[g.lado]} recortada ${f2(+g.a)} × ${f2(+g.b)} m`,
    T: () => `en T, ${f2(+g.Lx)} × ${f2(+g.Ly)} m, con el ala ${lados[g.lado]} de ${f2(+g.b)} m y el alma de ${f2(+g.a)} m de ancho`,
    U: () => `en U, ${f2(+g.Lx)} × ${f2(+g.Ly)} m, abierta ${lados[g.lado]} con una entalla de ${f2(+g.a)} × ${f2(+g.b)} m`,
    contorno: () => `por su contorno, de ${(g.contorno || []).length} vértices`,
    rectangulos: () => `unión de ${(G.partes || []).length} rectángulos${P ? ' y un polígono' : ''}`,
  }[g.forma];
  const filas = [
    ...(g.forma === 'rectangulos' ? G.partes.map((r, i) => [`Rectángulo ${i + 1}`, f2((+r.x0 + +r.x1) / 2), f2((+r.y0 + +r.y1) / 2),
      f2(Math.abs(r.x1 - r.x0)), f2(Math.abs(r.y1 - r.y0)), f2(R.h)]) : []),
    ...(g.huecos || []).map((r, i) => [`Hueco ${i + 1}`, f2(+r.x), f2(+r.y), f2(+r.bx), f2(+r.by), '—']),
    ...(g.zonas || []).map((r, i) => [`Zona de canto ${i + 1}`, f2(+r.x), f2(+r.y), f2(+r.bx), f2(+r.by), f2(+r.h)]),
  ];
  s += lista([['Planta', forma ? forma() : '—']]);
  if (filas.length) s += tabla(['Elemento', 'x (m)', 'y (m)', 'bx (m)', 'by (m)', 'Canto (m)'], filas, 'numerica');
  if (P) s += `<p class="nota">Contorno de la planta: ${P.map(v => `(${f2(v.x)}; ${f2(v.y)})`).join(' · ')}. La malla escalona `
     + `sus lados inclinados y reparte en cada elemento el terreno y las cargas de la parte que queda dentro.</p>`;
  const C = R.canto;
  s += lista([
    ['Superficie', `${f1(R.A)} m²`],
    ['Canto general', `${f2(R.h)} m` + (C ? (C.ok ? `, calculado: el menor de 5 en 5 cm con el que cumplen la flexión, la fisuración, `
      + `el cortante y el punzonamiento${C.sinCercos ? ' sin cercos' : ''} (probados ${C.probados.map(p => f2(p.h) + (p.trafico ? ' con tráfico' : '') + (p.ok ? ' sí' : ' no')).join(', ')})`
      : ', el mayor probado: ni con él cumple la estructura') : '')],
    ['Cara inferior bajo el terreno', `${f2(+g.D)} m`], ['Tamaño de la malla', `${f2(+g.malla)} m, la mitad junto a pilares y pilotes`],
  ]);
  s += `<h3>Material</h3>` + lista([
    ['Hormigón', `${mat.H.nom} · fck ${f0(mat.H.fck)} MPa · Ecm ${f0(mat.H.Ecm)} MPa · ν ${f2(mat.nu)}`],
    ['Acero de armar', `${mat.A.id} · fyk ${f0(mat.A.fyk)} MPa · cercos de punzonamiento Ø${mat.phiPunz}`],
    ['Durabilidad', mat.amb.nom],
    ['Recubrimientos', `inferior ${f0(mat.recInf)} mm · superior ${f0(mat.recSup)} mm`],
  ]);
  return s;
}

/* ---------- 2 · terreno ---------- */
function datosTerreno(R, m) {
  let s = `<h3>Terreno</h3>`;
  let z = 0;
  const conCc = m.estratos.some(e => +e.Cc > 0);
  s += tabla(['Estrato', 'Desde (m)', 'Hasta (m)', 'γ (kN/m³)', 'E (MPa)', 'ν', 'N SPT', 'cu (kPa)',
              ...(conCc ? ['Cc', 'e0', 'OCR'] : [])], m.estratos.map((e, i) => {
    const z0 = z; z += +e.e || 0;
    return [e.n, f2(z0), i === m.estratos.length - 1 ? '…' : f2(z), f1(+e.g), e.E ? f1(+e.E) : 'estimado',
            e.nu ? f2(+e.nu) : '—', e.N ? f0(+e.N) : '—', e.dr === 'coh' ? f0(+e.cu) : '—',
            ...(conCc ? [+e.Cc > 0 ? f2(+e.Cc) : '—', +e.e0 > 0 ? f2(+e.e0) : '—', +e.Cc > 0 ? f2(+e.OCR >= 1 ? +e.OCR : 1) : '—'] : [])];
  }), 'numerica ajustada');
  s += `<p class="nota">Profundidades desde la superficie del terreno; `
     + (m.agua && m.agua.sinAgua ? 'no se considera nivel freático, por decisión del redactor' : `nivel freático a ${f2(nfDe(m))} m`)
     + (R.U > 0 ? `, por encima de la cara inferior de la losa: subpresión de hasta ${f1(R.flotacion.u)} kPa, ${f0(R.U)} kN en total.` : '.')
     + '</p>';
  const sb = R.sub;
  if (sb.modelo === 'placa') {
    s += `<h3>Ensayo de carga con placa</h3>` + lista([
      ['Placa', `${f0(sb.Dp)} mm de diámetro`],
      ['Resultado', sb.porCategoria
        ? `explanada ${m.subsuelo.placa.categoria} (Norma 6.1-IC): Ev2 ≥ ${f0(sb.Ev2)} MPa; Ev1 tomado como Ev2/2,2 = ${f1(sb.Ev1)} MPa`
        : `Ev1 = ${f1(sb.Ev1)} MPa · Ev2 = ${sb.Ev2 ? f1(sb.Ev2) : '—'} MPa` + (sb.K ? ` · Ev2/Ev1 = ${f2(sb.K)}` : '')
          + (sb.categoria ? ` · explanada ${sb.categoria}` : '')],
      ['Módulo de cálculo', `${sb.ciclo} = ${f1(sb.Ev)} MPa`],
      ['Balasto de la placa', `kp = Ev/(1,5·r) = ${f0(sb.kp / 1000)} MN/m³`],
      ['Balasto de la losa', `${f0(sb.ksB / 1000)} MN/m³ por el ancho (CTE E.${sb.granular ? (sb.Dp === 600 ? '10' : '7') : (sb.Dp === 600 ? '9' : '6')}, `
        + `terreno ${sb.granular ? 'granular' : 'cohesivo'}) y ${f0(sb.ksBL / 1000)} MN/m³ con la forma (E.8)`],
      ['Tensión admisible', `${f0(Math.min(sb.sadmAsiento, sb.sadmHund))} kPa: por asiento ks·s = ${f0(sb.sadmAsiento)} kPa `
        + `(s = ${f0(R.EX.asiento)} mm), por hundimiento qh/3 = ${f0(sb.sadmHund)} kPa`],
    ]);
    s += `<p class="nota">El CTE (E.5.9) advierte que el balasto de un ensayo de placa puede no representar una losa, por el `
       + `efecto de escala; conviene contrastarlo con la deformabilidad del terreno en toda la zona de influencia.</p>`;
  } else s += lista(sb.modelo === 'perfil' ? [
    ['Profundidad de influencia', `H = ${f2(sb.H)} m, con m = ${f2(sb.m)} y presión neta ${f1(sb.qn)} kPa`],
    ['Deformabilidad media en H', `E = ${f1(sb.Emed)} MPa · ν = ${f2(sb.numed)}, medias ponderadas por espesor`],
    ['Parámetros del terreno', `C1 = ${f0(sb.C1)} kN/m³ · C2 = ${f0(sb.C2)} kN/m, por la igualdad de flexibilidades de una `
      + `zapata corrida rígida de ancho 2b = ${f2(2 * sb.b)} m (el lado menor) sobre el modelo de dos parámetros y sobre `
      + `una capa elástica de espesor H (Kuklík, 1984)`],
  ] : [['Parámetros del terreno', sb.modelo === 'balasto' ? `k = ${f0(sb.C1)} kN/m³`
    : `C1 = ${f0(sb.C1)} kN/m³ · C2 = ${f0(sb.C2)} kN/m`]]);
  return s;
}

/* ---------- 3 · cargas y planta ---------- */
function cargasYPlanta(R, m) {
  const c = m.cargas;
  let s = `<h3>Cargas</h3>`;
  s += tabla(['Carga', 'Situación', 'Dimensiones', 'G', 'Q'], [
    ['Peso propio', 'toda la losa', `${f2(R.h)} m`, `${f1(R.mat.peso * R.h)} kPa`, '—'],
    ...(+c.uniforme.G || +c.uniforme.Q ? [['Repartida', 'toda la losa', '—', `${f1(+c.uniforme.G)} kPa`, `${f1(+c.uniforme.Q)} kPa`]] : []),
    ...c.pilares.map((p, i) => [`Pilar P${i + 1}`, `(${f2(p.x)}; ${f2(p.y)})`, `${f2(p.bx)} × ${f2(p.by)} m`, `${f0(p.G)} kN`, `${f0(p.Q)} kN`]),
    ...c.lineas.map((l, i) => [`Muro M${i + 1}` + (+l.hw > 0 && +l.t > 0 ? ' (rígido)' : ''), `(${f2(l.x0)}; ${f2(l.y0)}) – (${f2(l.x1)}; ${f2(l.y1)})`,
                               +l.hw > 0 && +l.t > 0 ? `t ${f2(+l.t)} · hw ${f2(+l.hw)} m` : '—', `${f1(l.G)} kN/m`, `${f1(l.Q)} kN/m`]),
    ...c.zonas.map((z2, i) => [`Zona Z${i + 1}`, `(${f2(z2.x0)}; ${f2(z2.y0)}) – (${f2(z2.x1)}; ${f2(z2.y1)})`, '—', `${f1(z2.G)} kPa`, `${f1(z2.Q)} kPa`]),
  ]);
  const conM = c.pilares.filter(p => ['MxG', 'MyG', 'MxQ', 'MyQ', 'HxG', 'HyG', 'HxQ', 'HyQ'].some(k => +p[k]));
  if (conM.length) {
    s += tabla(['Pilar', 'Mx G', 'My G', 'Mx Q', 'My Q', 'Hx G', 'Hy G', 'Hx Q', 'Hy Q'],
      c.pilares.map((p, i) => [p, i]).filter(([p]) => conM.includes(p)).map(([p, i]) => [`P${i + 1}`,
        ...['MxG', 'MyG', 'MxQ', 'MyQ', 'HxG', 'HyG', 'HxQ', 'HyQ'].map(k => f1(+p[k] || 0))]), 'numerica');
    s += `<p class="nota">Momentos (kN·m) en la base de los pilares: Mx el del plano xz, positivo cuando aprieta la cara +x; My el `
       + `del plano yz. Cortantes (kN) en el sentido de los ejes, que suman su momento por el semicanto de la losa.</p>`;
  }
  const pts = (m.subsuelo.pilotes || []).filter(p => isFinite(+p.x));
  if (pts.length) s += tabla(['Pilote', 'x (m)', 'y (m)', 'D (m)', 'K (MN/m)', 'Radm (kN)'],
    pts.map((p, i) => [`Pt${i + 1}`, f2(+p.x), f2(+p.y), f2(+p.D), f0(+p.K), +p.Radm > 0 ? f0(+p.Radm) : '—']), 'numerica');
  s += figura(() => plantaLosa(m, R.malla, { alto: 430 }), 1, 'Planta de la losa con la malla, los pilares, los muros, las zonas '
    + 'cargadas, las zonas de canto y los pilotes.');
  /* 3.14.2: la perspectiva de la losa, como se ve en la vista inicial */
  s += `<div class="junto"><h3>Perspectiva de la losa</h3>`
     + figura(() => losa3D(m, R, { ...camaraLosaInicial(), informe: true }, 'transparente') || '', 2,
              'Perspectiva de la losa a su profundidad, con los pilares, los muros y los pilotes, y el terreno por estratos en transparencia.')
     + `</div>`;
  return s;
}

/* ---------- 3 bis · tráfico rodado: datos, método y posiciones pésimas ---------- */
function trafico(R, m) {
  const TR = R.trafico, t = m.trafico || {};
  if (!TR) return [];
  let s = `<h2>Tráfico rodado</h2>`;
  const zonas = (t.zonas || []).filter(z => +z.bx > 0 && +z.by > 0);
  s += lista([
    ['Por dónde circulan', zonas.length ? zonas.map((z, i) => `C${i + 1}: centro (${f2(+z.x)}; ${f2(+z.y)}), ${f2(+z.bx)} × ${f2(+z.by)} m`).join(' · ')
      : 'por toda la losa'],
    ['Sentido de la marcha', { ambas: 'a lo largo de x y de y, en los dos sentidos', x: 'a lo largo de x, en los dos sentidos',
      y: 'a lo largo de y, en los dos sentidos' }[t.direccion || 'ambas']],
    ['Ruedas y borde', `a ${f2(+t.margen || 0)} m o más del borde de la losa y de los huecos; ni las ruedas ni el gálibo pisan pilares ni muros`],
    ['Reparto de la carga', `cada huella a 45° por ${+t.pavimento > 0 ? `${f2(+t.pavimento)} m de pavimento y ` : ''}la mitad del canto, hasta el plano `
      + 'medio de la losa (UNE-EN 1991-2, 4.3.6); para el punzonamiento, la huella sobre la losa'],
    ['Método', 'cada vehículo, de uno en uno, en todas las posiciones en que cabe: una alejada de bordes, huecos, zonas de canto, '
      + 'pilotes y muros rígidos, y una malla de posiciones más tupida junto a los bordes del espacio libre, más las pésimas para el '
      + 'punzonamiento de cada rueda y de cada pilar. Cada posición se resuelve con la rigidez de la losa sin tráfico y se suma a las '
      + 'tres combinaciones; entre dos posiciones el vehículo se traslada con su efecto, y la solución interior se traslada a todo el '
      + 'espacio libre. En cada punto se toma lo peor: momentos de Wood-Armer (armado y fisuración), cortante y presión sobre el terreno'],
    ['Lo que no entra', 'los asientos, la distorsión entre pilares y la consolidación, que son de las cargas que se quedan, y las '
      + 'fuerzas de frenado'],
  ]);
  s += tabla(['Vehículo', 'φ', 'ψ2', 'q (kN/m²)', 'Carga (kN)', 'Con φ (kN)', 'Gálibo (m)', 'Posiciones'],
    TR.vehiculos.map((vh, i) => {
      const v = (t.vehiculos || [])[i] || {}, G = galiboDe(v);
      return [`${i + 1} · ${vh.nombre}`, f2(vh.phi), f2(vh.psi2), f1(vh.q), f1(cargaTotal(v)), f1(vh.total),
              `${f2(G.largo)} × ${f2(G.ancho)}`, vh.sinSitio ? 'no cabe' : `${vh.posiciones} de ${vh.posibles}`];
    }), 'numerica ajustada');
  const fuentes = (t.vehiculos || []).map((v, i) => (v.fuente ? `${i + 1}: ${v.fuente}` : '')).filter(Boolean);
  if (fuentes.length) s += `<p class="nota">${fuentes.map(esc).join('<br>')}</p>`;
  const hojas = [s];
  /* las ruedas de cada vehículo, con su planta */
  let s2 = `<h2>Tráfico rodado · vehículos</h2>`;
  (t.vehiculos || []).forEach((v, i) => {
    const H = huellasDe(v);
    s2 += `<h3>${i + 1} · ${esc(v.nombre)}</h3>`;
    s2 += `<div class="fila-vehiculo">`
       + `<div>` + tabla(['Huella', 'x (m)', 'y (m)', 'l × b (m)', 'P (kN)'],
         H.map((h, k) => [String(k + 1), f2(h.x), f2(h.y), `${f2(h.l)} × ${f2(h.b)}`, f1(h.P)]), 'numerica ajustada')
       + `</div><div>${dibujoVehiculo(v, { ancho: 300, alto: 180 })}</div></div>`;
  });
  s2 += `<p class="nota">Huellas desde el centro del vehículo: x en el sentido de la marcha, y a su izquierda; P estática, sin el impacto.</p>`;
  hojas.push(s2);
  /* posiciones pésimas y punzonamiento bajo las ruedas */
  let s3 = `<h2>Tráfico rodado · resultados</h2>`;
  s3 += figura(() => traficoLosa(m, R, { alto: 430, titulo: false }), 'T1', 'Zonas de circulación y posiciones que mandan de cada vehículo: '
    + 'a, el mayor momento abajo; b, arriba; c, la mayor presión sobre el terreno; d, el peor punzonamiento bajo las ruedas.');
  const filasP = TR.vehiculos.filter(vh => vh.punz).map(vh => {
    const z = vh.punz;
    return [`${vh.indice + 1} · ${vh.nombre}`, `${z.grupo ? 'ruedas juntas' : 'una rueda'} · ${z.posicion}`, f0(z.VEd), f2(z.a), f2(z.vEd), f2(z.vRd),
            z.ok ? 'CUMPLE' : (z.vEd0 > z.vRdMax ? 'NO CUMPLE: más canto' : 'NO CUMPLE')];
  });
  if (filasP.length) {
    s3 += `<h3>Punzonamiento bajo las ruedas</h3>`;
    s3 += tabla(['Vehículo', 'Caso pésimo', 'VEd (kN)', 'a (m)', 'vEd (MPa)', 'vRd (MPa)', 'Resultado'], filasP, 'numerica ajustada');
    s3 += `<p class="nota">UNE-EN 1992-1-1, 6.4.4(2), con la huella como área cargada y VEd = γQ·φ·P: se descuenta la reacción del `
       + 'terreno dentro del perímetro (menos el peso propio y las otras cargas que caen dentro), se busca el perímetro pésimo entre la '
       + 'huella y 2d, con el perímetro cortado por los bordes y los huecos; β = 1 para una rueda interior (carga centrada), 1,4 en borde '
       + 'y 1,5 en esquina. Las ruedas a menos de 4d se comprueban también juntas. Aquí no se admiten cercos: tendrían que ir en toda la '
       + 'zona de paso.</p>';
  }
  const conRuedas = R.punz.filter(z => z.conTrafico);
  if (conRuedas.length) s3 += `<p class="nota">Pilares con ruedas al lado, que cargan dentro de su perímetro de control: `
    + conRuedas.map(z => `P${z.i + 1} (${esc(z.conTrafico)})`).join(', ') + '. Su punzonamiento se da con esa posición.</p>';
  hojas.push(s3);
  return hojas;
}

/* ---------- 4 · terreno: asientos y presiones ---------- */
function terreno(R, m) {
  const P = R.presiones, A = R.asientos, EX = R.EX;
  let s = `<h2>Resultados · terreno</h2>`;
  s += lista([
    ['Equilibrio', `carga ${f0(R.C.CAR.total)} kN; reacción del terreno ${f0(R.C.CAR.sol.reaccionTerreno)} kN`
      + (R.C.CAR.sol.reaccionBorde > 0 ? `, de ella ${f0(R.C.CAR.sol.reaccionBorde)} kN en el borde` : '')
      + (R.pilotes.length ? `; pilotes ${f0(R.C.CAR.sol.reaccionApoyos)} kN (${f0(100 * R.repartoPilotes)} %)` : '')],
    ['Tensión admisible', `σadm ${f0(P.sadm)} kPa, ${{ estudio: 'la del estudio geotécnico', asiento: 'del ensayo de placa por asiento',
      hundimiento: 'por hundimiento' }[P.origenSadm]}`],
    ['Tensión media', `${f1(P.pmed)} kPa · ${cumple(P.pmed <= P.sadm)}`],
    ['Tensión máxima', `${f1(P.pmax)} kPa en (${f2(P.enMax.x)}; ${f2(P.enMax.y)})`
      + (P.porLineal ? `, la del reparto lineal con la excentricidad de la resultante (el modelo da ${f1(P.pmaxModelo)} kPa bajo la losa)` : '')
      + ` · 1,25·σadm ${f0(1.25 * P.sadm)} kPa · ${cumple(P.pmax <= 1.25 * P.sadm)}`],
    ['Hundimiento (CTE anejo F)', `qh ${f0(R.hund.qh)} kPa sobre ${f2(R.hund.Bs)} × ${f2(R.hund.Ls)} m en «${R.hund.estrato}»`
      + `${R.hund.fase === 'CP' ? ', sin drenaje' : ''}`
      + (R.hund.tB > 1e-9 || R.hund.tL > 1e-9 ? ` · inclinación H/V ${f2(R.hund.tB)} y ${f2(R.hund.tL)}` : '')
      + (R.hund.comb ? ` · ${R.hund.comb}` : '') + ` · FS = ${abajo(R.hund.FS)} · ${cumple(R.hund.FS >= 3)}`],
    ...(R.desliz ? [['Deslizamiento (CTE 4.2.3.1)', `H = ${f0(R.desliz.H)} kN; resiste ${f0(R.desliz.R)} kN `
      + (R.desliz.und ? `(cu·A, sin drenaje)` : `(N·tan(¾·φ′) con N = ${f0(R.desliz.N)} kN)`) + ` · ${R.desliz.comb || 'G + Q'} · FS = ${abajo(R.desliz.FS)} · ${cumple(R.desliz.ok)}`]] : []),
    ...(R.flotacion ? [['Subpresión (CTE 7.4.3)', `U = ${f0(R.flotacion.U)} kN`
      + (R.flotacion.Qup > 0.01 ? ` + 1,5·Q ascendente (${f0(R.flotacion.Qup)} kN) = ${f0(R.flotacion.destab)} kN` : '') + ` frente a 0,9·G = ${f0(0.9 * R.flotacion.G)} kN · `
      + `${cumple(R.flotacion.ok)}`]] : []),
    ['Asiento máximo', `${f1(A.wmax * 1000)} mm en (${f2(A.enMax.x)}; ${f2(A.enMax.y)}) · límite ${f0(EX.asiento)} mm`],
    ...(A.dist ? [['Distorsión angular', `1/${f0(1 / Math.max(A.dist.beta, 1e-9))} entre P${A.dist.i + 1} y P${A.dist.j + 1} · límite 1/${f0(EX.distorsion)}`]] : []),
    ['Superficie despegada', `${f1(100 * R.despegue.CAR)} % en servicio · ${f1(100 * R.despegue.ELU)} % en ELU`],
  ]);
  s += figura(() => mapaLosa(m, R, R.C.CAR.campos.nodo.w, { factor: 1000, unidad: 'mm', rampa: 'azul', alto: 450,
    titulo: 'Asientos (combinación característica)' }), 3, 'Asientos con las cargas de servicio.');
  return s;
}

/* ---------- 5 · pilares, pilotes y asientos a largo plazo ---------- */
function pilaresYPilotes(R, m) {
  if (!R.tablaPilares.length && !R.pilotes.length) return null;
  let s = `<h2>Resultados · pilares y pilotes</h2>`;
  if (R.tablaPilares.length) {
    s += `<h3>En cada pilar</h3>`;
    s += tabla(['Pilar', 'N (kN)', 'Mx · My (kN·m)', 'Asiento (mm)', R.cons ? 'A largo plazo (mm)' : null, 'Presión (kPa)', 'Punzonamiento']
      .filter(Boolean), R.tablaPilares.map(t => [t.nombre, f0(t.N), `${f0(t.Mx)} · ${f0(t.My)}`, f1(t.w * 1000),
        ...(R.cons ? [f1(t.wLp * 1000)] : []), f0(t.p),
        t.punz.armadura ? `cercos ${t.punz.armadura.ramas} × ${t.punz.armadura.perimetros} Ø${t.punz.armadura.phi}`
          : `${f0(100 * t.punz.vEd / t.punz.vRd)} %` + (t.punz.ok ? '' : ' · NO CUMPLE')]), 'numerica ajustada');
    s += `<p class="nota">N, Mx y My con las cargas de servicio (G + Q); asiento y presión media bajo la sección del pilar, en `
       + `servicio; punzonamiento, aprovechamiento con las cargas de cálculo.</p>`;
  }
  if (R.pilotes.length) {
    s += `<h3>Pilotes</h3>`;
    s += tabla(['Pilote', 'Asiento (mm)', 'Carga en servicio (kN)', 'Casi permanente (kN)', 'De cálculo (kN)', 'Admisible (kN)', 'Resultado'],
      R.pilotes.map(p => [`Pt${p.i + 1}`, f1(p.w * 1000), f0(p.Rcar), f0(p.Rcp), f0(p.Relu), p.Radm > 0 ? f0(p.Radm) : '—',
        p.Rcar < 0 ? 'tracción' : p.Radm > 0 ? (p.ok ? 'CUMPLE' : 'NO CUMPLE') : '—']), 'numerica ajustada');
    s += `<p class="nota">Los pilotes, muelles de rigidez K en su eje, se reparten la carga con el terreno según sus rigideces: `
       + `llevan el ${f0(100 * R.repartoPilotes)} % de la carga de servicio.</p>`;
  }
  if (R.cons) {
    s += `<h3>Asiento a largo plazo por consolidación</h3>`;
    s += tabla(['Punto', 'Modelo, casi permanente (mm)', 'Edométrico (mm)', 'Elástico en las arcillas (mm)', 'A largo plazo (mm)'],
      R.cons.puntos.map(q => [q.nombre, f1(q.w * 1000), f1(q.sOed * 1000), f1(q.sEl * 1000), f1(q.wLp * 1000)]), 'numerica ajustada');
    s += `<p class="nota">En ${R.cons.estratos.join(', ')}, s = Σ Cs/(1+e0)·Δz·log(σ′p/σ′0) + Cc/(1+e0)·Δz·log(σ′f/σ′p), con el `
       + `incremento de tensión de la presión casi permanente neta repartido con Boussinesq; si es mayor que lo que da el modelo `
       + `elástico en esas arcillas (Δσ·Δz/Eoed), la diferencia se suma al asiento del modelo.`
       + (R.cons.superaSigmaP.length ? ' La carga supera la presión de preconsolidación: el CTE (F.1.2.4) pide un estudio especializado.' : '')
       + '</p>';
  }
  return s;
}

/* ---------- 6 · cortes ---------- */
function cortes(R, m) {
  const pil = m.cargas.pilares || [];
  if (!pil.length) return null;
  /* por el pilar más cargado, en las dos direcciones */
  let k = 0;
  pil.forEach((p, i) => { if ((+p.G || 0) + (+p.Q || 0) > (+pil[k].G || 0) + (+pil[k].Q || 0)) k = i; });
  const p = pil[k];
  let s = `<h2>Resultados · cortes por el pilar P${k + 1}</h2>`;
  s += figura(() => corteLosa(m, R, corte(R, 'x', p.y), { alto: 470 }), 4, `Corte por y = ${f2(p.y)} m: asiento y presión `
    + 'sobre el terreno en servicio, y momentos de cálculo.');
  s += figura(() => corteLosa(m, R, corte(R, 'y', p.x), { alto: 470 }), 5, `Corte por x = ${f2(p.x)} m.`);
  return s;
}

/* ---------- 7 · momentos ---------- */
function momentos(R, m) {
  const n = R.C.ELU.campos.nodo;
  const ext = v => [Math.min(...v), Math.max(...v)];
  const [x0, x1] = ext(n.mx), [y0, y1] = ext(n.my), [z0, z1] = ext(n.mxy);
  let s = `<h2>Resultados · esfuerzos de cálculo (ELU)</h2>`;
  s += tabla(['Momento', 'Mínimo (kN·m/m)', 'Máximo (kN·m/m)'], [
    ['mx', f1(x0), f1(x1)], ['my', f1(y0), f1(y1)], ['mxy', f1(z0), f1(z1)]], 'numerica');
  s += `<p class="nota">Positivos con tracción en la cara inferior. Los mapas son los del modelo, con los picos bajo los pilares`
     + (R.trafico ? ', sin el tráfico: el armado se hace con la envolvente de los vehículos en todas sus posiciones.' : '.')
     + (R.picos.length ? ` Para armar se toma bajo cada pilar y pilote el momento de su cara (EC2 5.3.2.2): `
       + R.picos.map(p => `${p.nombre} ${f0(p.pico)} → ${f0(p.cara)}`).join(' · ') + ' kN·m/m.' : '') + '</p>';
  s += figura(() => mapaLosa(m, R, n.mx, { unidad: 'kN·m/m', divergente: true, alto: 400, titulo: 'Momento mx (ELU)' }),
              6, 'Momento mx de cálculo.');
  s += figura(() => mapaLosa(m, R, n.my, { unidad: 'kN·m/m', divergente: true, alto: 400, titulo: 'Momento my (ELU)' }),
              7, 'Momento my de cálculo.');
  return s;
}

/* ---------- 8 · armado y punzonamiento ---------- */
function armado(R, m) {
  const a = R.arm, mat = R.mat, cm = cuantiasMinimas(mat.A.id);
  let s = `<h2>Armado</h2>`;
  const mi = (a.mallas || {}).inf || a.base, ms = (a.mallas || {}).sup || a.base;
  const minimo = `la cuantía mínima es de ${f1(1000 * cm.zapataCara)} ‰ por cara (${f0(a.AsMin)} mm²/m)`;
  s += `<p>` + ({
    unica: `La misma malla, ${textoBarras(mi)} (${f0(mi.As)} mm²/m), en las dos caras y en las dos direcciones, sin refuerzos; ${minimo}.`,
    caras: `Una malla por cara, la misma en x y en y y sin refuerzos: abajo ${textoBarras(mi)} (${f0(mi.As)} mm²/m) y arriba `
      + `${textoBarras(ms)} (${f0(ms.As)} mm²/m); ${minimo}.`,
    refuerzo: `Malla base ${textoBarras(a.base)} (${f0(a.base.As)} mm²/m) en las dos caras y direcciones, con ${minimo}, y en cada cara un `
      + `mismo refuerzo en x y en y donde no basta, en las zonas de las figuras 7 y 8.`,
    capas: `Malla base ${textoBarras(a.base)} (${f0(a.base.As)} mm²/m) en las dos caras y direcciones, con ${minimo}, y refuerzos `
      + `intercalados donde no basta, en las zonas de las figuras 7 y 8.`,
  }[a.esquema] || '') + (a.kgAjustado ? ` Es el armado más sencillo que no pasa del acero del más ajustado (${f0(a.kgAjustado)} kg) `
      + `más un ${f0(R.EX.simplificar)} %: ${f0(a.kg)} kg con solapes.` : '') + `</p>`;
  s += tabla(['Capa', 'Md máx (kN·m/m)', 'As nec (mm²/m)', 'Malla', 'Refuerzo', 'Zonas', 'As total (mm²/m)', 'wk (mm)'],
    a.capas.map(c => [c.nom, f1(c.Mmax), f0(c.AsMax), textoBarras(c.base || a.base), c.refuerzo ? textoBarras(c.refuerzo) : '—',
                       String(R.plano.zonas.filter(z => z.capa === c.id).length), f0(c.AsTotal), f2(c.wk)]), 'numerica ajustada');
  s += `<h3>Cortante fuera de pilares y pilotes</h3>` + lista([
    ['Cortante pésimo', `${f1(R.cortante.vMax)} kN/m${R.cortante.vEn ? ` en (${f2(R.cortante.vEn.x)}; ${f2(R.cortante.vEn.y)})` : ''}`],
    ['Resistencia sin armadura', `VRd,c = ${f1(R.cortante.VRd)} kN/m con la malla menor · ${cumple(R.cortante.ok)}`],
  ]);
  s += `<h3>Punzonamiento</h3>`;
  const fila = (n, z) => [n, `${z.posicion} · β ${f2(z.beta)}`, f0(z.VEd), f2(z.a), f0(z.dV), f2(z.vEd), f2(z.vRd),
    z.armadura ? `cercos ${z.armadura.ramas} × ${z.armadura.perimetros} Ø${z.armadura.phi} a ${f2(z.armadura.sr)} m`
      : z.ok ? 'CUMPLE' : 'NO CUMPLE'];
  s += tabla(['Apoyo', 'Posición', 'VEd (kN)', 'a (m)', 'Reacción descontada (kN)', 'vEd (MPa)', 'vRd (MPa)', 'Resultado'], [
    ...R.punz.map(z => fila(`P${z.i + 1}`, z)),
    ...R.punzRecrecidos.map(z => fila(`Recrecido ${z.cols.map(i => 'P' + (i + 1)).join(', ')}`, z)),
    ...R.punzPilotes.map(z => fila(`Pt${z.i + 1}`, z)),
  ], 'numerica ajustada');
  const conCercos = [...R.punz, ...R.punzRecrecidos, ...R.punzPilotes].filter(z => z.armadura);
  s += `<p class="nota">vRd = 0,12·k·(100·ρ·fck)^⅓·2d/a, con vmín del anejo nacional; en la cara del pilar, vEd ≤ vRd,máx = `
     + `0,4·ν·fcd. Con momentos en un pilar interior, β = 1 + √Σ(k·e·u1/W1)² (6.4.3(3)); en borde y esquina, 1,4 y 1,5.`
     + (conCercos.length ? ` Cercos (6.52): vRd,cs = 0,75·vRd,c + 1,5·(d/sr)·Asw·fywd,ef/(u1·d), el primer perímetro a 0,5d `
       + 'de la cara y el último a no más de 1,5d del perímetro en que ya no hacen falta.' : '') + '</p>';
  s += `<h3>Mediciones</h3>`;
  s += tabla(['Partida', 'Cantidad'], [
    ['Hormigón ' + R.mat.H.nom, `${f1(R.med.hormigon)} m³`],
    ['Hormigón de limpieza, 10 cm', `${f1(R.med.limpieza)} m³`],
    ['Acero ' + R.mat.A.id + ' en mallas (con un 10 % de solapes)', `${f0(R.med.aceroBase * 1.1)} kg`],
    ...(R.med.aceroRef > 0 ? [['Acero ' + R.mat.A.id + ' en refuerzos (con un 10 % de solapes)', `${f0(R.med.aceroRef * 1.1)} kg`]] : []),
    ...(R.med.acePunz > 0 ? [['Cercos de punzonamiento', `${f0(R.med.acePunz)} kg`]] : []),
    ['Total de acero · cuantía', `${f0(R.med.acero)} kg · ${f0(R.med.cuantia)} kg/m³`],
  ], 'numerica');
  return s;
}

/* ---------- 9 · refuerzos ---------- */
function refuerzos(R, m) {
  if (!R.plano.zonas.length) return null;
  let s = `<h2>Refuerzos</h2>`;
  s += tabla(['Zona', 'Capa', 'x (m)', 'y (m)', 'Barras', 'Longitud (m)', 'Peso (kg)'],
    R.plano.zonas.map(z => [z.id, z.nom, `${f2(z.x0)} – ${f2(z.x1)}`, `${f2(z.y0)} – ${f2(z.y1)}`,
                            `${z.barras} Ø${z.phi} c/${z.s}`, f2(z.L), f0(z.kg)]), 'numerica ajustada');
  s += `<p class="nota">Cada zona agrupa las barras de la misma longitud: donde la malla base no basta, alargada en la dirección `
     + `de las barras lo que pide su anclaje (UNE-EN 1992-1-1, 8.4.3), sin salir de la losa. Total ${f0(R.plano.kg)} kg sin solapes.</p>`;
  return s;
}

/* ---------- 10 · plano de armado ---------- */
function plano(R, m) {
  let s = `<h2>Plano de armado</h2>`;
  const conRef = R.plano.zonas.length > 0;
  s += figura(() => planoArmadoLosa(m, R, 'inf', { alto: 470, titulo: false }), 8, `Cara inferior: malla${conRef ? ' y refuerzos' : ''}.`);
  s += figura(() => planoArmadoLosa(m, R, 'sup', { alto: 470, titulo: false }), 9, `Cara superior: malla${conRef ? ' y refuerzos' : ''}.`);
  return s;
}

/* ---------- 11 · verificaciones: en una hoja o, si son muchas, en dos ---------- */
function verificaciones(R, m, version) {
  let s = `<h2>Verificaciones</h2>`;
  const filas = f => R.comp.filter(f).map(x => [x.c + (x.els ? ' (servicio)' : ''), x.v, x.e, x.ok ? 'CUMPLE' : 'NO CUMPLE']);
  const CAB = ['Comprobación', 'Obtenido', 'Exigido', 'Resultado'];
  const hojas = [];
  s += `<h3>Terreno</h3>` + tabla(CAB, filas(x => x.g === 'terreno'), 'verif');
  s += `<h3>Armado</h3>` + tabla(CAB, filas(x => x.g === 'armado'), 'verif');
  if (R.comp.length > 22) { hojas.push(s); s = `<h2>Verificaciones (sigue)</h2>`; }
  s += `<h3>Punzonamiento</h3>` + tabla(CAB, filas(x => x.g === 'punzonamiento'), 'verif');
  /* VII (reserva V11): las notas de las comprobaciones (criterios adoptados) también en la nota de cálculo */
  const conNota = R.comp.filter(x => x.n);
  if (conNota.length) s += `<h3>Criterios de las comprobaciones</h3>` + conNota.map(x => `<p class="nota"><b>${esc(x.c)}.</b> ${esc(x.n)}.</p>`).join('');
  s += `<p class="veredicto-informe ${R.ok ? 'ok' : 'mal'}">La losa ${R.ok ? 'CUMPLE' : 'NO CUMPLE'}</p>`;   // R30
  if (!R.okServicio) s += `<p class="nota">Hay comprobaciones de servicio sin cumplir: se informan y no limitan la valoración final.</p>`;
  if ((R.avisos || []).length) s += `<h3>Avisos del cálculo</h3><ul class="avisos-informe">${R.avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>`;
  s += `<h3>Alcance</h3><p class="nota">Herramienta de predimensionamiento y comprobación. No sustituye al proyecto ni al `
     + `estudio geotécnico, del que deben salir los parámetros del terreno. Placa delgada, con zonas de canto distinto; no se `
     + `consideran el sismo, las fases de construcción ni la interacción con la estructura, salvo la rigidez de los muros `
     + `que se indican.</p>`;
  if (version) s += `<p class="nota">Versión del cálculo ${esc(version)} · Losas de cimentación.</p>`;
  hojas.push(s);
  return hojas;
}
