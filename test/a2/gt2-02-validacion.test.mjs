/* GT2-02 · Validación de proyectos: tipos, listas, nulos, finitud y geometría.
   Lo inválido se detecta con un mensaje; no se sustituye en silencio por datos
   de ejemplo, ni revienta el cálculo. Las migraciones válidas quedan intactas. */
import { mod, ok, fin } from './_comun.mjs';
const { leerProyecto } = await mod('src/js/core/esquema.js');
const P = await mod('src/js/core/proyecto.js');
const ID = 'GT2-02';
const base = () => JSON.parse(JSON.stringify({ ...P.modeloPorDefecto(), modulo: 'hinca', esquema: P.ESQUEMA }));
const abre = obj => { try { const { datos } = leerProyecto(typeof obj === 'string' ? obj : JSON.stringify(obj)); return { m: P.migrar(datos) }; } catch (e) { return { error: e.message }; } };
const problemas = m => { try { return P.validar(m); } catch (e) { return ['EXCEPCIÓN ' + e.message]; } };
const rechazado = (r) => !!r.error || problemas(r.m).some(x => !/^EXCEPCIÓN/.test(x));

/* 1 · sección nula: no se rellena con la geometría de ejemplo */
{ const p = base(); p.geom = null; const r = abre(p);
  ok(!!r.error, ID, 'geom null: error claro (no la geometría de ejemplo) → ' + (r.error || 'H = ' + r.m.geom.H)); }
/* 2 · apoyos que no son lista: no se descartan en silencio (la pantalla no pasa a voladizo) */
{ const p = base(); p.geom.apoyos = { z: 1, tipo: 'codal', k: 50000 }; const r = abre(p);
  ok(!!r.error, ID, 'apoyos como objeto: error, no se quitan → ' + (r.error || 'apoyos ' + JSON.stringify(r.m.geom.apoyos))); }
{ const p = base(); p.tipo = 'foso'; p.foso.niveles = 'ninguno'; const r = abre(p);
  ok(!!r.error, ID, 'niveles del foso como texto: error → ' + (r.error || 'niveles ' + JSON.stringify(r.m.foso.niveles))); }
/* 3 · finitud: 1e400 se lee como Infinity */
{ const t = JSON.stringify(base()).replace(/"H":[0-9.]+/, '"H":1e400'); const r = abre(t);
  ok(rechazado(r), ID, 'H = 1e400 (infinito): rechazado'); }
{ const p = base(); p.geom.apoyos = [{ z: 1, tipo: 'codal', k: 1 }]; const t = JSON.stringify(p).replace('"k":1}', '"k":1e999}'); const r = abre(t);
  ok(rechazado(r), ID, 'rigidez del apoyo infinita: rechazada'); }
/* 4 · elementos de lista nulos o de tipo erróneo: mensaje, no excepción */
{ const p = base(); p.geom.apoyos = [null]; const r = abre(p); const pr = r.m ? problemas(r.m) : [];
  ok(!!r.error || (pr.length && !pr.some(x => /^EXCEPCIÓN/.test(x))), ID, 'apoyo null: mensaje claro → ' + (r.error || pr.join(' | '))); }
{ const p = base(); p.geom.apoyos = [{ z: '1,5', tipo: 'codal', k: 50000 }]; const r = abre(p);
  ok(rechazado(r), ID, 'cota de apoyo «1,5» (texto): rechazada'); }
{ const p = base(); p.estratos = [null]; const r = abre(p); const pr = r.m ? problemas(r.m) : [];
  ok(!!r.error || (pr.length && !pr.some(x => /^EXCEPCIÓN/.test(x))), ID, 'estrato null: mensaje claro'); }
{ const p = base(); p.geom.H = '5'; const r = abre(p);
  ok(rechazado(r), ID, 'H como texto «5»: rechazado (no se convierte en silencio)'); }
{ const p = base(); p.geom.Lm = -3; const r = abre(p); ok(rechazado(r), ID, 'longitud negativa: rechazada'); }
/* 5 · lo válido sigue igual */
{ const p = base(); const r = abre(p); ok(!r.error && problemas(r.m).length === 0, ID, 'proyecto por defecto: se abre y valida sin problemas'); }
{ const p = base(); p.geom.apoyos = [{ z: 0.5, tipo: 'codal', k: 50000 }]; const r = abre(p);
  ok(!r.error && r.m.geom.apoyos.length === 1 && problemas(r.m).length === 0, ID, 'pantalla con un codal: intacta'); }
/* 6 · migraciones válidas intactas: esquema 1 con apoyo único */
{ const p = base(); delete p.geom.apoyos; p.esquema = 1; p.geom.modo = 'anclada'; p.geom.za = 1.2; const r = abre(p);
  ok(!r.error && r.m.geom.apoyos.length === 1 && r.m.geom.apoyos[0].z === 1.2, ID, 'migración 1→actual: el apoyo único pasa a la lista'); }
{ const p = base(); delete p.foso; p.esquema = 8; const r = abre(p);
  ok(!r.error && r.m.foso && r.m.foso.B === 6, ID, 'migración 8→9: foso por defecto en un proyecto sin foso'); }
fin('GT2-02');
