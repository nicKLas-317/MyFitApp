import { expect, test, type Page } from '@playwright/test';
import type { Performance, Session, WeekProgram } from '../src/domain/types';
import { doExercise, exerciseCard, finishSheet, readExercises, readSessions, reloadAfterWrites, writeSessions } from './helpers';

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
const HISTORY: Session[] = [
  done('salle-1', '2026-12-17', [perf('pec-deck', 30, 9), perf('chest-press', 40, 10), perf('curl-biceps-halteres', 12, 9)]),
  done('maison-1', '2026-12-19', [perf('curl-biceps-halteres', 6, 12), perf('crunch-sol', 0, 15)], true),
];

const TEXT = `Voici ton programme :

PROGRAMME · semaine du 21 déc.

SÉANCE 1 · Salle · Pectoraux, dos
- Pec deck
- Chest press · 2 séries
- Tirage poitrine prise neutre
- Tapis de marche 10 min moyenne

SÉANCE 2 · Maison · Abdos, biceps
- Crunch au sol
- Curl biceps haltères

SÉANCE 3 · Épaules
Pas le lendemain du badminton
- Élévations latérales
- Développé épaules machine`;

function readMeta<T>(page: Page, key: string): Promise<T | undefined> {
  return page.evaluate(
    (k) =>
      new Promise<T | undefined>((resolve, reject) => {
        const open = indexedDB.open('myfitapp');
        open.onsuccess = () => {
          const request = open.result.transaction('meta', 'readonly').objectStore('meta').get(k);
          request.onsuccess = () => (open.result.close(), resolve(request.result as T | undefined));
          request.onerror = () => reject(request.error);
        };
      }),
    key,
  );
}

const preview = (page: Page, n: number) => page.getByRole('region', { name: `Séance ${n}` });

