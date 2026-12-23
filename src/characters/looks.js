// Couleurs des aventuriers. Chaque perso a quatre zones (A, B, C, D) dessinées
// dans assets/masks/ID.png par tools/skinmask.py ; ici on choisit leur couleur,
// leur matière et leur motif. Visage, yeux et petits détails restent d'origine.
//
// Zone : 'couleur' ou { c, d, p, m, r, g }
//   c couleur · d couleur du bas (dégradé) · p force du motif (0 à 1)
//   m métal · r rugosité · g lueur de la zone
// Tenue : pat motif (TEX dans skins.js) · pc couleur du motif (sinon ses propres
//   couleurs) · ps taille du motif · pg lueur du motif · rim [couleur, force] liseré.
const met = (c, r = 0.25, o = {}) => ({ c, m: 0.9, r, ...o });
const T = (o = {}) => ({ c: '#ffffff', p: 1, ...o }); // zone entièrement en motif

const G = '#ffc83d';

// Teinte dominante des motifs en couleurs (pastilles de la boutique, crâne sous un chapeau).
export const PAT_TONE = { nuit: '#26309a', corail: '#ff8a78', jade: '#3fc088', bronze: '#a8743a', argent: '#c9d2de', fantome: '#bff4ff', royal: '#5a1a7a', eclat: '#ffe9a8', orrose: '#f0a890', diamant: '#a8dcff', lave: '#ff5a10', camo: '#6a8042', losange: '#e8384a', facettes: '#d0d4f0', arc: '#3cc45a', pasteque: '#2f9a48', confettis: '#ff9ccc', fleurs: '#1aa8b8' };

// ---------- Tenues à porter sur tous les aventuriers ----------
export const COMMON_LOOKS = {
  nuit: { pat: 'nuit', ps: 1.1, pg: 1.6, rim: ['#5a78ff', 0.5], A: T({ r: 0.4 }), B: T({ r: 0.35, m: 0.2 }), C: met('#ffe08a'), D: { c: '#2a3490', d: '#151a55', r: 0.4 } },
  corail: { pat: 'corail', ps: 1.3, A: T({ r: 0.7 }), B: { c: '#fff1e6', r: 0.7 }, C: { c: '#18b6a6', r: 0.4 }, D: { c: '#ff6f7a', d: '#ffb3a0', r: 0.6 } },
  jade: { pat: 'jade', ps: 0.9, rim: ['#b8ffd8', 0.35], A: T({ r: 0.14 }), B: { c: '#f2f7ea', r: 0.25 }, C: met(G), D: T({ c: '#a8d8c0', r: 0.18 }) },
  bronze: { pat: 'bronze', ps: 0.9, A: T({ m: 0.85, r: 0.38 }), B: T({ c: '#c89070', m: 0.8, r: 0.45 }), C: met('#ffb060', 0.3), D: { c: '#3f9c84', m: 0.4, r: 0.6 } },
  argent: { pat: 'argent', ps: 1.2, rim: ['#ffffff', 0.3], A: T({ m: 0.95, r: 0.2 }), B: { c: '#3b4a6b', m: 0.6, r: 0.3 }, C: met('#8ec5ff', 0.15), D: T({ c: '#b8c4d8', m: 0.9, r: 0.3 }) },
  fantome: { pat: 'fantome', ps: 0.7, pg: 0.35, rim: ['#5fe8ff', 1.5], A: T({ r: 0.35, g: 0.12 }), B: { c: '#8fe6ff', d: '#e8fdff', g: 0.3, r: 0.4 }, C: { c: '#48c8f0', g: 0.6 }, D: { c: '#d8f8ff', d: '#7fd8ff', g: 0.2 } },
  royal: { pat: 'royal', ps: 1.5, A: T({ r: 0.5 }), B: met(G, 0.2), C: { c: '#fff4dc', r: 0.6 }, D: { c: '#7a1f9a', d: '#4a0d6a', r: 0.4 } },
  eclat: { pat: 'eclat', ps: 1.1, pg: 0.25, rim: ['#fff2c0', 0.8], A: T({ m: 0.55, r: 0.18 }), B: { c: '#ffffff', r: 0.25, m: 0.2 }, C: met('#ffb520', 0.15), D: met('#ffe8a8', 0.2) },
  orrose: { pat: 'orrose', ps: 0.9, rim: ['#ffd0c8', 0.4], A: T({ m: 0.8, r: 0.22 }), B: { c: '#fff0ec', r: 0.35 }, C: met('#ffd0a0', 0.2), D: met('#d87a78', 0.28) },
  diamant: { pat: 'diamant', ps: 1.3, pg: 0.2, rim: ['#c8f4ff', 1.1], A: T({ c: '#8cc4ec', m: 0.45, r: 0.05 }), B: T({ c: '#5aa8f0', m: 0.5, r: 0.06 }), C: { c: '#dff4ff', g: 0.15, r: 0.1 }, D: T({ c: '#a088ff', m: 0.5, r: 0.06 }) },
  lave: { pat: 'lave', ps: 1.0, pg: 2.4, pulse: true, rim: ['#ff5a10', 0.7], A: T({ r: 0.85 }), B: T({ c: '#b09090', r: 0.8 }), C: { c: '#ff8a20', g: 0.9 }, D: { c: '#3a2222', d: '#ff5a10', r: 0.7 } },
  // Légendaires : matière vivante (fx, dans paint.js) et aura (aura.js).
  galaxie: { fx: 'galaxie', pat: 'nuit', tone: '#3a1f8a', rim: ['#8a6aff', 0.7], aura: 'planetes', A: T({ r: 0.35 }), B: T({ r: 0.3 }), C: { c: '#8affff', d: '#a86aff', g: 0.45, r: 0.25 }, D: T({ r: 0.35 }) },
  prisme: { fx: 'prisme', pat: 'uni', tone: '#c9a4ff', rim: ['#ffffff', 0.35], aura: 'bulles', A: T({ m: 0.35, r: 0.12 }), B: T({ m: 0.45, r: 0.08 }), C: { c: '#4a3a86', d: '#1c1a48', m: 0.75, r: 0.14, g: 0.1 }, D: T({ m: 0.45, r: 0.08 }) },
};

