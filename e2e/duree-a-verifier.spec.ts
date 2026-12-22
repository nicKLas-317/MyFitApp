import { expect, test, type Page } from '@playwright/test';
import type { Session } from '../src/domain/types';
import { addExercise, doExercise, readSessions, reloadAfterWrites, writeSessions } from './helpers';

type Lieu = 'salle' | 'maison';

/** Séance ouverte à 7 h 00 le `day` novembre 2026, une série d'exercice validée à 7 h 40 (la dernière saisie). */
async function startAt7(page: Page, lieu: Lieu, day: number): Promise<void> {
  const d = `2026-11-${String(day).padStart(2, '0')}`;
  await page.clock.setFixedTime(new Date(`${d}T07:00:00`));
  await page.goto('./');
  // À 7 h, « Maison » est proposée d'office (version 1.67.1) : « Salle » se choisit.
  const place = page.getByRole('group', { name: 'Lieu de la séance libre' });
  await expect(place.getByRole('button', { name: 'Maison' })).toHaveAttribute('aria-pressed', 'true');
  if (lieu === 'maison') {
    await page.getByRole('button', { name: 'Démarrer une séance à la maison' }).click();
  } else {
    await place.getByRole('button', { name: 'Salle' }).click();
    await page.getByRole('button', { name: 'Démarrer une séance', exact: true }).click();
  }
  await expect(page.getByTestId('chrono')).toHaveText('00:00');
  // Pec deck : poids de départ la première fois seulement.
  const first = lieu === 'salle' && !(await readSessions(page)).some((s) => s.state === 'done' && s.location === undefined);
  const card = lieu === 'maison' ? await addExercise(page, 'crunch au sol', 'Crunch au sol') : await addExercise(page, 'pec deck', 'Pec deck', first ? '30' : undefined);
  await page.clock.setFixedTime(new Date(`${d}T07:40:00`));
  await doExercise(card, 3, 'Bien');
  await expect.poll(async () => (await readSessions(page)).find((s) => s.state === 'active')?.updatedAt).toBe(new Date(`${d}T07:40:00`).getTime());
}

const at = (day: number, h: number, min = 0) => new Date(2026, 10, day, h, min).getTime();
const setTime = (page: Page, day: number, time: string) => page.clock.setFixedTime(new Date(`2026-11-${String(day).padStart(2, '0')}T${time}:00`));
/** Retour de l'appli au premier plan (Chrome l'avait gardée en mémoire). */
const foreground = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Terminer la séance ?' });
const durationText = (page: Page) => sheet(page).getByTestId('home-duration-text');
const forgotten = (page: Page) => page.getByRole('dialog', { name: 'Séance toujours en cours' });
const doneOn = async (page: Page, day: number) => (await readSessions(page)).find((s) => s.state === 'done' && s.date === `2026-11-${String(day).padStart(2, '0')}`)!;

/** « Terminer » puis « Oui, terminer » : 2 appuis, quel que soit le cas. */
async function finishInTwo(page: Page): Promise<void> {
  await sheet(page).getByRole('button', { name: 'Oui, terminer' }).click();
  await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible();
}

