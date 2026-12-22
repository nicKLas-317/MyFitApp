import { useState } from 'react';
import type { Incline } from '../../domain/types';
import { useApp } from '../../app/store';
import { navigateReplace } from '../../app/hooks';
import { displayName, type VariantRef } from '../../library/catalog';
import { formatCardio, isValidMinutes, makeCardioBlock } from '../../cardio/model';
import { newId } from '../../session/ops';
import { finalizeProgram, replaceProgram } from '../../plan/program';
import {
  draftBlockers,
  isDuplicate,
  programDraft,
  updateDraftItem,
  updateDraftSession,
  type ProgramDraft,
  type ProgramDraftCardio,
  type ProgramDraftExercise,
  type ProgramDraftSession,
} from '../../plan/programDraft';
import { ExerciseBrowser } from '../library/ExerciseBrowser';

/** Texte et aperçu gardés le temps de l'ouverture de l'appli (création d'un exercice, fiche, retour). */
const memory: { text: string; draft: ProgramDraft | null } = { text: '', draft: null };

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/**
 * Coller le programme de la semaine (version 1.64.0) : le texte écrit par Claude, lu séance par séance ; un aperçu
 * montre ce qui est reconnu et ce qui reste à vérifier (exercice inconnu : le plus proche proposé, à prendre, à
 * remplacer ou à retirer ; nom qui hésite ; machine ou inclinaison à choisir ; lieu). Rien n'est enregistré avant
 * « Enregistrer le programme » (ou « Remplacer le programme en cours »), qui fait office de confirmation.
 */
