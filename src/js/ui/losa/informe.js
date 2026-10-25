/* ============================================================
   HINCA Suite · Losas · Nota de cálculo
   ------------------------------------------------------------
   El documento A4 de los otros módulos, con la cabecera de la
   obra en cada hoja:

     Entrada de datos · Terreno y cargas (con la planta)
     Resultados: terreno (asientos y presiones), momentos,
     armado y punzonamiento · Mediciones y verificaciones
   ============================================================ */
import { hoja, lista, tabla, esc, fecha } from '../informe.js';
import { textoBarras } from '../../core/muro/seccion.js';
import { cuantiasMinimas } from '../../core/muro/materiales.js';
import { plantaLosa, mapaLosa } from './dibujos.js';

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
  const paginas = [entradaDatos(R, m), datosTerreno(R, m), cargasYPlanta(R, m), terreno(R, m), momentos(R, m),
                   armado(R, m), verificaciones(R, m, version)];
  return `<div class="informe">${paginas.map(c => hoja(m, c)).join('')}</div>`;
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
                   c1c2: 'Winkler-Pasternak con C1 y C2 dados', balasto: 'Winkler con módulo de balasto' }[R.sub.modelo];
  s += `<h3>Configuración</h3>` + lista([
    ['Método', 'elementos finitos de placa delgada (Kirchhoff), rectangulares conformes de Bogner-Fox-Schmit, '
      + `${R.malla.elementos.length} elementos y ${R.malla.nodos.length} nodos`],
    ['Terreno', modelo + (m.subsuelo.sinTraccion !== false ? ', sin tracciones' : '')
      + (m.subsuelo.borde !== false && R.sub.C2 > 0 ? '; el terreno de fuera de la losa, como muelle √(C1·C2) en el borde' : '')],
    ['Combinaciones', `ELU ${f2(EX.gG)}·G + ${f2(EX.gQ)}·Q (armado y punzonamiento) · característica G + Q `
      + `(terreno y asientos) · casi permanente G + ${f2(EX.psi2)}·Q (fisuración)`],
    ['Acciones en el armado', EX.armado],
    ['Armado', 'momentos de Wood-Armer en las cuatro capas; flexión con el diagrama rectangular y fisuración según '
      + 'el apartado 7.3.4 del Código Estructural (UNE-EN 1992-1-1)'],
    ['Punzonamiento', 'UNE-EN 1992-1-1, 6.4.4(2) para losas de cimentación: se descuenta la reacción del terreno '
      + 'dentro del perímetro de control, buscando el pésimo entre la cara del pilar y 2d'],
  ]);
  s += `<h3>Geometría</h3>`;
  s += tabla(['Elemento', 'x0 (m)', 'y0 (m)', 'x1 (m)', 'y1 (m)'], [
    ...g.partes.map((r, i) => [`Rectángulo ${i + 1}`, f2(r.x0), f2(r.y0), f2(r.x1), f2(r.y1)]),
    ...(g.huecos || []).map((r, i) => [`Hueco ${i + 1}`, f2(r.x0), f2(r.y0), f2(r.x1), f2(r.y1)]),
  ], 'numerica');
  s += lista([
    ['Superficie', `${f1(R.A)} m²`], ['Canto', `${f2(+g.h)} m`],
    ['Cara inferior bajo el terreno', `${f2(+g.D)} m`], ['Tamaño de la malla', `${f2(+g.malla)} m, la mitad junto a los pilares`],
  ]);
  s += `<h3>Material</h3>` + lista([
    ['Hormigón', `${mat.H.nom} · fck ${f0(mat.H.fck)} MPa · Ecm ${f0(mat.H.Ecm)} MPa · ν ${f2(mat.nu)}`],
    ['Acero de armar', `${mat.A.id} · fyk ${f0(mat.A.fyk)} MPa`],
    ['Clase de exposición', mat.amb.nom],
    ['Recubrimientos', `inferior ${f0(mat.recInf)} mm · superior ${f0(mat.recSup)} mm`],
  ]);
  return s;
}

