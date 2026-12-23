import { expect, test, type Page } from '@playwright/test';
import type { Performance, ProgramSession, Session, SessionPlan, WeekProgram } from '../src/domain/types';
import { activeSession, reloadAfterWrites, writeSessions } from './helpers';

const ts = (iso: string) => new Date(iso).getTime();
const perf = (variantId: string, weightKg: number, reps: number): Performance => ({
  variantId, weightKg, targetReps: reps, plannedSets: 3, reps: [reps, reps, reps], feeling: 'bien',
});
const ps = (id: string, title: string, variantId: string, extra: Partial<ProgramSession> = {}): ProgramSession => ({
  id, title, createdAt: ts('2026-12-21T08:00:00'), updatedAt: ts('2026-12-21T08:00:00'),
  items: [{ kind: 'exercise', variantId }], pasted: [{ kind: 'exercise', variantId }], ...extra,
});
const PROGRAM: WeekProgram = {
  id: 'prog', title: 'semaine du 21 déc.', pastedAt: ts('2026-12-21T08:00:00'), updatedAt: ts('2026-12-21T08:00:00'),
  sessions: [
    ps('haut', 'Pectoraux', 'pec-deck'),
    ps('abdos', 'Abdos', 'crunch-sol', { location: 'maison' }),
    ps('jambes', 'Jambes', 'leg-curl', { notAfter: ['badminton'] }),
    ps('dos', 'Dos', 'tirage-vertical'),
  ],
};
/** La séance « haut » faite lundi matin à la salle, depuis le programme. */
const HAUT: Session = {
  id: 'lundi', name: 'Séance du 21 décembre 2026 — 8 h 00', date: '2026-12-21', startedAt: ts('2026-12-21T08:00:00'), endedAt: ts('2026-12-21T08:45:00'),
  createdAt: ts('2026-12-21T08:00:00'), updatedAt: ts('2026-12-21T08:45:00'), origin: 'app', state: 'done',
  performances: [perf('pec-deck', 30, 9), perf('leg-curl', 30, 10), perf('tirage-vertical', 40, 10)], fromPlan: { planId: 'haut', variantIds: ['pec-deck'] },
};

/** Une séance de la semaine d'avant : des exercices d'épaules, de biceps et de triceps à proposer pour compléter la semaine. */
const AVANT: Session = {
  ...HAUT, id: 'avant', name: 'Séance du 15 décembre 2026 — 8 h 00', date: '2026-12-15', startedAt: ts('2026-12-15T08:00:00'), endedAt: ts('2026-12-15T08:45:00'),
  createdAt: ts('2026-12-15T08:00:00'), updatedAt: ts('2026-12-15T08:45:00'),
  performances: [perf('elevations-laterales', 8, 10), perf('curl-biceps-halteres', 10, 10), perf('extension-triceps-poulie', 20, 10)], fromPlan: undefined,
};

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

const start = (page: Page) => page.locator('[data-home-start]');
const chips = (page: Page) => page.getByRole('group', { name: 'Séance proposée' }).getByRole('button');

