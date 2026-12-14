/**
 * Durée à vérifier (version 1.62.0) : une séance oubliée (ouverte à 7 h, terminée à midi) ne compte pas 5 h. Au-delà
 * de 90 min à la maison ou de 3 h à la salle depuis le début (pause d'une séance complétée exclue), la durée retenue
 * va jusqu'à la dernière saisie, et la fin de la séance est l'heure de cette saisie ; le volet de fin l'annonce
 * (« Durée à vérifier »), modifiable d'un appui. En dessous, rien ne change. Calcul pur ; l'heure courante est passée
 * en paramètre.
 */
import type { Session } from '../domain/types';
import { elapsedMs } from './ops';
import { HOME_MINUTES_MAX, homeMeasure, type HomeMeasure } from './homeDuration';

/** Au-delà de 90 min à la maison depuis le début : durée à vérifier. */
export const CHECK_HOME_MS = 90 * 60_000;
/** Au-delà de 3 h à la salle depuis le début : durée à vérifier. */
export const CHECK_GYM_MS = 3 * 60 * 60_000;

/** Durée à vérifier : heure de la dernière saisie et temps écoulé depuis le début de la séance. */
export interface DurationCheck {
  lastAt: number;
  totalMs: number;
}

/**
 * Ce que le volet de fin propose, mesuré à son ouverture : la durée retenue (minutes, null : pas chronométrée), les
 * heures réelles, la saisie après coup (maison), la durée à vérifier, et l'heure de fin enregistrée sans rien toucher.
 */
export interface FinishMeasure extends HomeMeasure {
  check: DurationCheck | null;
  endAt: number;
}

/** Seuil de la durée à vérifier, selon le lieu. */
export const checkLimit = (session: Session): number => (session.location === 'maison' ? CHECK_HOME_MS : CHECK_GYM_MS);

/** Dernière saisie de la séance (sa dernière modification), entre le début et maintenant. */
export function lastEntryAt(session: Session, now: number): number {
  return Math.min(now, Math.max(session.startedAt ?? now, session.updatedAt));
}

/**
 * Mesure au moment de « Terminer ». Sous le seuil : comme avant (salle : fin maintenant ; maison : durée mesurée,
 * saisie après coup détectée). Au-delà : durée jusqu'à la dernière saisie, et fin à cette heure ; à la maison, la
 * détection de la saisie après coup porte sur cette durée.
 */
export function finishMeasure(session: Session, now: number): FinishMeasure {
  const home = session.location === 'maison';
  const total = elapsedMs(session, now);
  if (session.startedAt === null || total <= checkLimit(session)) {
    return { ...(home ? homeMeasure(session, now) : { minutes: null, live: false, late: false }), check: null, endAt: now };
  }
  const lastAt = lastEntryAt(session, now);
  const measure: HomeMeasure = home
    ? homeMeasure(session, lastAt)
    : { minutes: Math.max(1, Math.round(elapsedMs(session, lastAt) / 60_000)), live: true, late: false };
  return { ...measure, check: { lastAt, totalMs: total }, endAt: lastAt };
}

/** Durée la plus longue que l'on peut saisir à la salle dans le volet : le temps écoulé depuis le début (600 min au plus). */
export function gymMinutesMax(check: DurationCheck): number {
  return Math.min(HOME_MINUTES_MAX, Math.max(1, Math.floor(check.totalMs / 60_000)));
}

/**
 * Heure de fin et durée enregistrées, d'après le volet : `typed` est la durée corrigée (undefined : pas touchée ;
 * null : vidée, maison seulement). À la salle, une durée corrigée donne la fin (début + pause + durée) ; à la maison,
 * la fin reste la dernière saisie (ses heures ne sont pas affichées) et la durée est celle saisie.
 */
export function finishPlan(
  session: Session,
  measure: FinishMeasure,
  typed: number | null | undefined,
): { endAt: number; home: Pick<HomeMeasure, 'minutes' | 'live'> | undefined } {
  const minutes = typed === undefined ? measure.minutes : typed;
  if (session.location === 'maison') return { endAt: measure.endAt, home: { minutes, live: measure.live } };
  if (measure.check && typed !== undefined && typed !== null && session.startedAt !== null) {
    return { endAt: session.startedAt + (session.pauseMs ?? 0) + typed * 60_000, home: undefined };
  }
  return { endAt: measure.endAt, home: undefined };
}

/**
 * Durée d'une séance à la salle terminée, corrigée dans le détail (version 1.62.0) : la fin devient début + pause +
 * durée (une séance complétée garde sa pause). Séance sans heures : rien ne change.
 */
export function setGymMinutes(session: Session, minutes: number, now: number): Session {
  if (session.startedAt === null || session.endedAt === null) return session;
  const endedAt = session.startedAt + (session.pauseMs ?? 0) + minutes * 60_000;
  return endedAt === session.endedAt ? session : { ...session, endedAt, updatedAt: now };
}

/** Durée d'une séance à la salle (minutes arrondies), si elle a ses heures. */
export function gymMinutes(session: Session): number | null {
  if (session.startedAt === null || session.endedAt === null) return null;
  return Math.round(elapsedMs(session, session.endedAt) / 60_000);
}