export function ProgramPaste() {
  const { exercises, cardioMachines, program, saveProgram, saveExercises } = useApp();
  const [text, setTextState] = useState(memory.text);
  const [draft, setDraftState] = useState<ProgramDraft | null>(memory.draft);
  const [message, setMessage] = useState<string | null>(null);
  const [picking, setPicking] = useState<{ session: string; item: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const setText = (t: string) => {
    memory.text = t;
    setTextState(t);
  };
  const setDraft = (d: ProgramDraft | null) => {
    memory.draft = d;
    setDraftState(d);
  };

  function read(source: string) {
    const next = programDraft(source, exercises, cardioMachines);
    if (next.sessions.length === 0) {
      setDraft(null);
      setMessage('Aucune séance trouvée : chaque séance commence par une ligne « SÉANCE 1 · Salle · … ».');
      return;
    }
    setMessage(null);
    setDraft(next);
  }

  async function paste() {
    try {
      const clip = await navigator.clipboard.readText();
      setText(clip);
      read(clip);
    } catch {
      setMessage('Collage refusé par le navigateur : colle le texte dans la zone ci-dessous.');
    }
  }

  async function save() {
    if (!draft || draftBlockers(draft) > 0) return;
    const now = Date.now();
    const result = finalizeProgram(draft, exercises, now, newId);
    if (result.exercises.length > 0 && !(await saveExercises(result.exercises))) {
      setFailed(true);
      return;
    }
    const { program: next, previous } = replaceProgram(program, result.program, now);
    if (!(await saveProgram(next, previous ?? undefined))) {
      setFailed(true);
      return;
    }
    setText('');
    setDraft(null);
    navigateReplace('programme');
  }

  if (draft && picking) {
    return (
      <Picker
        onCancel={() => setPicking(null)}
        onPick={(ref) => {
          setDraft(updateDraftItem(draft, picking.session, picking.item, { variantId: ref.variant.id, confirmed: true, removed: false }));
          setPicking(null);
        }}
      />
    );
  }

  const blockers = draft ? draftBlockers(draft) : 0;
  return (
    <main className="screen tab-screen program-paste">
      <header className="simple-header">
        <a href="#/programme" className="back" aria-label="Programme de la semaine">
          ‹
        </a>
        <h1>Coller le programme</h1>
      </header>
      {!draft ? (
        <>
          {'clipboard' in navigator && (
            <button type="button" className="btn primary big" onClick={() => void paste()}>
              Coller
            </button>
          )}
          <div className="data-section">
            <label htmlFor="program-text">Ou colle le texte ici</label>
            <textarea id="program-text" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          {message && (
            <p className="field-error" role="alert">
              {message}
            </p>
          )}
          {text.trim() && (
            <button type="button" className="btn big" onClick={() => read(text)}>
              Lire le programme
            </button>
          )}
        </>
      ) : (
        <>
          <p className="muted">
            {draft.title ? `${draft.title[0]!.toUpperCase()}${draft.title.slice(1)} · ` : ''}
            {plural(draft.sessions.length, 'séance', 'séances')}
          </p>
          {draft.sessions.map((s, i) => (
            <SessionPreview
              key={s.key}
              index={i + 1}
              session={s}
              onSession={(patch) => setDraft(updateDraftSession(draft, s.key, patch))}
              onItem={(item, patch) => setDraft(updateDraftItem(draft, s.key, item, patch))}
              onPick={(item) => setPicking({ session: s.key, item })}
            />
          ))}
          {draft.ignored.length > 0 && <p className="muted small">Lignes ignorées : {draft.ignored.join(' · ')}</p>}
          {failed && (
            <p className="field-error" role="alert">
              Enregistrement impossible : réessaie.
            </p>
          )}
          {blockers > 0 ? (
            <p className="program-blockers" role="status">
              {plural(blockers, 'point à vérifier', 'points à vérifier')} avant d’enregistrer
            </p>
          ) : (
            <button type="button" className="btn primary big" onClick={() => void save()}>
              {program ? 'Remplacer le programme en cours' : 'Enregistrer le programme'}
            </button>
          )}
          <button type="button" className="btn" onClick={() => setDraft(null)}>
            Modifier le texte
          </button>
        </>
      )}
    </main>
  );
}

function SessionPreview({
  index,
  session,
  onSession,
  onItem,
  onPick,
}: {
  index: number;
  session: ProgramDraftSession;
  onSession(patch: Partial<ProgramDraftSession>): void;
  onItem(item: string, patch: Partial<ProgramDraftExercise> | Partial<ProgramDraftCardio>): void;
  onPick(item: string): void;
}) {
  const { cardioMachines } = useApp();
  const place = session.location === 'maison' ? 'Maison' : session.location === 'salle' ? 'Salle' : null;
  return (
    <section className="card program-preview" aria-label={`Séance ${index}`}>
      <h2 className="program-preview-title">
        Séance {index}
        {place ? ` · ${place}` : ''} · {session.title || 'sans titre'}
      </h2>
      {!place && (
        <div className="to-check">
          <p>Lieu à choisir :</p>
          <div className="place-choice" role="group" aria-label={`Lieu : séance ${index}`}>
            {(['salle', 'maison'] as const).map((loc) => (
              <button key={loc} type="button" className="chip" aria-pressed={false} onClick={() => onSession({ location: loc })}>
                {loc === 'salle' ? 'Salle' : 'Maison'}
              </button>
            ))}
          </div>
        </div>
      )}
      {session.notAfter.map((a) => (
        <p key={a} className="muted small">
          Pas le lendemain du {a}
        </p>
      ))}
      {session.note && <p className="muted small">Note : {session.note}</p>}
      <ul className="program-preview-items">
        {session.items.map((item) =>
          item.kind === 'exercise' ? (
            <ExercisePreview key={item.key} session={session} item={item} onChange={(patch) => onItem(item.key, patch)} onPick={() => onPick(item.key)} />
          ) : (
            <CardioPreview key={item.key} item={item} home={session.location === 'maison'} machines={cardioMachines} onChange={(patch) => onItem(item.key, patch)} />
          ),
        )}
      </ul>
    </section>
  );
}

function ExercisePreview({
  session,
  item,
  onChange,
  onPick,
}: {
  session: ProgramDraftSession;
  item: ProgramDraftExercise;
  onChange(patch: Partial<ProgramDraftExercise>): void;
  onPick(): void;
}) {
  const { variants, ctxFor } = useApp();
  if (item.removed) {
    return (
      <li className="program-line removed">
        <span className="muted">Retiré : « {item.name} »</span>
        <button type="button" className="link" onClick={() => onChange({ removed: false })}>
          Remettre
        </button>
      </li>
    );
  }
  if (item.variantId) {
    const ref = variants.get(item.variantId);
    const standard = ctxFor(item.variantId, session.location === 'maison').cfg.sets;
    const warnings = [
      item.sets !== null && item.sets !== standard ? `${plural(item.sets, 'série', 'séries')} au lieu de ${standard}` : null,
      item.setsInvalid ? 'nombre de séries illisible : séries habituelles' : null,
      session.location === 'maison' && (ref?.exercise.equipment === 'machine' || ref?.exercise.equipment === 'poulie') ? 'une machine, à la maison' : null,
      isDuplicate(session, item) ? 'en double : gardé une fois' : null,
    ].filter((w): w is string => !!w);
    return (
      <li className="program-line ok" data-variant={item.variantId}>
        <span>✓ {displayName(ref)}</span>
        {item.confirmed && <span className="muted small"> (pour « {item.name} »)</span>}
        {warnings.length > 0 && <span className="program-warning">{warnings.join(' · ')}</span>}
        {item.confirmed && (
          <button type="button" className="link" onClick={onPick}>
            Changer
          </button>
        )}
      </li>
    );
  }
  const reason =
    item.check?.kind === 'ambiguous'
      ? 'Plusieurs exercices possibles :'
      : item.check?.kind === 'variant'
        ? `Variante « ${item.check.name} » inconnue. Proposé :`
        : item.check?.kind === 'probable'
          ? 'À vérifier. Proposé :'
          : 'Pas dans ta bibliothèque. Le plus proche :';
  const options = [item.proposal, ...item.candidates].filter((v, i, all): v is string => !!v && all.indexOf(v) === i);
  return (
    <li className="program-line to-check" data-check={item.check?.kind}>
      <p>
        <strong>« {item.name} »</strong>
      </p>
      <p className="muted">{reason}</p>
      <div className="program-choices">
        {options.map((id) => (
          <button key={id} type="button" className="btn" onClick={() => onChange({ variantId: id, confirmed: true })}>
            {options.length === 1 ? `Prendre : ${displayName(variants.get(id))}` : displayName(variants.get(id))}
          </button>
        ))}
        <button type="button" className="btn" onClick={onPick}>
          Choisir un autre
        </button>
        <button type="button" className="btn" onClick={() => onChange({ removed: true })}>
          Retirer
        </button>
      </div>
    </li>
  );
}

function CardioPreview({
  item,
  home,
  machines,
  onChange,
}: {
  item: ProgramDraftCardio;
  home: boolean;
  machines: ReturnType<typeof useApp>['cardioMachines'];
  onChange(patch: Partial<ProgramDraftCardio>): void;
}) {
  if (item.removed) {
    return (
      <li className="program-line removed">
        <span className="muted">Retiré : « {item.line} »</span>
        <button type="button" className="link" onClick={() => onChange({ removed: false })}>
          Remettre
        </button>
      </li>
    );
  }
  if (!item.machine) {
    return (
      <li className="program-line to-check">
        <p>
          <strong>« {item.line} »</strong>
        </p>
        <p className="muted">Machine de cardio inconnue :</p>
        <div className="program-choices">
          {machines.map((m) => (
            <button key={m.id} type="button" className="btn" onClick={() => onChange({ machine: m, incline: m.incline ? item.incline : 'neutre' })}>
              {m.name}
            </button>
          ))}
          <button type="button" className="btn" onClick={() => onChange({ removed: true })}>
            Retirer
          </button>
        </div>
      </li>
    );
  }
  if (!isValidMinutes(item.minutes)) {
    return (
      <li className="program-line to-check">
        <p>
          <strong>« {item.line} »</strong>
        </p>
        <p className="muted">Durée invalide (de 1 à 600 min) :</p>
        <div className="program-choices">
          <button type="button" className="btn" onClick={() => onChange({ removed: true })}>
            Retirer
          </button>
        </div>
      </li>
    );
  }
  if (item.machine.incline && item.incline === null) {
    return (
      <li className="program-line to-check">
        <p>
          <strong>« {item.line} »</strong>
        </p>
        <p className="muted">Inclinaison à choisir :</p>
        <div className="program-choices">
          {(['moyenne', 'haute'] as Incline[]).map((level) => (
            <button key={level} type="button" className="btn" onClick={() => onChange({ incline: level })}>
              {level === 'moyenne' ? 'Moyenne' : 'Haute'}
            </button>
          ))}
        </div>
      </li>
    );
  }
  const block = makeCardioBlock({ machine: item.machine, incline: item.incline ?? 'neutre', minutes: item.minutes, distanceKm: item.distanceKm }, 'apercu');
  return (
    <li className="program-line ok">
      <span>✓ Cardio · {formatCardio(block)}</span>
      {home && <span className="program-warning">une machine, à la maison</span>}
    </li>
  );
}

/** « Choisir un autre » : la recherche de l'écran d'ajout, sans quitter l'aperçu. */
function Picker({ onPick, onCancel }: { onPick(ref: VariantRef): void; onCancel(): void }) {
  const [query, setQuery] = useState('');
  return (
    <main className="screen picker">
      <header className="picker-header">
        <button type="button" className="back" aria-label="Retour à l’aperçu" onClick={onCancel}>
          ‹
        </button>
        <input
          type="search"
          className="search"
          placeholder="Exercice, machine ou muscle"
          aria-label="Rechercher un exercice"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </header>
      <ExerciseBrowser query={query} onPick={onPick} createHref={(q) => `#/nouvel-exercice/${encodeURIComponent(q)}`} pickerOrder />
    </main>
  );
}
