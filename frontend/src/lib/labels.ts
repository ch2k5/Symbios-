/** French words for codes sent by the server. The same words are used everywhere. */
type Words = Record<string, string>

export const WASTE: Words = { oil: 'Huile usagée', oily_water: 'Eau huileuse' }
export const SITE_TYPE: Words = {
  oil_change: 'Vidange',
  mechanic: 'Mécanicien',
  service_station: 'Station-service',
  dealership: 'Concessionnaire',
  heavy_vehicle: 'Atelier poids lourds',
  fleet: 'Parc roulant',
  motorcycle: 'Atelier motos',
  agricultural: 'Machines agricoles',
  scrapyard: 'Casse automobile',
  body_shop: 'Tôlier',
  car_wash: 'Lavage',
  other: 'Autre',
}
export const REVIEW: Words = {
  awaiting: 'À examiner',
  accepted: 'Accepté',
  rejected: 'Refusé',
  staff: 'Compte employeur',
}
export const SITE_STATUS: Words = {
  awaiting: 'À vérifier',
  verified: 'Vérifié',
  rejected: 'Refusé',
  closed: 'Fermé',
}
export const REQUEST_STATUS: Words = {
  submitted: 'Envoyée',
  planned: 'Planifiée',
  on_the_way: 'Collecteur en route',
  collected: 'Collectée',
  not_collected: 'Non collectée',
  cancelled: 'Annulée',
}
export const ROUTE_STATUS: Words = {
  draft: 'Brouillon',
  published: 'Publiée',
  in_progress: 'En cours',
  completed: 'Terminée',
  cancelled: 'Annulée',
}
export const STOP_STATUS: Words = {
  pending: 'À faire',
  on_the_way: 'En route',
  collected: 'Collecté',
  missed: 'Non collecté',
}
export const READINESS: Words = { urgent: 'Urgent', ready: 'Prêt', soon: 'Bientôt', not_ready: 'Pas prêt' }
export const CONFIDENCE: Words = { high: 'Fiabilité haute', medium: 'Fiabilité moyenne', low: 'Fiabilité faible' }
export const METHOD: Words = {
  declared: 'Valeur typique ou déclarée',
  average: 'Moyenne des collectes passées',
  regression: 'Régression sur l’historique',
  boosting: 'Boosting sur l’activité quotidienne',
  bayes: 'Modèle bayésien appris des collectes',
}
export const BASIS: Words = {
  history: 'Appris de {n} collectes, environ {r} par jour',
  starting_estimate: 'Valeur de départ pour ce type d’atelier, environ {r} par jour',
}
export const ANSWER: Words = {
  awaiting: 'En attente de réponse',
  confirmed: 'Confirmé',
  disputed: 'Contesté',
  no_response: 'Sans réponse',
  resolved: 'Réglé',
}
export const QUALITY: Words = {
  likely_good: 'Probablement bonne',
  to_check: 'À contrôler',
  likely_mixed: 'Probablement mélangée',
  not_enough: 'Pas assez d’informations',
}
export const QUALITY_REASON: Words = {
  water_layer: 'Couche d’eau visible',
  milky: 'Aspect laiteux',
  sediment: 'Dépôt visible',
  observation: 'Observation du collecteur',
  earlier_mixed: 'Collecte précédente probablement mélangée',
  checks_clear: 'Contrôles visuels sans anomalie',
  no_checks: 'Aucun contrôle sur place',
  declared_not_mixed: 'Selon l’atelier : huile seule',
  declared_unknown: 'L’atelier ne sait pas',
  declared_water: 'Mélange déclaré : eau',
  declared_coolant: 'Mélange déclaré : liquide de refroidissement',
  declared_fuel: 'Mélange déclaré : carburant',
  declared_solvent: 'Mélange déclaré : solvant',
  declared_other: 'Mélange déclaré : autre',
}
export const CHECKS: Words = {
  water_layer: 'Couche d’eau visible ?',
  milky: 'Aspect laiteux ?',
  sediment: 'Dépôt visible ?',
}
export const MIXING: Words = {
  not_mixed: 'Huile seule, sans mélange',
  unknown: 'Je ne sais pas',
  water: 'Mélangée avec de l’eau',
  coolant: 'Liquide de refroidissement',
  fuel: 'Carburant',
  solvent: 'Solvant',
  other: 'Mélangée avec un autre liquide',
}
/** The categories a workshop chooses from. */
export const CATEGORIES = ['not_mixed', 'water', 'other', 'unknown'] as const
export const MISSED: Words = {
  closed: 'Fermé',
  absent: 'Responsable absent',
  no_oil: 'Pas d’huile',
  blocked: 'Accès bloqué',
  refused: 'Huile refusée',
  wrong_waste: 'Mauvais type de liquide',
  vehicle_full: 'Camion plein',
  other: 'Autre',
}
export const REQUEST_REASON: Words = { ...MISSED, route_cancelled: 'Tournée annulée' }
export const TRUCK_STATE: Words = {
  waiting: 'Pas encore parti',
  ready: 'Prêt à partir',
  on_the_way: 'En route',
  at_stop: 'Entre deux arrêts',
  late: 'En retard',
  completed: 'Terminé',
}
/** Why a request is high in a collector's list. */
export const WHY: Words = {
  waiting: 'Attend depuis longtemps',
  nearly_full: 'Cuve presque pleine',
  close: 'Tout près de vous',
  neighbours: 'D’autres demandes à côté',
  clean: 'Huile déclarée sans mélange',
  mixed: 'Huile probablement mélangée',
  colleague: 'Un collègue est mieux placé',
}
/** What the learned agent favours at the moment. */
export const FOCUS: Words = {
  full: 'les cuves presque pleines',
  wait: 'les demandes qui attendent',
  minute: 'les trajets courts',
  around: 'les demandes groupées',
  team: 'le partage entre collecteurs',
}
/** Why a request high in the list is not in the plan. */
export const SKIPPED: Words = {
  room: 'Plus de place dans le camion',
  detour: 'Le détour coûte plus que l’huile recueillie',
  closed: 'Fermé à l’heure d’arrivée',
  count: 'Au-delà du nombre de demandes choisi',
  limits: 'Pas assez de carburant ou de temps',
}
export const LEFT_OUT: Words = {
  capacity: 'Plus de place dans les camions',
  far_or_late: 'Détour trop long ou horaires trop courts',
  too_large: 'Volume supérieur au plus grand camion',
  closed_day: 'Fermé ce jour-là',
  hours: 'Horaires trop courts ce jour-là',
  already_planned: 'Déjà dans une tournée publiée',
  removed: 'Retiré par le superviseur',
}
export const WARNING: Words = {
  capacity: 'Dépasse la capacité du camion',
  hours: 'Arrivée après la fermeture',
  closed_day: 'Fermé ce jour-là',
}
export const ROLE: Words = {
  owner: 'Responsable d’atelier',
  collector: 'Collecteur',
  supervisor: 'Superviseur',
  decision_maker: 'Direction',
  administrator: 'Administrateur',
}
export const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']
/** Display order: the Algerian week starts on Sunday. */
export const WEEK = [6, 0, 1, 2, 3, 4, 5]

