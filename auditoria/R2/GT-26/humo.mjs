/* Humo: la figura de Bishop y el apartado de la nota con un círculo de colapso y uno «alto». */
import { cargarFabrica } from '../../../test/catalogos-prueba.mjs';
cargarFabrica();
const { modeloPorDefecto } = await import('../../../src/js/core/proyecto.js');
const { calcular, estabilidadGlobal } = await import('../../../src/js/core/calculo.js');
const { circuloPantalla } = await import('../../../src/js/ui/circulo.js');
const Muro = await import('../../../src/js/core/muro/modelo.js');
const { calcularMuro } = await import('../../../src/js/core/muro/calculo.js');
const m = modeloPorDefecto(); const R = calcular(m);
for (const [n, f] of [['colapso', e => ({ ...e, phi: 0.5, c: 0, cu: 0 })], ['alto', e => ({ ...e, phi: 45, c: 500, cu: 1000 })]]) {
  const g = estabilidadGlobal(R.inp, R.estratos.map(f), R.gob.P, R.D);
  const svg = circuloPantalla(m, { ...R, glob: g }, { alto: 500 });
  console.log(n, 'figura:', (svg.match(/Bishop · [^<(]*/) || ['—'])[0]);
}
for (const [n, f] of [['colapso', e => ({ ...e, phi: 0.5, c: 0, cu: 0 })], ['alto', e => ({ ...e, phi: 45, c: 500, cu: 1000 })]]) {
  const mm = Muro.modeloPorDefecto(); mm.geom.modo = 'manual'; mm.estratos = mm.estratos.map(f);
  const RM = calcularMuro(mm);
  console.log('muro', n, RM.comp.find(x => /global/i.test(x.c)).v);
}
