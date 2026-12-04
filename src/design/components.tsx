import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AudioLines, Check, Download, ListMusic, MoreHorizontal, Music2, Play } from 'lucide-react'
import { liveQuery } from 'dexie'
import { db } from '../core/storage/db'
import { catalogLabels, type LocalTrack, type Playable } from '../core/audio/player'
import { maxCommonsDownload, type CommonsTrack } from '../core/providers/commons'
import { commonsLicenses, commonsSource, type CommonsCredit } from '../core/providers/commons-credit'

export function Brand() {
  return <span className="brand">
    <span className="brand-mark" aria-hidden="true"><AudioLines size={21} strokeWidth={2.5} /></span>
    <span>Acervo</span>
  </span>
}

export function Artwork({ track, className = '' }: { track?: Playable; className?: string }) {
  const [local, setLocal] = useState<{ id: string; url: string }>()
  const [failed, setFailed] = useState<string>()
  const localId = track?.source === 'local' ? track.id : undefined
  useEffect(() => {
    if (!localId) return
    let previous: string | undefined
    const subscription = liveQuery(() => db.artwork.get(localId)).subscribe({
      next(cover) {
        if (previous) URL.revokeObjectURL(previous)
        previous = cover ? URL.createObjectURL(cover.blob) : undefined
        setLocal(previous ? { id: localId, url: previous } : undefined)
      },
      error() { setLocal(undefined) },
    })
    return () => {
      subscription.unsubscribe()
      if (previous) URL.revokeObjectURL(previous)
    }
  }, [localId])
  const src = track?.source === 'audius' ? track.artwork : local?.id === localId ? local?.url : undefined
  return <span className={`artwork ${className}`} aria-hidden="true">
    {src && failed !== src ? <img src={src} alt="" onError={() => setFailed(src)} loading="lazy" referrerPolicy="no-referrer" /> : <Music2 strokeWidth={1.55} />}
  </span>
}

export function formatTime(seconds: number | undefined) {
  if (seconds === undefined || !Number.isFinite(seconds)) return '–:––'
  const minutes = Math.floor(Math.max(0, seconds) / 60)
  return minutes + ':' + String(Math.floor(Math.max(0, seconds) % 60)).padStart(2, '0')
}

export function formatBytes(bytes: number) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(bytes > 0 ? Math.floor(Math.log(bytes) / Math.log(1000)) : 0, units.length - 1)
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: index > 0 ? 1 : 0 }).format(bytes / (1000 ** index)) + ' ' + units[index]
}

export interface DownloadControls {
  saved: ReadonlyMap<number, LocalTrack>
  busy: boolean
  active?: { track: CommonsTrack; received: number }
  save: (track: CommonsTrack) => void
  cancel: () => void
}

export function DownloadProgress({ downloads }: { downloads: DownloadControls }) {
  if (!downloads.active) return null
  const { track, received } = downloads.active
  const finished = received === track.bytes
  return <section className="download-progress" aria-label="Download em andamento">
    <div className="inline-actions">
      <span><strong>{finished ? 'Salvando' : 'Baixando'} {track.title}</strong>
        <small>{formatBytes(received)} de {formatBytes(track.bytes)}</small></span>
      <button className="button secondary" onClick={downloads.cancel}>Cancelar</button>
    </div>
    <progress max={track.bytes} value={received} aria-label="Progresso do download" />
  </section>
}

export function Credit({ credit }: { credit: CommonsCredit }) {
  return <p className="source-note">
    <a href={commonsSource(credit.pageId)} target="_blank" rel="noreferrer">{credit.title}</a>
    {' · '}{credit.author}{' · '}
    <a href={commonsLicenses[credit.license]} target="_blank" rel="noreferrer">{credit.license}</a>
  </p>
}

export function DownloadButton({ track, downloads }: { track: CommonsTrack; downloads: DownloadControls }) {
  if (downloads.saved.has(track.credit.pageId)) return <span className="icon-button on" role="img" aria-label="No dispositivo" title="No dispositivo"><Check size={21} /></span>
  if (track.bytes > maxCommonsDownload) return <span className="track-copy"><span>Acima de 64 MiB</span></span>
  return <button className="icon-button download-button" disabled={downloads.busy} onClick={() => downloads.save(track)}
    aria-label={`Baixar ${track.title}`} title="Baixar para ouvir offline"><Download size={21} /></button>
}

export function TrackList({ tracks, active, onPlay, onMore, downloads }: {
  tracks: Playable[]
  active?: string
  onPlay: (track: Playable) => void
  onMore?: (track: Playable) => void
  downloads?: DownloadControls
}) {
  return <ul className="track-list">
    {tracks.map(track => (
      <li className={`track-row ${active === track.id ? 'is-current' : ''}`} key={track.id}>
        <button className="track-main" type="button" onClick={() => onPlay(track)} aria-label={`Reproduzir ${track.title}`}>
          <Artwork track={track} />
          <span className="track-copy"><strong>{track.title}</strong><span>{track.artist}{track.source !== 'local' ? ` · ${catalogLabels[track.source]}` : ''}</span></span>
          {(active === track.id || track.source === 'commons' && active === downloads?.saved.get(track.credit.pageId)?.id && !!active) &&
            <AudioLines size={17} className="track-playing-icon" aria-label="Faixa atual" />}
        </button>
        <span className="track-duration">{track.source === 'commons' ? track.extension.toUpperCase() : formatTime(track.duration)}</span>
        {track.source === 'commons' && downloads && <DownloadButton track={track} downloads={downloads} />}
        {track.source === 'local' && onMore && <button className="icon-button muted" onClick={() => onMore(track)} aria-label={`Opções de ${track.title}`}><MoreHorizontal size={23} /></button>}
      </li>
    ))}
  </ul>
}

export function Empty({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return <div className="empty-state">
    <span className="empty-icon" aria-hidden="true">{icon ?? <ListMusic size={29} strokeWidth={1.6} />}</span>
    <h2>{title}</h2>
    {children}
  </div>
}

export function Dialog({ title, children, close, className = '' }: { title: string; children: ReactNode; close: () => void; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    const element = dialog.current
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    element?.showModal()
    return () => {
      element?.close()
      if (previous?.isConnected) previous.focus()
    }
  }, [])
  return <dialog ref={dialog} aria-label={title} className={`dialog ${className}`}
    onCancel={event => { event.preventDefault(); closeRef.current() }}
    onClick={event => { if (event.target === event.currentTarget) closeRef.current() }}>
    <div className="dialog-content">{children}</div>
  </dialog>
}

export function CollectionTile({ title, subtitle, track, action }: {
  title: string; subtitle: string; track?: Playable; action: () => void
}) {
  return <button className="collection-tile" onClick={action}>
    <span className="collection-cover"><Artwork track={track} /><span className="collection-play" aria-hidden="true"><Play size={17} fill="currentColor" /></span></span>
    <strong>{title}</strong><span>{subtitle}</span>
  </button>
}
