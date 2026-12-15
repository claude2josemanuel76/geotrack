/* ============================================================
   GeoTrack Bulbo · Nota de cálculo
   ------------------------------------------------------------
   HTML de la nota de todos los anclajes del archivo, para
   imprimir a PDF (A4 vertical). Función pura: solo texto.
   ============================================================ */
import { ABACOS, TABLA_33, TIPO_ANCLAJE, INYECCION, F2C, F2PHI, GAMMA_TENDON,
         LB_ROTURA_PROGRESIVA, K_ROTURA_PROGRESIVA } from './core/bulbo.js';
import { calcular, TERRENOS, ENTRADAS, METODOS, TIRANTES } from './modelo.js';
import { svgAbaco } from './abaco.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const coma = (v, d = 2) => (v === null || v === undefined || !isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));
const pct = u => coma(u * 100, 0) + ' %';
const okTxt = c => (c ? '<b class="si">Cumple</b>' : '<b class="no">No cumple</b>');

const GUIA = 'Guía para el diseño y la ejecución de anclajes al terreno en obras de carretera (Ministerio de Fomento, Dirección General de Carreteras, 2001)';

function bases() {
  return `<h2>1. Bases de cálculo</h2>
  <p>Se sigue la ${esc(GUIA)}, apartado 3.2.2.2 «Evaluación de la estabilidad del propio anclaje», que comprende:
  la mayoración de la carga, la tensión admisible del acero del tirante, el deslizamiento del tirante en la lechada
  dentro del bulbo y la seguridad frente al arrancamiento del bulbo (deslizamiento bulbo-terreno).</p>
  <table class="t"><tr><th>Concepto</th><th>Expresión</th><th>Provisional</th><th>Permanente</th></tr>
    <tr><td>Carga nominal mayorada (tabla 3.1)</td><td>P<sub>Nd</sub> = F<sub>1</sub>·P<sub>N</sub></td><td>F<sub>1</sub> = 1,20</td><td>F<sub>1</sub> = 1,50</td></tr>
    <tr><td>Acero del tirante (3.2.2.2.2)</td><td>P<sub>Nd</sub>/A<sub>T</sub> ≤ f<sub>pk</sub>/γ<sub>pk</sub> y f<sub>yk</sub>/γ<sub>yk</sub></td><td>1,25 · 1,10</td><td>1,30 · 1,15</td></tr>
    <tr><td>Tendón en la lechada (3.2.2.2.3)</td><td>P<sub>Nd</sub>/(L<sub>b</sub>·p<sub>T</sub>) ≤ τ<sub>lim</sub>/${coma(GAMMA_TENDON, 1)}</td><td colspan="2">τ<sub>lim</sub> = 6,9·(f<sub>ck</sub>/22,5)<sup>2/3</sup> · p<sub>T</sub> = 2·√(π·A<sub>T</sub>) · exceso de L<sub>b</sub> sobre ${LB_ROTURA_PROGRESIVA} m por ${coma(K_ROTURA_PROGRESIVA, 2)}</td></tr>
    <tr><td>Arrancamiento del bulbo (3.2.2.2.4)</td><td>P<sub>Nd</sub>/(π·D<sub>N</sub>·L<sub>b</sub>) ≤ a<sub>adm</sub></td><td colspan="2">con varios tramos: P<sub>Nd</sub> ≤ Σ π·D<sub>N</sub>·l<sub>i</sub>·a<sub>adm,i</sub></td></tr>
    <tr><td>a<sub>adm</sub> en presiones efectivas</td><td>c′/F<sub>2c</sub> + σ′·tgφ′/F<sub>2φ</sub></td><td colspan="2">F<sub>2c</sub> = ${coma(F2C, 2)} · F<sub>2φ</sub> = ${coma(F2PHI, 2)} · σ′ = σ′<sub>v</sub> en el centro del bulbo + p<sub>iny</sub>/3</td></tr>
    <tr><td>a<sub>adm</sub> por ábacos o tabla 3.3 (tabla 3.2)</td><td>a<sub>lim</sub>/F<sub>3</sub></td><td>F<sub>3</sub> = 1,45</td><td>F<sub>3</sub> = 1,65</td></tr>
  </table>
  <p>La adherencia admisible se obtiene, por orden de preferencia, de ensayos de investigación o adecuación, en presiones
  efectivas o con los ábacos de las figuras 3.2 a 3.5 (tabla 3.3 en roca poco alterada, grado ≤ III ISRM, con inyección IU).
  En ningún caso se adopta una adherencia admisible superior a la adherencia límite de los ábacos o de la tabla 3.3.
  Los ábacos se han digitalizado de la Guía con una precisión del orden de ±0,01 MPa; la segunda escala de abscisas
  (N o q<sub>u</sub>) es una ayuda de lectura, no una correlación.</p>`;
}

