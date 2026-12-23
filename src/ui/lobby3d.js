// Décor 3D des menus : la cour du temple de Midas, au-dessus des nuages.
// Colonnes de marbre, balustrade, fontaines d'or, braseros, grande couronne
// flottante, et les 14 aventuriers qui posent en arc de cercle.
import * as THREE from 'three';
import { wallet } from '../meta/shop.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { decorCrown } from '../minigames/decor.js';
import { radialMaterial, stoneMaterial, rockMaterial } from '../engine/materials.js';
import { ROSTER } from '../characters/roster.js';
import { CharacterModel } from '../characters/model.js';
import { isTouch } from '../engine/device.js';
import { TAU } from '../engine/util.js';

// Place de chaque aventurier : rangée de devant puis rangée du fond.
const SPOTS = {
  krokus: [-6.0, 1.4], nanou: [-3.6, 2.3], gorgo: [-1.1, 2.7], bambou: [1.5, 2.7], ombrax: [4.0, 2.3], moutardo: [6.3, 1.4],
  pepita: [-5.2, -2.1], bandelette: [-4.4, -0.6], orso: [-2.4, -0.2], clinquant: [0.2, -0.4], rouage: [2.4, -0.2],
  nixie: [4.4, -0.6], seraphin: [6.4, -1.3], selena: [-1.1, -2.2], jlcrabs: [0.2, 3.6],
};

// Sur téléphone, un groupe plus petit : quinze vrais modèles animés d'un coup
// feraient ramer le menu et chauffer l'appareil.
const CAST = isTouch ? ROSTER.filter((c) => ['krokus', 'nanou', 'gorgo', 'bambou', 'ombrax', 'moutardo', 'jlcrabs', 'orso'].includes(c.id)) : ROSTER;

function marble(color = '#f4ebdc', rough = 0.38) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 });
}
const goldM = () => new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.22 });

function column(h = 6.2) {
  const g = new THREE.Group();
  const m = marble();
  const gold = goldM();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 1.3), m); base.position.y = 0.17;
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.62, 0.25, 24), m); plinth.position.y = 0.47;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.07, 8, 28), gold); ring.rotation.x = Math.PI / 2; ring.position.y = 0.62;
  // Fût cannelé : cylindre à facettes + fines arêtes
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, h - 1.2, 20), m); shaft.position.y = 0.6 + (h - 1.2) / 2;
  g.add(base, plinth, ring, shaft);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.05, h - 1.3, 0.05), marble('#e6dac6'));
    f.position.set(Math.cos(a) * 0.45, 0.6 + (h - 1.2) / 2, Math.sin(a) * 0.45);
    g.add(f);
  }
  const neck = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.07, 8, 28), gold); neck.rotation.x = Math.PI / 2; neck.position.y = h - 0.55;
  const capital = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.46, 0.4, 24), m); capital.position.y = h - 0.35;
  const abacus = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 1.5), m); abacus.position.y = h - 0.05;
  g.add(neck, capital, abacus);
  for (const s of [-1, 1]) {
    const vol = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.06, 8, 16), gold);
    vol.position.set(s * 0.7, h - 0.32, 0.55); g.add(vol);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function fountain() {
  const g = new THREE.Group();
  const m = marble();
  const gold = goldM();
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.45, 0.55, 32), m); basin.position.y = 0.27;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.1, 8, 40), gold); lip.rotation.x = Math.PI / 2; lip.position.y = 0.55;
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.25, 32), new THREE.MeshStandardMaterial({ color: 0x7fd6f0, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.85, emissive: 0x1a5a7a, emissiveIntensity: 0.4 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.5;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 1.1, 16), gold); stem.position.y = 1.0;
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 12, 0, TAU, Math.PI / 2, Math.PI / 2), gold); bowl.position.y = 1.75;
  bowl.material = gold.clone(); bowl.material.side = THREE.DoubleSide;
  const jetMat = new THREE.MeshStandardMaterial({ color: 0xbff0ff, transparent: true, opacity: 0.7, emissive: 0x6ac8f0, emissiveIntensity: 0.5, roughness: 0.1 });
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.9, 10), jetMat); jet.position.y = 2.2;
  const spray = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), jetMat); spray.position.y = 2.65;
  const fall = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.9, 1.15, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0xbff0ff, transparent: true, opacity: 0.32, emissive: 0x6ac8f0, emissiveIntensity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
  fall.position.y = 1.15;
  g.add(basin, lip, water, stem, bowl, jet, spray, fall);
  g.userData.anim = (t) => { jet.scale.y = 1 + Math.sin(t * 9) * 0.08; spray.scale.setScalar(1 + Math.sin(t * 7) * 0.15); fall.material.opacity = 0.28 + Math.sin(t * 5) * 0.05; };
  g.traverse((o) => { if (o.isMesh && o !== water && o !== fall) o.castShadow = true; });
  return g;
}

