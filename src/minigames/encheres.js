// Mini-jeu « Enchères de Midas » (famille Réflexes) : le roi met des trésors aux
// enchères. Monte sur la dalle de ta mise (1 à 4 pièces) avant la fin du compte
// à rebours. La plus haute mise gagne le trésor… et paie. Gare aux lots maudits !
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeCourt, clampRect, makeChest, decorCrown, SHARED_GOLD } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, pick } from '../engine/util.js';

const W = 8.4, D = 6, PURSE = 10, BID_TIME = 5, PAD_R = 1.25;
const PADS = [[-4.8, 1], [-1.6, 1], [1.6, 1], [4.8, 1]];
const LOTS = [
  { name: 'Coffre', stars: 2, make: () => makeChest('#c0392b') },
  { name: 'Couronne', stars: 4, make: () => { const c = decorCrown(0.3); const b = new THREE.Box3().setFromObject(c); c.scale.multiplyScalar(1.6 / (b.max.x - b.min.x)); return c; } },
  { name: 'Lingot', stars: 1, make: () => { const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 0.6), SHARED_GOLD); m.userData.sharedMat = true; return m; } },
  { name: 'Gemme géante', stars: 3, make: () => new THREE.Mesh(new THREE.OctahedronGeometry(0.7), new THREE.MeshStandardMaterial({ color: 0x4ad8ff, emissive: 0x0a4a66, metalness: 0.3, roughness: 0.1 })) },
  { name: 'Pomme maudite', stars: -3, make: () => new THREE.Mesh(new THREE.SphereGeometry(0.6, 18, 14), new THREE.MeshStandardMaterial({ color: 0x6a2a8a, emissive: 0x2a0040, roughness: 0.4 })) },
  { name: 'Statue du roi', stars: 5, make: () => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.2, 16), SHARED_GOLD); b.position.y = 0.6; const h = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), SHARED_GOLD); h.position.y = 1.45; b.userData.sharedMat = h.userData.sharedMat = true; g.add(b, h); return g; } },
];

