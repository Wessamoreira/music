import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Disc3, Search as SearchIcon, Upload, UserRound, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { player, type LocalTrack, type Playable } from '../core/audio/player'
import { listAudius, type AudiusTrack } from '../core/providers/audius'
import { maxCommonsDownload, searchCommons, type CommonsTrack } from '../core/providers/commons'
import { matchScore, searchWords } from '../core/search'
import { Empty, TrackList, type DownloadControls } from '../design/components'
import { AudiusLegal } from './catalog'

const filters = [
  { id: 'all', label: 'Tudo' },
  { id: 'tracks', label: 'Músicas' },
  { id: 'artists', label: 'Artistas' },
  { id: 'albums', label: 'Álbuns' },
  { id: 'downloads', label: 'Para baixar' },
] as const
type Filter = typeof filters[number]['id']

export function SearchPage({ tracks, current, more, online, downloads, onImport }: {
  tracks: LocalTrack[]
  current?: string
  more: (track: Playable) => void
  online: boolean
  downloads: DownloadControls
  onImport: () => void
}) {
  const [params] = useSearchParams()
  const [term, setTerm] = useState(() => (params.get('termo') ?? '').slice(0, 120))
  const [category, setCategory] = useState<Filter>(() => params.get('filtro') === 'baixar' ? 'downloads' : 'all')
  const [group, setGroup] = useState<string>()
  const [submitted, setSubmitted] = useState('')
  const [remote, setRemote] = useState<AudiusTrack[]>([])
  const [free, setFree] = useState<CommonsTrack[]>([])
  const [pending, setPending] = useState(false)
  const [errors, setErrors] = useState<{ audius?: string; commons?: string }>({})
  const request = useRef<{ term: string; controller: AbortController }>(undefined)
  const lastSearch = useRef(0)
  const query = term.trim()
  const queryWords = useMemo(() => searchWords(query), [query])
  const localIndex = useMemo(() => tracks.map(track => ({
    track, words: searchWords(`${track.title} ${track.artist} ${track.album}`),
  })), [tracks])
  const matched = useMemo(() => {
    if (!queryWords.length) return []
    const ranked = (typos: boolean) => localIndex.map(item => ({ ...item, score: matchScore(queryWords, item.words, typos) }))
      .filter(item => item.score > 0).sort((a, b) => b.score - a.score).map(item => item.track)
    const exact = ranked(false)
    return exact.length ? exact : ranked(true)
  }, [localIndex, queryWords])

  useEffect(() => () => request.current?.controller.abort(), [])

  function change(value: string) {
    request.current?.controller.abort()
    request.current = undefined
    setTerm(value)
    setGroup(undefined)
    setSubmitted('')
    setRemote([])
    setFree([])
    setErrors({})
    setPending(false)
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

    function errorFor(source: 'audius' | 'commons', cause: unknown) {
      if (request.current !== active || (controller.signal.aborted && controller.signal.reason !== 'timeout')) return
      if (source === 'audius') setRemote([])
      else setFree([])
      const error = controller.signal.aborted ? 'A consulta do catálogo demorou demais. Tente novamente.'
        : cause instanceof Error && !(cause instanceof TypeError) ? cause.message : `Falha na conexão com ${source === 'audius' ? 'o Audius' : 'o Wikimedia Commons'}.`
      setErrors(previous => ({ ...previous, [source]: error }))
    }

    await Promise.all([
      listAudius('search', controller.signal, value).then(result => {
        if (request.current === active && !controller.signal.aborted) setRemote(result)
      }).catch(cause => errorFor('audius', cause)),
      searchCommons(value, controller.signal).then(result => {
        if (request.current === active && !controller.signal.aborted) setFree(result)
      }).catch(cause => errorFor('commons', cause)),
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
    const delay = Math.max(850, lastSearch.current + 2_000 - Date.now())
    const timer = window.setTimeout(() => void searchOnline(query), delay)
    return () => window.clearTimeout(timer)
  }, [online, query, queryWords, searchOnline, submitted])

  const selected = !online && category === 'downloads' ? 'all' : category
  const showTracks = selected === 'all' || selected === 'tracks'
  const showFree = online && (showTracks || selected === 'downloads')
  const showAudius = online && showTracks
  const onlineTracks = online ? [...free, ...remote] : []
  const searchTracks = [...matched, ...onlineTracks]
  const groups = new Map<string, { title: string; detail?: string; tracks: Playable[] }>()
  if (selected === 'artists' || selected === 'albums') {
    for (const track of searchTracks) {
      const album = selected === 'albums' && track.source === 'local' ? track.album : ''
      if (selected === 'albums' && !album) continue
      const key = album ? `${album}\0${track.artist}` : track.artist
      const existing = groups.get(key)
      if (existing) existing.tracks.push(track)
      else groups.set(key, { title: album || track.artist, detail: album ? track.artist : undefined, tracks: [track] })
    }
  }

  function play(track: Playable, context: Playable[]) {
    function localCopy(item: Playable) {
      return item.source === 'commons' ? downloads.saved.get(item.credit.pageId) ?? item : item
    }
    player.start(localCopy(track), context.map(localCopy))
  }

  const visibleFree = selected === 'downloads' ? free.filter(track => track.bytes <= maxCommonsDownload) : free
  const hasResults = (showTracks && matched.length > 0) || (showFree && visibleFree.length > 0) ||
    (showAudius && remote.length > 0) || groups.size > 0
  const canShowEmpty = !hasResults && !pending && (!online || submitted === query)
  const activeGroup = group ? groups.get(group) : undefined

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
      <p>Busque na biblioteca ou explore faixas que tocam no Acervo.</p>
      {online && <Link className="button secondary" to="/descobrir">Descobrir músicas</Link>}
    </Empty> : <>
      <div className="filter-bar search-filters" role="group" aria-label="Filtrar resultados">
        {filters.filter(filter => online || filter.id !== 'downloads').map(filter => <button className={`chip ${selected === filter.id ? 'selected' : ''}`}
          type="button" key={filter.id} aria-pressed={selected === filter.id} onClick={() => { setCategory(filter.id); setGroup(undefined) }}>{filter.label}</button>)}
      </div>
      {!online && <p className="message search-filters">Você está offline. A busca na biblioteca continua disponível.</p>}
      {online && pending && <p className="muted search-loading" role="status">Buscando músicas para tocar no app…</p>}

      {showTracks && matched.length > 0 && <section className="section">
        <h2>Na biblioteca</h2>
        <TrackList tracks={matched} active={current} onPlay={track => play(track, matched)} onMore={more} />
      </section>}
      {showFree && visibleFree.length > 0 && <section className="section">
        <h2>Faixas livres</h2>
        <TrackList tracks={visibleFree} active={current} onPlay={track => play(track, visibleFree)} downloads={downloads} />
      </section>}
      {showAudius && remote.length > 0 && <section className="section">
        <h2>No Audius</h2>
        <TrackList tracks={remote} active={current} onPlay={track => play(track, remote)} />
      </section>}

      {groups.size > 0 && <section className="section">
        <h2>{selected === 'artists' ? 'Artistas' : 'Álbuns da biblioteca'}</h2>
        <div className="playlist-grid">{[...groups].map(([key, item]) => <button className="playlist-link" type="button" key={key}
          onClick={() => setGroup(group === key ? undefined : key)} aria-expanded={group === key}>
          {item.detail ? <Disc3 size={22} /> : <UserRound size={22} />}
          <span><strong>{item.title}</strong><small>{item.detail ?? `${item.tracks.length} faixa(s)`}</small></span>
        </button>)}</div>
        {activeGroup && <section className="section">
          <h2>{activeGroup.title}</h2>
          <TrackList tracks={activeGroup.tracks} active={current} onPlay={track => play(track, activeGroup.tracks)} onMore={more} downloads={downloads} />
        </section>}
      </section>}

      {online && errors.commons && <p role="alert" className="message search-filters">{errors.commons}</p>}
      {online && selected !== 'downloads' && errors.audius && <p role="alert" className="message search-filters">{errors.audius}</p>}
      {canShowEmpty && <Empty title={selected === 'downloads' ? 'Nenhuma faixa para baixar' : 'Nenhuma faixa disponível'} icon={<SearchIcon size={28} />}>
        <p>{online ? 'Tente outro título ou importe um arquivo que você já tem.' : 'Procure por outra música na sua biblioteca.'}</p>
        <button className="button secondary" onClick={onImport}><Upload size={17} /> Importar arquivos</button>
      </Empty>}
    </>}
    {online && <AudiusLegal />}
  </>
}
