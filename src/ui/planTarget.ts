import type { ProgramSession, SessionPlan } from '../domain/types';
import { useApp } from '../app/store';
import { planAtHome } from '../plan/model';
import { removeProgramSession, updateProgramSession } from '../plan/program';
import { planOf, putPlan } from '../plan/plans';
import { pendingPlanHome } from './planLocation';

/** Lieu donné par l'adresse (« #/seance-prevue/maison », version 1.68.0). */
export type PlanPlace = 'salle' | 'maison';
export const isPlanPlace = (value: string | undefined): value is PlanPlace => value === 'salle' || value === 'maison';

/**
 * Ce que préparent l'écran de préparation et l'écran d'ajout : une séance prévue (§5.9), ou une séance du programme de
 * la semaine (version 1.64.0, `programSessionId`), enregistrée dans le programme. `place` (version 1.68.0) : la séance
 * prévue de ce lieu, existante ou à préparer ; sans lieu, la seule séance prévue.
 */
export interface PlanTarget {
  plan: SessionPlan | null;
  /** Séance du programme préparée ; absente pour la séance prévue. */
  programSession: ProgramSession | null;
  /** Programme : la séance demandée n'existe pas (programme remplacé, séance retirée). */
  missing: boolean;
  save(next: SessionPlan | null): Promise<boolean>;
  home: boolean;
  /** Route de la préparation (« seance-prevue », « seance-prevue », lieu, ou « programme », id). */
  route: string[];
}

export function usePlanTarget(programSessionId?: string, place?: PlanPlace): PlanTarget {
  const { plans, savePlans, program, saveProgram } = useApp();
  if (programSessionId === undefined) {
    const plan = place ? planOf(plans, place === 'maison') : (plans[0] ?? null);
    return {
      plan,
      programSession: null,
      missing: false,
      save: (next) => savePlans(putPlan(plans, plan, next)),
      home: place ? place === 'maison' : plan ? planAtHome(plan) : pendingPlanHome(),
      route: place ? ['seance-prevue', place] : ['seance-prevue'],
    };
  }
  const ps = program?.sessions.find((s) => s.id === programSessionId) ?? null;
  return {
    plan: ps,
    programSession: ps,
    missing: !ps,
    // Une séance du programme vidée reste dans le programme (elle ne se démarre pas) ; null : retirée du programme.
    save: (next) =>
      program ? saveProgram(next ? updateProgramSession(program, { ...ps!, ...next }, Date.now()) : removeProgramSession(program, programSessionId, Date.now())) : Promise.resolve(false),
    home: ps ? planAtHome(ps) : false,
    route: ['programme', programSessionId],
  };
}
