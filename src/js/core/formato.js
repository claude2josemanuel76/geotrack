/* ============================================================
   HINCA Suite · Cifras de las comprobaciones
   ------------------------------------------------------------
   El número escrito no puede contradecir el veredicto: un FS de
   1,4988 frente a 1,50 exigido no puede escribirse «1,50» y decir
   «No cumple». Lo que tiene que ser ≥ (factores de seguridad,
   resistencias, límites) se escribe truncado; lo que tiene que
   ser ≤ (esfuerzos, asientos, desplazamientos), redondeado hacia
   arriba. Es el criterio conservador de las memorias de cálculo.
   ============================================================ */

const txt = (x, d) => x.toFixed(d).replace('.', ',');

/** GT2-39: un valor que no es un número finito se escribe por lo que es: «∞» solo el +∞ (una
    seguridad ilimitada), «−∞» el −∞ y «—» lo que no se ha podido calcular (NaN, vacío). */
export function noFinito(x) {
  if (x === Infinity) return '∞';
  if (x === -Infinity) return '−∞';
  return '—';
}

/** Truncado a d decimales: para lo que se compara con «≥». */
export function abajo(x, d = 2) {
  if (typeof x !== 'number' || !isFinite(x)) return noFinito(x);
  const k = 10 ** d;
  return txt(Math.floor(x * k + 1e-6) / k, d);
}

/** Redondeado hacia arriba a d decimales: para lo que se compara con «≤». */
export function arriba(x, d = 2) {
  if (typeof x !== 'number' || !isFinite(x)) return noFinito(x);
  const k = 10 ** d;
  return txt(Math.ceil(x * k - 1e-6) / k, d);
}

const num = t => (t === '∞' ? Infinity : t === '−∞' ? -Infinity : t === '—' ? NaN : +t.replace(',', '.'));

/** Las dos cifras de una comprobación s ≤ r (esfuerzo frente a resistencia, valor frente a
    límite), escritas juntas. Primero con el criterio conservador: s hacia arriba y r hacia
    abajo. Si así se cruzan (246,25 frente a 246,28 se escribiría «246,3 frente a 246,2»),
    se añaden decimales hasta que lo escrito diga lo mismo que el veredicto. Si los números
    son prácticamente iguales, se redondean los dos igual. Devuelve [s, r]. */
export function pareja(s, r, ok = s <= r, d = 2) {
  if (!isFinite(s) || !isFinite(r)) return [arriba(s, d), abajo(r, d)];
  /* no cumple por otra razón, con s ≤ r: los números, tal cual */
  if (!ok && s <= r) return [txt(s, d), txt(r, d)];
  for (let k = d; k <= d + 2; k++) {
    const ts = arriba(s, k), tr = abajo(r, k);
    if (ok ? num(ts) <= num(tr) : num(ts) > num(tr)) return [ts, tr];
  }
  const tr = txt(r, d);
  return [ok && s > r ? tr : txt(s, d), tr];
}

/** Lo mismo para una comprobación a ≥ b (un factor de seguridad frente al exigido, una
    resistencia frente a lo pedido): a hacia abajo y b hacia arriba. Devuelve [a, b]. */
export function minimo(a, b, ok = a >= b, d = 2) {
  const [tb, ta] = pareja(b, a, ok, d);
  return [ta, tb];
}

/**
 * GT2-37: el veredicto escrito de una comprobación, tomado de su línea del dictamen (nunca
 * recalculado en el informe): «cumple», «NO CUMPLE» o «NO VERIFICABLE» si no está resuelta.
 */
export function veredictoLinea(l) {
  if (!l) return 'NO VERIFICABLE';
  if (l.noResuelto) return 'NO VERIFICABLE';
  return l.ok ? 'cumple' : 'NO CUMPLE';
}

/**
 * FS de un círculo de Bishop para escribirlo (GT-26): fuera del intervalo de la
 * iteración no hay FS convergido y se escribe la cota, no una cifra.
 */
export function textoFS(c) {
  if (c && c.acotado === 'colapso') return 'FS < 0,05';
  if (c && c.acotado === 'alto') return 'FS > ' + (c.cota || 25);
  return 'FS = ' + abajo(c.FS);
}
