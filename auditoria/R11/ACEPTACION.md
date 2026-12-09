# R11 · GT-24 · Terreno sustituido al migrar

- Defecto reproducido (rojo.log, 37/52): un proyecto de pantalla sin estratos (sin la clave o
  vacío) se abría con los tres estratos de ejemplo y calculaba como si fueran suyos. En muro, zapata
  y losa la clave ausente quedaba undefined.
- Cambio:
  - proyecto.js (migrar): el terreno es el del archivo; si no es una lista, queda vacío. Nunca se
    pone el de ejemplo.
  - muro, zapata y losa (migrar): igual, una lista vacía.
  - validar() de los cuatro dice «Debe definirse al menos un estrato» y la interfaz no calcula hasta
    que el usuario lo define.
- Verde (verde.log, 52/52): en los cuatro módulos, sin la clave, vacío y null se abren sin terreno y
  bloqueados; el terreno válido no cambia al migrar.
- Electron real (electron/, con auditoria/pruebas/humo.cjs): los cuatro módulos sin terreno abren
  con el aviso en el panel y 0 errores de consola.
- 15 baterías: idénticas a R10.