// ---------- Couleurs propres à chaque aventurier ----------
// [id, nom, prix, monnaie ('or' ou 'cr' = couronnes), tenue]
const CHAR = {
  orso: [
    ['polaire', 'Ours polaire', 180, 'or', { A: { c: '#eef4fa', d: '#c8dcf0' }, B: { c: '#2f7fd0', d: '#1f5aa0' }, C: '#ff8a3a', D: '#34506e' }],
    ['myrtille', 'Forge myrtille', 180, 'or', { A: { c: '#5a48b8', d: '#3f3190' }, B: '#ffb52e', C: '#f4eefc', D: '#2c2450' }],
    ['tigre', 'Ours-tigre', 350, 'or', { pat: 'tigre', pc: '#2a1410', ps: 1.4, A: { c: '#ff9a2e', d: '#ffc070', p: 1 }, B: '#1f7a5a', C: '#fff2dc', D: '#4a2c1c' }],
    ['magma', 'Maître du magma', 8, 'cr', { pat: 'lave', ps: 1.1, pg: 2.6, pulse: true, rim: ['#ff6a10', 0.9], A: T({ r: 0.85 }), B: met(G, 0.25), C: { c: '#3a2020', r: 0.8 }, D: { c: '#ff7a20', d: '#5a1a10', g: 0.35 } }],
  ],
  nixie: [
    ['rosee', 'Rose des sables', 180, 'or', { A: { c: '#e0508a', d: '#a02a68' }, B: { c: '#ffd0e0', d: '#ff9ac0' }, C: '#ffd24a', D: '#ffe6ee' }],
    ['foret', 'Sorcière des bois', 180, 'or', { A: { c: '#3f8a4a', d: '#23582f' }, B: { c: '#ff9a3a', d: '#e0602a' }, C: '#d8408a', D: '#cfe8a0' }],
    ['citrouille', 'Nuit des citrouilles', 350, 'or', { pat: 'etoiles', pc: '#ffb52e', pg: 0.8, ps: 1.6, A: { c: '#3a2360', d: '#20123c', p: 1 }, B: { c: '#ff8a1e', d: '#ffc24a' }, C: '#8fe03a', D: '#ff9a30' }],
    ['aurore', 'Aurore boréale', 10, 'cr', { pat: 'nuit', ps: 1.0, pg: 1.8, rim: ['#5affc8', 1.0], A: T({ r: 0.35 }), B: { c: '#5affc0', d: '#b06aff', g: 0.45 }, C: { c: '#ffe27a', g: 0.5 }, D: { c: '#6a5aff', g: 0.2 } }],
  ],
  clinquant: [
    ['emeraude', 'Baron émeraude', 180, 'or', { A: { c: '#1f9a62', d: '#0f6040' }, B: '#17463a', C: '#e8dcc0', D: met(G) }],
    ['blanc', 'Smoking ivoire', 180, 'or', { A: { c: '#fbf4e6', d: '#e4d4b8' }, B: '#fbf4e6', C: '#2a2430', D: met('#e05050', 0.3) }],
    ['arlequin', 'Arlequin', 350, 'or', { pat: 'losange', ps: 1.3, A: T({ r: 0.5 }), B: '#2b2350', C: '#ffcf4a', D: met('#f0f4ff') }],
    ['midas', 'Doigts d\'or', 10, 'cr', { pat: 'royal', ps: 1.5, rim: ['#ffe28a', 0.7], A: met('#ffc22e', 0.2), B: T({ r: 0.45 }), C: { c: '#5a1a7a', r: 0.4 }, D: met('#fff0c0', 0.12) }],
  ],
  pepita: [
    ['fraise', 'Salopette fraise', 180, 'or', { A: { c: '#e8385a', d: '#b01f48' }, B: '#fff4e4', C: { c: '#5a3420', d: '#3a1e12' }, D: '#2f3a5a' }],
    ['turquoise', 'Mine turquoise', 180, 'or', { A: { c: '#16b0a8', d: '#0c7680' }, B: '#ff5fa0', C: { c: '#ffd24a', d: '#ffb02e' }, D: '#6a3a9a' }],
    ['camo', 'Exploratrice', 350, 'or', { pat: 'camo', ps: 1.5, A: T({ r: 0.8 }), B: '#4f6a34', C: { c: '#d8502a', d: '#a03018' }, D: '#4a3420' }],
    ['cristal', 'Fille des cristaux', 8, 'cr', { pat: 'diamant', ps: 1.5, pg: 0.25, rim: ['#d09aff', 0.9], A: T({ c: '#c890ff', m: 0.4, r: 0.08 }), B: T({ c: '#8ad8ff', m: 0.4, r: 0.06 }), C: { c: '#ff7ae0', d: '#9a5aff', g: 0.25 }, D: '#4a2a90' }],
  ],
  bandelette: [
    ['menthe', 'Momie menthe', 180, 'or', { A: { c: '#a8ecc8', d: '#6accae' }, B: '#ff5a7a', C: '#ff5a7a', D: '#ffffff' }],
    ['rose', 'Barbe à papa', 180, 'or', { A: { c: '#ffb8dc', d: '#a8c8ff' }, B: '#7a4aff', C: '#7a4aff', D: '#fff6a0' }],
    ['nuit', 'Momie de minuit', 350, 'or', { pat: 'etoiles', pc: '#c8ff5a', pg: 0.9, ps: 1.8, A: { c: '#4a3a78', d: '#2c2050', p: 0.9 }, B: { c: '#c8ff3a', g: 0.5 }, C: { c: '#c8ff3a', g: 0.4 }, D: '#f4f0ff' }],
    ['disco', 'Reine du disco', 10, 'cr', { pat: 'facettes', ps: 1.4, pg: 0.35, rim: ['#ff7af0', 0.9], A: T({ m: 0.9, r: 0.16 }), B: { c: '#ff3ac8', g: 0.7 }, C: { c: '#3ae0ff', g: 0.6 }, D: { c: '#ffffff', g: 0.3 } }],
  ],
  krokus: [
    ['corsaire', 'Habit rouge', 180, 'or', { A: { c: '#5cb040', d: '#8fcf50' }, B: { c: '#c8283a', d: '#8a1428' }, C: '#ffcf4a', D: '#3a1a20' }],
    ['lagon', 'Croco du lagon', 180, 'or', { A: { c: '#24b4d8', d: '#7ae8e0' }, B: { c: '#f4ead4', d: '#d0bc98' }, C: '#ff6a3a', D: '#1f4a78' }],
    ['venin', 'Croco venimeux', 350, 'or', { pat: 'taches', pc: '#5a1a9a', ps: 1.7, A: { c: '#b8f03a', d: '#70d020', p: 1 }, B: { c: '#4a2a80', d: '#2a1450' }, C: '#ff4ac0', D: '#2a1450' }],
    ['maudit', 'Capitaine maudit', 10, 'cr', { pat: 'fantome', ps: 0.8, pg: 0.3, rim: ['#3affb0', 1.4], A: { c: '#5affc0', d: '#1f9a88', g: 0.35 }, B: { c: '#1c4a50', d: '#3ad8a8', g: 0.12 }, C: { c: '#b8ffe0', g: 0.6 }, D: { c: '#123a40', r: 0.5 } }],
  ],
  selena: [
    ['rubis', 'Voleuse rubis', 180, 'or', { A: { c: '#b81f3c', d: '#701028' }, B: '#ffb52e', C: '#3a2018', D: '#ff7a8a' }],
    ['neige', 'Ombre des neiges', 180, 'or', { A: { c: '#eaf2fc', d: '#b4cce8' }, B: '#3aa0f0', C: '#5a7088', D: '#ffffff' }],
    ['panthere', 'Panthère', 350, 'or', { pat: 'rosettes', pc: '#1c1020', ps: 1.8, A: { c: '#e8a040', d: '#c87a28', p: 1 }, B: '#20101c', C: '#5a2a18', D: '#fff0d0' }],
    ['neon', 'Ninja néon', 10, 'cr', { pat: 'circuit', pc: '#2affe0', pg: 1.8, ps: 1.3, rim: ['#ff2ad0', 1.1], A: { c: '#1a1a30', d: '#101024', p: 1, r: 0.3 }, B: { c: '#ff2ac0', g: 0.8 }, C: { c: '#2affe0', g: 0.4 }, D: { c: '#2affe0', g: 0.5 } }],
  ],
  rouage: [
    ['cobalt', 'Automate cobalt', 180, 'or', { A: { c: '#2f6ae8', m: 0.6, r: 0.28 }, B: { c: '#ffe03a', g: 1.2 }, C: '#1a2444', D: met('#ffb84a') }],
    ['cuivre', 'Vieux cuivre', 180, 'or', { pat: 'bronze', ps: 0.9, A: T({ m: 0.8, r: 0.4 }), B: { c: '#6affb0', g: 1.1 }, C: '#2a1c18', D: met('#ff9a5a', 0.3) }],
    ['jouet', 'Robot jouet', 350, 'or', { pat: 'pois', pc: '#ffffff', ps: 1.5, A: { c: '#ff4a4a', d: '#ff7a3a', p: 1, r: 0.25 }, B: { c: '#6aff6a', g: 1.2 }, C: '#2a5ad0', D: '#ffd23a' }],
    ['plasma', 'Cœur de plasma', 10, 'cr', { pat: 'circuit', pc: '#5ad8ff', pg: 2.2, ps: 1.2, rim: ['#4ab8ff', 0.8], A: { c: '#2a2e3c', m: 0.8, r: 0.25, p: 1 }, B: { c: '#ff5ad8', g: 1.8 }, C: { c: '#3ac8ff', g: 0.9 }, D: met('#c8d4ea', 0.2) }],
  ],
  seraphin: [
    ['ciel', 'Ange du ciel', 180, 'or', { A: { c: '#7ac0ff', d: '#c8e8ff' }, B: { c: '#f4f4ff', d: '#c8d4f0' }, C: met('#f0f4ff'), D: { c: '#ffffff', d: '#8ac8ff' } }],
    ['cupidon', 'Cupidon', 180, 'or', { A: { c: '#ff6a90', d: '#ffb0c4' }, B: { c: '#8a4a2a', d: '#5a2a18' }, C: met(G), D: { c: '#ffe4ec', d: '#ff90b4' } }],
    ['arcenciel', 'Plumes d\'ara', 350, 'or', { pat: 'arc', ps: 0.62, A: '#fff8ea', B: { c: '#ff8a2a', d: '#ffcf3a' }, C: met(G), D: T({ r: 0.5 }) }],
    ['dechu', 'Ange déchu', 10, 'cr', { pat: 'lave', ps: 1.2, pg: 2.4, pulse: true, rim: ['#b03aff', 0.9], A: { c: '#2a1c3c', d: '#4a1a5a' }, B: { c: '#d8d0f0', d: '#8a7ac0' }, C: { c: '#ff3a5a', g: 1.2 }, D: T({ r: 0.8 }) }],
  ],
  ombrax: [
    ['bleu', 'Diablotin glacé', 180, 'or', { A: { c: '#3a9af0', d: '#8ad8ff' }, B: '#f0f8ff', C: '#2a3a6a', D: '#ffffff' }],
    ['vert', 'Petit lutin', 180, 'or', { A: { c: '#5cc23c', d: '#98e05a' }, B: '#d8502a', C: '#6a3c1e', D: '#ffcf4a' }],
    ['zebre', 'Diable zébré', 350, 'or', { pat: 'zebre', pc: '#1a1020', ps: 1.5, A: { c: '#ff4ab0', d: '#ffa0d4', p: 1 }, B: '#2a1a4a', C: '#2a1a4a', D: '#ffe03a' }],
    ['dore', 'Démon doré', 8, 'cr', { rim: ['#ffe08a', 0.8], A: met('#ffbf2a', 0.22), B: { c: '#fff4d0', m: 0.3, r: 0.3 }, C: { c: '#6a0f28', r: 0.4 }, D: { c: '#ff3a3a', g: 0.6 } }],
  ],
  bambou: [
    ['roux', 'Panda roux', 180, 'or', { A: '#ffcf4a', B: '#2f8a4a', C: { c: '#5a2414', d: '#3a140c' }, D: { c: '#e8703a', d: '#ffb070' } }],
    ['cerisier', 'Cerisier en fleurs', 180, 'or', { A: { c: '#ff8ab8', d: '#ff5a98' }, B: '#ffffff', C: { c: '#7a3a68', d: '#4a1f48' }, D: { c: '#fff0f4', d: '#ffd0e0' } }],
    ['encre', 'Panda zen', 350, 'or', { pat: 'vagues', pc: '#2a78c8', ps: 1.4, A: '#e8483a', B: '#e8483a', C: { c: '#1f4a8a', d: '#12306a' }, D: { c: '#f6fbff', d: '#dcecfa', p: 1 } }],
    ['cosmique', 'Panda cosmique', 10, 'cr', { pat: 'nuit', ps: 1.1, pg: 1.8, rim: ['#c07aff', 0.9], A: { c: '#ffe05a', g: 0.7 }, B: { c: '#ffe05a', g: 0.5 }, C: T({ r: 0.3 }), D: { c: '#e0c8ff', d: '#9a7aff', g: 0.12 } }],
  ],
  gorgo: [
    ['albinos', 'Gorille des neiges', 180, 'or', { A: { c: '#f4f6fc', d: '#c8d4ea' }, B: '#d8344a', C: '#2f9ad8', D: met(G) }],
    ['shérif', 'Shérif du désert', 180, 'or', { A: { c: '#8a5230', d: '#5a301a' }, B: { c: '#e8c07a', d: '#c8944a' }, C: '#d8402a', D: met('#fff0b0') }],
    ['camo', 'Commando jungle', 350, 'or', { pat: 'camo', ps: 1.4, A: { c: '#4a4238', d: '#2c2820' }, B: T({ r: 0.8 }), C: '#ff8a2a', D: '#e8d8a0' }],
    ['titan', 'Titan de foudre', 10, 'cr', { pat: 'eclairs', pc: '#ffe83a', pg: 2.0, ps: 1.0, rim: ['#5a9aff', 1.0], A: { c: '#2a3a8a', d: '#182060', p: 1, r: 0.35 }, B: { c: '#f4f8ff', m: 0.5, r: 0.25 }, C: { c: '#ffe83a', g: 0.8 }, D: { c: '#ffe83a', g: 0.5 } }],
  ],
  nanou: [
    ['verte', 'Pas encore mûre', 180, 'or', { A: { c: '#8fdc3a', d: '#c8ee5a' }, B: '#ff9a2a', C: '#ffffff' }],
    ['myrtille', 'Banane bleue', 180, 'or', { A: { c: '#4a8af8', d: '#9ad0ff' }, B: '#ffd23a', C: '#fff0c0' }],
    ['pasteque', 'Fausse pastèque', 350, 'or', { pat: 'pasteque', ps: 1.0, A: T({ r: 0.35 }), B: '#ff3a5a', C: '#ff8aa0' }],
    ['midas', 'Banane en or', 8, 'cr', { rim: ['#fff0b0', 0.8], A: met('#ffc22a', 0.16), B: { c: '#7a1f9a', r: 0.3 }, C: met('#fff0d0', 0.2) }],
  ],
  moutardo: [
    ['veggie', 'Tout légume', 180, 'or', { A: { c: '#d8b06a', d: '#b8884a' }, B: { c: '#6cc040', d: '#4a9a2c' }, C: '#ff5a3a', D: '#2f8a4a' }],
    ['choco', 'Choco-fraise', 180, 'or', { A: { c: '#7a4426', d: '#54290f' }, B: { c: '#ff8ab0', d: '#ff5a90' }, C: '#fff6e8', D: '#ff5a90' }],
    ['sesame', 'Pain aux pépites', 350, 'or', { pat: 'confettis', ps: 1.4, A: T({ r: 0.5 }), B: { c: '#c878ff', d: '#9a4ae0' }, C: '#3ae0e0', D: '#9a4ae0' }],
    ['piment', 'Extra piquant', 8, 'cr', { pat: 'lave', ps: 1.2, pg: 2.4, pulse: true, rim: ['#ff5a10', 0.8], A: T({ r: 0.85 }), B: { c: '#ff3a1a', d: '#ffb02a', g: 0.35 }, C: { c: '#ffe83a', g: 0.8 }, D: '#2a1414' }],
  ],
  jlcrabs: [
    ['bleu', 'Crabe bleu', 180, 'or', { A: { c: '#2f8af0', d: '#6ac0ff' }, B: '#fff4dc', C: '#8a4a2a', D: '#ffd24a' }],
    ['vacances', 'Chemise de vacances', 180, 'or', { pat: 'fleurs', ps: 1.7, A: { c: '#ff6a3a', d: '#ff9a5a' }, B: T({ r: 0.7 }), C: { c: '#f4e4c0', d: '#d8c090' }, D: '#6a3418' }],
    ['ermite', 'Crabe léopard', 350, 'or', { pat: 'rosettes', pc: '#4a1a5a', ps: 1.5, A: { c: '#ffb03a', d: '#ffd87a', p: 1 }, B: '#2a2438', C: '#7a3a9a', D: '#2a1a30' }],
    ['pdg', 'Le grand patron', 10, 'cr', { pat: 'royal', ps: 1.7, rim: ['#ffe28a', 0.7], A: met('#ffbe28', 0.2), B: { c: '#ffffff', r: 0.4 }, C: T({ r: 0.45 }), D: { c: '#f4f0ff', r: 0.3 } }],
  ],
};

export const CHAR_SKINS = Object.entries(CHAR).flatMap(([char, list]) => list.map(([k, name, price, cur, look]) => ({ id: char + '-' + k.normalize('NFD').replace(/[^\w]/g, ''), char, name, price, cur, look })));
const BY_ID = Object.fromEntries(CHAR_SKINS.map((s) => [s.id, s.look]));
export const lookOf = (id) => BY_ID[id] || COMMON_LOOKS[id] || null;
