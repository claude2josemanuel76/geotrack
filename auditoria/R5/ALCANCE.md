# R5: alcance acordado para uso personal

La etiqueta R5 se refiere al cierre funcional de la fase de desarrollo del motor para predimensionamiento. No certifica el cumplimiento del CTE, Eurocódigos, Código Estructural, la seguridad integral del software ni la aptitud de los cálculos para ejecución de obra. No se modifican las tolerancias ni se desactivan las protecciones anteriores. Quedan fuera de la auditoría el contraste GEO5 y la importación geotécnica.

## Decisión sobre Electron

El usuario autoriza excluir la actualización de Electron y la auditoría actualizada de dependencias como puerta obligatoria para esta revisión de uso personal. Se conserva exactamente el lockfile, la versión 37.10.3 y el endurecimiento de R4.0. Electron 37 está fuera de soporte; se mantiene el riesgo residual. No se ha instalado o ejecutado Electron real ni probado el instalador de Windows. Evitar archivos y fuentes no confiables, mantener el sistema actualizado, trabajar con copias de proyectos y utilizar el programa para predimensionamiento. El generador usa `npm ci`; no ejecuta la migración anterior. Puede necesitar red y Node.js 22 LTS. No contiene un EXE precompilado.

## Restricciones de cálculo conservadas

- GT-26: estabilidad global de muros exige cálculo externo; Bishop es diagnóstico. Las demás verificaciones de estabilidad global no son una certificación independiente.
- GT-09: anclajes requieren acciones y etapas acreditadas, cabeza, grupo, ejecución y resistencias justificadas.
- GT-10: EC7 sigue siendo diagnóstico; no está acreditada la implementación integral por estado límite y Anejo Nacional.
- GT-11: combinaciones completas y mecanismos resistentes inversos no acreditados requieren comprobación específica.
- GT-13: hidráulica, sifonamiento y filtración en presencia de agua requieren verificación externa.
- GT-15/16: distorsión entre apoyos, durabilidad y exposición requieren justificación externa; servicio e interacción con superestructura no están completamente acreditados.
- Losas con tráfico: envolvente y resolución localizada son aproximaciones; la prueba sintética de ventana R4.1 advierte de posible infravaloración. No se ha validado exhaustivamente la resolución localizada en modelos físicos. No usarla como justificación resistente sin contraste independiente.
- Planos de fabricación y fichas de cimentación son preliminares. La conformidad global del motor permanece explícitamente no acreditada en los cinco módulos.
- OCR escaneado y actualización desde archivo siguen suspendidos.

## Evidencia y reproducibilidad

Se utiliza la misma base de cálculo R4.1 congelada. La regresión pendiente se fragmenta por bloques: se ejecutan los bloques comunes una sola vez (idénticos por comparación de texto) y se ejecutan por separado los bloques 15 y 16 de ambas versiones. Los bucles 10 y 12 se dividen en subconjuntos que cubren exactamente 32 pantallas y 7 muros; sus listas de discrepancias se concatenan en el orden original y se evalúa la misma aserción. No se cuentan las subdivisiones como aserciones adicionales. Se preservan las fuentes, logs, salidas y tiempos de cada fragmento. Los resultados históricos fallidos se mantienen como fallos; el núcleo revisado sustituye solo la expectativa obsoleta de admitir un marco normativo desconocido, sin borrar la evidencia original.

`coherencia_fragmentada.py` permite repetir los fragmentos (Python 3 y Node 22). `evaluar-cierre.py` contrasta el resumen con las evidencias previas y verifica las huellas del código. `VERIFICAR_R5_SUITE.cmd` ejecuta la regresión monolítica en Windows y conserva los registros anteriores de la carpeta R5. Los scripts de fases antiguas son históricos: no ejecutar el antiguo preparador de Electron. Los resultados de la validación real constan en `ESTADO.md` y `evaluacion-cierre.json`.

