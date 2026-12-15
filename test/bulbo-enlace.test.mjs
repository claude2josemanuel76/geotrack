/* Enlace con GeoTrack Bulbo (3.19.0): exportar los tirantes a un .bulbo y traer de vuelta la
   adherencia de la Guía de anclajes de la DGC (τ = a_adm·F3) a los estratos. Proyecto sintético
   (test/a9/casos/T8.hinca) y una sección «enlace» como la que escribe GeoTrack Bulbo 1.0. */
import fs from 'node:fs';
import { mod, ok, fin } from './a6/_comun.mjs';
const { leerProyecto } = await mod('src/js/core/esquema.js');
const PM = await mod('src/js/core/proyecto.js'), C = await mod('src/js/core/calculo.js');
const E = await mod('src/js/core/bulboenlace.js'), A = await mod('src/js/core/anclaje.js');
const I = await mod('src/js/ui/informe.js').catch(() => null);
const ID = 'Bulbo';
const T8 = new URL('./a9/casos/T8.hinca', import.meta.url);
const cargar = () => PM.migrar(leerProyecto(fs.readFileSync(T8, 'utf8')).datos);
const cerca = (a, b, t = 1e-6) => Number.isFinite(a) && Math.abs(a - b) <= t;
/* lo que GeoTrack Bulbo añade al guardar: «enlace» con a_adm y F3 de cada tramo marcado */
const conEnlace = (doc, aAdm) => JSON.stringify({ ...doc, enlace: { fecha: '2026-12-15', tramos: doc.anclajes.flatMap(a =>
  a.tramos.map(t => ({ ref: a.ref, tipo: a.tipo, estrato: t.estrato, metodo: 'abaco', aAdm, aLim: aAdm * 1.45, F3: a.tipo === 'permanente' ? 1.65 : 1.45 }))) } });

/* 1 · exportar */
const m = cargar(), R = C.calcular(m), t = R.tirantes.lista[0];
const doc = E.exportarBulbo(R, m, '3.19.0'), a = doc.anclajes[0];
ok(doc.formato === 'geotrack-bulbo' && doc.version === 2 && doc.origen.app === 'GeoTrack 3.19.0' && doc.anclajes.length === R.tirantes.lista.length, ID, 'documento .bulbo versión 2 con un anclaje por tirante');
ok(cerca(a.PN, t.PN, 1e-3) && a.tirante.n === t.nCord && a.tirante.A1 === 140 && a.DN === t.dp && a.tipo === 'provisional', ID, `PN ${a.PN} kN, ${a.tirante.n} cordones de 140 mm², Ø ${a.DN} mm, provisional`);
ok(cerca(a.tramos.reduce((s, x) => s + x.l, 0), t.Lb, 1e-3) && a.tramos.every(x => x.estrato && x.estrato.huella === E.huellaEstrato(m.estratos[x.estrato.i])), ID, 'los tramos suman el bulbo y llevan el estrato con su huella');
ok(a.geo && cerca(a.geo.Lb, t.Lb, 1e-3) && cerca(a.geo.tau, t.tau, 1e-3), ID, 'la geometría de GeoTrack va como informativa');
/* bulbo en dos estratos */
{ const m2 = cargar(), zm = (t.z1 + t.z2) / 2;            // el corte, en mitad del bulbo de T8
  m2.estratos = [{ ...m2.estratos[0], n: 'Arriba', e: zm }, { ...m2.estratos[0], n: 'Abajo', N: 40, e: 50 }];
  const R2 = C.calcular(m2), t2 = R2.tirantes.lista[0], a2 = E.exportarBulbo(R2, m2).anclajes[0];
  ok(a2.tramos.length === 2 && a2.tramos.map(x => x.estrato.i).join() === '0,1' && cerca(a2.tramos[0].l + a2.tramos[1].l, t2.Lb, 1e-3), ID,
    `bulbo en dos estratos: ${a2.tramos.map(x => x.nom + ' ' + x.l.toFixed(2) + ' m').join(' + ')}`); }

/* 2 · traer la adherencia: τ = a_adm·F3 y el mismo arrancamiento que en Bulbo */
const aAdm = 0.14645486245641226;                         // MPa, la de GeoTrack Bulbo para la arena de T8
const lec = E.leerEnlaceBulbo(conEnlace(doc, aAdm), m.estratos);
ok(lec.cambios.length === 1 && cerca(lec.cambios[0].tau, aAdm * 1.45 * 1000, 1e-3) && !lec.avisos.length, ID, `τ = a_adm·F3 = ${lec.cambios[0].tau} kPa`);
E.aplicarEnlaceBulbo(m.estratos, lec);
const R3 = C.calcular(m), t3 = R3.tirantes.lista[0];
ok(t3.tauOrigen === 'bulbo' && cerca(t3.tau, lec.cambios[0].tau, 1e-6) && cerca(t3.Rd, Math.PI * t3.dp / 1000 * t3.Lb * aAdm * 1000, 1e-2), ID,
  `arrancamiento ${t3.Rd.toFixed(2)} kN = π·D·Lb·a_adm de la Guía (bulbo ${t.Lb.toFixed(3)} → ${t3.Lb.toFixed(3)} m)`);
