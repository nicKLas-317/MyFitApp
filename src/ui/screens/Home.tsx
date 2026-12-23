import { useState } from 'react';
import { useApp } from '../../app/store';
import { navigate, useNow } from '../../app/hooks';
import { completableSession, completeLabel, elapsedMs, newId, reopenSession, startSession } from '../../session/ops';
import { displayName } from '../../library/catalog';
import { formatCardio } from '../../cardio/model';
import { planAtHome, startFromPlan } from '../../plan/model';
import { planOf, storedPlans } from '../../plan/plans';
import { doneCount } from '../../plan/program';
import { activitiesYesterday, programPending, programQueue, proposedEntry, type QueueEntry } from '../../plan/programQueue';
import type { SessionPlan } from '../../domain/types';
import { formatDuration } from '../../session/format';
import { planTitle } from '../../session/title';
import { defaultHome } from '../../session/defaultPlace';
import { backupReminderDelay, needsBackupReminder } from '../../transfer/backupReminder';
import { useBody } from '../../body/store';
import { downloadBackup } from '../download';
import { ActivityBanner } from '../ActivityBanner';
import { ActivityEntry } from '../ActivityEntry';
import { WeeklyRecapBlock } from '../WeeklyRecap';
import { GroupAlerts } from '../GroupAlerts';
import { JointAlerts } from '../JointAlerts';
import { WeekSuggestionCard } from '../WeekSuggestion';

