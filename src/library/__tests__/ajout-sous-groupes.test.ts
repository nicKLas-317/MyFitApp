import { describe, expect, it } from 'vitest';
import type { Exercise, Session } from '../../domain/types';
import { exerciseJoints } from '../../analysis/jointAlerts';
import { subGroupsText } from '../../analysis/coachLibrary';
import { EXERCISE_SUB_GROUPS, recentSubGroups, subGroupSets, subGroupWeights, type SubGroup } from '../../analysis/subGroups';
import { indexVariants, type VariantRef } from '../catalog';
import { daysAgo, daysAgoLabel, lastDoneAt, libraryOrder, mainSubGroup, pickerSubGroupSections, recentAt } from '../pickerOrder';
import { SEED_EXERCISES } from '../seed';

const H = 0.5;

function session(id: string, date: string, perfs: string[], location?: 'maison'): Session {
  const start = Date.parse(`${date}T18:00:00`);
  return {
    id, name: id, date, startedAt: start, endedAt: start + 3_600_000, createdAt: start, updatedAt: start, origin: 'app', state: 'done',
    ...(location ? { location } : {}),
    performances: perfs.map((variantId) => ({ variantId, weightKg: 10, targetReps: 8, plannedSets: 3, reps: [8, 8, 8], feeling: 'bien' as const })),
  };
}

/** Les dips tels que l'utilisateur les a réglés (buste penché) : pectoraux en principal, triceps en secondaire. */
const dipsPecs = (e: Exercise): Exercise => (e.id === 'dips-assistes' ? { ...e, primaryGroup: 'pectoraux', secondaryGroups: ['triceps'] } : e);
const dips = SEED_EXERCISES.find((e) => e.id === 'dips-assistes')!;

describe('Dips assistés, pectoraux en principal (version 1.58.0)', () => {
  it('348. Groupes de la bibliothèque : correspondance d’origine ; pectoraux en principal (règle générale depuis la version 1.59.0) : pectoraux bas 1, triceps latérale ½, épaule avant ½ ; articulations inchangées ; séries, bilan et export coach suivent', () => {
    // Groupes de la bibliothèque (triceps en principal) : la correspondance validée le 19 novembre.
    expect(subGroupWeights(dips)).toEqual({ 'tri-laterale': H, 'tri-mediale': H, 'pec-bas': H, 'ep-avant': H });
    // Réglage de l'utilisateur : pectoraux en principal, triceps en secondaire (avec ou sans les épaules).
    const mine = dipsPecs(dips);
    expect(subGroupWeights(mine)).toEqual({ 'pec-bas': 1, 'tri-laterale': H, 'ep-avant': H });
    expect(subGroupWeights({ ...mine, secondaryGroups: ['triceps', 'epaules'] })).toEqual({ 'pec-bas': 1, 'tri-laterale': H, 'ep-avant': H });
    // Articulations inchangées, quels que soient les groupes.
    expect(exerciseJoints(dips)).toEqual({ epaule: 1, coude: 1 });
    expect(exerciseJoints(mine)).toEqual({ epaule: 1, coude: 1 });
    // Séries par sous-groupe : 3 séries de dips → pectoraux bas 3, triceps latérale 1,5, épaule avant 1,5.
    const sets = subGroupSets([session('s', '2026-11-10', ['dips-assistes'])], SEED_EXERCISES.map(dipsPecs), () => true);
    expect(Object.fromEntries(sets)).toEqual({ 'pec-bas': 3, 'tri-laterale': 1.5, 'ep-avant': 1.5 });
    // Export pour le coach (bibliothèque) : la même correspondance.
    expect(subGroupsText(subGroupWeights(mine), 'pectoraux')).toBe('pectoraux bas 1, épaules avant ½, triceps latérale ½');
  });

  it('351. Règle générale (version 1.59.0) : la correspondance du code suit les groupes choisis, en gardant ses poids ; mêmes groupes que la bibliothèque : inchangée ; articulations inchangées', () => {
    const lib = (id: string) => SEED_EXERCISES.find((e) => e.id === id)!;
    const as = (id: string, primaryGroup: Exercise['primaryGroup'], secondaryGroups: Exercise['secondaryGroups']) => subGroupWeights({ ...lib(id), primaryGroup, secondaryGroups });
    // Groupes de la bibliothèque : la correspondance du code, pour chaque exercice.
    for (const e of SEED_EXERCISES) expect(subGroupWeights(e), e.id).toEqual(EXERCISE_SUB_GROUPS[e.id]);
    // Nouveau principal : son sous-groupe le plus fort passe à 1 ; ancien principal en secondaire : un seul, le plus fort, à ½.
    expect(as('tirage-vertical', 'biceps', ['dos'])).toEqual({ 'bi-brachial': 1, 'dos-largeur': H });
    // Dips (triceps latérale ½ et médiale ½ à égalité : la première, latérale), avec les épaules ajoutées ou non :
    // l'épaule avant ½ du code est gardée (exception, ou groupe secondaire gardé).
    expect(as('dips-assistes', 'pectoraux', ['triceps', 'epaules'])).toEqual({ 'pec-bas': 1, 'tri-laterale': H, 'ep-avant': H });
    // Groupe retiré : enlevé ; exception validée (arrière d'épaule des tirages horizontaux) : gardée.
    expect(as('tirage-horizontal', 'dos', [])).toEqual({ 'dos-epaisseur': 1, 'ep-arriere': H });
    expect(as('chest-press', 'pectoraux', ['epaules'])).toEqual({ 'pec-milieu': 1, 'ep-avant': H });
    // Groupe ajouté en secondaire : la déduction à ½ (mots-clés du nom, sinon la règle des groupes secondaires).
    expect(as('pec-deck', 'pectoraux', ['epaules'])).toEqual({ 'pec-milieu': 1, 'ep-avant': H });
    expect(as('elevations-laterales', 'epaules', ['triceps'])).toEqual({ 'ep-cote': 1, 'tri-laterale': H });
    // Nouveau principal sans poids dans le code : la déduction (aucun mot-clé des épaules : répartition égale).
    expect(as('pec-deck', 'epaules', ['pectoraux'])).toEqual({ 'ep-avant': 1 / 3, 'ep-cote': 1 / 3, 'ep-arriere': 1 / 3, 'pec-milieu': H });
    // Exercices personnalisés de l'utilisateur (hors bibliothèque) : leur correspondance exacte, quels que soient leurs groupes.
    expect(subGroupWeights({ id: 'perso-roue', name: 'Roue abdominale', primaryGroup: 'abdominaux', secondaryGroups: ['epaules'] })).toEqual({ 'abdo-droit': 1, 'abdo-transverse': H });
    // Articulations : par identifiant, inchangées.
    expect(exerciseJoints({ ...lib('tirage-vertical'), primaryGroup: 'biceps', secondaryGroups: ['dos'] })).toEqual(exerciseJoints(lib('tirage-vertical')));
  });
});

