/**
 * Lieu choisi dans la préparation de la séance prévue tant qu'elle est vide (version 1.63.0) : un plan vide n'est pas
 * enregistré (§5.9), le lieu attend donc le premier exercice ou cardio. Gardé le temps de l'ouverture de l'appli, comme
 * le filtre de la bibliothèque ; le plan enregistré porte ensuite son lieu.
 */
let pendingHome = false;

export const pendingPlanHome = (): boolean => pendingHome;

export function setPendingPlanHome(home: boolean): void {
  pendingHome = home;
}
