import { describe, expect, it } from 'vitest';
import type { ProgramSession, Session, SessionPlan, WeekProgram } from '../../domain/types';
import { DEFAULT_HABITS, answer, type ActivityRecord } from '../../activities/model';
import { activitiesYesterday, programPending, programQueue, proposedEntry } from '../programQueue';

const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime();
const ps = (id: string, home: boolean, notAfter?: string[]): ProgramSession => ({
  id,
  createdAt: at(21, 9),
  updatedAt: at(21, 9),
  title: id,
  items: [{ kind: 'exercise', variantId: 'pec-deck' }],
  pasted: [{ kind: 'exercise', variantId: 'pec-deck' }],
  ...(home ? { location: 'maison' as const } : {}),
  ...(notAfter ? { notAfter } : {}),
});
const PROGRAM: WeekProgram = {
  id: 'prog',
  pastedAt: at(21, 9),
  updatedAt: at(21, 9),
  sessions: [ps('haut', false), ps('abdos', true), ps('jambes', false, ['badminton']), ps('dos', false), ps('gainage', true)],
};
const PLAN: SessionPlan = { id: 'plan', createdAt: at(20, 9), updatedAt: at(20, 9), items: [{ kind: 'exercise', variantId: 'leg-curl' }] };
function doneFrom(planId: string, day: number): Session {
  return {
    id: `s-${planId}`, name: 'x', date: `2026-12-${day}`, startedAt: at(day, 8), endedAt: at(day, 9), createdAt: at(day, 8), updatedAt: at(day, 9),
    origin: 'app', state: 'done', performances: [{ variantId: 'pec-deck', weightKg: 30, targetReps: 9, plannedSets: 3, reps: [9, 9, 9], feeling: 'bien' }],
    fromPlan: { planId, variantIds: ['pec-deck'] },
  };
}
const ids = (q: ReturnType<typeof programQueue>) => q.map((e) => [e.plan.id, e.blockedBy]);

describe('Programme de la semaine : séance proposée sur l’accueil (version 1.65.0)', () => {
  it('371. File du lieu (séance prévue en tête, puis le programme, sans les séances faites) ; badminton d’hier, confirmé ou sans réponse ; tout écarté : rien', () => {
    // Mardi 22, sans badminton la veille (réponse « Non ») : salle haut, jambes, dos ; maison abdos, gainage.
    const declined: ActivityRecord[] = [answer({ habit: DEFAULT_HABITS[0]!, date: '2026-12-21' }, false, at(21, 23))];
    const none = activitiesYesterday(DEFAULT_HABITS, declined, at(22, 10));
    expect(none).toEqual([]);
    const gym = programQueue({ plan: null, program: PROGRAM, sessions: [], yesterday: none, home: false });
    expect(ids(gym)).toEqual([['haut', null], ['jambes', null], ['dos', null]]);
    expect(proposedEntry(gym)?.plan.id).toBe('haut');
    expect(proposedEntry(gym)?.rank).toBe(1);
    expect(ids(programQueue({ plan: null, program: PROGRAM, sessions: [], yesterday: none, home: true }))).toEqual([['abdos', null], ['gainage', null]]);

    // La séance prévue unique, de ce lieu, passe en tête ; d'un autre lieu, elle n'y est pas.
    expect(ids(programQueue({ plan: PLAN, program: PROGRAM, sessions: [], yesterday: none, home: false }))[0]).toEqual(['plan', null]);
    expect(ids(programQueue({ plan: PLAN, program: PROGRAM, sessions: [], yesterday: none, home: true })).map(([id]) => id)).toEqual(['abdos', 'gainage']);

    // « haut » faite : « jambes » proposée.
    const afterHaut = programQueue({ plan: null, program: PROGRAM, sessions: [doneFrom('haut', 21)], yesterday: none, home: false });
    expect(proposedEntry(afterHaut)?.plan.id).toBe('jambes');

    // Badminton confirmé lundi : mardi, « jambes » écartée, « dos » proposée ; mercredi, plus rien d'écarté.
    const yes: ActivityRecord[] = [answer({ habit: DEFAULT_HABITS[0]!, date: '2026-12-21' }, true, at(21, 23))];
    const tuesday = activitiesYesterday(DEFAULT_HABITS, yes, at(22, 10));
    expect(tuesday).toEqual(['Badminton']);
    const blocked = programQueue({ plan: null, program: PROGRAM, sessions: [doneFrom('haut', 21)], yesterday: tuesday, home: false });
    expect(ids(blocked)).toEqual([['jambes', 'badminton'], ['dos', null]]);
    expect(proposedEntry(blocked)?.plan.id).toBe('dos');
    expect(activitiesYesterday(DEFAULT_HABITS, yes, at(23, 10))).toEqual([]);

    // Question d'hier sans réponse : le badminton compte comme fait ; lundi soir (avant 22 h 30 le mardi n'est pas « hier ») : rien.
    expect(activitiesYesterday(DEFAULT_HABITS, [], at(22, 10))).toEqual(['Badminton']);
    expect(activitiesYesterday(DEFAULT_HABITS, [], at(21, 23))).toEqual([]);
    // Toute activité : un futsal ponctuel d'hier écarte « Pas le lendemain du futsal ».
    const futsal: ActivityRecord = { ...yes[0]!, id: 'act-ponctuelle-futsal-2026-12-21', habitId: 'ponctuelle-futsal', name: 'Futsal', oneOff: true };
    expect(activitiesYesterday([], [futsal], at(22, 10))).toEqual(['Futsal']);
    const withFutsal = { ...PROGRAM, sessions: [ps('foot', false, ['futsal'])] };
    expect(ids(programQueue({ plan: null, program: withFutsal, sessions: [], yesterday: ['Futsal'], home: false }))).toEqual([['foot', 'futsal']]);

    // Toutes écartées : rien de proposé (séance libre) ; la file les garde pour les puces.
    const onlyLegs = { ...PROGRAM, sessions: [ps('jambes', false, ['badminton'])] };
    const all = programQueue({ plan: null, program: onlyLegs, sessions: [], yesterday: tuesday, home: false });
    expect(all).toHaveLength(1);
    expect(proposedEntry(all)).toBeNull();

    // Séances non faites : la séance pour compléter la semaine reste masquée tant qu'il y en a.
    expect(programPending(PROGRAM, [])).toBe(true);
    expect(programPending(null, [])).toBe(false);
    const allDone = PROGRAM.sessions.map((s, i) => ({ ...doneFrom(s.id, 21), id: `d${i}` }));
    expect(programPending(PROGRAM, allDone)).toBe(false);
  });
});
