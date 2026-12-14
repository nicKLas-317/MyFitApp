import { useId, useState } from 'react';
import { formatDurationLong } from '../session/format';
import { HOME_MINUTES_MAX, parseHomeMinutes } from '../session/homeDuration';

export const HOME_MINUTES_ERROR = `Durée invalide : de 1 à ${HOME_MINUTES_MAX} min, ou vide.`;

/** « Durée : 14 min », « Durée : non chronométrée (saisie après coup) ». */
function DurationText({ minutes, late }: { minutes: number | null; late?: boolean }) {
  return (
    <p className="home-duration-text" data-testid="home-duration-text">
      Durée : <strong>{minutes !== null ? formatDurationLong(minutes * 60_000) : 'non chronométrée'}</strong>
      {minutes === null && late && <span className="muted"> (saisie après coup)</span>}
    </p>
  );
}

/**
 * Durée d'une séance à la maison dans le volet de fin (version 1.61.0) : la durée retenue, rien à faire par défaut ;
 * « Modifier » ouvre le champ en un appui, « Vider » la retire. La valeur est enregistrée avec la fin de la séance.
 */
export function HomeDurationDraft({
  minutes,
  late,
  text,
  error,
  onText,
}: {
  minutes: number | null;
  late: boolean;
  /** Saisie en cours ; null tant que « Modifier » n'a pas été touché. */
  text: string | null;
  error: boolean;
  onText(text: string | null): void;
}) {
  const id = useId();
  if (text === null) {
    return (
      <div className="home-duration row" data-testid="home-duration">
        <DurationText minutes={minutes} late={late} />
        <button type="button" className="btn" aria-label="Modifier la durée" onClick={() => onText(minutes !== null ? String(minutes) : '')}>
          Modifier
        </button>
      </div>
    );
  }
  return (
    <div className="home-duration" data-testid="home-duration">
      <label htmlFor={`${id}-min`}>Durée (min)</label>
      <div className="row">
        <input
          id={`${id}-min`}
          type="text"
          inputMode="numeric"
          autoFocus
          value={text}
          aria-invalid={error}
          onChange={(e) => onText(e.target.value)}
        />
        <button type="button" className="btn" aria-label="Vider la durée" onClick={() => onText('')}>
          Vider
        </button>
      </div>
      {error && (
        <p className="field-error" role="alert">
          {HOME_MINUTES_ERROR}
        </p>
      )}
    </div>
  );
}

/** Durée d'une séance à la maison dans le détail de l'historique (version 1.61.0) : corrigée ou vidée après coup. */
export function HomeDurationEditor({ minutes, onSave }: { minutes: number | null; onSave(minutes: number | null): void }) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState(false);
  if (text === null) {
    return (
      <div className="name-form home-duration row" data-testid="home-duration">
        <DurationText minutes={minutes} />
        <button type="button" className="btn" aria-label="Modifier la durée" onClick={() => setText(minutes !== null ? String(minutes) : '')}>
          Modifier
        </button>
      </div>
    );
  }
  return (
    <form
      className="name-form home-duration"
      data-testid="home-duration"
      onSubmit={(e) => {
        e.preventDefault();
        const value = parseHomeMinutes(text);
        if (value === 'invalid') {
          setError(true);
          return;
        }
        setText(null);
        setError(false);
        onSave(value);
      }}
    >
      <label htmlFor={`${id}-min`}>Durée (min)</label>
      <div className="row">
        <input
          id={`${id}-min`}
          type="text"
          inputMode="numeric"
          autoFocus
          value={text}
          aria-invalid={error}
          onChange={(e) => {
            setText(e.target.value);
            setError(false);
          }}
        />
        <button type="button" className="btn" aria-label="Vider la durée" onClick={() => setText('')}>
          Vider
        </button>
      </div>
      {error && (
        <p className="field-error" role="alert">
          {HOME_MINUTES_ERROR}
        </p>
      )}
      <div className="row">
        <button type="submit" className="btn primary">
          Enregistrer la durée
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setText(null);
            setError(false);
          }}
        >
          Annuler
        </button>
      </div>
    </form>
  );
}
