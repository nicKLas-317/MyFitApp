import { expect, test, type Page } from '@playwright/test';
import type { Session } from '../src/domain/types';
import { addExercise, doExercise, readSessions, reloadAfterWrites, writeSessions } from './helpers';

/** Démarre une séance libre à la maison à l'heure donnée. */
async function startHome(page: Page, time: string) {
  await page.clock.setFixedTime(new Date(time));
  await page.goto('./');
  await page.getByRole('group', { name: 'Lieu de la séance libre' }).getByRole('button', { name: 'Maison' }).click();
  await page.getByRole('button', { name: 'Démarrer une séance à la maison' }).click();
}

const duration = (page: Page) => page.getByTestId('home-duration-text');
const finishButton = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Oui, terminer' });
const sessionOf = async (page: Page, date: string) => (await readSessions(page)).find((s) => s.date === date && s.state === 'done');

test.describe('Durée d’une séance à la maison (version 1.61.0)', () => {
  test('358. Séance à la maison en direct chronométrée, sans appui de plus ; saisie après coup sans durée ; durée modifiée puis vidée dans le volet de fin et dans l’historique ; la salle ne change pas', async ({ page }) => {
    // Lundi 16, 8 h 00 : séance à la maison saisie en direct ; le chronomètre tourne comme à la salle.
    await startHome(page, '2026-11-16T08:00:00');
    await expect(page.getByTestId('chrono')).toHaveText('00:00');
    await expect(page.locator('.session-title .muted')).toHaveText(/^Maison\b/);
    await doExercise(await addExercise(page, 'crunch au sol', 'Crunch au sol'), 3, 'Bien');
    await doExercise(await addExercise(page, 'pompes', 'Pompes — Classiques'), 2, 'Bien');
    // 8 h 14 : « Terminer » (1 appui) affiche la durée retenue, « Oui, terminer » (1 appui) l'enregistre.
    await page.clock.setFixedTime(new Date('2026-11-16T08:14:00'));
    await expect(page.getByTestId('chrono')).toHaveText('14:00');
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(duration(page)).toHaveText('Durée : 14 min');
    for (const width of [412, 360]) {
      await page.setViewportSize({ width, height: 800 });
      const box = (await page.getByRole('dialog').boundingBox())!;
      expect(box.y, `${width}px`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `${width}px`).toBeLessThanOrEqual(800);
    }
    await finishButton(page).click();
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('à la maison · 14 min');
    expect(await sessionOf(page, '2026-11-16')).toMatchObject({ location: 'maison', homeMinutes: 14, homeLive: true });

    // Mardi 17, 20 h : les exercices du matin notés en 2 min : pas chronométrée ; remplie dans le volet (20 min).
    await startHome(page, '2026-11-17T20:00:00');
    await doExercise(await addExercise(page, 'crunch au sol', 'Crunch au sol'), 3, 'Bien');
    await page.clock.setFixedTime(new Date('2026-11-17T20:02:00'));
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(duration(page)).toHaveText('Durée : non chronométrée (saisie après coup)');
    await page.getByRole('button', { name: 'Modifier la durée' }).click();
    const field = page.getByRole('dialog').getByLabel('Durée (min)');
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('');
    await field.fill('20');
    await finishButton(page).click();
    await expect(page.getByRole('main')).toContainText('à la maison · 20 min');
    let saved = await sessionOf(page, '2026-11-17');
    expect(saved?.homeMinutes).toBe(20);
    expect(saved?.homeLive).toBeUndefined();

    // Mercredi 18 : en direct (25 min), mais vidée dans le volet ; une durée invalide bloque la fin avec un message.
    await startHome(page, '2026-11-18T08:00:00');
    await doExercise(await addExercise(page, 'crunch au sol', 'Crunch au sol'), 3, 'Bien');
    await page.clock.setFixedTime(new Date('2026-11-18T08:25:00'));
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(duration(page)).toHaveText('Durée : 25 min');
    await page.getByRole('button', { name: 'Modifier la durée' }).click();
    await expect(field).toHaveValue('25');
    await field.fill('0');
    await finishButton(page).click();
    await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Durée invalide : de 1 à 600 min, ou vide.');
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Vider la durée' }).click();
    await expect(field).toHaveValue('');
    await finishButton(page).click();
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText(/à la maison · \d/);
    saved = await sessionOf(page, '2026-11-18');
    expect(saved?.homeMinutes).toBeUndefined();

    // Historique : la séance du 16 corrigée à 18 min, puis vidée ; une durée invalide est refusée.
    const monday = (await sessionOf(page, '2026-11-16'))!;
    await page.goto(`./#/historique/${monday.id}`);
    const detail = page.getByTestId('home-duration');
    await expect(detail.getByTestId('home-duration-text')).toHaveText('Durée : 14 min');
    await detail.getByRole('button', { name: 'Modifier la durée' }).click();
    const detailField = page.getByLabel('Durée (min)');
    await detailField.fill('601');
    await page.getByRole('button', { name: 'Enregistrer la durée' }).click();
    await expect(page.getByRole('alert')).toHaveText('Durée invalide : de 1 à 600 min, ou vide.');
    await detailField.fill('18');
    await page.getByRole('button', { name: 'Enregistrer la durée' }).click();
    await expect(page.getByTestId('home-duration-text')).toHaveText('Durée : 18 min');
    await expect.poll(async () => (await sessionOf(page, '2026-11-16'))?.homeMinutes).toBe(18);
    expect((await sessionOf(page, '2026-11-16'))?.homeLive).toBe(true);
    await page.getByRole('button', { name: 'Modifier la durée' }).click();
    await page.getByRole('button', { name: 'Vider la durée' }).click();
    await page.getByRole('button', { name: 'Enregistrer la durée' }).click();
    await expect(page.getByTestId('home-duration-text')).toHaveText('Durée : non chronométrée');
    await expect.poll(async () => (await sessionOf(page, '2026-11-16'))?.homeMinutes ?? null).toBeNull();
    for (const width of [412, 360, 320]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width}px`).toBe(true);
    }

    // Non-régression de la salle : 45 min, aucune durée à la maison, ni dans le volet ni en base.
    await page.clock.setFixedTime(new Date('2026-11-19T18:00:00'));
    await page.goto('./');
    await page.getByRole('button', { name: 'Démarrer une séance', exact: true }).click();
    await doExercise(await addExercise(page, 'pec deck', 'Pec deck', '30'), 3, 'Bien');
    await page.clock.setFixedTime(new Date('2026-11-19T18:45:00'));
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(page.getByTestId('home-duration')).toHaveCount(0);
    await finishButton(page).click();
    await expect(page.getByTestId('duration')).toContainText('45 min');
    const gym = (await sessionOf(page, '2026-11-19'))!;
    expect(gym.endedAt! - gym.startedAt!).toBe(45 * 60_000);
    expect(gym.homeMinutes).toBeUndefined();
    expect(gym.location).toBeUndefined();
  });

  test('359. Bilan de la semaine : « Durée à la maison » à part de la durée en salle, sans comparaison quand la semaine d’avant n’a rien de chronométré, comparée ensuite ; texte du mail', async ({ page }) => {
    const at = (d: number, h: number, min = 0) => new Date(2026, 10, d, h, min).getTime();
    const done = (id: string, d: number, h: number, minutes: number, extra: Partial<Session> = {}): Session => ({
      id, name: 'Séance', date: `2026-11-${String(d).padStart(2, '0')}`, origin: 'app', state: 'done', startedAt: at(d, h), endedAt: at(d, h, minutes),
      createdAt: at(d, h), updatedAt: at(d, h),
      performances: [{ variantId: 'crunch-sol', weightKg: 0, reps: [15, 15, 15], targetReps: 15, plannedSets: 3, feeling: 'bien' }],
      ...extra,
    });
    const home = (d: number, minutes?: number) =>
      done(`m-${d}`, d, 8, 30, { location: 'maison', ...(minutes !== undefined ? { homeMinutes: minutes, homeLive: true as const } : {}) });
    await page.clock.setFixedTime(new Date('2026-11-24T09:00:00'));
    await page.goto('./');
    await writeSessions(page, [
      done('g-2', 2, 18, 40), home(3), home(5),
      done('g-10', 10, 18, 45), home(9, 14), home(11, 12), home(12), home(13, 16), home(14),
      home(16, 10), home(18, 20),
    ]);
    await reloadAfterWrites(page);
    const tile = page.getByRole('region', { name: 'Séances' }).locator('[data-testid="report-tile"][data-label="Durée à la maison"]');

    // Semaine du 9 : 42 min, 3 séances chronométrées sur 5 ; la semaine d'avant n'a rien de chronométré : pas d'écart.
    await page.goto('./#/bilan-periode/semaine/2026-11-09');
    await expect(tile).toHaveText(/^Durée à la maison42\smin3\sséances\schronométrées\ssur\s5$/);
    await expect(page.getByRole('region', { name: 'Séances' }).locator('[data-label="Durée en salle"]')).toHaveText(/^Durée en salle45\smin1\sséance\sà\sla\ssalle▲ \+5\smin$/);
    await expect(page.getByTestId('report-text')).toContainText(
      '- Durée en salle : 45 min, +5 min par rapport à la semaine dernière\n- Durée à la maison : 42 min, 3 séances chronométrées sur 5\n',
    );
    for (const width of [412, 360, 320]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width}px`).toBe(true);
      const box = (await tile.boundingBox())!;
      expect(box.x + box.width, `${width}px`).toBeLessThanOrEqual(width);
    }
    await page.setViewportSize({ width: 412, height: 915 });

    // Semaine du 16 : comparée à celle du 9 (42 min) : −12 min.
    await page.goto('./#/bilan-periode/semaine/2026-11-16');
    await expect(tile).toHaveText(/^Durée à la maison30\smin2\sséances\schronométrées\ssur\s2▼ −12\smin$/);
    await expect(page.getByTestId('report-text')).toContainText('- Durée à la maison : 30 min, 2 séances chronométrées sur 2, −12 min par rapport à la semaine dernière\n');

    // Semaine du 2 : ni elle ni celle d'avant n'ont de séance chronométrée : pas de tuile ni de ligne.
    await page.goto('./#/bilan-periode/semaine/2026-11-02');
    await expect(page.getByRole('region', { name: 'Séances' }).locator('[data-label="Séances"]')).toBeVisible();
    await expect(tile).toHaveCount(0);
    await expect(page.getByTestId('report-text')).not.toContainText('Durée à la maison');
  });
});
