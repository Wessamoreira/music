import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Disc3, ExternalLink, Music2, Search as SearchIcon, UserRound, X } from 'lucide-react'
import { player, type Playable } from '../core/audio/player'
import { listAudius, type AudiusTrack } from '../core/providers/audius'
import { searchItunes, type StoreSearch } from '../core/providers/itunes'
import { matchScore, searchKey, searchWords } from '../core/search'
import { Empty, TrackList } from '../design/components'
import { AudiusLegal } from './catalog'

const filters = [
  { id: 'all', label: 'Tudo' },
  { id: 'tracks', label: 'Músicas' },
  { id: 'artists', label: 'Artistas' },
  { id: 'albums', label: 'Álbuns' },
] as const

type Filter = typeof filters[number]['id']
type LocalTrack = Extract<Playable, { source: 'local' }>

function bestResult(results: StoreSearch, query: string[]) {
  const candidates = [
    ...results.artists.map(item => ({ ...item, name: item.name, kind: 'artists' as const, label: 'Artista', icon: UserRound })),
    ...results.tracks.map(item => ({ ...item, name: item.title, kind: 'tracks' as const, label: 'Música', icon: Music2 })),
    ...results.albums.map(item => ({ ...item, name: item.title, kind: 'albums' as const, label: 'Álbum', icon: Disc3 })),
  ]
  return candidates.map(item => ({ ...item, score: matchScore(query, searchWords(item.name), true) }))
    .filter(item => item.score > 0).sort((a, b) => b.score - a.score)[0]
}

