/**
 * Programme de la semaine (version 1.64.0) : séances prévues dans l'ordre de priorité, salle et maison, sans jour,
 * collées depuis le texte écrit par Claude à partir de l'export pour le coach (§19.13). Chaque séance est une séance
 * prévue (§5.9) : charge et cible données par le moteur au démarrage. Elle est faite quand une séance démarrée à partir
 * d'elle est terminée avec au moins une série ou un cardio ; le programme reste actif jusqu'au collage suivant, qui le
 * remplace (l'ancien est gardé, un seul, pour l'export pour le coach). Fonctions pures.
 */
import type { Exercise, PlanItem, ProgramSession, Session, WeekProgram } from '../domain/types';
import { cardioErrors, makeCardioBlock } from '../cardio/model';
import { indexVariants } from '../library/catalog';
import { MUSCLE_GROUP_LABELS } from '../library/seed';
import { learnSynonym } from '../transfer/synonyms';
import { consumesPlan, planErrors } from './model';
import type { ProgramDraft } from './programDraft';

/** Séances terminées réalisant cette séance du programme, de la plus ancienne à la plus récente. */
export function programSessionDone(ps: Pick<ProgramSession, 'id'>, sessions: readonly Session[]): Session[] {
  return sessions.filter((s) => consumesPlan(s, ps.id)).sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0));
}

export function doneCount(program: WeekProgram, sessions: readonly Session[]): number {
  return program.sessions.filter((ps) => programSessionDone(ps, sessions).length > 0).length;
}

export const atHome = (ps: Pick<ProgramSession, 'location'>): boolean => ps.location === 'maison';

/** Remplace une séance du programme (modifiée à la préparation). */
export function updateProgramSession(program: WeekProgram, ps: ProgramSession, now: number): WeekProgram {
  return { ...program, sessions: program.sessions.map((s) => (s.id === ps.id ? ps : s)), updatedAt: now };
}

export function removeProgramSession(program: WeekProgram, id: string, now: number): WeekProgram {
  return { ...program, sessions: program.sessions.filter((s) => s.id !== id), updatedAt: now };
}

/** Nouveau programme collé : l'ancien devient le précédent, marqué remplacé ; un précédent plus ancien est oublié. */
export function replaceProgram(current: WeekProgram | null, next: WeekProgram, now: number): { program: WeekProgram; previous: WeekProgram | null } {
  return { program: next, previous: current ? { ...current, replacedAt: now } : null };
}

/** Titre d'une séance sans titre : ses groupes principaux, dans l'ordre (« Dos, Biceps »), ou « Cardio ». */
export function fallbackTitle(items: readonly PlanItem[], exercises: readonly Exercise[]): string {
  const refs = indexVariants(exercises);
  const groups: string[] = [];
  for (const item of items) {
    if (item.kind !== 'exercise') continue;
    const group = refs.get(item.variantId)?.exercise.primaryGroup;
    const label = group ? MUSCLE_GROUP_LABELS[group] : undefined;
    if (label && !groups.includes(label)) groups.push(label);
  }
  return groups.length > 0 ? groups.join(', ') : 'Cardio';
}

/**
 * Programme enregistrable depuis l'aperçu (sans point bloquant : l'appelant le vérifie). Un nom retenu à la main
 * (proposition prise, autre choix) est mémorisé comme synonyme, comme à l'import de notes (§11.7) : `exercises` rend
 * les exercices modifiés. Un exercice en double dans une séance est gardé une fois.
 */
