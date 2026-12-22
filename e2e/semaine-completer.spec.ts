import { expect, test, type Page } from '@playwright/test';
import type { Session, SessionPlan } from '../src/domain/types';
import { CURRENT_WEEK, weekHistory, WEEK_NOW } from '../src/plan/__tests__/completer-simulation';
import { exerciseCard, readSessions, reloadAfterWrites, tabBar, writeSessions } from './helpers';

/** Taille de police Android agrandie (simulation) : tout le texte à 115 %. */
async function largeText(page: Page): Promise<() => Promise<void>> {
  const style = await page.addStyleTag({ content: ':root { font-size: calc(17px * 1.15) !important; }' });
  return () => style.evaluate((el) => (el as Element).remove());
}

/** Données simulées (semaine du 9 nov., jusqu'au mercredi), l'horloge au `now` donné, sans séance prévue. */
async function open(page: Page, sessions: Session[] = weekHistory(), now = WEEK_NOW): Promise<void> {
  await page.clock.setFixedTime(new Date(now));
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'MyFitApp' })).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('myfitapp');
        open.onsuccess = () => {
          const tx = open.result.transaction(['sessions', 'meta'], 'readwrite');
          tx.objectStore('sessions').clear();
          tx.objectStore('meta').delete('plan');
          tx.oncomplete = () => (open.result.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await writeSessions(page, sessions);
  await reloadAfterWrites(page);
  await expect(page.getByTestId('weekly-recap')).toBeVisible();
}

function readPlan(page: Page): Promise<SessionPlan | null> {
  return page.evaluate(
    () =>
      new Promise<SessionPlan | null>((resolve, reject) => {
        const open = indexedDB.open('myfitapp');
        open.onsuccess = () => {
          const req = open.result.transaction('meta').objectStore('meta').get('plan');
          req.onsuccess = () => (open.result.close(), resolve((req.result as SessionPlan | undefined) ?? null));
          req.onerror = () => reject(req.error);
        };
      }),
  );
}

async function writePlan(page: Page, plan: SessionPlan): Promise<void> {
  await page.evaluate(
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
  await page.goto('./');
  await reloadAfterWrites(page);
  await expect(page.getByTestId('weekly-recap')).toBeVisible();
}

const line = (page: Page) => page.getByTestId('week-suggestion');
const pills = (page: Page) => line(page).locator('.group-pill');
const items = (page: Page) => page.getByRole('list', { name: 'Séance proposée' }).getByRole('listitem');
const planItems = (plan: SessionPlan | null) => plan?.items.map((i) => (i.kind === 'cardio' ? `cardio:${i.block.machine}:${i.block.minutes}` : i.variantId));
const SUGGESTED = ['cardio:Tapis de marche:10', 'leg-extension', 'presse-a-cuisses', 'elevations-laterales', 'extension-triceps-poulie', 'curl-biceps-halteres'];
const MINE: SessionPlan = { id: 'mon-plan', createdAt: WEEK_NOW - 3_600_000, updatedAt: WEEK_NOW - 3_600_000, items: [{ kind: 'exercise', variantId: 'pec-deck' }] };

/** Géométrie : débordement, éléments tactiles (hauteur, écart), cartes dans l'écran. */
function layout(page: Page) {
  return page.evaluate(() => {
    const taps = [...document.querySelectorAll('main a, main button')].filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => e.getBoundingClientRect());
    let closest = Infinity;
    for (let i = 0; i < taps.length; i++)
      for (let j = i + 1; j < taps.length; j++) {
        const a = taps[i]!;
        const b = taps[j]!;
        const dx = Math.max(0, b.left - a.right, a.left - b.right);
        const dy = Math.max(0, b.top - a.bottom, a.top - b.bottom);
        closest = Math.min(closest, Math.max(dx, dy));
      }
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      minHeight: Math.min(...taps.map((r) => r.height)),
      closest,
      outside: [...document.querySelectorAll('main .card')].filter((c) => c.getBoundingClientRect().right > window.innerWidth).length,
    };
  });
}

