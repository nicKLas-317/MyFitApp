/**
 * Bilans de la semaine et du mois (§19.7) : calcul pur, refait à chaque affichage à partir des séances, des
 * évaluations du moteur (seule source de vérité), des activités habituelles confirmées et des pesées. Aucun score ni conseil inventé ; aucun effet
 * sur le moteur de progression. Le texte du mail est du texte brut, sans HTML.
 */
import type { WeighIn } from '../body/model';
import { activityMinutes, activityStart, doneActivities, type ActivityRecord } from '../activities/model';
import { cardioOf, formatMinutes } from '../cardio/model';
import type { CardioMachine, Exercise, MuscleGroup, Session } from '../domain/types';
import { evaluationTrack, HOME_SUFFIX, resolveConfig, type EngineSettings, type Evaluation, type Palier } from '../engine';
import { MUSCLE_GROUP_LABELS } from '../library/seed';
import { localDate, sessionStartTime, weekStart } from '../domain/calendar';
import { formatDurationLong, formatKg, formatLoad, formatShortDay, plural } from '../session/format';
import { elapsedMs } from '../session/ops';
import { isPalierValidated } from './progress';
import { computeRecords, formatRecord, type RecordBreak } from './records';
import { alertReportText, groupAlertCandidates, type GroupAlert } from './groupAlerts';
import { parentGroup } from '../domain/muscleGroups';
import { jointAlertCandidates, jointReportText, type JointAlert } from './jointAlerts';
import { subGroupLine, subGroupSets, SUB_GROUPS, type SubGroup } from './subGroups';
import { DEFAULT_RECAP_SETTINGS, groupScore, groupSeries, groupWork, LEG_CARDIO_GROUP, legCardioWeek, setsLabel, workParts } from './weekly';
import { containsTime, inPeriod, mailSubject, periodLastDay, shiftPeriod, type ReportPeriod } from './reportPeriod';

const WEEKDAY_DAY_MONTH = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

export interface PeriodTotals {
  sessionCount: number;
  /**
   * Séances à la maison (version 1.26.0), comprises dans `sessionCount` ; absent s'il n'y en a pas. Leur durée n'a pas
   * d'importance : elles n'entrent pas dans la durée en salle et ne sont jamais « sans durée ».
   */
  homeCount?: number;
  /**
   * Séances à la maison chronométrées (version 1.61.0) et leur durée totale, en minutes ; absents s'il n'y en a pas.
   * Une séance à la maison saisie après coup, ou d'avant la version 1.61.0, n'a pas de durée.
   */
  homeTimed?: number;
  homeMinutes?: number;
  /** Durée totale des séances à la salle dont le début et la fin sont connus. */
  durationMs: number;
  /**
   * Séances à la salle sans heure de début ou de fin (import) : durée inconnue, signalée (« 2 séances sans durée ») ;
   * dans la comparaison de durée, elles comptent pour 0 (version 1.50.0).
   */
  unknownDuration: number;
}

/**
 * Intervalle de comparaison (version 1.50.0) : la période précédente entière, que la période soit terminée ou en cours
 * (en début de mois ou de semaine, les écarts sont négatifs et se rattrapent au fil de la période). Avant, une période
 * en cours était comparée à la même portion de la précédente (du 1er au même jour du mois).
 */
export interface ComparedSpan {
  start: Date;
  /** Premier jour de la période comparée suivante, 0 h 00 (borne exclue). */
  next: Date;
}

/** Période précédente entière, comparée à `period`. */
export function comparedSpan(period: ReportPeriod): ComparedSpan {
  const previous = shiftPeriod(period, -1);
  return { start: previous.start, next: previous.next };
}

export interface ReportProgression {
  variantId: string;
  date: string;
  /** +1 répétition, ou poids supérieur (moins d'aide pour un exercice assisté). */
  kind: 'reps_up' | 'weight_up';
  sets: number;
  /** Palier validé. */
  from: Palier;
  /** Nouvelle cible de répétitions. */
  toReps: number;
  assisted: boolean;
  /** Exercice en secondes (gainage) : cibles en secondes. */
  seconds?: boolean;
  /** Suivi de la maison (version 1.26.0). */
  home?: true;
}

export interface ReportDecrease {
  variantId: string;
  date: string;
  weightKg: number;
  reds: number;
  assisted: boolean;
  /** Exercice au poids du corps : la baisse recommandée est « cible −1 rép. » (« cible −5 s » en secondes). */
  bodyweight?: boolean;
  seconds?: boolean;
  home?: true;
}