test.describe('Programme de la semaine (version 1.64.0)', () => {
  test('370. Collé, vérifié dans l’aperçu, enregistré ; séance du programme préparée, démarrée, faite ; remplacé par un nouveau collage', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-21T10:00:00'));
    await page.goto('./');
    await writeSessions(page, HISTORY);
    await reloadAfterWrites(page);

    // Accueil sans programme : « Coller le programme de la semaine ».
    await page.getByRole('button', { name: 'Coller le programme de la semaine' }).click();
    await expect(page.getByRole('heading', { name: 'Coller le programme' })).toBeVisible();
    await page.getByLabel('Ou colle le texte ici').fill(TEXT);
    await page.getByRole('button', { name: 'Lire le programme' }).click();

    // Aperçu : rien d'enregistré ; reconnu, séries différentes, inconnu (le plus proche), hésitant, lieu à choisir.
    await expect(page.getByText('Semaine du 21 déc. · 3 séances')).toBeVisible();
    await expect(page.getByText('Lignes ignorées : Voici ton programme :')).toBeVisible();
    const s1 = preview(page, 1);
    await expect(s1.getByRole('heading')).toHaveText('Séance 1 · Salle · Pectoraux, dos');
    await expect(s1.locator('[data-variant="pec-deck"]')).toHaveText('✓ Pec deck');
    await expect(s1.locator('[data-variant="chest-press"]')).toContainText('2 séries au lieu de 3');
    await expect(s1).toContainText('« Tirage poitrine prise neutre »');
    await expect(s1).toContainText('À vérifier. Proposé :');
    await expect(s1.getByRole('button', { name: 'Prendre : Tirage vertical — Prise moyenne' })).toBeVisible();
    await expect(s1).toContainText('✓ Cardio · Tapis de marche · inclinaison moyenne · 10 min');
    await expect(preview(page, 2).getByRole('heading')).toHaveText('Séance 2 · Maison · Abdos, biceps');
    const s3 = preview(page, 3);
    await expect(s3.getByRole('heading')).toHaveText('Séance 3 · Épaules');
    await expect(s3).toContainText('Lieu à choisir');
    await expect(s3).toContainText('Pas le lendemain du badminton');
    await expect(s3).toContainText('Plusieurs exercices possibles :');
    await expect(page.getByRole('status').filter({ hasText: 'avant d’enregistrer' })).toHaveText('3 points à vérifier avant d’enregistrer');
    await expect(page.getByRole('button', { name: 'Enregistrer le programme' })).toHaveCount(0);
    expect(await readMeta(page, 'program')).toBeUndefined();

    // « Choisir un autre » : la recherche, sans quitter l'aperçu.
    await s1.getByRole('button', { name: 'Choisir un autre' }).click();
    await page.getByRole('searchbox', { name: 'Rechercher un exercice' }).fill('tirage vertical');
    await page.getByRole('button', { name: 'Tirage vertical Prise moyenne' }).click();
    await expect(s1.locator('[data-variant="tirage-vertical"]')).toContainText('✓ Tirage vertical — Prise moyenne (pour « Tirage poitrine prise neutre »)');
    // Le nom qui hésite : un appui choisit ; le lieu.
    await s3.getByRole('button', { name: 'Élévations latérales haltères' }).click();
    await s3.getByRole('group', { name: 'Lieu : séance 3' }).getByRole('button', { name: 'Salle' }).click();
    await expect(s3.getByRole('heading')).toHaveText('Séance 3 · Salle · Épaules');
    await page.getByRole('button', { name: 'Enregistrer le programme' }).click();

    // Programme : 3 séances dans l'ordre, aucune faite ; enregistré (séries, lieu, « pas le lendemain »).
    await expect(page.getByRole('heading', { name: 'Programme de la semaine' })).toBeVisible();
    await expect(page.getByTestId('program-progress')).toHaveText('Semaine du 21 déc. · 0 faite sur 3');
    await expect(page.locator('[data-program-session] .action-card-title')).toHaveText(['1 · Salle · Pectoraux, dos', '2 · Maison · Abdos, biceps', '3 · Salle · Épaules']);
    const saved = (await readMeta<WeekProgram>(page, 'program'))!;
    expect(saved.sessions[0]!.items).toEqual([
      { kind: 'exercise', variantId: 'pec-deck' },
      { kind: 'exercise', variantId: 'chest-press', sets: 2 },
      { kind: 'exercise', variantId: 'tirage-vertical' },
      expect.objectContaining({ kind: 'cardio', block: expect.objectContaining({ machineId: 'tapis', incline: 'moyenne', minutes: 10 }) }),
    ]);
    expect(saved.sessions[1]!.location).toBe('maison');
    expect(saved.sessions[2]).toMatchObject({ title: 'Épaules', notAfter: ['badminton'] });
    expect(saved.sessions[2]).not.toHaveProperty('location');
    // Les choix de l'aperçu sont appris comme synonymes.
    const library = await readExercises(page);
    const learned = (exerciseId: string, variantId: string) => library.find((e) => e.id === exerciseId)?.variants.find((v) => v.id === variantId)?.synonyms;
    expect(learned('elevations-laterales', 'elevations-laterales')).toContain('Élévations latérales');
    expect(learned('tirage-vertical', 'tirage-vertical')).toContain('Tirage poitrine prise neutre');

    // Préparation d'une séance du programme : retirer le pec deck ; le texte collé est gardé tel quel.
    await page.locator('[data-program-session]').first().click();
    await expect(page.getByRole('heading', { name: 'Pectoraux, dos' })).toBeVisible();
    await page.locator('li.plan-item[aria-label="Pec deck"]').getByRole('button', { name: /^Actions/ }).click();
    await page.getByRole('menuitem', { name: 'Retirer de la séance' }).click();
    await expect(page.locator('li.plan-item[aria-label="Pec deck"]')).toHaveCount(0);
    await expect
      .poll(async () => (await readMeta<WeekProgram>(page, 'program'))!.sessions[0]!.items.map((i) => (i.kind === 'exercise' ? i.variantId : 'cardio')))
      .toEqual(['chest-press', 'tirage-vertical', 'cardio']);
    expect((await readMeta<WeekProgram>(page, 'program'))!.sessions[0]!.pasted).toHaveLength(4);
    await page.getByRole('link', { name: 'Programme de la semaine' }).click();

    // Séance 2, à la maison : démarrée en un appui, suivi de la maison ; terminée, elle est faite.
    await page.locator('[data-program-session]').nth(1).click();
    await expect(page.getByRole('group', { name: 'Lieu de la séance' }).getByRole('button', { name: 'Maison' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Démarrer cette séance' }).click();
    await expect(page.locator('.session-title .muted')).toHaveText(/^Maison/);
    await doExercise(exerciseCard(page, 'Crunch au sol'), 3, 'Bien');
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(finishSheet(page)).toContainText('1 exercice prévu non fait (Curl biceps haltères) : pas enregistrés.');
    await page.getByRole('button', { name: 'Oui, terminer' }).click();
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible();
    const finished = (await readSessions(page)).find((s) => s.fromPlan)!;
    expect(finished).toMatchObject({ location: 'maison', fromPlan: { planId: saved.sessions[1]!.id } });

    await page.goto('./#/');
    await expect(page.getByTestId('program-summary')).toHaveText('1 faite sur 3');
    await expect(page.getByRole('button', { name: 'Coller le programme de la semaine' })).toHaveCount(0);
    await page.getByRole('button', { name: /^Programme de la semaine/ }).click();
    await expect(page.getByTestId('program-progress')).toHaveText('Semaine du 21 déc. · 1 faite sur 3');
    await expect(page.locator('[data-program-session]').nth(1)).toContainText('✓ Faite le 21 déc.');
    await page.locator('[data-program-session]').nth(1).click();
    await expect(page.getByText('✓ Faite le 21 déc.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Refaire cette séance' })).toBeVisible();
    await page.getByRole('link', { name: 'Programme de la semaine' }).click();

    // Nouveau collage : « Remplacer le programme en cours » ; l'ancien est gardé (un seul).
    await page.getByRole('link', { name: 'Coller un nouveau programme' }).click();
    await page.getByLabel('Ou colle le texte ici').fill('SÉANCE 1 · Maison · Abdos\n- Planche');
    await page.getByRole('button', { name: 'Lire le programme' }).click();
    await page.getByRole('button', { name: 'Remplacer le programme en cours' }).click();
    await expect(page.getByTestId('program-progress')).toHaveText('0 faite sur 1');
    const previous = (await readMeta<WeekProgram>(page, 'programPrevious'))!;
    expect(previous.id).toBe(saved.id);
    expect(previous.replacedAt).toBe(ts('2026-12-21T10:00:00'));
    expect((await readMeta<WeekProgram>(page, 'program'))!.sessions).toHaveLength(1);
    await reloadAfterWrites(page);
    await expect(page.getByTestId('program-progress')).toHaveText('0 faite sur 1');
  });
});
