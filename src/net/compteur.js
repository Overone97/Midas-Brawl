// Compteur anonyme des parties : quels mini-jeux sont finis, quittés, choisis.
// Le jeu envoie seulement « tel mini-jeu, tel évènement, seul / amis / en ligne ».
// Aucun identifiant, pseudo ni secret ; rien n'est lu ni écrit sur l'appareil.
// La base (orbiluce, 013_midas_compteur.sql) ne garde que des totaux par jour.
// Évènements : lancee, finie, passee (« Finir la manche »), quittee, recommencee,
// choisie (mini-jeu voulu, pas tiré au hasard), combat (combat allé au podium),
// enchaine (un autre combat a suivi). Page fermée en pleine manche : lancee sans fin.
import { apiConfig } from './rankonline.js';

function send(event, games, ctx) {
  apiConfig().then((c) => {
    if (!c) return;
    const headers = { 'Content-Type': 'application/json', apikey: c.key };
    if (c.key.split('.').length === 3) headers.Authorization = 'Bearer ' + c.key;
    return fetch(c.url.replace(/\/$/, '') + '/rest/v1/rpc/midas_compter', {
      method: 'POST', headers, keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer',
      body: JSON.stringify({ p_evenement: event, p_jeux: games, p_contexte: ctx }),
    });
  }).catch(() => {}); // hors ligne : tant pis, le jeu n'attend jamais le compteur
}

let previous = null; // dernier combat allé au podium depuis l'ouverture du jeu

export class Compteur {
  constructor(opts, fighters) {
    const humans = fighters.filter((f) => !f.isBot).length;
    // En ligne, seul l'hôte compte : une manche n'est comptée qu'une fois.
    this.on = humans > 0 && !opts.tutorial && !(opts.net && !opts.net.isHost);
    this.ctx = opts.net ? 'enligne' : humans > 1 ? 'amis' : 'seul';
    this.games = new Set();
    this.current = null;
    if (!this.on) return;
    if (previous) { send('enchaine', previous.games, previous.ctx); previous = null; }
    const chosen = opts.games && opts.games.length === 1 && !opts.challenge && !opts.defi && !opts.first && !opts.sequence;
    if (chosen) send('choisie', [opts.games[0].meta.id], this.ctx);
  }

  start(id) {
    if (!this.on) return;
    this.current = id;
    this.games.add(id);
    send('lancee', [id], this.ctx);
  }

  // Fin de la manche en cours ; sans effet si elle est déjà terminée.
  end(event) {
    if (!this.current) return;
    send(event, [this.current], this.ctx);
    this.current = null;
  }

  podium() {
    if (!this.on || !this.games.size) return;
    previous = { games: [...this.games], ctx: this.ctx };
    send('combat', previous.games, this.ctx);
  }
}