export interface ReportReds {
  variantId: string;
  /** Séances rouges pendant la période. */
  count: number;
  /**
   * Série de rouges en cours au même poids après la dernière séance de la période (compteur du moteur, séances « Mal »
   * neutres comprises, version 1.42.0 ; éventuellement commencée avant la période).
   */
  streak: number;
  weightKg: number;
  assisted: boolean;
  home?: true;
}

export interface PeriodReport {
  period: ReportPeriod;
  /** La période n'est pas terminée. */
  inProgress: boolean;
  /** Jour de calcul du bilan (période en cours). */
  asOf: Date;
  totals: PeriodTotals;
  /** Totaux de l'intervalle de comparaison (`compared`). */
  previous: PeriodTotals;
  compared: ComparedSpan;
  /** Minutes de cardio par machine, de la plus longue à la plus courte. */
  cardio: { machine: string; minutes: number }[];
  /** Activités habituelles confirmées (hors salle) par nom : nombre et durée totale, dans l'ordre de la première. */
  activities: { name: string; count: number; minutes: number }[];
  /**
   * Groupes affichés au récapitulatif, dans leur ordre : séances directes, indirectes et séries à la maison (absent
   * sans) ; pour les jambes, minutes de cardio comptées (version 1.41.0 : semaines à 45 min ou plus, absent sans) et,
   * sur un mois, nombre de ces semaines. `sets` (version 1.45.0) : total en séries, comme le récapitulatif (séries du
   * graphique « Séries par semaine », 3 par activité confirmée, 3 par semaine à 45 min de cardio pour les jambes, semaine
   * par semaine sur un mois).
   */
  groups: { group: MuscleGroup; count: number; indirect: number; home?: number; cardio?: number; cardioWeeks?: number; sets: number }[];
  progressions: ReportProgression[];
  /** Records battus pendant la période : le dernier de chaque exercice-variante, dans l'ordre chronologique. */
  records: RecordBreak[];
  /** Exercices avec au moins une séance rouge pendant la période. */
  reds: ReportReds[];
  /** Exercices passés en « poids inférieur » (ou « plus d'aide ») pendant la période. */
  decreases: ReportDecrease[];
  /** Première et dernière pesées de la période (une seule si une seule pesée, aucune sinon). */
  weighIns: WeighIn[];
  /**
   * Période qui contient la première séance terminée, la précédente étant entièrement avant elle (version 1.35.1) :
   * aucun écart, ni à l'écran
   * (« Premier mois suivi ») ni dans le mail (« 11 séances, premier mois suivi »).
   */
  first: boolean;
  /**
   * Version 1.52.1 : bilan d'une semaine terminée seulement, les groupes en alerte « groupe moins travaillé » le lundi
   * qui la suit (sous le seuil cette semaine et la précédente), du plus bas au plus haut, ignorés ou non ; vide sinon
   * (mois, semaine en cours, aucun groupe sous le seuil).
   */
  alerts: GroupAlert[];
  /**
   * Version 1.53.0 : bilan d'une semaine terminée seulement, les articulations en alerte « articulation trop
   * sollicitée » pour cette semaine (§19.14), ignorées ou non ; vide sinon.
   */
  jointAlerts: JointAlert[];
  /**
   * Version 1.54.0 : séries de chaque sous-groupe sur la période (§19.15), pour chaque groupe du récapitulatif (les
   * sous-groupes des jambes dans « jambes ») : une ligne de texte par groupe (« Épaules : avant 7, côté 1,5, arrière 0 »).
   */
  subGroups: { group: MuscleGroup; sets: Partial<Record<SubGroup, number>> }[];
}

export interface ReportInput {
  sessions: readonly Session[];
  exercises: readonly Exercise[];
  evaluations: readonly Evaluation[];
  settings: EngineSettings;
  /** Groupes affichés au récapitulatif hebdomadaire (§19.6). */
  groups: readonly MuscleGroup[];
  weighIns: readonly WeighIn[];
  /** Activités habituelles (réponses) : seules les confirmées comptent. */
  activities?: readonly ActivityRecord[];
  /** Machines de cardio des réglages : celles qui comptent pour les jambes (version 1.41.0). */
  machines?: readonly CardioMachine[];
  /** Seuil de l'alerte « groupe moins travaillé » (version 1.52.1, §19.11) ; 6 sans réglage. */
  alertSets?: number;
  now: number;
}

/**
 * Semaines (lundi – dimanche) de la période, chacune ramenée à sa partie comprise dans la période : une semaine pour un
 * bilan de la semaine, quatre à six pour un mois.
 */
