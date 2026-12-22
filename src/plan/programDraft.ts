/**
 * Aperçu d'un programme de la semaine collé (version 1.64.0) : chaque ligne rapprochée de la bibliothèque et des
 * machines de cardio, ce qui reste à vérifier relevé, rien d'enregistré avant validation. Fonctions pures.
 *
 * Un exercice est reconnu d'abord par le nom affiché dans l'appli (« Tirage vertical — Prise serrée »), puis par le
 * rapprochement de l'import de notes (synonymes, lexique, prise ou angle écrits dans le nom, §11.11 A). Ce qui n'est
 * pas sûr est à vérifier : la proposition (le plus proche de la bibliothèque) est à prendre, à remplacer ou à retirer.
 * Le programme ne crée jamais d'exercice ni de variante : une variante inconnue propose la variante standard.
 */
import type { CardioMachine, Exercise, Incline } from '../domain/types';
import { matchCardioMachine, readIncline, isValidMinutes } from '../cardio/model';
import { displayName, indexVariants } from '../library/catalog';
import { normalizeName } from '../library/text';
import { matchExercise } from '../transfer/match';
import { chooseVariant } from '../transfer/draftMatch';
import { parseProgram, type ParsedProgramLine } from './programParse';

/** Pourquoi un exercice est à vérifier ; null : reconnu sans doute possible. */
export type ProgramCheck =
  | { kind: 'unknown' }
  | { kind: 'probable' }
  | { kind: 'variant'; name: string }
  | { kind: 'ambiguous' };

export interface ProgramDraftExercise {
  kind: 'exercise';
  key: string;
  line: string;
  name: string;
  sets: number | null;
  setsInvalid: boolean;
  /** Exercice-variante proposé (reconnu, ou le plus proche). */
  proposal: string | null;
  /** Autres exercices possibles (nom qui hésite entre plusieurs). */
  candidates: string[];
  check: ProgramCheck | null;
  /** Exercice-variante retenu : reconnu, proposition prise, ou choisi à la main. null tant qu'il est à vérifier. */
  variantId: string | null;
  /** Retenu à la main (proposition prise ou autre choix) : mémorisé comme synonyme à l'enregistrement (§11.7). */
  confirmed: boolean;
  removed: boolean;
}

export interface ProgramDraftCardio {
  kind: 'cardio';
  key: string;
  line: string;
  machine: CardioMachine | null;
  /** null : inclinaison mentionnée sans niveau, à choisir (tapis). */
  incline: Incline | null;
  minutes: number;
  distanceKm: number | null;
  removed: boolean;
}

export type ProgramDraftItem = ProgramDraftExercise | ProgramDraftCardio;

export interface ProgramDraftSession {
  key: string;
  location: 'salle' | 'maison' | null;
  title: string;
  note: string | null;
  notAfter: string[];
  items: ProgramDraftItem[];
  removed: boolean;
}

export interface ProgramDraft {
  text: string;
  title: string | null;
  sessions: ProgramDraftSession[];
  ignored: string[];
}

const usable = (exercises: readonly Exercise[]) =>
  exercises.filter((e) => !e.archived).map((e) => ({ ...e, variants: e.variants.filter((v) => !v.archived) })).filter((e) => e.variants.length > 0);

/** Paires de lettres d'un nom normalisé, pour le « plus proche ». */
function bigrams(s: string): string[] {
  const t = ` ${s} `;
  const out: string[] = [];
  for (let i = 0; i < t.length - 1; i += 1) out.push(t.slice(i, i + 2));
  return out;
}

function dice(a: string, b: string): number {
  const x = bigrams(a);
  const y = bigrams(b);
  const pool = new Map<string, number>();
  for (const g of y) pool.set(g, (pool.get(g) ?? 0) + 1);
  let common = 0;
  for (const g of x) {
    const n = pool.get(g) ?? 0;
    if (n > 0) {
      common += 1;
      pool.set(g, n - 1);
    }
  }
  return (2 * common) / (x.length + y.length);
}

/** L'exercice-variante dont le nom (ou un synonyme) ressemble le plus : toujours une proposition, jamais vide. */
export function closestVariant(name: string, exercises: readonly Exercise[]): string | null {
  const target = normalizeName(name);
  let best: { id: string; score: number } | null = null;
  for (const [id, ref] of indexVariants(usable(exercises))) {
    const names = [displayName(ref), ...ref.variant.synonyms, ...(id === ref.exercise.id ? [ref.exercise.name, ...ref.exercise.synonyms] : [])];
    for (const n of names) {
      const score = dice(target, normalizeName(n));
      if (!best || score > best.score) best = { id, score };
    }
  }
  return best?.id ?? null;
}

