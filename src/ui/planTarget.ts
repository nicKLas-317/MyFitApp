import type { ProgramSession, SessionPlan } from '../domain/types';
import { useApp } from '../app/store';
import { planAtHome } from '../plan/model';
import { removeProgramSession, updateProgramSession } from '../plan/program';
import { pendingPlanHome } from './planLocation';

/**
 * Ce que préparent l'écran de préparation et l'écran d'ajout : la séance prévue unique (§5.9), ou une séance du
 * programme de la semaine (version 1.64.0, `programSessionId`), enregistrée dans le programme.
 */
export interface PlanTarget {
  plan: SessionPlan | null;
  /** Séance du programme préparée ; absente pour la séance prévue. */
  programSession: ProgramSession | null;
  /** Programme : la séance demandée n'existe pas (programme remplacé, séance retirée). */
  missing: boolean;
  save(next: SessionPlan | null): Promise<boolean>;
  home: boolean;
  /** Route de la préparation (« seance-prevue », ou « programme », id). */
  route: string[];
}

export function usePlanTarget(programSessionId?: string): PlanTarget {
  const { plan, savePlan, program, saveProgram } = useApp();
  if (programSessionId === undefined) {
    return { plan, programSession: null, missing: false, save: savePlan, home: plan ? planAtHome(plan) : pendingPlanHome(), route: ['seance-prevue'] };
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
