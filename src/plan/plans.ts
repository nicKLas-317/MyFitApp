/**
 * Séances prévues, une par lieu au plus (version 1.68.0, §5.9) : une à la salle et une à la maison, préparées, démarrées
 * et consommées séparément. Une seule séance prévue est enregistrée comme avant (`plan`, quel que soit son lieu) ; avec
 * deux, `plan` est celle de la salle et `homePlan` celle de la maison (base et sauvegarde). Fonctions pures.
 */
import type { Session, SessionPlan } from '../domain/types';
import { currentPlan, mergePlan, migratePlan, planAtHome } from './model';

/** Forme enregistrée (base et sauvegarde) ; `homePlan` : seulement quand les deux existent. */
export interface StoredPlans {
  plan: SessionPlan | null;
  homePlan: SessionPlan | null;
}

/** Séance prévue d'un lieu. */
export function planOf(plans: readonly SessionPlan[], home: boolean): SessionPlan | null {
  return plans.find((p) => planAtHome(p) === home) ?? null;
}

/** Une par lieu au plus (la première l'emporte), la salle d'abord. */
function byPlace(plans: readonly (SessionPlan | null)[]): SessionPlan[] {
  const list = plans.filter((p): p is SessionPlan => p !== null);
  return [planOf(list, false), planOf(list, true)].filter((p): p is SessionPlan => p !== null);
}

/** Séances prévues lues dans la base ou une sauvegarde ; une seule (`plan`) avant la version 1.68.0. */
export function readPlans(plan: unknown, homePlan: unknown): SessionPlan[] {
  return byPlace([migratePlan(plan), migratePlan(homePlan)]);
}

export function storedPlans(plans: readonly SessionPlan[]): StoredPlans {
  const [plan = null, homePlan = null] = byPlace(plans);
  return { plan, homePlan };
}

/**
 * Enregistre `next` à la place de `current` (null : nouvelle séance prévue) ; `next` null : la supprime. Celle de
 * l'autre lieu ne change pas.
 */
export function putPlan(plans: readonly SessionPlan[], current: SessionPlan | null, next: SessionPlan | null): SessionPlan[] {
  return byPlace([next, ...plans.filter((p) => p.id !== current?.id)]);
}

/** Séances prévues pas encore réalisées : chacune est consommée seule. */
export function currentPlans(plans: readonly SessionPlan[], sessions: readonly Session[]): SessionPlan[] {
  return plans.filter((p) => currentPlan(p, sessions) !== null);
}

/**
 * Import en fusion (§11.10), lieu par lieu : la séance prévue de l'appareil est gardée ; sans séance prévue à ce lieu,
 * celle de la sauvegarde est reprise si elle n'a pas été réalisée. Une même séance prévue (même identifiant) passée
 * d'un lieu à l'autre sur l'appareil n'est jamais doublée.
 */
export function mergePlans(
  local: readonly SessionPlan[],
  imported: readonly SessionPlan[],
  sessions: readonly Session[],
): { plans: SessionPlan[]; added: SessionPlan[]; kept: SessionPlan[] } {
  const added: SessionPlan[] = [];
  const kept: SessionPlan[] = [];
  for (const plan of imported) {
    const here = local.find((p) => p.id === plan.id) ?? planOf(local, planAtHome(plan));
    const merged = mergePlan(here, plan, sessions);
    if (merged.added) added.push(plan);
    if (merged.keptLocal && here) kept.push(here);
  }
  return { plans: byPlace([...local, ...added]), added, kept };
}
