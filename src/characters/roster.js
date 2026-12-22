// Les 15 aventuriers de Midas Brawl. Tous originaux.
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
  {
    id: 'seraphin', name: 'Séraphin', title: 'l\'Ange Doré', color: '#f2c94c',
    desc: 'Petit ange gardien des trésors, ailes rapides.',
    speed: 1.06, weight: 0.86, victory: 'float',
    cry: { base: 560, notes: [[1, 0.12, 'a'], [1.5, 0.12, 'a'], [2, 0.3, 'a', 0.05]], wave: 'triangle', vibrato: 6 },
  },
  {
    id: 'ombrax', name: 'Ombrax', title: 'le Diablotin', color: '#e2403e',
    desc: 'Diablotin farceur qui adore piquer l\'or des autres.',
    speed: 1.05, weight: 0.95, victory: 'flex',
    cry: { base: 240, notes: [[1, 0.1, 'e'], [0.8, 0.1, 'e'], [1.2, 0.3, 'a', -0.1]], raw: 0.2 },
  },
  {
    id: 'bambou', name: 'Bambou', title: 'le Panda Zen', color: '#4cbf5a',
    desc: 'Panda calme et rond, presque impossible à pousser.',
    speed: 0.9, weight: 1.32, victory: 'spin',
    cry: { base: 150, notes: [[1, 0.2, 'o'], [1.1, 0.3, 'o', -0.1]], raw: 0.1 },
  },
  {
    id: 'gorgo', name: 'Gorgo', title: 'le Gorille Costaud', color: '#8d6e63',
    desc: 'Gorille au grand cœur et aux gros bras.',
    speed: 0.9, weight: 1.38, victory: 'flex',
    cry: { base: 95, notes: [[1, 0.12, 'o'], [1, 0.12, 'o'], [1.3, 0.3, 'a', -0.2]], raw: 0.25 },
  },
  {
    id: 'nanou', name: 'Nanou', title: 'la Banane Agile', color: '#ffc93a',
    desc: 'Banane glissante et rapide, très légère.',
    speed: 1.14, weight: 0.78, victory: 'dance',
    cry: { base: 470, notes: [[1, 0.08, 'i'], [1.3, 0.08, 'a'], [1.6, 0.22, 'i', 0.2]] },
  },
  {
    id: 'moutardo', name: 'Moutardo', title: 'le Hot-Dog', color: '#e8743a',
    desc: 'Hot-dog bavard, toujours une pointe de moutarde.',
    speed: 1.0, weight: 1.05, victory: 'bow',
    cry: { base: 200, notes: [[1, 0.1, 'o'], [1.25, 0.1, 'u'], [1, 0.25, 'o', 0.1]], wave: 'square', gap: 0.03 },
  },
  {
    id: 'jlcrabs', name: 'JL Crabs', title: 'le Crabe en Chemise', color: '#e0402e',
    desc: 'Crabe de bureau, lunettes et cravate. Ses pinces ne lâchent rien.',
    speed: 0.95, weight: 1.25, victory: 'flex',
    cry: { base: 180, notes: [[1, 0.1, 'a'], [1.2, 0.1, 'o'], [0.9, 0.28, 'a', -0.1]], raw: 0.15 },
  },
];

export const byId = (id) => ROSTER.find((c) => c.id === id) || ROSTER[0];

// Couleurs des emplacements de joueurs (J1 à J4).
export const SLOT_COLORS = ['#ff4d6d', '#3aa0ff', '#3ee07a', '#ffd23f'];
export const TEAM_INFO = [
  { name: 'Équipe Soleil', color: '#ffb02e' },
  { name: 'Équipe Lune', color: '#7c8cff' },
];
