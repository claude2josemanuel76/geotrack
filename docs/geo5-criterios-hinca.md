# GeoTrack frente a GEO5 · Diseño de muros pantalla

Análisis de cómo calcula GEO5 (programa «Diseño de muros pantalla», versión 2026 instalada en el equipo) y en qué se separa hoy el módulo de hinca de GeoTrack. Fuentes:

- la ayuda en español de GEO5, extraída de `GEO5_ES.fhl`;
- las fórmulas de la ayuda en línea (data.fine.cz/help/geo5/en);
- el listado de GEO5 de una pantalla anclada (versión 2016) que ya se comparó el 25-10-2026.

## 1. Cómo calcula GEO5

### 1.1 Configuración «Estándar – Factor de seguridad»

Es la configuración que aparece en los listados de GEO5:

- **Presión activa:** Coulomb (ČSN 73 0037).
- **Presión pasiva:** Caquot-Kérisel (ČSN 73 0037).
- **Metodología de verificación:** factores de seguridad (ASD). Ni las cargas ni los parámetros del suelo se reducen.
- **Presión mínima de dimensionamiento:** activable. Con ella se considera Ka = 0,2 en los estratos con cohesión, de modo que la activa nunca baja del 20 % de la tensión vertical.
- **Coeficiente de reducción de la presión pasiva:** el que da el usuario (1,0 en el listado). Valores recomendados por la ayuda:
  - 0,67 reduce la deformación a la mitad, aproximadamente;
  - 0,5 equivale a cargar la estructura con la activa aumentada;
  - 0,33 equivale a cargarla con la presión en reposo (≈ 20 % de la deformación original).

### 1.2 Presiones

- **Activa, Coulomb:** σa = σz·Ka − 2·c·Kac.
  - Ka es el de Coulomb con δ (y α, β).
  - Para muro vertical y terreno horizontal, Kac = Kahc / cos δ, con Kahc = cos φ·cos δ / (1 + sen(φ + δ)).
  - Componente horizontal: σax = σa·cos δ.
  - Comprobado con el listado de 2016: estrato 2 (φ 15°, c 5, δ 15°) a 1,50 m, GEO5 da 9,15 kPa y la fórmula 9,15. GEO5 pone además un nodo en 0,61 m, que es la profundidad de presión nula con esta Kac (0,607 m); con 2c·√Ka saldría 0,678 m.
- **Pasiva, Caquot-Kérisel:**
  - σp = σz·Kp·ψ + 2·c·√(Kp·ψ), con componente horizontal σp·cos δ.
  - Kp sale de la tabla para δ = −φ. Para muro vertical y terreno horizontal: φ 10° → 1,64; 15° → 2,19; 20° → 3,01; 25° → 4,29; 30° → 6,42; 35° → 10,2; 40° → 17,5; 45° → 33,5.
  - ψ es el coeficiente de reducción por |δ| < φ (tabla de φ = 10…45° y δ/φ = 1…0). Ejemplo: φ = 30° y δ/φ = 0,6 da ψ = 0,811.
  - Con el terreno de delante inclinado (berma), Kp sube con la tabla de β.
- **Tensiones totales (sin drenaje):** σx = σz ∓ 2·cu·√(1 + au/cu). Es lo que ya hace GeoTrack.
- **Suelos cohesivos:** si la activa sale negativa, se toma cero o la presión mínima de dimensionamiento.
- **Diagrama:**
  - GEO5 calcula las presiones en nodos (contactos de estratos, fondo, nivel freático, puntos de presión nula) y las une con rectas.
  - Donde la presión mínima manda solo en parte de un estrato, la recta entre nodos queda por encima de la quebrada.
- **Agua:** presión hidrostática por delante y por detrás con la diferencia de niveles, sin flujo, si el pie está en terreno impermeable.
- **Reposo:**
  - Jáky (1 − sen φ) para granulares;
  - ν/(1 − ν) para cohesivos;
  - Schmertmann con OCR, o K0 dado.
  - Ya está en GeoTrack 3.6.0 con la ficha del suelo.

### 1.3 Profundidad y esfuerzos

- **Pantalla no anclada (tablestaca):**
  - Se busca el punto de giro que cumple: Mresistente = Mvolcador (estados límite), o Mresistente / Mvolcador = FS (factor de seguridad, con el FS que da el usuario).
  - Mresistente es el momento de la pasiva y Mvolcador el de la activa y el agua, ambos respecto de ese punto.
  - Después se alarga el pie hasta que se equilibran los cortantes («profundidad de empotramiento»).
  - La ayuda avisa de que, con FS, la distribución de esfuerzos «no es realista».
