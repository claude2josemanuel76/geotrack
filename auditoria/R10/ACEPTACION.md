# R10 · GT-22 · Parámetros geotécnicos inválidos

- Defecto reproducido:
  - regresion.mjs del auditor: las 4 de GT-22 en rojo (zapata con φ 90, c −10, γsat ∞ y
    espesor ∞);
  - rojo.log, 38/88: cada módulo validaba los estratos a su manera. La zapata y la losa solo miraban
    espesor y γ, sin rangos ni errores de unidades: γ = 1800 (kg/m³), γ = 1,8 (t/m³), E = 30 000
    (kPa en vez de MPa), ν = 0,6, δ/φ = 1,5…
- Cambio:
  - core/estratos.js (nuevo), validarEstratos:
    - un intervalo físico por parámetro, en las unidades del programa (tabla PARAMETROS);
    - números finitos;
    - los obligatorios de cada módulo;
    - γsat ≥ γ;
    - cu > 0 si es cohesivo, donde el módulo lo usa;
    - e0 si hay Cc.
  - Sustituye a las cuatro validaciones propias de pantalla, muro, zapata y losa.
  - Los intervalos admiten los 47 suelos del catálogo y los proyectos de ejemplo de los seis
    tipos.
- Verde (verde.log, 88/88): 18 casos inválidos × 4 módulos, γsat < γ, sin estratos y el catálogo
  entero válido.
- regresion-auditor.jsonl: 0 en rojo; GT-01, GT-02 y GT-22 en verde.
- 15 baterías: idénticas a R9.