function detalleTramo(m, t, x, k) {
  const T = TERRENOS[t.terreno], F3 = TIPO_ANCLAJE[m.tipo].F3;
  const L = [];
  if (T.abaco) {
    const A = ABACOS[T.abaco], lect = x.lectura;
    const dato = t.entrada === 'pl' ? `p<sub>l</sub> = ${coma(t.valor, 2)} MPa`
      : `${t.entrada === 'N' ? 'N' : 'q<sub>u</sub>'} = ${coma(t.valor, t.entrada === 'N' ? 0 : 3)}${t.entrada === 'N' ? '' : ' MPa'} → p<sub>l</sub> = ${coma(lect && lect.pl, 2)} MPa`;
    L.push(`Figura ${A.fig} (${esc(A.nom.toLowerCase())}), curva ${m.iny}: ${dato} → a<sub>lim</sub> = <b>${coma(x.tope, 3)} MPa</b>.`);
  } else if (T.roca) {
    L.push(`Tabla 3.3 (${esc(TABLA_33[T.roca].nom.toLowerCase())}, ${coma(TABLA_33[T.roca].min, 1)}–${coma(TABLA_33[T.roca].max, 1)} MPa): a<sub>lim</sub> = <b>${coma(x.tope, 2)} MPa</b>.`);
  }
  if (x.metodo === 'abaco' || x.metodo === 'tabla33') {
    if (x.tope !== null) L.push(`a<sub>adm</sub> = a<sub>lim</sub>/F<sub>3</sub> = ${coma(x.tope, 3)}/${coma(F3, 2)} = <b>${coma(x.aAdm, 3)} MPa</b>.`);
  } else if (x.metodo === 'efectivas') {
    const sig = t.sv + m.pIny * 1000 / 3;
    const v = (t.c / F2C + sig * Math.tan(t.phi * Math.PI / 180) / F2PHI) / 1000;
    L.push(`σ′ = σ′<sub>v</sub> + p<sub>iny</sub>/3 = ${coma(t.sv, 1)} + ${coma(m.pIny * 1000, 0)}/3 = ${coma(sig, 1)} kPa;
      a<sub>adm</sub> = ${coma(t.c, 1)}/${coma(F2C, 2)} + ${coma(sig, 1)}·tg ${coma(t.phi, 1)}°/${coma(F2PHI, 2)} = ${coma(v, 3)} MPa`
      + (x.limitada ? `, que se limita a a<sub>lim</sub>: <b>${coma(x.aAdm, 3)} MPa</b>.` : ` → <b>${coma(x.aAdm, 3)} MPa</b>.`));
  } else if (x.metodo === 'ensayo') {
    L.push(`De ensayos: ${coma(t.ensayo, 3)} MPa` + (x.limitada ? `, limitada a a<sub>lim</sub>: <b>${coma(x.aAdm, 3)} MPa</b>.` : ` → <b>${coma(x.aAdm, 3)} MPa</b>.`));
  }
  if (!(x.aAdm > 0)) L.push('<b class="no">Sin adherencia admisible: el tramo no cuenta en el arrancamiento.</b>');
  return `<li><b>Tramo ${k + 1}${t.nom ? ` · ${esc(t.nom)}` : ''}</b> (${coma(t.l, 2)} m): ${L.join(' ')}</li>`;
}

