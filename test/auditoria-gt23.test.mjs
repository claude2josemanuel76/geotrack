/* Auditoría · GT-23 · Guardado atómico: temporal en la misma carpeta, fsync, respaldo y rename.
   Se simulan una interrupción y fallos de disco: el original siempre se recupera y no quedan
   temporales. */
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import * as fsp from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const require = createRequire(import.meta.url);
let A = {};
try { A = require('../electron/archivo.cjs'); } catch { /* aún no existe */ }
let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const main = readFileSync(new URL('../electron/main.js', import.meta.url), 'utf8');
ok(!/fs\.writeFile\(destino/.test(main) && /escribirAtomico\(destino/.test(main), 'guardar el proyecto usa la escritura atómica');
const dir = mkdtempSync(path.join(tmpdir(), 'gt23-'));
const f = path.join(dir, 'obra.hinca');
const limpio = () => readdirSync(dir).filter(n => n.endsWith('.tmp')).length === 0;
if (A.escribirAtomico) {
  writeFileSync(f, 'ORIGINAL');
  await A.escribirAtomico(f, 'NUEVO');
  ok(readFileSync(f, 'utf8') === 'NUEVO' && readFileSync(f + '.bak', 'utf8') === 'ORIGINAL' && limpio(), 'guardado normal: nuevo, respaldo con el anterior y sin temporales');
  /* fallos simulados en cada paso */
  const falla = paso => new Proxy(fsp, { get(t, k) {
    if (k === paso) return async () => { throw Object.assign(new Error('fallo simulado en ' + paso), { code: 'EIO' }); };
    if (k === 'open') return async (...a) => { const fh = await fsp.open(...a); return new Proxy(fh, { get(h, m) {
      if (m === paso) return async () => { throw Object.assign(new Error('disco lleno (simulado)'), { code: 'ENOSPC' }); };
      const v = h[m]; return typeof v === 'function' ? v.bind(h) : v; } }); };
    if (k === paso) return async () => { throw Object.assign(new Error('fallo simulado en ' + paso), { code: 'EIO' }); };
    return t[k]; } });
  for (const paso of ['writeFile', 'sync', 'copyFile', 'rename', 'open']) {
    writeFileSync(f, 'ORIGINAL ' + paso);
    let lanzo = false;
    try { await A.escribirAtomico(f, 'A MEDIAS', { fsp: falla(paso) }); } catch { lanzo = true; }
    ok(lanzo && readFileSync(f, 'utf8') === 'ORIGINAL ' + paso && limpio(), `fallo en ${paso}: error devuelto, original intacto y sin temporal`);
  }
  /* interrupción: el proceso muere tras escribir el temporal y antes del rename */
  writeFileSync(f, 'ANTES DEL CORTE');
  const corte = new Proxy(fsp, { get(t, k) { if (k === 'rename') return () => new Promise(() => {}); return t[k]; } });
  A.escribirAtomico(f, 'NUNCA LLEGA', { fsp: corte });
  await new Promise(r => setTimeout(r, 300));
  ok(readFileSync(f, 'utf8') === 'ANTES DEL CORTE', 'corte antes del rename: el original sigue íntegro');
  ok(readFileSync(f + '.bak', 'utf8') === 'ANTES DEL CORTE', 'y además hay respaldo');
  /* archivo nuevo (sin original) */
  const g = path.join(dir, 'nuevo.hinca');
  await A.escribirAtomico(g, 'X');
  ok(readFileSync(g, 'utf8') === 'X' && !existsSync(g + '.bak'), 'archivo nuevo: sin respaldo');
  /* binario (PDF) */
  const p = path.join(dir, 'nota.pdf');
  await A.escribirAtomico(p, Buffer.from('%PDF-1.4'), { respaldo: false });
  ok(readFileSync(p).subarray(0, 5).toString() === '%PDF-', 'PDF binario');
} else ok(false, 'falta electron/archivo.cjs');
rmSync(dir, { recursive: true, force: true });
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