test.describe('Séance pour compléter la semaine', () => {
  test('294. Carte avec ses groupes en pastilles au-dessus de « Préparer ma prochaine séance » ; écran avec l’échauffement, les exercices et la cible du moteur (objectif en séries, version 1.45.0) ; « En faire ma séance prévue », « Remplacer ma séance prévue » ; « Démarrer cette séance » sans toucher à la séance prévue ; recalculée après la séance ; rien le lundi avant une séance à la salle', async ({ page }) => {
    // Jeudi 12 nov., 9 h, en séries (version 1.45.0) : pectoraux 9 et dos 3 (travaillés hier), épaules, triceps,
    // jambes 6, biceps 4,5 ; objectif 10.
    await open(page);
    // Carte cliquable (version 1.40.0 ; ligne discrète en 1.39.0) : titre, « D’ici dimanche · 5 exercices » (1.40.1), groupes
    // en pastilles de leur couleur ; juste au-dessus de « Préparer ma prochaine séance » et « + Activité ».
    await expect(line(page).locator('.action-card-title')).toHaveText('Séance pour compléter la semaine');
    await expect(line(page).locator('.action-card-sub')).toHaveText('D’ici dimanche · 5\u00a0exercices');
    await expect(pills(page)).toHaveText(['Jambes', 'Épaules', 'Triceps', 'Biceps']);
    const colors = await pills(page).evaluateAll((els) =>
      els.map((el) => {
        const probe = document.createElement('span');
        probe.style.color = getComputedStyle(el).getPropertyValue('--group-color');
        document.body.appendChild(probe);
        const expected = getComputedStyle(probe).color;
        probe.remove();
        return { background: getComputedStyle(el).backgroundColor, expected, size: getComputedStyle(el).fontSize };
      }),
    );
    for (const c of colors) expect(c).toEqual({ background: c.expected, expected: c.expected, size: '13px' });
    expect(new Set(colors.map((c) => c.background)).size).toBe(4);
    expect(await line(page).evaluate((el) => el.nextElementSibling?.querySelector('.prepare-plan') !== null)).toBe(true);
    expect((await line(page).boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await expect(page.getByRole('button', { name: 'Démarrer une séance' })).toBeInViewport();
    // Cadre neutre : seules les pastilles portent la couleur des groupes.
    expect(await line(page).evaluate((el) => el.closest('[data-group-color]') ?? el.querySelector('[data-group-color]'))).toBeNull();

    // L'écran : onglet Séance, l'échauffement, puis les exercices dans l'ordre, chacun à la couleur de son groupe, avec
    // la charge et la cible du moteur.
    await line(page).click();
    await expect(page).toHaveURL(/#\/seance-prevue\/suggestion$/);
    await expect(page.getByRole('heading', { name: 'Compléter la semaine' })).toBeVisible();
    await expect(tabBar(page).getByRole('link', { name: /^Séance/ })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByText('À faire d’ici dimanche, à la salle : les groupes de ton récapitulatif encore sous 10\u00a0séries cette semaine.')).toBeVisible();
    // Les jambes (6 + 3 = 9) ont un 2ᵉ exercice, la presse ; les autres groupes n'en ont pas d'autre déjà fait.
    await expect(items(page)).toHaveText([
      'Échauffement · Tapis de marche · inclinaison neutre · 10 min',
      /^Leg extension3 × 11 à 40 kg/,
      /^Presse à cuisses3 × 11 à 40 kg/,
      /^Élévations latérales haltères3 × 11 à 8 kg \/ haltère/,
      /^Extension triceps poulie — Corde3 × 11 à 40 kg/,
      /^Curl biceps haltères3 × 11 à 10 kg \/ haltère/,
    ]);
    await expect(items(page).nth(1).getByTestId('progress-marker')).toHaveText('↑ +1 rép.');
    expect(await items(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-group-color')))).toEqual([null, 'jambes', 'jambes', 'epaules', 'triceps', 'biceps']);
    await expect(page.getByTestId('suggest-notes')).toHaveText(
      'Avec cette séance, à l’objectif : Jambes.Encore sous l’objectif : Pectoraux, Dos, Épaules, Biceps, Triceps.Pas cette fois (séance à la salle hier) : Pectoraux, Dos.',
    );
    for (const [width, scale] of [[412, 1], [360, 1], [320, 1], [360, 1.15]] as const) {
      await page.setViewportSize({ width, height: 800 });
      const restore = scale > 1 ? await largeText(page) : null;
      const geometry = await layout(page);
      expect(geometry, `écran à ${width} px`).toMatchObject({ overflow: 0, outside: 0 });
      expect(geometry.minHeight).toBeGreaterThanOrEqual(48);
      expect(geometry.closest).toBeGreaterThanOrEqual(8);
      await restore?.();
    }
    await page.setViewportSize({ width: 412, height: 915 });

    // « En faire ma séance prévue » (aucun plan) : copiée dans le plan, modifiable ; sur l'accueil, la séance prévue,
    // et plus de ligne (le plan la reprend).
    await page.getByRole('button', { name: 'En faire ma séance prévue' }).click();
    await expect(page).toHaveURL(/#\/seance-prevue$/);
    await expect(page.getByRole('list', { name: 'Exercices et cardio prévus' }).getByRole('listitem')).toHaveCount(6);
    expect(planItems(await readPlan(page))).toEqual(SUGGESTED);
    await page.goto('./');
    // Jeudi 9 h : « Maison » proposée d'office (version 1.67.1) ; la séance prévue (à la salle) est proposée à la salle.
    await page.getByRole('group', { name: 'Lieu de la séance libre' }).getByRole('button', { name: 'Salle' }).click();
    await expect(page.getByRole('button', { name: 'Démarrer la séance prévue' })).toBeVisible();
    await expect(line(page)).toHaveCount(0);

    // Une séance prévue préparée à la main : la ligne s'affiche à côté (sous son résumé), « Remplacer ma séance
    // prévue » demande confirmation ; « Non » la garde, « Oui, remplacer » la remplace.
    await writePlan(page, MINE);
    await expect(page.getByTestId('plan-summary')).toHaveText('Pec deck');
    expect(await line(page).evaluate((el) => el.previousElementSibling?.classList.contains('plan-summary'))).toBe(true);
    await line(page).click();
    await page.getByRole('button', { name: 'Remplacer ma séance prévue' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Remplacer ta séance prévue ?' });
    await expect(confirm).toContainText('Remplacer ta séance prévue par cette séance ?');
    await confirm.getByRole('button', { name: 'Non' }).click();
    expect((await readPlan(page))?.id).toBe('mon-plan');
    await page.getByRole('button', { name: 'Remplacer ma séance prévue' }).click();
    await confirm.getByRole('button', { name: 'Oui, remplacer' }).click();
    await expect(page).toHaveURL(/#\/seance-prevue$/);
    const replaced = await readPlan(page);
    expect(replaced?.id).not.toBe('mon-plan');
    expect(planItems(replaced)).toEqual(SUGGESTED);

    // « Démarrer cette séance » avec une séance prévue : déroulée comme une séance prévue (échauffement en tête, ouvert
    // en premier), la séance prévue n'est ni remplacée ni consommée.
    await writePlan(page, MINE);
    await line(page).click();
    await page.getByRole('button', { name: 'Démarrer cette séance' }).click();
    await expect(page.getByTestId('chrono')).toBeVisible();
    await expect(page.locator('.cards > *')).toHaveText([
      /^Prévu Tapis de marche · inclinaison neutre · 10 min/, /^Leg extension/, /^Presse à cuisses/, /^Élévations latérales haltères/, /^Extension triceps poulie/, /^Curl biceps haltères/,
    ]);
    await page.getByRole('button', { name: 'Valider le cardio prévu : Tapis de marche · inclinaison neutre · 10 min' }).click();
    const legs = exerciseCard(page, 'Leg extension');
    await expect(legs).toHaveClass(/open/);
    await legs.getByRole('button', { name: 'Valider les 3 séries' }).click();
    await legs.getByRole('button', { name: 'Bien', exact: true }).click();
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await page.getByRole('button', { name: 'Oui, terminer' }).click();
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible();
    const done = (await readSessions(page)).find((s) => s.date === '2026-11-12')!;
    expect(done.fromPlan?.planId).not.toBe('mon-plan');
    expect(done.performances.map((p) => p.variantId)).toEqual(['leg-extension']);
    expect(done.cardio).toMatchObject([{ machine: 'Tapis de marche', minutes: 10 }]);
    expect((await readPlan(page))?.id).toBe('mon-plan');
    await page.getByRole('button', { name: 'Retour à l’accueil' }).click();
    await page.getByRole('group', { name: 'Lieu de la séance libre' }).getByRole('button', { name: 'Salle' }).click();
    // Recalculée après la séance (pour demain, toujours « D’ici dimanche ») : les jambes, travaillées aujourd'hui, sont
    // écartées ; un exercice pour chaque autre groupe, un 2ᵉ tirage pour le dos : 6 exercices.
    await expect(page.getByRole('button', { name: 'Démarrer la séance prévue' })).toBeVisible();
    await expect(line(page).locator('.action-card-sub')).toHaveText('D’ici dimanche · 6\u00a0exercices');
    await expect(pills(page)).toHaveText(['Pectoraux', 'Dos', 'Épaules', 'Triceps', 'Biceps']);
    await line(page).click();
    await expect(page.getByText('À faire d’ici dimanche, à la salle', { exact: false })).toBeVisible();
    await expect(page.getByTestId('suggest-notes')).toHaveText(
      'Avec cette séance, à l’objectif : Pectoraux, Épaules, Biceps, Triceps.Encore sous l’objectif : Dos, Jambes.Pas cette fois (séance à la salle aujourd’hui) : Jambes.',
    );

    // Groupe complété par un groupe secondaire (version 1.45.0) : biceps à 9 (curls à la salle et à la maison), il lui
    // manque 1 série, au plus la moitié des 3 séries du tirage proposé.
    await open(page, weekHistory([
      CURRENT_WEEK[0]!,
      { date: '2026-11-10', variants: ['presse-a-cuisses', 'curl-biceps-halteres'] },
      { date: '2026-11-11', hour: 8, variants: ['curl-biceps-halteres', 'curl-biceps-poulie-corde'], home: true },
    ]));
    await line(page).click();
    await expect(page.getByTestId('suggest-notes')).toContainText('Biceps : complété par Tirage horizontal machine (appui pectoral) — Prise moyenne (groupe secondaire).');
    await expect(items(page)).toHaveCount(7);

    // Lundi matin, avant une séance à la salle : rien.
    await open(page, weekHistory([]), new Date(2026, 10, 9, 9).getTime());
    await expect(page.getByRole('button', { name: 'Démarrer une séance' })).toBeVisible();
    await expect(line(page)).toHaveCount(0);

    // Dimanche matin, sans séance ce jour-là (version 1.40.1) : « Aujourd’hui » sur la carte et dans l'introduction.
    await open(page, weekHistory(), new Date(2026, 10, 15, 9).getTime());
    await expect(line(page).locator('.action-card-sub')).toHaveText(/^Aujourd’hui · \d+ exercices?$/);
    await line(page).click();
    await expect(page.getByText('À faire aujourd’hui, à la salle : les groupes de ton récapitulatif encore sous 10\u00a0séries cette semaine.')).toBeVisible();
  });
});
