import { useEffect, useState } from 'react'
import { Compass, UserRound } from 'lucide-react'
import { Link } from 'react-router'
import { player } from '../core/audio/player'
import { audiusPrivacy, audiusTerms, listAudius, type AudiusTrack } from '../core/providers/audius'
import { Empty, TrackList } from '../design/components'

export function AudiusLegal() {
  return <p className="catalog-legal">Música online fornecida pelo Audius. <a href={audiusTerms} rel="noreferrer" target="_blank">Termos da API</a> · <a href={audiusPrivacy} rel="noreferrer" target="_blank">Privacidade</a></p>
}

export function DiscoverPage({ online, current, artists }: { online: boolean; current?: string; artists: string[] }) {
  const [attempt, setAttempt] = useState(0)
  const [data, setData] = useState<Partial<Record<'latest' | 'trending', AudiusTrack[]>>>({})
  const [errors, setErrors] = useState<Partial<Record<'latest' | 'trending', string>>>({})
  const [loading, setLoading] = useState(online)
  useEffect(() => {
    if (!online) return
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort('timeout'), 12_000)
    setLoading(true)
    setErrors({})
    const fetchSection = async (section: 'latest' | 'trending') => {
      try {
        const tracks = await listAudius(section, controller.signal)
        if (!controller.signal.aborted) setData(previous => ({ ...previous, [section]: tracks }))
      } catch (cause) {
        if (controller.signal.aborted && controller.signal.reason !== 'timeout') return
        const error = controller.signal.aborted ? 'A consulta demorou demais.' : cause instanceof Error && !(cause instanceof TypeError) ? cause.message : 'Não foi possível acessar o Audius.'
        setData(previous => ({ ...previous, [section]: undefined }))
        setErrors(previous => ({ ...previous, [section]: error }))
      }
    }
    void Promise.all([fetchSection('latest'), fetchSection('trending')]).finally(() => {
      window.clearTimeout(timeout)
      if (!controller.signal.aborted || controller.signal.reason === 'timeout') setLoading(false)
    })
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [online, attempt])

  return <>
    <header className="page-header"><h1>Descobrir</h1></header>
    {!!artists.length && <section className="section">
      <h2>Seus artistas</h2>
      <div className="playlist-grid">{artists.map(artist => <Link className="playlist-link" key={artist}
        to={`/biblioteca?artista=${encodeURIComponent(artist)}`}><UserRound size={21} /> {artist}</Link>)}</div>
    </section>}
    {!online ? <Empty title="Descoberta offline" icon={<Compass size={29} />}><p>Reconecte-se para consultar as novidades. Suas músicas locais continuam na Biblioteca.</p></Empty> : <>
      <section className="section">
        <h2>Para baixar e ouvir offline</h2>
        <p className="muted">Explore gravações livres e salve o arquivo original no dispositivo.</p>
        <div className="filter-bar search-filters">{['Samba', 'Jazz', 'Piano'].map(genre => <Link key={genre} className="button secondary"
          to={`/buscar?termo=${encodeURIComponent(genre)}&filtro=baixar`}>{genre}</Link>)}</div>
      </section>
      {loading && <p className="muted" role="status">Consultando o Audius…</p>}
      {(['latest', 'trending'] as const).map(section => {
        const tracks = data[section]
        return <section className="section catalog-section" key={section}>
          <h2>{section === 'latest' ? 'Lançamentos no Audius' : 'Em alta nesta semana'}</h2>
          {errors[section] && <div className="message" role="alert">{errors[section]} <button className="text-button" onClick={() => setAttempt(attempt + 1)}>Tentar novamente</button></div>}
          {tracks?.length === 0 && <p className="muted">Nenhuma faixa disponível nesta seção.</p>}
          {!!tracks?.length && <TrackList tracks={tracks} active={current} onPlay={track => player.start(track, tracks.filter(item => item.streamUrl))} />}
        </section>
      })}
      <AudiusLegal />
    </>}
  </>
}
