# Midas Brawl

Party game d'arène pour 1 à 4 joueurs, jouable dans le navigateur. Un trésor maudit change en or tout ce qu'il touche : quatorze aventuriers rivaux s'affrontent dans des mini-jeux courts et nerveux pour la couronne d'or.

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

- 15 personnages : Orso, Nixie, Baron Clinquant, Pépita, Tutti Bandelette, Capitaine Krokus, Séléna, Rouage, Séraphin (ange), Ombrax (diablotin), Bambou (panda), Gorgo (gorille), Nanou (banane), Moutardo (hot-dog), JL Crabs (premier vrai modèle 3D : généré par IA image vers 3D, converti par `tools/glb2js.py`, squelette posé automatiquement).
- 20 mini-jeux en 6 familles (variante corsée débloquée en gagnant une fois le mini-jeu) :
  - Pousse-pousse : Dalles d'Or, Ring Tournant, Banquise d'Or, Trône du Roi
  - Lancer : Caisses en Folie, Labyrinthe à Bombes, Balles Rebondissantes
  - But : Gardiens du Coffre (anneau qui attrape les balles)
  - Course et collecte : Peinture Dorée, Pluie de Pièces, Course du Trésor, Mât de Cocagne, Tape-Taupes
  - Réflexes : Mémoire du Roi, Réflexe Doré, Traîneau au Bord, Compte les Trésors
  - Survie : Pomme Maudite, La Grande Cavale (course d'obstacles), Balai du Roi
- Mode **Combat libre** : mini-jeu, nombre de manches, équipes (chacun pour soi, 2 contre 2, 1 contre 3), niveau des bots. Points par manche et podium animé.
- **Couronne de Midas** : dès la 2e manche, le meneur porte une couronne qui brille. Un rival qui le frappe la lui vole et gagne +1 point ; les bots visent le porteur.
- **Roue du chaos** (réglable : toutes les 3 manches, à chaque manche, désactivée ; jamais en classé) : Gravité lunaire, Sol savonné, Tous géants, Mini-format, Turbo, Pièces doubles.
- **Éliminations** : arrêt sur image, gong doré, gerbe de pièces ; 5 pièces ramassables (2 pièces d'or chacune) jaillissent sur l'arène.
- **Niveau de compte et Profil** : XP à chaque manche et combat, paliers en pièces d'or ; sauvegarde en ligne (compte invité, puis Google) et effacement des données depuis le Profil. Test : `node tools/cloud.mjs`.
- **Coffre du jour** (série de 7 jours, tenue Or royal), **10 badges** (tenue Éclat du champion à 5 badges), **Défi du jour** (même mini-jeu et même chaos pour tous, 3 essais, classement mondial du jour ; base : migration orbiluce 012).
- **Emotes** (rire, clin d'œil, grimace, pièce) : touches 1-4 (clavier gauche), 7-0 (clavier droit), gâchettes LB/RB/LT/RT, boutons en haut du téléphone. Synchronisées en ligne.
- **Jouer en ligne** : salon à code, lien d'invitation, partie synchronisée entre amis.
- **Classé** : rangs Bronze, Argent, Or, Platine, Diamant (3 divisions), Maître, Grand Maître, Challenger. Adversaires bots de niveau 1 à 20 selon les points. Classement local : les rivaux sont des bots, toujours marqués BOT.
- **Pseudo** : crayon dans Classé, dans le classement et dans le Profil (test : tools/pseudo.mjs) ; gros mots refusés, listes dans src/meta/rude.js (test : tools/filtre.mjs).
- **Compteur anonyme** : src/net/compteur.js envoie les manches lancées, finies, quittées, etc. ; la base ne garde que des totaux par jour (orbiluce, 013_midas_compteur.sql, vue fondateur.midas_minijeux). Un nouveau mini-jeu est compté tout seul, seul son nom complet est à ajouter à la vue (test : tools/compteur.mjs).
- **Amis** : pseudo et code ami, amis en ligne, invitation dans un salon (pas de discussion, rien enregistré sur un serveur).
- **Téléphone-manette** : un QR code s'affiche à la sélection des persos ; chaque ami le scanne et son téléphone devient une manette (joystick, A, B), jusqu'à 4.
- **Classement en ligne** : vrais joueurs du mode Classé (base Supabase partagée avec Orbiluce, objets `midas_*`, migration `orbiluce/supabase/migrations/008_midas_brawl.sql`) ; points calculés par le serveur.
- **Boutique** : cabine d'essayage. Couleurs (4 par perso dans `src/characters/looks.js`, plus les communes) et 19 chapeaux 3D (`hats.js`, réglage par tête dans `heads.js`), en pièces d'or ou en **couronnes** (gagnées en remportant des combats). Zones de couleur : `assets/masks/`, générées par `tools/skinmask.py`. Légendaires (2 tenues animées, `paint.js` et `aura.js`, et 2 chapeaux) : 99 victoires en Coupe de Midas ; le prix de 2,99 € est affiché, sans paiement. 2 tenues premium en gemmes (achat de gemmes pas encore ouvert).

## Version PC (Windows)

Installeur : https://github.com/overone97/Midas-Brawl/releases/latest/download/Midas-Brawl-Setup.exe

- `pc/` : application Electron. Un petit lanceur vérifie les nouveautés, puis le jeu s'ouvre dans sa fenêtre (F11 : plein écran). Le jeu est livré avec l'installeur, donc jouable sans Internet.
- **Mise à jour du jeu** : `npm run publish` écrit `docs/version.json` ; dès que le site est en ligne, l'application télécharge les fichiers changés au lancement. Rien d'autre à faire. Après une fusion de branches, relancer `npm run publish`.
- **Mise à jour du programme** (seulement si `pc/` change) : augmenter `version` dans `pc/package.json` et pousser sur `main` ; `.github/workflows/pc.yml` construit, teste sur Windows et publie.
- Dans le code du jeu, `src/engine/pc.js` : `PC` (null dans un navigateur) et `publicUrl()` pour tout lien à partager.
- Connexion Google : navigateur du joueur, puis `docs/connexion-pc.html` rappelle l'application (`midasbrawl://`). Tests : `node tools/cloud-pc.mjs`, `cd pc && npm test`.

## Développement

```sh
npm install
npm run build        # construit dist/index.html (un seul fichier autonome)
npm run publish      # build + copie dans docs/ (GitHub Pages)
```

Tests (Chromium via Playwright) : `node tools/flow.mjs` (combat de bots complet jusqu'au podium), `node tools/menus.mjs` (parcours des menus au clavier), `node tools/pad.mjs` (manette simulée), `node tools/shots.mjs` (captures des mini-jeux), `node tools/allgames.mjs` (une manche de bots par jeu), `node tools/human.mjs` (appuis clavier réels ; `?demo=<jeu>&human=1` met le joueur 1 au clavier), `node tools/online.mjs [--relay]`, `node tools/shop.mjs`, `node tools/wardrobe.mjs sortie.jpg propres:orso` (planches de tenues et chapeaux), `node tools/ranked.mjs`, `node tools/contacts.mjs` (amis et invitations via le faux serveur), `node tools/phones.mjs [--relay]` (téléphone-manette), `tools/api-mock.mjs` (faux serveur du classement, utilisé par ranked.mjs), `node tools/playtest.mjs [jeux] [variantes] [équipes]` (playtest des bots sur les 20 jeux × variantes × modes d'équipe : erreurs, NaN, manches bloquées ou trop courtes), `node tools/chars.mjs [sortie] [ids]` (planches de personnages sous 4 angles).

### Organisation du code

- `src/engine/` : moteur (rendu Three.js, caméra, effets, décor, réglages)
- `src/input/` : claviers et manettes
- `src/characters/` : personnages (données, modèles 3D, combattant)
- `src/minigames/` : un fichier par mini-jeu, plus le socle commun `base.js`
- `src/modes/` : modes de jeu (Combat libre)
- `src/ui/` : interface (menus, sélection, HUD, styles)
- `src/audio/` : musique et bruitages (Web Audio API) ; les bruitages sont dans `assets/sfx/` (CC0), préparés par `tools/sfx-prep.mjs` et intégrés au build

## Feuille de route

1. Moteur, sélection, 3 mini-jeux, Combat libre ✅
2. 12 mini-jeux, bots, Tournoi, classement local
3. Mode Aventure avec boss et sauvegarde
4. Défis, classement en ligne, finitions et PWA

## Coupes de Midas
5 coupes de 4 manches à thème jouées dans l'ordre (src/modes/cups.js), trophée sur le podium, +100 pièces, badges Porteur de trophée et Collectionneur. Option « Coupe de Midas » dans Combat libre et le salon en ligne. Démo : `?demo=all&cup=2`. 

## Finale en cas d'égalité
Mêmes points en tête après la dernière manche : les ex æquo (et eux seuls) jouent une finale sur Peinture Dorée, le vainqueur prend 1 point. Encore à égalité : nouvelle finale entre ceux qui restent, 3 au plus. Option « Finale si égalité » dans Combat libre et le salon en ligne, toujours active ailleurs, jamais dans le défi du jour. Test : `node tools/finale.mjs`. Démo sans finale : `?finale=0`.

## Lot 5 : 5 nouveaux mini-jeux (25 au total)
Poules d'Or (poules.js), Sculpture Vivante (sculpture.js), Patate Dorée (patate.js, plateau qui penche ; toucher une patate expédie hors de l'arène, Action la frappe vers un rival), Enchères de Midas (encheres.js), Tondeuse Royale (tondeuse.js). 6e coupe : Jardin Royal.

## 3 mini-jeux de plus (28 au total)
L'Objet Volé (vole.js, trésors dans tresors.js), La Danse de Midas (danse.js), Gonfle le Dragon (dragon.js). Toute la difficulté est dans les tableaux EASY/HARD et RULES en haut de chaque fichier. `node tools/equilibre.mjs [manches] [jeux]` simule des centaines de manches (réussite par longueur, durée, victoires par profil).

## Vrais modèles 3D
Modèles des persos dans assets/models/ID.bin (python3 tools/glb2bin.py in.glb assets/models/ID.bin [--rot 90] [--cut Y]), squelette par zones dans src/characters/assets.js (RIGS). Copiés dans dist/models et docs/models au build, chargés au démarrage ; sans fichier, le perso garde ses formes simples. Tests : ?nomodels=1 pour sauter le chargement.

## Animations des personnages

- `tools/rig.py entrée.bin sortie.bin tools/rigs/ID.json` décolle les bras et pose le squelette (originaux dans `assets/models-src/`).
- `src/characters/rigpose.js` = moteur de poses, `src/characters/moves.js` = gestes de chacun, `src/characters/clips-data.js` = animations de base de Quaternius (quaternius.com, CC0 1.0), converties par `tools/bake-anims.mjs`.
- Vérifier à l'œil : `node tools/poses.mjs ID sortie.jpg`, `node tools/closeup.mjs sortie.jpg gorgo:win@1,orso:run@1`.

## Version mobile
Sur téléphone et tablette (pointeur principal tactile, `src/engine/device.js`), le même lien ouvre une interface adaptée : joystick flottant, boutons A et B, écrans compacts à l'horizontale (`src/ui/touch.js`, `src/ui/touch.css`), rendu allégé (textures 512, moins de persos au menu). `?tactile=1` la force sur PC, `?tactile=0` la coupe. Installation sur l'écran d'accueil : `src/ui/install.js`, `src/pwa/` (manifeste et service worker), icônes par `tools/icons.mjs`. Tests : `node tools/mobile.mjs [captures] [iphone|petit|android|ipad] [menus|combat]` et `node tools/mobile-online.mjs`.
- `node tools/mobile-lisible.mjs [captures] [menu,tuto,jeux…]` : format iPhone Pro Max, la scène remplit l'écran et aucun texte ne descend au milieu de l'arène.