// Lundi 16 novembre 2026 : 4 dernières semaines terminées, du 19 octobre au 15 novembre.
const NOW = Date.parse('2026-11-16T10:00:00');
const SESSIONS: Session[] = [
  session('s1', '2026-10-20', ['tirage-vertical']),
  session('s2', '2026-11-01', ['tirage-horizontal--prise-serree']),
  session('s3', '2026-11-03', ['rowing-haltere']),
  session('s4', '2026-11-05', ['shrugs']),
  session('s5', '2026-11-12', ['tirage-horizontal']),
  session('m1', '2026-11-13', ['lombaires-banc'], 'maison'),
  { ...session('en-cours', '2026-11-16', ['pull-over-poulie']), state: 'active' },
];
const ALL = libraryOrder([...indexVariants(SEED_EXERCISES).values()]);
const dos = ALL.filter((r) => r.exercise.primaryGroup === 'dos');
const ids = (list: readonly { item: VariantRef }[]) => list.map((x) => x.item.variant.id);

function sections(group: 'dos' | 'pectoraux' | 'biceps', home = false, exercises: readonly Exercise[] = SEED_EXERCISES, sessions = SESSIONS) {
  const refs = libraryOrder([...indexVariants(exercises).values()]).filter((r) => r.exercise.primaryGroup === group);
  const sets = new Map(recentSubGroups(sessions, exercises, group, NOW).rows.map((r) => [r.id, r.sets] as [SubGroup, number]));
  return pickerSubGroupSections(refs, (r) => r, group, sets, lastDoneAt(sessions, home), new Set(recentAt(sessions, !home)), NOW);
}

