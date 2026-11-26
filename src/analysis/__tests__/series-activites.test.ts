import { describe, expect, it } from 'vitest';
import type { ActivityRecord } from '../../activities/model';
import { DEFAULT_CARDIO_MACHINES } from '../../cardio/model';
import type { Exercise, Session } from '../../domain/types';
import { SEED_EXERCISES } from '../../library/seed';
import { groupAlertCandidates } from '../groupAlerts';
import { groupWeeklySets } from '../groups';
import { DEFAULT_RECAP_SETTINGS, weeklyRecap } from '../weekly';

const LIB: Exercise[] = [...SEED_EXERCISES];
const nov = (d: number, h = 18) => new Date(2026, 10, d, h).getTime();
const iso = (d: number) => `2026-11-${String(d).padStart(2, '0')}`;
let n = 0;

function session(day: number, perfs: [string, number][], tapis = 0): Session {
  const start = nov(day);
  return {
    id: `sa${++n}`, name: 'Séance', date: iso(day), startedAt: start, endedAt: start + 3_600_000, createdAt: start, updatedAt: start,
    origin: 'app', state: 'done',
    performances: perfs.map(([variantId, sets]) => ({ variantId, weightKg: 40, targetReps: 10, plannedSets: sets, reps: Array.from({ length: sets }, () => 10), feeling: 'bien' as const })),
    ...(tapis > 0 ? { cardio: [{ id: `c${n}`, machineId: 'tapis', machine: 'Tapis de marche', minutes: tapis, incline: 'neutre' as const }] } : {}),
  };
}

function badminton(day: number): ActivityRecord {
  return {
    id: `act-badminton-${iso(day)}`, habitId: 'badminton', date: iso(day), name: 'Badminton', start: '21:00', end: '22:30',
    groups: ['jambes', 'epaules'], status: 'done', answeredAt: nov(day, 23),
  };
}

// Semaines du 2, du 9 et du 16 novembre terminées ; jeudi 26 novembre, semaine en cours (du 23).
const NOW = nov(26, 10);
const SESSIONS = [
  session(3, [['leg-extension', 3]]),
  session(10, [['leg-extension', 3]]),
  session(17, [['leg-extension', 3]], 50), // 50 min de tapis : 3 séries de jambes de plus
  session(24, [['leg-extension', 3], ['presse-a-cuisses', 3]]),
];
const ACTIVITIES = [badminton(9), badminton(23)];

describe('Séries par semaine : activités et cardio (version 1.60.0)', () => {
  it('352. Le cas de l’utilisateur : jambes 6 séries + badminton 3 = 9, comme le récapitulatif, les bilans et l’alerte ; cardio des jambes ; moyenne sur le même total', () => {
    const legs = groupWeeklySets(SESSIONS, LIB, 'jambes', NOW, ACTIVITIES, DEFAULT_CARDIO_MACHINES);
    expect(legs.weeks.map((w) => [w.start, w.direct, w.indirect, w.other, w.total])).toEqual([
      ['2026-11-02', 3, 0, 0, 3],
      ['2026-11-09', 3, 0, 3, 6], // badminton
      ['2026-11-16', 3, 0, 3, 6], // 50 min de tapis
      ['2026-11-23', 6, 0, 3, 9], // semaine en cours : 6 séries + badminton
    ]);
    // Même total que la case du récapitulatif.
    const recap = weeklyRecap(SESSIONS, LIB, NOW, DEFAULT_RECAP_SETTINGS, ACTIVITIES, DEFAULT_CARDIO_MACHINES);
    expect(recap.cells.find((c) => c.group === 'jambes')!.score).toBe(9);
    // Même chiffre que l'alerte « groupe moins travaillé » (2 dernières semaines terminées, seuil 7 : 6 et 6).
    const alert = groupAlertCandidates({ sessions: SESSIONS, exercises: LIB, activities: ACTIVITIES, machines: DEFAULT_CARDIO_MACHINES, groups: DEFAULT_RECAP_SETTINGS.groups, threshold: 7, now: NOW })
      .find((a) => a.group === 'jambes')!;
    expect(alert.recent).toEqual(legs.weeks.slice(-3, -1).map((w) => w.total));
    // Épaules : le badminton seul (3 séries hachurées), même total que le récapitulatif.
    const shoulders = groupWeeklySets(SESSIONS, LIB, 'epaules', NOW, ACTIVITIES, DEFAULT_CARDIO_MACHINES);
    expect(shoulders.weeks.map((w) => w.other)).toEqual([0, 3, 0, 3]);
    expect(recap.cells.find((c) => c.group === 'epaules')!.score).toBe(shoulders.weeks.at(-1)!.total);
    // Moyenne des semaines terminées, sur le même total : (3 + 6 + 6) ÷ 3 = 5.
    expect(legs.enough).toBe(true);
    expect(legs.average).toBe(5);
    // Contre-test : sans les activités ni le cardio (graphique jusqu'à la version 1.59.0), 6 au lieu de 9, moyenne 3.
    const before = groupWeeklySets(SESSIONS.map((s) => ({ ...s, cardio: undefined })), LIB, 'jambes', NOW);
    expect(before.weeks.at(-1)!.total).toBe(6);
    expect(before.average).toBe(3);
  });
});