function anclaje(m, i, n) {
  const r = calcular(m), T = TIPO_ANCLAJE[m.tipo];
  const s = [];
  const num = n > 1 ? `2.${i + 1}` : '2';
  s.push(`<section class="anclaje${n === 1 || i > 0 ? ' salto' : ''}"><h2>${num}. ${esc(m.ref || `Anclaje ${i + 1}`)}</h2>`);
  if (!r.ok) {
    s.push(`<p class="no">No se puede calcular:</p><ul>${r.errores.map(e => `<li>${esc(e)}</li>`).join('')}</ul></section>`);
    return { html: s.join(''), r };
  }
  const c = r.comp;
  const tir = TIRANTES[m.tirante.clase];
  s.push(`<h3>Datos</h3><table class="d">
    <tr><td>Tipo de anclaje</td><td>${esc(T.nom)}</td><td>Carga nominal P<sub>N</sub></td><td>${coma(m.PN, 1)} kN</td></tr>
    <tr><td>Tirante</td><td>${m.tirante.n} × ${esc(tir.nom)}</td><td>Sección A<sub>T</sub></td><td>${m.tirante.n} × ${coma(m.tirante.A1, 1)} = ${coma(r.AT, 1)} mm²</td></tr>
    <tr><td>f<sub>pk</sub> · f<sub>yk</sub></td><td>${coma(m.tirante.fpk, 0)} · ${coma(m.tirante.fyk, 0)} MPa</td><td>Lechada f<sub>ck</sub></td><td>${coma(m.fck, 1)} MPa</td></tr>
    <tr><td>Diámetro del bulbo D<sub>N</sub></td><td>${coma(m.DN, 0)} mm</td><td>Longitud del bulbo L<sub>b</sub></td><td>${coma(c.Lb, 2)} m</td></tr>
    <tr><td>Inyección</td><td colspan="3">${m.iny} · ${esc(INYECCION[m.iny])} · presión ${coma(m.pIny, 2)} MPa</td></tr>
    ${m.geo ? `<tr><td>Geometría (GeoTrack)</td><td colspan="3">cabeza a z = ${coma(m.geo.z, 2)} m · β = ${coma(m.geo.beta, 0)}° · s<sub>h</sub> = ${coma(m.geo.sh, 2)} m · longitud libre ${coma(m.geo.Lw, 2)} m · bulbo de ${coma(m.geo.z1, 2)} a ${coma(m.geo.z2, 2)} m de profundidad</td></tr>` : ''}
  </table>`);

  s.push(`<h3>Adherencia admisible del bulbo</h3><table class="t">
    <tr><th>Nº</th><th>Tramo</th><th>l (m)</th><th>Terreno</th><th>Dato</th><th>Método</th><th>a<sub>lim</sub> (MPa)</th><th>a<sub>adm</sub> (MPa)</th></tr>
    ${r.tramos.map((t, k) => {
      const Tt = TERRENOS[t.terreno];
      const dato = Tt.abaco ? `${t.entrada === 'N' ? 'N' : t.entrada === 'pl' ? 'p<sub>l</sub>' : 'q<sub>u</sub>'} = ${coma(t.valor, t.entrada === 'N' ? 0 : 3)}` : (t.valorRoca !== null ? `${coma(t.valorRoca, 2)} MPa` : 'mínimo');
      return `<tr><td>${k + 1}</td><td>${esc(t.nom)}${t.estrato ? `<br><small>estrato ${t.estrato.i + 1} de GeoTrack</small>` : ''}</td><td class="n">${coma(t.l, 2)}</td>
        <td>${esc(Tt.nom)}</td><td>${dato}</td><td>${esc(METODOS[t.metodo])}</td><td class="n">${coma(t.tope, 3)}</td><td class="n"><b>${coma(t.aAdm, 3)}</b></td></tr>`;
    }).join('')}</table>
    <ul class="det">${r.tramos.map((x, k) => detalleTramo(m, m.tramos[k], x, k)).join('')}</ul>`);

  const figs = r.tramos.map((t, k) => ({ t, k })).filter(({ t }) => TERRENOS[t.terreno].abaco);
  if (figs.length) s.push(`<div class="figs">${figs.map(({ t, k }) => {
    const ab = TERRENOS[t.terreno].abaco, l = t.lectura;
    return `<figure>${svgAbaco(ab, m.iny, l && { pl: l.pl, aLim: l.aLim })}<figcaption>Tramo ${k + 1}: figura ${ABACOS[ab].fig} de la Guía, curva ${m.iny}.</figcaption></figure>`;
  }).join('')}</div>`);

  const tl = c.tendon;
  s.push(`<h3>Comprobaciones</h3><table class="t comp">
    <tr><th>Comprobación</th><th>Cálculo</th><th>Aprov.</th><th></th></tr>
    <tr><td>Carga mayorada</td><td>P<sub>Nd</sub> = ${coma(T.F1, 2)} · ${coma(m.PN, 1)} = <b>${coma(c.PNd, 1)} kN</b></td><td></td><td></td></tr>
    <tr><td>Acero del tirante</td><td>P<sub>Nd</sub>/A<sub>T</sub> = ${coma(c.PNd, 1)}·10³/${coma(r.AT, 1)} = ${coma(c.acero.sigma, 1)} MPa ≤ ${c.acero.lims.map(x => `${x.nom.replace('.', ',').replace(/f_(pk|yk)/, 'f<sub>$1</sub>')} = ${coma(x.v, 1)}`).join(' · ')} MPa</td><td class="n">${pct(c.acero.util)}</td><td>${okTxt(c.acero.cumple)}</td></tr>
    <tr><td>Tendón en la lechada</td><td>τ<sub>lim</sub> = 6,9·(${coma(m.fck, 1)}/22,5)<sup>2/3</sup> = ${coma(tl.tauLim, 3)} MPa · p<sub>T</sub> = ${coma(tl.pT, 1)} mm${tl.Lb < c.Lb ? ` · L<sub>b</sub> = ${LB_ROTURA_PROGRESIVA} + ${coma(K_ROTURA_PROGRESIVA, 2)}·(${coma(c.Lb, 2)} − ${LB_ROTURA_PROGRESIVA}) = ${coma(tl.Lb, 2)} m` : ''}<br>
      P<sub>Nd</sub>/(L<sub>b</sub>·p<sub>T</sub>) = ${coma(tl.tau, 3)} MPa ≤ τ<sub>lim</sub>/${coma(GAMMA_TENDON, 1)} = ${coma(tl.lim, 3)} MPa</td><td class="n">${pct(tl.util)}</td><td>${okTxt(tl.cumple)}</td></tr>
    <tr><td>Arrancamiento del bulbo</td><td>Σ π·D<sub>N</sub>·l<sub>i</sub>·a<sub>adm,i</sub> = ${r.tramos.map(t => `π·${coma(m.DN / 1000, 3)}·${coma(t.l, 2)}·${coma(t.aAdm > 0 ? t.aAdm : 0, 3)}`).join(' + ')} ·10³ = ${coma(c.arranque.R, 1)} kN ≥ P<sub>Nd</sub> = ${coma(c.PNd, 1)} kN<br>
      P<sub>Nd</sub>/(π·D<sub>N</sub>·L<sub>b</sub>) = ${coma(c.arranque.aD, 3)} MPa · a<sub>adm</sub> media = ${coma(c.arranque.aMedia, 3)} MPa</td><td class="n">${pct(c.arranque.util)}</td><td>${okTxt(c.arranque.cumple)}</td></tr>
  </table>
  <p>Longitud de bulbo estricta: ${coma(c.LbNecesaria.arrancamiento, 2)} m por arrancamiento${r.tramos.length > 1 ? ' (con la adherencia media)' : ''} y ${coma(c.LbNecesaria.tendon, 2)} m por el tendón en la lechada.</p>`);
  if (r.avisos.length) s.push(`<h3>Avisos</h3><ul class="avisos">${r.avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>`);
  if (m.notas) s.push(`<h3>Notas</h3><p class="pre">${esc(m.notas)}</p>`);
  s.push(`<p class="concl">Conclusión: el anclaje ${r.cumple ? '<b class="si">CUMPLE</b>' : '<b class="no">NO CUMPLE</b>'} las comprobaciones del apartado 3.2.2.2 de la Guía.</p></section>`);
  return { html: s.join(''), r };
}

