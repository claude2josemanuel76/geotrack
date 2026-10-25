# Auditoría de cálculo · HINCA Suite 3.0.0

Fecha: 25 de octubre de 2026. Alcance: el motor de cálculo de los dos módulos desarrollados (hinca de muros pantalla y muros de hormigón en voladizo). No se revisan la interfaz ni el lector de estudios geotécnicos.

## Método

1. Lectura completa del código de cálculo:
   - Hinca: `calculo.js`, `anclaje.js`, `codal.js`, `atado.js` y `foso.js`.
   - Muros: `core/muro/*`.
2. Contraste de coeficientes y fórmulas con el texto oficial:
   - CTE DB SE-C: tabla 2.1, apartado 6.3.2.2 y anejo F.
   - UNE-EN 1997-1: anejo A.
3. Verificación numérica independiente: cada magnitud se recalcula con fórmulas escritas aparte, sin usar funciones del motor (`scratchpad/auditoria/hinca.mjs` y `muro.mjs`).

Tolerancia: 1 %. Las diferencias menores salen del paso de integración (2 cm).

## Módulo 1 · Hinca de muros pantalla

### Verificaciones que cumplen

| Comprobación | Motor | Independiente | Dif. |
|---|---|---|---|
| Ka Coulomb (φ 25–40°, δ = φ/2) | 0,367 · 0,301 · 0,246 · 0,199 | iguales | 0,00 % |
| Kp Coulomb, δ ≤ φ/3, tope 1,5·KpR (φ 30°) | 4,143 | 4,143 | 0,00 % |
| Ka con talud β 20° (Müller-Breslau, tabla 0,441) | 0,441 | 0,441 | 0,07 % |
| Voladizo en arena: D₀ por momentos en la punta | 3,925 m | 3,925 m | 0,00 % |
| Voladizo: D = 1,2·D₀ (Blum) | 4,710 m | 4,710 m | 0,00 % |
| Voladizo: momento máximo | 136,37 kN·m/m | 136,37 kN·m/m | 0,00 % |
| Anclada a 1 m: D₀ por momentos en el apoyo | 2,450 m | 2,468 m | 0,7 % (paso de 2 cm) |
| Winkler: cortante y momento en la punta | 0,000 · 0,000 | 0 | equilibrio exacto |
| Bishop: un círculo bajo la punta | 3,076 | 3,077 | 0,04 % |
| Sifonamiento (CTE 6.15, icr/i) | 6,972 | 6,972 | 0,00 % |
| Bloque de Kranz (equilibrio de fuerzas) | fórmula deducida a mano | coincide | — |
| Tirante: corte con la cuña activa, bulbo, tendón | fórmulas revisadas | correctas | — |
| Anillo del foso: momento en esquina q(a³+b³)/12(a+b) | reparto de momentos | exacto | — |
| Codales: pandeo curva c (EN 1993-1-1) | fórmulas revisadas | correctas | — |

Los coeficientes del CTE coinciden con su tabla 2.1:
- 0,6 sobre el pasivo (0,8 en situación extraordinaria);
- global 1,8;
- fondo 2,5 o 2,0;
- sifonamiento 2,0.

### Hallazgos

**H1 · Importante · EN 1997, enfoques 2 y 1-1: global y fondo sin margen.**
- Con esos enfoques φ′ y cu no se minoran (juego M1) y se exige FS ≥ 1,0 sin mayorar acciones. No queda ningún margen de seguridad.
- Lo que pide el anejo A de UNE-EN 1997-1 para el enfoque 2:
  - global: γG·γR;e = 1,35·1,1 ≈ 1,49;
  - fondo, como hundimiento: γG·γR;v = 1,35·1,4 ≈ 1,89.
- El enfoque 1 completo está bien, porque comprueba también la combinación 2 con M2. El problema aparece al elegir la 1-1 suelta.
- Con el CTE no afecta.

**H2 · Moderado · Fondo de excavación con el peso natural bajo el agua.**
- El CTE (6.14) pide la tensión vertical total en el fondo. El motor suma las tierras con γ natural aunque estén bajo el nivel freático.
- En el caso de prueba (arcilla, agua a 1 m) el FS sale 1,65 en lugar de 1,53: un 7,7 % optimista.
- Corrección: usar la tensión total que el motor ya calcula para los empujes.

**H3 · Observación, del lado seguro · Reacción del codal o tirante.**
- Se toma la mayor entre la del modelo de Winkler y la de áreas tributarias.
- Con un solo apoyo, las áreas tributarias cargan en él todo el empuje hasta el fondo. En el caso de prueba: 98 kN/m frente a los 58,5 del equilibrio con apoyo libre (Winkler da 58,6).
- Es seguro pero caro. Las áreas tributarias tienen sentido en excavaciones con varios niveles de codales.

**H4 · Observación · Filtración bajo el fondo.**
- El pasivo se calcula con presiones hidrostáticas, sin la reducción de σ′v que produce el flujo ascendente. La filtración solo se controla con la comprobación de sifonamiento.
- En parte se compensa: la presión neta de agua se mantiene constante hasta la punta en lugar de anularse allí.

**H5 · Menores.**
- El codal se comprueba a pandeo sin la flexión por peso propio.
- La viga de coronación del foso no se comprueba a pandeo bajo su axil.
- En los topes de Winkler a corto plazo falta el factor de adherencia √(1+α) que sí llevan el activo y el pasivo.

## Módulo 2 · Muros de hormigón en voladizo

### Verificaciones que cumplen

