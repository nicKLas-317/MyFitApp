import { expect, test, type Locator, type Page } from '@playwright/test';
import type { Performance, Session, SessionPlan } from '../src/domain/types';
import { layout, openLoaded, SIZES } from './alertes-accueil';
import { activeSession, doExercise, exerciseCard, importedText, readSessions, reloadAfterWrites, writeSessions } from './helpers';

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
  done('salle-1', '2026-12-14', [perf('chest-press', 45, 9), perf('extension-triceps-poulie', 20, 10), perf('leg-extension', 40, 10)]),
  done('maison-1', '2026-12-15', [perf('crunch-sol', 0, 15), perf('pompes', 0, 12)], true),
];

/** Séances prévues enregistrées : [plan, homePlan]. */
function readPlans(page: Page): Promise<(SessionPlan | null)[]> {
  return page.evaluate(
    () =>
      new Promise<(SessionPlan | null)[]>((resolve, reject) => {
        const open = indexedDB.open('myfitapp');
        open.onsuccess = () => {
          const tx = open.result.transaction('meta');
          const reqs = ['plan', 'homePlan'].map((k) => tx.objectStore('meta').get(k));
          tx.oncomplete = () => (open.result.close(), resolve(reqs.map((r) => (r.result as SessionPlan | undefined) ?? null)));
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
}
function writeMeta(page: Page, entries: [string, unknown][]): Promise<void> {
  return page.evaluate(
    (list) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('myfitapp');
        open.onsuccess = () => {
          const tx = open.result.transaction('meta', 'readwrite');
          for (const [k, v] of list) tx.objectStore('meta').put(v, k);
          tx.oncomplete = () => (open.result.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
    entries,
  );
}
const ids = (plan: SessionPlan | null | undefined) => plan?.items.map((i) => (i.kind === 'exercise' ? i.variantId : 'cardio')) ?? null;

const pair = (page: Page) => page.getByRole('group', { name: 'Séances prévues' });
const place = (page: Page) => page.getByRole('group', { name: 'Lieu de la séance prévue' });
const pressed = (group: Locator, name: string) => expect(group.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
const prepare = (page: Page) => page.getByRole('button', { name: 'Préparer ma prochaine séance' });
const card = (page: Page, name: string) => page.locator('.plan-summary', { hasText: name });

async function add(page: Page, variantId: string): Promise<void> {
  await page.getByRole('button', { name: '+ Exercice' }).click();
  await page.locator(`.pick-tier-section[data-tier="recents"] [data-variant="${variantId}"] button`).first().click();
  await expect(page.locator(`.plan-item[data-variant="${variantId}"]`)).toBeVisible();
}

async function finish(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Terminer la séance' }).click();
  await page.getByRole('button', { name: 'Oui, terminer' }).click();
  await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible();
  await page.getByRole('button', { name: /Retour à l.accueil/ }).click();
}

const PLANS: [string, unknown][] = [
  ['plan', { id: 'midi', createdAt: 1, updatedAt: 1, items: ['chest-press', 'extension-triceps-poulie', 'leg-extension'].map((variantId) => ({ kind: 'exercise', variantId })) }],
  ['homePlan', { id: 'matin', createdAt: 1, updatedAt: 1, location: 'maison', items: [{ kind: 'exercise', variantId: 'crunch-sol' }, { kind: 'exercise', variantId: 'pompes' }] }],
];

test.describe('Une séance prévue par lieu (version 1.68.0)', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test('382. La veille, une séance à la salle et une à la maison ; modifiées sans doublon ; le lendemain, chacune démarre par son bouton en un appui et est consommée seule ; bouton unique quand il n’en reste qu’une', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-22T20:00:00'));
    await page.goto('./');
    await writeSessions(page, HISTORY);
    await reloadAfterWrites(page);

    // Première séance prévue, à la salle.
    await prepare(page).click();
    await pressed(place(page), 'Salle');
    for (const id of ['chest-press', 'extension-triceps-poulie']) await add(page, id);
    await page.getByRole('link', { name: 'Accueil' }).click();
    // Une seule : bouton unique et carte, avec leur lieu (version 1.68.1), et de quoi préparer l'autre lieu.
    await expect(page.getByRole('button', { name: 'Démarrer la séance prévue' })).toHaveText('Démarrer la séance prévueSalle · Pectoraux · Triceps');
    await expect(pair(page)).toHaveCount(0);
    await expect(page.locator('.plan-summary .action-card-title')).toHaveText(['Ma séance prévue à la salle']);

    // Seconde : l'autre lieu est proposé ; « Salle » ouvre celle qui existe, « Maison » revient à la nouvelle.
    await prepare(page).click();
    await expect(page).toHaveURL(/#\/seance-prevue\/maison$/);
    await pressed(place(page), 'Maison');
    await expect(page.locator('.plan-item')).toHaveCount(0);
    await place(page).getByRole('button', { name: 'Salle' }).click();
    await expect(page.locator('.plan-item')).toHaveCount(2);
    await add(page, 'leg-extension');
    await expect.poll(async () => (await readPlans(page)).map(ids)).toEqual([['chest-press', 'extension-triceps-poulie', 'leg-extension'], null]);
    await place(page).getByRole('button', { name: 'Maison' }).click();
    await expect(page.locator('.plan-item')).toHaveCount(0);
    for (const id of ['crunch-sol', 'pompes']) await add(page, id);
    // Rechargée (téléphone verrouillé) : toujours celle de la maison.
    await reloadAfterWrites(page);
    await pressed(place(page), 'Maison');
    await expect(page.locator('.plan-item')).toHaveCount(2);
    const both = [['chest-press', 'extension-triceps-poulie', 'leg-extension'], ['crunch-sol', 'pompes']];
    expect((await readPlans(page)).map(ids)).toEqual(both);
    await page.getByRole('link', { name: 'Accueil' }).click();

    // Deux : deux boutons avec leur titre, deux cartes avec leur lieu, plus rien à préparer.
    await expect(pair(page).getByRole('button')).toHaveText(['Démarrer · MaisonAbdos · Pectoraux', 'Démarrer · SallePectoraux · Triceps · Jambes']);
    await expect(page.getByRole('button', { name: 'Démarrer la séance prévue' })).toHaveCount(0);
    await expect(page.locator('.plan-summary .action-card-title')).toHaveText(['Ma séance prévue à la maison', 'Ma séance prévue à la salle']);
    await expect(prepare(page)).toHaveCount(0);

    // Modifier depuis sa carte : la même séance prévue, l'autre intacte.
    const before = await readPlans(page);
    await card(page, 'à la maison').click();
    await page.getByRole('button', { name: 'Monter : Pompes — Classiques' }).click();
    await expect.poll(async () => ids((await readPlans(page))[1])).toEqual(['pompes', 'crunch-sol']);
    const after = await readPlans(page);
    expect(after[1]!.id).toBe(before[1]!.id);
    expect(after[0]).toEqual(before[0]);

    // Le lendemain, à toute heure : les deux boutons, quel que soit le lieu proposé.
    for (const hour of ['07:30', '12:00']) {
      await page.clock.setFixedTime(new Date(`2026-12-23T${hour}:00`));
      await page.goto('./#/');
      await reloadAfterWrites(page);
      await expect(pair(page).getByRole('button')).toHaveCount(2);
    }

    // Maison, en un appui, à midi (« Salle » proposée pour la séance libre).
    await pressed(page.getByRole('group', { name: 'Lieu de la séance libre' }), 'Salle');
    await pair(page).getByRole('button', { name: /^Démarrer · Maison/ }).click();
    await expect(page.getByTestId('chrono')).toBeVisible();
    let session = await activeSession(page);
    expect([session.location, session.fromPlan?.planId, session.performances.map((p) => p.variantId)]).toEqual(['maison', after[1]!.id, ['pompes', 'crunch-sol']]);
    await doExercise(exerciseCard(page, 'Pompes — Classiques'), 2, 'Bien');
    await page.clock.setFixedTime(new Date('2026-12-23T12:10:00'));
    await finish(page);

    // Celle de la maison est consommée seule ; bouton unique pour celle de la salle.
    await expect.poll(async () => (await readPlans(page)).map(ids)).toEqual([both[0], null]);
    await expect(pair(page)).toHaveCount(0);
    await expect(page.locator('.plan-summary .action-card-title')).toHaveText(['Ma séance prévue à la salle']);
    await expect(prepare(page)).toBeVisible();
    await page.getByRole('button', { name: 'Démarrer la séance prévue' }).click();
    session = await activeSession(page);
    expect([session.location, session.fromPlan?.planId]).toEqual([undefined, before[0]!.id]);
    await doExercise(exerciseCard(page, 'Chest press'), 3, 'Bien');
    await finish(page);
    await expect.poll(() => readPlans(page)).toEqual([null, null]);
    expect((await readSessions(page)).filter((s) => s.fromPlan)).toHaveLength(2);
    await expect(prepare(page)).toBeVisible();
  });

  test('383. « Démarrer · Salle » avant 10 h, annulée : les deux restent ; sauvegarde des deux, réimportée ; ancienne sauvegarde ; programme après les séances prévues ; lisible à 412, 360 et 320 px, texte à 115 %', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-23T08:00:00'));
    await page.goto('./');
    await writeSessions(page, HISTORY);
    const program = {
      id: 'prog', pastedAt: 1, updatedAt: 1,
      sessions: [{ id: 'dos', createdAt: 1, updatedAt: 1, title: 'Dos', items: [{ kind: 'exercise', variantId: 'shrugs' }], pasted: [{ kind: 'exercise', variantId: 'shrugs' }] }],
    };
    await writeMeta(page, [...PLANS, ['program', program]]);
    await reloadAfterWrites(page);

    // Le programme passe après : au lieu choisi, sa séance se choisit par sa puce, et reprend le bouton unique.
    await expect(pair(page).getByRole('button')).toHaveCount(2);
    await page.getByRole('group', { name: 'Lieu de la séance libre' }).getByRole('button', { name: 'Salle' }).click();
    const queue = page.getByRole('group', { name: 'Séance proposée' });
    await expect(queue.getByRole('button')).toHaveText(['Ma séance prévue', '1. Dos']);
    await queue.getByRole('button', { name: '1. Dos' }).click();
    await expect(pair(page)).toHaveCount(0);
    await expect(page.locator('[data-home-start]')).toHaveText('Démarrer la séanceSalle · Dos');
    await queue.getByRole('button', { name: 'Ma séance prévue' }).click();
    await expect(pair(page).getByRole('button')).toHaveCount(2);

    // Titres entiers dans leur bouton, 8 px entre les deux, même hauteur, rien ne dépasse.
    for (const [width, height, large] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.evaluate((on) => (document.documentElement.style.fontSize = on ? '115%' : ''), large);
      const m = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll('.start-pair button')];
        const boxes = buttons.map((b) => b.getBoundingClientRect());
        return {
          gap: boxes[1]!.left - boxes[0]!.right,
          sameLine: boxes[0]!.top === boxes[1]!.top && boxes[0]!.height === boxes[1]!.height,
          clipped: buttons.flatMap((b) => [b, ...b.children]).filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map((e) => e.textContent),
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      expect(m, `${width} px${large ? ', texte à 115 %' : ''}`).toEqual({ gap: 8, sameLine: true, clipped: [], overflow: 0 });
    }
    await page.evaluate(() => (document.documentElement.style.fontSize = ''));
    await page.setViewportSize({ width: 360, height: 800 });

    await pair(page).getByRole('button', { name: /^Démarrer · Salle/ }).click();
    const session = await activeSession(page);
    expect([session.location, session.fromPlan?.planId]).toEqual([undefined, 'midi']);
    await page.getByRole('button', { name: 'Actions : Séance' }).click();
    await page.getByRole('menuitem', { name: 'Annuler la séance' }).click();
    await page.getByRole('button', { name: 'Oui, annuler la séance' }).click();
    await expect(pair(page).getByRole('button')).toHaveCount(2);

    // Sauvegarde : les deux, réimportées dans une base sans séance prévue.
    await page.goto('./#/donnees');
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exporter mes données' }).click();
    await page.getByLabel('Fichier à importer').setInputFiles(await (await downloading).path());
    const backup = JSON.parse(await importedText(page)) as Record<string, unknown>;
    expect([backup.plan, backup.homePlan]).toEqual(PLANS.map(([, v]) => v));
    const importBackup = async (data: unknown) => {
      await writeMeta(page, [['plan', null], ['homePlan', null], ['program', null]]);
      await page.goto('./#/donnees');
      await reloadAfterWrites(page);
      await page.getByLabel('Notes de séance ou JSON').fill(JSON.stringify(data));
      await page.getByRole('button', { name: 'Analyser' }).click();
    };
    await importBackup(backup);
    await expect(page.getByTestId('plan-session-plan')).toHaveText(['Séance prévue à la salle à ajouter (3 exercices)', 'Séance prévue à la maison à ajouter (2 exercices)']);
    await page.getByRole('button', { name: 'Ajouter à mes données' }).click();
    await expect(page.getByText(/séances prévues ajoutées/)).toBeVisible();
    expect(await readPlans(page)).toEqual(PLANS.map(([, v]) => v));

    // Ancienne sauvegarde (une seule séance prévue, ici à la maison) : lue comme avant.
    const { homePlan, ...older } = backup;
    await importBackup({ ...older, plan: homePlan });
    await expect(page.getByTestId('plan-session-plan')).toHaveText(['Séance prévue à ajouter (2 exercices)']);
    await page.getByRole('button', { name: 'Ajouter à mes données' }).click();
    await expect(page.getByText(/séance prévue ajoutée/)).toBeVisible();
    await page.goto('./#/');
    await expect(page.getByRole('button', { name: /^Démarrer la séance prévue/ })).toHaveText('Démarrer la séance prévueMaison · Abdos · Pectoraux');
    await expect(page.locator('.plan-summary .action-card-title')).toHaveText(['Ma séance prévue à la maison']);
    await expect(pair(page)).toHaveCount(0);

    // Bouton unique, titre le plus long (trois groupes) : lieu et groupes entiers aux quatre tailles.
    await writeMeta(page, [['plan', { ...(PLANS[0]![1] as SessionPlan), location: 'maison' }]]);
    await reloadAfterWrites(page);
    await expect(page.locator('[data-home-start]')).toHaveText('Démarrer la séance prévueMaison · Pectoraux · Triceps · Jambes');
    for (const [width, height, large] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.evaluate((on) => (document.documentElement.style.fontSize = on ? '115%' : ''), large);
      const cut = await page.evaluate(() => {
        const button = document.querySelector('[data-home-start]')!;
        const clipped = [button, ...button.children].some((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1);
        return clipped || document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(cut, `${width} px${large ? ', texte à 115 %' : ''}`).toBe(false);
    }
  });

  test('384. Accueil le plus chargé avec deux séances prévues : les deux boutons à l’écran sans défiler', async ({ page }) => {
    await openLoaded(page, true, true);
    await writeMeta(page, [PLANS[1]!]);
    await reloadAfterWrites(page);
    await expect(pair(page).getByRole('button')).toHaveCount(2);
    for (const [width, height, large] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.evaluate((on) => (document.documentElement.style.fontSize = on ? '115%' : ''), large);
      const label = `${width} × ${height}${large ? ', texte à 115 %' : ''}`;
      await expect.poll(async () => (await layout(page)).startExcess, label).toBeLessThanOrEqual(0);
      const m = await layout(page);
      expect(m.overflow, label).toBe(0);
      expect(m.minHeight, label).toBeGreaterThanOrEqual(48);
      expect(m.closest, label).toBeGreaterThanOrEqual(8);
    }
  });
});
