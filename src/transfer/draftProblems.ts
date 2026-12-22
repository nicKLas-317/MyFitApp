/** Contrôles du brouillon d'import : erreurs bloquantes et avertissements (§11.8). Découpé de `draft.ts` en version 1.62.3, sans changement. */
import type { Exercise, Session } from '../domain/types';
import { cardioOf, isValidDistance, isValidMinutes } from '../cardio/model';
import { resolveConfig, validatePerformance, type Profile } from '../engine';
import { buildEngineSettings } from '../library/catalog';
import { validateVariantName } from '../library/edit';
import { isIsoDate } from '../session/format';
import { WEIGHT_CONFIRM_RATIO } from '../session/ops';
import { gripOf, normalizeName } from '../library/text';
import { finalizeDrafts, findDuplicates } from './draftFinalize';
import type { DraftCardio, DraftExercise, DraftSession } from './draftTypes';

export interface DraftProblem {
  level: 'error' | 'warning';
  code: string;
  /** Exercice concerné ; absent pour un problème qui concerne la séance. */
  exerciseKey?: string;
  message: string;
}

export interface ProblemContext {
  exercises: readonly Exercise[];
  sessions: readonly Session[];
  profile: Profile;
}

const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

function exerciseProblems(e: DraftExercise, ctx: ProblemContext): DraftProblem[] {
  const list: DraftProblem[] = [];
  const err = (code: string, message: string) => list.push({ level: 'error', code, exerciseKey: e.key, message });
  const warn = (code: string, message: string) => list.push({ level: 'warning', code, exerciseKey: e.key, message });

  const choice = e.choice;
  if (!choice) {
    if (e.match.confidence === 'ambiguous') err('choose_exercise', 'Plusieurs exercices possibles : choisis le bon.');
    else err('choose_exercise', 'Exercice non reconnu : choisis-en un ou crée-le.');
  } else if (choice.kind === 'variant') {
    if (!ctx.exercises.some((x) => x.variants.some((v) => v.id === choice.variantId))) err('unknown_variant', 'Exercice introuvable.');
    else if (e.match.confidence === 'probable' && choice.variantId === e.match.suggestion) {
      warn('probable_match', 'Correspondance probable : vérifie l’exercice.');
    }
  } else if (choice.kind === 'new_exercise') {
    const name = normalizeName(choice.name);
    if (!name) err('new_exercise_name', 'Nom du nouvel exercice manquant.');
    else if (ctx.exercises.some((x) => normalizeName(x.name) === name)) {
      err('new_exercise_exists', 'Un exercice porte déjà ce nom : sélectionne-le.');
    }
    if (!choice.primaryGroup) err('new_exercise_group', 'Choisis le groupe musculaire du nouvel exercice.');
  } else {
    const exercise = ctx.exercises.find((x) => x.id === choice.exerciseId);
    const name = normalizeName(choice.name);
    if (!exercise) err('unknown_variant', 'Exercice introuvable.');
    else if (!name) err('new_variant_name', 'Nom de la nouvelle variante manquant.');
    else if (validateVariantName(exercise, choice.name) === 'name_taken') {
      err('new_variant_exists', 'Cette variante existe déjà : sélectionne-la.');
    } else {
      warn('new_variant', `Nouvelle variante « ${choice.name.trim()} » de « ${exercise.name} », avec son propre historique.`);
    }
  }

  if (e.weightKg === null) {
    if (e.reps === null && e.targetReps === null) {
      err('no_data', e.issues.includes('ambiguous_format') ? 'Ligne non comprise : saisis les valeurs ou exclus l’exercice.' : 'Aucune performance trouvée : complète ou exclus l’exercice.');
    } else err('missing_weight', 'Poids manquant.');
  } else if (!Number.isFinite(e.weightKg) || e.weightKg <= 0) {
    err('invalid_weight', 'Poids invalide.');
  } else if (e.reps === null) {
    warn('partial', 'Poids seul : historique partiel, sans effet sur la progression.');
  } else if (e.targetReps === null || e.plannedSets === null) {
    err('missing_target', 'Nombre de séries ou cible manquant.');
  } else if (e.reps.length === 0) {
    err('no_sets', 'Aucune série.');
  } else {
    const errors = validatePerformance({ variantId: '', weightKg: e.weightKg, targetReps: e.targetReps, plannedSets: e.plannedSets, reps: e.reps, feeling: e.feeling });
    if (errors.includes('reps_above_target')) err('reps_above_target', 'Une série dépasse la cible.');
    if (errors.includes('too_many_sets')) err('too_many_sets', 'Plus de séries réalisées que de séries prévues.');
    if (errors.some((x) => x === 'invalid_target' || x === 'invalid_planned_sets' || x === 'invalid_reps')) {
      err('invalid_numbers', 'Séries ou répétitions invalides.');
    }
    if (errors.length === 0 && e.reps.length < e.plannedSets) {
      warn('incomplete', `Séance incomplète (${e.reps.length} série${e.reps.length > 1 ? 's' : ''} sur ${e.plannedSets}) : orange.`);
    }
    if (e.issues.includes('target_inferred')) warn('target_inferred', `Cible déduite de la meilleure série (${e.targetReps}) : à vérifier.`);
  }

  if (!e.checksConfirmed) for (const note of e.toConfirm) err('to_confirm', `À confirmer : ${note}`);

  // Exercice assisté (§7.12) : la charge saisie est une aide.
  const assisted = choice?.kind === 'variant' && resolveConfig(buildEngineSettings(ctx.exercises), choice.variantId).assisted;
  if (assisted) warn('assisted', 'Exercice assisté : la charge est une aide (moins d’aide = plus dur).');
  else if (e.assistedHint) warn('assisted_mismatch', 'La source indique une charge d’aide, mais cet exercice n’est pas réglé comme assisté : vérifie.');

  if (!e.feelingConfirmed) {
    if (e.issues.includes('feeling_conflict')) err('feeling_conflict', 'Ressenti et symbole contradictoires : choisis le ressenti.');
    else err('unknown_symbol', `Symbole « ${e.feelingSymbol ?? ''} » non reconnu : choisis le ressenti.`);
  } else if (e.feeling === 'inconnu' && e.reps !== null) {
    warn('no_feeling', 'Ressenti absent : la performance sera orange et ne validera pas.');
  }

  if (choice?.kind === 'variant' && e.weightKg !== null && e.weightKg > 0) {
    const previous = ctx.profile.variants[choice.variantId]?.palier.weightKg;
    if (previous !== undefined && Math.abs(e.weightKg - previous) / previous > WEIGHT_CONFIRM_RATIO) {
      warn('weight_gap', `Poids très différent du dernier utilisé (${fmt(previous)} kg) : vérifie.`);
    }
  }
  return list;
}