Muro de referencia resuelto a mano:
- Geometría: muro en T, H 4 m, alzado de 0,30 a 0,40 m, B 3,0 m, puntera 0,8 m, zapata 0,5 m, 0,6 m de tierras delante.
- Terreno y cargas: arena φ 30°, γ 18 kN/m³, q 10 kPa, sin agua.
- Material: HA-30, B500S, XC2.

| Comprobación | Motor | A mano | Dif. |
|---|---|---|---|
| Empuje del terreno (½·Ka·γ·4,5²) | 60,75 kN/m | 60,75 kN/m | 0,00 % |
| Empuje de la sobrecarga | 14,98 kN/m | 15,00 kN/m | 0,11 % |
| Pesos y brazos (alzado, zapata, tierras de talón y puntera) | — | — | 0,00 % |
| Vuelco | 2,967 | 2,965 | 0,06 % |
| Deslizamiento | 1,036 | 1,035 | 0,02 % |
| Excentricidad (sin el peso de q, la que manda) | 0,355 m | 0,355 m | 0,09 % |
| σmáx | 122,2 kPa | 122,2 kPa | 0,04 % |
| Hundimiento (CTE anejo F, el peor de los dos casos) | 2,557 | 2,556 | 0,06 % |
| Alzado: Md, Vd y Mqp en el arranque | 126,2 · 84,75 · 71,96 | 126,4 · 84,8 · 72,0 | ≤ 0,16 % |
| Alzado: armadura por flexión | 859,6 mm²/m | 859,6 mm²/m | 0,00 % |
| Alzado: abertura de fisura (EC2 7.3.4) | 0,295 mm | 0,295 mm | 0,00 % |
| Zapata: Md de la puntera | 46,04 kN·m/m | 46,08 kN·m/m | 0,08 % |
| Zapata: Md del talón (manda sin el peso de q) | 98,30 kN·m/m | 98,44 kN·m/m | 0,14 % |
| Estabilidad global (búsqueda Bishop propia) | 1,912 | 1,927 | 0,76 % |

También se han revisado y son correctas las fórmulas de sección:
- flexión con el bloque rectangular;
- mínimas mecánica y geométrica;
- cortante con la vmín del anejo español;
- anclaje y solape.

Los factores Nq, Nc, Nγ y los de inclinación coinciden con el anejo F del CTE.

### Hallazgos

**H6 · Importante · Hundimiento sin drenaje con agua: en tensiones totales.**
- El CTE (F.1.1.2.3) pide la sobrecarga q₀ total. La tensión aplicada también debe ser total, sin restar la subpresión.
- El motor mezcla q₀ efectiva con la carga neta de subpresión.
- En un muro sobre arcilla con el agua en superficie, el FS a corto plazo sale 3,94 en lugar de 3,06: un 29 % optimista.

**H7 · Decisión · Coeficiente de las acciones en el armado.**
- La tabla 2.1 del CTE da γE = 1,6 para la capacidad estructural de elementos de hormigón (1,8 con control de ejecución reducido).
- El módulo usa 1,35·G + 1,5·Q, del Código Estructural.
- El CTE remite a la antigua EHE. En muros dominados por el empuje de tierras, seguir el CTE al pie de la letra sube el armado en torno a un 18 %.

**H8 · Menor · Peso específico bajo la base.**
- Con el nivel freático entre la base y B* por debajo, el CTE (F.16) pide interpolar entre γ y γ′. El motor toma γ.

**H9 · Menor · Factores de profundidad.**
- El CTE no los admite con D < 2 m y limita D ≤ 2B*. El motor los aplica si se marca la casilla, sea cual sea D. La casilla está desmarcada por defecto.
- Con ellos, el dc drenado debería ser el de la figura F.2: 1 + 0,34·arctg(D/B*).

## Correcciones aplicadas para la 3.0.1

Decididas por el usuario el 25 de octubre de 2026.

- **H2:** el fondo de excavación usa la tensión vertical total del diagrama de empujes.
- **H5:**
  - el codal descuenta la flexión de su peso propio: Nb,Rd·(1 − M/MRd);
  - la viga de coronación del foso se comprueba con N/(χ·A) en el plano del anillo;
  - los topes de Winkler a corto plazo llevan √(1+α).
- **H6:** el hundimiento sin drenaje se calcula en tensiones totales.
- **H7:** el coeficiente del armado se elige en Criterios. Por defecto γE = 1,6 (CTE); también 1,8 (control reducido) o 1,35·G + 1,5·Q (Código Estructural).
- **H8:** el peso específico bajo la base se interpola según F.16.
- **H9:** los factores de profundidad solo se aplican con D ≥ 2 m y D ≤ 2B*, con dc de la figura F.2.
- **Además:** la cuantía máxima con que el dimensionado automático acepta un espesor de alzado pasa a ser un criterio, con 0,6 % por defecto (antes, 1 % fijo). Con γE = 1,6, el 1 % dejaba alzados de 30 cm con Ø25 en muros de 4,5 m; ahora salen espesores del orden de H/12.
- **No se cambian:**
  - H1, enfoques de EN 1997: no se usan;
  - H3, reacción del apoyo único: se mantiene el criterio del lado seguro.

Las comprobaciones de esta auditoría quedan en `test/auditoria.test.mjs` y corren con `npm test`.

## Conclusión

Los dos motores reproducen los cálculos de referencia con diferencias por debajo del 1 %. Los hallazgos son de criterio normativo, no de aritmética:

- **Afectan a la seguridad:**
  - H1: solo con EN 1997, enfoques 2 o 1-1.
  - H2: fondo con agua.
  - H6: muro sobre arcilla con agua, a corto plazo.
- **Son decisiones de proyecto:** H3 y H7.
- **Son menores:** H5, H8 y H9.
