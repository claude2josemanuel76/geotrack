# Protocolo de aceptación | GeoTrack 3.14.0

Estado: pendiente de ejecutar en el repositorio completo. Los ensayos anteriores se ejecutaron sobre funciones aisladas. Los umbrales siguientes son propuestas de control del software, no tolerancias normativas.

## Puertas de aceptación
1. Fijar baseline 3.13.7 por SHA; registrar Node/Electron, SO, hardware, catálogos y configuración. Ejecutar scripts originales relevantes y conservar salida completa. Los 49 suites originales y 18 casos R32 que figuran en el repositorio no sustituyen esta ejecución. Identificar con precisión los scripts fuera de alcance (importación geotécnica/OCR/comparación GEO5); no desactivar otras pruebas.
2. Reproducir cada hallazgo del inventario, registrar parámetros, resultado original, referencia, esperado y salida de la variante. Si un defecto estático no se reproduce, clasificar como no confirmado o no aplicable con motivación. Para P0, probar recorrido integrado y consumo por dictamen/informe cuando corresponda.
3. Ejecutar por paquete y después toda la regresión. Las 432 pruebas positivas del anexo se reconstruyen y automatizan. No modificar el oráculo para acomodar el parche. Los cambios numéricos deben explicarse por un defecto corregido.
4. Proyectos representativos: pantalla de voladizo y con uno/dos apoyos, perfil discreto y tablestaca, foso con codales y celosías, anclaje permanente/provisional, muro con/sin diente, zapata corrida/aislada con varias cargas, losa rectangular/poligonal con pilotes y tráfico. Incluir CP/LP cuando aplique, capas finas, agua, geometría manual y automática. No añadir comparación GEO5.
5. Casos inválidos y límites: NaN, tipos incorrectos, matrices singulares, intervalos de hinca agotados, apoyos próximos, cargas no representadas y falta de candidato. Ningún error numérico o comprobación exigible sin resultado debe convertirse en favorable. Los datos estimados aceptados de catálogo no son por sí mismos una invalidez.
6. Interfaz y exportación: abrir, cancelar, crear, guardar, guardar como y cargar proyectos previos con archivos temporales; comprobar valores, unidades, signos y estado de resultados caducados; generar PDF de éxito y fallo resistente válidos y un caso con error de cálculo. Revisar todas las páginas largas y verificar coherencia con el dictamen.
7. Rendimiento: medir al menos cinco ejecuciones por caso tras calentamiento, misma máquina, misma configuración y tamaño de proyecto; usar mediana y memoria pico. Umbral propuesto: investigar >10% de aumento sostenido en casos no afectados, no bloquear un recálculo necesario por un defecto si está justificado y acotado. No simular agotamiento de memoria mediante una reserva peligrosa. Medir antes de optimizar.
8. Revisión final por otro técnico/desarrollador: revisar cambios, supuestos, norma aplicable y diferencias. Registrar alcance y limitaciones en la nota de versión. Aprobar solo si no quedan P0 confirmados abiertos, las pruebas requeridas pasan y los P1 restantes tienen decisión documentada. ELS no condiciona ELU pero se muestra por separado; no afirmar cumplimiento normativo integral sin verificarlo.

## Umbrales de ensayo propuestos
- Identidades analíticas sencillas: error relativo <=1e-6 (con tolerancia absoluta adecuada cuando el valor de referencia es cero).
- Equilibrio fuerza/momento: residual normalizado <=1% como máximo para FEM de losa (mantener condición existente; valorar un control más estricto en casos analíticos), y tolerancia de momento a determinar según discretización y referencia física. Winkler y anillo: definir tolerancia a partir de casos convergidos, no asumir que residual del solucionador equivale al equilibrio físico.
- Sensibilidad de malla: al refinar, comparar resultados de interés fuera de singularidades conocidas; diferencia objetivo <=2% en casos regulares como criterio de ensayo, no regla universal. Si no se alcanza, justificar y refinar.
- Caso límite de resistencia: probar por debajo, igual y por encima; no enmascarar incumplimientos con redondeos. Registrar tolerancias vigentes y cualquier cambio.
- Identidad de datos de proyectos: comparación semántica antes/después de guardado; no aceptar pérdida de valores ni cambios silenciosos.

## Plantilla por prueba
ID | commit | módulo | entrada reproducible | resultado original | esperado y referencia | resultado corregido | PASS/FAIL | residual/tolerancia | evidencia (log, proyecto, PDF) | responsable.

## Condición de cierre
La auditoría y el plan están consolidados documentalmente, no la validación del software. Publicar 3.14.0 únicamente tras revisión de resultados de ejecución completa y validación profesional de los cálculos para el uso previsto. Conservar 3.13.7 como referencia y copia de seguridad; no sobrescribir proyectos originales en la batería.
