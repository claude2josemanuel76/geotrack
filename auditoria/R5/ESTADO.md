# GEOTRACK 3.12.8 R5 Personal - aceptación funcional restringida

## Resultado

El evaluador de cierre devuelve código 0 y `R5_FUNCIONAL_PREDIMENSIONAMIENTO`. No hay discrepancias nuevas frente a R3.7 en el conjunto ensayado. Se conserva R4.1 como motor congelado y solo cambia la identidad de instalación (package.json, electron/main.js). El lockfile, las pruebas heredadas, catálogos y motor son idénticos a R4.1. No se ha modificado el repositorio original.

## Evidencias

- 14 de 15 baterías históricas completadas (incluye coherencia por fragmentos): 655/676 comprobaciones. La batería original de núcleo se detuvo por el rechazo deliberado de marco normativo desconocido. Su contrato revisado, ejecutado en R4.1, obtuvo 120/122. El balance equivalente de las 15 baterías usando ese contrato es 775/798, NO 798/798. Los 23 incumplimientos previstos coinciden con R3.7.
- Coherencia original: 50/61; revisada: 55/61. Se ejecutaron 32 casos de pantallas y 7 de muros, todos coherentes, y todos los restantes bloques, incluido el foso multinivel. Los dos bloques que difieren se ejecutaron por separado; los comunes son idénticos. El resumen de agregación conserva las once discrepancias de la histórica y las seis de la revisada. No se han alterado los tests originales ni se han presentado aserciones fallidas como éxitos.
- 2.192/2.192 controles dirigidos acreditados en R4.1, reutilizados exclusivamente porque el motor y los tests son idénticos. Se repiten además 103 controles del solucionador, 48 de sistemas de banda y 57 de IPC simulado, todos favorables. No se suman las repeticiones al total de controles únicos.
- Integridad del ZIP de origen, manifiesto del motor antes y después y comparación de todos los archivos de producto y pruebas: verificados. Nueva identidad y ruta de datos aisladas por configuración; IPC ensayado con simulación después del cambio. La coexistencia real de instaladores en Windows no está probada.

## Decisión de aceptación

Se concede la aceptación funcional de la fase R5 para predimensionamiento personal, bajo la decisión expresa de excluir la actualización de Electron y la auditoría de dependencias como condiciones de esta fase. Es una aceptación de desarrollo, no un certificado de seguridad de las estructuras ni de conformidad normativa, y no acredita ausencia de defectos. Las discrepancias históricas se conservan; el alcance de cálculo no se amplía. Consultar ALCANCE.md para todas las verificaciones externas obligatorias, incluido el tráfico localizado de losas. La utilización personal no elimina las exigencias profesionales ni el riesgo residual de Electron sin soporte. No se ha generado ni probado un EXE en Windows.

## Reproducción

El ZIP incluye el historial completo conservado desde R1, evidencias originales y reconstruidas, correcciones, planes y pruebas. Para verificar: `VERIFICAR_R5.cmd`, `VERIFICAR_R5_SUITE.cmd`. Para repetir la fragmentación, Python 3 y Node 22: ejecutar `python auditoria/R5/coherencia_fragmentada.py` desde el proyecto en una copia separada y guardar su salida. Los resultados nuevos están en `fragmentos/`, `fragmentos-ejecucion.log`, `evaluacion-cierre.json` y `comparacion-final.json`. El generador de instalador utiliza `npm ci` con dependencias bloqueadas, no actualiza Electron. Las herramientas de fases anteriores se conservan para trazabilidad, no son el procedimiento recomendado de instalación.

