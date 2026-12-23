/** Ressenti global d'un exercice (§5.5, §7.3). */
export type Feeling = 'tres_mal' | 'mal' | 'moyen' | 'bien' | 'tres_bien' | 'inconnu';

/** Statut de progression : trois couleurs uniquement (§8). */
export type Status = 'vert' | 'orange' | 'rouge';

export type MuscleGroup =
  | 'dos'
  | 'pectoraux'
  | 'epaules'
  | 'biceps'
  | 'triceps'
  | 'jambes'
  | 'quadriceps'
  | 'ischio-jambiers'
  | 'mollets'
  | 'fessiers'
  | 'adducteurs'
  | 'abdominaux';

/** Réglages spécifiques d'un exercice-variante (§7.2). Absent = valeurs par défaut. */
export interface VariantConfig {
  sets: number;
  minReps: number;
  maxReps: number;
  /**
   * Exercice assisté (§7.12) : la charge saisie est une aide, plus elle est basse plus l'exercice est dur.
   * Le sens de la charge est inversé pour le moteur.
   */
  assisted: boolean;
  /**
   * Exercice au poids du corps (version 1.24.0) : aucune charge (enregistrée à 0), progression par les répétitions
   * seulement. Absent = exercice à charge.
   */
  bodyweight?: boolean;
  /**
   * Exercice en secondes (gainage, version 1.25.0) : toujours au poids du corps ; la « cible de répétitions » est une
   * durée en secondes par série, qui progresse par pas de 5 s. Absent = répétitions.
   */
  seconds?: boolean;
  /**
   * Plage de répétitions à la maison (version 1.26.0), réglable : absente = borne basse de la salle et 15 au plus haut
   * (au moins la borne haute de la salle). Sans effet au poids du corps (un seul suivi, quel que soit le lieu).
   */
  homeMinReps?: number;
  homeMaxReps?: number;
  /**
   * Cible de départ d'un exercice jamais réalisé (version 1.31.0), dans la plage : absente = borne basse. La chaise :
   * 3 × 45 s dans une plage de 20 à 90 s.
   */
  startReps?: number;
}

/** Exercice-variante : unité d'historique et de progression (§4.3, §7.1). */
export interface Variant {
  /** Identifiant interne stable, indépendant du nom. */
  id: string;
  name: string;
  synonyms: string[];
  config?: Partial<VariantConfig>;
  archived: boolean;
  /** Mis en avant quand la recherche est vide (§4.2). */
  favorite?: boolean;
}

export interface Exercise {
  /** Identifiant interne stable, indépendant du nom. */
  id: string;
  name: string;
  synonyms: string[];
  primaryGroup: MuscleGroup;
  secondaryGroups: MuscleGroup[];
  equipment: string;
  variants: Variant[];
  archived: boolean;
}

/** Performance d'un exercice-variante dans une séance (§7.1). */
export interface Performance {
  variantId: string;
  weightKg: number;
  /** null uniquement pour un historique partiel (§11.8). */
  targetReps: number | null;
  /** Séries prévues. null uniquement pour un historique partiel. */
  plannedSets: number | null;
  /** Répétitions réellement effectuées, une entrée par série enregistrée. */
  reps: number[];
  feeling: Feeling;
  /** Symbole de ressenti d'origine d'une performance importée (« += », « ++ »…), conservé tel quel. */
  feelingSymbol?: string;
  /** Historique partiel (§11.8, §7.11 H) : ignoré par le moteur. */
  partial?: boolean;
}

/** Inclinaison du tapis de marche, en trois niveaux, sans pourcentage. */
export type Incline = 'neutre' | 'moyenne' | 'haute';

/** Machine de cardio proposée à la saisie ; liste modifiable dans les réglages. */
export interface CardioMachine {
  /** Identifiant stable, indépendant du nom. */
  id: string;
  name: string;
  /** La machine se règle en inclinaison (tapis de marche). */
  incline: boolean;
  /**
   * Ses minutes comptent pour les jambes du récapitulatif (version 1.41.0). Absent : oui, sauf le rameur
   * (`machineCountsForLegs`) ; enregistré seulement une fois la case changée dans les réglages.
   */
  legs?: boolean;
}

/**
 * Bloc de cardio d'une séance : simple enregistrement, sans progression, couleur, ressenti ni calories.
 * Le nom de la machine est conservé tel qu'il était : renommer ou retirer une machine ne change pas l'historique.
 */
export interface CardioBlock {
  id: string;
  machineId: string;
  machine: string;
  /** Présente seulement pour une machine à inclinaison. */
  incline?: Incline;
  /** Durée en minutes entières. */
  minutes: number;
  distanceKm?: number;
}

