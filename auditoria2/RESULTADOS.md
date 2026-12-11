# GeoTrack 3.14.0 · resultados por hallazgo

Referencia: 3.13.11 (4397f19). Rama: auditoria2-314. Plantilla del protocolo 05.

| ID | Commit | Módulo | Entrada reproducible | Resultado original (3.13.11) | Esperado | Resultado corregido | Estado | Evidencia |
|---|---|---|---|---|---|---|---|---|
| GT2-01 | (este) | electron/main.js, preload.js, app.js | Proyecto A cargado; abrir B y no cargarlo; Guardar. Proyecto nuevo tras A; Guardar. Ruta no salida de un diálogo. Guardar como y reabrir. Archivos temporales reales. | Guardar escribe en B (ruta cambiada al abrir aunque no se cargue); el proyecto nuevo se guarda encima de A. 4 fallos | Guardar solo en el proyecto cargado; nuevo pide destino; ruta ajena rechazada | 7/7 | PASS | test/a2/gt2-01-rutas.cjs (Electron real) |
| GT2-02 | (este) | core/esquema.js, core/proyecto.js | geom null; apoyos como objeto; niveles como texto; k = 1e999; apoyo null; cota «1,5»; estrato null; H «5»; Lm −3; y 2 migraciones válidas (esquema 1 y 8) | 7 de 14 fallan: null → geometría de ejemplo (H 3 m); apoyos/niveles → lista vacía (la pantalla pasa a voladizo); k infinita aceptada; apoyo o estrato null → excepción; H texto aceptada | Error o mensaje claro, sin sustituir datos; migraciones intactas | 14/14; 57 proyectos reales y de prueba abren igual que en 3.13.11 | PASS | test/a2/gt2-02-validacion.test.mjs |
