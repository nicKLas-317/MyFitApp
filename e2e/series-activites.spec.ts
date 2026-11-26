import { expect, test, type Page } from '@playwright/test';
import type { Session } from '../src/domain/types';
import { reloadAfterWrites, writeSessions } from './helpers';

// Jeudi 26 novembre 2026 : semaines du 2, du 9 et du 16 terminées, semaine du 23 en cours.
const NOW = new Date('2026-11-26T10:00:00');
const iso = (d: number) => `2026-11-${String(d).padStart(2, '0')}`;

function session(day: number, perfs: [string, number][], tapis = 0): Session {
  const start = new Date(`${iso(day)}T18:00:00`).getTime();
  return {
    id: `s${day}`, name: `Séance du ${day} novembre 2026 — 18 h 00`, date: iso(day), startedAt: start, endedAt: start + 3_600_000, createdAt: start, updatedAt: start,
    origin: 'app', state: 'done',
    performances: perfs.map(([variantId, sets]) => ({ variantId, weightKg: 40, targetReps: 10, plannedSets: sets, reps: Array<number>(sets).fill(10), feeling: 'bien' as const })),
    ...(tapis > 0 ? { cardio: [{ id: `c${day}`, machineId: 'tapis', machine: 'Tapis de marche', minutes: tapis, incline: 'neutre' as const }] } : {}),
  };
}

const badminton = (day: number) => ({
  id: `act-badminton-${iso(day)}`, habitId: 'badminton', date: iso(day), name: 'Badminton', start: '21:00', end: '22:30', groups: ['jambes', 'epaules'], status: 'done', answeredAt: 0,
});

function writeActivities(page: Page, activities: object[]): Promise<void> {
  return page.evaluate(
    (list) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('myfitapp');
        open.onsuccess = () => {
          const tx = open.result.transaction('meta', 'readwrite');
          tx.objectStore('meta').put(list, 'activities');
          tx.oncomplete = () => (open.result.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
    activities,
  );
}

const setsSection = (page: Page) => page.getByRole('region', { name: 'Séries par semaine' });
const chart = (page: Page) => setsSection(page).getByTestId('chart-sets');

test.describe('Séries par semaine : activités et cardio (version 1.60.0)', () => {
  test('353. Jambes : 6 séries + badminton 3 = 9 au-dessus de la barre, comme le récapitulatif et le bilan ; part hachurée, légende, moyenne sur le même total ; rien ne dépasse', async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto('./');
    await writeSessions(page, [
      session(3, [['leg-extension', 3]]),
      session(10, [['leg-extension', 3]]),
      session(17, [['leg-extension', 3]], 50),
      session(24, [['leg-extension', 3], ['presse-a-cuisses', 3]]),
    ]);
    await writeActivities(page, [badminton(9), badminton(23)]);
    await reloadAfterWrites(page);

    // Récapitulatif : 9 séries.
    await expect(page.locator('[data-group="jambes"]').first()).toContainText('Jambes (9 séries · badminton)');
    // Bilan de la semaine en cours : 9 séries.
    await page.goto('./#/bilan-periode');
    await expect(page.locator('[data-testid="group-row"][data-group="jambes"] [data-testid="group-sets"]')).toHaveText('9 séries');

    // Par groupe musculaire, jambes : 4 barres ; la semaine en cours, 6 en plein et 3 hachurées, total 9.
    await page.goto('./#/bilan-groupes/jambes');
    await expect(chart(page)).toHaveAttribute('data-bars', '4');
    const bars = await chart(page).locator('g[data-main]').evaluateAll((gs) => gs.map((g) => [g.getAttribute('data-main'), g.getAttribute('data-extra'), g.getAttribute('data-other')]));
    expect(bars).toEqual([['3', '0', '0'], ['3', '0', '3'], ['3', '0', '3'], ['6', '0', '3']]);
    expect(await chart(page).locator('[data-total]').allTextContents()).toEqual(['3', '6', '6', '9']);
    // Moyenne des semaines terminées sur le même total : (3 + 6 + 6) ÷ 3 = 5.
    await expect(chart(page)).toHaveAttribute('data-average', '5.00');
    // Part hachurée : motif de la couleur du groupe, contour plein, empilée au-dessus du direct.
    const other = await chart(page).locator('g[data-current] rect.bar-other').evaluate((r) => {
      const svg = r.closest('svg')!;
      const id = r.getAttribute('fill')!.match(/url\(#(.+)\)/)![1]!;
      const stripe = svg.querySelector(`pattern[id="${id}"] rect`)!;
      const main = r.parentElement!.querySelector('rect.bar-main')!.getBoundingClientRect();
      const box = r.getBoundingClientRect();
      return { stroke: getComputedStyle(r).stroke, stripe: getComputedStyle(stripe).fill, group: getComputedStyle(svg.closest('[data-group-color]')!).getPropertyValue('--group-color').trim(), above: box.bottom <= main.top + 1 };
    });
    expect(other.above).toBe(true);
    expect(other.stroke).toBe(other.stripe);
    expect(other.stripe).not.toBe('none');
    // Légende et lecteur d'écran.
    const legend = setsSection(page).getByTestId('sets-legend');
    await expect(legend).toHaveText('Plein\u00a0: direct\u00a0· Clair\u00a0: indirect (÷\u00a02)\u00a0· Hachuré\u00a0: activités et cardio');
    await expect(chart(page)).toHaveAttribute('aria-label', /semaine du 23 nov\. 9 \(en cours\)\. Moyenne : 5, semaine en cours exclue\..*en hachuré, les activités et le cardio des jambes/);
    for (const width of [412, 360, 320]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width}px`).toBe(true);
      const { height, line } = await legend.evaluate((el) => ({ height: el.getBoundingClientRect().height, line: parseFloat(getComputedStyle(el).lineHeight) }));
      // Deux lignes au plus à 412 et 360 px (règle de la légende, test 283) ; trois à 320 px.
      expect(height, `${width}px`).toBeLessThan(line * (width === 320 ? 3.5 : 2.5));
    }
    // Pectoraux, sans activité ni cardio : légende d'avant, aucune part hachurée.
    await page.goto('./#/bilan-groupes/pectoraux');
    await expect(setsSection(page).getByTestId('sets-legend').or(setsSection(page).getByTestId('sets-not-enough'))).toBeVisible();
    await expect(page.locator('rect.bar-other')).toHaveCount(0);
  });
});
