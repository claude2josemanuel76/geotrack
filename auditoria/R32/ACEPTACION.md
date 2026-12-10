# R32 · Estado límite de cortante de los elementos de acero (3.13.7)

- Petición del usuario (2026-12-10): «la forma más sencilla de hacer la comprobación, al menos comparar la calculada con la sección», y completar los catálogos con los datos que falten, con una suposición plausible si no se encuentran.
- R31 (dimensionado automático sin servicio) sigue a medias y sin guardar en C:\GeoTrack-auditoria; no está en esta línea.

## Criterio (core/cortante.js)

- VEd: la pendiente de la ley de momentos de cálculo, que ya salía del modelo. En la viga de reparto del foso, el mayor cortante del pórtico del anillo.
- Resistencia, en la misma base que la flexión (σ = fy/γM): Vb,Rd = Av · fbv/fy · σ.
  - fbv = fy/√3 si λw ≤ 0,83 (plástico, EN 1993-1-1 6.2.6).
  - fbv = 0,48·fy/λw si λw > 0,83 (abolladura, EN 1993-1-3 tabla 6.1, alma sin rigidizar en el apoyo).
  - λw = 0,346·(sw/t)·√(fy/E).
- Áreas de cortante:
  - Tablestaca (EN 1993-5 5.2.2(4)): Av = tw·(h − tf)·1000/b, un alma por ancho de pila. El alma se toma inclinada a 60° para la esbeltez.
  - Perfil I/H y vigas: Av = almas·(h − 2·tf)·tw, con η = 1, del lado seguro.
  - Carril: Av = ea·(h − ep).
- Interacción (EN 1993-1-1 6.2.8, EN 1993-5 5.2.2(9)):
  - Si VEd > 0,5·Vb,Rd, se comprueba MEd ≤ (1 − ρ)·Mc,Rd con ρ = (2·VEd/Vb,Rd − 1)².
  - Se comprueba punto a punto a lo largo de la ley.
  - En la viga del anillo, la reducción se aplica a su tensión pésima, del lado seguro.

## Efecto en el cálculo

- El dimensionado automático solo elige secciones que también pasan el cortante: tablestaca, separación de carriles y perfiles, y viga de reparto.
- El veredicto incluye las líneas «Cortante de la tablestaca», «Cortante del carril» o «Cortante del perfil».
- La viga del anillo deja de cumplir si no pasa el cortante.
- Codales y escuadras: el cortante es solo el de su peso propio y no se comprueba.
- No se comprueba la carga concentrada del codal sobre el alma de la viga (EN 1993-1-5, 6). Así lo dice el «Alcance» de la nota.

## Catálogos

- vigas.json: tw y tf de las tablas normalizadas (EN 10365). Los 2 UPN, con dos almas.
- tablestacas-general.json: tf y tw ESTIMADOS (marcados con «espesorEstimado»).
  - W ≈ k·t·h por metro, con k = 450 mm en las Z y 410 mm en las U.
  - Alma 0,95·tf en las Z y 0,75·tf en las U y en las Z «N».
  - Contrastado con fichas conocidas: AZ 26-700 sale 12,6/11,9 mm frente a 12,2/12,2; PU 22 sale 11,9/8,9 frente a 12,1/9,5.
  - Conviene sustituirlos por los de la ficha del fabricante.
- SBH e Ischebeck: el espesor «e» del catálogo sirve para ala y alma.
- Carriles y perfiles hincados ya tenían espesores.
- Catálogos propios sin espesores: se estiman igual y la nota lo dice.

## Pruebas

- test/cortante3137.test.mjs: 18/18.
- Ejemplos:
  - Pantalla por defecto (voladizo, ZN 31/6): VEd 170,5 frente a 225,9 kN/m (75 %), cerca del pie por la contrafuerza de Blum; cumple.
  - Foso proyecto99: pared al 10 %, HEB 100 al 26 %, IPE 270 al 46 %.

- Baterías de la auditoría (15): idénticas a R30. El cortante no cambia ningún dimensionado de las baterías.
- npm test: 49 suites, sin fallos.
- Se entrega primero como versión de PRUEBAS, instalada aparte («GeoTrack Pruebas», appId es.alpesa.geotrack.pruebas, título «GeoTrack · PRUEBAS»), antes de pasar a producción.
