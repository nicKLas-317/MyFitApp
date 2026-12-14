import { describe, expect, it } from 'vitest';
import { DEFAULT_HABITS } from '../../activities/model';
import { DEFAULT_CARDIO_MACHINES } from '../../cardio/model';
import type { Exercise, Performance, Session } from '../../domain/types';
import { rebuildProfile } from '../../engine';
import { buildEngineSettings, displayName, indexVariants } from '../../library/catalog';
import { SEED_EXERCISES } from '../../library/seed';
import { buildCoachExport, type CoachInput } from '../../analysis/coach';
import { buildReport, lineText, reportSections, reportText, type ReportInput } from '../../analysis/report';
import { periodContaining } from '../../analysis/reportPeriod';
import { DEFAULT_RECAP_SETTINGS } from '../../analysis/weekly';
import { elapsedMs, reopenSession } from '../ops';
import { finishTimed, homeMeasure, parseMinutes } from '../homeDuration';
import { CHECK_GYM_MS, CHECK_HOME_MS, finishMeasure, finishPlan, gymMinutes, gymMinutesMax, lastEntryAt, setGymMinutes } from '../finishCheck';

/**
 * Durée à vérifier (version 1.62.0) : au-delà de 90 min à la maison ou de 3 h à la salle, la durée va jusqu'à la
 * dernière saisie (fin = dernière saisie), modifiable ; durée d'une séance à la salle corrigée dans le détail.
 */
const LIB: Exercise[] = [...SEED_EXERCISES];
const SETTINGS = buildEngineSettings(LIB);
const VARIANTS = indexVariants(LIB);
const name = (id: string) => displayName(VARIANTS.get(id));
/** Le `d` novembre 2026 à `h` h `min` (heure locale). */
const at = (d: number, h: number, min = 0) => new Date(2026, 10, d, h, min).getTime();
const day = (d: number) => `2026-11-${String(d).padStart(2, '0')}`;
const minutes = (ms: number) => Math.round(ms / 60_000);

const CRUNCH: Performance = { variantId: 'crunch-sol', weightKg: 0, targetReps: 15, plannedSets: 3, reps: [15, 15, 15], feeling: 'bien' };
const CURL: Performance = { variantId: 'curl-biceps-halteres', weightKg: 6, targetReps: 10, plannedSets: 3, reps: [10, 10, 10], feeling: 'bien' };
const PEC: Performance = { variantId: 'pec-deck', weightKg: 30, targetReps: 10, plannedSets: 3, reps: [10, 10, 10], feeling: 'bien' };

/** Séance en cours démarrée le `d` à `h` h, dernière saisie `last` minutes après le début. */
function active(d: number, h: number, last: number, extra: Partial<Session> = {}): Session {
  return {
    id: `s-${d}-${h}`, name: 'Séance du test', date: day(d), startedAt: at(d, h), endedAt: null, createdAt: at(d, h), updatedAt: at(d, h, last),
    origin: 'app', state: 'active', performances: [PEC], ...extra,
  };
}
const home = (d: number, h: number, last: number, extra: Partial<Session> = {}) => active(d, h, last, { location: 'maison', performances: [CRUNCH, CURL], ...extra });