/**
 * @param {object} doc  documento .bulbo
 * @param {{fecha?:string, archivo?:string, version?:string}} [o]
 */
export function htmlNota(doc, o = {}) {
  const fecha = o.fecha || new Date().toISOString().slice(0, 10).split('-').reverse().join('/');
  const a0 = doc.anclajes[0] || {};
  const obra = a0.obra || (doc.origen && doc.origen.obra) || '';
  const partes = doc.anclajes.map((m, i) => anclaje(m, i, doc.anclajes.length));
  const resumen = `<table class="t"><tr><th>Anclaje</th><th>Tipo</th><th>P<sub>N</sub> (kN)</th><th>Tirante</th><th>D<sub>N</sub> (mm)</th><th>L<sub>b</sub> (m)</th><th>Arrancamiento</th><th>Resultado</th></tr>
    ${partes.map(({ r }, i) => {
      const m = doc.anclajes[i];
      return `<tr><td>${esc(m.ref || `Anclaje ${i + 1}`)}</td><td>${esc(m.tipo)}</td><td class="n">${coma(m.PN, 1)}</td><td>${m.tirante.n} × ${esc(TIRANTES[m.tirante.clase].nom)}</td>
        <td class="n">${coma(m.DN, 0)}</td><td class="n">${r.ok ? coma(r.comp.Lb, 2) : '—'}</td><td class="n">${r.ok ? pct(r.comp.arranque.util) : '—'}</td>
        <td>${!r.ok ? '<b class="no">faltan datos</b>' : r.cumple ? '<b class="si">Cumple</b>' : '<b class="no">No cumple</b>'}</td></tr>`;
    }).join('')}</table>`;
  return `<div class="nota-doc">
    <header class="portada">
      <div class="marca">GeoTrack Bulbo${o.version ? ` <span>v${esc(o.version)}</span>` : ''}</div>
      <h1>Nota de cálculo · Rozamiento del bulbo con el terreno</h1>
      <table class="d">
        <tr><td>Obra</td><td>${esc(obra) || '—'}</td><td>Fecha</td><td>${esc(fecha)}</td></tr>
        <tr><td>Redactor</td><td>${esc(a0.autor) || '—'}</td><td>Archivo</td><td>${esc(o.archivo) || '—'}</td></tr>
        ${doc.origen && doc.origen.app ? `<tr><td>Origen</td><td colspan="3">Tirantes exportados de ${esc(doc.origen.app)} el ${esc(doc.origen.fecha)}</td></tr>` : ''}
      </table>
    </header>
    <h2>Resumen</h2>${resumen}
    ${bases()}
    ${doc.anclajes.length > 1 ? '<h2 class="salto">2. Anclajes</h2>' : ''}
    ${partes.map(p => p.html).join('')}
  </div>`;
}
