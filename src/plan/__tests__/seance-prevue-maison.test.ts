import { describe, expect, it } from 'vitest';
import type { Exercise } from '../../domain/types';
import { DEFAULT_VARIANT_CONFIG, resolveConfig, type ProgressState } from '../../engine';
import { buildEngineSettings } from '../../library/catalog';
import { SEED_EXERCISES } from '../../library/seed';
import { needsStartWeight, type VariantContext } from '../../session/ops';
import { buildBackup, parseJsonImport } from '../../transfer/backup';
import { addToPlan, newPlan, planErrors, setPlanLocation, startFromPlan, startPerformance } from '../model';

const LIB: Exercise[] = [...SEED_EXERCISES];
const at = (h: number, m = 0) => new Date(2026, 11, 22, h, m).getTime();
const settings = buildEngineSettings(LIB);

/** État d'un suivi : palier donné, rien à valider (garder le palier). */
function state(variantId: string, weightKg: number, targetReps: number): ProgressState {
  return {
    variantId,
    palier: { weightKg, targetReps },
    greenStreak: 0,
    redStreak: 0,
    lastStatus: 'orange',
    lastPerformance: { variantId, weightKg, targetReps, plannedSets: 3, reps: [targetReps, targetReps, targetReps], feeling: 'moyen' },
    lastSessionId: 'avant',
    recommendation: { kind: 'keep', targetReps, plannedSets: 3 },
  } as ProgressState;
}

/** Curl aux haltères : 12 kg à la salle, 6 kg à la maison ; écarté couché : salle seulement ; crunch au sol : un seul suivi. */
const STATES: Record<string, ProgressState> = {
  'curl-biceps-halteres': state('curl-biceps-halteres', 12, 9),
  'curl-biceps-halteres@maison': state('curl-biceps-halteres', 6, 12),
  'ecarte-couche-halteres': state('ecarte-couche-halteres', 10, 10),
  'crunch-sol': state('crunch-sol', 0, 15),
};
const calls: { id: string; home: boolean }[] = [];
const ctxFor = (id: string, home = false): VariantContext => {
  calls.push({ id, home });
  const cfg = resolveConfig(settings, id);
  const key = home && !cfg.bodyweight ? `${id}@maison` : id;
  return { state: STATES[key], cfg: home ? { ...cfg, maxReps: Math.max(15, cfg.maxReps) } : cfg };
};

describe('Séance prévue à la maison (version 1.63.0)', () => {
  it('366. Lieu du plan : suivi de la maison au démarrage, poids de départ à saisir si jamais fait à ce lieu, jamais ignoré ; contrôle et sauvegarde', () => {
    let plan = newPlan(at(9), 'plan', true);
    expect(plan.location).toBe('maison');
    plan = addToPlan(plan, 'curl-biceps-halteres', at(9));
    plan = addToPlan(plan, 'ecarte-couche-halteres', at(9));
    plan = addToPlan(plan, 'crunch-sol', at(9));
    plan = addToPlan(plan, 'developpe-incline--halteres', at(9), 8);
    expect(planErrors(plan)).toEqual([]);

    calls.length = 0;
    const session = startFromPlan(plan, ctxFor, () => true, at(20), 'prevue');
    expect(calls.every((c) => c.home)).toBe(true);
    expect(session.location).toBe('maison');
    expect(session.fromPlan?.planId).toBe('plan');
    const by = new Map(session.performances.map((p) => [p.variantId, p]));
    // Suivi de la maison, jamais la charge de la salle.
    expect(by.get('curl-biceps-halteres')).toMatchObject({ weightKg: 6, targetReps: 12, plannedSets: 3 });
    // Fait seulement à la salle : gardé, charge vide, poids de départ à saisir, cible au bas de la plage.
    expect(by.get('ecarte-couche-halteres')).toMatchObject({ weightKg: 0, targetReps: 8, plannedSets: 3, reps: [] });
    expect(needsStartWeight(by.get('ecarte-couche-halteres')!, resolveConfig(settings, 'ecarte-couche-halteres'))).toBe(true);
    // Au poids du corps : un seul suivi, rien à saisir.
    expect(by.get('crunch-sol')).toMatchObject({ weightKg: 0, targetReps: 15 });
    expect(needsStartWeight(by.get('crunch-sol')!, resolveConfig(settings, 'crunch-sol'))).toBe(false);
    // Jamais fait : le poids de départ saisi à la préparation.
    expect(by.get('developpe-incline--halteres')).toMatchObject({ weightKg: 8, targetReps: 8 });
    expect(session.fromPlan?.variantIds).toEqual(['curl-biceps-halteres', 'ecarte-couche-halteres', 'crunch-sol', 'developpe-incline--halteres']);

    // Passée à la salle : suivi de la salle ; le poids de départ saisi pour la maison n'est pas repris.
    const gym = setPlanLocation(plan, false, at(10));
    expect(gym).not.toHaveProperty('location');
    expect(gym.items.find((i) => i.kind === 'exercise' && i.variantId === 'developpe-incline--halteres')).toEqual({ kind: 'exercise', variantId: 'developpe-incline--halteres' });
    expect(setPlanLocation(gym, false, at(11))).toBe(gym);
    calls.length = 0;
    const atGym = startFromPlan(gym, ctxFor, () => true, at(20), 'salle');
    expect(calls.every((c) => !c.home)).toBe(true);
    expect(atGym).not.toHaveProperty('location');
    expect(atGym.performances.find((p) => p.variantId === 'curl-biceps-halteres')).toMatchObject({ weightKg: 12, targetReps: 9 });
    // À la salle aussi, un exercice sans charge connue n'est plus ignoré (avant la version 1.63.0, il disparaissait).
    expect(atGym.performances.find((p) => p.variantId === 'developpe-incline--halteres')).toMatchObject({ weightKg: 0, targetReps: 8 });
    expect(startPerformance({ variantId: 'pec-deck' }, { state: undefined, cfg: DEFAULT_VARIANT_CONFIG })).toMatchObject({ weightKg: 0, targetReps: 8 });

    // Contrôle : seul « maison » est un lieu ; sauvegarde relue à l'identique.
    expect(planErrors({ ...plan, location: 'piscine' })).toEqual(['plan.location invalide.']);
    const backup = buildBackup({ sessions: [], exercises: LIB, plan }, at(21));
    const parsed = parseJsonImport(JSON.stringify(backup), LIB, '2026-12-22');
    expect(parsed.kind === 'backup' && parsed.backup.plan).toEqual(plan);
    const refused = parseJsonImport(JSON.stringify({ ...backup, plan: { ...plan, location: 'piscine' } }), LIB, '2026-12-22');
    expect(refused.kind).not.toBe('backup');
  });
});
