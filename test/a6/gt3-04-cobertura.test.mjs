/* GT3-04 · las pruebas de auditoría entran en npm test y un fallo lo bloquea. */
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, ok, fin } from './_comun.mjs';
const pkg = JSON.parse(fs.readFileSync(path.join(RAIZ, 'package.json'), 'utf8'));
const pasos = pkg.scripts.test.split('&&').map(s => s.trim());
ok(pasos.includes('node test/auditorias.mjs'), 'GT3-04', 'npm test ejecuta test/auditorias.mjs');
ok(pasos.every(s => /^node test\/[\w.-]+\.mjs$/.test(s)), 'GT3-04', 'npm test es una cadena de pruebas con && (un fallo para la cadena)');
const runner = path.join(RAIZ, 'test', 'auditorias.mjs');
if (fs.existsSync(runner)) {
  const { pruebas } = await import('file:///' + runner.replace(/\\/g, '/'));
  const lista = pruebas();
  const todas = ['test/a2', 'test/a6'].flatMap(c => fs.readdirSync(path.join(RAIZ, c)).filter(f => /\.test\.mjs$|\.cjs$/.test(f)).map(f => c + '/' + f));
  ok(todas.every(f => lista.includes(f)), 'GT3-04', `el lanzador recorre las ${todas.length} pruebas de test/a2 y test/a6, también las de Electron`);
} else ok(false, 'GT3-04', 'falta test/auditorias.mjs');
fin('GT3-04');
