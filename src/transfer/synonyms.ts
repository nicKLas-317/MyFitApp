/** Synonymes appris à l'import (§11.7). Découpé de `draft.ts` en version 1.62.3, sans changement. */
import type { Exercise } from '../domain/types';
import { normalizeName } from '../library/text';

/** Noms définis par la bibliothèque pour une variante (hors synonymes appris). */
export function libraryNames(exercise: Exercise, variantId: string): string[] {
  const variant = exercise.variants.find((v) => v.id === variantId);
  if (!variant) return [];
  if (variant.id === exercise.id) return [exercise.name, ...exercise.synonyms];
  return [`${exercise.name} ${variant.name}`, variant.name];
}

/**
 * Mémorise le nom importé comme synonyme de la variante confirmée (§11.7).
 * Un nom déjà défini par la bibliothèque n'est pas appris ; un synonyme appris
 * auparavant pour une autre variante lui est retiré (correction mémorisée).
 */
export function learnSynonym(work: Map<string, Exercise>, variantId: string, sourceName: string): void {
  const normalized = normalizeName(sourceName);
  if (!normalized) return;
  for (const exercise of work.values()) {
    for (const v of exercise.variants) {
      if (libraryNames(exercise, v.id).some((n) => normalizeName(n) === normalized)) return;
    }
  }
  for (const [id, exercise] of work) {
    let changed = false;
    const variants = exercise.variants.map((v) => {
      const has = v.synonyms.some((s) => normalizeName(s) === normalized);
      if (v.id === variantId && !has) {
        changed = true;
        return { ...v, synonyms: [...v.synonyms, sourceName.trim()] };
      }
      if (v.id !== variantId && has) {
        changed = true;
        return { ...v, synonyms: v.synonyms.filter((s) => normalizeName(s) !== normalized) };
      }
      return v;
    });
    if (changed) work.set(id, { ...exercise, variants });
  }
}