- **Pantalla anclada, empotrada en el pie:**
  - Punto de carga cero u = σa/(γ·K), siendo K el coeficiente de presión conjunta (pasiva − activa). Se supone que en u el momento también es cero.
  - Viga superior hasta u, de la que salen el anclaje F y la reacción R en u.
  - Viga inferior de longitud x con el equilibrio de momentos respecto del pie.
  - Alargamiento Δx para el equilibrio de cortantes.
- **Pantalla anclada, apoyada en el pie:**
  - M = 0 y T = 0 en el pie (soporte libre).
  - Se coloca el pie en u y se busca la longitud x que lo cumple.
- **El modelo de Winkler** (presiones dependientes del desplazamiento) es del otro programa, «Verificación de muros pantalla», que no está instalado.

## 2. Diferencias con GeoTrack (módulo de hinca, 3.6.0)

| Aspecto | GEO5 «Estándar – FS» | GeoTrack hoy | Efecto |
|---|---|---|---|
| Pasiva | Caquot-Kérisel, δ completo, ψ | Coulomb con δ ≤ φ/3 y tope 1,5·Kp de Rankine | Kp de GEO5 mayor con δ grande: menos hinca |
| Activa con cohesión | 2c·Kac (fórmula de la ayuda) | 2c·√Ka | GeoTrack descuenta algo más de cohesión |
| Componente horizontal | σ·cos δ, activa y pasiva | σ entera | GeoTrack mayora la activa un 1/cos δ (≈ 5 % con δ = 17,5°) |
| Presión mínima | Ka = 0,2 en estratos con c > 0 | 0,25·σv en estratos cohesivos | GeoTrack más exigente |
| Seguridad en voladizo | Mres/Mvol = FS del usuario; con CTE el redactor pone el FS | lo mismo, con FS = 1/0,6 = 1,67 (CTE) | Igual si se pone el mismo FS |
| Alargamiento del pie | Δx por equilibrio de cortantes | +20 % (Blum) en voladizo, +10 % con apoyos | GeoTrack suele dar más longitud |
| Pantalla anclada | viga equivalente (pie empotrado) o soporte libre (pie apoyado) | Winkler con muelles | Esfuerzos y anclajes distintos |
| Reducción de la pasiva | coeficiente del usuario | solo el FS | No hay forma de poner el de GEO5 |
| Berma delante | Kp con terreno inclinado | no se considera | GEO5 menos hinca con berma |

## 3. Lo que hace falta para igualarlo

1. **Metodología nueva en Criterios, «Como GEO5 · Estándar (factor de seguridad)».**
   - Activa de Coulomb con la Kac de GEO5 y la componente horizontal.
   - Pasiva de Caquot-Kérisel con tabla y ψ.
   - Presión mínima de dimensionamiento Ka = 0,2.
   - Coeficiente de reducción de la pasiva y FS del usuario.
   - Diagrama por nodos.
   - Alargamiento del pie por equilibrio de cortantes.
   - El CTE y los Eurocódigos siguen como están.
2. **Pantallas ancladas: pie empotrado (viga equivalente) o apoyado (soporte libre), como GEO5.** El Winkler queda para servicio y movimientos.
3. **Berma delante del muro:** Kp con terreno inclinado.
4. **Contraste:** reproducir tres o cuatro casos de GEO5 con diferencias por debajo del 1–2 %.

## 4. Estado y contraste con GEO5

**Hecho (26-10-2026).** Opción «GEO5 · Diseño de muros pantalla (factor de seguridad)» en los Criterios del módulo de hinca:

- código en `src/js/core/geo5.js`;
- pruebas en `test/geo5.test.mjs`, contra la tabla de GEO5, el listado de 2016 y Blum.

La nota de cálculo no nombra el programa. Pone las normas y los métodos con sus valores:

- teoría del factor de seguridad;
- empujes según ČSN 73 0037: Coulomb y Caquot-Kérisel;
- presión mínima de dimensionamiento;
- Blum, viga equivalente o soporte libre, según el caso;
- FS, coeficiente de reducción y tipo de pie.

**Calibrado con dos listados de GEO5 5.2020 del usuario (27-10-2026).** Las dos pantallas son de tablestaca o perfil, con δ = 0, reducción de la pasiva 0,60 y presión mínima:
- L1: puntal en el fondo con el pie articulado;
- L2: voladizo en seis estratos.

Todas las magnitudes quedan por debajo del 2 %; la mayor diferencia es el cortante del voladizo (1,3 %). Lo que se ajustó:

