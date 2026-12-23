// Version PC (dossier pc/) : le lanceur Windows expose window.midasPC.
// Dans un navigateur, PC vaut null et rien ne change.
export const PC = (typeof window !== 'undefined' && window.midasPC) || null;

// Adresse publique du jeu : les liens et QR codes à partager doivent mener au
// site, jamais à l'adresse interne de l'application (midas://jeu/).
export const publicUrl = () => (PC ? PC.site : location.origin + location.pathname);

export function toggleFullscreen() {
  if (PC) PC.pleinEcran();
  else if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}
