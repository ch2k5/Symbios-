import { useQuery } from '@tanstack/react-query'
import { ScanLine } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { Button, Dialog, Field, Loaded, Notice } from '../ui/kit'
import { Screen } from './MobileApp'

type Ticket = { token: string; code: string; expires_in: number; window: number }

/** G-08: the owner shows this at the gate. A scan (or the six digits) confirms the collection at once. */
export function HandoverScreen() {
  const { t } = useI18n()
  const ticket = useQuery({
    queryKey: ['owner', 'handover'],
    queryFn: () => api<Ticket>('owner/handover'),
    // renew just after the server's window turns, so the code on screen is never the stale one
    refetchInterval: (q) => ((q.state.data?.expires_in ?? 60) + 1) * 1000,
    refetchIntervalInBackground: false,
  })
  return (
    <Screen title={t('Code de remise')} back>
      <Loaded query={ticket}>{(d) => <TicketPlate ticket={d} fetchedAt={ticket.dataUpdatedAt} />}</Loaded>
    </Screen>
  )
}

function TicketPlate({ ticket, fetchedAt }: { ticket: Ticket; fetchedAt: number }) {
  const { t } = useI18n()
  const [src, setSrc] = useState('')
  const [left, setLeft] = useState(ticket.expires_in)
  useEffect(() => {
    QRCode.toDataURL(ticket.token, { errorCorrectionLevel: 'M', margin: 2, width: 320, color: { dark: '#17171a', light: '#ffffff' } }).then(setSrc)
  }, [ticket.token])
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.round(ticket.expires_in - (Date.now() - fetchedAt) / 1000)))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [ticket, fetchedAt])
  return (
    <section className="stack plate handover">
      <p>{t('Montrez ce code au collecteur quand il prend votre liquide. Son scan confirme la collecte tout de suite.')}</p>
      {src && <img className="handover-qr" src={src} width={260} height={260} alt={t('Code QR de remise')} />}
      <div className="stack-tight">
        <p className="small muted">{t('Sans appareil photo, dictez ces chiffres :')}</p>
        <p className="hero-figure num handover-code" aria-live="polite">
          {ticket.code.slice(0, 3)} {ticket.code.slice(3)}
        </p>
      </div>
      <div className="handover-timer" aria-hidden>
        <span style={{ width: `${(left / ticket.window) * 100}%` }} />
      </div>
      <p className="small muted">{t('Nouveau code dans {n} s. Un code reste valable quelques minutes.', { n: left })}</p>
    </section>
  )
}

type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> }
type DetectorClass = new (options: { formats: string[] }) => Detector
const detectorClass = () => (globalThis as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector

/** C-03: the collector scans the owner's QR, or types the six digits. Optional: without it the owner answers later. */
export function HandoverField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error: unknown }) {
  const { t } = useI18n()
  const [scanning, setScanning] = useState(false)
  const scanned = value.startsWith('QATRA.')
  return (
    <section className="stack">
      <div>
        <h2>{t('Code de remise (facultatif)')}</h2>
        <p className="muted">{t('Scannez le code affiché sur le téléphone de l’atelier : la collecte est confirmée sans attendre sa réponse.')}</p>
      </div>
      {scanned ? (
        <Notice tone="good">
          <p>{t('Code scanné. Il sera vérifié à l’envoi.')}</p>
          <Button onClick={() => onChange('')}>{t('Effacer')}</Button>
        </Notice>
      ) : (
        <>
          <Button onClick={() => setScanning(true)}>
            <ScanLine size={20} aria-hidden /> {t('Scanner le code QR')}
          </Button>
          <Field
            label={t('Ou les 6 chiffres')}
            name="handover"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            maxLength={7}
            value={value}
            onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
            error={error}
          />
        </>
      )}
      <Dialog open={scanning} title={t('Scanner le code QR')} onClose={() => setScanning(false)}>
        {scanning && (
          <Scanner
            onCode={(code) => {
              onChange(code)
              setScanning(false)
            }}
          />
        )}
        <Button onClick={() => setScanning(false)}>{t('Fermer')}</Button>
      </Dialog>
    </section>
  )
}

function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const { t } = useI18n()
  const video = useRef<HTMLVideoElement>(null)
  const [problem, setProblem] = useState<string | null>(detectorClass() ? null : t('Ce navigateur ne sait pas lire les codes QR. Tapez les 6 chiffres.'))
  useEffect(() => {
    const Detector = detectorClass()
    if (!Detector) return
    let stream: MediaStream | null = null
    let timer = 0
    let stopped = false
    const detector = new Detector({ formats: ['qr_code'] })
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(async (s) => {
        stream = s
        if (stopped || !video.current) return
        video.current.srcObject = s
        await video.current.play()
        const look = async () => {
          if (stopped || !video.current) return
          const found = await detector.detect(video.current).catch(() => [])
          const hit = found.find((f) => f.rawValue.startsWith('QATRA.'))
          if (hit) return onCode(hit.rawValue)
          timer = window.setTimeout(look, 250)
        }
        look()
      })
      .catch(() => setProblem(t('L’appareil photo n’est pas accessible. Tapez les 6 chiffres.')))
    return () => {
      stopped = true
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [onCode, t])
  return problem ? <Notice tone="warn">{problem}</Notice> : <video ref={video} className="scanner" muted playsInline aria-label={t('Image de l’appareil photo')} />
}
