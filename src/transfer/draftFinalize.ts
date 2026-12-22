/**
 * Finalisation du brouillon d'import : séances terminées d'origine « import », exercices et variantes créés, synonymes
 * appris ; doublons (§11.9) ; aperçu des statuts (§11.8). Découpé de `draft.ts` en version 1.62.3, sans changement.
 */
import type { CardioBlock, Exercise, Performance, Session } from '../domain/types';
import { cardioOf } from '../cardio/model';
import { rebuildProfile, validatePerformance, type Evaluation } from '../engine';
import { buildEngineSettings } from '../library/catalog';
import { allIds, slug, uniqueId, withMediumGrip } from '../library/edit';
import { importedSessionName } from '../session/format';
import { newId } from '../session/ops';
import { symbolMatches } from './feelings';
import { gripOf, normalizeName } from '../library/text';
import { draftCardioBlock } from './draftCardio';
import { learnSynonym } from './synonyms';
import type { DraftExercise, DraftSession } from './draftTypes';

/**
 * Symbole de ressenti d'origine, conservé dans l'historique (§7.3). Un ressenti choisi à la main qui
 * contredit un symbole connu le remplace : « += » n'est jamais enregistré avec « Bien ».
 */
const symbol = (e: DraftExercise) => (e.feelingSymbol && symbolMatches(e.feelingSymbol, e.feeling) ? { feelingSymbol: e.feelingSymbol } : {});

/** Performance d'un exercice du brouillon, ou null si ses données sont inexploitables. */
export function draftPerformance(e: DraftExercise, variantId: string): Performance | null {
  if (e.weightKg === null || !Number.isFinite(e.weightKg) || e.weightKg <= 0) return null;
  if (e.reps === null) {
    // Poids seul : historique partiel, ignoré par le moteur (§11.8, §7.11 H).
    return { variantId, weightKg: e.weightKg, targetReps: null, plannedSets: null, reps: [], feeling: e.feeling, ...symbol(e), partial: true };
  }
  if (e.targetReps === null || e.plannedSets === null || e.reps.length === 0) return null;
  const perf: Performance = {
    variantId,
    weightKg: e.weightKg,
    targetReps: e.targetReps,
    plannedSets: e.plannedSets,
    reps: [...e.reps],
    feeling: e.feeling,
    ...symbol(e),
  };
  return validatePerformance(perf).length === 0 ? perf : null;
}

export interface FinalizeResult {
  /** Séances prêtes à enregistrer, dans l'ordre des brouillons. */
  sessions: Session[];
  /** Exercices créés ou modifiés (nouvel exercice, nouvelle variante, synonyme appris). */
  exercises: Exercise[];
  /** Variante retenue pour chaque exercice importé : clé de brouillon → clé d'exercice → variante. */
  variantIds: Map<string, Map<string, string>>;
}

/**
 * Transforme des brouillons en séances terminées d'origine « import ».
 * Les exercices exclus ou encore inexploitables sont ignorés : l'appelant vérifie
 * auparavant qu'il ne reste aucun problème bloquant (`draftProblems`).
 */
