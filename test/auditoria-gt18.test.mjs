/* Auditoría · GT-18 · Seguridad de Electron: sandbox, aislamiento, protocolos permitidos y
   navegación limitada a la propia interfaz. (El recorrido con Electron real va aparte.) */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
let S = {};
try { S = require('../electron/seguridad.cjs'); } catch { /* aún no existe */ }
let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const main = readFileSync(new URL('../electron/main.js', import.meta.url), 'utf8');
ok(/sandbox:\s*true/.test(main), 'sandbox activado');
ok(/contextIsolation:\s*true/.test(main) && /nodeIntegration:\s*false/.test(main), 'aislamiento de contexto y sin Node en la interfaz');
ok(/will-navigate/.test(main) && /setPermissionRequestHandler/.test(main), 'navegación y permisos controlados');
ok(/urlExternaPermitida\(url\)\) shell\.openExternal/.test(main) && (main.match(/openExternal/g) || []).length === 1, 'solo se abre fuera lo permitido');
const pre = readFileSync(new URL('../electron/preload.js', import.meta.url), 'utf8');
ok(!/require\((?!'electron')/.test(pre), 'el preload solo usa electron (compatible con sandbox)');
const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
ok(/Content-Security-Policy/.test(html), 'se mantiene la CSP');
if (S.urlExternaPermitida) {
  for (const u of ['https://www.codigotecnico.org/', 'mailto:alguien@example.com']) ok(S.urlExternaPermitida(u), 'permitida: ' + u);
  for (const u of ['http://example.com', 'file:///C:/Windows/System32/calc.exe', 'javascript:alert(1)', 'ms-settings:', 'smb://srv/x', 'https://', 'no es url'])
    ok(!S.urlExternaPermitida(u), 'rechazada: ' + u);
  const idx = S.urlIndex(path.resolve('src'));
  ok(S.navegacionPermitida(idx + '#muro', idx), 'navegar por anclas de la propia interfaz');
  ok(!S.navegacionPermitida(pathToFileURL(path.resolve('src/otra.html')).href, idx) && !S.navegacionPermitida('https://example.com', idx), 'no se navega a otra página');
} else ok(false, 'falta electron/seguridad.cjs');
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
