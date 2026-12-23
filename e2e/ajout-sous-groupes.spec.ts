import { expect, test, type Page } from '@playwright/test';
import type { Session } from '../src/domain/types';
import { chooseGym, readExercises, reloadAfterWrites, waitForWrites, writeSessions } from './helpers';

// Lundi 16 novembre 2026 : 4 dernières semaines terminées, du 19 octobre au 15 novembre.
const NOW = new Date('2026-11-16T10:00:00');

function session(id: string, date: string, variantIds: string[], home = false): Session {
  const start = new Date(`${date}T18:00:00`).getTime();
  return {
    id, name: `Séance ${id}`, date, startedAt: start, endedAt: start + 3_600_000, createdAt: start, updatedAt: start, origin: 'app', state: 'done',
    ...(home ? { location: 'maison' as const } : {}),
    performances: variantIds.map((variantId) => ({ variantId, weightKg: 20, targetReps: 8, plannedSets: 3, reps: [8, 8, 8], feeling: 'bien' as const })),
  };
}

const SESSIONS = [
  session('s1', '2026-10-20', ['tirage-vertical']),
  session('s2', '2026-11-01', ['tirage-horizontal--prise-serree']),
  session('s3', '2026-11-03', ['rowing-haltere']),
  session('s0', '2026-11-04', ['dips-assistes']),
  session('s4', '2026-11-05', ['shrugs']),
  session('s5', '2026-11-12', ['tirage-horizontal']),
  session('m1', '2026-11-13', ['lombaires-banc'], true),
];

/** Les dips réglés par l'utilisateur dans l'appli : pectoraux en principal, triceps en secondaire. */
async function dipsInPecs(page: Page): Promise<void> {
  const dips = (await readExercises(page)).find((e) => e.id === 'dips-assistes')!;
  const changed = { ...dips, primaryGroup: 'pectoraux', secondaryGroups: ['triceps'] };
  await page.evaluate(
    (exercise) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('myfitapp');
        open.onsuccess = () => {
          const tx = open.result.transaction('exercises', 'readwrite');
          tx.objectStore('exercises').put(exercise);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        open.onerror = () => reject(open.error);
      }),
    changed,
  );
}

/** Sections de la liste d'ajout : intertitre, puis chaque entrée (variante, ou exercice à prises) et sa mention. */
function sections(page: Page): Promise<{ title: string; rows: [string, string][] }[]> {
  return page.locator('.pick-sub-section').evaluateAll((list) =>
    list.map((s) => ({
      title: s.querySelector('.pick-tier')?.textContent ?? '',
      rows: [...s.querySelectorAll('li.pick-item')].map((li) => [
        li.getAttribute('data-variant') ?? `prises:${li.getAttribute('data-exercise')}`,
        li.querySelector('.pick-when')?.textContent ?? '',
      ] as [string, string]),
    })),
  );
}

async function filter(page: Page, name: string): Promise<void> {
  await page.getByRole('group', { name: 'Filtrer par groupe musculaire' }).getByRole('button', { name }).click();
}

/** Rien ne dépasse ; chaque mention sur une ligne, en 13 px, dans sa ligne d'exercice. */
async function expectReadable(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const whens = await page.locator('.pick-when').evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      const li = e.closest('li')!.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return { text: e.textContent, size: cs.fontSize, oneLine: r.height <= parseFloat(cs.lineHeight) * 1.2 + 1, inside: r.left >= li.left && r.right <= li.right + 0.5 };
    }),
  );
  expect(whens.length).toBeGreaterThan(0);
  for (const w of whens) expect(w, w.text ?? '').toMatchObject({ size: '13px', oneLine: true, inside: true });
}

