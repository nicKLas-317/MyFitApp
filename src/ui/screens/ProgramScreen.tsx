import { useState } from 'react';
import { useApp } from '../../app/store';
import { navigate } from '../../app/hooks';
import { displayName } from '../../library/catalog';
import { formatCardio } from '../../cardio/model';
import { atHome, doneCount, programSessionDone } from '../../plan/program';
import { ConfirmRemove } from '../ActionMenu';
import { doneLabel } from '../ProgramSessionInfo';

/**
 * Programme de la semaine (version 1.64.0) : les séances collées, dans l'ordre de priorité, salle et maison, chacune
 * faite ou non ; un appui ouvre sa préparation (modifier, démarrer). « Coller un nouveau programme » le remplace.
 */
export function ProgramScreen() {
  const { program, saveProgram, sessions, variants } = useApp();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <main className="screen tab-screen program-screen">
      <header className="simple-header">
        <a href="#/" className="back" aria-label="Accueil">
          ‹
        </a>
        <h1>Programme de la semaine</h1>
      </header>
      {failed && (
        <p className="field-error" role="alert">
          Enregistrement impossible : réessaie.
        </p>
      )}
      {!program ? (
        <p className="muted">Aucun programme : colle celui que Claude t’a écrit à partir de l’export pour le coach.</p>
      ) : (
        <>
          <p className="muted" data-testid="program-progress">
            {program.title ? `${program.title[0]!.toUpperCase()}${program.title.slice(1)} · ` : ''}
            {doneCount(program, sessions) === program.sessions.length
              ? 'Programme terminé'
              : `${doneCount(program, sessions)} ${doneCount(program, sessions) > 1 ? 'faites' : 'faite'} sur ${program.sessions.length}`}
          </p>
          <ol className="program-list" aria-label="Séances du programme">
            {program.sessions.map((ps, i) => {
              const status = doneLabel(programSessionDone(ps, sessions));
              const names = ps.items.map((item) => (item.kind === 'cardio' ? formatCardio(item.block) : displayName(variants.get(item.variantId)))).join(' · ');
              return (
                <li key={ps.id}>
                  <button
                    type="button"
                    className="card action-card program-session"
                    data-program-session={ps.id}
                    data-done={status ? '' : undefined}
                    onClick={() => navigate('programme', ps.id)}
                  >
                    <span className="action-card-text">
                      <span className="action-card-title">
                        {i + 1} · {atHome(ps) ? 'Maison' : 'Salle'} · {ps.title}
                      </span>
                      {status && <span className="program-done">✓ {status}</span>}
                      {ps.notAfter?.map((a) => (
                        <span key={a} className="action-card-sub">
                          Pas le lendemain du {a}
                        </span>
                      ))}
                      <span className="action-card-sub">{names || 'Aucun exercice'}</span>
                    </span>
                    <span className="action-card-chevron" aria-hidden="true">
                      ›
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </>
      )}
      <a className={program ? 'btn big' : 'btn primary big'} href="#/programme/coller">
        {program ? 'Coller un nouveau programme' : 'Coller le programme de la semaine'}
      </a>
      {program &&
        (confirmDelete ? (
          <ConfirmRemove
            question="Supprimer le programme de la semaine ? Les séances faites restent dans l’historique."
            onCancel={() => setConfirmDelete(false)}
            onConfirm={async () => {
              setConfirmDelete(false);
              setFailed(!(await saveProgram(null, { ...program, replacedAt: Date.now() })));
            }}
          />
        ) : (
          <button type="button" className="link danger" onClick={() => setConfirmDelete(true)}>
            Supprimer le programme
          </button>
        ))}
    </main>
  );
}
