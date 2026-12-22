/**
 * Brouillon d'import (§11.1, §11.8) : séance lue depuis des notes, corrigeable dans l'aperçu avant confirmation. Rien
 * n'est enregistré tant que l'import n'est pas confirmé ; aucune donnée absente n'est inventée. Découpé en version
 * 1.62.3 : types (`draftTypes.ts`), cardio (`draftCardio.ts`), rapprochement (`draftMatch.ts`), synonymes appris
 * (`synonyms.ts`), finalisation (`draftFinalize.ts`), contrôles (`draftProblems.ts`).
 */
import type { CardioMachine, Exercise } from '../domain/types';
import { DEFAULT_CARDIO_MACHINES } from '../cardio/model';
import { importedSessionName } from '../session/format';
import { newId } from '../session/ops';
import { parseNotes } from './notes';
import { draftCardio } from './draftCardio';
import { draftExercise } from './draftMatch';
import type { DraftExercise, DraftSession } from './draftTypes';

/** Un bloc de notes collé = une séance (§11.2). `today` : date locale YYYY-MM-DD. */
export function draftFromNotes(
  text: string,
  exercises: readonly Exercise[],
  today: string,
  machines: readonly CardioMachine[] = DEFAULT_CARDIO_MACHINES,
): DraftSession {
  const parsed = parseNotes(text, today);
  const date = parsed.date ?? today;
  return {
    key: newId(),
    source: 'notes',
    sourceId: null,
    date,
    dateConfirmed: false,
    dateSource: parsed.date ? 'text' : 'today',
    dateYearAssumed: parsed.dateYearAssumed,
    name: parsed.title ?? importedSessionName(date),
    nameAuto: parsed.title === null,
    startedAt: null,
    endedAt: null,
    sourceText: text.trim() || null,
    exercises: parsed.entries.map((e, i) => draftExercise(e, exercises, `e${i + 1}`)),
    cardio: parsed.cardio.map((c, i) => draftCardio(c, machines, `c${i + 1}`)),
    allowDuplicate: false,
  };
}

/** Changer la date vaut confirmation explicite ; un nom généré suit la nouvelle date. */
export function setDraftDate(draft: DraftSession, date: string): DraftSession {
  return {
    ...draft,
    date,
    dateConfirmed: true,
    dateYearAssumed: false,
    name: draft.nameAuto ? importedSessionName(date) : draft.name,
  };
}

export function updateDraftExercise(draft: DraftSession, key: string, patch: Partial<DraftExercise>): DraftSession {
  return { ...draft, exercises: draft.exercises.map((e) => (e.key === key ? { ...e, ...patch } : e)) };
}

// ——— Finalisation ———————————————————————————————————————————————
