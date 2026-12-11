# GeoTrack 3.13.7 | Auditoría II consolidada

Fecha de consolidación: 10 de diciembre de 2026. Destino propuesto: 3.14.0.

Repositorio: https://github.com/claude2josemanuel76/geotrack
Base inmutable: 8df0acfdf077b2cb5ccae594b7c2f89962206f2c.

## Objetivo y restricciones
Consolidar las funciones existentes, priorizando la exactitud, la robustez y la ausencia de falsos cumplimientos, con cambios mínimos. No ampliar módulos, dependencias ni arquitectura. Mantener compatibilidad con los proyectos existentes. Los datos estimados del catálogo se aceptan como válidos; su procedencia no genera penalizaciones ni estados de no verificación. Esto no exime de comprobar el uso matemático correcto de los datos. Excluidos: importación e interpretación de informes geotécnicos, OCR, comparación con GEO5, nuevas fases constructivas de anclajes, interacción con edificios vecinos, durabilidad y nuevos módulos.

Los ELS se informan separadamente según la decisión de diseño ya adoptada; un ELU favorable no equivale a cumplimiento normativo integral. El CTE DB SE-C, 2.4.3 y 4.2.2.2, exige verificar los ELS pertinentes. Mantener las comprobaciones y sus resultados visibles, sin convertirlas en filtro del dimensionamiento resistente salvo instrucción expresa.

## Inventario y estado de evidencia
Registro histórico: GT2-01 a GT2-46. GT2-08 retirado por decisión expresa. Quedan 45 entradas: 18 P0, 24 P1 y 3 P2 (prioridad histórica, no certificación). Varias entradas comparten causa y se corregirán juntas. Las incidencias estáticas y los casos sintéticos deben confirmarse en el contexto de la aplicación antes de decidir el parche final. GT2-03 es una incidencia documental menor, no una inyección HTML demostrada; GT2-43 es una limitación numérica detectada y correctamente señalizada, no un falso cumplimiento confirmado. GT2-42 se estima por tamaño matricial, no mediante agotamiento real de memoria. No alterar algoritmos por esos casos si no se demuestra una mejora concreta.

## Resultados positivos
432 ensayos positivos acumulados: 192 de medición discreta, 192 de tablestacas, 3 de placa uniforme y 45 de Rankine. Son baterías acotadas, no certificación. La medición de piezas sigue las hipótesis existentes sobre esquinas. Se conserva el núcleo FEM y sus controles de convergencia. Se conservan las formulaciones de Rankine comprobadas.

## Fuentes normativas oficiales contrastadas
- Código Estructural, anejo 19, 6.4.5, expresión 6.52 (kmax=1,5), 9.4.3 (armadura de punzonamiento): https://cdn.mitma.gob.es/portal-web-drupal/CPH/codigo_estructural/anejo_19._proyecto_de_estructuras_de_hormigon._reglas_generales_y_reglas_para_la_edificacion.pdf
- CTE DB SE-C, diciembre de 2019: https://www.codigotecnico.org/pdf/Documentos/SE/DBSE-C.pdf
El contraste normativo no cubre todas las fórmulas del programa ni todas las ediciones aplicables.

## Limitaciones
Revisión estática mediante GitHub y ejecución de funciones originales extraídas en entornos JavaScript aislados, con datos sintéticos. No se ha clonado ni ejecutado la aplicación completa en Electron: la descarga directa por git falló por resolución DNS. Las 49 suites y 18/18 casos de cortante que constan en la aceptación R32 son resultados del repositorio, no una repetición independiente. No se ha modificado el repositorio. Estos documentos son un plan técnico de corrección y validación, no una aprobación para uso estructural sin revisión del técnico responsable.
