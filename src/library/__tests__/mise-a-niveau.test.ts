import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Exercise, Session } from '../../domain/types';
import { openAppDb, Repository } from '../../storage/db';
import { buildBackup, parseJsonImport } from '../../transfer/backup';
import type { Backup } from '../../transfer/backupFormat';
import { planImport } from '../../transfer/importPlan';
import { SEED_ADDITIONS, SEED_EXERCISES, SEED_VERSION } from '../seed';
import { guessLibraryVersion } from '../upgrade';

const LIB: Exercise[] = [...SEED_EXERCISES];
const RAISED = 'pompes--mains-surelevees';
const byId = (list: readonly Exercise[], id: string) => list.find((e) => e.id === id)!;
const without = (e: Exercise, id: string): Exercise => ({ ...e, variants: e.variants.filter((v) => v.id !== id) });
/** Bibliothèque version 14 : sans les pompes mains surélevées. */
const V14 = LIB.map((e) => without(e, RAISED));

const session: Session = {
  id: 's', name: 's', date: '2026-12-01', startedAt: 1, endedAt: 2, createdAt: 1, updatedAt: 2, origin: 'app', state: 'done',
  performances: [{ variantId: 'chest-press', weightKg: 40, targetReps: 8, plannedSets: 3, reps: [8, 8, 8], feeling: 'bien' }],
};

/** Sauvegarde relue depuis son fichier ; `libraryVersion` retiré : sauvegarde d'avant la version 1.68.3. */
function read(exercises: readonly Exercise[], libraryVersion?: unknown) {
  const { libraryVersion: _written, ...data } = buildBackup({ sessions: [session], exercises }, 1);
  return parseJsonImport(JSON.stringify({ ...data, ...(libraryVersion === undefined ? {} : { libraryVersion }) }), LIB, '2026-12-23');
}
function backupOf(exercises: readonly Exercise[], libraryVersion?: number): Backup {
  const parsed = read(exercises, libraryVersion);
  if (parsed.kind !== 'backup') throw new Error(parsed.kind);
  return parsed.backup;
}
const replaced = (backup: Backup) => planImport(backup, { sessions: [], exercises: LIB }, { mode: 'replace' });

describe('Remplacement par une sauvegarde ancienne : bibliothèque mise à niveau (version 1.68.3)', () => {
  it('387. Variantes et exercices ajoutés depuis la sauvegarde rétablis, comme à la mise à jour ; rien de ce qui avait été supprimé n’est recréé', async () => {
    // Le cas signalé : sauvegarde d'avant la version 1.68.2, classiques à 3 séries, planche supprimée par l'utilisateur.
    const mine = V14.filter((e) => e.id !== 'planche').map((e) =>
      e.id === 'pompes' ? { ...e, name: 'Mes pompes', variants: e.variants.map((v) => (v.id === 'pompes' ? { ...v, config: { bodyweight: true, sets: 3 } } : v)) } : e,
    );
    expect(guessLibraryVersion(mine)).toBe(14);
    const plan = replaced(backupOf(mine));
    const raised = byId(LIB, 'pompes').variants.find((v) => v.id === RAISED)!;
    expect(plan.exercises).toEqual(mine.map((e) => (e.id === 'pompes' ? { ...e, variants: [...e.variants, raised] } : e)));
    expect(plan.sessions).toEqual([session]);

    // Exactement le résultat de la mise à jour d'une base dans le même état.
    const repo = new Repository(await openAppDb(`test-niveau-${Math.random()}`));
    await repo.putExercises(mine);
    await repo.setMeta('seeded', true);
    await repo.setMeta('seedVersion', 14);
    await repo.ensureSeed();
    const sorted = (list: readonly Exercise[]) => [...list].sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(sorted(await repo.loadExercises())).toEqual(sorted(plan.exercises));
    // Enregistré par le remplacement, et inchangé au lancement suivant.
    await repo.applyImport({ ...plan, replace: true });
    await repo.ensureSeed();
    expect(sorted(await repo.loadExercises())).toEqual(sorted(plan.exercises));
    repo.close();

    // Version 7 : ses variantes manquantes et les exercices des versions suivantes.
    const later = Object.entries(SEED_ADDITIONS).filter(([v]) => Number(v) > 7).flatMap(([, ids]) => ids);
    const v7 = LIB.filter((e) => !later.includes(e.id)).map((e) => without(e, 'mollets-machine--assis')).map((e) => without(e, 'extension-triceps-poulie--barre'));
    expect(guessLibraryVersion(v7)).toBe(7);
    const from7 = replaced(backupOf(v7)).exercises;
    expect(from7.map((e) => e.id).sort()).toEqual(LIB.map((e) => e.id).sort());
    expect(byId(from7, 'mollets-machine').variants.map((v) => v.id)).toContain('mollets-machine--assis');

    // Sauvegarde actuelle : sa version est écrite ; une variante supprimée par l'utilisateur n'est pas recréée.
    expect(buildBackup({ sessions: [], exercises: LIB }, 1).libraryVersion).toBe(SEED_VERSION);
    expect(replaced(backupOf(V14, SEED_VERSION)).exercises).toEqual(V14);
    expect(replaced(backupOf(LIB)).exercises).toEqual(LIB);
    // Version illisible : sauvegarde refusée.
    for (const bad of [0, 1.5, '14']) expect(read(LIB, bad).kind, String(bad)).toBe('error');
  });
});