export const PROBLEM: Words = {
  unknown: 'L’opération a échoué. Réessayez.',
  invalid: 'Certaines informations ne sont pas valides.',
  forbidden: 'Votre rôle ne permet pas cette action.',
  not_found: 'Cet élément n’existe pas ou n’est plus accessible.',
  not_signed_in: 'Votre session a expiré. Reconnectez-vous.',
  too_many_attempts: 'Trop d’essais. Attendez un moment, puis demandez un nouveau code.',
  phone_invalid: 'Entrez un mobile algérien : 05, 06 ou 07, puis 8 chiffres.',
  sms_unavailable: 'L’envoi de SMS n’est pas encore raccordé. Contactez l’administrateur.',
  wait_before_resend: 'Un code vient d’être envoyé. Attendez 30 secondes avant d’en demander un autre.',
  code_expired: 'Ce code a expiré. Demandez un nouveau code.',
  code_wrong: 'Code incorrect. Il reste {left} essais.',
  suspended: 'Ce compte n’est pas actif. Contactez l’administrateur.',
  sign_in_failed: 'E-mail ou mot de passe incorrect.',
  no_demo_data: 'Les données de démonstration n’ont pas été créées sur le serveur.',
  required: 'Ce champ est obligatoire.',
  not_a_number: 'Entrez un nombre.',
  must_be_above: 'La valeur doit être supérieure à {value}.',
  too_low: 'La valeur minimale est {value}.',
  too_high: 'La valeur maximale est {value}.',
  too_long: 'Texte trop long : {value} caractères au maximum.',
  whole_number: 'Entrez un nombre entier.',
  choose_one: 'Choisissez une option.',
  name_short: 'Le nom doit avoir au moins 2 caractères.',
  outside_area: 'Ce point est en dehors de la zone de service.',
  hours_required: 'Choisissez au moins un jour d’ouverture.',
  hours_invalid: 'L’heure de fermeture doit être après l’ouverture.',
  waste_required: 'Choisissez au moins un type de liquide.',
  waste_has_request: 'Une demande est ouverte pour ce liquide. Annulez-la d’abord.',
  above_capacity: 'C’est plus que la capacité de {value} L. Corrigez la valeur ou la capacité de l’atelier.',
  site_exists: 'Votre atelier est déjà enregistré.',
  no_site: 'Enregistrez d’abord votre atelier.',
  site_not_active: 'Cet atelier ne peut pas envoyer de demande. Consultez la page Mon atelier.',
  confirm_above_capacity: 'C’est plus que la capacité déclarée de {value} L.',
  mixing_conflict: '« Pas de mélange » et « Je ne sais pas » ne se combinent pas avec un autre choix.',
  request_locked: 'Le collecteur est déjà en route : la demande ne peut plus être modifiée.',
  nothing_to_undo: 'Il n’y a pas de saisie récente à annuler.',
  answer_closed: 'Le délai de réponse est terminé.',
  already_taken: 'Un autre collecteur vient de prendre cette demande. Choisissez-en une autre.',
  kept_for_plan: 'Cette demande est la prochaine d’un autre collecteur. Attendez qu’il la prenne ou l’annule.',
  no_room: 'Il reste {value} L de place dans votre camion. Livrez d’abord ou choisissez une demande plus petite.',
  other_liquid: 'Votre camion transporte un autre liquide. Terminez et livrez d’abord.',
  no_free_vehicle: 'Tous les camions sont utilisés pour le moment.',
  plan_gone: 'Toutes les demandes de ce plan viennent d’être prises. Calculez un nouveau plan.',
  part_of_plan: 'Un plan se fait en entier. Annulez tout le plan pour rendre ses demandes.',
  above_largest_truck: 'Un camion transporte au maximum {value} L. Demandez moins, puis faites une autre demande après la collecte.',
  already_leaving: 'Vous êtes déjà en route vers cet atelier. Notez la collecte ou « Collecte impossible ».',
  route_not_started: 'Démarrez la tournée d’abord.',
  route_other_day: 'Cette tournée est prévue un autre jour.',
  route_running: 'Une autre tournée est déjà en cours.',
  route_changed: 'Cette tournée a changé. Actualisez la page.',
  empty_truck_first: 'Le camion contient encore du liquide. Enregistrez la livraison d’abord.',
  wrong_waste: 'Ce liquide n’est pas celui de la tournée. Ne le chargez pas.',
  plate_invalid: 'Immatriculation non reconnue. Écrivez les 10 ou 11 chiffres de la plaque, par exemple 01234 116 16.',
  plate_taken: 'Ce camion est déjà inscrit. Contactez le superviseur si c’est une erreur.',
  under_review: 'Votre compte collecteur attend la décision du superviseur.',
  handover_wrong: 'Code de remise incorrect. Il reste {left} essais. Demandez un nouveau code à l’atelier.',
  handover_expired: 'Ce code de remise a expiré ou est abîmé. Demandez à l’atelier d’afficher le nouveau.',
  handover_other_site: 'Ce code de remise appartient à un autre atelier.',
  handover_locked: 'Trop d’essais avec les chiffres. Scannez le code QR, ou enregistrez sans code.',
  site_inactive: 'Votre atelier n’est pas actif : aucun code de remise ne peut être affiché.',
  over_capacity: 'C’est plus que les {value} L restants dans le camion. Corrigez le volume ou livrez d’abord.',
  confirm_unusual: 'Le volume est très différent des {value} L demandés.',
  truck_empty: 'Le camion est vide.',
  facility_refuses: 'Ce centre n’accepte pas ce liquide.',
  partial_too_much: 'Une livraison partielle doit être inférieure aux {value} L à bord.',
  difference_comment: 'Écart de {value} L avec le chargement. Expliquez-le en quelques mots.',
  same_value: 'La nouvelle valeur est identique à l’ancienne.',
  correction_closed: 'Déjà livré : seul le superviseur peut corriger ce volume.',
  day_invalid: 'Date invalide.',
  day_range: 'Choisissez un jour entre aujourd’hui et dans 7 jours.',
  crew_required: 'Choisissez au moins un collecteur et un véhicule.',
  double_booking: '{collector} ou le véhicule {vehicle} a déjà une tournée ce jour-là.',
  no_delivery_place: 'Aucun centre actif n’accepte ce liquide.',
  no_feasible_route: 'Aucune tournée possible : {ready} atelier(s) visitable(s), {closed} fermé(s) ce jour-là.',
  newer_version: 'Cette tournée a été modifiée par quelqu’un d’autre. La dernière version est affichée.',
  route_locked: 'Cette tournée ne peut plus être modifiée.',
  route_empty: 'Ajoutez au moins un arrêt avant de publier.',
  over_vehicle_capacity: 'Le volume prévu dépasse la capacité de {value} L. Retirez un arrêt ou changez de véhicule.',
  site_already_planned: 'Un atelier est déjà dans une autre tournée publiée. Générez de nouveau.',
  site_not_available: 'Cet atelier n’est plus disponible pour ce jour.',
}