export function SearchPage({ tracks, current, more, online }: {
  tracks: Playable[]; current?: string; more: (track: Playable) => void; online: boolean
}) {
  const [term, setTerm] = useState('')
  const [category, setCategory] = useState<Filter>('all')
  const [submitted, setSubmitted] = useState('')
  const [remote, setRemote] = useState<AudiusTrack[]>()
  const [apple, setApple] = useState<StoreSearch>()
  const [pending, setPending] = useState(false)
  const [errors, setErrors] = useState<{ audius?: string; apple?: string }>({})
  const request = useRef<{ term: string; controller: AbortController }>(undefined)
  const lastSearch = useRef(0)
  const query = term.trim()
  const queryWords = useMemo(() => searchWords(query), [query])
  const localIndex = useMemo(() => tracks.filter((track): track is LocalTrack => track.source === 'local').map(track => ({
    track, words: searchWords(`${track.title} ${track.artist} ${track.album}`),
  })), [tracks])
  const matched = useMemo(() => {
    if (!queryWords.length) return []
    const ranked = (typos: boolean) => localIndex.map(item => ({ ...item, score: matchScore(queryWords, item.words, typos) }))
      .filter(item => item.score > 0).sort((a, b) => b.score - a.score).map(item => item.track)
    const exact = ranked(false)
    return exact.length ? exact : ranked(true)
  }, [localIndex, queryWords])
  const best = useMemo(() => apple && bestResult(apple, queryWords), [apple, queryWords])
  const selected = online ? category : 'all'

  useEffect(() => () => request.current?.controller.abort(), [])

  function change(value: string) {
    request.current?.controller.abort()
    request.current = undefined
    setTerm(value)
    setSubmitted('')
    setRemote(undefined)
    setApple(undefined)
    setErrors({})
    setPending(false)
    if (!value.trim()) setCategory('all')
  }

  const searchOnline = useCallback(async (value: string) => {
    if (!online || value.length < 2 || request.current?.term === value) return
    request.current?.controller.abort()
    const controller = new AbortController()
    const active = { term: value, controller }
    request.current = active
    lastSearch.current = Date.now()
    setSubmitted(value)
    setPending(true)
    setErrors({})
    const timeout = window.setTimeout(() => controller.abort('timeout'), 12_000)

    function errorFor(source: 'audius' | 'apple', cause: unknown) {
      if (request.current !== active || (controller.signal.aborted && controller.signal.reason !== 'timeout')) return
      const error = controller.signal.aborted ? 'A busca demorou demais. Tente novamente.'
        : cause instanceof Error && !(cause instanceof TypeError) ? cause.message : 'Não foi possível acessar esta fonte.'
      setErrors(previous => ({ ...previous, [source]: error }))
    }

    await Promise.all([
      listAudius('search', controller.signal, value).then(result => {
        if (request.current === active && !controller.signal.aborted) setRemote(result)
      }).catch(cause => errorFor('audius', cause)),
      searchItunes(value, controller.signal).then(result => {
        if (request.current === active && !controller.signal.aborted) setApple(result)
      }).catch(cause => errorFor('apple', cause)),
    ]).finally(() => {
      window.clearTimeout(timeout)
      if (request.current === active) {
        request.current = undefined
        setPending(false)
      }
    })
  }, [online])

  useEffect(() => {
    if (!online || query.length < 3 || !queryWords.length || submitted === query) return
    const delay = Math.max(850, lastSearch.current + 3_000 - Date.now())
    const timer = window.setTimeout(() => void searchOnline(query), delay)
    return () => window.clearTimeout(timer)
  }, [online, query, queryWords, searchOnline, submitted])

  const showTracks = selected === 'all' || selected === 'tracks'
  const showArtists = selected === 'all' || selected === 'artists'
  const showAlbums = selected === 'all' || selected === 'albums'
  const artistResults = apple?.artists.filter(artist => selected !== 'all' || best?.kind !== 'artists' || artist.id !== best.id) ?? []
  const shownArtists = selected === 'all' ? artistResults.slice(0, 4) : artistResults
  const shownTracks = selected === 'all' ? apple?.tracks.slice(0, 8) : apple?.tracks
  const shownAlbums = selected === 'all' ? apple?.albums.slice(0, 5) : apple?.albums
  const hasResults = (showTracks && (matched.length || online && (apple?.tracks.length || remote?.length))) ||
    (online && ((showArtists && apple?.artists.length) || (showAlbums && apple?.albums.length)))
  const externalQuery = best?.kind === 'artists' && queryWords.length === searchWords(best.name).length ? best.name : query
  const BestIcon = best?.icon

  return <>
    <header className="page-header"><h1>Buscar</h1></header>
    <form className="search-form" onSubmit={event => { event.preventDefault(); void searchOnline(query) }}>
      <label className="search-input">
        <SearchIcon size={21} aria-hidden="true" />
        <input type="search" value={term} onChange={event => change(event.target.value)} maxLength={120}
          placeholder="Música, artista ou álbum" aria-label="Música, artista ou álbum" autoComplete="off" />
        {term && <button type="button" className="icon-button" onClick={() => change('')} aria-label="Limpar busca"><X size={17} /></button>}
      </label>
      <button className="button secondary" disabled={!online || query.length < 2 || !queryWords.length}>Buscar online</button>
    </form>

    {!queryWords.length ? <Empty title="O que você quer ouvir?" icon={<SearchIcon size={28} />}>
      <p>Procure uma música, um artista ou um álbum.</p>
    </Empty> : <>
      {online && <div className="filter-bar search-filters" role="group" aria-label="Filtrar resultados">
        {filters.map(filter => <button className={`chip ${selected === filter.id ? 'selected' : ''}`}
          type="button" key={filter.id} aria-pressed={selected === filter.id} onClick={() => setCategory(filter.id)}>{filter.label}</button>)}
      </div>}
      {!online && <p className="message search-filters">Você está offline. A busca na biblioteca continua disponível.</p>}
      {online && pending && <p className="muted search-loading" role="status">Buscando nos catálogos…</p>}

      {online && best && BestIcon && selected === 'all' && <section className="section">
        <h2>Melhor resultado</h2>
        <a className="search-best" href={best.url} target="_blank" rel="noreferrer" aria-label={`Abrir ${best.name} no Apple Music`}>
          <span className="search-result-icon"><BestIcon size={26} aria-hidden="true" /></span>
          <span className="search-best-copy"><strong>{best.name}</strong><span>{best.label} · Apple Music</span></span>
          <ExternalLink size={19} aria-hidden="true" />
        </a>
      </section>}
      {online && <div className="external-search" aria-label="Pesquisar em outros serviços">
        <a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(externalQuery)}`} target="_blank" rel="noreferrer">Buscar no YouTube <ExternalLink size={15} /></a>
        <a href={`https://open.spotify.com/search/${encodeURIComponent(externalQuery)}`} target="_blank" rel="noreferrer">Buscar no Spotify <ExternalLink size={15} /></a>
        <a href={`https://music.apple.com/br/search?term=${encodeURIComponent(externalQuery)}`} target="_blank" rel="noreferrer">Buscar no Apple Music <ExternalLink size={15} /></a>
      </div>}
      {showTracks && matched.length > 0 && <section className="section">
        <h2>Na biblioteca</h2>
        <TrackList tracks={matched} active={current} onPlay={track => player.start(track, matched)} onMore={more} />
      </section>}
      {online && showTracks && !!shownTracks?.length && <section className="section">
        <h2>Músicas no Apple Music</h2>
        <ul className="store-list">
          {shownTracks.map(track => <li key={track.id}>
            <SearchLink title={track.title} detail={track.album ? `${track.artist} · ${track.album}` : track.artist} url={track.url} icon={Music2} />
            {track.duration !== undefined && matched.some(local => local.duration !== undefined &&
              Math.abs(local.duration - track.duration!) <= 3 && searchKey(local.title) === searchKey(track.title) &&
              searchKey(local.artist) === searchKey(track.artist)) && <small>Possível correspondência na sua biblioteca</small>}
          </li>)}
        </ul>
      </section>}
      {online && showArtists && shownArtists.length > 0 && <section className="section">
        <h2>Artistas no Apple Music</h2>
        <ul className="store-list">{shownArtists.map(artist => <li key={artist.id}>
          <SearchLink title={artist.name} detail="Artista" url={artist.url} icon={UserRound} />
        </li>)}</ul>
      </section>}
      {online && showAlbums && !!shownAlbums?.length && <section className="section">
        <h2>Álbuns no Apple Music</h2>
        <ul className="store-list">{shownAlbums.map(album => <li key={album.id}>
          <SearchLink title={album.title} detail={album.artist} url={album.url} icon={Disc3} />
        </li>)}</ul>
      </section>}
      {online && showTracks && !!remote?.length && <section className="section">
        <h2>No Audius</h2>
        <TrackList tracks={remote} active={current} onPlay={track => player.start(track, remote.filter(item => item.streamUrl))} />
      </section>}
      {online && errors.apple && <p role="alert" className="message search-filters">{errors.apple}</p>}
      {online && showTracks && errors.audius && <p role="alert" className="message search-filters">{errors.audius}</p>}
      {!hasResults && !pending && (!online || submitted) && <Empty title="Nenhum resultado" icon={<SearchIcon size={28} />}>
        <p>Tente o nome do artista ou parte do título.</p>
      </Empty>}
    </>}
    {online && <AudiusLegal />}
  </>
}

function SearchLink({ title, detail, url, icon: Icon }: { title: string; detail: string; url: string; icon: typeof Music2 }) {
  return <a href={url} target="_blank" rel="noreferrer" aria-label={`Abrir ${title} no Apple Music`}>
    <span className="search-result-icon"><Icon size={20} aria-hidden="true" /></span>
    <span className="track-copy"><strong>{title}</strong><span>{detail}</span></span>
    <ExternalLink size={16} aria-hidden="true" />
  </a>
}
