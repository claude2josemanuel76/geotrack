# GeoTrack 3.15.1 · Auditoría VII · resultados

Auditoría VII sobre la 3.15.0 (commit 9e68243), del 14 de diciembre de 2026. La corrección está en la rama `auditoria7`.

Los casos son los proyectos sintéticos de la auditoría, de L1 a L5, siempre en parejas de G sola y G+Q. Están copiados en `test/a7/casos` y no contienen datos de obra.

Cada cambio tiene su prueba en `test/a7/losas-variable-favorable.test.mjs`:
- en la 3.15.0 da **14/29** (con `A2_RAIZ=<copia 9e68243>`);
- en la rama da **29/29**.

## Criterio común

Según el DB SE (4.2.2), una acción variable favorable puede faltar, es decir, γQ = 0. Por eso la losa se resuelve también con G sola:
- con γG para el ELU estructural (`CGu`);
- con 1 para el terreno y el servicio (`CG`, que ya existía para el hundimiento).

Cada comprobación toma el peor de los dos estados. Si no hay acción variable, no se calcula nada nuevo.

## Hallazgos

| ID | Prioridad | Qué pasaba | Corrección | Cierre |
|---|---|---|---|---|
| VII-01 | P0 | Armado, cortante y punzonamiento solo con G+Q: con una Q favorable de −400 kN, la losa se armaba y comprobaba con 960 kN en lugar de 1.600 | Envolvente de G+Q y de γG·G en Wood-Armer (armado), cortante fuera de los pilares, punzonamiento de pilares, recrecidos y pilotes (cada uno con su axil y su presión) y reacciones de cálculo de los pilotes | L1_1000: VEd 1.600 kN, vEd 1,1641 MPa, uso a cortante 1,5497; no cumple por cortante ni por punzonamiento, con G+Q igual que con G |
| VII-02 | P0 | Deslizamiento con G usando la fracción de terreno de G+Q (902,72 kN) | La normal de cada combinación sale de su propio reparto con los pilotes | L2_280 y L2_-280: N = 798,23 kN y FS 1,40587; no cumple |
| VII-03 | P0 | Tensión media solo con G+Q (una succión variable la rebajaba) | Media de cada estado con su resultante; se guarda y se escribe la que manda | L3_105: 115 kPa con G frente a 105; no cumple |
| VII-04 | P1 | Carga del pilote en servicio solo con G+Q | Reacción mayor entre G+Q y G (también la mínima); se dice cuál manda | L4_450: 484,84 kN > 450; aviso de servicio y la losa sigue cumpliendo |
| VII-05 | P1 | El par con que se reparte el momento de un pilar contaba como levantamiento | La carga ascendente se calcula con el axil de cada pilar (la resultante de sus puntos) y con las cargas repartidas y lineales; el momento sigue actuando en el contacto, el despegue y el armado | L5_0.4 y L5_0.8: sin subpresión ficticia; con una succión real de −6 kPa, Q↑ = 120 kN |

En servicio, el mapa de presión máxima y el asiento máximo pasan a ser la envolvente de G+Q y G. La fisuración se comprueba también con la casi permanente sin la variable.

## Reservas de criterio

- **V09** (sin cambio de criterio). La nota dice ahora que el 1/0,6 en un voladizo en situación extraordinaria es un criterio adoptado y no una prescripción de la tabla 2.1, y que su aplicabilidad la justifica el técnico responsable.
- **V11** (sin cambio de criterio). La nota del criterio de corto plazo ya estaba en el motor, pero no salía en las notas de losa y zapata. Ahora las dos tienen un apartado «Criterios de las comprobaciones» con la nota de cada comprobación.
- **V12** (sin cambio de criterio). El límite del gradiente medio se declara con cualquier contraste de permeabilidad, y no solo por encima de 10. La nota da el contraste y deja la conclusión local pendiente de un cálculo hidráulico aparte.

  Con una capa de 0,20 m y contrastes 1, 8 y 20, el aviso sale en 8 y 20. Con contraste 8, el ensayo 1D de la auditoría da un FS local de 0,60. El prisma sigue siendo el criterio, por decisión del usuario.

## Pruebas

**Aceptación de la Auditoría VII** (`pruebas/limites.mjs` y `aceptacion_limites.mjs`):
- VII-01 a VII-05 pasan.
- Las series B1 a B5 quedan sin divergencias; en la 3.15.0 tenían 5, 7, 3, 5 y 6.

**Testigos favorables sin cambios:**
- B2_240–260;
- B3_115–120;
- B5_0.5–0.8, que siguen cumpliendo; B5_0.3 y B5_0.4 pasan a cumplir, porque ya no hay subpresión ficticia.

**Auditorías anteriores**, sobre esta rama:
- V: 12/12;
- VI: 8/8;
- cruce: 11/11.

**Otras series de la Auditoría VII:**
- Tirantes: 1.440 casos, 922 aceptados y 0 déficits, igual que en la evidencia.
- Tráfico con agua y punzonamiento con el canto real: idénticos a la evidencia.
- Modos de cálculo y acero fijo: con G+Q dan ahora NO CUMPLE, igual que con G sola, con las tres mallas y los modos cte, ce y cteReducido.

## Pendiente fuera del código

Según el plan 5.4–5.5, queda comprobar en el ejecutable instalado:
- el guardado A/B, la reapertura y la exportación;
- el SHA-256 del instalador.

`npm test` se ejecuta en Windows con el Electron real e incluye las pruebas `.cjs` de guardado (GT3-07).
