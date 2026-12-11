# GeoTrack 3.14.0 · resultados por hallazgo

Referencia: 3.13.11 (4397f19). Rama: auditoria2-314. Plantilla del protocolo 05.

| ID | Commit | Módulo | Entrada reproducible | Resultado original (3.13.11) | Esperado | Resultado corregido | Estado | Evidencia |
|---|---|---|---|---|---|---|---|---|
| GT2-01 | (este) | electron/main.js, preload.js, app.js | Proyecto A cargado; abrir B y no cargarlo; Guardar. Proyecto nuevo tras A; Guardar. Ruta no salida de un diálogo. Guardar como y reabrir. Archivos temporales reales. | Guardar escribe en B (ruta cambiada al abrir aunque no se cargue); el proyecto nuevo se guarda encima de A. 4 fallos | Guardar solo en el proyecto cargado; nuevo pide destino; ruta ajena rechazada | 7/7 | PASS | test/a2/gt2-01-rutas.cjs (Electron real) |
