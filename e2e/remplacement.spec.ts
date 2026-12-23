import { expect, test } from '@playwright/test';
import type { Exercise, Session } from '../src/domain/types';
import { importedText, readExercises, readSessions, reloadAfterWrites } from './helpers';

const RAISED = 'pompes--mains-surelevees';
const T = Date.parse('2026-12-01T18:00:00');
const OLD: Session = {
  id: 'ancienne', name: 'Séance du 1 décembre 2026 — 18 h 00', date: '2026-12-01', startedAt: T, endedAt: T + 1_800_000, createdAt: T, updatedAt: T, origin: 'app', state: 'done',
  performances: [{ variantId: 'pompes', weightKg: 0, targetReps: 10, plannedSets: 2, reps: [10, 10], feeling: 'bien' }],
};

test('388. Remplacer mes données par une sauvegarde ancienne : la variante ajoutée depuis est là aussitôt et après relance ; une sauvegarde actuelle garde une variante supprimée (version 1.68.3)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-23T18:00:00'));
  await page.goto('./#/donnees');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exporter mes données' }).click();
  await page.getByLabel('Fichier à importer').setInputFiles(await (await downloading).path());
  const current = JSON.parse(await importedText(page)) as { libraryVersion?: number; exercises: Exercise[] };
  expect(current.libraryVersion).toBeGreaterThanOrEqual(15);
  const { libraryVersion, ...unversioned } = current;
  const older = { ...unversioned, sessions: [OLD], exercises: current.exercises.map((e) => ({ ...e, variants: e.variants.filter((v) => v.id !== RAISED) })) };
  const variants = async () => (await readExercises(page)).find((e) => e.id === 'pompes')!.variants.map((v) => v.id);
  const replaceWith = async (data: unknown) => {
    await page.goto('./#/donnees');
    await reloadAfterWrites(page);
    await page.getByLabel('Notes de séance ou JSON').fill(JSON.stringify(data));
    await page.getByRole('button', { name: 'Analyser' }).click();
    await page.getByText('Remplacer toutes mes données par cette sauvegarde').click();
    await page.getByLabel('Je confirme le remplacement de toutes mes données.').check();
    await page.getByRole('button', { name: 'Remplacer mes données' }).click();
    await expect(page.getByText('Données remplacées par la sauvegarde.')).toBeVisible();
  };
  const results = page.getByRole('list', { name: 'Résultats' });

  // Sauvegarde d'avant : séance restaurée, variante rétablie dans la base et à l'écran, sans relancer l'appli.
  await replaceWith(older);
  expect((await readSessions(page)).map((s) => s.id)).toEqual(['ancienne']);
  expect(await variants()).toEqual(['pompes', 'pompes--genoux', RAISED]);
  await page.evaluate(() => (location.hash = '#/bibliotheque'));
  await page.getByRole('searchbox', { name: 'Rechercher un exercice' }).fill('pompes surélevées');
  await expect(results).toContainText('Mains surélevées');
  await reloadAfterWrites(page);
  await page.goto('./#/bibliotheque');
  await page.getByRole('searchbox', { name: 'Rechercher un exercice' }).fill('pompes surélevées');
  await expect(results).toContainText('Mains surélevées');

  // Sauvegarde actuelle, variante supprimée par l'utilisateur : pas recréée, même après relance.
  await replaceWith({ ...older, libraryVersion });
  await reloadAfterWrites(page);
  expect(await variants()).toEqual(['pompes', 'pompes--genoux']);
});
