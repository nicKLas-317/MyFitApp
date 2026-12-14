import { useEffect, useRef, useState } from 'react';
import { useApp } from '../app/store';
import { navigate } from '../app/hooks';
import { isForgotten, missingFeelings } from '../session/ops';
import { finishTimed } from '../session/homeDuration';
import { formatDurationLong, fromDateTimeLocal, toDateTimeLocal } from '../session/format';
import { MissingFeelings } from './MissingFeelings';

/**
 * Séance oubliée (§6) : ouverte depuis plus de 4 heures à la réouverture : au lancement de l'appli, et, depuis la
 * version 1.62.0, à chaque retour au premier plan (Chrome garde souvent l'appli en mémoire : sans cela, la fenêtre ne
 * venait jamais).
 * Propose de la terminer à l'heure réelle (préremplie avec la dernière modification) ou de la poursuivre.
 * Rien n'est jamais terminé ni supprimé automatiquement.
 */
export function ForgottenDialog() {
  const { active, commit, setLastFinish } = useApp();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [openedAt, setOpenedAt] = useState(() => Date.now());
  const [endText, setEndText] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [missing, setMissing] = useState(() => (active ? missingFeelings(active).map((p) => p.variantId) : []));
  const activeRef = useRef(active);
  activeRef.current = active;

  // Retour au premier plan : une réouverture comme une autre (« Poursuivre » ne vaut que jusque-là).
  useEffect(() => {
    const reopened = () => {
      if (document.visibilityState !== 'visible') return;
      const current = activeRef.current;
      setOpenedAt(Date.now());
      setDismissed(null);
      setEndText(null);
      setError(false);
      setMissing(current ? missingFeelings(current).map((p) => p.variantId) : []);
    };
    document.addEventListener('visibilitychange', reopened);
    window.addEventListener('pageshow', reopened);
    return () => {
      document.removeEventListener('visibilitychange', reopened);
      window.removeEventListener('pageshow', reopened);
    };
  }, []);

  if (!active || active.startedAt === null || dismissed === active.id || !isForgotten(active, openedAt)) return null;
  const startedAt = active.startedAt;
  const value = endText ?? toDateTimeLocal(Math.max(active.updatedAt, startedAt));

  async function finish() {
    if (!active) return;
    const end = fromDateTimeLocal(value);
    if (end === null || end < startedAt - 60_000 || end > Date.now() + 60_000) {
      setError(true);
      return;
    }
    // À la maison (version 1.61.0) : durée mesurée jusqu'à l'heure de fin réelle.
    const { session, removed } = finishTimed(active, end);
    setLastFinish({ sessionId: session.id, removed });
    setDismissed(active.id);
    navigate('recap', session.id);
    await commit(session);
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="forgotten-title">
      <div className="dialog">
        <h2 id="forgotten-title">Séance toujours en cours</h2>
        <p>Cette séance est ouverte depuis {formatDurationLong(openedAt - startedAt)}.</p>
        <label htmlFor="forgotten-end">Heure de fin réelle</label>
        <input
          id="forgotten-end"
          type="datetime-local"
          value={value}
          min={toDateTimeLocal(startedAt)}
          max={toDateTimeLocal(Date.now())}
          aria-invalid={error}
          onChange={(e) => {
            setEndText(e.target.value);
            setError(false);
          }}
        />
        {error && (
          <p className="field-error" role="alert">
            L’heure de fin doit se situer entre le début de la séance et maintenant.
          </p>
        )}
        <MissingFeelings session={active} variantIds={missing} />
        <div className="row">
          <button type="button" className="btn primary" onClick={() => void finish()}>
            Terminer la séance
          </button>
          <button type="button" className="btn" onClick={() => setDismissed(active.id)}>
            Poursuivre
          </button>
        </div>
      </div>
    </div>
  );
}
