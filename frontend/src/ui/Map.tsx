import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Line } from '../lib/types'

export type Pin = {
  id: string
  at: [number, number]
  kind: string
  text?: string
  label: string
  to?: string
}
export type Path = { id: string; line: Line; kind: 'optimised' | 'baseline' | 'other' }

const STYLE: Record<Path['kind'], L.PolylineOptions> = {
  optimised: { color: '#0b5563', weight: 5, opacity: 0.95 },
  baseline: { color: '#8e3b9e', weight: 4, opacity: 0.9, dashArray: '3 9' },
  other: { color: '#0b5563', weight: 4, opacity: 0.6 },
}

function escape(text: string) {
  const node = document.createElement('span')
  node.textContent = text
  return node.innerHTML
}

/** Every map has a matching list on the same page, so the map itself is one labelled image. */
export function MapView({
  pins,
  paths = [],
  label,
  onPick,
  picked,
}: {
  pins: Pin[]
  paths?: Path[]
  label: string
  onPick?: (lat: number, lng: number) => void
  picked?: [number, number] | null
}) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const fitted = useRef('')
  const navigate = useNavigate()
  const pick = useRef(onPick)
  useEffect(() => {
    pick.current = onPick
  })

  useEffect(() => {
    const m = L.map(box.current!, { scrollWheelZoom: false, zoomSnap: 0.5 }).setView([36.71, 3.15], 12)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(m)
    m.on('click', (e) => pick.current?.(e.latlng.lat, e.latlng.lng))
    layer.current = L.layerGroup().addTo(m)
    map.current = m
    const watch = new ResizeObserver(() => m.invalidateSize())
    watch.observe(box.current!)
    return () => {
      watch.disconnect()
      m.remove()
      map.current = null
      fitted.current = ''
    }
  }, [])

  useEffect(() => {
    const m = map.current
    const group = layer.current
    if (!m || !group) return
    group.clearLayers()
    for (const p of paths) if (p.line.length > 1) L.polyline(p.line, { ...STYLE[p.kind], interactive: false }).addTo(group)
    for (const p of pins) {
      const icon = L.divIcon({
        className: '',
        html: `<div class="pin ${p.kind}">${escape(p.text ?? '')}</div>`,
        iconSize: [26, 26],
      })
      const marker = L.marker(p.at, { icon, keyboard: false, title: p.label }).addTo(group)
      if (p.to) marker.on('click', () => navigate(p.to!))
    }
    if (picked) {
      const icon = L.divIcon({ className: '', html: '<div class="pin current"></div>', iconSize: [26, 26] })
      const marker = L.marker(picked, { icon, draggable: true }).addTo(group)
      marker.on('dragend', () => {
        const at = marker.getLatLng()
        pick.current?.(at.lat, at.lng)
      })
    }
    // Zoom to the content once per set of places, so the user's own zoom is kept afterwards.
    const all: [number, number][] = [...pins.map((p) => p.at), ...(picked && !pins.length ? [picked] : [])]
    const key = pins.map((p) => p.id).join()
    if (all.length && fitted.current !== (key || 'picked')) {
      fitted.current = key || 'picked'
      if (all.length === 1) m.setView(all[0], 14)
      else m.fitBounds(L.latLngBounds(all), { padding: [28, 28] })
    }
  }, [pins, paths, picked, navigate])

  return <div ref={box} dir="ltr" className="map" role="group" aria-label={label} />
}
