import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { coachJson } from '../../analysis/coachJson';
import { coachLibrary } from '../../analysis/coachLibrary';
import { jointSets } from '../../analysis/jointAlerts';
import { subGroupSets, subGroupWeights } from '../../analysis/subGroups';
import type { Exercise, Session } from '../../domain/types';
import { rebuildProfile, resolveConfig } from '../../engine';
import { openAppDb, Repository } from '../../storage/db';
import { buildBackup, parseJsonImport } from '../../transfer/backup';
import { planImport } from '../../transfer/importPlan';
import { buildEngineSettings, displayName, indexVariants } from '../catalog';
import { illustrationFor } from '../illustrations';
import { mainSubGroup } from '../pickerOrder';
import { buildSearchIndex } from '../search';
import { SEED_EXERCISES, SEED_VERSION } from '../seed';
import { searchExercises } from './helpers';

const LIB: Exercise[] = [...SEED_EXERCISES];
const settings = buildEngineSettings(LIB);
const RAISED = 'pompes--mains-surelevees';
const KNEES = 'pompes--genoux';
const H = 0.5;
const pompes = LIB.find((e) => e.id === 'pompes')!;
const ids = (q: string) => searchExercises(buildSearchIndex(LIB), q).map((r) => r.entry.variant.id);

/** 2 séries réussies le jour `d` de décembre 2026. */
function done(id: string, d: number, variantId: string, target: number): Session {
  const t = new Date(2026, 11, d, 18).getTime();
  return {
    id, name: id, date: `2026-12-${String(d).padStart(2, '0')}`, startedAt: t, endedAt: t + 1_800_000, createdAt: t, updatedAt: t, origin: 'app', state: 'done',
    performances: [{ variantId, weightKg: 0, targetReps: target, plannedSets: 2, reps: [target, target], feeling: 'bien' }],
  };
}

