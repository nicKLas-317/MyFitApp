import { describe, expect, it } from 'vitest';
import { DEFAULT_HABITS } from '../../activities/model';
import { DEFAULT_CARDIO_MACHINES } from '../../cardio/model';
import type { Exercise, Performance, Session } from '../../domain/types';
import { createSessionFromTemplate, rebuildProfile } from '../../engine';
import { setSessionDate, setSessionLocation } from '../../history/ops';
import { buildEngineSettings, displayName, indexVariants } from '../../library/catalog';
import { SEED_EXERCISES } from '../../library/seed';
import { buildCoachExport, type CoachInput } from '../../analysis/coach';
import { buildReport, homeDuration, lineText, reportSections, reportText, type ReportInput } from '../../analysis/report';
import { periodContaining } from '../../analysis/reportPeriod';
import { DEFAULT_RECAP_SETTINGS } from '../../analysis/weekly';
import { buildBackup, parseJsonImport } from '../../transfer/backup';
import { cancelAdditions, elapsedMs, finishSession, reopenSession } from '../ops';
import { finishTimed, homeMeasure, isLateEntry, parseHomeMinutes, setHomeMinutes } from '../homeDuration';

/**
 * Durée d'une séance à la maison (version 1.61.0) : chronométrée comme à la salle quand elle est saisie en direct ;
 * saisie après coup, pas de durée, sauf si l'utilisateur la remplit.
 */
const LIB: Exercise[] = [...SEED_EXERCISES];
const SETTINGS = buildEngineSettings(LIB);
const VARIANTS = indexVariants(LIB);
const name = (id: string) => displayName(VARIANTS.get(id));
/** Le `d` novembre 2026 à `h` h `min` (heure locale). */
const at = (d: number, h: number, min = 0) => new Date(2026, 10, d, h, min).getTime();
const day = (d: number) => `2026-11-${String(d).padStart(2, '0')}`;

const CRUNCH: Performance = { variantId: 'crunch-sol', weightKg: 0, targetReps: 15, plannedSets: 3, reps: [15, 15, 15], feeling: 'bien' };
const CURL: Performance = { variantId: 'curl-biceps-halteres', weightKg: 6, targetReps: 10, plannedSets: 3, reps: [10, 10, 10], feeling: 'bien' };

/** Séance en cours, démarrée le `d` à `h` h, à la maison par défaut. */
function active(d: number, h: number, extra: Partial<Session> = {}): Session {
  return {
    id: `s-${d}-${h}`, name: 'Séance du test', date: day(d), startedAt: at(d, h), endedAt: null, createdAt: at(d, h), updatedAt: at(d, h),
    origin: 'app', state: 'active', performances: [CRUNCH, CURL], location: 'maison', ...extra,
  };
}

