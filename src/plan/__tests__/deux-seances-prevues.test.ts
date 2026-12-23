import { describe, expect, it } from 'vitest';
import { buildCoachExport, type CoachInput } from '../../analysis/coach';
import { DEFAULT_RECAP_SETTINGS } from '../../analysis/weekly';
import type { Exercise, MuscleGroup, Session, SessionPlan } from '../../domain/types';
import { buildEngineSettings, indexVariants } from '../../library/catalog';
import { SEED_EXERCISES } from '../../library/seed';
import { planTitle } from '../../session/title';
import { buildBackup, parseJsonImport } from '../../transfer/backup';
import { addPlanCardio, addToPlan, newPlan, setPlanLocation } from '../model';
import { currentPlans, mergePlans, planOf, putPlan, readPlans, storedPlans } from '../plans';

const LIB: Exercise[] = [...SEED_EXERCISES];
const at = (day: number, h = 9) => new Date(2026, 11, day, h).getTime();
const GYM: SessionPlan = addToPlan(addToPlan(newPlan(at(22), 'midi'), 'chest-press', at(22)), 'pec-deck', at(22));
const HOME: SessionPlan = addToPlan(newPlan(at(22), 'matin', true), 'crunch-sol', at(22));

function done(planId: string, reps: number[], day = 23): Session {
  return {
    id: `s-${planId}`, name: 'Séance du test', date: `2026-12-${day}`, startedAt: at(day, 8), endedAt: at(day, 9), createdAt: at(day, 8), updatedAt: at(day, 9),
    origin: 'app', state: 'done', fromPlan: { planId, variantIds: ['crunch-sol'] },
    performances: [{ variantId: 'crunch-sol', weightKg: 0, targetReps: 10, plannedSets: 3, reps, feeling: 'bien' }],
  };
}
const parse = (backup: unknown) => parseJsonImport(JSON.stringify(backup), LIB, '2026-12-23');
const backupOf = (plans: SessionPlan[]) => buildBackup({ sessions: [], exercises: LIB, ...storedPlans(plans) }, at(23));

