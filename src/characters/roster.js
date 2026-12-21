// Les 8 aventuriers de Midas Brawl. Tous originaux.
// speed / weight : petites différences de ressenti (1 = moyenne).
export const ROSTER = [
  {
    id: 'orso', name: 'Orso', title: 'le Fondeur', color: '#e4572e',
    desc: 'Ours forgeron au cœur tendre. Lourd, dur à pousser.',
    speed: 0.92, weight: 1.3, victory: 'flex',
    cry: { base: 105, notes: [[1, 0.13, 'o'], [1.25, 0.28, 'o', -0.2]], raw: 0.15 },
  },
  {
    id: 'nixie', name: 'Nixie', title: 'la Chapardeuse', color: '#18b6a6',
    desc: 'Voleuse de lune, légère et très rapide.',
    speed: 1.12, weight: 0.82, victory: 'backflip',
    cry: { base: 520, notes: [[1, 0.08, 'i'], [1.2, 0.08, 'i'], [1.5, 0.2, 'i', 0.15]] },
  },
  {
    id: 'clinquant', name: 'Baron Clinquant', title: 'le Collectionneur', color: '#8a4fe0',
    desc: 'Aristocrate ruiné qui veut tout racheter en or.',
    speed: 1.0, weight: 1.0, victory: 'bow',
    cry: { base: 190, notes: [[1.3, 0.1, 'a'], [1.15, 0.1, 'a'], [1, 0.1, 'a'], [0.85, 0.22, 'o']], gap: 0.03 },
  },
  {
    id: 'pepita', name: 'Pépita', title: 'la Mineuse', color: '#f59a1b',
    desc: 'Mineuse intrépide, toujours une pépite d\'avance.',
    speed: 1.04, weight: 0.96, victory: 'spin',
    cry: { base: 330, notes: [[1, 0.12, 'a', 0.1], [1.4, 0.26, 'u', 0.25]] },
  },
  {
    id: 'bandelette', name: 'Tutti Bandelette', title: 'la Momie Danseuse', color: '#2fb4e8',
    desc: 'Momie millénaire qui a gardé le rythme.',
    speed: 0.98, weight: 1.02, victory: 'dance',
    cry: { base: 170, notes: [[1, 0.5, 'u', 0.4]], vibrato: 6.5, wave: 'triangle', raw: 0.2 },
  },
  {
    id: 'krokus', name: 'Capitaine Krokus', title: 'le Corsaire', color: '#3fae4a',
    desc: 'Crocodile pirate, fort comme une ancre.',
    speed: 0.95, weight: 1.18, victory: 'sword',
    cry: { base: 130, notes: [[1, 0.42, 'r', -0.15]], vibrato: 18, raw: 0.3 },
  },
  {
    id: 'selena', name: 'Séléna', title: 'des Lunes', color: '#3d6ef0',
    desc: 'Sorcière des marées qui fait léviter l\'or.',
    speed: 1.03, weight: 0.9, victory: 'float',
    cry: { base: 420, notes: [[1, 0.14, 'a'], [1.26, 0.14, 'a'], [1.5, 0.3, 'a', 0.05]], wave: 'triangle', vibrato: 5.5 },
  },
  {
    id: 'rouage', name: 'Rouage', title: 'l\'Automate', color: '#9bb3c6',
    desc: 'Automate d\'horlogerie programmé pour gagner.',
    speed: 1.0, weight: 1.08, victory: 'robot',
    cry: { base: 220, notes: [[1, 0.09, 'e'], [1.5, 0.09, 'i'], [0.75, 0.09, 'o'], [1.5, 0.18, 'i']], wave: 'square', gap: 0.04 },
  },
];

export const byId = (id) => ROSTER.find((c) => c.id === id) || ROSTER[0];

// Couleurs des emplacements de joueurs (J1 à J4).
export const SLOT_COLORS = ['#ff4d6d', '#3aa0ff', '#3ee07a', '#ffd23f'];
export const TEAM_INFO = [
  { name: 'Équipe Soleil', color: '#ffb02e' },
  { name: 'Équipe Lune', color: '#7c8cff' },
];
