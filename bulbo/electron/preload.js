/* GeoTrack Bulbo · puente entre el proceso principal y la interfaz (contextIsolation). */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bulbo', {
  abrir:           () => ipcRenderer.invoke('abrir'),
  guardar:         (texto, comoNuevo) => ipcRenderer.invoke('guardar', String(texto), !!comoNuevo),
  sucio:           s => ipcRenderer.invoke('sucio', !!s),
  nuevo:           () => ipcRenderer.invoke('nuevo'),
  version:         () => ipcRenderer.invoke('version'),
  pdf:             (nombre, pie) => ipcRenderer.invoke('pdf', String(nombre || ''), String(pie || '')),
  archivoInicial:  () => ipcRenderer.invoke('archivoInicial'),
  onMenu:          cb => ipcRenderer.on('menu', (_e, acc) => cb(acc)),
});
