import { useMemo, useState } from 'react'
import { Disc3, Search as SearchIcon, Upload, UserRound, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { player, type Playable } from '../core/audio/player'
import { artistKey, artistUrl } from '../core/music'
import { findClips, youtubeClips, type YouTubeClip } from '../core/providers/youtube'
import { matchScore, searchWords } from '../core/search'
import { Artwork, Empty, TrackList } from '../design/components'
import { ClipGrid } from './clips'

const filters = [
  { id: 'all', label: 'Tudo' },
  { id: 'tracks', label: 'Músicas' },
  { id: 'artists', label: 'Artistas' },
  { id: 'albums', label: 'Álbuns' },
  { id: 'clips', label: 'Clipes' },
] as const
type Filter = typeof filters[number]['id']

export function SearchPage({ tracks, current, more, online, onOpenClip, onImport }: {
  tracks: Playable[]
  current?: string
  more: (track: Playable) => void
  online: boolean
  onOpenClip: (clip: YouTubeClip) => void
  onImport: () => void
}) {
  const [params] = useSearchParams()
  const [term, setTerm] = useState(() => (params.get('termo') ?? '').slice(0, 120))
  const [category, setCategory] = useState<Filter>('all')
  const [group, setGroup] = useState<string>()
  const queryWords = useMemo(() => searchWords(term), [term])
  const localIndex = useMemo(() => tracks.map(track => ({
    track, words: searchWords(`${track.title} ${track.artist} ${track.album}`),
  })), [tracks])
  const artists = useMemo(() => {
    const names = new Map<string, { name: string; cover?: Playable }>()
    for (const track of tracks) {
      const key = artistKey(track.artist)
      if (!names.has(key) && track.artist !== 'Artista desconhecido') names.set(key, { name: track.artist, cover: track })
    }
    if (online) for (const clip of youtubeClips) {
      if (clip.artist && !names.has(artistKey(clip.artist))) names.set(artistKey(clip.artist), { name: clip.artist })
    }
    return [...names.values()]
  }, [tracks, online])
  const matched = useMemo(() => {
    if (!queryWords.length) return []
    const ranked = (typos: boolean) => localIndex.map(item => ({ ...item, score: matchScore(queryWords, item.words, typos) }))
      .filter(item => item.score > 0).sort((a, b) => b.score - a.score).map(item => item.track)
    const exact = ranked(false)
    return exact.length ? exact : ranked(true)
  }, [localIndex, queryWords])

  const clips = online && (category === 'all' || category === 'clips') ? findClips(queryWords) : []
  const artistResults = category === 'all' || category === 'artists' ? artists.map(item => ({
    ...item, score: matchScore(queryWords, searchWords(item.name), true),
  })).filter(item => item.score > 0).sort((a, b) => b.score - a.score).slice(0, category === 'all' ? 1 : undefined) : []
  const showTracks = category === 'all' || category === 'tracks'
  const groups = new Map<string, { title: string; detail?: string; tracks: Playable[] }>()
  if (category === 'albums') {
    for (const track of matched) {
      if (!track.album) continue
      const key = `${track.album}\0${track.artist}`
      const existing = groups.get(key)
      if (existing) existing.tracks.push(track)
      else groups.set(key, { title: track.album, detail: track.artist, tracks: [track] })
    }
  }
  const activeGroup = group ? groups.get(group) : undefined
  const hasResults = (showTracks && matched.length > 0) || clips.length > 0 || groups.size > 0 || artistResults.length > 0

  function change(value: string) {
    setTerm(value)
    setGroup(undefined)
  }

  return <>
    <header className="page-header"><h1>Buscar</h1></header>
    <form className="search-form" onSubmit={event => event.preventDefault()}>
      <label className="search-input">
        <SearchIcon size={21} aria-hidden="true" />
        <input type="search" value={term} onChange={event => change(event.target.value)} maxLength={120}
          placeholder="Música, artista ou álbum" aria-label="Música, artista ou álbum" autoComplete="off" />
        {term && <button type="button" className="icon-button" onClick={() => change('')} aria-label="Limpar busca"><X size={17} /></button>}
      </label>
    </form>

    {!queryWords.length ? <Empty title="O que você quer ouvir?" icon={<SearchIcon size={28} />}>
      <p>Busque por música, artista ou álbum.</p>
      {online && <Link className="button secondary" to="/clipes">Explorar clipes</Link>}
    </Empty> : <>
      <div className="filter-bar search-filters" role="group" aria-label="Filtrar resultados">
        {filters.map(filter => <button className={`chip ${category === filter.id ? 'selected' : ''}`}
          type="button" key={filter.id} aria-pressed={category === filter.id} onClick={() => { setCategory(filter.id); setGroup(undefined) }}>{filter.label}</button>)}
      </div>

      {artistResults.length > 0 && <section className="section">
        <h2>{category === 'all' ? 'Artista em destaque' : 'Artistas'}</h2>
        <div className="playlist-grid">{artistResults.map(artist => <Link className="playlist-link artist-result"
          key={artist.name} to={artistUrl(artist.name)}>
          {artist.cover ? <Artwork track={artist.cover} /> : <span className="artist-placeholder" aria-hidden="true"><UserRound size={22} /></span>}
          <span><strong>{artist.name}</strong><small>{artist.cover ? 'Na biblioteca' : 'Clipes disponíveis'}</small></span>
        </Link>)}</div>
      </section>}
      {showTracks && matched.length > 0 && <section className="section">
        <h2>Na biblioteca</h2>
        <TrackList tracks={matched} active={current} onPlay={track => player.start(track, matched)} onMore={more} />
      </section>}
      {clips.length > 0 && <section className="section">
        <div className="section-heading"><h2>Clipes da seleção</h2><span className="clip-platform">YouTube</span></div>
        <ClipGrid clips={clips} onOpen={onOpenClip} />
      </section>}
      {groups.size > 0 && <section className="section">
        <h2>Álbuns da biblioteca</h2>
        <div className="playlist-grid">{[...groups].map(([key, item]) => <button className="playlist-link" type="button" key={key}
          onClick={() => setGroup(group === key ? undefined : key)} aria-expanded={group === key}>
          <Disc3 size={22} />
          <span><strong>{item.title}</strong><small>{item.detail ?? `${item.tracks.length} faixa(s)`}</small></span>
        </button>)}</div>
        {activeGroup && <section className="section">
          <h2>{activeGroup.title}</h2>
          <TrackList tracks={activeGroup.tracks} active={current} onPlay={track => player.start(track, activeGroup.tracks)} onMore={more} />
        </section>}
      </section>}
      {!hasResults && <Empty title={category === 'clips' && !online ? 'Clipes disponíveis online' : 'Nenhum resultado'} icon={<SearchIcon size={28} />}>
        <p>{category === 'clips' && !online ? 'Conecte-se para pesquisar na seleção de clipes.'
          : online && (category === 'all' || category === 'clips') ? 'Tente outro título ou cole o link do vídeo em Clipes.'
          : 'Tente outro título ou importe um arquivo que você já tem.'}</p>
        {online && (category === 'all' || category === 'clips') && <Link className="button secondary" to="/clipes">Abrir Clipes</Link>}
        {category !== 'clips' && <button className="button secondary" onClick={onImport}><Upload size={17} /> Importar arquivos</button>}
      </Empty>}
    </>}
  </>
}
