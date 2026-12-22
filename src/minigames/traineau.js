// Mini-jeu « Traîneau au Bord » (famille Réflexes) : chaque traîneau file vers
// la falaise. Appuie pour freiner : il glisse encore, de moins en moins vite.
// Le plus proche du bord marque le plus de points, celui qui dépasse tombe.
import { floorMaterial, stoneMaterial, rockMaterial, radialMaterial } from '../engine/materials.js';
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop, seaHeight } from '../engine/backdrop.js';
import { SHARED_GOLD } from './decor.js';
import { sfx, cry } from '../audio/audio.js';
import { rand } from '../engine/util.js';

// Piste longue : on a le temps de voir venir le bord et de choisir son moment.
const START = -40, EDGE = 8.5, LANE = 2.3;
const COAST = 0.35, BRAKE = 5.2;

function makeSled(color) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.32, 1.05), new THREE.MeshStandardMaterial({ color, roughness: 0.45 }));
  body.position.y = 0.36;
  body.castShadow = true;
  g.add(body);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.6, 1.05), body.material);
  back.position.set(-0.78, 0.66, 0);
  back.castShadow = true;
  g.add(back);
  for (const s of [-0.42, 0.42]) {
    const run = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.1), SHARED_GOLD);
    run.userData.sharedMat = true;
    run.position.set(0.05, 0.06, s);
    g.add(run);
    const curl = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 12, Math.PI), SHARED_GOLD);
    curl.userData.sharedMat = true;
    curl.position.set(1.05, 0.28, s);
    curl.rotation.z = -Math.PI / 2;
    g.add(curl);
    for (const px of [-0.5, 0.5]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), SHARED_GOLD);
      leg.userData.sharedMat = true;
      leg.position.set(px, 0.17, s);
      g.add(leg);
    }
  }
  return g;
}

function makeFlag(color) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), SHARED_GOLD);
  pole.userData.sharedMat = true;
  pole.position.y = 0.8;
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.38), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.6 }));
  cloth.position.set(0.3, 1.38, 0);
  g.add(pole, cloth);
  return g;
}

