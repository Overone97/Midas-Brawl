// Décor 3D des menus : l'île du trésor où les 8 aventuriers attendent.
import * as THREE from 'three';
import { buildBackdrop } from '../engine/backdrop.js';
import { decorCrown, marbleTexture } from '../minigames/decor.js';
import { ROSTER } from '../characters/roster.js';
import { CharacterModel } from '../characters/model.js';
import { TAU } from '../engine/util.js';

export function buildLobby(app) {
  const { stage } = app;
  stage.clearWorld();
  const bd = buildBackdrop(stage, 'menu', { islands: [[-16, -3, -12], [17, -4, -10], [-20, -5, 6], [21, -4.5, 6], [3, -6, -22]] });
  const g = new THREE.Group();
  stage.root.add(g);
  const tex = marbleTexture('#fff3dc', '#f6e2c4', '#e0a83a', 10);
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(7, 6.4, 1, 48), [
    new THREE.MeshStandardMaterial({ color: 0xd9a87a, roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }),
    new THREE.MeshStandardMaterial({ color: 0xd9a87a }),
  ]);
  plat.position.y = -0.5;
  plat.receiveShadow = true;
  g.add(plat);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(7, 0.14, 10, 64), new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.2 }));
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const under = new THREE.Mesh(new THREE.ConeGeometry(6.4, 8, 9, 2), new THREE.MeshStandardMaterial({ color: 0xa8705a, roughness: 0.9, flatShading: true }));
  under.rotation.x = Math.PI;
  under.position.y = -5;
  g.add(under);
  const crown = decorCrown(2.2);
  crown.position.set(0, 4.2, -2.5);
  g.add(crown);
  const models = ROSTER.map((def, i) => {
    const m = new CharacterModel(def);
    const a = Math.PI + ((i + 0.5) / ROSTER.length) * Math.PI;
    m.root.position.set(Math.cos(a) * -4.6, 0, Math.sin(a) * 3.0 + 0.6);
    m.root.rotation.y = Math.atan2(-m.root.position.x * 0.4, 6 - m.root.position.z) ;
    g.add(m.root);
    m.vt = Math.random() * 8;
    return m;
  });
  let t = 0;
  const cam = new THREE.Vector3();
  const look = new THREE.Vector3(0, 1.4, 0);
  return {
    models,
    update(dt) {
      t += dt;
      bd.update(t);
      crown.rotation.y += dt * 0.4;
      crown.position.y = 4.2 + Math.sin(t * 1.2) * 0.2;
      for (const m of models) {
        m.vt += dt;
        const cycle = m.vt % 9;
        m.update(dt, { victory: cycle > 6.5 ? cycle - 6.5 : null });
      }
      const a = Math.sin(t * 0.12) * 0.35;
      cam.set(Math.sin(a) * 12.5, 5.2, Math.cos(a) * 12.5);
      stage.setView(cam, look, false, 2);
      if (Math.random() < 0.3) app.fx.glitter((Math.random() - 0.5) * 12, 0.2, (Math.random() - 0.5) * 8, 1, 0.4);
    },
    dispose() { void TAU; },
  };
}
