# Midas Brawl

Party game d'arène pour 1 à 4 joueurs, jouable dans le navigateur. Un trésor maudit change en or tout ce qu'il touche : huit aventuriers rivaux s'affrontent dans des mini-jeux courts et nerveux pour la couronne d'or.

Univers, personnages, musiques et visuels sont 100 % originaux et générés par le code (aucun fichier externe hormis la police Lilita One, licence OFL).

## Jouer

Ouvrir `docs/index.html` dans un navigateur récent (Chrome, Edge, Firefox). Tout tient dans ce fichier.

| | Déplacer | Action | Saut / esquive |
|---|---|---|---|
| Clavier gauche | ZQSD (ou WASD) | Espace ou F | Maj gauche ou G |
| Clavier droit | Flèches | Entrée | Maj droite |
| Manette | Stick ou croix | A | B |

Pause : Échap ou Start. Sur l'écran de sélection, chaque joueur rejoint en appuyant sur sa touche d'action ; les places vides sont tenues par des bots (facile, normal, difficile).

## Contenu (étape 1)

- 8 personnages : Orso, Nixie, Baron Clinquant, Pépita, Tutti Bandelette, Capitaine Krokus, Séléna, Rouage.
- 3 mini-jeux, un par famille : **Dalles d'Or** (pousse-pousse), **Caisses en Folie** (lancer), **Gardiens du Coffre** (but). Variante corsée débloquée en gagnant une fois le mini-jeu.
- Mode **Combat libre** : mini-jeu, nombre de manches, équipes (chacun pour soi, 2 contre 2, 1 contre 3), niveau des bots. Points par manche et podium animé.

## Développement

```sh
npm install
npm run build        # construit dist/index.html (un seul fichier autonome)
npm run publish      # build + copie dans docs/ (GitHub Pages)
```

Tests (Chromium via Playwright) : `node tools/flow.mjs` (combat de bots complet jusqu'au podium), `node tools/menus.mjs` (parcours des menus au clavier), `node tools/pad.mjs` (manette simulée), `node tools/shots.mjs` (captures des mini-jeux).

### Organisation du code

- `src/engine/` : moteur (rendu Three.js, caméra, effets, décor, réglages)
- `src/input/` : claviers et manettes
- `src/characters/` : personnages (données, modèles 3D, combattant)
- `src/minigames/` : un fichier par mini-jeu, plus le socle commun `base.js`
- `src/modes/` : modes de jeu (Combat libre)
- `src/ui/` : interface (menus, sélection, HUD, styles)
- `src/audio/` : musique et bruitages générés (Web Audio API)

## Feuille de route

1. Moteur, sélection, 3 mini-jeux, Combat libre ✅
2. 12 mini-jeux, bots, Tournoi, classement local
3. Mode Aventure avec boss et sauvegarde
4. Défis, classement en ligne, finitions et PWA
