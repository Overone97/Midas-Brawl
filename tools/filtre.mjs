// Filtre des pseudos : grossiers refusés, innocents acceptés.
// node tools/filtre.mjs [--sql] : --sql écrit les mêmes cas en requête Postgres.
import { isRude } from '../src/meta/rude.js';
const bad = ['Connard', 'C0nnard', 'gros con', 'GrosCon', 'con69', 'PUTE', 'pute69', 'p u t e', 'P.u.t.e', 'xXputeXx', 'SalePute', 'Fils de pute', 'Enculé', 'enculééé', 'E-n-c-u-l-é', 'encu1é', 'Ta gueule', 'nique ta mère', 'Niquetamere', 'NTM', 'fdp', 'fdp_62', 'Pédé', 'pd', 'SALOPE', 'Sa1ope', 'Salaud', 'merde', 'm3rd3', 'Hitler88', 'Nazi', 'nigger', 'N1gga', 'KKK', 'négro', 'fuck', 'FuuuckYou', 'Bitch', 'asshole', 'gros cul', 'bite', 'B1te', 'Couille molle', 'Pétasse', 'Trouduc', 'Porno', 'sale juif'];
const good = ['Alan', 'Zoé', 'Malik', 'Aventurier', 'Monique', 'Dominique', 'Véronique', 'Unique', 'Pique-nique', 'Falcon', 'Connie', 'Conan', 'Connor', 'Condor', 'Concombre', 'Bacon', 'Ignazio', 'Niger', 'Nigeria', 'Montenegro', 'Essex', 'Sexta', 'Sussex', 'Pornic', 'Computer', 'Réputé', 'Hercule', 'Dracula', 'Bitume', 'Kebab', 'Arbitre', 'Habite', 'Salopette', 'Violette', 'Viola', 'Youpi Nana', 'Pedro', 'Torpédo', 'Peacock', 'Scunthorpe', 'Cassandre', 'Messi', 'Princesse', 'Fagot', 'Sagouin', 'Cucul', 'Calcul', 'Culture', 'Recule', 'Ludo77', 'Player1', 'Tom 2000', 'Midas99', 'Zed s Été', 'Max', 'Xx_Dark_xX', '1234', 'Louis XIV', 'Shiitake', 'Disputé', 'Saperlipopette', 'Mario3', 'Bob55', 'Suzette', 'François', 'Bastien', 'Émerveillé', 'Lascar', 'Assassin', 'Passoire'];
if (process.argv.includes('--sql')) {
  const row = (l, b) => l.map((n) => `('${n.replace(/'/g, "''")}', ${b})`);
  console.log(`select n, attendu from (values ${[...row(bad, true), ...row(good, false)].join(', ')}) v(n, attendu) where midas_is_rude(n) <> attendu;`);
} else {
  const miss = bad.filter((n) => !isRude(n)), wrong = good.filter(isRude);
  console.log(bad.length + ' grossiers, laissés passer :', miss, '|', good.length + ' innocents, refusés à tort :', wrong);
  process.exit(miss.length + wrong.length ? 1 : 0);
}