export function finalizeProgram(
  draft: ProgramDraft,
  exercises: readonly Exercise[],
  now: number,
  newId: () => string,
): { program: WeekProgram; exercises: Exercise[] } {
  const work = new Map(exercises.map((e) => [e.id, e]));
  const sessions: ProgramSession[] = [];
  for (const s of draft.sessions) {
    if (s.removed || s.location === null) continue;
    const items: PlanItem[] = [];
    const seen = new Set<string>();
    for (const item of s.items) {
      if (item.removed) continue;
      if (item.kind === 'exercise') {
        if (!item.variantId || seen.has(item.variantId)) continue;
        seen.add(item.variantId);
        items.push(item.sets !== null ? { kind: 'exercise', variantId: item.variantId, sets: item.sets } : { kind: 'exercise', variantId: item.variantId });
        if (item.confirmed) learnSynonym(work, item.variantId, item.name);
      } else if (item.machine) {
        const input = { machine: item.machine, incline: item.incline, minutes: item.minutes, distanceKm: item.distanceKm };
        if (cardioErrors(input).length === 0) items.push({ kind: 'cardio', block: makeCardioBlock(input, newId()) });
      }
    }
    if (items.length === 0) continue;
    sessions.push({
      id: newId(),
      createdAt: now,
      updatedAt: now,
      items,
      pasted: items.map((i) => (i.kind === 'cardio' ? { kind: 'cardio', block: { ...i.block } } : { ...i })),
      title: s.title.trim() || fallbackTitle(items, exercises),
      ...(s.location === 'maison' ? { location: 'maison' as const } : {}),
      ...(s.note ? { note: s.note } : {}),
      ...(s.notAfter.length > 0 ? { notAfter: [...s.notAfter] } : {}),
    });
  }
  const changed = [...work.values()].filter((e) => e !== exercises.find((x) => x.id === e.id));
  return {
    program: { id: newId(), ...(draft.title ? { title: draft.title } : {}), pastedAt: now, updatedAt: now, sessions },
    exercises: changed,
  };
}

// ——— Contrôle (base, sauvegarde) ——————————————————————————————————————

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

function sessionErrors(value: unknown, path: string): string[] {
  const errors = planErrors(value, path);
  if (errors.length > 0) return errors;
  const o = value as Record<string, unknown>;
  if (!isStr(o.title) || !o.title.trim()) errors.push(`${path}.title invalide.`);
  if (o.note !== undefined && !isStr(o.note)) errors.push(`${path}.note invalide.`);
  if (o.notAfter !== undefined && !(Array.isArray(o.notAfter) && o.notAfter.every((a) => isStr(a) && a.trim()))) errors.push(`${path}.notAfter invalide.`);
  if (!Array.isArray(o.pasted)) errors.push(`${path}.pasted invalide.`);
  else errors.push(...planErrors({ id: o.id, createdAt: o.createdAt, updatedAt: o.updatedAt, items: o.pasted }, `${path}.pasted`).map((e) => e.replace(`${path}.pasted.items`, `${path}.pasted`)));
  return errors;
}

/** Contrôle d'un programme enregistré ou importé. Liste vide = valide. */
export function programErrors(value: unknown, path = 'program'): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return [`${path} invalide.`];
  const o = value as Record<string, unknown>;
  const errors: string[] = [];
  if (!isStr(o.id) || !o.id) errors.push(`${path}.id manquant.`);
  if (o.title !== undefined && !isStr(o.title)) errors.push(`${path}.title invalide.`);
  if (!isNum(o.pastedAt)) errors.push(`${path}.pastedAt invalide.`);
  if (!isNum(o.updatedAt)) errors.push(`${path}.updatedAt invalide.`);
  if (o.replacedAt !== undefined && !isNum(o.replacedAt)) errors.push(`${path}.replacedAt invalide.`);
  if (!Array.isArray(o.sessions)) return [...errors, `${path}.sessions invalide.`];
  o.sessions.forEach((s, i) => errors.push(...sessionErrors(s, `${path}.sessions[${i}]`)));
  const ids = o.sessions.map((s) => (s as { id?: unknown } | null)?.id);
  if (new Set(ids).size !== ids.length) errors.push(`${path} : séance en double.`);
  return errors;
}

/** Programme lu dans la base ou une sauvegarde ; invalide ou absent → aucun programme. */
export function sanitizeProgram(value: unknown): WeekProgram | null {
  return value !== null && value !== undefined && programErrors(value).length === 0 ? (value as WeekProgram) : null;
}

/** Exercices-variantes d'un programme, pour vérifier qu'ils existent (sauvegarde). */
export function programVariantIds(program: WeekProgram): string[] {
  return program.sessions.flatMap((s) => [...s.items, ...s.pasted]).flatMap((i) => (i.kind === 'exercise' ? [i.variantId] : []));
}