test.describe('Durée à vérifier (version 1.62.0)', () => {
  test('362. Au-delà de 3 h à la salle ou de 90 min à la maison, avec ou sans relance de l’appli : « Durée à vérifier », jusqu’à la dernière saisie, enregistrée en 2 appuis, modifiable ; en dessous, rien ne change', async ({ page }) => {
    // Salle, appli restée ouverte, « Terminer » à 10 h 30 (3 h 30, sous les 4 h de la séance oubliée) : durée à vérifier.
    await startAt7(page, 'salle', 16);
    await setTime(page, 16, '10:30');
    await foreground(page);
    await expect(page.getByTestId('chrono')).toHaveText('3:30:00');
    await expect(forgotten(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(durationText(page)).toHaveText('Durée à vérifier : 40 min (jusqu’à ta dernière saisie, 7 h 40), 3 h 30 depuis le début');
    await expect(sheet(page).getByRole('button', { name: 'Modifier la durée' })).toBeVisible();
    for (const width of [412, 360]) {
      await page.setViewportSize({ width, height: 800 });
      const box = (await sheet(page).boundingBox())!;
      expect(box.y, `${width}px`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `${width}px`).toBeLessThanOrEqual(800);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width}px`).toBe(true);
    }
    await page.setViewportSize({ width: 412, height: 915 });
    await finishInTwo(page);
    let s = await doneOn(page, 16);
    expect(s).toMatchObject({ startedAt: at(16, 7), endedAt: at(16, 7, 40) });
    expect(s.homeMinutes).toBeUndefined();

    // Salle, appli relancée à 9 h 30 (2 h 30, sous le seuil) : comme avant, pas de ligne de durée, fin à 9 h 30.
    await startAt7(page, 'salle', 17);
    await setTime(page, 17, '09:30');
    await reloadAfterWrites(page);
    await expect(forgotten(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(sheet(page)).toBeVisible();
    await expect(durationText(page)).toHaveCount(0);
    await finishInTwo(page);
    expect((await doneOn(page, 17)).endedAt).toBe(at(17, 9, 30));

    // Salle, appli relancée à 10 h 30 : durée à vérifier ; « Modifier » (40), 0 et 211 refusés (au plus 210 min, le
    // temps écoulé), pas de « Vider » ; 55 min → fin à 7 h 55.
    await startAt7(page, 'salle', 18);
    await setTime(page, 18, '10:30');
    await reloadAfterWrites(page);
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(durationText(page)).toHaveText('Durée à vérifier : 40 min (jusqu’à ta dernière saisie, 7 h 40), 3 h 30 depuis le début');
    await sheet(page).getByRole('button', { name: 'Modifier la durée' }).click();
    const field = sheet(page).getByLabel('Durée (min)');
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('40');
    await expect(sheet(page).getByRole('button', { name: 'Vider la durée' })).toHaveCount(0);
    for (const bad of ['0', '211', '']) {
      await field.fill(bad);
      await sheet(page).getByRole('button', { name: 'Oui, terminer' }).click();
      await expect(sheet(page).getByRole('alert')).toHaveText('Durée invalide : de 1 à 210 min.');
      await expect(page.getByRole('heading', { name: 'Séance terminée' })).toHaveCount(0);
    }
    await field.fill('55');
    await finishInTwo(page);
    expect((await doneOn(page, 18)).endedAt).toBe(at(18, 7, 55));

    // Maison, appli restée ouverte, « Terminer » à 8 h 20 (1 h 20, sous le seuil) : comme la version 1.61.0.
    await startAt7(page, 'maison', 19);
    await setTime(page, 19, '08:20');
    await foreground(page);
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(durationText(page)).toHaveText('Durée : 1 h 20');
    await finishInTwo(page);
    expect(await doneOn(page, 19)).toMatchObject({ endedAt: at(19, 8, 20), homeMinutes: 80, homeLive: true });

    // Maison, appli restée ouverte, « Terminer » à 9 h 00 (2 h) : 40 min, fin à 7 h 40.
    await startAt7(page, 'maison', 20);
    await setTime(page, 20, '09:00');
    await foreground(page);
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(durationText(page)).toHaveText('Durée à vérifier : 40 min (jusqu’à ta dernière saisie, 7 h 40), 2 h 00 depuis le début');
    await finishInTwo(page);
    await expect(page.getByRole('main')).toContainText('à la maison · 40 min');
    expect(await doneOn(page, 20)).toMatchObject({ endedAt: at(20, 7, 40), homeMinutes: 40, homeLive: true });

    // Maison, appli relancée à 10 h 00 (3 h) : durée à vérifier, corrigée à 30 min (« Vider » toujours proposé).
    await startAt7(page, 'maison', 21);
    await setTime(page, 21, '10:00');
    await reloadAfterWrites(page);
    await expect(forgotten(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(durationText(page)).toHaveText('Durée à vérifier : 40 min (jusqu’à ta dernière saisie, 7 h 40), 3 h 00 depuis le début');
    await sheet(page).getByRole('button', { name: 'Modifier la durée' }).click();
    await expect(sheet(page).getByRole('button', { name: 'Vider la durée' })).toBeVisible();
    await sheet(page).getByLabel('Durée (min)').fill('30');
    await finishInTwo(page);
    expect(await doneOn(page, 21)).toMatchObject({ endedAt: at(21, 7, 40), homeMinutes: 30 });
  });

  test('363. Séance oubliée (plus de 4 h) : fenêtre à la relance et au retour au premier plan, à la salle et à la maison, terminée jusqu’au bout ; pas de double bouton à l’écran', async ({ page }) => {
    // Salle, appli relancée à midi : la fenêtre, fin préremplie à 7 h 40 (dernière saisie).
    await startAt7(page, 'salle', 16);
    await setTime(page, 16, '12:00');
    await reloadAfterWrites(page);
    await expect(forgotten(page)).toBeVisible();
    await expect(forgotten(page)).toContainText('Cette séance est ouverte depuis 5 h 00.');
    await expect(forgotten(page).getByLabel('Heure de fin réelle')).toHaveValue('2026-11-16T07:40');
    // Deux boutons « Terminer la séance » existent : celui de la fenêtre et celui de la barre du pouce, dessous. Celui de la
    // barre est recouvert par le fond de la fenêtre (rien ne le touche), celui de la fenêtre reçoit l'appui : un seul à l'écran.
    const buttons = page.getByRole('button', { name: 'Terminer la séance' });
    await expect(buttons).toHaveCount(2);
    const hits = await buttons.evaluateAll((list) =>
      list.map((b) => {
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { inDialog: !!b.closest('[role="dialog"]'), reachable: !!hit && (hit === b || b.contains(hit)), covered: !!hit?.closest('.overlay') };
      }),
    );
    expect(hits).toEqual(
      expect.arrayContaining([
        { inDialog: true, reachable: true, covered: true },
        { inDialog: false, reachable: false, covered: true },
      ]),
    );
    await forgotten(page).getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible();
    expect(await doneOn(page, 16)).toMatchObject({ startedAt: at(16, 7), endedAt: at(16, 7, 40) });

    // Maison, appli relancée à midi : la même fenêtre ; durée mesurée jusqu'à 7 h 40.
    await startAt7(page, 'maison', 17);
    await setTime(page, 17, '12:00');
    await reloadAfterWrites(page);
    await expect(forgotten(page).getByLabel('Heure de fin réelle')).toHaveValue('2026-11-17T07:40');
    await forgotten(page).getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('à la maison · 40 min');
    expect(await doneOn(page, 17)).toMatchObject({ endedAt: at(17, 7, 40), homeMinutes: 40, homeLive: true });

    // Salle, appli restée en mémoire : à 10 h 30 (3 h 30), rien au retour au premier plan ; à 11 h 30 (4 h 30), la fenêtre.
    await startAt7(page, 'salle', 18);
    await setTime(page, 18, '10:30');
    await foreground(page);
    await expect(page.getByTestId('chrono')).toHaveText('3:30:00');
    await expect(forgotten(page)).toHaveCount(0);
    await setTime(page, 18, '11:30');
    await expect(forgotten(page)).toHaveCount(0);
    await foreground(page);
    await expect(forgotten(page)).toBeVisible();
    await expect(forgotten(page)).toContainText('Cette séance est ouverte depuis 4 h 30.');
    // « Poursuivre » : refermée ; un nouveau retour au premier plan la repropose, comme une relance.
    await forgotten(page).getByRole('button', { name: 'Poursuivre' }).click();
    await expect(forgotten(page)).toHaveCount(0);
    await foreground(page);
    await expect(forgotten(page)).toBeVisible();
    await forgotten(page).getByRole('button', { name: 'Poursuivre' }).click();
    // « Terminer » malgré tout : le volet propose la durée jusqu'à la dernière saisie.
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(durationText(page)).toHaveText('Durée à vérifier : 40 min (jusqu’à ta dernière saisie, 7 h 40), 4 h 30 depuis le début');
    await finishInTwo(page);
    expect((await doneOn(page, 18)).endedAt).toBe(at(18, 7, 40));

    // Maison, appli restée en mémoire, retour au premier plan à 11 h 30 : la fenêtre, terminée jusqu'au bout.
    await startAt7(page, 'maison', 19);
    await setTime(page, 19, '11:30');
    await foreground(page);
    await expect(forgotten(page).getByLabel('Heure de fin réelle')).toHaveValue('2026-11-19T07:40');
    await forgotten(page).getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible();
    expect(await doneOn(page, 19)).toMatchObject({ endedAt: at(19, 7, 40), homeMinutes: 40 });
    expect((await readSessions(page)).filter((s) => s.state === 'active')).toHaveLength(0);
  });

  test('364. Durée d’une séance à la salle corrigée dans le détail de l’Historique : fin = début + durée ; le bilan de la semaine et l’export coach suivent', async ({ page }) => {
    // Partage natif simulé (comme le test 311) : le fichier de l'export coach est relevé.
    await page.addInitScript(() => {
      const w = window as unknown as { shared: string[] };
      w.shared = [];
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async (data: { files: File[] }) => void w.shared.push(await data.files[0]!.text()),
      });
    });
    const session = (id: string, d: number, h: number, minutes: number): Session => ({
      id, name: 'Séance', date: `2026-11-${String(d).padStart(2, '0')}`, origin: 'app', state: 'done', startedAt: at(d, h), endedAt: at(d, h, minutes),
      createdAt: at(d, h), updatedAt: at(d, h),
      performances: [{ variantId: 'pec-deck', weightKg: 30, reps: [10, 10, 10], targetReps: 10, plannedSets: 3, feeling: 'bien' }],
    });
    await page.clock.setFixedTime(new Date('2026-11-16T09:00:00'));
    await page.goto('./');
    // Semaine du 2 : 45 min ; mardi 10, la séance oubliée, terminée à midi (5 h). Pas de bandeau de bilan (bouton coach à l'écran).
    await writeSessions(page, [session('g-3', 3, 18, 45), session('g-10', 10, 7, 300)]);
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('myfitapp');
          open.onsuccess = () => {
            const tx = open.result.transaction('meta', 'readwrite');
            tx.objectStore('meta').put({ weekBanner: false, monthBanner: false, coachReminder: true, email: '' }, 'reports');
            tx.oncomplete = () => (open.result.close(), resolve());
            tx.onerror = () => reject(tx.error);
          };
        }),
    );
    await reloadAfterWrites(page);
    const tile = page.getByRole('region', { name: 'Séances' }).locator('[data-label="Durée totale"]');
    await page.goto('./#/bilan-periode/semaine/2026-11-09');
    await expect(tile).toHaveText(/^Durée totale5\sh\s00▲ \+4\sh\s15$/);

    // Détail : « Durée : 5 h 00 », « Modifier » ; champ obligatoire (pas de « Vider »), 0 et vide refusés ; 40 min.
    await page.goto('./#/historique/g-10');
    const detail = page.getByRole('main');
    await expect(detail.locator('p.muted').first()).toContainText('10 novembre 2026 · 7 h 00 – 12 h 00 · 5 h 00');
    await expect(page.getByTestId('home-duration-text')).toHaveText('Durée : 5 h 00');
    await page.getByRole('button', { name: 'Modifier la durée' }).click();
    const field = page.getByLabel('Durée (min)');
    await expect(field).toHaveValue('300');
    await expect(page.getByRole('button', { name: 'Vider la durée' })).toHaveCount(0);
    for (const bad of ['', '0', '601']) {
      await field.fill(bad);
      await page.getByRole('button', { name: 'Enregistrer la durée' }).click();
      await expect(page.getByRole('alert')).toHaveText('Durée invalide : de 1 à 600 min.');
    }
    for (const width of [412, 360, 320]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width}px`).toBe(true);
    }
    await page.setViewportSize({ width: 412, height: 915 });
    await field.fill('40');
    await page.getByRole('button', { name: 'Enregistrer la durée' }).click();
    await expect(page.getByTestId('home-duration-text')).toHaveText('Durée : 40 min');
    await expect(detail.locator('p.muted').first()).toContainText('10 novembre 2026 · 7 h 00 – 7 h 40 · 40 min');
    await expect.poll(async () => (await readSessions(page)).find((s) => s.id === 'g-10')?.endedAt).toBe(at(10, 7, 40));
    expect((await readSessions(page)).find((s) => s.id === 'g-10')?.startedAt).toBe(at(10, 7));

    // Bilan de la semaine du 9 : 40 min, −5 min par rapport à la semaine dernière (écran et texte du mail).
    await page.goto('./#/bilan-periode/semaine/2026-11-09');
    await expect(tile).toHaveText(/^Durée totale40\smin▼ −5\smin$/);
    await expect(page.getByTestId('report-text')).toContainText('- Durée totale : 40 min, −5 min par rapport à la semaine dernière\n');

    // Export coach (semaine du 9 au 15) : « duree_min » 40, « debut » 07:00.
    await page.goto('./#/progres');
    await page.locator('.coach-share').getByRole('button', { name: /^Partager pour le coach/ }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { shared: string[] }).shared.length)).toBe(1);
    const data = JSON.parse(await page.evaluate(() => (window as unknown as { shared: string[] }).shared[0]!));
    expect(data.semaine.seances.find((s: { date: string }) => s.date === '2026-11-10')).toMatchObject({ lieu: 'salle', debut: '07:00', duree_min: 40 });
    expect(data.recapitulatif.texte_du_bilan.join('\n')).toContain('- Durée totale : 40 min, −5 min par rapport à la semaine dernière');
  });
});
