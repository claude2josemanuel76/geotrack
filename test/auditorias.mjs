/* GT3-04 (Auditoría VI): las pruebas de las auditorías (test/a2, test/a6, test/a7, test/a8, test/a9) forman parte de npm test.
   Se ejecutan todas, una a una: las .test.mjs con node y las .cjs con Electron. Una prueba falla
   si sale con código distinto de 0 o si no termina con «N/N comprobaciones correctas»; una
   carpeta sin pruebas también es un fallo. Si algo falla, npm test sale con 1 y no se publica. */
import { spawnSync } from 'node:child_process';
import { readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const electron = createRequire(import.meta.url)('electron');      // ruta del ejecutable
export const CARPETAS = ['test/a2', 'test/a6', 'test/a7', 'test/a8', 'test/a9'];
export const pruebas = () => CARPETAS.flatMap(c => {
  const dir = path.join(RAIZ, c);
  const fs = existsSync(dir) ? readdirSync(dir).filter(f => /\.test\.mjs$|\.cjs$/.test(f)).sort() : [];
  return fs.length ? fs.map(f => c + '/' + f) : [c + '/(vacía)'];
});
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let fallos = 0, n = 0;
  for (const f of pruebas()) {
    n++;
    if (f.endsWith('(vacía)')) { fallos++; console.log(`  FALLO ${f}: carpeta sin pruebas`); continue; }
    const conElectron = f.endsWith('.cjs');
    const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
    const r = spawnSync(conElectron ? electron : process.execPath, [f], { cwd: RAIZ, encoding: 'utf8', env, timeout: 600000, maxBuffer: 1e8 });
    const salida = (r.stdout || '') + (r.stderr || '');
    const m = [...salida.matchAll(/(\d+)\/(\d+) comprobaciones correctas/g)].pop();
    const bien = r.status === 0 && m && m[1] === m[2];
    if (!bien) { fallos++; console.log(`  FALLO ${f} (salida ${r.status}${m ? ', ' + m[0] : ', sin resumen'})\n` + salida.split('\n').filter(l => /FALLO|Error/.test(l)).slice(0, 8).join('\n')); }
    else console.log(`  ok ${f}: ${m[0]}`);
  }
  console.log(`\nAuditorías: ${n - fallos}/${n} comprobaciones correctas`);
  process.exit(fallos ? 1 : 0);
}
