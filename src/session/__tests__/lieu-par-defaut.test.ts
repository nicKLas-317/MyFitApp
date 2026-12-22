import { describe, expect, it } from 'vitest';
import { defaultHome, HOME_UNTIL_HOUR } from '../defaultPlace';

const at = (h: number, m: number, s = 0, ms = 0) => new Date(2026, 11, 22, h, m, s, ms).getTime();

describe('Lieu proposé par défaut sur l’accueil (§5.10, version 1.67.1)', () => {
  it('379. Maison avant 10 h, Salle à partir de 10 h, à l’heure locale (Paris), changement d’heure compris', () => {
    expect(HOME_UNTIL_HOUR).toBe(10);
    expect(defaultHome(at(0, 0))).toBe(true);
    expect(defaultHome(at(7, 30))).toBe(true);
    expect(defaultHome(at(9, 59))).toBe(true);
    expect(defaultHome(at(9, 59, 59, 999))).toBe(true);
    expect(defaultHome(at(10, 0))).toBe(false);
    expect(defaultHome(at(12, 15))).toBe(false);
    expect(defaultHome(at(23, 59))).toBe(false);
    // Jour du passage à l'heure d'hiver (25 oct. 2026) et d'été (28 mars 2027) : l'heure affichée par le téléphone.
    expect(defaultHome(new Date(2026, 9, 25, 9, 59).getTime())).toBe(true);
    expect(defaultHome(new Date(2026, 9, 25, 10, 0).getTime())).toBe(false);
    expect(defaultHome(new Date(2027, 2, 28, 9, 59).getTime())).toBe(true);
    expect(defaultHome(new Date(2027, 2, 28, 10, 0).getTime())).toBe(false);
    // 9 h 59 en UTC = 10 h 59 à Paris : la salle (le calcul suit l'heure locale, pas l'UTC).
    expect(defaultHome(Date.UTC(2026, 11, 22, 9, 59))).toBe(false);
  });
});
