import { Fragment, useMemo, useState, type ReactNode } from 'react';
import type { Exercise, MuscleGroup } from '../../domain/types';
import { useApp } from '../../app/store';
import { useNow } from '../../app/hooks';
import { recentSubGroups } from '../../analysis/subGroups';
import { setsLabel } from '../../analysis/weekly';
import { displayName, groupGrips, variantLabel, type VariantRef } from '../../library/catalog';
import { buildSearchIndex, perDumbbell, recentVariantIds, searchWithInfo, type MatchField } from '../../library/search';
import { daysAgoLabel, lastDoneAt, libraryOrder, pickerSearchOrder, pickerSubGroupSections, pickerTiers, PICK_TIER_TITLES, recentAt } from '../../library/pickerOrder';
import { gripOf } from '../../library/text';
import { MUSCLE_GROUP_LABELS } from '../../library/seed';
import { formatKg } from '../../session/format';
import { groupColorProps } from '../groupColors';
import { ExercisePicto } from '../Pictogram';
import { StatusBadge } from '../StatusBadge';

const GROUP_ORDER = Object.keys(MUSCLE_GROUP_LABELS) as MuscleGroup[];

interface Props {
  query: string;
  /** Action principale sur un exercice (ouvrir la fiche, ou l'ajouter à la séance). */
  onPick(ref: VariantRef): void;
  /** Contenu affiché sous un exercice (ex. saisie du poids de départ). */
  below?(ref: VariantRef): ReactNode;
  /** Action secondaire à droite d'un exercice. */
  aside?(ref: VariantRef): ReactNode;
  /** Mention ajoutée au nom (ex. « dans la séance »). */
  note?(ref: VariantRef): string | null;
  /** Lien de création proposé quand rien ne correspond. */
  createHref(query: string): string;
  /** Séance à la maison (version 1.26.0) : charge et statut du suivi de la maison. */
  home?: boolean;
  /**
   * Ajout d'un exercice (version 1.49.0, §5.16) : favoris, puis exercices faits au lieu de la séance (`home`), du plus
   * récent au plus ancien, puis tous les autres, chacun une seule fois. Dans une recherche (version 1.49.1), la
   * pertinence d'abord, favoris puis récents à pertinence égale. Sans lui (bibliothèque), récents, favoris, puis les
   * groupes.
   */
  pickerOrder?: boolean;
}

/** Exercice-variante d'une liste, avec le champ qui l'a fait trouver. */
interface Listed {
  ref: VariantRef;
  via?: MatchField;
  /** Mention discrète sous le nom (liste par sous-groupe, version 1.58.0) : « il y a 12 j », « jamais fait ». */
  when?: string;
}

/**
 * Mention d'un exercice à prises jamais faites (version 1.58.0) : « jamais fait à la salle » dès qu'une prise a été
 * faite à l'autre lieu. Les prises déjà faites sont chacune sur sa ligne (version 1.59.0).
 */
const gripWhen = (items: readonly Listed[]) => items.find((i) => i.when?.startsWith('jamais fait '))?.when ?? items[0]?.when;

/** Filtre par groupe gardé le temps de l'ouverture de l'appli (retour depuis une fiche). */
const memory: { group: MuscleGroup | null } = { group: null };

/**
 * Liste des exercices : résultats de recherche, ou puces de filtre par groupe, récents, favoris et bibliothèque par
 * groupe (§4.2) ; pour l'ajout d'un exercice (`pickerOrder`, version 1.49.0), favoris, récents du lieu et tous les
 * autres ; dans une recherche, la pertinence d'abord (§5.16, version 1.49.1). Les prises d'un même exercice sont regroupées en une entrée.
 */
