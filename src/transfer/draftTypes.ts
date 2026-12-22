/**
 * Types du brouillon d'import (§11.1, §11.8) : séance lue depuis des notes ou un JSON simple, corrigeable dans
 * l'aperçu avant confirmation. Découpé de `draft.ts` en version 1.62.3, sans changement.
 */
import type { CardioMachine, Feeling, Incline, MuscleGroup } from '../domain/types';
import type { MatchResult } from './match';
import type { ParseIssue } from './notes';

export type ExerciseChoice =
  | { kind: 'variant'; variantId: string }
  | { kind: 'new_exercise'; name: string; primaryGroup: MuscleGroup | null }
  | { kind: 'new_variant'; exerciseId: string; name: string };

export type DraftIssue =
  | ParseIssue
  /** JSON : le ressenti et le symbole fournis se contredisent. */
  | 'feeling_conflict';

export interface DraftExercise {
  key: string;
  sourceName: string;
  sourceLine: string | null;
  match: MatchResult;
  /** null tant que l'exercice n'est pas choisi (correspondance ambiguë ou inconnue). */
  choice: ExerciseChoice | null;
  weightKg: number | null;
  targetReps: number | null;
  plannedSets: number | null;
  /** null : aucune répétition connue (historique partiel si le poids est connu). */
  reps: number[] | null;
  feeling: Feeling;
  feelingSymbol: string | null;
  /** false tant qu'un symbole inconnu ou contradictoire n'a pas été tranché (§7.3). */
  feelingConfirmed: boolean;
  /** Points relevés dans la source (unité inconnue, remarque du fichier) à confirmer avant l'import. */
  toConfirm: string[];
  checksConfirmed: boolean;
  /** La source indique que la charge est une aide (exercice assisté, §7.12). */
  assistedHint: boolean;
  issues: DraftIssue[];
  include: boolean;
}

export interface DraftSession {
  key: string;
  source: 'notes' | 'json';
  /** Identifiant fourni par le JSON, conservé s'il est libre. */
  sourceId: string | null;
  date: string;
  /** Une date de notes doit être confirmée explicitement (§11.2). */
  dateConfirmed: boolean;
  dateSource: 'text' | 'json' | 'today';
  dateYearAssumed: boolean;
  name: string;
  /** Le nom est celui généré à partir de la date : il suit les changements de date. */
  nameAuto: boolean;
  startedAt: number | null;
  endedAt: number | null;
  sourceText: string | null;
  exercises: DraftExercise[];
  /** Blocs de cardio lus (§ cardio) : simple enregistrement, sans effet sur la progression. */
  cardio: DraftCardio[];
  /** Doublon potentiel importé quand même, après confirmation explicite (§11.9). */
  allowDuplicate: boolean;
}

export interface DraftCardio {
  key: string;
  sourceName: string;
  sourceLine: string | null;
  /** null tant que la machine n'est pas reconnue ou choisie. */
  machine: CardioMachine | null;
  /** null : inclinaison mentionnée sans niveau, à choisir (Moyenne ou Haute). Ignorée hors tapis. */
  incline: Incline | null;
  minutes: number | null;
  distanceKm: number | null;
  include: boolean;
}

export interface DraftCardioInput {
  sourceName: string;
  sourceLine: string | null;
  minutes: number | null;
  distanceKm: number | null;
  /** Inclinaison fournie par la source (JSON) ; sinon lue dans le nom. */
  incline?: Incline | null;
}

/** Données lues pour un exercice, avant rapprochement avec la bibliothèque. */
export interface DraftExerciseInput {
  sourceName: string;
  sourceLine: string | null;
  plannedSets: number | null;
  targetReps: number | null;
  reps: number[] | null;
  weightKg: number | null;
  feeling: Feeling;
  feelingSymbol: string | null;
  issues: DraftIssue[];
  /** Nom d'exercice suggéré par la source (JSON), essayé si le nom d'origine n'est pas reconnu avec certitude. */
  hint?: string | null;
  /** Groupe musculaire indiqué par la source, utilisé pour un nouvel exercice. */
  primaryGroup?: MuscleGroup | null;
  /** Poids tel qu'écrit quand son unité n'est pas reconnue (« 47gs »). */
  weightText?: string;
  /** Remarques de la source à confirmer (champ `toConfirm` d'un JSON). */
  notes?: string[];
  assistedHint?: boolean;
}
