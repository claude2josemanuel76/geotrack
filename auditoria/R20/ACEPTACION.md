# R20 (y R21) · GT-18 Seguridad de Electron · GT-19 IPC y catálogos

Los dos hallazgos tocan los mismos archivos (`electron/main.js` y el módulo nuevo `electron/seguridad.cjs`), así que se cierran en el mismo commit. La etiqueta r20 corresponde a GT-18 y la r21 a GT-19; las dos apuntan a ese commit.

## GT-18

**Defecto** (R20/rojo.log, 3/7):

- El sandbox estaba desactivado.
- `setWindowOpenHandler` abría fuera cualquier URL: file:, javascript:, ms-settings:, smb:…
- La ventana podía navegar a otra página y no se controlaban los permisos.

**Cambio:**

- Se activan `sandbox: true`, `webSecurity` y `webviewTag: false`. El preload solo usa contextBridge e ipcRenderer, así que es compatible.
- Solo se abren fuera direcciones https: (con host) y mailto:.
- `will-navigate`, `will-redirect` y `will-attach-webview` quedan bloqueados fuera del propio index.html.
- Los permisos se deniegan siempre.
- Se mantienen la CSP y el aislamiento.

## GT-19

**Defecto** (R21/rojo.log, 0/3):

- Los canales IPC no comprobaban el emisor ni los argumentos.
- `geoOcr` leía cualquier ruta que le pasara la interfaz.
- Los catálogos se aceptaban sin esquema ni límite de tamaño.

**Cambio:**

- Todos los canales pasan por `canal()`, que comprueba el emisor: la ventana principal, su marco principal y la URL del index propio. Una llamada no autorizada lanza un error.
- Se validan los argumentos:
  - proyecto: texto ≤ 50 MB;
  - ficha: texto ≤ 5 MB;
  - nombres: ≤ 200 caracteres;
  - suelo: objeto plano con valores simples y finitos, nombre obligatorio, ≤ 16 KB;
  - vehículo: con nombre, ≤ 64 KB;
  - ejemplos y filas: con límites;
  - lógicos: estrictos.
- `geoOcr` solo acepta rutas elegidas antes en el cuadro de abrir.
- Catálogos: ≤ 2 MB, objeto, tipo conocido con su lista de objetos. Uno que no cumple se avisa y no se carga.

## Verificación

- **Pruebas unitarias:** gt18 17/17 y gt19 22/22.
- **Electron real:** `auditoria/pruebas/humo-main.cjs` carga el `main.js` real con un perfil temporal (`R20/electron/humo.txt` y captura), 15/15:
  - sandbox activo y la interfaz no ve require ni process;
  - versión y catálogos responden;
  - guardar y abrir funcionan;
  - se rechazan 4 llamadas con argumentos no válidos;
  - no se abre ninguna ventana y solo sale fuera la https:;
  - no hay navegación a otra página.
- **Los 10 catálogos de fábrica:** siguen siendo válidos.
- **15 baterías:** idénticas a R19.
