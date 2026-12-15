/* Puente entre el proceso principal y la interfaz (contextIsolation activado). */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hinca', {
  catalogos:       () => ipcRenderer.invoke('catalogos'),
  sueloGuardar:    suelo => ipcRenderer.invoke('sueloGuardar', suelo),
  vehiculoGuardar: v => ipcRenderer.invoke('vehiculoGuardar', v),
  geotecnico:      () => ipcRenderer.invoke('geotecnico'),
  geoOcr:          ruta => ipcRenderer.invoke('geoOcr', ruta),
  geoAprendido:    () => ipcRenderer.invoke('geoAprendido'),
  geoAprender:     ejemplos => ipcRenderer.invoke('geoAprender', ejemplos),
  geoTexto:        (filas, nombre) => ipcRenderer.invoke('geoTexto', filas, nombre),
  proyectoInicial: () => ipcRenderer.invoke('proyectoInicial'),
  abrir:           () => ipcRenderer.invoke('abrir'),
  guardar:         (datos, comoNuevo, ruta) => ipcRenderer.invoke('guardar', datos, !!comoNuevo, ruta == null ? null : String(ruta)),
  rutaActiva:      ruta => ipcRenderer.invoke('rutaActiva', ruta == null ? null : String(ruta)),   // GT2-01
  version:         () => ipcRenderer.invoke('version'),
  variante:        () => ipcRenderer.invoke('variante'),
  reenfocar:       () => ipcRenderer.invoke('reenfocar'),
  pdf:             nombre => ipcRenderer.invoke('pdf', nombre),
  fichaExportar:   (texto, nombre) => ipcRenderer.invoke('fichaExportar', texto, nombre),
  fichaImportar:   () => ipcRenderer.invoke('fichaImportar'),
  bulboExportar:   (texto, nombre) => ipcRenderer.invoke('bulboExportar', texto, nombre),
  bulboImportar:   () => ipcRenderer.invoke('bulboImportar'),
  onGeoProgreso:   cb => ipcRenderer.on('geoProgreso', (_e, p) => cb(p)),
  onMenu:          cb => ipcRenderer.on('menu', (_e, acc) => cb(acc)),
  onAbrirProyecto: cb => ipcRenderer.on('abrirProyecto', (_e, p) => cb(p)),
});
