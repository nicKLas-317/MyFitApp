/** Cardio du brouillon d'import (§5.7). Découpé de `draft.ts` en version 1.62.3, sans changement. */
import type { CardioBlock, CardioMachine } from '../domain/types';
import { cardioErrors, makeCardioBlock, matchCardioMachine, readIncline } from '../cardio/model';
import type { DraftCardio, DraftCardioInput, DraftSession } from './draftTypes';

/**
 * Bloc de cardio du brouillon. La machine est reconnue d'après la liste des réglages ; sans précision,
 * l'inclinaison est Neutre ; « incliné » sans niveau reste à choisir, jamais deviné.
 */
export function draftCardio(input: DraftCardioInput, machines: readonly CardioMachine[], key: string): DraftCardio {
  const reading = readIncline(input.sourceName);
  const incline = input.incline !== undefined ? input.incline : reading.kind === 'level' ? reading.incline : reading.kind === 'absent' ? 'neutre' : null;
  return {
    key,
    sourceName: input.sourceName,
    sourceLine: input.sourceLine,
    machine: matchCardioMachine(input.sourceName, machines),
    incline,
    minutes: input.minutes,
    distanceKm: input.distanceKm,
    include: true,
  };
}

/** Bloc enregistrable, ou null si le brouillon est incomplet. */
export function draftCardioBlock(c: DraftCardio, id: string): CardioBlock | null {
  if (!c.machine) return null;
  const input = { machine: c.machine, incline: c.incline, minutes: c.minutes, distanceKm: c.distanceKm };
  return cardioErrors(input).length === 0 ? makeCardioBlock(input, id) : null;
}

export function updateDraftCardio(draft: DraftSession, key: string, patch: Partial<DraftCardio>): DraftSession {
  return { ...draft, cardio: draft.cardio.map((c) => (c.key === key ? { ...c, ...patch } : c)) };
}