function weekSpans(period: Pick<ReportPeriod, 'start' | 'next'>): { start: Date; next: Date }[] {
  const spans: { start: Date; next: Date }[] = [];
  for (let w = weekStart(period.start); w < period.next; w = new Date(w.getFullYear(), w.getMonth(), w.getDate() + 7)) {
    const next = new Date(w.getFullYear(), w.getMonth(), w.getDate() + 7);
    spans.push({ start: w < period.start ? period.start : w, next: next > period.next ? period.next : next });
  }
  return spans;
}

/**
 * Cardio des jambes d'une période (version 1.41.0), semaine par semaine : minutes des semaines qui atteignent 45 min
 * (sur leur partie comprise dans la période) et nombre de ces semaines, chacune valant 3 séries (version 1.45.0).
 */
function legCardioOf(sessions: readonly Session[], machines: readonly CardioMachine[], period: Pick<ReportPeriod, 'start' | 'next'>): { minutes: number; weeks: number } {
  let minutes = 0;
  let weeks = 0;
  for (const span of weekSpans(period)) {
    const m = legCardioWeek(sessions, machines, (t) => containsTime(span, t));
    if (m > 0) {
      minutes += m;
      weeks++;
    }
  }
  return { minutes, weeks };
}


function totalsOf(sessions: readonly Session[], period: Pick<ReportPeriod, 'start' | 'next'>): PeriodTotals {
  const list = sessions.filter(inPeriod(period));
  let durationMs = 0;
  let unknownDuration = 0;
  let homeCount = 0;
  let homeTimed = 0;
  let homeMinutes = 0;
  for (const s of list) {
    // À la maison : jamais dans la durée en salle ; sa propre durée quand elle est chronométrée (version 1.61.0).
    if (s.location === 'maison') {
      homeCount++;
      if (s.homeMinutes !== undefined) {
        homeTimed++;
        homeMinutes += s.homeMinutes;
      }
    }
    // Séance complétée (version 1.28.0) : la somme de ses périodes, sans la pause.
    else if (s.startedAt !== null && s.endedAt !== null) durationMs += elapsedMs(s, s.endedAt);
    else unknownDuration++;
  }
  return {
    sessionCount: list.length,
    ...(homeCount > 0 ? { homeCount } : {}),
    ...(homeTimed > 0 ? { homeTimed, homeMinutes } : {}),
    durationMs,
    unknownDuration,
  };
}

/**
 * Groupes travaillés dans la période (au moins un sous-groupe au-dessus de 0) : ceux de la section « Sous-groupes », à
 * l'écran comme dans le mail (choix de l'utilisateur).
 */
export function workedSubGroups(report: Pick<PeriodReport, 'subGroups'>): PeriodReport['subGroups'] {
  return report.subGroups.filter((g) => Object.values(g.sets).some((x) => (x ?? 0) > 0));
}

/** Sous-groupes des groupes du récapitulatif (un groupe principal une fois, dans l'ordre du récapitulatif). */
function subGroupsOf(groups: readonly MuscleGroup[], sets: ReadonlyMap<SubGroup, number>): PeriodReport['subGroups'] {
  const main = [...new Set(groups.map(parentGroup))].filter((g) => SUB_GROUPS[g]);
  return main.map((group) => ({ group, sets: Object.fromEntries(SUB_GROUPS[group]!.map((s) => [s.id, sets.get(s.id) ?? 0])) }));
}

