import { useEffect, useMemo } from 'react';
import { useApp } from '../../app/store';
import { useBody } from '../../body/store';
import { navigateReplace, useNow } from '../../app/hooks';
import type { WeighIn } from '../../body/model';
import type { MuscleGroup } from '../../domain/types';
import { GROUP_VIEW_GROUPS, type GroupSets, groupIndex, groupWeeklySets, notEnoughForIndex, notEnoughForSets, SETS_ONLY_GROUPS, SETS_WEEKS } from '../../analysis/groups';
import { recentSubGroups, SUB_GROUP_WEEKS } from '../../analysis/subGroups';
import { localDate } from '../../domain/calendar';
import { displayName } from '../../library/catalog';
import { MUSCLE_GROUP_LABELS } from '../../library/seed';
import { formatDecimal, formatShortDay } from '../../session/format';
import { BarChart } from '../BarChart';
import { ErrorBoundary } from '../ErrorBoundary';
import { groupColorProps } from '../groupColors';
import { LineChart } from '../LineChart';

export function groupOfSegment(segment: string | undefined): MuscleGroup {
  return GROUP_VIEW_GROUPS.find((g) => g === segment) ?? 'pectoraux';
}

const EMPTY: readonly WeighIn[] = [];

const fmt = formatDecimal;

/**
 * Texte du lecteur d'écran des séries par semaine (version 1.34.0) : les valeurs, la moyenne, puis l'explication complète
 * que la légende visible abrège.
 */
function setsSummary(label: string, sets: GroupSets): string {
  const group = label.toLowerCase();
  const weeks = sets.weeks.map((w, i) => `semaine du ${formatShortDay(w.start)} ${fmt(w.total)}${i === sets.weeks.length - 1 ? ' (en cours)' : ''}`);
  const other = sets.weeks.some((w) => w.other > 0);
  const average = sets.average === null ? '' : ` Moyenne : ${fmt(sets.average)}, semaine en cours exclue.`;
  return (
    `Séries par semaine ${group} : ${weeks.join(', ')}.${average} Depuis ta première séance, ${SETS_WEEKS} semaines au plus, du lundi au dimanche ; ` +
    `en plein, les séries des exercices dont c’est le groupe principal ; en clair, les séries indirectes, comptées pour moitié ; ` +
    (other ? `en hachuré, les activités et le cardio des jambes, 3 séries chacun, comme le récapitulatif ; ` : '') +
    `en pointillés, la moyenne par semaine.`
  );
}

/**
 * Bilan par groupe musculaire (§19.10), vue secondaire du bilan : indice de progression (base 100) et séries par
 * semaine du groupe choisi, dans la couleur du groupe. En dessous des seuils, un message à la place du graphique.
 */
