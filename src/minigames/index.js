// Registre des mini-jeux (un fichier par jeu).
import { Dalles } from './dalles.js';
import { Ring } from './ring.js';
import { Banquise } from './banquise.js';
import { Caisses } from './caisses.js';
import { Bombes } from './bombes.js';
import { Balles } from './balles.js';
import { Coffres } from './coffres.js';
import { Peinture } from './peinture.js';
import { Pluie } from './pluie.js';
import { Course } from './course.js';
import { Memoire } from './memoire.js';
import { Reflexe } from './reflexe.js';
import { Traineau } from './traineau.js';
import { Pomme } from './pomme.js';
import { Trone } from './trone.js';
import { Grimpe } from './grimpe.js';
import { Cavale } from './cavale.js';
import { Taupes } from './taupes.js';
import { Balai } from './balai.js';
import { Compte } from './compte.js';
import { Poules } from './poules.js';
import { Sculpture } from './sculpture.js';
import { Patate } from './patate.js';
import { Encheres } from './encheres.js';
import { Tondeuse } from './tondeuse.js';
import { Vole } from './vole.js';
import { Danse } from './danse.js';
import { Dragon } from './dragon.js';

export const GAMES = [Dalles, Ring, Banquise, Caisses, Bombes, Balles, Coffres, Peinture, Pluie, Course, Memoire, Reflexe,
  Traineau, Pomme, Trone, Grimpe, Cavale, Taupes, Balai, Compte, Poules, Sculpture, Patate, Encheres, Tondeuse, Vole, Danse, Dragon];
export const FAMILIES = {
  pousse: { name: 'Pousse-pousse', color: '#ff6b4a' },
  lancer: { name: 'Lancer', color: '#ffb02e' },
  but: { name: 'But', color: '#7c8cff' },
  collecte: { name: 'Course et collecte', color: '#3ee07a' },
  reflexes: { name: 'Réflexes', color: '#c77dff' },
  survie: { name: 'Survie', color: '#3ad1ff' },
};
export const gameById = (id) => GAMES.find((g) => g.meta.id === id);
