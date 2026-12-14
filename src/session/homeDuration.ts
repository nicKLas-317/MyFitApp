/**
 * Durée d'une séance à la maison (version 1.61.0). Saisie en direct, elle est chronométrée comme à la salle (heure de
 * début gardée, fin à « Terminer », sans la pause d'une séance complétée). Saisie après coup (exercices faits le matin,
 * notés plus tard), la durée mesurée serait celle de la saisie : la séance n'est pas chronométrée, sauf si l'utilisateur
 * remplit sa durée. Calcul pur ; l'heure courante est passée en paramètre.
 */
import type { Session } from '../domain/types';
import { elapsedMs, finishSession, type RemovedPerformance } from './ops';

/** Moins de 3 minutes du début de la séance à « Terminer » : saisie après coup. */
export const LATE_ENTRY_MS = 3 * 60_000;
/** Moins de 20 secondes par série validée, en moyenne, du début à « Terminer » : saisie après coup. */
export const LATE_SET_MS = 20_000;
/** Durée à la maison : minutes entières, de 1 à 600 (comme un bloc de cardio). */
export const HOME_MINUTES_MAX = 600;

/** Durée retenue au moment de terminer : minutes (null : pas chronométrée) et heures réelles (saisie en direct). */
export interface HomeMeasure {
  minutes: number | null;
  live: boolean;
  /** Saisie après coup détectée : la durée n'est pas mesurée. */
  late: boolean;
}

/**
 * Saisie après coup : moins de 3 minutes de saisie, moins de 20 secondes par série validée en moyenne, ou moins de
 * temps écoulé que le cardio enregistré (impossible en direct).
 */
export function isLateEntry(elapsed: number, sets: number, cardioMinutes: number): boolean {
  return elapsed < LATE_ENTRY_MS || (sets > 0 && elapsed / sets < LATE_SET_MS) || elapsed < cardioMinutes * 60_000;
}

const setsOf = (session: Session, skip: ReadonlySet<string> = new Set()) =>
  session.performances.filter((p) => !skip.has(p.variantId)).reduce((n, p) => n + p.reps.length, 0);
const cardioMinutesOf = (session: Session, skip: ReadonlySet<string> = new Set()) =>
  (session.cardio ?? []).filter((b) => !skip.has(b.id)).reduce((n, b) => n + b.minutes, 0);

/** Minutes mesurées, ou null au-delà de 600 (séance oubliée : pas crédible). */
function toMinutes(ms: number): number | null {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return minutes <= HOME_MINUTES_MAX ? minutes : null;
}

/**
 * Durée retenue d'une séance à la maison terminée à `now`. Séance complétée le jour même (§5.12) : la durée déjà
 * retenue, plus la période des ajouts si elle a été saisie en direct ; une séance qui n'était pas chronométrée le reste.
 */
export function homeMeasure(session: Session, now: number): HomeMeasure {
  if (session.location !== 'maison' || session.startedAt === null) return { minutes: null, live: false, late: false };
  const locked = session.locked;
  if (locked) {
    const before = Math.max(0, locked.endedAt - session.startedAt - locked.pauseMs);
    const added = Math.max(0, elapsedMs(session, now) - before);
    const late = isLateEntry(added, setsOf(session, new Set(locked.variantIds)), cardioMinutesOf(session, new Set(locked.cardioIds)));
    const base = session.homeMinutes ?? null;
    const minutes = base === null ? null : late ? base : Math.min(HOME_MINUTES_MAX, base + Math.round(added / 60_000));
    return { minutes, live: !!session.homeLive, late };
  }
  const elapsed = elapsedMs(session, now);
  if (isLateEntry(elapsed, setsOf(session), cardioMinutesOf(session))) return { minutes: null, live: false, late: true };
  const minutes = toMinutes(elapsed);
  return { minutes, live: minutes !== null, late: false };
}

/** Pose la durée retenue d'une séance à la maison (null : pas chronométrée). */
export function withHomeDuration(session: Session, measure: Pick<HomeMeasure, 'minutes' | 'live'>): Session {
  const { homeMinutes: _minutes, homeLive: _live, ...rest } = session;
  return {
    ...rest,
    ...(measure.minutes !== null ? { homeMinutes: measure.minutes } : {}),
    ...(measure.live ? { homeLive: true as const } : {}),
  };
}

/** Durée saisie : vide → null (pas chronométrée), entier de 1 à 600 → minutes, sinon invalide. */
export function parseHomeMinutes(text: string): number | null | 'invalid' {
  return parseMinutes(text, HOME_MINUTES_MAX, true);
}

/**
 * Durée saisie en minutes (« 14 », « 14 min ») : entier de 1 à `max` ; vide → null si elle est facultative (maison),
 * invalide sinon (salle, version 1.62.0).
 */
export function parseMinutes(text: string, max: number, optional: boolean): number | null | 'invalid' {
  const t = text.trim().replace(/\s*min$/i, '');
  if (t === '') return optional ? null : 'invalid';
  if (!/^\d+$/.test(t)) return 'invalid';
  const n = Number(t);
  return n >= 1 && n <= max ? n : 'invalid';
}

/** Change la durée d'une séance à la maison terminée (détail de l'historique) ; null la vide. */
export function setHomeMinutes(session: Session, minutes: number | null, now: number): Session {
  if ((session.homeMinutes ?? null) === minutes) return session;
  return { ...withHomeDuration(session, { minutes, live: !!session.homeLive }), updatedAt: now };
}

/** Séance à la maison chronométrée (durée retenue). */
export function homeTimed(session: Session): boolean {
  return session.location === 'maison' && session.homeMinutes !== undefined;
}

/**
 * Termine la séance (§5.6) avec sa durée à la maison : celle du volet de fin (`measure`, éventuellement corrigée), ou,
 * à défaut (séance oubliée, §6), celle mesurée à l'heure de fin. À la salle, rien ne change.
 */
export function finishTimed(session: Session, endedAt: number, measure?: Pick<HomeMeasure, 'minutes' | 'live'>): { session: Session; removed: RemovedPerformance[] } {
  const result = finishSession(session, endedAt);
  if (session.location !== 'maison') return result;
  return { ...result, session: withHomeDuration(result.session, measure ?? homeMeasure(session, endedAt)) };
}
