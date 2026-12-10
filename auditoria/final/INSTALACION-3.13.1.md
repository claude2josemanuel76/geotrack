# 3.13.1 · instalación independiente (2026-12-10)

- **Petición del usuario:** «No instales encima haz instalación independiente».
- **package.json:**
  - productName y build.productName: «GeoTrack 3.13». De ahí salen la carpeta de datos `%APPDATA%\GeoTrack 3.13` y el bloqueo de instancia única, ambos propios.
  - appId: `es.alpesa.geotrack.auditoria`.
  - Acceso directo: «GeoTrack 3.13». Desinstalador: «GeoTrack 3.13 (auditoría)».
  - Sin asociación .hinca: el doble clic sigue abriendo la 3.12.8.
- **npm test (npmtest-3.13.1.txt):** 45 suites, EXIT 0.
- **Instalador:** `dist/GeoTrack-3.13.1-auditoria-Instalador.exe`, 109.934.900 bytes.
- **Instalada** en `%LOCALAPPDATA%\Programs\GeoTrack 3.13`. Arranca y abre la ventana «GeoTrack».
- **Siguen igual:**
  - la 3.12.8 (HINCA Suite), con la asociación .hinca;
  - la R6.11 (Programs\GeoTrack).