/** Rapprochement d'une ligne d'exercice avec la bibliothèque. */
export function resolveProgramExercise(line: Extract<ParsedProgramLine, { kind: 'exercise' }>, exercises: readonly Exercise[]): ProgramDraftExercise {
  const list = usable(exercises);
  const base = { kind: 'exercise' as const, key: line.key, line: line.line, name: line.name, sets: line.sets, setsInvalid: line.setsInvalid, confirmed: false, removed: false };
  const wanted = normalizeName(line.name);
  for (const [id, ref] of indexVariants(list)) {
    if (normalizeName(displayName(ref)) === wanted) return { ...base, proposal: id, candidates: [], check: null, variantId: id };
  }
  const match = matchExercise(line.name, list);
  const chosen = chooseVariant(match, line.name, list);
  const choice = chosen.choice;
  if (choice?.kind === 'variant') {
    const sure = (chosen.match.confidence === 'learned' || chosen.match.confidence === 'certain') && chosen.match.unknownWords.length === 0;
    return { ...base, proposal: choice.variantId, candidates: [], check: sure ? null : { kind: 'probable' }, variantId: sure ? choice.variantId : null };
  }
  if (choice?.kind === 'new_variant') {
    const exercise = list.find((e) => e.id === choice.exerciseId);
    const standard = exercise?.variants.find((v) => v.id === exercise.id) ?? exercise?.variants[0];
    return { ...base, proposal: standard?.id ?? null, candidates: [], check: { kind: 'variant', name: choice.name }, variantId: null };
  }
  const candidates = [...new Set(chosen.match.candidates.map((c) => c.variantId))];
  if (candidates.length > 1) return { ...base, proposal: candidates[0]!, candidates: candidates.slice(1, 4), check: { kind: 'ambiguous' }, variantId: null };
  return { ...base, proposal: candidates[0] ?? closestVariant(line.name, list), candidates: [], check: { kind: 'unknown' }, variantId: null };
}

function resolveCardio(line: Extract<ParsedProgramLine, { kind: 'cardio' }>, machines: readonly CardioMachine[]): ProgramDraftCardio {
  const reading = readIncline(line.line);
  return {
    kind: 'cardio',
    key: line.key,
    line: line.line,
    machine: matchCardioMachine(line.line, machines),
    incline: reading.kind === 'level' ? reading.incline : reading.kind === 'absent' ? 'neutre' : null,
    minutes: line.minutes,
    distanceKm: line.distanceKm,
    removed: false,
  };
}

/** Aperçu d'un texte collé. Un exercice déjà présent dans la séance (même exercice-variante) est retiré, et signalé. */
export function programDraft(text: string, exercises: readonly Exercise[], machines: readonly CardioMachine[]): ProgramDraft {
  const parsed = parseProgram(text);
  return {
    text,
    title: parsed.title,
    ignored: parsed.ignored,
    sessions: parsed.sessions.map((s) => ({
      key: s.key,
      location: s.location,
      title: s.title,
      note: s.note,
      notAfter: s.notAfter,
      removed: false,
      items: s.lines.map((l) => (l.kind === 'cardio' ? resolveCardio(l, machines) : resolveProgramExercise(l, exercises))),
    })),
  };
}

/** Le même exercice-variante plus haut dans la séance : celui-ci est en double. */
export function isDuplicate(session: ProgramDraftSession, item: ProgramDraftExercise): boolean {
  if (!item.variantId) return false;
  const index = session.items.indexOf(item);
  return session.items.slice(0, index).some((x) => x.kind === 'exercise' && !x.removed && x.variantId === item.variantId);
}

/** Ce qui bloque l'enregistrement : nombre d'éléments encore à vérifier ou à choisir. */
export function draftBlockers(draft: ProgramDraft): number {
  let n = 0;
  for (const s of draft.sessions) {
    if (s.removed) continue;
    if (s.location === null) n += 1;
    const kept = s.items.filter((i) => !i.removed);
    if (kept.length === 0) n += 1;
    for (const item of kept) {
      if (item.kind === 'exercise' && item.variantId === null) n += 1;
      if (item.kind === 'cardio' && (!item.machine || (item.machine.incline && item.incline === null) || !isValidMinutes(item.minutes))) n += 1;
    }
  }
  if (draft.sessions.every((s) => s.removed)) n += 1;
  return n;
}

export function updateDraftSession(draft: ProgramDraft, key: string, patch: Partial<ProgramDraftSession>): ProgramDraft {
  return { ...draft, sessions: draft.sessions.map((s) => (s.key === key ? { ...s, ...patch } : s)) };
}

export function updateDraftItem(draft: ProgramDraft, sessionKey: string, itemKey: string, patch: Partial<ProgramDraftExercise> | Partial<ProgramDraftCardio>): ProgramDraft {
  return {
    ...draft,
    sessions: draft.sessions.map((s) =>
      s.key !== sessionKey ? s : { ...s, items: s.items.map((i) => (i.key === itemKey ? ({ ...i, ...patch } as ProgramDraftItem) : i)) },
    ),
  };
}
