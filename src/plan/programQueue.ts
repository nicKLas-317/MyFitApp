/**
 * Séance proposée sur l'accueil (version 1.65.0, §5.20) : pour le lieu choisi, la file d'attente est la séance prévue
 * unique si elle est de ce lieu, puis les séances non faites du programme de la semaine, dans leur ordre de priorité.
 * La séance proposée est la première qui n'est pas écartée par une activité faite la veille (« Pas le lendemain du
 * badminton ») ; une activité habituelle d'hier encore sans réponse compte comme faite (un « Non » la rétablit).
 * Toutes écartées : rien de proposé (séance libre). Fonctions pures.
 */
import type { ProgramSession, Session, SessionPlan, WeekProgram } from '../domain/types';
import { doneActivities, pendingOccurrences, type ActivityRecord, type Habit } from '../activities/model';
import { localDate, shiftIsoDay } from '../domain/calendar';
import { normalizeName } from '../library/text';
import { planAtHome } from './model';
import { programSessionDone } from './program';

export interface QueueEntry {
  plan: SessionPlan;
  /** Séance du programme ; absente pour la séance prévue unique. */
  programSession: ProgramSession | null;
  /** Rang dans le programme (1 pour la première séance) ; absent pour la séance prévue unique. */
  rank: number | null;
  /** Activité faite la veille qui écarte cette séance (« badminton ») ; null sinon. */
  blockedBy: string | null;
}

/** Activités faites hier (noms) : confirmées, ou habituelles encore sans réponse. */
export function activitiesYesterday(habits: readonly Habit[], records: readonly ActivityRecord[], now: number): string[] {
  const yesterday = shiftIsoDay(localDate(now), -1);
  const names = [
    ...doneActivities(records).filter((a) => a.date === yesterday).map((a) => a.name),
    ...pendingOccurrences(habits, records, now).filter((o) => o.date === yesterday).map((o) => o.habit.name),
  ];
  return [...new Set(names)];
}

/** File d'attente d'un lieu. */
export function programQueue(input: {
  plan: SessionPlan | null;
  program: WeekProgram | null;
  sessions: readonly Session[];
  yesterday: readonly string[];
  home: boolean;
}): QueueEntry[] {
  const done = new Set(input.yesterday.map(normalizeName));
  const blockedBy = (notAfter: readonly string[] | undefined) => notAfter?.find((a) => done.has(normalizeName(a))) ?? null;
  const queue: QueueEntry[] = [];
  if (input.plan && planAtHome(input.plan) === input.home) queue.push({ plan: input.plan, programSession: null, rank: null, blockedBy: null });
  input.program?.sessions.forEach((ps, i) => {
    if (planAtHome(ps) !== input.home || ps.items.length === 0 || programSessionDone(ps, input.sessions).length > 0) return;
    queue.push({ plan: ps, programSession: ps, rank: i + 1, blockedBy: blockedBy(ps.notAfter) });
  });
  return queue;
}

/** La séance proposée : la première de la file qui n'est pas écartée ; null s'il n'y en a pas. */
export function proposedEntry(queue: readonly QueueEntry[]): QueueEntry | null {
  return queue.find((e) => e.blockedBy === null) ?? null;
}

/** Le programme a encore des séances non faites (la séance pour compléter la semaine est alors masquée). */
export function programPending(program: WeekProgram | null, sessions: readonly Session[]): boolean {
  return !!program?.sessions.some((ps) => ps.items.length > 0 && programSessionDone(ps, sessions).length === 0);
}
