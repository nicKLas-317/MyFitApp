import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../app/store';
import { navigateBack } from '../../app/hooks';
import type { VariantRef } from '../../library/catalog';
import { addExercise, checkWeight, findPerformance, newId } from '../../session/ops';
import { kgUnit } from '../../session/format';
import { perDumbbell } from '../../library/search';
import { addToPlan, inPlan, newPlan } from '../../plan/model';
import { usePlanTarget, type PlanPlace } from '../planTarget';
import { ExerciseBrowser } from '../library/ExerciseBrowser';

/**
 * Choix d'un exercice pour la séance en cours (§5.2), avec la recherche de la bibliothèque (§4.1).
 * `variantId` (route `#/ajouter/<id>`) ajoute directement cet exercice, poids de départ demandé si besoin.
 * `forPlan` : même écran pour la séance prévue (§5.9, route `#/seance-prevue/ajouter`, ou `#/seance-prevue/<lieu>/ajouter`).
 */
export function ExercisePicker({ variantId, forPlan = false, programSessionId, place }: { variantId?: string; forPlan?: boolean; programSessionId?: string; place?: PlanPlace }) {
  const { active, variants, ctxFor, commit } = useApp();
  // Séance prévue, ou séance du programme de la semaine (version 1.64.0).
  const target = usePlanTarget(programSessionId, place);
  const { plan, save: savePlan } = target;
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [startFor, setStartFor] = useState<string | null>(null);
  const [startWeight, setStartWeight] = useState('');
  const [startError, setStartError] = useState(false);
  const handled = useRef<string | null>(null);
  // Séance prévue : son lieu (version 1.63.0 ; toujours la salle avant), ou celui choisi tant qu'elle est vide.
  const home = forPlan ? target.home : active?.location === 'maison';

  async function pick(ref: VariantRef, startKg?: number) {
    if (forPlan) return pickForPlan(ref, startKg);
    if (!active) return;
    const id = ref.variant.id;
    if (findPerformance(active, id)) {
      navigateBack('seance', id);
      return;
    }
    // À la maison, un exercice à charge suit sa progression de la maison (poids de départ demandé la première fois).
    const ctx = ctxFor(id, home);
    // Poids du corps : rien à demander, même la première fois.
    if (!ctx.state && !ctx.cfg.bodyweight && startKg === undefined) {
      setStartFor(id);
      setStartWeight('');
      setStartError(false);
      return;
    }
    const { session } = addExercise(active, id, ctx, Date.now(), startKg);
    navigateBack('seance', id);
    await commit(session);
  }

  /** Séance prévue : l'exercice est ajouté à la fin ; un exercice jamais réalisé demande son poids de départ. */
  async function pickForPlan(ref: VariantRef, startKg?: number) {
    const id = ref.variant.id;
    if (inPlan(plan, id)) {
      navigateBack(...target.route);
      return;
    }
    const ctx = ctxFor(id, home);
    if (!ctx.state && !ctx.cfg.bodyweight && startKg === undefined) {
      setStartFor(id);
      setStartWeight('');
      setStartError(false);
      return;
    }
    const now = Date.now();
    if (await savePlan(addToPlan(plan ?? newPlan(now, newId(), home), id, now, ctx.state ? undefined : startKg))) navigateBack(...target.route);
    else setFailed(true);
  }

  // Exercice désigné par la route : ajouté une seule fois.
  const direct = variantId ? variants.get(variantId) : undefined;
  useEffect(() => {
    if (!direct || handled.current === direct.variant.id) return;
    handled.current = direct.variant.id;
    void pick(direct);
  }, [direct]);

  if (!active && !forPlan) {
    return (
      <main className="screen">
        <p className="empty">Aucune séance en cours.</p>
        <a className="btn primary big" href="#/">
          Accueil
        </a>
      </main>
    );
  }

  function submitStart(ref: VariantRef) {
    const check = checkWeight(startWeight, undefined);
    if (check.kind === 'invalid') {
      setStartError(true);
      return;
    }
    void pick(ref, check.value);
  }

  const startForm = (ref: VariantRef) =>
    startFor === ref.variant.id ? (
      <form
        className="start-weight"
        onSubmit={(e) => {
          e.preventDefault();
          submitStart(ref);
        }}
      >
        <label htmlFor={`start-${ref.variant.id}`}>{ctxFor(ref.variant.id, home).cfg.assisted ? 'Aide de départ (kg)' : `Poids de départ (${kgUnit(perDumbbell(ref))})`}</label>
        <div className="row">
          <input
            id={`start-${ref.variant.id}`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            autoFocus
            value={startWeight}
            aria-invalid={startError}
            onChange={(e) => {
              setStartWeight(e.target.value);
              setStartError(false);
            }}
          />
          <button type="submit" className="btn primary">
            Ajouter
          </button>
        </div>
        {startError && (
          <p className="field-error" role="alert">
            Poids invalide : saisir un nombre supérieur à 0.
          </p>
        )}
      </form>
    ) : null;

  return (
    <main className="screen picker">
      <header className="picker-header">
        <a href={forPlan ? `#/${target.route.map(encodeURIComponent).join('/')}` : '#/seance'} className="back" aria-label={forPlan ? 'Retour à la séance prévue' : 'Retour à la séance'}>
          ‹
        </a>
        <input
          type="search"
          className="search"
          placeholder="Exercice, machine ou muscle"
          aria-label="Rechercher un exercice"
          autoFocus={!direct}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </header>
      {failed && (
        <p className="field-error" role="alert">
          Enregistrement impossible : réessaie.
        </p>
      )}
      {direct && startFor === direct.variant.id && !query ? (
        <ul className="pick-list">
          <li className="pick-item">
            <p className="direct-name">
              <strong>{direct.exercise.name}</strong>
              {direct.variant.id !== direct.exercise.id && <span className="muted"> — {direct.variant.name}</span>}
            </p>
            {startForm(direct)}
          </li>
        </ul>
      ) : (
        <ExerciseBrowser
          query={query}
          onPick={(ref) => void pick(ref)}
          below={startForm}
          note={(ref) =>
            forPlan ? (inPlan(plan, ref.variant.id) ? 'déjà prévu' : null) : active && findPerformance(active, ref.variant.id) ? 'dans la séance' : null
          }
          createHref={(q) => (programSessionId ? `#/nouvel-exercice/${encodeURIComponent(q)}` : `#/nouvel-exercice/${encodeURIComponent(q)}/${forPlan ? `prevue${place ? `/${place}` : ''}` : 'seance'}`)}
          home={home}
          pickerOrder
        />
      )}
    </main>
  );
}