export class Traineau extends MiniGame {
  static meta = {
    id: 'traineau', name: 'Traîneau au Bord', family: 'reflexes', world: 'plaine', duration: 999,
    rule: 'Appuie pour freiner ton traîneau : il glisse encore un peu. Arrête-toi au plus près du bord sans tomber !',
    controls: { action: 'Freiner', jump: '—' },
    tips: ['Plus tu vas vite, plus tu glisses après le freinage', 'Le plus proche du bord gagne 3 points'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'plaine');
    const n = this.fighters.length;
    this.laneZ = this.fighters.map((_, i) => (i - (n - 1) / 2) * LANE);
    const halfW = (n * LANE) / 2 + 0.8;
    // Falaise de glace dorée
    const top = floorMaterial({ a: '#fff6e4', b: '#f6ead2', line: '#e8b860', tiles: 4, rx: (EDGE - START + 3) / 6, ry: (halfW * 2) / 6 });
    const side = stoneMaterial('#d8a860', 6, 2);
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(EDGE - START + 3, 7, halfW * 2), [side, side, top, side, side, side]);
    cliff.position.set((EDGE + START - 3) / 2, -3.5, 0);
    cliff.receiveShadow = true;
    this.group.add(cliff);
    // Couloirs, graduations et zone dorée près du bord
    const groove = new THREE.MeshStandardMaterial({ color: 0xf1dcb0, roughness: 0.3 });
    const zones = [[3, 0xffe9a0], [1.5, 0xffc84a], [0.5, 0xff7a3a]];
    for (const z of this.laneZ) {
      const lane = new THREE.Mesh(new THREE.BoxGeometry(EDGE - START + 2, 0.04, 1.5), groove);
      lane.position.set((EDGE + START - 2) / 2, 0.02, z);
      lane.receiveShadow = true;
      this.group.add(lane);
      for (const [w, c] of zones) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 1.5), new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, emissive: c, emissiveIntensity: 0.15 }));
        m.position.set(EDGE - w / 2, 0.035, z);
        this.group.add(m);
      }
      for (let x = Math.ceil(START); x < EDGE; x += 2) {
        const tick = new THREE.Mesh(this.tickGeo || (this.tickGeo = new THREE.BoxGeometry(0.06, 0.05, 1.5)), this.tickMat || (this.tickMat = new THREE.MeshBasicMaterial({ color: 0xd8b07a })));
        tick.position.set(x, 0.045, z);
        this.group.add(tick);
      }
    }
    // Bord : liseré rouge et or
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, halfW * 2), new THREE.MeshStandardMaterial({ color: 0xff3b4e, emissive: 0x5a0010 }));
    lip.position.set(EDGE - 0.09, 0.06, 0);
    this.group.add(lip);
    // Rampe de départ
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2, 1.2, halfW * 2), side);
    ramp.position.set(START - 2.2, 0.6, 0);
    ramp.castShadow = true;
    this.group.add(ramp);
    this.sleds = this.fighters.map((f, i) => {
      const m = makeSled(f.color);
      this.group.add(m);
      return { mesh: m, x: START, y: 0, v: 0, vy: 0, braked: false, stopped: false, fell: false, z: this.laneZ[i], flag: null, bot: 0 };
    });
    this.tries = this.variant ? 4 : 3;
    this.tryN = 0;
    this.phase = 'ready';
    this.phaseT = 0;
  }

  spawn() {
    this.fighters.forEach((f, i) => { f.reset(START, this.laneZ[i], Math.PI / 2); f.score = 0; f.last = null; });
    this.resetTry();
  }

  resetTry() {
    this.phase = 'ready';
    this.phaseT = 0;
    const v0 = rand(9.5, 12.5);
    this.sleds.forEach((s, i) => {
      s.x = START; s.y = 0; s.vy = 0; s.braked = false; s.stopped = false; s.fell = false;
      s.v = this.variant ? rand(9, 13.5) : v0;
      const f = this.fighters[i];
      f.x = START; f.z = s.z; f.y = 0.4; f.victory = null; f.model.root.visible = true;
      // Les bots visent un point de freinage, avec une erreur selon leur niveau.
      const err = [1.5, 0.75, 0.3][f.botLevel] ?? 1;
      const margin = 0.25 + Math.abs(rand(-1, 1)) * err + (Math.random() < [0.25, 0.12, 0.04][f.botLevel] ? -rand(0.4, 1.2) : 0);
      s.bot = EDGE - (s.v * s.v) / (2 * BRAKE) - margin;
    });
  }

  // La caméra suit le traîneau de tête, puis se cale sur le bord.
  camera() {
    let lead = START;
    if (this.sleds && this.phase !== 'ready') for (const s of this.sleds) if (!s.fell) lead = Math.max(lead, s.x);
    if (this.phase === 'show') lead = EDGE;
    const cx = Math.max(START + 9.5, Math.min(0.5, lead + 4));
    return { pos: new THREE.Vector3(cx, 14, 18.5), look: new THREE.Vector3(cx, -1.2, 0) };
  }
  speedMul() { return 0; }
  canJump() { return false; }
  isGround() { return true; }
  constrain(f) { const s = this.sleds[this.fighters.indexOf(f)]; f.x = s.x; f.z = s.z; f.y = s.y + 0.42; f.vy = 0; f.onGround = true; }
  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }

  onAction(f) {
    const s = this.sleds[this.fighters.indexOf(f)];
    if (this.phase !== 'slide' || s.braked || s.fell) return;
    s.braked = true;
    sfx.whoosh();
    this.fx.dust(s.x + 0.6, s.z, 10);
  }

  updateGame(dt) {
    if (this.state !== 'play') return;
    this.phaseT += dt;
    if (this.phase === 'ready') {
      if (this.phaseT > 1.4) {
        this.phase = 'slide'; this.phaseT = 0;
        sfx.go();
        this.events.push({ type: 'msg', text: 'Essai ' + (this.tryN + 1) + ' / ' + this.tries, color: '#ffe08a' });
      }
      return;
    }
    if (this.phase === 'slide') {
      let moving = 0;
      this.sleds.forEach((s, i) => {
        const f = this.fighters[i];
        if (s.stopped) return;
        if (f.isBot && !s.braked && s.x >= s.bot) this.onAction(f);
        if (s.x <= EDGE) {
          s.v = Math.max(0, s.v - (s.braked ? BRAKE : COAST) * dt);
          s.x += s.v * dt;
          if (s.braked && Math.random() < 0.5) this.fx.dust(s.x - 0.5, s.z + rand(-0.4, 0.4), 1);
          if (s.v <= 0) { s.stopped = true; return; }
        } else {
          // Chute dans la mer d'or
          if (!s.fell) { s.fell = true; sfx.fall(); s.vy = 1; this.events.push({ type: 'msg', text: f.def.name + ' tombe !', color: '#ff6b6b' }); }
          s.vy -= 26 * dt;
          s.y += s.vy * dt;
          s.x += s.v * 0.6 * dt;
          if (s.y < seaHeight(s.x, s.z, this.time) && !s.splashed) {
            s.splashed = true;
            this.fx.splash(s.x, seaHeight(s.x, s.z, this.time), s.z);
            sfx.splash();
          }
          if (s.y < -9) { s.stopped = true; f.model.root.visible = false; return; }
        }
        moving++;
      });
      if (!moving) this.score();
      return;
    }
    if (this.phase === 'show' && this.phaseT > 2.6) {
      this.tryN++;
      if (this.tryN >= this.tries) { this.duration = this.time; return; }
      for (const s of this.sleds) s.splashed = false;
      this.resetTry();
    }
  }

  score() {
    this.phase = 'show'; this.phaseT = 0;
    const ok = this.sleds.map((s, i) => ({ s, f: this.fighters[i], d: EDGE - s.x })).filter((o) => !o.s.fell).sort((a, b) => a.d - b.d);
    const pts = [3, 2, 1];
    let place = 0;
    ok.forEach((o, k) => {
      // Égalité au centimètre : mêmes points.
      if (k === 0 || Math.round(o.d * 100) !== Math.round(ok[k - 1].d * 100)) place = k;
      const p = pts[place] || 0;
      o.f.score += p;
      o.f.last = o.d;
      if (o.s.flag) this.group.remove(o.s.flag);
      o.s.flag = makeFlag(o.f.color);
      o.s.flag.position.set(o.s.x + 0.85, 0, o.s.z + 0.55);
      this.group.add(o.s.flag);
      if (place === 0) {
        o.f.victory = 0;
        cry(o.f.def.cry);
        this.fx.coinBurst(o.s.x, 1.5, o.s.z, 14, 5, 0.2);
        this.stage.addShake(0.2);
      }
    });
    for (const [i, s] of this.sleds.entries()) if (s.fell) this.fighters[i].last = -1;
    if (ok.length) {
      const b = ok[0];
      this.events.push({ type: 'msg', text: b.f.def.name + ' : ' + b.d.toFixed(2).replace('.', ',') + ' m du bord !', color: b.f.color });
      sfx.point();
    } else this.events.push({ type: 'msg', text: 'Tout le monde à l\'eau !', color: '#ffffff' });
  }

  botThink(f, b) { b.mx = 0; b.mz = 0; }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    for (const [i, s] of this.sleds.entries()) {
      s.mesh.position.set(s.x, s.y, s.z);
      s.mesh.rotation.z = s.fell ? Math.max(-1.2, s.vy * 0.08) : 0;
      if (this.phase !== 'show' && this.fighters[i].victory != null) this.fighters[i].victory = null;
    }
    void dt;
  }

  rankScore(f) { return this.fighters.filter((o) => o.team === f.team).reduce((s, o) => s + o.score, 0); }
  hudInfo(f) {
    const last = f.last == null ? '' : f.last < 0 ? ' · plouf' : ' · ' + f.last.toFixed(2).replace('.', ',') + ' m';
    return { kind: 'coins', value: f.score + ' pts' + last };
  }
}
