import { expect, test } from '@playwright/test';
import type { Exercise } from '../src/domain/types';
import { addExercise, chooseGym, finishSession, readExercises, readSessions, reloadAfterWrites } from './helpers';

test.describe('Pompes au poids du corps (§4.0, version 1.27.0)', () => {
  test('262. Pompes classiques : 2 séries par défaut, sans charge, +1 rép. après deux vertes ; sur les genoux à part ; à la maison, pectoraux « 4 séries »', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-26T18:00:00'));
    await page.goto('./');
    await chooseGym(page);
    await page.getByRole('button', { name: 'Démarrer une séance', exact: true }).click();
    // « pompes » : les deux variantes, classiques d'abord ; aucun poids de départ demandé.
    const classic = await addExercise(page, 'pompes', 'Pompes — Classiques');
    await expect(page.getByLabel('Poids de départ (kg)')).toHaveCount(0);
    await expect(classic.getByLabel(/Poids \(kg\)|Aide \(kg\)/)).toHaveCount(0);
    await expect(classic.getByTestId('next-target')).toHaveText('2 × 10');
    await expect(classic.locator('.card-summary')).toHaveText('0/2');
    await classic.getByRole('button', { name: 'Valider les 2 séries' }).click();
    await classic.getByRole('button', { name: 'Bien', exact: true }).click();
    await finishSession(page);

    // Le lendemain, à la maison : même suivi (poids du corps) ; deuxième verte → 2 × 11.
    await page.clock.setFixedTime(new Date('2026-10-27T09:00:00'));
    await page.goto('./');
    await page.getByRole('group', { name: 'Lieu de la séance libre' }).getByRole('button', { name: 'Maison' }).click();
    await page.getByRole('button', { name: 'Démarrer une séance à la maison' }).click();
    const again = await addExercise(page, 'push-up', 'Pompes — Classiques');
    await expect(again.getByTestId('last-time')).toContainText('Dernière fois10 · 10 · 26/10');
    await again.getByRole('button', { name: 'Valider les 2 séries' }).click();
    await again.getByRole('button', { name: 'Très bien', exact: true }).click();
    // Sur les genoux : un autre suivi, jamais réalisé.
    const knees = await addExercise(page, 'pompes genoux', 'Pompes — Sur les genoux');
    await expect(knees.getByTestId('last-time')).toContainText('jamais réalisé');
    await expect(knees.getByTestId('next-target')).toHaveText('2 × 10');
    await finishSession(page);
    await expect(page.getByRole('main')).toContainText('Prochaine cible : 2 × 11');
    const saved = (await readSessions(page)).filter((s) => s.state === 'done').sort((a, b) => (a.date < b.date ? -1 : 1));
    expect(saved.map((s) => [s.location ?? 'salle', s.performances.map((p) => [p.variantId, p.weightKg, p.plannedSets, p.reps])])).toEqual([
      ['salle', [['pompes', 0, 2, [10, 10]]]],
      ['maison', [['pompes', 0, 2, [10, 10]]]],
    ]);

    // Récapitulatif (version 1.45.0, en séries) : pectoraux 2 séries à la salle + 2 à la maison = 4, orange ;
    // triceps (secondaire) : (2 + 2) ÷ 2 = 2 séries, maison comprise, vert.
    await page.goto('./');
    const recap = page.getByTestId('weekly-recap');
    await expect(recap.locator('[data-group="pectoraux"] .recap-count')).toHaveText(/^ \(4\s+séries\)$/);
    await expect(recap.locator('[data-group="pectoraux"]')).toHaveAttribute('data-color', 'orange');
    await expect(recap.locator('[data-group="triceps"] .recap-count')).toHaveText(/^ \(2\s+séries\)$/);
    await expect(recap.locator('[data-group="triceps"]')).toHaveAttribute('data-color', 'vert');

    // Fiche : 2 × 11, « ↑ +1 rép. », dessin des pompes classiques ; les genoux : pictogramme.
    await page.goto('./#/exercice/pompes');
    await expect(page.getByTestId('sheet-next')).toHaveText('2 × 11');
    await expect(page.getByTestId('progress-marker')).toHaveText('↑ +1 rép.');
    await expect(page.getByRole('button', { name: /Agrandir l’illustration/ })).toBeVisible();
    await page.goto('./#/exercice/pompes--genoux');
    await expect(page.getByRole('button', { name: /Agrandir l’illustration/ })).toHaveCount(0);
  });

  test('386. Mains surélevées (version 1.68.2) : ajoutée à une appli déjà installée, 2 × 10 sans charge, suivi à part, « Bas » des pectoraux', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.clock.setFixedTime(new Date('2026-12-22T18:00:00'));
    await page.goto('./');
    await expect(page.getByRole('heading', { name: 'MyFitApp' })).toBeAttached();
    const variants = async () => (await readExercises(page)).find((e) => e.id === 'pompes')!.variants.map((v) => v.id);
    // Base d'une version antérieure : bibliothèque version 14, deux variantes.
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('myfitapp');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction(['exercises', 'meta'], 'readwrite');
            const store = tx.objectStore('exercises');
            const req = store.get('pompes');
            req.onsuccess = () => {
              const e = req.result as Exercise;
              store.put({ ...e, variants: e.variants.filter((v) => v.id !== 'pompes--mains-surelevees') });
            };
            tx.objectStore('meta').put(14, 'seedVersion');
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
    );
    expect(await variants()).toEqual(['pompes', 'pompes--genoux']);
    await reloadAfterWrites(page);
    await expect.poll(variants).toEqual(['pompes', 'pompes--genoux', 'pompes--mains-surelevees']);

    await chooseGym(page);
    await page.getByRole('button', { name: 'Démarrer une séance', exact: true }).click();
    const raised = await addExercise(page, 'pompes surélevées', 'Pompes — Mains surélevées');
    await expect(raised.getByTestId('next-target')).toHaveText('2 × 10');
    await expect(raised.getByLabel(/Poids/)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await raised.getByRole('button', { name: 'Valider les 2 séries' }).click();
    await raised.getByRole('button', { name: 'Bien', exact: true }).click();
    // Les classiques : un autre suivi, jamais réalisé.
    const classic = await addExercise(page, 'pompes classiques', 'Pompes — Classiques');
    await expect(classic.getByTestId('last-time')).toContainText('jamais réalisé');
    await finishSession(page);
    const [saved] = await readSessions(page);
    expect(saved!.performances.map((p) => [p.variantId, p.weightKg, p.reps])).toEqual([['pompes--mains-surelevees', 0, [10, 10]]]);

    // Fiche : son historique, un pictogramme. La semaine suivante : 2 séries en « Bas », 0 en « Milieu ».
    await page.goto('./#/exercice/pompes--mains-surelevees');
    await expect(page.getByTestId('sheet-next')).toHaveText('2 × 10');
    await expect(page.getByRole('list', { name: 'Historique de l’exercice' })).toContainText('10-10');
    await expect(page.getByRole('button', { name: /Agrandir l’illustration/ })).toHaveCount(0);
    await page.clock.setFixedTime(new Date('2026-12-28T18:00:00'));
    await page.goto('./#/bilan-groupes/pectoraux');
    await reloadAfterWrites(page);
    const subs = page.getByTestId('sub-groups');
    await expect(subs.locator('[data-sub="pec-bas"]')).toContainText('2');
    await expect(subs.locator('[data-sub="pec-milieu"]')).toContainText('pas travaillé');
  });
});