/* ---------- 2 · terreno ---------- */
function datosTerreno(R, m) {
  let s = `<h3>Terreno</h3>`;
  let z = 0;
  s += tabla(['Estrato', 'Desde (m)', 'Hasta (m)', 'γ (kN/m³)', 'E (MPa)', 'ν', 'N SPT', 'cu (kPa)'], m.estratos.map((e, i) => {
    const z0 = z; z += +e.e || 0;
    return [e.n, f2(z0), i === m.estratos.length - 1 ? '…' : f2(z), f1(+e.g), e.E ? f1(+e.E) : 'estimado',
            e.nu ? f2(+e.nu) : '—', e.N ? f0(+e.N) : '—', e.dr === 'coh' ? f0(+e.cu) : '—'];
  }), 'numerica ajustada');
  s += `<p class="nota">Profundidades desde la superficie del terreno; nivel freático a ${f2(+m.agua.nf)} m.</p>`;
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
    ['Deformabilidad media en H', `E = ${f1(sb.Emed)} MPa · ν = ${f2(sb.numed)}`],
    ['Parámetros del terreno', `C1 = ${f0(sb.C1)} kN/m³ · C2 = ${f0(sb.C2)} kN/m (C1 = Eoed/H, C2 = G·H/3)`],
  ] : [['Parámetros del terreno', sb.modelo === 'balasto' ? `k = ${f0(sb.C1)} kN/m³`
    : `C1 = ${f0(sb.C1)} kN/m³ · C2 = ${f0(sb.C2)} kN/m`]]);
  return s;
}

/* ---------- 3 · cargas y planta ---------- */
function cargasYPlanta(R, m) {
  const c = m.cargas;
  let s = `<h3>Cargas</h3>`;
  s += tabla(['Carga', 'Situación', 'Dimensiones', 'G', 'Q'], [
    ['Peso propio', 'toda la losa', `${f2(+m.geom.h)} m`, `${f1(R.mat.peso * m.geom.h)} kPa`, '—'],
    ...(+c.uniforme.G || +c.uniforme.Q ? [['Repartida', 'toda la losa', '—', `${f1(+c.uniforme.G)} kPa`, `${f1(+c.uniforme.Q)} kPa`]] : []),
    ...c.pilares.map((p, i) => [`Pilar P${i + 1}`, `(${f2(p.x)}; ${f2(p.y)})`, `${f2(p.bx)} × ${f2(p.by)} m`, `${f0(p.G)} kN`, `${f0(p.Q)} kN`]),
    ...c.lineas.map((l, i) => [`Muro M${i + 1}`, `(${f2(l.x0)}; ${f2(l.y0)}) – (${f2(l.x1)}; ${f2(l.y1)})`, '—', `${f1(l.G)} kN/m`, `${f1(l.Q)} kN/m`]),
    ...c.zonas.map((z2, i) => [`Zona Z${i + 1}`, `(${f2(z2.x0)}; ${f2(z2.y0)}) – (${f2(z2.x1)}; ${f2(z2.y1)})`, '—', `${f1(z2.G)} kPa`, `${f1(z2.Q)} kPa`]),
  ]);
  s += figura(() => plantaLosa(m, R.malla, { alto: 470 }), 1, 'Planta de la losa con la malla, los pilares, los muros y las zonas cargadas.');
  return s;
}

