/**
 * Lecture du texte d'un programme de la semaine (version 1.64.0) : celui que Claude écrit à partir de l'export pour le
 * coach (§19.13), collé depuis le téléphone. Une ligne par élément, robuste aux petites variations (majuscules,
 * accents, espaces, séparateurs, puces ou non) ; rien n'est deviné : ce qui n'est pas compris est relevé pour l'aperçu.
 *
 * PROGRAMME · semaine du 21 déc.            (facultatif : titre)
 * SÉANCE 1 · Salle · Dos, épaules, biceps   (début d'une séance : lieu, titre ; le numéro est indicatif)
 * Note : si 1 h dispo                       (facultatif, une par séance)
 * Pas le lendemain du badminton             (facultatif : activité confirmée la veille)
 * - Tirage vertical — Prise serrée          (exercice, variante comprise)
 * - Curl marteau · 2 séries                 (nombre de séries seulement s'il diffère du standard)
 * - Tapis de marche 10 min neutre           (cardio : toute ligne avec des minutes)
 *
 * Fonctions pures.
 */
import { readCardioNumbers } from '../cardio/model';
import { normalizeName } from '../library/text';
import { MAX_PLANNED_SETS } from '../session/ops';

export type ParsedProgramLine =
  | { kind: 'exercise'; key: string; line: string; name: string; sets: number | null; setsInvalid: boolean }
  | { kind: 'cardio'; key: string; line: string; minutes: number; distanceKm: number | null };

export interface ParsedProgramSession {
  key: string;
  /** Ligne d'en-tête telle qu'écrite. */
  header: string;
  /** null : lieu absent ou inconnu, à choisir dans l'aperçu. */
  location: 'salle' | 'maison' | null;
  title: string;
  note: string | null;
  /** Activités dont la veille écarte la séance de la proposition (« badminton »). */
  notAfter: string[];
  lines: ParsedProgramLine[];
}

export interface ParsedProgram {
  title: string | null;
  sessions: ParsedProgramSession[];
  /** Lignes non vides hors des séances (texte avant la première séance), ignorées. */
  ignored: string[];
}

const SEP = '[·:|\\-–—.]';
const HEADER = new RegExp(`^s[eéèÉE]ance\\s*(\\d+)?\\s*${SEP}*\\s*(.*)$`, 'iu');
const PLACE = new RegExp(`^(salle|maison)\\b\\s*${SEP}*\\s*(.*)$`, 'iu');
const PLACE_HEADER = new RegExp(`^(salle|maison)\\s*${SEP}\\s*(.+)$`, 'iu');
const PROGRAM = new RegExp(`^programme\\b\\s*${SEP}*\\s*(.*)$`, 'iu');
const NOTE = /^note\s*[:：\-–—]\s*(.*)$/iu;
const NOT_AFTER = /^pas\s+le\s+lendemain\s+(?:du|de\s+la|de\s+l['’]|des|de|d['’])\s*(.+?)\s*\.?$/iu;
const SETS = /\s*[·:,\-–—(]*\s*(\d+)\s*s[eé]ries?\s*\)?\s*$/iu;
const BULLET = /^(?:[-–—•*·▪◦]+|\d+[.)])\s+/u;

/** Contenu du premier bloc de code s'il y en a un (bouton « Copier » de l'appli Claude), sinon le texte entier. */
export function programBody(text: string): string {
  const lines = text.split(/\r?\n/);
  const open = lines.findIndex((l) => l.trim().startsWith('```'));
  if (open < 0) return text;
  const close = lines.findIndex((l, i) => i > open && l.trim().startsWith('```'));
  return lines.slice(open + 1, close < 0 ? undefined : close).join('\n');
}

const clean = (s: string) => s.replace(/[\u00a0\u202f\u2007]/g, ' ').replace(/\s+/g, ' ').trim();

function header(line: string): { location: 'salle' | 'maison' | null; title: string } | null {
  const h = HEADER.exec(line);
  if (h) {
    const rest = clean(h[2] ?? '');
    const p = PLACE.exec(rest);
    if (p) return { location: p[1]!.toLowerCase() as 'salle' | 'maison', title: clean(p[2] ?? '') };
    return { location: null, title: rest };
  }
  const p = PLACE_HEADER.exec(line);
  return p ? { location: p[1]!.toLowerCase() as 'salle' | 'maison', title: clean(p[2]!) } : null;
}

export function parseProgram(text: string): ParsedProgram {
  const result: ParsedProgram = { title: null, sessions: [], ignored: [] };
  let current: ParsedProgramSession | null = null;
  let n = 0;
  for (const raw of programBody(text).split(/\r?\n/)) {
    const line = clean(raw).replace(/^\*\*(.*)\*\*$/u, '$1').replace(/^#+\s*/u, '');
    if (!line || line.startsWith('```')) continue;
    const h = header(line);
    if (h) {
      current = { key: `s${result.sessions.length + 1}`, header: line, location: h.location, title: h.title, note: null, notAfter: [], lines: [] };
      result.sessions.push(current);
      continue;
    }
    if (!current) {
      const p = PROGRAM.exec(line);
      if (p && result.title === null) result.title = clean(p[1] ?? '') || null;
      else result.ignored.push(line);
      continue;
    }
    const body = clean(line.replace(BULLET, ''));
    if (!body) continue;
    const note = NOTE.exec(body);
    if (note) {
      const value = clean(note[1] ?? '');
      if (value) current.note = current.note ? `${current.note} ${value}` : value;
      continue;
    }
    const after = NOT_AFTER.exec(body);
    if (after) {
      const activity = clean(after[1]!);
      if (activity && !current.notAfter.some((a) => normalizeName(a) === normalizeName(activity))) current.notAfter.push(activity);
      continue;
    }
    n += 1;
    const cardio = readCardioNumbers(body);
    if (cardio) {
      current.lines.push({ kind: 'cardio', key: `l${n}`, line: body, minutes: cardio.minutes, distanceKm: cardio.distanceKm });
      continue;
    }
    const sets = SETS.exec(body);
    const count = sets ? Number(sets[1]) : null;
    const name = clean(sets ? body.slice(0, sets.index) : body);
    current.lines.push({
      kind: 'exercise',
      key: `l${n}`,
      line: body,
      name: name || body,
      sets: count !== null && count >= 1 && count <= MAX_PLANNED_SETS ? count : null,
      setsInvalid: count !== null && !(count >= 1 && count <= MAX_PLANNED_SETS),
    });
  }
  return result;
}
