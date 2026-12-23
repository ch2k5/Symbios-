export type Role = 'owner' | 'collector' | 'supervisor' | 'decision_maker' | 'administrator'
export type Waste = 'oil' | 'oily_water'
export type Readiness = 'urgent' | 'ready' | 'soon' | 'not_ready'
export type Quality = { level: 'likely_good' | 'to_check' | 'likely_mixed' | 'not_enough'; reasons: string[] } | null

export type User = {
  id: number
  name: string
  role: Role
  language: 'fr' | 'ar'
  phone: string | null
  email: string
  site_id: number | null
  /** collectors who signed up with their own truck; null for accounts made by the employer */
  licence_plate?: string | null
  review?: 'awaiting' | 'accepted' | 'rejected' | null
  review_reason?: string | null
}
export type Config = {
  demo: boolean
  area: { south: number; north: number; west: number; east: number }
  communes: Record<string, [number, number]>
}
export type Hours = Record<string, [string, string]>
export type SiteBrief = { id: number; name: string; type: string; commune: string; lat: number; lng: number }
export type Site = SiteBrief & {
  type_other: string
  contact_phone: string
  hours: Hours
  litres_per_service: number
  services_per_day: number | null
  status: 'awaiting' | 'verified' | 'rejected' | 'closed'
  status_reason: string
  created_at: string
  wastes: { waste_type: Waste; capacity: number }[]
}
export type Stock = {
  waste_type: Waste
  capacity: number
  litres: number
  share: number
  readiness: Readiness
  confidence: 'high' | 'medium' | 'low'
  method: string
  collections: number
  last_data: string | null
  /** 80 % range of the expected litres (10th to 90th percentile); null when no model gives one */
  low: number | null
  high: number | null
  /** the high end of the range reaches the capacity */
  overflow_risk: boolean
  /** what the estimate rests on: pickup history, or the typical value for the kind of workshop */
  basis: { from: 'history' | 'starting_estimate' | string; pickups_used: number; rate: number } | null
}
export type RequestStatus = 'submitted' | 'planned' | 'on_the_way' | 'collected' | 'not_collected' | 'cancelled'
export type Req = {
  id: number
  site: SiteBrief
  waste_type: Waste
  litres: number
  mixing: string[]
  note: string
  status: RequestStatus
  reason: string
  history: { status: RequestStatus; at: string; reason: string }[]
  created_at: string
  changed_at: string
  waiting_days: number
  overdue: boolean
  planned_day: string | null
  collection_id: number | null
  quality: Quality
}
export type Answer = 'awaiting' | 'confirmed' | 'disputed' | 'no_response' | 'resolved'
export type CollectionRow = {
  id: number
  reference: string
  waste_type: Waste
  litres: number
  event_at: string
  site: SiteBrief
  vehicle: string
  collector_ref: string
  collector?: { id: number; name: string }
  quality: Quality
  answer: Answer
  dropped: boolean
  delivered_litres: number | null
}
export type CorrectionRow = { old: number; new: number; reason: string; at: string; by: Role }
export type Receipt = CollectionRow & {
  observation: string
  emptied: boolean
  answer_until: string
  answer_litres: number | null
  answer_comment: string
  corrections: CorrectionRow[]
}
export type Reason = { code: string; days?: number; percent?: number }
export type StopStatus = 'pending' | 'on_the_way' | 'collected' | 'missed'
export type Stop = {
  id: number
  order: number
  site: SiteBrief & { hours: Hours; contact_phone: string }
  planned_litres: number
  forecast_litres: number | null
  reasons: Reason[]
  warnings: string[]
  confirmed: boolean
  /** False: in a plan, other collectors may still take it. */
  locked: boolean
  eta_s: number
  status: StopStatus
  missed_reason: string
  comment: string
  done_at: string | null
  mixing: string[]
  note: string
  quality: Quality
  collection: { id: number; litres: number; reference: string } | null
}
export type Facility = {
  id: number
  name: string
  lat: number
  lng: number
  is_depot: boolean
  is_delivery: boolean
  waste_types: Waste[]
}
export type RouteStatus = 'draft' | 'published' | 'in_progress' | 'completed' | 'cancelled'
export type RouteBrief = {
  id: number
  day: string
  waste_type: Waste
  status: RouteStatus
  manual: boolean
  self_made: boolean
  collector: { id: number; name: string }
  vehicle: { id: number; registration: string; capacity: number; fuel_per_100km: number }
  planned_litres: number
  distance_m: number
  duration_s: number
  distance_source: 'road' | 'estimate'
  stops_total: number
  stops_collected: number
  stops_missed: number
  collected_litres: number
  version: number
}
export type LeftOut = SiteBriefLite & { litres: number; reason: string }
type SiteBriefLite = { site: number; name: string; commune: string; lat: number; lng: number }
export type Line = [number, number][]
export type Route = RouteBrief & {
  depot: Facility
  delivery: Facility
  stops: Stop[]
  left_out: LeftOut[]
  geometry: Line
  baseline: { method: string; distance_m: number; litres: number; order: number[]; geometry?: Line }
  published_at: string | null
  addable?: (SiteBrief & { litres: number; reasons: Reason[] })[]
}
export type LoadItem = {
  id: number
  reference: string
  site: string
  litres: number
  recorded: number
  waste_type: Waste
  event_at: string
  route_id: number
}
export type Day = {
  route: Route | null
  next: RouteBrief | null
  load: LoadItem[]
  loaded: number
  facilities: Facility[]
}