describe('Une séance prévue par lieu (version 1.68.0)', () => {
  it('380. Une par lieu au plus, modifiée sans doublon, chacune consommée seule ; une seule : enregistrée comme avant', () => {
    const both = putPlan(putPlan([], null, HOME), null, GYM);
    expect(both).toEqual([GYM, HOME]);
    expect([planOf(both, false), planOf(both, true)]).toEqual([GYM, HOME]);
    // Modifiée : à sa place, l'autre inchangée ; vidée : retirée seule.
    const edited = addToPlan(HOME, 'planche', at(22, 20));
    expect(putPlan(both, HOME, edited)).toEqual([GYM, edited]);
    expect(putPlan(both, GYM, null)).toEqual([HOME]);
    // Jamais deux au même lieu.
    expect(putPlan([GYM], null, newPlan(at(23), 'autre'))).toHaveLength(1);
    // Seule, elle change de lieu sans laisser de copie.
    const moved = setPlanLocation(GYM, true, at(22, 20));
    expect(putPlan([GYM], GYM, moved)).toEqual([moved]);

    // Consommée seule, et seulement avec au moins une série.
    expect(currentPlans(both, [done('matin', [10, 10, 10])])).toEqual([GYM]);
    expect(currentPlans(both, [done('midi', [10])])).toEqual([HOME]);
    expect(currentPlans(both, [done('matin', [])])).toEqual(both);
    expect(currentPlans(both, [done('matin', [10]), done('midi', [10])])).toEqual([]);

    // Enregistrement : une seule reste dans `plan`, à la salle ou à la maison ; à deux, `homePlan` en plus.
    expect(storedPlans([GYM])).toEqual({ plan: GYM, homePlan: null });
    expect(storedPlans([HOME])).toEqual({ plan: HOME, homePlan: null });
    expect(storedPlans(both)).toEqual({ plan: GYM, homePlan: HOME });
    for (const list of [[], [GYM], [HOME], both]) {
      const { plan, homePlan } = storedPlans(list);
      expect(readPlans(plan, homePlan)).toEqual(list);
    }
    // Base d'avant la version 1.68.0 : une seule clé.
    expect(readPlans(HOME, undefined)).toEqual([HOME]);

    // Titre de chaque bouton : groupes principaux d'après les séries prévues, sans le lieu.
    const refs = indexVariants(LIB);
    const group = (id: string): MuscleGroup | undefined => refs.get(id)?.exercise.primaryGroup;
    const title = (p: SessionPlan) => planTitle(p, group, () => 3);
    expect(title(addToPlan(addToPlan(GYM, 'extension-triceps-poulie', 1), 'leg-extension', 1))).toBe('Pectoraux · Triceps · Jambes');
    expect(title(HOME)).toBe('Abdos');
    expect(title(addPlanCardio(newPlan(1, 'c'), { id: 'b', machineId: 'tapis', machine: 'Tapis de marche', incline: 'neutre', minutes: 20 }, 1))).toBe('Cardio');
  });

  it('381. Sauvegarde : les deux incluses et relues à l’identique, ancienne sauvegarde lisible, incohérences refusées ; fusion lieu par lieu ; export pour le coach', () => {
    const backup = backupOf([GYM, HOME]);
    expect([backup.plan, backup.homePlan, backup.schemaVersion]).toEqual([GYM, HOME, 7]);
    const read = parse(backup);
    if (read.kind !== 'backup') throw new Error('sauvegarde refusée');
    expect(readPlans(read.backup.plan, read.backup.homePlan)).toEqual([GYM, HOME]);
    // Une seule : exactement le format d'avant (sans `homePlan`), à la salle comme à la maison.
    for (const p of [GYM, HOME]) {
      const old = backupOf([p]);
      expect(old).not.toHaveProperty('homePlan');
      const parsed = parse(old);
      if (parsed.kind !== 'backup') throw new Error('ancienne sauvegarde refusée');
      expect(readPlans(parsed.backup.plan, parsed.backup.homePlan)).toEqual([p]);
    }
    // Refusées : même lieu, maison sans salle, exercice inconnu.
    expect(parse({ ...backup, plan: { ...HOME, id: 'x' } }).kind).toBe('error');
    expect(parse({ ...backup, homePlan: { ...GYM, id: 'x' } }).kind).toBe('error');
    expect(parse({ ...backup, plan: null }).kind).toBe('error');
    expect(parse({ ...backup, homePlan: addToPlan(HOME, 'inconnu', 1) }).kind).toBe('error');

    // Fusion : l'appareil garde celle de son lieu, celle de l'autre lieu est ajoutée.
    const otherGym = { ...GYM, id: 'autre' };
    expect(mergePlans([otherGym], [GYM, HOME], [])).toEqual({ plans: [otherGym, HOME], added: [HOME], kept: [otherGym] });
    expect(mergePlans([], [GYM, HOME], [done('matin', [10])])).toEqual({ plans: [GYM], added: [GYM], kept: [] });
    expect(mergePlans([GYM, HOME], [GYM, HOME], [])).toEqual({ plans: [GYM, HOME], added: [], kept: [] });
    // La même, passée à la maison sur l'appareil depuis : jamais doublée.
    const moved = setPlanLocation(GYM, true, at(22, 20));
    expect(mergePlans([moved], [GYM], [])).toEqual({ plans: [moved], added: [], kept: [moved] });

    // Export pour le coach : les deux, à leur lieu, sans identifiant interne.
    const input: CoachInput = {
      sessions: [], exercises: LIB, settings: buildEngineSettings(LIB), recap: DEFAULT_RECAP_SETTINGS, activities: [], habits: [], machines: [], weighIns: [],
      heightCm: null, ignoredAlerts: {}, appVersion: 'test', now: at(23), plans: [GYM, HOME],
    };
    const data = buildCoachExport(input);
    expect(data.seances_prevues).toEqual([
      { lieu: 'salle', preparee_le: '2026-12-22', prevu: ['Chest press', 'Pec deck'] },
      { lieu: 'maison', preparee_le: '2026-12-22', prevu: ['Crunch au sol'] },
    ]);
    expect(data.regles.join('\n')).toContain('Séances prévues (« seances_prevues »)');
    expect(buildCoachExport({ ...input, plans: [] }).seances_prevues).toBe('aucune séance prévue au moment de l’export');
  });
});
