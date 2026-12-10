# R16 · GT-14 · Búsqueda de Bishop limitada

- **Defecto (rojo.log, 3/9):**
  - La malla de centros y radios era fija y no estaba documentada.
  - Un pésimo en el borde de la zona explorada se daba por bueno.
  - No se decía que solo hay mecanismos circulares.
- **Cambio:**
  - `DOMINIO_GLOBAL` (pantalla) y `DOMINIO_GLOBAL_MURO` (muro) declaran el dominio:
    - centros: pantalla ±9·H/4 cada H/4; muro de −6·Ht/4 a +12·Ht/4 cada Ht/4;
    - alturas: pantalla de H/5 a 13·H/5; muro hasta 10·Ht/4 sobre la zapata;
    - radios: pantalla, del tangente a la punta a +30 %; muro, del mínimo que abarca la zapata a +5·Ht/4.
  - Tras el afinado, si el pésimo cae a menos de medio paso del borde, el dominio se amplía ×2 y luego ×4.
  - Si sigue en el borde, la línea queda «No fiable… sigue en el borde» (no resuelta) y `globalLlega` no la acepta.
  - El dictamen de la pantalla escribe el dominio, las ampliaciones y la hipótesis (solo círculos de Bishop bajo la punta; no se buscan mecanismos no circulares).
  - Opción `resolucion` para afinar la malla en las pruebas.
- **Verde (verde.log, 9/9):**
  - Pantalla por defecto: FS 3,5649 igual con doble resolución y con doble dominio.
  - Con un dominio forzado a 1/4, el borde se detecta (no fiable); ampliando se llega al mismo mínimo.
  - Muro: FS 2,2379 estable con doble dominio y borde detectado.
- **15 baterías:** idénticas a R15. En los casos de las baterías el pésimo nunca está en el borde.
