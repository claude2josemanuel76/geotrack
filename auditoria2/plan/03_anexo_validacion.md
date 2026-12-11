# Anexo de validación matemática

## Ensayos ejecutados y resultados positivos
| Familia | Combinaciones | Resultado |
|---|---:|---|
| Medición perfiles/carriles | 192 | 192 correctos |
| Medición tablestacas | 192 | 192 correctos |
| FEM placa uniforme Winkler | 3 | 3 correctos |
| Rankine granular horizontal | 45 | 45 correctos |
| Total | 432 | 432 correctos |

Medición: B=[0,3;1;2,1;5;8;12,31] m, L=[0,8;2;5,1;34,73] m, s=[0,3;0,7;1,2;2,5] m o b=[400;600;700;750] mm; recinto cerrado y tramo abierto. Perfiles: cerrado n=2ceil(B/s)+2ceil(L/s); abierto ceil(L/s)+1. Tablestacas: cerrado n=2ceil(B/b)+2ceil(L/b)+4 (hipótesis de esquinas del programa); abierto ceil(L/b). Masa n·Le·kgm. Tolerancia de recuento en el borde 1e-9 usada por el programa. No valida mediciones de hormigón ni auxiliares.

Placa 4x4 m, q=100 kPa, C1=20000 kN/m³, C2=0, D=100000 kN·m, nu=0,2, sin tracción. Mallas 1, 0,5 y 0,25 m: 25, 81 y 289 nodos. Asiento analítico y obtenido 5 mm; carga y reacción 1600 kN. Error máximo relativo observado 3,92e-11 (3,92e-9 %).

Rankine: phi=[20,25,30,35,40] grados; H=[2,4,6] m; q=[0,10,30] kPa; gamma=18 kN/m³, terreno horizontal seco, c=0, delta=0. Ka=(1-sin(phi))/(1+sin(phi)); Ea=Ka*(gamma*H²/2+q*H). Error absoluto máximo del empuje integrado por trapecios 1,99e-13 kN/m; presión 1,14e-13 kPa. No valida Coulomb con rozamiento, estratigrafía ni agua.

## Ensayos adversos prioritarios
- Cortante: M=500z², z = 0; 0,1; 0,2 m. Ms=0;5;20 kNm/m. Pendiente máxima analítica 200 frente a 150 recuperado con diferencias. VRd=170: debe fallar. Incluir pruebas de signos y saltos; la entrada debe tener contrato explícito.
- Anillo: B12,31 m; L34,72/34,73/34,74 m; q100 kN/m; 6 y 2 codales por dirección; escuadras a 3,5 m. Original Mmáx 174,97 / 6,01e31 / 175,19 kNm. Variante experimental de mallado por vanos: 175,08 kNm en el centro. No constituye un parche integrado.
- Fondo: capa cu=10 kPa entre 5,15–5,25 m, adyacentes cu=80 kPa, H=5 m, tensión de referencia 100 kPa; FS del modelo original 4,112 y evaluando la capa 0,514. Validar pertinencia física del mecanismo además de no omitir estratos.
- Anclaje: conservar situación y coeficientes del caso permanente durante Kranz; ejemplo original de llamada aislada, PN constante, Pd 346,41→277,13 kN, bulbo 6,06→4,26 m. Confirmar extremo a extremo.
- Punzonamiento zapata: B=L=3 m, d=0,25 m, pilar 0,4 m, HA25, rho=0,003, dos casos 500 kN con M=0 y 475 kN con M=475 kNm. vEd=0,391/0,828; vRd=0,652 MPa. Caso adicional con e=B/6: N600/594, M0/297 kNm, vEd 0,469/0,657 MPa. Ensayos aislados, no demuestran aprobación geotécnica completa.
- Punzonamiento losa: GT2-31 y 46 según inventario; verificar cuantía mínima, límite 1,5 vRd,c, resistencia de cara, distribución y existencia de perímetro exterior. Código Estructural anejo 19 6.4.5 y 9.4.3.
- Winkler discreto: H4, D5, q10, phi32, gamma18, kh10000, z apoyo1 m y k100000, EI=2,1*20000/1,5. f=1 y f=0,4 dan 4,85 y 14,38 mm de máximo, ambos convergentes.
- Losa mal condicionada: 4x4, malla0,5, límites x=2 y x=2+delta. Delta 0,1 mm: error 1,084 %, singular; delta 0,01 mm: 94,308 %, singular. El detector actual funciona: conservarlo.

## Pendiente
Convertir casos en pruebas automatizadas dentro del repositorio, añadir oráculos de equilibrio de fuerza y momento independientes, estudiar sensibilidad y casos integrales válidos de cada módulo. Los 432 ensayos positivos son un recuento de baterías ejecutadas, no un resultado de aceptación del futuro parche ni de todas las funciones. No se aportan logs completos o archivos de prueba de las ejecuciones en V8; reproducirlos según parámetros y código fijado.