export function ExerciseBrowser({ query, onPick, below, aside, note, createHref, home = false, pickerOrder = false }: Props) {
  const { exercises, sessions, variants } = useApp();
  const now = useNow(60_000);
  const index = useMemo(() => buildSearchIndex(exercises), [exercises]);
  const { results, ignored } = useMemo(() => searchWithInfo(index, query), [index, query]);
  const [chosen, setChosen] = useState<MuscleGroup | null>(memory.group);
  const trimmed = query.trim();
  // Version 1.57.0 : lignes compactes dans la liste d'ajout (charge sous le nom, nom sur 2 lignes au plus).
  const shared = { onPick, below, aside, note, home, compact: pickerOrder };
  const recentHere = useMemo(() => (pickerOrder ? recentAt(sessions, home) : []), [pickerOrder, sessions, home]);
  // Version 1.57.0 : exercices faits à l'autre lieu ; un favori fait seulement là-bas ne passe pas en tête.
  const recentElsewhere = useMemo(() => (pickerOrder ? recentAt(sessions, !home) : []), [pickerOrder, sessions, home]);

  const list = (items: Listed[], label?: string) => (
    <ul className={`pick-list${pickerOrder ? ' compact' : ''}`} aria-label={label}>
      {groupGrips(items).map((e) =>
        e.kind === 'single' ? (
          <ExerciseItem key={e.item.ref.variant.id} ref_={e.item.ref} via={e.item.via} when={e.item.when} {...shared} />
        ) : (
          <GripItem key={`grips-${e.exercise.id}`} exercise={e.exercise} items={e.items} when={e.items[0]?.when} {...shared} />
        ),
      )}
    </ul>
  );

  /** Ajout d'un exercice : favoris, récents du lieu, puis les autres, chacun sous son intertitre discret (§5.16). */
  const tiered = (items: Listed[]) =>
    pickerTiers(items, (i) => i.ref, recentHere, recentElsewhere).map((t) => (
      <section key={t.tier} className="pick-tier-section" data-tier={t.tier}>
        <h2 className="pick-tier">{PICK_TIER_TITLES[t.tier]}</h2>
        {list(t.items, PICK_TIER_TITLES[t.tier])}
      </section>
    ));

  if (trimmed) {
    // Ajout d'un exercice (version 1.49.1) : la pertinence d'abord, favoris puis récents du lieu à pertinence égale.
    const ordered = pickerOrder ? pickerSearchOrder(results, (r) => r.entry, (r) => r.score, recentHere, recentElsewhere) : results;
    const found: Listed[] = ordered.map((r) => ({ ref: { exercise: r.entry.exercise, variant: r.entry.variant }, via: r.via }));
    return results.length > 0 ? (
      <>
        {ignored.length > 0 && (
          <p className="muted small ignored-words" data-testid="ignored-words">
            Mot{ignored.length > 1 ? 's' : ''} non reconnu{ignored.length > 1 ? 's' : ''}, ignoré{ignored.length > 1 ? 's' : ''} : {ignored.join(', ')}
          </p>
        )}
        {list(found, 'Résultats')}
      </>
    ) : (
      <div className="no-result">
        <p className="muted">Aucun exercice trouvé.</p>
        <a className="btn" href={createHref(trimmed)}>
          Créer l’exercice « {trimmed} »
        </a>
      </div>
    );
  }

  const visible = index.map((e) => ({ exercise: e.exercise, variant: e.variant }));
  const groups = GROUP_ORDER.filter((g) => visible.some((r) => r.exercise.primaryGroup === g));
  const group = chosen && groups.includes(chosen) ? chosen : null;
  const choose = (g: MuscleGroup | null) => {
    memory.group = g;
    setChosen(g);
  };
  const inGroup = (r: VariantRef) => !group || r.exercise.primaryGroup === group;
  const chips = (
    <div className="chip-row group-filters" role="group" aria-label="Filtrer par groupe musculaire">
      <button type="button" className="chip" aria-pressed={!group} onClick={() => choose(null)}>
        Tous
      </button>
      {groups.map((g) => (
        <button key={g} type="button" className="chip" aria-pressed={group === g} onClick={() => choose(group === g ? null : g)}>
          {MUSCLE_GROUP_LABELS[g]}
        </button>
      ))}
    </div>
  );
  if (pickerOrder && group) {
    // Filtre de groupe (version 1.58.0, §5.16) : une section par sous-groupe, du moins travaillé au plus travaillé sur
    // les 4 dernières semaines terminées ; dedans, les exercices faits au lieu de la séance, du moins récent au plus
    // récent, puis les jamais faits.
    const { rows } = recentSubGroups(sessions, exercises, group, now);
    const sets = new Map(rows.map((r) => [r.id, r.sets]));
    const sections = pickerSubGroupSections(libraryOrder(visible.filter(inGroup)), (r) => r, group, sets, lastDoneAt(sessions, home), new Set(recentElsewhere), now);
    const where = home ? 'à la maison' : 'à la salle';
    return (
      <>
        {chips}
        <p className="pick-sub-note">Du moins travaillé au plus travaillé, 4 dernières semaines terminées.</p>
        {sections.map((sec) => {
          const title = `${sec.sub.label} · ${setsLabel(sec.sets)}`;
          return (
            <section key={sec.sub.id} className="pick-tier-section pick-sub-section" data-sub={sec.sub.id}>
              <h2 className="pick-tier">{title}</h2>
              <ul className="pick-list compact" aria-label={title}>
                {/* Déjà faits, chaque prise sur sa ligne à sa date (version 1.59.0 : chacune a sa progression), puis jamais
                    faits, prises regroupées ; fait seulement à l'autre lieu : « jamais fait à la salle ». */}
                {[
                  sec.done.map((d) => ({ kind: 'single' as const, item: { ref: d.item, when: daysAgoLabel(d.days) } as Listed })),
                  groupGrips(sec.never.map((n): Listed => ({ ref: n.item, when: n.elsewhere ? `jamais fait ${where}` : 'jamais fait' }))),
                ]
                  .flat()
                  .map((e) =>
                    e.kind === 'single' ? (
                      <ExerciseItem key={e.item.ref.variant.id} ref_={e.item.ref} when={e.item.when} {...shared} />
                    ) : (
                      <GripItem key={`grips-${e.exercise.id}-${e.items[0]!.ref.variant.id}`} exercise={e.exercise} items={e.items} when={gripWhen(e.items)} {...shared} />
                    ),
                  )}
              </ul>
            </section>
          );
        })}
      </>
    );
  }
  if (pickerOrder) {
    return (
      <>
        {chips}
        {tiered(libraryOrder(visible.filter(inGroup)).map((ref) => ({ ref })))}
      </>
    );
  }
  const favorites = visible.filter((r) => r.variant.favorite && inGroup(r));
  const recent = recentVariantIds(sessions)
    .map((id) => variants.get(id))
    .filter((r): r is VariantRef => !!r && !r.exercise.archived && !r.variant.archived && inGroup(r));

  return (
    <>
      {chips}
      {recent.length > 0 && (
        <section>
          <h2 className="section-title">Récents</h2>
          {list(recent.map((ref) => ({ ref })))}
        </section>
      )}
      {favorites.length > 0 && (
        <section>
          <h2 className="section-title">Favoris</h2>
          {list(favorites.map((ref) => ({ ref })))}
        </section>
      )}
      {(group ? [group] : groups).map((g) => {
        const items = visible
          .filter((r) => r.exercise.primaryGroup === g)
          .sort((a, b) => displayName(a).localeCompare(displayName(b), 'fr'));
        return (
          <section key={g}>
            <h2 className="section-title">{MUSCLE_GROUP_LABELS[g]}</h2>
            {list(items.map((ref) => ({ ref })))}
          </section>
        );
      })}
    </>
  );
}

