// Vrais modèles 3D des personnages (fichiers docs/models/ID.bin, faits par
// tools/glb2bin.py). Chargés au démarrage ; si un fichier manque, le perso
// garde son modèle en formes simples.
// Squelette automatique par zones, en coordonnées du modèle d'origine (-0,5 à 0,5) :
// neck = début/fin du passage corps→tête ; armX = écart au centre où commencent
// les bras ; armTop = hauteur où le bras rejoint l'épaule ; hip = haut des jambes.
import { isTouch } from '../engine/device.js';

export const RIGS = {
  jlcrabs: { height: 1.62, rig: { midX: 0.02, neck: [-0.04, 0.05], headPivot: [0.03, 0.0], armX: [0.25, 0.33], armTop: [-0.07, 0.02], shoulder: [0.29, -0.06], hip: [-0.44, -0.38], hipPivot: [0.11, -0.4] } },
  orso: { height: 1.7, rig: { midX: 0, neck: [0.17, 0.25], headPivot: [0, 0.2], armX: [0.25, 0.31], armTop: [0.12, 0.2], shoulder: [0.27, 0.16], hip: [-0.3, -0.22], hipPivot: [0.12, -0.25] } },
  gorgo: { height: 1.75, arms: 0.25, legs: 0.6, rig: { midX: 0, neck: [0.06, 0.14], headPivot: [0, 0.1], armX: [0.24, 0.29], armTop: [0.12, 0.2], armBot: [-0.29, -0.24], shoulder: [0.28, 0.13], hip: [-0.3, -0.22], hipPivot: [0.13, -0.25] } },
  nixie: { height: 1.65, arms: 0.2, legs: 0.3, rig: { midX: 0, neck: [0.0, 0.08], headPivot: [0, 0.04], armX: [0.26, 0.32], armTop: [0.1, 0.17], shoulder: [0.2, 0.1], hip: [-0.38, -0.31], hipPivot: [0.08, -0.34] } },
  clinquant: { height: 1.8, arms: 0.15, legs: 0.4, rig: { midX: 0, neck: [0.19, 0.26], headPivot: [0, 0.22], armX: [0.13, 0.17], armTop: [0.1, 0.18], shoulder: [0.12, 0.16], hip: [-0.25, -0.18], hipPivot: [0.06, -0.21] } },
  pepita: { height: 1.6, arms: 0.15, legs: 0.5, rig: { midX: 0, neck: [0.2, 0.27], headPivot: [0, 0.23], armX: [0.15, 0.2], armTop: [0.09, 0.17], shoulder: [0.15, 0.16], hip: [-0.15, -0.08], hipPivot: [0.07, -0.11] } },
  bandelette: { height: 1.6, rig: { midX: 0, neck: [0.04, 0.12], headPivot: [0, 0.08], armX: [0.17, 0.22], armTop: [0.1, 0.18], shoulder: [0.17, 0.1], hip: [-0.3, -0.22], hipPivot: [0.1, -0.25] } },
  krokus: { height: 1.75, arms: 0.15, legs: 0.35, rig: { midX: 0, neck: [0.12, 0.2], headPivot: [0, 0.16], armX: [0.22, 0.27], armTop: [0.07, 0.15], shoulder: [0.22, 0.12], hip: [-0.33, -0.26], hipPivot: [0.1, -0.29] } },
  selena: { height: 1.7, arms: 0.15, legs: 0.3, rig: { midX: 0, neck: [0.19, 0.27], headPivot: [0, 0.23], armX: [0.17, 0.22], armTop: [0.1, 0.18], shoulder: [0.15, 0.17], hip: [-0.22, -0.15], hipPivot: [0.07, -0.18] } },
  rouage: { height: 1.7, arms: 0.12, legs: 0.5, rig: { midX: 0, neck: [0.14, 0.21], headPivot: [0, 0.17], armX: [0.2, 0.25], armTop: [0.07, 0.15], shoulder: [0.22, 0.1], hip: [-0.26, -0.19], hipPivot: [0.1, -0.22] } },
  seraphin: { height: 1.6, rig: { midX: 0, neck: [-0.05, 0.03], headPivot: [0, -0.01], armX: [2, 3], armTop: [0, 0.1], shoulder: [0.15, 0.0], hip: [-0.38, -0.32], hipPivot: [0.06, -0.35] } },
  ombrax: { height: 1.6, rig: { midX: 0, neck: [0.04, 0.12], headPivot: [0, 0.08], armX: [0.2, 0.25], armTop: [-0.01, 0.07], shoulder: [0.2, 0.03], hip: [-0.33, -0.26], hipPivot: [0.09, -0.29] } },
  bambou: { height: 1.65, rig: { midX: 0.03, neck: [-0.03, 0.05], headPivot: [0.03, 0.01], armX: [0.23, 0.29], armTop: [-0.06, 0.02], shoulder: [0.24, -0.02], hip: [-0.36, -0.29], hipPivot: [0.12, -0.32] } },
  nanou: { height: 1.65, rig: { midX: 0, neck: [0.2, 0.3], headPivot: [0, 0.25], armX: [0.17, 0.21], armTop: [-0.03, 0.05], shoulder: [0.18, 0.0], hip: [-0.39, -0.33], hipPivot: [0.07, -0.36] } },
  moutardo: { height: 1.65, arms: 0.2, legs: 0.6, rig: { midX: 0, neck: [0.3, 0.38], headPivot: [0, 0.34], armX: [0.2, 0.25], armTop: [0.08, 0.16], shoulder: [0.21, 0.1], hip: [-0.39, -0.33], hipPivot: [0.09, -0.36] } },
};

export const MODELS = {}; // id -> données décodées (typed arrays + image)

async function loadOne(id) {
  const r = await fetch('models/' + id + '.bin');
  if (!r.ok) throw new Error(id + ' ' + r.status);
  const buf = await r.arrayBuffer();
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x3142444d) throw new Error('format');
  const hl = dv.getUint32(4, true);
  const H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  const base = 8 + hl;
  const [p, u, n, ix, tx, sj, sw] = H.parts.map(([o, l]) => [base + o, l]);
  const img = new Blob([new Uint8Array(buf, tx[0], tx[1])], { type: 'image/jpeg' });
  const bmp = await createImageBitmap(img, isTouch ? { imageOrientation: 'none', resizeWidth: 512, resizeHeight: 512, resizeQuality: 'high' } : { imageOrientation: 'none' });
  MODELS[id] = {
    ...RIGS[id], verts: H.verts, wide: H.wide, min: H.min, max: H.max,
    pos: new Uint16Array(buf, p[0], p[1] / 2), uv: new Uint16Array(buf, u[0], u[1] / 2), nrm: new Int8Array(buf, n[0], n[1]),
    idx: H.wide ? new Uint32Array(buf, ix[0], ix[1] / 4) : new Uint16Array(buf, ix[0], ix[1] / 2), image: bmp,
    // Modèle à vrai squelette (tools/rig.py) : os et poids déjà dans le fichier.
    ...(H.bones ? { bones: H.bones, skinJ: new Uint8Array(buf, sj[0], sj[1]), skinW: new Uint8Array(buf, sw[0], sw[1]) } : {}),
  };
}

// Charge tous les modèles en parallèle ; onProgress(fait, total). Ne rejette jamais.
export async function preloadModels(onProgress = () => {}, timeoutMs = 30000) {
  const ids = Object.keys(RIGS);
  let done = 0;
  const all = Promise.all(ids.map((id) => loadOne(id).catch(() => {}).then(() => onProgress(++done, ids.length))));
  await Promise.race([all, new Promise((r) => setTimeout(r, timeoutMs))]);
}