export function finalizeDrafts(
  drafts: readonly DraftSession[],
  exercises: readonly Exercise[],
  existing: readonly Session[],
  now: number,
): FinalizeResult {
  const work = new Map(exercises.map((e) => [e.id, e]));
  const changed = new Set<string>();
  const takenIds = allIds(exercises);
  const takenSessionIds = new Set(existing.map((s) => s.id));
  const sessions: Session[] = [];
  const variantIds = new Map<string, Map<string, string>>();

  drafts.forEach((draft, index) => {
    const created = new Map<string, string>();
    const byKey = new Map<string, string>();
    const performances: Performance[] = [];

    for (const e of draft.exercises) {
      if (!e.include || !e.choice) continue;
      let variantId: string | null = null;
      const choice = e.choice;

      if (choice.kind === 'variant') {
        if (![...work.values()].some((x) => x.variants.some((v) => v.id === choice.variantId))) continue;
        variantId = choice.variantId;
      } else if (choice.kind === 'new_exercise') {
        const name = choice.name.trim();
        if (!name || !choice.primaryGroup) continue;
        const createdKey = `exercise:${normalizeName(name)}`;
        variantId = created.get(createdKey) ?? null;
        if (!variantId) {
          const id = uniqueId(`perso-${slug(name)}`, takenIds);
          work.set(id, {
            id,
            name,
            synonyms: [],
            primaryGroup: choice.primaryGroup,
            secondaryGroups: [],
            equipment: '',
            archived: false,
            variants: [{ id, name: 'Standard', synonyms: [], archived: false }],
          });
          created.set(createdKey, id);
          variantId = id;
        }
      } else {
        const name = choice.name.trim();
        const exercise = work.get(choice.exerciseId);
        if (!name || !exercise) continue;
        const createdKey = `variant:${exercise.id}:${normalizeName(gripOf(name) ?? name)}`;
        variantId = created.get(createdKey) ?? null;
        if (!variantId) {
          const grip = gripOf(name);
          const label = grip ?? name;
          const id = uniqueId(`${exercise.id}--${slug(label)}`, takenIds);
          const next = { ...exercise, variants: [...exercise.variants, { id, name: label, synonyms: [], archived: false }] };
          // Une prise rend l'exercice « à prise » : la variante standard devient « Prise moyenne » (§4.3.1).
          work.set(exercise.id, grip ? withMediumGrip(next) : next);
          created.set(createdKey, id);
          variantId = id;
        }
      }

      const perf = draftPerformance(e, variantId);
      if (!perf || performances.some((p) => p.variantId === variantId)) continue;
      performances.push(perf);
      byKey.set(e.key, variantId);
      learnSynonym(work, variantId, e.sourceName);
    }

    for (const [id, exercise] of work) if (exercise !== exercises.find((x) => x.id === id)) changed.add(id);

    const id = draft.sourceId && !takenSessionIds.has(draft.sourceId) ? draft.sourceId : newId();
    takenSessionIds.add(id);
    const cardio = draft.cardio
      .filter((c) => c.include)
      .map((c, i) => draftCardioBlock(c, `${id}-cardio-${i + 1}`))
      .filter((b): b is CardioBlock => b !== null);
    const name = draft.name.trim() || importedSessionName(draft.date);
    sessions.push({
      id,
      name,
      date: draft.date,
      startedAt: draft.startedAt,
      endedAt: draft.endedAt,
      // Ordre d'enregistrement distinct pour chaque séance d'un même import (§7.9).
      createdAt: now + index,
      updatedAt: now + index,
      origin: 'import',
      state: 'done',
      ...(draft.sourceText ? { sourceText: draft.sourceText } : {}),
      performances,
      ...(cardio.length > 0 ? { cardio } : {}),
    });
    variantIds.set(draft.key, byKey);
  });

  return { sessions, exercises: [...changed].map((id) => work.get(id)!), variantIds };
}

// ——— Doublons et contrôles ————————————————————————————————————————

function signature(session: Pick<Session, 'performances' | 'cardio'>): string {
  return [
    ...session.performances.map((p) => `${p.variantId}|${Math.round(p.weightKg * 100)}|${p.reps.join('-')}`),
    ...cardioOf(session).map((b) => `cardio|${b.machineId}|${b.incline ?? ''}|${b.minutes}`),
  ]
    .sort()
    .join('§');
}

/**
 * Doublons potentiels (§11.9) : séance terminée de même identifiant, ou de même date
 * avec les mêmes exercices, poids et répétitions, et le même cardio.
 */
export function findDuplicates(candidate: Session, existing: readonly Session[], sourceId: string | null = candidate.id): Session[] {
  const sig = signature(candidate);
  return existing.filter(
    (s) => s.state === 'done' && ((sourceId !== null && s.id === sourceId) || (s.date === candidate.date && signature(s) === sig)),
  );
}

/**
 * Statut que chaque performance obtiendra une fois importée (§11.8), calculé par le moteur
 * en rejouant l'historique complété des brouillons. null : performance partielle ou inexploitable.
 */
export function previewEvaluations(
  drafts: readonly DraftSession[],
  exercises: readonly Exercise[],
  sessions: readonly Session[],
): Map<string, Map<string, Evaluation | null>> {
  const result = finalizeDrafts(drafts, exercises, sessions, Date.now());
  const all = [...exercises.filter((e) => !result.exercises.some((x) => x.id === e.id)), ...result.exercises];
  const replay = rebuildProfile([...sessions, ...result.sessions], buildEngineSettings(all));
  const out = new Map<string, Map<string, Evaluation | null>>();
  drafts.forEach((draft, i) => {
    const sessionId = result.sessions[i]!.id;
    const byKey = new Map<string, Evaluation | null>();
    for (const [key, variantId] of result.variantIds.get(draft.key) ?? []) {
      byKey.set(key, replay.evaluations.find((ev) => ev.sessionId === sessionId && ev.variantId === variantId) ?? null);
    }
    out.set(draft.key, byKey);
  });
  return out;
}