interface ItemProps {
  ref_: VariantRef;
  via?: MatchField;
  onPick(ref: VariantRef): void;
  below?(ref: VariantRef): ReactNode;
  aside?(ref: VariantRef): ReactNode;
  note?(ref: VariantRef): string | null;
  home: boolean;
  /** Ligne compacte (liste d'ajout, version 1.57.0) : la charge sous le nom, avec le groupe. */
  compact?: boolean;
  /** Mention discrète sur sa propre ligne (liste par sous-groupe, version 1.58.0) : « il y a 12 j », « jamais fait ». */
  when?: string;
}

const secondaryOf = (exercise: Exercise, via?: MatchField) =>
  via === 'secondary' ? exercise.secondaryGroups.map((g) => MUSCLE_GROUP_LABELS[g]).join(', ') : null;

/** Un exercice-variante : pictogramme, nom, variante, groupe principal, dernier poids et statut. */
function ExerciseItem({ ref_: ref, via, onPick, below, aside, note, home, compact = false, when }: ItemProps) {
  const { ctxFor } = useApp();
  const { state } = ctxFor(ref.variant.id, home);
  const extra = note?.(ref);
  const secondary = secondaryOf(ref.exercise, via);
  return (
    <li className="pick-item" data-variant={ref.variant.id} {...groupColorProps(ref.exercise.primaryGroup)}>
      <div className="pick-row">
        <button type="button" className="pick-button" onClick={() => onPick(ref)}>
          <ExercisePicto exercise={ref.exercise} variantId={ref.variant.id} />
          <span className="pick-name">
            <strong>{ref.exercise.name}</strong>
            <span className="muted small">
              {variantLabel(ref) && <span className="variant-tag">{variantLabel(ref)}</span>}
              {MUSCLE_GROUP_LABELS[ref.exercise.primaryGroup]}
              {compact && state && state.palier.weightKg > 0 && (
                <span className="pick-load-inline">
                  {' · '}
                  {formatKg(state.palier.weightKg)}
                  {perDumbbell(ref) && ' / haltère'}
                </span>
              )}
              {secondary && ` · secondaire : ${secondary}`}
              {extra && ` · ${extra}`}
            </span>
            {when && <span className="muted small pick-when">{when}</span>}
          </span>
          <span className="pick-meta">
            {!compact && state && state.palier.weightKg > 0 && (
              <span className="small pick-load">
                {formatKg(state.palier.weightKg)}
                {/* Aux haltères (§4.4) : « / haltère » sous la charge, pour laisser la place au nom. */}
                {perDumbbell(ref) && (
                  <>
                    {' '}
                    <span>/ haltère</span>
                  </>
                )}
              </span>
            )}
            <StatusBadge status={state?.lastStatus} />
          </span>
        </button>
        {aside?.(ref)}
      </div>
      {below?.(ref)}
    </li>
  );
}

