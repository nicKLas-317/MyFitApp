import { describe, expect, it } from 'vitest';
import { DEFAULT_HABITS } from '../../activities/model';
import { DEFAULT_CARDIO_MACHINES } from '../../cardio/model';
import { parentGroup } from '../../domain/muscleGroups';
import type { CardioBlock, Exercise, MuscleGroup, Performance, PlanItem, ProgramSession, Session, WeekProgram } from '../../domain/types';
import { buildEngineSettings, indexVariants } from '../../library/catalog';
import { SEED_EXERCISES } from '../../library/seed';
import { finalizeProgram } from '../../plan/program';
import { programDraft, draftBlockers } from '../../plan/programDraft';
import { PROGRAM_EXAMPLE } from '../../plan/programExample';
import { buildCoachExport, COACH_FORMAT_VERSION, coachExportText, type CoachInput } from '../coach';
import { groupOfSubGroup, SUB_GROUPS, subGroupWeights } from '../subGroups';
import { DEFAULT_RECAP_SETTINGS } from '../weekly';

/**
 * Export pour le coach, version 1.66.0 (§19.13) : programmes de la semaine et leurs écarts, dates de la bibliothèque,
 * règles du programme (format, composition) et exemple conforme.
 */
const LIB: Exercise[] = [...SEED_EXERCISES];
const SETTINGS = buildEngineSettings(LIB);
/** Lundi 21 décembre 2026, 9 h : la semaine exportée est celle du 14 au 20 décembre. */
const NOW = new Date(2026, 11, 21, 9).getTime();
const at = (d: number, h = 9, month = 11, year = 2026) => new Date(year, month, d, h).getTime();
const iso = (d: number) => `2026-12-${String(d).padStart(2, '0')}`;

const ex = (variantId: string, sets?: number): PlanItem => (sets !== undefined ? { kind: 'exercise', variantId, sets } : { kind: 'exercise', variantId });
const block = (id: string, machine: 'tapis' | 'elliptique', minutes: number, incline?: 'moyenne' | 'haute'): CardioBlock => ({
  id, machineId: machine, machine: machine === 'tapis' ? 'Tapis de marche' : 'Vélo elliptique', ...(machine === 'tapis' ? { incline: incline ?? 'neutre' } : {}), minutes,
});
const cardio = (b: CardioBlock): PlanItem => ({ kind: 'cardio', block: b });

function programSession(id: string, title: string, pasted: PlanItem[], extra: Partial<ProgramSession> = {}): ProgramSession {
  return { id, createdAt: at(7), updatedAt: at(7), title, items: pasted, pasted, ...extra };
}

const perf = (variantId: string, sets: number, extra: Partial<Performance> = {}): Performance => ({
  variantId, weightKg: 20, targetReps: 10, plannedSets: 3, reps: Array.from({ length: sets }, () => 10), feeling: 'bien', ...extra,
});

function done(id: string, day: number, planId: string, variantIds: string[], performances: Performance[], extra: Partial<Session> = {}): Session {
  return {
    id, name: 'Séance du test', date: iso(day), startedAt: at(day, 18), endedAt: at(day, 18) + 40 * 60_000, createdAt: at(day, 18), updatedAt: at(day, 18),
    origin: 'app', state: 'done', performances, fromPlan: { planId, variantIds }, ...extra,
  };
}

