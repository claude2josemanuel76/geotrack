# Aceptación de GeoTrack 3.14.0 (Auditoría II) · 2026-12-11

Rama `auditoria2-314`, base 3.13.11 (4397f19, la versión en producción). Node 24.14.1, Electron 37.10.3, Windows 11 Pro, catálogos de fábrica (test/catalogos-prueba.mjs).

## Puerta 1 · Referencia
- La referencia es la 3.13.11 en producción, no la 3.13.7 del protocolo: es la que está instalada y de la que sale la rama. Worktree `C:\GeoTrack-base` en 4397f19.
- La batería original (`auditoria/pruebas/originales.mjs`, 15 suites) se ejecutó sobre la referencia y se conserva como base de comparación.
- Fuera de alcance, por el plan: importación geotécnica, OCR y comparación GEO5.

## Puerta 2 · Hallazgos
- Los 46 GT2 están en `RESULTADOS.md`, con entrada, resultado original, esperado y resultado corregido.
- GT2-08: retirado por decisión del usuario.
- GT2-04: no reproducido con un PDF real; cerrado sin cambio.
- GT2-10, GT2-28 y los casos normales de GT2-05: no reproducidos; quedan como pruebas de protección.
- Mejoras: M2-08 y M2-21.

## Puerta 3 · Regresión
- Hay 32 pruebas en `test/a2`. Con `A2_RAIZ=C:/GeoTrack-base` fallan todas menos GT2-06/09, que ya estaba corregido en 3.13.8–3.13.11 y se deja como protección. En la rama pasan todas.
- Regresión por paquete:
  - P02: npm test en verde y las 15 baterías idénticas a la 3.13.11.
  - P03+P04 (ce51725): igual.
- Regresión final (4b25f6a):
  - 14 baterías idénticas.
  - coherencia, 57/61: los casos 15 y 16 (pantalla de 5 m, codal a 0,5 m, agua alta) dejan de cumplir en la variante de pruebas. La causa es que la viga de atado HEB 400 no resiste el cortante: VEd 531 kN frente a Vb,Rd 503 kN, interacción 1,06 (M2-21).
  - El usuario aceptó el resultado el 2026-12-11. Esos dos casos prueban el sifonamiento y pasan a correr con el criterio de producción. El fallo en pruebas queda comprobado en `m2-21-cortante-atado.test.mjs`.
  - Con eso: coherencia 61/61 y A2 32/32.
- Ningún oráculo se ha cambiado para acomodar un parche. Los únicos cambios numéricos de la batería son los de M2-21, explicados arriba.

## Puertas 4 y 5 · Proyectos representativos y casos límite
Las 15 baterías originales y las pruebas A2 cubren:
- pantalla en voladizo, con uno y dos apoyos, perfil y tablestaca;
- foso con codales y celosías, y anclaje provisional y permanente;
- muro, zapata y losa con pilotes y tráfico;
- CP/LP, capas finas, agua, NaN y ±∞, matrices singulares (anillo), hinca agotada, apoyos próximos, cargas fuera de la losa, sin círculo válido y sin candidato.

Ningún caso sin resultado se da por favorable.

## Puerta 6 · Interfaz y exportación
- GT2-40, con DOM simulado:
  - con datos cambiados, la nota pide Calcular;
  - un recálculo fallido no imprime;
  - un resultado desfavorable válido sí se exporta.
- GT2-04: PDF real con Electron, sin cortes.
- **Pendiente de comprobar a mano en la aplicación instalada:** abrir, guardar, guardar como y cargar proyectos anteriores.

## Puerta 7 · Rendimiento
Un calentamiento y 5 ejecuciones; mediana en ms; memoria pico en MB. Cada caso se ejecuta en un proceso propio, en la misma máquina.

| caso | 3.13.11 | 3.14 | memoria | nota |
|---|---|---|---|---|
| voladizo H4 | 372 | 380 | 110 → 111 | |
| un apoyo H6 | 2120 | 2243 | 219 → 219 | |
| dos apoyos H8 | 3450 / 3571 / 3692 | 3811 / 3806 / 3728 | 288 → 290 | +1 a +10 %, dentro del ruido (mín. 3303 frente a 3446) |
| foso | 3402 | 3280 | 224 → 226 | |
| muro | 361 / 381 / 417 | 418 / 389 / 449 | 89 → 89 | +2 a +16 %, en el ruido al repetir |
| zapata | 93 | 77 | 63 → 63 | |
| losa | 262 / 303 / 302 | 320 / 300 / 277 | 198 → 194 | sin aumento al repetir |
| losa con tráfico y despegue | 70 | 690 | 99 → 120 | GT2-35: 21 posiciones recalculadas con el contacto completo; justificado y acotado (≤ 48 por vehículo) |

## Puerta 8 · Revisión
- Queda para otro técnico.
- No quedan P0 abiertos.
- Los cambios de criterio están escritos en `RESULTADOS.md`:
  - GT2-35: selección de posiciones;
  - GT2-42: límite de 1,5 GB;
  - GT2-43: cortes blandos de 5 mm;
  - M2-21: V = 0,6·q·s, solo en pruebas.
- El ELS sigue separado y no condiciona el ELU.
- No se afirma cumplimiento normativo integral.
