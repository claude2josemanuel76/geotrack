# R25 · GT-25 · Esquema de proyecto

- **Defecto (rojo.log, 14/57):** los archivos mal formados entraban en las migraciones.
  - `null` → TypeError.
  - Una lista o un número se migraba como si fuera un proyecto.
  - Un esquema en texto («abc») se saltaba las migraciones.
  - Una sección en texto se esparcía carácter a carácter.
  - Un proyecto de otro módulo entraba en el que no era.
- **Cambio:** nuevo `core/esquema.js`.
  - `validarProyecto(p, {modulo, ESQUEMA, secciones, listas})` se ejecuta al principio de las cuatro funciones migrar. Exige:
    - un objeto;
    - un módulo conocido y el que corresponde;
    - un esquema entero ≥ 1 y no futuro;
    - secciones que sean objetos;
    - estratos que sean una lista.
  - `leerProyecto(texto)` lo usa `app.js` al abrir: da un JSON roto, null o una lista como error claro.
- **Verde (verde.log, 60/60):** 15 casos en cada uno de los 4 módulos, y además leerProyecto.
- **Proyectos reales:** los 50 .hinca encontrados en Documentos, Escritorio, H:\HINCA SUITE y la carpeta temporal de la sesión siguen abriéndose. Solo se leyeron, no se copió ninguno.
- **15 baterías:** idénticas a R23 (R24 no cambiaba `src`).