export interface Session {
  id: string;
  name: string;
  /** Date locale de la séance, format YYYY-MM-DD. */
  date: string;
  /** Horodatage de début (ms epoch), null si inconnu (import). */
  startedAt: number | null;
  endedAt: number | null;
  /** Horodatage d'enregistrement dans l'application (ms epoch). */
  createdAt: number;
  /** Horodatage de la dernière modification (ms epoch). */
  updatedAt: number;
  origin: 'app' | 'import';
  state: 'active' | 'done';
  /** Texte original des notes importées (§11.8). */
  sourceText?: string;
  /** Dans l'ordre d'ajout (§5.2). Un seul exemplaire par exercice-variante. */
  performances: Performance[];
  /** Blocs de cardio dans l'ordre d'ajout ; absent quand la séance n'en contient pas. */
  cardio?: CardioBlock[];
  /** Séance démarrée à partir de la séance prévue (§5.9) ; absent pour une séance libre. */
  fromPlan?: PlanOrigin;
  /**
   * Lieu (version 1.26.0) : « maison » pour une séance à la maison ; absent = à la salle (toutes les séances
   * enregistrées avant la version 1.26.0, et toute séance prévue). Changé en cours de séance depuis la version 1.30.0
   * (ni séance prévue, ni séance complétée).
   */
  location?: 'maison';
  /**
   * Pause entre les périodes d'une séance complétée le jour même (version 1.28.0), en millisecondes : la durée est
   * la somme des périodes, sans la pause. Absent = aucune pause.
   */
  pauseMs?: number;
  /**
   * Durée retenue d'une séance à la maison (version 1.61.0), en minutes entières (1 à 600) : mesurée comme à la salle
   * quand elle est saisie en direct, corrigée ou vidée dans le volet de fin ou le détail. Absent = pas chronométrée
   * (saisie après coup, durée vidée, ou séance à la maison d'avant la version 1.61.0). Ignorée à la salle.
   */
  homeMinutes?: number;
  /** Séance à la maison saisie en direct (version 1.61.0) : son heure de début est réelle. */
  homeLive?: true;
  /**
   * Séance terminée rouverte pour être complétée (version 1.28.0), seulement tant qu'elle est en cours : ce qui était
   * déjà fait reste fermé (corrigé depuis l'historique), et « Annuler les ajouts » la rend telle qu'elle était.
   */
  locked?: LockedPart;
  /**
   * Éléments remis à plus tard (version 1.29.0), clés d'étape (« <variante> » ou « cardio:<bloc> ») dans l'ordre où ils
   * l'ont été : ils passent en fin de liste. Seulement pendant la séance ; à la fin, l'ordre des exercices le reflète.
   */
  later?: string[];
}

/** Partie déjà terminée d'une séance rouverte, et sa fin et sa pause d'origine pour « Annuler les ajouts ». */
export interface LockedPart {
  variantIds: string[];
  cardioIds: string[];
  endedAt: number;
  /** Pause de la séance avant sa réouverture (0 si aucune). */
  pauseMs: number;
}

/**
 * Exercice d'une séance prévue (§5.9). Charge et cible ne sont jamais figées : le moteur les donne à la préparation
 * puis les recalcule au démarrage.
 */
export interface PlanExercise {
  kind: 'exercise';
  variantId: string;
  /** Poids de départ d'un exercice jamais réalisé, saisi à la préparation ; ignoré dès qu'il a un historique. */
  startWeightKg?: number;
  /** Séries prévues par un programme de la semaine (version 1.64.0), quand elles diffèrent du standard. */
  sets?: number;
}

/** Cardio d'une séance prévue, à valider en un appui pendant la séance. */
export interface PlanCardio {
  kind: 'cardio';
  block: CardioBlock;
}

/** Élément d'une séance prévue : musculation et cardio dans un seul ordre (version 1.23.2). */
export type PlanItem = PlanExercise | PlanCardio;

/** Séance prévue (§5.9) : une par lieu au plus (version 1.68.0), proposée jusqu'à ce qu'une séance démarrée à partir d'elle soit terminée. */
export interface SessionPlan {
  id: string;
  createdAt: number;
  updatedAt: number;
  /** Dans l'ordre prévu, musculation et cardio mêlés. Un seul exemplaire par exercice-variante et par bloc. */
  items: PlanItem[];
  /** Séance prévue à la maison (version 1.63.0) ; absent : à la salle. */
  location?: 'maison';
}

/**
 * Séance d'un programme de la semaine (version 1.64.0) : une séance prévue de plus, avec son titre, sa note et ses
 * activités dont la veille l'écarte de la proposition. Démarrée, elle est l'origine de la séance (`fromPlan.planId`) ;
 * faite quand cette séance est terminée avec au moins une série ou un cardio.
 */
export interface ProgramSession extends SessionPlan {
  title: string;
  note?: string;
  /** « Pas le lendemain du badminton » : noms d'activités. */
  notAfter?: string[];
  /** Éléments tels que collés (avant toute modification), pour l'export pour le coach. */
  pasted: PlanItem[];
}

/** Programme de la semaine collé (version 1.64.0) : séances dans l'ordre de priorité, sans jour. */
export interface WeekProgram {
  id: string;
  title?: string;
  pastedAt: number;
  updatedAt: number;
  sessions: ProgramSession[];
  /** Programme remplacé par un nouveau collage (gardé, un seul, pour l'export pour le coach). */
  replacedAt?: number;
}

/** Place d'un élément prévu dans l'ordre de la séance démarrée. */
export type PlanStep = { kind: 'exercise'; variantId: string } | { kind: 'cardio'; id: string };

/** Origine d'une séance démarrée à partir de la séance prévue. */
export interface PlanOrigin {
  planId: string;
  /** Exercices prévus, dans l'ordre. */
  variantIds: string[];
  /** Cardio prévu ; un bloc validé est enregistré dans `cardio` sous le même identifiant. */
  cardio?: CardioBlock[];
  /**
   * Ordre prévu, musculation et cardio mêlés (depuis la version 1.23.2) : les mêmes exercices et blocs que `variantIds`
   * et `cardio`. Absent d'une séance antérieure : les exercices, puis le cardio.
   */
  order?: PlanStep[];
}
