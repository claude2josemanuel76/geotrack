# Puerta 1 · Referencia 3.13.7

- Commit base: 8df0acfdf077b2cb5ccae594b7c2f89962206f2c
- Node: v24.14.1
- Electron: 37.10.3
- SO: Microsoft Windows [Versi�n 10.0.26300.10251]
- CPU: 12th Gen Intel(R) Core(TM) i7-12700H · RAM 16 GB
- Catálogos: aceros.json carriles.json celosias.json perfiles-hinca.json suelos.json tablestacas-general.json tablestacas-ischebeck.json tablestacas-sbh.json vehiculos.json vigas.json 
- npm test en la base: auditoria/final/npmtest-3.13.7.txt (49 suites, 0 fallos); baterías: auditoria/R32/baterias (15, EXIT 0).
- Fuera de alcance según el plan (no se desactivan, siguen en npm test): importación geotécnica / OCR (test/geomodelo*), comparación GEO5 (test/geo5*).

## Cambio de referencia (2026-12-11)
A petición del usuario el plan se aplica sobre la versión en producción, 3.13.11
(commit 4397f19), que ya incluye las correcciones de cortante hechas fuera de la
iteración (3.13.8 a 3.13.11). La copia de referencia C:\GeoTrack-base está en ese
commit: cada prueba nueva debe fallar ahí (A2_RAIZ=C:/GeoTrack-base) y pasar en la
rama auditoria2-314. Los hallazgos ya corregidos antes (GT2-06, GT2-09) se
documentan con su versión y su prueba.
