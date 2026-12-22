import { expect, test, type Page } from '@playwright/test';
import type { Performance, Session } from '../src/domain/types';
import { doExercise, exerciseCard, finishSheet, reloadAfterWrites, writeSessions } from './helpers';

type Shared = { name: string; text: string };

/** Partage natif simulé (Web Share API avec fichier) : le fichier partagé est relevé. */
async function mockShare(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { shared: { name: string; text: string }[] };
    w.shared = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: (data: { files?: File[] }) => (data.files?.length ?? 0) > 0 });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: { files: File[] }) => {
        const file = data.files[0]!;
        w.shared.push({ name: file.name, text: await file.text() });
      },
    });
  });
}
const shared = (page: Page) => page.evaluate(() => (window as unknown as { shared: Shared[] }).shared);

const perf = (variantId: string, weightKg: number, reps: number): Performance => ({
  variantId, weightKg, targetReps: reps, plannedSets: 3, reps: [reps, reps, reps], feeling: 'bien',
});
function done(id: string, day: string, performances: Performance[], home = false): Session {
  const start = new Date(`${day}T18:00:00`).getTime();
  return {
    id, name: `Séance du ${Number(day.slice(8))} décembre 2026 — 18 h 00`, date: day, startedAt: start, endedAt: start + 45 * 60_000,
    createdAt: start, updatedAt: start, origin: 'app', state: 'done', performances, ...(home ? { location: 'maison' as const } : {}),
  };
}

const TEXT = `\`\`\`
PROGRAMME · semaine du 14 déc.

SÉANCE 1 · Salle · Pectoraux
- Pec deck
- Chest press
- Tapis de marche 10 min moyenne

SÉANCE 2 · Maison · Abdos
- Crunch au sol
- Planche
\`\`\``;

test.describe('Export pour le coach : programme de la semaine (version 1.66.0)', () => {
  test('376. Programme collé, une séance faite avec des écarts ; le lundi, le fichier pour le coach donne le programme, ses écarts, les règles du programme et les dates de la bibliothèque', async ({ page }) => {
    await mockShare(page);
    await page.clock.setFixedTime(new Date('2026-12-15T10:00:00'));
    await page.goto('./');
    await writeSessions(page, [
      done('salle-10', '2026-12-10', [perf('pec-deck', 30, 9), perf('chest-press', 40, 10)]),
      done('maison-12', '2026-12-12', [perf('crunch-sol', 0, 15)], true),
    ]);
    await reloadAfterWrites(page);

    // Collé dans un bloc de code, enregistré.
    await page.getByRole('button', { name: 'Coller le programme de la semaine' }).click();
    await page.getByLabel('Ou colle le texte ici').fill(TEXT);
    await page.getByRole('button', { name: 'Lire le programme' }).click();
    await page.getByRole('button', { name: 'Enregistrer le programme' }).click();
    await expect(page.getByTestId('program-progress')).toHaveText('Semaine du 14 déc. · 0 faite sur 2');

    // Séance 1, proposée sur l'accueil : le pec deck seulement ; ni chest press ni tapis.
    await page.goto('./#/');
    await page.getByRole('button', { name: /^Démarrer la séance/ }).click();
    await doExercise(exerciseCard(page, 'Pec deck'), 3, 'Bien');
    await page.getByRole('button', { name: 'Terminer la séance' }).click();
    await expect(finishSheet(page)).toContainText('1 exercice prévu non fait (Chest press)');
    await page.getByRole('button', { name: 'Oui, terminer' }).click();
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible();

    // Le lundi suivant : « Partager pour le coach ».
    await page.clock.setFixedTime(new Date('2026-12-21T09:00:00'));
    await reloadAfterWrites(page);
    await page.getByRole('link', { name: 'Progrès' }).click();
    await page.getByRole('button', { name: /^Partager pour le coach/ }).first().click();
    await expect.poll(async () => (await shared(page)).length).toBe(1);
    const [file] = await shared(page);
    expect(file!.name).toBe('myfitapp-coach-2026-12-14.txt');
    const data = JSON.parse(file!.text);
    expect(data.version_format).toBe(2);
    expect(data.programmes).toEqual([
      {
        titre: 'semaine du 14 déc.', colle_le: '2026-12-15', etat: 'en cours à la fin de la semaine', seances_faites: '1 sur 2',
        seances: [
          {
            numero: 1, lieu: 'salle', titre: 'Pectoraux', prevu: ['Pec deck', 'Chest press', 'Tapis de marche · inclinaison moyenne · 10 min'], faite: true,
            faite_le: [{ date: '2026-12-15', jour: 'mardi', ecarts: ['Prévu, pas fait : Chest press', 'Cardio prévu, pas fait : Tapis de marche · inclinaison moyenne · 10 min'] }],
          },
          { numero: 2, lieu: 'maison', titre: 'Abdos', prevu: ['Crunch au sol', 'Planche'], faite: false },
        ],
      },
    ]);
    expect(data.semaine.seances.map((s: { programme?: string }) => s.programme)).toEqual(['Séance 1 · Salle · Pectoraux']);
    // Règles du programme : format (bloc de code, machines de l'utilisateur), composition, exemple.
    expect(data.regles_du_programme.format.join(' ')).toContain('bloc de code');
    expect(data.regles_du_programme.format.join(' ')).toContain('Vélo elliptique');
    expect(data.regles_du_programme.composition.join(' ')).toContain('ne jamais proposer de baisse de charge');
    expect(data.regles_du_programme.exemple[0]).toBe('PROGRAMME · semaine du 21 déc.');
    // Bibliothèque : dernière séance par lieu.
    const bib = Object.values(data.bibliotheque).flat() as Record<string, unknown>[];
    expect(bib.find((e) => e.nom === 'Pec deck')).toMatchObject({ derniere_salle: '2026-12-15', derniere_maison: null });
    expect(bib.find((e) => e.nom === 'Crunch au sol')).toMatchObject({ derniere_salle: null, derniere_maison: '2026-12-12' });
    expect(bib.find((e) => e.nom === 'Chest press')).toMatchObject({ derniere_salle: '2026-12-10' });
  });
});
