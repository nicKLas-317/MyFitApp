/**
 * Mise à niveau d'une bibliothèque vers la version actuelle (§4.0) : au lancement, pour une base existante, et lors d'un
 * remplacement par une sauvegarde antérieure (version 1.68.3), avec exactement les mêmes règles. Fonctions pures.
 */
import type { Exercise } from '../domain/types';
import { addGrips, addSeedVariants } from './edit';
import {
  redefineSeedExercise,
  sameGroups,
  sameNaming,
  SEED_ADDITIONS,
  SEED_EXERCISES,
  SEED_GRIP_EXERCISES,
  SEED_GROUP_UPDATES,
  SEED_UPDATES,
  SEED_VARIANT_UPDATES,
  SEED_VERSION,
} from './seed';

/**
 * Exercices à enregistrer pour passer de la version `version` de la bibliothèque à la version actuelle : exercices
 * ajoutés depuis et exercices corrigés ou complétés. `version` 0 : première installation. Rien n'est supprimé, et ce
 * qu'une version déjà installée avait apporté n'est jamais recréé (l'utilisateur a pu le supprimer).
 */
export function libraryUpdates(exercises: readonly Exercise[], version: number): Exercise[] {
  if (version >= SEED_VERSION) return [];
  const existing = new Set(exercises.map((e) => e.id));
  const wanted =
    version === 0
      ? SEED_EXERCISES
      : SEED_EXERCISES.filter((e) => Object.entries(SEED_ADDITIONS).some(([v, ids]) => Number(v) > version && ids.includes(e.id)));
  const updates = new Map<string, Exercise>();
  const currentOf = (id: string) => updates.get(id) ?? exercises.find((e) => e.id === id);
  if (version > 0) {
    // Noms et synonymes corrigés par une version, seulement s'ils n'ont pas été personnalisés.
    // Seuls le nom et les synonymes de l'exercice changent : identifiant, variantes et historique restent.
    for (const [v, changes] of Object.entries(SEED_UPDATES)) {
      if (Number(v) <= version) continue;
      for (const [id, change] of Object.entries(changes)) {
        const { from, to } = change;
        const current = currentOf(id);
        if (!current) continue;
        // Exercice redéfini (version 9) : toujours corrigé, synonymes ajoutés par l'utilisateur et nom personnalisé gardés.
        if (change.redefine) updates.set(id, redefineSeedExercise(current, change));
        else if (sameNaming(current, from)) updates.set(id, { ...current, name: to.name, synonyms: [...to.synonyms] });
      }
    }
    // Groupes secondaires corrigés, seulement s'ils n'ont pas été personnalisés.
    for (const [v, changes] of Object.entries(SEED_GROUP_UPDATES)) {
      if (Number(v) <= version) continue;
      for (const [id, { from, to }] of Object.entries(changes)) {
        const current = currentOf(id);
        if (current && sameGroups(current.secondaryGroups, from)) updates.set(id, { ...current, secondaryGroups: [...to] });
      }
    }
    // Exercices devenus « à prise » : prise moyenne pour la variante standard, prises manquantes ajoutées une fois.
    for (const [v, ids] of Object.entries(SEED_GRIP_EXERCISES)) {
      if (Number(v) <= version) continue;
      for (const id of ids) {
        const current = currentOf(id);
        if (current) updates.set(id, addGrips(current, [...exercises, ...updates.values()]));
      }
    }
    // Variantes ajoutées à un exercice existant (mollets assis, pompes mains surélevées…), une seule fois.
    for (const [v, changes] of Object.entries(SEED_VARIANT_UPDATES)) {
      if (Number(v) <= version) continue;
      for (const [id, spec] of Object.entries(changes)) {
        const current = currentOf(id);
        if (!current) continue;
        const next = addSeedVariants(current, spec);
        if (JSON.stringify(next) !== JSON.stringify(current)) updates.set(id, next);
      }
    }
  }
  return [...wanted.filter((e) => !existing.has(e.id)), ...updates.values()];
}

/** La bibliothèque entière, mise à niveau : l'ordre est gardé, les exercices ajoutés sont à la fin. */
export function upgradeLibrary(exercises: readonly Exercise[], version: number): Exercise[] {
  const changed = new Map(libraryUpdates(exercises, version).map((e) => [e.id, e]));
  const known = new Set(exercises.map((e) => e.id));
  return [...exercises.map((e) => changed.get(e.id) ?? e), ...[...changed.values()].filter((e) => !known.has(e.id))];
}

/**
 * Version de la bibliothèque d'une sauvegarde qui ne l'indique pas (avant la version 1.68.3) : la plus récente dont elle
 * contient un exercice ou une variante ajoutés ; 1 sans aucun.
 */
export function guessLibraryVersion(exercises: readonly Exercise[]): number {
  const ids = new Set(exercises.flatMap((e) => [e.id, ...e.variants.map((v) => v.id)]));
  const found = [
    ...Object.entries(SEED_ADDITIONS).filter(([, added]) => added.some((id) => ids.has(id))),
    ...Object.entries(SEED_VARIANT_UPDATES).filter(([, changes]) =>
      Object.entries(changes).some(([id, spec]) => spec.others.some((o) => ids.has(`${id}--${o.suffix}`))),
    ),
  ].map(([v]) => Number(v));
  return Math.max(1, ...found);
}
