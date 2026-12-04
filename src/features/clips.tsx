import { useEffect, useState, type FormEvent } from 'react'
import { Film, Link2, Play, X } from 'lucide-react'
import { player } from '../core/audio/player'
import { clipFromUrl, clipImage, clipPlayer, youtubeClips, type YouTubeClip } from '../core/providers/youtube'
import { Dialog, Empty } from '../design/components'

function ClipCover({ clip, eager = false }: { clip: YouTubeClip; eager?: boolean }) {
  const [failed, setFailed] = useState(0)
  const hasFallback = !!clip.highResolution
  return <span className="clip-cover" aria-hidden="true">
    {failed > Number(hasFallback) ? <Film size={42} strokeWidth={1.5} /> :
      <img src={clipImage(clip, failed === 0)} alt="" loading={eager ? 'eager' : 'lazy'} decoding={eager ? 'auto' : 'async'}
        onError={() => setFailed(attempts => attempts + 1)} />}
  </span>
}

export function ClipGrid({ clips, onOpen }: { clips: readonly YouTubeClip[]; onOpen: (clip: YouTubeClip) => void }) {
  return <div className="clip-grid">
    {clips.map(clip => <button key={clip.id} type="button" className="clip-tile" onClick={() => onOpen(clip)}
      aria-label={`Abrir ${clip.title} — ${clip.artist}`}>
      <ClipCover clip={clip} />
      <span className="clip-tile-copy"><strong>{clip.title}</strong><span>{clip.artist}</span></span>
    </button>)}
  </div>
}

export function ClipsPage({ online, onOpen }: { online: boolean; onOpen: (clip: YouTubeClip) => void }) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState(false)
  const [featured, ...more] = youtubeClips

  function openLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const clip = clipFromUrl(url)
    setError(!clip)
    if (clip) onOpen(clip)
  }

  return <>
    <header className="page-header"><h1>Clipes</h1></header>
    {!online ? <Empty title="Clipes estão disponíveis online" icon={<Film size={30} />}>
      <p>Conecte-se para ver os vídeos do YouTube.</p>
    </Empty> : <>
      <button className="clip-feature" type="button" onClick={() => onOpen(featured)} aria-label={`Abrir ${featured.title} — ${featured.artist}`}>
        <ClipCover clip={featured} eager />
        <span className="clip-feature-copy">
          <span className="clip-platform">YouTube</span>
          <strong>{featured.title}</strong><span>{featured.artist}</span>
          <span className="clip-action"><Play size={17} fill="currentColor" /> Abrir prévia</span>
        </span>
      </button>
      <form className="search-form clip-link-form" onSubmit={openLink}>
        <label className="search-input">
          <Link2 size={20} aria-hidden="true" />
          <input type="text" inputMode="url" value={url} maxLength={600} placeholder="Colar link do YouTube"
            aria-label="Link do YouTube" autoComplete="off" spellCheck={false}
            aria-invalid={error} onChange={event => { setUrl(event.target.value); setError(false) }} />
        </label>
        <button type="submit" className="button secondary" disabled={!url.trim()}>Abrir clipe</button>
      </form>
      {error && <p className="message" role="alert">Cole o endereço de um vídeo do YouTube, como youtube.com/watch?v=…</p>}
      <section className="section">
        <div className="section-heading"><h2>Mais clipes</h2><span className="clip-platform">YouTube</span></div>
        <ClipGrid clips={more} onOpen={onOpen} />
      </section>
    </>}
  </>
}

export function ClipDialog({ clip, online, startInVideo, close }: {
  clip: YouTubeClip
  online: boolean
  startInVideo?: boolean
  close: () => void
}) {
  const [video, setVideo] = useState(Boolean(startInVideo && online))
  useEffect(() => {
    function hideVideo() {
      if (document.hidden && !document.fullscreenElement) setVideo(false)
    }
    document.addEventListener('visibilitychange', hideVideo)
    return () => document.removeEventListener('visibilitychange', hideVideo)
  }, [])

  useEffect(() => {
    if (!online) setVideo(false)
    if (video && online) player.pause()
  }, [online, video])

  return <Dialog title={clip.title} close={close} className="clip-dialog">
    <header className="clip-dialog-header">
      <div className="clip-preview-details"><span className="clip-platform">YouTube</span><h2>{clip.title}</h2>{clip.artist && <p>{clip.artist}</p>}</div>
      <button type="button" className="icon-button" onClick={close} aria-label="Fechar clipe"><X size={24} /></button>
    </header>
    <div className="clip-view-switch filter-bar" role="group" aria-label="Exibição do clipe">
      <button type="button" className={`chip ${!video ? 'selected' : ''}`} aria-pressed={!video} onClick={() => startInVideo ? close() : setVideo(false)}>Capa</button>
      <button type="button" className={`chip ${video ? 'selected' : ''}`} aria-pressed={video} disabled={!online} onClick={() => setVideo(true)}>Ver clipe</button>
    </div>
    {online && video ? <iframe className="clip-frame" src={clipPlayer(clip)} title={`Player do YouTube — ${clip.title}`}
      referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; fullscreen" allowFullScreen /> :
      <ClipCover clip={clip} eager />}
    {!online && <p className="message" role="status">Conecte-se para assistir ao clipe.</p>}
  </Dialog>
}
