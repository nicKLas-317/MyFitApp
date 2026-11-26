/**
 * Ordre de la liste d'ajout d'un exercice (séance, séance prévue, version 1.49.0) : favoris, puis exercices déjà faits
 * au lieu de la séance, du plus récent au plus ancien, puis tous les autres, chacun une seule fois. Fonctions pures.
 * La bibliothèque (onglet Plus) garde son ordre (récents, favoris, groupes).
 */
import { localDate, parseIsoDay, sessionStartTime } from '../domain/calendar';
import type { MuscleGroup, Session } from '../domain/types';
import { subGroupsOf, subGroupWeights, type SubGroup, type SubGroupInfo } from '../analysis/subGroups';
import { compareSessions } from '../engine/replay';
import { displayName, type VariantRef } from './catalog';
import { MUSCLE_GROUP_LABELS } from './seed';
import { gripOf } from './text';

export type PickTier = 'favoris' | 'recents' | 'tous';

export const PICK_TIER_TITLES: Record<PickTier, string> = {
  favoris: 'Favoris',
  recents: 'Récents',
  tous: 'Tous les exercices',
};

/**
 * Exercices-variantes faits dans les séances terminées du lieu (salle, ou maison), du plus récent au plus ancien, dans
 * l'ordre du moteur (§7.9). Une performance sans série (exercice resté sans série, performance partielle importée)
 * compte : l'exercice a été fait ou noté ce jour-là.
 */
export function recentAt(sessions: readonly Session[], home: boolean): string[] {
  const ids: string[] = [];
  const done = sessions
    .filter((s) => s.state === 'done' && (s.location === 'maison') === home)
    .sort((a, b) => compareSessions(b, a));
  for (const s of done) for (const p of s.performances) if (!ids.includes(p.variantId)) ids.push(p.variantId);
  return ids;
}

/**
 * Favori compatible avec le lieu de la séance (version 1.57.0) : déjà fait à ce lieu (`recent`), ou jamais fait nulle
 * part. Un favori fait seulement à l'autre lieu (`elsewhere` : les abdos faits à la maison, en séance à la salle)
 * passe dans « Tous les exercices », et ne départage plus une recherche.
 */
export function favoriteHere(ref: VariantRef, here: ReadonlySet<string>, elsewhere: ReadonlySet<string>): boolean {
  return !!ref.variant.favorite && (here.has(ref.variant.id) || !elsewhere.has(ref.variant.id));
}

/**
 * Répartit une liste déjà ordonnée (bibliothèque par groupe, liste complète ou filtrée, sans texte) : favoris dans
 * cet ordre, puis les autres exercices faits, du plus récent au plus ancien (`recent`), puis le reste dans cet ordre.
 * Chaque exercice-variante une seule fois ; seules les parts non vides sont renvoyées. Version 1.57.0 : seulement les
 * favoris compatibles avec le lieu (`favoriteHere`) en tête ; un autre favori est classé comme les autres exercices.
 */
