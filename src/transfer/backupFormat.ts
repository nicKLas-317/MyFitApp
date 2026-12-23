/**
 * Format de la sauvegarde complète (§11.10) : identifiant de l'appli, version du format et contenu
 * (version 1.55.1 : découpé de backup.ts, sans changement de comportement).
 */
import type { Exercise, Session, SessionPlan, WeekProgram } from '../domain/types';
import type { ActivityRecord } from '../activities/model';
import type { BodyTracking } from '../body/model';

export const APP_ID = 'MyFitApp';
export const SCHEMA_VERSION = 7;
/** Plus ancienne version du format natif, migrée à l'import. */
export const FIRST_NATIVE_VERSION = 2;

export interface Backup {
  app: typeof APP_ID;
  schemaVersion: typeof SCHEMA_VERSION;
  exportedAt: string;
  /**
   * Version de la bibliothèque d'exercices de l'appareil (version 1.68.3), champ facultatif : absent d'une sauvegarde
   * antérieure, où elle est déduite. Un remplacement ajoute ce que les versions suivantes ont apporté.
   */
  libraryVersion?: number;
  sessions: Session[];
  exercises: Exercise[];
  /** Réglages généraux ; les réglages par exercice sont portés par les variantes. */
  settings: Record<string, unknown>;
  bodyTracking: BodyTracking;
  /** Activités habituelles hors salle : réponses « Oui » (activités confirmées) et « Non ». */
  activities: ActivityRecord[];
  /** Séance prévue (§5.9), null sans plan ; absente d'une sauvegarde antérieure à la version 1.23.0. */
  plan: SessionPlan | null;
  /**
   * Séance prévue à la maison (version 1.68.0), champ facultatif : seulement quand deux séances sont prévues, `plan`
   * étant alors celle de la salle. Une seule séance prévue, à la salle ou à la maison, reste dans `plan`.
   */
  homePlan?: SessionPlan;
  /**
   * Programme de la semaine (version 1.64.0), champ facultatif : absent d'une sauvegarde antérieure, ou sans
   * programme. Format `schemaVersion` 7 inchangé. Le programme précédent reste sur l'appareil.
   */
  program?: WeekProgram;
}