function brazier() {
  const g = new THREE.Group();
  const gold = goldM();
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.4, 0.9, 16), marble()); foot.position.y = 0.45;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.3, 0.4, 20), gold); bowl.position.y = 1.1;
  const flameM = new THREE.MeshStandardMaterial({ color: 0xffb030, emissive: 0xff7a10, emissiveIntensity: 2.2, transparent: true, opacity: 0.9 });
  const flames = [];
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.22 - i * 0.04, 0.7 - i * 0.12, 10), flameM);
    f.position.set((i - 1) * 0.16, 1.55, (i % 2) * 0.1);
    flames.push(f); g.add(f);
  }
  const light = new THREE.PointLight(0xffa040, 6, 6, 2); light.position.y = 1.8;
  g.add(foot, bowl, light);
  g.userData.anim = (t) => { flames.forEach((f, i) => { f.scale.y = 1 + Math.sin(t * (11 + i * 3) + i) * 0.18; f.rotation.y = t * 2; }); light.intensity = 5.5 + Math.sin(t * 13) * 0.8; };
  return g;
}

export function buildLobby(app) {
  const { stage } = app;
  stage.clearWorld();
  const bd = buildBackdrop(stage, 'ciel', { clouds: 22, seaY: -26, islands: [[-24, -4, -18], [26, -5, -14], [-30, -6, 4]] });
  const g = new THREE.Group();
  stage.root.add(g);
  const anims = [];
  // Parvis : dallage en rosace, marche, incrustation d'or
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(10, 9.6, 1, 64), [
    stoneMaterial('#e8dcc8', 14, 1),
    radialMaterial({ a: '#fbf3e4', b: '#efe2cc', line: '#e0b04a', rings: 7 }),
    rockMaterial('#c9a882'),
  ]);
  plat.position.y = -0.5;
  plat.receiveShadow = true;
  g.add(plat);
  const inlay = new THREE.Mesh(new THREE.TorusGeometry(6.6, 0.09, 6, 96), goldM());
  inlay.rotation.x = Math.PI / 2; inlay.position.y = 0.01; inlay.scale.z = 0.3;
  g.add(inlay);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(10, 0.16, 10, 96), goldM());
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const under = new THREE.Mesh(new THREE.ConeGeometry(9.6, 9, 10, 2), rockMaterial('#b08a6a'));
  under.rotation.x = Math.PI; under.position.y = -5.5;
  g.add(under);
  // Estrade du fond, avec ses marches, sous la couronne
  for (let i = 0; i < 3; i++) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(3.6 - i * 0.5, 3.7 - i * 0.5, 0.25, 40), marble(i % 2 ? '#efe4d2' : '#f7efe2'));
    st.position.set(0, 0.12 + i * 0.25, -6.2);
    st.receiveShadow = true; st.castShadow = true;
    g.add(st);
  }
  const ped = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.08, 8, 48), goldM());
  ped.rotation.x = Math.PI / 2; ped.position.set(0, 0.76, -6.2);
  g.add(ped);
  const crown = decorCrown(2.1);
  crown.position.set(0, 4.7, -6.6);
  g.add(crown);
  const crownLight = new THREE.PointLight(0xffd070, 18, 14, 2);
  crownLight.position.set(0, 4.5, -4.8);
  g.add(crownLight);
  // Colonnade en arc, reliée par des architraves
  const colAngles = [-2.55, -2.1, -1.0, -0.55];
  const cols = colAngles.map((a) => {
    const c = column(6.4);
    c.position.set(Math.cos(a) * 9.2, 0, Math.sin(a) * 9.2 - 0.5);
    g.add(c);
    return c;
  });
  for (const [i, j] of [[0, 1], [2, 3]]) {
    const a = cols[i].position, b = cols[j].position;
    const len = a.distanceTo(b);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(len + 1.4, 0.55, 1.2), marble());
    beam.position.set((a.x + b.x) / 2, 6.6, (a.z + b.z) / 2);
    beam.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    beam.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(len + 1.42, 0.12, 1.22), goldM());
    band.position.copy(beam.position); band.position.y = 6.4; band.rotation.y = beam.rotation.y;
    g.add(beam, band);
  }
  // Balustrade le long du bord (balustres en instances)
  const balN = 120;
  const bal = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.13, 0.75, 8), marble(), balN);
  const dummy = new THREE.Object3D();
  let n = 0;
  for (let i = 0; i < balN; i++) {
    const a = -Math.PI + (i / (balN - 1)) * Math.PI;
    if (Math.abs(a + Math.PI / 2) < 0.38) continue; // ouverture derrière l'estrade
    dummy.position.set(Math.cos(a) * 9.7, 0.4, Math.sin(a) * 9.7);
    dummy.updateMatrix();
    bal.setMatrixAt(n++, dummy.matrix);
  }
  bal.count = n;
  bal.castShadow = true;
  g.add(bal);
  for (const [a0, a1] of [[-Math.PI, -Math.PI / 2 - 0.38], [-Math.PI / 2 + 0.38, 0]]) {
    const rail = new THREE.Mesh(new THREE.TorusGeometry(9.7, 0.13, 6, 60, a1 - a0), marble('#f7efe2'));
    rail.rotation.x = Math.PI / 2; rail.rotation.z = -a1; rail.position.y = 0.82;
    rail.scale.z = 0.8;
    g.add(rail);
  }
  // Fontaines et braseros
  for (const s of [-1, 1]) {
    const f = fountain(); f.position.set(s * 6.6, 0, -3.6); g.add(f); anims.push(f.userData.anim);
    const br = brazier(); br.position.set(s * 3.3, 0, -5.2); g.add(br); anims.push(br.userData.anim);
  }
  // Les aventuriers
  const models = CAST.map((def, i) => {
    const m = new CharacterModel(def, wallet.outfit(def.id)); // habillé comme le joueur l'a choisi
    const sp = SPOTS[def.id] || [((i % 7) - 3) * 1.6, -2 - Math.floor(i / 7)];
    m.root.position.set(sp[0] * 0.86, 0, sp[1]);
    m.root.rotation.y = Math.atan2(-4 - sp[0], 17 - sp[1]) * 0.85;
    m.root.scale.setScalar(1.15);
    // Les 15 vrais modèles ensemble pèsent lourd : pas d'ombre portée dans le menu.
    m.root.traverse((o) => { if (o.isSkinnedMesh) o.castShadow = false; });
    g.add(m.root);
    m.vt = Math.random() * 8;
    return m;
  });
  let t = 0;
  const cam = new THREE.Vector3();
  const look = new THREE.Vector3();
  return {
    models,
    update(dt) {
      t += dt;
      bd.update(t);
      crown.rotation.y += dt * 0.35;
      crown.position.y = 4.7 + Math.sin(t * 1.1) * 0.2;
      for (const a of anims) a(t);
      for (const m of models) {
        m.vt += dt;
        const cycle = m.vt % 9;
        m.update(dt, { victory: cycle > 6.2 ? cycle - 6.2 : null });
      }
      // Caméra décalée : la scène se tient à droite du panneau de menu.
      const a = Math.sin(t * 0.1) * 0.08;
      const panel = app.menuPanel ? 5.9 : 0;
      // Téléphone à l'horizontale : colonne étroite, donc les persos plus près et plus au centre.
      if (panel && isTouch && stage.h <= 560) { look.set(-1.5, 1.75, -1.6); cam.set(-1.5 + Math.sin(a) * 15, 4.6, 15); }
      else if (panel) { look.set(-panel + 0.6, 2.1, -1.6); cam.set(-panel + 0.6 + Math.sin(a) * 18, 6.2, 17.8); }
      else { look.set(0, 3.4, -1.6); cam.set(Math.sin(a) * 18, 4.6, 16.5); }
      stage.setView(cam, look, false, 2);
      if (Math.random() < 0.25) app.fx.glitter((Math.random() - 0.5) * 14, 0.3 + Math.random() * 4, (Math.random() - 0.5) * 8, 1, 0.5);
    },
    dispose() { void TAU; },
  };
}
