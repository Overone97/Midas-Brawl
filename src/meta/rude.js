// Filtre des pseudos grossiers. Le serveur applique les mêmes listes
// (migration orbiluce 013_midas_filtre.sql, écrite par tools/filtre-sql.mjs) :
// après un changement ici, il faut une nouvelle migration.
// Les listes sont sans accents ; les lettres doublées comptent pour une.

// Refusés seulement comme mot entier : ils existent aussi dans des mots innocents
// (« con » dans Falcon, « nazi » dans Ignazio, « nique » dans Monique).
export const WORDS = `con cons conne connes cul culs pute putes puta putas ptn pd pds pede pedes fdp ntm nique niquer niker suce suceur suceuse
bite bites teub zob couillon batard batards salope salopes merde merdes merdeux foutre tapette gouine youpin youpins bicot bougnoule bamboula
negre negres negro negros negresse mongolien pedo pedos porn porno sex sexe penis vagin nazi nazis daesh violeur viol
shit shitty cunt slut whore pussy fag rapist`.split(/\s+/);

// Refusés n'importe où dans un mot.
export const PARTS = `encul connard connass conass putain salopard salaud petasse pouffiass poufiass trouduc enfoire branleur branleuse branlett couille
niquetamer niketamer emmerd bougnoul tarlouz pedophil hitler fuck bitch asshole bullshit motherfuck`.split(/\s+/);

// Refusés même coupés par des espaces ou des tirets.
export const PHRASES = 'tagueule filsdepute niquetamere nikzebi salearabe salejuif'.split(' ');

// Ici, les lettres doublées comptent (Niger est un pays, un fagot du bois).
export const EXACT = '(nigger|nigga|faggot)|(^| )(kkk|ss)( |$)';

export const squeeze = (s) => s.replace(/(.)\1+/g, '$1');
const alt = (l) => [...new Set(l.map(squeeze))].join('|');
export const RE = {
  words: '(^| )(' + alt(WORDS) + ')( |$)',
  parts: '(' + alt(PARTS) + ')',
  phrases: '(' + alt(PHRASES) + ')',
  exact: EXACT,
};
// Chiffres lus comme des lettres (1 = i ou l), ou comme de simples séparateurs.
export const LEET = [['0134578', 'oieastb'], ['0134578', 'oleastb'], ['', '']];

const words = new RegExp(RE.words), parts = new RegExp(RE.parts), phrases = new RegExp(RE.phrases), exact = new RegExp(RE.exact);

export function isRude(n) {
  const flat = String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // « SalePute » se lit aussi « Sale Pute ».
  for (const base of [flat, flat.replace(/([a-z])([A-Z])/g, '$1 $2')]) {
    for (const [from, to] of LEET) {
      const s = base.toLowerCase().replace(/[0-9]/g, (c) => to[from.indexOf(c)] || ' ').replace(/[^a-z]+/g, ' ').trim();
      if (exact.test(s)) return true;
      const q = squeeze(s).replace(/pique? nique/g, ' ');
      const list = [q, q.replace(/(^| )x+/g, '$1').replace(/x+( |$)/g, '$1')];
      // « p u t e » : des lettres isolées forment un mot.
      if (/^[a-z]( [a-z])+$/.test(s)) list.push(squeeze(s.replace(/ /g, '')));
      for (const t of list) if (words.test(t) || parts.test(t)) return true;
      if (phrases.test(squeeze(s.replace(/ /g, '')))) return true;
    }
  }
  return false;
}
