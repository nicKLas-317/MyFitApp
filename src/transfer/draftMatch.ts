/**
 * Rapprochement d'un exercice du brouillon avec la bibliothèque (§11.7, §11.11 A) : exercice, variante (prise ou angle
 * écrits dans le nom) et points à confirmer. Découpé de `draft.ts` en version 1.62.3, sans changement.
 */
import type { Exercise } from '../domain/types';
import { MATCH_MARGIN, matchExercise, qualifierOf, type MatchResult } from './match';
import { normalizeName, variantPrecisionOf } from '../library/text';
import type { DraftExercise, DraftExerciseInput, ExerciseChoice } from './draftTypes';

export function resolveMatch(input: DraftExerciseInput, exercises: readonly Exercise[]): MatchResult {
  const direct = matchExercise(input.sourceName, exercises);
  if (direct.confidence === 'learned' || direct.confidence === 'certain' || !input.hint) return direct;
  const viaHint = matchExercise(input.hint, exercises);
  if (viaHint.confidence !== 'learned' && viaHint.confidence !== 'certain') return direct;
  const exercise = exercises.find((e) => e.variants.some((v) => v.id === viaHint.suggestion));
  return { ...viaHint, confidence: 'certain', qualifier: exercise ? qualifierOf(input.sourceName, exercise) : null };
}

/**
 * Variante retenue par défaut (précision validée §11.11 A) : un angle chiffré (« 70° ») ou une prise
 * (« prise très large ») dans le nom désigne la variante correspondante, créée si elle n'existe pas encore.
 * Une hésitation limitée aux variantes d'un même exercice, sans précision, désigne la variante standard.
 */
export function chooseVariant(match: MatchResult, sourceName: string, exercises: readonly Exercise[]): { match: MatchResult; choice: ExerciseChoice | null } {
  const plain = { match, choice: match.suggestion ? ({ kind: 'variant', variantId: match.suggestion } as const) : null };
  if (match.confidence === 'learned') return plain;
  const top = match.candidates[0];
  let exercise = match.suggestion ? exercises.find((e) => e.variants.some((v) => v.id === match.suggestion)) : undefined;
  if (!exercise && match.confidence === 'ambiguous' && top) {
    const close = match.candidates.filter((c) => top.score - c.score < MATCH_MARGIN);
    if (close.every((c) => c.exerciseId === top.exerciseId)) exercise = exercises.find((e) => e.id === top.exerciseId);
  }
  if (!exercise) return plain;

  const precision = variantPrecisionOf(sourceName);
  if (precision) {
    const key = normalizeName(precision);
    const existing = exercise.variants.find((v) => !v.archived && normalizeName(variantPrecisionOf(v.name) ?? '') === key);
    if (existing) return { match: { ...match, suggestion: existing.id }, choice: { kind: 'variant', variantId: existing.id } };
    return { match, choice: { kind: 'new_variant', exerciseId: exercise.id, name: precision } };
  }
  if (match.suggestion) return plain;
  const standard = exercise.variants.find((v) => v.id === exercise.id && !v.archived);
  if (!standard) return plain;
  return { match: { ...match, confidence: 'probable', suggestion: standard.id }, choice: { kind: 'variant', variantId: standard.id } };
}

export function draftExercise(input: DraftExerciseInput, exercises: readonly Exercise[], key: string): DraftExercise {
  const chosen = chooseVariant(resolveMatch(input, exercises), input.sourceName, exercises);
  const match = chosen.match;
  let choice = chosen.choice;
  const toConfirm = [...(input.notes ?? [])];
  if (input.issues.includes('unknown_unit') && input.weightKg !== null) {
    const kg = input.weightKg.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    toConfirm.unshift(`Poids noté « ${input.weightText ?? kg} » : unité non reconnue, lu ${kg} kg.`);
  }
  // Mot inconnu de la bibliothèque et du lexique : l'exercice est proposé, l'import attend la confirmation (§4.2.1).
  if (choice && match.confidence !== 'learned' && match.unknownWords.length > 0) {
    const many = match.unknownWords.length > 1;
    toConfirm.push(`Mot${many ? 's' : ''} non reconnu${many ? 's' : ''} : « ${match.unknownWords.join(' ')} ». Vérifie l’exercice proposé.`);
  }
  if (!choice && match.confidence === 'none' && input.primaryGroup) {
    choice = { kind: 'new_exercise', name: input.sourceName, primaryGroup: input.primaryGroup };
  }
  return {
    key,
    sourceName: input.sourceName,
    sourceLine: input.sourceLine,
    match,
    choice,
    weightKg: input.weightKg,
    targetReps: input.targetReps,
    plannedSets: input.plannedSets,
    reps: input.reps,
    feeling: input.feeling,
    feelingSymbol: input.feelingSymbol,
    feelingConfirmed: !input.issues.includes('unknown_symbol') && !input.issues.includes('feeling_conflict'),
    toConfirm,
    checksConfirmed: toConfirm.length === 0,
    assistedHint: input.assistedHint === true,
    issues: input.issues,
    include: true,
  };
}
