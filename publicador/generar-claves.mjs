/* Genera el par de claves con el que se firman las actualizaciones.
   Se ejecuta UNA sola vez:   node publicador/generar-claves.js

   · clave-privada.pem  queda solo aquí y NO va al repositorio ni al
     instalador. Si se pierde, no se pueden publicar más actualizaciones
     para los equipos que ya tengan la pública instalada.
   · comun/clave-publica.cjs se empaqueta dentro de la aplicación y es
     lo que permite a cada PC comprobar que un .hiu es auténtico. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..');
const privada = path.join(AQUI, 'clave-privada.pem');
const publica = path.join(RAIZ, 'comun', 'clave-publica.cjs');

if (fs.existsSync(privada) && !process.argv.includes('--forzar')) {
  console.error('Ya existe clave-privada.pem.');
  console.error('Regenerarla invalidaría las actualizaciones de los equipos ya instalados.');
  console.error('Si de verdad quieres rehacerla:  node publicador/generar-claves.js --forzar');
  process.exit(1);
}

const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');

fs.writeFileSync(privada, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
fs.writeFileSync(publica,
  '/* Clave pública de las actualizaciones de HINCA Suite.\n'
  + '   Generada por publicador/generar-claves.js · no editar a mano. */\n'
  + 'module.exports = `' + publicKey.export({ type: 'spki', format: 'pem' }).trimEnd() + '`;\n');

console.log('Par de claves creado:');
console.log('  privada (guárdala y haz copia):', privada);
console.log('  pública (se empaqueta en la app):', publica);
