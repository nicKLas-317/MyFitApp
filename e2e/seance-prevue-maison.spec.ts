import { expect, test, type Page } from '@playwright/test';
import type { Performance, Session, SessionPlan } from '../src/domain/types';
import { activeSession, doExercise, exerciseCard, finishSheet, readSessions, reloadAfterWrites, writeSessions } from './helpers';

const ts = (iso: string) => new Date(iso).getTime();
const perf = (variantId: string, weightKg: number, reps: number): Performance => ({
  variantId, weightKg, targetReps: reps, plannedSets: 3, reps: [reps, reps, reps], feeling: 'bien',
});
function done(id: string, day: string, performances: Performance[], home = false): Session {
  const start = ts(`${day}T18:00:00`);
  return {
    id, name: `Séance du ${Number(day.slice(8))} décembre 2026 — 18 h 00`, date: day, startedAt: start, endedAt: start + 45 * 60_000,
    createdAt: start, updatedAt: start, origin: 'app', state: 'done', performances, ...(home ? { location: 'maison' as const } : {}),
  };
}
/** Curl aux haltères : 12 kg à la salle, 6 kg à la maison ; écarté couché : seulement à la salle. */
const HISTORY: Session[] = [
  done('salle-1', '2026-12-19', [perf('curl-biceps-halteres', 12, 9), perf('ecarte-couche-halteres', 10, 10)]),
  done('maison-1', '2026-12-20', [perf('curl-biceps-halteres', 6, 12)], true),
];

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

const planCard = (page: Page, name: string) => page.locator(`li.plan-item[aria-label="${name}"]`);