/* ---------- 3 · terreno: asientos y presiones ---------- */
function terreno(R, m) {
  const P = R.presiones, A = R.asientos, EX = R.EX;
  let s = `<h2>Resultados · terreno</h2>`;
  s += lista([
    ['Equilibrio', `carga ${f0(R.C.CAR.total)} kN, reacción del terreno ${f0(R.C.CAR.sol.reaccion)} kN, de ella `
      + `${f0(R.C.CAR.sol.reaccionBorde)} kN en el borde`],
    ['Tensión admisible', `σadm ${f0(P.sadm)} kPa, ${{ estudio: 'la del estudio geotécnico', asiento: 'del ensayo de placa por asiento',
      hundimiento: 'por hundimiento' }[P.origenSadm]}`],
    ['Tensión media', `${f1(P.pmed)} kPa · ${cumple(P.pmed <= P.sadm)}`],
    ['Tensión máxima', `${f1(P.pmax)} kPa en (${f2(P.enMax.x)}; ${f2(P.enMax.y)}) · 1,25·σadm ${f0(1.25 * P.sadm)} kPa · ${cumple(P.pmax <= 1.25 * P.sadm)}`],
    ['Hundimiento (CTE anejo F)', `qh ${f0(R.hund.qh)} kPa sobre ${f2(R.hund.Bs)} × ${f2(R.hund.Ls)} m en «${R.hund.estrato}»`
      + `${R.hund.fase === 'CP' ? ', sin drenaje' : ''} · FS = ${f2(R.hund.FS)} · ${cumple(R.hund.FS >= 3)}`],
    ['Asiento máximo', `${f1(A.wmax * 1000)} mm en (${f2(A.enMax.x)}; ${f2(A.enMax.y)}) · límite ${f0(EX.asiento)} mm`],
    ...(A.dist ? [['Distorsión angular', `1/${f0(1 / Math.max(A.dist.beta, 1e-9))} entre P${A.dist.i + 1} y P${A.dist.j + 1} · límite 1/${f0(EX.distorsion)}`]] : []),
    ['Superficie despegada', `${f1(100 * R.despegue.CAR)} % en servicio · ${f1(100 * R.despegue.ELU)} % en ELU`],
  ]);
  s += figura(() => mapaLosa(m, R, R.C.CAR.campos.nodo.w, { factor: 1000, unidad: 'mm', rampa: 'azul', alto: 470,
    titulo: 'Asientos (combinación característica)' }), 2, 'Asientos con las cargas de servicio.');
  return s;
}

/* ---------- 4 · momentos ---------- */
function momentos(R, m) {
  const n = R.C.ELU.campos.nodo;
  const ext = v => [Math.min(...v), Math.max(...v)];
  const [x0, x1] = ext(n.mx), [y0, y1] = ext(n.my), [z0, z1] = ext(n.mxy);
  let s = `<h2>Resultados · esfuerzos de cálculo (ELU)</h2>`;
  s += tabla(['Momento', 'Mínimo (kN·m/m)', 'Máximo (kN·m/m)'], [
    ['mx', f1(x0), f1(x1)], ['my', f1(y0), f1(y1)], ['mxy', f1(z0), f1(z1)]], 'numerica');
  s += `<p class="nota">Positivos con tracción en la cara inferior. Bajo los pilares los momentos son de pico, con el axil `
     + `repartido en la sección del pilar.</p>`;
  s += figura(() => mapaLosa(m, R, n.mx, { unidad: 'kN·m/m', divergente: true, alto: 420, titulo: 'Momento mx (ELU)' }),
              3, 'Momento mx de cálculo.');
  s += figura(() => mapaLosa(m, R, n.my, { unidad: 'kN·m/m', divergente: true, alto: 420, titulo: 'Momento my (ELU)' }),
              4, 'Momento my de cálculo.');
  return s;
}

