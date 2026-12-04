import { ChevronDown, ChevronUp, Film, Heart, ListMusic, LoaderCircle, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, X } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { player } from '../core/audio/player'
import { clipImage, matchTrackClip, type YouTubeClip } from '../core/providers/youtube'
import { toggleFavorite } from '../core/storage/library'
import { Artwork, Credit, Dialog, Empty, formatTime } from '../design/components'

function isActive(status: string) {
  return ['playing', 'buffering', 'loading'].includes(status)
}

export function MiniPlayer({ show }: { show: () => void }) {
  const state = useSyncExternalStore(player.subscribe, player.getState)
  if (!state.current) return null
  const track = state.current
  const playing = isActive(state.status)
  const progress = state.duration > 0 ? Math.min(1, state.position / state.duration) : 0
  return <aside className="mini-player" aria-label="Mini-player">
    <button className="mini-track" onClick={show} aria-label="Abrir Tocando agora">
      <Artwork track={track} /><span className="track-copy"><strong>{track.title}</strong><span>{state.error ?? track.artist}</span></span>
    </button>
    <button className="icon-button" onClick={player.toggle} aria-label={playing ? 'Pausar' : 'Reproduzir'}>
      {playing ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
    </button>
    <button className="icon-button next-button" onClick={() => player.next()} aria-label="Próxima faixa">
      <SkipForward size={20} fill="currentColor" />
    </button>
    <span className="mini-progress" aria-hidden="true"><span style={{ transform: `scaleX(${progress})` }} /></span>
  </aside>
}

export function PlayerDialog({ close, favoriteIds, notify, online, onOpenClip }: {
  close: () => void; favoriteIds: Set<string>; notify: (message: string) => void; online: boolean
  onOpenClip: (clip: YouTubeClip) => void
}) {
  const state = useSyncExternalStore(player.subscribe, player.getState)
  const [queueOpen, setQueueOpen] = useState(false)
  const { current: track, duration, position, repeat, shuffled, status } = state
  if (!track) return null
  const playing = isActive(status)
  const upcoming = state.order.slice(state.order.findIndex(item => item.id === track.id) + 1)
  const repeatLabels = { off: 'Repetição desligada', all: 'Repetir fila', one: 'Repetir faixa' }
  const favorite = favoriteIds.has(track.id)
  const clip = matchTrackClip(track.title, track.artist)
  return <Dialog title="Tocando agora" className="player-dialog" close={close}>
    <header className="player-header">
      <button className="icon-button" onClick={close} aria-label="Minimizar player"><ChevronDown size={26} /></button>
      <h2>{queueOpen ? 'Fila' : 'Tocando agora'}</h2>
      <button className={`icon-button ${queueOpen ? 'on' : ''}`} aria-label={queueOpen ? 'Voltar ao player' : 'Abrir fila'} aria-pressed={queueOpen} onClick={() => setQueueOpen(open => !open)}><ListMusic size={23} /></button>
    </header>
    {queueOpen ? <>
      <div className="queue-current"><Artwork track={track} /><span className="track-copy"><strong>{track.title}</strong><span>{track.artist}</span></span></div>
      <h3>A seguir</h3>
      {upcoming.length === 0 ? <Empty title="Nenhuma faixa na fila" /> : <ol className="track-list queue-list">
        {upcoming.map((entry, index) => <li className="track-row" key={entry.id}>
          <span className="track-main"><Artwork track={entry} /><span className="track-copy"><strong>{entry.title}</strong><span>{entry.artist}</span></span></span>
          <button className="icon-button" disabled={index === 0} onClick={() => player.moveUpcoming(entry.id, -1)} aria-label={`Mover ${entry.title} para cima`}><ChevronUp size={19} /></button>
          <button className="icon-button" disabled={index === upcoming.length - 1} onClick={() => player.moveUpcoming(entry.id, 1)} aria-label={`Mover ${entry.title} para baixo`}><ChevronDown size={19} /></button>
          <button className="icon-button" onClick={() => player.remove(entry.id)} aria-label={`Retirar ${entry.title} da fila`}><X size={18} /></button>
        </li>)}
      </ol>}
    </> : <>
      <Artwork track={track} className="player-cover" fallbackImage={online && clip ? clipImage(clip) : undefined} />
      <div className="player-info"><span className="track-copy"><strong>{track.title}</strong><span>{track.artist}</span></span>
        <button className={`icon-button ${favorite ? 'on' : ''}`} aria-pressed={favorite}
          aria-label={favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
          onClick={() => void toggleFavorite(track.id).catch(() => notify('Não foi possível atualizar o favorito.'))}><Heart size={23} fill={favorite ? 'currentColor' : 'none'} /></button>
      </div>
      {track.credit && <Credit credit={track.credit} />}
      {state.error && <p role="alert" className="message">{state.error}</p>}
      {status === 'buffering' && <p role="status" className="muted buffering"><LoaderCircle size={16} /> Carregando áudio…</p>}
      <div className="player-slider">
        <input type="range" min={0} max={duration || 1} value={Math.min(position, duration)} step={0.1} disabled={!duration}
          onChange={event => player.seek(event.currentTarget.valueAsNumber)}
          aria-label="Posição da faixa" aria-valuetext={formatTime(position)} />
        <div><span>{formatTime(position)}</span><span>{formatTime(duration || undefined)}</span></div>
      </div>
      {clip && online && <button className="button secondary player-clip-button" onClick={() => onOpenClip(clip)}><Film size={17} /> Ver clipe</button>}
      <div className="player-controls">
        <button className={`icon-button ${shuffled ? 'on' : ''}`} onClick={player.toggleShuffle} aria-pressed={shuffled} aria-label="Aleatório"><Shuffle size={20} /></button>
        <button className="icon-button" onClick={player.previous} aria-label="Faixa anterior"><SkipBack fill="currentColor" size={25} /></button>
        <button className="round-play" onClick={player.toggle} aria-label={playing ? 'Pausar' : 'Reproduzir'}>{playing ? <Pause fill="currentColor" size={28} /> : <Play fill="currentColor" size={28} />}</button>
        <button className="icon-button" onClick={() => player.next()} aria-label="Próxima faixa"><SkipForward fill="currentColor" size={25} /></button>
        <button className={`icon-button ${repeat !== 'off' ? 'on' : ''}`} onClick={player.cycleRepeat} aria-label={repeatLabels[repeat]} aria-pressed={repeat !== 'off'}>
          {repeat === 'one' ? <Repeat1 size={21} /> : <Repeat size={21} />}
        </button>
      </div>
    </>}
  </Dialog>
}