/** Programme précédent, collé le lundi 7, remplacé le mercredi 16 ; programme en cours collé le mercredi 16. */
const TAPIS = block('tapis-a', 'tapis', 10, 'moyenne');
const P1: WeekProgram = {
  id: 'p1', title: 'semaine du 7 déc.', pastedAt: at(7), updatedAt: at(7), replacedAt: at(16, 12),
  sessions: [
    programSession('a', 'Dos, biceps', [ex('curl-pupitre'), ex('tirage-vertical--prise-serree'), cardio(TAPIS)]),
    programSession('b', 'Abdos', [ex('crunch-sol'), ex('planche')], { location: 'maison' }),
  ],
};
const P2: WeekProgram = {
  id: 'p2', title: 'semaine du 14 déc.', pastedAt: at(16, 12), updatedAt: at(17),
  sessions: [
    programSession('c', 'Pectoraux', [ex('pec-deck'), ex('chest-press', 2)], { note: 'si 1 h dispo' }),
    // Préparée avant le démarrage : pompes retirées, curl aux haltères ajouté.
    programSession('d', 'Abdos, pectoraux', [ex('crunch-sol'), ex('pompes')], { location: 'maison', items: [ex('crunch-sol'), ex('curl-biceps-halteres')] }),
    // Pas faite, leg extension retiré et tapis allongé dans l'appli.
    programSession('e', 'Jambes', [ex('presse-a-cuisses'), ex('leg-extension'), cardio(block('tapis-e', 'tapis', 10, 'haute'))], {
      notAfter: ['badminton'], items: [ex('presse-a-cuisses'), cardio(block('tapis-e', 'tapis', 15, 'haute'))],
    }),
  ],
};

function sessions(): Session[] {
  return [
    // Séance A, lundi 14 : prise moyenne au lieu de la serrée (pendant la séance), curl pupitre en 2 séries, tapis pas fait, vélo elliptique ajouté.
    done('s-a', 14, 'a', ['curl-pupitre', 'tirage-vertical--prise-serree'], [perf('curl-pupitre', 2), perf('tirage-vertical', 3)], {
      fromPlan: { planId: 'a', variantIds: ['curl-pupitre', 'tirage-vertical--prise-serree'], cardio: [TAPIS] },
      cardio: [block('ell-a', 'elliptique', 12)],
    }),
    // Séance C, jeudi 17 : chest press prévu en 2 séries, fait en 3.
    done('s-c', 17, 'c', ['pec-deck', 'chest-press'], [perf('pec-deck', 3), perf('chest-press', 3)]),
    // Séance D faite deux fois (jeudi 17 et samedi 19), exactement comme préparée.
    done('s-d1', 17, 'd', ['crunch-sol', 'curl-biceps-halteres'], [perf('crunch-sol', 3, { weightKg: 0 }), perf('curl-biceps-halteres', 3)], { location: 'maison' }),
    done('s-d2', 19, 'd', ['crunch-sol', 'curl-biceps-halteres'], [perf('crunch-sol', 3, { weightKg: 0 }), perf('curl-biceps-halteres', 3)], { location: 'maison' }),
    // Séance E le lundi 21, après la semaine exportée : pas comptée.
    done('s-e', 21, 'e', ['presse-a-cuisses'], [perf('presse-a-cuisses', 3)]),
  ];
}

function input(extra: Partial<CoachInput> = {}): CoachInput {
  return {
    sessions: sessions(), exercises: LIB, settings: SETTINGS, recap: DEFAULT_RECAP_SETTINGS, activities: [], habits: [...DEFAULT_HABITS],
    machines: [...DEFAULT_CARDIO_MACHINES], weighIns: [], heightCm: null, ignoredAlerts: {}, program: P2, programPrevious: P1, appVersion: '1.66.0', now: NOW, ...extra,
  };
}