export function GroupProgress({ group, toSets = false }: { group: MuscleGroup; toSets?: boolean }) {
  const { sessions, exercises, settings, variants, activities, cardioMachines } = useApp();
  const body = useBody();
  const weighIns = body.status === 'ready' ? body.data.weighIns : EMPTY;
  const now = useNow(60_000);
  const week = Math.floor(now / 3_600_000);
  const index = useMemo(() => groupIndex(sessions, exercises, settings, group, weighIns), [sessions, exercises, settings, group, weighIns]);
  // Version 1.60.0 : activités et cardio des jambes compris, le total de chaque barre est celui du récapitulatif.
  const sets = useMemo(
    () => groupWeeklySets(sessions, exercises, group, Date.now(), activities, cardioMachines),
    [sessions, exercises, group, week, activities, cardioMachines],
  );
  const subs = useMemo(() => recentSubGroups(sessions, exercises, group, Date.now()), [sessions, exercises, group, week]);
  const label = MUSCLE_GROUP_LABELS[group];
  // Ouvert depuis une alerte « groupe moins travaillé » (version 1.38.0) : directement sur les séries par semaine.
  useEffect(() => {
    if (toSets) requestAnimationFrame(() => document.getElementById('series')?.scrollIntoView({ block: 'start' }));
  }, [toSets]);
  const last = index.points.at(-1);

  return (
    <main className="screen group-progress">
      <header className="simple-header">
        <a href="#/progres" className="back" aria-label="Progrès">
          ‹
        </a>
        <h1>Par groupe musculaire</h1>
      </header>
      <div className="group-picker" role="group" aria-label="Groupe musculaire">
        {GROUP_VIEW_GROUPS.map((g) => (
          <button key={g} type="button" className="chip" aria-pressed={g === group} onClick={() => navigateReplace('bilan-groupes', g)}>
            {MUSCLE_GROUP_LABELS[g]}
          </button>
        ))}
      </div>

      <ErrorBoundary fallback={<p className="muted small">Graphiques indisponibles.</p>}>
        {/* Abdominaux (version 1.33.0) : exercices sans charge, pas d'indice ; seulement les séries par semaine. */}
        {SETS_ONLY_GROUPS.includes(group) ? (
          <p className="muted" data-testid="index-none">
            Pas d’indice de progression pour les {label.toLowerCase()} : il se calcule sur la charge, et ces exercices se font sans charge (poids du
            corps, durée).
          </p>
        ) : (
          <section className="frame group-chart" aria-label="Indice de progression" {...groupColorProps(group)}>
            <h2 className="section-title">Indice de progression</h2>
            <p className="muted small">
              Force estimée de chaque exercice (formule d’Epley, série la moins bonne), base 100 à sa première séance ; moyenne des exercices du
              groupe.
            </p>
            {index.enough ? (
              <>
                <p className="group-figure" data-testid="index-last">
                  {label} : <strong>{fmt(last!.value)}</strong>
                </p>
                <LineChart data={index.points} label={`Indice de progression ${label.toLowerCase()}`} unit="" baseline={100} span={5} testId="chart-index" />
                <p className="muted small" data-testid="index-exercises">
                  {index.variantIds.map((id) => displayName(variants.get(id))).join(' · ')}
                </p>
                {index.assistedMethod && (
                  <p className="muted small" data-testid="index-assisted">
                    {index.assistedMethod === 'bodyWeight'
                      ? 'Exercices assistés : charge réelle = poids du corps (interpolé entre les pesées de « Mon poids ») − aide.'
                      : 'Exercices assistés : sans pesée dans « Mon poids », la baisse de l’aide compte comme une hausse de charge.'}
                  </p>
                )}
              </>
            ) : (
              <p className="group-not-enough" data-testid="index-not-enough">
                {notEnoughForIndex(index)}
              </p>
            )}
          </section>
        )}

        <section className="frame group-chart" id="series" aria-label="Séries par semaine" {...groupColorProps(group)}>
          <h2 className="section-title">Séries par semaine</h2>
          {sets.enough ? (
            <>
              <p className="muted small" data-testid="sets-legend">
                {/* Espaces insécables : ni « : » ni « · » en début de ligne. */}
                {sets.weeks.some((w) => w.other > 0)
                  ? // Version 1.60.0 : avec la part hachurée, sans « Pointillés : moyenne » (la ligne porte déjà son
                    // étiquette « Moyenne : 5 ») pour rester sur deux lignes à 360 px (choix signalé à l'utilisateur).
                    'Plein\u00a0: direct\u00a0· Clair\u00a0: indirect (÷\u00a02)\u00a0· Hachuré\u00a0: activités et cardio'
                  : 'Plein\u00a0: direct\u00a0· Clair\u00a0: indirect (÷\u00a02)\u00a0· Pointillés\u00a0: moyenne'}
              </p>
              <BarChart
                data={sets.weeks.map((w) => ({ label: formatShortDay(w.start), main: w.direct, extra: w.indirect / 2, other: w.other }))}
                label={setsSummary(label, sets)}
                average={sets.average}
                current
                testId="chart-sets"
              />
            </>
          ) : (
            <p className="group-not-enough" data-testid="sets-not-enough">
              {notEnoughForSets(sets)}
            </p>
          )}
        </section>

        {/* Sous-groupes (version 1.54.0, §19.15) : les 4 dernières semaines terminées, une barre par sous-groupe. */}
        <SubGroupBars rows={subs.rows} from={localDate(subs.from.getTime())} to={localDate(subs.to.getTime())} group={group} />
      </ErrorBoundary>
    </main>
  );
}

/**
 * Barres horizontales des sous-groupes (version 1.54.0, option A validée) : nom et séries sur une ligne, la barre dessous,
 * à la couleur du groupe, proportionnelle au plus travaillé ; un sous-groupe à 0 en gris, « pas travaillé ».
 */
function SubGroupBars({ rows, from, to, group }: { rows: ReturnType<typeof recentSubGroups>['rows']; from: string; to: string; group: MuscleGroup }) {
  const max = Math.max(...rows.map((r) => r.sets), 0);
  return (
    <section className="frame group-chart" aria-label="Sous-groupes" data-testid="sub-groups" {...groupColorProps(group)}>
      <h2 className="section-title">Sous-groupes</h2>
      <p className="muted small" data-testid="sub-groups-period">
        {`${SUB_GROUP_WEEKS}\u00a0dernières semaines terminées (du ${formatShortDay(from)} au ${formatShortDay(to)})`}
      </p>
      <ul className="sub-groups">
        {rows.map((r) => (
          <li key={r.id} className="sub-group" data-sub={r.id} data-zero={r.sets === 0 ? '' : undefined}>
            <span className="sub-group-head">
              <span className="sub-group-name">{r.label}</span>
              <span className="sub-group-sets">
                {fmt(r.sets)}
                <span className="visually-hidden">{r.sets === 0 ? ' série, pas travaillé' : r.sets < 2 ? ' série' : ' séries'}</span>
              </span>
            </span>
            {r.sets > 0 ? (
              <span className="sub-group-bar" aria-hidden="true">
                <span style={{ width: `${(r.sets / max) * 100}%` }} />
              </span>
            ) : (
              <span className="sub-group-none" aria-hidden="true">
                pas travaillé
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
