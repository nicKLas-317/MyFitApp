import { describe, expect, it } from 'vitest';
import { DEFAULT_HABITS } from '../../activities/model';
import { DEFAULT_CARDIO_MACHINES } from '../../cardio/model';
import type { Exercise, Performance, Session } from '../../domain/types';
import { createSessionFromTemplate, rebuildProfile } from '../../engine';
import { setSessionDate, setSessionLocation } from '../../history/ops';
import { buildEngineSettings, displayName, indexVariants } from '../../library/catalog';
import { SEED_EXERCISES } from '../../library/seed';
import { buildCoachExport, type CoachInput } from '../../analysis/coach';
import { buildReport, durationSummary, lineText, reportSections, reportText, type ReportInput } from '../../analysis/report';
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

  it('356. Bilans : la durée des séances à la maison chronométrées dans la durée totale, avec « dont maison » ; la durée de la salle ne change pas (version 1.67.0 : une seule ligne)', () => {
    const week9 = report(9);
    expect(week9.lines.slice(0, 3)).toEqual([
      '6 séances (dont 5 à la maison), +3 par rapport à la semaine dernière',
      'Durée totale : 1 h 27, dont salle 45 min · dont maison 42 min (3 séances chronométrées sur 5), autant que la semaine dernière',
      'Écart de durée sur la salle seule : séances à la maison non chronométrées cette semaine et la semaine dernière.',
    ]);
    expect(durationSummary(week9.report)).toEqual({
      value: '1 h 27', totalMinutes: 87, detail: 'dont salle 45 min · dont maison 42 min (3 séances chronométrées sur 5)', unknown: '', diff: 0, gymOnly: true,
      untimed: { current: 2, previous: 2 },
    });
    // Semaine suivante (version 1.67.1) : la précédente a 2 séances à la maison non chronométrées : écart sur la salle
    // seule (0 contre 45 ; −57 min sur la durée totale en version 1.67.0).
    const week16 = report(16);
    expect(week16.lines).toContain('Durée totale : 30 min, dont maison 30 min (2 séances chronométrées sur 2), −45 min par rapport à la semaine dernière');
    expect(week16.lines).toContain('Écart de durée sur la salle seule : séances à la maison non chronométrées la semaine dernière.');
    // Aucune séance à la maison non chronométrée ni dans l'une ni dans l'autre : durée totale comparée (0 contre 30).
    expect(report(23).lines).toContain('Durée totale : 0 min, −30 min par rapport à la semaine dernière');
    expect(report(23).lines.some((l) => l.startsWith('Écart de durée'))).toBe(false);
    // Une seule séance chronométrée : singulier.
    const oneTimed = SESSIONS.map((s) => (s.id === 'm-9' ? s : s.id.startsWith('m-') ? { ...s, homeMinutes: undefined, homeLive: undefined } : s));
    expect(durationSummary(report(9, 'week', oneTimed).report)?.detail).toBe('dont salle 45 min · dont maison 14 min (1 séance chronométrée sur 5)');
    // Séances à la maison, aucune chronométrée, sans séance à la salle, la période précédente chronométrée en partie : la
    // durée de la salle (0 min), sans « dont maison », écart sur la salle seule (−1 h 27 en version 1.67.0).
    const untimed16 = SESSIONS.map((s) => (s.id === 'm-16' || s.id === 'm-18' ? { ...s, homeMinutes: undefined, homeLive: undefined } : s));
    expect(report(16, 'week', untimed16).lines).toContain('Durée totale : 0 min, −45 min par rapport à la semaine dernière');
    expect(report(16, 'week', untimed16).lines).toContain('Écart de durée sur la salle seule : séances à la maison non chronométrées cette semaine et la semaine dernière.');
    // Ni la période ni la précédente n'ont de séance à la maison chronométrée : la durée de la salle seule, sans détail.
    expect(report(2).lines).toContain('Durée totale : 45 min, autant que la semaine dernière');
    expect(report(2).lines.some((l) => l.includes('maison 4') || l.startsWith('Écart de durée'))).toBe(false);
    // Mois : novembre (4 séances à la maison non chronométrées), comparé à octobre : écart sur la salle seule (90 contre 45).
    expect(report(9, 'month').lines).toContain('Durée totale : 2 h 42, dont salle 1 h 30 · dont maison 1 h 12 (5 séances chronométrées sur 9), +45 min par rapport au mois dernier');
    expect(report(9, 'month').lines).toContain('Écart de durée sur la salle seule : séances à la maison non chronométrées ce mois-ci.');
    // Durée de la salle : la même avec ou sans durées à la maison.
    const plain = SESSIONS.map((s) => ({ ...s, homeMinutes: undefined, homeLive: undefined }));
    for (const d of [2, 9, 16]) expect(report(d).report.totals.durationMs, String(d)).toBe(report(d, 'week', plain).report.totals.durationMs);
    // Sans aucune durée à la maison (séances d'avant la version 1.61.0), rien n'est inventé : la durée de la salle ; avec
    // des durées, seules la ligne de la durée et celle de l'écart changent dans le texte du bilan.
    expect(report(9, 'week', plain).lines).toContain('Durée totale : 45 min, autant que la semaine dernière');
    expect(report(9, 'week', plain).text).not.toContain('maison 4');
    expect(
      report(9)
        .text.replace('1 h 27, dont salle 45 min · dont maison 42 min (3 séances chronométrées sur 5)', '45 min')
        .replace('\n- Écart de durée sur la salle seule : séances à la maison non chronométrées cette semaine et la semaine dernière.', ''),
    ).toBe(report(9, 'week', plain).text);
  });

  it('377. Durée totale (version 1.67.0) : salle et maison chronométrée sur une seule ligne ; sans séance à la maison chronométrée, la durée de la salle ; comparée sur la durée totale, ou sur la salle seule quand la période précédente n’a rien de chronométré à la maison ; « duree_totale_min » dans l’export coach', () => {
    // Semaine du 9 au 15 novembre : salle 1 h 00 + 1 h 04 = 2 h 04, maison 14 + 12 + 16 = 42 min (3 sur 5) ; semaine
    // d'avant : salle 40 min, 2 séances à la maison sans durée (avant la version 1.61.0).
    const g = (d: number, minutes: number): Session => ({ ...gym(d), endedAt: at(d, 18, minutes) });
    const before = [FIRST, g(3, 40), home(4), home(6)];
    const week = [g(10, 60), g(12, 64), home(9, 14), home(11, 12), home(13), home(14, 16), home(15)];
    const withHome = report(9, 'week', [...before, ...week]);
    expect(withHome.lines[1]).toBe('Durée totale : 2 h 46, dont salle 2 h 04 · dont maison 42 min (3 séances chronométrées sur 5), +1 h 24 par rapport à la semaine dernière');
    expect(withHome.lines[2]).toBe('Écart de durée sur la salle seule : séances à la maison non chronométrées cette semaine et la semaine dernière.');
    expect(withHome.text).toContain(
      '\n- Durée totale : 2 h 46, dont salle 2 h 04 · dont maison 42 min (3 séances chronométrées sur 5), +1 h 24 par rapport à la semaine dernière\n- Écart de durée sur la salle seule : séances à la maison non chronométrées cette semaine et la semaine dernière.\n- Cardio',
    );
    expect(withHome.text).not.toMatch(/Durée en salle|Durée à la maison/);
    // Sans séance à la maison chronométrée : la durée totale est celle de la salle, sans « dont », sans ligne d'écart.
    const untimed = week.map((s) => ({ ...s, homeMinutes: undefined, homeLive: undefined }));
    const gymOnly = report(9, 'week', [...before, ...untimed]);
    expect(gymOnly.lines[1]).toBe('Durée totale : 2 h 04, +1 h 24 par rapport à la semaine dernière');
    expect(gymOnly.lines[2]!.startsWith('Cardio')).toBe(true);
    expect(durationSummary(gymOnly.report)).toEqual({ value: '2 h 04', totalMinutes: 124, detail: '', unknown: '', diff: 84 });
    // Toutes les séances à la maison chronométrées, dans les deux semaines : comparée sur la durée totale (166 contre 50).
    const timedBefore = [FIRST, g(3, 40), home(4, 10)];
    const timedWeek = [g(10, 60), g(12, 64), home(9, 14), home(11, 12), home(14, 16)];
    const total = report(9, 'week', [...timedBefore, ...timedWeek]);
    expect(total.lines[1]).toBe('Durée totale : 2 h 46, dont salle 2 h 04 · dont maison 42 min (3 séances chronométrées sur 3), +1 h 56 par rapport à la semaine dernière');
    expect(total.lines.some((l) => l.startsWith('Écart de durée'))).toBe(false);
    // La semaine d'avant, une seule séance à la maison non chronométrée : salle seule (+1 h 24), au singulier.
    const partBefore = report(9, 'week', [FIRST, g(3, 40), home(4, 10), home(6), ...timedWeek]);
    expect(partBefore.lines.slice(1, 3)).toEqual([
      'Durée totale : 2 h 46, dont salle 2 h 04 · dont maison 42 min (3 séances chronométrées sur 3), +1 h 24 par rapport à la semaine dernière',
      'Écart de durée sur la salle seule : séance à la maison non chronométrée la semaine dernière.',
    ]);
    // Une séance à la salle sans heure (import) : signalée dans le détail, comptée pour 0.
    const imported: Session = { ...g(10, 60), id: 'imp', origin: 'import', startedAt: null, endedAt: null };
    const unknown = report(9, 'week', [...before, ...week.filter((s) => s.id !== 'g-10'), imported]);
    expect(unknown.lines[1]).toBe('Durée totale : 1 h 46, dont salle 1 h 04 (1 séance sans durée) · dont maison 42 min (3 séances chronométrées sur 5), +24 min par rapport à la semaine dernière');
    expect(report(9, 'week', [...before, ...untimed.filter((s) => s.id !== 'g-10'), imported]).lines[1]).toBe('Durée totale : 1 h 04 (1 séance sans durée), +24 min par rapport à la semaine dernière');
    // Première semaine suivie : pas d'écart, pas de ligne d'écart.
    const first = report(9, 'week', week);
    expect(first.lines[1]).toBe('Durée totale : 2 h 46, dont salle 2 h 04 · dont maison 42 min (3 séances chronométrées sur 5)');
    expect(first.lines.some((l) => l.startsWith('Écart de durée'))).toBe(false);

    // Export coach : « duree_totale_min » dans le récapitulatif, le reste inchangé.
    const coach = (sessions: Session[]) =>
      buildCoachExport({
        sessions, exercises: LIB, settings: SETTINGS, recap: DEFAULT_RECAP_SETTINGS, activities: [], habits: [...DEFAULT_HABITS], machines: [...DEFAULT_CARDIO_MACHINES],
        weighIns: [], heightCm: null, ignoredAlerts: {}, appVersion: '1.67.0', now: at(16, 9),
      });
    const data = coach([...before, ...week]);
    expect(data.recapitulatif.duree_totale_min).toBe(166);
    expect(Object.keys(data.recapitulatif).slice(0, 3)).toEqual(['seuil_rouge_series', 'seances', 'duree_totale_min']);
    expect(data.semaine.seances.find((s) => s.date === day(9))).toMatchObject({ debut: '08:00', duree_min: 14 });
    expect(data.recapitulatif.texte_du_bilan).toContain('- Durée totale : 2 h 46, dont salle 2 h 04 · dont maison 42 min (3 séances chronométrées sur 5), +1 h 24 par rapport à la semaine dernière');
    expect(coach([...before, ...untimed]).recapitulatif.duree_totale_min).toBe(124);
  });

  it('378. Fausse baisse de la durée totale (version 1.67.1) : une séance à la maison non chronométrée dans l’une des deux périodes, l’autre chronométrée : écart sur la salle seule, avec la ligne qui le dit, à l’écran, dans le mail et dans le texte du bilan de l’export coach', () => {
    const g = (d: number, minutes: number): Session => ({ ...gym(d), endedAt: at(d, 18, minutes) });
    // Semaine du 2 novembre : salle 40 min, maison 10 + 20 min, toutes chronométrées (1 h 10).
    const before = [FIRST, g(3, 40), home(4, 10), home(6, 20)];
    // Semaine du 9 : salle 40 min, maison 10 min chronométrées et une séance non chronométrée (faite, mais sans durée).
    const week = [g(10, 40), home(9, 10), home(11)];
    const r = report(9, 'week', [...before, ...week]);
    // Sur la durée totale (version 1.67.0) : 50 contre 70, « −20 min », une fausse baisse ; sur la salle seule : autant.
    expect(r.lines.slice(1, 3)).toEqual([
      'Durée totale : 50 min, dont salle 40 min · dont maison 10 min (1 séance chronométrée sur 2), autant que la semaine dernière',
      'Écart de durée sur la salle seule : séance à la maison non chronométrée cette semaine.',
    ]);
    expect(durationSummary(r.report)).toMatchObject({ totalMinutes: 50, diff: 0, gymOnly: true, untimed: { current: 1, previous: 0 } });
    expect(r.text).toContain(
      '\n- Durée totale : 50 min, dont salle 40 min · dont maison 10 min (1 séance chronométrée sur 2), autant que la semaine dernière\n- Écart de durée sur la salle seule : séance à la maison non chronométrée cette semaine.\n',
    );
    expect(r.text).not.toContain('−20 min');
    // Deux séances non chronométrées, et la salle en hausse : « +15 min », au pluriel.
    const two = report(9, 'week', [...before, g(10, 55), home(9, 10), home(11), home(12)]);
    expect(two.lines[1]).toBe('Durée totale : 1 h 05, dont salle 55 min · dont maison 10 min (1 séance chronométrée sur 3), +15 min par rapport à la semaine dernière');
    expect(two.lines[2]).toBe('Écart de durée sur la salle seule : séances à la maison non chronométrées cette semaine.');
    // Le cas inverse, fausse hausse : la semaine d'avant a une séance non chronométrée.
    const rise = report(9, 'week', [FIRST, g(3, 40), home(4, 10), home(6), g(10, 40), home(9, 10), home(11, 20)]);
    expect(rise.lines.slice(1, 3)).toEqual([
      'Durée totale : 1 h 10, dont salle 40 min · dont maison 30 min (2 séances chronométrées sur 2), autant que la semaine dernière',
      'Écart de durée sur la salle seule : séance à la maison non chronométrée la semaine dernière.',
    ]);
    // Toutes chronométrées des deux côtés : durée totale comparée, sans ligne (70 contre 70).
    const timed = report(9, 'week', [...before, g(10, 40), home(9, 10), home(11, 20)]);
    expect(timed.lines[1]).toBe('Durée totale : 1 h 10, dont salle 40 min · dont maison 30 min (2 séances chronométrées sur 2), autant que la semaine dernière');
    expect(timed.lines.some((l) => l.startsWith('Écart de durée'))).toBe(false);
    // Aucune séance à la maison chronométrée, ni d'un côté ni de l'autre : la durée de la salle des deux côtés, sans ligne.
    const none = report(9, 'week', [FIRST, g(3, 40), home(4), g(10, 50), home(11)]);
    expect(none.lines[1]).toBe('Durée totale : 50 min, +10 min par rapport à la semaine dernière');
    expect(none.lines.some((l) => l.startsWith('Écart de durée'))).toBe(false);
    // Mois : « ce mois-ci » (novembre, une séance non chronométrée), « le mois dernier » (décembre, comparé à novembre).
    expect(report(9, 'month', [...before, ...week]).lines).toContain('Écart de durée sur la salle seule : séance à la maison non chronométrée ce mois-ci.');
    const december = (() => {
      const dec: Session = { ...g(1, 30), id: 'g-dec', date: '2026-12-01', startedAt: new Date(2026, 11, 1, 18).getTime(), endedAt: new Date(2026, 11, 1, 18, 30).getTime() };
      const input: ReportInput = {
        sessions: [...before, ...week, dec], exercises: LIB, evaluations: rebuildProfile([...before, ...week, dec], SETTINGS).evaluations, settings: SETTINGS,
        groups: DEFAULT_RECAP_SETTINGS.groups, weighIns: [], activities: [], now: new Date(2026, 11, 20).getTime(),
      };
      return reportSections(buildReport(periodContaining('month', new Date(2026, 11, 2).getTime()), input), name)[0]!.lines.map(lineText);
    })();
    expect(december).toContain('Écart de durée sur la salle seule : séance à la maison non chronométrée le mois dernier.');
    // Export coach : la même ligne dans le texte du bilan, « duree_totale_min » inchangé (la durée connue).
    const data = buildCoachExport({
      sessions: [...before, ...week], exercises: LIB, settings: SETTINGS, recap: DEFAULT_RECAP_SETTINGS, activities: [], habits: [...DEFAULT_HABITS], machines: [...DEFAULT_CARDIO_MACHINES],
      weighIns: [], heightCm: null, ignoredAlerts: {}, appVersion: '1.67.1', now: at(16, 9),
    });
    expect(data.recapitulatif.duree_totale_min).toBe(50);
    expect(data.recapitulatif.texte_du_bilan).toContain('- Durée totale : 50 min, dont salle 40 min · dont maison 10 min (1 séance chronométrée sur 2), autant que la semaine dernière');
    expect(data.recapitulatif.texte_du_bilan).toContain('- Écart de durée sur la salle seule : séance à la maison non chronométrée cette semaine.');
    expect(data.regles.find((l) => l.startsWith('Salle et maison'))).toContain('sauf quand l’une des deux semaines a une séance à la maison non chronométrée');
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
    expect(data.recapitulatif.texte_du_bilan.join('\n')).toContain('- Durée totale : 1 h 19, dont salle 45 min · dont maison 34 min (2 séances chronométrées sur 3)');
  });
});