export function pickerTiers<T>(items: readonly T[], refOf: (item: T) => VariantRef, recent: readonly string[], elsewhere: readonly string[] = []): { tier: PickTier; items: T[] }[] {
  const rank = new Map(recent.map((id, i) => [id, i]));
  const here = new Set(recent);
  const away = new Set(elsewhere);
  const fav = (item: T) => favoriteHere(refOf(item), here, away);
  const seen = new Set<string>();
  const unique = items.filter((item) => {
    const id = refOf(item).variant.id;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const favoris = unique.filter(fav);
  const recents = unique
    .filter((item) => !fav(item) && rank.has(refOf(item).variant.id))
    .sort((a, b) => rank.get(refOf(a).variant.id)! - rank.get(refOf(b).variant.id)!);
  const tous = unique.filter((item) => !fav(item) && !rank.has(refOf(item).variant.id));
  return (
    [
      { tier: 'favoris', items: favoris },
      { tier: 'recents', items: recents },
      { tier: 'tous', items: tous },
    ] as const
  ).filter((t) => t.items.length > 0).map((t) => ({ tier: t.tier, items: [...t.items] }));
}

const GROUP_ORDER = Object.keys(MUSCLE_GROUP_LABELS) as MuscleGroup[];

/**
 * Ordre de la bibliothèque sans recherche (« l'ordre actuel ») : groupe principal dans l'ordre des groupes, puis nom
 * affiché dans l'ordre alphabétique.
 */
export function libraryOrder(refs: readonly VariantRef[]): VariantRef[] {
  const rank = (r: VariantRef) => GROUP_ORDER.indexOf(r.exercise.primaryGroup);
  return [...refs].sort((a, b) => rank(a) - rank(b) || displayName(a).localeCompare(displayName(b), 'fr'));
}

/**
 * Résultats d'une recherche dans la liste d'ajout (version 1.49.1) : la pertinence d'abord ; à pertinence égale, les
 * favoris, puis les exercices faits au lieu de la séance, du plus récent au plus ancien (`recent`), puis l'ordre de la
 * recherche (nom, variante standard d'abord). Sans texte, l'ordre « Favoris / Récents / Tous » (`pickerTiers`) reste.
 */
export function pickerSearchOrder<T>(
  results: readonly T[],
  refOf: (item: T) => VariantRef,
  scoreOf: (item: T) => number,
  recent: readonly string[],
  elsewhere: readonly string[] = [],
): T[] {
  const rank = new Map(recent.map((id, i) => [id, i]));
  const here = new Set(recent);
  const away = new Set(elsewhere);
  const fav = (item: T) => Number(favoriteHere(refOf(item), here, away));
  const recency = (item: T) => rank.get(refOf(item).variant.id) ?? Number.POSITIVE_INFINITY;
  return results
    .map((item, i) => ({ item, i }))
    .sort(
      (a, b) =>
        scoreOf(b.item) - scoreOf(a.item) ||
        fav(b.item) - fav(a.item) ||
        (recency(a.item) === recency(b.item) ? 0 : recency(a.item) < recency(b.item) ? -1 : 1) ||
        a.i - b.i,
    )
    .map((x) => x.item);
}

/**
 * Dernière fois de chaque exercice-variante dans les séances terminées du lieu (salle, ou maison) : début de la séance
 * la plus récente, dans l'ordre du moteur (§7.9). Mêmes performances que `recentAt`.
 */
export function lastDoneAt(sessions: readonly Session[], home: boolean): Map<string, number> {
  const out = new Map<string, number>();
  const done = sessions
    .filter((s) => s.state === 'done' && (s.location === 'maison') === home)
    .sort((a, b) => compareSessions(b, a));
  for (const s of done) for (const p of s.performances) if (!out.has(p.variantId)) out.set(p.variantId, sessionStartTime(s));
  return out;
}

/** Jours civils (heure locale) entre la séance `time` et maintenant : 0 le jour même, 1 la veille. */
export function daysAgo(time: number, now: number): number {
  const day = (t: number) => parseIsoDay(localDate(t), 0, 12).getTime();
  return Math.max(0, Math.round((day(now) - day(time)) / 86_400_000));
}

/** « aujourd’hui », « il y a 12 j » : mention discrète d'un exercice déjà fait (version 1.58.0). */
export function daysAgoLabel(days: number): string {
  return days === 0 ? 'aujourd’hui' : `il y a ${days} j`;
}

/**
 * Sous-groupe d'un exercice-variante dans un groupe : celui qu'il vise le plus (poids le plus fort parmi les
 * sous-groupes du groupe), à égalité le premier dans l'ordre des sous-groupes (curl aux haltères, longue ½ et courte
 * ½ : longue portion ; rowing haltère : largeur). Sans aucun (impossible pour le groupe principal), le premier.
 */
export function mainSubGroup(ref: VariantRef, group: MuscleGroup): SubGroup | null {
  const subs = subGroupsOf(group);
  const weights = subGroupWeights(ref.exercise, ref.variant);
  let best: SubGroupInfo | null = null;
  for (const s of subs) if ((weights[s.id] ?? 0) > (best ? (weights[best.id] ?? 0) : 0)) best = s;
  return (best ?? subs[0])?.id ?? null;
}

export interface SubGroupSection<T> {
  sub: SubGroupInfo;
  /** Séries du sous-groupe sur les 4 dernières semaines terminées (« Par groupe musculaire »). */
  sets: number;
  /** Déjà faits au lieu de la séance, du moins récent au plus récent, avec les jours depuis la dernière fois. */
  done: { item: T; days: number }[];
  /** Jamais faits au lieu de la séance, dans l'ordre reçu ; `elsewhere` : faits seulement à l'autre lieu. */
  never: { item: T; elsewhere: boolean }[];
}

/**
 * Liste d'ajout avec un filtre de groupe (précision validée, version 1.58.0, §5.16) : une section par sous-groupe du
 * groupe, du moins travaillé au plus travaillé sur les 4 dernières semaines terminées (`sets`, même calcul que « Par
 * groupe musculaire »), à égalité dans l'ordre des sous-groupes ; chaque exercice-variante une seule fois, dans le
 * sous-groupe qu'il vise le plus (`mainSubGroup`). Dans chaque section : les exercices déjà faits au lieu de la séance
 * (`last`, début de la dernière séance), du moins récent au plus récent ; les prises d'un même exercice prennent la
 * date de la plus récente, pour rester ensemble (elles sont regroupées à l'affichage) ; puis les jamais faits, dans
 * l'ordre reçu (bibliothèque). Seules les sections non vides sont renvoyées.
 */
export function pickerSubGroupSections<T>(
  items: readonly T[],
  refOf: (item: T) => VariantRef,
  group: MuscleGroup,
  sets: ReadonlyMap<SubGroup, number>,
  last: ReadonlyMap<string, number>,
  elsewhere: ReadonlySet<string>,
  now: number,
): SubGroupSection<T>[] {
  const seen = new Set<string>();
  const unique = items.filter((item) => {
    const id = refOf(item).variant.id;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const keyOf = (r: VariantRef) => (gripOf(r.variant.name) ? `grips:${r.exercise.id}` : r.variant.id);
  const order = subGroupsOf(group);
  const sections = order.map((sub) => {
    const mine = unique.filter((item) => mainSubGroup(refOf(item), group) === sub.id);
    const latest = new Map<string, number>();
    for (const item of mine) {
      const t = last.get(refOf(item).variant.id);
      if (t !== undefined) latest.set(keyOf(refOf(item)), Math.max(latest.get(keyOf(refOf(item))) ?? t, t));
    }
    const done = mine
      .filter((item) => last.has(refOf(item).variant.id))
      .map((item, i) => ({ item, i, key: latest.get(keyOf(refOf(item)))!, own: last.get(refOf(item).variant.id)! }))
      .sort((a, b) => a.key - b.key || a.own - b.own || a.i - b.i)
      .map((x) => ({ item: x.item, days: daysAgo(x.key, now) }));
    const never = mine
      .filter((item) => !last.has(refOf(item).variant.id))
      .map((item) => ({ item, elsewhere: elsewhere.has(refOf(item).variant.id) }));
    return { sub, sets: sets.get(sub.id) ?? 0, done, never };
  });
  return sections
    .map((s, i) => ({ s, i }))
    .filter((x) => x.s.done.length + x.s.never.length > 0)
    .sort((a, b) => a.s.sets - b.s.sets || a.i - b.i)
    .map((x) => x.s);
}