export function buildReport(period: ReportPeriod, input: ReportInput): PeriodReport {
  const { sessions, exercises, evaluations, settings, weighIns, now } = input;
  const belongs = inPeriod(period);
  const list = sessions.filter(belongs);

  const cardio = new Map<string, number>();
  for (const s of list) for (const b of cardioOf(s)) cardio.set(b.machine, (cardio.get(b.machine) ?? 0) + b.minutes);

  const done = doneActivities(input.activities ?? []);
  const work = groupWork(sessions, exercises, input.groups, (t) => containsTime(period, t), done);
  const activities = new Map<string, { name: string; count: number; minutes: number }>();
  for (const a of [...done].filter((x) => containsTime(period, activityStart(x))).sort((x, y) => activityStart(x) - activityStart(y))) {
    const entry = activities.get(a.name) ?? { name: a.name, count: 0, minutes: 0 };
    activities.set(a.name, { ...entry, count: entry.count + 1, minutes: entry.minutes + activityMinutes(a) });
  }
  const legCardio = legCardioOf(sessions, input.machines ?? [], period);
  const series = groupSeries(sessions, exercises, input.groups, (t) => containsTime(period, t), done);
  const groups = input.groups.map((group) => {
    const home = work.homes.get(group) ?? 0;
    const legs = group === LEG_CARDIO_GROUP ? legCardio.weeks : 0;
    const cardio = legs > 0 ? { cardio: legCardio.minutes, ...(period.kind === 'month' ? { cardioWeeks: legCardio.weeks } : {}) } : {};
    const sets = groupScore({ sets: series.sets.get(group) ?? 0, activities: series.activities.get(group)?.length ?? 0, cardioWeeks: legs });
    return { group, count: work.counts.get(group) ?? 0, indirect: work.indirects.get(group) ?? 0, ...(home > 0 ? { home } : {}), ...cardio, sets };
  });

  // Évaluations du moteur, dans l'ordre du rejeu : paliers validés, rouges et passages en « poids inférieur ».
  const dateOf = new Map(list.map((s) => [s.id, s.date]));
  const progressions: ReportProgression[] = [];
  const reds = new Map<string, ReportReds>();
  const decreases: ReportDecrease[] = [];
  const decreasing = new Set<string>();
  for (const ev of evaluations) {
    // Par suivi : la salle et la maison d'un exercice à charge sont rapportées séparément (version 1.26.0).
    const track = evaluationTrack(ev);
    const home = ev.home ? { home: ev.home } : {};
    const wasDecreasing = decreasing.has(track);
    // Baisse recommandée : poids inférieur, ou cible −1 pour un exercice au poids du corps.
    const lowering = ev.recommendation.kind === 'weight_down' || ev.recommendation.kind === 'reps_down';
    if (lowering) decreasing.add(track);
    else decreasing.delete(track);
    const date = dateOf.get(ev.sessionId);
    if (date === undefined) continue;
    const { assisted, bodyweight, seconds } = resolveConfig(settings, track);
    if (isPalierValidated(ev) && (ev.recommendation.kind === 'reps_up' || ev.recommendation.kind === 'weight_up')) {
      progressions.push({
        variantId: ev.variantId,
        date,
        kind: ev.recommendation.kind,
        sets: ev.recommendation.plannedSets,
        from: ev.palier,
        toReps: ev.recommendation.targetReps,
        assisted,
        ...(seconds ? { seconds } : {}),
        ...home,
      });
    }
    const red = reds.get(track);
    if (ev.status === 'rouge' || red) {
      // Série de rouges en cours à la dernière séance de la période.
      reds.set(track, {
        variantId: ev.variantId,
        count: (red?.count ?? 0) + (ev.status === 'rouge' ? 1 : 0),
        streak: ev.redStreak,
        weightKg: ev.palier.weightKg,
        assisted,
        ...home,
      });
    }
    if (lowering && !wasDecreasing) {
      decreases.push({
        variantId: ev.variantId,
        date,
        weightKg: ev.palier.weightKg,
        reds: ev.redStreak,
        assisted,
        ...(bodyweight ? { bodyweight } : {}),
        ...(seconds ? { seconds } : {}),
        ...home,
      });
    }
  }

  // Records battus pendant la période (jamais une toute première performance) : le dernier par exercice.
  const lastBreak = new Map<string, RecordBreak>();
  for (const b of computeRecords(sessions, settings).breaks) {
    if (!dateOf.has(b.sessionId)) continue;
    const track = b.home ? `${b.variantId}${HOME_SUFFIX}` : b.variantId;
    lastBreak.delete(track);
    lastBreak.set(track, b);
  }

  const first = localDate(period.start.getTime());
  const last = localDate(periodLastDay(period).getTime());
  const weighed = [...weighIns].filter((w) => w.date >= first && w.date <= last).sort((a, b) => (a.date < b.date ? -1 : 1));

  const finished = sessions.filter((s) => s.state === 'done');
  const firstSession = finished.length > 0 ? Math.min(...finished.map(sessionStartTime)) : null;
  const inProgress = now < period.next.getTime();
  const asOf = new Date(Math.min(now, period.next.getTime() - 1));
  const compared = comparedSpan(period);
  return {
    period,
    inProgress,
    asOf,
    totals: totalsOf(sessions, period),
    previous: totalsOf(sessions, compared),
    compared,
    cardio: [...cardio].map(([machine, minutes]) => ({ machine, minutes })).sort((a, b) => b.minutes - a.minutes),
    activities: [...activities.values()],
    groups,
    progressions,
    records: [...lastBreak.values()],
    reds: [...reds.values()],
    decreases,
    weighIns: weighed.length > 1 ? [weighed[0]!, weighed[weighed.length - 1]!] : weighed,
    // La période contient la première séance, et la précédente est entièrement avant elle.
    first: firstSession !== null && shiftPeriod(period, -1).next.getTime() <= firstSession && firstSession < period.next.getTime(),
    alerts:
      period.kind === 'week' && !inProgress
        ? groupAlertCandidates({
            sessions, exercises, activities: done, machines: input.machines ?? [], groups: input.groups,
            threshold: input.alertSets ?? DEFAULT_RECAP_SETTINGS.alertSets, now: period.next.getTime(),
          })
        : [],
    subGroups: subGroupsOf(input.groups, subGroupSets(sessions, exercises, (t) => containsTime(period, t))),
    jointAlerts:
      period.kind === 'week' && !inProgress
        ? jointAlertCandidates({ sessions, exercises, activities: done, machines: input.machines ?? [], now: period.next.getTime() })
        : [],
  };
}

