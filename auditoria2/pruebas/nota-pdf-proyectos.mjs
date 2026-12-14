const r = 'file:///C:/GeoTrack-3d/src/js/';
const fs = await import('node:fs'); const dir = process.argv[2];
const { cargarFabrica } = await import('file:///C:/GeoTrack-3d/test/catalogos-prueba.mjs'); cargarFabrica();
const P = await import(r + 'core/proyecto.js');
const sal = (n, mod, m) => fs.writeFileSync(dir + '/' + n + '.hinca', JSON.stringify({ ...m, modulo: mod }, null, 1));
let m = P.modeloPorDefecto(); m.tipo = 'pantalla'; sal('pantalla', 'hinca', m);
m = P.modeloPorDefecto(); m.tipo = 'pantalla'; m.acero = { ...m.acero, elemento: 'carril' }; sal('carriles', 'hinca', m);
m = P.modeloPorDefecto(); m.tipo = 'foso'; m.foso = { ...m.foso, arriostramiento: 'codales', nB: 1 }; sal('foso', 'hinca', m);
for (const mod of ['muro', 'zapata', 'losa']) { const M = await import(r + `core/${mod}/modelo.js`); sal(mod, mod, M.modeloPorDefecto()); }