export function Home() {
  const { active, commit, sessions, exercises, variants, ctxFor, plans, program, lastExportAt, markExported, generalSettings, activities, habits, persist } = useApp();
  const now = useNow();
  // Version 1.56.0 : 7 jours au lieu de 14 quand le navigateur n'a pas accordé le stockage persistant (§12).
  const unprotected = persist === 'denied' || persist === 'unsupported';
  const remind = needsBackupReminder(sessions, lastExportAt, now, backupReminderDelay(persist));
  const body = useBody();
  // Lieu proposé (version 1.67.1) : la maison avant 10 h, la salle ensuite, à l'ouverture de l'accueil, jamais mémorisé
  // (version 1.26.0 à 1.67.0 : toujours la salle).
  const [home, setHomeState] = useState(() => defaultHome(Date.now()));
  // Autre séance choisie dans les puces (version 1.65.0) : jamais mémorisée, oubliée en changeant de lieu.
  const [picked, setPicked] = useState<string | null>(null);
  const setHome = (next: boolean) => {
    setHomeState(next);
    setPicked(null);
  };

  async function exportNow() {
    const bodyTracking = (await body.snapshot()) ?? undefined;
    await markExported(downloadBackup({ sessions, exercises, bodyTracking, settings: generalSettings, activities, ...storedPlans(plans), program }));
  }

  async function start() {
    const session = startSession(Date.now(), newId(), home);
    await commit(session);
    navigate('seance');
  }

  /**
   * Compléter la dernière séance terminée du jour (version 1.28.0) : lien discret sous le choix du lieu ; la séance
   * se rouvre, à son lieu, ce qui était fait restant fermé.
   */
  const completable = active ? undefined : completableSession(sessions, now);
  async function complete() {
    if (!completable) return;
    if (await commit(reopenSession(completable, Date.now()))) navigate('seance');
  }
  /** Bouton secondaire (version 1.40.0 ; lien discret avant), seulement le jour même. */
  const completeButton = completable && (
    <button type="button" className="btn big complete-session" onClick={() => void complete()}>
      {completeLabel(completable)}
    </button>
  );

  /** Choix du lieu, sous le bouton de la séance libre : Maison avant 10 h, Salle ensuite (version 1.67.1). */
  const placeChoice = (
    <div className="place-choice" role="group" aria-label="Lieu de la séance libre">
      {(['Salle', 'Maison'] as const).map((label) => (
        <button key={label} type="button" className="chip" aria-pressed={home === (label === 'Maison')} onClick={() => setHome(label === 'Maison')}>
          {label}
        </button>
      ))}
    </div>
  );

  const programDone = program ? doneCount(program, sessions) : 0;

  /**
   * Séance proposée (version 1.65.0, §5.20) : pour le lieu choisi, la séance prévue de ce lieu, puis les séances non
   * faites du programme, la première qui n'est pas écartée par une activité d'hier ; une autre se choisit par les puces.
   */
  const queue = active ? [] : programQueue({ plan: planOf(plans, home), program, sessions, yesterday: activitiesYesterday(habits, activities, now), home });
  const chosen = queue.find((e) => e.plan.id === picked) ?? proposedEntry(queue);
  const place = home ? 'Maison' : 'Salle';
  const entryLabel = (e: QueueEntry) => (e.programSession ? `${e.rank}. ${e.programSession.title}` : 'Ma séance prévue');
  const names = (items: SessionPlan['items']) => items.map((e) => (e.kind === 'cardio' ? formatCardio(e.block) : displayName(variants.get(e.variantId)))).join(' · ');

  /**
   * Deux séances prévues (version 1.68.0), une par lieu : un bouton pour chacune, la maison puis la salle, sans tenir
   * compte ni de l'heure ni du lieu choisi (qui ne sert plus qu'à la séance libre et au programme). Une séance du
   * programme choisie par sa puce reprend le bouton unique.
   */
  const bothPlans = plans.length > 1;
  const shownPlans = [...plans].reverse();
  const titleOf = (plan: SessionPlan) => planTitle(plan, (id) => variants.get(id)?.exercise.primaryGroup, (id) => ctxFor(id, planAtHome(plan)).cfg.sets);

  /** Exercices dans l'ordre du plan, charge et cible recalculées par le moteur maintenant, au lieu du plan (§5.9). */
  async function startPlanned(plan: SessionPlan) {
    const available = (id: string) => {
      const ref = variants.get(id);
      return !!ref && !ref.exercise.archived && !ref.variant.archived;
    };
    await commit(startFromPlan(plan, ctxFor, available, Date.now(), newId()));
    navigate('seance');
  }

  /** Puces des séances du lieu (la proposée enfoncée), une séance écartée marquée « · après badminton ». */
  const queueChoice = queue.length > (chosen ? 1 : 0) && (
    <div className="queue-choice">
      <p className="muted small">{chosen ? `Autre séance, ${home ? 'à la maison' : 'à la salle'} :` : `Séances ${home ? 'à la maison' : 'à la salle'} :`}</p>
      <div className="place-choice" role="group" aria-label="Séance proposée">
        {queue.map((e) => (
          <button key={e.plan.id} type="button" className="chip" aria-pressed={e === chosen} onClick={() => setPicked(e.plan.id)}>
            {entryLabel(e)}
            {e.blockedBy && ` · après ${e.blockedBy}`}
          </button>
        ))}
      </div>
      {queue
        .filter((e) => e.blockedBy && e !== chosen)
        .map((e) => (
          <p key={e.plan.id} className="muted small">
            {e.programSession!.title} passée : pas le lendemain du {e.blockedBy}.
          </p>
        ))}
    </div>
  );

  /** Version 1.40.0 : boutons secondaires sous « Démarrer » et le choix du lieu, chacun lisible comme une action. */
  return (
    <main className="screen tab-screen home">
      {/* Titre masqué à l'écran (version 1.40.0), gardé pour le lecteur d'écran : « Démarrer » reste à l'écran. */}
      <h1 className="brand visually-hidden">MyFitApp</h1>
      <ActivityBanner />
      <WeeklyRecapBlock />
      {/* Groupe moins travaillé (version 1.38.0) : une seule ligne depuis la version 1.51.0. */}
      <GroupAlerts />
      {/* Articulation trop sollicitée (version 1.53.0, §19.14) : sous l'alerte « groupe moins travaillé ». */}
      <JointAlerts />
      {active ? (
        <button type="button" className="btn primary huge" data-home-start="" onClick={() => navigate('seance')}>
          Reprendre la séance
          {/* À la maison, pas de chronomètre : la durée n'a pas d'importance. */}
          <span className="chrono-inline">{active.location === 'maison' ? 'à la maison' : formatDuration(elapsedMs(active, now))}</span>
        </button>
      ) : chosen ? (
        <>
          {bothPlans && !chosen.programSession ? (
            <div className="start-pair" role="group" aria-label="Séances prévues">
              {shownPlans.map((plan) => (
                <button key={plan.id} type="button" className="btn primary huge" data-home-start="" onClick={() => void startPlanned(plan)}>
                  <span className="start-pair-label">Démarrer · {planAtHome(plan) ? 'Maison' : 'Salle'}</span>
                  <span className="start-pair-title">{titleOf(plan)}</span>
                </button>
              ))}
            </div>
          ) : (
            <button type="button" className="btn primary huge" data-home-start="" onClick={() => void startPlanned(chosen.plan)}>
              {chosen.programSession ? 'Démarrer la séance' : 'Démarrer la séance prévue'}
              {chosen.programSession ? (
                // Une seule ligne, tronquée au besoin : le bouton garde ses 88 px (« Démarrer » reste à l'écran, §3.7).
                <span className="chrono-inline proposed-line">
                  {place} · {chosen.programSession.title}
                </span>
              ) : (
                // Séance prévue (version 1.68.1) : toujours son lieu, puis ses groupes.
                <span className="start-pair-title">
                  {place} · {titleOf(chosen.plan)}
                </span>
              )}
            </button>
          )}
          <button type="button" className="btn big free-session" onClick={() => void start()}>
            {home ? 'Séance libre à la maison' : 'Séance libre'}
          </button>
          {placeChoice}
          {queueChoice}
        </>
      ) : (
        <>
          <button type="button" className="btn primary huge" data-home-start="" onClick={() => void start()}>
            {home ? 'Démarrer une séance à la maison' : 'Démarrer une séance'}
          </button>
          {placeChoice}
          {queueChoice}
        </>
      )}
      <div className="home-actions">
        {completeButton}
        {!active &&
          shownPlans.map((plan) => {
            // Carte « Ma séance prévue » (version 1.40.0) : tout le cadre ouvre la préparation ; toujours son lieu (1.68.1).
            const at = planAtHome(plan) ? 'maison' : 'salle';
            const title = `Ma séance prévue à la ${at}`;
            return (
              <button
                key={plan.id}
                type="button"
                className="card action-card plan-summary"
                aria-label={`${title} : ${names(plan.items)}`}
                onClick={() => navigate('seance-prevue', bothPlans ? at : '')}
              >
                <span className="action-card-text">
                  <span className="action-card-title">{title}</span>
                  <span className="action-card-sub plan-names" data-testid="plan-summary">
                    {names(plan.items)}
                  </span>
                </span>
                <span className="action-card-chevron" aria-hidden="true">
                  ›
                </span>
              </button>
            );
          })}
        {!active && chosen?.programSession && (
          // Séance du programme proposée (version 1.65.0) : tout le cadre ouvre sa préparation.
          <button type="button" className="card action-card program-proposed" onClick={() => navigate('programme', chosen.plan.id)}>
            <span className="action-card-text">
              <span className="action-card-title">
                {chosen.rank} · {place} · {chosen.programSession.title}
              </span>
              <span className="action-card-sub" data-testid="program-proposed">
                {names(chosen.plan.items)}
              </span>
              {chosen.programSession.note && <span className="action-card-sub">Note : {chosen.programSession.note}</span>}
            </span>
            <span className="action-card-chevron" aria-hidden="true">
              ›
            </span>
          </button>
        )}
        {!active && program && (
          // Programme de la semaine (version 1.64.0) : tout le cadre ouvre ses séances.
          <button type="button" className="card action-card program-summary" onClick={() => navigate('programme')}>
            <span className="action-card-text">
              <span className="action-card-title">Programme de la semaine</span>
              <span className="action-card-sub" data-testid="program-summary">
                {programDone === program.sessions.length ? 'Programme terminé' : `${programDone} ${programDone > 1 ? 'faites' : 'faite'} sur ${program.sessions.length}`}
              </span>
            </span>
            <span className="action-card-chevron" aria-hidden="true">
              ›
            </span>
          </button>
        )}
        {/* Séance pour compléter la semaine (version 1.39.0) : à côté de la séance prévue, jamais à sa place. */}
        {/* Masquée tant que le programme de la semaine a des séances non faites (version 1.65.0). */}
        {!programPending(program, sessions) && <WeekSuggestionCard />}
        <ActivityEntry
          before={
            !active &&
            !bothPlans && (
              // Avec une séance prévue (version 1.68.0) : celle de l'autre lieu, encore libre.
              <button type="button" className="btn prepare-plan" onClick={() => navigate('seance-prevue', plans[0] ? (planAtHome(plans[0]) ? 'salle' : 'maison') : '')}>
                Préparer ma prochaine séance
              </button>
            )
          }
        />
        {!active && !program && (
          // Sur sa propre ligne : la rangée « Préparer ma prochaine séance » / « + Activité » ne change pas (§3.7).
          <button type="button" className="btn paste-program" onClick={() => navigate('programme', 'coller')}>
            Coller le programme de la semaine
          </button>
        )}
      </div>
      {remind && (
        <div className="banner info reminder" role="status">
          <span>
            {lastExportAt ? `Aucune sauvegarde depuis plus de ${unprotected ? 7 : 14} jours.` : 'Pense à sauvegarder tes séances.'}
            {unprotected && ' Ton navigateur ne protège pas tes données.'}
          </span>
          <button type="button" className="btn" onClick={() => void exportNow()}>
            Exporter
          </button>
        </div>
      )}
    </main>
  );
}
