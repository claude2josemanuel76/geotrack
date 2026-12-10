# R24 · GT-23 · Guardado atómico

- **Defecto (rojo.log, 0/2).** El proyecto se escribía directamente sobre el destino con `fs.writeFile`. Lo mismo pasaba con las fichas, el PDF, los catálogos propios y el aprendizaje del lector. Un corte o un disco lleno a mitad de la escritura dejaba el archivo truncado.
- **Cambio:** nuevo `electron/archivo.cjs` con `escribirAtomico(destino, datos)`. Pasos:
  1. Escribe un temporal en la misma carpeta y lo crea en exclusiva (`wx`).
  2. Lo sincroniza con el disco (`fsync`) y lo cierra.
  3. Copia el archivo anterior a «.bak», como respaldo.
  4. Sustituye el destino con `rename`.
  - Si cualquier paso falla, el temporal se borra, el original queda intacto y el error llega a quien guardaba.
  - Se usa en:
    - **Con respaldo:** el proyecto, los suelos y vehículos propios y el aprendizaje del lector.
    - **Sin respaldo:** las fichas, el PDF y el texto del estudio.
  - `guardarSuelo` y `guardarVehiculo` pasan a ser asíncronas.
- **Verde (verde.log, 11/11).** Se simulan fallos de disco en cada paso: open, writeFile, sync, copyFile y rename. En todos, el original queda intacto y no queda ningún temporal. Además:
  - Un corte antes del rename deja el original íntegro y su respaldo.
  - Un archivo nuevo se guarda sin respaldo.
  - El PDF se guarda como binario.
- **Electron real (electron/humo.txt, 15/15).** Guardar y abrir con el `main.js` real funcionan y no dejan temporales.
- **Baterías:** este paso no cambia nada en `src` (`git diff r23 -- src` vacío), así que no se repiten.