describe('Bibliothèque version 15 : pompes mains surélevées (version 1.68.2)', () => {
  it('385. Suivi propre, bas des pectoraux, articulations des pompes, recherche, export coach ; ajoutée une seule fois à une base existante', async () => {
    expect(SEED_VERSION).toBeGreaterThanOrEqual(15);
    const variant = pompes.variants.find((v) => v.id === RAISED)!;
    const ref = indexVariants(LIB).get(RAISED)!;
    expect(displayName(ref)).toBe('Pompes — Mains surélevées');
    expect(resolveConfig(settings, RAISED)).toEqual({ sets: 2, minReps: 10, maxReps: 40, assisted: false, bodyweight: true });
    expect(illustrationFor('pompes', RAISED)).toBeUndefined();

    // Progression à part : deux vertes la font monter, les classiques gardent leur cible.
    const sessions = [done('a', 14, 'pompes', 20), done('b', 15, RAISED, 12), done('c', 17, RAISED, 12)];
    const { variants } = rebuildProfile(sessions, settings).profile;
    expect(variants[RAISED]?.recommendation).toEqual({ kind: 'reps_up', targetReps: 13, plannedSets: 2 });
    expect(variants.pompes?.recommendation).toEqual({ kind: 'keep', targetReps: 20, plannedSets: 2 });

    // Sous-groupes de la variante ; les deux autres inchangées ; ils suivent toujours les groupes choisis (§19.15).
    expect(subGroupWeights(pompes, variant)).toEqual({ 'pec-bas': 1, 'ep-avant': H, 'tri-laterale': H });
    for (const id of ['pompes', KNEES]) expect(subGroupWeights(pompes, pompes.variants.find((v) => v.id === id)), id).toEqual({ 'pec-milieu': 1, 'ep-avant': H, 'tri-laterale': H });
    expect(subGroupWeights({ ...pompes, secondaryGroups: ['epaules'] }, variant)).toEqual({ 'pec-bas': 1, 'ep-avant': H });
    expect(mainSubGroup(ref, 'pectoraux')).toBe('pec-bas');
    expect(Object.fromEntries(subGroupSets(sessions, LIB, () => true))).toEqual({ 'pec-milieu': 2, 'pec-bas': 4, 'ep-avant': 3, 'tri-laterale': 3 });
    // Articulations : épaule 1, coude ½ (2 séries).
    const joints = jointSets([done('b', 15, RAISED, 12)], LIB, () => true);
    expect(joints).toEqual({ epaule: 2, coude: 1, genou: 0 });

    // Recherche : les trois, classiques d'abord ; ses synonymes la trouvent seule.
    for (const q of ['pompes', 'push-up']) expect(ids(q).slice(0, 3).sort(), q).toEqual(['pompes', KNEES, RAISED].sort());
    expect(ids('pompes')[0]).toBe('pompes');
    for (const q of ['pompes mains surélevées', 'pompes surélevées', 'pompes inclinées', 'incline push-up']) expect(ids(q), q).toEqual([RAISED]);

    // Export pour le coach : sa variante, ses sous-groupes à part, une seule ligne.
    const library = coachLibrary(LIB, settings, sessions, new Date(2026, 11, 20));
    const entry = (library['Pectoraux'] as Record<string, unknown>[]).find((e) => e.nom === 'Pompes')!;
    expect(entry).toMatchObject({
      type: 'poids du corps',
      sous_groupes: 'Classiques, Sur les genoux : pectoraux milieu 1, épaules avant ½, triceps latérale ½ ; Mains surélevées : pectoraux bas 1, épaules avant ½, triceps latérale ½',
      articulations: 'épaule 1, coude ½',
      variantes: ['Classiques', 'Sur les genoux', 'Mains surélevées'],
      variantes_faites: ['Classiques (14 déc.)', 'Mains surélevées (17 déc.)'],
    });
    const allDone = coachLibrary(LIB, settings, [...sessions, done('d', 18, KNEES, 12)], new Date(2026, 11, 20));
    expect(coachJson(allDone).split('\n').filter((l) => l.includes('"Pompes"') && l.includes('Mains surélevées (17 déc.)'))).toHaveLength(1);

    // Base existante en version 14, 3 séries réglées sur les classiques : la variante s'ajoute avec ses réglages, rien d'autre ne change.
    const old: Exercise = { ...pompes, variants: pompes.variants.filter((v) => v.id !== RAISED).map((v) => (v.id === 'pompes' ? { ...v, config: { bodyweight: true, sets: 3 }, favorite: true } : v)) };
    const install = async (e: Exercise) => {
      const repo = new Repository(await openAppDb(`test-v15-${Math.random()}`));
      await repo.putExercises([...LIB.filter((x) => x.id !== 'pompes'), e]);
      await repo.setMeta('seeded', true);
      await repo.setMeta('seedVersion', 14);
      await repo.ensureSeed();
      return repo;
    };
    const load = async (repo: Repository) => (await repo.loadExercises()).find((e) => e.id === 'pompes')!;
    const repo = await install(old);
    expect(await load(repo)).toEqual({ ...old, variants: [...old.variants, variant] });
    // Supprimée ensuite : jamais recréée.
    await repo.putExercises([old]);
    await repo.ensureSeed();
    expect(await load(repo)).toEqual(old);
    repo.close();
    // Déjà créée à la main sous le même nom : pas de doublon.
    const mine = { ...old, variants: [...old.variants, { id: 'pompes--a-moi', name: 'mains surélevées', synonyms: [], archived: false }] };
    const own = await install(mine);
    expect(await load(own)).toEqual(mine);
    own.close();

    // Une sauvegarde d'avant, fusionnée, ne la retire pas ; une sauvegarde actuelle se relit à l'identique.
    const parse = (exercises: Exercise[]) => {
      const parsed = parseJsonImport(JSON.stringify(buildBackup({ sessions, exercises }, 1)), LIB, '2026-12-23');
      if (parsed.kind !== 'backup') throw new Error(parsed.kind);
      return parsed.backup;
    };
    const before = { ...pompes, variants: pompes.variants.filter((v) => v.id !== RAISED) };
    const older = { ...parse(LIB), exercises: [before], sessions: [] };
    expect(planImport(older, { sessions: [], exercises: LIB }, { mode: 'merge' }).exercises.filter((e) => !e.variants.some((v) => v.id === RAISED))).toEqual([]);
    expect(parse(LIB)).toMatchObject({ sessions, exercises: LIB });
  });
});
