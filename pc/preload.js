// Seul pont entre la page et Windows : quelques fonctions, rien d'autre.
const { contextBridge, ipcRenderer } = require('electron');

if (location.protocol === 'midas:') {
  contextBridge.exposeInMainWorld('midasPC', {
    site: 'https://overone97.github.io/Midas-Brawl/docs/',
    quitter: () => ipcRenderer.send('quitter'),
    pleinEcran: () => ipcRenderer.send('plein-ecran'),
    ouvrir: (url) => ipcRenderer.send('ouvrir', String(url)),
    // Retour de la connexion Google : f({ code }) ou f({ error }).
    surConnexion: (f) => { ipcRenderer.on('connexion', (_e, r) => f(r)); ipcRenderer.send('pret-connexion'); },
  });
} else {
  contextBridge.exposeInMainWorld('lanceur', { surEtat: (f) => ipcRenderer.on('etat', (_e, s) => f(s)) });
}