ok(R3.dic.R.find(x => /Arrancamiento del tirante 1/.test(x.c)).n.includes('Guía de anclajes de la DGC'), ID, 'la comprobación dice de dónde sale τ');
ok(!R3.dic.R.some(x => /GeoTrack/i.test((x.n || '') + (x.e || '') + (x.c || '') + ((x.traza && x.traza.ref) || ''))), ID, 'ninguna comprobación cita GeoTrack (3.19.1)');
if (I) {
  class Svg { constructor(t) { this.tag = t; this.children = []; this.textContent = ''; } setAttribute() {} appendChild(n) { this.children.push(n); return n; }
    get outerHTML() { return '<' + this.tag + '>' + this.textContent + this.children.map(n => n.outerHTML).join('') + '</' + this.tag + '>'; } }
  globalThis.document = globalThis.document || { createElementNS: (ns, t) => new Svg(t) };
  const html = I.generarInforme(R3, m, '3.19.0');
  ok(/adherencia admisible de la Guía para el/.test(html) && /Estratos con la adherencia de la Guía de anclajes de la DGC/.test(html), ID, 'la nota cita la Guía de la DGC');
  ok(!/GeoTrack/i.test(html), ID, 'la nota no cita GeoTrack, GeoTrack Pruebas ni GeoTrack Bulbo (3.19.1)');
}
/* 3 · se guarda y se reabre con el proyecto */
{ const m4 = PM.migrar(leerProyecto(JSON.stringify(m)).datos), t4 = C.calcular(m4).tirantes.lista[0];
  ok(t4.tauOrigen === 'bulbo' && cerca(t4.Lb, t3.Lb, 1e-9), ID, 'guardado y reabierto, conserva la adherencia'); }
/* 4 · si el estrato cambia, la adherencia traída deja de valer y se avisa */
{ const m5 = PM.migrar(leerProyecto(JSON.stringify(m)).datos); m5.estratos[0].N = 15;
  const t5 = C.calcular(m5).tirantes.lista[0];
  ok(t5.tauOrigen === 'estimado' && cerca(t5.tau, A.tauLimite({ dr: 'gran', N: 15 }), 1e-9) && t5.avisos.some(x => /ha cambiado desde que se calculó/.test(x)), ID, 'estrato cambiado: vuelve el presuntivo, con aviso');
  const l5 = E.leerEnlaceBulbo(conEnlace(doc, aAdm), m5.estratos);
  ok(!l5.cambios.length && l5.avisos.some(x => /ha cambiado desde que se exportó/.test(x)), ID, 'un .bulbo de un estrato que ya cambió no se aplica'); }
/* 5 · el τ impuesto sigue mandando; quitar el enlace */
{ const m6 = PM.migrar(leerProyecto(JSON.stringify(m)).datos); m6.anclaje.tau = 150;
  ok(C.calcular(m6).tirantes.lista[0].tauOrigen === 'manual', ID, 'el τ impuesto en el paso de anclaje manda');
  m6.anclaje.tau = null; ok(E.quitarEnlaceBulbo(m6.estratos) === 1 && C.calcular(m6).tirantes.lista[0].tauOrigen === 'estimado', ID, 'quitar: vuelve el presuntivo'); }
/* 6 · archivos que no valen */
const lanza = (txt, re) => { try { E.leerEnlaceBulbo(txt, m.estratos); return false; } catch (e) { return re.test(e.message); } };
ok(lanza('no json', /no es JSON/) && lanza('{"formato":"otro"}', /no es de GeoTrack Bulbo/) && lanza('{"formato":"geotrack-bulbo","version":1}', /versión 1/)
  && lanza(JSON.stringify(doc), /no trae resultados/), ID, 'archivos dañados, ajenos, antiguos o sin calcular: error claro');
{ const l = E.leerEnlaceBulbo(conEnlace(doc, null), m.estratos); ok(!l.cambios.length && l.avisos.some(x => /no da adherencia/.test(x)), ID, 'tramo sin adherencia en Bulbo: no se toca'); }
/* 7 · sin tirantes no hay nada que exportar */
{ const m7 = cargar(); m7.geom.apoyos = [{ z: 1.5, tipo: 'codal', k: 20000 }];
  let err = ''; try { E.exportarBulbo(C.calcular(m7), m7); } catch (e) { err = e.message; }
  ok(/no tiene tirantes/.test(err), ID, 'sin tirantes: error claro'); }
fin(ID);
