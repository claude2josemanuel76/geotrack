# R15 · GT-13 · Filtración simplificada

- Defecto (rojo.log, 2/5):
  - El FS de sifonamiento era una sola fórmula (2·D·γ′/(γw·Δh)).
  - Tomaba γ′ del estrato a media hinca y no decía sus hipótesis.
  - No había recorrido estratificado, ni gradiente de salida, ni subpresión bajo una capa poco
    permeable.
  - El foso estrecho se trataba como una pantalla aislada.
- Cambio: nuevo `core/filtracion.js`, con sus hipótesis escritas en cada resultado.
  1. Medio homogéneo (kmáx/kmín ≤ 10): Terzaghi con γ′ medio de la columna D bajo el fondo.
  2. Estratificado: recorrido 1D en serie (pérdida de carga por e/k). Da la carga en la punta y
     el gradiente de salida, y se toma mín(Terzaghi, 1D).
  3. Subpresión (UPL): capa del fondo con k al menos 100 veces menor que la de debajo.
     - Recibe la presión del trasdós sin pérdida de carga.
     - Debe cumplir 0,9·G ≥ U: nueva línea «Subpresión en el fondo (levantamiento)».
  4. Foso con el lado menor < 2·D: cota rigurosa h_a ≤ Δh, es decir FS = γ′·D/(γw·Δh), la mitad
     del de Terzaghi.
     - En los fosos anchos se avisa de que el modelo plano no recoge las esquinas.
  - La permeabilidad se toma del estrato (k, m/s) o, si no se da, 1e-5 en granulares y 1e-9 en
    cohesivos.
  - La línea de sifonamiento escribe el método y las hipótesis.
- Verde (verde.log, 13/13): casos analíticos calculados aparte.
  - Homogéneo.
  - 1D homogéneo: carga en la punta 4·4/12 y gradiente.
  - Estratificado arena–arcilla–arena: carga en la punta en serie y FS mínimo.
  - Subpresión: G = 39 kPa frente a U = 9,81·6.
  - Foso estrecho = la mitad del de Terzaghi.
  - Una sola línea de sifonamiento y, en gravas, sin subpresión.
- Baterías (diferencias.txt):
  - coherencia 15-16: FS 1,94 → 1,89 con la misma D, y D por sifonamiento 3,80 → 3,90. Es por
    el γ′ medio de la columna.
  - núcleo 3: D 4,15 → 4,05. anclaje 18: Kranz 1,38 → 1,35, porque cambia la D.
  - foso 13 (6 × 8 m): hinca por sifonamiento 4,65 → 9,25 m, por la cota del foso estrecho.
    **Cambio de criterio: lo debe confirmar el especialista.**
