# PROMPT CLAUDE CODE — Application PWA de suivi sportif « MyFitApp »

**Toujours répondre à l'utilisateur en français** (comptes rendus, questions, messages d'attente, sans exception ; précision validée le 19 novembre 2026, après des réponses en anglais).

## 0. Mode de travail

Ce document est la référence complète du projet : les règles en vigueur, sans leur historique (ce qui a changé à chaque version, et ce qui n'est plus vrai : `CHANGELOG.md`). Relis-le avant chaque demande.

Les six phases d'origine (moteur, séance, import et export, bibliothèque, analyse, déploiement) sont terminées : l'application est publiée (§21) et évolue demande par demande. Pour chaque demande :

1. **Examiner** le code et les tests concernés ; conserver ce qui fonctionne, sans réécriture inutile.
2. **Demander** quand une règle de ce document est ambiguë ou contradictoire, au lieu de choisir silencieusement ; **signaler** tout choix fait à défaut de règle (« choix signalé à l'utilisateur »).
3. **Implémenter réellement** (pas de plan, de maquette ni d'exemple à la place), dans une version : numéro de `package.json` (et `package-lock.json`), 1.x.y+1 pour un correctif, 1.x+1.0 pour une fonctionnalité. Une modification qui ne touche que la documentation, les tests ou le workflow ne change pas de numéro.
4. **Tester** : `npm run typecheck` ; tests unitaires (`npm test`) ; tests de bout en bout à l'heure de Paris et avec `TZ=UTC` (§1) ; tests sur les vraies données (`npx vitest run --config perso/vitest.perso.config.ts`, §22). Un nouveau comportement a son test numéroté (§15), avec un contre-test quand c'est possible. Ne jamais déclarer réussi un test qui n'a pas été exécuté (§17).
5. **Documenter** : ce document (règle et test), le README si besoin, `CHANGELOG.md`.
6. **Publier** : commit avec l'identité et les fichiers nommés (§22), vérification (`perso/verifier-historique.sh` et identités, §22), push direct sur `main`, puis contrôle du workflow et du bundle déployé (§21). Jamais de réécriture d'historique ni de push forcé sans validation explicite.
7. **Rendre compte** : ce qui est fait, ce qui est testé (avec les chiffres réels), les choix signalés, ce qui reste à vérifier sur le téléphone (§16) ; le compte rendu se termine par « Dernier commit publié : <commit> ».

**Gros fichiers : découpés au fil de l'eau (précision validée, 13 novembre 2026)**. Quand une demande doit modifier l'un de ces fichiers, il est d'abord découpé, dans une version corrective séparée (1.x.y+1), publiée avant la version de la demande :

- aucun pour l'instant (`src/app/store.tsx` découpé en version 1.48.2, `src/analysis/report.ts` en version 1.49.3, `src/analysis/coach.ts` en version 1.50.1, `src/transfer/backup.ts` en version 1.55.1 : format dans `backupFormat.ts`, validation dans `backupValidate.ts`, JSON simple dans `simpleJson.ts`, plan d'import dans `importPlan.ts`, rappel de sauvegarde dans `backupReminder.ts`, contrôles de type dans `jsonGuards.ts` ; `src/transfer/draft.ts` en version 1.62.3 : types dans `draftTypes.ts`, cardio dans `draftCardio.ts`, rapprochement d'un exercice (variante comprise) dans `draftMatch.ts`, synonymes appris dans `synonyms.ts`, finalisation, doublons et aperçu des statuts dans `draftFinalize.ts`, contrôles dans `draftProblems.ts`, brouillon depuis des notes dans `draft.ts`) ;
- découpage seul, **sans changement de comportement** : mêmes calculs, mêmes écrans, mêmes données, même sauvegarde ; les tests existants passent sans autre modification que leurs chemins d'import ;
- tests complets (étape 4 : types, unitaires, bout en bout à l'heure de Paris et en UTC) et tests sur les vraies données (§22), puis publication comme toute version (étape 6) ;
- ensuite seulement, la demande, dans sa propre version, sans attendre de validation entre les deux ; un seul compte rendu pour les deux versions. Une demande qui modifie plusieurs de ces fichiers les découpe dans la même version corrective ;
- un fichier découpé sort de cette liste, dans le commit de son découpage. Pas de découpage préventif, ni d'autres fichiers ;
- **exception, correctif urgent** (perte ou corruption de données, appli inutilisable, saisie bloquée) : il passe directement, sans découpage préalable ; le fichier est découpé aussitôt après, dans la version suivante, aux mêmes conditions.

## 1. Objectif général

Développer une application personnelle de suivi de musculation appelée **MyFitApp**.

Toute l'interface est en **français**. Les dates et heures sont affichées au format français et calculées dans le fuseau horaire local de l'appareil, qui est et restera celui de Paris (`Europe/Paris`) ; les tests automatisés s'exécutent eux aussi à l'heure de Paris, quelle que soit la machine, et les tests de bout en bout avec la même police partout (§15). Les poids sont exprimés en **kilogrammes**, avec une décimale possible (par exemple 52,5 kg).

L'application doit être simple, rapide, mobile-first, installable sur smartphone et utilisable hors ligne. Elle doit me permettre de suivre mes séances, conserver mon historique et gérer automatiquement ma surcharge progressive.

Mon objectif à la salle est simple : ouvrir l'application, retrouver rapidement un exercice, voir le poids et les répétitions à réaliser, enregistrer mes séries en quelques secondes et passer à l'exercice suivant.

L'application doit apprendre de mon historique pour recommander automatiquement la prochaine cible : consolider les répétitions, augmenter les répétitions, augmenter ou réduire le poids lorsque les conditions sont réunies.

Je ne veux pas avoir à analyser des statistiques ni à déterminer manuellement ma progression après chaque séance.

### Principes prioritaires

- Simplicité et rapidité d'utilisation.
- Saisie minimale pendant l'entraînement.
- Recherche efficace par nom d'exercice, machine ou groupe musculaire.
- Bibliothèque illustrée permettant d'identifier les exercices.
- Progression automatique fondée sur les performances réelles.
- Import facile de mon historique existant, y compris depuis des notes en texte brut.
- Conservation fiable des données.
- Fonctionnement hors ligne.
- Aucune création de compte nécessaire.
- Aucune dépendance à une API payante.
- Aucune progression déclenchée par une seule bonne séance.
- Pas de fonctionnalités complexes sans utilité directe.

## 2. Technologies et architecture

Utiliser de préférence :

- React.
- TypeScript.
- Vite.
- Une solution PWA fiable avec manifeste et service worker (par exemple `vite-plugin-pwa`).
- IndexedDB pour le stockage persistant local.
- Vitest pour les tests unitaires et Playwright pour les tests de bout en bout.
- Une bibliothèque légère pour les graphiques uniquement si nécessaire.

L'application doit :

- Être installable sur smartphone.
- Fonctionner hors ligne après son premier chargement complet.
- Conserver les séances, les exercices, les réglages et les historiques après fermeture ou redémarrage.
- Restaurer une séance en cours après rechargement ou fermeture accidentelle.
- Être utilisable sur smartphone et ordinateur. Plateforme mobile visée : **Chrome sur Android** uniquement (précision validée : Safari sur iOS n'est plus une cible).
- Proposer un thème sombre confortable.
- Stocker les données localement.
- Permettre l'export et l'import des données.
- Ne nécessiter ni serveur personnel, ni compte utilisateur, ni abonnement.
- Être hébergée gratuitement sur **GitHub Pages** (voir §21).

Prévoir une architecture modulaire séparant clairement :

1. L'interface utilisateur.
2. La bibliothèque d'exercices.
3. La gestion des séances.
4. Le stockage et la persistance.
5. Le moteur de progression.
6. L'import, l'export et la restauration.
7. Le suivi corporel.
8. Les tests automatisés.

**Le moteur de progression doit être indépendant de l'interface et constituer l'unique source de vérité** pour les statuts, les validations de paliers et les recommandations futures. C'est un module de fonctions pures : il reçoit l'historique et les réglages, et renvoie statuts, compteurs et prochaine cible.

Ne pas disperser les règles de progression dans plusieurs composants de l'interface.

## 3. Interface générale

Créer une interface moderne, sobre, lisible et rapide.

L'application est organisée en quatre onglets (§3.4, version 1.20.0), qui séparent l'usage « à la salle » (saisie rapide, écran épuré) de l'usage « au calme » (bilans, historique, réglages) :

- **Séance** (onglet par défaut, l'accueil) : la question d'une activité habituelle en haut s'il y en a une (« Badminton lundi soir (21 h – 22 h 30) ? », §19.8), le récapitulatif de la semaine (§19.6), juste dessous l'alerte « groupe moins travaillé » s'il y en a une (un seul bandeau jaune, qui cite tous les groupes en alerte : « Dos : 4 et 2 séries ces 2 semaines (sous 6) », « Dos, Pectoraux : sous 6 séries ces 2 semaines », §19.11), puis l'alerte « articulation trop sollicitée » s'il y en a une (bandeau lavande, « Coude : 18 séries contre 11 d’habitude », §19.14, version 1.53.0), puis « Démarrer une séance » / « Reprendre la séance » (toujours 1 appui), ou, quand une séance est prévue, « Démarrer la séance prévue » et « Séance libre » ; dessous, le lieu de la séance libre (« Maison » proposée avant 10 h, « Salle » ensuite, version 1.67.1, §5.10), puis les actions secondaires en boutons et cartes (§3.7, version 1.40.0) : « Compléter la séance de ce matin » le jour même (§5.12), la carte « Ma séance prévue » (§5.9), la carte « Séance pour compléter la semaine » avec ses groupes en pastilles (§5.15), « Préparer ma prochaine séance » (sans séance prévue), « Coller le programme de la semaine » (sans programme ; avec un programme, la carte « Programme de la semaine », §5.20) et « + Activité » (activité ponctuelle, §19.8) ; enfin le rappel de sauvegarde éventuel (§12). Le titre « MyFitApp » n'y est pas affiché (gardé pour le lecteur d'écran).
- **Historique** : la liste des séances et des activités, regroupée par mois (§10, §3.5).
- **Progrès** : en haut, le bandeau « Ton bilan de la semaine / du mois est prêt » quand un bilan est à voir (§19.7 ; celui de la semaine avec le rappel « Partager pour le coach », version 1.47.0, §19.13), puis l'alerte « groupe moins travaillé » (§19.11) et l'alerte « articulation trop sollicitée » (§19.14) ; puis le bilan de progression (§19.3), les bilans de la semaine et du mois (§19.7), le bilan par groupe musculaire (§19.10, avec ses sous-groupes, §19.15), juste dessous « Cardio » (§19.12, versions 1.43.0 et 1.43.1), puis le bouton « Partager pour le coach » (§19.13, version 1.46.0), puis « Mon poids » (§20), avec une pesée rapide.
- **Plus** : la bibliothèque d'exercices et sa recherche (§4), les réglages (§14), « Importer / exporter » (§11 ; l'écran porte le même nom).

Éviter les menus profonds, les écrans superflus, les animations inutiles et les longs textes explicatifs.

Les boutons doivent être suffisamment grands pour une utilisation entre deux séries.

L'utilisateur doit comprendre immédiatement :

- Quel exercice il réalise.
- Quel poids utiliser.
- Combien de séries et de répétitions viser.
- Ce qu'il a réellement effectué.
- Quelle est la prochaine cible recommandée.

L'application doit rester lisible en mode sombre, notamment pour les trois couleurs de progression.

Ne pas ajouter de fonctionnalités sociales, de calories, de programmes complexes ou de tableaux de bord encombrants.

### 3.1. Cadres de section (précision validée)

Toutes les sections de l'application (cartes d'exercice, éléments de liste, graphiques, bandeaux d'information, blocs des réglages, de l'import/export, de « Mon poids », de la fiche et du bilan, fenêtres et volets de confirmation, menus « ⋯ ») sont encadrées selon **une seule règle commune** :

- Bordure sur les quatre côtés, de même épaisseur (2 px) et de même couleur, coins arrondis (même rayon que les boutons).
- Règle définie une seule fois : la liste des éléments encadrés est unique (`FRAME_SELECTOR`, `src/ui/frames.ts`, qui les marque `data-frame`) et le style est la seule règle `[data-frame]` de `styles.css`. Aucun écran ne définit sa propre bordure de section (pas de bordure gauche seule).
- **Couleur (précision validée, version 1.19.0)** : plus d'alternance « arc-en-ciel ». Un cadre est **neutre** (gris foncé discret `--frame-neutral`) ; seul ce qui concerne un groupe musculaire prend la couleur de ce groupe (§3.2). Sont donc neutres : bandeaux (onglets Séance et Progrès) et récapitulatif de l'accueil, « Mon poids » (une simple liste dans un seul cadre, sans un cadre par pesée), réglages, import/export, liste des séances, catégories du bilan, cardio, confirmations, volet de fin de séance, menus.
- Ne sont pas des cadres : les pastilles de statut (§8) et les cases du récapitulatif hebdomadaire (§19.6), qui gardent leurs couleurs de statut.
- Rien ne dépasse de l'écran d'un smartphone (vérifié à 412, 360 et 320 px de large, et à 360 px avec le texte agrandi à 115 %) : les cartes d'exercice s'adaptent à la largeur ; dans la ligne de série, « Série 1 » ne se coupe jamais, les boutons `+` et `−` gardent 48 px, et si la ligne ne tient pas (écran étroit, texte agrandi), « Valider » passe dessous, sur toute la largeur, à 8 px au moins du `+`.

### 3.2. Couleurs des groupes musculaires (précision validée)

Chaque groupe musculaire a sa propre couleur **fixe**, la même partout où elle apparaît :

| Groupe | Couleur |
|---|---|
| Épaules | jaune |
| Pectoraux | cyan |
| Triceps | bleu clair |
| Dos | mauve / violet |
| Biceps | rose / magenta |
| Jambes (et ses sous-groupes : quadriceps, ischio-jambiers, mollets, fessiers, adducteurs) | blanc |
| Abdominaux | gris clair |

- Un exercice prend la couleur de son groupe principal. Elle s'applique :
  - au cadre de chaque exercice de la bibliothèque, dans les sections de groupe comme dans les récents, les favoris, les résultats de recherche et l'écran « Ajouter un exercice » ;
  - au fond des pictogrammes d'exercice, avec un trait sombre ;
  - à la carte de chaque exercice dans l'écran de séance, le récapitulatif de fin et le détail d'une séance passée, cadres intérieurs compris (repère de progression, confirmations) ;
  - à chaque exercice listé dans le bilan ;
  - sur la fiche d'un exercice et sur l'écran de modification d'un exercice : à **tous** les cadres (dernière fois / prochaine cible, variantes, autres noms, graphiques, historique), et à la prochaine cible elle-même (§5.3.2).
- Aucun cadre d'une couleur de groupe n'apparaît sur un exercice d'un autre groupe. Tout cadre qui ne concerne pas un groupe précis est **neutre** : gris foncé discret `--frame-neutral`, distinct des sept couleurs (§3.1).
- Le bilan par groupe musculaire (§19.10) : cadres, courbe et barres dans la couleur du groupe choisi.
- Accueil (version 1.40.0) : tout est neutre, sauf les pastilles des groupes de la carte « Séance pour compléter la semaine » (§5.15), au fond de la couleur de leur groupe, texte sombre ; la carte elle-même garde un cadre neutre.
- Les pastilles de statut et les cases du récapitulatif hebdomadaire ne changent pas : elles restent vert, orange ou rouge.
- La correspondance est définie une seule fois : `GROUP_COLORS` dans `src/ui/groupColors.ts`.
  - Les teintes sont des jetons de `styles.css` : les cinq couleurs de la palette, plus le blanc `--frame-white` et le gris clair `--frame-grey`.
  - Le neutre est la couleur de la règle commune `[data-frame]` ; une seule règle CSS donne la couleur du groupe à un cadre d'exercice et aux cadres qu'il contient (`[data-group-color]`, posé par `groupColorProps`). La couleur du groupe l'emporte sur le neutre.
- Les sept couleurs sont toutes distinctes et lisibles sur le fond noir (contraste d'au moins 7:1). Aucune n'est un vert, un orange ou un rouge.

### 3.3. Échelle typographique, espacements et éléments tactiles (précision validée, version 1.19.0)

Une seule échelle, définie dans `styles.css` (jetons `--fs-1` à `--fs-5` et `--space-1` à `--space-3`), sur toute l'application :

- **Cinq tailles de police seulement**, en rem pour suivre la taille de police du téléphone : 13 px (étiquettes des graphiques, mentions annexes), 15 px (textes secondaires, titres de section), 17 px (texte courant, boutons), 22 px (titres d'écran, valeurs saisies), 28 px (chiffres clés : cible, chronomètre).
- **Espacements fixes** de 8, 16 et 24 px (marges, marges intérieures, écarts) ; les valeurs par défaut du navigateur (paragraphes, boutons, champs) y sont ramenées.
- **Un seul style de titre de section** (15 px, gras, majuscules, gris clair) : bibliothèque, fiche, bilans, réglages, import/export, catégories du bilan. Le résumé de la semaine (accueil) est une phrase, pas un titre de section.
- **Graphiques** : dessinés à la largeur réelle de l'écran, étiquettes de 13 px (jamais moins de 12 px), sans chevauchement.
- **Éléments tactiles** : au moins 48 px de haut et 8 px d'écart avec leur voisin (liens d'action, cases à cocher et leur libellé, puces, liens de licence des illustrations compris).
- Vérifié à 412, 360 et 320 px, et à 360 px avec le texte agrandi à 115 % (simulation de la taille de police Android).

### 3.4. Barre d'onglets et bouton retour (précision validée, version 1.20.0)

- **Barre d'onglets** fixe en bas de l'écran, 56 px de haut, au-dessus de la zone système d'Android (`env(safe-area-inset-bottom)`) : Séance · Historique · Progrès · Plus, chacun avec une icône et un libellé, 8 px entre deux onglets. L'onglet actif est en couleur d'accent, en gras, avec un trait au-dessus ; les écrans ouverts depuis un onglet le gardent actif (`tabOf`, `src/ui/TabBar.tsx`). Masquée en mode salle (§5.8).
- **Pastille** sur l'onglet Progrès quand un bilan de la semaine ou du mois est prêt (§19.7), qu'un groupe est moins travaillé (§19.11, versions 1.38.0 et 1.51.0) ou qu'une articulation est trop sollicitée (§19.14, version 1.53.0) : un seul point discret couleur d'accent, nom accessible « Progrès : » suivi de ce qui est signalé, dans cet ordre, séparé par des virgules : « bilan prêt », « groupe moins travaillé », « articulation trop sollicitée » (« Progrès : bilan prêt, articulation trop sollicitée ») ; « groupe sous ta moyenne » avant la version 1.51.0.
- **Bouton retour d'Android** (`src/app/navigation.ts`) : chaque entrée de l'historique connaît sa profondeur.
  - Il suit la navigation : la fiche ouverte depuis la séance revient à la séance, le détail revient à l'historique, etc. ; les flèches « ‹ » font de même (à défaut d'écran précédent, elles mènent à l'écran parent de l'onglet).
  - Un onglet s'ouvre toujours juste au-dessus de l'onglet Séance : « retour » depuis un onglet (ou un écran d'onglet atteint par un autre onglet) ramène à la Séance. Une adresse ouverte directement reçoit une entrée Séance en dessous.
  - Après « Ajouter un exercice », « retour » ne rouvre pas la recherche ; après la fin d'une séance, il ne ramène pas dans la séance terminée.
  - Il ne ferme jamais l'appli en pleine séance : sur l'onglet Séance, une entrée de garde absorbe « retour » tant qu'une séance est en cours.
  - Il ne perd aucune saisie : un poids tapé sans quitter le champ est enregistré en quittant l'écran (même protection au-delà de 50 %, §5.3), les répétitions ajustées (− / +) de la série en cours, l'exercice ouvert et le cardio en cours de saisie sont retrouvés au retour dans la séance, et le nom saisi au récapitulatif est enregistré.
  - **Position et saisie au retour (précision validée, version 1.48.0)** : chaque entrée de l'historique a sa clé (`entryKey`) et sa position de défilement, suivie en continu et notée en la quittant ; « retour » (bouton ou geste d'Android, flèche « ‹ ») rend la position exacte de l'écran, un écran ouvert autrement (onglet, lien, accueil) s'ouvre en haut. L'appli gère seule le défilement (`history.scrollRestoration` « manual » : avant, le navigateur rétablissait la position après l'appli, à quelques pixels près, et parfois pas du tout) ; les cadres sont posés avant (§3.1), sinon la page glissait de 2 px par carte. La saisie en cours d'un écran (préparation de la séance prévue, suggestion) est gardée pour son entrée (`useEntryMemory`, `src/app/entryMemory.ts`) : retrouvée au retour, jamais sur une nouvelle ouverture.
- **Nombre d'appuis** : aucune action de saisie n'en demande plus qu'avant les onglets, et aucune ne demande de défiler (test 230) : démarrer ou reprendre une séance 1, ajouter un exercice récent 2, valider une série 1 (les 3 séries d'un coup : 1, §5.4), ressenti 1, cardio 2 (+ la durée ; cardio prévu : 1, puis l'élément suivant s'ouvre tout seul), terminer 2 (à la maison aussi : la durée retenue s'affiche sans rien demander, version 1.61.0, §5.18 ; au-delà de 3 h à la salle ou de 90 min à la maison aussi : la durée à vérifier s'affiche, enregistrée sans rien toucher, version 1.62.0, §5.19), pesée 2 (+ le poids), corriger une séance passée 3. Séance de 5 exercices (test 245) : 33 appuis série par série, 23 avec « Valider les 3 séries », 13 avec une séance prévue (§5.9) : l'exercice suivant s'ouvre tout seul après le ressenti (§5.5), 0 appui pour l'ouvrir ; avec deux cardios prévus en plus (en tête et entre deux exercices), 15 (1 appui chacun, version 1.23.2). Version 1.57.0 : vérifié aussi à 360 × 800 px (téléphone de l'utilisateur), chaque élément entier et non recouvert (barre du pouce, en-tête, message « Annuler ») ; le ressenti n'y était pas, après la dernière série (§5.5).

### 3.5. Écrans au calme allégés (précision validée, version 1.21.0)

Moins de défilement sur les écrans de consultation ; navigation, moteur de progression et données inchangés.

- **Historique** (§10) : regroupé par mois, un intertitre par mois (« Octobre 2026 », style des titres de section) et un seul cadre neutre par mois. Une ligne compacte par séance : jour à gauche (« lun. 19 »), titre (nom calculé, « Salle · Pectoraux · Triceps », §5.14) sur une ligne au plus (tronqué « … » si besoin), puis le contenu (« 5 ex. · 20 min cardio », « · importée ») ; par activité : « Badminton · 1 h 30 », « activité ». Heures et durée sont dans le détail. Aucun bouton dans la liste : « Supprimer » n'est proposé que dans le détail (séance ou activité), avec confirmation.
- **Bibliothèque et ajout d'un exercice** (§4.2, §4.3.1) : sous la recherche, une rangée de puces de filtre (« Tous », puis chaque groupe qui a des exercices), sur une seule ligne qui défile horizontalement si besoin. Un appui n'affiche que ce groupe ; un nouvel appui, ou « Tous », réaffiche tout ; le filtre est gardé le temps de l'ouverture de l'appli (retour depuis une fiche). Bibliothèque (onglet Plus) : « Récents » reste en tête, puis « Favoris », puis les groupes ; avec un filtre, récents et favoris sont limités au groupe choisi. Ajout d'un exercice : favoris, récents du lieu, puis tous les autres, chacun une seule fois (§5.16, version 1.49.0) ; avec un filtre, une section par sous-groupe (version 1.58.0). Pendant une recherche, les puces sont masquées et les résultats ne sont pas filtrés. Les prises d'un même exercice présentes dans une liste (au moins deux) sont regroupées en une seule entrée : nom et groupe une fois, puis une puce par prise, dans l'ordre très large · moyenne · serrée, avec le dernier poids et le statut de chaque prise. Un appui sur une puce agit sur cette variante : ajout à la séance (poids de départ demandé si besoin ; « dans la séance » rouvre l'exercice) ou fiche dans la bibliothèque. C'est un regroupement d'affichage (`groupGrips`, `src/library/catalog.ts`) : chaque prise reste un exercice-variante distinct (données, moteur, historique). Une seule prise dans une liste (récents, « tirage vertical wide grip ») reste une entrée simple ; les autres variantes (assis / debout, barre / haltères…) ne sont pas regroupées.
- **Fiche d'un exercice** (§4, §19.1) : la prochaine cible et la dernière fois en premier, puis « Ajouter à la séance » / « Modifier », puis l'exercice (illustration réduite à une vignette, groupes, matériel, favori). Un appui sur la vignette agrandit l'illustration, avec l'attribution sous l'image agrandie ; un nouvel appui la réduit. Puis l'évolution, l'historique, les variantes et les autres noms. Historique : lignes compactes dans un seul cadre (« 19/10 · 45 kg · 11-11-11 », statut, puis « cible 3 × 11 · Bien passé (+=) · importée », « · séance de départ » pour une séance faite à une charge changée sans recommandation du moteur, version 1.42.0, §5.3.2), les 5 dernières séances, puis « Voir tout (17 séances) » (et « Voir les 5 dernières »).
- **Bilan de progression** (§19.3) : les filtres sur une seule rangée (défilement horizontal si besoin) ; la catégorie s'appelle « Trop tôt » ; « Dernières évolutions » : sous le titre, « Date : première séance au nouveau palier. » (13 px, gris ; version 1.56.0, les bilans datant un palier du jour où il est validé), puis une ligne par évolution (version 1.57.0 : la liste ne s'élargit plus au nom le plus long, « Tirage horizontal machine (appui pectoral) — Prise moyenne », qui faisait déborder toute la page de 191 px à 360 px ; le nom est tronqué, l'évolution reste dans le cadre ; « 19/10 Pec deck 10 → 11 rép. », « 30 → 27,5 kg », « 40 → 45 kg, 12 → 8 rép. »), le nom tronqué si besoin ; s'il ne lui resterait pas 5 caractères (« 11,5 → 12,5 kg/haltère, 12 → 8 rép. », §4.4, version 1.30.2), l'évolution passe dessous et le nom reste entier.
- **Réglages** (§14) : « Exercices, variantes et réglages par exercice » en haut ; puis des sections repliables, toutes fermées à l'ouverture sauf la première : Taille, Récapitulatif de la semaine, Bilans de la semaine et du mois, Activités habituelles, Machines de cardio (titre au style des titres de section, chevron). Stockage persistant et version restent affichés en bas (information, pas un réglage), puis « Importer / exporter ». Activités habituelles : jour, début et fin sur une ligne à 360 px (le jour à la largeur de sa valeur, les heures à cinq caractères) ; le jour n'est jamais tronqué : avec le texte agrandi, l'heure de fin (avec son tiret) passe dessous. Machines de cardio : lignes espacées de 8 px, « Retirer » dans le menu « ⋯ » de chaque machine (effectif à « Enregistrer les machines », annulable) ; pas de menu quand il ne reste qu'une machine ; sous le nom de chaque machine, la case « Compte pour les jambes » (version 1.41.0, §19.6).

### 3.6. Ton : tutoiement (précision validée, version 1.22.2)

L'application tutoie l'utilisateur, partout et sans exception : écrans, boutons, messages d'erreur, confirmations, aperçu d'import, texte du mail des bilans (« Ton bilan de la semaine est prêt », « Choisis une activité. », « Enregistrement impossible : réessaie. », « importe les blocs l'un après l'autre »). Jamais de « vous », « votre », « vos » ni d'impératif en « -ez ». Vérifié par le test 241 (tous les textes du code, mail compris) et par le test 225 (texte affiché de chaque écran et de chaque état). Le README n'est pas concerné.

### 3.7. Onglet Séance : boutons secondaires et haut compact (précision validée, version 1.40.0)

But : que les actions sous « Démarrer » se lisent comme des actions (plus de liens texte empilés), et que « Démarrer » reste à l'écran sans défiler dans le cas le plus chargé.

- **Haut compact** : le titre « MyFitApp » est masqué à l'écran sur l'accueil (gardé pour le lecteur d'écran) ; un seul bandeau « groupe moins travaillé », qui cite tous les groupes en alerte (§19.11, version 1.52.1 ; version 1.51.0 : le groupe le plus bas seulement ; de la version 1.40.0 à la version 1.50.1, une ligne de résumé à partir de 2 groupes), son texte en 13 px sous 340 px de large (version 1.52.1, option validée par l'utilisateur) ; dessous, le bandeau « articulation trop sollicitée » (§19.14, version 1.53.0), même forme, texte court, 13 px aussi sous 340 px.
- **Sous « Démarrer » et le choix du lieu**, dans cet ordre, 8 px entre chaque :
  - « Compléter la séance de ce matin » (§5.12) : bouton secondaire pleine largeur, seulement le jour même ;
  - **carte « Ma séance prévue »** (§5.9) quand une séance est prévue (une par séance prévue, à son lieu, quand il y en a deux, version 1.68.0) : titre, puis exercices et cardio dans l'ordre du plan (« Chest press · Pec deck · … »), chevron « › » ; toute la carte ouvre la préparation (elle remplace le lien « Modifier ma séance prévue ») ;
  - **carte « Séance pour compléter la semaine »** (§5.15) : titre, « D'ici dimanche · 5 exercices » (« Aujourd'hui » le dimanche, version 1.40.1), puis ses groupes en pastilles de leur couleur (13 px, gras, texte sombre), chevron « › » ; toute la carte ouvre la suggestion ;
  - « Préparer ma prochaine séance » (tant qu'il n'y a pas deux séances prévues, version 1.68.0 ; sans séance prévue avant) et « + Activité » : boutons secondaires, **côte à côte seulement si chacun tient sur une ligne**, sinon l'un sous l'autre, pleine largeur (à 412 et 360 px, l'un sous l'autre ; libellé gardé, choix de l'utilisateur) ; le formulaire d'activité s'ouvre dessous.
- Cartes : cadre neutre (§3.1), au moins 48 px ; aucune action n'a plus d'appuis qu'avant (§3.4).
- **Cas le plus chargé** (question d'activité, 7 groupes au récapitulatif, un bandeau d'alerte qui cite 3 groupes aux noms les plus longs, « Épaules, Triceps, Pectoraux : sous 6 séries ces 2 semaines » (version 1.52.1 ; 3 alertes en une ligne de résumé avant la version 1.51.0), séance à compléter, suggestion, rappel de sauvegarde, avec et sans séance prévue) : « Démarrer » entièrement au-dessus de la barre d'onglets, sans défiler, à 412 × 915, 360 × 800 et 320 × 711 px (320 px : 360 × 800 avec la taille d'affichage d'Android agrandie, choix signalé) et à 360 × 800 px avec le texte à 115 % (test 291). Avec en plus 50 min de cardio dans la semaine (« · 50 min de cardio » dans l'en-tête, « Jambes (15 séries · +50 min cardio) · aujourd’hui ») : à l'écran à toutes les tailles grâce au titre raccourci (version 1.41.1, §19.6), et à 320 × 711 px grâce à la forme `compact` (version 1.45.0 : « Jambes (15 séries) · aujourd’hui »). Depuis la version 1.41.0, avec un nombre impair de groupes (7 avec les abdominaux), la dernière case du récapitulatif, seule sur sa ligne, prend toute la largeur (choix signalé à l'utilisateur) : 21 px de gagnés à 320 px dans le cas le plus chargé. **Bandeau d'alerte à plusieurs groupes (version 1.52.1)** : avec 3 groupes cités, à 320 × 711 px, il faisait 84 px (4 lignes) et « Démarrer » passait 24 px sous la barre d'onglets ; son texte passe en 13 px sous 340 px de large (55 px, 6 px de marge). **Deux raccourcis automatiques du titre du récapitulatif** (repli du §19.6, acceptés par l'utilisateur) : à 320 × 711 px, même sans cardio, le titre perd les noms de jours (« Semaine du 9 au 15 nov. : 2 séances » ; complet avant la version 1.52.1) ; à 360 × 800 px avec le texte à 115 % et 50 min de cardio, le bandeau fait 3 lignes et le titre perd « · 50 min de cardio » (le cardio reste dans la case Jambes ; complet avant). Titre complet à 412 × 915 et 360 × 800 px. **Limite acceptée** (choix de l'utilisateur) : avec 6 groupes cités (vacances), à 360 × 800 px avec le texte à 115 %, « Démarrer » peut passer sous la barre d'onglets (2 px mesurés) ; non contrôlé par les tests. **Bandeau « articulation trop sollicitée » (version 1.53.0)**, à la place du bandeau jaune dans le cas le plus chargé : avec la phrase demandée d'abord (« Coude : forte hausse la semaine dernière (22,5 séries contre 14 d’habitude). Échauffe-toi bien et surveille les douleurs. »), « Démarrer » passait 49 px sous la barre d'onglets à 320 × 711 px et 26 px à 360 × 800 px avec le texte à 115 % (12 px à 320 px avec 3 articulations) ; texte court choisi par l'utilisateur, sur une ligne ou deux : « Coude : 22,5 séries contre 14 d’habitude », « Épaule, Coude, Genou : forte hausse » (la phrase complète, avec le conseil, est dans le bilan de la semaine et le mail, §19.7) ; « Démarrer » à l'écran aux quatre tailles, 12 px de marge à 320 px, titre du récapitulatif complet (test 323). **Limite acceptée** (choix de l'utilisateur) : les deux bandeaux ensemble (jaune puis lavande, 8 px entre eux) ; « Démarrer » passe alors sous la barre d'onglets à 320 × 711 px (50 px mesurés avec 3 groupes cités) et à 360 × 800 px avec le texte à 115 % (10 px) ; non contrôlé par les tests à ces tailles.

## 4. Bibliothèque d'exercices illustrée

Créer une bibliothèque d'exercices permettant d'identifier rapidement le mouvement, le groupe musculaire et le matériel utilisé.

Chaque exercice doit comporter, dans la mesure du possible :

- Un nom principal.
- Des synonymes et noms alternatifs (français et anglais).
- Une illustration ou une image adaptée.
- Le groupe musculaire principal.
- Les groupes musculaires secondaires.
- Le type de matériel.
- Les variantes disponibles.
- La dernière performance connue.
- La prochaine cible calculée.
- Un indicateur de couleur de progression.
- Un accès à l'historique de l'exercice.

### 4.0. Contenu initial de la bibliothèque

Pré-charger au minimum les exercices suivants, avec leurs synonymes et groupes musculaires :

- Tirage horizontal machine (appui pectoral) / Seated row (dos), avec ses trois prises (§4.3.1) : voir la version 9 ci-dessous.
- Tirage vertical / Lat pulldown (dos). « Tirage nuque » n'en est pas un synonyme : c'est un mouvement différent.
- Rowing haltère / Dumbbell row (dos).
- Chest press / Développé assis machine (pectoraux).
- Pec deck / Butterfly (pectoraux).
- Développé couché / Bench press (pectoraux).
- Développé épaules machine / Shoulder press (épaules).
- Élévations latérales haltères (épaules, haltères). Synonymes : élévations latérales haltères, lateral raise haltères, dumbbell lateral raise.
- Élévations latérales machine (épaules, machine) : exercice distinct, avec son propre historique (charges non comparables). Synonymes : élévations latérales machine, lateral raise machine, machine lateral raise.
- Curl biceps poulie corde / Cable rope curl (biceps).
- Curl biceps haltères (biceps).
- Curl biceps banc incliné (biceps).
- Extension triceps poulie / Triceps pushdown (triceps) : variante standard « Corde » ; la variante « Barre » est distincte, avec son propre historique (version 8).
- Extension triceps haltère assis / Overhead dumbbell extension (triceps).
- Presse à cuisses / Leg press (jambes).
- Leg extension (jambes, quadriceps).
- Leg curl : la version **assise** (jambes, ischio-jambiers). Synonymes : leg curl, leg curl assis, seated leg curl.
- Curl ischios : la version **allongée**, à plat ventre (jambes, ischio-jambiers), machine distincte avec son propre historique. Synonymes : curl ischios, curl ischio allongé, leg curl allongé, lying leg curl.
- Crunch machine / Abdominaux (abdominaux).
- Dips assistés / Assisted dips (triceps et pectoraux), réglage « assisté » activé (§7.12).
- Écarté couché haltères / Dumbbell fly (pectoraux).

Ajouts de la bibliothèque version 7 :

- Curl biceps barre droite (biceps, barre), distinct du curl aux haltères, du curl à la poulie et du curl à la barre EZ. Synonymes : curl barre, curl barre droite, curl à la barre, barbell curl, straight bar curl.
- Mollets machine (jambes, sous-groupe mollets, machine). Synonymes : mollets, calf press, calf raise, extension mollets, presse mollets, machine à mollets. Version 8 : variante standard « Debout » (« Mollets machine — Debout » : mollets seul, mollets debout, standing calf raise, calf press) et variante distincte « Assis », avec son propre historique et son dessin (mollets assis, seated calf raise, calf assis).
- Abducteurs machine (jambes, sous-groupe fessiers, machine) : assis, on écarte les jambes. Synonymes : abducteurs, abduction, machine abducteurs, hip abduction, abductor machine, fessiers machine.
- Adducteurs machine (jambes, sous-groupe adducteurs, machine) : assis, on ramène les jambes. Synonymes : adducteurs, adduction, machine adducteurs, hip adduction, adductor machine. Abducteurs et adducteurs ne sont jamais confondus (abduction ≠ adduction).

Ajouts de la bibliothèque version 8 (groupe principal, groupes secondaires, matériel ; synonymes dans docs/bibliotheque.md). Quand deux versions ne sont pas comparables en charge, ce sont deux variantes distinctes, avec historiques séparés :

- Pectoraux : Développé incliné (pectoraux ; épaules, triceps ; barre), variantes « Barre » (standard) et « Haltères » ; Développé couché haltères (pectoraux ; triceps, épaules ; haltères), distinct du développé couché à la barre ; Écarté à la poulie, vis-à-vis, cable crossover (pectoraux ; épaules ; poulie).
- Dos : Tractions assistées (dos ; biceps ; machine), réglage « assisté » activé comme les dips assistés (§7.12) ; Rowing barre (dos ; biceps ; barre) ; Pull-over à la poulie (dos ; poulie) ; Lombaires au banc (dos ; banc) ; Shrugs (dos ; haltères).
- Épaules : Développé militaire haltères (épaules ; triceps ; haltères) ; Oiseau / reverse pec deck (épaules ; dos), variantes « Machine » (standard, reverse pec deck) et « Haltères » (oiseau buste penché) ; Face pull (épaules ; dos ; poulie) ; Élévations frontales (épaules ; haltères).
- Biceps : Curl marteau (haltères) ; Curl pupitre / Larry Scott (barre) ; Curl biceps barre EZ (barre), exercice distinct du curl à la barre droite.
- Triceps : Barre au front / skull crusher (barre) ; Kickback (haltère) ; Extension triceps poulie à la barre (variante « Barre » de l'extension triceps poulie, ci-dessus).
- Jambes : Hack squat (jambes ; quadriceps ; machine) ; Squat kettlebell, goblet squat : kettlebell tenu à deux mains contre la poitrine, sans machine (jambes ; quadriceps ; kettlebell). « squat » seul désigne le squat kettlebell.

Bibliothèque version 9 (précision validée) : le « Tirage horizontal » de l'utilisateur n'est pas le tirage à la poulie basse, mais une machine de rowing assis avec appui pectoral (assis, poitrine contre un coussin, poignées sur bras articulés, pile de poids, machine courante chez Basic-Fit). Toutes ses séances de « Tirage horizontal » ont été faites sur cette machine.

- **Tirage horizontal machine (appui pectoral)** : même identifiant que l'ancien « Tirage horizontal » (`tirage-horizontal`), donc même historique, mêmes prises et mêmes compteurs. Dos ; biceps ; machine. Synonymes : tirage horizontal, tirage horizontal machine, rowing machine, rowing assis machine, seated row, seated row machine, chest supported row, machine row ; les synonymes appris des notes (« Seated row horizontal ») sont gardés. Pictogramme : aucun dessin de cette machine sous licence vérifiable.
- **Tirage horizontal poulie basse** (`tirage-horizontal-poulie-basse`), nouvel exercice distinct, sans historique. Dos ; biceps ; poulie. Synonymes : tirage poulie basse, rowing poulie basse, seated cable row, cable row, low row, tirage horizontal poulie. Il reprend le dessin du tirage à la poulie (« Seated cable rows ») ; trois prises.
- Sur une base existante, une seule fois : le tirage horizontal est renommé et ses synonymes d'origine remplacés, même s'il a été personnalisé (un nom personnalisé et les synonymes ajoutés à la main sont gardés) ; la poulie basse est ajoutée (jamais recréée si elle est supprimée ensuite). Les séances passées restent rattachées à la machine. Une sauvegarde antérieure reçoit la même correction : elle ne réintroduit ni l'ancien nom ni « Tirage poulie basse » sur la machine.

Bibliothèque version 10 (précision validée) : un groupe secondaire doit être réellement sollicité, pas anecdotique, puisque ses séries comptent pour moitié dans le récapitulatif hebdomadaire (§19.6). Les trois écartés (pec deck, écarté couché haltères, écarté à la poulie) perdent les épaules : ce sont des mouvements d'isolation des pectoraux. Les mouvements composés gardent leur second groupe : tirages, rowings et tractions assistées → biceps ; développés → triceps et épaules ; dips assistés → pectoraux ; oiseau et face pull → dos. Sur une base existante, la correction est appliquée une seule fois, seulement si les groupes n'ont pas été personnalisés ; une sauvegarde antérieure, fusionnée, ne remet pas les épaules.

Bibliothèque version 11 (précision validée, version 1.24.0) : abdominaux au poids du corps (§7.13), groupe principal abdominaux, sans groupe secondaire, matériel « poids du corps » :

- **Crunch au sol** (`crunch-sol`) : crunch classique. Synonymes : crunch, crunch classique, floor crunch, crunch sol. « crunch » seul désigne le crunch au sol, en recherche (en tête) comme à l'import (sans demander) ; le **Crunch machine** (salle, pas la poulie) reste l'exercice à charge.
- **Crunch oblique touche talons** (`crunch-oblique-touche-talons`) : répétitions comptées au total, autant à droite qu'à gauche. Synonymes : heel touches, heel touch, touche talons, touche-talons, crunch oblique, alternate heel touch.
- **Relevés de jambes allongé** (`releves-jambes-allonge`). Synonymes : relevés de jambes, relevé de jambes, relevés de jambes au sol, lying leg raise, leg raise.

Bibliothèque version 12 (précision validée, version 1.25.0) : **Planche** (`planche`), gainage en secondes (§7.13), abdominaux, sans groupe secondaire, matériel « poids du corps », 3 × 20 à 60 s, par pas de 5 s. Synonymes : gainage, gainage ventral, gainage planche, plank, front plank. « gainage » et « plank » la trouvent en tête ; « abdos » la trouve parmi les abdos au poids du corps, après le crunch machine.

Bibliothèque version 13 (précision validée, version 1.27.0) : **Pompes** (`pompes`), au poids du corps (§7.13), groupe principal pectoraux, groupes secondaires triceps et épaules, matériel « poids du corps ». Trois variantes (deux avant la version 15), chacune avec son suivi : **Classiques** (variante standard, `pompes`, affichée « Pompes — Classiques ») et **Sur les genoux** (`pompes--genoux`, « Pompes — Sur les genoux »), et **Mains surélevées** (version 15) ; pas d'autre variante (diamant, frappées…). Plage 10 à 40 rép. ; **2 séries par défaut** (réglable comme les autres, Modifier › Séries). Synonymes : pompes (nom), push-up, pushups ; classiques : pompes classiques, push-up classique ; genoux : pompes genoux, pompes sur les genoux, knee push-up. « pompes », « push-up » trouvent les trois variantes, classiques d'abord ; « pompes genoux », « knee push-up » les genoux seuls ; « pectoraux » les trouve aussi.

Bibliothèque version 14 (précision validée, version 1.31.0) : **La chaise** (`chaise`, wall sit : dos contre un mur, cuisses à l'horizontale), en secondes (§7.13), groupe principal jambes, groupe secondaire **abdominaux** (seule exception à la règle de la version 10, choix de l'utilisateur), matériel « poids du corps ». Plage **20 à 90 s**, par pas de 5 s ; **cible de départ 3 × 45 s** (§4.5). Synonymes : chaise, wall sit, chaise contre le mur. « chaise », « wall sit » la trouvent en tête (recherche et import) ; « jambes » la trouve aussi ; « abdos » la trouve en dernier (groupe secondaire).

Bibliothèque version 15 (précision validée, version 1.68.2) : variante **« Mains surélevées »** des pompes (`pompes--mains-surelevees`, « Pompes — Mains surélevées ») : mains sur un banc, corps incliné tête en haut. Son propre historique et sa propre progression ; poids du corps, 10 à 40 rép., 2 séries, comme les autres pompes. **Sous-groupes propres à la variante** (§19.15) : pectoraux bas 1, épaules avant ½, triceps latérale ½ ; articulations de l'exercice (épaule 1, coude ½, §19.14). Synonymes (choix signalé à l'utilisateur) : pompes mains surélevées, pompes surélevées, pompes inclinées, pompes sur un banc, incline push-up. Pictogramme (le dessin des classiques serait trompeur). Ajoutée une seule fois à une base existante, avec ses réglages, sans toucher aux autres variantes (`SEED_VARIANT_UPDATES`), sauf si une variante du même nom existe déjà ; jamais recréée une fois supprimée.

Volontairement non ajoutés (choix de l'utilisateur) : crunch à la poulie, relevés de jambes suspendu, squat à la barre, hip thrust, soulevé de terre jambes tendues, fentes ; tractions et dips sans aide (faits hors application).

Chaque version de la bibliothèque est installée une seule fois sur une base existante, sans perte de données et sans recréer un exercice supprimé ensuite. Une variante ajoutée à un exercice existant (mollets assis, extension poulie à la barre) l'est aussi une seule fois, sauf si une variante du même nom existe déjà ; la variante standard prend son nom (« Debout », « Corde ») si elle s'appelle encore « Standard », et ses synonymes appris sont conservés.

Dans les notes de l'utilisateur, « leg curl » désigne toujours la version assise et « curl ischios » la version allongée. Pour les élévations latérales, le matériel est précisé dans le nom (« haltères » ou « machine ») ; s'il ne l'est pas (« latéral raise », « élévations latérales »), l'aperçu d'import demande de choisir, sans rattachement par défaut. Le choix fait dans l'aperçu est mémorisé comme synonyme pour les imports suivants. Un nom importé identique, mot pour mot, à un nom ou à un synonyme de la bibliothèque est reconnu directement (« leg curl allongé » → Curl ischios) ; en cas de doute entre les deux machines, l'aperçu d'import demande de choisir.

Cette liste est un point de départ modifiable dans les réglages. Les exercices ajoutés à cette liste après une première installation sont installés une seule fois sur une base existante, sans recréer ceux que l'utilisateur a supprimés. Une correction de nom ou de synonymes de la bibliothèque n'est appliquée à une base existante que si l'utilisateur ne les a pas personnalisés ; identifiants, variantes, synonymes appris et historique sont toujours conservés. Une sauvegarde d'une version antérieure ne réintroduit jamais d'anciens noms ou synonymes de la bibliothèque.

### 4.0.1. Illustrations

Les illustrations doivent aider à distinguer les machines et les variantes proches. Elles doivent être embarquées dans l'application et utilisables hors ligne.

N'utiliser que des ressources dont la licence autorise explicitement la réutilisation (domaine public, CC0 ou licence libre compatible). Indiquer la source et la licence dans le dépôt. Ne pas télécharger d'images sans licence vérifiable.

Version 11 : les relevés de jambes allongé ont un dessin (everkinetic/data, CC BY-SA 4.0) ; le crunch au sol (seul dessin trouvé : pieds sur un banc, autre style, trompeur) et le crunch oblique touche talons (aucun dessin) gardent un pictogramme (docs/illustrations.md). Version 12 : la planche garde un pictogramme (seule la planche latérale est dessinée, un autre mouvement). Version 13 : les pompes classiques ont un dessin (everkinetic/data, « Push Up: Body Weight », CC BY-SA 4.0) ; les pompes sur les genoux gardent un pictogramme (aucun dessin) et, par exception, ne reprennent pas le dessin de leur exercice, qui serait trompeur (`WITHOUT_DRAWING`). Version 14 : la chaise garde un pictogramme (aucun dessin ajouté, faute de source vérifiée). Version 15 : les pompes mains surélevées gardent un pictogramme, comme celles sur les genoux. Version 1.40.2 (précision validée) : le pull-over à la poulie a un dessin (everkinetic/data, « Straight Arm Push Down », CC BY-SA 4.0 : debout, bras tendus) ; la presse à cuisses reprend un pictogramme, son dessin (« Leg-press ») montrant une presse inclinée à 45° alors que celle de l'utilisateur est horizontale ; dips assistés, tractions assistées (dessins sans machine d'assistance), rowing haltère (autre version, jambe levée) et planche (autre style) gardent leur pictogramme, choix de l'utilisateur (recherche du 4 novembre 2026, docs/illustrations.md). Version 1.40.3 (précision validée) : le tirage vertical, ses trois prises, est illustré par un tirage devant la poitrine à la barre droite (« Close grip front lat pull down », Wikimedia Commons, CC BY-SA 3.0), au lieu de « Wide grip lat pull down », qui montrait un tirage derrière la nuque (un autre mouvement) ; aucun dessin Everkinetic de tirage devant en prise large. Le tirage horizontal poulie basse garde son dessin pour toutes ses prises.

Si aucune illustration fiable n'est disponible, utiliser des pictogrammes SVG simples et cohérents par groupe musculaire et type de matériel, plutôt qu'une image trompeuse.

Sur la fiche, l'illustration est réduite à une vignette, agrandie au toucher avec son attribution dessous (§3.5).

### 4.1. Recherche unique par exercice, machine ou groupe musculaire

La bibliothèque doit comporter **une seule barre de recherche polyvalente**, accessible rapidement pendant une séance.

Cette barre doit permettre deux types de recherche complémentaires.

**A. Recherche par nom d'exercice ou de machine**

Exemples :

- `chest press`
- `pec deck`
- `seated row`
- `lat pulldown`
- `curl biceps`
- `tirage vertical`
- `biceps poulie corde`

L'application doit afficher les exercices et variantes correspondants.

Si plusieurs machines ou variantes correspondent, présenter plusieurs résultats distincts. Ne pas choisir arbitrairement une machine pour l'utilisateur.

**B. Recherche par groupe musculaire**

Exemples :

- `dos`
- `pectoraux`
- `biceps`
- `triceps`
- `épaules`
- `jambes`
- `abdominaux`

La recherche doit comprendre qu'un terme comme `dos` désigne un groupe musculaire et proposer les exercices associés, même si le mot « dos » ne figure pas dans leur nom.

La liste doit présenter les exercices réellement présents dans la bibliothèque, et non des résultats inventés.

Un exercice peut appartenir à plusieurs groupes musculaires. Distinguer le groupe principal des groupes secondaires lorsque cela améliore la pertinence des résultats (groupe principal classé en premier).

### 4.2. Exigences techniques de recherche

La recherche doit :

- Afficher les résultats instantanément pendant la saisie, sans devoir appuyer sur Entrée.
- Fonctionner avec une correspondance partielle.
- Ignorer les majuscules et les minuscules.
- Tolérer les accents et les variantes courantes d'écriture.
- Reconnaître les synonymes français et anglais.
- Rechercher dans les noms, les synonymes, les groupes musculaires, les variantes et le matériel.
- Fonctionner hors ligne.
- Afficher une liste claire avec nom, illustration si disponible, groupe musculaire principal et variante éventuelle.
- Permettre d'ajouter directement un résultat à la séance en cours.
- Mettre en avant les exercices récents et favoris lorsque la recherche est vide, avec des puces de filtre par groupe musculaire et les prises d'un même exercice regroupées en une entrée (§3.5). Pour l'ajout d'un exercice (séance, séance prévue), favoris puis récents du lieu (avec un filtre de groupe, par sous-groupe, version 1.58.0) ; dans une recherche, la pertinence d'abord, favoris puis récents à pertinence égale (§5.16).

La recherche doit reposer sur des métadonnées structurées, et non sur une simple recherche textuelle dans le nom affiché.

Si aucun résultat n'est trouvé, afficher un message discret et permettre de créer un exercice personnalisé.

### 4.2.1. Lexique d'équivalences (précision validée)

Les notes mélangent le français, l'anglais et l'argot de salle : « latéral raise haltère » doit trouver « Élévations latérales haltères », exactement comme « élévation latérale haltères ».

- Un lexique d'équivalences mot à mot, dans un fichier de données séparé et facile à compléter (`src/library/lexique.json`), associe chaque forme de référence à ses autres écritures. Il est appliqué après la normalisation (accents, majuscules, pluriels) et avant la comparaison, de la même façon sur la saisie et sur les noms et synonymes de la bibliothèque, en recherche comme à l'import. L'expression la plus longue l'emporte (« lat pulldown » avant « lats »).
- Matériel et mouvements : haltère, haltères, dumbbell, dumbbells, DB → haltères ; poulie, câble, cable → poulie ; barre, barbell, bar → barre ; élévation, élévations, raise → élévation ; latéral, latérale, latéraux, latérales, lateral → latéral ; développé, press → développé ; écarté, fly, flye → écarté ; tirage vertical, pulldown, lat pulldown, lat pull → tirage vertical ; tirage horizontal, seated row → tirage horizontal ; incliné, inclinée, incline → incliné ; assis, seated → assis ; allongé, lying → allongé ; assisté, assisted → assisté ; corde, rope → corde ; rowing, row → rowing ; kettlebell, kettle bell, KB → kettlebell ; hack, hack squat → hack squat ; debout, standing → debout ; traction(s), pull-up, pull up, chin-up → traction ; pull-over, pullover → pull-over ; lombaire(s), lower back, back extension, hyperextension → lombaire ; shrug(s), haussement d'épaules → shrug ; oiseau, reverse pec deck, pec deck inversé, reverse fly, rear delt fly → oiseau ; frontal(e)(s), front → frontal ; marteau, hammer → marteau ; pupitre, preacher, Larry Scott → pupitre ; EZ, barre EZ, EZ bar → EZ ; kickback, kick back → kickback.
- Groupes musculaires : pec, pecs, pecto, pectos, pectoraux, chest → pectoraux ; épaule, épaules, shoulder, shoulders, delto, deltoïdes, delts → épaules ; dos, back, dorsaux, lats → dos ; biceps, bi, bis → biceps ; triceps, tri, tris → triceps ; jambe, jambes, leg, legs → jambes ; quadri, quadriceps, quads → quadriceps ; ischio, ischios, ischio-jambiers, hamstrings → ischio-jambiers ; mollet, mollets, calf, calves → mollets ; fessier, fessiers, fesses, glutes → fessiers ; adducteur, adducteurs, adductor, adductors → adducteurs ; abdo, abdos, abdominaux, abs → abdominaux. Autre équivalence : abducteur, abducteurs, abductor, abductors → abducteurs (pas un groupe).
- Expressions protégées, gardées mot pour mot : « pec deck » et « pec fly » trouvent toujours ces exercices précis, pas seulement le groupe pectoraux ; « leg curl » et « curl ischios » restent deux machines distinctes.
- Un mot de matériel (haltères, machine, poulie, barre) départage les variantes : si des résultats ou des candidats ont ce matériel, les autres sont écartés (« latéral raise haltère » → haltères, jamais la machine). Si aucun ne l'a, il n'exclut rien (« tirage vertical machine » trouve le tirage vertical, à la poulie).
- Mots inconnus de la bibliothèque et du lexique : la recherche ignore un mot inconnu si au moins deux autres mots sont reconnus et plus nombreux, et le signale discrètement (« Mot non reconnu, ignoré : xyz ») ; « tirage nuque » ne trouve rien. L'import propose l'exercice mais demande une confirmation explicite (« Mot non reconnu… Vérifie l’exercice proposé », bouton « J'ai vérifié »), jamais retenu d'office.
- À l'import, un nom de groupe seul (« pec », « pecs », « pectoraux ») désigne un groupe : les exercices du groupe sont proposés et le choix est obligatoire. Un nom identique à un nom ou synonyme de la bibliothèque une fois le lexique appliqué, dans n'importe quel ordre (« lateral raise dumbbell »), est reconnu directement.
- Sous-groupes des jambes (précision validée) : « ischios » trouve le leg curl et le curl ischios ; « quadri » trouve le leg extension et la presse à cuisses ; « jambes » trouve tous les exercices de jambes. Pour cela, la presse à cuisses n'a que les quadriceps en groupe secondaire (bibliothèque version 5 : correction appliquée une seule fois à une base existante si ses groupes n'ont pas été personnalisés ; une ancienne sauvegarde ne réintroduit pas les ischio-jambiers). « mollets » trouve les mollets machine, « fessiers » les abducteurs machine, « adducteurs » les adducteurs machine (bibliothèque version 7). Le récapitulatif hebdomadaire n'est pas concerné : tout reste compté dans « Jambes » (§19.6).
- Version 8 : « squat » seul, goblet squat, squat kettlebell, squat KB → Squat kettlebell ; « hack », « hack squat » → Hack squat ; « quadri » trouve aussi le hack squat et le squat kettlebell. « barre au front » est une expression protégée (le mot « front » n'y devient pas « frontal »). « pec deck » ne trouve toujours que le pec deck, jamais l'oiseau (reverse pec deck).
- Matériel d'une variante : une variante dont le nom désigne un matériel (« Haltères », « Barre ») a ce matériel, et non celui de son exercice : « développé incliné barre » ne trouve pas la variante haltères. À égalité, la recherche présente la variante standard d'abord (« mollets » : debout, puis assis).
- Import : un mot inconnu est écarté du rapprochement quand au moins deux autres mots sont reconnus et plus nombreux (« shoulder press xyz » propose le développé épaules machine, à confirmer) ; un nom identique à un exercice une fois sa prise ou son angle retirés (« Développé couché prise serrée ») désigne cet exercice et sa variante, même si un exercice voisin partage des mots (« Développé couché haltères »).
- Fautes de frappe : la recherche tolère une lettre de différence dans un mot inconnu (« extenzion »), mais un mot connu de la bibliothèque n'est jamais lu comme une faute de frappe d'un autre : « abducteurs » ne trouve jamais les adducteurs, ni « abduction » l'adduction.
- « seated row », « row assis » et « tirage horizontal » trouvent le Tirage horizontal machine (appui pectoral) en premier, pas le Rowing haltère, malgré l'équivalence row → rowing (l'expression la plus longue l'emporte, et « assis » doit correspondre).
- Version 11 : « relevé de jambes » et « leg raise » sont des expressions protégées (« leg » n'y devient pas « jambes ») ; un groupe tapé seul (« jambes », « legs ») ne trouve jamais un exercice d'un autre groupe dont le nom contient ce mot : « Relevés de jambes allongé » n'est trouvé que par son nom, pas par « jambes ». « abdos » trouve le crunch machine en tête, puis les trois abdos au poids du corps.
- Version 9 : « tirage horizontal » et « seated row » seuls désignent la machine à appui pectoral, en recherche comme à l'import ; « poulie basse », « cable row », « câble » (« tirage horizontal câble ») désignent le tirage à la poulie basse. « row assis » convient aux deux : l'import demande de choisir. « appui pectoral » et « chest supported » sont des expressions protégées : la machine n'est jamais un résultat de « pec », « chest » ou « pectoraux ».

### 4.3. Gestion des variantes

Chaque variante dont les performances ne sont pas directement comparables doit posséder son propre historique.

Exemples :

- Curl biceps à la poulie avec corde.
- Curl biceps avec haltères.
- Tirage vertical avec une prise différente (§4.3.1).
- Machines différentes pour un même groupe musculaire.

Ne jamais mélanger automatiquement les performances de variantes distinctes.

### 4.3.1. Prises (précision validée)

- Trois prises seulement, chacune une variante distincte avec son propre historique : **prise très large**, **prise moyenne**, **prise serrée**. Pas de supination, de pronation ni de prise neutre (ces mots ne créent aucune variante).
- Sans précision de prise, un exercice est en prise moyenne : pour un exercice à prise, la variante standard s'appelle « Prise moyenne » (identifiant et historique inchangés) et s'affiche « Tirage vertical — Prise moyenne ». Un exercice sans prise (pec deck, crunch…) garde sa variante standard sans nom affiché.
- Exercices à prise : le tirage vertical, le tirage horizontal machine et le tirage horizontal poulie basse (version 9), avec leurs trois prises créées d'avance (bibliothèque version 6 ; sur une base existante, la variante standard est renommée si elle s'appelle encore « Standard » et les prises manquantes sont ajoutées une seule fois, sans doublon d'une prise déjà créée par un import), puis tout exercice qui reçoit une prise très large ou serrée (import, création d'une variante).
- Équivalences d'écriture du lexique (§4.2.1), sans jamais fusionner deux prises différentes : prise très large, très large, prise large, large, wide, wide grip, extra wide → prise très large ; prise moyenne, moyenne, normale, classique, standard → prise moyenne ; prise serrée, serrée, serré, très serrée, close, close grip, narrow → prise serrée. Une variante créée prend le nom de référence de sa prise ; deux écritures d'une même prise ne créent jamais deux variantes.
- Le récapitulatif hebdomadaire ne change pas : toutes les prises d'un exercice de dos comptent comme « Dos » (groupe principal de l'exercice).

Permettre d'ajouter, modifier et personnaliser des exercices, des variantes et leurs métadonnées.

Chaque exercice et chaque variante a un **identifiant interne stable**, indépendant de son nom. Renommer un exercice ou modifier ses synonymes ne doit jamais casser ni séparer son historique.

Un exercice ou une variante qui possède un historique ne peut pas être supprimé : il peut seulement être archivé (masqué de la recherche, historique conservé et toujours consultable). Un exercice sans historique peut être supprimé après confirmation.

### 4.4. Charges aux haltères (précision validée, versions 1.30.1 et 1.30.2)

**Convention de saisie** : pour un exercice aux haltères (deux haltères), la charge notée est celle d'**un** haltère, jamais le total (11,5 = 11,5 kg par haltère) ; pour un exercice à un seul haltère (extension triceps haltère assis, rowing haltère, kickback), le poids de cet haltère.

- **Aucun calcul ne double ni n'additionne ces charges.** Toute nouvelle fonction qui combine des charges (tonnage, volume, comparaison entre exercices…) doit en tenir compte : ne jamais additionner ni comparer directement les charges de deux exercices différents (un haltère contre une barre ou une machine), et ne jamais multiplier par deux une charge aux haltères.
- **État vérifié (version 1.30.1)** : aucun calcul actuel n'additionne des charges d'exercices différents. Moteur, records et dernières évolutions travaillent par exercice-variante (et par suivi) ; l'indice par groupe (§19.10) rapporte chaque exercice à sa propre première séance (Epley, base 100) puis fait la moyenne de ces indices, sans unité : noter le total des deux haltères ne le changerait pas (test 271) ; les séries par semaine comptent des séries, pas des charges ; le récapitulatif et les bilans ne comptent ni charge ni tonnage. Seul calcul mêlant deux poids : la charge réelle d'un exercice assisté (poids du corps − aide, §19.10), qui ne concerne pas les haltères.
- **Exercice aux haltères** : matériel « haltère » ou « haltères » de l'exercice, ou de sa variante quand son nom désigne un matériel (« Développé incliné — Haltères », « Oiseau — Haltères », §4.2.1) ; une seule définition, `perDumbbell` (`src/library/search.ts`). Bibliothèque : quatorze exercices-variantes (test 271).
- **Affichage « kg / haltère » partout** au lieu de « kg », sans rien changer aux valeurs enregistrées : un même exercice ne s'affiche jamais tantôt en « kg », tantôt en « kg / haltère ». Carte en séance (« 12 kg / haltère · 0/3 », cible « 3 × 9 à 12 kg / haltère », dernière fois), fiche (cibles de la salle et de la maison, dernière fois, record, titre du graphique « Charge (kg / haltère) », historique), records (fiche, « Record battu » du récapitulatif de fin), champ de saisie (« Poids (kg / haltère) », unité, confirmation d'un poids très différent, « Poids de départ (kg / haltère) »). Mise en forme (choix signalé à l'utilisateur) : dans la ligne de cible en grand, « / haltère » est en texte courant (17 px), d'un bloc, juste après la charge, et passe dessous quand la place manque : la cible elle-même reste sur une seule ligne (§5.3.2) ; « Dernière fois » peut passer sur deux lignes à 412 px (pastille dessous), jamais tronquée (test 163).
- **Version 1.30.2** : aussi le détail d'une séance passée (« 12 kg / haltère · 8 · 8 · 8 ») et sa correction (« Poids (kg / haltère) »), les lignes d'exercices du récapitulatif de fin, la séance prévue (cible « 3 × 8 à 14 kg / haltère », « / haltère » plus petit comme en séance), la liste de la bibliothèque et de l'ajout d'un exercice (dernier poids « 14 kg », « / haltère » dessous, pour laisser la place au nom), les bilans de la semaine et du mois et le texte du mail (progressions, records, séances rouges : « à 12 kg / haltère » ; à l'écran, « 12 kg / haltère » ne se coupe jamais), les dernières évolutions du bilan de progression, en forme courte (« 11,5 → 12,5 kg/haltère, 12 → 8 rép. ») ; quand le nom de l'exercice n'aurait plus 5 caractères, l'évolution passe sous le nom, alignée à droite, et le nom reste entier (choix signalé à l'utilisateur). Seul l'import de notes reste en « kg » (choix de l'utilisateur).

### 4.5. Type d'un exercice (précision validée, version 1.31.0)

- **À la création** (« + Nouvel exercice ») : « Type » en trois puces, sous les noms : **« Charge (kg) »** (par défaut), **« Poids du corps (répétitions) »**, **« Durée (secondes) »**, avec la plage par défaut du type, modifiable : 8 à 12 répétitions, 10 à 40 répétitions, 20 à 60 s (« Rép. min » / « Rép. max », « Durée min (s) » / « Durée max (s) ») ; changer de type remet la plage par défaut du nouveau type si elle n'avait pas été changée. Le matériel suit (choix signalé à l'utilisateur) : « poids du corps » pour les deux types sans charge s'il était resté sur « machine », et inversement. 3 séries par défaut (réglables ensuite dans « Modifier »). Une plage invalide est signalée, rien n'est créé.
- **Dans « Modifier »**, pour chaque variante : les mêmes trois puces remplacent les anciennes cases « Poids du corps » et « En secondes » ; « Exercice assisté » n'est proposé que pour le type à charge. **Type figé dès que la variante a un historique** (séance terminée ou en cours) : « Type : Durée (secondes) (déjà réalisé : non modifiable) », sans puces (jamais de bouton inactif, §17).
- Données inchangées : le type est le réglage `bodyweight` / `seconds` de la variante (§7.13) ; un exercice à charge n'enregistre aucun réglage s'il garde la plage par défaut.
- **Cible de départ** (`startReps`, réglage de la bibliothèque, version 1.31.0) : cible d'un exercice-variante jamais réalisé, au lieu de la borne basse (§5.3) ; ramenée dans la plage si celle-ci change, et gardée seulement si elle est dans la plage, au-dessus de la borne basse ; pas de champ dans « Modifier », qui la conserve. Seule la chaise en a une (3 × 45 s). La première séance faite à cette cible est standard (§7.11 G). Sauvegarde : entier positif, sinon refusée ; format `schemaVersion` 7 inchangé.

## 5. Démarrage et déroulement d'une séance

Le déroulement doit être aussi fluide que possible.

### 5.1. Démarrer une séance

Au démarrage :

- Créer une nouvelle séance avec un identifiant unique.
- Enregistrer la date et l'heure de début.
- Démarrer automatiquement le chronomètre global.
- Permettre l'ajout rapide d'exercices.
- Enregistrer automatiquement les modifications importantes.

### 5.2. Sélectionner un exercice

Depuis la bibliothèque ou la barre de recherche, sélectionner l'exercice souhaité.

Afficher immédiatement :

- L'image ou l'illustration.
- Le nom et la variante exacte.
- Le dernier poids utilisé.
- Les dernières répétitions réellement réalisées, série par série.
- Le statut couleur.
- La prochaine cible calculée par le moteur.

Les exercices récemment utilisés doivent être particulièrement faciles à retrouver : la liste d'ajout présente d'abord les favoris, puis les exercices déjà faits au lieu de la séance, du plus récent au plus ancien (§5.16).

Un même exercice-variante ne peut être ajouté qu'une seule fois par séance. S'il est déjà présent, l'application ouvre l'exercice existant au lieu d'en créer un second.

Les exercices de la séance sont affichés dans l'ordre où je les ai ajoutés, sauf ceux remis à plus tard, en fin de liste (§5.13).

### 5.3. Préparer l'exercice

Valeurs par défaut :

- 3 séries.
- Une cible comprise entre 8 et 12 répétitions par série.
- Le dernier poids utilisé, prérempli.
- La prochaine cible déterminée par le moteur de progression.

Lorsque le moteur recommande un changement de charge (§7.6, §7.8), afficher clairement « Poids supérieur » ou « Poids inférieur » et mettre en évidence le champ de poids pour que je saisisse la nouvelle charge. Le moteur n'indique jamais de valeur précise : c'est moi qui saisis le poids réellement disponible sur la machine ou en poids libres.

Pour un exercice jamais réalisé, demander uniquement le poids de départ ; la cible est 3×8. Exercice au poids du corps (§7.13) : rien à demander, la cible est le bas de sa plage (3×10 ; planche : 3 × 20 s), sans champ de poids, ou sa cible de départ quand la bibliothèque en donne une (la chaise : 3 × 45 s, §4.5).

Ne pas demander à l'utilisateur de remplir un formulaire pour déterminer la cible.

Le poids doit être modifiable facilement. Le nombre de séries et la cible peuvent être ajustés ponctuellement si nécessaire (voir §7.7 pour l'effet sur les validations).

**Protection contre les fautes de frappe :** si le poids saisi diffère de plus de 50 % du dernier poids utilisé sur cet exercice-variante (par exemple 520 au lieu de 52), demander une confirmation simple avant de l'enregistrer. Refuser un poids nul, négatif ou non numérique.

Prévoir une validation rapide de la préparation de l'exercice.

**Carte amenée à l'écran (version 1.57.0)** : un exercice ajouté (ou rouvert depuis la liste d'ajout) s'arrête sous l'en-tête fixe de la séance, à 8 px, comme l'exercice suivant ouvert au ressenti (§5.5) ; avant, son haut (vignette et nom) passait sous l'en-tête.

**Actions secondaires (précision validée, version 1.19.0)** : « Plus tard » (§5.13, version 1.29.0, quand il est proposé), « Ajuster séries et répétitions », « Voir la fiche de l'exercice » et « Retirer de la séance » sont dans un menu « ⋯ » en haut de la carte ouverte, jamais affichés en permanence sous le pouce. Retirer un exercice demande une confirmation (« Retirer cet exercice de la séance ? », « Oui, retirer » / « Non ») ; « Annuler » reste proposé quelques secondes après (§13). Même chose pour un bloc de cardio (« Corriger », « Retirer ») et pour un cardio prévu pas encore validé (« Plus tard » s'il est proposé, « Retirer », version 1.62.2, §5.9). Menu ouvert (version 1.48.0) : un appui hors du panneau ne fait que le fermer (fond transparent dessous, `.menu-backdrop`), il n'active jamais ce qui se trouve dessous ou à côté (la fiche d'un exercice de la carte suivante, par exemple) ; Échap le ferme aussi.

### 5.3.1. Repère de progression (précision validée)

Quand j'ajoute un exercice à la séance et que sa cible a changé depuis ma dernière séance sur cet exercice-variante, une courte mention s'affiche sous la ligne de cible (§5.3.2), en blanc et en gras (version 1.19.0 : plus d'encadré) :

- « ↑ +1 rép. » pour une hausse de répétitions recommandée par le moteur (« ↑ +2 rép. » si l'écart est de deux) ;
- « ↑ Poids supérieur » et « ↓ Poids inférieur » (« ↑ Moins d'aide » et « ↓ Plus d'aide » pour un exercice assisté, §7.12). Dans la carte de séance, tant que la charge n'a pas été changée, la mention donne aussi la cible qui suivra : « ↑ Poids supérieur → 3 × 8 ».

Pas de repère quand la cible ne change pas (palier conservé, exercice jamais réalisé, nouvelle cible déjà faite à la séance précédente). Le repère disparaît si je saisis une autre charge ou une autre cible : ce n'est plus la progression recommandée (une charge changée sans recommandation affiche à la place « ↓ Nouvelle charge : séance de départ », version 1.42.0, §5.3.2). Même repère sur la fiche de l'exercice, sous « Prochaine cible ». Il est dérivé de la recommandation du moteur et de la dernière performance réelle, sans règle nouvelle. Pas de vert, d'orange ni de rouge : ces couleurs sont réservées aux statuts (§8).

### 5.3.2. Dernière fois / Prochaine cible (précision validée)

Sur la fiche d'un exercice et en haut de sa carte dans l'écran de séance (au-dessus du champ de poids), le bloc est séparé en deux zones, avec un fin séparateur entre elles :

- **Dernière fois** : zone secondaire. Libellé et texte gris clair, en plus petit : poids · répétitions · date courte numérique (« 15/10 ») · pastille de statut. **Jamais tronquée** (version 1.19.0) : sur un écran étroit ou avec un texte agrandi, la ligne passe à la ligne entre deux éléments, chaque élément restant entier. Pour un exercice jamais réalisé : « jamais réalisé ». La pastille de statut reste avec la date, dans le même bloc insécable (version 1.57.0 : avant, à 360 px, elle passait seule à la ligne).
- **Record** (fiche seulement, §19.9) : sous « Dernière fois », une ligne « 👑 Record : 3 × 9 à 20 kg (16 oct.) », couronne dorée.
- **Prochaine cible** : zone principale. Libellé visible, puis **une seule ligne de cible**, en grand et en gras, dans la couleur du groupe de l'exercice (§3.2), **avec la charge** : « 3 × 9 à 12 kg », « 3 × 9 avec 25 kg d'aide ». Dans la carte de séance, cette ligne suit la charge et la cible réellement saisies (elle remplace l'ancienne ligne « Cible : 3 × 9 », supprimée) ; sur la fiche, c'est la cible recommandée, sans charge quand le moteur recommande d'en changer (« 3 × 8 »). Sous la cible, une courte mention :
  - quand la cible change : le repère de progression (§5.3.1) ;
  - quand la cible est identique à la dernière fois : une mention discrète « = Même cible : consolide » ;
  - pour un exercice jamais réalisé : « Poids de départ à saisir » (« Première fois » au poids du corps, §7.13) ;
  - au poids du corps, au plafond de la plage : « = Plafond atteint » (§7.13).
  - en secondes (planche, §7.13) : la cible et la dernière fois sont en secondes (« 3 × 25 s », « 20 s · 20 s · 20 s »), le repère aussi (« ↑ +5 s », « ↓ −5 s »).
- Pendant la séance, si je saisis une autre cible que celle recommandée, le repère disparaît (§5.3.1) et aucune mention ne le remplace : ce n'est plus la progression recommandée.
- **Séance de départ (précision validée, version 1.42.0)** : si je saisis une autre charge que celle du palier **sans que le moteur recommande ce changement** (§7.11 B : nouveau palier, la séance ne valide rien), le repère est remplacé par une mention dans le même style (blanc, gras) : « ↓ Nouvelle charge : séance de départ » pour une charge plus légère, « ↑ Nouvelle charge : séance de départ » pour une plus lourde, « Nouvelle aide : séance de départ » (sans flèche) pour un exercice assisté. Rien pour une charge recommandée et suivie (« ↑ Poids supérieur » puis une charge plus lourde), ni tant que la charge n'est pas saisie. Carte en séance seulement (`freshLoadHint`, `src/ui/TargetSummary.tsx`) ; sur la fiche, la ligne de cette séance dans l'historique porte « · séance de départ » (§3.5). Pas d'autre message.
- **Série de rouges en cours (précision validée, version 1.42.0)** : sur la fiche seulement, sous la ligne « Record » (sous « Dernière fois » sans record), une ligne grise de 15 px « Série en cours : 2 séances rouges » à partir de 2 rouges (compteur du moteur, §7.8, séances « Mal » neutres comprises), dans le bloc de la salle comme dans celui de la maison ; masquée quand une baisse est recommandée (« ↓ Poids inférieur », « ↓ Plus d'aide », « ↓ −1 rép. », choix signalé à l'utilisateur pour les deux derniers). Jamais à côté de la pastille de statut (§8).
- **Nombre de séries (version 1.49.0)** : sous la prochaine cible, la proposition « Tu fais souvent 2 séries : passer à 2 ? » quand l'exercice a été fait 3 séances de suite avec moins de séries que son standard (§5.17), sur la fiche et sur la carte en séance.
- Pas de vert, d'orange ni de rouge en dehors de la pastille de statut.

### 5.4. Enregistrer les séries

Afficher directement les séries prévues et préremplir les répétitions avec la cible actuelle.

Exemple pour une cible de 9 :

- Série 1 : 9 répétitions.
- Série 2 : 9 répétitions.
- Série 3 : 9 répétitions.

Permettre de corriger rapidement le nombre de répétitions réellement effectuées avec des boutons `+` et `−` ou un contrôle équivalent.

**Je ne dépasse jamais la cible fixée.** Le nombre de répétitions d'une série ne peut donc pas dépasser la cible de l'exercice : le bouton `+` est bloqué à la valeur cible. Il n'y a pas de cas « au-dessus de la cible » à gérer.

Les répétitions réellement réalisées doivent être enregistrées. Ne jamais remplacer les performances réelles par les valeurs théoriques prévues.

Ne pas imposer de ressenti individuel pour chaque série.

Permettre de corriger facilement une série enregistrée par erreur.

**Séries à venir (version 1.57.0)** : sans fond, un contour discret, texte gris clair à au moins 4,5:1 (lisible en plein soleil) ; avant, la ligne entière à 55 % d'opacité (2,7:1, mesuré). Pas des éléments tactiles : 40 px de haut (56 avant) ; à 360 × 800 px, « Valider les 3 séries » d'un exercice aux haltères (« Dernière fois » sur deux lignes) passait sinon sous la barre du pouce (test 245).

**Valider les 3 séries (précision validée, version 1.23.0)** : tant qu'aucune série n'est enregistrée et que la série en cours est préremplie à la cible (− / + non touchés), un bouton secondaire « Valider les 3 séries » (« les 4 séries »… selon le nombre prévu), sous les séries, les enregistre toutes à la cible en un appui ; il ne reste que le ressenti. « Annuler » le défait quelques secondes (§13). La validation série par série reste possible. Proposé dans toute séance, prévue ou libre (choix signalé à l'utilisateur).

### 5.5. Ressenti global de l'exercice

À la fin de l'exercice, proposer une seule évaluation globale sur cinq niveaux :

- Très mal passé.
- Mal passé.
- Moyen.
- Bien passé.
- Très bien passé.

Cette évaluation porte sur l'ensemble de l'exercice, pas sur une série individuelle.

Elle doit être rapide à sélectionner et enregistrée avec les performances.

Ne pas ajouter de commentaire obligatoire, de justification écrite ou de questionnaire supplémentaire.

Le ressenti global contribue au calcul du statut (§7.4), mais ne suffit jamais à lui seul pour valider une augmentation.

Si aucun ressenti n'est sélectionné, il est enregistré comme « inconnu » (voir §7.4).

**Précisions validées :**

- Un ressenti sélectionné peut être remplacé par un autre niveau, mais jamais effacé : un nouvel appui sur le niveau déjà sélectionné ne change rien.
- Un ressenti « inconnu » rend la performance orange et remet le compteur de validations à 0. Pour éviter un oubli, la confirmation de fin de séance (§5.6) liste les exercices ayant au moins une série enregistrée mais sans ressenti, et permet de choisir le ressenti de chacun directement dans cette confirmation. L'utilisateur peut ensuite terminer la séance, que les ressentis aient été complétés ou non.
- **Ressenti à l'écran (précision validée, version 1.57.0)** : dès que la dernière série est enregistrée (une par une, ou « Valider les 3 séries »), la carte défile doucement jusqu'au ressenti, posé au-dessus de la barre du pouce et du message « Séries enregistrées · Annuler » (marge de 152 px, et la page de la séance garde 160 px de marge en bas, pour le dernier exercice aussi). Constat de l'utilisateur du 20 novembre 2026, à 360 px : le ressenti restait sous la ligne de flottaison, parfois caché par le message ; il fallait toucher à côté pour le faire disparaître, ou faire défiler.
- **Exercice suivant (précision validée, version 1.23.1)** : quand le premier ressenti est donné à un exercice dont toutes les séries sont faites, l'exercice suivant non terminé (séries incomplètes ou ressenti manquant) s'ouvre, dans l'ordre de la séance, en reprenant au début après le dernier (choix signalé à l'utilisateur), et il est amené sous l'en-tête par un défilement doux. Si tous sont terminés, rien ne s'ouvre : l'exercice reste ouvert. « Plus tard » (§5.13) ouvre aussi l'élément suivant non terminé. Changer ensuite un ressenti déjà donné, ou donner un ressenti avant la dernière série, ne déplace rien. Séances prévues et libres. Séance prévue (version 1.23.2) : l'ordre est celui du plan, cardio compris ; un cardio prévu pas encore validé compte comme non terminé : il « s'ouvre » à son tour (aucune carte d'exercice ouverte, son « Valider » en bouton principal), et le valider alors ouvre l'élément suivant non terminé. Un cardio prévu validé alors qu'un autre élément est ouvert ne déplace rien (choix signalé à l'utilisateur).
- Boutons de ressenti (version 1.19.0) : 48 px de haut au moins, 8 px d'écart, libellé sur une seule ligne (deux rangées si l'écran est étroit). Dans la confirmation de fin, tant qu'un ressenti manque, ses cinq boutons sont l'action principale (bleus) ; une fois un niveau choisi, seul celui-ci reste bleu.

### 5.6. Terminer une séance

Prévoir une action claire pour terminer la séance.

**Confirmation en volet (précision validée, version 1.19.0)** : « Terminer la séance » ouvre un volet fixé en bas de l'écran, toujours visible sans défiler, sur un fond assombri : « Terminer la séance ? », les ressentis manquants (§5.5 ; « Ressenti manquant (1) : … » en texte neutre et gras, plus en orange, réservé aux statuts, version 1.57.0), à la maison la durée retenue (« Durée : 14 min », « Modifier », version 1.61.0, §5.18), au-delà de 3 h à la salle ou de 90 min à la maison la durée à vérifier (« Durée à vérifier : 40 min (jusqu’à ta dernière saisie, 7 h 40), 5 h 00 depuis le début », « Modifier », version 1.62.0, §5.19), le cardio non validé, puis « Oui, terminer » (bouton principal, bleu) ou, s'il manque encore un ressenti, « Terminer sans compléter » (bouton secondaire) ; « Non, continuer la séance » (ou le fond, ou Échap) referme le volet.

À la fin :

- Arrêter le chronomètre global.
- Enregistrer l'heure de fin et la durée totale.
- Conserver tous les exercices, séries, répétitions, charges et ressentis.
- Mettre à jour le profil global de progression.
- Recalculer les recommandations futures.
- Afficher un récapitulatif simple.

**Exercices sans série (précision validée, version 1.28.0).** À la fin de la séance, les exercices auxquels aucune série n'a été enregistrée sont **toujours** retirés de la séance terminée : ils n'entrent pas dans l'historique et n'ont aucun effet sur le moteur. Le récapitulatif l'indique (« Exercice sans série retiré : Presse à cuisses »), sans « Annuler ». Un exercice sans aucune série resté dans une séance terminée (rétabli par une version antérieure) ne compte jamais : ni moteur (§7.11 F), ni récapitulatif (§19.6), ni bilans (§19.7). Une performance partielle importée (poids sans répétitions, §7.11 H) n'a aucune série : depuis la version 1.45.0, elle compte 0 série au score du récapitulatif et aux bâtons des bilans (§19.6), comme dans le graphique « Séries par semaine » (case verte, sans nombre) ; elle compte toujours pour « hier » / « aujourd'hui », dans la colonne « Séances » du tableau des bilans et le mail (« Dos : 0 série (1 séance) », §19.7) et pour la veille de la séance pour compléter la semaine (§5.15) (choix signalé à l'utilisateur).

La séance doit être enregistrée avant de demander un éventuel nom personnalisé.

Proposer un nom généré automatiquement (§5.14, version 1.32.0), par exemple :

`Salle · Pectoraux · Triceps · Jambes`

Le nom doit pouvoir être modifié facilement, par exemple en « Haut du corps » ou « Pectoraux et dos ».

L'utilisateur doit pouvoir conserver le nom par défaut en une action. Le nommage ne doit jamais entraîner la perte d'une séance. Le récapitulatif se termine par un bouton « Retour à l'accueil » (version 1.19.0), qui garde le nom saisi.

### 5.7. Cardio (précision validée)

Version minimale : le cardio est un simple enregistrement dans la séance.

**Saisie**

- Dans une séance, en plus des exercices de musculation, un bloc de cardio peut être ajouté à tout moment (début, milieu, fin). Une séance peut en contenir plusieurs, affichés dans l'ordre d'ajout.
- Machines proposées par défaut : Tapis de marche, Rameur, Vélo elliptique, Vélo (vélo classique, sans inclinaison), Autre. La liste est modifiable dans les réglages (ajouter, renommer, retirer, indiquer si la machine se règle en inclinaison et si elle compte pour les jambes : case « Compte pour les jambes », version 1.41.0, cochée par défaut et pour toute machine ajoutée, décochée pour le rameur, §19.6). Un bloc enregistré garde le nom de sa machine : renommer ou retirer une machine ne modifie pas l'historique. Une machine ajoutée à la liste par défaut après une première installation (comme « Vélo ») est ajoutée une seule fois à une liste déjà enregistrée, avant « Autre », sans doublon de nom et sans recréer une machine que l'utilisateur a retirée ensuite.
- Tapis de marche uniquement : inclinaison en trois niveaux, Neutre, Moyenne ou Haute, avec trois boutons (Neutre par défaut). Aucune valeur en pourcentage.
- Durée en minutes entières (1 à 600), seule donnée obligatoire. Distance en km facultative.
- Saisie en quelques secondes : machine (la première de la liste est présélectionnée), inclinaison si tapis, durée, « Valider ». Un bloc peut être corrigé ou retiré depuis son menu « ⋯ » ; le retrait est toujours confirmé, et annulable quelques secondes pendant la séance.
- Bloc rempli mais pas validé au moment de « Terminer la séance » (précision validée) : la confirmation l'affiche (« Cardio non validé : Vélo elliptique · 11 min ») et le bouton devient « Enregistrer le cardio et terminer » ; une saisie invalide bloque la fin avec un message (« Non, continuer la séance » pour la corriger ou l'annuler). Un formulaire ouvert mais vide ne change rien.

**Règles**

- Ni progression, ni couleur, ni ressenti, ni calories. Aucun effet sur le moteur (§7) : profil, statuts et recommandations sont identiques avec ou sans cardio.
- Le cardio n'entre dans aucun groupe musculaire du récapitulatif hebdomadaire, sauf les jambes : 3 séries à partir de 45 min dans la semaine (versions 1.41.0 et 1.45.0, §19.6) ; l'en-tête affiche le total de la semaine (§19.6).
- Une séance ne contenant que du cardio est une séance comme une autre : elle est enregistrée à la fin et compte dans l'en-tête du récapitulatif.
- Réutiliser une séance (§10) ne reprend que ses exercices, pas son cardio.

**Affichage** : la séance en cours, le récapitulatif de fin de séance, l'historique (liste : « 2 ex. · 20 min cardio ») et le détail d'une séance passée affichent les blocs : machine, inclinaison, durée et distance éventuelle (« Tapis de marche · inclinaison haute · 20 min »). Récapitulatif par machine : écran « Cardio » de l'onglet Progrès (§19.12, version 1.43.0).

**Import de notes** : une ligne avec une durée en minutes est un bloc de cardio (« Tapis 15 min », « Tapis incliné 20 min », « Marche inclinée haute 20min », « Rameur 10 min », « Elliptique 15 min », « Vélo elliptique 20 min ») ; la machine peut aussi être sur la ligne précédente. La machine est reconnue d'après la liste des réglages et des noms usuels (« tapis » et « marche » → tapis ; « vélo » seul → Vélo, le vélo classique ; « elliptique » ou « vélo elliptique » → Vélo elliptique). « Tapis » ou « marche » sans précision : inclinaison Neutre. « Incliné » ou « inclinée » sans niveau : l'aperçu demande de choisir Moyenne ou Haute (import bloqué jusque-là). Une machine non reconnue est à choisir dans l'aperçu (ou le bloc est exclu), jamais devinée. Un JSON simple peut contenir une liste `cardio` (`machine`, `minutes`, `inclinaison`, `distanceKm`).

**Données** : les blocs sont inclus dans l'export et l'import JSON (format `schemaVersion` 3, puis 4 avec les activités habituelles, §19.8) ; une sauvegarde au format 2 est migrée sans perte. Une installation existante n'a aucune migration de base à subir : ses séances, sans cardio, restent intactes, et la liste de machines par défaut s'applique. Deux séances qui ne diffèrent que par leur cardio ne sont pas des doublons (§11.9).

### 5.8. Mode salle (précision validée, version 1.20.0)

Pendant la saisie d'une séance (écran de séance, ajout d'un exercice), l'écran est plein et la barre d'onglets masquée :

- En haut, l'en-tête collant (flèche « ‹ », nom de la séance, chronomètre, « Enregistré » ; au-delà d'une heure, « Enregistré » passe sur la ligne du nom, pour que le chronomètre « 3:30:00 » ne le chevauche pas à 360 px avec le texte à 115 % ni à 320 px, version 1.62.1 ; sous une heure, inchangé), puis la liste compacte des exercices : nom, charge et séries faites (« 30 kg · 0/3 »), avec la couronne d'un nouveau record ; un seul exercice ouvert à la fois, comme avant. Les blocs de cardio suivent.
- En bas, une barre fixe dans la zone du pouce, au-dessus de la zone système : « + Exercice » (bouton principal, un peu plus large), « + Cardio » (ouvre le formulaire et l'amène à l'écran), « Terminer » (ouvre le volet de fin, §5.6). Libellés en 15 px sur une ligne, même à 360 px avec le texte agrandi.
- La flèche « ‹ » ramène à l'onglet Séance sans terminer la séance, qui reste enregistrée et se reprend en un appui (« Reprendre la séance »), sur l'exercice qui était ouvert.
- Menu « ⋯ » de l'en-tête, à côté du chronomètre (à la maison aussi depuis la version 1.61.0, §5.18) : « Passer à la salle » ou « Passer à la maison » (§5.10, version 1.30.0 ; ni séance prévue, ni séance complétée), puis « Annuler la séance » (§5.11, version 1.27.0), « Annuler les ajouts » pour une séance complétée (§5.12).

### 5.9. Séance prévue (précision validée, versions 1.23.0 et 1.23.2)

But : préparer la prochaine séance au calme pour passer moins de temps sur le téléphone à la salle.

**Préparation** (`#/seance-prevue`, onglet Séance, barre d'onglets visible)

- **Une séance prévue par lieu au plus** (version 1.68.0, voir « Deux séances prévues » ; une seule à la fois avant). Sur l'accueil sans plan : bouton secondaire « Préparer ma prochaine séance » sous « Démarrer une séance » (version 1.40.0, §3.7). Avec un plan : carte « Ma séance prévue » (exercices et cardio dans l'ordre du plan, « · » entre chacun), qui ouvre la préparation (version 1.40.0) ; toute la carte ouvre la préparation, sans lien vers les fiches (version 1.48.1 : les liens de la version 1.48.0 retirés, choix de l'utilisateur ; la fiche s'ouvre depuis la préparation). Pendant une séance en cours, l'accueil n'affiche que « Reprendre la séance » (le plan n'est ni affiché ni modifiable).
- « + Exercice » ouvre le même écran d'ajout qu'en séance (recherche, récents, puces de filtre, prises regroupées) ; un exercice déjà prévu est marqué « déjà prévu » et n'est pas ajouté deux fois ; un exercice jamais réalisé demande son poids de départ (seule saisie). Un exercice créé depuis cet écran est ajouté au plan.
- Une carte par exercice, à la couleur de son groupe : vignette et nom (un appui ouvre la fiche, version 1.48.0, voir « Fiche depuis la séance prévue »), puis la charge et la cible que le moteur donne à l'instant, avec la même mention que la carte en séance (« 3 × 9 à 30 kg », « ↑ +1 rép. », « ↑ Poids supérieur → 3 × 8 », « = Même cible : consolide » ; « Jamais réalisé : poids de départ ») ; cible en 22 px (vue d'ensemble). Rien n'est saisi : le plan ne fige ni charge ni cible.
- **Un seul ordre pour tout le plan (version 1.23.2)** : musculation et cardio mêlés, chaque élément (carte d'exercice ou bloc de cardio « Cardio · Tapis de marche · 15 min ») avec ses « ↑ » / « ↓ » pour réordonner (pas de « ↑ » sur le premier ni de « ↓ » sur le dernier) ; un cardio ajouté en dernier peut ainsi remonter en tête. Menu « ⋯ » d'un exercice : « Voir la fiche de l'exercice », « Retirer de la séance prévue ». « + Cardio » : même formulaire qu'en séance, bloc ajouté à la fin ; cardio prévu corrigé (il garde sa place) ou retiré par son menu. « Supprimer la séance prévue », avec confirmation.
- Chaque modification est enregistrée aussitôt (méta `plan` de la base) ; un plan vidé est supprimé.
- **Fiche depuis la séance prévue (précision validée, versions 1.48.0 et 1.48.1)** : dans le détail d'une séance prévue (préparation, et séance pour compléter la semaine, §5.15), un appui sur la vignette ou le nom d'un exercice ouvre sa fiche (`SheetLink`, `src/ui/SheetLink.tsx`). Pas sur la carte « Ma séance prévue » de l'accueil, qui reste un seul bouton vers la préparation (version 1.48.1 ; en version 1.48.0, chaque nom y était un lien, retiré à la demande de l'utilisateur : la demande portait sur le détail, et la carte avait changé d'allure). Zone d'appui limitée à la vignette et au nom (pas le reste de la ligne), 48 px de haut, à 8 px au moins du menu « ⋯ » ; les autres appuis de la carte (cible, « ↑ » / « ↓ », menu, cardio) ne changent pas et n'ouvrent jamais la fiche. « Voir la fiche de l'exercice » reste dans le menu. Le retour (bouton ou geste d'Android, flèche « ‹ » de la fiche) ramène exactement où l'on était (§3.4, version 1.48.0) : même position de défilement, ordre et cible (enregistrés), cardio en cours d'ajout ou de correction avec sa saisie, confirmation de suppression ouverte ; rouverte autrement, la préparation est neuve, en haut. Pendant la séance à la salle (§5.8), rien ne change : la carte de l'exercice a déjà « Voir la fiche de l'exercice » dans son menu.

**À la salle**

- Avec un plan, le bouton principal devient « Démarrer la séance prévue » (1 appui) ; « Séance libre » reste en secondaire (bouton plein largeur, sous le bouton principal).
- La séance s'ouvre en mode salle (§5.8) avec les éléments du plan dans son ordre, cardio compris (un cardio placé en premier apparaît en premier), les exercices déjà remplis : charge et cible **recalculées par le moteur au démarrage** (une séance faite entre-temps compte), séries préremplies. Un exercice supprimé ou archivé depuis la préparation est ignoré. Le premier élément à faire est ouvert (un cardio prévu en tête : lui, aucune carte d'exercice ; un exercice reste ouvert une fois ses séries validées, le ressenti étant encore à choisir) ; le ressenti, ou la validation du cardio prévu ouvert, ouvre ensuite l'élément suivant (§5.5). Ce qui est ajouté en séance vient après le plan (exercices dans l'ordre d'ajout, puis cardio).
- Tout se change comme dans une séance normale : charge, cible, retirer, ajouter (« + Exercice », une autre prise comprise). Les exercices se font dans l'ordre voulu (un appui ouvre n'importe quelle carte) ; leur ordre d'affichage reste celui du plan (§5.2 : pas de flèches de réordonnancement en séance ; seul « Plus tard » envoie un élément en fin de liste, sans modifier le plan, §5.13). Changer de variante : ajouter l'autre variante et laisser ou retirer celle du plan.
- Cardio prévu : une ligne « Prévu · Tapis de marche · 15 min » à sa place dans l'ordre, avec « Valider », qui l'enregistre en un appui (même identifiant), et un menu « ⋯ » avec « Plus tard » quand un autre élément reste à faire (§5.13), puis toujours « Retirer » (précision validée, version 1.62.2) ; validé, il reste à sa place (« Cardio · … »), « Corriger » ensuite dans son menu ; retiré une fois validé, il redevient « prévu ».
- **Retirer un cardio prévu (précision validée, version 1.62.2)** : pas encore validé, « Retirer » dans son menu « ⋯ », confirmé (« Retirer ce cardio prévu de la séance ? », « Oui, retirer » / « Non ») puis annulable quelques secondes (« Cardio retiré · Annuler », §13) : le même geste et le même nombre d'appuis (« ⋯ », « Retirer », « Oui, retirer ») que pour un exercice prévu ouvert ; proposé même quand il est le dernier élément à faire. Retiré, il n'est plus affiché, ni « plus tard », ni relevé dans le volet de fin (comme un exercice prévu retiré, choix signalé à l'utilisateur), ni enregistré ; le plan enregistré n'est pas modifié, seule l'origine de la séance (`fromPlan.cardio` et `fromPlan.order`) le perd (`removePlannedCardio`, `src/plan/model.ts` ; format `schemaVersion` 7 inchangé). Constat à la salle du 22 décembre 2026 : jusqu'à la version 1.62.1, le menu n'avait que « Plus tard », et pas de menu du tout pour le dernier élément à faire ; le cardio prévu restait affiché jusqu'à la fin. Un cardio ajouté en séance se retire comme avant (« Corriger », « Retirer »).
- Fin : les exercices prévus sans aucune série ne sont pas enregistrés (§5.6) et le cardio prévu non validé non plus. Le volet de fin les signale sans bloquer : « 2 exercices prévus non faits (Leg extension, Curl biceps haltères) : pas enregistrés. » (« · 1 cardio prévu non fait »).

**Durée de vie**

- Le plan reste proposé jusqu'à ce qu'il soit réalisé, quel que soit le délai. Il est consommé quand la séance démarrée à partir de lui (`fromPlan.planId`) est terminée avec au moins une série ou un cardio ; une séance prévue terminée sans rien de fait le laisse en place (choix signalé à l'utilisateur). Une séance libre ne le touche pas.
- Le plan consommé est retiré de la base (il ne revient pas si la séance est ensuite supprimée de l'historique).
- Données (version 1.23.2) : `SessionPlan` (`id`, `createdAt`, `updatedAt`, `items`) dans la méta `plan`, `items` étant la liste ordonnée des éléments, `{ kind: 'exercise', variantId, startWeightKg? }` ou `{ kind: 'cardio', block }`. La séance démarrée garde `fromPlan` (`planId`, `variantIds`, `cardio` prévu, et `order` : l'ordre prévu, `{ kind: 'exercise', variantId }` ou `{ kind: 'cardio', id }` ; absent d'une séance démarrée avant la version 1.23.2 : exercices puis cardio).
- **Migration (précision validée, version 1.23.2)** : un plan enregistré au format des versions 1.23.0 et 1.23.1 (`exercises` puis `cardio`, deux listes) est lu sans perte ni modification : mêmes identifiant, dates, exercices, poids de départ et blocs, le cardio placé après la musculation (là où il était affiché). La base n'est pas réécrite à la lecture : le plan n'est enregistré au nouveau format qu'à sa prochaine modification (test 246).
- Export et import (§11.10) : champ `plan` de la sauvegarde, format `schemaVersion` 5 (6 depuis la version 1.26.0, 7 depuis la version 1.28.0 ; une sauvegarde au format 4 des versions 1.23.0 et 1.23.1 est acceptée et son plan converti de la même façon ; champ absent d'une sauvegarde antérieure = aucun plan) ; en fusion, le plan de l'appareil est gardé (écart signalé), sinon celui de la sauvegarde est repris s'il n'a pas été réalisé ; un remplacement global le remplace. Aucun effet sur le moteur.
- **Salle ou maison (précision validée, version 1.63.0)** : en haut de la préparation, deux puces « Salle » / « Maison » (groupe « Lieu de la séance prévue »), **Salle par défaut**. Le lieu est celui du plan (champ facultatif `location: 'maison'` de `SessionPlan`, absent = salle ; format `schemaVersion` 7 inchangé, un autre lieu est refusé) ; choisi sur une préparation encore vide, il est gardé le temps de l'ouverture de l'appli et enregistré avec le premier élément (un plan vide n'est pas enregistré). Il commande les récents de l'écran d'ajout (§5.16), la charge et la cible affichées (suivi de ce lieu, §7.14), le poids de départ demandé et le lieu de la séance démarrée ; changer de lieu ne reprend pas les poids de départ saisis pour l'autre lieu. Un exercice jamais fait à ce lieu est marqué « Jamais fait à la maison : poids de départ à saisir au démarrage » (« … à la salle ») : au démarrage, il est **gardé**, charge vide et « Poids de départ à saisir », cible au bas de la plage, comme après « Passer à la maison » (§5.10) ; jusqu'à la version 1.62.3, un exercice sans charge connue était ignoré sans rien dire au démarrage. Accueil : « Démarrer la séance prévue » porte son lieu et ses groupes sur sa seconde ligne (version 1.68.1 ; « à la maison » seulement avant), la carte s'appelle « Ma séance prévue à la maison ». Le lieu ne se change pas en séance (version 1.30.0) : il se change dans la préparation. De la version 1.26.0 à la version 1.62.3, la séance prévue était toujours à la salle. La séance pour compléter la semaine (§5.15) reste à la salle.

- **Deux séances prévues, une par lieu (précision validée, version 1.68.0)** : une à la salle et une à la maison au plus, préparées, modifiées, démarrées et consommées séparément (cas d'usage : la veille, la séance à la maison du matin et celle à la salle du midi).
  - **Préparer** : « Préparer ma prochaine séance » reste sur l'accueil tant qu'il n'y en a pas deux ; avec une séance prévue, il ouvre l'autre lieu, encore libre (choix signalé à l'utilisateur). L'adresse donne alors le lieu (`#/seance-prevue/salle`, `#/seance-prevue/maison`, gardé au rechargement) et les puces « Salle » / « Maison » **ouvrent la séance prévue de ce lieu** (existante : elle se modifie, jamais de doublon ; sinon vide), sans rien déplacer. Une seule séance prévue ouverte depuis sa carte (`#/seance-prevue`) : les puces changent son lieu, comme avant.
  - **Accueil, à deux** : à la place de « Démarrer la séance prévue », deux boutons principaux côte à côte, même hauteur, 8 px entre eux, « Démarrer · Maison » puis « Démarrer · Salle » (17 px, gras), chacun avec le titre de sa séance dessous (13 px, deux lignes au plus) ; 1 appui chacun, **quels que soient l'heure et le lieu choisi**, qui ne sert plus qu'à la séance libre et au programme. Titre : ses groupes principaux d'après les séries prévues, 3 au plus, comme le nom qu'aura la séance (« Pectoraux · Triceps · Jambes », « Cardio » sans musculation ; `planTitle`, `src/session/title.ts`, choix signalé). Deux cartes, « Ma séance prévue à la maison » et « Ma séance prévue à la salle ». Les séances du programme passent après (§5.20) : choisie par sa puce, l'une d'elles reprend le bouton unique.
  - **Avec une seule (précision validée, version 1.68.1)** : bouton unique, proposé pour son lieu, « Démarrer la séance prévue » avec dessous son lieu et ses groupes (« Salle · Pectoraux · Triceps », même style que les boutons doubles) ; carte « Ma séance prévue à la salle » ou « Ma séance prévue à la maison » ; « Préparer ma prochaine séance » pour l'autre lieu. En version 1.68.0, à la salle, ni le bouton ni la carte n'indiquaient le lieu.
  - **Consommée seule** : une séance terminée ne retire que la séance prévue dont elle vient. « En faire ma séance prévue » (§5.15) ne remplace que celle de la salle.
  - **Données** : une seule séance prévue reste dans la méta `plan`, quel que soit son lieu (base et sauvegarde identiques à avant) ; à deux, `plan` est celle de la salle et `homePlan` celle de la maison (méta, et champ facultatif de la sauvegarde, format `schemaVersion` 7 inchangé ; refusé s'il n'est pas à la maison ou sans séance prévue à la salle). Une ancienne sauvegarde est lue telle quelle. Import en fusion lieu par lieu : celle de l'appareil est gardée, celle d'un lieu libre est ajoutée. Export pour le coach : `seances_prevues` (§19.13). Calcul pur `src/plan/plans.ts` (`putPlan`, `currentPlans`, `readPlans`, `storedPlans`, `mergePlans`).

### 5.10. Salle ou maison (précision validée, version 1.26.0)

But : faire de temps en temps une séance à la maison (haltères légers, abdos) sans fausser la progression de la salle.

- **Choix du lieu** : pour une séance libre, et dans la préparation de la séance prévue (version 1.63.0, §5.9). Sous « Démarrer une séance » (ou sous « Séance libre » quand une séance est prévue), deux puces « Salle » / « Maison » (groupe « Lieu de la séance libre ») ; **lieu proposé selon l'heure (précision validée, version 1.67.1)** : **Maison avant 10 h, Salle à partir de 10 h** (heure locale, 9 h 59 : Maison, 10 h 00 : Salle), évalué à chaque ouverture de l'accueil, jamais mémorisé (`defaultHome`, `src/session/defaultPlace.ts`) ; un appui sur l'autre puce change le lieu. L'accueil resté ouvert au passage de 10 h garde le lieu proposé à son ouverture (choix signalé à l'utilisateur). But : les séances à la maison du matin et à la salle du midi à 1 appui, séance prévue comprise (depuis la version 1.65.0, une séance prévue à la maison n'est proposée que « Maison » choisi). De la version 1.26.0 à la version 1.67.0 : toujours Salle par défaut. Le bouton suit le lieu choisi : « Démarrer une séance à la maison » (« Séance libre à la maison »), « Démarrer une séance ». La préparation de la séance prévue garde Salle par défaut pour un plan vide (§5.9).
- **Séance à la maison** : mode salle comme d'habitude (§5.8), **chronométrée comme à la salle depuis la version 1.61.0** (§5.18) : l'en-tête affiche le chronomètre, le titre commence par « Maison » (« Reprendre la séance · à la maison » sur l'accueil) ; de la version 1.26.0 à la version 1.60.0, « À la maison » à la place du chronomètre, sans aucune durée. Pas d'heures au récapitulatif de fin, dans l'historique ou le détail ; sa durée retenue (§5.18) au récapitulatif de fin (« à la maison · 14 min ») et dans son champ du détail. La proposition de terminer une séance oubliée (plus de 4 heures, §6) est gardée.
- **Ajout d'un exercice** : rien n'est masqué ; « Récents » ne compte que les séances à la maison (version 1.49.0, §5.16 ; avant, ceux de la maison d'abord, puis ceux de la salle) ; charge et statut affichés : ceux du suivi de la maison.
- **Deux suivis pour un exercice à charge** (§7.14) : à la maison, il a sa propre progression (palier, compteurs, records), distincte de la salle ; au poids du corps et en secondes (§7.13), **un seul suivi**, quel que soit le lieu.
- **Lieu d'une séance en cours (précision validée, version 1.30.0)** : « Maison » touché par erreur à la salle, ou l'inverse. Menu « ⋯ » de l'en-tête (§5.8) : « Passer à la salle » ou « Passer à la maison », premier choix du menu.
  - **Confirmation seulement si des séries ou du cardio sont déjà validés**, en volet fixé en bas (« Passer à la maison ? ») : « 4 séries déjà faites resteront telles quelles. » (« 1 série déjà faite restera telle quelle. », « 1 cardio déjà fait restera tel quel. », « 4 séries et 1 cardio déjà faits resteront tels quels. ») ; « Oui, passer à la maison » est le bouton principal, « Non, rester à la salle » le referme (choix signalé à l'utilisateur, l'action étant réversible). Sans rien de validé, le changement est immédiat.
  - **Exercices sans série validée** : charge et cible recalculées avec le suivi du nouveau lieu, comme au démarrage d'une séance prévue (§5.9 ; séries par défaut aussi, une charge ou une cible saisies à la main sont remplacées). **Jamais réalisé dans ce suivi (précision validée, version 1.30.1)** : la charge de l'autre lieu n'est jamais reprise (22 kg à la salle n'existe pas à la maison) ; le champ de poids est vidé et mis en évidence, « Poids de départ à saisir », cible au bas de la plage (« 3 × 8 »), comme pour tout exercice jamais réalisé ; aucune série ni « Valider les 3 séries » avant la saisie ; quitter le champ vide ne signale rien. Resté sans série, il est retiré à la fin (§5.6). Données : charge 0 pendant la séance (`needsStartWeight`), acceptée dans une sauvegarde pour un exercice sans série d'une séance en cours seulement. Au poids du corps et en secondes (un seul suivi), rien ne change.
  - **Exercices commencés et cardio** : gardés tels quels (charge, cible, séries, ressenti), évalués dans le suivi du nouveau lieu à la fin ; ils se corrigent au besoin par « Corriger » dans le détail (§10).
  - **Chronomètre** : heure de début conservée ; à la salle il affiche le temps depuis le début, à la maison « À la maison » le remplace.
  - **Option absente** pour une séance démarrée depuis la séance prévue (son lieu se choisit à la préparation, §5.9) ou depuis la séance pour compléter la semaine (§5.15) et pour une séance complétée (§5.12, sa partie fermée changerait de lieu).
  - Récapitulatif, bilans, moteur et records ne comptent la séance qu'au lieu final (une séance en cours n'y entre jamais). Aucune donnée nouvelle : seul le champ `location` de la séance en cours change ; format `schemaVersion` 7 inchangé.
- **Lieu d'une séance passée** : dans son détail (§10), « Lieu de la séance » : « Salle » / « Maison », sans confirmation (réversible). Le changer fait passer ses exercices à charge d'un suivi à l'autre : les deux suivis sont recalculés en rejouant l'historique (§7.9). Revenir au lieu d'origine redonne exactement le même résultat (vérifié sur les vraies données dans `perso/`).
- **Réutiliser** une séance à la maison crée une séance à la maison (choix signalé à l'utilisateur).
- **Données** : champ facultatif `location: 'maison'` de la séance ; absent = salle. Aucune migration de la base : les séances enregistrées avant la version 1.26.0 (et les sauvegardes antérieures) sont à la salle. Export au format `schemaVersion` 6 ; une sauvegarde au format 5 ou antérieur est lue telle quelle (salle) ; un lieu inconnu est refusé.
- Historique : « 3 ex. · maison » ; fiche : historique « … · maison ».
- **Récapitulatif et bilans (précision validée, version 1.45.0)** : le score d'un groupe étant en séries (§19.6), la maison compte **en entier**, comme la salle et comme le graphique « Séries par semaine » (§19.10) : chaque série validée d'un exercice dont le groupe est le groupe principal compte 1, d'un exercice où il n'est que secondaire ½ (développé incliné haltères 3 × 10 à la maison : pectoraux 3 séries, épaules et triceps 1,5 chacun ; 2 séries de pompes : pectoraux 2). Ni plafond par semaine, ni plafond par jour : une séance à la maison le même jour qu'une séance à la salle ajoute toutes ses séries. La case ne distingue plus la maison (« Pectoraux (5 séries) ») ; « hier » / « aujourd'hui » : tous les groupes de la séance à la maison, secondaires compris (version 1.45.0, puisqu'ils comptent dans les séries). Bilans (§19.7) : bâtons en séries, maison comprise ; le tableau garde sa colonne « Maison (séries) » (séries à la maison des groupes principaux, toutes comptées, même le jour d'une séance à la salle sur le même groupe, choix signalé à l'utilisateur) et le mail sa mention « +3 séries maison ». Les séances à la salle, l'indice par groupe (la maison exclue) et le moteur ne changent pas.

### 5.11. Annuler une séance en cours (précision validée, version 1.27.0)

But : une séance démarrée par erreur ne doit plus être terminée puis supprimée de l'historique.

- En mode salle (§5.8), à la salle comme à la maison : « Annuler la séance » dans le menu « ⋯ » de l'en-tête, à côté du chronomètre ; jamais dans la barre du pouce (appui par erreur).
- **Confirmation obligatoire**, en volet fixé en bas de l'écran (comme la fin, §5.6) : « Annuler cette séance ? », puis ce qui serait perdu, d'après les séries validées et les blocs de cardio validés : « Rien n'a été saisi. » (aucune série ni cardio, même avec des exercices ajoutés), « 1 série sera perdue. », « 4 séries seront perdues. », « 1 cardio sera perdu. », « 4 séries et 1 cardio seront perdus. ». « Non, continuer » est le bouton principal (bleu, en premier) ; « Oui, annuler la séance » est rouge, dessous (choix signalé à l'utilisateur). Le fond assombri ou Échap referment le volet.
- Après confirmation, la séance est **supprimée entièrement** (base, toutes fenêtres), sans récapitulatif ni historique, et l'appli revient à l'onglet Séance (sans entrée de garde : plus de séance en cours). Si la suppression échoue : « Annulation impossible : réessaie. », la séance reste.
- **Séance prévue** : une séance démarrée depuis le plan puis annulée ne le consomme pas (§5.9 : seule une séance terminée le consomme) ; le plan reste intact et toujours proposé.
- Rien d'autre ne change : une séance en cours n'entre ni dans le moteur, ni dans le récapitulatif, ni dans les bilans, ni dans les records ; annulée, elle n'y laisse aucune trace.
- Séance complétée (§5.12) : le menu propose « Annuler les ajouts » à la place.

### 5.12. Compléter une séance terminée le même jour (précision validée, version 1.28.0)

But : rattraper un exercice oublié (des pompes saisies après coup) dans la séance du jour, au lieu d'en créer une seconde.

- **Où** : dans le détail d'une séance du jour (§10), « Compléter cette séance » est le bouton principal (« Nouvelle séance à partir de celle-ci » passe en secondaire) ; sur l'onglet Séance, un bouton secondaire « Compléter la séance de ce matin » (« de cet après-midi » avant 18 h, « de ce soir » ensuite, d'après l'heure de début), sous le choix du lieu (version 1.40.0, §3.7), pour la dernière séance terminée du jour. « Démarrer une séance » reste à 1 appui.
- **Quand** : une séance terminée, saisie dans l'appli (avec ses heures), dont la date est aujourd'hui, et aucune séance en cours. Le lendemain, plus rien n'est proposé. Une séance importée ne se complète pas (choix signalé à l'utilisateur).
- **Déroulement** : la séance se rouvre en mode salle (§5.8), à son lieu (à la maison : chronomètre et durée retenue comme au §5.18), avec le même identifiant ; son lieu ne se change pas en séance (version 1.30.0 : il se change dans le détail, §5.10). Ce qui était fait reste **fermé** : chaque exercice déjà fait est une simple ligne (« 10 kg · 3/3 · déjà fait »), sans menu ni saisie, jamais rouvert ni relevé dans les ressentis manquants ; il se corrige par « Corriger » dans le détail (§10) ; un cardio déjà fait est une ligne « Déjà fait · Tapis de marche · 15 min ». Les ajouts (exercices, cardio) se font comme dans une séance normale et viennent après. Séance prévue : le cardio prévu non fait n'est plus proposé.
- **Fin** : « Terminer » comme d'habitude ; c'est toujours une seule séance (historique, récapitulatif, bilans, rejeu du moteur à sa place). Durée (à la salle) : **la somme des périodes, sans la pause** (8 h 00 – 8 h 45 puis 18 h 00 – 18 h 20 : 1 h 05) ; le détail affiche « 8 h 00 – 18 h 20 · 1 h 05 ».
- **Annuler les ajouts** : menu « ⋯ » de l'en-tête, avec confirmation (« Annuler les ajouts ? », « 2 séries seront perdues. La séance terminée reste enregistrée. ») ; la séance redevient exactement celle d'avant (fin, durée, exercices, cardio).
- **Données** : `pauseMs` (pause entre les périodes, en millisecondes ; absent = aucune) ; pendant la séance seulement, `locked` (`variantIds`, `cardioIds`, fin et pause d'origine), retiré à la fin. Export au format `schemaVersion` 7 ; une sauvegarde au format 6 ou antérieur est lue telle quelle.

### 5.13. Plus tard (précision validée, version 1.29.0)

But : machine occupée, plus de place, ou pas la forme pour cet exercice maintenant : le faire en fin de séance sans rien réorganiser à la main.

- **Où** : menu « ⋯ » d'un exercice non terminé (séries pas toutes faites, même commencé : « 1/3 ») et d'un cardio prévu pas encore validé (§5.9), en séance libre comme en séance prévue, à la salle comme à la maison. « Plus tard » est le premier choix du menu. Il n'est proposé que si un autre élément reste à faire (il s'ouvrira à sa place) : jamais pour le dernier élément à faire, ni pour un exercice dont il ne manque que le ressenti, ni pour ce qui est déjà fait (cardio validé, partie fermée d'une séance complétée, §5.12). 2 appuis (« ⋯ », « Plus tard »).
- **Effet** : l'élément passe en **fin de liste** et se ferme ; l'**élément suivant non terminé s'ouvre** (même règle que le ressenti, §5.5 : dans l'ordre de la séance, en reprenant au début après le dernier), amené sous l'en-tête. Plusieurs éléments remis à plus tard restent en fin de liste dans l'ordre où ils l'ont été ; remis une seconde fois, un élément repasse dernier ; un exercice ajouté ensuite vient avant eux. Rien d'autre ne change (charge, cible, séries déjà faites).
- **Pas de flèches de réordonnancement en séance** (choix de l'utilisateur) ; un appui ouvre toujours n'importe quelle carte.
- **Séance prévue** : le plan n'est pas modifié (ni la séance prévue enregistrée, ni l'origine `fromPlan` de la séance).
- **Données** : `later` (clés d'étape, dans l'ordre), pendant la séance seulement (gardé au rechargement, dans l'export d'une séance en cours, refusé sur une séance terminée ; format `schemaVersion` 7 inchangé). À la fin, les exercices sont enregistrés dans l'ordre de la liste (ceux remis à plus tard en dernier) et `later` disparaît. Retiré de la séance, un exercice n'est plus « plus tard ». Aucun effet sur le moteur.

### 5.14. Nom de séance calculé (précision validée, version 1.32.0)

- **Nom affiché** d'une séance non renommée : le lieu (« Salle » / « Maison »), puis ses **groupes principaux** travaillés, du plus au moins de séries, **3 au plus**, séparés par « · » : « Salle · Pectoraux · Triceps · Jambes », « Maison · Pectoraux · Abdos ». À égalité de séries, l'ordre de la séance (choix signalé à l'utilisateur). Libellés des groupes (§3.2), « Abdos » pour les abdominaux ; un sous-groupe des jambes (exercice personnalisé) compte dans « Jambes ». Les groupes secondaires et le cardio ne comptent pas ; un exercice sans série non plus ; une performance partielle importée (poids sans répétitions) nomme son groupe, après ceux qui ont des séries (choix signalé). Sans exercice de musculation : « Salle · Cardio » (« Maison · Cardio ») ; séance qui démarre, rien de fait : « Salle » (« Maison »), complété au fil des séries (choix signalé).
- **Affichage calculé, rien n'est réécrit en base** : une séance garde son nom enregistré par défaut (« Séance du 19 octobre 2026 — 17 h 05 », « Séance du 19 octobre 2026 » d'une séance importée sans heure) ; ce nom par défaut signale une séance non renommée (`isDefaultSessionName`, `src/session/title.ts`), ce qui couvre toutes les séances enregistrées avant la version 1.32.0. Export, import et moteur inchangés.
- **Le nom suit la séance** : correction, retrait d'un exercice, séance complétée (§5.12), lieu changé (séance passée ou en cours) ; en séance, l'en-tête l'affiche (§5.8).
- **Nom donné à la main** (récapitulatif de fin ou détail) : gardé tel quel, quoi qu'il arrive ensuite à la séance. Un nom vide, ou identique au nom calculé, rend à la séance son nom calculé (le nom par défaut est réenregistré). Un nom importé (titre des notes, JSON) est un nom donné à la main.
- **Où** : historique (titre de la ligne ; le jour reste à gauche), détail (titre ; la date reste dans l'en-tête, « 19 octobre 2026 · 17 h 05 – 18 h 05 »), en-tête de la séance en cours, champ « Nom de la séance » du récapitulatif (« Garder ce nom » en un appui) et du détail. La recherche de l'historique porte sur le nom affiché et sur le nom enregistré : « pectoraux » et « 19 octobre » trouvent toujours une séance non renommée.

### 5.15. Séance pour compléter la semaine (précision validée, versions 1.39.0 et 1.45.0)

But : à partir des séances déjà faites dans la semaine (lundi – dimanche), proposer une séance à la salle qui vise les groupes encore sous l'objectif, avec des exercices déjà faits, sans rien préparer à la main.

- **Objectif (version 1.45.0 : en séries)** : le seuil du rouge du récapitulatif, **10 séries** par défaut (§19.6) ; un groupe est sous l'objectif quand son score de la semaine (celui du récapitulatif, en séries : séries directes, indirectes pour moitié, maison en entier, 3 par activité confirmée, 3 pour le cardio des jambes) y est inférieur. Groupes : ceux du récapitulatif. La séance projetée compte les séries standard de chaque exercice proposé (3 par défaut, ses réglages sinon : 2 pour les pompes), et aussi les minutes de l'échauffement proposé (version 1.41.0, choix signalé à l'utilisateur).
- **La veille** : les groupes travaillés en direct à la salle la veille de la séance proposée sont écartés (« Pas cette fois (séance à la salle hier) : Dos. ») ; une performance partielle importée compte, comme au récapitulatif (version 1.41.3, `countsAsWork`). La séance proposée est celle d'aujourd'hui, ou de demain si une séance à la salle est déjà terminée aujourd'hui (« Pas cette fois (séance à la salle aujourd'hui) : … ») ; la maison et les activités n'écartent rien.
- **Échéance (précision validée, version 1.40.1)** : aucun jour n'est imposé, seulement la fin de la semaine : « D'ici dimanche » (carte) et « À faire d'ici dimanche » (écran), sauf le dimanche : « Aujourd'hui » et « À faire aujourd'hui » (`suggestionDueToday`). Proposée le samedi pour le dimanche (après une séance à la salle le samedi) : « D'ici dimanche ». Le calcul ne change pas.
- **Choix des exercices** :
  - **1ᵉʳ passage** : un exercice par groupe sous l'objectif, le plus en retrait d'abord (score croissant, puis l'ordre du récapitulatif), **6 au plus** (au-delà : « Pas de place (6 exercices au plus) : … ») ; un groupe est **complété** sans exercice propre quand il est groupe secondaire d'un exercice déjà retenu et que la séance projetée (exercices déjà retenus et échauffement) le porte à l'objectif (biceps à 9 + un tirage de 3 séries : 10,5 ; « Biceps : complété par Tirage horizontal poulie basse — Prise serrée (groupe secondaire). ») ; sinon il a son exercice ;
  - **2ᵉ passage (version 1.45.0)**, dans le même ordre : un 2ᵉ exercice aux groupes encore sous l'objectif dans la séance projetée, **2 au plus par groupe**, tant qu'il reste de la place (**6 au total**) ; un groupe que cela ne suffit pas à amener à l'objectif reste dans « Encore sous l'objectif » ;
  - **4 exercices au moins** : en dessous, un 2ᵉ exercice pour les groupes les plus en retrait, même déjà à l'objectif (2 par groupe au plus) ;
  - **abdominaux** (s'ils sont au récapitulatif, sous l'objectif et pas travaillés à la salle la veille) : **un exercice en bonus**, en fin de séance, **hors des 6** (« Bonus abdos, en fin de séance ») ; objectif inchangé ;
  - candidats : exercices-variantes faits à la salle dans les **6 dernières semaines**, non archivés ; au poids du corps (un seul suivi, §7.13), faits n'importe où (la planche faite à la maison est proposée à la salle) ; un exercice à charge fait seulement à la maison ne l'est jamais. Préférés, dans l'ordre : aucun groupe secondaire travaillé à la salle la veille, pas encore fait cette semaine, le plus souvent fait sur 6 semaines, le plus récent ;
  - **ordre de la séance** : pectoraux, dos, jambes, épaules, triceps, biceps, puis le bonus abdos ; **en tête, l'échauffement** : machine, inclinaison et durée du premier cardio de la dernière séance à la salle qui en avait (choix signalé), modifiable comme tout cardio prévu ;
  - charge et cible : celles du moteur, avec la même mention que la séance prévue (« ↑ +1 rép. », « = Même cible : consolide »). Aucun choix de groupes à exclure (choix de l'utilisateur : il adapte lui-même la séance).
- **Quand** : dès la **1ʳᵉ séance terminée à la salle de la semaine**, jusqu'au dimanche, sauf tant que le programme de la semaine (§5.20) a des séances non faites (version 1.65.0) ; recalculée à chaque affichage, donc après chaque séance. Rien le lundi avant une séance à la salle, ni pendant une séance en cours, ni quand aucun groupe (hors abdos) n'est à compléter, ni le dimanche après une séance à la salle (la séance proposée tomberait la semaine suivante).
- **Où** : onglet Séance, une carte cliquable (version 1.40.0, §3.7), sous la carte « Ma séance prévue » s'il y en a une, au-dessus de « Préparer ma prochaine séance » et « + Activité » : « Séance pour compléter la semaine », « D'ici dimanche · 5 exercices » (« Aujourd'hui » le dimanche), puis les groupes en pastilles de leur couleur, dans l'ordre de la séance, bonus compris (« Jambes », « Épaules », « Triceps », « Biceps »). Masquée quand la séance prévue reprend déjà ses exercices. « Démarrer une séance » reste à l'écran sans défiler.
- **Écran** `#/seance-prevue/suggestion` (« Compléter la semaine », onglet Séance) : « À faire d'ici dimanche, à la salle : les groupes de ton récapitulatif encore sous 10 séries cette semaine. » (« À faire aujourd'hui » le dimanche), l'échauffement (cadre neutre), une carte par exercice à la couleur de son groupe (vignette et nom, qui ouvrent la fiche, version 1.48.0 ; charge et cible du moteur, mention), puis « Avec cette séance, à l'objectif : Jambes. » (score recalculé avec la séance proposée), « Encore sous l'objectif : Pectoraux, Dos, Épaules, Biceps, Triceps. » (tous les groupes sous l'objectif que la séance n'y amène pas, écartés compris), les groupes complétés et écartés (« Pas cette fois (séance à la salle hier) : Pectoraux, Dos. »). Rien ne s'y modifie (choix de l'utilisateur).
  - **« Démarrer cette séance »** (bouton principal) : déroulée comme une séance prévue (§5.9 : ordre, échauffement ouvert en premier, élément suivant ouvert au ressenti, non faits signalés à la fin), à la salle, avec son propre identifiant de plan : la séance prévue enregistrée n'est **ni remplacée ni consommée**.
  - **« En faire ma séance prévue »** : copiée dans la séance prévue à la salle (celle de la maison n'est pas touchée, version 1.68.0 ; nouveaux identifiants), modifiable comme d'habitude, puis figée ; avec une séance prévue déjà préparée, **« Remplacer ma séance prévue »**, avec confirmation (« Remplacer ta séance prévue par cette séance ? », « Oui, remplacer » / « Non »). Jamais remplacée d'office.
- Calcul pur (`weekSuggestion`, `src/plan/suggest.ts`), jamais stocké ; aucun effet sur le moteur, le récapitulatif, les alertes ni la sauvegarde (format `schemaVersion` 7 inchangé).
- **Données de test** : `src/plan/__tests__/completer-simulation.ts` (jamais chargée par l'application, vérifié par le test 292) : trois semaines ordinaires, puis la semaine du 9 novembre 2026 jusqu'au mercredi.
- Sur les vraies données (export du 30/10, semaine du 26 oct., version 1.45.0) : rien avant la séance à la salle du mardi 27 ; ensuite, pour le 28 : Pec deck, Écarté couché haltères, deux tirages horizontaux, la planche en bonus (les pectoraux à l'objectif) ; le jeudi 29 au matin : 6 exercices (chest press, tirage horizontal, adducteurs, élévations latérales, dips assistés, curl poulie) et la planche ; pour le vendredi 30 : adducteurs, squat kettlebell, deux curls, la planche (dos et triceps écartés, pectoraux à l'objectif) ; après la séance à la maison du vendredi : adducteurs et squat kettlebell seulement (biceps à l'objectif) ; le samedi 31 : deux tirages, adducteurs, squat kettlebell, dips assistés, la planche (dos, triceps, jambes à l'objectif) (test sur les vraies données dans `perso/`).

### 5.16. Ordre de la liste d'ajout d'un exercice (précision validée, version 1.49.0)

But : retrouver d'un coup d'œil ce qu'on fait vraiment, au lieu de faire défiler toute la bibliothèque.

- **Où** : l'écran d'ajout d'un exercice, en séance (« + Exercice » ; salle, maison, séance prévue démarrée, séance complétée, séance démarrée depuis « Compléter la semaine ») et dans la préparation de la séance prévue (§5.9). L'écran « Compléter la semaine » (§5.15) n'a pas d'ajout (rien ne s'y modifie) : sa séance, démarrée ou copiée en séance prévue, se complète avec cette même liste.
- **Ordre**, chaque exercice-variante une seule fois (un favori déjà fait n'est que dans « Favoris ») :
  - **Favoris** : les exercices-variantes marqués ★ sur leur fiche, dans l'ordre de la bibliothèque (groupe, puis nom) ; **seulement ceux compatibles avec le lieu de la séance** (précision validée, version 1.57.0) : déjà faits à ce lieu, ou jamais faits ; un favori fait seulement à l'autre lieu (les abdos faits à la maison, en séance à la salle) passe dans « Tous les exercices », et ne départage plus une recherche (`favoriteHere`, `src/library/pickerOrder.ts`). Constat de l'utilisateur du 20 novembre 2026 : ses 4 favoris abdos, faits à la maison, occupaient tout le premier écran à la salle ;
  - **Récents** : les autres exercices-variantes déjà faits **au lieu de la séance**, du plus récent au plus ancien (ordre du moteur, §7.9), tous, sans limite : à la salle, les séances terminées à la salle (importées comprises) ; à la maison, les séances à la maison ; la séance prévue : celles de son lieu (version 1.63.0 ; la salle avant). Un exercice fait seulement à l'autre lieu (crunch au sol fait à la maison, en séance à la salle) est dans « Tous les exercices » ;
  - **Tous les exercices** : le reste, dans l'ordre de la bibliothèque (groupe, puis nom), sans titre par groupe (choix signalé à l'utilisateur ; le groupe reste écrit sur chaque exercice).
- **Intertitres discrets** « Favoris », « Récents », « Tous les exercices » : 13 px, gris, pas des titres de section (§3.3) ; seulement pour une part qui a des exercices.
- **Lignes compactes (précision validée, version 1.57.0)** : la charge passe sous le nom, avec le groupe (« Pectoraux · 30 kg », « Épaules · 11,5 kg / haltère ») ; à droite, la seule pastille de statut ; nom sur 2 lignes au plus (« … » au-delà), vignette et marges réduites, 56 px de haut au moins : au premier écran à 360 × 800 px, 6 exercices entiers au moins (avant, des noms sur 3 lignes à cause de la charge à droite, moins de 5). Liste d'ajout seulement : la bibliothèque (onglet Plus) ne change pas.
- **Recherche (précision validée, version 1.49.1)** : dès qu'un texte est tapé, la **pertinence d'abord** (ordre de la recherche, §4.2.1) ; les favoris, puis les exercices faits au lieu de la séance (du plus récent au plus ancien), ne servent qu'à **départager des résultats de même pertinence**, puis l'ordre de la recherche (nom, variante standard d'abord). Une seule liste, sans intertitres. « shoulder press » avec le chest press fait récemment : développé épaules machine, développé militaire haltères, puis le chest press en tête des résultats de même pertinence que lui ; « curl biceps » à la maison avec le curl aux haltères fait : lui en tête des cinq curls de même pertinence, puis le marteau et le pupitre. Version 1.49.0 : les résultats étaient répartis en « Favoris / Récents / Tous », un favori ou un récent moins pertinent passant avant le meilleur résultat. Puces de filtre masquées pendant une recherche (inchangé).
- **Filtre par groupe, par sous-groupe (précision validée, version 1.58.0)**, sans texte : l'ordre Favoris / Récents / Tous est remplacé par **une section par sous-groupe** du groupe choisi (§19.15), du **moins travaillé au plus travaillé** sur les 4 dernières semaines terminées (même calcul que « Par groupe musculaire », §19.10 : salle et maison, semaine en cours exclue), à égalité dans l'ordre des sous-groupes ; une phrase au-dessus, 13 px, gris : « Du moins travaillé au plus travaillé, 4 dernières semaines terminées. ».
  - **Intertitre** de chaque section, au style des intertitres discrets : « Lombaires · 0 série », « Largeur · 4,5 séries » ; seulement les sous-groupes qui ont des exercices.
  - **Un exercice-variante dans une seule section**, celle du sous-groupe qu'il vise le plus (poids 1 de la correspondance, §19.15) ; à égalité, le premier dans l'ordre des sous-groupes (choix signalé à l'utilisateur : curl aux haltères, longue ½ et courte ½ → longue portion ; rowing haltère → largeur) (`mainSubGroup`).
  - **Dans chaque section** : d'abord les exercices **déjà faits au lieu de la séance**, du **moins récent au plus récent** (celui qui n'a pas été fait depuis le plus longtemps en haut), avec la mention « il y a 12 j » (« aujourd’hui » le jour même, choix signalé ; jours civils) ; puis les **jamais faits** à ce lieu, en bas, dans l'ordre de la bibliothèque, « jamais fait » ; fait seulement à l'autre lieu : « jamais fait à la salle » / « jamais fait à la maison » (choix signalé). Mention sur sa propre ligne sous le groupe et la charge, 13 px, gris, jamais coupée. Lieu : comme les récents (séances terminées du lieu, séance en cours exclue ; la séance prévue est à la salle).
  - **Prises (précision validée, version 1.59.0)** : chaque prise déjà faite est **sur sa propre ligne, à sa propre date** (« Tirage vertical — Prise très large » « il y a 42 j » en haut, « Prise serrée » « il y a 9 j » plus bas), puisque chacune a sa progression ; les jamais faites restent regroupées. Version 1.58.0 : les prises faites d'un même exercice étaient regroupées, à la date de la plus récente.
  - Favoris : pas de place à part dans cette vue. Sans filtre (« Tous ») et pendant une recherche texte : rien ne change. Lisible à 360 px (test 350).
  - Calcul pur (`pickerSubGroupSections`, `mainSubGroup`, `lastDoneAt`, `daysAgo`, `daysAgoLabel`, `src/library/pickerOrder.ts`) ; séries par `recentSubGroups` (`src/analysis/subGroups.ts`). Version 1.49.0 à 1.57.0 : les trois parts limitées au groupe choisi, même ordre.
- Prises regroupées en une entrée à l'intérieur de chaque part (§3.5) ; mention « dans la séance » / « déjà prévu », charge et statut du suivi du lieu (§5.10) inchangés.
- **Bibliothèque** (onglet Plus) et sa recherche : inchangées (récents, 6 au plus, puis favoris, puis les groupes, §3.5 ; résultats par pertinence, §4.2.1).
- **Favoris (constat du 16 novembre 2026)** : une étoile « Favori » (☆ / ★) par exercice-variante sur sa fiche, gardée à l'import d'une sauvegarde ; avant la version 1.49.0, l'écran d'ajout était celui de la bibliothèque : « Récents » (6 au plus ; à la maison, ceux de la maison puis ceux de la salle ; à la salle, toutes les séances) avant « Favoris », puis les groupes, un exercice pouvant figurer trois fois ; dans une recherche, un favori ne passait devant qu'à pertinence égale.
- Calcul pur (`pickerTiers`, `pickerSearchOrder`, `recentAt`, `libraryOrder`, `pickerSubGroupSections`, `src/library/pickerOrder.ts`) ; affichage `ExerciseBrowser` (`pickerOrder`, `src/ui/library/ExerciseBrowser.tsx`). Aucune donnée nouvelle.

### 5.17. Proposition d'ajuster le nombre de séries (précision validée, version 1.49.0)

But : un exercice toujours fait avec moins de séries que prévu (crunch au sol à 2 séries sur 3) propose d'en faire son nombre de séries standard, sans aller dans « Modifier ».

- **Quand** : les **3 dernières séances terminées d'un même suivi** (salle, maison, ou le suivi unique d'un exercice au poids du corps ou en secondes, §7.13, §7.14) ont le **même nombre de séries enregistrées**, **inférieur** au nombre de séries standard de l'exercice-variante. Séries réellement enregistrées (2 sur 3 prévues, ou 2 prévues après « Ajuster séries et répétitions ») ; une performance sans série ou partielle ne compte pas ; une séance en cours non plus. **Jamais à la hausse.**
- **Où** : sur la **fiche**, sous la prochaine cible du suivi concerné (bloc de la salle, ou « à la maison ») ; sur la **carte en séance** ouverte, sous la prochaine cible, tant qu'aucune série de l'exercice n'est faite dans la séance (suivi du lieu de la séance ; pas sur une partie déjà faite d'une séance complétée). Ligne discrète, 15 px, gris clair : « Tu fais souvent 2 séries : passer à 2 ? » (« 1 série »), puis « Oui » et « Non », boutons secondaires de 48 px, à 8 px l'un de l'autre. Ni couleur de statut, ni couleur de groupe.
- **« Oui »** : le nombre de séries standard de l'exercice-variante (celui de « Modifier › Séries ») devient ce nombre ; rien d'autre ne change (plage, type, cible de départ, plage de la maison), ni la cible, ni l'historique (les performances gardent leurs séries prévues). Un seul réglage par exercice-variante : il vaut pour la salle et la maison (choix signalé à l'utilisateur). Sur la carte en séance, les séries prévues de l'exercice passent aussi à ce nombre (« Valider les 2 séries »). Le moteur rejoue l'historique avec ce réglage (§7.9) : des séances incomplètes (2 séries sur 3 prévues) restent incomplètes, cible et palier inchangés ; des séances déjà prévues à 2 deviennent standard et peuvent valider le palier (choix signalé à l'utilisateur). La proposition disparaît (le nombre n'est plus inférieur au standard).
- **« Non »** : la proposition disparaît jusqu'à une nouvelle série de 3 séances, toutes après la dernière de la série refusée, au même nombre de séries (sous le standard). Mémorisé sur l'appareil seulement (méta `setsHintDismissed` : suivi → séance de la dernière performance au moment du refus), comme les alertes ignorées (§19.11) ; pas dans la sauvegarde.
- Calcul pur (`setsHint`, `applySetsHint`, `src/analysis/setsHint.ts`), refait à l'affichage ; affichage `SetsHintLine` (`src/ui/SetsHintLine.tsx`). Format `schemaVersion` 7 inchangé.
- **Vraies données** (cinq exports, du 27 octobre au 12 novembre 2026) : aucun suivi concerné. Le plus proche : crunch au sol, 1 série (sur 1) le 27 oct., puis 2 séries sur 3 le 4 et le 10 nov. : la proposition viendra après une 3ᵉ séance de suite à 2 séries ; « Oui » ne changerait alors ni sa cible ni son palier (séances incomplètes). Autres écarts au standard, sans proposition : pompes sur les genoux (1, 2, 2 séries ; standard 2), planche (1, 1, 3, 2), extension triceps poulie à la barre (2, 3) (test dans `perso/`).

### 5.18. Durée d'une séance à la maison (précision validée, version 1.61.0)

But : compter en temps les séances à la maison, sans appui de plus. De la version 1.26.0 à la version 1.60.0, elles n'avaient ni heure ni durée (« la durée n'a pas d'importance »).

- **À la salle (inchangé)** : l'heure de début est enregistrée au démarrage de la séance (`startedAt`), l'heure de fin quand « Oui, terminer » est touché dans le volet de fin (`endedAt`) ; la durée est la différence, moins la pause d'une séance complétée (`elapsedMs`, §5.12, §6). Rien n'est stocké d'autre.
- **Saisie en direct** : le même mécanisme. Le chronomètre démarre avec la séance et s'affiche dans l'en-tête comme à la salle (le titre commence par « Maison ») ; à « Terminer », la durée mesurée (minutes entières, arrondies, au moins 1) est la durée retenue.
- **Saisie après coup** (exercices faits le matin, notés plus tard : la mesure serait celle de la saisie) : détectée à l'ouverture du volet de fin, sans rien demander, quand, du début de la séance à « Terminer », il s'est écoulé **moins de 3 minutes**, ou **moins de 20 secondes par série validée** en moyenne, ou **moins de temps que le cardio enregistré** (impossible en direct). La séance n'est alors **pas chronométrée** (« durée vide »), sauf si l'utilisateur remplit sa durée. Une séance à la maison ne peut pas être démarrée à une date passée : le cas « séance enregistrée pour une date passée » n'existe donc qu'après coup, par la date changée dans le détail, qui garde la durée (modifiable au même endroit) (choix signalés à l'utilisateur, la règle des 20 s par série et celle du cardio en plus de ses exemples). Plus de 600 min mesurées (séance oubliée) : pas de durée.
- **Volet de fin** (§5.6), séance à la maison (et, au-delà des seuils, à la salle : durée à vérifier, §5.19, version 1.62.0) : « Durée : 14 min » (« Durée : non chronométrée (saisie après coup) ») et « Modifier » (48 px) ; un appui ouvre le champ « Durée (min) », prérempli et sélectionné, avec « Vider » ; la valeur du champ est enregistrée avec « Oui, terminer » (vide : pas chronométrée ; une valeur hors de 1 à 600 min : « Durée invalide : de 1 à 600 min, ou vide. », la séance n'est pas terminée). Par défaut, rien à faire : terminer reste à 2 appuis (§3.4). La durée affichée est exactement celle enregistrée (mesurée à l'ouverture du volet).
- **Détail d'une séance à la maison** (§10) : même ligne « Durée : 14 min » / « Durée : non chronométrée » avec « Modifier » ; le champ, « Vider », « Enregistrer la durée » et « Annuler ». Une ancienne séance peut y recevoir sa durée.
- **Séance complétée le jour même** (§5.12) : la durée déjà retenue, plus la période des ajouts si elle est saisie en direct (même détection, sur les ajouts seuls) ; une séance pas chronométrée le reste (choix signalé). « Annuler les ajouts » rend la durée d'avant.
- **Séance oubliée** (§6) : la durée mesurée jusqu'à l'heure de fin réelle, même détection. Au-delà de 90 min depuis le début, « Terminer » propose la durée jusqu'à la dernière saisie (§5.19, version 1.62.0) ; la détection de la saisie après coup porte alors sur cette durée.
- **Récapitulatif de fin** : « 16 novembre 2026 · à la maison · 14 min » ; pas d'heures.
- **Anciennes séances à la maison** : sans durée ; rien n'est inventé, ni à la lecture, ni dans les bilans (pas de ligne tant qu'aucune séance n'est chronométrée). Réutiliser une séance (§10) ne reprend pas sa durée. Le lieu changé dans le détail ne change pas la durée (elle n'est lue qu'à la maison : passée à la salle puis remise à la maison, la séance est la même ; choix signalé).
- **Bilans** (§19.7) : dans la durée totale depuis la version 1.67.0 (« dont maison 42 min (3 séances chronométrées sur 5) ») ; de la version 1.61.0 à la version 1.66.0, ligne et tuile « Durée à la maison », à part de la durée en salle. **Export pour le coach** (§19.13) : « debut » et « duree_min », et « duree_totale_min » de la semaine (version 1.67.0).
- **Données** : `homeMinutes` (durée retenue, minutes entières de 1 à 600 ; absent = pas chronométrée) et `homeLive` (true : saisie en direct, heure de début réelle), dans la sauvegarde et l'import (§11.10), format `schemaVersion` 7 inchangé. Calcul pur `homeMeasure`, `isLateEntry`, `finishTimed`, `setHomeMinutes`, `parseHomeMinutes` (`src/session/homeDuration.ts`) ; affichage `HomeDurationDraft`, `HomeDurationEditor` (`src/ui/HomeDuration.tsx`). Aucun effet sur le moteur, le récapitulatif, les alertes ni les séries.

### 5.19. Séance oubliée : durée à vérifier (précision validée, version 1.62.0)

But : une séance qu'on a oublié de terminer (ouverte à 7 h, dernière série à 7 h 40, « Terminer » à midi) ne compte pas 5 h. Constat du 14 décembre 2026 : à la salle comme à la maison, la durée enregistrée allait jusqu'à « Terminer », sans aucun signal sous les 4 h de la séance oubliée (§6), et la fenêtre « Séance toujours en cours » ne venait qu'au lancement de l'appli, jamais quand Chrome l'avait gardée en mémoire.

- **Seuils, sur la durée totale** depuis le début (pause d'une séance complétée exclue, comme le chronomètre) : **au-delà de 90 min à la maison, au-delà de 3 h à la salle** (90 min ou 3 h tout juste : comme avant). Mesurés à l'ouverture du volet de fin (`finishMeasure`).
- **Au-delà, même comportement aux deux endroits** : la durée retenue va **jusqu'à la dernière saisie** (dernière modification de la séance, `updatedAt` : série, poids, ressenti, cardio…), et la **fin de la séance est l'heure de cette saisie**. Le volet de fin (§5.6) l'annonce : « Durée à vérifier : **40 min** (jusqu’à ta dernière saisie, 7 h 40), 5 h 00 depuis le début » (heures et durées jamais coupées en fin de ligne), avec « Modifier » (48 px). **Sans rien toucher, c'est cette durée qui est enregistrée** : terminer reste à 2 appuis (§3.4), pas de bouton de plus (choix de l'utilisateur ; d'abord proposé : un champ vide et un bouton « jusqu'à ta dernière saisie »).
- **« Modifier »** : le champ « Durée (min) », prérempli et sélectionné. À la salle, obligatoire (pas de « Vider »), de 1 min au temps écoulé depuis le début (600 au plus : « Durée invalide : de 1 à 210 min. ») ; la fin devient début + pause + durée. À la maison, comme au §5.18 (« Vider », 1 à 600 min, ou vide) ; la fin reste la dernière saisie (ses heures ne sont pas affichées).
- **Maison, saisie après coup** : la détection du §5.18 porte sur la durée jusqu'à la dernière saisie ; détectée (6 séries notées en 2 min à 20 h, « Terminer » à 23 h) : « Durée à vérifier : **non chronométrée** (saisie après coup, dernière saisie à 20 h 02), 3 h 00 depuis le début », rien d'enregistré sauf si la durée est remplie (choix signalé à l'utilisateur).
- **Séance complétée** (§5.12) : la durée totale (sans la pause) compte pour le seuil ; jusqu'à la dernière saisie, les périodes déjà faites comprises (salle 8 h – 8 h 45, rouverte à 18 h, une série à 18 h 05, « Terminer » à 23 h : 50 min, fin à 18 h 05).
- **Sous les seuils, rien ne change** (fin à « Terminer », durée de la maison mesurée comme au §5.18 ; test 230).
- **Séance oubliée, au retour au premier plan** (§6) : la fenêtre « Séance toujours en cours » (plus de 4 h) est vérifiée au lancement **et à chaque retour de l'appli au premier plan** (`visibilitychange`, `pageshow`) ; « Poursuivre » ne vaut que jusqu'au retour suivant, comme jusqu'à une relance (choix signalé à l'utilisateur). Sa fin préremplie reste la dernière saisie ; terminée par elle, la durée va jusqu'à l'heure choisie (sans durée à vérifier). Le bouton « Terminer la séance » de la barre du pouce reste dessous, recouvert par le fond de la fenêtre : un seul bouton à l'écran (vérifié par le test 363).
- **Durée d'une séance à la salle dans le détail** (§10) : « Durée : 1 h 05 » et « Modifier » (le même champ qu'à la maison, sans « Vider ») ; « Enregistrer la durée » : la fin devient début + pause + durée (une séance complétée garde sa pause : 8 h 00 – 8 h 45 puis 18 h 00 – 18 h 20, corrigée à 1 h 10 : fin à 18 h 25), 1 à 600 min (« Durée invalide : de 1 à 600 min. »). Seulement pour une séance avec ses heures (une séance importée sans heure n'a pas de champ). L'en-tête du détail, les bilans (durée en salle, §19.7) et l'export coach (« duree_min ») suivent.
- Calcul pur `finishMeasure`, `finishPlan`, `lastEntryAt`, `gymMinutesMax`, `setGymMinutes`, `gymMinutes` (`src/session/finishCheck.ts`), `parseMinutes` (`src/session/homeDuration.ts`) ; affichage `HomeDurationDraft` et `HomeDurationEditor` (`src/ui/HomeDuration.tsx`, aussi pour la salle), `ForgottenDialog` (`src/ui/ForgottenDialog.tsx`). Aucune donnée nouvelle (format `schemaVersion` 7 inchangé), aucun effet sur le moteur, le récapitulatif ni les séries.

### 5.20. Programme de la semaine (précision validée, version 1.64.0)

But : coller le programme de la semaine écrit par Claude à partir de l'export pour le coach (§19.13), au lieu de préparer chaque séance à la main. Proposition validée le 22 décembre 2026, en trois versions (1.64.0 à 1.66.0) ; l'accueil (proposition de la séance du programme, badminton, cohabitation) depuis la version 1.65.0, l'export en version 1.66.0.

- **Format collé** (`parseProgram`, `src/plan/programParse.ts`) : une ligne « PROGRAMME · semaine du 21 déc. » facultative (titre), puis des séances dans l'ordre de priorité, sans jour : « SÉANCE 1 · Salle · Dos, épaules, biceps » (lieu Salle ou Maison, puis le titre) ; sous elle, au besoin, « Note : … » (une par séance) et « Pas le lendemain du badminton » (toute activité) ; puis une ligne par exercice, son nom exact de la bibliothèque (« Tirage vertical — Prise serrée »), « · 2 séries » s'il diffère du standard (1 à 10), ou une ligne de cardio (« Tapis de marche 10 min moyenne », lue comme à l'import de notes, §5.7). Tolérant à la mise en forme perdue au copier (puces, tirets, numéros, `**`, `##`, majuscules, accents, séparateurs `·`, `-`, `|`, « (2 séries) ») ; un bloc de code : seul son contenu est lu ; les lignes hors séance (introduction de Claude) sont ignorées et montrées. Exemple conforme aux règles de composition : `PROGRAM_EXAMPLE`, `src/plan/programExample.ts`.
- **Où** : sur l'accueil, sans programme, un bouton secondaire « Coller le programme de la semaine », pleine largeur, sur sa propre ligne, sous la rangée « Préparer ma prochaine séance » / « + Activité » (dans cette rangée de « Préparer ma prochaine séance » et « + Activité », il renvoyait « + Activité » à la ligne même à 600 px : test 240 ; choix signalé à l'utilisateur) ; avec un programme, une carte « Programme de la semaine » (« 1 faite sur 8 », « Programme terminé ») sous « Ma séance prévue », qui ouvre l'écran du programme (`#/programme`). Accès minimal dès la version 1.64.0 (choix signalé à l'utilisateur), la proposition sur l'accueil depuis la version 1.65.0 (ci-dessous).
- **Collage** (`#/programme/coller`, `ProgramPaste`) : « Coller » lit le presse-papiers (Chrome demande l'autorisation la première fois ; masqué sans l'API, refus signalé) ; une zone de texte « Ou colle le texte ici » et « Lire le programme ». Texte et aperçu gardés le temps de l'ouverture de l'appli.
- **Aperçu** (`programDraft`, `src/plan/programDraft.ts`), séance par séance, rien d'enregistré avant validation :
  - exercice reconnu (nom affiché exact, puis le rapprochement de l'import de notes : synonymes, lexique, prise ou angle écrits dans le nom, §11.11 A) : « ✓ Pec deck » ;
  - à vérifier : nom inconnu (« Pas dans ta bibliothèque. Le plus proche : », le plus proche toujours proposé, coefficient de Dice sur les paires de lettres), rapprochement probable (« À vérifier. Proposé : »), variante inconnue (variante standard proposée), nom qui hésite (« Plusieurs exercices possibles : », un bouton par exercice) ; « Prendre : … », « Choisir un autre » (la recherche de l'écran d'ajout, sans quitter l'aperçu), « Retirer » (« Remettre » ensuite). Le programme ne crée jamais d'exercice ;
  - cardio : machine inconnue (une puce par machine des réglages), tapis « incliné » sans niveau (« Moyenne » / « Haute »), durée invalide ; lieu absent ou inconnu : « Lieu à choisir » (Salle / Maison) ;
  - avertissements qui ne bloquent pas : « 2 séries au lieu de 3 », nombre de séries illisible (séries habituelles), une machine (ou une poulie) à la maison, un exercice en double (gardé une fois) ;
  - tant qu'un point reste : « 3 points à vérifier avant d'enregistrer », sans bouton (jamais de bouton inactif) ; ensuite « Enregistrer le programme », ou « Remplacer le programme en cours ». L'aperçu fait office de confirmation. « Modifier le texte » y revient.
  - Un choix fait dans l'aperçu (proposition prise, autre choix) est mémorisé comme synonyme de l'exercice-variante, comme à l'import de notes (§11.7).
- **Programme** (`#/programme`, `ProgramScreen`) : titre et « 1 faite sur 8 » (« Programme terminé »), une carte par séance (« 1 · Salle · Dos, épaules, biceps », « ✓ Faite le 21 déc. », « Pas le lendemain du badminton », ses exercices et son cardio), « Coller un nouveau programme », « Supprimer le programme » (confirmé ; il devient le précédent, les séances faites restent dans l'historique). Titre absent : ses groupes principaux (« Pectoraux, Dos »), ou « Cardio » (choix signalé à l'utilisateur, le lieu étant déjà écrit devant).
- **Séance du programme** (`#/programme/<id>`) : l'écran de préparation de la séance prévue (§5.9), à son titre : puces du lieu, cibles du moteur, ↑ / ↓, « + Exercice » (`#/programme/<id>/ajouter`), « + Cardio », menu « Retirer de la séance » ; sa note et « Pas le lendemain du … » sous le titre ; « Démarrer cette séance » (« Refaire cette séance » une fois faite ; « Reprendre la séance en cours » pendant une séance) ; « Retirer cette séance du programme », confirmé. Vidée, elle reste dans le programme (sans bouton de démarrage). Un exercice créé depuis son écran d'ajout ouvre sa fiche (il n'est pas ajouté d'office, choix signalé à l'utilisateur).
- **Démarrée** : comme la séance prévue (`startFromPlan`, origine `fromPlan.planId` = la séance du programme) : à son lieu, charge et cible du moteur au démarrage, séries du programme (`sets`) à la place du standard, exercice jamais fait à ce lieu gardé, poids de départ à saisir (§5.9). **Faite** quand une séance démarrée à partir d'elle est terminée avec au moins une série ou un cardio (en partie : faite ; annulée : non faite ; refaite : les deux dates). Elle n'est jamais consommée : le programme reste actif jusqu'au collage suivant.
- **Remplacé** par un nouveau collage, à tout moment : l'ancien devient le **précédent** (`replacedAt`), un seul, pour l'export pour le coach (version 1.66.0) ; une séance en cours garde son origine.
- **Export pour le coach (version 1.66.0, §19.13)** : le programme actif pendant la semaine exportée et le précédent, chaque séance faite (date, jour) ou pas, avec ses écarts au texte collé ; le format du programme, les règles de composition et l'exemple (`regles_du_programme`) ; la dernière séance de chaque exercice à la salle et à la maison.
- **Données** : métas `program` et `programPrevious` (`WeekProgram` : `id`, `title?`, `pastedAt`, `updatedAt`, `sessions`, `replacedAt?` ; `ProgramSession` = une séance prévue avec `title`, `note?`, `notAfter?`, `pasted` (éléments tels que collés), `location?`) ; `PlanExercise.sets?` (1 à 10). Sauvegarde : champ facultatif `program` (le programme en cours ; le précédent reste sur l'appareil, choix signalé à l'utilisateur), format `schemaVersion` 7 inchangé ; un exercice inconnu est refusé ; en fusion, le programme de l'appareil est gardé (écart signalé), sinon celui de la sauvegarde ; un remplacement global le remplace. Aucun effet sur le moteur, le récapitulatif ni les bilans.
- **Accueil (précision validée, version 1.65.0)** :
  - **File d'attente du lieu choisi** (puces « Salle » / « Maison », Maison avant 10 h et Salle ensuite depuis la version 1.67.1, §5.10) : la séance prévue de ce lieu s'il y en a une, puis les séances non faites (et non vides) du programme, dans leur ordre ; la séance proposée est la première qui n'est pas **écartée** par une activité faite la veille (« Pas le lendemain du badminton », toute activité : habituelle confirmée, ponctuelle, ou habituelle d'hier **encore sans réponse**, comptée comme faite ; un « Non » la rétablit). Toutes écartées : rien de proposé, « Démarrer une séance » (séance libre).
  - **« Démarrer »**, en un appui : « Démarrer la séance » et, sur sa seconde ligne, « Salle · Pectoraux, triceps, épaules » (une seule ligne, tronquée au besoin : le bouton garde ses 88 px) ; la séance prévue unique garde « Démarrer la séance prévue », avec son lieu et ses groupes dessous (version 1.68.1). Dessous : « Séance libre », les puces du lieu, puis **les puces des séances du lieu** (« Autre séance, à la salle : » ; sans proposition, « Séances à la salle : ») : « Ma séance prévue », « 3. Jambes · après badminton », « 4. Dos », la proposée enfoncée ; un appui en choisit une autre (pas mémorisée, oubliée en changeant de lieu ou en relançant). Une ligne discrète par séance écartée : « Jambes passée : pas le lendemain du badminton. ».
  - **Carte de la séance proposée** du programme (« 4 · Salle · Dos », ses exercices et son cardio, sa note), sous « Ma séance prévue » : elle ouvre sa préparation ; puis la carte « Programme de la semaine ».
  - **Deux séances prévues** (version 1.68.0) : deux boutons, quel que soit le lieu choisi (§5.9).
  - **Séance prévue unique** : elle passe en tête de la file de son lieu ; une séance prévue à la maison n'est donc proposée que « Maison » choisi (1 appui avant 10 h, « Maison » y étant proposée d'office depuis la version 1.67.1, 2 appuis ensuite ; avant la version 1.65.0, « Démarrer la séance prévue · à la maison » quel que soit le lieu choisi, choix signalé à l'utilisateur) ; sa carte reste affichée.
  - **Séance pour compléter la semaine** (§5.15) masquée tant que le programme a des séances non faites.
  - Calcul pur `activitiesYesterday`, `programQueue`, `proposedEntry`, `programPending` (`src/plan/programQueue.ts`).
- Calcul pur (`parseProgram`, `programDraft`, `draftBlockers`, `finalizeProgram`, `programSessionDone`, `doneCount`, `replaceProgram`, `programErrors`, `src/plan/program*.ts`) ; écrans `ProgramPaste`, `ProgramScreen`, `PlanScreen` (`programSessionId`), `ExercisePicker` (`programSessionId`), cible commune `usePlanTarget` (`src/ui/planTarget.ts`).

## 6. Chronomètre global de séance

Mettre en place un seul chronomètre global.

Il démarre automatiquement au début de la séance et s'arrête uniquement lorsque la séance est terminée.

Il ne doit pas être réinitialisé entre les séries ou les exercices.

Il doit continuer à représenter le temps écoulé pendant les repos, les changements de machine et les interruptions temporaires de l'application.

Enregistrer l'horodatage de début et calculer le temps écoulé à partir de cet horodatage. Ne pas se contenter d'incrémenter un compteur en mémoire.

Restaurer un chronomètre cohérent après fermeture, rechargement ou passage en arrière-plan.

À la maison (§5.10), le même chronomètre depuis la version 1.61.0 ; la durée retenue peut ne pas être celle mesurée (saisie après coup, §5.18). Lieu changé en cours de séance (version 1.30.0) : l'heure de début est gardée, le chronomètre de la salle compte depuis le début.

Séance complétée le jour même (§5.12) : le chronomètre reprend la durée de la première période, la pause n'est jamais comptée ; la durée totale est la somme des périodes. La séance oubliée (plus de 4 heures) se mesure de la même façon.

**Séance oubliée :** si, à la réouverture (lancement de l'appli, ou, depuis la version 1.62.0, retour au premier plan), une séance est en cours depuis plus de 4 heures, proposer de la terminer en indiquant l'heure de fin réelle (préremplie avec l'heure de la dernière modification), ou de la poursuivre. Ne jamais la terminer ni la supprimer automatiquement. En dessous de 4 heures, au-delà de 3 h à la salle ou de 90 min à la maison, le volet de fin propose la durée jusqu'à la dernière saisie (§5.19).

Conserver la date, les heures de début et de fin, la durée totale et les performances détaillées.

Aucun chronomètre de repos n'est nécessaire dans la première version.

## 7. Moteur de surcharge progressive

**Cette partie est essentielle. Toutes les décisions de progression doivent respecter exactement les règles suivantes. En cas de doute, appliquer la règle la plus prudente (consolidation) et me le signaler.**

Le moteur fonctionne automatiquement à partir de l'historique enregistré. Il ne demande pas à l'utilisateur d'analyser ses statistiques ni de valider manuellement une progression.

### 7.1. Vocabulaire

- **Exercice-variante** : un exercice dans une variante précise. Chaque exercice-variante a son propre historique et ses propres compteurs.
- **Palier** : le couple (poids, cible de répétitions) pour un exercice-variante. Exemple : 45 kg à 3×9.
- **Performance** : les répétitions réellement effectuées à chaque série, plus le ressenti global, pour un exercice-variante dans une séance.
- **Séance complète** : toutes les séries prévues ont été enregistrées (3 par défaut).
- **Séance standard** : séance complète, faite avec le nombre de séries standard de l'exercice (3 par défaut) et la cible recommandée par le moteur.

### 7.2. Plage de répétitions

Par défaut :

- 3 séries.
- Plage de 8 à 12 répétitions par série.

Progression habituelle :

1. 3×8.
2. 3×9.
3. 3×10.
4. 3×11.
5. 3×12.
6. Augmentation de poids après validation.
7. Retour à 3×8 avec la nouvelle charge.

Ne pas proposer de cible inférieure à 8 ou supérieure à 12 dans le parcours standard.

Des réglages spécifiques (plage, nombre de séries) peuvent exister pour certains exercices, sans modifier la plage standard par défaut. Les règles ci-dessous s'appliquent alors avec les bornes de l'exercice.

### 7.3. Correspondance des ressentis

Le ressenti est stocké sur l'échelle à cinq niveaux. Les symboles des notes importées sont convertis ainsi :

| Symbole | Ressenti stocké |
|---|---|
| `++` | Très bien passé |
| `+` | Bien passé |
| `+=` | Moyen (entre « bien passé » et « moyen ») |
| `=` | Moyen |
| `-=` | Mal passé |
| `--` | Très mal passé |
| absent | Inconnu |

Tout autre symbole est signalé à l'import et soumis à confirmation, jamais deviné.

Le symbole d'origine d'une performance importée (par exemple `+=`) est conservé avec elle et affiché dans l'historique.

**Précision validée (version 1.12.2) :** un symbole connu impose son ressenti ; `+=` est toujours Moyen (orange), jamais lu comme `+`.

- Dans l'aperçu d'import, un ressenti choisi à la main qui contredit un symbole connu le remplace : le symbole n'est alors pas enregistré. Un symbole inconnu reste conservé avec le ressenti choisi.
- Correction automatique, appliquée une seule fois à une base existante : toute performance dont le symbole d'origine est `+=` et dont le ressenti n'est pas Moyen passe à Moyen, puis le profil est recalculé. Aucun autre ressenti n'est touché. Une sauvegarde restaurée reçoit la même correction.

### 7.4. Calcul du statut (vert / orange / rouge)

Le statut est calculé pour chaque performance, de façon déterministe, selon cette table. Appliquer les règles dans l'ordre : la première qui s'applique détermine le statut.

| Ordre | Condition | Statut |
|---|---|---|
| 1 | Séance incomplète (moins de séries que prévu) | Orange |
| 2 | Au moins 2 séries sous la cible | Rouge |
| 3 | Ressenti « Très mal passé » | Rouge |
| 4 | Exactement 1 série sous la cible | Orange |
| 5 | Toutes les séries à la cible et ressenti « Moyen », « Mal passé » ou « Inconnu » | Orange |
| 6 | Toutes les séries à la cible et ressenti « Bien passé » ou « Très bien passé » | Vert |

Conséquences :

- Seule une performance verte peut compter comme validation.
- Le ressenti seul ne rend jamais une performance verte : il faut aussi toutes les répétitions.
- Des répétitions complètes avec `=` ou `-=` donnent orange : on consolide le palier.
- Une séance incomplète est orange : elle ne valide rien et n'entre pas dans le décompte des séances rouges (§7.8).

La couleur affichée pour un exercice dans la bibliothèque et les fiches est celle de sa **dernière performance**.

### 7.5. Validation d'un palier : deux séances vertes consécutives

Pour chaque exercice-variante, le moteur maintient un compteur de **validations vertes consécutives au palier actuel**.

- Une performance verte, standard, au palier actuel : compteur + 1.
- Une performance orange ou rouge au palier actuel : compteur remis à 0.
- Un changement de palier (poids ou cible différents) : compteur remis à 0 pour le nouveau palier.
- Une même séance ne peut jamais être comptée plusieurs fois.

Quand le compteur atteint **2** :

- Si la cible est inférieure à 12 : la prochaine cible est la cible + 1, au même poids.
- Si la cible est 12 : la prochaine recommandation est l'augmentation de poids (§7.6).

Exemple à 45 kg :

| Séance | Performance | Compteur | Décision |
|---|---|---|---|
| 1 | 8-8-8, Bien passé (vert) | 1 | Conserver 3×8 |
| 2 | 8-8-8, Très bien passé (vert) | 2 | Proposer 3×9 |
| 3 | 9-9-9, Bien passé (vert) | 1 | Conserver 3×9 |
| 4 | 9-9-9, Moyen (orange) | 0 | Conserver 3×9 |
| 5 | 9-9-9, Bien passé (vert) | 1 | Conserver 3×9 |
| 6 | 9-9-9, Bien passé (vert) | 2 | Proposer 3×10 |

L'historique complet n'est jamais supprimé : seul le compteur de validations consécutives est remis à zéro.

### 7.6. Augmentation du poids

**Il faut deux séances distinctes, consécutives, vertes et standard à 3×12 au même poids avant de proposer une augmentation de charge.** C'est la même règle qu'au §7.5, appliquée au palier 12.

Une seule séance à 3×12 ne suffit jamais. Une séance orange ou rouge à 3×12 ne compte pas.

Une fois les conditions validées :

1. Recommander de **passer au poids supérieur**, sans indiquer de valeur.
2. Au démarrage de l'exercice, je saisis la nouvelle charge réellement utilisée.
3. La cible revient à 3×8 avec cette nouvelle charge.
4. Recommencer le cycle de validation.
5. Conserver tout l'historique des anciennes charges.

Les écarts de charge varient selon les machines et les poids libres, et je ne les connais pas à l'avance. Le moteur ne calcule donc jamais de poids cible, ne gère aucun incrément et n'invente aucune valeur.

### 7.7. Choix de l'utilisateur et séances atypiques

L'utilisateur peut refuser la recommandation, conserver la charge ou la changer ponctuellement. Le moteur :

- Enregistre la performance réelle au poids réellement utilisé.
- Calcule toujours la suite à partir de la **dernière charge et de la dernière cible réellement utilisées**.
- Ne contourne jamais les règles : un palier choisi manuellement démarre son propre compteur à 0.

Règle de cible lors d'un changement de charge, recommandé ou non :

- Charge saisie **supérieure** à la précédente : cible 3×8.
- Charge saisie **inférieure** à la précédente : cible de répétitions conservée.
- Charge **identique** alors qu'un changement était recommandé : la recommandation est considérée comme refusée ; palier et cible inchangés, la recommandation reste affichée à la séance suivante.

Une séance non standard (nombre de séries ou cible modifiés ponctuellement, séance interrompue) est enregistrée et visible dans l'historique, mais ne compte jamais comme validation. Elle remet à 0 le compteur de validations du palier actuel uniquement si elle est faite à ce palier et qu'elle est orange ou rouge.

Un changement de machine ou de variante crée un historique distinct lorsque les performances ne sont pas comparables.

### 7.8. Réduction du poids

Le moteur maintient un compteur de **séances rouges consécutives** par exercice-variante, au même poids.

- Une performance rouge : compteur + 1.
- Une performance verte ou orange (hors séance incomplète et séance « Mal passé ») : compteur remis à 0.
- Une séance incomplète ne modifie pas ce compteur.
- **Séance « Mal passé » neutre (précision validée, version 1.42.0)** : une performance orange avec le ressenti « Mal passé » (toutes les séries à la cible, ou une seule en dessous) ne modifie pas ce compteur, comme une séance incomplète : elle n'efface plus les rouges d'avant. « Mal », « Très mal », « Mal », « Très mal »… mène à la baisse à la 4ᵉ rouge (8ᵉ séance) ; avant, le compteur retombait à 0 à chaque « Mal ». Une rouge (deux séries sous la cible, ou « Très mal ») compte toujours ; « Moyen », un ressenti inconnu et une verte remettent toujours le compteur à 0 ; « Mal » seul, même répété, ne déclenche jamais de baisse. Option retenue (« B1 ») après simulation sur les vraies données et sur des séquences fictives, la seule sans baisse injustifiée (mauvaise passe, malade une semaine, débutant bloqué, ressenti oublié) ; écartées : « Mal » avec une série manquée compté rouge, 4 séances non vertes dont 2 rouges. Vraies données (exports du 27/10, du 30/10 et du 6/11) : aucun écart (`neutralForReds`, `src/engine/progression.ts`). Même règle au poids du corps et en secondes (cible −1, §7.13). Les bilans parlent donc de « série », jamais de rouges « de suite » (version 1.42.1, §19.3, §19.7) : « série de 4 rouges à 100 kg → poids inférieur recommandé », « (série en cours : 3 rouges à 100 kg) », « série en cours : 2 rouges », comme la fiche (§5.3.2).

Quand le compteur atteint **4** :

- Recommander de **passer au poids inférieur**, sans indiquer de valeur ; je saisis la nouvelle charge au démarrage de l'exercice.
- Conserver la cible de répétitions du palier en cours.
- Remettre les compteurs à 0 pour le nouveau palier.

Une, deux ou trois séances rouges ne provoquent jamais de baisse de charge : la charge et la cible sont conservées.

### 7.9. Reconstruction et corrections

Le profil de progression (§9) n'est jamais modifié de façon incrémentale « à la main » : il est **recalculé en rejouant l'historique dans l'ordre chronologique**, séance par séance, avec les règles ci-dessus.

L'ordre chronologique est déterministe : tri par date, puis par heure de début lorsqu'elle est connue, puis par date d'enregistrement dans l'application. Plusieurs séances le même jour restent donc toujours dans le même ordre. Le même ordre s'applique partout (version 1.41.2) : historique (du plus récent au plus ancien), « Dernière fois » de la fiche, exercices récents ; une séance sans heure passe après celles du même jour dont l'heure est connue, une activité se range à son heure de début (`compareSessions`, `compareHistory`).

Toute modification d'une séance passée, tout import et toute suppression déclenchent ce recalcul pour les exercices-variantes concernés.

À historique et réglages identiques, le moteur doit toujours produire exactement les mêmes statuts, compteurs et recommandations.

### 7.10. Priorité des règles

Pour déterminer la prochaine cible :

1. Calculer le statut de la dernière performance (§7.4).
2. Mettre à jour les compteurs de validation (§7.5) et de rouge (§7.8).
3. Si 4 rouges consécutives : proposer la baisse (§7.8).
4. Sinon, si 2 vertes consécutives au palier : proposer la cible + 1 ou l'augmentation de poids (§7.5, §7.6).
5. Sinon : conserver le palier actuel.

Si une condition manque, interdire la progression correspondante.

### 7.11. Précisions validées

Ces règles précisent les §7.1 à §7.10. Elles ont été validées et s'appliquent telles quelles.

**A. Cible attendue et séance standard.** La cible attendue d'une séance dépend de la charge saisie :

- Charge identique au palier actuel : cible du palier, ou cible + 1 si le moteur recommande « +1 répétition ».
- Charge supérieure : borne basse de la plage de l'exercice (8 par défaut).
- Charge inférieure : cible du palier actuel conservée.

Une séance est **standard** si et seulement si elle est complète, faite avec le nombre de séries standard de l'exercice-variante, à la cible attendue, et sans changement de charge non recommandé. Une charge supérieure n'est conforme que si « poids supérieur » est recommandé ; une charge inférieure, que si « poids inférieur » est recommandé.

**B. Changement de charge non recommandé.** Une séance faite à une autre charge sans recommandation correspondante crée un nouveau palier (charge et cible réellement utilisées) avec un compteur de validations à 0. Cette séance ne valide rien ; la séance suivante à ce palier peut valider. À l'inverse, la première séance faite à une charge recommandée (supérieure ou inférieure), à la cible attendue, est standard et compte normalement.

**C. Cible choisie manuellement.** Une cible différente **à la fois** de la cible du palier actuel et de la cible recommandée crée un nouveau palier (charge et cible réellement utilisées), qui devient le palier courant avec un compteur de validations à 0. Cette séance ne valide rien ; la séance suivante à ce palier peut valider.

**D. Recommandation refusée.** Refaire le palier actuel (même charge, même cible) alors que le moteur recommande « +1 répétition », « poids supérieur » ou « poids inférieur » est un refus. Une séance de refus n'est pas standard, ne valide rien et ne change pas le palier.

- Refus avec une performance verte : compteur de validations inchangé, recommandation toujours active.
- Refus avec une performance orange ou rouge : compteur de validations remis à 0 (§7.5) ; la recommandation « +1 répétition » ou « poids supérieur » disparaît.
- Refus d'une baisse : une nouvelle rouge incrémente le compteur de rouges et maintient la recommandation ; une séance « Mal passé » (orange) la laisse telle quelle (version 1.42.0, §7.8) ; une verte ou une autre orange complète remet ce compteur à 0 et la recommandation disparaît.

**E. Compteur de rouges.** Toute performance rouge au même poids compte, qu'elle soit standard ou non. Un changement de cible au même poids ne remet pas ce compteur à 0. Un changement de poids le remet à 0 ; la séance faite au nouveau poids compte 1 si elle est rouge.

**F. Séance incomplète.** Une séance incomplète au palier actuel est orange : elle remet le compteur de validations à 0 et ne modifie pas le compteur de rouges. Un exercice sans aucune série est toujours retiré à la fin de la séance (§5.6, version 1.28.0) ; resté dans une séance terminée (rétabli par une version antérieure), il est ignoré par le moteur (aucun statut, aucun effet), comme une performance partielle.

**G. Première performance.** La toute première performance non partielle d'un exercice-variante fixe le palier de départ. Elle est standard si elle est complète, avec le nombre de séries standard et une cible comprise dans la plage de l'exercice (8 à 12 par défaut), même si cette cible n'est pas la borne basse. C'est notamment le cas d'un historique importé qui commence en cours de cycle.

**H. Historique partiel.** Une performance partielle (par exemple un poids sans répétitions) est ignorée par le moteur : aucun statut, aucune couleur, aucun effet sur le palier ni sur les compteurs. Elle reste visible dans l'historique, sans pastille. Un exercice jamais réalisé n'a pas de pastille.

**I. Cible hors plage.** Le moteur ne propose jamais de cible au-delà de la borne haute. À partir de la borne haute (y compris une cible manuelle supérieure), deux validations conduisent à « poids supérieur ». Sous la borne basse, la progression +1 s'applique normalement.

**J. Égalité de poids.** Deux poids sont égaux s'ils sont identiques une fois arrondis à 0,01 kg (52,5 = 52.50).

### 7.12. Exercices assistés (précision validée)

Certains exercices sont assistés (dips assistés, tractions assistées, tous deux dans la bibliothèque) : la charge saisie est une **aide**, et plus elle est basse, plus l'exercice est dur. Chaque exercice-variante possède un réglage « assisté » (désactivé par défaut).

Pour une variante assistée, le sens de la charge est inversé dans toutes les règles du §7 :

- « Poids supérieur » devient **« Moins d'aide »** : la charge à saisir est plus basse.
- « Poids inférieur » devient **« Plus d'aide »** : la charge à saisir est plus haute.
- Règle de cible du §7.7 et du §7.11 A : moins d'aide (charge plus basse) → retour à la borne basse (3×8) ; plus d'aide (charge plus haute) → cible conservée.
- Changement de charge non recommandé (§7.11 B) : apprécié dans ce même sens (moins d'aide sans recommandation « moins d'aide », ou plus d'aide sans recommandation « plus d'aide »).
- La protection contre les fautes de frappe (écart de plus de 50 %, §5.3) s'applique normalement.

L'interface parle d'« aide » pour ces variantes (champ « Aide (kg) », fiche marquée « exercice assisté »). À l'import, une charge signalée comme aide dans la source est rapprochée du réglage de l'exercice ; une incohérence est signalée.

### 7.13. Exercices au poids du corps (précision validée, version 1.24.0)

Réglage « Poids du corps » par exercice-variante (`bodyweight`, comme « assisté », §7.12 ; les deux s'excluent) : crunch au sol, crunch oblique touche talons, relevés de jambes allongé (§4.0, version 11).

- **Aucune charge** : la performance est enregistrée avec une charge nulle (0), autorisée pour ces variantes seulement (moteur, correction d'une séance passée, sauvegarde : charge nulle ailleurs, ou charge au poids du corps, refusées). Pas de champ de poids ni de poids de départ ; jamais « 0 kg » affiché (carte, dernière fois, fiche, historique, détail, récapitulatif de fin, bilans, records : « 3 × 25 »). La fiche le signale (« Poids du corps : progression par les répétitions (10 à 40) ») et n'a que le graphique des répétitions.
- **Plage par défaut : 10 à 40 répétitions**, réglable par exercice (Rép. min / Rép. max) ; 3 séries.
- **Mêmes règles** que le §7 (statut, deux vertes consécutives, rejeu complet), sur les répétitions seulement :
  - deux validations : cible + 1 (« ↑ +1 rép. ») ;
  - au plafond de la plage (y compris une cible manuelle au-delà) : la cible reste au plafond, mention « = Plafond atteint » ; refaire le plafond suit la recommandation (pas un refus) et valide encore ; jamais de poids supérieur ;
  - quatre rouges consécutives : **cible − 1** (« ↓ −1 rép. », kind `reps_down`), jamais sous la borne basse (au plancher, palier conservé). Suivie : nouveau palier, compteurs repartant de 0 (la séance compte 1 rouge si elle est rouge), comme une baisse de charge (§7.8). Refusée (palier refait) : une nouvelle rouge la maintient, une verte ou une orange complète la retire (§7.11 D).
- Records (§19.9) : le plus de répétitions, puis le plus de séries. Bilans (§19.7) : progressions sans charge (« 3×24 → 3×25 »), « série de 4 rouges → cible −1 rép. recommandée ».
- Réglage figé dès qu'une variante a un historique (charges incompatibles) ; cocher « Poids du corps » passe une plage restée par défaut de 8–12 à 10–40 (et inversement).
- Les exercices à charge ne changent pas : moteur, statuts et recommandations identiques (vérifié sur les vraies données de l'utilisateur, instantané de la version 1.23.2 dans `perso/`).

**Exercices en secondes (précision validée, version 1.25.0)** : réglage « En secondes (gainage) » (`seconds`, toujours avec `bodyweight`) : la planche (§4.0, version 12). La « cible de répétitions » est une durée par série, en secondes ; pas de chronomètre (choix de l'utilisateur) : la durée tenue se saisit.

- Plage par défaut **20 à 60 s** (Durée min / Durée max, réglable jusqu'à 600 s), 3 séries ; mêmes règles que le poids du corps, par **pas de 5 s** : deux validations → +5 s (« ↑ +5 s », jamais au-delà du plafond : 55 → 58 s si la plage s'arrête à 58) ; au plafond, « = Plafond atteint » ; quatre rouges → −5 s (« ↓ −5 s », jamais sous la borne basse).
- Saisie : séries préremplies à la cible, − / + par 5 s (jamais au-delà de la cible), « Valider les 3 séries » ; le compteur affiche la valeur seule (« 20 », l'unité est lue par le lecteur d'écran) pour que « Valider » tienne sur la ligne, la cible « 3 × 20 s » étant juste au-dessus ; séries à venir « 20 s ».
- Affichage en secondes partout : carte, séance prévue, fiche (« Gainage : progression par la durée (20 à 60 s) », graphique « Durée par série »), historique (« 20-20-20 s », « cible 3 × 20 s »), détail et sa correction (« Secondes », « Cible (s) »), récapitulatif de fin, records (« 3 × 45 s »), bilan (« 25 → 30 s ») et bilans de la période (« 3×40 s → 3×45 s », « cible −5 s recommandée »). Jamais « 0 kg ».
- Réglage figé dès qu'une variante a un historique ; cocher « En secondes » coche « Poids du corps » et passe une plage restée par défaut à 20–60 s. Une sauvegarde avec `seconds` sans `bodyweight` est refusée. Exercices en répétitions et à charge inchangés (instantané des vraies données identique).

### 7.14. Suivi à la maison (précision validée, version 1.26.0)

Les charges de la maison (haltères légers) ne sont pas comparables à celles de la salle : un exercice-variante **à charge** a deux suivis.

- **Suivi de la salle** : l'exercice-variante, comme avant ; les séances à la maison n'y entrent jamais (son état est exactement celui qu'il aurait sans elles).
- **Suivi de la maison** (clé `<variante>@maison`) : mêmes règles du §7 (statuts, deux vertes, quatre rouges, rejeu), sur les seules séances à la maison. Plage par défaut : borne basse de la salle (8) à **15** (au moins la borne haute de la salle), réglable par exercice dans Modifier (« Maison : rép. min » / « Maison : rép. max », `homeMinReps` / `homeMaxReps`, enregistrés seulement s'ils diffèrent du défaut). Séries et réglage « assisté » de la variante. Après deux vertes à 3×15, « poids supérieur » : l'utilisateur garde la charge s'il est au maximum de ses haltères (choix de l'utilisateur). Première fois à la maison : poids de départ demandé.
- **Poids du corps et secondes** (§7.13) : un seul suivi, salle et maison mêlées.
- **Records** (§19.9) par suivi : un record de la maison ne bat jamais celui de la salle.
- **Fiche** : « Prochaine cible à la salle » et, s'il existe un suivi de la maison, un second bloc « Prochaine cible à la maison » (dernière fois, record, cible) ; le graphique d'un exercice à charge ne montre que la salle.
- Bilan de progression (§19.3) et bilans de la période (§19.7) : le suivi de la maison est classé et rapporté à part, nommé « Curl biceps haltères (maison) » ; les dernières évolutions ne comparent jamais un palier de la maison à un palier de la salle.

## 8. Affichage du statut : trois couleurs uniquement

Afficher trois couleurs pour indiquer l'état de progression, calculées par le moteur selon le §7.4.

- **Vert** : performance réussie et bien vécue. Le vert ne signifie pas qu'il faut augmenter : c'est le compteur de validations qui décide.
- **Orange** : palier à consolider.
- **Rouge** : performance insuffisante ou très difficile. Aucune progression ; baisse seulement après 4 rouges consécutives.

Règles d'affichage :

- Trois couleurs seulement.
- Pas de phrase descriptive à côté du statut, comme « Dernier ressenti : très bien passé » ou « Niveau maîtrisé ».
- Couleurs identiques dans la bibliothèque, les fiches d'exercice et l'écran de séance.
- Contraste élevé en mode sombre ; la couleur ne doit pas être le seul indice (forme ou pictogramme discret en complément, pour la lisibilité).
- Couleur calculée automatiquement et non modifiable manuellement.
- Poids, séries, répétitions et prochaine cible toujours visibles.

La couleur ne déclenche jamais directement une progression.

## 9. Profil global de progression

Créer un profil global qui mémorise l'état actuel de chaque exercice-variante.

Pour chaque exercice-variante, conserver notamment :

- Les charges utilisées.
- Les répétitions réellement effectuées par série.
- Les séries complétées.
- Le ressenti global.
- Le statut calculé.
- Le compteur de validations vertes consécutives au palier actuel.
- Le compteur de séances rouges consécutives.
- La dernière performance.
- Le palier actuel.
- La prochaine cible recommandée (cible de répétitions, et éventuellement « poids supérieur » ou « poids inférieur »).

Ce profil est une donnée dérivée : il doit pouvoir être entièrement reconstruit à partir des séances et des réglages persistés (§7.9). Il peut être mis en cache pour la rapidité, mais le cache n'est jamais la source de vérité.

Il alimente la bibliothèque et les séances futures.

## 10. Historique et réutilisation des séances

Créer un historique chronologique des séances, avec :

- Nom.
- Date.
- Heure de début et de fin (lorsque connues).
- Durée.
- Exercices et variantes.
- Poids.
- Nombre de séries.
- Répétitions réellement effectuées par série.
- Ressenti global de chaque exercice.
- Origine : saisie dans l'application ou importée.

Permettre de rechercher une séance par son nom (nom affiché, §5.14, ou date d'une séance non renommée) et de consulter ses détails.

Permettre de renommer et de corriger une séance passée. **Précision validée :** la date d'une séance passée est modifiable ; la séance est alors rejouée à sa nouvelle place chronologique (§7.9). Son début et sa fin passent au nouveau jour, à la même heure (version 1.41.4) : le récapitulatif, les bilans, les séries par semaine et le moteur la rangent tous dans sa nouvelle semaine. Une séance sans heure reste sans heure ; une séance non renommée reçoit le nom par défaut de sa nouvelle date, pour que la recherche par date la trouve (choix signalé à l'utilisateur).

Permettre de supprimer une séance passée, après confirmation explicite, depuis son détail seulement (la liste, regroupée par mois, n'a aucun bouton, §3.5). La suppression déclenche le recalcul du profil (§7.9).

Permettre de créer une nouvelle séance à partir d'une séance historique.

**Réutiliser une ancienne séance doit créer une nouvelle séance sans jamais modifier l'originale.**

Lorsqu'une séance est réutilisée :

- Les anciens exercices sont préremplis.
- Les poids et cibles sont recalculés à partir du profil global actuel.
- Les performances historiques restent consultables.
- L'ancienne séance n'est jamais comptée une deuxième fois comme validation.

Toute modification de l'historique déclenche le recalcul des recommandations concernées.

Le lieu d'une séance passée (salle ou maison) se change dans son détail (§5.10) ; les heures n'y sont pas affichées pour une séance à la maison, sa durée l'est, dans un champ modifiable (« Durée : 14 min », « Modifier », version 1.61.0, §5.18). À la salle, sa durée se corrige aussi dans son détail (« Durée : 1 h 05 », « Modifier » ; la fin devient début + durée, version 1.62.0, §5.19).

Une séance du jour se complète depuis son détail (« Compléter cette séance », bouton principal, §5.12).

## 11. Import de données : JSON et notes en texte brut

**L'application doit pouvoir récupérer mon historique existant sans que je sois obligé de tout ressaisir.**

Prévoir deux modes d'import complémentaires :

1. Import d'un fichier JSON ou collage de contenu JSON.
2. Import de notes de séances en texte brut, copiées-collées depuis ChatGPT, un bloc-notes ou un autre outil.

L'import de notes libres est une fonctionnalité essentielle, pas un simple bonus.

### 11.1. Interface d'import

Écran « Importer / exporter » (`#/donnees`), dans l'onglet Plus et en bas des réglages (§3, §3.5).

Elle doit permettre :

- De sélectionner un fichier JSON. **Précision validée (Android)** : le champ fichier n'impose aucun type (`accept="*/*"`), car Android n'annonce pas toujours un .json reçu par mail ou Drive comme `application/json` (souvent `application/octet-stream`). Le contenu est validé après lecture : un fichier vide, binaire, trop volumineux ou un .json illisible ou tronqué est refusé avec un message clair, sans rien modifier ; un JSON qui n'est pas une sauvegarde suit le chemin habituel (§11.9).
- De coller directement du JSON dans un champ de texte.
- De coller des notes de séances en texte brut.
- D'afficher un aperçu des informations détectées.
- De corriger les erreurs d'interprétation.
- De confirmer l'import.

L'objectif est de pouvoir coller mes notes, vérifier rapidement les résultats et confirmer, sans reformater manuellement les données.

Un fichier d'exemple, `docs/exemples/seance-exemple-1.json`, contient la séance du §11.3 dans un format JSON simple. Il est fourni dans le dépôt. L'import JSON doit l'accepter (directement ou après adaptation proposée dans l'aperçu), et il doit servir de donnée de test.

### 11.2. Un bloc collé = une séance

**Un bloc de notes collé correspond à une seule séance.** Avant de confirmer l'import, l'application demande la date de cette séance (champ date unique, prérempli avec aujourd'hui mais à confirmer explicitement). Si une date figure dans le texte, la proposer à la place.

Pour importer plusieurs séances, je colle et confirme les blocs les uns après les autres.

### 11.3. Exemple de notes réelles à reconnaître

Le système doit être capable de traiter ce bloc, qui correspond à une séance :

```
Seated row horizontal
3x8x48kg =

Epaules latéral raise
3x8x9kgs ++

Biceps poulie corde
3×8x15 kgs ++

Biceps curl banc incliné 70°
3×8×10 kgs -=

Lat pulldown vertical
3×9×36 kgs -=

Triceps sur banc assis 1 haltere
3x8x14 kgs ++
```

L'import doit comprendre les noms d'exercices, les nombres de séries, les répétitions, les poids et les symboles de ressenti.

### 11.4. Interprétation des notations

Reconnaître les variantes d'écriture suivantes, entre autres :

- `3x8x52kg`
- `3×8×52 kgs`
- `3 séries de 8 à 52 kg`
- `3x8x52kg ++`
- `3×9×36 kgs -=`

Tolérer les espaces, les accents, les majuscules, les minuscules, les décimales (`52,5` ou `52.5`) et les différences entre le caractère `x` et le symbole `×`.

Ne pas confondre les trois informations numériques : nombre de séries × répétitions par série × poids.

Une notation `3x8x52kg` signifie : cible de 8, et 8 répétitions réellement faites sur chacune des 3 séries (8-8-8) à 52 kg. C'est donc une séance complète au palier 52 kg / 3×8.

Si les répétitions diffèrent selon les séries (par exemple `8-8-7 x 52kg`), permettre leur saisie détaillée. Si le format est ambigu, le signaler dans l'aperçu au lieu d'inventer.

### 11.5. Symboles de ressenti

Les symboles sont convertis selon la table du §7.3. Rappel de leur sens :

- `++` : très bien passé, j'aurais probablement pu faire un peu plus.
- `+` : bien passé.
- `=` : neutre, rien de particulier ; on consolide le palier.
- `-=` : plutôt difficile, dans le bas de ma capacité du jour.
- `--` : très mal passé.

Les symboles inconnus sont signalés et soumis à confirmation, jamais devinés.

Les ressentis importés sont conservés fidèlement.

### 11.6. Les séances importées comptent pour la progression

**Une séance importée est évaluée avec exactement les mêmes règles qu'une séance saisie dans l'application** (§7.4).

Exemple : `3x8x52kg ++` donne 8-8-8 à la cible de 8 avec « Très bien passé », donc une performance verte qui compte comme **1 validation** au palier 52 kg / 3×8.

À l'inverse, `3x8x52kg =` est orange et `3x8x52kg` sans symbole a un ressenti inconnu, donc orange : ni l'une ni l'autre ne valide.

Les séances importées sont insérées dans l'ordre chronologique selon leur date, puis le profil est recalculé (§7.9).

### 11.7. Reconnaissance des exercices

Utiliser la bibliothèque et ses synonymes pour associer les noms importés aux exercices existants.

Exemples de correspondances candidates :

- `Seated row horizontal` → Tirage horizontal machine (appui pectoral).
- `Lat pulldown vertical` → Tirage vertical.
- `Biceps poulie corde` → Curl biceps poulie corde, distinct du curl aux haltères.
- `Biceps curl banc incliné 70°` → Curl biceps banc incliné, en conservant la variante 70°.
- `Epaules latéral raise` → Élévations latérales haltères ou machine : matériel non précisé, l'aperçu demande de choisir (§4.0).
- `Triceps sur banc assis 1 haltere` → Extension triceps haltère assis.

Ce sont des propositions, pas des associations à imposer. Si plusieurs exercices ou variantes sont plausibles, afficher les options et demander de choisir.

Une fois une association confirmée, la mémoriser comme synonyme pour les imports suivants.

Si aucune correspondance fiable n'est trouvée, permettre de créer un exercice personnalisé.

Ne jamais mélanger automatiquement les historiques de variantes non comparables.

### 11.8. Sécurité et aperçu de l'import

Avant la confirmation, afficher un aperçu lisible comportant :

- La date et le nom de la séance.
- Les exercices reconnus et les variantes sélectionnées.
- Les poids et répétitions.
- Les ressentis reconnus.
- Le statut que chaque performance obtiendra.
- Les champs manquants ou ambigus.
- Les doublons potentiels.

Permettre de corriger les données ambiguës avant confirmation.

Ne jamais inventer des poids, des répétitions, des dates ou des ressentis absents. Si une ancienne note contient seulement un poids, l'enregistrer comme historique partiel, qui ne compte pas comme validation.

Conserver le texte original des notes avec la séance importée, pour pouvoir vérifier l'interprétation.

### 11.9. Doublons

Une séance est un doublon potentiel si une séance existe déjà à la même date avec les mêmes exercices, poids et répétitions. Les doublons potentiels sont signalés dans l'aperçu et ne sont importés qu'après confirmation explicite. Une même séance n'est jamais comptée deux fois.

Si le format JSON est inconnu, tenter d'en détecter la structure et présenter les corrections nécessaires au lieu d'échouer silencieusement.

### 11.10. Export JSON

Prévoir un export complet de l'application au format JSON, contenant les données nécessaires à une restauration :

- Séances et identifiants.
- Dates, heures et durées.
- Exercices et variantes.
- Poids et répétitions par série.
- Ressentis et textes originaux importés.
- Exercices personnalisés, synonymes appris et métadonnées.
- Réglages.
- Taille et historique des pesées (§20).
- Réglages des bilans de la semaine et du mois : bandeaux et adresse e-mail (§19.7).
- Activités habituelles hors salle : liste des habitudes (réglages), réponses « Oui » / « Non » et activités ponctuelles (§19.8), format `schemaVersion` 4 (5 depuis la version 1.23.2, pour la séance prévue) ; une sauvegarde au format 2, 3 ou 4 est migrée sans perte (aucune activité, habitudes par défaut).
- Blocs de cardio des séances et liste des machines de cardio (§5.7).
- Séance prévue (§5.9) : champ `plan` (null sans plan), et `homePlan` pour la seconde, à la maison, quand il y en a deux (version 1.68.0), et origine `fromPlan` des séances démarrées à partir d'elle ; format `schemaVersion` 5 (un seul ordre, musculation et cardio mêlés), une sauvegarde au format 4 est acceptée et son plan converti (cardio après la musculation).
- Lieu des séances (§5.10) : `location` « maison » (absent = salle), format `schemaVersion` 6 (version 1.26.0) ; une sauvegarde au format 5 ou antérieur est lue telle quelle, toutes ses séances à la salle.
- Séance complétée (§5.12) : `pauseMs`, et `locked` pour une séance en cours, format `schemaVersion` 7 (version 1.28.0) ; une sauvegarde au format 6 ou antérieur est lue telle quelle ; une pause négative, ou `locked` sur une séance terminée, est refusée.
- Programme de la semaine (§5.20, version 1.64.0) : champ facultatif `program` (le programme en cours), format `schemaVersion` 7 inchangé ; absent d'une sauvegarde antérieure ou sans programme.
- Durée à la maison (§5.18, version 1.61.0) : `homeMinutes` (minutes entières, 1 à 600) et `homeLive` (true), format `schemaVersion` 7 inchangé ; une sauvegarde antérieure est lue telle quelle (ses séances à la maison sans durée) ; une autre valeur est refusée.

L'export pour le coach (§19.13, version 1.46.0) est un fichier à part, en lecture seule, qui ne sert pas à restaurer : la sauvegarde ne change pas.

Utiliser un format versionné (`schemaVersion`) pour permettre de faire évoluer la structure des données, avec des migrations testées.

Le profil global n'a pas besoin d'être exporté : il est reconstruit à partir de l'historique et des réglages. Après export puis import, il doit être identique.

L'import ne doit jamais supprimer ou remplacer silencieusement les données existantes. Par défaut, il fusionne ; un remplacement global demande une confirmation explicite.

**Remplacement par une sauvegarde ancienne (précision validée, version 1.68.3)** : les variantes de la bibliothèque ajoutées depuis la sauvegarde sont rétablies aussitôt, avec exactement les règles de la mise à jour de l'appli (`libraryUpdates`, `upgradeLibrary`, `src/library/upgrade.ts`, une seule définition pour les deux) ; donc aussi les exercices ajoutés et les corrections de la bibliothèque (choix signalé à l'utilisateur). Rien de ce que contient la sauvegarde n'est retiré, et ce que l'utilisateur avait supprimé d'une version que sa sauvegarde avait déjà n'est pas recréé. La sauvegarde indique la version de sa bibliothèque (`libraryVersion`, champ facultatif, entier d'au moins 1, sinon refusée ; format `schemaVersion` 7 inchangé) ; dans une sauvegarde d'avant la version 1.68.3, elle est déduite : la plus récente dont elle contient un ajout (`guessLibraryVersion`). Limite : si l'utilisateur avait supprimé tous les ajouts de la dernière version de sa sauvegarde, ils reviennent. La fusion ne change pas.

### 11.11. Précisions validées

Ces règles précisent les §11.1 à §11.10. Elles ont été validées et s'appliquent telles quelles.

**A. Angle ou prise précisés dans le nom.** Un angle chiffré (« Biceps curl banc incliné 70° », « 45 degrés ») ou une prise (« prise très large », « prise serrée », « wide grip »…, les trois prises du §4.3.1) dans un nom importé désigne par défaut une variante distincte de l'exercice reconnu : la variante correspondante si elle existe déjà (« prise moyenne » désigne la variante standard), sinon une nouvelle variante nommée d'après cette précision (« 70° », « Prise très large »), avec son propre historique. L'aperçu le signale et permet de rattacher la séance à une autre variante, notamment la variante standard. Sans précision, une hésitation entre les variantes d'un même exercice propose la variante standard, à vérifier. Les autres termes (« horizontal », « plat ») ne créent pas de variante automatiquement.

**B. Répétitions détaillées.** Pour une notation série par série (`8-8-7 x 52kg`), la cible retenue est la meilleure série (ici 8), signalée dans l'aperçu pour vérification.

**C. Exercice présent des deux côtés lors d'un import JSON.** Un exercice resté identique à la bibliothèque initiale sur l'appareil prend la version importée (nom, réglages, métadonnées). Un exercice modifié sur l'appareil conserve sa version locale ; l'écart est signalé dans l'aperçu. Dans les deux cas, synonymes et variantes s'additionnent.

**D. Date d'un bloc de notes.** Modifier la date dans l'aperçu vaut confirmation explicite ; sinon, le bouton « Confirmer la date » est requis.

**E. Points à confirmer.** Une unité de poids non reconnue (« 47gs », « 47 lbs ») n'est ni convertie ni ignorée : le nombre est lu (47 kg) et signalé comme poids à confirmer ; l'import reste bloqué jusqu'à confirmation ou correction. Une remarque laissée dans un fichier JSON (champ `toConfirm`) est affichée et soumise à la même confirmation.

**F. Données de départ.** Les séances réelles de l'utilisateur (fichier de départ `mes-seances-depart.json` au format de sauvegarde, et les fichiers d'origine) sont conservées dans `perso/`, dossier ignoré par git (§22). Il n'est jamais chargé automatiquement par l'application : l'utilisateur l'importe lui-même (Importer / exporter) après l'installation. Le dépôt contient seulement des copies anonymisées équivalentes, dans `docs/exemples/` : `seance-exemple-1.json`, `seance-exemple-2.json` et `depart-exemple.json`, avec les mêmes cas (symboles, fautes, exercices assistés, variantes) mais des poids, des dates et des identifiants fictifs.

## 12. Persistance et protection des données

Utiliser IndexedDB pour le stockage persistant local.

Demander au navigateur un stockage persistant (`navigator.storage.persist()`), afin de réduire le risque que le navigateur efface les données. Afficher discrètement dans les réglages si le stockage persistant est accordé ou non. **Redemandé (précision validée, version 1.56.0)** : à chaque lancement tant qu'il n'est pas accordé, après chaque séance terminée (une séance de plus, ou importée), et par le bouton « Redemander au navigateur » des réglages, affiché quand il est refusé (« Toujours refusé : pense à sauvegarder régulièrement (Importer / exporter). » s'il l'est encore). Chrome ne pose aucune question : il accorde ou refuse seul, d'après l'installation de l'appli et l'usage du site. Constat de l'utilisateur du 20 novembre 2026 : « non accordé » sur son téléphone, appli installée ; jusqu'à la version 1.55.1, la demande n'était faite qu'au tout premier lancement (méta `persistRequested`), souvent dans un onglet avant l'installation, où Chrome la refuse, et plus jamais ensuite.

Enregistrer automatiquement après chaque action importante :

- Modification du poids.
- Validation ou correction d'une série.
- Modification des répétitions.
- Sélection du ressenti.
- Ajout ou retrait d'un exercice de la séance.
- Modification d'une séance passée.
- Fin de séance.
- Import de données.

La fermeture de l'application ne doit pas entraîner la perte des données déjà enregistrées.

Restaurer une séance en cours avec ses exercices, ses poids, ses répétitions, ses ressentis déjà renseignés et son chronomètre cohérent.

Prévoir une gestion claire des erreurs de sauvegarde. Ne jamais annoncer qu'une donnée est sauvegardée si l'opération a échoué.

**Écriture immédiate (précision validée).** À la salle, l'utilisateur peut valider une série puis verrouiller le téléphone ou fermer l'appli aussitôt, et Chrome sur Android peut geler ou fermer une appli en arrière-plan. Donc :

- Aucun délai volontaire (debounce, regroupement d'écritures) entre une saisie de séance et l'écriture dans IndexedDB : l'écriture part dans le gestionnaire de l'action elle-même.
- Chaque transaction d'écriture est validée explicitement (`commit()`) dès sa dernière requête émise, sans attendre un aller-retour avec la page, et en durabilité stricte (`durability: 'strict'`) : « Enregistré » n'est affiché qu'une fois la donnée sur le disque.
- Les écritures non confirmées (en cours ou échouées) sont relancées dans leur dernière version au passage en arrière-plan (`visibilitychange`, `pagehide`, `freeze`), et les échecs au retour au premier plan.
- Un poids tapé sans quitter le champ est enregistré au passage en arrière-plan (avec la même protection contre les fautes de frappe).
- **Plusieurs fenêtres de l'appli (précision validée).** L'appli installée et un onglet Chrome partagent la même base : une fenêtre restée en mémoire ne doit jamais écrire une ancienne version d'une séance par-dessus une plus récente (cardio ajouté ailleurs effacé par la série suivante). Chaque écriture réussie est annoncée aux autres fenêtres (`BroadcastChannel`), qui relisent toute la base : séances, bibliothèque, et depuis la version 1.41.2 réglages (récapitulatif, machines de cardio, bilans, activités habituelles), activités, séance prévue et mémoire de l'appareil (bilans vus, alertes ignorées, articulations ignorées depuis la version 1.53.0, dernier export) ; chaque fenêtre relit aussi la base en revenant au premier plan. Une fenêtre restée ouverte n'écrase donc plus un réglage enregistré ailleurs (une seule lecture, `loadStored`, `src/app/stored.ts`, et une seule écriture des réglages, `writeMeta`, `src/app/store.tsx` ; leur état dans `src/app/useStoredMeta.ts`, version 1.48.2). Une écriture locale non confirmée garde sa version.

**Rappel de sauvegarde** : si aucun export n'a été fait depuis 14 jours et que de nouvelles séances existent, afficher un rappel discret sur l'onglet Séance (accueil), avec un bouton d'export direct. Pas de fenêtre bloquante. **Stockage non protégé (version 1.56.0)** : quand le stockage persistant est refusé (ou non pris en charge), le délai passe à **7 jours** et le rappel le dit : « Aucune sauvegarde depuis plus de 7 jours. Ton navigateur ne protège pas tes données. » ; toujours seulement si de nouvelles séances existent depuis le dernier export (choix signalé à l'utilisateur : sans rien de nouveau, une sauvegarde de plus n'apporte rien). Calcul pur (`needsBackupReminder`, `backupReminderDelay`, `src/transfer/backupReminder.ts`).

Prévoir une procédure simple pour transférer les données vers un autre appareil grâce à l'export et à l'import JSON.

## 13. Annulation et correction rapide

Permettre :

- De corriger rapidement une série.
- D'annuler la dernière action de saisie pendant la séance en cours (bouton « Annuler » visible quelques secondes après une action : modification de série, retrait d'exercice ou de cardio, ce retrait étant d'abord confirmé, §5.3).
- De retirer un exercice de la séance actuelle sans supprimer son historique.
- D'annuler une séance démarrée par erreur, après confirmation (§5.11).
- De compléter une séance terminée le jour même, et d'annuler ces ajouts (§5.12).
- De corriger une séance passée.
- De recalculer les recommandations concernées après une correction.

Éviter les confirmations répétitives pour les actions facilement réversibles.

Demander confirmation lorsqu'une action risque de supprimer ou de remplacer des données importantes.

Une correction ne doit jamais détruire silencieusement les performances historiques.

## 14. Réglages

Prévoir une page de réglages simple (sections repliables, toutes fermées à l'ouverture sauf la première, §3.5) permettant notamment :

- De personnaliser les noms d'exercices.
- De gérer les variantes.
- De modifier les groupes musculaires et les synonymes d'un exercice.
- De personnaliser la plage de répétitions ou le nombre de séries d'un exercice si nécessaire (le nombre de séries aussi par la proposition « Tu fais souvent 2 séries : passer à 2 ? », §5.17), et de choisir son type (charge, poids du corps ou durée, §4.5, §7.13 : dès la création, puis dans « Modifier » tant qu'il n'a pas d'historique), ainsi que la plage de répétitions à la maison d'un exercice à charge (§7.14).
- De renseigner ma taille (§20).
- De choisir les groupes du récapitulatif de la semaine et son seuil du rouge, en séries (« Rouge à partir de (séries) », 6 à 20, 10 par défaut, §19.6, version 1.45.0), et le seuil de l'alerte « groupe moins travaillé » (« Alerte « moins travaillé » sous (séries) », 3 à 9, 6 par défaut, §19.11, version 1.51.0).
- D'importer des séances depuis des notes ou du JSON.
- D'exporter les données complètes.
- De voir l'état du stockage persistant, et de le redemander quand il est refusé (version 1.56.0, §12).
- De modifier la liste des machines de cardio (§5.7), et d'indiquer celles qui comptent pour les jambes (§19.6, version 1.41.0).
- De désactiver le signalement du bilan de la semaine et/ou du mois (pastille sur l'onglet Progrès et bandeau en haut de cet onglet), le rappel de l'export pour le coach dans le bandeau de la semaine (« Rappel de l'export coach », coché par défaut, version 1.47.0, §19.13), et de renseigner une adresse e-mail facultative pour les bilans (§19.7).
- De gérer les activités habituelles hors salle : ajout, modification, suppression, désactivation (§19.8).
- De consulter la version de l'application.

Les valeurs par défaut doivent permettre d'utiliser immédiatement l'application, sans longue configuration initiale.

## 15. Tests automatisés obligatoires

Écrire et exécuter des tests couvrant au minimum les situations suivantes. Les tests du moteur sont des tests unitaires sur les fonctions pures, écrits pendant la phase 1.

### Calcul du statut

1. 8-8-8 à la cible 8 avec « Bien passé » ou « Très bien passé » : vert.
2. 8-8-8 à la cible 8 avec « Moyen », « Mal passé » ou « Inconnu » : orange.
3. 8-8-7 avec « Très bien passé » : orange.
4. 8-7-7 avec n'importe quel ressenti : rouge.
5. 8-8-8 avec « Très mal passé » : rouge.
6. Deux séries sur trois enregistrées : orange, quelle que soit la performance.
7. Les répétitions ne peuvent pas dépasser la cible.

### Progression des répétitions

8. Une première séance verte à 3×8 ne déclenche pas de progression.
9. Une deuxième séance verte distincte et consécutive à 3×8 propose 3×9.
10. Une seule séance verte à 3×9 ne déclenche pas 3×10.
11. Vert, orange, vert au même palier : pas de progression.
12. Une mauvaise séance ne supprime pas l'historique.
13. Des répétitions insuffisantes ne valident pas un palier, même avec un ressenti « Très bien passé ».

### Progression et réduction du poids

14. Une seule séance verte à 3×12 ne permet pas d'augmenter le poids.
15. Deux séances vertes consécutives à 3×12 recommandent « poids supérieur », sans valeur de poids.
16. Une séance orange ou rouge à 3×12 ne compte pas.
17. L'historique de l'ancienne charge reste conservé.
18. Une charge saisie supérieure à la précédente donne une cible 3×8 et des compteurs à zéro.
19. Une charge identique saisie malgré la recommandation laisse le palier inchangé et la recommandation active.
20. Trois séances rouges consécutives : aucune baisse, charge et cible conservées.
21. Quatre séances rouges consécutives recommandent « poids inférieur » ; une charge inférieure saisie conserve la cible de répétitions.
22. Rouge, rouge, rouge, orange, rouge : pas de baisse (compteur remis à zéro).
23. Une séance incomplète entre deux rouges ne remet pas le compteur de rouges à zéro et ne l'incrémente pas.

### Cohérence de l'historique

24. Deux variantes non comparables ont des compteurs indépendants.
25. Une séance non standard (séries ou cible modifiées) ne valide pas un palier.
26. Une séance ne peut pas être comptée deux fois.
27. La modification d'une séance passée recalcule les recommandations.
28. Une séance réutilisée comme modèle ne modifie jamais la séance originale.
29. Un palier choisi manuellement démarre avec un compteur à zéro.
30. Le recalcul complet à partir de l'historique donne le même résultat que l'état mis en cache.

### Import et export

31. L'import d'un JSON valide restaure correctement les données.
32. Un JSON invalide est signalé sans altérer les données existantes.
33. Le bloc de notes du §11.3 donne exactement six exercices, avec séries, répétitions, poids et ressentis corrects.
34. Les variantes `x` / `×`, les espaces, les décimales et les unités `kg` / `kgs` sont reconnues.
35. Les symboles `++`, `+`, `=`, `-=` et `--` sont convertis selon le §7.3 ; un symbole inconnu est signalé.
36. `3x8x52kg ++` importé compte comme une validation verte ; `3x8x52kg =` et `3x8x52kg` sans symbole ne valident pas.
37. Deux imports successifs `3x8x52kg ++` à des dates différentes proposent 3×9 à 52 kg.
38. Les noms français et anglais sont reconnus lorsque les correspondances sont fiables.
39. Les correspondances ambiguës peuvent être corrigées, et la correction est mémorisée.
40. Les informations manquantes ne sont pas inventées.
41. La date saisie pour un bloc est conservée et les séances importées sont classées chronologiquement.
42. Les doublons potentiels sont détectés et ne sont pas importés deux fois silencieusement.
43. Export puis import : séances, réglages, pesées et profil recalculé identiques, sans doublon.
44. L'import ne supprime pas les données existantes sans confirmation explicite.

### Persistance et interface (tests de bout en bout Playwright)

45. Le rechargement de la page restaure une séance en cours.
46. Le chronomètre reste cohérent après rechargement.
47. Les recherches par nom d'exercice fonctionnent (`chest press`, `pec deck`).
48. Les recherches par groupe musculaire fonctionnent (`dos`).
49. Les synonymes français et anglais donnent des résultats pertinents.
50. La recherche fonctionne hors ligne (service worker actif, réseau coupé).
51. Les corrections de séries mettent à jour les données concernées.

### Suivi corporel et non-régression

52. Une pesée invalide est refusée sans affecter les séances.
53. L'absence de données corporelles n'a aucun effet sur les séances.
54. Tous les tests du moteur passent à l'identique après l'ajout du module corporel.

### Robustesse des données

55. Renommer un exercice conserve son historique et ses compteurs.
56. Un exercice avec historique ne peut pas être supprimé, seulement archivé ; son historique reste consultable.
57. Un même exercice-variante ne peut pas être ajouté deux fois dans une séance.
58. Un poids qui s'écarte de plus de 50 % du précédent demande une confirmation ; un poids nul ou négatif est refusé.
59. Deux séances le même jour sont toujours rejouées dans le même ordre.
60. La suppression d'une séance passée recalcule le profil.
61. Une séance ouverte depuis plus de 4 heures propose d'être terminée, sans fermeture ni suppression automatique.
62. Le fichier `docs/exemples/seance-exemple-1.json` s'importe correctement : six exercices, poids, séries et ressentis conformes.

### Précisions validées (§7.11)

63. (A, B) Une charge supérieure saisie sans recommandation « poids supérieur » donne une séance non standard qui ne valide rien ; le nouveau palier part d'un compteur à 0 et la séance suivante à ce palier peut valider. Une charge plus lourde recommandée, à 3×8, valide dès la première séance verte.
64. (C) Une cible différente à la fois de la cible actuelle et de la cible recommandée crée un nouveau palier avec un compteur à 0, sans valider ; la séance suivante à ce palier peut valider.
65. (C/D) Garder la cible actuelle alors que +1 répétition est recommandé est un refus : avec une verte, palier et compteur inchangés et recommandation toujours active ; avec une orange ou une rouge, compteur à 0 et recommandation retirée.
66. (D) Refus de « poids supérieur » : une verte maintient la recommandation, une orange ou une rouge la retire.
67. (D) Refus de « poids inférieur » : une nouvelle rouge maintient la recommandation, une verte ou une orange complète la retire (sauf une séance « Mal passé », qui la laisse : version 1.42.0, test 302).
68. (E) Une rouge non standard au même poids compte dans le compteur de rouges ; un changement de cible au même poids ne remet pas ce compteur à 0 ; un changement de poids le remet à 0.
69. (F) Une séance incomplète au palier actuel remet le compteur de validations à 0 sans modifier le compteur de rouges.
70. (G) Une première performance à 3×9, complète et verte, compte comme une validation ; une première performance hors plage ne valide pas.
71. (H) Une performance partielle n'a aucun statut et ne modifie ni le palier ni les compteurs ; elle reste présente dans l'historique.
72. (I) Avec une cible manuelle supérieure à 12, deux validations recommandent « poids supérieur » et jamais une cible au-delà de 12.
73. (J) 52,5 kg et 52.50 kg sont le même poids : pas de changement de palier.
74. (§5.6, version 1.28.0) À la fin d'une séance, un exercice sans aucune série est toujours retiré et ne modifie pas ses compteurs ; le récapitulatif le signale, sans « Annuler » ; resté dans une séance terminée, il est ignoré par le moteur (aucune évaluation, profil identique).
75. (§5.5) Un nouvel appui sur le ressenti déjà sélectionné ne l'efface pas ; seul un autre niveau le remplace.
76. (§5.5, §5.6) La confirmation de fin de séance liste les exercices réalisés sans ressenti et permet de le compléter avant de terminer ; le ressenti choisi est enregistré avec la séance terminée.

### Précisions validées (§11.11)

77. (A) Un angle chiffré dans le nom importé crée par défaut une nouvelle variante ; le même angle écrit autrement reprend la variante existante ; sans angle, la variante standard est proposée ; on peut toujours rattacher la séance à une autre variante.
78. (B) Des répétitions détaillées donnent une cible égale à la meilleure série, signalée dans l'aperçu.
79. (C) À l'import, un exercice jamais modifié localement prend la version importée ; un exercice modifié localement est conservé et l'écart signalé ; synonymes et variantes s'additionnent.
80. (D) Modifier la date d'un bloc de notes la confirme ; sans modification, l'import exige la confirmation explicite.

### Exercices assistés, bibliothèque et deuxième jeu d'import

81. (§7.12) Pour une variante assistée, deux validations à 3×12 recommandent « Moins d'aide » ; une charge plus basse suivie revient à 3×8 et valide normalement.
82. (§7.12) Une charge plus haute (plus d'aide) alors que « moins d'aide » est recommandé est un changement non recommandé : non standard, compteur à 0.
83. (§7.12) Quatre rouges recommandent « Plus d'aide » ; une charge plus haute conserve la cible ; une charge plus basse non recommandée ne valide pas.
84. (§7.12) La protection contre les fautes de frappe s'applique normalement aux variantes assistées ; une variante non assistée garde le sens habituel.
85. (§4.0) « Dips assistés » (assisté) et « Écarté couché haltères » sont dans la bibliothèque initiale, installés une seule fois sur une base existante, sans recréer un exercice supprimé.
86. (§7.3) `+=` est stocké comme Moyen (orange) et le symbole d'origine est conservé dans l'historique.
87. (§11.11 A, E) Le deuxième jeu d’exemple (`docs/exemples/seance-exemple-2.json` et ses notes) : `+=` reconnu comme Moyen, « 47gs » signalé comme poids à confirmer, variante « prise très large » proposée pour le tirage vertical, dips assistés reconnus comme exercice assisté, aucune donnée inventée.
88. (§11.11 F) `docs/exemples/depart-exemple.json` s'importe dans une base vide : le triceps haltère assis propose 3×9 à 14 kg, le chest press est orange, les dips assistés sont assistés, les élévations latérales sont à la machine ; aucun code de l'application ne charge ce fichier.

### Récapitulatif hebdomadaire, machines d'ischios et données personnelles

89. (§19.6) La semaine commence le lundi 0 h 00 ; l'en-tête donne les dates exactes du lundi et du dimanche et le nombre de séances.
90. (§19.6) Une séance du lundi 0 h 00 compte dans la nouvelle semaine ; une séance du dimanche 23 h 30 compte dans l'ancienne, même si elle se termine après minuit.
91. (§19.6, version 1.45.0) Chaque série d'un exercice compte 1 pour son groupe principal, ½ pour chacun de ses groupes secondaires (tests 179 à 184 et 306) ; les abdominaux sont absents par défaut.
92. (§19.6, version 1.45.0) Couleurs selon le score de la semaine en séries : vert sous 3, orange de 3 jusqu'au seuil exclu, rouge à partir du seuil (10 séries par défaut, réglable de 6 à 20, tests 306 et 307).
93. (§19.6) Mention « aujourd'hui » ou « hier » correcte (moins de 48 heures, jour du calendrier), y compris pour la semaine précédente.
94. (§19.6) Ordre de tri : vert, orange, rouge ; à couleur égale, « hier » et « aujourd'hui » en dernier.
95. (§19.6) Semaine vide : tous les groupes verts, « 0 séance ».
96. (§19.6) Une séance en cours n'est pas comptée ; terminer, supprimer ou importer une séance met à jour le récapitulatif au retour sur l'accueil (bout en bout : « Pectoraux (3 séries) · aujourd’hui » orange, version 1.45.0 ; bloc visible sans clic ni défilement au format smartphone).
97. (§19.6) Les sous-groupes des jambes comptent pour « jambes » ; le récapitulatif ne modifie ni les séances ni le moteur.
98. (§4.0) « leg curl », « leg curl assis », « seated leg curl » → Leg curl (assis) ; « curl ischios », « curl ischio allongé », « leg curl allongé », « lying leg curl » → Curl ischios (allongé) ; en cas de doute, l'aperçu demande de choisir ; historiques séparés.
99. (§4.0) Une base existante reçoit « Curl ischios » une seule fois ; les synonymes du leg curl ne sont corrigés que s'ils n'ont pas été personnalisés.
100. (§4.0.1) Chaque fiche illustrée affiche, une fois la vignette agrandie, le dessin et l'attribution (auteur, licence CC BY-SA 3.0 ou 4.0 selon la source, deux sources), y compris le dessin propre à une variante ; les fiches sans illustration n'en affichent pas (version 1.40.2 : pull-over à la poulie illustré, presse à cuisses sans dessin ; version 1.40.3 : tirage vertical devant la poitrine pour ses trois prises).
101. (§1) Les tests s'exécutent à l'heure de Paris, quelle que soit la machine.

### Élévations latérales haltères / machine et corrections de la bibliothèque

102. (§4.0) Une base existante reçoit la séparation des élévations latérales (renommage en « haltères » et nouvel exercice « machine ») et le retrait de « Tirage nuque », sans perte de données : séances, variantes et synonymes appris conservés ; un exercice personnalisé par l'utilisateur garde son nom et ses synonymes.
103. (§4.0) « élévations latérales haltères », « lateral raise haltères », « dumbbell lateral raise » → haltères ; « élévations latérales machine », « lateral raise machine », « machine lateral raise » → machine ; sans matériel précisé (« latéral raise », « Epaules latéral raise », « élévations latérales »), l'aperçu demande de choisir ; « Tirage nuque » n'est plus reconnu comme tirage vertical.
104. (§4.0, §11.11 C) Une sauvegarde d'une version antérieure de la bibliothèque ne réintroduit ni ancien nom ni ancien synonyme ; ses synonymes appris sont repris.

### Cardio (§5.7)

105. Un bloc s'enregistre avec la machine, la durée et, pour le tapis seulement, l'inclinaison (Neutre par défaut) ; la distance est facultative ; une durée nulle, décimale ou absente est refusée ; plusieurs blocs par séance, dans l'ordre d'ajout ; correction et retrait ; une séance sans cardio n'a pas de champ cardio.
106. Le cardio n'a aucun effet sur le moteur (profil, statuts et recommandations identiques), ne demande aucun ressenti, et une séance réutilisée ne reprend pas le cardio.
107. Terminer une séance conserve ses blocs ; une séance ne contenant que du cardio est enregistrée.
108. (§19.6) Le cardio n'entre dans aucun groupe (sauf les jambes à partir de 45 min, version 1.41.0, tests 295 à 297) ; l'en-tête affiche « 3 séances · 45 min de cardio » (« 1 h 20 » au-delà d'une heure), rien de plus sans cardio ; une séance de cardio seul compte ; une séance en cours ne compte pas.
109. Notes : « Tapis 15 min », « Tapis incliné 20 min », « Marche inclinée haute 20min », « Rameur 10 min », « Elliptique 15 min », « Vélo elliptique 20 min » sont reconnus ; « Tapis » ou « marche » sans précision = Neutre ; « incliné » sans niveau bloque l'import jusqu'au choix de Moyenne ou Haute.
110. Notes mêlant exercices et cardio : les exercices sont inchangés ; une machine non reconnue est à choisir ou à exclure, jamais devinée ; une machine ajoutée dans les réglages est reconnue ; le cardio d'un JSON simple est lu de la même façon.
111. Export puis import : blocs et liste des machines conservés, sans doublon ; deux séances qui ne diffèrent que par le cardio ne sont pas des doublons ; un bloc invalide fait refuser la sauvegarde.
112. Une sauvegarde au format 2 est migrée sans perte (son seuil `redThreshold` 3 restauré en `redSets` 15, version 1.45.0) ; un format plus récent est refusé ; une base existante, sans liste de machines enregistrée, reçoit la liste par défaut et ses séances restent intactes.
113. Liste des machines : noms non vides et uniques, au moins une machine ; une liste invalide revient à la liste par défaut ; renommer une machine ne change pas les séances enregistrées.
114. (bout en bout) Séance avec un exercice et deux blocs de cardio : saisie, rechargement, correction, récapitulatif de fin, en-tête de l'accueil (« 1 séance · 35 min de cardio », seul le groupe de l'exercice compté), historique et données enregistrées.
115. (bout en bout) Une séance de cardio seul compte dans l'en-tête de l'accueil sans colorer de groupe ; le retrait d'un bloc s'annule.
116. (bout en bout) Import de notes : « incliné » sans niveau demande de choisir, puis les blocs sont importés.
117. (bout en bout) Les machines se modifient dans les réglages et sont proposées pendant la séance.

### Fiabilité de l'enregistrement et vélo classique

118. (§12) Une écriture de séance part sans délai : transaction en durabilité stricte, requête émise et validation (`commit()`) demandée avant toute attente ; toutes les écritures suivent la même règle.
119. (§12) Les écritures non confirmées sont relancées dans leur dernière version ; une ancienne version confirmée ne libère pas une version plus récente ; une écriture confirmée ou une séance supprimée n'est plus relancée.
120. (§12, bout en bout) « Valider » puis fermeture immédiate de l'appli, trois fois de suite : chaque série est enregistrée et réaffichée à la réouverture.
121. (§12, bout en bout) Passage en arrière-plan : une écriture échouée est relancée sans action de l'utilisateur, et un poids tapé sans quitter le champ est enregistré.
122. (§5.7) « Vélo » est une machine par défaut, sans inclinaison ; à l'import, « vélo » seul (ou « vélo classique ») → Vélo, « elliptique » ou « vélo elliptique » → Vélo elliptique.
123. (§5.7) Une liste de machines enregistrée par une version antérieure reçoit « Vélo » une seule fois, avant « Autre », sans doublon de nom ; une liste à jour dont l'utilisateur a retiré « Vélo » ne le recrée pas.
124. (§5.7, bout en bout) Au lancement, une liste enregistrée par la version 1.2.0 reçoit « Vélo » ; retiré puis enregistré, il n'est jamais recréé.

### Lexique d'équivalences (§4.2.1)

125. Recherche : « latéral raise haltère », « lateral raise dumbbell », « élévation latérale DB » et « élévation latérale haltères » → Élévations latérales haltères seules ; « curl biceps haltère » → curls aux haltères ; « pec fly machine » → Pec deck ; « rowing haltère » → Rowing haltère ; « développé épaules machine » et « shoulder press » → Développé épaules machine en tête ; « pec », « pecs », « pectoraux » → tous les exercices de pectoraux ; « pec deck » et « pec fly » → Pec deck.
126. Import : les mêmes saisies sont reconnues ; « pec », « pecs », « pectoraux » proposent les exercices de pectoraux et demandent de choisir ; leg curl et curl ischios restent distincts ; « Epaules latéral raise » demande toujours de choisir.
127. Un mot de matériel départage les variantes (haltères contre machine, poulie), sans rien exclure quand aucun résultat ne l'a.
128. Mot inconnu : la recherche l'ignore si au moins deux autres mots sont reconnus et le signale ; « tirage nuque » ne trouve rien ; l'import propose l'exercice et bloque jusqu'à la confirmation.
129. Chaque écriture du lexique a la forme de sa référence ; expressions protégées conservées ; les exercices de la bibliothèque restent tous distincts.
130. (bout en bout) Recherche et import des saisies du point 125, mot ignoré affiché, import bloqué jusqu'à « J'ai vérifié ».
131. « ischio », « ischios », « ischio-jambiers », « hamstrings » → leg curl et curl ischios ; « quadri », « quadriceps », « quads » → leg extension et presse ; « jambe », « jambes », « legs » → les quatre ; à l'import, un sous-groupe seul propose ses exercices et demande de choisir ; le récapitulatif compte tout dans « Jambes ».
132. Bibliothèque version 5 : la presse perd les ischio-jambiers une seule fois, sauf groupes personnalisés ; une sauvegarde antérieure ne les réintroduit pas.
133. « seated row », « row assis », « tirage horizontal » → Tirage horizontal (machine) en premier, jamais le Rowing haltère ; « rowing haltère », « dumbbell row » → Rowing haltère.

### Prises (§4.3.1)

134. Trois prises seulement, écritures du lexique comprises, sans fusion ni supination, pronation ou prise neutre ; « tirage vertical » seul, « lat pull » et « latpull » → prise moyenne ; « tirage vertical wide grip », « tirage vertical prise large », « lat pull prise très large » → prise très large ; « prise très large » et « prise serrée » → variantes distinctes ; une prise demandée pour un exercice sans prise crée la variante.
135. Tirage vertical prise moyenne le lundi et prise très large le jeudi : « Dos (6 séries) », orange (version 1.45.0), deux historiques séparés.
136. Bibliothèque version 6 : variante standard renommée « Prise moyenne », prises manquantes ajoutées une seule fois, sans doublon ni perte (synonymes appris conservés) ; les données de départ (exemple anonymisé) se réimportent avec la bonne prise.

### Repère de progression (§5.3.1)

137. Deux vertes à 3×8 : « ↑ +1 rép. » (de 3×8 à 3×9) ; aucun repère après une seule verte, ni une fois 3×9 fait ; le repère reste si la hausse a été refusée avec une verte ; « +2 rép. ».
138. « ↑ Poids supérieur » après deux vertes à 3×12, « ↓ Poids inférieur » après quatre rouges, « Moins d'aide » et « Plus d'aide » pour un exercice assisté ; trois rouges : aucun repère.
139. (bout en bout) Le repère « ↑ +1 rép. » s'affiche en haut de l'exercice ajouté, sous la ligne « 3 × 9 à 35 kg » (au-dessus du poids, sans couleur de statut), disparaît si la charge change, et figure sur la fiche sous « Prochaine cible » ; aucun repère quand la cible ne change pas.

### Bilan, graphiques et import de fichier (§19.2, §19.3, §11.1)

140. Données de départ (exemple anonymisé) : l'extension triceps haltère assis (deux vertes, palier validé) est « En progression » ; les exercices à une seule séance sont « Trop tôt » ; le graphique a un point dès la première séance.
141. Fichier d'import : un .json, même sans type reconnu, du texte ou des notes sont acceptés ; un fichier vide, binaire, tronqué ou trop volumineux est refusé avec un message clair.
142. (bout en bout) Champ fichier sans filtre de type ; fichier non valide refusé sans rien importer ; .json annoncé en `application/octet-stream` importé ; bouton « Bilan de progression » dans l'onglet Progrès, avec les autres bilans, de même taille et de même style ; résumé et titres avec le nombre d'exercices par catégorie, libellé « Une seule séance sur cet exercice. », aucune couleur de statut ; un exercice ouvre sa fiche sur son graphique (deux points), un exercice à une seule séance montre un point et le message.

### Cadres de section et filtres du bilan (§3.1, §19.3)

143. Une seule règle de bordure (quatre côtés), gris neutre par défaut, sans couleur par rang d'affichage ni bordure gauche seule ; les cinq couleurs vives (groupes) restent claires (contraste d'au moins 7:1), ni vert, ni orange, ni rouge.
144. Les cadres sont tous marqués du même attribut ; la liste des éléments encadrés est unique (menus et volet de fin compris) et exclut pastilles de statut et cases du récapitulatif.
145. (bout en bout) Bilan : un bouton par catégorie et « Tous » (actif par défaut), « … Trop tôt » ; une catégorie vide est visible mais désactivée ; un appui n'affiche que la catégorie et remplit le bouton ; un nouvel appui ou « Tous » réaffiche tout ; le filtre est mémorisé après rechargement ; boutons et sections de catégorie neutres, chaque exercice à la couleur de son groupe.
146. (bout en bout) Sur chaque écran (accueil, séance, fiche, bibliothèque, historique, détail de séance, bilan, Mon poids, réglages, import/export) : chaque cadre a une bordure de 2 px de la même couleur sur les quatre côtés et des coins arrondis ; fiche entièrement à la couleur du groupe ; ailleurs, ce qui concerne un groupe à sa couleur, tout le reste neutre ; pastilles et cases du récapitulatif sans cadre ; rien ne dépasse de l'écran, et la ligne de série reste dans sa carte à 360 et 320 px.

### Bibliothèque version 7 : curl à la barre, mollets, abducteurs, adducteurs (§4.0, §4.2.1)

147. Les quatre exercices ont leurs groupes et leur matériel ; « curl barre », « curl barre droite », « curl à la barre », « barbell curl », « straight bar curl » → Curl biceps barre droite seul, en recherche comme à l'import ; « curl biceps » propose les quatre curls ; tous les noms de la bibliothèque restent distincts.
148. « mollet(s) », « calf », « calves » → Mollets machine ; « fessier(s) », « fesses », « glutes » → Abducteurs machine ; « adducteur(s) », « adductors » → Adducteurs machine ; « jambes » et « legs » → les sept exercices de jambes ; synonymes reconnus à l'import ; « fessiers » seul demande de choisir.
149. Abducteurs et adducteurs jamais confondus : chaque synonyme (français, anglais, « abduction », « adduction », « hip abduction »…) ne trouve que sa machine, en recherche comme à l'import ; une vraie faute de frappe reste tolérée.
150. Récapitulatif : mollets, abducteurs et adducteurs comptent dans « Jambes », une fois par séance ; le curl à la barre dans « Biceps ».
151. Base existante en version 6 : les quatre exercices ajoutés une seule fois, le reste inchangé (nom personnalisé, synonymes appris, séances) ; un exercice supprimé n'est pas recréé ; une sauvegarde de la version 6 ne retire rien, une sauvegarde de la version 7 garde les nouveaux groupes.
152. (bout en bout) Recherche de « calves », « fessiers », « adductors », « abduction », « hip adduction », « barbell curl », « legs » ; fiches des abducteurs et des adducteurs avec deux dessins distincts (attribution CC BY-SA 4.0, everkinetic/data) ; séance avec les trois machines comptée dans « Jambes » : « Jambes (9 séries) · aujourd’hui », orange (version 1.45.0).

### Bibliothèque version 8 (§4.0, §4.2.1, §7.12)

153. Mollets : « Mollets machine — Debout » (variante standard) et « — Assis », historiques séparés ; « mollets », « mollets debout », « standing calf raise », « calf press » → debout ; « mollets assis », « seated calf raise », « calf assis » → assis.
154. Dix-neuf exercices ajoutés avec leurs groupes et leur matériel ; développé incliné barre / haltères et oiseau machine / haltères en variantes ; chaque nom et synonyme de la bibliothèque désigne son exercice-variante à l'import, sans hésitation, et aucun ne se confond avec un autre.
155. « squat », goblet squat, squat KB → Squat kettlebell ; « hack », « hack squat » → Hack squat ; « quadri » → leg extension, presse, hack squat, squat kettlebell ; autres équivalences (pull up, hammer, preacher, Larry Scott, front raise, skull crusher, reverse pec deck, back extension, pullover, vis-à-vis).
156. Jamais confondus : curl barre droite / barre EZ, extension poulie corde / barre, développé incliné barre / haltères, développé couché barre / haltères (une prise crée toujours la variante), abduction / adduction ; « pec deck » ne trouve que le pec deck.
157. Tractions assistées : réglage « assisté » ; deux validations à 3×12 → « Moins d'aide · 3 × 8 » ; moins d'aide suivie à 3×8 valide ; plus d'aide non recommandée ne valide pas ; quatre rouges → « Plus d'aide ».
158. Récapitulatif : chaque nouvel exercice compte dans son groupe principal (shrugs et lombaires dans « Dos ») ; une variante compte dans le groupe de son exercice.
159. Base existante en version 7 : les dix-neuf exercices ajoutés une seule fois ; mollets et extension poulie reçoivent leurs variantes sans perte (synonyme appris, nom personnalisé et séances conservés) ; une variante du même nom déjà créée n'est pas doublée ; un exercice supprimé n'est pas recréé ; une sauvegarde de la version 7 ne défait aucun nom de variante.
160. (bout en bout) « squat », « hack », « mollets assis », « curl ez », « pushdown barre » ; dessins distincts debout / assis et corde / barre ; séance avec tractions assistées (champ « Aide ») et squat kettlebell : « Dos (3 séries) », « Jambes (3 séries) », « Biceps (1,5 série) » (version 1.45.0).

### Couleurs des groupes musculaires (§3.2)

161. Une couleur fixe par groupe, définie une seule fois : épaules jaune, pectoraux cyan, triceps bleu clair, dos violet, biceps rose, jambes blanc (sous-groupes compris), abdominaux gris clair ; toutes distinctes et lisibles sur le fond noir ; une seule règle CSS ; plus aucune teinte de pictogramme écrite à part.
162. (bout en bout) Bibliothèque : chaque exercice, dans chaque section de groupe, a la bordure et le fond de pictogramme de son groupe ; fiche : tous les cadres ont la couleur du groupe de l'exercice ; détail d'une séance et séance : chaque carte d'exercice a la couleur de son groupe, un bloc de cardio est neutre ; accueil sans couleur de groupe (sauf les pastilles de la carte « Séance pour compléter la semaine », version 1.40.0) ; pastilles de statut et cases du récapitulatif sans couleur de groupe.

### Dernière fois / Prochaine cible (§5.3.2)

163. (bout en bout) Fiche et carte de séance : « Dernière fois » en petit, gris clair, sur une ligne à 412 px (poids, répétitions, date « 12/03 », pastille ; au plus deux lignes pour un exercice aux haltères, « / haltère » de la cible à part, version 1.30.1), jamais tronquée à 360 et 320 px ; « Prochaine cible » sur une seule ligne en grand, en gras, dans la couleur du groupe, avec le poids ; séparateur entre les zones ; repère court quand la cible change, « = Même cible : consolide » quand elle est identique, « Poids de départ à saisir » pour un exercice jamais réalisé ; en séance, une autre charge saisie met à jour la ligne et retire repère et mention ; aucune couleur de statut hors de la pastille.

### Cardio et fenêtres multiples (§5.7, §12)

164. (bout en bout) Deux fenêtres de l'appli ouvertes sur la même séance : un cardio ajouté dans l'une est affiché par l'autre, dont les séries suivantes et la fin de séance le conservent (séance terminée en base avec le bloc) ; une fenêtre sans canal entre fenêtres relit la base en revenant au premier plan, avant toute écriture.
165. (bout en bout) Cardio rempli mais pas validé à « Terminer la séance » : la confirmation l'affiche et « Enregistrer le cardio et terminer » l'enregistre avec la séance ; une durée invalide bloque la fin avec un message, sans bouton inactif ; un formulaire vide ne change rien.

### Symboles de ressenti collés (§7.3)

166. Texte collé exact « Chest press\n3x8x52kg += » : Moyen, symbole « += » conservé, orange ; écritures voisines (« += » collé au poids, « + = », « × », « kgs ») identiques.
167. `++`, `+`, `=`, `-=`, `--` collés de la même façon donnent Très bien (vert), Bien (vert), Moyen (orange), Mal passé (orange), Très mal passé (rouge) ; sans symbole : inconnu, orange.
168. Aperçu : un ressenti choisi qui contredit un symbole connu le remplace (« += » jamais enregistré avec Bien) ; un symbole inconnu reste conservé avec le ressenti choisi.
169. Correction : seuls les « += » sans Moyen passent à Moyen ; les autres ressentis ne sont pas touchés.
170. Après correction, le profil est recalculé : le chest press n'est plus compté vert et « +1 répétition » disparaît.
171. La correction de la base est appliquée une seule fois, en une transaction.
172. Une sauvegarde contenant un « += » enregistré avec Bien est restaurée corrigée.
173. (bout en bout) Une base d'une version antérieure est corrigée au lancement : chest press orange, cible 3 × 8, historique « Moyen (+=) ».

### Bibliothèque version 9 : tirage horizontal machine et poulie basse (§4.0)

174. Le tirage horizontal garde son identifiant et devient « Tirage horizontal machine (appui pectoral) » (machine, dos, biceps, nouveaux synonymes, trois prises, pictogramme) ; « Tirage horizontal poulie basse » est un exercice distinct (poulie, dos, biceps, trois prises, dessin du tirage à la poulie).
175. « tirage horizontal », « seated row », « Seated row horizontal » et les synonymes de la machine → la machine ; « tirage poulie basse », « cable row », « seated cable row », « low row », « tirage horizontal câble » → la poulie basse, jamais la machine ; « pec », « chest », « pectoraux » ne trouvent pas la machine ; historiques séparés, les deux comptent dans « Dos ».
176. Base existante en version 8 : renommage une seule fois, synonymes d'origine remplacés, synonyme appris et synonyme ajouté à la main gardés, nom personnalisé gardé ; poulie basse ajoutée une seule fois, jamais recréée ; séances et profil inchangés, rattachés à la machine.
177. Une sauvegarde antérieure, en fusion comme en remplacement, ne réintroduit ni l'ancien nom ni « Tirage poulie basse » sur la machine ; ses séances restent sur la machine.
178. (bout en bout) Une base en version 8 est migrée au lancement : fiche de la machine renommée avec son historique et un pictogramme, fiche de la poulie basse avec le dessin et sans historique ; « seated row » → la machine, « poulie basse » et « cable row » → la poulie basse seule.

### Récapitulatif hebdomadaire : groupes secondaires (§19.6) et bibliothèque version 10

179. (version 1.45.0) Tractions assistées 3 séries : dos 3 séries (orange), biceps 1,5 série (indirect, ½ par série) : un seul exercice indirect reste vert, « Biceps (1,5 série) » ; un groupe non travaillé est vert, sans nombre.
180. (version 1.45.0) Curl le lundi et tractions le jeudi, 3 séries chacun : biceps 4,5 séries → orange ; avec assez de séries en plus pour atteindre le seuil (10 par défaut) → rouge.
181. (version 1.45.0) Travail seulement indirect : ½ par série, additionné ; deux exercices indirects de 3 séries → 3 séries, orange ; le rouge à partir du seuil, réglable.
182. (version 1.45.0) Groupe principal dans un exercice et secondaire dans un autre de la même séance : les séries de chacun s'additionnent (1 par série pour l'un, ½ pour l'autre), plus de « 1 au plus par séance » ; plusieurs exercices indirects dans la même séance : chacun compte ses séries pour moitié.
183. « hier » et « aujourd'hui » s'appliquent au travail indirect, même vert ou de la semaine précédente (inchangé en version 1.45.0).
184. Tri : couleur, puis « hier » ou « aujourd'hui » en dernier, puis score croissant, en séries (version 1.45.0 : un vert à 1,5 série après un vert sans rien ; à couleur égale, un groupe sans mention avant un groupe d'hier) ; seuls les groupes affichés comptent (sous-groupe secondaire des jambes dans « Jambes », abdominaux jamais par défaut) ; moteur et bilan identiques avec ou sans groupes secondaires.
185. Bibliothèque version 10 : les trois écartés n'ont plus les épaules en secondaire ; les mouvements composés gardent leur second groupe ; aucun secondaire n'est le groupe principal ni les abdominaux ; la recherche « épaules » ne trouve plus les écartés.
186. Base existante en version 9 : correction appliquée une seule fois, groupes personnalisés gardés ; une sauvegarde antérieure fusionnée ne remet pas les épaules.
187. (bout en bout) Accueil au format smartphone (version 1.45.0) : « Biceps (4,5 séries) · hier » et « Dos (3 séries) · hier » orange, « Pectoraux (3 séries) » orange, « Triceps (1,5 série) » et « Épaules (1,5 série) » verts ; tri couleur, puis « hier », puis score ; récapitulatif visible sans défilement ; cases dans le cadre, sans défilement horizontal, à 412, 360 et 320 px.

### Bilans de la semaine et du mois (§19.7)

188. Bornes : semaine du lundi 0 h 00 au dimanche (une séance commencée dimanche 23 h 30 reste dans sa semaine), mois calendaire (31 à 23 h 30 dans le mois, 1er à 0 h 00 dans le suivant) ; titres « Semaine du 19 au 25 oct. 2026 », « du 28 sept. au 4 oct. 2026 », « du 29 déc. 2025 au 4 janv. 2026 », « Octobre 2026 » ; objets du mail ; décalage d'une période (changement d'année compris) ; clé invalide refusée ; période ouverte par défaut.
189. Période sans séance : « 0 séance », comparaison et durée seulement, pesées si elles existent, rien d'inventé ; une seule pesée : une seule valeur ; semaine terminée avec des groupes sous le seuil de l'alerte : la ligne de l'alerte seule dans « Groupes travaillés » (version 1.52.1).
190. Paliers validés de la période (+1 répétition, poids supérieur, moins d'aide et +1 répétition d'un exercice assisté) avec ancienne → nouvelle cible et date ; une seule verte ou la première verte d'une période antérieure ne sont pas listées ; rouges et passage en « poids inférieur » (« plus d'aide ») sur une ligne par exercice (« série de 4 rouges à 100 kg → poids inférieur recommandé », sinon « 2 séances rouges cette semaine (série en cours : 3 rouges à 100 kg) », version 1.42.1 quand la série a commencé avant, sans parenthèse sinon, « ce mois-ci » pour le mois) ; séances et moteur inchangés.
191. Comparaison avec la période précédente (+1, −1, « autant que »), durée en salle (une séance importée sans heure signalée « sans durée », comptée pour 0 dans la comparaison depuis la version 1.50.0 : « 25 min (1 séance sans durée), −2 h 35 par rapport à la semaine dernière »), cardio par machine, groupes directs et indirects, semaine et mois (« par rapport au mois dernier ») ; semaine terminée : la ligne de l'alerte sous les groupes (« Épaules, Triceps, Pectoraux : sous 6 séries ces 2 semaines (Épaules 0 et 0, …) », version 1.52.1), jamais pour le mois.
192. Texte du mail complet, en texte brut (titres en capitales, listes « - », sans HTML), ligne de l'alerte de la semaine terminée (version 1.52.1), mention d'une période en cours ; lien mailto avec adresse, objet et corps encodés (retours à la ligne CRLF).
193. Bandeau : semaine écoulée à partir du lundi, mois écoulé à partir du 1er, une seule fois par période (plus affiché une fois le bilan ouvert ; ouvrir la période en cours ou une plus ancienne ne compte pas), seulement si la période contient une séance, désactivable séparément ; réglages lus ou importés contrôlés (adresse invalide écartée).
194. (bout en bout, format smartphone) Lundi : plus de bandeau sur l'accueil, pastille sur l'onglet Progrès (« Progrès : bilan prêt »), pilotée par le réglage « Signaler le bilan de la semaine » ; bandeau de la semaine seul en haut de l'onglet Progrès ; « Plus tard » masque bandeau et pastille jusqu'à la prochaine ouverture ; « Voir » ouvre la semaine écoulée avec toutes ses sections ; aucune couleur de statut, rien ne dépasse à 412, 360 et 320 px ; « Envoyer par mail » transmet l'objet et le texte au partage natif ; « Copier le texte » ; navigation précédente / suivante jusqu'à la période en cours ; onglet Mois ; bandeau et pastille disparus après ouverture, même après relance ; accès depuis le bilan de progression ; adresse invalide refusée, adresse et réglages conservés ; bouton « Mail à … » quand une adresse est renseignée ; éléments importants en gras.
195. Mise en évidence : comparaisons (y compris « autant que »), « Non travaillés », changement de cible des progressions, séances rouges de la période et « poids inférieur recommandé », valeurs des pesées ; noms, nombres de séances et dates en texte simple ; le mail sans aucune marque.

### Activités habituelles hors salle (§19.8)

196. Habitudes : badminton par défaut (lundi 21 h – 22 h 30, jambes et épaules, active) ; une liste enregistrée, même vide, est gardée ; entrées invalides écartées ; erreurs (nom vide ou en double, fin avant le début, heure invalide).
197. Question : pas avant 22 h 30 le lundi, posée à 22 h 30 (« Badminton lundi soir (21 h – 22 h 30) ? »), toujours là jusqu'au dimanche soir, disparue le lundi suivant ; habitude désactivée : aucune question ; « matin » pour une habitude du matin.
198. « Oui » enregistre l'activité à la date du lundi (« Badminton · 1 h 30 ») ; « Non » n'enregistre rien ; la question ne revient plus ; une activité supprimée n'est ni comptée ni redemandée.
199. Récapitulatif (version 1.45.0) : badminton lundi → jambes et épaules « (3 séries · badminton) · hier » le mardi, orange ; « aujourd'hui » le lundi soir ; en-tête « 3 séances · 1 activité · 45 min de cardio » ; plus de plafond par jour : presse et badminton le même jour → jambes 6 séries ; deux badmintons : « badminton ×2 » ; « hier » aussi pour la semaine précédente.
200. Bilan du mois : « Activités : Badminton ×4, 6 h 00 », groupes en séries (« Jambes : 12 séries (+4 indirect) », version 1.45.0), texte du mail ; nombre et durée des séances inchangés ; semaine sans séance avec du badminton ; moteur inchangé.
201. Export / import : activités et habitudes dans la sauvegarde (format 4), format 3 migré sans perte, activité invalide refusée, fusion sans doublon, écriture avec les séances dans une seule transaction.
202. (bout en bout, format smartphone) Question absente à 22 h, présente à 22 h 31 au-dessus du récapitulatif ; « Oui » ; mardi : jambes et épaules « (3 séries · badminton) · hier » orange (version 1.45.0) ; historique « Badminton · 1 h 30 » (ligne compacte sans « Supprimer », détail avec date et heures) ; bilan de la semaine et texte du mail ; export ; suppression confirmée depuis le détail ; « Non » ; sans réponse jusqu'au dimanche ; réglages (désactivation, nouvelle activité, erreur d'heures) ; rien ne dépasse à 412, 360 et 320 px.

### Records personnels (§19.9)

203. Charge plus élevée → record ; même charge, plus de répétitions → record ; une série sous la cible, une séance incomplète, une égalité ou plus de répétitions à une charge plus basse → pas de record ; « 3 × 9 à 20 kg (9 oct.) ».
204. Exercice assisté : aide plus basse → record, puis les répétitions ; plus d'aide ne bat jamais le record (« 3 × 9 avec 25 kg d’aide »).
205. La première performance qui compte devient le record sans être célébrée ; une séance en cours est comparée au record des séances terminées ; pas de « Nouveau record » pour une première fois ni avant la dernière série.
206. Rétroactif : import d'une séance plus ancienne rejoué à sa place ; correction ou suppression d'une séance passée → recalcul ; moteur inchangé ; pas de record pour le cardio.
207. Bilan : section « Records » (« 👑 Curl biceps barre droite : 3 × 9 à 20 kg », en évidence), dernier record de chaque exercice de la période, premières fois exclues (« Aucun nouveau record. »), texte du mail.
208. (bout en bout, format smartphone) Fiche : ligne du record avec la couronne dorée, couronne dans l'historique de la fiche ; séance : « Nouveau record ! » une fois les trois séries faites, rien pour une première fois ; fin de séance : « Record battu » et couronne ; détail de la séance : couronne ; bilan et texte du mail ; rien ne dépasse à 412, 360 et 320 px.

### Bilan par groupe musculaire (§19.10)

209. Indice : Epley sur la moins bonne série (9-9-8 vaut 8), base 100 à la première séance de l'exercice.
210. Indice du groupe : moyenne des derniers indices connus de ses exercices, un point par date (deux séances le même jour : un seul point) ; charges brutes jamais mélangées entre exercices.
211. Exercice assisté sans pesée : 30 → 25 kg d'aide = 116,7, 30 → 35 kg = 83,3 ; répétitions comptées ; jamais sous 0.
212. Changement de palier de charge : 3×12 puis 3×8 au poids supérieur, l'indice continue de monter (100 → 110,53 → 112,5).
213. Groupe principal seulement (dips assistés hors pectoraux, chest press hors triceps), sous-groupes des jambes dans « jambes », ni historique partiel, ni séance en cours, ni cardio.
214. Séries par semaine : lundi 0 h 00 – dimanche (dimanche 23 h 30 dans la semaine précédente), 12 semaines, séries réellement enregistrées, indirectes pour moitié.
215. Seuils et messages (séances, semaines, les deux, singulier) ; séries : 3 semaines ; données simulées : pectoraux en progression continue, dos à 100, épaules en baisse, triceps en hausse, semaines vides ; moteur inchangé ; fixture jamais chargée par l'application.
216. (bout en bout, format smartphone) Données simulées : accès depuis le bilan, pectoraux par défaut (123,6, 17 points, 12 barres avec les semaines vides), courbe et barres cyan, indirectes plus claires, aucune couleur de statut ; épaules en jaune (82,9) ; dos 100 ; triceps 115,6 avec les dips assistés ; rien ne dépasse à 412, 360 et 320 px.
217. (bout en bout) Historique court : « 3 séances sur 6 nécessaires. » à la place de l'indice, barres affichées ; biceps : séances et semaines manquantes, message des séries ; le graphique apparaît dès six séances.
218. Exercice assisté avec pesée : charge réelle = poids du corps − aide, Epley (80 kg, 30 → 25 kg d'aide = 110) ; le poids du corps compte (2 kg perdus à aide égale = 96) ; jamais sous 0 ; aide au moins égale au poids du corps à la première séance : aide inversée ; exercice classique sans effet.
219. Poids du corps interpolé entre les deux pesées qui encadrent la séance, première pesée avant, dernière après, constant avec une seule ; une perte de poids peut faire baisser l'indice malgré une aide en baisse ; données simulées sans creux artificiel (jamais plus d'un point de baisse d'un point à l'autre) ; sans aucune pesée, aide inversée ; exercices classiques identiques avec ou sans pesées.
220. (bout en bout) Données simulées, triceps : 115,6 sans pesée (mention de l'aide inversée), 111,7 avec des pesées à 78 puis 74 kg (mention de la charge réelle), sans creux à la mi-août (104,63 le 30 juillet → 107,69 le 3 août, jamais plus d'un point de baisse), étiquettes de l'axe sans chevauchement (99,5 trop proche de 100 n'est pas affiché) ; pectoraux inchangés (123,6), sans mention ; rien ne dépasse à 412, 360 et 320 px.

### Ergonomie de la saisie et harmonisation du style (§3.1, §3.3, §5.3, §5.6, version 1.19.0)

221. (bout en bout) Carte ouverte : une seule ligne de cible avec la charge (« 3 × 9 à 52,5 kg ») et « ↑ +1 rép. », ni « Cible : » ni encadré ; « Dernière fois » (« 03/10 ») sur une ligne à 412 px, jamais tronquée à 360 et 320 px ni avec le texte à 115 % ; changement de charge recommandé : « 3 × 12 à 35 kg », séries préremplies à 12 et « ↑ Poids supérieur → 3 × 8 », puis, une fois un poids supérieur saisi, « 3 × 8 à 40 kg », séries préremplies à 8 (même si « − » a été touché avant), cible 8 enregistrée et série validée à 8.
222. (bout en bout) Menu « ⋯ » de la carte ouverte : « Ajuster séries et répétitions », « Voir la fiche de l'exercice », « Retirer de la séance », plus aucune de ces actions en permanence ; Échap le ferme ; ajustement de la cible puis « Terminé » ; fiche ouverte ; ligne de série à 360 px (et texte à 115 %) et 320 px : « Série 1 » sur une ligne, 8 px au moins entre « + » et « Valider », dans la carte. Retrait d'un exercice ou d'un cardio : confirmé, « Non » garde, « Annuler » rétablit (tests de séance et de cardio).
223. (bout en bout) Fin de séance avec six exercices : volet entièrement visible sans défiler à 412 et 360 px, texte à 115 % compris ; ressentis de 48 px, à 8 px, sur une ligne, deux rangées à 360 px, en bleu tant qu'ils manquent ; « Terminer sans compléter » secondaire ; un niveau choisi : lui seul en bleu, « Oui, terminer » principal, ressenti enregistré.
224. (bout en bout) Récapitulatif de fin : « Retour à l'accueil » mène à l'accueil et garde le nom saisi.
225. (bout en bout) Sur chaque écran et chaque route de l'appli (accueil avec la question d’activité et le formulaire « + Activité » ouvert, onglets Progrès avec le bandeau et Plus, bibliothèque, fiche, modification et création d'un exercice, historique, détail d’une séance et d’une activité (habituelle ou ponctuelle), bilans, par groupe, Mon poids avec onze pesées dont des dates longues, réglages, données et aperçu d'import), dans leurs états dépliés (bibliothèque filtrée, fiche entière, réglages ouverts (case « Compte pour les jambes » des machines comprise, version 1.41.0), accueil et bilans de la semaine et du mois avec le cardio des jambes, correction d'une pesée ou d'une séance passée, confirmations de suppression), à 412, 360 et 320 px et à 360 px avec le texte à 115 % ; puis la séance (menu, ajustement, confirmation du retrait et d'un poids très différent, menu du cardio, texte à 115 %), l'ajout d'un exercice, le récapitulatif de fin et la séance oubliée : seulement les cinq tailles de police, espacements de 8, 16 et 24 px, éléments tactiles d'au moins 48 px et à 8 px au moins de leurs voisins, un seul style de titre de section, étiquettes des graphiques d'au moins 12 px, rien ne dépasse, aucun vouvoiement dans le texte affiché (§3.6). Un élément sous la barre d'onglets ou la barre du pouce reste contrôlé (atteignable en faisant défiler) ; seuls les éléments recouverts par un volet, un menu ou une fenêtre sont écartés. Les onze « Corriger » de Mon poids sont tous contrôlés (version 1.21.1). Version 1.42.0 : la fiche avec « Série en cours : 2 séances rouges » (salle et maison) et la carte avec « ↓ Nouvelle charge : séance de départ » (texte à 115 % compris). Version 1.43.0 : l'écran « Cardio », « Depuis le début » (tapis, rameur, machine retirée au nom long) ; version 1.44.0 : en barres (barres, pastille « 1/2 », barre d'inclinaison et sa légende) ; version 1.46.0 : l'onglet Progrès avec « Partager pour le coach » (avec et sans alertes). Version 1.50.0 : le bilan de la semaine avec une séance importée sans durée (« + 1 séance sans durée » et l'écart dans la même tuile). Version 1.51.0 : l'accueil et l'onglet Progrès avec une seule alerte (« Pectoraux : 0 et 0 série ces 2 semaines (sous 6) »), les réglages du récapitulatif avec le seuil de l'alerte ; version 1.52.0 : cette alerte en bandeau jaune, avec l'icône et la croix (48 px, 8 px du texte) ; version 1.52.1 : le bandeau qui cite les six groupes (accueil et Progrès), et le bilan de la semaine avec la ligne de l'alerte (« Pectoraux, Dos : sous 6 séries ces 2 semaines (Pectoraux 3 et 3, Dos 3 et 3) ») ; version 1.53.0 : l'accueil et Progrès avec les deux bandeaux (jaune et lavande, « Coude : 21 séries contre 12 d’habitude »), et le bilan de la semaine avec les deux lignes. Un test par écran et par état (5 novembre 2026), chacun avec ses données (séance prévue, cardio des jambes) ; les parcours de séance (salle, séance prévue, maison, séance oubliée) restent un test chacun, leurs états se suivant.
226. (bout en bout) Cadres neutres sur l'accueil (bandeaux, récapitulatif, cases du récapitulatif inchangées), les réglages, les données, le volet de fin ; Mon poids : un seul cadre pour la liste des pesées, aucune pesée encadrée ; par groupe : cadres à la couleur du groupe ; carte d'exercice à la couleur de son groupe.

### Barre d'onglets, mode salle et bouton retour (§3.4, §5.8, version 1.20.0)

227. (bout en bout) Barre d'onglets Séance, Historique, Progrès, Plus : fixe en bas, 56 px, icône et libellé, onglet actif en couleur d'accent (`aria-current`), y compris sur les écrans de l'onglet ; onglet Séance, base vide : récapitulatif et « Démarrer une séance », aucun lien (les actions secondaires sont des boutons, §3.7) ni bandeau de bilan ; Progrès : trois bilans, « Cardio » (version 1.43.1) et Mon poids ; Plus : bibliothèque, réglages, « Importer / exporter » (écran du même nom) ; onglets d'au moins 48 px, rien ne dépasse à 412, 360 et 320 px.
228. (bout en bout) Mode salle : barre d'onglets masquée, barre du pouce fixe en bas (« + Exercice », « + Cardio », « Terminer », 48 px), liste compacte (« 35 kg · 1/3 »), un seul exercice ouvert ; « + Cardio » amène le formulaire à l'écran, « Terminer » ouvre le volet ; la flèche ramène à l'onglet Séance, séance conservée, reprise en un appui sur le même exercice ; libellés sur une ligne à 360 px avec le texte à 115 %.
229. (bout en bout) Bouton retour : Plus → Réglages → retour → Plus → retour → Séance ; Historique → détail → retour → Historique → retour → Séance ; adresse ouverte directement → retour → Séance ; fiche ouverte depuis la séance → retour → séance ; après l'ajout d'un exercice, retour → Séance (pas la recherche) ; en pleine séance, retour sur l'onglet Séance ne ferme pas l'appli (deux fois de suite) ; poids tapé sans quitter le champ enregistré, répétitions ajustées et cardio en cours retrouvés ; nom saisi au récapitulatif enregistré, retour → Séance (pas la séance terminée).
230. (bout en bout, version 1.57.0 : aussi à 360 × 800 px, chaque élément non recouvert, son centre recevant l'appui) Nombre d'appuis, chaque élément déjà à l'écran (aucun défilement) : démarrer 1, ajouter un exercice récent 2, série 1, ressenti 1, exercice suivant 0 (le ressenti du dernier ajouté ouvre le premier exercice non terminé, amené à l'écran ; changer ensuite ce ressenti ne déplace rien), cardio 2, terminer 2 (avec six exercices), garder le nom 1, pesée 2, corriger une séance passée 3, reprendre 1 ; aucun de plus qu'avant les onglets (inchangé par l'allègement des écrans au calme, §3.5).

### Écrans au calme allégés (§3.5, version 1.21.0)

231. (bout en bout) Historique regroupé par mois (« Octobre 2026 », « Septembre 2026 »…), un seul cadre par mois ; ligne de séance « lun. 19 », titre, « 5 ex. · 20 min cardio » ; ligne d'activité « Badminton · 1 h 30 », « activité » ; titres sur une ligne et lignes de 64 px au plus à 412 et 360 px, texte à 115 % compris ; aucun bouton dans la liste ; « Supprimer la séance » et « Supprimer l'activité » dans le détail, avec confirmation.
232. (unitaire et bout en bout) Prises regroupées : très large · moyenne · serrée en une entrée à la place de la première, une seule prise ou d'autres variantes non regroupées, chaque prise reste un exercice-variante distinct. Bibliothèque : puces « Tous », Dos, Pectoraux, Épaules, Biceps, Triceps, Jambes, Abdominaux sur une ligne, « Récents » en tête ; « Dos » n'affiche que les récents et la section du dos, filtre gardé au retour d'une fiche ; une puce de prise ouvre la fiche de sa variante, puces de 48 px ; en séance, la puce « Serrée » ajoute « Tirage vertical — Prise serrée » (poids de départ), qui est rouvert ensuite au lieu d'être ajouté deux fois.
233. (bout en bout) Fiche : cible et dernière fois à l'écran, avant l'exercice ; vignette de 80 px au plus, agrandie au toucher avec l'attribution sous l'image, réduite ensuite ; historique dans un seul cadre, 5 lignes compactes (« 45 kg · 11-11-11 », « cible 3 × 11 · Bien passé »), « Voir tout (N séances) » puis « Voir les 5 dernières » ; lignes de 72 px au plus, texte à 115 % compris.
234. (unitaire et bout en bout) Bilan de progression : filtres sur une seule rangée, dernier « … Trop tôt », plus aucun « Trop tôt pour conclure » ; une ligne par évolution (« 8 → 9 rép. », « 40 → 45 kg, 12 → 8 rép. », « 30 → 27,5 kg »), à 412 et 360 px et avec le texte à 115 %.
235. (bout en bout) Réglages : « Exercices, variantes et réglages par exercice » au-dessus des sections ; cinq sections repliables, seule « Taille » ouverte ; jour, début et fin de l'activité sur une ligne à 412 et 360 px, jour jamais tronqué (texte à 115 % compris) ; lignes de machines à 8 px au moins l'une de l'autre ; aucun bouton « Retirer » visible, « Retirer » dans le menu « ⋯ », annulable.
236. (bout en bout) Mon poids avec onze pesées : dates courtes (« 22 sept. 2026 », « 25 août 2026 »), chaque pesée sur une ligne à 412 et 360 px ; « Taille : 178 cm · modifier dans les réglages » : le « · » est visible quand le lien est sur la même ligne (412 px), jamais quand il passe à la ligne (360 px, texte à 115 %).

### Bilan de la période : durées inconnues et période en cours (§19.7, versions 1.21.3 et 1.50.0)

237. (version 1.50.0) Semaine précédente avec deux séances importées sans heure et une de 40 min : jamais 0 min affiché, « (1 séance sans durée) » ou « inconnue » dans la période ; durée toujours comparée, les séances sans durée comptant pour 0 (« 1 h 02, +22 min par rapport à la semaine dernière », « inconnue (2 séances sans durée), −40 min ») ; semaine en cours (vendredi) comparée à toute la semaine dernière, comme la semaine terminée ; lundi soir sans séance : « 0 séance, −2 », « 0 min, −2 h 00 » ; mois en cours comparé à tout le mois dernier, le 1er comme le 23 ou le 31 ; texte du mail identique ; mise en évidence de l'écart. Bout en bout (test 194) : semaine en cours le lundi, « Par rapport à la semaine dernière », « ▼ −4 ».

### Activités ponctuelles (§19.8, version 1.22.0)

238. Activités proposées : hors habitude active d'abord (enregistrées, la plus récente en tête, puis habitudes désactivées), puis les habitudes actives, même plus récentes ; badminton désactivé classé par date comme les autres ; préremplissage d'après la dernière fois, sinon l'habitude ; activité à 0 h 00 de sa date, durée, groupes, marque `oneOff`, rattachée à l'habitude du même nom (saisie le jour de l'habitude : la question disparaît, un « Non » est remplacé) ; erreurs : nom vide, durée hors de 1 à 600 ou non entière, date invalide ou future, déjà enregistrée ce jour-là ; la question du badminton reste posée.
239. Comptée comme une activité confirmée : récapitulatif (« 3 séries · badminton », orange, version 1.45.0, « aujourd'hui », puis « hier », « · 1 activité »), bilan et texte du mail (« Activités : Badminton ×1, 1 h 30 ; Futsal ×1, 1 h 00 »), groupes indirects ; export puis import identiques (format 4) ; marque invalide refusée ; moteur inchangé.
240. (bout en bout, format smartphone) badminton seul connu : proposé sans présélection (« Choisis une activité. ») ; futsal en habitude désactivée ; « + Activité » en bouton secondaire de 48 px sous « Démarrer une séance » (version 1.40.0) : sous « Préparer ma prochaine séance » à 412 px (ensemble, ils ne tiennent pas sur une ligne), chacun sur une ligne, côte à côte à 600 px ; puces Futsal, Badminton, Autre, futsal présélectionné et prérempli (60 min, Jambes), date du jour ; date future refusée avec un message ; enregistrée : message, en-tête « 1 activité », jambes « 3 séries · futsal » et « · aujourd'hui » (version 1.45.0), question du badminton toujours là ; deuxième ouverture : futsal en tête, présélectionné, prérempli d'après la dernière fois (2 appuis), refus d'un doublon le même jour ; « Autre » : Escalade le 21 (« Dos (3 séries · escalade) »), puis ordre Futsal, Escalade, Badminton ; après relance, historique (détail « activité ponctuelle », sans heures) et bilan de la semaine ; jamais de question pour le futsal ; rien ne dépasse à 412, 360 et 320 px. Le test 225 contrôle aussi le formulaire ouvert et le détail d'une activité ponctuelle.

### Ton de l'appli (§3.6, version 1.22.2)

241. Tutoiement : aucun texte du code de l'appli (chaînes, gabarits, texte JSX ; commentaires et tests exclus) ne contient « vous », « votre », « vos » ni d'impératif en « -ez » (« assez », « chez » admis) ; le texte du mail du bilan non plus (test 192) ; le texte affiché de chaque écran et état du test 225 non plus. Contre-test : « Choisissez une activité. » remis dans le code fait échouer le test.

### Séance prévue (§5.9, versions 1.23.0 et 1.23.2)

242. Préparation : exercices dans l'ordre, sans doublon, réordonnés, cardio prévu dans le même ordre (ajouté à la fin, remonté entre deux exercices puis en tête, gardant sa place une fois corrigé) ; charge, cible et mention du moteur comme la carte en séance (« = même cible », « ↑ Poids supérieur → 3 × 8 », poids de départ d'un exercice jamais réalisé) ; une séance libre entre-temps laisse le plan intact et fait évoluer la cible (« 3 × 9 ↑ +1 rép. ») ; démarrage 3 jours plus tard : charge et cible recalculées, séries préremplies, ordre du plan, origine `fromPlan` avec l'ordre (cardio en tête) ; exercice archivé ignoré, absent de l'ordre. À la salle : un seul ordre, cardio prévu compris ; éléments non terminés (séries ou ressenti manquants, cardio prévu pas validé) ; un cardio validé reste à sa place, retiré il redevient « prévu » ; ajouts en séance après le plan ; séance libre : exercices puis cardio.
243. Réalisation modifiée à la salle (« Valider les 3 séries », autre charge, exercice retiré ou ajouté) ; exercices et cardio prévus non faits relevés, pas enregistrés ; plan consommé à la fin, pas pendant la séance ; séance libre ou séance prévue terminée vide : plan gardé. Contrôle du plan (doublon, poids, cardio), export puis import identiques (format 5, origine comprise), sauvegarde antérieure sans plan, exercice inconnu, origine ou ordre invalides refusés ; fusion (plan de l'appareil gardé, plan réalisé non repris).
244. (bout en bout, format smartphone) Accueil sans plan puis préparation (même écran d'ajout, « déjà prévu », poids de départ, ↑ / ↓, cardio ajouté en dernier puis remonté en tête par ses flèches) avec charges et cibles affichées ; accueil avec plan (« Démarrer la séance prévue », « Séance libre », carte « Ma séance prévue » avec le résumé, qui ouvre la préparation, version 1.40.0) ; séance libre : plan intact et préparation à jour (3 × 9, « ↑ +1 rép. ») ; 3 jours plus tard : 1 appui, mode salle, ordre du plan (cardio en premier), le cardio ouvert en premier (« Valider » principal, aucune carte ouverte), validé en un appui, il reste à sa place et le premier exercice s'ouvre ; charge et cible recalculées ; « Valider les 3 séries », charge changée, séries une par une, exercice ajouté ; volet « 2 exercices prévus non faits (…) » ; séance enregistrée sans eux, avec le cardio et l'ordre prévu, plan consommé, accueil sans plan ; export puis import du plan.
245. (bout en bout, version 1.57.0 : aussi à 360 × 800 px, chaque élément non recouvert) Appuis, séance de 5 exercices, sans défilement : sans plan 23 (série par série : 33), avec plan 13 (chaque exercice déjà ouvert par le ressenti du précédent ; après le dernier, rien d'autre ne s'ouvre) ; avec plan et deux cardios, en tête et entre le 2ᵉ et le 3ᵉ exercice, 15 (chaque cardio ouvert à son tour, validé en un appui, puis l'exercice suivant ouvert).
246. Migration : un plan des versions 1.23.0–1.23.1 avec deux cardios (format `exercises` / `cardio`) est lu sans perte (identifiant, dates, poids de départ, blocs), cardio après la musculation, sans modifier l'enregistrement lu ; un plan déjà au nouveau format est inchangé ; un ancien plan invalide reste refusé ; le plan migré se déplace comme un autre ; sauvegarde au format 4 avec ce plan acceptée et convertie (format 5), formats mélangés refusés ; séance démarrée en 1.23.1 (origine sans ordre) : exercices puis cardio. Bout en bout : plan au format 1.23.1 écrit dans la base, accueil et préparation dans l'ordre affiché jusqu'ici, base non réécrite à la lecture, export au format 5, cardio remonté (enregistré au nouveau format, même identifiant), même ordre à la salle.
Le test 225 contrôle aussi l'accueil avec un plan, la préparation (vide, avec cardio et suppression ouverts, menu d'un exercice et menu d'un cardio ouverts, cardio placé entre deux exercices), l'ajout à la séance prévue, la séance prévue démarrée (texte à 115 % compris) et le volet de fin avec les non faits.

### Abdos et poids du corps (§4.0, §7.13, version 1.24.0)

247. Plage 10 à 40 (réglable ; exercices à charge inchangés) ; charge nulle valide au poids du corps seulement ; première séance dans la plage standard ; deux vertes → +1 rép. ; une verte, ou vert-orange-vert : rien ; au plafond, la cible reste (« Plafond atteint »), refaire le plafond suit et valide encore ; trois rouges : rien, quatre : cible −1 (« ↓ −1 rép. »), suivie (nouveau palier, compteurs à 0) ou refusée (rouge : maintenue, verte : retirée) ; jamais sous la borne basse ; une performance avec charge est écartée du moteur.
248. Ajout sans poids de départ (3 × 10, charge 0), « Valider les 3 séries » ; correction d'une séance passée (charge nulle gardée, refusée ailleurs) ; réglage enregistré (« poids du corps » gardé, plage par défaut non recopiée) ; record « 3 × 25 » ; bilan : progression et « cible −1 rép. recommandée », jamais « 0 kg ».
249. Bibliothèque version 11 : trois exercices d'abdos au poids du corps (groupe, matériel, réglage) ; crunch machine inchangé ; recherche (« crunch » → crunch au sol en tête, heel touches, leg raise, « abdos ») ; « jambes », « legs », « leg » ne trouvent pas les relevés ; import direct (« crunch » → crunch au sol, sans demander) ; récapitulatif avec les abdos.
250. Base existante en version 10 : ajout une seule fois, séances intactes, exercice supprimé jamais recréé ; sauvegarde d'un crunch au sol sans charge identique après import ; charge nulle hors poids du corps, charge au poids du corps ou réglage invalide refusés ; sauvegarde antérieure fusionnée sans rien retirer.
251. (bout en bout) « Abdominaux » activé dans le récapitulatif ; crunch au sol ajouté sans poids de départ, sans champ de poids, « 3 × 10 », « Première fois », « 0/3 » ; deux séances → fiche « 3 × 11 », « ↑ +1 rép. », record « 3 × 10 (27 oct.) », historique et détail sans « 0 kg » ; fiche avec la mention « Poids du corps… (10 à 40) » et le seul graphique des répétitions ; récapitulatif « Abdominaux (6 séries) » orange (version 1.45.0), jambes non comptées ; carte du crunch oblique dans l'écran à 360 px. Le test 225 contrôle aussi une carte au poids du corps ouverte en séance (texte à 115 % compris).

### Planche en secondes (§4.0, §7.13, version 1.25.0)

252. Plage 20 à 60 s (réglable, « en secondes » implique le poids du corps), pas de 5 s (1 pour les autres) ; première séance standard ; deux vertes → +5 s (« +5 s »), suivie, elle valide ; une verte ou vert-orange-vert : rien ; jamais au-delà du plafond (55 → 58 s), au plafond « Plafond atteint » ; quatre rouges → −5 s, suivie ou refusée ; jamais sous 20 s (22 → 20 s) ; charge écartée ; textes « +1 rép. » et « 8 → 9 rép. » inchangés, « 30 → 35 s ».
253. Bibliothèque version 12 : planche (groupe, matériel, réglage), « planche », « gainage », « plank », « front plank », « gainage ventral » ; 3 × 20 s sans charge, « Valider les 3 séries » ; réglage enregistré (plage par défaut non recopiée, jusqu'à 600 s) ; record « 3 × 45 s » ; bilan « 3×40 s → 3×45 s », « cible −5 s recommandée », jamais « 0 kg » ; base en version 11 : ajoutée une seule fois, jamais recréée ; sauvegarde identique, `seconds` sans `bodyweight` refusé.
254. (bout en bout) « gainage » → planche sans poids de départ ni champ de poids, « 3 × 20 s », « Première fois » ; série 1 à « 20 s », « + » bloqué, « − » → 15 s ; « Valider les 3 séries » ; récapitulatif « 20 s · 20 s · 20 s », « Prochaine cible : 3 × 20 s » ; le lendemain « Dernière fois 20 s · 20 s · 20 s · 27/10 », puis « 3 × 25 s » ; enregistrées à 0 kg en secondes ; fiche « ↑ +5 s », record « 3 × 20 s », mention du gainage, graphique de la durée seul, historique « 20-20-20 s » ; détail « (cible 3 × 20 s) » ; carte à 360 px. Le test 225 contrôle aussi une carte de planche ouverte en séance.

### Salle et maison (§5.10, §7.14, version 1.26.0)

255. Suivis : à la maison, un exercice à charge a le sien (`<variante>@maison`, plage 8 à 15, réglable, assisté hérité), poids du corps et secondes un seul ; le suivi de la salle est exactement celui sans les séances à la maison ; maison : 3×12 → … → 3×15, deux vertes à 15 → poids supérieur ; crunch au sol salle puis maison : un seul suivi (+1 rép.) ; lieu d'une séance passée changé : elle passe au suivi de la maison (charge non recommandée), revenir redonne profil et évaluations identiques ; records par suivi ; bilan de progression et dernières évolutions par suivi (jamais « 12 → 6 kg ») ; réutiliser une séance à la maison : à la maison, cible de la maison ; séance libre à la salle par défaut.
256. Récapitulatif « 3 séances · dont 1 maison », groupes comptés ; bilan « 3 séances (dont 1 à la maison) », durée en salle sans la maison (sans heures : jamais « sans durée », comparaison gardée), semaine à la maison seule sans « Durée en salle », « Curl biceps haltères (maison) : 3×12 → 3×13 à 6 kg » ; indice par groupe sans la maison, séries comptées ; récents de la maison d'abord.
257. Sauvegarde au format 6 (lieu gardé), format 5 lu à la salle, lieu inconnu et plage de la maison invalide refusés ; plage de la maison enregistrée seulement si elle diffère du défaut, contrôlée.
258. (bout en bout) Accueil : « Salle » choisie par défaut sous le bouton ; séance à la salle (curl 12 kg) ; le lendemain « Maison » → « Démarrer une séance à la maison », en-tête « À la maison » sans chronomètre, poids de départ demandé (6 kg), « 3 × 8 à 6 kg », récapitulatif sans durée ; accueil de nouveau sur « Salle » après relance, « 2 séances · dont 1 maison » ; séances en base (lieu) ; fiche : « 3 × 8 à 12 kg » (salle) et bloc « Prochaine cible à la maison » « 3 × 8 à 6 kg », historique « maison » ; historique « 1 ex. · maison » ; détail sans heures, lieu « Maison » ; passé à « Salle » : heures affichées, lieu retiré en base, cible de la salle « 3 × 8 à 6 kg », plus de bloc maison ; remis à « Maison » : tout comme avant ; plage de la maison 8–15 dans Modifier, 20 enregistré (`homeMaxReps`). Le test 225 contrôle aussi l'accueil avec « Maison » choisi, la séance à la maison, son récapitulatif et son détail.
259. (versions 1.26.1, 1.28.0 et 1.45.0) Le cas de l'utilisateur : à la maison, développé incliné haltères 3 × 10 (pectoraux ; épaules et triceps secondaires) et 2 séries de crunch au sol → pectoraux 3 séries (orange), abdominaux 2 séries (vert), triceps et épaules 1,5 série chacun (vert), « aujourd'hui » pour chacun de ces groupes (secondaires compris). Depuis la version 1.45.0, la maison compte en entier, comme la salle : plus de 1/12 par série, de plafond de ½ par semaine ni de plafond de 1 par jour (deux séances à la maison, ou une à la maison et une à la salle le même jour : toutes les séries s'additionnent, test 259). Bilans de la semaine et du mois et mail : « Pectoraux : 3 séries (+3 séries maison) », « Abdominaux : 2 séries (+2 séries maison) », triceps et épaules en séries (« Triceps : 1,5 série », sans parenthèse, jamais dans « Non travaillés »), colonne « Maison (séries) » inchangée. Inchangés : séries par semaine (3 séries en plein), indice par groupe (0 séance), suivi de la maison du moteur. Les tests 256 et 258 comptent la maison en entier dans le score (test 258 : « Biceps (6 séries) » orange sur l'accueil).

### Pompes et annulation d'une séance (§4.0, §5.11, version 1.27.0)

260. Bibliothèque version 13 : pompes (pectoraux ; triceps, épaules ; poids du corps), « Pompes — Classiques » et « Pompes — Sur les genoux » (et, version 15, « Pompes — Mains surélevées », test 385), 2 séries de 10 à 40 ; 2 × 10 sans charge ; recherche (« pompes », « push-up », « pushups », « push up » : toutes, classiques d'abord ; « pompes genoux », « knee push-up » : les genoux seuls ; « pectoraux ») ; deux vertes à 2 séries → +1 rép., suivis séparés, 3 séries non standard ; record « 2 × 12 » ; récapitulatif (version 1.45.0) : pectoraux 2 séries, triceps et épaules 1 série chacun, à la maison comme à la salle ; un seul suivi quel que soit le lieu ; dessin des classiques, pictogramme des genoux ; base en version 12 : ajoutées une seule fois, jamais recréées ; sauvegarde identique.
261. Texte de la confirmation : « Rien n'a été saisi. » (exercice sans série compris), « 1 série sera perdue. », « 4 séries seront perdues. », « 1 cardio sera perdu. », « 2 cardios seront perdus. », « 4 séries et 1 cardio seront perdus. » ; supprimer une séance en cours (démarrée depuis le plan) laisse moteur, records, récapitulatif et plan identiques.
262. (bout en bout) « pompes » → « Pompes — Classiques » sans poids de départ ni champ de poids, « 2 × 10 », « 0/2 », « Valider les 2 séries » ; le lendemain à la maison (« push-up ») : « Dernière fois 10 · 10 · 26/10 », deuxième verte → « Prochaine cible : 2 × 11 » ; « pompes genoux » : autre suivi, jamais réalisé ; enregistrées à 0 kg, 2 séries ; récapitulatif « Pectoraux (4 séries) » orange, « Triceps (2 séries) » vert (version 1.45.0) ; fiche « 2 × 11 », « ↑ +1 rép. », dessin ; genoux sans dessin.
263. (bout en bout) Rien de saisi : menu « ⋯ » de l'en-tête → « Rien n'a été saisi. », rien dans la barre du pouce, « Non, continuer » principal (garde la séance), « Oui, annuler la séance » rouge → onglet Séance, aucune séance en base, pas de récapitulatif ; avec 4 séries et 1 cardio : texte exact, puis rien dans la base, le récapitulatif (« 0 séance »), l'historique ni la fiche ; démarrée depuis le plan : « 1 série sera perdue. », plan toujours proposé, même après relance ; à la maison : « 2 séries seront perdues. ». Le test 225 contrôle aussi le menu de l'en-tête, le volet d'annulation (rien de saisi, séries perdues, texte agrandi) et une carte de pompes.

### Maison au nombre de séries et séance complétée (§5.6, §5.10, §5.12, version 1.28.0)

264. (version 1.45.0) Récapitulatif : 2 séries de pompes à la maison → pectoraux 2 séries, vert ; développé incliné 3 × 10 → 3 séries, orange ; deux exercices du même groupe : séries additionnées (5) ; plus de plafond de ½ pour la semaine ni de 1 par jour (13 séries en une séance, ou trois séances de 6 séries : rouge) ; couleurs aux bornes du récapitulatif (3 et le seuil). Un exercice sans aucune série resté dans une séance terminée (salle ou maison) ne compte ni au récapitulatif ni aux bilans (« Non travaillés ») ; une performance partielle importée compte 0 série (case verte, sans nombre).
265. Compléter : seulement une séance terminée du jour, saisie dans l'appli (ni la veille, ni importée, ni en cours) ; la dernière terminée du jour ; « de ce matin », « de cet après-midi », « de ce soir » ; rouverte : en cours, pause retirée (durée reprise à 45 min), pas oubliée, exercice et cardio déjà faits fermés (jamais à finir, aucun ressenti manquant), « Rien n'a été saisi. » ; ajouts : « 2 séries seront perdues. », « Annuler les ajouts » rend la séance exacte d'avant ; terminée : une seule séance, partie fermée retirée, durée 45 + 20 min (bilan : 1 h 05), le moteur la rejoue une fois ; complétée deux fois : pauses additionnées ; sauvegarde au format 7 (pause, partie fermée d'une séance en cours), format 6 lu tel quel, pause négative ou partie fermée invalide refusées ; séance prévue complétée : cardio prévu non fait plus proposé ; à la maison, le lieu est gardé.
266. (bout en bout) Mardi 8 h à la maison (développé incliné) ; accueil : bouton secondaire « Compléter la séance de ce matin » (version 1.40.0 ; lien avant), sous le choix du lieu, au-dessus de « Préparer ma prochaine séance » ; rouverte « À la maison », développé « déjà fait », sans menu ni ouverture ; « Annuler les ajouts » sans ajout : séance du matin identique en base ; complétée avec 2 séries de pompes : une seule séance (deux exercices, plus de partie fermée), récapitulatif « Pectoraux (5 séries) » orange (version 1.45.0) ; à la salle 12 h – 12 h 30, « Compléter la séance de cet après-midi » sur l'accueil, « Compléter cette séance » principal dans le détail (« Nouvelle séance à partir de celle-ci » secondaire), chronomètre à 30:00, terminée à 18 h 15 : « 45 min », pause enregistrée, détail « 12 h 00 – 18 h 15 · 45 min » ; le lendemain, plus rien n'est proposé. Le test 74 vérifie le retrait sans « Annuler » ; le test 225 contrôle aussi l'accueil avec le lien, la séance complétée (texte agrandi compris) et le volet « Annuler les ajouts ».

### Plus tard (§5.13, version 1.29.0)

267. Séance libre : « Plus tard » sur le premier exercice → fin de liste, le suivant (leg curl) à ouvrir ; dernier de la liste remis à plus tard : le suivant est cherché depuis le début ; deux remis à plus tard dans l'ordre, remis une seconde fois il repasse dernier ; un exercice ajouté ensuite vient avant eux ; commencé (1/3) : proposé, toutes séries faites ou seul élément restant : pas proposé ; retiré de la séance : plus « plus tard » ; fin : exercices enregistrés dans l'ordre de la liste, sans `later`, moteur indifférent à l'ordre. Séance prévue : premier exercice remis à plus tard → le cardio prévu s'ouvre ; cardio prévu remis à plus tard → le leg curl s'ouvre ; plan et `fromPlan` identiques ; cardio validé : à sa place, plus proposé. Séance complétée : partie fermée jamais proposée, « Annuler les ajouts » efface `later`. Sauvegarde : `later` gardé pour une séance en cours, refusé sur une séance terminée.
268. (bout en bout) Séance libre (pec deck, leg curl, chest press), aucune flèche : « Plus tard » premier choix du menu du pec deck → ordre leg curl, chest press, pec deck, le leg curl ouvert, le pec deck fermé ; gardé après rechargement ; ressentis : chest press puis pec deck ouverts tour à tour ; seul exercice restant : pas de « Plus tard » ; enregistrée dans l'ordre suivi, sans `later`. Séance prévue (chest press, cardio prévu, pec deck) : « Plus tard » sur le chest press → le cardio prévu s'ouvre ; « Plus tard » dans le menu du cardio prévu → le pec deck s'ouvre ; plan en base et origine de la séance identiques. Le test 225 contrôle aussi le menu d'un exercice avec « Plus tard » et celui d'un cardio prévu.

### Lieu d'une séance en cours (§5.10, version 1.30.0)

269. Maison → Salle sans série : sans confirmation, charge et cible du suivi de la salle (11,5 kg 3 × 9 → 22 kg 3 × 10), poids du corps inchangé, heure de début gardée ; aller-retour sans série : la séance d'origine. Salle → Maison avec séries : l'exercice commencé et le cardio gardés tels quels ; un exercice jamais fait à la maison ne reprend pas les 12 kg de la salle (version 1.30.1) : charge vide (0), 3 × 8, poids de départ à saisir, puis 6 kg → 3 × 8 à 6 kg ; sauvegarde d'une séance en cours avec un poids de départ à saisir acceptée, charge nulle refusée dans une séance terminée ; textes de confirmation (« 1 série déjà faite restera telle quelle. », « 3 séries et 1 cardio déjà faits resteront tels quels. »…) ; terminée : suivi de la maison, salle et records de la salle identiques, récapitulatif en séries à la maison ; remise à la salle avant la fin : comptée à la salle. Séance prévue, séance complétée et séance terminée : pas de changement de lieu.
270. (bout en bout) « Maison » par erreur (pec deck, poids de départ 15 kg) ; menu de l'en-tête « Passer à la salle », « Annuler la séance » ; sans confirmation : chronomètre à 10:00 (heure de début gardée), « 3 × 9 à 30 kg », lieu retiré en base ; terminée à la salle. Le lendemain à la salle, curl aux haltères à 12 kg pas commencé et pec deck avec une série faite : « Passer à la maison », volet « 1 série déjà faite restera telle quelle. » (« Oui, passer à la maison » en premier), « Non, rester à la salle » garde la salle ; « Oui » : « À la maison », « 30 kg · 1/3 », lieu en base ; le curl (jamais fait à la maison, version 1.30.1) : « 0/3 », champ « Poids (kg / haltère) » vide, « Poids de départ à saisir », « 3 × 8 », aucun « Valider », champ quitté vide sans erreur, 6 kg saisi → « 3 × 8 à 6 kg / haltère » ; resté sans série, retiré à la fin ; terminée à la maison. Récapitulatif « 2 séances · dont 1 maison », « Pectoraux (6 séries) », salle et maison additionnées (version 1.45.0) ; fiche : salle « 3 × 9 à 30 kg », bloc de la maison. Séance complétée : menu « Annuler les ajouts » seul ; séance prévue : « Annuler la séance » seul. Non-régression sur les vraies données (`perso/`) : séance en cours reprise de la dernière séance réelle, aller-retour sans série identique, passée à la maison puis terminée sans effet sur les suivis de la salle. Le test 225 contrôle aussi le menu « Passer à la salle » et son volet (texte agrandi compris), une carte aux haltères et une carte dont le poids de départ est à saisir après « Passer à la maison » (texte agrandi compris).

### Charges aux haltères (§4.4, version 1.30.1)

271. Exercices aux haltères : matériel « haltère » ou « haltères » de l'exercice ou de sa variante (« Développé incliné — Haltères » oui, la variante à la barre non), les quatorze de la bibliothèque ; barre, machine, poulie, kettlebell, poids du corps, assisté : « kg ». Textes « 11,5 kg / haltère », « 3 × 9 à 12 kg / haltère (16 oct.) ». Aucun calcul n'additionne de charges : avec toutes les charges aux haltères doublées (total des deux haltères), indice par groupe et séries par semaine identiques sur les données simulées.
272. (bout en bout) Fiche du curl aux haltères : « 3 × 9 à 12 kg / haltère », dernière fois, « Record : 3 × 8 à 12 kg / haltère (19 oct.) », « Charge (kg / haltère) », historique « 12 kg / haltère · 8-8-8 » ; fiche du pec deck sans « haltère ». Séance : pec deck « Poids (kg) », « 30 kg · 0/3 » ; curl « 12 kg / haltère · 0/3 », « Poids (kg / haltère) », unité, confirmation « 30 kg / haltère ? C’est très différent de 12 kg / haltère. » ; « Poids de départ (kg / haltère) » pour les élévations latérales haltères ; « Record battu » et ligne de l'exercice du récapitulatif de fin (« 12 kg / haltère · 9 · 9 · 9 ») en « kg / haltère » ; charges enregistrées inchangées (12).
273. (version 1.30.2) Bilan de la semaine et texte du mail : « Curl biceps haltères : 3×8 → 3×9 à 12 kg / haltère (19 oct.) », record « 3 × 9 à 12 kg / haltère », « série de 4 rouges à 6 kg / haltère → poids inférieur recommandé », « (série en cours : 3 rouges à 6 kg / haltère) » (version 1.42.1) ; pec deck en « kg » ; dernières évolutions « 11,5 → 12,5 kg/haltère, 12 → 8 rép. », « 12 → 10 kg/haltère », « 40 → 45 kg, 12 → 8 rép. ».
274. (bout en bout, version 1.30.2) Détail d'une séance passée (« 12 kg / haltère · 8 · 8 · 8 », pec deck « 30 kg »), correction « Poids (kg / haltère) » ; séance prévue « 3 × 8 à 14 kg / haltère » (pec deck « 3 × 9 à 30 kg ») ; bibliothèque « 14 kg » puis « / haltère » dessous (pec deck « 30 kg ») ; bilan de la semaine (progressions, records, « 12 kg / haltère » d'un bloc) et texte du mail ; dernières évolutions « 12 → 14 kg/haltère, 9 → 8 rép. » sur une ligne ou sous le nom entier, rien de coupé ; rien ne dépasse à 412, 360 et 320 px. Le test 225 contrôle aussi une séance prévue avec un exercice aux haltères.

### Type d'un exercice et la chaise (§4.0, §4.5, version 1.31.0)

275. Création : trois types, « Charge (kg) », « Poids du corps (répétitions) », « Durée (secondes) », plages par défaut 8 à 12, 10 à 40, 20 à 60 s ; réglage enregistré (aucun à charge, `bodyweight`, `bodyweight` et `seconds`, plage modifiée gardée : 30 à 120 s) ; le moteur suit le type (première cible au bas de la plage, sans charge au poids du corps et en durée, poids de départ demandé à charge) ; changer de type sans historique remplace le réglage.
276. La chaise (bibliothèque version 14) : jambes, abdominaux en secondaire, poids du corps, en secondes, 20 à 90 s, cible de départ 45 ; « la chaise », « chaise », « wall sit », « chaise contre le mur » en tête de la recherche, reconnus à l'import ; jamais réalisée : 3 × 45 s sans charge ; première séance à 45 s standard, deux vertes → 3 × 50 s, plafond à 90 s ; record « 3 × 50 s » ; cible de départ ramenée dans la plage (50 à 90 → 50 ; 20 à 40 → 40), gardée seulement dans la plage ; récapitulatif : jambes 3 séries, abdominaux 1,5 série (indirect, version 1.45.0) ; base en version 13 : ajoutée une seule fois, jamais recréée ; sauvegarde identique, cible de départ non entière refusée. Les tests de la recherche (« jambes », « legs », « abdos », test 152 compris) et le test 185 (seule exception : abdominaux en secondaire de la chaise) en tiennent compte.
277. (bout en bout) « + Nouvel exercice » : « Type » en trois puces, « Charge (kg) » choisi, 8 à 12, matériel « machine » ; « Durée (secondes) » : 20 à 60 s, matériel « poids du corps » ; « Poids du corps (répétitions) » : 10 à 40 ; plage invalide signalée, rien de créé ; gainage latéral (durée, 20 à 90 s) : fiche « 3 × 20 s », « Gainage : progression par la durée (20 à 90 s) » ; burpees (poids du corps) : « 3 × 10 » ; fentes bulgares (charge) : « 3 × 8 » ; réglages en base ; « Modifier » des burpees sans historique : passés en durée (« 3 × 20 s ») ; la chaise en séance (« wall sit ») : « 3 × 45 s », « Première fois », sans champ de poids, « Valider les 3 séries » ; type figé dès qu'il y a un historique (séance en cours pour la chaise, séance passée pour les fentes) : « Type : … (déjà réalisé : non modifiable) », aucune puce ; rien ne dépasse à 412, 360 et 320 px. Le test 225 contrôle aussi le formulaire de création avec « Durée (secondes) » choisi et « Modifier » de la chaise (types proposés).

### Nom de séance calculé (§5.14, version 1.32.0)

278. Lieu puis groupes principaux par séries décroissantes, 3 au plus (« Salle · Jambes · Pectoraux · Triceps »), ordre de la séance à égalité, groupes secondaires ignorés (développé incliné : « Pectoraux »), « Abdos », sous-groupe des jambes en « Jambes », « Maison · Pectoraux · Abdos », « Salle · Cardio » / « Maison · Cardio », exercice sans série ignoré, performance partielle importée comptée, séance qui démarre « Salle » puis « Salle · Pectoraux » ; noms par défaut reconnus (avec et sans heure), noms donnés à la main gardés ; le nom suit correction, retrait, lieu et complément, le nom enregistré ne change pas ; renommer (nom libre gardé ; vide ou nom calculé : nom par défaut réenregistré, sans heure pour une séance importée) ; recherche par nom affiché et par date ; moteur et sauvegarde identiques.
279. (bout en bout) Historique : « Haut du corps », « Salle · Cardio », « Maison · Pectoraux · Abdos », « Salle · Jambes · Pectoraux · Triceps », titres sur une ligne, jour « lun.19 » à gauche ; recherche « abdos », « 19 octobre » ; détail : titre calculé, date « 19 octobre 2026 · 17 h 05 – 18 h 05 », champ prérempli ; lieu passé à « Maison » : titre « Maison · … », nom par défaut inchangé en base ; renommée « Jambes lourdes » : gardé après un changement de lieu, vide : nom calculé et nom par défaut réenregistré ; séance en cours : en-tête « Salle » puis « Salle · Pectoraux » ; récapitulatif « Salle · Pectoraux », « Garder ce nom », nom par défaut en base ; complétée le jour même avec un curl : « Salle · Pectoraux · Biceps » (en-tête, récapitulatif, historique) ; rien ne dépasse à 412, 360 et 320 px. Le test 225 contrôle l'historique et le détail avec des noms calculés (séances simulées au nom par défaut).

### Bilan par groupe musculaire, audit (§19.10, version 1.33.0)

280. Indice sans les performances incomplètes : ni point, ni base (la base est la première séance complète), ni séance du seuil (6 séances dont une incomplète : seuil non atteint) ; leurs séries réelles comptées ; base même sous la cible (8-8-6 puis 3 × 8 : 105,56) ; à la maison, groupes secondaires pour moitié dans les séries ; Abdominaux dans le sélecteur, sans indice, séries comptées (planche 1 série sur 2 : 1).
281. (bout en bout) Dos stable puis 51,9 kg : « Dos : 99,8 », axe étiqueté 100, 95, 105, points à moins de 4 px l'un de l'autre, texte « Indice de progression dos : 6 points, de 100 le 12 oct. à 99,8 le 29 oct. » ; pectoraux à 120 : axe élargi (120, 100, 95) ; triceps : extension poulie barre incomplète absente de l'indice, ses 2 séries comptées (6,5 la semaine du 26 oct.) ; Abdominaux : message, aucun indice, séries 2, 1, 3 ; fiche : « de 52 kg le 12 oct. à 51,9 kg le 29 oct. » ; rien ne dépasse à 412, 360 et 320 px. Le test 220 étiquette aussi la borne 95 ; le test 225 contrôle aussi l'onglet Abdominaux.

### Séries par semaine : début et moyenne (§19.10, version 1.34.0)

282. Barres depuis la semaine de la première séance terminée (à la maison, d'un autre groupe ou importée sans heure comprises ; une séance en cours ne compte pas), semaines vides ensuite gardées, 12 au plus ; moyenne de la première semaine du groupe à la dernière terminée, vacances comprises, sans la semaine en cours (elle y entre le lundi suivant, pas le dimanche soir) ; sous le seuil, sans séance : pas de moyenne.
283. (bout en bout) Première séance le 6 oct. : cinq barres du 5 oct. au 2 nov. ; « Moyenne : 3 » ((6 + 0 + 3) ÷ 3), ligne en pointillés à mi-hauteur de la barre de 6, étiquette sans chevauchement, barres de 32 px au plus ; totaux dessinés après la ligne et détourés de la couleur du fond ; semaine en cours : dernière barre, mêmes teintes qu'une semaine terminée (opacité 1, version 1.49.2) et contour en pointillés, « en cours » sous sa date, dates sur une même rangée ; légende courte sur deux lignes au plus à 412 et 360 px ; texte du lecteur d'écran complet (« … semaine du 2 nov. 2 (en cours). Moyenne : 3, semaine en cours exclue. Depuis ta première séance… ») ; le lundi 9 nov., « Moyenne : 2,8 » ; abdominaux sous le seuil : ni graphique ni moyenne ; rien ne dépasse à 412, 360 et 320 px. Le test 281 lit aussi la moyenne dans le texte du lecteur d'écran ; le test 225 contrôle l'étiquette de la moyenne (données simulées).

### Bilan de la période en images (§19.7, version 1.35.0)

284. Première période suivie (la précédente entièrement avant la première séance) ; cardio et activités comparés, semaine en cours comprise (à toute la semaine précédente, version 1.50.0) ; barres des groupes en séries (version 1.45.0 : maison en entier, plus de plafond) ; un jour par jour du mois (salle, maison, activités) ; échelles : 8 à 12 puis « +kg » (« −aide »), passage au poids supérieur, plage de la maison, poids du corps et secondes sur 5 crans sans « +kg », cible sous la plage ; ligne sous le nom ; texte du mail inchangé.
285. (bout en bout) Semaine : référence, tuiles (« ▲ +2 », « = autant », « ▲ +10 min », « ▲ +1 »), pas de calendrier, tableau des groupes (versions 1.36.0, 1.37.0 et 1.45.0 : pectoraux 1 · vide · 11, total en séries sous le nom, le bâton le plus haut ; jambes vide · 1 · vide ; dos cases vides lues « 0 », bâton vide ; bâton à la couleur du groupe ; plus de mini-barre ; en-têtes complets, abrégés seulement à 320 px ; tableau dans son cadre), couleur du groupe, aucune couleur de statut, échelles du chest press et de la planche, phrase du lecteur d'écran, mail inchangé ; semaine précédente : « Première semaine suivie », aucun écart, le mail aussi (« 1 séance, première semaine suivie », durée sans comparaison) ; octobre : « Premier mois suivi » (écran et mail), calendrier au-dessus des tuiles (31 jours, trois cases vides avant le jeudi 1er, ● ○ ◆), pectoraux 2 · vide · 14, total en séries sous le nom (maison en entier, version 1.45.0) ; semaine en cours : « Par rapport à la semaine dernière » (version 1.50.0) ; rien ne dépasse à 412, 360 et 320 px. Les tests 194 et 202 / 240 (activités) lisent les tuiles et les barres ; le test 225 contrôle l'écran du bilan (semaine et mois).
286. (version 1.35.1) Mail d'une première période suivie : « premier mois suivi » / « première semaine suivie » au lieu de l'écart (semaine terminée ou en cours), durée en salle sans comparaison, seules ces deux lignes diffèrent du texte d'avant, caractère pour caractère ; période suivante comparée comme avant ; semaine entièrement avant la première séance ou aucune séance : jamais « première ». Le test 256 lit « première semaine suivie » (et la comparaison de durée avec la maison sur une semaine comparée) ; le test 194, « 7 séances, premier mois suivi » ; sur les vraies données (export du 27/10), seules les lignes des séances des premières périodes changent.
287. (versions 1.37.0 et 1.37.1) Noms sous les bâtons sur une ligne : entiers s'ils tiennent (6 px d'écart), sinon trois lettres (sept groupes à 412, 360 et 320 px, et à 360 px avec le texte agrandi ; six groupes à 320 px avec le texte agrandi) ; deux rangs alternés seulement à 320 px avec le texte agrandi et sept groupes ; trois lettres pour chaque groupe (« Pec », « Dos », « Épa », « Bic », « Tri », « Jam », « Abd »).
288. (bout en bout, versions 1.37.0 et 1.37.1) Bâtons au-dessus du tableau, un par groupe dans l'ordre du récapitulatif ; texte du lecteur d'écran avec les totaux en séries (« Total par groupe, en séries : pectoraux …, dos 0, … », version 1.45.0) et aucune valeur affichée ; le plus travaillé à 96 px, les autres en proportion ; dos non travaillé : bâton en pointillés, nom gris ; six groupes : trois lettres sur une ligne à 412, 360 et 320 px, et à 320 px avec le texte à 115 % ; sept groupes (abdominaux au récapitulatif) : une ligne à 320 px, deux rangs seulement à 320 px avec le texte à 115 %, de nouveau une ligne à 360 px ; jamais de chevauchement, de nom hors du cadre ni de texte incliné, 13 px au moins. Le test 285 lit les chiffres du tableau (sans mini-barre) et la hauteur des bâtons.

### Alerte « groupe moins travaillé » (§19.11, versions 1.38.0 et 1.51.0)

289. (version 1.51.0) Données simulées (semaine ordinaire : pectoraux, dos, triceps et jambes 6, épaules et biceps 7,5) : le dos à 3 et 3 séries les 2 dernières semaines terminées, sous 6 : l'alerte ; pectoraux sous 6 une seule semaine (6 puis 3) : rien ; semaines terminées seulement (dimanche soir : rien, lundi 0 h 00 : l'alerte) ; séance en cours non comptée ; données simulées jamais chargées par l'application. (Versions 1.38.0 à 1.50.1 : sous la moyenne des semaines d'avant, 6 semaines terminées et 4 de référence au moins.)
290. (versions 1.51.0 et 1.52.1) « Ignorer » : masquée (même le dimanche suivant), de retour quand la semaine suivante est encore sous le seuil, plus d'alerte si le groupe se reprend ; deux groupes cités ensemble, du plus bas au plus haut, la croix les masque tous (chacun pour sa semaine), un seul ignoré laisse l'autre cité ; seulement les groupes du récapitulatif ; chiffres de l'alerte : « 3 et 3 séries ces 2 semaines (sous 6) », une décimale (« 4,5 et 2 », « 1,5 et 0 série ») ; mémoire de l'appareil contrôlée.
291. (bout en bout, format smartphone, versions 1.51.0 et 1.52.0) Données simulées : « Dos : 3 et 3 séries ces 2 semaines (sous 6) » juste sous le récapitulatif, dans un bandeau jaune (fond #f7d046, texte et nom en gras à 4,5:1 au moins, croix à 3:1 au moins, coins de 14 px, icône d'avertissement à gauche du texte, croix « Ignorer » de 48 × 48 px à droite dans le bandeau, sans texte visible, nommée « Ignorer l’alerte : Dos »), sans soulignement, seul le nom en gras, tout le texte dans le lien ; pastille « Progrès : groupe moins travaillé » ; 15 px, 48 px, 8 px d'écart, rien ne dépasse, « Démarrer une séance » à l'écran, à 412, 360 et 320 px et à 360 px avec le texte à 115 % ; un appui : bilan du dos sur les séries par semaine (3, 3, semaine en cours 0 ; onze semaines : dates « 31 août », « 28 sept. », « 9 nov. » sans chevauchement à 412, 360 et 320 px), onglet Progrès actif, « retour » à la Séance ; la même ligne sur l'onglet Progrès ; « Ignorer » : ligne et pastille disparues, même après relance (méta `groupAlertsIgnored`) ; une semaine plus tard encore sous le seuil : de retour ; trois groupes en alerte (version 1.52.1 : épaules, triceps et pectoraux, les noms les plus longs) : un seul bandeau, sur l'onglet Séance comme sur l'onglet Progrès, « Épaules, Triceps, Pectoraux : sous 6 séries ces 2 semaines », noms en gras, appui vers les séries des épaules, texte en 13 px à 320 px et 15 px au-delà, « sous 6 séries » d'un bloc à toutes les tailles ; la croix « Ignorer l’alerte : Épaules, Triceps, Pectoraux » les masque tous (méta `groupAlertsIgnored` des trois groupes) ; vacances les 2 dernières semaines : les six groupes dans le même bandeau ; avec un bilan prêt : une pastille, « Progrès : bilan prêt, groupe moins travaillé » ; une seule semaine terminée : ni ligne ni pastille ; deux : l'alerte ; une seule semaine en baisse : rien. Cas le plus chargé (version 1.40.0 : question d'activité, 7 groupes, un bandeau qui cite 3 groupes (version 1.52.1), séance à compléter, suggestion, rappel de sauvegarde, sans puis avec séance prévue ; version 1.41.1, en plus, sans puis avec séance prévue, 50 min de tapis dans la séance du matin, à 4 exercices de jambes, « Jambes (15 séries · +50 min cardio) · aujourd’hui » (version 1.45.0) : titre du récapitulatif complet à 412 × 915 et 360 × 800 px, sans « · 50 min de cardio » à 360 × 800 px avec le texte à 115 % (version 1.52.1 : bandeau de 3 lignes) ; à 320 × 711 px, forme `compact` (titre court, « Jambes (15 séries) · aujourd’hui ») ; sans cardio, à 320 × 711 px, titre sans les noms de jours depuis la version 1.52.1 (complet avant), complet à 412 et 360 px) : « Démarrer » entièrement au-dessus de la barre d'onglets, sans défiler, 48 px, 8 px, rien ne dépasse, à 412 × 915, 360 × 800 et 320 × 711 px et à 360 × 800 px avec le texte à 115 %. Le test 225 contrôle aussi l'accueil et l'onglet Progrès avec l'alerte.

### Séance pour compléter la semaine (§5.15, version 1.39.0)

292. Données simulées (version 1.45.0, objectif 10 séries), jeudi 12 nov. 9 h : scores pectoraux 9, dos 3, épaules 6, triceps 6, jambes 6, biceps 4,5 ; pectoraux et dos (travaillés hier à la salle) écartés ; proposés, dans l'ordre de la séance : leg extension, presse (2ᵉ exercice des jambes), élévations latérales, extension triceps poulie, curl haltères ; à l'objectif ensuite : jambes ; encore sous l'objectif : pectoraux et dos (écartés), épaules, biceps, triceps ; échauffement : tapis 10 min (premier cardio du lundi). Le vendredi, après une séance le jeudi : chest press, tirage horizontal, tirage vertical (2ᵉ exercice du dos), élévations latérales, extension triceps, curl ; à l'objectif : pectoraux, épaules, biceps, triceps ; encore sous l'objectif : dos et jambes (les jambes écartées, faites la veille) ; le rameur de cette séance en échauffement. Rien le lundi avant une séance à la salle, ni après une séance à la maison seulement, ni le dimanche après une séance à la salle, ni quand tout est à l'objectif ; séance en cours non comptée ; la maison n'écarte rien ; un exercice dont un groupe secondaire a été travaillé la veille passe après ; 6 au plus (« pas de place ») ; abdos en bonus, hors des 6, écartés s'ils ont été travaillés la veille ; exercice à charge fait seulement à la maison, fait il y a plus de 6 semaines ou archivé : jamais proposé ; sans cardio : pas d'échauffement ; échéance (version 1.40.1) : « aujourd'hui » le dimanche seulement, pas pour le jeudi, le vendredi proposé le jeudi, ni le dimanche proposé le samedi ; données simulées jamais chargées par l'application.
293. « Démarrer cette séance » : séance prévue avec l'échauffement en tête, charge et cible du moteur, à la salle ; terminée, elle ne consomme pas la séance prévue enregistrée. « En faire ma séance prévue » : échauffement (nouvel identifiant) puis exercices ; la ligne de l'accueil disparaît quand le plan reprend ses exercices.
294. (bout en bout, format smartphone) Carte « Séance pour compléter la semaine », « D'ici dimanche · 5 exercices » (versions 1.40.1 et 1.45.0), pastilles Jambes, Épaules, Triceps, Biceps à la couleur de leur groupe (13 px), cadre neutre, juste au-dessus de « Préparer ma prochaine séance », 48 px (version 1.40.0), « Démarrer une séance » à l'écran ; écran : onglet Séance, échauffement « Tapis de marche · inclinaison neutre · 10 min », cinq cartes à la couleur de leur groupe (leg extension, presse, élévations latérales, extension triceps poulie, curl haltères) (« 3 × 11 à 40 kg », « ↑ +1 rép. », « 3 × 11 à 8 kg / haltère »), « … encore sous 10 séries cette semaine. », « Avec cette séance, à l'objectif : Jambes. », « Encore sous l'objectif : Pectoraux, Dos, Épaules, Biceps, Triceps. », « Pas cette fois (séance à la salle hier) : Pectoraux, Dos. » ; rien ne dépasse, éléments tactiles de 48 px à 8 px l'un de l'autre, à 412, 360 et 320 px et à 360 px avec le texte à 115 % ; « En faire ma séance prévue » : plan en base, ligne disparue ; avec une séance prévue : ligne sous son résumé, « Remplacer ma séance prévue », « Non » la garde, « Oui, remplacer » la remplace ; « Démarrer cette séance » : échauffement prévu en tête, validé, leg extension ouvert, séance terminée (origine distincte du plan, cardio enregistré), séance prévue intacte ; de retour sur l'accueil, recalculée pour demain (« D'ici dimanche · 6 exercices », Pectoraux, Dos, Épaules, Triceps, Biceps ; à l'objectif : Pectoraux, Épaules, Biceps, Triceps ; encore sous : Dos, Jambes ; jambes écartées, faites aujourd'hui) ; biceps à 9 : complété par le tirage proposé (groupe secondaire) ; lundi matin avant une séance à la salle : rien ; dimanche matin : « Aujourd'hui · … » et « À faire aujourd'hui, à la salle : … ». Le test 225 contrôle aussi l'accueil avec la ligne, l'écran et la confirmation « Remplacer ma séance prévue ».

### Cardio pour les jambes (§19.6, versions 1.41.0 et 1.41.1)

295. Machines : tapis, vélo elliptique, vélo, « Autre » et toute machine ajoutée comptent, le rameur non ; une liste enregistrée avant la version 1.41.0 (sans la case) : le rameur, même renommé, ne compte pas ; la case est gardée à la lecture, une valeur invalide écartée. Récapitulatif (version 1.45.0) : 20 min de tapis + 25 min de vélo à la maison, cardio seul → jambes 3 séries, orange, « 3 séries · +45 min cardio », sans « hier » ; 44 min : rien ; rameur exclu (60 min de rameur + 30 de tapis : rien), elliptique, « Autre » et une machine ajoutée comptés ; réglage changé (rameur coché, tapis décoché) suivi ; machine retirée de la liste : règle par défaut ; 200 min → 3 séries (une fois par semaine), total réel affiché ; leg extension 3 séries et 50 min de tapis le même jour : 6 séries, « 6 séries · +50 min cardio » ; avec des séries à la maison : 12 séries, rouge ; cardio de la semaine précédente, séance en cours : rien ; lundi suivant : rien ; autres groupes et en-tête identiques.
296. Bilans : semaine du 5 oct. (50 min, salle et maison) : « Jambes : 3 séries (+50 min cardio) », bâton 3 séries, jambes travaillées (version 1.45.0) ; semaine du 19 (40 min, rameur exclu) : « Jambes : 3 séries (1 séance) », sans cardio ; semaine du 26 (62 min sur la semaine) : 3 séries, comme le récapitulatif ; octobre : semaine par semaine dans le mois (le 1er : 45 min ; semaine du 5 : 50 ; semaine du 26 : 42 en octobre, rien) → « Jambes : 9 séries (1 séance, +95 min cardio sur 2 semaines) », 3 séries par semaine comptée dans le bâton ; réglage suivi. Séries par semaine, indice par groupe et profil du moteur identiques avec ou sans cardio (l'alerte « groupe moins travaillé » en tient compte depuis la version 1.51.0, test 319). Séance pour compléter la semaine : 3 séries de plus pour les jambes avec 50 min de tapis, rien avec le tapis décoché ; l'échauffement proposé (40 min de tapis) compte dans « Avec cette séance, à l'objectif ». Vraies données (`perso/`, exports du 27/10 et du 30/10) : 11, 33 et 20 min les semaines du 12, 19 et 26 octobre, récapitulatifs et textes des bilans identiques à ceux sans cardio compté.
297. (bout en bout, format smartphone) 35 min comptées (tapis 20, elliptique 15 ; rameur 15 exclu) : « Jambes » ; séance de cardio seul, 10 min de vélo : « Jambes (3 séries · +45 min cardio) », orange (version 1.45.0), pectoraux et dos inchangés ; Réglages › Machines de cardio : « Compte pour les jambes » cochée sauf pour le rameur, cochée pour « Marches » ajoutée, cases de 48 px dans l'écran à 412, 360 et 320 px ; rameur coché et elliptique décoché, enregistrés en base (`legs`), gardés après rechargement ; tapis décoché : « Jambes », recoché : « +45 min cardio » ; case dans le cadre du récapitulatif à 412, 360 et 320 px ; bilan de la semaine : bâton des jambes à 3 séries, « Jambes : +3 séries pour 45 min de cardio. », mail « - Jambes : 3 séries (+45 min cardio) » (version 1.45.0) ; bilan d'octobre : « 1 semaine à 45 min ou plus (45 min) », mail « (+45 min cardio sur 1 semaine) » ; rien ne dépasse. Le test 225 contrôle aussi les réglages des machines avec la case, l'accueil avec « +60 min cardio » et les bilans de la semaine et du mois avec la phrase du cardio ; les tests 235 et 124 comptent les champs de nom des machines.
298. (versions 1.41.1 et 1.45.0) Titre du récapitulatif : quatre formes, complète, sans « · 50 min de cardio », sans les noms de jours (« Semaine du 26 oct. au 1 nov. », « Semaine du 9 au 15 nov. »), puis `compact` (titre court, et la case Jambes sans « +50 min cardio », ses séries comptées) ; forme par défaut inchangée. Le test 291 vérifie le choix de la forme à l'écran.

### Réglages entre fenêtres et ordre de l'historique (§7.9, §12, version 1.41.2)

299. (unitaire et bout en bout) Deux fenêtres : « Abdominaux » ajouté au récapitulatif dans l'une apparaît sur l'accueil de l'autre sans rechargement ; tapis décoché (« Compte pour les jambes ») dans l'une, décoché dans les réglages ouverts de l'autre, où une machine ajoutée ensuite ne le recoche pas (base : tapis `legs: false` et la nouvelle machine) ; une fenêtre sans canal entre fenêtres reprend le réglage en revenant au premier plan. Ordre : séance importée sans heure et séances du même jour à 8 h et 18 h, activité à 21 h : ordre du moteur (matin, soir, activité, séance sans heure), séance dont la date a été changée rangée à sa nouvelle date ; récents dans le même ordre ; bout en bout : historique (la séance importée en premier), « Dernière fois » du pec deck à 35 kg (séance importée), récents Pec deck, Leg curl, Chest press. Contre-test : sur la version 1.41.1, les deux tests de bout en bout échouent.

### Calendrier, groupes et score : une seule définition (version 1.41.3)

300. (unitaire) Calendrier (`src/domain/calendar.ts`) : lundi 0 h 00 de la semaine, y compris le dimanche du passage à l'heure d'hiver ; semaine du lundi au lundi suivant 0 h 00 ; date « AAAA-MM-JJ » en heure locale, décalée d'un jour (fin de mois, février) ; début d'une séance sans heure à minuit ; matin avant midi, après-midi avant 18 h, soir ensuite. Groupes (`src/domain/muscleGroups.ts`) : ordre de la bibliothèque identique à celui des libellés, ordre du récapitulatif, sept groupes principaux, sous-groupes des jambes rattachés à « Jambes » (seulement si « Jambes » est affiché et le sous-groupe non). Score : `groupScore` donne le score de chaque case du récapitulatif (données simulées). Travail (`countsAsWork`) : une performance partielle importée compte, y compris pour « la veille » de la séance pour compléter la semaine (dos écarté) ; contre-test sur l'ancienne règle. Non-régression : tout ce que calculent l'appli (moteur, récapitulatif, alertes, suggestion, bilans et leur écran, groupes, noms de séance, récents) est identique à la version 1.41.1 sur les deux vrais exports, jour par jour du 12 octobre au 5 novembre (`perso/`), et les 60 écrans capturés de chaque export sont identiques.

### Changer la date d'une séance passée (§10, version 1.41.4)

301. (unitaire et bout en bout) Séance du dimanche 25 octobre 2026 (passage à l'heure d'hiver), 18 h – 19 h, déplacée au lundi 26 : début et fin le lundi à 18 h et 19 h (durée 1 h), nom par défaut « Séance du 26 octobre 2026 — 18 h 00 » ; récapitulatif (2 séances la semaine du 26 avec celle du lundi 8 h, 0 la semaine du 19), bilans de la semaine (2 et 0), séries par semaine (6 séries de pectoraux la semaine du 26) et moteur (après la séance du lundi 8 h, son palier en dernier) la rangent tous dans la nouvelle semaine ; séance sans heure : toujours sans heure, nom importé à la nouvelle date ; nom donné à la main gardé ; même date : rien ne change. Bout en bout : date changée dans le détail, en-tête « 26 octobre 2026 · 18 h 00 – 19 h 00 », séance en base, récapitulatif « 1 séance » et « Pectoraux (3 séries) » (version 1.45.0), bilan de la semaine du 26, recherche « 26 octobre ». Contre-test : sur la version 1.41.3, les deux tests unitaires et le test de bout en bout échouent.

### Séances « Mal passé », série de rouges et séance de départ (§5.3.2, §7.8, versions 1.42.0 et 1.42.1)

302. Séquences de la simulation du 6 novembre 2026, au même poids : alternance Mal / Très mal → rouges 0, 1, 1, 2, 2, 3, 3, 4, « poids inférieur » après la 8ᵉ ; le curl de l'utilisateur (Mal, Très mal, 8-8-6 Mal, Très mal, Mal) → 0, 1, 1, 2, 2 ; jamais de baisse pour Mal ×6, Très mal ×2 puis Mal ×4 (2 au plus), une mauvaise passe suivie d'un retour au vert, malade une semaine, un débutant qui rate une série de temps en temps, un débutant bloqué à 3×10, un ressenti oublié (« Moyen » et « inconnu » remettent à 0) ; 8-7-7 « Mal » reste rouge ; nouveau poids : compteur reparti ; baisse déjà proposée : « Mal » (8-8-8 ou 8-8-7) la laisse (refus, 4 rouges), « Moyen » ou une verte la retire, une rouge la maintient (5) ; au poids du corps, cible −1 à la 4ᵉ rouge. Non-régression : vraies données (exports du 27/10, du 30/10 et du 6/11, jour par jour, `perso/`) identiques à la version 1.41.4. Contre-test : sur la version 1.41.4, les cinq tests échouent.
303. (unitaire et bout en bout) Carte : 10 kg au lieu de 12 sans recommandation → « ↓ Nouvelle charge : séance de départ » (« 3 × 8 à 10 kg », aucun repère), 14 kg → « ↑ … », 12 kg → rien, charge à saisir → rien ; « poids supérieur » recommandé : plus lourd suivi → rien, plus léger → « ↓ … » ; « poids inférieur » recommandé (pec deck, quatre rouges) : 35 kg suivi → rien ; dips assistés, 35 ou 25 kg d'aide → « Nouvelle aide : séance de départ », sans flèche ; le moteur traite la séance en changement non recommandé (ne valide pas, la suivante valide). Fiche : « Série en cours : 2 séances rouges » juste sous « Record » (Très mal, Mal, Très mal), jamais dans « Dernière fois », aussi dans le bloc « à la maison » ; pec deck à quatre rouges : « ↓ Poids inférieur », pas de série ; après la séance à 10 kg : historique « cible 3 × 8 · Bien passé · séance de départ » (une seule ligne), plus de série à la salle ; pec deck suivi : pas marqué. Le test 225 contrôle aussi la fiche avec la série en cours et la carte « ↓ Nouvelle charge : séance de départ » (texte à 115 % compris). Contre-test : sur la version 1.41.4, trois des quatre tests unitaires et le test de bout en bout échouent.
304. (version 1.42.1) Bilans : Très mal, Mal, Très mal la semaine précédente, puis Mal, Très mal → « Presse à cuisses : 1 séance rouge cette semaine (série en cours : 3 rouges à 100 kg) » ; puis Mal, Très mal → « série de 4 rouges à 100 kg → poids inférieur recommandé (25 oct.) » ; jamais « de suite », à l'écran comme dans le mail ; tests 190, 192, 248, 253 et 273 mis à jour. Bout en bout (test 303) : bilan de progression, « série en cours : 2 rouges » pour le curl à la salle et à la maison, ni « de suite » ni « consécutives ». Contre-test : sur la version 1.42.0, les tests 190, 192 et 304 et le test 303 de bout en bout échouent.

### Écran « Cardio » (§19.12, version 1.43.0)

305. (unitaire et bout en bout) Périodes : semaine du lundi 0 h 00 (dimanche 23 h dans la semaine précédente, lundi 0 h 00 dans la nouvelle), mois calendaire, depuis le début ; séances terminées seulement, salle et maison, rameur compris, séance en cours exclue ; par machine : temps, nombre de fois, distance sur les fois saisies, minutes par inclinaison ; machine renommée sous son nom actuel, machine retirée sous le nom de son dernier bloc ; pourcentages entiers de somme 100 (10/10/10 → 34, 33, 33) ; calcul pur. Bout en bout : « Cardio » juste sous « Par groupe musculaire », au-dessus de « Mon poids » (version 1.43.1), rien sur l'accueil ; onglet Progrès actif ; puces « Cette semaine » (par défaut), « Ce mois », « Depuis le début » ; total « Semaine du 2 au 8 nov. 2026 », « 1 h 11 · 4 fois · 2 machines » ; tapis « 1 h 00 · 2 fois · moyenne 30 min », « Distance : 1,2 km · moyenne 1,2 km · sur 1 fois sur 2 », « Inclinaison : neutre 25 % · moyenne 75 % · haute 0 % » ; rameur sans inclinaison ; mois et depuis le début (machine retirée « Stepper », tri par temps) ; rien ne dépasse de l'écran ni des cartes à 412, 360 et 320 px, chaque élément entier ; cartes neutres, aucun graphique ; puce gardée au retour ; « retour » vers Progrès ; semaine sans cardio : « Aucun cardio cette semaine. ». Contre-test : sans l'écran (version 1.42.1), le test de bout en bout échoue ; avec les espaces de séparation dans les segments insécables (lignes qui ne se coupent pas), le test 305 et le test 225 « Cardio » échouent (débordement) ; avec un nom de machine à 18 px, le test 225 « Cardio » échoue (tailles de police). Version 1.43.1 : avec l'entrée « Cardio » à son ancienne place (dernière, sous « Mon poids »), le test de bout en bout échoue. Version 1.44.0 (présentation en barres) : temps en tête (« 1 h 00 », « 11 min ») ; barres du temps « 85 % du temps total », « 15 % du temps total », toutes blanches, 16 px, longueurs 56,7 %, 28,4 % et 14,9 % (80, 40 et 21 min sur 141) ; détails « 2 fois · moy. 30 min · 1,2 km · moy. 1,2 km » et la pastille « 1/2 » (lecteur d'écran : « distance notée 1 fois sur 2 »), « 1 fois · moy. 40 min » sans distance ; inclinaison du tapis en fine barre séparée sous les détails, 8 px, sur toute la largeur (18,8 %, 56,3 %, 25 %), lecteur d'écran « Inclinaison : neutre 25 %, moyenne 75 %, haute 0 % », légende « neutre », « moyenne », « haute » ; rien pour le rameur ; détails sur deux lignes à 320 px, chaque élément entier. Contre-test : avec l'écran de la version 1.43.1, il échoue. Version 1.44.1 : segments neutre (vide, contour #90949e), moyenne (#90949e), haute (blanc pur), séparés de 2 px, largeurs proportionnelles au temps (à 0,5 point près), un niveau à 0 % absent (semaine : deux segments), légende aux mêmes teintes, contrastes calculés sur les couleurs affichées d'au moins 3:1 (contour neutre / fond, moyenne / fond, neutre vide / moyenne, moyenne / haute, haute / fond). Contre-tests : avec l'écran de la version 1.44.0, ou avec l'ancien gris clair #b4bcc8 pour la moyenne, il échoue.

### Récapitulatif en séries (§19.6, version 1.45.0)

306. (unitaire et bout en bout) Score en séries : identique à `groupWeeklySets` (graphique « Séries par semaine ») sur les données simulées, une séance sur trois à la maison, 21 semaines × 7 groupes ; une activité confirmée +3 par groupe, deux le même jour +6, aussi le jour d'une séance de jambes ; cardio des jambes : 45 min +3, 44 min rien, 3 au plus par semaine ; couleurs aux bornes (vert sous 3, orange de 3 au seuil exclu, rouge au seuil) avec les seuils 10, 6 et 20 ; libellés (« 15 séries », « 1,5 série », « badminton ×2 », « +50 min cardio ») ; tri. Contre-tests : une grosse séance de jambes de 12 séries est rouge (orange avant), deux curls de 3 séries orange (rouge avant). Bout en bout, jeudi 22 oct. 2026 (lundi grosse séance de jambes 4 × 3 séries et tirage vertical, mardi curl haltères, mercredi curl barre droite) : pectoraux, épaules et triceps verts, « Dos (3 séries) » orange, « Biceps (7,5 séries) · hier » orange, « Jambes (12 séries) » rouge ; seuil à 12 : jambes rouges, à 13 : orange (`redSets` 13 en base, gardé après relance) ; avec un badminton et 50 min de tapis : « 4 séances · 1 activité · 50 min de cardio », « Épaules (3 séries · badminton) » orange, « Jambes (18 séries · badminton · +50 min cardio) » rouge ; rien ne dépasse à 412, 360 et 320 px.
307. (unitaire et bout en bout) Seuil du rouge en séries : ancien seuil converti (2 → 10, 3 → 15, 4 et 7 → 20), 6 et 20 gardés, 5, 21 ou une valeur invalide → 10 ; un `redSets` valide l'emporte sur `redThreshold` ; une sauvegarde au format 7 avec `redThreshold` restaurée convertie, l'export écrit `redSets` sans `redThreshold`, réimport identique. Bout en bout : séance du jour (pectoraux 10 séries, triceps 15, biceps 2) : pectoraux et triceps rouges, biceps vert au seuil 10 ; Réglages, « Rouge à partir de (séries) » à 10, « − » jusqu'à 6 puis désactivé (méta `redSets` 6), « + » jusqu'à 20 puis désactivé ; à 20, pectoraux et triceps orange ; 48 px, rien ne dépasse à 412, 360 et 320 px ; base antérieure avec `redThreshold` 2 → 10, 3 → 15 (pectoraux orange, triceps rouge) ; export `redSets` 10 sans `redThreshold`.
308. (unitaire et bout en bout) Bilans en séries : bâtons = `groupWeeklySets` + 3 par activité + 3 par semaine de cardio des jambes, même total que le récapitulatif, semaine et mois (cardio semaine par semaine) ; texte du mail (« Pectoraux : 6,5 séries (1 séance, +2 séries maison) », « Jambes : 12 séries (1 séance, +1 indirect, +100 min cardio sur 2 semaines) », puis la ligne de l'alerte de la semaine, version 1.52.1) ; contre-test sur l'ancien calcul ; groupes secondaires à la maison hors de « Non travaillés », sans « () » ; performance partielle seule : « Dos : 0 série (1 séance) ». Bout en bout : « N séries » en 13 px gris sous le nom du groupe, hauteur des bâtons proportionnelle au total (à 0,5 px près), phrase du cardio de la semaine et du mois, texte du mail, rien ne dépasse à 412, 360 et 320 px, « N séries » sur une ligne dans le cadre, aussi à 320 px avec le texte à 115 %.
309. Séance pour compléter la semaine : objectif 10 séries, qui suit le réglage (6 et 20) ; 2 exercices au plus par groupe ; 6 au total (les mollets sans place) ; groupe complété par un groupe secondaire, contre-test biceps à 6 : son propre curl ; règle des 4 exercices au moins ; séries standard dans la projection : pompes à 2 séries → 3 + 2 = 5, sous un objectif de 6 ; contre-test, pompes à 3 séries : à l'objectif ; avec 3 séries écrites en dur dans la projection, le test échoue.

### Export pour le coach (§19.13, version 1.46.0)

310. (unitaire) Semaine exportée : la dernière terminée (lundi 16 nov. → du 9 au 15, `myfitapp-coach-2026-11-09.txt` depuis la version 1.47.1, « Semaine du 9 au 15 nov. » ; dimanche 15 au soir → du 2 au 8 ; « du 26 oct. au 1 nov. », « du 28 déc. 2026 au 3 janv. 2027 ») ; bouton seulement avec une séance terminée avant la semaine en cours. Données simulées (§19.10) avec, dans la semaine du 19 oct., un pec deck rouge (8-5-5, « très mal »), un curl plus léger sans recommandation (séance de départ), 50 min de tapis, une séance à la maison, une séance importée avec une performance partielle, le badminton, et une séance le lundi 26 : sections dans l'ordre, aucun identifiant interne (ni clé `id`, `variantId`…, ni identifiant de séance ou de variante dans le texte), JSON compact relu à l'identique (une performance par ligne, plus court qu'un JSON indenté partout), seuil du rouge réglé dans les règles (10, 12) ; contexte (première séance, séances salle / maison, semaines suivies, habitudes, pesées jusqu'au dimanche) ; séances de la semaine (jour, heure et durée à la salle seulement, importée), performances (types et clés de charge : `charge_kg`, `charge_kg_par_haltere`, `aide_kg`, aucune pour la durée ; statut, validation, séance de départ, partielle sans statut), cardio, activités ; récapitulatif : total et couleur de chaque groupe égaux au récapitulatif de l'accueil le dimanche soir, directes + indirectes + activités + cardio = total, texte du bilan identique au mail ; la séance du lundi 26 ne change rien (contre-test : sans l'arrêt au dimanche soir, le test échoue) ; exercices par suivi (salle, maison, un seul suivi), 5 dernières performances dans l'ordre, prochaine cible ; tendance de 8 semaines (séries = score du récapitulatif, indice = celui du bilan par groupe) ; signaux (difficultés, séance pour compléter la semaine telle que proposée le dimanche soir) ; alertes (données des alertes, §19.11, version 1.51.0 : « Dos : 3 et 3 séries ces 2 semaines (sous 6) », ses 2 scores et le seuil, affichée dans l'appli ou ignorée signalée ; au seuil de 9, tous les groupes du plus bas au plus haut, tous cités par le bandeau (version 1.52.1) ; règle et contexte avec le seuil réglé) ; aucune séance proposée : sa raison (aucune séance à la salle, séance à la salle le dimanche).
311. (bout en bout) Base vide, puis une seule séance dans la semaine en cours : pas de bouton ; avec les données simulées, le lundi 26 oct. : « Partager pour le coach », « Semaine du 19 au 25 oct. » en 13 px dessous, sous « Cardio », au-dessus de « Mon poids », 56 px au moins, bouton secondaire ; partage natif avec le fichier (`myfitapp-coach-2026-10-19.txt`, `text/plain` depuis la version 1.47.1, titre « MyFitApp — données pour le coach, semaine du 19 au 25 oct. 2026 »), « Fichier partagé. », semaine du 19 au 25 seulement (pas la séance du lundi 26), aucun identifiant interne, une performance par ligne, 8 semaines de tendance ; texte du bilan identique au « Texte du mail » de l'écran du bilan ; la semaine en cours ouverte dans le bilan, le bouton exporte toujours la dernière terminée ; partage annulé : ni téléchargement ni message ; fichier refusé par le navigateur : téléchargement, même nom, même contenu, « Fichier téléchargé : … » ; le dimanche 25 au soir : la semaine du 12 au 18. Le test 225 contrôle l'onglet Progrès avec le bouton, et, depuis la version 1.47.0, le bandeau de la semaine avec « Partager pour le coach » puis avec « Envoyé au coach ✓ ». Vraies données (`perso/`, six exports depuis la version 1.55.0, qui ajoute la sauvegarde du 19/11, chaque semaine terminée depuis le 19 octobre) : mêmes récapitulatifs et textes de bilan que l'appli, rien après le dimanche, aucun identifiant. Version 1.55.0 : le fichier contient aussi la bibliothèque (test 328). Version 1.47.1 : le partage simulé refuse, comme Chrome sur Android, tout fichier `.json` (nom ou type) ; contre-test : avec l'ancien nom `.json`, le fichier est téléchargé et le test échoue (« Fichier téléchargé : myfitapp-coach-2026-10-19.json. »).
312. (unitaire, version 1.47.0) Réglage « Rappel de l'export coach » (`coachReminder`) : coché par défaut, pour une sauvegarde antérieure et pour une valeur invalide, décoché gardé ; dans la sauvegarde, relu à l'identique ; la semaine envoyée (`coachSent`) n'est pas dans la sauvegarde, et seul un lundi valide est gardé. Le test 193 attend aussi le nouveau champ.
313. (bout en bout, version 1.47.0) Lundi 26 oct. : bandeau de la semaine avec « Partager pour le coach » sur sa propre ligne, sous « Voir » et « Plus tard », 48 px au moins, dans le bandeau à 412, 360 et 320 px ; aucun dans le bandeau du mois ; partagé : « Envoyé au coach ✓ », méta `coachSent` 2026-10-19, gardé après relance, pastille « bilan prêt » toujours là ; même fichier que le bouton sous « Cardio », qui ne change pas ; Réglages › Bilans : « Rappel de l'export coach » coché, décoché (`coachReminder` false) : ni bouton ni « Envoyé » dans le bandeau, bouton sous « Cardio » toujours là, recoché : « Envoyé au coach ✓ » ; lundi suivant : le bouton revient, partage annulé : rien, fichier refusé : téléchargé et « Envoyé au coach ✓ » ; lundi 9 nov. : envoi par le bouton sous « Cardio », le bandeau l'affiche aussi ; « Voir » : bandeau disparu. Le test 311 vise le bouton sous « Cardio » (le bandeau en a un second).

### Fiche depuis la séance prévue (§5.9, version 1.48.0)

314. (bout en bout) Préparation de sept éléments à 412 × 600 px (données simulées de la semaine du 9 nov.) : lien vignette + nom vers la fiche, 48 px, s'arrêtant au nom, à 8 px au moins du menu « ⋯ » ; ordre changé, cardio en cours d'ajout (12 min, pas validé), carte centrée : la vignette ouvre la fiche, le retour d'Android ramène à la même position (au pixel), au cardio en cours (12), à l'ordre enregistré ; le nom de la dernière carte, puis la flèche « ‹ » de la fiche : même chose ; la cible n'ouvre rien, « ↑ » réordonne ; menu « ⋯ » ouvert : un appui sur le nom de la carte suivante (hors du panneau) ferme seulement le menu ; « Voir la fiche de l'exercice » et « Retirer de la séance prévue » toujours au menu ; correction d'un cardio en cours (25 min) retrouvée au retour, rien d'enregistré ; rouverte depuis l'accueil : neuve, en haut. Accueil (version 1.48.1) : « Ma séance prévue » sans aucun lien, un seul bouton, texte du résumé inchangé ; un appui sur un nom ouvre la préparation. Suggestion (« Compléter la semaine », 412 × 450 px) : confirmation « Remplacer ma séance prévue » ouverte et écran défilé retrouvés au retour de la fiche, plan non remplacé ; la cible n'ouvre rien. Séance prévue démarrée : aucun lien vers la fiche ajouté, « Voir la fiche de l'exercice » dans le menu de la carte. Contre-tests : sans la mémoire de l'écran, le cardio en cours est perdu au retour ; sans le fond du menu ouvert, l'appui sur le nom de la carte suivante ouvre la fiche ; les deux font échouer le test. Le test 225 contrôle la préparation et la suggestion avec les liens (menus ouverts compris), et l'accueil avec un plan.

### Ordre de la liste d'ajout et nombre de séries (§5.16, §5.17, version 1.49.0)

315. (unitaire et bout en bout ; filtre : version 1.58.0, test 350) Liste d'ajout : « Favoris » (dans l'ordre de la bibliothèque), « Récents » (exercices faits au lieu de la séance, du plus récent au plus ancien, séance en cours exclue ; à la salle, les séances à la salle seulement ; à la maison, celles de la maison seulement ; séance prévue : salle), « Tous les exercices » (le reste, ordre de la bibliothèque) ; chaque exercice-variante une seule fois (un favori fait n'est que dans « Favoris »), aucun perdu ; une part vide n'a pas d'intertitre ; filtre « Jambes » et « Pectoraux » : parts limitées au groupe. Recherche (version 1.49.1) : la pertinence d'abord ; « shoulder press » avec le chest press récent (et même favori) : développé épaules machine, développé militaire, puis le chest press en tête de sa pertinence, un favori de même pertinence (développé incliné) devant lui ; « curl biceps » : favori (poulie corde), récents du plus récent au plus ancien (haltères, barre droite), puis les autres curls de même pertinence, le marteau (favori) et le pupitre après ; sans favori ni récent, l'ordre de la recherche. Bout en bout : pec deck mis en favori depuis sa fiche ; séance à la salle : intertitres « Favoris », « Récents », « Tous les exercices » (13 px, aucun titre de section), récents leg extension, chest press, tirage vertical (le curl et le crunch faits à la maison dans « Tous les exercices », les autres prises du tirage aussi) ; « Jambes » : « Récents » (leg extension) et « Tous les exercices » ; « shoulder press » : une seule liste « Résultats », sans intertitres, développé épaules machine, développé militaire, chest press, puis les autres développés ; un appui ajoute le chest press ; passée à la maison : récents curl haltères, crunch au sol ; « curl biceps » : le curl aux haltères en tête des cinq curls, puis le marteau et le pupitre ; préparation de la séance prévue : récents de la salle ; bibliothèque inchangée (« Récents », « Favoris », « Dos »… en titres de section). Contre-tests : sans l'ordre de l'ajout (écran de la bibliothèque), le test échoue ; sans la pertinence d'abord dans une recherche (version 1.49.1), le test unitaire et le test de bout en bout échouent.
316. (unitaire et bout en bout) Proposition d'ajuster le nombre de séries : crunch au sol 1, 2, 2 séries : rien ; une 3ᵉ fois à 2 : « Tu fais souvent 2 séries : passer à 2 ? » (« 1 série ») ; séance en cours, performance partielle ou sans série, autre exercice ignorés ; 3 séries de nouveau, ou 2, 2, 1 : rien ; au standard : rien ; jamais à la hausse (pompes, 2 séries standard, faites 3 fois à 3 : rien ; 3 fois à 1 : « passer à 1 ? ») ; même suivi (curl haltères : salle et maison séparées ; crunch au sol : salle et maison mêlées) ; « Non » : rien jusqu'à 3 nouvelles séances après le refus ; mémoire relue (entrées mal formées écartées) ; « Oui » : seul le nombre de séries change (plage, type, plage de la maison gardés), palier et cible inchangés pour des séances à 2 sur 3 prévues. Bout en bout : fiche, sous la prochaine cible, « Oui » et « Non » de 48 px à 8 px l'un de l'autre ; « Non » : masquée, même après relance et 2 nouvelles séances, de retour à la 3ᵉ ; carte en séance : la même proposition avec « Valider les 3 séries » ; « Oui » : « Valider les 2 séries », « 0/2 », base `{ bodyweight: true, sets: 2 }`, séances passées identiques, séries prévues 2 ; fiche : cible « 2 × … » (mêmes répétitions), plus de proposition. Vraies données (`perso/`, cinq exports) : aucun suivi concerné ; « Oui » ne changerait ni la cible ni le palier. Contre-test : sans la mémoire du « Non », le test échoue (proposition de retour après relance). Le test 225 contrôle la liste d'ajout (favoris et récents, recherche), la fiche et la carte en séance avec la proposition (texte à 115 % compris).

### Séries par semaine : semaine en cours (§19.10, version 1.49.2)

317. (bout en bout) Le cas de l'utilisateur, mardi 17 novembre 2026 : 3 séries d'écarté couché haltères à la maison le matin, chest press et dips assistés (pectoraux en secondaire) les semaines d'avant ; récapitulatif « Pectoraux (3 séries) » ; « Séries par semaine » des pectoraux : semaine en cours 3 directes, 0 indirecte ; sa partie directe a la même teinte et la même opacité (1) que celle d'une semaine terminée, pas celle de l'indirect (0,4) ; contour en pointillés à la couleur du groupe, autour de la barre sans la toucher, à 2 px au moins de la barre précédente, dans le graphique ; le total au-dessus du contour, sans le toucher ; « en cours » sous sa date (même point d'ancrage) ; rien ne dépasse, à 412, 360 et 320 px. Contre-test : avec le rendu de la version 1.49.1 (barre à 0,45), le test échoue. Le test 283 attend aussi l'opacité 1 et le contour en pointillés.

### Bilans : comparaison avec la période précédente entière (§19.7, version 1.50.0)

318. (unitaire et bout en bout) Le cas de l'utilisateur, mardi 17 novembre 2026 : en octobre, deux séances importées sans heure (12 et 15), une de 40 min (16, 11 min de vélo elliptique), un futsal (21) ; en novembre, une séance de 45 min (3, 16 min de tapis), une à la maison (4), le badminton (16). Novembre, en cours, comparé à tout octobre : « Par rapport au mois dernier », « 2 séances (dont 1 à la maison), −1 par rapport au mois dernier », « Durée en salle : 45 min, +5 min par rapport au mois dernier » (les séances sans durée comptent pour 0), cardio 16 contre 11 ; activités : badminton ×1 contre futsal ×1, « = autant » ; un 2ᵉ badminton en novembre : « ▲ +1 » ; le 1er novembre au matin : « 0 séance, −3 », « 0 min, −40 min » ; octobre, premier mois suivi : « 40 min (2 séances sans durée) », sans écart ; semaine en cours comparée à toute la semaine du 9 au 15, « Par rapport à la semaine dernière » ; semaine terminée : même libellé ; texte du mail aligné, sans « 1er–17 », « du mois dernier » ni « pas de comparaison ». Bout en bout : tuiles du mois en cours (« Activités 1 … = autant », « Durée en salle 45 min … ▲ +5 min », « Séances 1 ▼ −2 »), aucun « pas de comparaison », texte du mail, rien ne dépasse à 412, 360 et 320 px, 2ᵉ activité « ▲ +1 », semaine en cours « = autant ». Contre-test : avec le calcul de la version 1.49.3, le test unitaire échoue (14 vérifications, dont les activités du badminton contre le futsal et la durée) et le test de bout en bout aussi (« Par rapport au 1er–17 du mois dernier »). Vraies données (`perso/`, sauvegarde du 17/11) : novembre « 15 séances (dont 9 à la maison), +4 par rapport au mois dernier », « Durée en salle : 4 h 02, −12 min par rapport au mois dernier », activités 1 contre 1, cardio 63 contre 70 min ; semaine « −5 », « 42 min, −1 h 14 ». Tests 191, 237, 256, 284, 194, 285 et 225 adaptés ; les instantanés des vraies données (§22) ignorent la période comparée et la fin de comparaison des lignes du mail (`withoutSeries`, `perso/tests/derive.ts`).

### Alerte « groupe moins travaillé » au seuil (§19.11, versions 1.51.0 et 1.52.1)

319. (unitaire et bout en bout) Strictement sous le seuil sur chacune des 2 dernières semaines terminées : données simulées, le dos à 3 et 3 : rien au seuil de 3, l'alerte à 4 et à 6 ; au seuil de 9, tous les groupes, du plus bas au plus haut (dos, pectoraux, triceps, jambes, épaules, biceps) ; réglage `alertSets` 3 à 9, 6 par défaut et pour un réglage antérieur ou invalide, gardé dans la sauvegarde. Score du récapitulatif, semaine par semaine : une escalade (dos) chaque semaine en baisse (6) ou des séries à la maison : plus d'alerte ; une seule escalade : rien non plus (les 2 semaines doivent être sous le seuil) ; face pull (indirect ½) : 4,5 et 4,5 ; jambes à 3 et 3 : l'alerte, plus d'alerte avec 50 min de tapis chaque semaine, toujours avec le rameur. Abdominaux jamais, même au récapitulatif et à 0. Dès 2 semaines terminées (première séance le 26 oct. : l'alerte le 11 nov. ; le 2 nov. : rien) ; un groupe toujours bas (jambes à 3 chaque semaine, à sa moyenne) est en alerte. Une seule affichée : le plus bas sur les 2 semaines, à égalité le plus bas la dernière semaine (dos 4,5 puis 1,5 contre pectoraux 3 et 3 : le dos), puis l'ordre des groupes ; ignoré, le suivant. Bout en bout : Réglages › Récapitulatif de la semaine, « Alerte « moins travaillé » sous (séries) » à 6, « − » jusqu'à 3 puis désactivé (méta `alertSets` 3) : plus d'alerte ni de pastille ; « + » jusqu'à 9 puis désactivé : une seule ligne, « Dos : 3 et 3 séries ces 2 semaines (sous 9) » ; réglage à 48 px dans l'écran à 412, 360 et 320 px et avec le texte à 115 % ; une escalade (dos) dans chacune des 2 semaines : plus d'alerte ; abdominaux au récapitulatif à 0 : aucune alerte ; même bandeau sur l'accueil et dans Progrès (fond, texte, coins, marges, icône, croix de 48 × 48 px nommée « Ignorer l’alerte : Dos »), la croix ignore l'alerte et le groupe suivant prend sa place (version 1.52.0). Contre-tests : avec les séries du graphique au lieu du score du récapitulatif (sans activités ni cardio), le test 319 unitaire échoue ; avec 3 alertes affichées au plus (règle d'avant), il échoue aussi ; avec le code de la version 1.50.1, le test 319 de bout en bout échoue dès la ligne de l'alerte (ancienne règle et ancien texte, à la moyenne) ; avec l'affichage de la version 1.51.0 (ligne de texte et mot « Ignorer »), les tests 291 et 319 de bout en bout échouent. Vraies données (`perso/`, sauvegarde du 17/11) : aucune alerte, chaque lundi du 26 octobre au 16 novembre ; sous 6 une seule semaine : triceps (19 oct., 4,5), dos (2 nov., 0) ; avec un seuil de 7, le dos aurait été signalé (6 puis 0). Tests 289, 290, 291, 296, 307, 310, 112 et 225 adaptés ; les instantanés des vraies données (§22) ignorent l'alerte (`withoutSeries`, `perso/tests/derive.ts`). **Version 1.52.1** : un seul bandeau cite tous les groupes en alerte, du plus bas au plus haut (vacances : les six ; pectoraux et dos à égalité : l'ordre des groupes ; dos 3 puis 0 : le dos d'abord ; même somme, le plus bas la dernière semaine d'abord) ; texte « Dos : 3 et 3 séries ces 2 semaines (sous 6) » pour un groupe, « Dos, Pectoraux : sous 6 séries ces 2 semaines » pour plusieurs ; ligne du bilan avec les séries de chacun (« … (Dos 4,5 et 1,5, Pectoraux 3 et 3) ») ; export coach : tous les groupes cités marqués affichés, règle du bandeau unique et de la croix. Bout en bout : au seuil de 9, « Dos, Pectoraux, Triceps, Jambes, Épaules, Biceps : sous 9 séries ces 2 semaines », appui vers le dos, croix « Ignorer l’alerte : Dos, Pectoraux, … » qui masque les six, même bandeau dans Progrès ; bilan de la semaine terminée du 2 nov. : la ligne avec les séries de chacun sous le tableau des groupes, même ignorée, sans fond (transparent), 15 px, icône, noms en gras, et dans le texte du mail ; rien pour la semaine en cours ni dans les bilans d'octobre et de novembre. Contre-tests : avec la règle d'une seule alerte (version 1.52.0), les tests 290 et 319 unitaires et 291 et 319 de bout en bout échouent ; sans le texte en 13 px sous 340 px, le test 291 échoue (« Démarrer » 24 px sous la barre d'onglets à 320 px, mesuré avant le changement). Vraies données (`perso/`, sauvegarde du 17/11) : au seuil de 6, aucune ligne dans les bilans de la semaine ; au seuil de 7, « Dos : 6 et 6 séries ces 2 semaines (sous 7) » (semaine du 26 oct.), « 6 et 0 » (2 nov.), « 0 et 6 » (9 nov.). Tests 189, 191, 192 et 308 adaptés (la ligne de l'alerte des semaines terminées de leurs données) ; les instantanés des vraies données ignorent cette ligne et la section qu'elle seule fait apparaître.

### Alerte « articulation trop sollicitée » (§19.14, version 1.53.0)

320. Données simulées : semaine ordinaire (épaule, coude, genou 6) : rien ; la semaine du 9 nov. avec quatre exercices pour le coude, 18 contre 6 : l'alerte (lundi 16 nov.) ; seuils à leur borne (15 contre 10 oui, 14,5 contre 10 non : +45 % ; 12 contre 8 non : +4 séries ; 10 contre 5 oui, 9,5 contre 4 non : plancher ; 10 contre 0 oui) ; deux exercices de plus pour le coude (12) : alerte, un seul (9) : rien ; semaines vides comprises dans la moyenne (vacances : 4,5) ; muette avant 4 semaines terminées (première séance le 19 oct.), un dimanche dans la semaine du 12 oct. suffit ; semaines terminées seulement (dimanche soir : rien, lundi 0 h 00 : l'alerte) ; séance en cours non comptée ; plusieurs articulations de la plus forte hausse à la plus faible (genou +9, coude +6) ; croix : toutes masquées jusqu'au dimanche suivant, une seule ignorée laisse l'autre, de retour le lundi d'après si la nouvelle semaine est encore en hausse (18 contre 9), rien si elle est revenue à la normale ; mémoire de l'appareil contrôlée ; textes : moyenne arrondie à l'entier (« 28 séries contre 19 d’habitude », « 22,5 séries contre 14 d’habitude »), bandeau court (« 18 séries contre 6 d’habitude », « forte hausse »), ligne du bilan avec le conseil ; données simulées jamais chargées par l'application. Contre-tests : sans le plancher de 10 séries, sans la condition de +5 séries, avec 3 semaines de référence au lieu de 4, le test échoue.
321. Correspondance : chaque exercice de la bibliothèque a la sienne, et rien d'autre ; valeurs validées (chest press, développé épaules, dips et tractions assistés, pec deck, tirages, curl incliné, extension haltère assis, curl pupitre, leg extension, chaise ; rien pour mollets, abducteurs, adducteurs, planche, crunch, shrugs, lombaires) ; groupes d'un exercice de la bibliothèque personnalisés : sa correspondance gardée ; exercice personnalisé déduit de ses groupes (roue abdominale : rien ; dos avec épaules et biceps : ½ et ½ ; biceps : coude 1 ; pectoraux avec triceps : épaule 1, coude ½ ; quadriceps : genou 1 ; mollets : rien) ; activités (badminton : épaule et genou ; futsal : genou ; escalade « dos » : rien ; une articulation une fois, 3 séries) ; maison en entier, performance partielle ignorée, une prise comme son exercice ; footing : 10 + 5 min → genou 3, 10 + 4 → rien, 80 min → 3 une fois, tapis de marche et vélo jamais ; machine renommée (nom actuel) ou retirée (nom du bloc). Contre-test : sans le footing, ou avec le footing compté à chaque bloc, le test échoue.
322. Bilan de la semaine terminée du 9 nov. : la ligne avec le conseil dans « Groupes travaillés », avant « Progressions », dans le texte du mail ; rien la semaine d'avant, ni pour le mois, ni pour la semaine en cours ; export coach : les trois articulations, le coude `forte_hausse`, `affichee_dans_l_appli`, ou `ignoree_sur_l_appareil` une fois ignoré, ligne du bilan dans `texte_du_bilan`, règle ; la séance du lundi suivant ne change rien ; moins de 4 semaines : « alerte muette ». Contre-test : avec la ligne retirée du bilan, le test échoue.
323. (bout en bout, format smartphone) Base complète (chaque groupe à 6 séries : pas de bandeau jaune), coude 24 contre 12 : bandeau juste sous le récapitulatif, « Coude : 24 séries contre 12 d’habitude », nom en gras, fond lavande rgb(196, 181, 253), texte rgb(30, 16, 54), contraste 4,5:1 au moins (croix 3:1), coins de 14 px, cercle à gauche (pas le triangle), croix de 48 × 48 px dans le bandeau, sans texte, aucun lien ; pastille « Progrès : articulation trop sollicitée » ; à 412, 360 et 320 px et à 360 px avec le texte à 115 % : rien ne dépasse, 48 px, 8 px, « Démarrer » à l'écran, 13 px sous 340 px ; le même bandeau dans Progrès ; la croix : bandeau et pastille disparus, même après relance (méta `jointAlertsIgnored`) ; bilan de la semaine du 9 nov. : la ligne avec le conseil, même ignorée, sans fond, 15 px, cercle, dans le texte du mail ; rien pour les semaines du 2 et du 16 nov. ni les mois d'octobre et de novembre ; le lundi 23 nov., la semaine du 16 encore en hausse (24 contre 15) : de retour, pastille « Progrès : bilan prêt, articulation trop sollicitée » ; trois articulations : « Coude, Épaule, Genou : forte hausse », la croix les masque toutes ; muette avant 4 semaines ; semaine ordinaire : rien. Cas le plus chargé (§3.7) avec le bandeau lavande à la place du jaune, une articulation (« Coude : 22,5 séries contre 14 d’habitude », le texte le plus long) ou trois, sans puis avec séance prévue : « Démarrer » à l'écran aux quatre tailles, titre du récapitulatif complet ; les deux bandeaux ensemble : jaune puis lavande, 8 px entre eux (limite acceptée). Contre-tests : avec la phrase complète sur le bandeau (« forte hausse la semaine dernière (…). Échauffe-toi… »), le cas le plus chargé échoue (« Démarrer » 49 px sous la barre d'onglets à 320 px, une fois le contrôle du texte relâché) ; sans le texte en 13 px sous 340 px, le test échoue sur la taille du texte (le cas le plus chargé tient encore avec le texte court). Le test 225 contrôle l'accueil et Progrès avec les deux bandeaux, et le bilan de la semaine avec les deux lignes ; les outils communs du cas le plus chargé sont dans `e2e/alertes-accueil.ts` (sortis du test 291, sans changement).

### Sous-groupes musculaires (§19.15, version 1.54.0)

324. Sept groupes et leurs sous-groupes ; chaque exercice de la bibliothèque a sa correspondance (couverture), au moins un sous-groupe de son groupe principal, des poids de 1 ou ½, seulement dans ses groupes (sauf les épaules des tirages horizontaux, rowings et dips, exceptions validées), chaque groupe secondaire avec son sous-groupe ; valeurs validées (développé incliné, chest press, pec deck, dips, écarté poulie, tirages, rowing haltère, développé épaules, oiseau, curls, extensions, presse, squat, chaise, crunch oblique, planche) ; groupes personnalisés d'un exercice de la bibliothèque : sa correspondance gardée (avant la version 1.59.0 ; ensuite, elle suit les groupes choisis, test 351) ; les cinq exercices personnalisés de l'utilisateur. Contre-tests : sans l'arrière d'épaule des tirages, ou avec un exercice de la bibliothèque retiré de la table, le test échoue.
325. Déduction sur des noms inventés : « Élévations latérales câble », « Oiseau à la poulie » (dos ½ par la règle), « Face pull corde », « Développé Arnold », « Élévations frontales disque », « Écarté poulie de haut en bas » (bas, pas haut) et « de bas en haut », « Développé incliné machine », « Développé décliné » (épaules par leurs mots-clés à ½), « Butterfly unilatéral », « Tirage poitrine prise neutre », « Pulldown bras tendus », « Hyperextension 45° », « T-bar row », « Curl concentration », « Curl Zottman », « Curl inversé poulie basse », « Curl incliné poulie », « Curl biceps » (générique), « Extension au-dessus de la tête à la poulie », « Overhead extension », « Pushdown corde », « Dips sur banc », « Mollets à la presse » (pas les quadriceps), « Squat sumo », « Hip thrust », « Soulevé de terre jambes tendues », « Fentes bulgares », « Leg press unilatéral », « Crunch oblique » (pas le grand droit), « Gainage latéral », « Gainage sur ballon », « Ab wheel », « Relevés de genoux suspendu » ; repli sur les groupes (ischio-jambiers, quadriceps et fessiers en groupes) ; répartition égale (« Machine Technogym 7 » : ⅓, ⅕) ; nom de la variante ; jamais vide, seulement dans les groupes de l'exercice. Contre-tests : sans l'arrêt de la règle « mollets », ou sans les mots-clés (répartition égale partout), le test échoue.
326. Séries par sous-groupe : salle et maison pareil, ni activités ni cardio, performance partielle ignorée ; 4 dernières semaines terminées, semaine en cours exclue (la semaine du 12 oct. sort le lundi 16 nov.) ; bilan : une ligne par groupe travaillé (groupes à 0 omis, les données du bilan les gardent), zéros compris, un groupe principal une fois (sous-groupe des jambes au récapitulatif), mois en cours, pas de section sans séance ; export coach : `sous_groupes`, `sous_groupes_4_semaines`, texte du bilan, règle. Contre-tests : semaine en cours comptée, maison exclue, ou tous les groupes au bilan : le test échoue (le dernier fait aussi échouer le test 192).
327. (bout en bout, format smartphone) Par groupe musculaire, données de l'alerte « groupe moins travaillé » (mercredi 11 nov.) : « 4 dernières semaines terminées (du 12 oct. au 8 nov.) », épaules avant 18, côté 18 (barres jaunes, pleine longueur), arrière 0 en gris « pas travaillé » (lecteur d'écran : « 0 série, pas travaillé ») ; les 7 groupes, leurs sous-groupes, chiffres et barres proportionnelles ; biceps (« Brachial / avant-bras ») et jambes aux quatre tailles : rien ne dépasse, tout dans le cadre, 13 px au moins. Bilan de la semaine du 2 nov. : section « Sous-groupes » fermée, juste après « Groupes travaillés » ; ouverte : six groupes, nom en gras (« Pectoraux : »), sous-groupes avec un tiret, 16 px de retrait, à 0 en gris ; mail : une ligne par groupe ; abdominaux au récapitulatif, à 0 : omis à l'écran et dans le mail ; bilan d'octobre : la même section, fermée ; ouverte aux quatre tailles, rien ne dépasse. Contre-test : section ouverte par défaut, le test échoue. Le test 225 contrôle aussi Par groupe musculaire pour les biceps et les jambes, et le bilan de la semaine avec les sous-groupes ouverts ; les tests 192 et 195 attendent la section « Sous-groupes ».

### Export pour le coach : bibliothèque (§19.13, version 1.55.0)

328. (unitaire et bout en bout) Section `bibliotheque`, la dernière de l'export : groupes dans l'ordre (pectoraux à abdominaux), exercices par nom, chacun une fois, tous ceux de la bibliothèque et les personnalisés, l'exercice archivé absent, la variante archivée absente de `variantes` ; valeurs : tirage vertical (charge, « dos largeur 1, biceps brachial ½ », « épaule 1, coude ½ », trois prises, seule la prise moyenne faite), dips assistés (assisté, « triceps latérale ½, triceps médiale ½, pectoraux bas ½, épaules avant ½ », « épaule 1, coude 1 »), développé incliné (« Barre : charge ; Haltères : haltères »), planche (durée, « abdominaux transverse 1, abdominaux grand droit ½ », « aucune »), pompes, la chaise ; « Standard » à côté de « 70° » ; personnalisés : roue abdominale (correspondance exacte), « Élévations latérales câble » (déduite : « épaules côté 1 »), « Machine Technogym 7 » (quadriceps : rangée dans « Jambes », `groupe` « Quadriceps », « quadriceps 1, fessiers ½ ») ; `deja_fait` arrêté au dimanche (shrugs le mercredi : oui ; mollets assis le lundi suivant : non), performance partielle comprise ; une ligne par exercice, aucun identifiant interne, section sous 12 000 caractères, règle en tête. Bout en bout (test 311) : le fichier partagé contient la bibliothèque (chest press fait, hack squat jamais), une ligne par exercice. Vraies données (`perso/`, sauvegarde du 19/11) : tous les exercices non archivés, les 5 personnalisés marqués, `deja_fait` égal aux séances terminées jusqu'au dimanche, aucun identifiant ; et cette sauvegarde passe aussi les contrôles du test 311 sur les vraies données (récapitulatif, texte du bilan, arrêt au dimanche). Contre-tests : avec les archivés gardés, avec « déjà fait » sur toutes les séances (pas arrêté au dimanche), sans les performances partielles, ou sans la déduction des exercices personnalisés, le test échoue.

### Fiabilité de l'audit du 20 novembre 2026 (version 1.56.0)

329. (unitaire et bout en bout) Rappel de sauvegarde : 14 jours avec le stockage persistant accordé ou pas encore connu, 7 jours sans (refusé, non pris en charge) ; jamais sans séance nouvelle depuis l'export ; sans délai donné, l'ancienne règle (14 jours). Bout en bout, stockage simulé (le navigateur des tests le refuse toujours) : base d'une version antérieure (stockage déjà demandé une fois, dernier export il y a 8 jours, une séance depuis) : `persist()` redemandé au lancement ; accueil « Aucune sauvegarde depuis plus de 7 jours. Ton navigateur ne protège pas tes données. », « Exporter » télécharge la sauvegarde et le rappel disparaît ; Réglages « non accordé… », « Redemander au navigateur » (48 px) : un appel de plus, « Toujours refusé : pense à sauvegarder régulièrement (Importer / exporter). », puis accordé : « accordé », plus de bouton ; une séance terminée : redemandé. Stockage accordé : aucun rappel à 8 jours, aucun bouton. Contre-test : avec l'ancienne demande (une seule fois, méta `persistRequested`), le test échoue (aucun appel au lancement).
330. (bout en bout) Séries par semaine du dos, lundi 16 nov. (semaine en cours vide), à 412, 360 et 320 px : contour pointillé de la semaine en cours dessiné (`data-empty`), posé sur l'axe ; « en cours » et la date finissent au bord droit du contour, à plus de 8 px à droite de la barre de la semaine d'avant. Contre-test : avec le graphique de la version 1.55.1, le test échoue.
331. (unitaire) Séance pour compléter la semaine, raison de son absence : tous les groupes sous l'objectif mais travaillés la veille → « écartés » (six groupes, « veille ») ; aucune séance à la salle ; séance à la salle le dimanche ; tout à l'objectif ; une séance proposée : aucune raison. Export pour le coach (lundi 16 nov., séance à la salle le samedi 14) : « des groupes sont encore sous l’objectif, mais aucun exercice ne peut être proposé pour eux », `ecartes` (6), jamais « tous… à l’objectif ». Contre-tests : avec le calcul de la suggestion ou l'export de la version 1.55.1, le test échoue.
332. (unitaire) Sous-groupes déduits : « Soulevé de terre » (dos ; ischio-jambiers, fessiers) : ischio-jambiers ½, fessiers ½, pas de quadriceps ; un mot-clé l'emporte (« jambes tendues » : ischio-jambiers ½) ; « jambes » en secondaire seul : quadriceps ½ ; groupe principal « jambes » inchangé. Contre-test : avec la déduction de la version 1.55.1, le test échoue.
333. (unitaire et bout en bout) Seuil de l'alerte au plus le seuil du rouge moins 1 : réglage lu ou importé ramené (rouge 6, alerte 9 → 5 ; rouge 8 → 7 ; rouge 12 : 9 gardé) ; Réglages : alerte à 9, rouge descendu à 6 → alerte 5, « + » bloqué ; rouge remonté à 8 → alerte jusqu'à 7. Le test 307 attend aussi l'alerte ramenée à 5. Contre-test : avec les réglages de la version 1.55.1, le test unitaire échoue.
334. (unitaire et bout en bout) Performance partielle importée à la maison : une séance du groupe (« - Dos : 0 série (1 séance) »), pas « Non travaillés ». Semaine de vacances (2 nov., données de l'alerte) : la section « Groupes travaillés » n'a que la ligne de l'alerte, ni bâtons ni tableau, comme le mail ; une semaine avec des séances garde ses bâtons. Contre-tests : avec le décompte ou l'écran de la version 1.55.1, le test échoue.
335. (bout en bout) Bilan de la semaine ouvert le dimanche 15 nov. à 23 h 58 (« Semaine en cours, arrêtée au dim. 15 nov. ») ; à 0 h 01, au retour au premier plan : plus de mention, même semaine affichée. Contre-test : avec l'écran de la version 1.55.1, le test échoue.
336. (unitaire) Export pour le coach : `sous_groupes` et `sous_groupes_4_semaines` en noms courts (« longue », « courte », « brachial » ; « longue », « latérale », « médiale ») ; tirage vertical fait seulement dans une variante archivée : `deja_fait` vrai, la variante absente de `variantes`, pas de `variantes_faites`. Les tests 326 et 328 en tiennent compte. Contre-tests : avec l'export ou la bibliothèque de la version 1.55.1, le test échoue.
337. (unitaire et bout en bout) Bilan : « 3 séries · à 73 kg · validé le 4 nov. » ; bilan de progression : « Date : première séance au nouveau palier. » sous « Dernières évolutions » (données simulées, 23 oct.), et « validé le » sur les cartes de progression du bilan d'octobre. Les tests 284 (unitaire), 194 et 285 (bout en bout) attendent « validé le ». Contre-tests : avec l'écran de la version 1.55.1, le test échoue.

### Ergonomie et visuel de l'audit du 20 novembre 2026 (version 1.57.0)

338. (bout en bout, 360 × 800 px) Séance de trois exercices : pour chacun, « Valider les 3 séries », puis les cinq niveaux du ressenti entiers et non recouverts (barre du pouce, message « Séries enregistrées » encore affiché), dernier exercice compris. Les tests 230 et 245 passent aussi à 360 × 800 px, chaque élément tapé non recouvert. Contre-test : avec la carte de la version 1.56.0, le test échoue.
339. (unitaire et bout en bout) Favoris compatibles avec le lieu : à la salle, le pec deck (fait à la salle) et le leg extension (jamais fait) en tête, le crunch au sol (fait seulement à la maison) dans « Tous les exercices » ; à la maison, le crunch au sol en tête, le pec deck dans « Tous les exercices » ; une recherche ne fait plus passer devant un favori de l'autre lieu ; sans l'autre lieu, la règle d'avant. Contre-test : avec l'ordre de la version 1.56.0, les deux tests échouent.
340. (bout en bout, 360 × 800 px) Lignes compactes de la liste d'ajout : « Pectoraux · 30 kg » sous le nom, rien à droite que la pastille, 72 px au plus pour un nom court, un nom long sur 2 lignes au plus, 6 exercices entiers au moins au premier écran, rien ne dépasse. Contre-test : avec la liste de la version 1.56.0, le test échoue.
341. (bout en bout) Séries à venir : sans transparence, texte à 4,5:1 au moins sur son fond. Contre-test : avec les styles de la version 1.56.0, le test échoue.
342. (bout en bout, 360 × 800 px) Quatrième exercice ajouté : sa carte commence sous l'en-tête, nom non recouvert. Contre-test : avec l'écran de séance de la version 1.56.0, le test échoue.
343. (bout en bout, 360 × 800 px) Progrès, lundi 2 novembre (semaine et mois écoulés) : un seul bandeau (`data-report` « both »), « Tes bilans de la semaine et du mois sont prêts », « Voir la semaine », « Voir le mois », « Plus tard », « Partager pour le coach » ; un seul bouton coach à l'écran ; envoyé : « Envoyé au coach ✓ », le bouton revient sous « Cardio » ; « Voir le mois » ouvre octobre, il reste le bandeau de la semaine ; « Plus tard » le masque. Les tests 311 et 313 en tiennent compte. Contre-test : avec le bandeau de la version 1.56.0, le test échoue.
344. (bout en bout, 360 × 800 px) « Dernière fois » du curl aux haltères (« 12 kg / haltère · 8 · 8 · 8 · 18/11 ») : la pastille dans le bloc de la date, sur sa ligne. Contre-test : avec la version 1.56.0, le test échoue.
345. (bout en bout) Volet de fin : « Ressenti manquant (1) » de la couleur du texte, en gras. Contre-test : avec les styles de la version 1.56.0, le test échoue.
346. (bout en bout) « Enregistrer la pesée » dans Progrès et dans « Mon poids », plus de bouton « Enregistrer » seul. Contre-test : avec « Mon poids » de la version 1.56.0, le test échoue.
347. (bout en bout, 360 et 320 px) « Dernières évolutions » avec « Tirage horizontal machine (appui pectoral) » : « Date : première séance au nouveau palier. », rien ne dépasse de l'écran, chaque évolution dans le cadre (« 8 → 9 rép. »). Reproduit d'abord sur la sauvegarde de l'utilisateur (19/11) : 191 px de débordement à 360 px. Contre-test : avec les styles de la version 1.56.0, le test échoue.

### Dips en pectoraux et liste d'ajout par sous-groupe (version 1.58.0)

348. (unitaire) Dips assistés : groupes de la bibliothèque (triceps en principal) → triceps latérale ½, médiale ½, pectoraux bas ½, épaule avant ½ ; pectoraux en principal, triceps en secondaire (avec ou sans les épaules) → pectoraux bas 1, triceps latérale ½, épaule avant ½ ; articulations épaule 1, coude 1 dans les deux cas ; 3 séries → pectoraux bas 3, latérale 1,5, avant 1,5 ; export coach « pectoraux bas 1, épaules avant ½, triceps latérale ½ » ; un autre exercice de la bibliothèque aux groupes changés garde sa correspondance. Contre-test : sans la correspondance par groupe principal, le test échoue.
349. (unitaire) Lundi 16 nov., dos : sections lombaires (3, maison comprise), largeur (4,5), épaisseur (10,5) ; banc à lombaires fait seulement à la maison : jamais fait, à l'autre lieu ; largeur : tirage vertical (27 j, malgré le changement d'heure), rowing haltère (13 j, largeur ½ et épaisseur ½ → largeur), puis les jamais faits (pull-over de la séance en cours compris) ; épaisseur : shrugs (11 j), puis les deux prises faites du tirage horizontal ensemble (4 j) ; chaque variante du dos une fois ; à la maison, le banc à lombaires fait (3 j) ; pectoraux : les dips en pectoraux dans « Bas », absents sans le réglage ; sous-groupe sans exercice sans section, égalité dans l'ordre des sous-groupes ; curl aux haltères → longue portion ; « aujourd’hui », « il y a 1 j ». Contre-test : avec le plus récent en haut, le test échoue.
350. (bout en bout, 360 × 800 px) Séance à la salle : sans filtre, « Récents », « Tous les exercices » ; « Dos » : la phrase, « Lombaires · 3 séries », « Largeur · 4,5 séries », « Épaisseur · 10,5 séries » ; « jamais fait à la salle » (banc à lombaires), « il y a 27 j », « il y a 13 j », « jamais fait », prises du tirage vertical regroupées, tirage horizontal (deux prises faites) « il y a 4 j » ; 15 variantes, chacune une fois ; mentions en 13 px sur une ligne, dans leur ligne, rien ne dépasse ; « Pectoraux » (dips réglés en pectoraux) : « Bas · 3 séries », dips « il y a 12 j » ; recherche : pas de sections ; un appui ajoute ; passée à la maison : filtre gardé, banc à lombaires « il y a 3 j », exercices de la salle « jamais fait à la maison » ; « Tous » : l'ordre d'avant. Le test 315 attend les sections des jambes (« Quadriceps · 3 séries » en dernier, leg extension « il y a 4 j ») ; le test 225 contrôle la liste d'ajout filtrée (pectoraux). Contre-test : avec la liste d'ajout de la version 1.57.0, les tests 350, 315 et 225 (filtre) échouent.
351. (unitaire, version 1.59.0) Règle générale des sous-groupes : groupes de la bibliothèque → la correspondance du code pour chaque exercice ; tirage vertical en biceps (dos en secondaire) → biceps brachial 1, dos largeur ½ ; dips en pectoraux (triceps et épaules) → pectoraux bas 1, triceps latérale ½, épaule avant ½ ; tirage horizontal sans biceps → dos épaisseur 1, arrière d'épaule ½ (exception gardée) ; chest press sans triceps → pectoraux milieu 1, épaule avant ½ ; pec deck avec les épaules ajoutées → épaule avant ½ ; élévations latérales avec les triceps → latérale ½ ; pec deck en épaules → répartition égale, pectoraux milieu ½ ; roue abdominale de l'utilisateur inchangée ; articulations inchangées. Le test 324 attend le pec deck avec les épaules ajoutées (épaule avant ½) ; le test 348 vaut aussi pour la règle. Les tests 349 et 350 attendent chaque prise faite sur sa ligne, à sa date (épaisseur : prise serrée 15 j, shrugs 11 j, prise moyenne 4 j). Contre-tests : avec la correspondance figée (avant la version 1.58.0), les tests 324, 348 et 351 échouent ; avec la liste de la version 1.58.0 (prises faites regroupées), les tests 349 et 350 échouent.

### Séries par semaine : activités et cardio (version 1.60.0)

352. (unitaire) Le cas de l'utilisateur, jeudi 26 novembre 2026 : jambes, semaine en cours 6 séries + badminton → 6 en plein, 3 hachurées, total 9, égal à la case du récapitulatif ; semaine du 9 : 3 + badminton = 6 ; semaine du 16 : 3 + 50 min de tapis = 6 ; scores de l'alerte (seuil 7, 2 dernières semaines terminées) égaux aux totaux du graphique (6 et 6) ; épaules : le badminton seul, même total que le récapitulatif ; moyenne sur le même total ((3 + 6 + 6) ÷ 3 = 5). Contre-test : avec le calcul de la version 1.59.0 (sans activités ni cardio), 6 au lieu de 9, moyenne 3 : le test échoue. Tests 214 et 282 (champ `other`), 296 (le cardio ne change plus seulement l'alerte : 3 séries hachurées les semaines à 45 min, séries directes et indirectes identiques) et 308 (le total du graphique est exactement celui des bâtons des bilans) adaptés.
353. (bout en bout) Mêmes données : récapitulatif « Jambes (9 séries · badminton) », bilan de la semaine « 9 séries », graphique des jambes 4 barres (3, 3 + 3, 3 + 3, 6 + 3), totaux 3, 6, 6, 9, moyenne 5 ; part hachurée au-dessus du direct, hachures et contour de la couleur du groupe ; légende « … Hachuré : activités et cardio », deux lignes au plus à 412 et 360 px ; texte du lecteur d'écran ; rien ne dépasse à 412, 360 et 320 px ; pectoraux sans activité : aucune part hachurée. Le test 225 contrôle les jambes avec la part hachurée (données simulées, badmintons). Contre-test : avec le calcul, l'écran et le dessin de la version 1.59.0, les tests 353 et 225 (jambes, activités et cardio) échouent.

### Durée d'une séance à la maison (§5.18, version 1.61.0)

354. (unitaire) En direct, 6 séries de 8 h 00 à 8 h 14 : 14 min, heures réelles (`homeMinutes` 14, `homeLive`) ; les mêmes séries en 2 min : pas chronométrée ; 15 séries en 4 min (moins de 20 s par série) : après coup, 6 séries en 4 min : 4 min ; 20 min de cardio enregistrées en 5 min : après coup, en 22 min : 22 min ; plus de 600 min : pas de durée ; bornes (3 min et 20 s par série tout juste : en direct) ; durée du volet enregistrée telle quelle (20 min, vidée, remplie après coup : 25 min sans heures réelles) ; séance complétée : 14 + 10 min en direct = 24, ajouts après coup : 14, « Annuler les ajouts » : 14, pas chronométrée : le reste ; séance oubliée : mesurée jusqu'à l'heure de fin ; salle : exactement la fin d'avant (45 min, et 1 min), sans champ de la maison. Contre-test : sans la détection, le test échoue.
355. (unitaire) Durée saisie : vide, 1 à 600 min (« 14 min » compris), refusée sinon (0, 601, 12,5, −3) ; détail : 25 min, puis vidée ; une ancienne séance remplie : sans heures réelles ; sauvegarde relue à l'identique, durée ou `homeLive` invalides refusés ; réutilisation : séance neuve sans durée ; lieu changé puis remis, date changée : durée gardée.
356. (unitaire ; version 1.67.0 : dans la durée totale, voir le test 377) Version 1.61.0 : bilan de la semaine du 9 nov. (5 séances à la maison, 3 chronométrées : 14 + 12 + 16) : « Durée à la maison : 42 min, 3 séances chronométrées sur 5 », sans comparaison (la semaine d'avant n'a rien de chronométré), aussi dans le mail ; semaine du 16 : « 30 min, 2 séances chronométrées sur 2, −12 min par rapport à la semaine dernière » ; semaine sans séance à la maison : « 0 min, −30 min » ; une seule : « 1 séance chronométrée sur 5 » ; aucune chronométrée, la précédente oui : « inconnue, 0 séance chronométrée sur 2, −42 min » ; ni l'une ni l'autre : pas de ligne ; novembre : « 1 h 12, 5 séances chronométrées sur 9 » ; durée en salle identique avec ou sans durées à la maison ; seule la ligne s'ajoute au texte du mail. Contre-tests : comparée même sans séance chronométrée la période d'avant, ou sans la ligne, le test échoue.
357. (unitaire) Export coach : séance chronométrée en direct « debut » 08:00 et « duree_min » 14 ; durée remplie après coup : « duree_min » 20 seul ; pas chronométrée : ni l'un ni l'autre ; salle inchangée (18:00, 45) ; règle « Salle et maison » (chronométrée en direct, « duree_min » seul après coup) ; texte du bilan avec la ligne. Contre-test : avec « debut » pour toute séance chronométrée, le test échoue.
358. (bout en bout) Séance à la maison en direct de 8 h 00 à 8 h 14 : chronomètre dans l'en-tête (00:00, puis 14:00), titre « Maison… » ; « Terminer » : « Durée : 14 min », volet entier à l'écran à 412 et 360 px ; « Oui, terminer » (2 appuis) : « à la maison · 14 min », `homeMinutes` 14, `homeLive` ; saisie après coup en 2 min : « Durée : non chronométrée (saisie après coup) », « Modifier » (champ vide, sélectionné), 20 → enregistrée sans `homeLive` ; en direct 25 min : « Modifier » (25), 0 refusé avec le message, « Vider », enregistrée sans durée ; détail de la séance du 16 : « Durée : 14 min », 601 refusé, 18 enregistré (`homeLive` gardé), vidé : « Durée : non chronométrée » ; rien ne dépasse à 412, 360 et 320 px ; salle : 45 min, aucun champ de durée dans le volet, rien en base. Contre-tests : sans la détection (« Durée : 2 min »), ou avec la durée du volet ignorée (20 min non enregistrées), le test échoue.
359. (bout en bout, version 1.67.0) Bilan de la semaine du 9 nov. : une seule tuile « Durée totale » « 1 h 27 », « dont salle 45 min · dont maison 42 min (3 séances chronométrées sur 5) », « ▲ +5 min » (la salle seule) et « Écart de durée sur la salle seule : aucune séance à la maison chronométrée la semaine dernière. » (13 px), ni « Durée en salle » ni « Durée à la maison » ; la même ligne et la ligne de l'écart dans le mail ; toute la largeur, sous « Séances », dans l'écran à 412, 360 et 320 px ; semaine du 16 : « 30 min », « dont maison 30 min (2 séances chronométrées sur 2) », « ▼ −57 min » (durée totale comparée) ; semaine du 2 : « 40 min » seul, sans « dont ». Contre-test : avec l'écran de la version 1.66.0, le test échoue. (Version 1.61.0 à 1.66.0 : tuile « Durée à la maison » à côté de « Durée en salle ».)
377. (unitaire, version 1.67.0) Durée totale, semaine du 9 nov. (salle 1 h 00 + 1 h 04, maison 14 + 12 + 16 min sur 5 séances ; semaine d'avant : salle 40 min, maison sans durée) : « Durée totale : 2 h 46, dont salle 2 h 04 · dont maison 42 min (3 séances chronométrées sur 5), +1 h 24 par rapport à la semaine dernière », puis « Écart de durée sur la salle seule : … », ni « Durée en salle » ni « Durée à la maison » dans le mail ; maison non chronométrée : « Durée totale : 2 h 04, +1 h 24 », sans « dont » ni ligne d'écart ; semaine d'avant avec 10 min chronométrées à la maison : « +1 h 56 » (durée totale comparée), sans ligne d'écart ; séance à la salle importée sans heure : « dont salle 1 h 04 (1 séance sans durée) » ; première semaine suivie : sans écart ; export coach : `duree_totale_min` 166 (124 sans durée à la maison), après `seances`, texte du bilan avec la ligne. Le test 356 suit la nouvelle ligne (mois de novembre : « 2 h 42, dont salle 1 h 30 · dont maison 1 h 12 (5 séances chronométrées sur 9), +45 min », écart sur la salle seule ; maison non chronométrée après une semaine chronométrée : « 0 min, −1 h 27 ») ; le test 357 attend « Durée totale : 1 h 19, dont salle 45 min · dont maison 34 min (2 séances chronométrées sur 3) ». Contre-tests : avec la comparaison toujours sur la durée totale, ou sans le détail « dont », les tests 356 et 377 échouent (et 357 pour le second). Tests 189, 191, 192, 200, 237, 256, 286, 318, 361 (unitaires) et 194, 285, 318, 364, 225 (bout en bout) : « Durée totale » à la place de « Durée en salle » (sans séance à la maison chronométrée, même valeur ; plus de « N séances à la salle » dans la tuile) ; le test 225 contrôle aussi la tuile avec la ligne de l'écart sur la salle seule. Vraies données (`perso/`, sauvegarde du 19/11, aucune séance à la maison chronométrée) : « Durée totale » égale à l'ancienne « Durée en salle », `duree_totale_min` égale aux « duree_min » des séances de chaque semaine exportée.
378. (unitaire, version 1.67.1) Fausse baisse : semaine du 2 nov. salle 40 min et maison 10 + 20 min chronométrées, semaine du 9 salle 40 min, maison 10 min chronométrées et une séance non chronométrée : « Durée totale : 50 min, dont salle 40 min · dont maison 10 min (1 séance chronométrée sur 2), autant que la semaine dernière » (et non « −20 min »), puis « Écart de durée sur la salle seule : séance à la maison non chronométrée cette semaine. », à l'écran (`untimed`), dans le mail et dans le texte du bilan de l'export coach (`duree_totale_min` 50, règle « Salle et maison ») ; deux séances non chronométrées, salle à 55 min : « +15 min », « séances … non chronométrées » ; fausse hausse (une séance non chronométrée la semaine d'avant) : « autant », « … la semaine dernière » ; toutes chronométrées des deux côtés : durée totale comparée, sans ligne ; aucune chronométrée ni d'un côté ni de l'autre : la salle, sans ligne ; mois : « ce mois-ci », « le mois dernier ». Le test 356 suit la règle (semaine du 9 : « … cette semaine et la semaine dernière » ; semaine du 16 : « −45 min » sur la salle seule, « −57 min » en version 1.67.0 ; maison non chronométrée après une semaine chronométrée en partie : « 0 min, −45 min », « −1 h 27 » en version 1.67.0 ; novembre « … ce mois-ci ») ; le test 377 aussi (« cette semaine et la semaine dernière » ; « +1 h 56 » avec toutes les séances à la maison chronométrées des deux côtés ; une seule non chronométrée la semaine d'avant : « +1 h 24 », au singulier). Bout en bout (test 359) : la ligne de l'écart dans la tuile et dans le mail, semaine du 16 « ▼ −45 min » et sa ligne. Contre-test : avec la règle de la version 1.67.0, les tests 356, 377, 378 et 359 échouent.
Le test 225 contrôle aussi le volet de fin à la maison avec la durée, le champ ouvert (texte à 115 % compris), le détail avec la durée et son champ, et le bilan de la semaine avec la tuile ; les tests 258, 266, 263, 270, 315 et 350 attendent le chronomètre à la maison (titre « Maison… ») ; les tests 74, 223, 230 et 245 (fin de séance) ne changent pas. Le test « Mon poids » (§20, 52) a son horloge figée (version 1.61.0) : il dépendait de la date réelle et échouait depuis le 2 décembre 2026 (graphique sur 3 mois).

### Séance oubliée : durée à vérifier (§5.19, version 1.62.0)

360. (unitaire) Salle ouverte à 7 h, dernière saisie à 7 h 40, « Terminer » à midi : « à vérifier », 40 min, fin à 7 h 40 (5 h depuis le début) ; corrigée à 55 min : fin à 7 h 55, au plus 300 min (temps écoulé), vide refusé ; 3 h tout juste : comme avant (fin maintenant), 3 h 01 : à vérifier ; sous le seuil, fin à « Terminer ». Maison, mêmes heures : 40 min, heures réelles, fin à 7 h 40 ; corrigée (30) ou vidée : fin à la dernière saisie ; 90 min tout juste : 90 min mesurées comme en 1.61.0, 91 : à vérifier ; saisie après coup oubliée (6 séries en 2 min à 20 h, « Terminer » à 23 h) : pas chronométrée, fin à 20 h 02. Séance complétée : salle 8 h – 8 h 45, rouverte à 18 h, série à 18 h 05, « Terminer » à 23 h : 50 min, fin à 18 h 05, corrigée à 1 h 10 : 18 h 25 ; terminée à 20 h (165 min) : comme avant ; maison 14 min + 10 min d'ajouts = 24. Dernière saisie jamais avant le début ni après maintenant. Contre-test : sans les seuils (toujours comme avant), le test échoue.
361. (unitaire) Salle, durée corrigée dans le détail : 5 h → 40 min, fin = début + durée ; séance complétée (8 h 00 – 8 h 45 puis 18 h 00 – 18 h 20) corrigée à 1 h 10 : fin à 18 h 25, pause gardée ; séance importée sans heures : rien. Bilan de la semaine du 9 nov. : « Durée en salle : 5 h 00, +4 h 15 » puis « 40 min, −5 min par rapport à la semaine dernière » (écran et mail) ; export coach : « duree_min » 300 puis 40, « debut » 07:00, texte du bilan aligné. Contre-test : avec la pause ignorée, le test échoue.
362. (bout en bout) Salle, appli restée ouverte, « Terminer » à 10 h 30 (3 h 30, chronomètre « 3:30:00 », pas de fenêtre de séance oubliée) : « Durée à vérifier : 40 min (jusqu’à ta dernière saisie, 7 h 40), 3 h 30 depuis le début », volet entier à l'écran à 412 et 360 px, « Oui, terminer » (2 appuis) : fin à 7 h 40. Salle relancée à 9 h 30 (sous le seuil) : pas de ligne de durée, fin à 9 h 30. Salle relancée à 10 h 30 : « Modifier » (40, sélectionné, sans « Vider »), 0, 211 et vide refusés (« Durée invalide : de 1 à 210 min. »), 55 → fin à 7 h 55. Maison restée ouverte : à 8 h 20, « Durée : 1 h 20 » (80 min, fin à 8 h 20, comme en 1.61.0) ; à 9 h 00, « … 2 h 00 depuis le début », 40 min, fin à 7 h 40, récapitulatif « à la maison · 40 min » ; relancée à 10 h 00 : corrigée à 30 (« Vider » proposé). Contre-test : sans les seuils, le test échoue.
363. (bout en bout) Séance oubliée : salle relancée à midi, la fenêtre « ouverte depuis 5 h 00 », fin préremplie à 7 h 40 ; deux boutons « Terminer la séance » existent, celui de la fenêtre reçoit l'appui, celui de la barre du pouce est recouvert par le fond de la fenêtre (un seul à l'écran) ; terminée jusqu'au bout (récapitulatif, fin à 7 h 40). Maison relancée à midi : terminée, « à la maison · 40 min ». Salle restée en mémoire : rien au retour au premier plan à 10 h 30 ; à 11 h 30, la fenêtre (« 4 h 30 ») ; « Poursuivre », puis un nouveau retour au premier plan la repropose ; « Terminer » : « … 4 h 30 depuis le début », fin à 7 h 40. Maison restée en mémoire, retour à 11 h 30 : la fenêtre, terminée ; plus aucune séance en cours. Contre-test : sans le retour au premier plan, le test échoue.
364. (bout en bout) Détail d'une séance à la salle de 7 h à midi (semaine du 9 nov., la semaine d'avant 45 min) : bilan « 5 h 00 ▲ +4 h 15 » ; « Durée : 5 h 00 », « Modifier » (300, sans « Vider »), vide, 0 et 601 refusés (« Durée invalide : de 1 à 600 min. »), rien ne dépasse à 412, 360 et 320 px ; 40 → « Durée : 40 min », en-tête « 7 h 00 – 7 h 40 · 40 min », fin en base ; bilan « 40 min ▼ −5 min », mail ; export coach (bouton « Partager pour le coach ») : « duree_min » 40, « debut » 07:00, texte du bilan. Contre-test : sans le champ à la salle, le test échoue.
### Cardio prévu retiré pendant la séance (§5.9, version 1.62.2)

365. (unitaire et bout en bout) Le cas de l'utilisateur, 22 décembre 2026 : séance prévue chest press, marche inclinée sur le tapis (20 min), pec deck. Unitaire : cardio prévu remis à plus tard puis retiré : plus dans la séance ni dans « plus tard », origine sans lui (ordre et liste), valide (`planOriginErrors`), plan enregistré identique ; le dernier retiré : plus de liste `cardio` dans l'origine ; un vélo elliptique à la place, chest press fait : enregistrée avec le seul vélo elliptique, pec deck relevé non fait, plan consommé, sauvegarde relue à l'identique ; laissé tel quel : relevé non fait, pas enregistré ; un cardio prévu validé (retiré par `removeCardio` : de nouveau prévu), un bloc ajouté en séance, un identifiant inconnu : rien ; origine sans ordre (avant la version 1.23.2) : ordre écrit, valide. Bout en bout : menu « ⋯ » du cardio prévu « Plus tard », « Retirer » ; « Non » le garde ; « ⋯ », « Retirer », « Oui, retirer » (3 appuis, autant que pour le pec deck ouvert), « Annuler » le rétablit, retiré de nouveau ; origine sans lui, plan en base identique, gardé après rechargement ; vélo elliptique ajouté, chest press fait ; volet « 1 exercice prévu non fait (Pec deck) : pas enregistrés. », sans le cardio retiré ; séance enregistrée avec le seul vélo elliptique et le chest press, plan consommé. Second cas : chest press fait, pec deck retiré, le cardio prévu seul élément restant : menu « Retirer » seul ; un rameur ajouté en séance : « Corriger », « Retirer », retiré ; cardio prévu laissé : volet « 1 cardio prévu non fait : pas enregistrés. », « Oui, terminer » actif, rien d'enregistré. Contre-tests : avec l'écran de séance de la version 1.62.1, les deux tests de bout en bout échouent ; avec `removePlannedCardio` sans effet, le test unitaire échoue. Le test 225 contrôle aussi la confirmation du retrait d'un cardio prévu (texte à 115 % compris).

### Séance prévue à la maison (§5.9, version 1.63.0)

366. (unitaire) Plan à la maison : au démarrage, chaque exercice lu dans le suivi de la maison (curl aux haltères 6 kg à 3 × 12, jamais les 12 kg de la salle), séance à la maison, origine `fromPlan` ; écarté fait seulement à la salle : gardé, charge vide (poids de départ à saisir), 3 × 8 ; crunch au sol (un seul suivi) : rien à saisir ; poids de départ saisi à la préparation repris ; passé à la salle : suivi de la salle, poids de départ de la maison oublié ; à la salle aussi, un exercice sans charge connue n'est plus ignoré ; lieu « piscine » refusé, sauvegarde relue à l'identique, refusée avec un lieu inconnu. Le test 243 attend le pec deck sans historique gardé au démarrage, charge vide (ignoré avant). Contre-test : avec le modèle de la version 1.62.3, le test échoue.
367. (bout en bout) Historique : curl aux haltères 12 kg à la salle et 6 kg à la maison, écarté couché à la salle. Préparation, « Salle » par défaut : récents de la salle (curl, écarté), « 3 × 9 » à 12 kg ; « Maison » : « 3 × 12 » à 6 kg, l'écarté « Jamais fait à la maison : poids de départ à saisir au démarrage », plan en base `location` « maison », gardé après rechargement ; écran d'ajout : récents de la maison (le curl, pas l'écarté) ; accueil : « Ma séance prévue à la maison », « Démarrer la séance prévue » « à la maison » ; démarrée : séance à la maison (curl 6 kg 3 × 12, écarté charge 0, 3 × 8), chronomètre, titre « Maison… », menu de l'en-tête sans « Passer à la salle » ; l'écarté ouvert après le curl, « Poids de départ à saisir » ; volet « 1 exercice prévu non fait (Écarté couché haltères) » ; séance enregistrée à la maison avec le seul curl, plan consommé. Contre-test : avec la version 1.62.3, le test échoue.

### Programme de la semaine (§5.20, version 1.64.0)

368. (unitaire) Lecture du texte : l'exemple (`PROGRAM_EXAMPLE`) donne 8 séances dans l'ordre, lieu, titre, note, « Pas le lendemain du badminton », exercices (« Tirage vertical — Prise serrée »), « · 2 séries » (hors de l'exemple depuis la version 1.66.0), cardio ; mise en forme perdue au copier (sans tirets, `**`, `##`, « seance 2 - maison », « note: », numéros, « (2 séries) », « · 0 série » illisible, « salle | Jambes ») ; introduction ignorée ; bloc de code : son contenu seul ; lieu inconnu : à choisir ; aucun en-tête : aucune séance.
369. (unitaire) Aperçu et enregistrement : l'exemple, tout reconnu (prise de la machine à appui pectoral, trois cardios avec leur inclinaison) ; « tirage vertical prise large » → prise très large ; « Tirage poitrine prise neutre » et « Hip thrust » à vérifier, le plus proche proposé ; « Élévations latérales » hésitant (haltères ou machine) ; « Stepper » machine inconnue ; « Tapis incliné » sans niveau ; lieu absent : 6 points ; tranchés (proposition prise, autre choix, retrait, vélo, haute, maison) : 0 ; enregistré : pec deck en double gardé une fois, exercice retiré absent, `pasted` égal aux éléments, synonymes appris (« Élévations latérales » désigne les haltères) ; l'exemple : 8 séances, aucune série réduite (version 1.66.0 ; curl à 2 séries avant), jambes « badminton », titre ; contrôle (titre vide, séries 0 refusés) ; démarrée : à la maison, 2 séries prévues, faite une fois terminée avec une série ; sauvegarde relue à l'identique, absente sans programme, exercice inconnu refusé ; remplacé : l'ancien devient le précédent. Contre-test : sans l'apprentissage des synonymes, le test échoue.
370. (bout en bout) Accueil : « Coller le programme de la semaine » ; texte collé avec une introduction ; aperçu : « Semaine du 21 déc. · 3 séances », ligne ignorée, « ✓ Pec deck », « 2 séries au lieu de 3 », « « Tirage poitrine prise neutre » » à vérifier (« Prendre : Tirage vertical — Prise moyenne »), cardio, « Lieu à choisir », « Pas le lendemain du badminton », « Plusieurs exercices possibles : », « 3 points à vérifier avant d'enregistrer », aucun bouton, rien en base ; « Choisir un autre » (recherche, prise moyenne), « Élévations latérales haltères », « Salle » ; « Enregistrer le programme » : écran du programme (« 0 faite sur 3 », trois séances dans l'ordre), méta `program` (chest press `sets` 2, cardio, maison, `notAfter`), synonymes appris ; préparation de la séance 1 : pec deck retiré (programme mis à jour, `pasted` gardé) ; séance 2 à la maison démarrée en un appui (titre « Maison… »), crunch fait, volet « 1 exercice prévu non fait (Curl biceps haltères) », terminée : `fromPlan.planId` ; accueil « 1 faite sur 3 », plus de bouton de collage ; « ✓ Faite le 21 déc. », « Refaire cette séance » ; nouveau collage, « Remplacer le programme en cours » : méta `programPrevious` (l'ancien, `replacedAt`), gardé après rechargement. Contre-test : sans l'apprentissage des synonymes, le test échoue.
371. (unitaire, version 1.65.0) File d'attente : mardi 22 déc., sans badminton la veille (« Non ») : salle « haut », « jambes », « dos », maison « abdos », « gainage » ; la séance prévue de ce lieu en tête, d'un autre lieu absente ; « haut » faite : « jambes » proposée ; badminton confirmé lundi : « jambes » écartée (« badminton »), « dos » proposée, plus rien d'écarté mercredi ; question d'hier sans réponse : badminton compté (lundi soir : rien) ; un futsal ponctuel écarte « Pas le lendemain du futsal » ; toutes écartées : rien de proposé, la file les garde ; séances non faites : vrai, faux sans programme ou tout fait.
372. (bout en bout, version 1.65.0) Mardi 22 déc. 10 h, « haut » faite lundi, badminton sans réponse : « Démarrer la séance » / « Salle · Dos », puces « 3. Jambes · après badminton », « 4. Dos » (enfoncée), « Jambes passée : pas le lendemain du badminton. », carte de la séance proposée, « 1 faite sur 4 », pas de séance pour compléter la semaine, « Démarrer » au-dessus de la barre d'onglets ; « Non » au badminton : « Salle · Jambes » ; « Maison » : « Maison · Abdos », sans puces ; « 4. Dos » choisie puis démarrée en un appui (`fromPlan.planId` « dos », à la salle) ; après relance, la séance prévue en tête (« Démarrer la séance prévue », puce « Ma séance prévue ») ; toutes écartées : « Démarrer une séance », « Séances à la salle : », puce « 2. Jambes · après badminton » qui la choisit ; programme terminé : « Programme terminé », la séance pour compléter la semaine revient ; titre long à 320 × 711 px : seconde ligne tronquée, bouton de moins de 89 px. Contre-tests : sans le masquage de la suggestion, ou sans les activités d'hier, le test échoue. Le test 367 choisit « Maison » avant de démarrer la séance prévue à la maison ; le test 263, avec une séance prévue à la salle, démarre la séance libre à la maison par « Démarrer une séance à la maison ».
Le test 225 contrôle aussi le collage, l'aperçu avec chaque point à vérifier (texte à 115 % compris), l'écran du programme, une séance du programme et son retrait à confirmer, et l'accueil avec la carte du programme (version 1.65.0 : avec la séance proposée, ses puces et sa carte).

### Export pour le coach : programme de la semaine (§19.13, §5.20, version 1.66.0)

373. (unitaire) Lundi 21 décembre 2026, semaine du 14 au 20 : programme précédent collé le 7, remplacé le 16, et programme en cours collé le 16 ; `version_format` 2 ; précédent « remplacé », « 1 sur 2 » : séance faite le lundi 14 avec « Variante changée pendant la séance : Tirage vertical : Prise serrée → Prise moyenne », « Curl pupitre : 2 séries au lieu de 3 », « Cardio prévu, pas fait : Tapis de marche · inclinaison moyenne · 10 min », « Cardio ajouté : Vélo elliptique · 12 min » ; séance à la maison pas faite ; en cours, « 2 sur 3 » : chest press prévu en 2 séries, fait en 3 (« 3 séries au lieu de 2 ») ; séance préparée (pompes retirées, curl ajouté) et refaite : les deux dates, « Retiré avant le démarrage : Pompes — Classiques », « Ajouté avant le démarrage : Curl biceps haltères » ; séance de jambes faite le lundi 21 seulement : pas faite, `pas_le_lendemain_de`, « Retiré : Leg extension », « Cardio changé : … 10 min → … 15 min » ; jamais « remplacé » ; séances de la semaine rattachées (« Séance 2 · Maison · Abdos, pectoraux ») ; aucun identifiant interne ; programme collé après le dimanche absent (le précédent « en cours à la fin de la semaine », sans date de remplacement) ; précédent remplacé avant la semaine absent ; sans programme, une phrase. Contre-test : sans le rapprochement des variantes du même exercice, le test échoue.
374. (unitaire) Bibliothèque : tirage vertical à la salle le 14 déc. 2026 (prise serrée) et le 3 déc. 2025 (prise moyenne) : `derniere_salle` 2026-12-14, `derniere_maison` null, « Prise moyenne (3 déc. 2025) », « Prise serrée (14 déc.) » ; curl aux haltères à la salle le 10 et à la maison le 18 ; rien du lundi 21 ; jamais fait : null et null ; toutes les variantes faites : toutes listées, datées. Contre-test : avec la bibliothèque calculée sur toutes les séances (pas arrêtée au dimanche), le test échoue.
375. (unitaire) Règles du programme : bloc de code, nom exact de la bibliothèque, « Jamais de jour », ligne de séance, « Pas le lendemain du badminton », machines de l'utilisateur (« Tapis de marche (avec neutre, moyenne ou haute », une machine ajoutée) ; composition : les 4 priorités dans l'ordre, couverture, contraintes, charges et séries, semaine allégée ; `exemple` = `PROGRAM_EXAMPLE`. L'exemple : tout reconnu, aucune série réduite, 3 séances à la salle de 4 à 5 exercices avec du cardio et sans abdos, la séance de jambes seule à avoir des jambes et « Pas le lendemain du badminton », 5 à la maison d'un exercice d'abdos et un autre, pec deck et curl pupitre en premier, chaque groupe sauf les jambes dans 2 séances au moins, chaque sous-groupe au moins une fois en direct. Contre-test : avec l'exemple de la version 1.64.0, le test échoue.
376. (bout en bout) Mardi 15 décembre : programme collé dans un bloc de code (« Semaine du 14 déc. · 0 faite sur 2 ») ; séance 1 démarrée depuis l'accueil, pec deck fait, chest press et tapis non ; lundi 21, « Partager pour le coach » : `myfitapp-coach-2026-12-14.txt`, `version_format` 2, `programmes` (séance 1 faite le mardi 15 : « Prévu, pas fait : Chest press », « Cardio prévu, pas fait : Tapis de marche · inclinaison moyenne · 10 min » ; séance 2 pas faite), séance de la semaine rattachée, `regles_du_programme` (bloc de code, vélo elliptique, pas de baisse de charge, exemple), bibliothèque (pec deck `derniere_salle` 2026-12-15, crunch au sol `derniere_maison` 2026-12-12). Contre-test : sans le programme transmis à l'export, le test échoue.
Les tests 368 et 369 suivent l'exemple corrigé (plus de série réduite : les séries du programme se vérifient sur une séance modifiée) ; les tests 310 (clés de l'export) et 328 (dates de la bibliothèque, section sous 15 000 caractères au lieu de 12 000) sont adaptés ; vraies données (`perso/`, sauvegarde du 19/11) : `derniere_salle` et `derniere_maison` égales aux séances terminées jusqu'au dimanche, pour chaque exercice.

### Lieu proposé selon l'heure (§5.10, version 1.67.1)

379. (unitaire et bout en bout) `defaultHome` : Maison à 0 h 00, 7 h 30, 9 h 59 (et 9 h 59 min 59 s), Salle à 10 h 00, 12 h 15, 23 h 59, à l'heure locale (jours de changement d'heure compris ; 9 h 59 UTC = 10 h 59 à Paris : Salle). Bout en bout (test 367) : séance prévue à la maison ; le lendemain à 10 h 00, « Salle » proposée et « Démarrer une séance » (séance libre), un appui sur « Maison » propose « Démarrer la séance prévue · à la maison », « Salle » revient à la séance libre ; à 9 h 59, « Maison » proposée d'office et la séance prévue à la maison démarrée en un appui. Test 263 : le lendemain à 8 h, « Maison » proposée, « Démarrer une séance à la maison » sans toucher au lieu ; après l'annulation, toujours avant 10 h, « Maison » encore, la séance prévue (à la salle) à un appui de « Salle ». Les tests qui démarrent une séance libre à la salle touchent « Salle » d'abord (`chooseGym`, `e2e/helpers.ts`, aussi dans `startSession`) : avant 10 h (horloge fixée à 7 h, 8 h ou 9 h : tests 230, 244, 245, 246, 266, 279, 294, 314, 362, 363 ; tests 230, 244 à 246 et 279 passés à 10 h pour garder leur nombre d'appuis) et sans horloge fixée, pour ne pas dépendre de l'heure du lancement (CI du matin). Vérifié en forçant « Maison » à toute heure : les 62 tests des 17 fichiers sans horloge passent ; les seuls échecs sont des tests à horloge fixée à 10 h ou plus. Contre-test : avec Salle toujours proposée (version 1.67.0), les tests 379, 367 et 263 échouent.

### Une séance prévue par lieu (§5.9, version 1.68.0)

380. (unitaire) Une par lieu au plus : ajoutée, modifiée ou vidée sans toucher à l'autre, jamais deux au même lieu, une seule changée de lieu sans copie ; chacune consommée seule (au moins une série) ; une seule enregistrée dans `plan` (salle ou maison), à deux `homePlan` en plus, relues à l'identique, base antérieure lue ; titre d'après les séries prévues (« Pectoraux · Triceps · Jambes », « Abdos », « Cardio »).
381. (unitaire) Sauvegarde : les deux relues à l'identique (format 7) ; une seule : aucun champ `homePlan`, comme avant ; refusées : deux au même lieu, maison sans salle, exercice inconnu ; fusion lieu par lieu, réalisée non reprise, la même passée à l'autre lieu jamais doublée ; export pour le coach : les deux à leur lieu, une phrase sans aucune.
382. (bout en bout, 360 px) Le cas de l'utilisateur : la veille, séance à la salle, puis « Préparer ma prochaine séance » (« Maison » proposée, vide ; « Salle » ouvre celle qui existe, modifiée sans doublon) ; rechargée, toujours celle de la maison ; deux boutons avec leur titre, deux cartes avec leur lieu ; modifiée depuis sa carte : même identifiant, l'autre intacte ; le lendemain à 7 h 30 et à 12 h, les deux boutons ; « Démarrer · Maison » à midi en un appui, terminée : seule celle de la maison est consommée, bouton unique « Démarrer la séance prévue », puis l'autre démarrée et consommée.
383. (bout en bout) Programme après les séances prévues (sa puce reprend le bouton unique) ; boutons à 412, 360 et 320 px et à 360 px avec le texte à 115 % : même ligne, même hauteur, 8 px, aucun texte coupé ; « Démarrer · Salle » à 8 h, annulée : les deux restent ; export et import des deux ; ancienne sauvegarde avec une seule séance prévue (maison).
Version 1.68.1 : les tests 382, 383, 367, 372, 244, 246 et 314 attendent le lieu sur la carte et, avec les groupes, sous le bouton unique ; le test 383 vérifie le titre le plus long (« Maison · Pectoraux · Triceps · Jambes ») entier aux quatre tailles. Contre-test : avec l’accueil de la version 1.68.0, les sept échouent.
384. (bout en bout) Cas le plus chargé de l'accueil (§3.7) avec deux séances prévues : les deux boutons au-dessus de la barre d'onglets, sans défiler, aux quatre tailles.
Contre-tests : deux au même lieu acceptées (380, 382), les deux consommées ensemble (380, 382), sauvegarde sans `homePlan` (381, 383), bouton unique à deux (382, 383, 384), export coach sans séances prévues (381), puces qui déplacent la séance prévue (382) : les tests indiqués échouent. Le test 244 attend « Préparer ma prochaine séance » avec une séance prévue ; le test 310, la clé `seances_prevues` ; le test 225 contrôle l'accueil avec deux séances prévues et la préparation de celle de la maison.

### Pompes mains surélevées (§4.0, §19.15, version 1.68.2)

385. (unitaire) « Pompes — Mains surélevées » : 2 séries de 10 à 40, poids du corps, pictogramme ; deux vertes → +1 rép., les classiques gardent leur cible ; sous-groupes pectoraux bas 1, épaule avant ½, triceps latérale ½ (classiques et genoux : milieu 1, inchangées ; triceps retirés des groupes : latérale enlevée) ; 2 séries → épaule 2, coude 1, genou 0 ; liste d'ajout : section « Bas » ; recherche (« pompes », « push-up » : les trois ; ses synonymes : elle seule) ; export coach : sous-groupes par variante, variantes faites datées, une seule ligne ; base en version 14 (classiques à 3 séries, en favori) : variante ajoutée avec ses réglages, le reste identique, jamais recréée, pas de doublon d'une variante du même nom ; sauvegarde antérieure fusionnée sans la retirer.
386. (bout en bout, 360 px) Base en version 14 mise à jour au lancement ; « pompes surélevées » ajoutée sans poids, « 2 × 10 », « Valider les 2 séries » ; les classiques « jamais réalisé » ; fiche avec son historique, sans dessin ; la semaine suivante, « Bas » 2 séries, « Milieu » pas travaillé.
Contre-tests : sans les sous-groupes de la variante (385, 386), sans l'ajout à une base existante (385, 386), sans les réglages de la variante ajoutée (385, 386) : les tests indiqués échouent. Tests 260, 328, 349 et 350 adaptés à la troisième variante.

### Remplacement par une sauvegarde ancienne (§11.10, version 1.68.3)

387. (unitaire) Sauvegarde en bibliothèque version 14 (pompes renommées, classiques à 3 séries, planche supprimée) : après un remplacement, « Mains surélevées » ajoutée avec ses réglages, le reste identique, planche pas recréée ; même résultat que la mise à jour d'une base dans le même état, inchangé au lancement suivant ; version 7 : mollets assis et exercices suivants rétablis ; sauvegarde actuelle : version écrite, variante supprimée pas recréée ; version 0, 1,5 ou « 14 » en texte : refusée.
388. (bout en bout) Même cas à l'écran : variante trouvée sans relancer puis après relance, séance restaurée ; sauvegarde actuelle sans la variante : pas recréée.
Contre-tests : sans la mise à niveau au remplacement (387, 388) ; sans la version écrite dans la sauvegarde, toujours déduite (387, 388) : les tests indiqués échouent. Vraies données (`perso/`) : chaque sauvegarde garde toutes ses séances et variantes, moteur identique.

Le test 225 contrôle aussi l'en-tête de la séance avec un chronomètre de plus d'une heure (version 1.62.1 : « 1:30:00 » et « 12:30:00 », aux quatre tailles et à 320 px avec le texte à 115 % ; « Enregistré » sur la ligne du nom, le chronomètre ni sur lui ni à moins de 8 px du menu ; « 59:59 » : « Enregistré » à sa place d'avant ; contre-test : sans la règle, il échoue ; seule limite, d'avant la version 1.62.1 et hors des tailles contrôlées : « 59:59 » touche « Enregistré » à 320 px avec le texte à 115 %), le volet « Durée à vérifier » (à la salle, après « Poursuivre » dans la fenêtre de la séance oubliée), fermé et le champ ouvert, texte à 115 % compris, et le détail d'une séance à la salle avec le champ de durée ouvert (quatre tailles).

Les tests doivent vérifier les décisions réelles du moteur et les données enregistrées, pas seulement l'affichage.

**Tests de bout en bout fiables (précision validée le 5 novembre 2026)** :
- **Police fixée** : le navigateur des tests ne voit que DejaVu Sans et DejaVu Sans Mono (`e2e/fonts`, configuration fontconfig déclarée par `playwright.config.ts`), sur le poste comme sur la machine de GitHub : les contrôles au pixel près ne dépendent plus des polices installées. DejaVu Sans est plus large que Roboto (téléphone) : une mise en page qui tient avec elle tient aussi sur le téléphone (choix signalé à l'utilisateur). Rendu inchangé sur le poste (mêmes largeurs de texte qu'avant).
- **Rechargement** : toujours par `reloadAfterWrites` (`e2e/helpers.ts`), qui attend que les écritures déjà parties vers IndexedDB soient enregistrées ; jamais un `reload()` qui les devance (échecs du test 266, le 27 octobre). Exceptions : la fiabilité à la fermeture (tests 120 et 121) et le hors-ligne (test 50), qui testent justement le rechargement sans attente.
- **Un test par écran** pour le contrôle d'ergonomie (test 225) : un échec ne masque plus les autres écrans, et les tests tournent en parallèle.
- **Garde « .uuid »** : fontconfig écrit un fichier « .uuid » dans chaque dossier qu'il parcourt ; la configuration des polices ne doit parcourir que `e2e/fonts` (`prefix="cwd"`, jamais `prefix="relative"` ni « . », compris comme la racine du dépôt par fontconfig 2.13.1 : 1 371 fichiers créés le 5 novembre 2026, supprimés depuis). À la fin de chaque passe, `e2e/uuid-guard.mjs` (`globalTeardown`) fait échouer la passe si un « .uuid » existe hors de `e2e/fonts` (node_modules et .git exceptés), en le nommant ; contre-test : un « .uuid » posé dans `src/` fait échouer la passe.
- **Débordement (précision du 9 novembre 2026, version 1.43.0)** : « rien ne dépasse de l'écran » se mesure par `document.documentElement.scrollWidth` ≤ `document.documentElement.clientWidth` (largeur réelle de l'écran), jamais par `innerWidth` : en émulation mobile (Pixel 7), quand le contenu dépasse, la page est dézoomée et `innerWidth` grandit avec elle, si bien que l'ancien contrôle (test 225 et 21 autres) ne voyait aucun débordement.
- **Lieu proposé selon l'heure (version 1.67.1)** : avant 10 h, l'accueil propose « Maison » ; un test qui démarre une séance libre à la salle touche toujours « Salle » d'abord (`chooseGym`, `startSession`, `e2e/helpers.ts`), sinon il dépendrait de l'heure de son lancement.
- Workflow sur `ubuntu-24.04` (épinglé, §21).

## 16. Vérification avant livraison

Effectuer réellement les scénarios suivants, avec Playwright dans un navigateur à la taille d'un smartphone :

1. Enregistrer une séance verte à 3×8 et vérifier qu'aucune progression n'est déclenchée.
2. Enregistrer une deuxième séance verte au même palier et vérifier que la cible passe à 3×9.
3. Enregistrer vert, orange, vert au même palier et vérifier qu'il n'y a pas de progression.
4. Enregistrer une première séance verte à 3×12 : pas d'augmentation de poids.
5. Enregistrer une deuxième séance verte à 3×12 : « poids supérieur » affiché ; saisir une charge plus lourde et vérifier le retour à 3×8.
6. Enregistrer quatre séances rouges consécutives : « poids inférieur » affiché ; saisir une charge plus légère et vérifier que la cible est conservée.
7. Recharger l'application en pleine séance et vérifier la restauration complète, chronomètre compris.
8. Modifier une séance passée et vérifier le recalcul des couleurs et recommandations.
9. Coller le bloc de notes du §11.3, saisir une date, et vérifier l'interprétation des six exercices.
10. Rechercher `chest press` et `pec deck`, puis `dos`.
11. Exporter les données, puis les réimporter sans créer de doublons.
12. Vérifier qu'un import incomplet ou invalide ne détruit aucune donnée existante.
13. Couper le réseau et vérifier que l'application recharge et fonctionne hors ligne.

Si un scénario échoue, corriger le problème puis relancer les tests concernés.

**Ce que tu ne peux pas vérifier toi-même** (installation réelle sur mon téléphone, rendu sur un écran physique) : liste-le clairement dans le compte rendu pour que je le teste. Ne prétends jamais l'avoir fait.

## 17. Qualité technique et livraison

Avant la livraison :

- Vérifier la compilation TypeScript en mode strict.
- Exécuter les tests automatisés.
- Corriger les erreurs détectées.
- Vérifier la sauvegarde et la restauration des données.
- Vérifier le fonctionnement hors ligne.
- Vérifier le manifeste PWA (icônes, nom, couleurs, `start_url` et `scope` compatibles avec GitHub Pages).
- Vérifier le thème sombre et le contraste des couleurs.
- Vérifier que chaque bouton visible fonctionne réellement.
- Vérifier l'import de notes libres et de JSON.
- Vérifier la cohérence entre le profil recalculé et les recommandations.

Ne pas ajouter de dépendances inutiles.

Ne pas afficher de bouton inactif. Exceptions (précision validée le 5 novembre 2026), seulement quand le bouton désactivé dit lui-même pourquoi :
- les boutons − et + d'une valeur à sa borne (répétitions : + bloqué à la cible, §5.4 ; séries, cible, seuil du rouge) ;
- dans les filtres du bilan de progression, une catégorie sans exercice, visible mais désactivée (§19.3, test 145) ;
- dans les réglages, le dernier groupe affiché au récapitulatif (au moins un groupe), et « Enregistrer les machines » / « Enregistrer les activités » tant qu'une erreur est affichée dans la liste ;
- les boutons d'import et de remplacement pendant l'écriture (quelques instants).

Si une fonctionnalité ne peut pas être entièrement réalisée, le signaler clairement.

Dans le compte rendu final, indiquer :

- Les fonctionnalités réellement implémentées.
- Les tests exécutés et réussis.
- Les tests échoués ou non exécutés.
- Les éventuelles limites restantes.
- Ce que je dois vérifier moi-même sur mon téléphone.
- Les commandes pour lancer l'application localement et pour la déployer.

Ne jamais déclarer un test réussi s'il n'a pas réellement été exécuté.

## 18. Priorités absolues

Si des compromis sont nécessaires, respecter cet ordre :

1. Fiabilité de la sauvegarde et de l'historique.
2. Exactitude du moteur de progression.
3. Import fiable des séances existantes.
4. Rapidité de saisie pendant la séance.
5. Recherche efficace par exercice et groupe musculaire.
6. Clarté de l'interface.
7. Illustrations et confort visuel.
8. Fonctionnalités secondaires (analyse, suivi corporel).

## 19. Consultation et analyse de la progression

L'application doit permettre non seulement de mémoriser les performances, mais aussi de comprendre facilement leur évolution dans le temps.

### 19.1. Historique individuel par exercice et variante

Chaque fiche d'exercice propose une vue historique accessible rapidement, affichant les séances successives avec :

- La date.
- Le poids utilisé.
- Le nombre de séries.
- Les répétitions réellement effectuées pour chaque série.
- Le ressenti global.
- Le statut couleur calculé.
- L'origine (saisie ou importée).

L'historique est trié chronologiquement et permet de comprendre immédiatement où j'en suis sur cette machine. Lignes compactes dans un seul cadre, les 5 dernières séances d'abord, puis « Voir tout » (§3.5).

### 19.2. Graphique d'évolution simple

Prévoir un graphique léger dans la fiche de chaque exercice pour visualiser l'évolution dans le temps : poids utilisé, répétitions réalisées, dates correspondantes.

Ne pas mélanger les variantes non comparables. Le graphique est secondaire : il ne doit pas ralentir la saisie pendant la séance.

**Précision validée :** le graphique (charge et répétitions) s'affiche dès la première séance, avec un seul point ; tant qu'il y a moins de deux séances, un court message l'indique : « Le graphique se complètera au fil des séances ».

### 19.3. Bilan synthétique

Prévoir une vue facultative permettant de repérer :

- Les exercices qui progressent (au moins un palier validé sur les 6 dernières séances de l'exercice).
- Les exercices stables (aucun palier validé sur les 6 dernières séances, sans rouge répété).
- Les exercices en difficulté (série en cours d'au moins 2 rouges, §7.8).
- Les dernières évolutions de charge et de répétitions.

Ne jamais déclarer un exercice en stagnation sur la base d'une seule séance difficile. Ne pas inventer de score de progression.

**Précisions validées :**

- Un palier est « validé » quand il atteint sa 2ᵉ validation verte consécutive (§7.5).
- Le suivi de la maison d'un exercice à charge est classé à part, nommé « … (maison) » (§7.14, version 1.26.0).
- Un exercice qui n'a qu'une seule séance évaluée est classé « Trop tôt ».
- « En difficulté » (série en cours d'au moins 2 rouges, §7.8) l'emporte sur « En progression ». Sous chaque exercice en difficulté : « série en cours : 2 rouges » ; libellé de la catégorie : « Série en cours d’au moins 2 séances rouges. » (version 1.42.1 : plus de « rouges de suite » ni de « consécutives », une séance « Mal » ne coupant pas la série).
- Libellé de « Trop tôt » : « Une seule séance sur cet exercice. »
- Présentation : un résumé en tête donne le nombre d'exercices de chaque catégorie ; chaque catégorie a un titre de section bien visible, un pictogramme (↗ en progression, → stables, ↘ en difficulté, … trop tôt), un cadre neutre et son nombre d'exercices ; chaque exercice listé est encadré à la couleur de son groupe (§3.2). Pas de vert, d'orange ni de rouge (réservés aux statuts, §8).
- Filtres : le résumé du haut est une seule rangée (défilement horizontal si elle ne tient pas, §3.5) de vrais boutons rectangulaires arrondis, au style des boutons de l'accueil, un par catégorie (pictogramme, titre, nombre d'exercices) et un bouton « Tous ». Les boutons sont neutres (les couleurs désignent les groupes, §3.2). Un appui n'affiche que la catégorie choisie et remplit le bouton, comme un bouton principal ; un nouvel appui sur le bouton actif, ou « Tous », réaffiche tout. Une catégorie sans exercice reste visible mais n'est pas sélectionnable. Par défaut tout est affiché ; le dernier filtre est mémorisé sur l'appareil (s'il ne contient plus d'exercice, tout est affiché). « Dernières évolutions » n'apparaît que sans filtre, une ligne par évolution (§3.5).
- Un appui sur un exercice ouvre sa fiche directement sur son graphique d'évolution (§19.2) ; le retour ramène au bilan. Le bilan est accessible depuis l'onglet Progrès (§3). Il mène aux bilans de la semaine et du mois (§19.7) et à la vue « Par groupe musculaire » (§19.10).

### 19.4. Séparation entre historique réel et recommandation

Les performances réellement réalisées sont la donnée de référence. Le moteur calcule paliers et cibles, mais ne modifie jamais les performances réelles pour les faire correspondre au palier théorique.

### 19.5. Priorité d'utilisation

La saisie et la consultation de la prochaine cible restent immédiates. Graphiques et analyses sont dans une vue secondaire.

### 19.6. Récapitulatif hebdomadaire en page d'accueil (précision validée, en séries depuis la version 1.45.0)

But : un coup d'œil de 2 secondes avant la séance pour savoir quels groupes travailler.

**Affichage**

- En haut de l'accueil, au-dessus du bouton de démarrage, visible sans clic ni défilement sur smartphone.
- Une grille compacte de cases colorées, une par groupe, nom en entier, avec entre parenthèses (sauf pour un groupe pas du tout travaillé) **le score de la semaine en séries** (précision validée, version 1.45.0 ; voir Calcul), une décimale au plus, « série » au singulier sous 2 (« Jambes (15 séries) », « Biceps (1,5 série) »), puis les activités confirmées qui le sollicitent, en minuscules (« Biceps (4,5 séries · badminton) », « badminton ×2 » pour deux fois, « badminton · futsal »), puis le cardio des jambes (« Jambes (6 séries · +50 min cardio) ») ; « · hier » ou « · aujourd'hui » après la parenthèse. Ni « 1× », ni « +1 indirect », ni « +5 séries maison » : la salle, l'indirect et la maison sont dans le total. Le nombre et la mention « hier » sont plus discrets que le nom du groupe, et un mot n'est jamais coupé en deux (vérifié à 412, 360 et 320 px).

  ```
  Semaine du lun. 12 au dim. 18 oct. : 2 séances
  [vert] Jambes                 [vert] Biceps (1,5 série)
  [orange] Pectoraux (6 séries) [orange] Dos (6 séries) · hier
  [rouge] Épaules (10,5 séries) [rouge] Triceps (12 séries) · hier
  ```

- **Titre raccourci (précision validée, versions 1.41.1 et 1.45.0)** : seulement quand « Démarrer » ne tiendrait pas entièrement au-dessus de la barre d'onglets, page en haut (§3.7 ; depuis la version 1.52.1, aussi avec un bandeau d'alerte qui cite plusieurs groupes) ; d'abord sans « · 45 min de cardio » (le cardio des jambes reste visible dans la case Jambes), puis, si besoin, sans les noms de jours aussi : « Semaine du 9 au 15 nov. : 2 séances » (« Semaine du 26 oct. au 1 nov. »). Chaque forme est mesurée à la largeur et à la taille de texte réelles (`RECAP_TITLE_FORMS`, `recapTitle(recap, form)`, `useTitleForm` dans `src/ui/WeeklyRecap.tsx`) ; refait quand l'accueil, l'écran ou la taille du texte change. **Forme `compact` (précision validée, version 1.45.0)**, la 4ᵉ et dernière : le titre court, et la case Jambes sans « +50 min cardio » (ses 3 séries restent comptées dans le nombre), seulement si même la forme courte ne laisse pas « Démarrer » au-dessus de la barre d'onglets ; mesurée comme les autres (sondes invisibles des titres et de la grille, avec et sans la mention ; les cases des sondes n'ont pas `data-group`, seules les vraies cases en ont un), choix signalé à l'utilisateur. Cas le plus chargé avec 50 min de cardio et une séance du matin à 4 exercices de jambes (« Jambes (15 séries · +50 min cardio) · aujourd’hui ») : titre complet à 412 × 915, 360 × 800 et 360 × 800 px avec le texte à 115 % ; forme `compact` à 320 × 711 px (« Jambes (15 séries) · aujourd’hui »).
- L'en-tête affiche les dates exactes de la semaine en cours (lundi et dimanche, mois répété si la semaine change de mois) et le nombre de séances (« 0 séance », « 1 séance », « 2 séances »), suivi du nombre d'activités habituelles confirmées et du total de cardio de la semaine quand il y en a (« 3 séances · 1 activité · 45 min de cardio », §5.7, §19.8), et des séances à la maison quand il y en a (« 3 séances · dont 1 maison · 1 activité », version 1.26.0 ; dans les groupes, elles comptent selon leurs séries, voir Calcul). Une séance ne contenant que du cardio compte comme une séance ; le cardio n'entre dans aucun groupe, sauf les jambes : 3 séries à partir de 45 min dans la semaine (versions 1.41.0 et 1.45.0, voir Calcul). Une activité n'est pas une séance de salle.
- **Couleur** selon le score de la semaine en séries (précision validée, version 1.45.0) : **vert** sous 3 séries (un exercice de 3 séries fait passer à l'orange ; 1,5 série indirecte reste verte) ; **orange** de 3 séries jusqu'au seuil du rouge exclu (9,5 séries reste orange avec le seuil par défaut) ; **rouge** à partir du seuil. Le seuil du rouge est réglable en séries (Réglages › Récapitulatif de la semaine, « Rouge à partir de (séries) ») : **10 par défaut, de 6 à 20** ; le seuil de l'orange (3) est fixe. Un ancien réglage en séances (versions antérieures, 2 à 7) est converti à la lecture, 5 séries par séance, au plus 20 : 2 → 10, 3 → 15, 4 et plus → 20 ; il est enregistré en séries à la prochaine modification. Valeur invalide : 10.
- Mention « aujourd'hui » ou « hier » si le groupe a été travaillé, directement ou indirectement (à la maison aussi, groupes secondaires compris depuis la version 1.45.0 ; activités confirmées comprises, à leur heure de fin ; cardio non), il y a moins de 48 heures, même la semaine précédente. La mention suit le jour du calendrier : une séance d'avant-hier, même à moins de 48 heures, n'a pas de mention.
- Tri (précision validée) : couleur d'abord, vert en haut, puis orange, puis rouge en bas ; à couleur égale, les groupes non travaillés depuis moins de 48 heures avant ceux travaillés « hier » ou « aujourd'hui » ; puis score croissant, en séries (un vert à 1,5 série passe après un vert sans rien) ; puis l'ordre de la liste des groupes.
- Cases pleines, visuellement différentes des pastilles de progression des exercices ; texte lisible en mode sombre. Nombre impair de groupes (7 avec les abdominaux, version 1.41.0) : la dernière case, seule sur sa ligne, prend toute la largeur.
- Rien d'autre : pas de légende, de graphique ni de texte explicatif.

**Calcul**

- Semaine du lundi 0 h 00 au dimanche 23 h 59 inclus, heure locale du téléphone (Paris). Une séance compte dans la semaine de sa date de début, même si elle se termine après minuit ; une séance importée sans heure compte selon sa date.
- Groupes affichés par défaut : pectoraux, dos, épaules, biceps, triceps, jambes. Abdominaux exclus du récapitulatif mais gardés dans la bibliothèque. Liste modifiable dans les réglages ; elle est incluse dans l'export.
- **Score de la semaine, en séries (précision validée, version 1.45.0)** : exactement le total du graphique « Séries par semaine » du bilan par groupe (§19.10 ; depuis la version 1.60.0, sa part hachurée compte aussi les activités et le cardio des jambes), c'est-à-dire ses séries, plus les activités et le cardio des jambes :
  - **séries** : chaque série enregistrée d'un exercice dont le groupe est le **groupe principal** compte **1** (shrugs et lombaires au banc dans « Dos », oiseau et face pull dans « Épaules ») ; chaque série d'un exercice où il n'est que **groupe secondaire** compte **½** (travail indirect : biceps des tractions assistées et des tirages, pectoraux des dips assistés, triceps et épaules des développés). Salle et maison comptent **en entier**, de la même façon (§5.10). Un exercice compte pour chacun de ses groupes : tractions assistées 3 séries → dos 3, biceps 1,5 ; curl 3 séries le lundi et tractions 3 séries le jeudi → biceps 4,5 (orange) ; deux exercices de dos de 3 séries → dos 6 ;
  - **activités confirmées** (§19.8) : **3 séries** pour chacun de leurs groupes, par activité (badminton : jambes 3 et épaules 3 ; deux fois dans la semaine : 6) ;
  - **cardio des jambes** : **3 séries** pour les jambes à partir de 45 min dans la semaine (voir ci-dessous) ;
  - **ni plafond par jour, ni plafond de la maison** (version 1.45.0 : plus de « ½ » par séance indirecte, de 1/12 par série à la maison plafonné à ½ par semaine, ni de plafond de 1 par jour et par groupe) : une séance à la maison ou une activité le même jour qu'une séance à la salle sur le même groupe ajoute tout ;
  - une séance compte dans la semaine de sa date de début. Les exercices de jambes de la bibliothèque (presse, leg extension, leg curl, curl ischios, mollets, abducteurs, adducteurs) comptent dans « Jambes ». Un exercice personnalisé dont le groupe principal est un sous-groupe des jambes (quadriceps, ischio-jambiers, mollets, fessiers, adducteurs) compte pour « jambes » quand ce sous-groupe n'est pas affiché lui-même. Seuls les groupes affichés comptent (un groupe secondaire non affiché est ignoré).
  - Calcul pur (`groupSeries`, `groupScore`, `recapColor`, `recapCountLabel`, `src/analysis/weekly.ts`) ; même score pour les bâtons des bilans (§19.7) et l'objectif de la séance pour compléter la semaine (§5.15). Les séances directes, indirectes et séries à la maison restent comptées à part (`groupWork`) pour le tableau et le texte du mail des bilans.
- Un exercice sans aucune série (resté dans une séance terminée, §5.6) ne compte jamais, à la salle comme à la maison ; une performance partielle importée (poids sans répétitions) n'a pas de série : 0 série au score (case verte, sans nombre), mais « hier » / « aujourd'hui » (§5.6, choix signalé à l'utilisateur).
- **Cardio pour les jambes (précision validée, version 1.41.0)** :
  - **Machines** : toutes sauf le rameur (tapis, vélo, vélo elliptique, « Autre », machines ajoutées…). Réglages › Machines de cardio : case « Compte pour les jambes », cochée par défaut et pour toute machine ajoutée, décochée pour le rameur (`machineCountsForLegs`, `src/cardio/model.ts`). Un bloc suit le réglage de sa machine (même identifiant, même renommée) ; une liste enregistrée avant la version 1.41.0, sans la case, et une machine retirée depuis suivent la règle par défaut : le rameur (identifiant `rameur`) ne compte pas, les autres comptent (choix signalé à l'utilisateur).
  - **Calcul** : total des minutes de ces machines dans la semaine (lundi – dimanche, semaine de la date de début de la séance), séances terminées à la salle et à la maison confondues. À partir de **45 min** cumulées, les jambes reçoivent **3 séries** (version 1.45.0 ; ½ séance avant) ; en dessous, rien. **Au plus 3 séries par semaine**, quel que soit le total. Une séance de jambes de 3 séries et 50 min de tapis : 6 séries (orange). Pas de mention « hier » / « aujourd'hui » pour le cardio (choix signalé à l'utilisateur). Seul, il fait passer les jambes à l'orange (3 séries).
  - **Affichage** : dans la case Jambes, après les autres mentions, le total réel des minutes comptées : « Jambes (3 séries · +62 min cardio) » (cardio seul), « Jambes (7,5 séries · +45 min cardio) » ; en minutes, même au-delà d'une heure ; rien sous 45 min (choix signalé à l'utilisateur). L'en-tête (« · 1 h 10 de cardio », toutes machines) ne change pas.
  - Calcul pur (`legCardioMinutes`, `legCardioWeek`, `src/analysis/weekly.ts`) ; même règle dans les bilans (§19.7) et la séance pour compléter la semaine (§5.15). Aucun effet sur l'indice par groupe (§19.10) ni le moteur ; l'alerte « groupe moins travaillé » le compte depuis la version 1.51.0 (score du récapitulatif, §19.11), et les séries par semaine depuis la version 1.60.0 (part hachurée, §19.10). Données : champ facultatif `legs` (booléen) d'une machine, enregistré seulement une fois la case changée ; dans la sauvegarde avec la liste des machines, format `schemaVersion` 7 inchangé ; une valeur non booléenne est écartée (règle par défaut).
  - Vraies données (exports du 27/10 et du 30/10) : semaine du 12 oct. 11 min (vélo elliptique), du 19 oct. 33 min (tapis 15 + 4 + 4, « Autre » 10 ; rameur 3 non compté), du 26 oct. 20 min (tapis 16 + 4 ; rameur 3 non compté) : jamais 45 min, le cardio n'y ajoute rien.
- **Vraies données (version 1.45.0)** : exports du 27/10, du 30/10, du 6/11 et du 10/11, jour par jour : moteur, alertes, records, indices, séries par semaine et tout le reste identiques à la version 1.44.1 ; seuls le récapitulatif, les groupes des bilans et la séance pour compléter la semaine changent (tests dans `perso/`). Couleurs, avant → après : semaine du 12 oct., épaules rouge → orange (dos 12, biceps 15 et triceps 12 restent rouges) ; du 19 oct., pectoraux, dos et jambes rouge → orange (biceps 12 reste rouge) ; du 26 oct., pectoraux 12 et biceps 11 orange → rouge, triceps 9,5 rouge → orange, abdominaux 5 (maison) vert → orange ; du 2 nov., épaules 5,5 et abdominaux 9 vert → orange, triceps 10 et jambes 15 orange → rouge.
- Le récapitulatif n'est jamais stocké : il est recalculé à partir des séances enregistrées à chaque affichage de l'accueil. Il est donc à jour immédiatement après la fin d'une séance, un import, une suppression ou une modification de date.
- Seules les séances terminées comptent ; une séance en cours n'est prise en compte qu'une fois terminée.
- En début de semaine, sans séance, tous les groupes sont verts et l'en-tête indique « 0 séance ».
- Aucun effet sur le moteur de progression ni sur le bilan (§19.3).

### 19.7. Bilans de la semaine et du mois, envoyables par mail (précision validée)

L'application n'a pas de serveur : aucun envoi automatique. Elle prépare le bilan, le signale, et l'utilisateur l'envoie en un geste.

**Écran « Bilan de la période »** (`#/bilan-periode`), accessible depuis l'onglet Progrès et le bilan de progression (bouton « Bilan de la semaine / du mois »), et depuis le bandeau de l'onglet Progrès.

- Deux onglets, Semaine et Mois. Semaine = lundi 0 h 00 au dimanche, mois = mois calendaire, heure locale ; une séance compte dans la période de son début (même règle que le §19.6). Boutons ‹ et › vers la période précédente ou suivante ; pas de période suivante après la période en cours, pas de période précédente avant la première séance.
- Période ouverte par défaut : la période en cours si elle contient une séance, sinon la précédente. Une période en cours l'indique (« Semaine en cours, arrêtée au jeu. 22 oct. »).
- Contenu, court et factuel, en sections :
  - **Séances** : nombre de séances et comparaison avec la période précédente (« 3 séances, +1 par rapport à la semaine dernière », « autant que… ») ; durée en salle ; minutes de cardio par machine ; activités habituelles confirmées par nom (« Activités : Badminton ×4, 6 h 00 », §19.8), qui ne sont pas des séances (ni dans le nombre de séances, ni dans la durée en salle : deux chiffres séparés). Première période suivie (version 1.35.1) : « 11 séances, premier mois suivi », « 3 séances, première semaine suivie », sans écart, durée sans comparaison (voir « Écran en images »).
  - **Durée totale (précision validée, version 1.67.0)** : une seule ligne (une seule tuile à l'écran) pour la salle et la maison : « Durée totale : 2 h 46, dont salle 2 h 04 · dont maison 42 min (3 séances chronométrées sur 5), +1 h 24 par rapport à la semaine dernière ». La durée totale additionne la durée de la salle (ci-dessous) et celle des séances à la maison chronométrées (§5.18). **Sans séance à la maison chronométrée dans la période**, ni « dont salle » ni « dont maison » : la durée totale est celle de la salle (« Durée totale : 1 h 02 (2 séances sans durée) »). Avec, « dont salle » (avec ses séances sans durée : « dont salle 1 h 04 (1 séance sans durée) » ; absent sans séance à la salle dans la période, choix signalé à l'utilisateur) puis « dont maison », séparés par « · ». **Comparée sur la durée totale seulement si aucune des deux périodes n'a de séance à la maison non chronométrée (précision validée, version 1.67.1)** ; sinon **écart sur la salle seule**, pour ne pas afficher une fausse hausse ou une fausse baisse (salle 40 min et maison 10 + 20 min chronométrées la semaine d'avant, salle 40 min et une séance à la maison chronométrée de 10 min plus une non chronométrée cette semaine : « autant », et non « −20 min »), et une ligne discrète le dit, selon le cas : « Écart de durée sur la salle seule : séance à la maison non chronométrée cette semaine. » (« séances … non chronométrées » au pluriel, « la semaine dernière », « cette semaine et la semaine dernière » ; « ce mois-ci », « le mois dernier » ; dans le mail et le texte du bilan de l'export pour le coach, la ligne suivante ; à l'écran, sous l'écart, dans la tuile, 13 px, gris). Sans aucune séance à la maison chronométrée ni dans l'une ni dans l'autre, la durée totale est celle de la salle des deux côtés : comparée telle quelle, sans ligne (choix signalé à l'utilisateur : sinon la ligne s'ajoutait à tous les bilans d'avant la version 1.61.0 qui ont une séance à la maison). Toutes les séances à la maison chronométrées des deux côtés, ou aucune séance à la maison la semaine d'avant : durée totale comparée, sans ligne (version 1.67.0 : la salle seule quand la période comparée n'avait aucune séance à la maison chronométrée, même sans séance à la maison du tout, « Écart de durée sur la salle seule : aucune séance à la maison chronométrée la semaine dernière. »). Ligne absente quand ni la période ni la période comparée n'ont de séance à la salle ou à la maison chronométrée. Écran : tuile « Durée totale » **sur toute la largeur**, sous « Séances » et « Cardio » (choix signalé à l'utilisateur : en demi-largeur, le détail prenait 5 lignes à 360 px), « dont salle … · dont maison … » sous la valeur (chaque « dont … » insécable). Calcul pur `durationSummary`, `gymOnlyNote` (`src/analysis/report.ts`), mêmes chiffres à l'écran et dans le mail. De la version 1.61.0 à la version 1.66.0 : deux lignes et deux tuiles, « Durée en salle » et « Durée à la maison ».
  - **Durée de la salle (précision validée, versions 1.21.3 et 1.50.0 ; « Durée en salle » jusqu'à la version 1.66.0)** : une séance importée sans heure de début ou de fin a une durée inconnue, jamais affichée « 0 min ». La durée n'additionne que les séances à durée connue et signale les autres (« Durée totale : 1 h 02 (2 séances sans durée) » ; « inconnue (2 séances sans durée) » si aucune n'est connue). **Toujours comparée** (version 1.50.0), sur la somme des durées connues, une séance sans durée comptant pour 0 : « 4 h 02, −12 min par rapport au mois dernier » ; l'écart est celui des durées affichées, arrondies à la minute (choix signalé à l'utilisateur : même écart à l'écran et dans le mail). Avant la version 1.50.0, pas de comparaison dès qu'une séance des deux intervalles était sans durée (« pas de comparaison » à l'écran). Une séance oubliée ne compte plus des heures (§5.19, version 1.62.0) : durée jusqu'à la dernière saisie au-delà de 3 h, et durée corrigée dans le détail, que les bilans suivent.
  - **Séance complétée le jour même (version 1.28.0, §5.12)** : une seule séance ; sa durée est la somme de ses périodes, sans la pause.
  - **Durée à la maison (version 1.61.0 à 1.66.0, §5.18 ; dans la durée totale depuis la version 1.67.0)** : une ligne à part, après la durée en salle, qui ne changeait pas : « Durée à la maison : 42 min, 3 séances chronométrées sur 5 » (« 1 séance chronométrée sur 2 », « 0 séance chronométrée sur 2 » ; sans séance à la maison dans la période, le seul total : « 0 min »). Seulement si la période ou la période comparée a une séance à la maison chronométrée : les bilans d'avant ne changent pas (choix signalé à l'utilisateur). **Pas de comparaison tant que la période comparée n'en a aucune** ; ensuite, comme la durée en salle : somme des durées retenues, une séance sans durée comptant pour 0, « +10 min par rapport à la semaine dernière » ; aucune séance chronométrée dans la période, la période comparée oui : « inconnue, 0 séance chronométrée sur 2, −42 min par rapport à la semaine dernière ». Écran : tuile « Durée à la maison » (sous-titre « 3 séances chronométrées sur 5 », écart seulement quand il y a comparaison), après « Durée en salle ». Calcul pur `homeDuration`, remplacé par `durationSummary` en version 1.67.0.
  - **Séances à la maison (version 1.26.0)** : comptées dans le nombre de séances (« 3 séances (dont 1 à la maison), +1 par rapport… ») ; jamais dans la durée de la salle, jamais « sans durée », jamais une durée de 0 min ; leur durée chronométrée (version 1.61.0) dans la durée totale depuis la version 1.67.0 (ci-dessus). Une période sans séance à la salle ni à la maison chronométrée n'a pas de ligne « Durée totale » (sauf si la période comparée en a). Leurs progressions, records et séances rouges sont rapportés à part, nommés « … (maison) » (§7.14).
  - **Période de comparaison (précision validée, version 1.50.0)** : toujours la **période précédente entière**, que la période soit terminée ou en cours : novembre, même au 17, est comparé à tout octobre ; la semaine en cours, à toute la semaine dernière. En début de mois ou de semaine, les écarts sont donc négatifs et se rattrapent au fil de la période (voulu, choix de l'utilisateur). Libellé simple, sans date : « par rapport au mois dernier », « autant que le mois dernier », « par rapport à la semaine dernière », « autant que la semaine dernière » ; à l'écran, « Par rapport au mois dernier » / « Par rapport à la semaine dernière ». Même règle pour tous les chiffres comparés (séances, durée en salle, cardio, activités), à l'écran comme dans le mail. Constat de l'utilisateur du 17 novembre 2026 : de la version 1.21.3 à la version 1.49.3, une période en cours était comparée à la même portion de la précédente (« par rapport au 1er–17 du mois dernier ») ; « Badminton ×1 » affichait « +1 » alors qu'octobre avait un futsal, le 21, hors du 1er–17 ; avec la règle actuelle : « = ».
  - **Groupes travaillés (précision validée, version 1.45.0)** : pour chaque groupe affiché travaillé, le total de la période **en séries**, même calcul que le score du récapitulatif (§19.6 : séries directes, indirectes pour moitié, maison en entier, 3 par activité confirmée, 3 pour le cardio des jambes, sans plafond), puis entre parenthèses le détail, s'il y en a un (sinon pas de parenthèse : « Triceps : 1,5 série ») : séances directes, séances indirectes (activités comprises), séries à la maison, cardio des jambes, séparés par des virgules : « Pectoraux : 6,5 séries (1 séance, +2 séries maison) », « Biceps : 6 séries (1 séance, +2 indirect) », « Jambes : 6 séries (1 séance, +62 min cardio) » pour une semaine. Cardio des jambes (version 1.41.0) : sur un mois, 3 séries par semaine qui atteint 45 min, semaine par semaine sur la partie de chaque semaine comprise dans le mois (une semaine à cheval sur deux mois compte les minutes de chaque côté séparément, choix signalé à l'utilisateur), avec le total des minutes de ces semaines et leur nombre : « Jambes : 12 séries (1 séance, +1 indirect, +100 min cardio sur 2 semaines) » ; une semaine à 45 min sans autre travail : « Jambes : 3 séries (+45 min cardio) » (mois : « +45 min cardio sur 1 semaine »). Puis « Non travaillés : … » : seulement les groupes sans aucune série et sans aucune part (des jambes au seul cardio, des triceps travaillés seulement en secondaire à la maison n'y sont pas ; une performance partielle seule : « Dos : 0 série (1 séance) », à la salle comme à la maison depuis la version 1.56.0 : à la maison, elle était comptée « Non travaillés » alors que le récapitulatif disait « hier »). Même texte dans le mail. **Semaine de vacances (version 1.56.0)** : sans séance ni activité, la section n'a que la ligne de l'alerte, à l'écran comme dans le mail (avant, l'écran ajoutait des bâtons et un tableau vides).
  - **Alerte de la semaine (précision validée, version 1.52.1)** : bilan d'une **semaine terminée** seulement (ni la semaine en cours, ni le bilan du mois), si des groupes étaient en alerte « groupe moins travaillé » (§19.11) pour elle, c'est-à-dire sous le seuil cette semaine et la précédente (alerte de l'appli le lundi qui la suit, seuil réglé actuel), une dernière ligne sous les groupes, **même si l'alerte a été ignorée** : au format du bandeau, « Dos : 0 et 6 séries ces 2 semaines (sous 7) » ; pour plusieurs groupes, du plus bas au plus haut, avec les séries de chacun : « Dos, Pectoraux : sous 7 séries ces 2 semaines (Dos 0 et 6, Pectoraux 3 et 4) ». Texte simple, pas mis en évidence ; même ligne dans le mail. Semaine sans séance ni activité (vacances) : la section « Groupes travaillés » n'a que cette ligne. À l'écran, sous le tableau des groupes (et la phrase du cardio), une ligne discrète au même format que le bandeau, sans fond jaune : petit triangle d'avertissement, noms en gras et en blanc, le reste en gris clair, 15 px (`ReportAlert`, `src/ui/ReportVisuals.tsx` ; `alerts` du bilan, `alertReportText`, `src/analysis/groupAlerts.ts`).
  - **Articulation trop sollicitée (précision validée, version 1.53.0)** : bilan d'une **semaine terminée** seulement, si des articulations étaient en alerte pour elle (§19.14 : cette semaine contre la moyenne des 4 précédentes), une ligne de plus, après celle de l'alerte « groupe moins travaillé », **même si l'alerte a été ignorée**, la phrase complète **avec le conseil** (choix de l'utilisateur, seule exception à « pas de conseil », ci-dessous) : « Coude : forte hausse cette semaine (18 séries contre 11 d’habitude). Échauffe-toi bien et surveille les douleurs. » ; plusieurs, de la plus forte hausse à la plus faible : « Épaule, Coude : forte hausse cette semaine (Épaule 30 contre 19, Coude 28 contre 18). Échauffe-toi bien et surveille les douleurs. » (moyenne arrondie à l'entier). Même ligne dans le mail. À l'écran, même style que la ligne précédente, avec le cercle d'avertissement du bandeau lavande, 8 px sous elle (`ReportJointAlert`, `src/ui/ReportVisuals.tsx` ; `jointAlerts` du bilan, `jointReportText`, `src/analysis/jointAlerts.ts`). Rien pour le mois ni la semaine en cours.
  - **Sous-groupes (précision validée, version 1.54.0, §19.15)** : après « Groupes travaillés », pour chaque groupe du récapitulatif **travaillé dans la période** (au moins un sous-groupe au-dessus de 0 ; les autres omis), ses sous-groupes, zéros compris. Dans le mail, une ligne par groupe : « Épaules : avant 7, côté 1,5, arrière 0 ». À l'écran (choix de l'utilisateur), une section **repliable, fermée** à l'ouverture (modèle des réglages, §3.5 : 60 px fermée), qui contient une liste indentée : le nom du groupe en gras (« Épaules : »), puis ses sous-groupes, un par ligne, avec un tiret et 16 px de retrait (« – avant 4,5 »), un sous-groupe à 0 en gris (`ReportSubGroups`, `src/ui/ReportVisuals.tsx` ; `subGroups` du bilan, `workedSubGroups`, `src/analysis/report.ts`). Mêmes groupes à l'écran et dans le mail. Pas de section sans séance dans la période. Mesures (6 groupes ouverts) : 735 px à 412, 360 et 320 px, 827 px à 360 px avec le texte à 115 % ; une ligne par groupe en texte simple faisait 491 px à 320 px avec 7 groupes (option écartée par l'utilisateur, qui a choisi la section repliable et les groupes travaillés seuls).
  - **Progressions** : paliers validés pendant la période d'après les évaluations du moteur (2ᵉ validation verte consécutive) : « Curl biceps haltères : 3×8 → 3×9 à 12 kg (21 oct.) », « Leg extension : 3×12 à 40 kg validé → poids supérieur, 3×8 », « Tractions assistées : 3×12 avec 30 kg d'aide validé → moins d'aide, 3×8 » ; sinon « Aucun palier validé. ».
  - **Records** : records battus pendant la période (§19.9) ; sinon « Aucun nouveau record. ».
  - **En difficulté** : une ligne par exercice ayant eu au moins une séance rouge pendant la période ; sinon « Aucun exercice en difficulté. ». Formulation selon le cas (précision validée) :
    - (version 1.42.1 : « série », jamais « de suite », une séance « Mal » ne coupant pas la série, §7.8)
    - passage en « poids inférieur » pendant la période : « Presse à cuisses : série de 4 rouges à 100 kg → poids inférieur recommandé (21 oct.) » (« avec 30 kg d'aide → plus d'aide recommandée » pour un exercice assisté) ;
    - sinon : « Presse à cuisses : 2 séances rouges cette semaine (série en cours : 3 rouges à 100 kg) » (« ce mois-ci » pour le mois). La parenthèse donne la série de rouges en cours à la fin de la période quand elle a commencé avant la période ; sans série en cours plus longue (série commencée dans la période, ou interrompue), pas de parenthèse.
  - **Poids** : première et dernière pesée de la période, si elles existent (« 80,2 kg le 19 oct. → 79,6 kg le 25 oct. »).
  - Une période sans séance n'affiche que le nombre de séances, la comparaison, les activités habituelles et leurs groupes, et les pesées.
- Ces sections sont celles du texte du mail. À l'écran, depuis la version 1.35.0, Séances, Groupes travaillés et Progressions sont présentées en images (ci-dessous) ; Records, En difficulté et Poids restent en lignes.
- Mise en évidence (précision validée) : les phrases gardent leur rédaction, mais l'essentiel se repère d'un coup d'œil : en gras et en blanc, le reste de la ligne en gris clair (à l'écran, depuis la version 1.35.0, sur les lignes restées en texte : Records, En difficulté, Poids). Sont mis en évidence : les comparaisons avec la période précédente (« +1 par rapport à la semaine dernière », « autant que… »), la ligne « Non travaillés : … », le changement de cible d'une progression (« 3×8 → 3×9 à 12 kg », « poids supérieur, 3×8 », « moins d'aide, 3×8 »), le nombre de séances rouges de la période (« 2 séances rouges cette semaine ») et « poids inférieur recommandé » / « plus d'aide recommandée », les deux valeurs de poids. Restent en texte simple : nombres de séances, durée, cardio, noms d'exercices et de groupes travaillés, dates. Le mail reste en texte brut, sans marque.
- Pas de score, pas de conseil (sauf la ligne « articulation trop sollicitée », version 1.53.0, choix de l'utilisateur). Écran neutre (cadres `--frame-neutral`) : pas de vert, d'orange ni de rouge, y compris dans les messages. Aucun effet sur le moteur de progression ; rien n'est stocké, tout est recalculé à l'affichage, et de nouveau au changement de jour quand l'écran reste ouvert (version 1.56.0 : ouvert le dimanche soir, il restait « Semaine en cours » après minuit).

**Écran en images (précision validée, version 1.35.0)** : le texte du mail ne change pas (sauf la ligne des groupes travaillés, en séries depuis la version 1.45.0) ; à l'écran seulement :

- **Séances** : une référence écrite une fois (« Par rapport à la semaine dernière », « Par rapport au mois dernier », mêmes règles que le mail, version 1.50.0), puis des tuiles sur deux colonnes, chiffre en 28 px et écart dessous (« ▲ +4 », « ▼ −13 min », « = autant », en blanc, jamais en couleur) : **Séances** (« dont 4 à la maison ») ; **Durée totale** (version 1.67.0, toute la largeur : « dont salle 2 h 04 · dont maison 42 min (3 séances chronométrées sur 5) », sinon « + 2 séances sans durée » ; toujours comparée, version 1.50.0, et la ligne « Écart de durée sur la salle seule : … » quand il y a lieu), si la période ou la période comparée a une séance à la salle ou à la maison chronométrée (avant la version 1.67.0 : « Durée en salle », « 2 séances à la salle », et la tuile « Durée à la maison ») ; **Cardio** (« Tapis de marche 20 min · Rameur 3 min »), si la période a une séance ou la période comparée du cardio ; **Activités** (« Futsal ×1, 1 h 00 »), si l'une des deux en a. Le cardio (minutes) et les activités (nombre) sont comparés aussi, à l'écran seulement.
- **Première période suivie** : quand la période contient la première séance terminée et que la précédente est entièrement avant elle, « Première semaine suivie » / « Premier mois suivi » remplace la référence, sans aucun écart. Le mail aussi (version 1.35.1) : « 11 séances (dont 4 à la maison), premier mois suivi » au lieu de l'écart, et la durée en salle sans comparaison ; seule modification du texte du mail, le reste est identique caractère pour caractère. Une période entièrement avant la première séance garde sa comparaison (« 0 séance, autant que la semaine précédente »).
- **Calendrier, bilan du mois seulement** : au-dessus des tuiles, une case par jour (semaine du lundi au dimanche) : ● une séance à la salle, ○ une séance à la maison, ◆ une activité ; jours à venir d'un mois en cours en pointillés. Lecteur d'écran : « 27 oct. : 1 séance à la salle, 2 séances à la maison ».
- **Groupes travaillés (version 1.37.0)** : un diagramme en bâtons verticaux, puis un petit tableau (version 1.36.0).
  - **Bâtons** : un par groupe affiché au récapitulatif, dans son ordre (fixe), à la couleur du groupe (§3.2) ; hauteur = total **en séries** (version 1.45.0), le score du récapitulatif sur la période (§19.6) : séries directes, indirectes pour moitié, maison en entier, 3 par activité confirmée, 3 par semaine à 45 min de cardio ou plus pour les jambes (semaine par semaine sur un mois) ; le groupe le plus travaillé occupe toute la hauteur (96 px). Pas de valeur au-dessus des bâtons. Groupe non travaillé : bâton vide (pointillés), nom en gris. Lecteur d'écran : « Total par groupe, en séries : pectoraux 6,5, dos 0, … ».
  - **Noms sous les bâtons** (précision validée, version 1.37.1), 13 px, jamais inclinés, toujours sur une ligne si possible : le nom entier s'il tient dans la colonne, sinon trois lettres (« Pec », « Dos », « Épa », « Bic », « Tri », « Jam », « Abd » ; « Qua », « Isc », « Mol », « Fes », « Add » pour les sous-groupes des jambes) ; 6 px au moins entre deux noms. Deux rangs alternés (un nom sur deux descend d'une ligne) seulement en dernier recours, si même les trois lettres ne tiennent pas : sept groupes à 320 px avec le texte agrandi. Choix refait selon la largeur réelle et la taille du texte (texte agrandi du téléphone compris) : avec sept groupes, une ligne de trois lettres à 412, 360 et 320 px.
  - **Tableau** : une ligne par groupe ; sous le nom du groupe, son total en petit gris (13 px, version 1.45.0, maquette C, `group-sets`) : « 14 séries », « 1,5 série », sur une ligne dans le cadre (320 px et texte à 115 % compris), seulement s'il est supérieur à 0 ; colonnes inchangées « Séances » (séances directes), « Indirect » (séances indirectes, activités comprises : toutes les activités confirmées, même le jour d'une séance où le groupe est principal), « Maison (séries) » (toutes les séries à la maison des groupes principaux, même le jour d'une séance à la salle sur le même groupe), en chiffres, sans barre (plus de plafond de 1 par jour, version 1.45.0, choix signalé à l'utilisateur) ; zéro : case vide (lue « 0 » par le lecteur d'écran) ; groupe non travaillé : nom en gris, cases vides. En-têtes abrégés (« Séan. », « Ind. », « Mais. ») seulement sous 340 px (320 px). Cardio des jambes (version 1.41.0) : pas de colonne, une phrase sous le tableau, 15 px, gris clair (choix signalé à l'utilisateur) : « Jambes : +3 séries pour 50 min de cardio. » (semaine), « Jambes : +6 séries pour le cardio, 2 semaines à 45 min ou plus (100 min). » (mois), version 1.45.0.
- **Progressions** : « 6 paliers validés », puis une carte par palier, à la couleur du groupe de l'exercice : nom, « 3 séries · à 52 kg · validé le 29 oct. » (version 1.56.0 : « validé le », la date étant celle de la séance qui valide le palier, quand « Dernières évolutions » du bilan de progression date la première séance au nouveau palier, §3.5 ; le texte du mail garde « (29 oct.) », choix signalé à l'utilisateur) (« avec 41 kg d’aide », « à 12 kg / haltère », « poids du corps », « en secondes »), et l'échelle du cycle : les cibles de la plage (8 · 9 · 10 · 11 · 12) puis « +kg » (« −aide » pour un exercice assisté) ; l'ancienne cible en pointillés, la nouvelle pleine, les crans franchis teintés ; passage au poids supérieur : « +kg » plein. Plage de plus de 5 crans (poids du corps 10 à 40, secondes par pas de 5 s, maison 8 à 15) : 5 crans autour de la nouvelle cible ; « +kg » seulement si le haut de la plage est affiché, jamais au poids du corps ni en secondes. Le lecteur d'écran lit la phrase du mail (« Chest press : 3×8 → 3×9 à 52 kg (29 oct.) »), l'échelle est masquée.
- Calcul pur `buildReportScreen` et `ladderSteps` (`src/analysis/reportScreen.ts`, version 1.49.3), à côté de `buildReport` (`src/analysis/report.ts`) (qui porte seulement `first`, version 1.35.1) ; affichage `src/ui/ReportVisuals.tsx`. Pas de vert, d'orange ni de rouge.

**Envoi**

- « Envoyer par mail » : partage natif d'Android (Web Share API, objet = `title`, texte brut = `text`), pour choisir Gmail ; à défaut (partage indisponible ou refusé), lien `mailto:` avec l'adresse des réglages, l'objet et le corps préremplis. Un partage annulé n'ouvre rien d'autre.
- « Copier le texte », toujours proposé ; le texte complet est aussi affichable (« Texte du mail »).
- Quand une adresse est renseignée et que le partage natif existe, un bouton « Mail à <adresse> » ouvre directement le mail prérempli (le partage natif ne permet pas de préremplir le destinataire).
- Objet : « MyFitApp — Bilan semaine du 19 au 25 oct. 2026 » / « MyFitApp — Bilan octobre 2026 ». Le corps reprend l'objet en première ligne, puis chaque section : titre en capitales, lignes « - … », sans HTML.

**Signalement**

- À partir du lundi (semaine écoulée) et à partir du 1er (mois écoulé) : une **pastille sur l'onglet Progrès** (§3.4), et un bandeau discret tout en haut de cet onglet (version 1.20.0 : plus sur l'accueil) : « Ton bilan de la semaine est prêt » / « Ton bilan du mois est prêt », avec « Voir » et « Plus tard ». Pas de notification système.
- Seulement si la période écoulée contient au moins une séance terminée. Seule la dernière période écoulée est signalée.
- Pastille et bandeau disparaissent définitivement pour cette période une fois le bilan ouvert (donc aussi une fois envoyé). Ouvrir la période en cours ou une période plus ancienne ne compte pas.
- « Plus tard » masque le bandeau et la pastille jusqu'à la prochaine ouverture de l'appli (rechargement ou relance).
- Bandeau de la semaine : rappel de l'export pour le coach (version 1.47.0, §19.13), « Partager pour le coach » sur sa propre ligne, puis « Envoyé au coach ✓ ».
- **Les deux bilans prêts ensemble (précision validée, version 1.57.0)** (le lundi d'un début de mois) : un seul bandeau, « Tes bilans de la semaine et du mois sont prêts », « Voir la semaine », « Voir le mois », « Plus tard » (les deux), puis le rappel de l'export pour le coach ; avant, deux bandeaux l'un sous l'autre.
- Réglages (§14) : « Signaler le bilan de la semaine (pastille sur Progrès) » et « … du mois » désactivables séparément ; ils pilotent la pastille et le bandeau ; « Rappel de l'export coach » (version 1.47.0) ; adresse e-mail facultative, contrôlée, préremplie dans le `mailto:`. Ces réglages sont inclus dans l'export et restaurés par un remplacement global ; les bilans déjà ouverts et la semaine envoyée au coach sont mémorisés sur l'appareil seulement.

### 19.8. Activités habituelles hors salle (précision validée)

But : compter, sans rien saisir, une activité régulière faite hors de la salle (badminton…).

**Habitudes (réglages, « Activités habituelles »)**

- Liste d'habitudes : nom, jour de la semaine, heure de début, heure de fin (même jour, après le début), groupes sollicités (pectoraux, dos, épaules, biceps, triceps, jambes, abdominaux), et « Activée » pour la suspendre (vacances). Ajout, modification, suppression ; enregistrées avec « Enregistrer les activités » (erreurs affichées : nom vide ou en double, fin avant le début).
- Préremplie à l'installation, et sur une base existante qui n'a pas encore de liste, avec une seule habitude : Badminton, le lundi de 21 h à 22 h 30, jambes et épaules. Une liste enregistrée, même vide, n'est jamais complétée (une habitude supprimée n'est pas recréée).
- Modifier ou supprimer une habitude ne change pas les activités déjà enregistrées (nom, heures et groupes y sont copiés).

**Confirmation (accueil)**

- Pour chaque habitude active, une question sur l'accueil une fois l'heure de fin passée, pour le jour de l'habitude de la semaine en cours : « Badminton lundi soir (21 h – 22 h 30) ? » (matin avant midi, après-midi avant 18 h, soir ensuite), avec « Oui » et « Non ». Aucune saisie, aucune notification système.
- « Oui » enregistre l'activité à la date du jour de l'habitude. « Non » n'enregistre rien ; la question ne revient plus pour ce jour.
- Sans réponse, la question reste proposée jusqu'au dimanche de cette semaine, puis disparaît sans rien enregistrer.
- Habitude désactivée : aucune question.
- Une seule réponse par habitude et par jour (identifiant `act-<habitude>-<date>`).

**Affichage**

- Historique : l'activité confirmée figure parmi les séances, à sa date (ligne « Badminton · 1 h 30 », « activité », §3.5) ; son détail donne « 19 octobre 2026 · 21 h – 22 h 30 » et les groupes ; « Supprimer l'activité » puis « Confirmer la suppression » la retire (la réponse devient « Non » : la question ne revient pas).
- Récapitulatif hebdomadaire (§19.6, version 1.45.0) : **3 séries** pour chacun de ses groupes, par activité, sans plafond par jour (le jour d'une séance où le groupe est principal, l'activité ajoute aussi ses 3 séries), le nom de l'activité dans la case (« Épaules (9 séries · badminton) », « Jambes (6 séries · badminton ×2) »), « hier » / « aujourd'hui » à son heure de fin, et « · 1 activité » dans l'en-tête. Bilans (§19.7) : « Activités : Badminton ×4, 6 h 00 » dans « Séances » ; groupes : 3 séries par activité dans le total (bâtons, « N séries »), et une séance indirecte dans la colonne « Indirect » et le détail du mail (« +1 indirect »), texte du mail compris.
- Pas de vert, d'orange ni de rouge en dehors des statuts (messages neutres).

**Activités ponctuelles (précision validée, version 1.22.0)**

But : compter une activité faite de temps en temps (futsal…), sans en faire une habitude ni recevoir de question chaque semaine. Les activités habituelles (badminton) ne changent pas.

- Onglet Séance, sous « Démarrer une séance » : un bouton secondaire « + Activité » (version 1.40.0, à côté de « Préparer ma prochaine séance » si chacun tient sur une ligne, §3.7 ; lien d'action discret avant). Il ouvre un formulaire dessous (« Activité ponctuelle ») :
  - **Activité** : une puce par activité déjà connue, y compris les habitudes désactivées (le futsal) ; « Autre » pour un nouveau nom (champ « Nom de l'activité »). Ordre (précision validée, version 1.22.1) : d'abord les activités qui ne sont pas couvertes par une habitude active (futsal, nom libre), la plus récemment enregistrée en premier, puis celles jamais enregistrées ; ensuite les habitudes actives (badminton), dans le même ordre. La première puce est présélectionnée seulement si elle n'est pas une habitude active : un futsal s'enregistre en 2 appuis (« + Activité », « Enregistrer l'activité »), et un badminton n'est jamais enregistré par erreur. Sans activité hors habitude active, rien n'est présélectionné (« Choisis une activité. » si l'on enregistre sans choisir).
  - **Date** : aujourd'hui par défaut, jamais dans le futur.
  - **Durée (min)** : nombre entier de 1 à 600.
  - **Groupes sollicités** (mêmes puces que les habitudes).
  - Durée et groupes sont préremplis d'après la dernière fois (même nom), sinon d'après l'habitude (fin − début, groupes) ; vides pour un nouveau nom.
  - « Enregistrer l'activité » / « Annuler » ; erreurs affichées (nom manquant, durée invalide, date future, « Cette activité est déjà enregistrée ce jour-là. ») ; après l'enregistrement : « Activité enregistrée : Futsal · 1 h 15, 23 oct. 2026. ».
- Elle compte exactement comme une activité habituelle confirmée : récapitulatif (3 séries par groupe sollicité, son nom dans la case, « · 1 activité », « aujourd'hui » / « hier »), bilans et mail, historique (ligne « Futsal · 1 h 15 », « activité » ; détail « 23 octobre 2026 · 1 h 15 · activité ponctuelle », suppression comme une activité habituelle). Aucun effet sur le moteur.
- Heures inconnues (choix d'implémentation) : l'activité est rangée à 0 h 00 de sa date, comme une séance importée sans heure (`start` « 00:00 », `end` = durée, marque `oneOff`), et ses heures ne sont jamais affichées.
- Une activité du même nom qu'une habitude lui est rattachée (`act-<habitude>-<date>`) : saisie le jour de l'habitude, elle répond à sa question, sans doublon ; une réponse « Non » ce jour-là est remplacée. Sinon l'identifiant est `act-ponctuelle-<nom>-<date>`. Une seule activité confirmée par nom et par jour.
- Données : dans la méta `activities`, avec les réponses aux habitudes ; incluses dans l'export, format `schemaVersion` 4 inchangé (champ facultatif `oneOff`).

**Données** : réponses dans la méta `activities` et habitudes dans la méta `habits` de la base principale (aucune migration de structure) ; une activité n'est jamais une séance et n'a aucun effet sur le moteur de progression. Export (format `schemaVersion` 4 : `activities` et `settings.habits`) ; import en fusion (la réponse de l'appareil est gardée, pas de doublon même nom même jour) ou en remplacement global (habitudes comprises).

### 19.9. Records personnels (précision validée)

**Définition**, par exercice-variante (`src/analysis/records.ts`, calcul pur) :

- Une performance compte si toutes les séries prévues ont été faites, toutes à la cible (ni historique partiel, ni séance incomplète, ni série sous la cible).
- La meilleure : charge la plus élevée, puis à charge égale le plus de répétitions par série, puis le plus de séries (choix signalé). Exercice assisté (§7.12) : aide la plus **basse**, puis les répétitions.
- Un record n'est battu que par une performance strictement meilleure : une égalité ne le remplace pas.
- Calculé à partir de tout l'historique (séances terminées, saisies ou importées), dans l'ordre chronologique du moteur (§7.9) : rétroactif, et recalculé à chaque affichage, donc à jour après la correction, le changement de date ou la suppression d'une séance passée. Jamais stocké.
- La toute première performance qui compte devient le record **sans être célébrée** : ni « Nouveau record ! », ni couronne dans l'historique, ni ligne dans les bilans. Seuls les records **battus** sont célébrés.
- Le cardio et les activités habituelles (§19.8) n'ont pas de record. Aucun effet sur le moteur de progression.
- Un exercice à charge a ses records de la salle et ses records de la maison, séparés (§7.14, version 1.26.0) ; au poids du corps, un seul record.

**Affichage** (couronne dorée `--gold`, pictogramme SVG `Crown` ; « 👑 » dans le texte du bilan et du mail) :

- Fiche d'exercice : ligne « Record : 3 × 9 à 20 kg (16 oct.) » sous « Dernière fois » (§5.3.2).
- Séance : quand toutes les séries prévues d'un exercice sont faites à la cible et battent le record des séances précédentes, couronne et « Nouveau record ! » sur sa carte, sous le nom (visible carte repliée).
- Récapitulatif de fin de séance : cadre « Record battu » / « Records battus » (« Curl biceps barre droite : 3 × 8 à 22 kg ») et couronne à côté du nom de l'exercice.
- Historique : petite couronne (« Record battu ») à côté des performances qui ont battu un record, dans le détail d'une séance et dans l'historique de la fiche.
- Bilan de la période (§19.7) : section « Records » après « Progressions », le dernier record battu de chaque exercice pendant la période (« 👑 Curl biceps barre droite : 3 × 9 à 20 kg », la performance en évidence), sinon « Aucun nouveau record. » ; même section dans le texte du mail.
- La couronne est discrète et ne remplace aucune pastille de statut ni couleur de groupe. Pas de vert, d'orange ni de rouge.

### 19.10. Bilan par groupe musculaire (précision validée)

Vue secondaire (`#/bilan-groupes/<groupe>`), accessible depuis l'onglet Progrès et le bilan de progression (bouton « Par groupe musculaire »), jamais depuis l'onglet Séance. Sélecteur de groupe : pectoraux, dos, épaules, biceps, triceps, jambes, abdominaux (pectoraux par défaut ; les sous-groupes des jambes comptent dans « jambes »). **Abdominaux** (version 1.33.0) : séries par semaine seulement, sans indice, avec le message « Pas d’indice de progression pour les abdominaux : il se calcule sur la charge, et ces exercices se font sans charge (poids du corps, durée). » (`SETS_ONLY_GROUPS` ; un crunch machine, à charge, n'y a donc pas d'indice non plus, choix de l'utilisateur). Calcul pur (`src/analysis/groups.ts`), refait à l'affichage à partir des séances terminées ; ni cardio ni activités dans l'indice (dans les séries par semaine, depuis la version 1.60.0, en part hachurée) ; aucun effet sur le moteur.

**Indice de progression (base 100)**

- Pour chaque exercice-variante dont le groupe est le groupe **principal** (un groupe secondaire est ignoré) : force estimée à chaque séance par la formule d'Epley, charge × (1 + répétitions / 30), sur la **moins bonne série** ; exprimée en pourcentage de sa première séance (= 100), même faite sous la cible (8-8-6 vaut 6, règle gardée en version 1.33.0). Historique partiel ignoré. **Séance incomplète ignorée** (version 1.33.0, comme pour les records, §19.9) : une performance qui a moins de séries que prévu n'entre ni dans le calcul, ni dans la base, ni dans le seuil des 6 séances ; ses séries réelles restent comptées dans les séries par semaine. Les séances à la maison n'entrent pas dans l'indice (charges non comparables, version 1.26.0).
- Exercice assisté (§7.12) :
  - quand au moins une pesée existe dans « Mon poids » (§20) : charge réelle = poids du corps − aide, puis Epley comme pour un exercice classique (80 kg, 30 → 25 kg d'aide : 50 → 55 kg réels, 110). Poids du corps à la date de la séance (précision validée) : interpolation linéaire entre les deux pesées qui l'encadrent ; avant la première pesée, la première ; après la dernière, la dernière ; avec une seule pesée, ce poids constant. Pas de saut artificiel quand deux pesées sont espacées. Seule lecture des pesées : le suivi corporel n'en est pas modifié. Une aide au moins égale au poids du corps à la première séance (sans sens physique) revient à la méthode sans pesée ;
  - sans aucune pesée : la variation relative de l'aide est inversée, indice = 100 × (2 − aide ÷ aide de la première séance) × l'effet des répétitions (Epley) ; 30 → 25 kg d'aide donne 116,7, comme 30 → 35 kg pour un exercice classique ;
  - la méthode appliquée est indiquée sous la liste des exercices ; jamais sous 0.
- Indice du groupe à une date = moyenne des indices de ses exercices, chacun avec sa dernière valeur connue ; un point par date de séance. Les charges brutes de deux exercices différents ne sont jamais additionnées ni moyennées.
- Affichage : dernière valeur (« Pectoraux : 123,6 »), courbe dans le temps avec une ligne pointillée à 100, liste des exercices pris en compte. **Axe (version 1.33.0)** : au moins de 95 à 105 (±5 autour de 100), pour qu'une variation minime (99,9 après 150 g de pesée) ne remplisse pas le graphique ; élargi du côté où des valeurs en sortent (avec une marge de 10 %). Les étiquettes de l'axe (maximum, 100, minimum, puis les bornes 95 et 105 quand l'axe s'y arrête, dans cet ordre de priorité) ne se chevauchent jamais : une étiquette trop proche d'une autre n'est pas affichée. Texte du lecteur d'écran (tous les graphiques en courbe) : « Indice de progression dos : 6 points, de 100 le 12 oct. à 99,9 le 29 oct. », sans espace pour une unité vide ni point après une date abrégée.

**Séries par semaine**

- Barres par semaine (lundi 0 h 00 – dimanche, heure locale, semaine en cours comprise), **depuis la semaine de la première séance enregistrée** (toutes séances terminées confondues, salle ou maison, importées comprises ; version 1.34.0 : plus de semaines vides avant elle), **12 semaines au plus** : au-delà, les plus anciennes sortent. Les semaines vides après la première séance (vacances) restent affichées. Avec peu de semaines, barres de 32 px au plus, chaque date centrée sous sa barre. Sinon, la première date, la dernière (semaine en cours, alignée à droite) et une sur quatre, sauf à moins de 3 colonnes de la dernière (version 1.38.0 : avec 11 semaines, « 26 oct. » touchait « 9 nov. »). Séries enregistrées des exercices dont le groupe est principal, en plein ; séries des exercices où il n'est que secondaire, comptées pour moitié et empilées en plus clair. Total au-dessus de chaque barre (« 7,5 »). Les séries des séances à la maison comptent en entier, comme à la salle (version 1.26.0), groupes secondaires compris, pour moitié (règle gardée en version 1.33.0 ; le score du récapitulatif reprend exactement ces séries depuis la version 1.45.0, §19.6). Une séance incomplète compte ses séries réelles.
- **Activités et cardio (précision validée, version 1.60.0)** : un troisième segment, **hachuré** dans la couleur du groupe (traits obliques, contour plein), empilé au-dessus du direct et de l'indirect : les **activités confirmées** (3 séries par activité qui sollicite le groupe, §19.8) et le **cardio des jambes** (3 séries à partir de 45 min dans la semaine, §19.6), même calcul que le récapitulatif. Le **total au-dessus de la barre** est donc celui du récapitulatif, des bilans (§19.7) et de l'alerte « groupe moins travaillé » (§19.11) : jambes 6 séries + badminton 3 = 9 partout. Constat de l'utilisateur du 26 novembre 2026 : le bilan et le récapitulatif disaient 9 séries de jambes, le graphique 6 (sans le badminton). Une semaine avec seulement une activité ou du cardio compte comme une semaine travaillée (seuil des 3 semaines, début de la moyenne ; choix signalé à l'utilisateur). Calcul `groupWeeklySets` (`other`, `src/analysis/groups.ts`), dessin `BarChart` (`other`, motif SVG, `src/ui/BarChart.tsx`).
- **Moyenne (version 1.34.0)** : ligne horizontale en pointillés à la moyenne des totaux hebdomadaires (directes + indirectes ÷ 2, plus les activités et le cardio depuis la version 1.60.0 : le même total que la barre), de la première semaine affichée où le groupe a du travail à la dernière semaine terminée, semaines vides comprises ; la semaine en cours n'y entre qu'une fois terminée (le lundi suivant). Étiquette « Moyenne : 9,2 » dans une bande au-dessus des barres, après un court trait pointillé (choix validé : elle ne recouvre jamais une barre ni un total). Pas de ligne sous le seuil des séries. Quand la ligne traverse le total d'une barre (« 12 » sous une moyenne de 13,5), elle s'interrompt sous le chiffre : les totaux sont dessinés après elle, détourés de la couleur du fond.
- **Semaine en cours** (versions 1.34.0 et 1.49.2) : toujours la dernière barre, **avec les mêmes teintes que les autres semaines** (direct plein, indirect clair), entourée d'un **contour en pointillés à la couleur du groupe**, à 2,5 px de la barre, son total au-dessus du contour, et « en cours » sous sa date (les dates restent alignées) ; elle n'entre pas dans la moyenne. **Encore vide (version 1.56.0)** : le contour est dessiné quand même, en cadre bas posé sur l'axe, et la dernière date (avec « en cours ») est alignée sur le bord droit de sa colonne ; avant, sans barre ni contour, « 23 nov. en cours » se lisait sous la barre de la semaine précédente (constat de l'audit du 20 novembre 2026, chaque lundi et pour chaque groupe pas encore travaillé dans la semaine). Version 1.49.2 (précision validée, constat de l'utilisateur du 17 novembre 2026) : en 1.34.0, la barre était plus transparente (opacité 0,45, l'indirect étant à 0,4) et ressemblait à une barre d'indirect : 3 séries directes faites à la maison semblaient comptées en indirect, alors que le calcul était juste.
- **Légende** (version 1.34.0) : une ligne courte sous le titre, deux au plus à 412 et 360 px, affichée avec le graphique : « Plein : direct · Clair : indirect (÷ 2) · Pointillés : moyenne » (espaces insécables : ni « : » ni « · » en début de ligne). Avec une part hachurée dans les barres affichées (version 1.60.0) : « Plein : direct · Clair : indirect (÷ 2) · Hachuré : activités et cardio », sans « Pointillés : moyenne » (la ligne porte déjà son étiquette « Moyenne : 5 ») pour rester sur deux lignes à 412 et 360 px (trois à 320 px ; choix signalé à l'utilisateur) ; le texte du lecteur d'écran ajoute « en hachuré, les activités et le cardio des jambes, 3 séries chacun, comme le récapitulatif ». L'explication complète est dans le texte du lecteur d'écran, après les valeurs : « Séries par semaine triceps : semaine du 12 oct. 12, semaine du 19 oct. 4,5, semaine du 26 oct. 9,5 (en cours). Moyenne : 8,3, semaine en cours exclue. Depuis ta première séance, 12 semaines au plus, du lundi au dimanche ; en plein, les séries des exercices dont c’est le groupe principal ; en clair, les séries indirectes, comptées pour moitié ; en pointillés, la moyenne par semaine. »

**Seuils** (pour le groupe choisi) : indice = au moins 6 séances sur au moins 3 semaines différentes ; séries = au moins 3 semaines avec du travail sur le groupe parmi les 12 (séries, et depuis la version 1.60.0 activités ou cardio des jambes). En dessous, à la place du graphique : « Pas encore assez de données pour analyser ta progression : 3 séances sur 6 nécessaires. » (chiffres réels ; « 2 semaines sur 3 », ou les deux : « 1 séance sur 6 et 1 semaine sur 3 nécessaires. »). Le graphique apparaît dès que le seuil est atteint.

**Sous-groupes (version 1.54.0, §19.15)** : sous « Séries par semaine », pour les 7 groupes, une section « Sous-groupes » : « 4 dernières semaines terminées (du 19 oct. au 15 nov.) » (13 px, gris ; la semaine en cours n'y entre pas), puis une ligne par sous-groupe, dans son ordre : le nom à gauche, les séries à droite en gras, et dessous une barre horizontale de 12 px à la couleur du groupe, proportionnelle au sous-groupe le plus travaillé (option A validée). Un sous-groupe à 0 : nom et chiffre en gris, « pas travaillé » (13 px) à la place de la barre ; lecteur d'écran : « 0 série, pas travaillé ». Toujours affichée, sans seuil (`SubGroupBars`, `src/ui/screens/GroupProgress.tsx` ; `recentSubGroups`, `src/analysis/subGroups.ts`).

**Couleurs** : cadres, courbe et barres dans la couleur du groupe choisi (`GROUP_COLORS`, §3.2), le reste neutre. Pas de vert, d'orange ni de rouge.

**Données de test** : `src/analysis/__tests__/simulation.ts` (fixture, jamais chargée par l'application, vérifié par le test 215) : du 1er juin au 22 octobre 2026, pectoraux en progression (retour à 3×8 au poids supérieur), dos en stagnation, épaules en régression, dips assistés (aide en baisse), semaines sans séance.

### 19.11. Alerte « groupe moins travaillé » (précision validée, versions 1.38.0, 1.51.0, 1.52.0 et 1.52.1)

But : remarquer sans chercher qu'un groupe est délaissé depuis deux semaines.

- **Règle (version 1.51.0)** : un groupe est en alerte quand son **score de la semaine** est **strictement sous le seuil** (**6 séries** par défaut) sur **chacune des 2 dernières semaines terminées**. Le score est celui du récapitulatif (§19.6, `groupScore`) : séries directes, indirectes pour moitié, maison en entier, 3 séries par activité confirmée, 3 séries pour les jambes à 45 min de cardio ou plus dans la semaine. Semaines du lundi 0 h 00 au dimanche ; la semaine en cours n'entre jamais dans le calcul (l'alerte change le lundi à 0 h 00) ; séances terminées seulement.
- **Seuil réglable** (Réglages › Récapitulatif de la semaine, « Alerte « moins travaillé » sous (séries) », de **3 à 9**, **6 par défaut**, choix signalé à l'utilisateur pour l'emplacement et le libellé) : champ `alertSets` des réglages du récapitulatif, dans la sauvegarde ; absent d'un réglage ou d'une sauvegarde antérieurs, ou invalide : 6. Format `schemaVersion` 7 inchangé. **Toujours sous le seuil du rouge (version 1.56.0)** : au plus le seuil du rouge moins 1 (`alertSetsMax`) ; baisser le rouge ramène l'alerte, et un réglage lu ou importé est ramené de même (rouge à 6 : alerte à 5 au plus). Avant, avec le rouge à 6 et l'alerte à 9, un groupe à 7 séries était à la fois rouge (volume atteint), à l'objectif de la séance pour compléter la semaine et « moins travaillé ».
- **Dès 2 semaines terminées** depuis la semaine de la première séance terminée ; plus de condition de 6 semaines terminées ni de 4 semaines de référence.
- **Groupes** : ceux du récapitulatif (§19.6, réglages) qui ont un graphique (§19.10, l'alerte y mène) ; **jamais les abdominaux**, même au récapitulatif ; un sous-groupe des jambes affiché seul au récapitulatif n'en a pas.
- **Un seul bandeau, tous les groupes en alerte (précision validée, version 1.52.1)** : le bandeau cite tous les groupes en alerte (sauf ceux ignorés), du **plus bas** au plus haut sur les 2 semaines (somme des deux scores) ; à égalité, le plus bas la dernière semaine ; puis l'ordre des groupes. Un groupe : « Dos : 0 et 6 séries ces 2 semaines (sous 7) » ; plusieurs : « Dos, Pectoraux : sous 7 séries ces 2 semaines » (noms en gras). Un appui mène aux séries par semaine du **premier** groupe cité ; la croix masque l'alerte de **tous** les groupes cités. Version 1.51.0 : le plus bas seulement, un groupe ignoré laissant la place au suivant.
- **Bandeau (précision validée, version 1.52.0)** : le même sur l'onglet Séance et dans Progrès. Fond jaune `--alert-bg` (#f7d046), distinct de l'orange des statuts et du récapitulatif (choix de l'utilisateur ; proche du jaune des épaules, #ffe44a, signalé), texte foncé `--alert-text` (#1f1a00, contraste 11,7:1), coins arrondis comme les cartes (`--radius`), 8 px de marge intérieure sur les côtés ; pas un cadre de section (§3.1) : un fond plein, sans bordure. À gauche, un petit triangle d'avertissement (18 px, décoratif) ; puis le texte, en 15 px (en 13 px sous 340 px de large, version 1.52.1 : avec 3 groupes cités, « Démarrer » restait sinon sous la barre d'onglets à 320 px, §3.7), seuls les noms en gras, sans soulignement, tout le texte cliquable : « Dos : 4 et 2 séries ces 2 semaines (sous 6) », la plus ancienne semaine d'abord, une décimale au plus, « série » au singulier quand les deux sont sous 2 (« 1,5 et 0 série ») ; « (sous 6) » ne se coupe jamais. Formulation courte (version 1.51.0, choix signalé à l'utilisateur) : « … les 2 dernières semaines (sous 6) » prenait 3 lignes à 320 px et faisait passer « Démarrer » 3 px sous la barre d'onglets. À droite dans le bandeau, à 8 px du texte, une **croix « ✕ »** (icône, 48 × 48 px) qui ignore l'alerte, nommée « Ignorer l’alerte : Dos » (« Ignorer l’alerte : Dos, Pectoraux ») pour le lecteur d'écran (option validée par l'utilisateur : avec le mot « Ignorer », l'icône et les marges faisaient passer le texte sur 3 lignes à 320 px dans le cas le plus chargé, « Démarrer » 3 px sous la barre d'onglets, et raccourcissaient le titre du récapitulatif à 360 px avec le texte à 115 %). Version 1.51.0 et avant : une simple ligne de texte gris clair, le nom en blanc, « Ignorer » en lien d'action.
- **Où** : onglet Séance, juste sous le récapitulatif, et en haut de l'onglet Progrès, sous le bandeau des bilans : le même bandeau, avec sa croix. « Démarrer une séance » reste à l'écran sans défiler (§3.7).
- **Un appui** ouvre le bilan du groupe (§19.10) directement sur ses séries par semaine (`#/bilan-groupes/<groupe>/series`), dans l'onglet Progrès ; « retour » ramène à l'écran d'où l'on vient. Le total de chaque barre du graphique est le score de l'alerte (version 1.60.0, part hachurée des activités et du cardio ; avant, le graphique ne comptait que les séries et ses barres pouvaient être plus basses que le score de l'alerte), vérifié par le test 352.
- **Pastille** sur l'onglet Progrès tant qu'une alerte est affichée (§3.4) ; une seule pastille avec un bilan prêt.
- **« Ignorer »** (la croix ; vacances, blessure ; comportement validé par l'utilisateur, version 1.52.1) : pour chaque groupe cité, l'appareil note le lundi de la dernière semaine terminée (méta `groupAlertsIgnored` : groupe → lundi, mémorisé sur l'appareil seulement, comme les bilans déjà ouverts ; pas dans l'export). Le groupe reste masqué (bandeau et pastille) tant que la dernière semaine terminée reste la même, donc **jusqu'au lundi suivant à 0 h 00** : près de 7 jours s'il est masqué un lundi, quelques heures s'il l'est un dimanche soir. Ce lundi-là, si la semaine qui vient de finir est encore sous le seuil, avec la précédente, l'alerte revient pour ce groupe ; s'il est repassé au seuil, plus d'alerte, et il faudra de nouveau 2 semaines terminées sous le seuil. Un autre groupe qui passe en alerte entre-temps apparaît normalement : seuls les groupes cités au moment de l'appui sont masqués. Le bilan de la semaine (§19.7) garde la ligne de l'alerte, même ignorée.
- Pas de notification Android. Calcul pur (`groupAlertCandidates`, `groupAlerts`, `alertBanner`, `alertReportText`, `ignoreAlerts`, `src/analysis/groupAlerts.ts`), refait à l'affichage, jamais stocké ; aucun effet sur le moteur ni le récapitulatif ; le bilan de la semaine en reprend la ligne (§19.7, version 1.52.1).
- **Avant (versions 1.38.0 à 1.50.1)** : les séries du graphique (sans activités ni cardio) des 2 dernières semaines terminées toutes deux strictement sous la moyenne des semaines d'avant (4 semaines de référence au moins, 6 semaines terminées au total), 3 alertes au plus, « Dos : 3 séries par semaine depuis 2 semaines (ta moyenne : 5,3) », et sur l'onglet Séance, à partir de 2 groupes, une ligne de résumé « 3 groupes sous ta moyenne : Pectoraux, Dos, Épaules » (version 1.40.0).
- **Données de test** : `src/analysis/__tests__/alertes-simulation.ts` (jamais chargée par l'application, vérifié par le test 289) : du 31 août au 9 novembre 2026, une semaine ordinaire à 6 séries au moins par groupe (version 1.51.0 : développé épaules machine, curl marteau et leg extension ajoutés), le dos en baisse 2 semaines (3 séries), les pectoraux 1 semaine seulement, des vacances, et des variantes (début tardif, vacances les 2 dernières semaines).
- **Vraies données (sauvegarde du 17/11, version 1.51.0)** : aucune alerte ne se serait déclenchée, chaque lundi depuis le 26 octobre (première date possible, la première séance datant du 12 octobre) jusqu'à l'export. Groupes passés sous 6 une seule semaine : les triceps (semaine du 19 oct., 4,5 séries) et le dos (semaine du 2 nov., 0 série) ; les abdominaux, jamais concernés, à 0 les deux premières semaines. Le dos à 6 tout juste les semaines du 19 oct., du 26 oct. et du 9 nov. : avec un seuil de 7, l'alerte serait venue trois lundis de suite (2, 9 et 16 nov. : 6 et 6, 6 et 0, 0 et 6) ; au seuil de 6, aucune ligne dans aucun bilan de la semaine, au seuil de 7 celle du dos dans les bilans des semaines du 26 oct., du 2 et du 9 nov. (version 1.52.1) (test dans `perso/`).

### 19.12. Récapitulatif du cardio (précision validée, versions 1.43.0, 1.44.0 et 1.44.1)

But : voir d'un coup d'œil le cardio fait, machine par machine. Simple consultation : aucun objectif, aucun effet sur le reste de l'appli.

- **Où** : écran « Cardio » (`#/cardio`), bouton « Cardio » de l'onglet Progrès, juste sous « Par groupe musculaire », au-dessus de « Mon poids » (version 1.43.1 ; dernière entrée, sous « Mon poids », en version 1.43.0) ; onglet Progrès actif, « ‹ » et « retour » vers Progrès. Rien sur l'accueil, dans les bilans (§19.7) ni dans le mail.
- **Périodes** : trois puces, « Cette semaine » (lundi 0 h 00 – dimanche, §19.6), « Ce mois » (mois calendaire), « Depuis le début » ; « Cette semaine » à l'ouverture, la puce choisie est gardée le temps de l'ouverture de l'appli (comme le filtre de la bibliothèque, choix signalé à l'utilisateur). Sur une ligne si elles tiennent, sinon elles passent à la ligne (360 px avec la police des tests), jamais coupées.
- **Séances comptées** : terminées, à la salle et à la maison, dans la période de leur début ; une séance en cours ne compte pas (choix signalé).
- **En haut** : la période (« Semaine du 2 au 8 nov. 2026 », « Novembre 2026 », « Depuis le 16 oct. 2026 », date du premier cardio) puis le total tous cardios confondus : « 1 h 40 · 13 fois · 5 machines » (version 1.44.0 : période en 13 px gris, temps en 28 px, le reste en 15 px gris). Pas de distance totale : les kilomètres de machines différentes ne s'additionnent pas (choix signalé). Sans cardio : « Aucun cardio cette semaine. » (« ce mois-ci », « Aucun cardio enregistré. »).
- **Une carte neutre par machine utilisée** (rameur compris), triée par temps décroissant (puis nombre de fois). Présentation en barres (précision validée, version 1.44.0, maquette « C · Mixte » retouchée, choisie parmi trois le 9 novembre 2026 ; avant, trois lignes de texte), pour lire sans effort :
  - **en tête**, le nom de la machine (17 px gras, pas un titre de section) à gauche et son temps en grand (22 px gras) à droite ; un nom long passe à la ligne, le temps reste entier ;
  - **barre du temps** (16 px de haut), longueur proportionnelle au temps de la machine sur le total de la période, **la même barre blanche pour toutes les machines** (aussi le tapis) ; lecteur d'écran : « 57 % du temps total » ;
  - **une ligne de détails** en 15 px gris : « 7 fois · moy. 8 min · 4,15 km · moy. 0,69 km 6/7 » ; distance totale et moyenne calculées sur les seules fois où elle est saisie, absentes sans aucune distance ; **« 6/7 »**, petite pastille discrète (13 px, contour fin) collée à la moyenne de distance, seulement quand la distance manque certaines fois (lecteur d'écran : « distance notée 6 fois sur 7 ») ; sur deux lignes (ou plus) si elle ne tient pas, chaque élément entier ;
  - **machine à inclinaison** (tapis) : sous les détails, une **fine barre empilée séparée** (8 px), sur toute la largeur, part du temps des blocs qui ont une inclinaison ; dessous, sa petite légende (13 px gris, trois carrés aux mêmes teintes : « neutre », « moyenne », « haute ») ; **teintes (précision validée, version 1.44.1)**, les gris de la 1.44.0 se distinguant mal sur le téléphone : **neutre = segment vide entouré d'un contour gris de 2 px** (`--incline-mid`, #90949e), **moyenne = gris plein** #90949e, **haute = blanc pur**, segments séparés par 2 px du fond, un niveau à 0 % n'est pas dessiné. Contrastes : contour et gris contre le fond (#0f1115) 6,2:1, gris contre blanc 3,0:1, blanc contre le fond 18,9:1 ; neutre et moyenne se distinguent par vide / plein. Trois gris pleins ne peuvent pas tous être à 3:1 entre eux et avec le fond (il faudrait 27:1 du fond au blanc, l'écran en offre 18,9:1) : option choisie par l'utilisateur parmi trois le 9 novembre 2026 ; pas de pourcentage affiché (lecteur d'écran : « Inclinaison : neutre 17 %, moyenne 56 %, haute 27 % », pourcentages entiers de somme 100, plus forts restes) ; pas de moyenne (pas une valeur numérique).
- **Machines** : regroupées par identifiant ; nom actuel des réglages, ou, pour une machine retirée des réglages, celui de son dernier bloc : elle apparaît quand même (choix signalé).
- **Style** : cadres neutres (§3.1), barres en gris et blanc seulement, ni couleur de groupe, ni vert, orange ou rouge, ni autre graphique ; chaque élément d'une ligne reste entier (« 0,69 km », « moy. 8 min »), la ligne passe à la ligne entre deux éléments, jamais un « · » en début de ligne.
- Calcul pur (`cardioSummary`, `inclinePercents`, `src/cardio/summary.ts`), refait à l'affichage, jamais stocké ; écran `src/ui/screens/CardioScreen.tsx`. Aucune donnée nouvelle, format `schemaVersion` 7 inchangé.
- Vraies données (export du 6/11, au 6 novembre 2026) : cette semaine et ce mois, 30 min · 4 fois (tapis 16 min, vélo elliptique 10, vélo 4) ; depuis le 16 octobre, 1 h 40 · 13 fois (tapis 59 min, 7 fois, distance sur 6 fois sur 7, neutre 17 % · moyenne 56 % · haute 27 % ; vélo elliptique 21 ; Autre 10 ; rameur 6, distance sur 1 fois sur 2 ; vélo 4) ; barres du temps à 59 %, 21 %, 10 %, 6 % et 4 % du total ; captures dans `perso/captures/cardio/` (1.43.0), `perso/captures/cardio-maquettes/` (maquettes A, B, C) et `perso/captures/cardio-1.44.0/`.

### 19.13. Export pour le coach (précision validée, versions 1.46.0, 1.47.0, 1.47.1 et 1.55.0)

But : un fichier unique à donner à un assistant pour qu'il fasse un bilan de coach de la semaine passée, sans rien d'autre : complet, compact et lisible (clés en français, explicites ; aucun identifiant interne ; nombres déjà calculés).

- **Bouton** : onglet Progrès, sous « Cardio », au-dessus de « Mon poids » : bouton secondaire « Partager pour le coach », la semaine concernée en petit dessous (13 px, gris : « Semaine du 9 au 15 nov. », l'année seulement à cheval sur deux ans). Proposé seulement quand une séance a été terminée avant la semaine en cours (jamais de bouton inactif). Masqué tant que le bandeau du lundi propose déjà « Partager pour le coach » (version 1.57.0 : un seul bouton à l'écran) ; de retour une fois l'envoi fait (« Envoyé au coach ✓ »), pour repartager.
- **Semaine exportée** : toujours la **dernière semaine terminée** (lundi 0 h 00 – dimanche), quel que soit le bilan affiché : exporté le lundi 16 novembre (ou le jeudi 19), du 9 au 15 ; le dimanche 15 au soir, du 2 au 8. **Tout est arrêté au dimanche soir** : les séances, activités et pesées d'après n'y entrent pas, et le moteur est rejoué sans elles (cibles, séries de rouges, records tels qu'ils étaient), choix signalé à l'utilisateur.
- **Partage** : partage natif d'Android avec le fichier (Web Share API, `navigator.canShare({ files })`), titre « MyFitApp — données pour le coach, semaine du 9 au 15 nov. 2026 » ; si le navigateur refuse le fichier ou si le partage échoue, téléchargement (secours) ; un partage annulé ne fait rien d'autre. Message dessous : « Fichier partagé. » / « Fichier téléchargé : myfitapp-coach-2026-11-09.txt. ». **Fichier texte (précision validée, version 1.47.1)** : `myfitapp-coach-AAAA-MM-JJ.txt` (lundi de la semaine), type `text/plain`, contenu inchangé (le même JSON lisible) ; en version 1.46.0, un `.json` (`application/json`), que Chrome sur Android refuse de partager (il le télécharge : « Télécharger de nouveau le fichier ? », essai de l'utilisateur sur son téléphone, 12 novembre 2026) ; un `.txt` en texte brut fait partie des fichiers qu'il partage. Les deux boutons (sous « Cardio » et dans le bandeau) partagent le même `.txt`. Ignoré par git comme les sauvegardes (§22), `.json` et `.txt`.
- **Contenu** (`buildCoachExport`, `src/analysis/coach.ts`, calcul pur ; format `version_format` 2 depuis la version 1.66.0 (1 avant) ; depuis la version 1.50.1, la semaine exportée, le nom du fichier et le titre dans `coachPeriod.ts`, la mise en forme des valeurs dans `coachFormat.ts`, les règles dans `coachRules.ts`) :
  - en tête : `export`, `version_format`, `version_appli`, `genere_le`, `periode` (titre, du, au, et une note : données arrêtées au dimanche, unités) ;
  - `regles` : quelques paragraphes sur ce qui sert à interpréter : statuts et leur calcul, progression (+1 rép., poids supérieur, 4 rouges → poids inférieur, « Mal » neutre), séance standard et séance de départ, types d'exercice (charge, haltères « charge d'un haltère », assisté « aide », poids du corps, durée), salle et maison (version 1.61.0 : chronométrée en direct, « duree_min » seul après coup, anciennes séances sans durée ; avant, « heure et durée pas significatives » ; version 1.67.0 : durée totale du bilan et « duree_totale_min », au lieu de « toujours comptées à part » ; version 1.67.1 : l'écart sur la salle seule quand l'une des deux semaines a une séance à la maison non chronométrée), séries par semaine (direct 1, indirect ½, maison en entier, activités et cardio des jambes 3, machines exclues), couleurs du récapitulatif avec le seuil réglé (rouge = volume atteint, pas un jugement), indice, alerte « groupe moins travaillé » avec le seuil réglé (version 1.51.0 : sous ce seuil 2 semaines terminées de suite ; version 1.52.1 : tous les groupes cités dans un seul bandeau, du plus bas au plus haut, masqués tous ensemble jusqu'au lundi suivant), alerte « articulation trop sollicitée » (version 1.53.0 : poids des exercices, activités, footing, règle de la hausse, bandeau et croix), séance pour compléter la semaine, bibliothèque (version 1.55.0 : ce que dit chaque champ, « choisir dans cette liste » pour proposer un exercice nouveau), ressentis ;
  - `regles_du_programme` (précision validée, version 1.66.0, `coachProgramRules`, `coachRules.ts`) : ce qu'il faut pour que Claude écrive le programme de la semaine (§5.20) sans explication chaque lundi. `format` : un seul bloc de code (seul son contenu est lu), « PROGRAMME · semaine du … » facultatif, « SÉANCE <n> · Salle|Maison · <titre> » dans l'ordre de priorité, **jamais de jour**, « Note : … » (une par séance), « Pas le lendemain du badminton » (toute activité), une ligne par exercice avec son **nom exact de « bibliotheque »** (« — <variante> »), « · 2 séries » seulement s'il diffère du standard, ni charge ni cible, et le cardio avec **les machines de l'utilisateur** (réglages, avec neutre / moyenne / haute pour une machine à inclinaison). `composition` (règles de l'utilisateur, 22 décembre 2026) : **priorités dans l'ordre** : alertes « articulation trop sollicitée » (alléger ce qui charge l'articulation), groupes en alerte « moins travaillé », sous-groupes en retard sur 4 semaines, exercices pas faits depuis longtemps (au plus un exercice jamais fait par semaine) ; **couverture** : chaque groupe du récapitulatif sauf les jambes dans au moins 2 séances, chaque sous-groupe au moins une fois en direct (exercice dont c'est le groupe principal) et une deuxième fois en direct ou en indirect, aucun sous-groupe loin derrière sur 4 semaines ; si tout ne tient pas, les contraintes et les priorités d'abord, et une ligne hors du bloc de code dit ce qui manque (choix signalé à l'utilisateur : la couverture complète ne tient pas dans 3 séances de 5 exercices et 5 fois un seul exercice) ; **contraintes par défaut**, sauf indication le lundi : 3 séances à la salle d'environ 40 min (4 à 5 exercices et un peu de cardio), 5 séances à la maison de 6 à 7 min (un seul exercice d'abdos et un seul autre, week-end compris), badminton le lundi soir et la séance de jambes « Pas le lendemain du badminton », pas d'exercice de jambes isolé dans une séance du haut du corps, pec deck et curl pupitre en premier dans leur séance, abdos à la maison ; **charges et séries** : jamais de baisse de charge (§7.11 B), « charge la plus légère » seulement pour un exercice jamais fait, séries réduites évitées (elles ne valident pas le palier, §7.11 A) ; **semaine allégée** (maladie, fatigue) : moins de séances, aucun exercice nouveau ; tenir compte du programme précédent. `exemple` : `PROGRAM_EXAMPLE` ligne par ligne (`src/plan/programExample.ts`), corrigé en version 1.66.0 pour respecter ces règles : 3 séances à la salle de 5 exercices et un cardio, 5 à la maison d'un exercice d'abdos et un autre, aucune série réduite, chaque groupe du haut du corps dans 2 séances au moins, chaque sous-groupe au moins une fois en direct (17 sur 23 une deuxième fois : pas les pectoraux haut, les lombaires, les triceps longue et médiale, les ischio-jambiers ni les mollets) ;
  - `contexte` : première séance, séances au total (salle / maison), semaines suivies, groupes du récapitulatif et seuil, seuil de l'alerte (`seuil_alerte_series`, version 1.51.0), habitudes, taille, 5 dernières pesées ;
  - `programmes` (précision validée, version 1.66.0, `coachPrograms`, `src/analysis/coachProgram.ts`) : le programme de la semaine (§5.20) **actif pendant la semaine exportée** (collé avant le dimanche soir), et le **précédent** s'il a été remplacé pendant elle (ou après : il était alors encore en cours), du plus ancien au plus récent ; un programme collé après le dimanche soir n'y est pas ; sans programme : « aucun programme collé pendant la semaine exportée ». Pour chacun : titre, `colle_le`, `remplace_le` (remplacé avant la fin de la semaine), `etat`, `seances_faites` (« 2 sur 3 »), et pour chaque séance : numéro, lieu, titre, note, `pas_le_lendemain_de`, `prevu` (tel que collé : « Chest press · 2 séries », « Tapis de marche · inclinaison moyenne · 10 min »), `faite`, et pour chaque fois qu'elle a été faite jusqu'au dimanche (les deux dates si elle a été refaite) `faite_le` : date, jour et `ecarts` par rapport au texte collé : « Retiré avant le démarrage : … », « Ajouté avant le démarrage : … » (préparation, d'après l'origine de la séance), « Prévu, pas fait : … » (non fait ou retiré pendant la séance), « Ajouté pendant la séance : … », « Variante changée avant le démarrage / pendant la séance : Tirage vertical : Prise serrée → Prise moyenne » (même exercice seulement : deux exercices différents ne sont jamais dits « remplacés », le retiré et l'ajouté sont listés), « Curl pupitre : 2 séries au lieu de 3 » (séries du programme, sinon le standard), « Cardio prévu, pas fait : … », « Cardio ajouté : … », « Cardio changé : … → … » (cardio comparé au texte collé, sans distinguer avant et pendant : un cardio prévu retiré en séance quitte l'origine, §5.9) ; une séance pas faite : `modifiee_dans_l_appli` (« Retiré : Leg extension », « Cardio changé : … »). Une séance annulée n'est pas faite ; une séance faite en partie l'est, avec ses écarts ;
  - `seances_prevues` (version 1.68.0, `coachPlans`) : les séances prévues pas encore faites, une par lieu au plus (`lieu`, `preparee_le`, `prevu`), **au moment de l'export** et non au dimanche soir (choix signalé à l'utilisateur, une règle le dit) ; sans aucune : « aucune séance prévue au moment de l’export » ;
  - `semaine` : chaque séance (date, jour, lieu, heure de début et durée en minutes à la salle ; à la maison (version 1.61.0, §5.18), « duree_min » pour une séance chronométrée, et « debut » seulement si elle a été saisie en direct (une durée remplie après coup n'a pas d'heure réelle, choix signalé à l'utilisateur), rien pour les autres ; avant, jamais à la maison ; nom affiché, importée, prévue, et, depuis la version 1.66.0, `programme` : sa séance du programme (« Séance 3 · Salle · Pectoraux, triceps, épaules ») ; exercices dans l'ordre : exercice, variante, groupe et groupes secondaires, type, charge sous une clé explicite, cible, séries prévues, séries faites, ressenti, symbole d'origine, statut, validation, séance de départ, partielle), cardio (machine, minutes, distance, inclinaison), activités, pesées ;
  - `recapitulatif` : séances salle / maison ; `duree_totale_min` (version 1.67.0 : durée totale de la semaine en minutes, salle et séances à la maison chronométrées, celle de « Durée totale » du bilan ; choix signalé à l'utilisateur pour la place, à côté des séances, les durées existantes étant celles de chaque séance) ; par groupe du récapitulatif, le total en séries (le score de l'accueil le dimanche soir) et sa couleur, détaillé : directes, indirectes (½), dont à la maison, activités, cardio des jambes, séances et séances indirectes ; `texte_du_bilan` : le texte du mail du bilan de la semaine, ligne par ligne (identique une fois les lignes jointes) ; `sous_groupes` (version 1.54.0, §19.15) : par groupe du récapitulatif, les séries de chaque sous-groupe la semaine exportée (tous les groupes, zéros compris), et `sous_groupes_4_semaines` : les 4 semaines terminées jusqu'à elle (celles de « Par groupe musculaire » le lundi suivant) ; une règle les explique (une répartition, pas une décomposition exacte) ; noms courts sous leur groupe, ceux du mail (« longue », « latérale », « brachial » ; version 1.56.0, avant « longue portion », « brachial / avant-bras »), précédés du groupe dans `bibliotheque` (« biceps longue ») ;
  - `exercices` : chaque suivi fait dans les 8 dernières semaines (salle, maison, ou un seul suivi au poids du corps), par groupe : plage, séries standard, palier, recommandation (« +1 répétition », « poids supérieur », « garder le palier »…), prochaine cible (« 3 × 9 à 73 kg », « poids supérieur, puis 3 × 8 »), vertes consécutives, série de rouges en cours, record, 5 dernières performances (de la plus ancienne à la plus récente) ;
  - `tendance` : les 8 dernières semaines (sans semaine avant la première séance) : séances salle / maison, séries par groupe (score du récapitulatif), minutes de cardio par machine, activités, indice par groupe (base 100) à la fin de la semaine ; `indice_seuil_atteint` ;
  - `signaux` : alertes « groupe moins travaillé » à la fin de la semaine (version 1.51.0 : tous les groupes sous le seuil la semaine exportée et la précédente, du plus bas au plus haut, avec leurs 2 scores et le seuil ; ceux que le bandeau cite marqués `affichee_dans_l_appli` (tous sauf ceux ignorés, version 1.52.1 ; le plus bas seulement en version 1.51.0), ceux ignorés sur l'appareil `ignoree_sur_l_appareil` ; `texte_du_bilan` porte aussi la ligne de l'alerte (§19.7) ; avant, la moyenne de référence `moyenne_avant`), articulations (version 1.53.0, `articulations_trop_sollicitees` : pour l'épaule, le coude et le genou, les séries de la semaine exportée et la moyenne des 4 précédentes ; en hausse, `forte_hausse` et la ligne du bilan (`texte`), `affichee_dans_l_appli` ou `ignoree_sur_l_appareil` ; une phrase « alerte muette » tant qu'il n'y a pas 4 semaines terminées avant), « En difficulté » du bilan, séries de rouges en cours (2 et plus), paliers validés et records battus (lignes du bilan), séance pour compléter la semaine telle qu'elle était proposée le dimanche à 23 h 59 (ou sa raison, donnée par le calcul de la suggestion depuis la version 1.56.0, `suggestionAbsence`, `src/plan/suggest.ts` : aucune séance à la salle, séance à la salle le dimanche, tout à l'objectif, ou « des groupes sont encore sous l’objectif, mais aucun exercice ne peut être proposé pour eux », avec `ecartes` : chaque groupe et sa raison, travaillé à la salle la veille ou sans exercice fait à la salle ces 6 dernières semaines ; avant, ce dernier cas était rapporté « tous à l'objectif », faux), choix signalé ;
  - `bibliotheque` (précision validée, version 1.55.0, `coachLibrary`, `src/analysis/coachLibrary.ts`) : **tous les exercices disponibles dans l'appli**, bibliothèque et exercices personnalisés, **même jamais faits**, pour qu'un coach puisse en proposer un nouveau ; rangés par groupe principal (ordre des groupes, puis nom), **une ligne par exercice** (pas une par variante) : `nom` ; `groupe` seulement pour un sous-groupe des jambes en groupe principal (« Quadriceps », rangé dans « Jambes ») ; `personnalise` (exercice créé par l'utilisateur, absent de la bibliothèque initiale) ; `secondaires` ; `type` (charge, haltères, assisté, poids du corps, durée, comme ailleurs dans l'export ; « Barre : charge ; Haltères : haltères » quand il dépend de la variante) ; `sous_groupes` et `articulations` avec leurs poids, **en texte pour garder une ligne** (« dos épaisseur 1, épaules arrière ½, biceps brachial ½ », « épaule ½, coude ½ », « aucune ») : les poids des calculs de l'appli (§19.15, déduction comprise pour un exercice personnalisé, et §19.14), le groupe principal d'abord, la partie visée avant les autres ; quand ils dépendent de la variante, les variantes de même valeur ensemble (version 1.68.2 : « Classiques, Sur les genoux : pectoraux milieu 1, … ; Mains surélevées : pectoraux bas 1, … ») ; `deja_fait` (vrai / faux : une séance terminée avec au moins une série, ou une performance partielle importée, **jusqu'au dimanche de la semaine exportée**, comme le reste ; une variante archivée faite compte, version 1.56.0) ; `derniere_salle` et `derniere_maison` (version 1.66.0 : date de la dernière séance à ce lieu, toutes variantes, mêmes séances que `deja_fait` ; `null` : jamais à ce lieu) ; `variantes` quand l'exercice en a de nommées (« Prise moyenne », « Prise très large », « Prise serrée » ; « Standard » pour la variante sans nom à côté d'autres) et `variantes_faites` : les variantes non archivées déjà faites, avec la date de la dernière fois (version 1.66.0 : « Prise serrée (14 déc.) », l'année quand ce n'est pas celle du dimanche de la semaine exportée, « Prise moyenne (3 déc. 2025) » ; avant, sans date, et seulement quand toutes ne l'étaient pas). **Archivés exclus** (exercice ou variante), choix signalé à l'utilisateur. Pas de nouveau bouton : le même fichier « Partager pour le coach ».
- **Mise en forme** (`coachJson`, `src/analysis/coachJson.ts`) : JSON indenté, mais une liste ou un objet qui tient sur une ligne y reste, et une performance (objet sans sous-objet) aussi : une performance par ligne, jusqu'à 600 caractères (360 avant la version 1.66.0, 480 avant la version 1.68.2, pour qu'un exercice de la bibliothèque, avec ses dates et ses sous-groupes par variante, garde sa ligne). Se relit avec `JSON.parse`.
- **Rappel dans le bandeau du lundi (précision validée, version 1.47.0)** : le bandeau « Ton bilan de la semaine est prêt » (§19.7) porte, sur sa propre ligne sous « Voir » et « Plus tard », un bouton secondaire « Partager pour le coach », qui lance le même export (`useCoachExport`, `src/ui/coachExport.ts`, une seule définition pour les deux boutons). Une fois le fichier partagé ou téléchargé, il est remplacé par « Envoyé au coach ✓ » pour cette semaine, mémorisé sur l'appareil seulement (méta `coachSent` : lundi de la dernière semaine envoyée ; pas dans la sauvegarde), même après relance ; un partage annulé ne change rien. Le bouton sous « Cardio » ne change pas, mais un envoi par lui compte aussi (choix signalé à l'utilisateur). Le bandeau du mois n'a pas de rappel. Partager ne vaut pas ouverture du bilan : pastille et bandeau restent jusqu'à « Voir ». Réglages › Bilans : case « Rappel de l'export coach », cochée par défaut, qui masque le bouton (et « Envoyé au coach ✓ ») ; champ `coachReminder` des réglages des bilans, dans la sauvegarde (absent d'une sauvegarde antérieure : coché ; format `schemaVersion` 7 inchangé). Sans bandeau de la semaine (réglage désactivé, bilan déjà ouvert, « Plus tard »), pas de rappel.
- Rien n'est stocké (sauf la semaine envoyée, sur l'appareil), aucun effet sur le moteur ni sur la sauvegarde (§11.10, format `schemaVersion` 7 inchangé).
- Vraies données (export du 12/11, exporté le 12 novembre : semaine du 2 au 8 nov.) : 48 097 octets (896 lignes), dans `perso/myfitapp-coach-2026-11-02.json` (exemple généré en version 1.46.0, avant le passage en `.txt` ; même contenu). Version 1.55.0, sauvegarde du 19/11 (semaine du 9 au 15 nov.) : 70 944 octets (1 124 lignes), dans `perso/myfitapp-coach-2026-11-09.txt`, dont la bibliothèque 11 064 octets (73 lignes) : 56 exercices, 36 déjà faits, les 5 exercices personnalisés marqués (« Lat pulldown machine » jamais fait : aucune séance ne l'utilise).

### 19.14. Alerte « articulation trop sollicitée » (précision validée, version 1.53.0)

But : prévenir d'une forte hausse de la charge de travail d'une articulation d'une semaine à l'autre, cause fréquente de douleurs (coude des curls, épaule des développés, genou du badminton et du futsal).

- **Trois articulations seulement** : épaule, coude, genou (choix de l'utilisateur).
- **Séries par articulation**, semaine par semaine (lundi 0 h 00 – dimanche, séances terminées dont le début est dans la semaine) : chaque série enregistrée d'un exercice compte **1** pour une articulation très sollicitée et **½** pour une articulation sollicitée moins directement (salle et maison en entier, sans les performances partielles) ; chaque **activité confirmée** compte **3 séries** pour chacune de ses articulations (une fois même si deux de ses groupes mènent à la même) ; le **footing** compte **3 séries pour le genou** à partir de **15 min cumulées** dans la semaine (une fois par semaine) ; les autres cardios ne comptent pas.
- **Correspondance des exercices de la bibliothèque** (`EXERCISE_JOINTS`, par identifiant d'exercice, toutes ses variantes et prises ; validée par l'utilisateur le 19 novembre 2026, cas douteux compris) :
  - épaule 1, coude ½ : chest press, développés (couché barre et haltères, incliné, épaules machine, militaire haltères), pompes, tirage vertical ;
  - épaule 1 : pec deck, écartés (haltères, poulie), élévations latérales (haltères, machine) et frontales, oiseau, face pull, pull-over poulie ;
  - épaule 1, coude 1 : dips assistés, tractions assistées ;
  - épaule ½, coude ½ : tirages horizontaux (machine, poulie basse), rowings (barre, haltère) ;
  - coude 1, épaule ½ : curl biceps banc incliné, extension triceps haltère assis ;
  - coude 1 : les autres curls (haltères, barre droite, barre EZ, poulie corde, marteau, pupitre), extension triceps poulie, barre au front, kickback ;
  - genou 1 : presse à cuisses, leg extension, leg curl, curl ischios, squat kettlebell, hack squat, la chaise ;
  - aucune : mollets, abducteurs, adducteurs, shrugs, lombaires, abdominaux (crunchs, relevés de jambes, planche).
- **Exercice personnalisé** (ou de la bibliothèque sans correspondance) et **activité** : articulations **déduites de leurs groupes**, sans champ nouveau (choix de l'utilisateur) : pectoraux et épaules → épaule ; biceps et triceps → coude ; jambes, quadriceps, ischio-jambiers → genou ; dos, abdominaux, mollets, fessiers, adducteurs : aucune. Exercice : groupe principal 1, groupes secondaires ½. Badminton (jambes, épaules) : épaule et genou ; futsal : genou. Choix signalé à l'utilisateur, tableau validé d'abord : la roue abdominale (abdominaux) ne compte pour rien (épaule ½ proposé) et le tirage vertical à la machine personnalisé (dos ; épaules, biceps) compte épaule ½ et coude ½ (épaule 1 proposé).
- **Footing** : une machine de cardio dont le nom contient « footing », « jogging », « running » ou « course » (« Tapis - footing »), d'après son nom actuel dans les réglages, sinon celui du bloc (choix signalé à l'utilisateur ; aucune machine par défaut n'en est une).
- **Règle** : une articulation est en alerte quand ses séries de la **dernière semaine terminée** atteignent au moins **1,5 fois** la moyenne des **4 semaines précédentes** (semaines vides comprises) **et** la dépassent d'au moins **5 séries**, avec au moins **10 séries** (plancher). **Muette** tant qu'il n'y a pas 4 semaines terminées avant elle depuis la semaine de la première séance terminée. La semaine en cours n'entre jamais dans le calcul (l'alerte change le lundi à 0 h 00).
- **Un seul bandeau**, qui cite toutes les articulations en alerte, de la plus forte hausse (en séries) à la plus faible, puis épaule, coude, genou (choix signalé à l'utilisateur). **Texte court** (choix de l'utilisateur, pour que « Démarrer » reste à l'écran, §3.7) : une articulation, « Coude : 18 séries contre 11 d’habitude » ; plusieurs, « Épaule, Coude : forte hausse » ; moyenne arrondie à l'entier, séries avec une décimale au plus ; noms en gras. Le conseil (« Échauffe-toi bien et surveille les douleurs. ») est dans le bilan de la semaine et le mail (§19.7).
- **Bandeau** : la même forme que le bandeau jaune (§19.11), le même sur l'onglet Séance (sous le bandeau jaune, 8 px entre eux, sinon juste sous le récapitulatif) et dans Progrès : fond **lavande** `--joint-bg` (#c4b5fd), texte foncé `--joint-text` (#1e1036), contraste 9,6:1 (choix de l'utilisateur ; proche du violet du dos, #c79bff, signalé), coins arrondis, à gauche un **cercle avec un point d'exclamation** (18 px, décoratif ; pas le triangle du bandeau jaune), 15 px (13 px sous 340 px de large), à droite la **croix** (48 × 48 px) « Ignorer l’alerte : Coude ». **Pas de lien** : aucun écran par articulation (choix signalé à l'utilisateur).
- **Pastille** sur l'onglet Progrès tant qu'une alerte est affichée (§3.4) ; une seule pastille avec les autres signalements.
- **La croix** : pour chaque articulation citée, l'appareil note le lundi de la dernière semaine terminée (méta `jointAlertsIgnored`, mémorisée sur l'appareil seulement, pas dans la sauvegarde) ; masquée jusqu'au **lundi suivant à 0 h 00** ; elle ne revient que si la nouvelle semaine terminée est encore en hausse (par rapport à ses 4 semaines précédentes). Le bilan de la semaine garde la ligne, même ignorée.
- **Export pour le coach** (§19.13) : la règle, et les signaux des trois articulations ; depuis la version 1.55.0, les poids de chaque exercice dans sa bibliothèque.
- Calcul pur (`jointSets`, `jointFigures`, `jointAlertCandidates`, `jointAlerts`, `jointBanner`, `jointReportText`, `ignoreJointAlerts`, `src/analysis/jointAlerts.ts`), refait à l'affichage, jamais stocké ; affichage `JointAlerts` (`src/ui/JointAlerts.tsx`). Aucun effet sur le moteur, le récapitulatif ni la sauvegarde (format `schemaVersion` 7 inchangé).
- **Données de test** : `src/analysis/__tests__/articulations-simulation.ts` (jamais chargée par l'application, vérifié par le test 320) : du 12 octobre au 16 novembre 2026, épaule, coude et genou à 6 séries par semaine (12, 12, 6 avec la base complète), quatre exercices de plus pour le coude la semaine du 9 novembre.
- **Vraies données (sauvegarde du 17/11)** : séries par semaine, épaule / coude / genou : 30 / 28,5 / 6 (12 oct.), 16,5 / 16,5 / 6 (19 oct.), 24 / 22 / 3 (26 oct.), 15,5 / 16 / 9 (2 nov.), 21 / 20 / 6 (9 nov.) ; muette jusqu'au lundi 9 novembre ; le lundi 16, aucune alerte (épaule 21 contre 21,5, coude 20 contre 20,75, genou 6 contre 6) ; footing de 5 min le 10 nov., sous les 15 min ; aucune ligne dans les bilans de la semaine (test dans `perso/`).

### 19.15. Sous-groupes musculaires (précision validée, version 1.54.0)

But : voir quelle partie de chaque groupe a été travaillée, seulement dans Progrès › Par groupe musculaire (§19.10), dans les bilans de la semaine et du mois (§19.7) et dans l'export pour le coach (§19.13) ; rien sur l'accueil ni dans le récapitulatif.

- **Sous-groupes** (`SUB_GROUPS`, dans cet ordre ; libellé des barres, libellé court du texte) :
  - pectoraux : haut, milieu, bas ;
  - dos : largeur (tirages verticaux), épaisseur (tirages horizontaux), lombaires ;
  - épaules : avant, côté, arrière ;
  - biceps : longue portion (« longue »), courte portion (« courte »), brachial / avant-bras (« brachial ») ;
  - triceps : longue portion (« longue »), portion latérale (« latérale »), portion médiale (« médiale ») ;
  - jambes : quadriceps, ischio-jambiers, fessiers, adducteurs, mollets ;
  - abdominaux : grand droit, obliques, transverse (gainage).
- **Comptage** : chaque série enregistrée d'un exercice compte **1** pour un sous-groupe visé, **½** pour un sous-groupe sollicité moins directement ; **salle et maison pareil** (comme le récapitulatif) ; ni activités ni cardio (ils ne disent rien des sous-groupes ; leurs séries restent dans le total du groupe seulement) ; performances partielles ignorées ; séances terminées, dans la période de leur début ; tout l'historique. Les sous-groupes se comptent **indépendamment** : leur somme ne redonne pas les séries du groupe (une **répartition**, pas une décomposition exacte, choix de l'utilisateur).
- **Correspondance de la bibliothèque** (`EXERCISE_SUB_GROUPS`, par identifiant d'exercice, toutes ses variantes et prises, sauf celles de `VARIANT_SUB_GROUPS`, par identifiant de variante, version 1.68.2 ; validée par l'utilisateur le 19 novembre 2026) :
  - pectoraux : développé incliné (barre, haltères) : haut 1 ; chest press, développés couchés (barre, haltères), pompes (classiques, genoux), pec deck, écarté couché haltères : milieu 1 ; pompes mains surélevées : bas 1 (version 1.68.2, seule variante à part de son exercice, `VARIANT_SUB_GROUPS`) ; écarté à la poulie : bas 1 (vis-à-vis aux poulies hautes, de haut en bas : choix signalé) ;
  - dos : tirage vertical (3 prises), tractions assistées, pull-over poulie : largeur 1 ; tirages horizontaux (machine, poulie basse), rowing barre : épaisseur 1 ; rowing haltère : largeur ½ et épaisseur ½ ; shrugs : épaisseur 1 ; lombaires au banc : lombaires 1 ;
  - épaules : développé épaules machine, développé militaire haltères : avant 1, côté ½ ; élévations latérales (haltères, machine) : côté 1 ; élévations frontales : avant 1 ; oiseau (machine, haltères), face pull : arrière 1 ;
  - biceps : curl banc incliné (70°) : longue 1 ; curl pupitre : courte 1 ; curl poulie corde, curl marteau : brachial 1, longue ½ ; curls barre droite, barre EZ, haltères : longue ½, courte ½ ;
  - triceps : extension haltère assis (au-dessus de la tête) : longue 1 ; extension poulie (corde, barre) : latérale 1, médiale ½ ; barre au front, kickback : longue ½, latérale ½ ; dips assistés (groupes de la bibliothèque, triceps en principal) : latérale ½, médiale ½ ;
  - jambes : presse à cuisses, hack squat : quadriceps 1, fessiers ½ ; squat kettlebell : quadriceps 1, fessiers ½, adducteurs ½ ; leg extension, la chaise : quadriceps 1 ; leg curl, curl ischios : ischio-jambiers 1 ; abducteurs : fessiers 1 ; adducteurs : adducteurs 1 ; mollets (debout, assis) : mollets 1 ;
  - abdominaux : crunch au sol, crunch machine, relevés de jambes : grand droit 1 ; crunch oblique touche talons : obliques 1 ; planche : transverse 1, grand droit ½.
- **Groupes secondaires (règle acceptée par l'utilisateur, 19 novembre 2026)** : un groupe secondaire de l'exercice donne **½ à un seul sous-groupe**, celui que le mouvement sollicite : triceps des développés, du chest press et des pompes : portion latérale ; épaules des développés, du chest press, des pompes et des dips : avant (validé) ; biceps des tirages, tractions et rowings : brachial ; pectoraux des dips : bas (validé) ; dos de l'oiseau et du face pull : épaisseur ; abdominaux de la chaise : transverse. **Exceptions validées** : les tirages horizontaux (machine, poulie basse) et les rowings comptent aussi l'**arrière d'épaule ½**, bien que les épaules ne soient pas leur groupe ; les dips comptent l'épaule avant ½ alors que la bibliothèque n'a que les pectoraux en secondaire (l'utilisateur y a ajouté les épaules).
- **Groupes d'un exercice de la bibliothèque changés : la correspondance suit les groupes choisis (règle générale validée le 26 novembre 2026, version 1.59.0)**, en gardant les poids du code (`followGroups`, `src/analysis/subGroups.ts`) ; tant que les groupes sont ceux de la bibliothèque, rien ne change :
  - **nouveau groupe principal** : son sous-groupe le plus fort dans le code passe à **1** (les autres de ce groupe gardent leur poids) ; sans aucun poids dans le code, la déduction (mots-clés, sinon répartition égale) ;
  - **ancien groupe principal devenu secondaire** : **un seul sous-groupe**, son plus fort dans le code (à égalité, le premier dans l'ordre), à **½** ;
  - **groupe secondaire gardé** : ses poids du code ; **groupe ajouté** en secondaire : la déduction à ½ (mots-clés du nom, sinon la règle des groupes secondaires) ;
  - **groupe retiré** : ses sous-groupes enlevés, sauf les **exceptions validées** (groupe absent de la bibliothèque : l'arrière d'épaule des tirages horizontaux et des rowings, l'épaule avant des dips), toujours gardées ;
  - les cinq exercices personnalisés de l'utilisateur gardent leur correspondance exacte ; les articulations (§19.14) restent par identifiant, inchangées.
  - **Dips** (le cas de l'utilisateur, faits buste penché) : pectoraux en principal, triceps en secondaire (épaules ou non) → **pectoraux bas 1, triceps latérale ½, épaule avant ½** ; articulations épaule 1, coude 1. Version 1.58.0 : un cas particulier codé pour les dips seuls (`EXERCISE_SUB_GROUPS_BY_PRIMARY`), remplacé par la règle ; avant la version 1.58.0, la correspondance du code restait figée, quels que soient les groupes choisis.
  - Sauvegarde du 19/11 : seuls les dips ont des groupes changés (triceps en principal, pectoraux et épaules en secondaire) ; résultat inchangé (épaules : exception gardée).
- **Exercices personnalisés de l'utilisateur** (correspondance exacte, dans le code, demandée par l'utilisateur ; aucun champ à remplir, sauvegarde inchangée) : « Écarté latéral poulie » : côté 1 ; « Lat pulldown machine » : largeur 1 ; « Curl bras barre EZ prise inversée » : brachial 1 ; « Curl goblet » : longue ½, courte ½ ; « Roue abdominale » : grand droit 1, transverse ½.
- **Futurs exercices personnalisés** (ou de la bibliothèque sans correspondance) : **déduction automatique**, jamais « non précisé » (`deduceSubGroups`, d'après le nom de l'exercice et de sa variante, minuscules, sans accents) :
  - groupe principal : les **mots-clés** de son groupe (`KEYWORDS`), règles dans l'ordre, chaque règle trouvée donne ses poids et retire ses mots du nom ; une règle générique (« curl » seul : longue ½, courte ½ ; « extension », « poulie » : latérale 1, médiale ½ ; « couché », « écarté », « pompes » : milieu 1) seulement si aucune autre ; « mollet » et « oblique » arrêtent les autres règles du groupe (« Mollets à la presse » : pas les quadriceps ; « Crunch oblique » : pas le grand droit). Principaux mots-clés : épaules : « oiseau », « face pull », « arrière », « reverse » → arrière ; « latéral » → côté ; « frontal », « avant » → avant ; « développé », « press », « militaire », « Arnold » → avant 1, côté ½ ; pectoraux : « de haut en bas » → bas, « de bas en haut » → haut, « incliné », « haut » → haut, « décliné », « bas », « dips » → bas ; dos : « lombaire », « hyperextension » → lombaires ; « rowing haltère » → largeur ½, épaisseur ½ ; « pulldown », « vertical », « traction », « pull-over » → largeur ; « rowing », « row », « horizontal », « tirage poitrine », « shrug » → épaisseur ; biceps : « marteau », « inversé », « corde », « Zottman » → brachial ; « pupitre », « Larry Scott », « concentration », « spider » → courte ; « incliné », « drag » → longue ; triceps : « au-dessus de la tête », « overhead », « nuque », « assis » → longue ; « barre au front », « skull crusher », « kickback » → longue ½, latérale ½ ; « dips », « banc » → latérale ½, médiale ½ ; jambes : « mollet », « calf » → mollets ; « adducteur », « sumo » → adducteurs ; « abducteur », « fessier », « hip thrust » → fessiers ; « ischio », « leg curl », « jambes tendues » → ischio-jambiers ; « quadriceps », « squat », « presse », « leg press », « fentes », « hack », « chaise » → quadriceps ; abdominaux : « oblique », « russian twist », « touche talons », « latéral » → obliques ; « roue », « ab wheel » → grand droit 1, transverse ½ ; « gainage », « planche », « plank » → transverse 1, grand droit ½ ; « crunch », « relevé », « sit-up » → grand droit ;
  - sans mot-clé : les **groupes de l'exercice** (un sous-groupe des jambes en groupe principal : 1, en secondaire : ½ ; groupe principal « jambes » avec des sous-groupes en secondaire : 1 chacun, comme la bibliothèque) ;
  - en dernier recours : **répartition égale** entre les sous-groupes du groupe principal (épaules : ⅓ chacun) ;
  - chaque groupe secondaire : ses mots-clés à ½ (« Développé décliné » : épaule avant ½, côté ¼), sinon ½ au sous-groupe de la règle des groupes secondaires (pectoraux : bas ; dos : épaisseur ; jambes : quadriceps) ; un sous-groupe des jambes déclaré en secondaire (ischio-jambiers, fessiers…) : ½ à lui-même (version 1.56.0 : avant, ramené à « jambes », il comptait en quadriceps ; « Soulevé de terre » avec ischios et fessiers en secondaire : ischio-jambiers ½, fessiers ½).
- **Affichage** : Par groupe musculaire (§19.10) : barres des 4 dernières semaines terminées ; bilans de la semaine et du mois (§19.7) : section repliable, groupes travaillés seuls, liste indentée ; une ligne par groupe dans le mail ; export pour le coach (§19.13), avec, depuis la version 1.55.0, les poids de chaque exercice dans sa bibliothèque.
- **Cas douteux acceptés par l'utilisateur (19 novembre 2026)**, tels qu'ils sont : écarté poulie en bas 1 (le sens dépend du réglage des poulies) ; biceps secondaire des tirages en brachial (prise pronation ou neutre ; une prise en supination solliciterait plutôt la longue et la courte portion) ; shrugs en épaisseur (trapèzes) ; toutes les prises d'un tirage vertical en largeur ; épaule avant ½ des dips (exception ci-dessus) ; « Lat pulldown machine » de l'utilisateur en largeur seule, sans les groupes secondaires de sa fiche (épaules, biceps) ; triceps secondaire des développés en portion latérale ; abdominaux de la chaise en transverse.
- Calcul pur (`subGroupWeights`, `deduceSubGroups`, `subGroupSets`, `recentSubGroups`, `subGroupLine`, `src/analysis/subGroups.ts`), refait à l'affichage, jamais stocké ; aucun effet sur le moteur, le récapitulatif, les alertes ni la sauvegarde (format `schemaVersion` 7 inchangé, `src/transfer/backup.ts` non modifié).
- **Vraies données (export du 19/11)** : les 39 exercices-variantes présents dans une séance ont tous leur correspondance (aucun déduit). 4 dernières semaines terminées (du 19 oct. au 15 nov.) : pectoraux haut 0, milieu 32, bas 4,5 ; dos largeur 6, épaisseur 12, lombaires 0 ; épaules avant 20,5, côté 15, arrière 6 ; biceps longue 12,5, courte 6,5, brachial 24 ; triceps longue 6, latérale 22,5, médiale 7 ; jambes quadriceps 15, ischio-jambiers 6, fessiers 7,5, adducteurs 10,5, mollets 3 ; abdominaux grand droit 12, obliques 6, transverse 11 (test dans `perso/`).

## 20. Suivi corporel simplifié : « Mon poids »

- Rubrique indépendante des entraînements, dans l'onglet Progrès : une pesée s'y enregistre directement (« Enregistrer la pesée », dernière pesée rappelée), l'écran « Mon poids » garde l'historique, les corrections et le graphique.
- Taille enregistrée une seule fois dans les réglages.
- Saisie du poids avec la date (préremplie à aujourd'hui), en une action. Bouton « Enregistrer la pesée » partout : dans Progrès comme dans « Mon poids » (version 1.57.0 : « Enregistrer » dans « Mon poids »). Date et poids côte à côte dès 360 px, la date plus large (10 em et 6 em ; l'un sous l'autre à 320 px ou avec le texte agrandi) : avant, deux colonnes de 9 em s'empilaient à 360 px, et le lundi, sous le bandeau du bilan, « Enregistrer la pesée » passait sous la barre d'onglets (test 230 à 360 × 800 px).
- Historique des pesées (une simple liste dans un seul cadre neutre, une ligne par pesée, §3.1) et graphique simple de l'évolution. Lignes séparées d'un filet avec 8 px de chaque côté : deux « Corriger » (48 px) restent à plus de 8 px l'un de l'autre, même quand une date longue fait passer le poids et « Corriger » sous la date (version 1.21.1). Version 1.21.2 : date courte (« 22 sept. 2026 »), poids en gras, « Corriger » en 15 px, écarts de 8 px : chaque pesée tient sur une ligne à 412 et 360 px, et à 360 px avec le texte à 115 % sauf les mois qui ne s'abrègent pas (« 25 août 2026 », 7 px de trop avec la police des tests) ; si la place manque, poids et « Corriger » passent sous la date. Sous le formulaire, « Taille : 178 cm · modifier dans les réglages » : quand le lien passe à la ligne, le « · » n'est pas affiché (jamais isolé en fin de ligne).
- Périodes de consultation : 1 mois, 3 mois, 6 mois et 1 an, selon les données disponibles.
- Correction ou suppression d'une mesure.
- Taille et historique des pesées inclus dans la sauvegarde et l'export JSON.
- Aucune pesée, mensuration ni saisie régulière imposée.
- Pas de calculs complexes, de scores corporels ou d'analyses automatiques superflues.

**Précisions validées :**

- Une seule pesée par date : une nouvelle saisie à la même date remplace la précédente.
- Poids accepté entre 20 et 350 kg, taille entre 80 et 250 cm, pas de date dans le futur.
- Import : en cas de conflit (même date, autre poids ; taille différente), la valeur de l'appareil est conservée et l'écart signalé. Les pesées sont importées après les séances, dans leur base séparée : si cette étape échoue, les séances restent importées et l'échec est signalé.

### Isolation et fiabilité

- Le suivi corporel est un module indépendant du système d'entraînement, stocké dans un espace séparé d'IndexedDB.
- Il ne modifie ni les séances, ni l'historique sportif, ni le moteur de progression, ni les recommandations.
- Une erreur de saisie, un problème de graphique ou une donnée corporelle invalide ne doit jamais empêcher de démarrer, poursuivre, enregistrer ou consulter une séance.
- L'absence de données corporelles n'a aucune conséquence sur les autres fonctionnalités.
- Des tests de non-régression vérifient que les fonctionnalités sportives continuent de fonctionner (§15).

## 21. Hébergement sur GitHub Pages

L'application est déployée sur **GitHub Pages**, ce qui fournit le HTTPS nécessaire à l'installation de la PWA sur smartphone.

- Dépôt : `MyFitApp` (public, compte `nicKLas-317`), remote SSH `git@github.com:nicKLas-317/MyFitApp.git`. Adresse finale : https://nicklas-317.github.io/MyFitApp/. `base` de Vite : `/MyFitApp/` (majuscules exactes).
- **Publication (précision validée)** : pour les ajouts et corrections normaux, pousser directement après une vérification propre (§22). La validation explicite de l'utilisateur reste obligatoire avant toute réécriture d'historique et tout push forcé.
- Configurer le manifeste (`start_url`, `scope`) et le service worker pour ce chemin.
- Utiliser un routage compatible avec un hébergement statique (routage par hash, ou fallback `404.html`), pour qu'un rechargement sur une page interne ne donne pas d'erreur.
- Workflow GitHub Actions (`.github/workflows/deploy.yml`, machine `ubuntu-24.04`, épinglée) : à chaque push sur `main`, il installe les dépendances, lance la compilation TypeScript, les tests unitaires et les tests de bout en bout (format smartphone, à l'heure de Paris), construit l'application et la publie sur GitHub Pages. Le déploiement ne se fait pas si un test échoue.
- Lors d'une mise à jour, le service worker doit proposer de recharger la nouvelle version sans jamais effacer les données locales.
- Documenter dans le `README` : lancement local, tests, déploiement, et procédure d'installation sur téléphone.
- Licence du code : aucune pour l'instant (tous droits réservés), choix de l'utilisateur. Les illustrations gardent leur licence, CC BY-SA 3.0 ou 4.0 selon leur source (§4.0.1, `docs/illustrations.md`).

Les données restent uniquement sur l'appareil : GitHub Pages ne sert que les fichiers de l'application.

## 22. Données personnelles et identité git

Le dépôt est public : il ne contient ni données personnelles réelles, ni trace de l'identité professionnelle de l'utilisateur.

- **Données réelles** (séances, pesées, sauvegardes, fichiers d'origine) : uniquement dans `perso/`, ignoré par git. Elles ont été retirées de tout l'historique git. Les tests utilisent les copies anonymisées de `docs/exemples/` (§11.11 F). Toute nouvelle donnée réelle fournie va dans `perso/`, jamais dans le dépôt ni dans les tests. Une sauvegarde exportée par l'appli (`myfitapp-sauvegarde-*.json`) est ignorée par git où qu'elle soit (règle de `.gitignore`, 10 novembre 2026) ; déposée ailleurs (à la racine après un téléchargement), elle est rangée dans `perso/` sans être modifiée, et `perso/verifier-historique.sh` la signale (section 9 : chemin ayant existé dans l'historique, fichier suivi, contenu d'une sauvegarde de `perso/` présent dans la base git même orphelin, sauvegarde hors de `perso/`, règle absente). Un export pour le coach (`myfitapp-coach-*.json` en version 1.46.0, `myfitapp-coach-*.txt` depuis la version 1.47.1, §19.13), qui contient les mêmes données, est ignoré par git de la même façon (deux règles de `.gitignore`, `.json` et `.txt`), rangé lui aussi dans `perso/`, et le script le contrôle avec les mêmes vérifications, pour chacune des deux extensions (section 10, 12 novembre 2026).
- **Identité git** : configurée localement pour ce dépôt (`git config` sans `--global`) : `user.name` « Nicolas Senentz », `user.email` « nsenentz@hotmail.fr ». Tous les commits, auteur et committer, portent cette identité ; aucune adresse ni identité professionnelle ne doit apparaître dans l’historique, les messages ou les fichiers.
- **Vérification avant tout push** : `perso/verifier-historique.sh` (hors dépôt, puisqu'il contient les empreintes des données réelles) contrôle le contenu de tous les commits, les chemins, les messages, les objets orphelins et les identités ; `git log --all --format='%an <%ae> | %cn <%ce>' | sort -u` doit n'afficher que l'identité ci-dessus.
- **Script bloquant (précision validée)** : si le script signale quelque chose, on ne le contourne jamais en masquant la donnée (adresse découpée, assemblée, encodée…). Soit on ajuste sa liste blanche de façon explicite (règle commentée dans le script), soit on demande à l'utilisateur. Sa liste blanche d'adresses e-mail contient l'identité git, les adresses techniques et les domaines réservés aux exemples (`example.com`, `example.org`, `example.net`, RFC 2606) : une adresse de test s'écrit en clair dans l'un de ces domaines.
- **Captures d'écran (précision validée)** : toutes les captures préparées pour l'utilisateur sont rangées dans `perso/captures/`, jamais à la racine du dépôt ni dans un dossier suivi, et jamais dans `test-results/` : Playwright vide ce dossier à chaque lancement des tests de bout en bout (version 1.28.0).
- **Filet de sécurité local** : ne jamais vider les reflogs (`git reflog expire`) ni lancer de nettoyage (`git gc --prune`, `git prune`…) sans demande explicite de l'utilisateur.

## Résultat attendu

Une application personnelle de musculation simple, fiable et rapide, qui :

- Mémorise mes performances.
- Me permet de saisir mes séances en quelques secondes.
- Retrouve les exercices aussi bien par leur nom que par leur groupe musculaire.
- Importe mon historique existant à partir de JSON ou de notes copiées-collées.
- Interprète les symboles de ressenti selon des règles explicites.
- Recommande automatiquement la prochaine cible, et une baisse de charge seulement après quatre séances rouges consécutives.
- Respecte strictement la règle des deux séances vertes consécutives.
- Préserve les données, fonctionne hors ligne et s'installe depuis GitHub Pages.

**Aucune progression ne doit être déclenchée prématurément par une seule bonne séance. La fiabilité du moteur, la conservation de l'historique et la simplicité d'utilisation priment sur le nombre de fonctionnalités.**