describe('Durée à vérifier (version 1.62.0)', () => {
  it('360. Au-delà de 3 h à la salle ou de 90 min à la maison : durée jusqu’à la dernière saisie, fin à cette heure, modifiable ; en dessous, rien ne change ; saisie après coup ; séance complétée', () => {
    expect(CHECK_GYM_MS).toBe(3 * 3600_000);
    expect(CHECK_HOME_MS).toBe(90 * 60_000);

    // Salle, ouverte à 7 h, dernière série à 7 h 40, « Terminer » à midi : 40 min, fin à 7 h 40.
    const gym = active(16, 7, 40);
    const noon = finishMeasure(gym, at(16, 12));
    expect(noon).toEqual({ minutes: 40, live: true, late: false, check: { lastAt: at(16, 7, 40), totalMs: 5 * 3600_000 }, endAt: at(16, 7, 40) });
    let plan = finishPlan(gym, noon, undefined);
    expect(plan).toEqual({ endAt: at(16, 7, 40), home: undefined });
    const gymDone = finishTimed(gym, plan.endAt, plan.home).session;
    expect(gymDone).toMatchObject({ state: 'done', endedAt: at(16, 7, 40) });
    expect(minutes(elapsedMs(gymDone, gymDone.endedAt!))).toBe(40);
    expect(gymDone.homeMinutes).toBeUndefined();
    // Corrigée dans le volet (55 min) : fin = début + durée ; au plus le temps écoulé depuis le début (300 min).
    plan = finishPlan(gym, noon, 55);
    expect(plan.endAt).toBe(at(16, 7, 55));
    expect(gymMinutesMax(noon.check!)).toBe(300);
    expect(parseMinutes('300', 300, false)).toBe(300);
    expect(parseMinutes('301', 300, false)).toBe('invalid');
    expect(parseMinutes('', 300, false)).toBe('invalid');
    // Bornes : 3 h tout juste, comme avant (fin maintenant) ; une minute de plus, durée à vérifier.
    expect(finishMeasure(gym, at(16, 10))).toEqual({ minutes: null, live: false, late: false, check: null, endAt: at(16, 10) });
    expect(finishMeasure(gym, at(16, 10, 1)).check).toEqual({ lastAt: at(16, 7, 40), totalMs: (3 * 60 + 1) * 60_000 });
    // Sous le seuil (2 h 30) : comme avant, la fin est l'heure de « Terminer ».
    expect(finishPlan(gym, finishMeasure(gym, at(16, 9, 30)), undefined)).toEqual({ endAt: at(16, 9, 30), home: undefined });

    // Maison, mêmes heures : 40 min, heures réelles, fin à 7 h 40.
    const morning = home(16, 7, 40);
    const homeNoon = finishMeasure(morning, at(16, 12));
    expect(homeNoon).toEqual({ minutes: 40, live: true, late: false, check: { lastAt: at(16, 7, 40), totalMs: 5 * 3600_000 }, endAt: at(16, 7, 40) });
    plan = finishPlan(morning, homeNoon, undefined);
    expect(finishTimed(morning, plan.endAt, plan.home).session).toMatchObject({ endedAt: at(16, 7, 40), homeMinutes: 40, homeLive: true });
    // Corrigée (30 min) ou vidée : la fin reste la dernière saisie.
    plan = finishPlan(morning, homeNoon, 30);
    expect(finishTimed(morning, plan.endAt, plan.home).session).toMatchObject({ endedAt: at(16, 7, 40), homeMinutes: 30 });
    plan = finishPlan(morning, homeNoon, null);
    const emptied = finishTimed(morning, plan.endAt, plan.home).session;
    expect(emptied.homeMinutes).toBeUndefined();
    expect(emptied.endedAt).toBe(at(16, 7, 40));
    // Bornes : 90 min tout juste, comme avant (90 min mesurées) ; une minute de plus, durée à vérifier.
    expect(finishMeasure(morning, at(16, 8, 30))).toEqual({ ...homeMeasure(morning, at(16, 8, 30)), check: null, endAt: at(16, 8, 30) });
    expect(finishMeasure(morning, at(16, 8, 30)).minutes).toBe(90);
    expect(finishMeasure(morning, at(16, 8, 31)).minutes).toBe(40);
    // Sous le seuil : exactement la mesure de la version 1.61.0.
    expect(finishMeasure(morning, at(16, 7, 45))).toEqual({ minutes: 45, live: true, late: false, check: null, endAt: at(16, 7, 45) });

    // Saisie après coup oubliée : séance ouverte à 20 h, 6 séries notées en 2 min, « Terminer » à 23 h : pas chronométrée,
    // fin à la dernière saisie.
    const late = home(16, 20, 2);
    const lateMeasure = finishMeasure(late, at(16, 23));
    expect(lateMeasure).toMatchObject({ minutes: null, live: false, late: true, check: { lastAt: at(16, 20, 2) }, endAt: at(16, 20, 2) });
    plan = finishPlan(late, lateMeasure, undefined);
    expect(finishTimed(late, plan.endAt, plan.home).session.homeMinutes).toBeUndefined();

    // Séance complétée oubliée : salle 8 h – 8 h 45, rouverte à 18 h, une série à 18 h 05, « Terminer » à 23 h :
    // 45 + 5 = 50 min, fin à 18 h 05 (la pause n'est jamais comptée, ni dans le seuil).
    const morningGym: Session = { ...active(16, 8, 45), state: 'done', endedAt: at(16, 8, 45) };
    const reopened = { ...reopenSession(morningGym, at(16, 18)), performances: [PEC, CURL], updatedAt: at(16, 18, 5) };
    const completed = finishMeasure(reopened, at(16, 23));
    expect(completed).toMatchObject({ minutes: 50, check: { lastAt: at(16, 18, 5), totalMs: (45 + 300) * 60_000 }, endAt: at(16, 18, 5) });
    const completedDone = finishTimed(reopened, completed.endAt).session;
    expect(minutes(elapsedMs(completedDone, completedDone.endedAt!))).toBe(50);
    // Corrigée à 1 h 10 : fin = début + pause + durée (18 h 25).
    expect(finishPlan(reopened, completed, 70).endAt).toBe(at(16, 18, 25));
    // Rouverte à 18 h et terminée à 20 h (45 + 120 = 165 min, sous 3 h) : comme avant.
    expect(finishMeasure(reopened, at(16, 20)).check).toBeNull();
    // Maison complétée : 14 min le matin, une série à 18 h 10, « Terminer » à 21 h : 14 + 10 = 24 min.
    const homeMorning: Session = { ...home(16, 8, 14), state: 'done', endedAt: at(16, 8, 14), homeMinutes: 14, homeLive: true, performances: [CRUNCH] };
    const homeReopened = { ...reopenSession(homeMorning, at(16, 18)), performances: [CRUNCH, CURL], updatedAt: at(16, 18, 10) };
    expect(finishMeasure(homeReopened, at(16, 21))).toMatchObject({ minutes: 24, live: true, check: { lastAt: at(16, 18, 10) } });

    // Dernière saisie : jamais avant le début ni après maintenant.
    expect(lastEntryAt({ ...gym, updatedAt: at(16, 6) }, at(16, 12))).toBe(at(16, 7));
    expect(lastEntryAt({ ...gym, updatedAt: at(16, 13) }, at(16, 12))).toBe(at(16, 12));
  });

  // Semaine du 2 novembre : une séance à la salle de 45 min (la première) ; semaine du 9 : la séance oubliée de 7 h à midi.
  const done = (d: number, h: number, end: number, extra: Partial<Session> = {}): Session => ({
    ...active(d, h, 0), id: `g-${d}`, state: 'done', endedAt: at(d, h) + end * 60_000, ...extra,
  });
  const FIRST = done(3, 18, 45);
  const FORGOTTEN = done(10, 7, 300);

  function lines(sessions: Session[]) {
    const input: ReportInput = {
      sessions, exercises: LIB, evaluations: rebuildProfile(sessions, SETTINGS).evaluations, settings: SETTINGS,
      groups: DEFAULT_RECAP_SETTINGS.groups, weighIns: [], activities: [], now: at(30, 12),
    };
    const r = buildReport(periodContaining('week', at(10, 12)), input);
    return { lines: reportSections(r, name)[0]!.lines.map(lineText), text: reportText(r, name) };
  }
  function coach(sessions: Session[]) {
    const input: CoachInput = {
      sessions, exercises: LIB, settings: SETTINGS, recap: DEFAULT_RECAP_SETTINGS, activities: [], habits: [...DEFAULT_HABITS], machines: [...DEFAULT_CARDIO_MACHINES],
      weighIns: [], heightCm: null, ignoredAlerts: {}, appVersion: '1.62.0', now: at(16, 9),
    };
    return buildCoachExport(input);
  }

  it('361. Durée d’une séance à la salle corrigée dans le détail : fin = début + durée (pause gardée) ; bilan de la semaine et export coach suivent', () => {
    expect(gymMinutes(FORGOTTEN)).toBe(300);
    const corrected = setGymMinutes(FORGOTTEN, 40, at(11, 9));
    expect(corrected).toMatchObject({ startedAt: at(10, 7), endedAt: at(10, 7, 40), updatedAt: at(11, 9) });
    expect(gymMinutes(corrected)).toBe(40);
    expect(setGymMinutes(corrected, 40, at(11, 10))).toBe(corrected);
    // Séance complétée (8 h 00 – 8 h 45 puis 18 h 00 – 18 h 20, pause de 9 h 15) : la pause est gardée, 1 h 10 → fin à 18 h 25.
    const twoParts = done(12, 8, 620, { pauseMs: (9 * 60 + 15) * 60_000 });
    expect(gymMinutes(twoParts)).toBe(65);
    expect(setGymMinutes(twoParts, 70, at(12, 20))).toMatchObject({ endedAt: at(12, 18, 25), pauseMs: twoParts.pauseMs });
    // Séance importée sans heures : pas de durée, rien ne change.
    const imported: Session = { ...FIRST, id: 'imp', origin: 'import', startedAt: null, endedAt: null };
    expect(gymMinutes(imported)).toBeNull();
    expect(setGymMinutes(imported, 40, at(11, 9))).toBe(imported);

    // Bilan de la semaine du 9 : 5 h 00 avant, 40 min après ; l'écart suit.
    const before = lines([FIRST, FORGOTTEN]);
    const after = lines([FIRST, corrected]);
    expect(before.lines).toContain('Durée en salle : 5 h 00, +4 h 15 par rapport à la semaine dernière');
    expect(after.lines).toContain('Durée en salle : 40 min, −5 min par rapport à la semaine dernière');
    expect(after.text).toContain('\n- Durée en salle : 40 min, −5 min par rapport à la semaine dernière\n');
    // Export coach (semaine du 9) : « duree_min » 300 puis 40, « debut » inchangé ; texte du bilan aligné.
    const view = (sessions: Session[]) => coach(sessions).semaine.seances.find((s) => s.date === day(10))!;
    expect(view([FIRST, FORGOTTEN])).toMatchObject({ lieu: 'salle', debut: '07:00', duree_min: 300 });
    expect(view([FIRST, corrected])).toMatchObject({ lieu: 'salle', debut: '07:00', duree_min: 40 });
    expect(coach([FIRST, corrected]).recapitulatif.texte_du_bilan.join('\n')).toContain('- Durée en salle : 40 min, −5 min par rapport à la semaine dernière');
  });
});