/** Morceau d'une ligne : texte simple, ou élément important mis en évidence à l'écran (le mail reste en texte brut). */
export type ReportPart = string | { em: string };
export type ReportLine = ReportPart[];

export interface ReportSection {
  title: string;
  lines: ReportLine[];
}

const em = (text: string): ReportPart => ({ em: text });

/** Texte d'une ligne, sans mise en évidence. */
export function lineText(line: ReportLine): string {
  return line.map((p) => (typeof p === 'string' ? p : p.em)).join('');
}

/**
 * « à 20 kg », « avec 30 kg d’aide », « à 12 kg / haltère » (exercice aux haltères, version 1.30.2), précédé d'une
 * espace ; rien pour un exercice au poids du corps (0).
 */
export const load = (kg: number, assisted: boolean, dumbbell = false) => (kg === 0 ? '' : formatLoad(kg, assisted, dumbbell));

/**
 * Ce à quoi la période est comparée (version 1.50.0) : toujours la période précédente entière, « au mois dernier »,
 * « à la semaine dernière », même pour une période en cours.
 */
export function comparedTo(report: PeriodReport): { with: string; same: string } {
  return report.period.kind === 'week' ? { with: 'à la semaine dernière', same: 'la semaine dernière' } : { with: 'au mois dernier', same: 'le mois dernier' };
}

/** Durée en minutes entières, arrondie comme à l'affichage. */
const toMinutes = (ms: number) => Math.round(ms / 60_000);

/**
 * Durée totale (version 1.67.0), une seule tuile et une seule ligne : la salle (séances à heures connues) plus les
 * séances à la maison chronométrées (version 1.61.0). Détail « dont salle 2 h 04 · dont maison 42 min (3 séances
 * chronométrées sur 5) » seulement avec une séance à la maison chronométrée dans la période ; sans, la durée totale est
 * celle de la salle. Comparée à la période précédente sur la durée totale seulement si aucune des deux n'a de séance à la
 * maison non chronométrée (version 1.67.1) ; sinon écart sur la salle seule (`gymOnly`), signalé, pour ne pas afficher
 * une fausse hausse ou une fausse baisse (`untimed` : la période, la précédente, ou les deux), quand l'une des deux a
 * une séance à la maison chronométrée (sans, la durée totale est celle de la salle des deux côtés). Version 1.67.0 : salle
 * seule seulement quand la période avait une séance à la maison chronométrée et la précédente aucune. Rien quand ni la
 * période ni la précédente n'ont de séance à la salle ni de séance à la maison chronométrée. Avant la version 1.67.0 :
 * « Durée en salle » et « Durée à la maison », à part.
 */
export interface DurationSummary {
  /** « 2 h 46 », « inconnue » (séances à la salle toutes sans heure, rien de chronométré à la maison). */
  value: string;
  /** Minutes de la durée totale (séances sans durée comptées pour 0). */
  totalMinutes: number;
  /** Détail « dont salle … · dont maison … », vide sans séance à la maison chronométrée dans la période. */
  detail: string;
  /** « 1 séance sans durée » (séances à la salle sans heure), vide sinon ; repris dans `detail` quand il y en a un. */
  unknown: string;
  /** Écart en minutes avec la période précédente (absent pour une première période suivie). */
  diff?: number;
  /** Écart calculé sur la salle seule : la période précédente n'a aucune séance à la maison chronométrée. */
  gymOnly?: true;
  /** Séances à la maison non chronométrées, cause de l'écart sur la salle seule : nombre dans la période et la précédente. */
  untimed?: { current: number; previous: number };
}

