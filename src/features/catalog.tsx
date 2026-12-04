import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Compass, ExternalLink, Search as SearchIcon, UserRound, X } from 'lucide-react'
import { Link } from 'react-router'
import { player, type Playable } from '../core/audio/player'
import { audiusPrivacy, audiusTerms, listAudius, type AudiusTrack } from '../core/providers/audius'
import { searchItunes, type StoreResult } from '../core/providers/itunes'
import { searchKey } from '../core/storage/library'
import { Empty, TrackList } from '../design/components'

export function SearchPage({ tracks, current, more, online }: {
  tracks: Playable[]; current?: string; more: (track: Playable) => void; online: boolean
}) {
  const [term, setTerm] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [remote, setRemote] = useState<AudiusTrack[]>()
  const [apple, setApple] = useState<StoreResult[]>()
  const [pending, setPending] = useState(false)
  const [errors, setErrors] = useState<{ audius?: string; apple?: string }>({})
  const request = useRef<AbortController>(undefined)
  const search = searchKey(term)
  const matched = search ? tracks.filter(track => track.source === 'local' &&
    search.split(/\s+/).every(word => searchKey(`${track.title} ${track.artist} ${track.album}`).includes(word))) : []

  useEffect(() => () => request.current?.abort(), [])

  function change(value: string) {
    request.current?.abort()
    setTerm(value)
    setSubmitted('')
    setRemote(undefined)
    setApple(undefined)
    setErrors({})
    setPending(false)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const query = term.trim()
    if (query.length < 2 || !online) return
    request.current?.abort()
    const job = new AbortController()
    request.current = job
    setSubmitted(query)
    setPending(true)
    setErrors({})
    setRemote(undefined)
    setApple(undefined)
    const timeout = window.setTimeout(() => job.abort('timeout'), 12_000)
    function errorFor(source: 'audius' | 'apple', cause: unknown) {
      if (request.current !== job || (job.signal.aborted && job.signal.reason !== 'timeout')) return
      const error = job.signal.aborted ? 'A busca demorou demais. Tente novamente.'
        : cause instanceof Error && !(cause instanceof TypeError) ? cause.message : 'Não foi possível acessar esta fonte.'
      setErrors(previous => ({ ...previous, [source]: error }))
    }
    await Promise.all([
      listAudius('search', job.signal, query).then(list => { if (!job.signal.aborted) setRemote(list) }).catch(cause => errorFor('audius', cause)),
      searchItunes(query, job.signal).then(list => { if (!job.signal.aborted) setApple(list) }).catch(cause => errorFor('apple', cause)),
    ]).finally(() => {
      window.clearTimeout(timeout)
      if (request.current === job) setPending(false)
    })
  }

  function matchingLocal(track: StoreResult) {
    if (track.duration === undefined) return
    return tracks.find(local => local.source === 'local' && local.duration !== undefined &&
      Math.abs(local.duration - track.duration!) <= 3 && searchKey(local.title) === searchKey(track.title) &&
      searchKey(local.artist) === searchKey(track.artist))
  }

  return <>
    <header className="page-header"><h1>Buscar</h1></header>
    <form className="search-form" onSubmit={submit}>
      <label className="search-input">
        <SearchIcon size={21} aria-hidden="true" />
        <input type="search" value={term} onChange={event => change(event.target.value)} maxLength={120}
          placeholder="Música, artista ou álbum" aria-label="Música, artista ou álbum" autoComplete="off" />
        {term && <button type="button" className="icon-button" onClick={() => change('')} aria-label="Limpar busca"><X size={17} /></button>}
      </label>
      <button className="button secondary" disabled={!online || term.trim().length < 2 || pending}>Buscar online</button>
    </form>
    {!search ? <Empty title="Encontre uma faixa" icon={<SearchIcon size={28} />}><p>Digite um título, artista ou álbum para buscar na sua biblioteca.</p></Empty> : <>
      <section className="section">
        <h2>Na biblioteca</h2>
        {matched.length > 0 ? <TrackList tracks={matched} active={current} onPlay={track => player.start(track, matched)} onMore={more} />
          : <p className="muted">Nenhuma faixa local encontrada.</p>}
      </section>
      {online ? <div className="external-search">
        <a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(term.trim())}`} target="_blank" rel="noreferrer">Buscar no YouTube <ExternalLink size={15} /></a>
        <a href={`https://open.spotify.com/search/${encodeURIComponent(term.trim())}`} target="_blank" rel="noreferrer">Buscar no Spotify <ExternalLink size={15} /></a>
        <a href={`https://music.apple.com/br/search?term=${encodeURIComponent(term.trim())}`} target="_blank" rel="noreferrer">Buscar no Apple Music <ExternalLink size={15} /></a>
      </div> : <p className="message">Você está offline. A busca na biblioteca continua disponível.</p>}
      {submitted && online && <>
      {pending && <p role="status" className="muted">Buscando nos catálogos…</p>}
      <section className="section">
        <h2>No Audius</h2>
        {errors.audius && <p role="alert" className="message">{errors.audius}</p>}
        {remote?.length === 0 && <p className="muted">Nenhuma faixa no Audius para “{submitted}”.</p>}
        {!!remote?.length && <TrackList tracks={remote} active={current} onPlay={track => player.start(track, remote.filter(item => item.streamUrl))} />}
      </section>
      <section className="section">
        <h2>No catálogo da Apple</h2>
        {errors.apple && <p role="alert" className="message">{errors.apple}</p>}
        {apple?.length === 0 && <p className="muted">Nenhum resultado no catálogo da Apple para “{submitted}”.</p>}
        {!!apple?.length && <ul className="store-list">{apple.map(track => <li key={track.id}>
          <a href={track.url} target="_blank" rel="noreferrer" aria-label={`Abrir ${track.title} no Apple Music`}>
            <span className="track-copy"><strong>{track.title}</strong><span>{track.artist}{track.album ? ` · ${track.album}` : ''}</span></span>
            <ExternalLink size={17} />
          </a>
          {matchingLocal(track) && <small>Possível correspondência na sua biblioteca</small>}
        </li>)}</ul>}
      </section></>}
    </>}
    {online && <AudiusLegal />}
  </>
}

function AudiusLegal() {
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
      <div className="external-search"><a href="https://music.apple.com/br/playlist/top-100-brasil/pl.11ac7cc7d09741c5822e8c66e5c7edbb" target="_blank" rel="noreferrer">Top 100: Brasil no Apple Music <ExternalLink size={15} /></a></div>
      <AudiusLegal />
    </>}
  </>
}
