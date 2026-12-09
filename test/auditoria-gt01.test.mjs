/* Auditoría · GT-01 · Contacto de la zapata con despegue (flexión biaxial).
   El reparto de tensiones σ = máx(a + b·x + c·y, 0) tiene que equilibrar N, N·ex y
   N·ey. Aquí se integra aparte, con una cuadrícula fina e independiente de la del
   programa: tolerancia 1 % en la fuerza y en los momentos, también con la carga
   cerca de la esquina. Además, el resultado tiene que declarar si ha convergido,
   ser simétrico y, sin despegue, coincidir con la fórmula de Navier. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { contacto, calcularZapata } from '../src/js/core/zapata/calculo.js';
import { modeloPorDefecto as zapataPorDefecto } from '../src/js/core/zapata/modelo.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };

const B = 2, L = 3, N = 1000;
const integra = (c, n = 1000) => {
  let F = 0, X = 0, Y = 0;
  const dA = B * L / (n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = -B / 2 + (i + 0.5) * B / n, y = -L / 2 + (j + 0.5) * L / n;
    const q = c.sigma(x, y) * dA;
    F += q; X += q * x; Y += q * y;
  }
  return { F, X, Y };
};

const casos = [[0, 0], [0.2, 0], [0, 0.3], [0.45, 0.3], [0.7, 0.9], [0.9, 1.2], [0.95, 1.4], [0.96, 1.44], [0.97, 1.45], [0.99, 0.2]];
for (const [ex, ey] of casos) {
  const c = contacto(N, ex, ey, B, L);
  if (!c.ok) { ok(false, `ex ${ex}, ey ${ey}: no resuelve`); continue; }
  const r = integra(c);
  const err = Math.max(Math.abs(r.F - N) / N, Math.abs(r.X - N * ex) / (N * B / 2), Math.abs(r.Y - N * ey) / (N * L / 2));
  ok(err <= 0.01, `ex ${ex}, ey ${ey}: error de equilibrio ${(100 * err).toFixed(2)} %`);
  ok(c.convergido === true, `ex ${ex}, ey ${ey}: el resultado tiene que declarar que ha convergido`);
  ok(typeof c.residuo === 'number' && c.residuo < 1e-6, `ex ${ex}, ey ${ey}: residuo de equilibrio del propio cálculo ${c.residuo}`);
  console.log(`ex ${ex} ey ${ey} → σmáx ${c.smax.toFixed(1)} kPa · contacto ${(100 * c.contacto).toFixed(1)} % · error ${(100 * err).toFixed(3)} %`);
}

/* simetría: (ex, ey) y (−ex, −ey) dan el mismo σmáx y la misma área comprimida */
for (const [ex, ey] of [[0.45, 0.3], [0.9, 1.2]]) {
  const a = contacto(N, ex, ey, B, L), b = contacto(N, -ex, -ey, B, L), c = contacto(N, -ex, ey, B, L);
  ok(Math.abs(a.smax - b.smax) / a.smax < 1e-6 && Math.abs(a.smax - c.smax) / a.smax < 1e-6
     && Math.abs(a.contacto - b.contacto) < 1e-6, `simetría con ex ${ex}, ey ${ey}: ${a.smax}, ${b.smax}, ${c.smax}`);
}

/* sin despegue: la fórmula de Navier, exacta */
{
  const ex = 0.1, ey = 0.15, c = contacto(N, ex, ey, B, L);
  const nav = N / (B * L) * (1 + 6 * ex / B + 6 * ey / L);
  ok(Math.abs(c.smax - nav) < 1e-9, `núcleo central: σmáx ${c.smax} frente a Navier ${nav}`);
}

/* resultante fuera de la base: no hay equilibrio posible */
ok(!contacto(N, 1.0, 0, B, L).ok && !contacto(N, 0.5, 1.5, B, L).ok, 'resultante en el borde o fuera: no resuelve');

/* el armado no aparta en silencio un caso sin contacto resuelto */
{
  const m = zapataPorDefecto();
  const R0 = calcularZapata(m);
  ok(R0.ok, 'control: la zapata por defecto cumple');
  m.cargas.casos = [m.cargas.casos[0], { ...m.cargas.casos[0], n: 'Excéntrico', MxG: 1e5, MyG: 1e5 }];
  const R1 = calcularZapata(m);
  ok(!R1.ok, 'con un caso cuya resultante sale de la base, la zapata no puede cumplir');
  console.log('zapata con un caso fuera de la base →', R1.ok ? 'cumple' : 'no cumple', '·', (R1.avisos || []).slice(0, 1).join(''));
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
