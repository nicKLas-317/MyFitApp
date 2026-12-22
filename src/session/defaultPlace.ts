/**
 * Lieu proposé par défaut sur l'accueil (version 1.67.1, §5.10) : avant 10 h, la maison (séances du matin) ; à partir
 * de 10 h, la salle (séances du midi), à l'heure locale de l'appareil. Évalué à l'ouverture de l'accueil, jamais
 * mémorisé. De la version 1.26.0 à la version 1.67.0 : toujours la salle.
 */
export const HOME_UNTIL_HOUR = 10;

export function defaultHome(now: number): boolean {
  return new Date(now).getHours() < HOME_UNTIL_HOUR;
}