- **Kp de Caquot-Kérisel:** interpolación lineal entre los valores de la tabla, no logarítmica. Con φ 38,5° y δ = 0, Kp·ψ = 4,47 (grava del L2: 28,16 kPa a 0,50 m bajo el fondo).
- **Presión mínima de dimensionamiento:** 0,2·σz con la tensión del terreno sin la sobrecarga de superficie. En el L2, 0,2·28 = 5,60 kPa bajo 1,40 m de relleno con q = 10; con la sobrecarga habría salido 7,60.
- **Voladizo:** el FS de los listados es 1. Solo actúa la reducción de la pasiva: el momento en el punto de giro es nulo con la pasiva reducida.
- **Alargamiento Δx del voladizo:** contrapresión con la pasiva entera detrás menos la activa delante. En el L2, 0,28 m frente a 0,27 de GEO5; con la pasiva reducida habría salido el doble.
- **Pie articulado:** el pie baja desde u de 0,10 en 0,10 m hasta que su reacción se anula. Si ya en el primer paso el pie empuja (L1: puntal en el fondo con la pantalla en voladizo por encima), GEO5 se queda en u + 0,10 con la reacción del pie como apoyo: D = 0,41 m y Vmax = 183 kN/m.
- **Punto de carga nula u:** interpolado entre los puntos del perfil (0,31 m en el L1).
- **Valores por defecto del criterio:** FS 1,0, reducción 0,60 y presión mínima activada, los de los listados.
- **Carriles y perfiles (3.7.1):** bajo el fondo, todas las presiones por el coeficiente que GEO5 calcula para las secciones I, k = (1,5·b + 0,5)/a ≤ 1 (b > 1 m: (b + 1)/a). La fórmula sale de la ayuda de GEO5. El listado 2 es el carril de 54 kg (I 140×159) a 0,50 m, con k = 1,00. GeoTrack usaba mín(3·b, s)/s = 0,84 y pedía 8,62 m en vez de 8,16; ahora da 8,17. Con el CTE se sigue usando 3·b.
- **Voladizo integrado por trapecios (3.7.1):** punto de giro a 7,89 m como GEO5, hinca +0,3 % y cortante +0,3 %.

Sigue pendiente contrastar el pie empotrado y el agua (casos C y D1) y δ distinto de cero (casos A–D2). El kit está en `herramientas/`:

- `herramientas/contraste-geo5/casos.json`: los cinco casos (A voladizo en arena, B en suelo con cohesión y presión mínima, C con agua, D1 anclada con pie empotrado, D2 con pie apoyado), con los datos de GeoTrack y los pasos en GEO5.
- `herramientas/contraste-geo5/resultados-geo5.json`: donde se anotan los resultados de GEO5 (D, L, Mmax, Vmax, F, u y presión sobre el fondo).
- `node herramientas/contraste-geo5.mjs`: compara y escribe `docs/contraste-geo5.md`.
- `test/contraste-geo5.test.mjs`: dentro de `npm test`; cada valor de GEO5 anotado tiene que quedar a menos del 2 %.

### Pasos en GEO5

Para cada caso, en «Diseño de Muros Pantalla»:

1. **Configuración.** «Estándar - factor de seguridad»: presión activa Coulomb, pasiva Caquot-Kerisel, verificación por factores de seguridad.
2. **Suelos, Perfil, Asignar.** Con los datos del caso (δ en grados = φ·dd).
3. **Excavación.** La profundidad H.
4. **Terreno, Sobrecarga y Agua.** Terreno plano, sobrecarga de superficie de 10 kPa y el agua del caso.
5. **Anclajes.** Solo D1 y D2: a 1 m, horizontal, espaciado 1 m.
6. **Análisis.** Tipo de muro, FS (voladizo), reducción de la pasiva, presión mínima y tipo de pie (ancladas).
7. **Resultados.** Anotar la profundidad requerida, la longitud, Mmax, Vmax, la fuerza de anclaje, u y la presión total justo encima del fondo; copiar la tabla de distribución de presiones.

### Qué se puede ajustar si sale más de un 2 %

- **Alargamiento del pie (Δx).**
  - Hoy se integra la contrapresión, pasiva detrás/FS − activa delante − agua, hasta la contrafuerza.
  - Alternativas: rectángulo con la contrapresión del punto de giro; sin dividir por FS; 1,2·x.
- **Interpolación de Kp de Caquot-Kérisel entre valores de φ.** Lineal, comprobada con los listados.
- **Diagrama por nodos.** GEO5 une con rectas los valores en contactos, fondo, agua y puntos de presión nula.
- **Presión mínima.** Si se aplica sobre σz total o efectiva, y si va con o sin cos δ.
- **El 2 % del estrato 1 del listado de 2016.**