describe('Liste d’ajout par sous-groupe, avec un filtre de groupe (version 1.58.0)', () => {
  it('349. Sections du sous-groupe le moins au plus travaillé (4 semaines), déjà faits du moins au plus récent avec les jours (chaque prise à sa date, version 1.59.0), puis jamais faits ; un seul sous-groupe par exercice ; lieu de la séance', () => {
    // Séries sur 4 semaines : lombaires 3 (maison comprise), largeur 3 + 1,5 = 4,5, épaisseur 3 + 1,5 + 3 + 3 = 10,5.
    const salle = sections('dos');
    expect(salle.map((s) => [s.sub.id, s.sets])).toEqual([['dos-lombaires', 3], ['dos-largeur', 4.5], ['dos-epaisseur', 10.5]]);
    // Lombaires, à la salle : le banc à lombaires, fait seulement à la maison, est « jamais fait » (à la salle).
    expect(salle[0]!.done).toEqual([]);
    expect(salle[0]!.never.map((n) => [n.item.variant.id, n.elsewhere])).toEqual([['lombaires-banc', true]]);
    // Largeur : tirage vertical (20 oct., 27 j malgré le changement d'heure), puis rowing haltère (largeur ½ et
    // épaisseur ½ : le premier, largeur) ; puis les jamais faits (le pull-over de la séance en cours compris).
    expect(salle[1]!.done.map((d) => [d.item.variant.id, d.days])).toEqual([['tirage-vertical', 27], ['rowing-haltere', 13]]);
    expect(ids(salle[1]!.never)).toEqual(['pull-over-poulie', 'tirage-vertical--prise-serree', 'tirage-vertical--prise-tres-large', 'tractions-assistees']);
    // Épaisseur : chaque prise du tirage horizontal à sa propre date (version 1.59.0 ; en 1.58.0, ensemble à la date de
    // la plus récente) : prise serrée (1er nov., 15 j) en haut, shrugs (5 nov.), puis prise moyenne (12 nov.).
    expect(salle[2]!.done.map((d) => [d.item.variant.id, d.days])).toEqual([['tirage-horizontal--prise-serree', 15], ['shrugs', 11], ['tirage-horizontal', 4]]);
    expect(salle[2]!.never.every((n) => !n.elsewhere)).toBe(true);
    // Chaque exercice-variante du dos une seule fois, aucun perdu.
    const flat = salle.flatMap((s) => [...ids(s.done), ...ids(s.never)]);
    expect(new Set(flat).size).toBe(flat.length);
    expect([...flat].sort()).toEqual(dos.map((r) => r.variant.id).sort());
    // À la maison : le banc à lombaires fait (3 j), les exercices de la salle « jamais fait à la maison ».
    const maison = sections('dos', true);
    expect(maison[0]!.done.map((d) => [d.item.variant.id, d.days])).toEqual([['lombaires-banc', 3]]);
    expect(maison[1]!.never.find((n) => n.item.variant.id === 'tirage-vertical')!.elsewhere).toBe(true);
    // Pectoraux : les dips en pectoraux (réglage de l'utilisateur) sont dans « Bas » ; sans le réglage, pas du tout.
    const pecs = sections('pectoraux', false, SEED_EXERCISES.map(dipsPecs));
    expect(ids(pecs.find((s) => s.sub.id === 'pec-bas')!.never)).toEqual(['dips-assistes', 'ecarte-poulie', 'pompes--mains-surelevees']);
    expect(sections('pectoraux').flatMap((s) => ids(s.never))).not.toContain('dips-assistes');
    // Un sous-groupe sans exercice n'a pas de section ; à égalité de séries, l'ordre des sous-groupes.
    expect(sections('pectoraux', false, SEED_EXERCISES, []).map((s) => s.sub.id)).toEqual(['pec-haut', 'pec-milieu', 'pec-bas']);
    // Biceps : le curl aux haltères (longue ½, courte ½) dans « Longue portion ».
    const curl = ALL.find((r) => r.variant.id === 'curl-biceps-halteres')!;
    expect(mainSubGroup(curl, 'biceps')).toBe('bi-longue');
    // Mentions.
    expect(daysAgo(Date.parse('2026-11-16T08:00:00'), NOW)).toBe(0);
    expect(daysAgo(Date.parse('2026-11-15T23:30:00'), NOW)).toBe(1);
    expect([daysAgoLabel(0), daysAgoLabel(1), daysAgoLabel(12)]).toEqual(['aujourd’hui', 'il y a 1 j', 'il y a 12 j']);
  });
});
