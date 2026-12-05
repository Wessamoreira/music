import { useMemo } from 'react'
import { Search as SearchIcon, Upload, UserRound, X } from 'lucide-react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { albumUrl, groupAlbums } from '../core/albums'
import { player, type Playable } from '../core/audio/player'
import { artistKey, artistUrl } from '../core/music'
import { findClips, youtubeClips, type YouTubeClip } from '../core/providers/youtube'
import { matchScore, searchWords } from '../core/search'
import { Artwork, CollectionTile, Empty, TrackList } from '../design/components'
import { ClipGrid } from './clips'

const filters = [
  { id: 'all', label: 'Tudo' },
  { id: 'tracks', label: 'Músicas' },
  { id: 'artists', label: 'Artistas' },
  { id: 'albums', label: 'Álbuns' },
  { id: 'offline', label: 'Offline' },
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
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as { term?: string; category?: Filter } | null
  const term = (state?.term ?? params.get('termo') ?? '').slice(0, 250)
  const category = state?.category ?? 'all'
  function change(nextTerm: string, nextCategory: Filter) {
    void navigate({ pathname: location.pathname, search: location.search }, {
      replace: true, state: { term: nextTerm, category: nextCategory }, preventScrollReset: true,
    })
  }
  const queryWords = useMemo(() => searchWords(term), [term])
  const localIndex = useMemo(() => tracks.map(track => ({
    track,
    title: searchWords(track.title),
    words: searchWords([track.title, track.artist, track.album, track.albumArtist, track.fileName].filter(Boolean).join(' ')),
  })), [tracks])
  const albumIndex = useMemo(() => [...groupAlbums(tracks).values()].map(album => ({
    album, title: searchWords(album.title), words: searchWords(`${album.title} ${album.artist}`),
  })), [tracks])
  const artists = useMemo(() => {
    const names = new Map<string, { name: string; cover?: Playable }>()
    for (const track of tracks) {
      for (const name of [track.artist, track.albumArtist]) {
        if (!name || name === 'Artista desconhecido') continue
        const key = artistKey(name)
        if (!names.has(key)) names.set(key, { name, cover: track })
      }
    }
    if (online) for (const clip of youtubeClips) {
      if (clip.artist && !names.has(artistKey(clip.artist))) names.set(artistKey(clip.artist), { name: clip.artist })
    }
    return [...names.values()]
  }, [tracks, online])
  const matched = useMemo(() => {
    if (!queryWords.length) return []
    return localIndex.map(item => ({
      track: item.track, score: matchScore(queryWords, item.words, true) + matchScore(queryWords, item.title, true),
    })).filter(item => item.score > 0).sort((a, b) => b.score - a.score).map(item => item.track)
  }, [localIndex, queryWords])

  const clips = online && (category === 'all' || category === 'clips') ? findClips(queryWords) : []
  const artistResults = category === 'all' || category === 'artists' ? artists.map(item => ({
    ...item, score: matchScore(queryWords, searchWords(item.name), true),
  })).filter(item => item.score > 0).sort((a, b) => b.score - a.score).slice(0, category === 'all' ? 1 : undefined) : []
  const offlineTracks = category === 'offline' ? (queryWords.length ? matched : tracks).filter(track => !track.missingMedia) : []
  const searchTracks = category === 'offline' ? offlineTracks : matched
  const showTracks = category === 'all' || category === 'tracks' || category === 'offline'
  const albumsOfMatches = category === 'all' || category === 'albums' ? groupAlbums(matched) : undefined
  const albumResults = category === 'all' || category === 'albums' ? albumIndex.map(item => ({
    album: item.album,
    score: matchScore(queryWords, item.words, true) + matchScore(queryWords, item.title, true)
      + (albumsOfMatches?.has(item.album.key) ? .5 : 0),
  })).filter(item => item.score > 0).sort((a, b) => b.score - a.score).map(item => item.album) : []
  const visibleAlbums = category === 'all' ? albumResults.slice(0, 4) : albumResults
  const visibleTracks = category === 'all' ? searchTracks.slice(0, 6) : searchTracks
  const hasResults = (showTracks && visibleTracks.length > 0) || clips.length > 0 || albumResults.length > 0 || artistResults.length > 0

  return <>
    <header className="page-header"><h1>Buscar</h1></header>
    <form className="search-form" onSubmit={event => event.preventDefault()}>
      <label className="search-input">
        <SearchIcon size={21} aria-hidden="true" />
        <input type="search" value={term} onChange={event => change(event.target.value, category)} maxLength={250}
          placeholder="Música, artista, álbum ou arquivo" aria-label="Música, artista, álbum ou arquivo" autoComplete="off" />
        {term && <button type="button" className="icon-button" onClick={() => change('', category)} aria-label="Limpar busca"><X size={17} /></button>}
      </label>
    </form>

    <div className="filter-bar search-filters" role="group" aria-label="Filtrar resultados">
      {filters.map(filter => <button className={`chip ${category === filter.id ? 'selected' : ''}`}
        type="button" key={filter.id} aria-pressed={category === filter.id} onClick={() => change(term, filter.id)}>{filter.label}</button>)}
    </div>
    {!queryWords.length && category !== 'offline' ? <Empty title="O que você quer ouvir?" icon={<SearchIcon size={28} />}>
      {online && <Link className="button secondary" to="/clipes">Explorar clipes</Link>}
    </Empty> : <>
      {artistResults.length > 0 && <section className="section">
        <h2>{category === 'all' ? 'Artista em destaque' : 'Artistas'}</h2>
        <div className="playlist-grid">{artistResults.map(artist => <Link className="playlist-link artist-result"
          key={artist.name} to={artistUrl(artist.name)}>
          {artist.cover ? <Artwork track={artist.cover} /> : <span className="artist-placeholder" aria-hidden="true"><UserRound size={22} /></span>}
          <span><strong>{artist.name}</strong><small>{artist.cover ? 'Na biblioteca' : 'Clipes disponíveis'}</small></span>
        </Link>)}</div>
      </section>}
      {showTracks && visibleTracks.length > 0 && <section className="section">
        <div className="section-heading"><h2>{category === 'offline' ? 'Músicas salvas no aparelho' : 'Músicas'}</h2>
          {visibleTracks.length < searchTracks.length && <button className="text-button" onClick={() => change(term, 'tracks')}>Ver todas as músicas</button>}
        </div>
        <TrackList tracks={visibleTracks} active={current} onPlay={track => player.start(track, searchTracks)} onMore={more} />
      </section>}
      {visibleAlbums.length > 0 && <section className="section">
        <div className="section-heading"><h2>Álbuns da biblioteca</h2>
          {visibleAlbums.length < albumResults.length && <button className="text-button" onClick={() => change(term, 'albums')}>Ver todos os álbuns</button>}
        </div>
        <div className="collection-grid">{visibleAlbums.map(album => <CollectionTile
          key={album.key} title={album.title} subtitle={album.artist} track={album.tracks[0]} to={albumUrl(album.key)} />)}</div>
      </section>}
      {clips.length > 0 && <section className="section">
        <div className="section-heading"><h2>Clipes da seleção</h2><span className="clip-platform">YouTube</span></div>
        <ClipGrid clips={clips} onOpen={onOpenClip} />
      </section>}
      {!hasResults && <Empty title={category === 'offline' ? (queryWords.length ? 'Nenhuma música salva nessa busca' : 'Nenhuma música salva no aparelho')
        : category === 'clips' && !online ? 'Clipes disponíveis online' : 'Nenhum resultado'} icon={<SearchIcon size={28} />}>
        <p>{category === 'offline' ? 'Importe arquivos de áudio para ouvir sem internet.'
          : category === 'clips' && !online ? 'Conecte-se para pesquisar na seleção de clipes.'
          : online && (category === 'all' || category === 'clips') ? 'Tente outro título ou cole o link do vídeo em Clipes.'
          : 'Tente outro título ou importe um arquivo que você já tem.'}</p>
        {online && (category === 'all' || category === 'clips') && <Link className="button secondary" to="/clipes">Abrir Clipes</Link>}
        {category !== 'clips' && <button className="button secondary" onClick={onImport}><Upload size={17} /> Importar arquivos</button>}
      </Empty>}
    </>}
  </>
}