describe('Export pour le coach : programme de la semaine (version 1.66.0)', () => {
  it('373. Programme en cours et précédent : séances faites (date, jour, les deux dates si refaite) ou pas, écarts avant et pendant la séance, séries, cardio ; arrêté au dimanche', () => {
    const data = buildCoachExport(input());
    expect(data.version_format).toBe(2);
    expect(COACH_FORMAT_VERSION).toBe(2);
    const programmes = data.programmes as Record<string, unknown>[];
    expect(programmes).toHaveLength(2);
    const [previous, current] = programmes as [Record<string, unknown>, Record<string, unknown>];
    expect(previous).toMatchObject({ titre: 'semaine du 7 déc.', colle_le: '2026-12-07', remplace_le: '2026-12-16', etat: 'remplacé par un nouveau programme', seances_faites: '1 sur 2' });
    expect(previous.seances).toEqual([
      {
        numero: 1, lieu: 'salle', titre: 'Dos, biceps', prevu: ['Curl pupitre', 'Tirage vertical — Prise serrée', 'Tapis de marche · inclinaison moyenne · 10 min'], faite: true,
        faite_le: [{
          date: '2026-12-14', jour: 'lundi',
          ecarts: [
            'Variante changée pendant la séance : Tirage vertical : Prise serrée → Prise moyenne',
            'Curl pupitre : 2 séries au lieu de 3',
            'Cardio prévu, pas fait : Tapis de marche · inclinaison moyenne · 10 min',
            'Cardio ajouté : Vélo elliptique · 12 min',
          ],
        }],
      },
      { numero: 2, lieu: 'maison', titre: 'Abdos', prevu: ['Crunch au sol', 'Planche'], faite: false },
    ]);
    expect(current).toMatchObject({ titre: 'semaine du 14 déc.', colle_le: '2026-12-16', etat: 'en cours à la fin de la semaine', seances_faites: '2 sur 3' });
    expect(current).not.toHaveProperty('remplace_le');
    const [c, d, e] = current.seances as Record<string, unknown>[];
    expect(c).toEqual({
      numero: 1, lieu: 'salle', titre: 'Pectoraux', note: 'si 1 h dispo', prevu: ['Pec deck', 'Chest press · 2 séries'], faite: true,
      faite_le: [{ date: '2026-12-17', jour: 'jeudi', ecarts: ['Chest press : 3 séries au lieu de 2'] }],
    });
    // Refaite : les deux dates ; préparée avant le démarrage : écarts « avant le démarrage », par rapport au texte collé.
    expect(d).toMatchObject({ lieu: 'maison', faite: true });
    expect((d!.faite_le as unknown[]).map((x) => (x as { date: string }).date)).toEqual(['2026-12-17', '2026-12-19']);
    expect((d!.faite_le as { ecarts: string[] }[])[1]!.ecarts).toEqual(['Retiré avant le démarrage : Pompes — Classiques', 'Ajouté avant le démarrage : Curl biceps haltères']);
    // Pas faite (celle du lundi 21 n'y est pas) : ses modifications dans l'appli, « pas le lendemain du badminton ».
    expect(e).toEqual({
      numero: 3, lieu: 'salle', titre: 'Jambes', pas_le_lendemain_de: ['badminton'],
      prevu: ['Presse à cuisses', 'Leg extension', 'Tapis de marche · inclinaison haute · 10 min'], faite: false,
      modifiee_dans_l_appli: ['Retiré : Leg extension', 'Cardio changé : Tapis de marche · inclinaison haute · 10 min → Tapis de marche · inclinaison haute · 15 min'],
    });
    // Deux exercices différents ne sont jamais dits « remplacés ».
    expect(JSON.stringify(programmes)).not.toMatch(/remplacé :|Remplacé/);

    // Séances de la semaine : rattachées à leur séance du programme.
    const seances = data.semaine.seances as Record<string, unknown>[];
    expect(seances.map((s) => s.programme)).toEqual(['Séance 1 · Salle · Dos, biceps', 'Séance 1 · Salle · Pectoraux', 'Séance 2 · Maison · Abdos, pectoraux', 'Séance 2 · Maison · Abdos, pectoraux']);
    // Aucun identifiant interne.
    const text = coachExportText(input());
    for (const id of ['"p1"', '"p2"', 'tapis-a', 'tirage-vertical--prise-serree', 's-d1']) expect(text, id).not.toContain(id);
    expect(JSON.parse(text).programmes).toEqual(JSON.parse(JSON.stringify(programmes)));

    // Un programme collé après le dimanche soir n'y est pas ; le précédent, remplacé après la semaine, était encore en cours.
    const P3: WeekProgram = { ...P2, id: 'p3', title: 'semaine du 21 déc.', pastedAt: at(21, 8) };
    const later = buildCoachExport(input({ program: P3, programPrevious: { ...P2, replacedAt: at(21, 8) } })).programmes as Record<string, unknown>[];
    expect(later.map((p) => [p.titre, p.etat])).toEqual([['semaine du 14 déc.', 'en cours à la fin de la semaine']]);
    expect(later[0]).not.toHaveProperty('remplace_le');
    // Un précédent remplacé avant la semaine n'y est pas ; aucun programme : une phrase.
    expect((buildCoachExport(input({ programPrevious: { ...P1, replacedAt: at(10) } })).programmes as unknown[])).toHaveLength(1);
    expect(buildCoachExport(input({ program: null, programPrevious: null })).programmes).toBe('aucun programme collé pendant la semaine exportée');
    expect(buildCoachExport(input({ program: undefined, programPrevious: undefined })).programmes).toBe('aucun programme collé pendant la semaine exportée');
  });

  it('374. Bibliothèque : dernière séance à la salle et à la maison, variantes faites avec la date de la dernière fois ; arrêté au dimanche', () => {
    const free = (id: string, date: string, start: number, performances: Performance[], extra: Partial<Session> = {}): Session => ({
      id, name: 'Séance du test', date, startedAt: start, endedAt: start + 30 * 60_000, createdAt: start, updatedAt: start, origin: 'app', state: 'done', performances, ...extra,
    });
    const list = [
      free('t1', '2025-12-03', at(3, 18, 11, 2025), [perf('tirage-vertical', 3)]),
      free('t2', '2026-12-14', at(14, 18), [perf('tirage-vertical--prise-serree', 3)]),
      free('c1', '2026-12-10', at(10, 18), [perf('curl-biceps-halteres', 3)]),
      free('c2', '2026-12-18', at(18, 8), [perf('curl-biceps-halteres', 3, { weightKg: 6 })], { location: 'maison' }),
      // Après le dimanche : ni la date, ni la variante.
      free('t3', '2026-12-21', at(21, 8), [perf('tirage-vertical--prise-tres-large', 3), perf('curl-biceps-halteres', 3)]),
    ];
    const bib = Object.values(buildCoachExport(input({ sessions: list })).bibliotheque).flat() as Record<string, unknown>[];
    const entry = (name: string) => bib.find((e) => e.nom === name)!;
    expect(entry('Tirage vertical')).toMatchObject({
      deja_fait: true, derniere_salle: '2026-12-14', derniere_maison: null, variantes_faites: ['Prise moyenne (3 déc. 2025)', 'Prise serrée (14 déc.)'],
    });
    expect(entry('Curl biceps haltères')).toMatchObject({ deja_fait: true, derniere_salle: '2026-12-10', derniere_maison: '2026-12-18' });
    expect(entry('Curl biceps haltères')).not.toHaveProperty('variantes_faites');
    expect(entry('Hack squat')).toMatchObject({ deja_fait: false, derniere_salle: null, derniere_maison: null });
    // Toutes les variantes faites : toutes listées avec leur date.
    const all = Object.values(buildCoachExport(input({ sessions: [...list, free('m1', '2026-12-15', at(15, 18), [perf('mollets-machine', 3), perf('mollets-machine--assis', 3)])] })).bibliotheque).flat() as Record<string, unknown>[];
    expect(all.find((e) => e.nom === 'Mollets machine')).toMatchObject({ variantes_faites: ['Debout (15 déc.)', 'Assis (15 déc.)'] });
  });

  it('375. Règles du programme : bloc de code, noms exacts, machines de l’utilisateur, pas de jour ; composition ; l’exemple respecte les contraintes', () => {
    const machines = [...DEFAULT_CARDIO_MACHINES, { id: 'stepper', name: 'Stepper', incline: false }];
    const rules = buildCoachExport(input({ machines })).regles_du_programme;
    const format = rules.format.join(' ');
    expect(format).toContain('bloc de code');
    expect(format).toContain('nom exact, tel qu’il est écrit dans « bibliotheque »');
    expect(format).toContain('Jamais de jour');
    expect(format).toContain('« SÉANCE <n> · Salle · <titre> »');
    expect(format).toContain('Pas le lendemain du badminton');
    expect(format).toContain('Tapis de marche (avec neutre, moyenne ou haute');
    expect(format).toContain('Stepper');
    const composition = rules.composition.join(' ');
    const order = ['articulation trop sollicitée', 'groupe moins travaillé', 'sous-groupes en retard sur 4 semaines', 'exercices pas faits depuis longtemps'].map((s) => composition.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const s of [
      'au plus un exercice jamais fait par semaine', 'sauf les jambes, travaillé dans au moins 2 séances', 'chaque sous-groupe au moins une fois en direct',
      'aucun sous-groupe loin derrière', '3 séances à la salle d’environ 40 min (4 à 5 exercices et un peu de cardio)',
      '5 séances à la maison de 6 à 7 min (un seul exercice d’abdos et un seul autre exercice)', 'week-end', '« Pas le lendemain du badminton »',
      'pas d’exercice de jambes isolé dans une séance du haut du corps', 'pec deck et curl pupitre en premier', 'les abdos à la maison',
      'ne jamais proposer de baisse de charge', '« charge la plus légère »', 'seulement pour un exercice jamais fait', 'éviter les séries réduites',
      'ne valide pas le palier', 'maladie ou de la fatigue : moins de séances, et aucun exercice nouveau',
    ]) expect(composition, s).toContain(s);
    expect(rules.exemple).toEqual(PROGRAM_EXAMPLE.split('\n'));

    // L'exemple : tout est reconnu, et il respecte les contraintes par défaut.
    const draft = programDraft(PROGRAM_EXAMPLE, LIB, DEFAULT_CARDIO_MACHINES);
    expect(draftBlockers(draft)).toBe(0);
    expect(draft.sessions.flatMap((s) => s.items).every((i) => i.kind !== 'exercise' || i.sets === null)).toBe(true);
    const program = finalizeProgram(draft, LIB, NOW, () => Math.random().toString(36)).program;
    const refs = indexVariants(LIB);
    const exercisesOf = (ps: ProgramSession) => ps.items.flatMap((i) => (i.kind === 'exercise' ? [refs.get(i.variantId)!] : []));
    const groupOf = (r: ReturnType<typeof exercisesOf>[number]) => parentGroup(r.exercise.primaryGroup);
    const gym = program.sessions.filter((s) => s.location !== 'maison');
    const home = program.sessions.filter((s) => s.location === 'maison');
    expect([gym.length, home.length]).toEqual([3, 5]);
    for (const s of gym) {
      expect(exercisesOf(s).length, s.title).toBeGreaterThanOrEqual(4);
      expect(exercisesOf(s).length, s.title).toBeLessThanOrEqual(5);
      expect(s.items.some((i) => i.kind === 'cardio'), s.title).toBe(true);
      expect(exercisesOf(s).some((r) => groupOf(r) === 'abdominaux'), s.title).toBe(false);
      const legs = exercisesOf(s).filter((r) => groupOf(r) === 'jambes').length;
      // Jambes : toute la séance, « pas le lendemain du badminton » ; ailleurs, aucun exercice de jambes.
      expect(legs === 0 || legs === exercisesOf(s).length, s.title).toBe(true);
      if (legs > 0) expect(s.notAfter).toEqual(['badminton']);
    }
    for (const s of home) {
      expect(exercisesOf(s).map(groupOf).filter((g) => g === 'abdominaux'), s.title).toHaveLength(1);
      expect(exercisesOf(s), s.title).toHaveLength(2);
    }
    for (const id of ['pec-deck', 'curl-pupitre']) {
      const s = program.sessions.find((ps) => ps.items.some((i) => i.kind === 'exercise' && i.variantId === id))!;
      expect(s.items[0], id).toEqual({ kind: 'exercise', variantId: id });
    }
    const groups: MuscleGroup[] = ['pectoraux', 'dos', 'epaules', 'biceps', 'triceps', 'abdominaux'];
    for (const g of groups) expect(program.sessions.filter((s) => exercisesOf(s).some((r) => groupOf(r) === g)).length, g).toBeGreaterThanOrEqual(2);
    // Chaque sous-groupe au moins une fois en direct (par un exercice dont c'est le groupe principal).
    const direct = new Set<string>();
    for (const s of program.sessions) {
      for (const r of exercisesOf(s)) {
        for (const [sub, w] of Object.entries(subGroupWeights(r.exercise, r.variant))) if (w > 0 && groupOfSubGroup(sub as never) === groupOf(r)) direct.add(sub);
      }
    }
    const allSubs = Object.values(SUB_GROUPS).flat().map((s) => s.id);
    expect(allSubs.filter((s) => !direct.has(s))).toEqual([]);
  });
});
