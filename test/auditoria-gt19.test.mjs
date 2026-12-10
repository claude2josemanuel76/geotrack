/* Auditoría · GT-19 · IPC y catálogos: emisor, marco y argumentos validados; catálogos con
   esquema y tamaño; un catálogo válido sigue entrando. */
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
let S = {};
try { S = require('../electron/seguridad.cjs'); } catch { /* aún no existe */ }
let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const lanza = f => { try { f(); return false; } catch { return true; } };
const main = readFileSync(new URL('../electron/main.js', import.meta.url), 'utf8');
ok(!/ipcMain\.handle\('/.test(main), 'ningún canal sin pasar por la validación');
ok(/rutasElegidas/.test(main), 'el OCR solo lee rutas elegidas en el cuadro de abrir');
if (S.emisorValido) {
  const idx = S.urlIndex(path.resolve('src'));
  const mainFrame = { url: idx + '#hinca' }, wc = { mainFrame }, win = { webContents: wc, isDestroyed: () => false };
  ok(S.emisorValido({ sender: wc, senderFrame: mainFrame }, win, idx), 'emisor legítimo');
  ok(!S.emisorValido({ sender: {}, senderFrame: mainFrame }, win, idx), 'otra ventana: rechazada');
  ok(!S.emisorValido({ sender: wc, senderFrame: { url: idx } }, win, idx), 'un subframe: rechazado');
  ok(!S.emisorValido({ sender: wc, senderFrame: { ...mainFrame } }, win, idx), 'marco que no es el principal: rechazado');
  const mf2 = { url: 'https://example.com/' }; const wc2 = { mainFrame: mf2 };
  ok(!S.emisorValido({ sender: wc2, senderFrame: mf2 }, { webContents: wc2, isDestroyed: () => false }, idx), 'interfaz ajena: rechazada');
  ok(!S.emisorValido({ sender: wc, senderFrame: mainFrame }, null, idx), 'sin ventana: rechazada');
  /* argumentos */
  ok(lanza(() => S.texto(123, 10, 'x')) && lanza(() => S.texto('x'.repeat(11), 10, 'x')) && S.texto('abc', 10, 'x') === 'abc', 'texto: tipo y tamaño');
  ok(lanza(() => S.suelo(null)) && lanza(() => S.suelo({ n: '' })) && lanza(() => S.suelo({ n: 'A', x: { y: 1 } })) && lanza(() => S.suelo({ n: 'A', g: Infinity })), 'suelo inválido: rechazado');
  ok(!lanza(() => S.suelo({ n: 'Arcilla', dr: 'coh', g: 19, cu: 40, origen: null })), 'suelo válido: aceptado');
  ok(lanza(() => S.suelo({ n: 'A', t: 'x'.repeat(20000) })), 'suelo demasiado grande');
  ok(lanza(() => S.vehiculo({})) && !lanza(() => S.vehiculo({ nombre: 'Camión', ejes: [{ x: 0, P: 60 }] })), 'vehículo');
  ok(lanza(() => S.ejemplos([{ texto: 1, clase: 'a' }])) && !lanza(() => S.ejemplos([{ texto: 'arcilla', clase: 'coh' }])), 'ejemplos de aprendizaje');
  ok(S.logico('true') === false && S.logico(true) === true, 'lógico estricto');
  /* catálogos */
  ok(S.erroresCatalogo('[]').length > 0 && S.erroresCatalogo([]).length > 0, 'catálogo que no es objeto: rechazado');
  ok(S.erroresCatalogo({ tipo: 'misiles', x: [] }).some(e => /tipo desconocido/.test(e)), 'tipo desconocido: rechazado');
  ok(S.erroresCatalogo({ tipo: 'suelos' }).some(e => /falta la lista/.test(e)), 'sin lista: rechazado');
  ok(S.erroresCatalogo({ tipo: 'suelos', suelos: [1] }).length > 0, 'elementos que no son objetos: rechazado');
  ok(S.erroresCatalogo({ tipo: 'suelos', suelos: [] }, 3e6).some(e => /demasiado grande/.test(e)), 'demasiado grande: rechazado');
  const dir = new URL('../recursos/catalogos/', import.meta.url);
  const fab = readdirSync(dir).filter(f => f.endsWith('.json'));
  ok(fab.length >= 10 && fab.every(f => S.erroresCatalogo(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))).length === 0), `los ${fab.length} catálogos de fábrica siguen siendo válidos`);
  ok(S.erroresCatalogo({ tipo: 'suelos', nombre: 'Suelos propios', suelos: [{ n: 'A' }] }).length === 0, 'catálogo propio de suelos: válido');
} else ok(false, 'falta electron/seguridad.cjs');
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