/** Nom court d'une prise, dans sa puce : « Très large », « Moyenne », « Serrée ». */
function gripLabel(ref: VariantRef): string {
  const grip = (gripOf(ref.variant.name) ?? ref.variant.name).replace(/^Prise /, '');
  return grip.charAt(0).toUpperCase() + grip.slice(1);
}

/**
 * Prises d'un même exercice, en une seule entrée (§4.3.1) : nom et groupe une fois, puis une puce par prise (dernier
 * poids et statut de la variante). Un appui sur une puce agit sur cette variante (fiche, ou ajout à la séance).
 */
function GripItem({ exercise, items, onPick, below, note, home, when }: { exercise: Exercise; items: Listed[] } & Omit<ItemProps, 'ref_' | 'via'>) {
  const { ctxFor } = useApp();
  const secondary = secondaryOf(exercise, items.find((i) => i.via === 'secondary')?.via);
  return (
    <li className="pick-item grip-item" data-exercise={exercise.id} {...groupColorProps(exercise.primaryGroup)}>
      <div className="grip-head">
        <ExercisePicto exercise={exercise} variantId={exercise.id} />
        <span className="pick-name">
          <strong>{exercise.name}</strong>
          <span className="muted small">
            {MUSCLE_GROUP_LABELS[exercise.primaryGroup]}
            {secondary && ` · secondaire : ${secondary}`}
          </span>
          {when && <span className="muted small pick-when">{when}</span>}
        </span>
      </div>
      <div className="grip-chips" role="group" aria-label={`Prises : ${exercise.name}`}>
        {items.map(({ ref }) => {
          const { state } = ctxFor(ref.variant.id, home);
          const extra = note?.(ref);
          return (
            <button
              key={ref.variant.id}
              type="button"
              className="chip grip-chip"
              data-variant={ref.variant.id}
              aria-label={`${exercise.name} ${ref.variant.name}${extra ? `, ${extra}` : ''}`}
              onClick={() => onPick(ref)}
            >
              <span>{gripLabel(ref)}</span>
              {state && state.palier.weightKg > 0 && <span className="muted">{formatKg(state.palier.weightKg, perDumbbell(ref))}</span>}
              <StatusBadge status={state?.lastStatus} />
              {extra && <span aria-hidden="true">✓</span>}
            </button>
          );
        })}
      </div>
      {items.map(({ ref }) => {
        const content = below?.(ref);
        return content ? <Fragment key={ref.variant.id}>{content}</Fragment> : null;
      })}
    </li>
  );
}