describe('Durée d’une séance à la maison (version 1.61.0)', () => {
  it('354. Saisie en direct : chronométrée comme à la salle ; saisie après coup (moins de 3 min, moins de 20 s par série, moins que le cardio) : pas de durée ; durée du volet enregistrée telle quelle ; séance complétée ; la salle ne change pas', () => {
    // En direct : 6 séries de 8 h 00 à 8 h 14 → 14 min, heures réelles.
    const live = active(16, 8);
    expect(homeMeasure(live, at(16, 8, 14))).toEqual({ minutes: 14, live: true, late: false });
    const done = finishTimed(live, at(16, 8, 14)).session;
    expect(done).toMatchObject({ state: 'done', endedAt: at(16, 8, 14), homeMinutes: 14, homeLive: true });
    // Après coup : les mêmes séries saisies en 2 min → pas chronométrée (« durée vide »), rien d'enregistré.
    expect(homeMeasure(live, at(16, 8, 2))).toEqual({ minutes: null, live: false, late: true });
    const late = finishTimed(live, at(16, 8, 2)).session;
    expect(late.homeMinutes).toBeUndefined();
    expect(late.homeLive).toBeUndefined();
    // Plus de 3 min, mais moins de 20 s par série en moyenne (15 séries en 4 min) : après coup ; 6 séries en 4 min : en direct.
    const many = active(16, 8, { performances: [CRUNCH, CURL, { ...CURL, variantId: 'elevations-laterales-halteres' }, { ...CURL, variantId: 'rowing-haltere' }, { ...CURL, variantId: 'kickback' }] });
    expect(homeMeasure(many, at(16, 8, 4)).late).toBe(true);
    expect(homeMeasure(live, at(16, 8, 4))).toEqual({ minutes: 4, live: true, late: false });
    // Cardio de 20 min enregistré en 5 min : impossible en direct ; 20 min de vélo en 22 min : 22 min.
    const cardio = active(16, 8, { performances: [], cardio: [{ id: 'c', machineId: 'velo', machine: 'Vélo', minutes: 20 }] });
    expect(homeMeasure(cardio, at(16, 8, 5)).late).toBe(true);
    expect(homeMeasure(cardio, at(16, 8, 22))).toEqual({ minutes: 22, live: true, late: false });
    // Plus de 600 min (séance oubliée) : pas crédible, pas de durée.
    expect(homeMeasure(live, at(16, 8) + 601 * 60_000).minutes).toBeNull();
    // Bornes : 3 min tout juste, 20 s par série tout juste → en direct.
    expect(isLateEntry(3 * 60_000, 9, 0)).toBe(false);
    expect(isLateEntry(3 * 60_000 - 1, 0, 0)).toBe(true);
    expect(isLateEntry(9 * 20_000, 9, 0)).toBe(false);
    expect(isLateEntry(9 * 20_000 - 1, 9, 0)).toBe(true);

    // Volet de fin : la durée affichée est celle enregistrée, corrigée (20 min) ou vidée.
    expect(finishTimed(live, at(16, 8, 14), { minutes: 20, live: true }).session).toMatchObject({ homeMinutes: 20, homeLive: true });
    const emptied = finishTimed(live, at(16, 8, 14), { minutes: null, live: true }).session;
    expect(emptied.homeMinutes).toBeUndefined();
    // Remplie après une saisie après coup : la durée, sans heures réelles.
    const filled = finishTimed(live, at(16, 8, 2), { minutes: 25, live: false }).session;
    expect(filled.homeMinutes).toBe(25);
    expect(filled.homeLive).toBeUndefined();

    // Séance complétée le jour même (§5.12) : 14 min, puis des pompes à 18 h, en direct (10 min) → 24 min ; après coup
    // (1 min) → 14 min ; « Annuler les ajouts » la rend telle quelle ; une séance pas chronométrée le reste.
    const pompes: Performance = { variantId: 'pompes', weightKg: 0, targetReps: 10, plannedSets: 2, reps: [10, 10], feeling: 'bien' };
    const reopened = reopenSession(done, at(16, 18));
    const added = { ...reopened, performances: [...reopened.performances, pompes] };
    expect(homeMeasure(added, at(16, 18, 10))).toEqual({ minutes: 24, live: true, late: false });
    expect(finishTimed(added, at(16, 18, 10)).session.homeMinutes).toBe(24);
    expect(finishTimed(added, at(16, 18, 1)).session.homeMinutes).toBe(14);
    expect(cancelAdditions(added, at(16, 18, 2))).toMatchObject({ homeMinutes: 14, homeLive: true, endedAt: at(16, 8, 14) });
    const lateReopened = reopenSession(late, at(16, 18));
    expect(finishTimed({ ...lateReopened, performances: [...lateReopened.performances, pompes] }, at(16, 18, 10)).session.homeMinutes).toBeUndefined();

    // Séance oubliée (§6) : sans volet, mesurée jusqu'à l'heure de fin réelle.
    expect(finishTimed(live, at(16, 8, 40)).session.homeMinutes).toBe(40);

    // Non-régression de la salle : exactement la fin d'avant (heure de fin, durée, aucun champ de la maison), même en 1 min.
    for (const end of [at(16, 18, 45), at(16, 18, 1)]) {
      const gym = active(16, 18, { location: undefined });
      const before = finishSession(gym, end);
      expect(finishTimed(gym, end)).toEqual(before);
      expect(before.session.homeMinutes).toBeUndefined();
    }
    expect(elapsedMs(finishTimed(active(16, 18, { location: undefined }), at(16, 18, 45)).session, 0)).toBe(45 * 60_000);
  });

  it('355. Durée saisie (vide, 1 à 600 min) ; corrigée puis vidée dans le détail ; sauvegarde et import ; anciennes séances sans durée ; ni la réutilisation, ni le lieu, ni la date ne l’inventent', () => {
    expect(parseHomeMinutes('')).toBeNull();
    expect(parseHomeMinutes(' 14 ')).toBe(14);
    expect(parseHomeMinutes('14 min')).toBe(14);
    for (const bad of ['0', '601', '12,5', '-3', 'abc']) expect(parseHomeMinutes(bad), bad).toBe('invalid');

    const done = finishTimed(active(16, 8), at(16, 8, 14)).session;
    const corrected = setHomeMinutes(done, 25, at(17, 9));
    expect(corrected).toMatchObject({ homeMinutes: 25, homeLive: true, updatedAt: at(17, 9) });
    const emptied = setHomeMinutes(corrected, null, at(17, 10));
    expect(emptied.homeMinutes).toBeUndefined();
    expect(setHomeMinutes(emptied, null, at(17, 11))).toBe(emptied);
    // Une ancienne séance à la maison, remplie dans le détail : la durée, sans heures réelles.
    const old: Session = { ...active(2, 8), state: 'done', endedAt: at(2, 8, 30) };
    expect(old.homeMinutes).toBeUndefined();
    expect(setHomeMinutes(old, 30, at(17, 9))).toMatchObject({ homeMinutes: 30 });
    expect(setHomeMinutes(old, 30, at(17, 9)).homeLive).toBeUndefined();

    // Sauvegarde : relue à l'identique ; une durée hors de 1 à 600, non entière, ou un `homeLive` autre que true est refusé.
    const backup = buildBackup({ sessions: [done, old], exercises: LIB }, at(17, 9));
    const parsed = parseJsonImport(JSON.stringify(backup), LIB, day(17));
    expect(parsed.kind === 'backup' && parsed.backup.sessions).toEqual([done, old]);
    for (const bad of [{ homeMinutes: 0 }, { homeMinutes: 601 }, { homeMinutes: 12.5 }, { homeLive: false }]) {
      const refused = parseJsonImport(JSON.stringify({ ...backup, sessions: [{ ...done, ...bad }] }), LIB, day(17));
      expect(refused.kind, JSON.stringify(bad)).toBe('error');
    }

    // Réutiliser une séance à la maison : une séance neuve, sans durée.
    const reused = createSessionFromTemplate(done, rebuildProfile([done], SETTINGS).profile, SETTINGS, { id: 'n', name: 'N', date: day(18), now: at(18, 8) }).session;
    expect(reused.location).toBe('maison');
    expect(reused.homeMinutes).toBeUndefined();
    // Lieu et date changés dans le détail : la durée ne change pas (le lieu revenu, la séance est la même).
    expect(setSessionLocation(setSessionLocation(done, false, at(17, 9)), true, at(17, 9))).toEqual({ ...done, updatedAt: at(17, 9) });
    expect(setSessionDate(done, day(15), at(17, 9)).homeMinutes).toBe(14);
  });

  // Bilans : la semaine du 9 novembre a 5 séances à la maison, dont 3 chronométrées (14 + 12 + 16 = 42 min) et une séance à
  // la salle de 45 min ; la semaine d'avant, 2 séances à la maison sans durée (comme avant la version 1.61.0) et une à la
  // salle ; la semaine du 16, 2 à la maison chronométrées (10 + 20 min).
  const home = (d: number, minutes?: number): Session => ({
    ...active(d, 8), id: `m-${d}`, state: 'done', endedAt: at(d, 8, 30),
    ...(minutes !== undefined ? { homeMinutes: minutes, homeLive: true as const } : {}),
  });
  const gym = (d: number): Session => ({ ...active(d, 18, { location: undefined }), id: `g-${d}`, state: 'done', endedAt: at(d, 18, 45), performances: [{ ...CURL, weightKg: 12 }] });
  const FIRST: Session = { ...gym(26), id: 'g-oct', date: '2026-10-26', startedAt: new Date(2026, 9, 26, 18).getTime(), endedAt: new Date(2026, 9, 26, 18, 45).getTime() };
  const SESSIONS = [FIRST, gym(3), home(4), home(6), gym(10), home(9, 14), home(11, 12), home(12), home(13, 16), home(14), home(16, 10), home(18, 20)];
  function report(d: number, kind: 'week' | 'month' = 'week', sessions = SESSIONS) {
    const input: ReportInput = {
      sessions, exercises: LIB, evaluations: rebuildProfile(sessions, SETTINGS).evaluations, settings: SETTINGS,
      groups: DEFAULT_RECAP_SETTINGS.groups, weighIns: [], activities: [], now: at(30, 12),
    };
    const r = buildReport(periodContaining(kind, at(d, 12)), input);
    return { report: r, lines: reportSections(r, name)[0]!.lines.map(lineText), text: reportText(r, name) };
  }

  it('356. Bilans : « Durée à la maison » à part de la durée en salle, avec les séances chronométrées ; pas de comparaison tant que la période précédente n’en a aucune ; la durée en salle ne change pas', () => {
    const week9 = report(9);
    expect(week9.lines.slice(0, 3)).toEqual([
      '6 séances (dont 5 à la maison), +3 par rapport à la semaine dernière',
      'Durée en salle : 45 min, autant que la semaine dernière',
      'Durée à la maison : 42 min, 3 séances chronométrées sur 5',
    ]);
    expect(homeDuration(week9.report)).toEqual({ value: '42 min', count: '3 séances chronométrées sur 5' });
    expect(week9.text).toContain('\n- Durée à la maison : 42 min, 3 séances chronométrées sur 5\n');
    // Semaine suivante : comparée à la précédente, qui en a (42 min) ; une seule séance : singulier.
    const week16 = report(16);
    expect(week16.lines).toContain('Durée à la maison : 30 min, 2 séances chronométrées sur 2, −12 min par rapport à la semaine dernière');
    expect(homeDuration(week16.report)).toEqual({ value: '30 min', count: '2 séances chronométrées sur 2', diff: -12 });
    expect(report(23).lines).toContain('Durée à la maison : 0 min, −30 min par rapport à la semaine dernière');
    expect(homeDuration(report(9, 'week', SESSIONS.map((s) => (s.id === 'm-9' ? s : s.id.startsWith('m-') ? { ...s, homeMinutes: undefined, homeLive: undefined } : s))).report)).toEqual({
      value: '14 min', count: '1 séance chronométrée sur 5',
    });
    // Séances à la maison, aucune chronométrée, la période précédente oui : « inconnue », comparée (une séance sans durée compte pour 0).
    const untimed16 = SESSIONS.map((s) => (s.id === 'm-16' || s.id === 'm-18' ? { ...s, homeMinutes: undefined, homeLive: undefined } : s));
    expect(report(16, 'week', untimed16).lines).toContain('Durée à la maison : inconnue, 0 séance chronométrée sur 2, −42 min par rapport à la semaine dernière');
    // Ni la période ni la précédente n'en ont : pas de ligne (les bilans d'avant ne changent pas).
    expect(report(2).lines.some((l) => l.startsWith('Durée à la maison'))).toBe(false);
    expect(homeDuration(report(2).report)).toBeNull();
    // Mois : novembre, comparé à octobre (aucune séance à la maison) : pas de comparaison.
    expect(report(9, 'month').lines).toContain('Durée à la maison : 1 h 12, 5 séances chronométrées sur 9');
    // Durée en salle : la même avec ou sans durées à la maison.
    const plain = SESSIONS.map((s) => ({ ...s, homeMinutes: undefined, homeLive: undefined }));
    for (const d of [2, 9, 16]) {
      const salle = (r: ReturnType<typeof report>) => r.lines.find((l) => l.startsWith('Durée en salle'));
      expect(salle(report(d)), String(d)).toEqual(salle(report(d, 'week', plain)));
      expect(report(d).report.totals.durationMs).toBe(report(d, 'week', plain).report.totals.durationMs);
    }
    // Sans aucune durée à la maison (séances d'avant la version 1.61.0), rien n'est inventé : pas de ligne ; avec des
    // durées, seule cette ligne s'ajoute au texte du bilan.
    expect(report(9, 'week', plain).text).not.toContain('Durée à la maison');
    expect(report(9).text.replace('\n- Durée à la maison : 42 min, 3 séances chronométrées sur 5', '')).toBe(report(9, 'week', plain).text);
  });

  it('357. Export coach : « debut » et « duree_min » pour une séance à la maison chronométrée en direct, « duree_min » seul pour une durée remplie après coup, rien sinon ; règle « Salle et maison »', () => {
    const sessions: Session[] = [
      gym(10),
      home(9, 14),
      { ...home(11), homeMinutes: 20 },
      home(12),
    ];
    const input: CoachInput = {
      sessions, exercises: LIB, settings: SETTINGS, recap: DEFAULT_RECAP_SETTINGS, activities: [], habits: [...DEFAULT_HABITS], machines: [...DEFAULT_CARDIO_MACHINES],
      weighIns: [], heightCm: null, ignoredAlerts: {}, appVersion: '1.61.0', now: at(16, 9),
    };
    const data = buildCoachExport(input);
    const view = (date: string) => data.semaine.seances.find((s) => s.date === date)!;
    expect(view(day(9))).toMatchObject({ lieu: 'maison', debut: '08:00', duree_min: 14 });
    expect(view(day(11))).toMatchObject({ lieu: 'maison', duree_min: 20 });
    expect(view(day(11))).not.toHaveProperty('debut');
    expect(view(day(12))).not.toHaveProperty('debut');
    expect(view(day(12))).not.toHaveProperty('duree_min');
    // La salle ne change pas.
    expect(view(day(10))).toMatchObject({ lieu: 'salle', debut: '18:00', duree_min: 45 });
    const rule = data.regles.find((r) => r.startsWith('Salle et maison'))!;
    expect(rule).toContain('chronométrée comme à la salle quand elle est saisie en direct (« debut », « duree_min »)');
    expect(rule).toContain('« duree_min » seul, sans « debut »');
    expect(rule).not.toContain('ne sont pas significatives');
    expect(data.recapitulatif.texte_du_bilan.join('\n')).toContain('- Durée à la maison : 34 min, 2 séances chronométrées sur 3');
  });
});