export function durationSummary(report: PeriodReport): DurationSummary | null {
  const { totals, previous } = report;
  const gym = totals.sessionCount - (totals.homeCount ?? 0);
  const prevGym = previous.sessionCount - (previous.homeCount ?? 0);
  const timed = totals.homeTimed ?? 0;
  const before = previous.homeTimed ?? 0;
  if (gym === 0 && prevGym === 0 && timed === 0 && before === 0) return null;
  const known = gym - totals.unknownDuration;
  const gymMinutes = toMinutes(totals.durationMs);
  const homeMinutes = timed > 0 ? (totals.homeMinutes ?? 0) : 0;
  const totalMinutes = gymMinutes + homeMinutes;
  const fmt = (minutes: number) => formatDurationLong(minutes * 60_000);
  const unknown = totals.unknownDuration > 0 ? plural(totals.unknownDuration, 'séance sans durée', 'séances sans durée') : '';
  // Sans séance à la maison chronométrée, la durée de la salle (« inconnue » si ses séances sont toutes sans heure).
  const value = gym > 0 && known === 0 && timed === 0 ? 'inconnue' : fmt(totalMinutes);
  let detail = '';
  if (timed > 0) {
    const parts: string[] = [];
    if (gym > 0) parts.push(`dont salle ${known > 0 ? fmt(gymMinutes) : 'inconnue'}${unknown ? ` (${unknown})` : ''}`);
    parts.push(`dont maison ${fmt(homeMinutes)} (${timed} ${timed > 1 ? 'séances chronométrées' : 'séance chronométrée'} sur ${totals.homeCount ?? 0})`);
    detail = parts.join(' · ');
  }
  const summary: DurationSummary = { value, totalMinutes, detail, unknown };
  if (!report.first) {
    const prevGymMinutes = toMinutes(previous.durationMs);
    const untimedNow = (totals.homeCount ?? 0) - timed;
    const untimedBefore = (previous.homeCount ?? 0) - before;
    // Sans aucune séance à la maison chronométrée ni dans la période ni dans la précédente, la durée totale est celle de
    // la salle des deux côtés : comparée telle quelle, sans ligne de plus (choix signalé à l'utilisateur).
    if ((untimedNow > 0 || untimedBefore > 0) && (timed > 0 || before > 0)) {
      summary.diff = gymMinutes - prevGymMinutes;
      summary.gymOnly = true;
      summary.untimed = { current: untimedNow, previous: untimedBefore };
    } else {
      summary.diff = totalMinutes - (prevGymMinutes + (before > 0 ? (previous.homeMinutes ?? 0) : 0));
    }
  }
  return summary;
}

/**
 * Ligne discrète sous l'écart, quand il est calculé sur la salle seule (`gymOnly`, version 1.67.1) : « Écart de durée
 * sur la salle seule : séances à la maison non chronométrées cette semaine. » (« la semaine dernière », « cette semaine
 * et la semaine dernière » ; « ce mois-ci », « le mois dernier »).
 */
export function gymOnlyNote(report: PeriodReport): string {
  const untimed = durationSummary(report)?.untimed ?? { current: 0, previous: 0 };
  const now = report.period.kind === 'week' ? 'cette semaine' : 'ce mois-ci';
  const before = comparedTo(report).same;
  const when = untimed.current > 0 && untimed.previous > 0 ? `${now} et ${before}` : untimed.current > 0 ? now : before;
  const one = untimed.current + untimed.previous === 1;
  return `Écart de durée sur la salle seule : ${one ? 'séance à la maison non chronométrée' : 'séances à la maison non chronométrées'} ${when}.`;
}

/** « +1 », « −2 », ou null à égalité. */
function signed(diff: number, format: (n: number) => string): string | null {
  if (diff === 0) return null;
  return `${diff > 0 ? '+' : '−'}${format(Math.abs(diff))}`;
}

/**
 * Sections du bilan, communes à l'écran et au texte du mail. `name` donne le nom affiché d'un exercice-variante,
 * `dumbbell` s'il est aux haltères (charges en « kg / haltère », §4.4).
 */
