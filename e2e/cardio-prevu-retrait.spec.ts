import { expect, test, type Locator, type Page } from '@playwright/test';
import type { SessionPlan } from '../src/domain/types';
import { activeSession, doExercise, exerciseCard, finishSheet, readSessions, reloadAfterWrites } from './helpers';

/** Le cas de l'utilisateur, à la salle le 22 décembre 2026 : marche inclinée sur le tapis, prévue entre deux exercices. */
const PLAN: SessionPlan = {
  id: 'plan-tapis', createdAt: 0, updatedAt: 0,
  items: [
    { kind: 'exercise', variantId: 'chest-press', startWeightKg: 40 },
    { kind: 'cardio', block: { id: 'prevu-tapis', machineId: 'tapis', machine: 'Tapis de marche', incline: 'haute', minutes: 20 } },
    { kind: 'exercise', variantId: 'pec-deck', startWeightKg: 30 },
  ],
};

function writePlan(page: Page, plan: SessionPlan): Promise<void> {
  return page.evaluate(
    (value) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('myfitapp');
        open.onsuccess = () => {
          const tx = open.result.transaction('meta', 'readwrite');
          tx.objectStore('meta').put(value, 'plan');
          tx.oncomplete = () => (open.result.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
    plan,
  );
}

function readPlan(page: Page): Promise<SessionPlan | null | undefined> {
  return page.evaluate(
    () =>
      new Promise<SessionPlan | undefined>((resolve, reject) => {
        const open = indexedDB.open('myfitapp');
        open.onsuccess = () => {
          const request = open.result.transaction('meta', 'readonly').objectStore('meta').get('plan');
          request.onsuccess = () => (open.result.close(), resolve(request.result as SessionPlan | undefined));
          request.onerror = () => reject(request.error);
        };
      }),
  );
}

async function startPlan(page: Page, plan: SessionPlan): Promise<void> {
  await page.goto('./');
  await writePlan(page, plan);
  await reloadAfterWrites(page);
  await page.getByRole('button', { name: 'Démarrer la séance prévue' }).click();
  await expect(exerciseCard(page, 'Chest press')).toHaveClass(/\bopen\b/);
}

const plannedCardio = (page: Page) => page.locator('[data-cardio="prevu-tapis"]');

/** Compte les appuis d'un retrait : chaque appui passe par ici. */
async function taps(steps: Locator[]): Promise<number> {
  for (const step of steps) await step.click();
  return steps.length;
}

test.describe('Cardio prévu retiré pendant la séance (version 1.62.2)', () => {
  test('365. Le cardio prévu se retire comme un exercice prévu ; un autre cardio ajouté ; séance enregistrée avec le seul vélo elliptique', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-22T18:00:00'));
    await startPlan(page, PLAN);

    // Le cardio prévu, à sa place : « Valider », et dans son menu « ⋯ », « Plus tard » puis « Retirer ».
    const cardio = plannedCardio(page);
    await expect(cardio.getByTestId('cardio-text')).toHaveText('Tapis de marche · inclinaison haute · 20 min');
    await cardio.getByRole('button', { name: /^Actions : cardio prévu/ }).click();
    await expect(cardio.getByRole('menuitem')).toHaveText(['Plus tard', 'Retirer']);
    await page.keyboard.press('Escape');

    // « Non » le garde.
    await cardio.getByRole('button', { name: /^Actions : cardio prévu/ }).click();
    await cardio.getByRole('menuitem', { name: 'Retirer', exact: true }).click();
    await expect(cardio.getByRole('alertdialog', { name: 'Retirer ce cardio prévu de la séance ?' })).toBeVisible();
    await cardio.getByRole('button', { name: 'Non' }).click();
    await expect(cardio.getByRole('alertdialog')).toHaveCount(0);
    await expect(cardio).toBeVisible();

    // Même geste et même nombre d'appuis que pour un exercice prévu ouvert : « ⋯ », « Retirer », « Oui, retirer ».
    const cardioTaps = await taps([
      cardio.getByRole('button', { name: /^Actions : cardio prévu/ }),
      cardio.getByRole('menuitem', { name: 'Retirer', exact: true }),
      cardio.getByRole('button', { name: 'Oui, retirer' }),
    ]);
    await expect(cardio).toHaveCount(0);
    // « Annuler » le rétablit quelques secondes, comme un exercice retiré.
    await expect(page.locator('.toast')).toContainText('Cardio retiré');
    await page.locator('.toast').getByRole('button', { name: 'Annuler' }).click();
    await expect(cardio).toBeVisible();
    await expect(cardio.getByRole('button', { name: /^Actions : cardio prévu/ })).toBeVisible();
    await taps([
      cardio.getByRole('button', { name: /^Actions : cardio prévu/ }),
      cardio.getByRole('menuitem', { name: 'Retirer', exact: true }),
      cardio.getByRole('button', { name: 'Oui, retirer' }),
    ]);
    await expect(cardio).toHaveCount(0);
    // Retiré de l'origine de la séance, pas du plan enregistré ; gardé après rechargement.
    let active = await activeSession(page);
    expect(active.fromPlan?.cardio).toBeUndefined();
    expect(active.fromPlan?.order).toEqual([
      { kind: 'exercise', variantId: 'chest-press' },
      { kind: 'exercise', variantId: 'pec-deck' },
    ]);
    expect(await readPlan(page)).toEqual(PLAN);
    await reloadAfterWrites(page);
    await expect(plannedCardio(page)).toHaveCount(0);

    // Retirer un exercice prévu (pec deck, ouvert) : le même nombre d'appuis.
    const pecDeck = exerciseCard(page, 'Pec deck');
    await pecDeck.locator('.card-header').click();
    const exerciseTaps = await taps([
      pecDeck.getByRole('button', { name: 'Actions : Pec deck' }),
      pecDeck.getByRole('menuitem', { name: 'Retirer de la séance' }),
      pecDeck.getByRole('button', { name: 'Oui, retirer' }),
    ]);
    expect(cardioTaps).toBe(exerciseTaps);
    await expect(pecDeck).toHaveCount(0);
    await page.locator('.toast').getByRole('button', { name: 'Annuler' }).click();
    await expect(pecDeck).toBeVisible();

    // Le vélo elliptique à la place, ajouté en séance.
    await page.getByRole('button', { name: 'Ajouter du cardio' }).click();
    const form = page.getByRole('form', { name: 'Cardio' });
    await form.getByRole('button', { name: 'Vélo elliptique', exact: true }).click();
    await form.getByLabel('Durée (min)').fill('20');
    await form.getByRole('button', { name: 'Valider', exact: true }).click();
    await expect(page.getByTestId('cardio-text')).toHaveText(['Vélo elliptique · 20 min']);

    // Chest press fait ; le pec deck reste prévu, sans série.
    const chestPress = exerciseCard(page, 'Chest press');
    if (!(await chestPress.evaluate((el) => el.classList.contains('open')))) await chestPress.locator('.card-header').click();
    await doExercise(chestPress, 3, 'Bien');

    // Volet de fin : le pec deck signalé, le cardio retiré non (comme un exercice retiré), rien de bloqué.
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(finishSheet(page).getByTestId('planned-not-done')).toHaveText('1 exercice prévu non fait (Pec deck) : pas enregistrés.');
    await page.getByRole('button', { name: 'Oui, terminer' }).click();
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible();

    // Enregistrée avec le seul vélo elliptique, et le chest press ; le plan est consommé.
    const [done] = await readSessions(page);
    expect(done!.state).toBe('done');
    expect(done!.cardio?.map((b) => `${b.machine} · ${b.minutes}`)).toEqual(['Vélo elliptique · 20']);
    expect(done!.performances.map((p) => p.variantId)).toEqual(['chest-press']);
    await expect.poll(async () => (await readPlan(page)) ?? null).toBeNull();
  });

  test('365. Dernier élément à faire : « Retirer » proposé ; laissé tel quel, le volet signale « 1 cardio prévu non fait » sans bloquer ; un cardio ajouté se retire aussi', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-22T18:00:00'));
    await startPlan(page, PLAN);
    // Chest press fait, pec deck retiré : le cardio prévu est le seul élément restant (pas de « Plus tard »).
    await doExercise(exerciseCard(page, 'Chest press'), 3, 'Bien');
    const pecDeck = exerciseCard(page, 'Pec deck');
    if (!(await pecDeck.evaluate((el) => el.classList.contains('open')))) await pecDeck.locator('.card-header').click();
    await pecDeck.getByRole('button', { name: 'Actions : Pec deck' }).click();
    await pecDeck.getByRole('menuitem', { name: 'Retirer de la séance' }).click();
    await pecDeck.getByRole('button', { name: 'Oui, retirer' }).click();
    const cardio = plannedCardio(page);
    await cardio.getByRole('button', { name: /^Actions : cardio prévu/ }).click();
    await expect(cardio.getByRole('menuitem')).toHaveText(['Retirer']);
    await page.keyboard.press('Escape');

    // Un cardio ajouté en cours de séance : « Corriger » et « Retirer » dans son menu, retrait confirmé.
    await page.getByRole('button', { name: 'Ajouter du cardio' }).click();
    const form = page.getByRole('form', { name: 'Cardio' });
    await form.getByRole('button', { name: 'Rameur', exact: true }).click();
    await form.getByLabel('Durée (min)').fill('10');
    await form.getByRole('button', { name: 'Valider', exact: true }).click();
    const added = page.locator('[data-cardio]').filter({ hasText: 'Rameur · 10 min' });
    await added.getByRole('button', { name: /^Actions : cardio/ }).click();
    await expect(added.getByRole('menuitem')).toHaveText(['Corriger', 'Retirer']);
    await added.getByRole('menuitem', { name: 'Retirer', exact: true }).click();
    await added.getByRole('button', { name: 'Oui, retirer' }).click();
    await expect(added).toHaveCount(0);
    expect((await activeSession(page)).cardio ?? []).toEqual([]);

    // Le cardio prévu laissé tel quel : signalé, sans bloquer, pas enregistré.
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(finishSheet(page).getByTestId('planned-not-done')).toHaveText('1 cardio prévu non fait : pas enregistrés.');
    await expect(page.getByRole('button', { name: 'Oui, terminer' })).toBeEnabled();
    await page.getByRole('button', { name: 'Oui, terminer' }).click();
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible();
    const [done] = await readSessions(page);
    expect(done!.cardio).toBeUndefined();
    expect(done!.performances.map((p) => p.variantId)).toEqual(['chest-press']);
  });
});
