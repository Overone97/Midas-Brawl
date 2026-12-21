// Un combattant sur l'arène : position, vitesse, état, et son modèle 3D.
import { CharacterModel } from './model.js';
import { SLOT_COLORS } from './roster.js';

export const BOT_LEVELS = [
  { name: 'Facile', react: 0.42, err: 0.6, dodge: 0.12, aggr: 0.45, speed: 0.82 },
  { name: 'Normal', react: 0.22, err: 0.3, dodge: 0.45, aggr: 0.75, speed: 0.95 },
  { name: 'Difficile', react: 0.09, err: 0.1, dodge: 0.85, aggr: 1, speed: 1 },
];

export class Fighter {
  constructor({ slot, def, dev = null, botLevel = 1, team = slot, skin = null }) {
    this.slot = slot;
    this.def = def;
    this.dev = dev; // null => bot
    this.isBot = !dev;
    this.botLevel = botLevel;
    this.bot = BOT_LEVELS[botLevel];
    this.team = team;
    this.color = SLOT_COLORS[slot];
    this.model = new CharacterModel(def, skin);
    this.skin = skin;
    this.radius = 0.55;
    this.mass = def.weight;
    this.in = { mx: 0, mz: 0, action: false, jump: false, actionPressed: false, jumpPressed: false };
    this.brain = { t: Math.random() * 0.2, mx: 0, mz: 0, face: null, mem: {} };
    this.reset(0, 0, 0);
  }

  get label() { return this.isBot ? 'CPU' : 'J' + (this.slot + 1); }

  reset(x, z, facing) {
    this.x = x; this.z = z; this.y = 0;
    this.radius = 0.55;
    this.vx = 0; this.vz = 0; this.vy = 0;
    this.kx = 0; this.kz = 0;
    this.facing = facing;
    this.onGround = true;
    this.falling = false;
    this.alive = true;
    this.elimTime = Infinity;
    this.stun = 0;
    this.invul = 0;
    this.dashT = 0;
    this.dashCd = 0;
    this.actCd = 0;
    this.score = 0;
    this.hp = 0;
    this.carry = null;
    this.statue = false;
    this.victory = null;
    this.model.setGold(0, true);
    this.model.root.visible = true;
    this.model.root.position.set(x, 0, z);
    this.model.root.rotation.set(0, facing, 0);
  }
}