/** Problèmes d'un brouillon : les erreurs bloquent l'import, les avertissements informent. */
export function draftProblems(draft: DraftSession, ctx: ProblemContext): DraftProblem[] {
  const list: DraftProblem[] = [];
  if (!isIsoDate(draft.date)) list.push({ level: 'error', code: 'date_invalid', message: 'Date invalide.' });
  else if (!draft.dateConfirmed) list.push({ level: 'error', code: 'date_unconfirmed', message: 'Confirme la date de la séance.' });
  if (draft.dateYearAssumed) list.push({ level: 'warning', code: 'date_year_assumed', message: 'Année absente des notes : vérifie-la.' });

  const included = draft.exercises.filter((e) => e.include);
  const cardio = draft.cardio.filter((c) => c.include);
  if (included.length === 0 && cardio.length === 0) list.push({ level: 'error', code: 'no_exercise', message: 'Aucun exercice à importer.' });
  for (const c of cardio) list.push(...cardioProblems(c));

  const seen = new Set<string>();
  for (const e of included) {
    list.push(...exerciseProblems(e, ctx));
    const id = e.choice?.kind === 'variant' ? e.choice.variantId : e.choice?.kind === 'new_variant' ? `${e.choice.exerciseId}:${normalizeName(gripOf(e.choice.name) ?? e.choice.name)}` : e.choice ? `new:${normalizeName(e.choice.name)}` : null;
    if (id !== null) {
      if (seen.has(id)) list.push({ level: 'error', code: 'duplicate_exercise', exerciseKey: e.key, message: 'Exercice déjà présent dans cette séance : exclus-en un.' });
      seen.add(id);
    }
  }

  if (!draft.allowDuplicate && isIsoDate(draft.date)) {
    const { sessions } = finalizeDrafts([draft], ctx.exercises, ctx.sessions, 0);
    const candidate = sessions[0];
    if (candidate && (candidate.performances.length > 0 || cardioOf(candidate).length > 0) && findDuplicates(candidate, ctx.sessions, draft.sourceId).length > 0) {
      list.push({ level: 'error', code: 'duplicate_session', message: 'Une séance identique existe déjà à cette date.' });
    }
  }
  return list;
}

function cardioProblems(c: DraftCardio): DraftProblem[] {
  const list: DraftProblem[] = [];
  const err = (code: string, message: string) => list.push({ level: 'error', code, exerciseKey: c.key, message });
  if (!c.machine) err('cardio_machine', 'Machine de cardio non reconnue : choisis-la.');
  else if (c.machine.incline && c.incline === null) err('cardio_incline', 'Inclinaison non précisée : choisis Moyenne ou Haute.');
  if (!isValidMinutes(c.minutes)) err('cardio_minutes', 'Durée manquante ou invalide (en minutes entières).');
  if (c.distanceKm !== null && !isValidDistance(c.distanceKm)) err('cardio_distance', 'Distance invalide.');
  return list;
}

export function hasBlockingProblems(problems: readonly DraftProblem[]): boolean {
  return problems.some((p) => p.level === 'error');
}
