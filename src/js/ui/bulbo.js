/* ============================================================
   Enlace con GeoTrack Bulbo desde la interfaz (menú Archivo)
   ============================================================ */
import { S, hacerCalculo, marcarSucio, pintarPaso } from './comun.js';
import { exportarABulbo, leerAdherenciasBulbo, aplicarAdherencias, quitarAdherencias } from '../core/enlaceBulbo.js';

const avisar = t => (globalThis.alert || (() => {}))(t);
const enPantallas = () => {
  if (S.mod && S.mod.id === 'hinca' && S.m) return true;
  avisar('El enlace con GeoTrack Bulbo es para los tirantes del módulo de pantallas.');
  return false;
};

export async function bulboExportar() {
  if (!enPantallas()) return;
  if (S.caducado || !S.R) hacerCalculo();
  if (!S.R || (S.errores && S.errores.length)) return avisar('Antes hay que calcular el proyecto sin errores.');
  let doc;
  try { doc = exportarABulbo(S.m, S.R); } catch (e) { return avisar(e.message); }
  const r = await window.hinca.bulboExportar(JSON.stringify(doc, null, 2), (S.m.obra.obra || 'tirantes') + ' - tirantes');
  if (r && r.ruta) avisar(`Exportados ${doc.anclajes.length} tirante(s) a ${r.ruta}.\nÁbrelo con GeoTrack Bulbo, revisa la inyección y guárdalo; después impórtalo aquí con «Importar adherencias de GeoTrack Bulbo».`);
}

export async function bulboImportar() {
  if (!enPantallas()) return;
  const r = await window.hinca.bulboImportar();
  if (!r) return;
  if (r.error) return avisar(r.error);
  let doc, res;
  try { doc = JSON.parse(r.datos); } catch { return avisar('El archivo está dañado: no es JSON.'); }
  try { res = leerAdherenciasBulbo(doc, S.m.estratos, (S.m.anclaje && S.m.anclaje.situacion) || 'provisional'); }
  catch (e) { return avisar(e.message); }
  if (!res.lista.length) return avisar('El archivo no trae adherencias para los estratos de este proyecto.'
    + (res.avisos.length ? '\n\n' + res.avisos.join('\n') : ''));
  const txt = res.lista.map(x => `· ${x.n}: a_adm = ${x.aAdm.toFixed(3).replace('.', ',')} MPa → τ = ${x.tau.toFixed(0)} kPa`).join('\n');
  if (!confirm(`Adherencias de GeoTrack Bulbo:\n${txt}${res.avisos.length ? '\n\nAvisos:\n' + res.avisos.join('\n') : ''}\n\n¿Usarlas en el cálculo de los tirantes?`)) return;
  S.m.estratos = aplicarAdherencias(S.m.estratos, res.lista, r.ruta);
  marcarSucio(); pintarPaso(); hacerCalculo();
}

export function bulboQuitar() {
  if (!enPantallas()) return;
  if (!S.m.estratos.some(s => s.bulbo)) return avisar('Ningún estrato tiene adherencias de GeoTrack Bulbo.');
  if (!confirm('¿Quitar las adherencias de GeoTrack Bulbo y volver al rozamiento presuntivo?')) return;
  S.m.estratos = quitarAdherencias(S.m.estratos);
  marcarSucio(); pintarPaso(); hacerCalculo();
}