test.describe('Liste d’ajout par sous-groupe (version 1.58.0)', () => {
  test('350. Filtre de groupe : sections par sous-groupe, du moins au plus travaillé ; déjà faits du moins récent au plus récent (« il y a N j », chaque prise à sa date), puis « jamais fait » ; lieu de la séance ; « Tous » et recherche inchangés ; dips en pectoraux bas (360 × 800 px)', async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('./');
    await expect(page.getByRole('heading', { name: 'MyFitApp' })).toBeVisible();
    await writeSessions(page, SESSIONS);
    await dipsInPecs(page);
    await reloadAfterWrites(page);

    await chooseGym(page);

    await page.getByRole('button', { name: 'Démarrer une séance', exact: true }).click();
    await page.getByRole('link', { name: 'Ajouter un exercice' }).click();
    // Sans filtre : l'ordre d'avant (pas de favori ici : « Récents », puis « Tous les exercices »).
    await expect(page.locator('.pick-tier')).toHaveText(['Récents', 'Tous les exercices']);
    await expect(page.locator('.pick-sub-section')).toHaveCount(0);

    // Dos : lombaires 3 (maison comprise), largeur 4,5, épaisseur 10,5.
    await filter(page, 'Dos');
    await expect(page.locator('.pick-sub-note')).toHaveText('Du moins travaillé au plus travaillé, 4 dernières semaines terminées.');
    await expect(page.locator('.pick-tier')).toHaveText(['Lombaires · 3 séries', 'Largeur · 4,5 séries', 'Épaisseur · 10,5 séries']);
    const dos = await sections(page);
    // Le banc à lombaires, fait seulement à la maison.
    expect(dos[0]!.rows).toEqual([['lombaires-banc', 'jamais fait à la salle']]);
    // Le moins récent en haut ; puis les jamais faits (prises du tirage vertical regroupées).
    expect(dos[1]!.rows).toEqual([
      ['tirage-vertical', 'il y a 27 j'],
      ['rowing-haltere', 'il y a 13 j'],
      ['pull-over-poulie', 'jamais fait'],
      ['prises:tirage-vertical', 'jamais fait'],
      ['tractions-assistees', 'jamais fait'],
    ]);
    // Épaisseur (version 1.59.0) : chaque prise faite du tirage horizontal sur sa ligne, à sa date (la serrée, 15 j, en
    // haut ; la moyenne, 4 j, après les shrugs) ; puis les jamais faits (la prise très large seule).
    expect(dos[2]!.rows.slice(0, 5)).toEqual([
      ['tirage-horizontal--prise-serree', 'il y a 15 j'],
      ['shrugs', 'il y a 11 j'],
      ['tirage-horizontal', 'il y a 4 j'],
      ['rowing-barre', 'jamais fait'],
      ['tirage-horizontal--prise-tres-large', 'jamais fait'],
    ]);
    // Chaque exercice-variante du dos une seule fois.
    const all = await page.locator('.pick-sub-section').locator('li.pick-item[data-variant], button.grip-chip[data-variant]').evaluateAll((els) => els.map((e) => e.getAttribute('data-variant')));
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(15);
    await expectReadable(page);
    // Intertitres discrets (13 px), pas des titres de section.
    expect(await page.locator('.pick-tier').first().evaluate((e) => getComputedStyle(e).fontSize)).toBe('13px');
    await expect(page.locator('.section-title')).toHaveCount(0);

    // Pectoraux : les dips, réglés en pectoraux, dans « Bas » (pectoraux bas 3 séries sur 4 semaines).
    await filter(page, 'Pectoraux');
    await expect(page.locator('.pick-tier')).toHaveText(['Haut · 0 série', 'Milieu · 0 série', 'Bas · 3 séries']);
    expect((await sections(page))[2]!.rows).toEqual([['dips-assistes', 'il y a 12 j'], ['ecarte-poulie', 'jamais fait'], ['pompes--mains-surelevees', 'jamais fait']]);
    await expectReadable(page);

    // Recherche : rien ne change (une seule liste, sans sections).
    await page.getByRole('searchbox', { name: 'Rechercher un exercice' }).fill('tirage');
    await expect(page.getByRole('list', { name: 'Résultats' })).toBeVisible();
    await expect(page.locator('.pick-sub-section')).toHaveCount(0);
    await page.getByRole('searchbox', { name: 'Rechercher un exercice' }).fill('');

    // Un appui ajoute l'exercice.
    await filter(page, 'Dos');
    await page.locator('li.pick-item[data-variant="rowing-haltere"] .pick-button').click();
    await expect(page.locator('article[aria-label="Rowing haltère"]')).toBeVisible();
    await waitForWrites(page);

    // À la maison : le banc à lombaires fait (3 j), les exercices de la salle « jamais fait à la maison ».
    await page.getByRole('button', { name: 'Actions : Séance' }).click();
    await page.getByRole('menuitem', { name: 'Passer à la maison' }).click();
    await expect(page.locator('.session-title .muted')).toHaveText(/^Maison\b/);
    await page.getByRole('link', { name: 'Ajouter un exercice' }).click();
    await expect(page.getByRole('group', { name: 'Filtrer par groupe musculaire' }).getByRole('button', { name: 'Dos' })).toHaveAttribute('aria-pressed', 'true');
    const home = await sections(page);
    expect(home[0]!.rows).toEqual([['lombaires-banc', 'il y a 3 j']]);
    expect(home[1]!.rows[0]).toEqual(['pull-over-poulie', 'jamais fait']);
    expect(home[1]!.rows).toContainEqual(['prises:tirage-vertical', 'jamais fait à la maison']);
    expect(home[1]!.rows).toContainEqual(['rowing-haltere', 'jamais fait à la maison']);
    await expectReadable(page);
    // « Tous » : l'ordre d'avant.
    await filter(page, 'Tous');
    await expect(page.locator('.pick-sub-section')).toHaveCount(0);
    await expect(page.locator('.pick-tier')).toHaveText(['Récents', 'Tous les exercices']);
  });
});