/* ---------- 5 · armado y punzonamiento ---------- */
function armado(R, m) {
  const a = R.arm, mat = R.mat, cm = cuantiasMinimas(mat.A.id);
  let s = `<h2>Armado</h2>`;
  s += `<p>Malla base ${textoBarras(a.base)} (${f0(a.base.As)} mm²/m) en las dos caras y direcciones, que cubre la cuantía `
     + `mínima de ${f1(1000 * cm.zapataCara)} ‰ por cara (${f0(a.AsMin)} mm²/m); refuerzos intercalados donde no basta.</p>`;
  s += tabla(['Capa', 'Md máx (kN·m/m)', 'As nec (mm²/m)', 'Refuerzo', 'Zona (m²)', 'As total (mm²/m)', 'wk (mm)'],
    a.capas.map(c => [c.nom, f1(c.Mmax), f0(c.AsMax), c.refuerzo ? textoBarras(c.refuerzo) : '—', f1(c.Arefuerzo),
                       f0(c.AsTotal), f2(c.wk)]), 'numerica ajustada');
  s += `<h3>Cortante fuera de los pilares</h3>` + lista([
    ['Cortante máximo', `${f1(R.cortante.vMax)} kN/m${R.cortante.vEn ? ` en (${f2(R.cortante.vEn.x)}; ${f2(R.cortante.vEn.y)})` : ''}`],
    ['Resistencia sin armadura', `VRd,c = ${f1(R.cortante.VRd)} kN/m con la malla base · ${cumple(R.cortante.ok)}`],
  ]);
  s += `<h3>Punzonamiento</h3>`;
  s += tabla(['Pilar', 'Posición', 'VEd (kN)', 'a (m)', 'Reacción descontada (kN)', 'vEd (MPa)', 'vRd (MPa)', 'Resultado'],
    R.punz.map(z => [`P${z.i + 1}`, `${z.posicion} · β ${f2(z.beta)}`, f0(z.VEd), f2(z.a), f0(z.dV), f2(z.vEd), f2(z.vRd),
                     z.ok ? 'CUMPLE' : 'NO CUMPLE']), 'numerica ajustada');
  s += `<p class="nota">vRd = 0,12·k·(100·ρ·fck)^⅓·2d/a, con vmín del anejo nacional; d medio de la armadura inferior `
     + `${f2(R.punz[0] ? R.punz[0].d : 0)} m y ρ = ${R.punz[0] ? f2(1000 * R.punz[0].rho) : '—'} ‰. En la cara del pilar, `
     + `vEd ≤ vRd,máx = 0,4·ν·fcd.</p>`;
  s += `<h3>Mediciones</h3>`;
  s += tabla(['Partida', 'Cantidad'], [
    ['Hormigón ' + R.mat.H.nom, `${f1(R.med.hormigon)} m³`],
    ['Hormigón de limpieza, 10 cm', `${f1(R.med.limpieza)} m³`],
    ['Acero ' + R.mat.A.id + ' (malla base, refuerzos y un 10 % de solapes)', `${f0(R.med.acero)} kg`],
    ['Cuantía', `${f0(R.med.cuantia)} kg/m³`],
  ], 'numerica');
  return s;
}

/* ---------- 6 · verificaciones ---------- */
function verificaciones(R, m, version) {
  let s = `<h2>Verificaciones</h2>`;
  const filas = f => R.comp.filter(f).map(x => [x.c + (x.els ? ' (servicio)' : ''), x.v, x.e, x.ok ? 'CUMPLE' : 'NO CUMPLE']);
  const CAB = ['Comprobación', 'Obtenido', 'Exigido', 'Resultado'];
  s += `<h3>Terreno</h3>` + tabla(CAB, filas(x => x.g === 'terreno'), 'verif');
  s += `<h3>Armado</h3>` + tabla(CAB, filas(x => x.g === 'armado'), 'verif');
  s += `<h3>Punzonamiento</h3>` + tabla(CAB, filas(x => x.g === 'punzonamiento'), 'verif');
  s += `<p class="veredicto-informe ${R.ok && R.okServicio ? 'ok' : 'mal'}">La losa ${R.ok && R.okServicio ? 'CUMPLE' : 'NO CUMPLE'}</p>`;
  if ((R.avisos || []).length) s += `<h3>Avisos del cálculo</h3><ul class="avisos-informe">${R.avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>`;
  s += `<h3>Alcance</h3><p class="nota">Herramienta de predimensionamiento y comprobación. No sustituye al proyecto ni al `
     + `estudio geotécnico, del que deben salir los parámetros del terreno. Placa delgada de canto constante; no se `
     + `consideran el sismo, las fases de construcción ni la interacción con la estructura. Los momentos de pico bajo los `
     + `pilares pueden redistribuirse en proyecto. El módulo de losas está en pruebas: sus resultados deben `
     + `contrastarse antes de usarlos en un proyecto.</p>`;
  if (version) s += `<p class="nota">GeoTrack ${esc(version)} · Losas de cimentación (en pruebas).</p>`;
  return s;
}
