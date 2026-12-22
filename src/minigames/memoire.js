// Mini-jeu « Mémoire du Roi » (famille Réflexes) : neuf dalles de couleur
// s'affichent, puis se changent toutes en or. Le roi annonce une couleur :
// cours sur la bonne dalle avant que les autres ne tombent dans la mer d'or.
import { floorMaterial, stoneMaterial, rockMaterial, radialMaterial } from '../engine/materials.js';
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop, seaHeight } from '../engine/backdrop.js';
import { sfx } from '../audio/audio.js';
import { rand, shuffle } from '../engine/util.js';

const T = 3.0, GAP = 0.35, STEP = T + GAP;
const COLORS = [
  ['Rouge', '#ff3b4e'], ['Bleu', '#2f7bff'], ['Vert', '#2fcf5a'], ['Jaune', '#ffe23a'], ['Violet', '#9a4dff'],
  ['Orange', '#ff8a1e'], ['Rose', '#ff7ac8'], ['Cyan', '#2fe0e8'], ['Blanc', '#ffffff'],
];
const GOLD = new THREE.Color('#ffc83d');

export class Memoire extends MiniGame {
  static meta = {
    id: 'memoire', name: 'Mémoire du Roi', family: 'reflexes', world: 'temple', duration: 120,
    rule: 'Retiens la place des couleurs. Quand le roi en annonce une, file sur la bonne dalle !',
    controls: { action: 'Bousculer', jump: 'Sauter' },
    tips: ['Les couleurs changent de place à chaque tour', 'Tu peux bousculer les autres'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'temple');
    this.tiles = [];
    const geo = new THREE.BoxGeometry(T, 1.4, T);
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      const top = floorMaterial({ a: '#ffffff', b: '#f2f2f2', line: '#ffe9a8', tiles: 2 });
      top.color.set(GOLD);
      const side = stoneMaterial('#9a7a6a', 1, 0.7);
      const mesh = new THREE.Mesh(geo, [side, side, top, side, side, side]);
      const x = (a - 1) * STEP, z = (b - 1) * STEP;
      mesh.position.set(x, -0.7, z);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      this.group.add(mesh);
      this.tiles.push({ x, z, mesh, top, color: 0, y: 0, up: true });
    }
    // Bannière de l'annonce (plan avec texture dessinée)
    this.signCanvas = document.createElement('canvas');
    this.signCanvas.width = 512; this.signCanvas.height = 128;
    this.signTex = new THREE.CanvasTexture(this.signCanvas);
    this.signTex.colorSpace = THREE.SRGBColorSpace;
    this.sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map: this.signTex, transparent: true }));
    this.sign.position.set(0, 4.2, -STEP * 1.9);
    this.sign.rotation.x = -0.5;
    this.sign.visible = false; // l'annonce passe par le bandeau de l'interface (toujours visible)
    this.group.add(this.sign);
    this.drawSign('Regarde bien…', '#ffffff');
    this.round = 0;
    this.phase = 'wait';
    this.phaseT = 1.2;
    this.target = 0;
  }

  drawSign(text, color) {
    const g = this.signCanvas.getContext('2d');
    g.clearRect(0, 0, 512, 128);
    g.fillStyle = 'rgba(36,18,64,0.85)';
    g.beginPath(); g.roundRect(8, 8, 496, 112, 28); g.fill();
    g.lineWidth = 8; g.strokeStyle = '#ffcf3a'; g.stroke();
    g.font = '64px "Lilita One", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = '#2a1530'; g.strokeText(text, 256, 68);
    g.fillStyle = color; g.fillText(text, 256, 68);
    this.signTex.needsUpdate = true;
    // Bandeau en haut de l'écran : grand, avec une pastille de la couleur annoncée.
    this.callout = { text, color, swatch: this.phase === 'call' || this.phase === 'drop' ? color : null, key: text + this.round };
  }

  spawn() {
    const pts = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    this.fighters.forEach((f, i) => f.reset(pts[i][0] * STEP, pts[i][1] * STEP, 0));
  }

  camera() { return { pos: new THREE.Vector3(0, 15, 13), look: new THREE.Vector3(0, -0.8, 0.6) }; }

  tileAt(x, z) {
    const a = Math.round(x / STEP) + 1, b = Math.round(z / STEP) + 1;
    if (a < 0 || b < 0 || a > 2 || b > 2) return null;
    const t = this.tiles[a * 3 + b];
    if (Math.abs(x - t.x) > STEP / 2 || Math.abs(z - t.z) > STEP / 2) return null;
    return t;
  }

  isGround(x, z) {
    const t = this.tileAt(x, z);
    if (!t || t.y < -0.25) return false;
    return Math.abs(x - t.x) < T / 2 + 0.2 && Math.abs(z - t.z) < T / 2 + 0.2;
  }

  // Sur la bonne dalle, on résiste mieux : poussée divisée par deux pendant l'annonce,
  // et plus aucune poussée quand il ne reste que cette dalle.
  onSafeTile(f) {
    const t = this.tileAt(f.x, f.z);
    return !!t && t.color === this.target && Math.abs(f.x - t.x) < T / 2 && Math.abs(f.z - t.z) < T / 2;
  }

  knock(f, nx, nz, power, stun, by, friendly) {
    if (this.state === 'play' && (this.phase === 'call' || this.phase === 'drop') && this.onSafeTile(f)) {
      if (this.phase === 'drop') { this.fx.ring(f.x, 0.3, f.z, 0xffe27a, 1.4, 0.3); return; }
      power *= 0.5;
    }
    super.knock(f, nx, nz, power, stun, by, friendly);
  }

  onAction(f) {
    if (f.actCd > 0 || f.stun > 0) return;
    f.actCd = 0.6;
    this.shove(f, 1.7, 1.0, 10);
  }

  updateGame(dt) {
    for (const t of this.tiles) {
      const ty = t.up ? 0 : -9;
      t.y += (ty - t.y) * Math.min(1, dt * (t.up ? 3 : 1.6));
      t.mesh.position.y = t.y - 0.7;
    }
    for (const f of this.fighters) {
      if (f.falling && f.alive && f.y < seaHeight(f.x, f.z, this.time) + 0.4) {
        this.fx.splash(f.x, seaHeight(f.x, f.z, this.time), f.z);
        sfx.splash();
        this.eliminate(f, 'fall');
        f.vy = -1;
      }
      if (!f.alive && f.falling && f.y < -7.5) { f.y = -7.5; f.vy = 0; f.model.root.visible = false; }
    }
    if (this.state !== 'play') return;
    this.phaseT -= dt;
    if (this.phaseT > 0) return;
    const r = this.round;
    switch (this.phase) {
      case 'wait': {
        // Nouvelle disposition, montrée quelques secondes
        const order = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]);
        this.tiles.forEach((t, i) => { t.color = order[i]; t.top.color.set(COLORS[t.color][1]); t.top.metalness = 0; t.top.roughness = 0.5; t.up = true; });
        this.phase = 'show';
        this.phaseT = Math.max(1.4, 3.2 - r * 0.3);
        this.drawSign('Retiens bien !', '#ffffff');
        sfx.goldify();
        break;
      }
      case 'show':
        for (const t of this.tiles) { t.top.color.copy(GOLD); t.top.metalness = 0.8; t.top.roughness = 0.25; }
        this.fx.sparkBurst(0, 0.3, 0, 40, [1, 0.85, 0.4], 6, 0.6, 0.5);
        sfx.goldify();
        this.phase = 'call';
        this.target = Math.floor(rand(0, 9));
        this.phaseT = Math.max(1.7, 3.0 - r * 0.15);
        this.phase = 'call';
        this.drawSign(COLORS[this.target][0] + ' !', COLORS[this.target][1]);
        sfx.count();
        break;
      case 'call':
        for (const t of this.tiles) {
          if (t.color === this.target) { t.top.color.set(COLORS[t.color][1]); t.top.metalness = 0; continue; }
          t.up = false;
          this.fx.dust(t.x, t.z, 4);
        }
        sfx.crumble();
        this.stage.addShake(0.35);
        this.phase = 'drop';
        this.phaseT = 2.2;
        break;
      case 'drop':
        for (const t of this.tiles) t.up = true;
        this.round++;
        this.phase = 'wait';
        this.phaseT = 1.0;
        this.drawSign('Manche ' + (this.round + 1), '#ffcf3a');
        break;
      default:
    }
  }

  updateVisuals() { this.bd.update(this.vt); }
  rankScore() { return 0; }
  hudInfo(f) { return { kind: 'coins', value: f.alive ? 'Tour ' + (this.round + 1) : '' }; }

  botThink(f, b, lvl) {
    b.face = null;
    let goal = null;
    if (this.phase === 'call') {
      const k = (b.mem.recall ??= Math.random() < [0.85, 0.93, 0.98][f.botLevel] - this.round * [0.07, 0.045, 0.025][f.botLevel]);
      const tile = k ? this.tiles.find((t) => t.color === this.target) : (b.mem.guess ??= this.tiles[Math.floor(rand(0, 9))]);
      goal = tile;
    } else {
      b.mem.recall = undefined; b.mem.guess = undefined;
      goal = this.tileAt(f.x, f.z) || this.tiles[4];
    }
    if (this.phase === 'call' && f.actCd <= 0) {
      const ne = this.nearestEnemy(f);
      if (ne && ne.d < 1.6 && Math.random() < lvl.aggr * (this.round < 2 ? 0.15 : 0.5)) { b.face = Math.atan2(ne.f.x - f.x, ne.f.z - f.z); b.act = true; }
    }
    this.steer(b, f.x, f.z, goal.x + ((f.slot % 2) - 0.5) * 0.9, goal.z + (Math.floor(f.slot / 2) - 0.5) * 0.9, 0.2);
  }
}
