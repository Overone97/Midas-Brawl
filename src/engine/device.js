// Type d'appareil. « Tactile » = téléphone ou tablette dont le doigt est le
// pointeur principal : un PC à écran tactile garde l'interface habituelle.
const q = new URLSearchParams(location.search);
const mm = (s) => { try { return window.matchMedia(s).matches; } catch { return false; } };

export const isPadPage = !!q.get('pad'); // page « téléphone-manette » : gérée à part
export const isTouch = !isPadPage && (q.get('tactile') === '1' || (q.get('tactile') !== '0' && navigator.maxTouchPoints > 0 && mm('(pointer: coarse)')));
export const isAndroid = /android/i.test(navigator.userAgent);
export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const isStandalone = () => mm('(display-mode: fullscreen)') || mm('(display-mode: standalone)') || navigator.standalone === true;
