import { useState } from 'react';
import type { SessionPlan } from '../../domain/types';
import { useApp } from '../../app/store';
import { navigate, navigateBack, navigateReplace } from '../../app/hooks';
import { displayName } from '../../library/catalog';
import { perDumbbell } from '../../library/search';
import { newId } from '../../session/ops';
import { formatCardio } from '../../cardio/model';
import {
  addPlanCardio,
  isEmptyPlan,
  itemKey,
  movePlanItem,
  newPlan,
  planAtHome,
  removeFromPlan,
  setPlanLocation,
  startFromPlan,
  startPerformance,
  removePlanCardio,
  updatePlanCardio,
} from '../../plan/model';
import { ActionMenu, ConfirmRemove } from '../ActionMenu';
import { CardioForm, CardioItem, type CardioEditMemory, type CardioFormMemory } from '../CardioForm';
import { useEntryMemory } from '../../app/entryMemory';
import { SheetLink } from '../SheetLink';
import { groupColorProps } from '../groupColors';
import { cardHint, NextTarget } from '../TargetSummary';
import { pendingPlanHome, setPendingPlanHome } from '../planLocation';
import { usePlanTarget, type PlanPlace } from '../planTarget';
import { programSessionDone } from '../../plan/program';
import { ProgramSessionInfo } from '../ProgramSessionInfo';

/**
 * Préparation de la prochaine séance (§5.9), au calme, à la salle ou à la maison (version 1.63.0) : exercices et cardio
 * dans un seul ordre (réordonnable), chaque exercice avec la charge et la cible que le moteur donne aujourd'hui pour ce
 * lieu, comme la carte en séance. Rien n'est saisi :
 * charge et cible sont recalculées au démarrage. Chaque modification est enregistrée aussitôt ; un plan vidé est supprimé.
 * Version 1.68.0 : une séance prévue par lieu. Dès qu'il y en a deux, ou que l'adresse donne le lieu (`place`), les puces
 * « Salle » / « Maison » ouvrent celle de ce lieu ; sinon, elles changent le lieu de la seule séance prévue.
 */