function padLabel(text, color) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.font = '84px "Lilita One", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 12; g.strokeStyle = '#2a1530'; g.strokeText(text, 64, 70);
  g.fillStyle = color; g.fillText(text, 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Encheres extends MiniGame {
  static meta = {
    id: 'encheres', name: 'Enchères de Midas', family: 'reflexes', world: 'cour', duration: 999,
    rule: 'Monte sur la dalle de ta mise avant la fin du compte. La plus haute mise gagne le trésor et paie. Le plus d\'étoiles gagne !',
    controls: { action: 'Bousculer', jump: 'Sauter' },
    tips: ['Égalité en tête : personne ne gagne le lot', 'Un lot maudit fait perdre des étoiles'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'cour');
    makeCourt(this.group, W, D, { a: '#f6e6d2', b: '#ecd6bc', line: '#e0a83a' });
    this.padMeshes = PADS.map(([x, z], i) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(PAD_R, PAD_R, 0.12, 32), new THREE.MeshStandardMaterial({ color: 0xffd86a, metalness: 0.6, roughness: 0.3, emissive: 0x332200 }));
      m.position.set(x, 0.06, z);
      m.receiveShadow = true;
      this.group.add(m);
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: padLabel(String(i + 1), '#ffe08a'), transparent: true, depthWrite: false }));
      lab.rotation.x = -Math.PI / 2;
      lab.position.set(x, 0.14, z);
      this.group.add(lab);
      return m;
    });
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.2, 1, 24), new THREE.MeshStandardMaterial({ color: 0xf3dcc0, roughness: 0.5 }));
    ped.position.set(0, 0.5, -3.8);
    this.group.add(ped);
    this.lotHolder = new THREE.Group();
    this.lotHolder.position.set(0, 1.1, -3.8);
    this.group.add(this.lotHolder);
    this.order = [...LOTS].sort(() => Math.random() - 0.5).slice(0, 5);
    if (!this.order.some((l) => l.stars < 0)) this.order[2] = LOTS[4];
    this.lotN = -1;
    this.phase = 'wait';
    this.phaseT = 0;
  }

  spawn() {
    this.fighters.forEach((f, i) => { f.reset(PADS[i][0], 4.4, Math.PI); f.score = 0; f.coins = PURSE; });
  }

  camera() { return { pos: new THREE.Vector3(0, 15, 14.5), look: new THREE.Vector3(0, -0.5, 0.2) }; }
  constrain(f) { clampRect(f, W, D); }

  padOf(f) {
    if (f.y > 0.5) return -1;
    return PADS.findIndex(([x, z]) => Math.hypot(f.x - x, f.z - z) < PAD_R);
  }

  onAction(f) {
    if (f.actCd > 0 || f.stun > 0) return;
    f.actCd = 0.7;
    this.shove(f, 1.8, 1.0, 11);
  }

  nextLot() {
    this.lotN++;
    if (this.lotN >= this.order.length) { this.duration = this.time; return; }
    this.lot = this.order[this.lotN];
    this.lotHolder.clear();
    this.lotHolder.add(this.lot.make());
    this.phase = 'bid'; this.phaseT = 0;
    sfx.goal();
    this.fx.sparkBurst(0, 2, -3.8, 20, [1, 0.85, 0.35], 5, 0.5, 0.5);
    this.showCall();
  }

  showCall() {
    const l = this.lot;
    const left = Math.max(0, Math.ceil(BID_TIME - this.phaseT));
    this.callout = { text: 'Lot ' + (this.lotN + 1) + '/' + this.order.length + ' : ' + l.name + ' ' + (l.stars > 0 ? l.stars + ' ★' : l.stars + ' ★ (maudit !)') + ' · ' + left + ' s', color: l.stars > 0 ? '#ffd23f' : '#c77dff', key: 'lot' + this.lotN + '-' + left };
  }

  resolve() {
    this.phase = 'show'; this.phaseT = 0;
    const bids = this.fighters.map((f) => { const p = this.padOf(f); const b = p + 1; return f.alive && b > 0 && b <= f.coins ? b : 0; });
    const best = Math.max(...bids);
    const top = this.fighters.filter((f, i) => bids[i] === best && best > 0);
    const l = this.lot;
    if (!top.length) { this.callout = { text: 'Personne n\'a misé', color: '#ffffff', key: 'r' + this.lotN }; sfx.bonk(); return; }
    if (top.length > 1) { this.callout = { text: 'Égalité à ' + best + ' : lot perdu !', color: '#ff8a3d', key: 'r' + this.lotN }; sfx.bonk(); return; }
    const w = top[0];
    w.coins -= best;
    w.score += l.stars;
    this.callout = { text: w.def.name + ' remporte : ' + l.name + ' (' + (l.stars > 0 ? '+' : '') + l.stars + ' ★) pour ' + best + ' pièce' + (best > 1 ? 's' : ''), color: l.stars > 0 ? w.color : '#c77dff', key: 'r' + this.lotN };
    if (l.stars > 0) { sfx.coin(5); this.fx.coinBurst(w.x, 2, w.z, 16, 6, 0.3); w.victory = 0; w.celebT = 0.9; } else { sfx.locked(); this.fx.sparkBurst(w.x, 1.5, w.z, 24, [0.6, 0.2, 0.8], 5, 0.6, 0.4); }
  }

  updateGame(dt) {
    if (this.state !== 'play') return;
    this.phaseT += dt;
    if (this.phase === 'wait' && this.phaseT > 0.8) this.nextLot();
    else if (this.phase === 'bid') {
      const before = Math.ceil(BID_TIME - (this.phaseT - dt)), now = Math.ceil(BID_TIME - this.phaseT);
      if (now !== before) { this.showCall(); if (now <= 3 && now > 0) sfx.tick(); }
      if (this.phaseT >= BID_TIME) this.resolve();
    } else if (this.phase === 'show' && this.phaseT > 2.4) this.nextLot();
    for (const f of this.fighters) if (f.celebT > 0 && (f.celebT -= dt) <= 0) f.victory = null;
    // Dalles allumées quand quelqu'un est dessus
    this.padMeshes.forEach((m, i) => { m.material.emissiveIntensity = this.fighters.some((f) => this.padOf(f) === i) ? 3 : 1; });
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    this.lotHolder.rotation.y += dt * 1.2;
    this.lotHolder.position.y = 1.3 + Math.sin(this.vt * 2) * 0.12;
  }

  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }
  rankScore(f) { const t = this.fighters.filter((o) => o.team === f.team); return t.reduce((a, o) => a + o.score, 0) * 20 + t.reduce((a, o) => a + o.coins, 0) / 10; }
  hudInfo(f) { return { kind: 'coins', value: f.score + ' ★ · ' + f.coins + ' pièce' + (f.coins > 1 ? 's' : '') }; }

  botThink(f, b, lvl) {
    if (this.phase !== 'bid') { this.steer(b, f.x, f.z, f.x, 4.2, 0.3); return; }
    const l = this.lot;
    if (b.mem.lot !== this.lotN) {
      b.mem.lot = this.lotN;
      const left = this.order.length - this.lotN;
      // Mise selon la valeur, la bourse restante et un peu de bluff.
      let bid = l.stars <= 0 ? (Math.random() < [0.25, 0.1, 0][f.botLevel] ? 1 : 0) : Math.round(l.stars * rand(0.5, 1.1) + (f.coins / left > 2.5 ? 1 : 0));
      bid = Math.max(0, Math.min(4, bid, f.coins));
      b.mem.bid = bid;
      b.mem.at = rand(0.5, BID_TIME - 1.2);
    }
    const bid = b.mem.bid;
    if (this.phaseT < b.mem.at || !bid) { this.steer(b, f.x, f.z, f.x, 4.2, 0.3); return; }
    const [px, pz] = PADS[bid - 1];
    this.steer(b, f.x, f.z, px, pz, 0.25);
    const ne = this.nearestEnemy(f);
    if (ne && ne.d < 1.7 && this.padOf(ne.f) === bid - 1 && f.actCd <= 0 && Math.random() < lvl.aggr) { b.face = Math.atan2(ne.f.x - f.x, ne.f.z - f.z); b.act = true; }
  }
}