test.describe('Programme de la semaine sur l’accueil (version 1.65.0)', () => {
  test('372. Séance proposée par lieu et par priorité, badminton d’hier (sans réponse, puis « Non »), puces, carte, séance prévue en tête, tout écarté, suggestion masquée', async ({ page }) => {
    // Mardi 22 décembre, 10 h : la question du badminton de lundi soir est encore sans réponse.
    await page.clock.setFixedTime(new Date('2026-12-22T10:00:00'));
    await page.goto('./');
    await writeSessions(page, [AVANT, HAUT]);
    await writeMeta(page, [['program', PROGRAM]]);
    await reloadAfterWrites(page);

    // À la salle : « Jambes » écartée (badminton d'hier, sans réponse : compté comme fait), « Dos » proposée.
    await expect(start(page)).toHaveText('Démarrer la séanceSalle · Dos');
    await expect(chips(page)).toHaveText(['3. Jambes · après badminton', '4. Dos']);
    await expect(chips(page).nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Jambes passée : pas le lendemain du badminton.')).toBeVisible();
    await expect(page.getByTestId('program-proposed')).toHaveText('Tirage vertical — Prise moyenne');
    await expect(page.getByTestId('program-summary')).toHaveText('1 faite sur 4');
    // Séance pour compléter la semaine : masquée tant que le programme a des séances non faites.
    await expect(page.getByRole('button', { name: /^Séance pour compléter la semaine/ })).toHaveCount(0);
    // « Démarrer » toujours au-dessus de la barre d'onglets.
    const tabs = (await page.getByRole('navigation', { name: 'Onglets' }).boundingBox())!;
    const box = (await start(page).boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(tabs.y);

    // « Non » au badminton : « Jambes » de nouveau proposée.
    await page.getByRole('group', { name: /^Badminton/ }).getByRole('button', { name: 'Non' }).click();
    await expect(start(page)).toHaveText('Démarrer la séanceSalle · Jambes');
    await expect(chips(page)).toHaveText(['3. Jambes', '4. Dos']);
    await expect(page.getByText(/passée : pas le lendemain/)).toHaveCount(0);

    // À la maison : la séance de la maison.
    await page.getByRole('group', { name: 'Lieu de la séance libre' }).getByRole('button', { name: 'Maison' }).click();
    await expect(start(page)).toHaveText('Démarrer la séanceMaison · Abdos');
    await expect(page.getByRole('group', { name: 'Séance proposée' })).toHaveCount(0);
    await page.getByRole('group', { name: 'Lieu de la séance libre' }).getByRole('button', { name: 'Salle' }).click();

    // Une autre séance choisie dans les puces, puis démarrée en un appui.
    await chips(page).nth(1).click();
    await expect(start(page)).toHaveText('Démarrer la séanceSalle · Dos');
    await start(page).click();
    const session = await activeSession(page);
    expect(session.fromPlan?.planId).toBe('dos');
    expect(session.location).toBeUndefined();
    await page.getByRole('button', { name: 'Actions : Séance' }).click();
    await page.getByRole('menuitem', { name: 'Annuler la séance' }).click();
    await page.getByRole('button', { name: 'Oui, annuler la séance' }).click();

    // Après relance, l'autre séance choisie est oubliée ; la séance prévue de ce lieu passe en tête.
    const plan: SessionPlan = { id: 'plan', createdAt: ts('2026-12-20T09:00:00'), updatedAt: ts('2026-12-20T09:00:00'), items: [{ kind: 'exercise', variantId: 'chest-press' }] };
    await writeMeta(page, [['plan', plan]]);
    await reloadAfterWrites(page);
    await expect(start(page)).toHaveText('Démarrer la séance prévueSalle · Pectoraux');
    await expect(chips(page)).toHaveText(['Ma séance prévue', '3. Jambes', '4. Dos']);
    await expect(page.getByTestId('plan-summary')).toHaveText('Chest press');

    // Toutes écartées : séance libre, les puces permettent de la choisir quand même.
    await writeMeta(page, [
      ['plan', null],
      ['program', { ...PROGRAM, sessions: [PROGRAM.sessions[0], PROGRAM.sessions[2]] }],
      ['activities', [{ id: 'act-badminton-2026-12-21', habitId: 'badminton', date: '2026-12-21', name: 'Badminton', start: '21:00', end: '22:30', groups: ['jambes', 'epaules'], status: 'done', answeredAt: ts('2026-12-21T23:00:00') }]],
    ]);
    await reloadAfterWrites(page);
    await expect(start(page)).toHaveText('Démarrer une séance');
    await expect(page.getByText('Séances à la salle :')).toBeVisible();
    await expect(chips(page)).toHaveText(['2. Jambes · après badminton']);
    await chips(page).first().click();
    await expect(start(page)).toHaveText('Démarrer la séanceSalle · Jambes');

    // Programme entièrement fait : la séance pour compléter la semaine revient.
    await writeMeta(page, [['program', { ...PROGRAM, sessions: [PROGRAM.sessions[0]] }]]);
    await reloadAfterWrites(page);
    await expect(page.getByTestId('program-summary')).toHaveText('Programme terminé');
    await expect(start(page)).toHaveText('Démarrer une séance');
    await expect(page.getByRole('button', { name: /^Séance pour compléter la semaine/ })).toBeVisible();

    // Titre long, à 320 px : la seconde ligne est tronquée, « Démarrer » garde ses 88 px.
    const long = ps('long', 'Pectoraux, triceps, épaules et un peu de dos', 'pec-deck');
    await writeMeta(page, [['program', { ...PROGRAM, sessions: [long] }]]);
    await page.setViewportSize({ width: 320, height: 711 });
    await reloadAfterWrites(page);
    await expect(start(page)).toHaveText('Démarrer la séanceSalle · Pectoraux, triceps, épaules et un peu de dos');
    expect((await start(page).boundingBox())!.height).toBeLessThan(89);
  });
});
