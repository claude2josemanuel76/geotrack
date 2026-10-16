/* Convierte el instalador ya compilado en un paquete de actualización
   firmado (.hiu), listo para repartir.

     npm run dist
     node publicador/publicar.js --notas "Corrige el cálculo de sifonamiento"

   La versión se toma de package.json, así que basta con subirla ahí
   antes de compilar. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..');
const paquete = require(path.join(RAIZ, 'comun', 'paquete.cjs'));

const args = (() => {
  const out = {}, a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    if (!a[i].startsWith('--')) continue;
    const k = a[i].slice(2);
    if (a[i + 1] === undefined || a[i + 1].startsWith('--')) out[k] = true;
    else { out[k] = a[i + 1]; i++; }
  }
  return out;
})();

const rutaPrivada = path.join(AQUI, 'clave-privada.pem');
if (!fs.existsSync(rutaPrivada)) {
  console.error('No existe la clave privada. Ejecuta primero:');
  console.error('  node publicador/generar-claves.js');
  process.exit(1);
}

const { version } = JSON.parse(fs.readFileSync(path.join(RAIZ, 'package.json'), 'utf8'));
const instalador = path.join(RAIZ, 'dist', `HINCA-Suite-${version}-Instalador.exe`);

if (!fs.existsSync(instalador)) {
  console.error(`No encuentro el instalador de la versión ${version}:`);
  console.error('  ' + instalador);
  console.error('Compílalo primero con:  npm run dist');
  process.exit(1);
}

const salida = path.join(RAIZ, 'publicadas');
fs.mkdirSync(salida, { recursive: true });

const hiu = paquete.empaquetar({
  version,
  notas: typeof args.notas === 'string' ? args.notas : '',
  contenido: fs.readFileSync(instalador),
  clavePrivada: crypto.createPrivateKey(fs.readFileSync(rutaPrivada)),
});

const destino = path.join(salida, `HINCA-Suite-${version}${paquete.EXT}`);
fs.writeFileSync(destino, hiu);

/* Mejor que falle aquí que en el PC de la obra. */
paquete.verificar(hiu, require(path.join(RAIZ, 'comun', 'clave-publica.cjs')));

console.log('Paquete de actualización creado y verificado:');
console.log('  ' + destino);
console.log(`  versión : ${version}`);
console.log(`  tamaño  : ${(hiu.length / 1048576).toFixed(1)} MB`);
console.log('\nRepártelo como quieras (carpeta de red, correo, USB).');
console.log('En cada equipo: Ayuda → Actualizar desde archivo…');
