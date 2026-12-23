/**
 * Export « coach » (§19.13, version 1.66.0) : le programme de la semaine (§5.20) actif pendant la semaine exportée, et
 * le précédent s'il a été remplacé pendant elle. Pour chaque séance : ce que Claude avait écrit (tel que collé), faite
 * (date et jour, les deux dates si elle a été refaite) ou pas faite, et les écarts : exercices retirés ou ajoutés,
 * variante changée, séries différentes de celles prévues, cardio non fait, ajouté ou changé. Deux exercices différents
 * ne sont jamais dits « remplacés » : le retiré et l'ajouté sont listés, Claude fait le lien. Arrêté au dimanche soir
 * (`sessions` : séances terminées jusque-là). Calcul pur.
 */
import { cardioOf, formatCardio } from '../cardio/model';
import { localDate } from '../domain/calendar';
import type { CardioBlock, Exercise, PlanItem, ProgramSession, Session, SessionPlan, WeekProgram } from '../domain/types';
import { resolveConfig, type EngineSettings } from '../engine';
import { displayName, indexVariants, variantLabel, type VariantRef } from '../library/catalog';
import { programSessionDone } from '../plan/program';
import { weekday } from './coachFormat';
import type { ReportPeriod } from './reportPeriod';

interface Ctx {
  refs: Map<string, VariantRef>;
  settings: EngineSettings;
}

const exerciseIds = (items: readonly PlanItem[]) => items.flatMap((i) => (i.kind === 'exercise' ? [i.variantId] : []));
const cardioBlocks = (items: readonly PlanItem[]) => items.flatMap((i) => (i.kind === 'cardio' ? [i.block] : []));

/** « Curl biceps haltères », « Tirage vertical — Prise serrée · 2 séries », « Tapis de marche · inclinaison haute · 10 min ». */
function itemText(ctx: Ctx, item: PlanItem): string {
  if (item.kind === 'cardio') return formatCardio(item.block);
  return `${displayName(ctx.refs.get(item.variantId))}${item.sets !== undefined ? ` · ${item.sets} séries` : ''}`;
}

/**
 * Écarts entre deux listes d'exercices : `removed` (dans `from`, pas dans `to`) et `added` ; une variante changée du
 * même exercice (« Tirage vertical : Prise serrée → Prise moyenne ») plutôt qu'un retiré et un ajouté.
 */
function exerciseDiff(ctx: Ctx, from: readonly string[], to: readonly string[], labels: { removed: string; added: string; variant: string }): string[] {
  const removed = from.filter((v) => !to.includes(v));
  const added = to.filter((v) => !from.includes(v));
  const out: string[] = [];
  const paired = new Set<string>();
  for (const r of removed) {
    const ref = ctx.refs.get(r);
    const a = added.find((x) => !paired.has(x) && ref && ctx.refs.get(x)?.exercise.id === ref.exercise.id);
    if (a && ref) {
      paired.add(a);
      paired.add(r);
      out.push(`${labels.variant} : ${ref.exercise.name} : ${variantLabel(ref) ?? 'Standard'} → ${variantLabel(ctx.refs.get(a)!) ?? 'Standard'}`);
    }
  }
  for (const r of removed) if (!paired.has(r)) out.push(`${labels.removed} : ${displayName(ctx.refs.get(r))}`);
  for (const a of added) if (!paired.has(a)) out.push(`${labels.added} : ${displayName(ctx.refs.get(a))}`);
  return out;
}

/** Cardio : prévu pas fait, ajouté, changé (même bloc, autre machine, durée ou inclinaison). */
function cardioDiff(from: readonly CardioBlock[], to: readonly CardioBlock[], labels: { removed: string; added: string; changed: string }): string[] {
  const out: string[] = [];
  for (const b of from) {
    const other = to.find((x) => x.id === b.id);
    if (!other) out.push(`${labels.removed} : ${formatCardio(b)}`);
    else if (formatCardio(other) !== formatCardio(b)) out.push(`${labels.changed} : ${formatCardio(b)} → ${formatCardio(other)}`);
  }
  for (const b of to) if (!from.some((x) => x.id === b.id)) out.push(`${labels.added} : ${formatCardio(b)}`);
  return out;
}

/** Séries prévues d'un exercice de la séance : celles du programme, sinon son nombre de séries standard. */
function plannedSets(ctx: Ctx, ps: ProgramSession, variantId: string): number {
  const find = (items: readonly PlanItem[]) => items.find((i): i is Extract<PlanItem, { kind: 'exercise' }> => i.kind === 'exercise' && i.variantId === variantId);
  return find(ps.items)?.sets ?? find(ps.pasted)?.sets ?? resolveConfig(ctx.settings, variantId).sets;
}