export function PlanScreen({ programSessionId, place }: { programSessionId?: string; place?: PlanPlace } = {}) {
  const { variants, ctxFor, cardioMachines, active, sessions, commit, plans } = useApp();
  // Séance prévue, ou séance du programme de la semaine (version 1.64.0).
  const target = usePlanTarget(programSessionId, place);
  const { plan, programSession: ps } = target;
  // Saisie en cours (cardio ajouté ou corrigé, suppression à confirmer), retrouvée au retour d'une fiche (version 1.48.0).
  const memory = useEntryMemory(ps ? `programme-${ps.id}` : `seance-prevue${place ? `-${place}` : ''}`, () => ({
    adding: false,
    cardio: { current: null } as CardioFormMemory,
    edit: { editing: null, form: { current: null } } as CardioEditMemory,
    confirmDelete: false,
  }));
  const [addingCardio, setAddingCardioState] = useState(memory.adding);
  const setAddingCardio = (on: boolean) => {
    setAddingCardioState(on);
    memory.adding = on;
    if (!on) memory.cardio.current = null;
  };
  const [confirmDelete, setConfirmDeleteState] = useState(memory.confirmDelete);
  const setConfirmDelete = (on: boolean) => {
    setConfirmDeleteState(on);
    memory.confirmDelete = on;
  };
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(pendingPlanHome);
  const home = plan ? planAtHome(plan) : place ? target.home : pending;
  const done = ps ? programSessionDone(ps, sessions) : [];

  /** Salle ou maison : enregistré dans le plan, ou gardé jusqu'au premier élément d'un plan vide. */
  function chooseHome(next: boolean) {
    if (!ps && (place || plans.length > 1)) {
      if (next !== home) navigateReplace('seance-prevue', next ? 'maison' : 'salle');
      return;
    }
    setPendingPlanHome(next);
    setPending(next);
    if (plan) void save(setPlanLocation(plan, next, now()));
  }

  async function save(next: SessionPlan | null) {
    // Une séance du programme vidée reste dans le programme ; une séance prévue vidée est supprimée.
    setFailed(!(await target.save(ps ? next : next && !isEmptyPlan(next) ? next : null)));
  }

  /** Séance du programme : démarrée comme la séance prévue (§5.9), à son lieu ; elle est faite une fois terminée. */
  async function startProgramSession() {
    if (!ps) return;
    const available = (id: string) => {
      const ref = variants.get(id);
      return !!ref && !ref.exercise.archived && !ref.variant.archived;
    };
    await commit(startFromPlan(ps, ctxFor, available, Date.now(), newId()));
    navigate('seance');
  }

  if (target.missing) {
    return (
      <main className="screen tab-screen plan-screen">
        <header className="simple-header">
          <a href="#/programme" className="back" aria-label="Programme de la semaine">
            ‹
          </a>
          <h1>Programme</h1>
        </header>
        <p className="empty">Cette séance n’est plus dans le programme.</p>
      </main>
    );
  }

  const now = () => Date.now();
  const items = plan?.items ?? [];

  /** « ↑ » / « ↓ » : pas de « ↑ » sur le premier élément ni de « ↓ » sur le dernier. */
  function moveButtons(i: number, key: string, name: string) {
    return (
      <div className="plan-move">
        {i > 0 && (
          <button type="button" className="btn move" aria-label={`Monter : ${name}`} onClick={() => void save(plan && movePlanItem(plan, key, -1, now()))}>
            ↑
          </button>
        )}
        {i < items.length - 1 && (
          <button type="button" className="btn move" aria-label={`Descendre : ${name}`} onClick={() => void save(plan && movePlanItem(plan, key, 1, now()))}>
            ↓
          </button>
        )}
      </div>
    );
  }

  return (
    <main className="screen tab-screen plan-screen">
      <header className="simple-header">
        <a href={ps ? '#/programme' : '#/'} className="back" aria-label={ps ? 'Programme de la semaine' : 'Accueil'}>
          ‹
        </a>
        <h1>{ps ? ps.title : 'Séance prévue'}</h1>
      </header>
      {ps && <ProgramSessionInfo ps={ps} done={done} />}
      {failed && (
        <p className="field-error" role="alert">
          Enregistrement impossible : réessaie.
        </p>
      )}
      <div className="place-choice plan-place" role="group" aria-label={ps ? 'Lieu de la séance' : 'Lieu de la séance prévue'}>
        {(['Salle', 'Maison'] as const).map((label) => (
          <button key={label} type="button" className="chip" aria-pressed={home === (label === 'Maison')} onClick={() => chooseHome(label === 'Maison')}>
            {label}
          </button>
        ))}
      </div>
      {!plan && <p className="muted">Ajoute les exercices de ta prochaine séance : tu la démarreras en un appui.</p>}

      {items.length > 0 && (
        <ol className="plan-list" aria-label="Exercices et cardio prévus">
          {items.map((item, i) => {
            if (item.kind === 'cardio') {
              const name = `Cardio ${formatCardio(item.block)}`;
              return (
                <CardioItem
                  key={itemKey(item)}
                  block={item.block}
                  className="plan-item"
                  machines={cardioMachines}
                  newId={newId}
                  removeQuestion={ps ? 'Retirer ce cardio de la séance ?' : 'Retirer ce cardio de la séance prévue ?'}
                  editMemory={memory.edit}
                  onSave={(block) => void save(plan && updatePlanCardio(plan, block, now()))}
                  onRemove={(block) => void save(plan && removePlanCardio(plan, block.id, now()))}
                >
                  {moveButtons(i, itemKey(item), name)}
                </CardioItem>
              );
            }
            const ref = variants.get(item.variantId);
            const name = displayName(ref);
            const ctx = ctxFor(item.variantId, home);
            const p = ref ? startPerformance(item, ctx) : null;
            const { hint } = p ? cardHint(ctx.state, ctx.cfg.assisted, p, ctx.cfg.seconds) : { hint: null };
            const toEnter = !!p && p.weightKg === 0 && !ctx.cfg.bodyweight;
            return (
              <li
                key={itemKey(item)}
                className="card plan-item"
                data-variant={item.variantId}
                aria-label={name}
                {...(ref ? groupColorProps(ref.exercise.primaryGroup) : {})}
              >
                <div className="card-head">
                  {/* Vignette et nom : la fiche (version 1.48.0) ; le reste de la carte ne change pas. */}
                  <SheetLink variantId={item.variantId} exercise={ref?.exercise} name={name} className="plan-name" />
                  <ActionMenu
                    label={name}
                    actions={[
                      { label: 'Voir la fiche de l’exercice', href: `#/exercice/${encodeURIComponent(item.variantId)}` },
                      { label: ps ? 'Retirer de la séance' : 'Retirer de la séance prévue', danger: true, onSelect: () => void save(plan && removeFromPlan(plan, item.variantId, now())) },
                    ]}
                  />
                </div>
                <div className="plan-target">
                  <div className="plan-target-text">
                    {p ? (
                      <NextTarget
                        target={{ sets: p.plannedSets ?? 0, reps: p.targetReps ?? 0, weightKg: p.weightKg }}
                        assisted={ctx.cfg.assisted}
                        seconds={ctx.cfg.seconds}
                        perDumbbell={perDumbbell(ref)}
                        hint={hint}
                        startLabel={
                          ctx.cfg.bodyweight
                            ? 'Jamais réalisé'
                            : toEnter
                              ? `Jamais fait ${home ? 'à la maison' : 'à la salle'} : ${ctx.cfg.assisted ? 'aide' : 'poids'} de départ à saisir au démarrage`
                              : ctx.cfg.assisted
                                ? 'Jamais réalisé : aide de départ'
                                : 'Jamais réalisé : poids de départ'
                        }
                      />
                    ) : (
                      <p className="muted">Exercice introuvable.</p>
                    )}
                  </div>
                  {moveButtons(i, itemKey(item), name)}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {addingCardio && (
        <CardioForm
          machines={cardioMachines}
          newId={newId}
          memory={memory.cardio}
          onCancel={() => setAddingCardio(false)}
          onSave={(block) => {
            setAddingCardio(false);
            void save(addPlanCardio(plan ?? newPlan(now(), newId(), home), block, now()));
          }}
        />
      )}

      <div className="row plan-actions">
        <button type="button" className={ps ? 'btn' : 'btn primary'} onClick={() => navigate(...target.route, 'ajouter')}>
          + Exercice
        </button>
        {!addingCardio && (
          <button type="button" className="btn" onClick={() => setAddingCardio(true)}>
            + Cardio
          </button>
        )}
      </div>

      {ps && items.length > 0 && (
        // Version 1.64.0 : démarrée en un appui ; pendant une séance en cours, seulement la reprendre.
        active ? (
          <a className="btn big program-start" href="#/seance">
            Reprendre la séance en cours
          </a>
        ) : (
          <button type="button" className="btn primary big program-start" onClick={() => void startProgramSession()}>
            {done.length > 0 ? 'Refaire cette séance' : 'Démarrer cette séance'}
          </button>
        )
      )}

      {plan &&
        (confirmDelete ? (
          <ConfirmRemove
            question={ps ? 'Retirer cette séance du programme ?' : 'Supprimer la séance prévue ?'}
            onCancel={() => setConfirmDelete(false)}
            onConfirm={() => {
              setConfirmDelete(false);
              void save(null);
              if (ps) navigateBack('programme');
            }}
          />
        ) : (
          <button type="button" className="link danger" onClick={() => setConfirmDelete(true)}>
            {ps ? 'Retirer cette séance du programme' : 'Supprimer la séance prévue'}
          </button>
        ))}
    </main>
  );
}