export function reportSections(report: PeriodReport, variantName: (variantId: string) => string, dumbbell: (variantId: string) => boolean = () => false): ReportSection[] {
  const { totals, previous } = report;
  // Nom d'un suivi : « Curl biceps haltères (maison) » pour le suivi de la maison d'un exercice à charge.
  const name = (variantId: string, home?: true) => `${variantName(variantId)}${home ? ' (maison)' : ''}`;
  const week = report.period.kind === 'week';
  const target = comparedTo(report);
  const compare = (diff: string | null) => (diff ? `${diff} par rapport ${target.with}` : `autant que ${target.same}`);

  const atHome = totals.homeCount ? ` (dont ${totals.homeCount} à la maison)` : '';
  // Première période suivie (version 1.35.1) : pas d'écart avec une période d'avant la première séance.
  const firstFollowed = week ? 'première semaine suivie' : 'premier mois suivi';
  const sessionsLines: ReportLine[] = [
    [`${plural(totals.sessionCount, 'séance')}${atHome}, `, em(report.first ? firstFollowed : compare(signed(totals.sessionCount - previous.sessionCount, String)))],
  ];
  // Durée totale (version 1.67.0) : salle et maison chronométrée sur une seule ligne, comparée sur la durée totale (sur
  // la salle seule quand l'une des deux périodes a une séance à la maison non chronométrée, version 1.67.1, avec une
  // ligne qui le dit).
  const duration = durationSummary(report);
  if (duration) {
    const line: ReportLine = [`Durée totale : ${duration.value}${duration.detail ? `, ${duration.detail}` : duration.unknown ? ` (${duration.unknown})` : ''}`];
    if (duration.diff !== undefined) line.push(', ', em(compare(signed(duration.diff, formatMinutes))));
    sessionsLines.push(line);
    if (duration.gymOnly) sessionsLines.push([gymOnlyNote(report)]);
  }
  if (totals.sessionCount > 0) {
    const minutes = report.cardio.reduce((n, c) => n + c.minutes, 0);
    sessionsLines.push(
      minutes > 0 ? [`Cardio : ${formatMinutes(minutes)} (${report.cardio.map((c) => `${c.machine} ${formatMinutes(c.minutes)}`).join(', ')})`] : ['Cardio : aucun'],
    );
  }
  // Activités hors salle : pas des séances, listées à part (« Badminton ×4, 6 h 00 »).
  if (report.activities.length > 0) {
    sessionsLines.push([`Activités : ${report.activities.map((a) => `${a.name} ×${a.count}, ${formatMinutes(a.minutes)}`).join(' ; ')}`]);
  }
  const sections: ReportSection[] = [{ title: 'Séances', lines: sessionsLines }];

  if (totals.sessionCount > 0 || report.activities.length > 0) {
    const isIdle = (g: PeriodReport['groups'][number]) => g.count === 0 && g.indirect === 0 && !g.home && !g.cardio && g.sets === 0;
    const worked = report.groups.filter((g) => !isIdle(g));
    const idle = report.groups.filter(isIdle);
    // Version 1.45.0 : le total en séries, puis le détail : « Pectoraux : 6,5 séries (1 séance, +2 séries maison) » ;
    // sur un mois, « Jambes : 12 séries (1 séance, +100 min cardio sur 2 semaines) » (pas de parenthèses imbriquées).
    const detail = (g: PeriodReport['groups'][number]) => {
      const parts = workParts(g);
      if (g.cardio && g.cardioWeeks) parts[parts.length - 1] += ` sur ${plural(g.cardioWeeks, 'semaine')}`;
      return parts.join(', ');
    };
    const lines: ReportLine[] = worked.map((g) => {
      const d = detail(g);
      return [`${MUSCLE_GROUP_LABELS[g.group]} : ${setsLabel(g.sets)}${d ? ` (${d})` : ''}`];
    });
    if (idle.length > 0) lines.push([em(`Non travaillés : ${idle.map((g) => MUSCLE_GROUP_LABELS[g.group]).join(', ')}`)]);
    // Version 1.52.1 : l'alerte « groupe moins travaillé » de cette semaine terminée, au format du bandeau.
    if (report.alerts.length > 0) lines.push([alertReportText(report.alerts)]);
    // Version 1.53.0 : l'alerte « articulation trop sollicitée » de cette semaine terminée, avec le conseil.
    if (report.jointAlerts.length > 0) lines.push([jointReportText(report.jointAlerts)]);
    sections.push({ title: 'Groupes travaillés', lines });
  } else if (report.alerts.length > 0) {
    // Semaine sans séance ni activité (vacances) : la ligne de l'alerte seule (aucune articulation en hausse).
    sections.push({ title: 'Groupes travaillés', lines: [[alertReportText(report.alerts)]] });
  }

  // Version 1.54.0 : une ligne par groupe travaillé dans la période, ses sous-groupes (zéros compris).
  const worked = workedSubGroups(report);
  if (totals.sessionCount > 0 && worked.length > 0) {
    const sets = (g: PeriodReport['subGroups'][number]) => new Map(Object.entries(g.sets) as [SubGroup, number][]);
    sections.push({ title: 'Sous-groupes', lines: worked.map((g) => [`${MUSCLE_GROUP_LABELS[g.group]} : ${subGroupLine(g.group, sets(g))}`]) });
  }

  if (totals.sessionCount > 0) {
    sections.push({
      title: 'Progressions',
      lines:
        report.progressions.length > 0
          ? report.progressions.map((p): ReportLine => {
              const unit = p.seconds ? ' s' : '';
              const from = `${p.sets}×${p.from.targetReps}${unit}`;
              const change: ReportPart[] =
                p.kind === 'reps_up'
                  ? [em(`${from} → ${p.sets}×${p.toReps}${unit}${load(p.from.weightKg, p.assisted, dumbbell(p.variantId))}`)]
                  : [`${from}${load(p.from.weightKg, p.assisted, dumbbell(p.variantId))} validé → `, em(`${p.assisted ? 'moins d’aide' : 'poids supérieur'}, ${p.sets}×${p.toReps}`)];
              return [`${name(p.variantId, p.home)} : `, ...change, ` (${formatShortDay(p.date)})`];
            })
          : [['Aucun palier validé.']],
    });

    sections.push({
      title: 'Records',
      lines: report.records.length > 0 ? report.records.map((r): ReportLine => [`👑 ${name(r.variantId, r.home)} : `, em(formatRecord(r, dumbbell(r.variantId)))]) : [['Aucun nouveau record.']],
    });

    // Une ligne par exercice : son passage en « poids inférieur » s'il a eu lieu pendant la période, sinon ses séances
    // rouges de la période, avec la série en cours quand elle a commencé avant. Version 1.42.1 : « série de 4 rouges »,
    // « série en cours : 3 rouges » (une séance « Mal » ne coupe pas la série : « de suite » serait inexact).
    const inThisPeriod = week ? 'cette semaine' : 'ce mois-ci';
    const difficulty = report.reds.map((r): ReportLine => {
      const decreases = report.decreases.filter((x) => x.variantId === r.variantId && x.home === r.home);
      if (decreases.length > 0) {
        return [
          `${name(r.variantId, r.home)} : `,
          ...decreases.flatMap((d, i): ReportPart[] => [
            ...(i > 0 ? [' ; '] : []),
            `série de ${d.reds} rouges${load(d.weightKg, d.assisted, dumbbell(d.variantId))} → `,
            em(d.seconds ? 'cible −5 s recommandée' : d.bodyweight ? 'cible −1 rép. recommandée' : d.assisted ? 'plus d’aide recommandée' : 'poids inférieur recommandé'),
            ` (${formatShortDay(d.date)})`,
          ]),
        ];
      }
      const ongoing = r.streak > r.count ? ` (série en cours : ${r.streak} rouges${load(r.weightKg, r.assisted, dumbbell(r.variantId))})` : '';
      return [`${name(r.variantId, r.home)} : `, em(`${plural(r.count, 'séance rouge', 'séances rouges')} ${inThisPeriod}`), ongoing];
    });
    sections.push({ title: 'En difficulté', lines: difficulty.length > 0 ? difficulty : [['Aucun exercice en difficulté.']] });
  }

  if (report.weighIns.length > 0) {
    const [a, b] = report.weighIns;
    const at = (w: WeighIn): ReportPart[] => [em(formatKg(w.weightKg)), ` le ${formatShortDay(w.date)}`];
    sections.push({ title: 'Poids', lines: [b ? [...at(a!), ' → ', ...at(b)] : at(a!)] });
  }
  return sections;
}

/** Mention d'une période en cours : « Semaine en cours, arrêtée au jeu. 22 oct. ». */
export function inProgressNote(report: PeriodReport): string | null {
  if (!report.inProgress) return null;
  return `${report.period.kind === 'week' ? 'Semaine en cours' : 'Mois en cours'}, arrêté${report.period.kind === 'week' ? 'e' : ''} au ${WEEKDAY_DAY_MONTH.format(report.asOf)}`;
}

/** Texte brut du mail : titres en capitales, listes simples, sans HTML. */
export function reportText(report: PeriodReport, name: (variantId: string) => string, dumbbell?: (variantId: string) => boolean): string {
  const head = [mailSubject(report.period)];
  const note = inProgressNote(report);
  if (note) head.push(`(${note})`);
  const body = reportSections(report, name, dumbbell).map((s) => [s.title.toUpperCase(), ...s.lines.map((l) => `- ${lineText(l)}`)].join('\n'));
  return [head.join('\n'), ...body].join('\n\n') + '\n';
}

/** Lien mailto prérempli : destinataire facultatif, objet et corps. */
export function mailtoUrl(to: string, subject: string, body: string): string {
  const address = encodeURIComponent(to.trim()).replace(/%40/g, '@');
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`;
}
