/* Carga los catálogos de fábrica igual que hace la aplicación al arrancar. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargarCatalogos } from '../src/js/core/catalogos.js';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'recursos', 'catalogos');

export function leerFabrica() {
  return fs.readdirSync(DIR).filter(f => f.endsWith('.json'))
    .sort()                                   // orden estable: general < sbh por alfabético
    .map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')));
}

export function cargarFabrica(extra = []) {
  return cargarCatalogos([...leerFabrica(), ...extra]);
}
