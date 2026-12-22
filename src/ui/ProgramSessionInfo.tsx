import type { ProgramSession, Session } from '../domain/types';
import { formatShortDay } from '../session/format';

/** « Faite le 21 déc. » (« et le 23 déc. » si refaite) ; rien tant qu'elle n'est pas faite. */
export function doneLabel(done: readonly Session[]): string | null {
  return done.length > 0 ? `Faite le ${done.map((s) => formatShortDay(s.date)).join(' et le ')}` : null;
}

/** Séance du programme (version 1.64.0) : faite ou non, sa note, les activités dont la veille l'écarte. */
export function ProgramSessionInfo({ ps, done }: { ps: ProgramSession; done: readonly Session[] }) {
  const status = doneLabel(done);
  if (!status && !ps.note && !ps.notAfter?.length) return null;
  return (
    <div className="program-info">
      {status && <p className="program-done">✓ {status}</p>}
      {ps.notAfter?.map((a) => (
        <p key={a} className="muted small">
          Pas le lendemain du {a}
        </p>
      ))}
      {ps.note && <p className="muted small program-note">Note : {ps.note}</p>}
    </div>
  );
}
