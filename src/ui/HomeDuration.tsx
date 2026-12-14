import { useId, useState } from 'react';
import { formatDurationLong, formatHour } from '../session/format';
import { HOME_MINUTES_MAX, parseMinutes } from '../session/homeDuration';
import type { DurationCheck } from '../session/finishCheck';

export const HOME_MINUTES_ERROR = `Durée invalide : de 1 à ${HOME_MINUTES_MAX} min, ou vide.`;

/** Message d'une durée invalide : facultative (maison, « ou vide ») ou obligatoire (salle, version 1.62.0). */
export const minutesError = (max: number, optional: boolean): string => `Durée invalide : de 1 à ${max} min${optional ? ', ou vide' : ''}.`;

/**
 * « Durée : 14 min », « Durée : non chronométrée (saisie après coup) » ; au-delà du seuil (version 1.62.0), « Durée à
 * vérifier : 40 min (jusqu'à ta dernière saisie, 7 h 40), 5 h 00 depuis le début ».
 */
function DurationText({ minutes, late, check }: { minutes: number | null; late?: boolean; check?: DurationCheck | null }) {
  const value = minutes !== null ? formatDurationLong(minutes * 60_000) : 'non chronométrée';
  if (check) {
    // Heures et durées d'un bloc (« 7 h 40 », « 5 h 00 ») : jamais coupées en fin de ligne.
    const keep = (text: string) => text.replace(/ /g, '\u00a0');
    const last = keep(formatHour(check.lastAt));
    return (
      <p className="home-duration-text" data-testid="home-duration-text">
        Durée à vérifier : <strong>{value}</strong>
        <span className="muted">
          {minutes === null && late ? ` (saisie après coup, dernière saisie à ${last})` : ` (jusqu’à ta dernière saisie, ${last})`},{' '}
          {keep(formatDurationLong(check.totalMs))} depuis le début
        </span>
      </p>
    );
  }
  return (
    <p className="home-duration-text" data-testid="home-duration-text">
      Durée : <strong>{value}</strong>
      {minutes === null && late && <span className="muted"> (saisie après coup)</span>}
    </p>
  );
}

/**
 * Durée dans le volet de fin : à la maison (version 1.61.0) et, au-delà du seuil, à la salle (version 1.62.0). La
 * durée retenue, rien à faire par défaut ; « Modifier » ouvre le champ en un appui, « Vider » la retire (maison
 * seulement). La valeur est enregistrée avec la fin de la séance.
 */
export function HomeDurationDraft({
  minutes,
  late,
  check = null,
  optional = true,
  max = HOME_MINUTES_MAX,
  text,
  error,
  onText,
}: {
  minutes: number | null;
  late: boolean;
  check?: DurationCheck | null;
  /** Durée facultative (maison : « Vider ») ; obligatoire à la salle. */
  optional?: boolean;
  max?: number;
  /** Saisie en cours ; null tant que « Modifier » n'a pas été touché. */
  text: string | null;
  error: boolean;
  onText(text: string | null): void;
}) {
  const id = useId();
  if (text === null) {
    return (
      <div className="home-duration row" data-testid="home-duration">
        <DurationText minutes={minutes} late={late} check={check} />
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
        {optional && (
          <button type="button" className="btn" aria-label="Vider la durée" onClick={() => onText('')}>
            Vider
          </button>
        )}
      </div>
      {error && (
        <p className="field-error" role="alert">
          {minutesError(max, optional)}
        </p>
      )}
    </div>
  );
}

/**
 * Durée d'une séance terminée dans le détail de l'historique : à la maison (version 1.61.0), corrigée ou vidée ; à la
 * salle (version 1.62.0), corrigée (obligatoire), la fin suivant la durée.
 */
export function HomeDurationEditor({
  minutes,
  optional = true,
  onSave,
}: {
  minutes: number | null;
  optional?: boolean;
  onSave(minutes: number | null): void;
}) {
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
        const value = parseMinutes(text, HOME_MINUTES_MAX, optional);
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
        {optional && (
          <button type="button" className="btn" aria-label="Vider la durée" onClick={() => setText('')}>
            Vider
          </button>
        )}
      </div>
      {error && (
        <p className="field-error" role="alert">
          {minutesError(HOME_MINUTES_MAX, optional)}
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
