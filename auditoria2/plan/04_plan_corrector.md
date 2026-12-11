# Plan corrector GeoTrack 3.14.0

Base: 3.13.7, commit 8df0acfdf077b2cb5ccae594b7c2f89962206f2c. No se ha aplicado ningún cambio. Este plan se puede entregar al equipo de implementación. Las propuestas de parche son hipótesis hasta reproducir los defectos en la aplicación. Mantener el formato de proyecto, catálogos y decisiones de servicio; no introducir dependencias nuevas salvo justificación expresa.

## Secuencia de implementación
| Paquete | Identificadores | Intervención y condición de cierre |
|---|---|---|
| 01 Integridad | 01,02 | Unificar la ruta activa solo tras apertura confirmada; guardado nuevo explícito; validar entradas y migraciones. Pruebas de archivos temporales, cancelación, error, guardado como y reapertura. |
| 02 Dictamen/envolventes | 07,10,14,22,23,27,32,33,34,45 | Conservar todas las situaciones y niveles, resolver con geometría adoptada, obtener máximos/mínimos por criterio, no sumar magnitudes incompatibles; propagar fallos al dictamen, no solo al submódulo. Mantener ELS separados. |
| 03 Pantallas/terreno | 05,06,09,11,12,13,15,16,17,18,28,44 | Usar leyes de cortante reales y factor de acciones; ID estable de apoyos, modelo adoptado y malla exacta; pasar fAncho en servicio; límites/ecuaciones de equilibrio, Bishop y capas reales. Validar casos y sensibilidad. |
| 04 Fosos y anclajes | 19,20,21,24,25,26 | Mallar por vanos y no esconder pivotes; verificar peso propio e interacción, dominio de celosías, separación impuesta, preservar parámetros y cruzar estratos exactamente. |
| 05 Hormigón | 29,30,31,35,36,46 | Punzonamiento todas las combinaciones; resistencia máxima y cuantía mínima; comprobar diámetro/canto real; recálculo unilateral de tráfico cuando cambie el contacto, comparar contra solución completa. |
| 06 Robustez | 42,43 | Estimar tamaño de matrices antes de reservar; conservar detector de singularidad. No fusionar límites reales arbitrariamente; intervención en malla solo tras probar una solución segura. |
| 07 Documentación | 03,04,37,38,39,40,41 | Una fuente de veredictos; trazabilidad correcta, NaN distinto de infinito, previsualización y PDF actuales, caracteres escapados. 03/04 solo si se reproduce impacto. |
| 08 Aceptación | Todos y 2 mejoras | Ejecutar protocolo 05, registrar diferencias explicadas y revisión independiente antes de publicar. |

Los paquetes 02–05 tienen dependencias: fijar primero el contrato de veredictos y envolventes, luego validar cada motor y revisar de nuevo sus consumidores. No cerrar 02 como integración final antes de 03–05. Cada cambio debe tener test que falla en 3.13.7 y pasa en la variante corregida, salvo pruebas de protección de comportamiento correcto. Un commit o PR por causa común, sin formateo masivo. Preservar el identificador de cada hallazgo en la prueba o documentación.

## Dos mejoras independientes (no bloquean el cierre de P0)
- M2-08: altura máxima admisible considerando comprobaciones resistentes existentes. Reusar predicados de cálculo, no diseñar un nuevo optimizador; probar caso gobernado por cortante/estabilidad y no afirmar altura válida si falta comprobar. Si su coste implica recalcular todo el proyecto muchas veces, reevaluar y posponer.
- M2-21: reutilizar comprobación de cortante para vigas de atado de pantallas corridas, coherente con la función existente. Reutilizar V ya calculado; aplicar interacción y unidades. Si el alcance de verificación resistente vigente ya exige cortante, tratar como corrección en paquete 04. No duplicar algoritmo.
M2-18 queda absorbida por GT2-21. Descartar rediseños, optimización global, cambios de arquitectura y recálculo integral por rigidez real sin beneficio cuantificado.

## Regla de decisiones
P0: impedir publicación si se confirma y permanece abierto. P1: resolver o justificar documentalmente por qué no aplica, con prueba; no rebajar sin evidencia. P2: corregir si se demuestra defecto y el cambio es acotado. GT2-08 excluido. No convertir una limitación detectada correctamente en fallo crítico. Los resultados sin solución fiable no son favorables, independientemente de los datos de catálogo aceptados. Mantener separados ELU, ELS, recomendaciones y comprobaciones no aplicables.

## Entrega de implementación requerida
Diff por paquete, lista de archivos modificados, pruebas nuevas y logs, tabla de hallazgos con estado y evidencia, comparación antes/después, artefactos de instalación solo después de aceptación. No actualizar versión ni publicar instalador estable antes de superar protocolo.