/** Écarts d'une séance faite par rapport au programme collé : avant le démarrage, puis pendant la séance. */
function realisationGaps(ctx: Ctx, ps: ProgramSession, s: Session): string[] {
  const pasted = exerciseIds(ps.pasted);
  const started = s.fromPlan?.variantIds ?? exerciseIds(ps.items);
  const done = s.performances.filter((p) => p.reps.length > 0 || p.partial).map((p) => p.variantId);
  const sets = s.performances
    .filter((p) => p.reps.length > 0 && started.includes(p.variantId))
    .flatMap((p) => {
      const planned = plannedSets(ctx, ps, p.variantId);
      return p.reps.length !== planned ? [`${displayName(ctx.refs.get(p.variantId))} : ${p.reps.length} série${p.reps.length > 1 ? 's' : ''} au lieu de ${planned}`] : [];
    });
  return [
    ...exerciseDiff(ctx, pasted, started, { removed: 'Retiré avant le démarrage', added: 'Ajouté avant le démarrage', variant: 'Variante changée avant le démarrage' }),
    ...exerciseDiff(ctx, started, done, { removed: 'Prévu, pas fait', added: 'Ajouté pendant la séance', variant: 'Variante changée pendant la séance' }),
    ...sets,
    ...cardioDiff(cardioBlocks(ps.pasted), cardioOf(s), { removed: 'Cardio prévu, pas fait', added: 'Cardio ajouté', changed: 'Cardio changé' }),
  ];
}

/** Modifications d'une séance pas encore faite, par rapport au programme collé. */
function pendingChanges(ctx: Ctx, ps: ProgramSession): string[] {
  return [
    ...exerciseDiff(ctx, exerciseIds(ps.pasted), exerciseIds(ps.items), { removed: 'Retiré', added: 'Ajouté', variant: 'Variante changée' }),
    ...cardioDiff(cardioBlocks(ps.pasted), cardioBlocks(ps.items), { removed: 'Cardio retiré', added: 'Cardio ajouté', changed: 'Cardio changé' }),
  ];
}

function programView(ctx: Ctx, program: WeekProgram, sessions: readonly Session[], end: number) {
  const replaced = program.replacedAt !== undefined && program.replacedAt < end ? program.replacedAt : null;
  const done = program.sessions.map((ps) => programSessionDone(ps, sessions));
  return {
    ...(program.title ? { titre: program.title } : {}),
    colle_le: localDate(program.pastedAt),
    ...(replaced !== null ? { remplace_le: localDate(replaced) } : {}),
    etat: replaced !== null ? 'remplacé par un nouveau programme' : 'en cours à la fin de la semaine',
    seances_faites: `${done.filter((d) => d.length > 0).length} sur ${program.sessions.length}`,
    seances: program.sessions.map((ps, i) => {
      const changes = done[i]!.length === 0 ? pendingChanges(ctx, ps) : [];
      return {
        numero: i + 1,
        lieu: ps.location === 'maison' ? 'maison' : 'salle',
        titre: ps.title,
        ...(ps.note ? { note: ps.note } : {}),
        ...(ps.notAfter && ps.notAfter.length > 0 ? { pas_le_lendemain_de: ps.notAfter } : {}),
        prevu: ps.pasted.map((item) => itemText(ctx, item)),
        faite: done[i]!.length > 0,
        ...(done[i]!.length > 0 ? { faite_le: done[i]!.map((s) => ({ date: s.date, jour: weekday(s.date), ecarts: realisationGaps(ctx, ps, s) })) } : {}),
        ...(changes.length > 0 ? { modifiee_dans_l_appli: changes } : {}),
      };
    }),
  };
}

/**
 * Programmes actifs pendant la semaine exportée, du plus ancien au plus récent : le précédent, s'il a été remplacé
 * pendant la semaine (ou après elle : il était alors encore en cours le dimanche soir), puis le programme en cours,
 * s'il a été collé avant la fin de la semaine. Un programme collé après le dimanche soir n'y est pas.
 */
export function coachPrograms(
  args: { current: WeekProgram | null; previous: WeekProgram | null; sessions: readonly Session[]; exercises: readonly Exercise[]; settings: EngineSettings },
  period: ReportPeriod,
) {
  const start = period.start.getTime();
  const end = period.next.getTime();
  const ctx: Ctx = { refs: indexVariants(args.exercises), settings: args.settings };
  const active = [args.previous, args.current].filter(
    (p): p is WeekProgram => p !== null && p.pastedAt < end && (p.replacedAt === undefined || p.replacedAt >= start),
  );
  if (active.length === 0) return 'aucun programme collé pendant la semaine exportée';
  return active.map((p) => programView(ctx, p, args.sessions, end));
}

/**
 * Séances prévues (§5.9, version 1.68.0), une par lieu au plus, telles qu'elles sont au moment de l'export (pas à la fin
 * de la semaine exportée : elles ne sont pas encore faites).
 */
export function coachPlans(plans: readonly SessionPlan[], exercises: readonly Exercise[], settings: EngineSettings) {
  if (plans.length === 0) return 'aucune séance prévue au moment de l’export';
  const ctx: Ctx = { refs: indexVariants(exercises), settings };
  return plans.map((plan) => ({
    lieu: plan.location === 'maison' ? 'maison' : 'salle',
    preparee_le: localDate(plan.createdAt),
    prevu: plan.items.map((item) => itemText(ctx, item)),
  }));
}

/** « Séance 3 · Salle · Pectoraux, triceps, épaules » : la séance du programme d'origine d'une séance, s'il y en a une. */
export function programOrigins(programs: readonly (WeekProgram | null)[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of programs) {
    if (!p) continue;
    p.sessions.forEach((ps, i) => out.set(ps.id, `Séance ${i + 1} · ${ps.location === 'maison' ? 'Maison' : 'Salle'} · ${ps.title}`));
  }
  return out;
}
