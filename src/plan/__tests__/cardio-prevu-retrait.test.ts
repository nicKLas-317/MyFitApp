import { describe, expect, it } from 'vitest';
import type { CardioBlock, Exercise } from '../../domain/types';
import { DEFAULT_VARIANT_CONFIG } from '../../engine';
import { SEED_EXERCISES } from '../../library/seed';
import { addCardio, cardioOf, removeCardio } from '../../cardio/model';
import { finishSession, recordRemainingSets, type VariantContext } from '../../session/ops';
import { buildBackup, parseJsonImport } from '../../transfer/backup';
import {
  addPlanCardio,
  addToPlan,
  consumesPlan,
  newPlan,
  pendingPlanCardio,
  planOriginErrors,
  plannedNotDone,
  postponeStep,
  removePlannedCardio,
  sessionSteps,
  startFromPlan,
} from '../model';

const LIB: Exercise[] = [...SEED_EXERCISES];
const NEW: VariantContext = { state: undefined, cfg: DEFAULT_VARIANT_CONFIG };
const at = (h: number, m = 0) => new Date(2026, 11, 22, h, m).getTime();
const TAPIS: CardioBlock = { id: 'prevu-tapis', machineId: 'tapis', machine: 'Tapis de marche', incline: 'haute', minutes: 20 };
const RAMEUR: CardioBlock = { id: 'prevu-rameur', machineId: 'rameur', machine: 'Rameur', minutes: 10 };
const VELO: CardioBlock = { id: 'velo', machineId: 'velo-elliptique', machine: 'Vélo elliptique', minutes: 20 };

/** Le cas de l'utilisateur (22 décembre 2026) : chest press, marche inclinée sur le tapis, pec deck, rameur. */
function planned() {
  let plan = newPlan(at(9), 'plan');
  plan = addToPlan(plan, 'chest-press', at(9), 40);
  plan = addPlanCardio(plan, TAPIS, at(9));
  plan = addToPlan(plan, 'pec-deck', at(9), 30);
  plan = addPlanCardio(plan, RAMEUR, at(9));
  return { plan, session: startFromPlan(plan, () => NEW, () => true, at(18), 'prevue') };
}

describe('Cardio prévu retiré pendant la séance (version 1.62.2)', () => {
  it('365. Retiré : plus proposé, ni relevé non fait, ni enregistré ; plan intact ; origine valide ; un cardio validé ou ajouté inchangé', () => {
    const { plan, session } = planned();
    const planBefore = structuredClone(plan);
    expect(sessionSteps(session).map((s) => s.key)).toEqual(['chest-press', 'cardio:prevu-tapis', 'pec-deck', 'cardio:prevu-rameur']);

    // Tapis remis à plus tard, puis retiré : plus dans la séance, ni dans « plus tard ».
    let s = postponeStep(session, 'cardio:prevu-tapis', at(18, 1));
    s = removePlannedCardio(s, 'prevu-tapis', at(18, 2));
    expect(s.updatedAt).toBe(at(18, 2));
    expect(s).not.toHaveProperty('later');
    expect(sessionSteps(s).map((st) => st.key)).toEqual(['chest-press', 'pec-deck', 'cardio:prevu-rameur']);
    expect(pendingPlanCardio(s).map((b) => b.id)).toEqual(['prevu-rameur']);
    expect(s.fromPlan?.cardio?.map((b) => b.id)).toEqual(['prevu-rameur']);
    expect(s.fromPlan?.order).toEqual([
      { kind: 'exercise', variantId: 'chest-press' },
      { kind: 'exercise', variantId: 'pec-deck' },
      { kind: 'cardio', id: 'prevu-rameur' },
    ]);
    expect(planOriginErrors(s.fromPlan, 'fromPlan')).toEqual([]);
    // Le plan enregistré n'est pas modifié.
    expect(plan).toEqual(planBefore);

    // Le dernier cardio prévu retiré : plus de liste `cardio` dans l'origine (comme une séance sans cardio prévu).
    s = removePlannedCardio(s, 'prevu-rameur', at(18, 3));
    expect(s.fromPlan).not.toHaveProperty('cardio');
    expect(planOriginErrors(s.fromPlan, 'fromPlan')).toEqual([]);
    expect(plannedNotDone(s).cardio).toEqual([]);

    // Un autre cardio à la place, le chest press fait : enregistrée avec le seul vélo elliptique, plan consommé.
    s = addCardio(s, VELO, at(18, 4));
    s = recordRemainingSets(s, 'chest-press', at(18, 20));
    expect(plannedNotDone(s).exercises.map((p) => p.variantId)).toEqual(['pec-deck']);
    const { session: done } = finishSession(s, at(19));
    expect(cardioOf(done)).toEqual([VELO]);
    expect(done.performances.map((p) => p.variantId)).toEqual(['chest-press']);
    expect(consumesPlan(done, plan.id)).toBe(true);
    // Sauvegarde : la séance terminée est relue à l'identique.
    const backup = buildBackup({ sessions: [done], exercises: LIB }, at(21));
    const parsed = parseJsonImport(JSON.stringify(backup), LIB, '2026-12-22');
    expect(parsed.kind === 'backup' && parsed.backup.sessions[0]?.fromPlan).toEqual(done.fromPlan);

    // Laissé tel quel : toujours relevé non fait (sans bloquer) et pas enregistré.
    const untouched = recordRemainingSets(planned().session, 'chest-press', at(18, 20));
    expect(plannedNotDone(untouched).cardio.map((b) => b.id)).toEqual(['prevu-tapis', 'prevu-rameur']);
    expect(finishSession(untouched, at(19)).session).not.toHaveProperty('cardio');

    // Rien à retirer : un cardio prévu déjà validé (il se retire par `removeCardio` et redevient prévu), un bloc
    // ajouté en séance, un identifiant inconnu, une séance libre.
    const validated = addCardio(planned().session, TAPIS, at(18, 5));
    expect(removePlannedCardio(validated, 'prevu-tapis', at(18, 6))).toBe(validated);
    expect(pendingPlanCardio(removeCardio(validated, 'prevu-tapis', at(18, 6))).map((b) => b.id)).toEqual(['prevu-tapis', 'prevu-rameur']);
    const withVelo = addCardio(planned().session, VELO, at(18, 5));
    expect(removePlannedCardio(withVelo, 'velo', at(18, 6))).toBe(withVelo);
    expect(removePlannedCardio(withVelo, 'inconnu', at(18, 6))).toBe(withVelo);
    expect(cardioOf(removeCardio(withVelo, 'velo', at(18, 6)))).toEqual([]);

    // Séance démarrée avant la version 1.23.2 (origine sans ordre) : l'ordre est écrit, valide.
    const { order: _order, ...legacyOrigin } = planned().session.fromPlan!;
    const legacy = removePlannedCardio({ ...planned().session, fromPlan: legacyOrigin }, 'prevu-tapis', at(18, 7));
    expect(legacy.fromPlan?.order).toEqual([
      { kind: 'exercise', variantId: 'chest-press' },
      { kind: 'exercise', variantId: 'pec-deck' },
      { kind: 'cardio', id: 'prevu-rameur' },
    ]);
    expect(planOriginErrors(legacy.fromPlan, 'fromPlan')).toEqual([]);
  });
});
