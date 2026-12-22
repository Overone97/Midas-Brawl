// Convertit les animations CC0 de Quaternius en src/characters/clips-data.js.
// node tools/bake-anims.mjs DOSSIER_DES_GLB src/characters/clips-data.js
// (GLB : adventurer.glb et demon.glb du paquet npm @netforge/asset-library-files 0.2.0 ;
// npm i meshoptimizer avant de lancer, il n est pas une dépendance du jeu.)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { readFileSync, writeFileSync } from 'node:fs';
const dir = process.argv[2], out = process.argv[3];
globalThis.self = globalThis; globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
const LIST = {
  adventurer: { idle: 'Idle', idle2: 'Idle_Neutral', run: 'Run', walk: 'Walk', wave: 'Wave', punchR: 'Punch_Right', punchL: 'Punch_Left', kick: 'Kick_Right', hit: 'HitRecieve_2', grab: 'Interact', roll: 'Roll', slash: 'Sword_Slash', guard: 'Idle_Sword', die: 'Death' },
  demon: { jump: 'Jump', fall: 'Jump_Idle', land: 'Jump_Land', yes: 'Yes', no: 'No', duck: 'Duck', stomp: 'Weapon', waveBig: 'Wave', runBig: 'Run', walkBig: 'Walk', idleBig: 'Idle', hitBig: 'HitReact', punchBig: 'Punch' },
};
const res = {}; let total = 0; const chunks = [];
const FPS = 15;
for (const [file, clips] of Object.entries(LIST)) {
  const buf = readFileSync(`${dir}/${file}.glb`);
  const g = await new Promise((ok, no) => L.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '', ok, no));
  const sc = g.scene, N = (n) => { let r = null; sc.traverse((o) => { if (!r && (o.name === n || o.name === n.replace('.', ''))) r = o; }); return r; };
  const b = { body: N('Body'), chest: N('Chest') || N('Torso'), head: N('Head'), foot: {}, up: {}, low: {}, wr: {}, th: {}, sh: {} };
  for (const s of 'LR') { b.up[s] = N('UpperArm.' + s); b.low[s] = N('LowerArm.' + s); b.wr[s] = N('Wrist.' + s) || N('Middle1.' + s) || N('Index1.' + s); b.th[s] = N('UpperLeg.' + s); b.sh[s] = N('LowerLeg.' + s); b.foot[s] = N('Foot.' + s); }
  const wp = (o) => o.getWorldPosition(new THREE.Vector3()), wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
  const mix = new THREE.AnimationMixer(sc);
  const find = (n) => g.animations.find((a) => a.name.split('|').pop() === n);
  const pose = (clip, t) => { mix.stopAllAction(); const a = mix.clipAction(clip); a.reset().play(); mix.setTime(t); sc.updateMatrixWorld(true); };
  pose(find('Idle'), 0);
  const q0 = { chest: wq(b.chest).invert(), head: wq(b.head).invert(), body: wq(b.body).invert() };
  const y0 = wp(b.body), H = wp(b.head).y;
  const legLen = y0.y;
  // Le personnage regarde vers +Z ; la gauche du modèle source est vers +X.
  for (const [k, n] of Object.entries(clips)) {
    const c = find(n); if (!c) { console.log('absent', file, n); continue; }
    const F = Math.max(2, Math.round(c.duration * FPS) + 1), a = [];
    for (let i = 0; i < F; i++) {
      pose(c, Math.min(c.duration - 1e-4, (i / (F - 1)) * c.duration));
      const body = wq(b.body).multiply(q0.body), chest = wq(b.chest).multiply(q0.chest), ci = chest.clone().invert();
      const headL = ci.clone().multiply(wq(b.head).multiply(q0.head));
      const p = wp(b.body).sub(y0).divideScalar(H);
      const row = [p.x, p.y, p.z, ...body.toArray(), ...body.clone().invert().multiply(chest).toArray(), ...headL.toArray()];
      for (const s of 'RL') { // R source (x<0) = notre bras gauche-image (armL, x<0)
        row.push(...wp(b.low[s]).sub(wp(b.up[s])).normalize().applyQuaternion(ci).toArray(), ...wp(b.wr[s]).sub(wp(b.low[s])).normalize().applyQuaternion(ci).toArray());
      }
      const bi = body.clone().invert();
      for (const s of 'RL') row.push(...wp(b.sh[s]).sub(wp(b.th[s])).normalize().applyQuaternion(bi).toArray(), ...wp(b.foot[s]).sub(wp(b.sh[s])).normalize().applyQuaternion(bi).toArray());
      a.push(...row);
      if (i === 0) console.log(file, k, c.duration.toFixed(2), F, row.map((v) => v.toFixed(2)).join(' '));
    }
    chunks.push(Int8Array.from(a, (v) => Math.max(-127, Math.min(127, Math.round(v * 127)))));
    res[k] = [+c.duration.toFixed(3), F, total, file === 'demon' ? 1 : 0]; total += a.length;
  }
}
const all = new Int8Array(total); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
writeFileSync(out, `// Animations de la bibliothèque de Quaternius (quaternius.com), CC0 1.0 (domaine
// public), converties par tools/bake-anims.mjs. Par image : position et rotation
// du corps, buste, tête, puis directions des bras et des jambes. [durée, images, début]
export const STRIDE = ${3 + 12 + 24};
export const CLIPS = ${JSON.stringify(res)};
export const DATA = '${Buffer.from(all.buffer).toString('base64')}';
`);
console.log('total', total, 'octets');