test.describe('Séance prévue à la maison (version 1.63.0)', () => {
  test('367. Préparée à la salle puis passée à la maison : suivi de la maison, poids de départ à saisir au démarrage ; démarrée et terminée à la maison', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-22T18:00:00'));
    await page.goto('./');
    await writeSessions(page, HISTORY);
    await reloadAfterWrites(page);

    // Préparation : « Salle » par défaut.
    await page.getByRole('button', { name: 'Préparer ma prochaine séance' }).click();
    const place = page.getByRole('group', { name: 'Lieu de la séance prévue' });
    await expect(place.getByRole('button', { name: 'Salle' })).toHaveAttribute('aria-pressed', 'true');

    // Ajout à la salle : récents de la salle (curl et écarté).
    await page.getByRole('button', { name: '+ Exercice' }).click();
    const recents = page.locator('.pick-tier-section[data-tier="recents"]');
    await expect(recents.locator('[data-variant="ecarte-couche-halteres"]')).toBeVisible();
    await recents.locator('[data-variant="curl-biceps-halteres"] button').first().click();
    await page.getByRole('button', { name: '+ Exercice' }).click();
    await page.locator('.pick-tier-section[data-tier="recents"] [data-variant="ecarte-couche-halteres"] button').first().click();
    await expect(planCard(page, 'Curl biceps haltères').getByTestId('target')).toHaveText('3 × 9');
    await expect(planCard(page, 'Curl biceps haltères').getByTestId('next-target')).toContainText('12 kg');

    // Passée à la maison : suivi de la maison ; l'écarté n'y a jamais été fait.
    await place.getByRole('button', { name: 'Maison' }).click();
    await expect(place.getByRole('button', { name: 'Maison' })).toHaveAttribute('aria-pressed', 'true');
    await expect(planCard(page, 'Curl biceps haltères').getByTestId('target')).toHaveText('3 × 12');
    await expect(planCard(page, 'Curl biceps haltères').getByTestId('next-target')).toContainText('6 kg');
    await expect(planCard(page, 'Écarté couché haltères')).toContainText('Jamais fait à la maison : poids de départ à saisir au démarrage');
    await expect.poll(async () => (await readPlan(page))?.location).toBe('maison');

    // Ajout à la maison : récents de la maison seulement (le curl), l'écarté n'y est pas.
    await page.getByRole('button', { name: '+ Exercice' }).click();
    await expect(page.locator('.pick-tier-section[data-tier="recents"] [data-variant="curl-biceps-halteres"]')).toBeVisible();
    await expect(page.locator('.pick-tier-section[data-tier="recents"] [data-variant="ecarte-couche-halteres"]')).toHaveCount(0);
    await page.goBack();
    await reloadAfterWrites(page);
    await expect(page.getByRole('group', { name: 'Lieu de la séance prévue' }).getByRole('button', { name: 'Maison' })).toHaveAttribute('aria-pressed', 'true');

    // Accueil le lendemain à 10 h 00 (version 1.67.1) : « Salle » proposée, donc une séance libre (la séance prévue est
    // proposée pour son lieu, version 1.65.0) ; un appui sur « Maison » la propose.
    const placeFree = page.getByRole('group', { name: 'Lieu de la séance libre' });
    await page.clock.setFixedTime(new Date('2026-12-23T10:00:00'));
    await page.goto('./#/');
    await reloadAfterWrites(page);
    await expect(page.getByRole('button', { name: /^Ma séance prévue à la maison/ })).toBeVisible();
    await expect(placeFree.getByRole('button', { name: 'Salle' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Démarrer une séance', exact: true })).toBeVisible();
    await placeFree.getByRole('button', { name: 'Maison' }).click();
    await expect(page.getByRole('button', { name: /^Démarrer la séance prévue/ })).toHaveText('Démarrer la séance prévueMaison · Biceps · Pectoraux');
    await placeFree.getByRole('button', { name: 'Salle' }).click();
    await expect(page.getByRole('button', { name: 'Démarrer une séance', exact: true })).toBeVisible();
    // À 9 h 59 : « Maison » proposée d'office, la séance prévue à la maison démarre en un appui.
    await page.clock.setFixedTime(new Date('2026-12-23T09:59:00'));
    await reloadAfterWrites(page);
    await expect(placeFree.getByRole('button', { name: 'Maison' })).toHaveAttribute('aria-pressed', 'true');
    const start = page.getByRole('button', { name: /^Démarrer la séance prévue/ });
    await expect(start).toHaveText('Démarrer la séance prévueMaison · Biceps · Pectoraux');
    await start.click();

    const session = await activeSession(page);
    expect(session.location).toBe('maison');
    expect(session.performances.map((p) => [p.variantId, p.weightKg, p.targetReps])).toEqual([
      ['curl-biceps-halteres', 6, 12],
      ['ecarte-couche-halteres', 0, 8],
    ]);
    await expect(page.getByTestId('chrono')).toBeVisible();
    await expect(page.locator('.session-title .muted')).toHaveText(/^Maison/);
    // Lieu figé pendant la séance prévue : pas de « Passer à la salle ».
    await page.getByRole('button', { name: 'Actions : Séance' }).click();
    await expect(page.getByRole('menuitem')).toHaveText(['Annuler la séance']);
    await page.keyboard.press('Escape');

    // Le curl, puis l'écarté : poids de départ à saisir.
    await doExercise(exerciseCard(page, 'Curl biceps haltères'), 3, 'Bien');
    const ecarte = exerciseCard(page, 'Écarté couché haltères');
    await expect(ecarte).toHaveClass(/\bopen\b/);
    await expect(ecarte).toContainText('Poids de départ à saisir');

    // Fin : l'écarté sans série n'est pas enregistré ; séance à la maison ; plan consommé.
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(finishSheet(page)).toContainText('1 exercice prévu non fait (Écarté couché haltères) : pas enregistrés.');
    await page.getByRole('button', { name: 'Oui, terminer' }).click();
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible();
    const saved = (await readSessions(page)).find((s) => s.fromPlan)!;
    expect(saved.location).toBe('maison');
    expect(saved.performances.map((p) => [p.variantId, p.weightKg, p.reps])).toEqual([['curl-biceps-halteres', 6, [12, 12, 12]]]);
    await expect.poll(async () => (await readPlan(page)) ?? null).toBeNull();
  });
});
