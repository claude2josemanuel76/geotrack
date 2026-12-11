# Inventario trazable de hallazgos

Base: 8df0acfdf077b2cb5ccae594b7c2f89962206f2c. Cada fila conserva su identificador histórico. Evidencia: E = ensayo aislado realizado en la auditoría (no E2E); C = revisión de código o cálculo analítico; L = limitación confirmada, no necesariamente defecto de seguridad. Las pruebas de aceptación se deben ejecutar en el repositorio real. Las prioridades son las históricas y podrán revisarse con evidencia, no por conveniencia.

| ID | Prioridad | Paquete | Evidencia | Defecto y ubicación (ruta relativa) | Prueba de aceptación |
|---|---|---|---|---|---|
| GT2-01 | P0 | 01 | C | Ruta de guardado desincronizada: electron/main.js 158–185, src/js/app.js 104–140 | Nuevo, abrir/cancelar, apertura inválida, guardar y guardar como no sobrescriben otro proyecto; probar archivos reales temporales |
| GT2-02 | P1 | 01 | C | Validación interna incompleta: core/proyecto.js 164–267, esquema.js | Tipos, listas, nulos, finitud y geometría inválidos detectados sin sustituir silenciosamente datos significativos; migraciones válidas intactas |
| GT2-03 | P2 | 07 | C | Fecha no validada: ui/informe.js 37–41; la lista ya escapa valores | Fecha válida y malformada se representan sin romper HTML; no afirmar XSS sin evidencia; cerrar sin cambio si basta el comportamiento existente |
| GT2-04 | P2 | 07 | C | Bloque largo puede desbordar página: ui/paginar.js 147 | PDF real con tabla/bloque largo: sin corte de contenido; ajustar solo si se reproduce |
| GT2-05 | P1 | 03 | C | Límites de búsqueda Bishop: core/calculo.js 517–579 | Refinamiento respeta dominio de centros y radios; ampliar y repetir si la solución toca el borde |
| GT2-06 | P0 | 03 | E | Cortante reconstruido por pendiente media: core/calculo.js 235–248, core/cortante.js 97–112 | M=500z², z=0–0,2 m: Vmáx=200 kN; VRd=170 no cumple; comprobar saltos de apoyo y mayoración |
| GT2-07 | P0 | 02 | E | Una única fase gobierna comprobaciones diferentes: core/calculo.js 1588–1692 | Dos fases con máximos distintos de M y V: ambas verificadas; no perder fase crítica |
| GT2-08 | RETIRADO | — | — | Propiedades supuestas de catálogo | No penalizar su origen; conservar el catálogo |
| GT2-09 | P1 | 03 | E | Leyes de cortante inválidas devuelven favorable: core/cortante.js 97–123 | Vacío, NaN, longitudes dispares, malla no creciente, escala no positiva o resistencia no finita no producen éxito falso; validar contrato de signos |
| GT2-10 | P0 | 02 | E | Suma Mmax+D para elegir fase: core/calculo.js 1595 | CP M150/D3, LP M140/D8: hinca necesaria no se reduce a 3 m |
| GT2-11 | P1 | 03 | E | Selección final discreta solo a flexión: core/calculo.js 1765–1798 | Candidato ligero que falla a cortante no se adopta si existe otro válido |
| GT2-12 | P0 | 03 | E | Búsqueda de D omite intervalo final: core/calculo.js 195–212 | Caso sintético con raíz 4,999 m y Dmax=5; no devolver 0,05 m; verificar residual |
| GT2-13 | P0 | 03 | E/C | Reacciones por proximidad y modelo continuo pese a perfil discreto: core/calculo.js 1800–1808 | Apoyos z=0,2 y 0,4 m conservan sus reacciones 30 y 120 kN; comprobar también reacción del perfil adoptado y fases |
| GT2-14 | P0 | 02 | C | Global solo para fase gobernante: core/calculo.js 1477–1486 | CP y LP con distinto FS; conservar menor FS fiable y estado de cada fase |
| GT2-15 | P1 | 03 | C | Apoyos desplazados a nodo cercano: core/calculo.js 265–317 | Apoyos en coordenadas reales, comprobar equilibrio y sensibilidad al mallado |
| GT2-16 | P0 | 03 | E | Muestreo de fondo omite capa fina: core/calculo.js 1077–1094 | H=5, capa cu=10 kPa de 5,15–5,25 m entre capas cu=80; considerar capa y evaluar dominio físico del mecanismo |
| GT2-17 | P1 | 03 | E | Tensiones truncadas para círculos profundos: core/calculo.js 439–490 | Un mismo círculo obtiene FS independiente del tamaño de vector suficiente; no extrapolar con tensión constante |
| GT2-18 | P1 | 03 | E | hincaHasta puede superar tope o devolver punto que falla: core/calculo.js 1452–1472, 1532–1547 | Predicado no monótono y redondeo final; verificar D<=Dmax y cumplimiento en la solución reportada |
| GT2-19 | P0 | 04 | E | Anillo mal condicionado por nodos casi coincidentes y pivotes ocultos: core/anillo.js | B=12,31; L=34,72/34,73/34,74; q=100; nB=6,nL=2,esc=3,5; sin pico espurio, equilibrio y detección de singularidad |
| GT2-20 | P1 | 04 | C | Celosía impuesta fuera del dominio de aplicación: core/foso.js, core/celosia.js | Menos de tres recuadros: no afirmar cumplimiento del método fuera de sus hipótesis; no penalizar datos de catálogo |
| GT2-21 | P1 | 04 | E | Codal con axil nulo y flexión propia excesiva favorable: core/foso.js | HEB100, 30 m, N=0; comprobar Mpp/MRd>1 y fallo; mostrar interacción real |
| GT2-22 | P0 | 02 | E | Codal no dimensionable excluido: core/codal.js 95–98 y core/calculo.js dictamen | Nivel válido + nivel sin solución: resultado global no favorable; mantener nivel en informe |
| GT2-23 | P0 | 02 | E | Viga de atado sin dimensionar excluida: core/atado.js 94–97 y dictamen | Igual que anterior, sin ocultar el nivel fallido |
| GT2-24 | P1 | 04 | C | Separación impuesta reducida silenciosamente: core/codal.js 40–41 | 8 m impuestos, máximo 6 m: conservar 8 m para verificar y señalar incumplimiento |
| GT2-25 | P0 | 04 | E | Kranz pierde situación/gF al recalcular: core/anclaje.js 416–429 | Permanente: F=1,50 y FR=1,65 en ejemplo, no cambiar a 1,20/1,45 tras alargar; comprobar llamada completa |
| GT2-26 | P0 | 04 | E | Muestreo del bulbo omite capas finas: core/anclaje.js 100–117 | Intersección exacta de estratos; capa fina de cu=10 detectada; rozamiento ponderado y criterio existente de suelo flojo |
| GT2-27 | P1 | 02 | C | Global de muro pierde situación sin círculo válido: core/muro/global.js 168–177 | Una fase resuelta y otra sin solución: informar ambas y no dar éxito global falso |
| GT2-28 | P1 | 03 | C | Dominio de Bishop en muro: core/muro/global.js | Igual que GT2-05 adaptado a muro |
| GT2-29 | P0 | 05 | E | Punzonamiento de zapata solo con máximo axil: core/zapata/calculo.js 549–568 | Axil 500/475 kN y M 0/475 kNm: segundo gobierna; repetir con excentricidad B/6 y caso integral |
| GT2-30 | P1 | 05 | C | Armado de zapata con canto útil provisional: core/zapata/calculo.js 500–547 | Barras de 16/25 mm, recomputar As, anclaje y cortante con cantos reales en ambas direcciones |
| GT2-31 | P0 | 05 | E | Cuantía mínima de cercos no exigida: core/losa/armado.js 310–345 | HA25/B400S, pilar 0,6 m, d=0,35, N=1500, Ø8, presión cero: minimoOk falso no da éxito; dimensionar mínimo |
| GT2-32 | P1 | 02 | C | Vehículo sin posición válida no entra en veredicto global: core/losa/calculo.js 781–803 | Vehículo activo sin sitio: apartado tráfico y dictamen coherentes; verificar caso de uso y geometría |
| GT2-33 | P0 | 02 | E | Carga descartada fuera de losa: core/losa/calculo.js 194–245, modelo.js | Losa 4x4 y pilar (5,2) de 1000 kN: informar que no se representa; no aprobar como si se hubiera aplicado; incluir momento sin axil |
| GT2-34 | P1 | 02 | C | Tráfico conserva máximo de reacción, no mínimo: core/losa/trafico.js 680–682 | Reacciones 150,280,-50 kN: conservar ambas extremas y señalar tracción; reproducir con modelo real |
| GT2-35 | P1 | 05 | C | Tráfico reutiliza contacto cuando cambia despegue: core/losa/trafico.js 675–725 | Comparar superposición con solución unilateral completa; recalcular posiciones relevantes si cambia el contacto y comprobar que la envolvente no omite peores |
| GT2-36 | P1 | 05 | C | Canto útil de armadura de losa con diámetro fijo: core/losa/armado.js 82–116 | Selección Ø distinta de referencia: comprobar sección real, capas superpuestas y fisuración local |
| GT2-37 | P1 | 07 | C | Informe Bishop recalcula veredicto: ui/informe.js 614, ui/muro/informe.js 385 | FS=2,10, exigido 1,80, búsqueda no fiable: memoria y dictamen coinciden |
| GT2-38 | P1 | 07 | E | Reglas de trazabilidad demasiado amplias: core/traza.js | Kranz, anclaje de armadura y tirante geotécnico reciben fórmula y referencia propias; verificar nombres reales |
| GT2-39 | P1 | 07 | E | NaN y -Infinity se muestran como +Infinity: core/formato.js 15–25 | Los tres valores se distinguen; NaN no aparece como seguridad ilimitada |
| GT2-40 | P1 | 07 | C | Memoria con datos caducados y exportación tras fallo: ui/comun.js 387–400, modulos/*.js | Cambiar dato, previsualizar, exportar; fallo de recálculo no imprime memoria incoherente; resultado válido desfavorable sí exportable |
| GT2-41 | P2 | 07 | E | Comillas sin escapar en atributo HTML: core/traza.js 81–90 | Nombre de vehículo con comillas no rompe atributo; reutilizar escape seguro |
| GT2-42 | P1 | 06 | L | Sin estimación de memoria previa: core/losa/placa.js 128, 276–364 | Calcular memoria antes de construir matrices; caso 50x50 m, 0,1 m, rechazo controlado o propuesta de malla; no provocar OOM real |
| GT2-43 | P1 | 06 | L | Límites casi coincidentes generan elementos mal condicionados: core/losa/malla.js | 4x4 m, q=100, k=20000, límites separados 0,1 mm: detección existente de singularidad preservada; prevenir solo si se demuestra beneficio sin cambiar geometría |
| GT2-44 | P1 | 03 | E | Winkler de servicio discreto pierde fAncho: core/calculo.js 1800 | H4/D5, b200 mm, s1,5 m, f=0,4; comparar 4,85 vs 14,38 mm; transmitir mj.f |
| GT2-45 | P0 | 02 | C | Situación no resuelta filtrada: core/calculo.js 1588–1625 | CP válido, LP sin equilibrio: no permitir dictamen favorable ni Dnec solo de fases válidas |
| GT2-46 | P0 | 05 | E | Límite 1,5 vRd,c omitido: core/losa/armado.js 310–345 | HA25/B500S, pilar 0,6 m, d=0,35 m, N=2600 kN, presión=100, peso=12 kPa; vEd1=1,105 >0,873 MPa, no cumple |

Las rutas core/, ui/ y modulos/ se entienden bajo src/js/. Cada archivo puede localizarse en https://github.com/claude2josemanuel76/geotrack/tree/8df0acfdf077b2cb5ccae594b7c2f89962206f2c/src/js .
