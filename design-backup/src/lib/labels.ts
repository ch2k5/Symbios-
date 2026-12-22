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
  not_mixed: 'Pas de mélange',
  unknown: 'Je ne sais pas',
  water: 'Eau',
  coolant: 'Liquide de refroidissement',
  fuel: 'Carburant',
  solvent: 'Solvant',
  other: 'Autre',
}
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
  route_not_started: 'Démarrez la tournée d’abord.',
  route_other_day: 'Cette tournée est prévue un autre jour.',
  route_running: 'Une autre tournée est déjà en cours.',
  route_changed: 'Cette tournée a changé. Actualisez la page.',
  empty_truck_first: 'Le camion contient encore du liquide. Enregistrez la livraison d’abord.',
  wrong_waste: 'Ce liquide n’est pas celui de la tournée. Ne le chargez pas.',
  over_capacity: 'C’est plus que les {value} L restants dans le camion. Corrigez le volume ou livrez d’abord.',
  confirm_unusual: 'Le volume est très différent des {value} L prévus.',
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
