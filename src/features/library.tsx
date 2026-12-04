import { useMemo, useState, useSyncExternalStore } from 'react'
import { ArrowDownUp, ArrowLeft, Heart, LibraryBig, ListMusic, MoreHorizontal, Music2, Play, Plus, Shuffle, Upload, UserRound } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import type { LibraryData } from '../app/hooks'
import { localTrack, player, type Playable } from '../core/audio/player'
import type { Playlist, Track } from '../core/storage/db'
import { Artwork, CollectionTile, Empty, formatTime, TrackList } from '../design/components'

type LibraryProps = {
  data: LibraryData
  current?: Playable
  recentLocal?: Playable
  onImport: () => void
  more: (track: Playable, playlist?: string) => void
  editPlaylist: (playlist?: Playlist) => void
  playlistActions: (playlist: Playlist) => void
}

function playlistTracks(data: LibraryData, id: string) {
  const byId = new Map(data.tracks.map(track => [track.id, track]))
  return data.entries.filter(entry => entry.playlistId === id).sort((a, b) => a.order - b.order).flatMap(entry => {
    const track = byId.get(entry.trackId)
    return track ? [localTrack(track)] : []
  })
}

export function Home({ data, current, recentLocal, onImport, more }: LibraryProps) {
  const position = useSyncExternalStore(player.subscribe, () => Math.floor(player.getState().position))
  const tracks = data.tracks.map(localTrack)
  const recent = data.history.flatMap(event => tracks.find(track => track.id === event.trackId) ?? []).slice(0, 6)
  const newest = tracks.slice(0, 5)
  const featured = current?.source === 'local' ? current : recentLocal ?? recent[0]
  const active = current?.id
  return <>
    <header className="page-header">
      <h1>Início</h1>
      {!!tracks.length && <button className="button secondary" onClick={onImport}><Upload size={17} /> Importar</button>}
    </header>
    {!tracks.length ? <>
      <section className="intro-hero">
        <div className="intro-content">
          <h2>Monte sua<br /> biblioteca.</h2>
          <p>Importe arquivos de áudio e ouça suas faixas mesmo sem internet.</p>
          <button className="button primary" onClick={onImport}><Upload size={19} /> Importar arquivos</button>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="record"><span className="record-label"><span /></span></span>
        </div>
      </section>
      <div className="home-discover">
        <div><h2>Descobrir</h2><p>Encontre músicas para tocar aqui e gravações livres para baixar.</p></div>
        <Link className="button secondary" to="/descobrir">Explorar catálogo</Link>
      </div>
    </> : <>
      {featured && <section className="section">
        <h2>Continuar ouvindo</h2>
        <div className="resume">
          <Artwork track={featured} />
          <div><strong>{featured.title}</strong><span>{featured.artist}</span>
            {active === featured.id && position > 0 && <span>{formatTime(position)} reproduzidos</span>}
          </div>
          <button className="round-play" title="Continuar reprodução" aria-label={`Continuar ${featured.title}`}
            onClick={() => active === featured.id ? player.play() : player.start(featured, tracks)}><Play fill="currentColor" size={22} /></button>
        </div>
      </section>}
      {!!recent.length && <section className="section"><h2>Recentes</h2>
        <TrackList tracks={recent} active={active} onPlay={track => player.start(track, recent)} onMore={more} />
      </section>}
      <section className="section"><div className="section-heading"><h2>Adicionadas recentemente</h2><Link to="/biblioteca">Biblioteca</Link></div>
        <TrackList tracks={newest} active={active} onPlay={track => player.start(track, tracks)} onMore={more} />
      </section>
      {!!data.playlists.length && <section className="section"><h2>Suas playlists</h2>
        <div className="collection-grid">{data.playlists.slice(0, 6).map(list => <Link key={list.id} className="playlist-link" to={`/playlist/${list.id}`}><ListMusic size={21} />{list.name}</Link>)}</div>
      </section>}
    </>}
  </>
}

const filters = ['Músicas', 'Baixadas', 'Álbuns', 'Artistas', 'Playlists', 'Favoritos'] as const
type Filter = typeof filters[number]

export function LibraryPage({ data, current, onImport, more, editPlaylist }: LibraryProps) {
  const [params, setParams] = useSearchParams()
  const [order, setOrder] = useState<'recent' | 'title'>('recent')
  const artist = params.get('artista')
  const albumKey = params.get('album')
  const rawFilter = params.get('filtro')
  const filter = filters.find(item => item === rawFilter) ?? 'Músicas'
  const active = current?.id
  const sorted = useMemo(() => order === 'recent' ? data.tracks : [...data.tracks].sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')), [data.tracks, order])
  const favoriteIds = new Set(data.favorites.map(favorite => favorite.trackId))
  const playable = sorted.filter(track => {
    if (artist !== null) return track.artist === artist
    if (albumKey !== null) return `${track.album}\0${track.artist}` === albumKey
    if (filter === 'Baixadas') return !!track.credit && !track.missingMedia
    return filter !== 'Favoritos' || favoriteIds.has(track.id)
  }).map(localTrack)
  const groupBy = (key: (track: Track) => string) => {
    const groups = new Map<string, Track[]>()
    for (const track of sorted) {
      const name = key(track)
      const group = groups.get(name)
      if (group) group.push(track)
      else groups.set(name, [track])
    }
    return groups
  }
  const detail = artist !== null || albumKey !== null
  const title = artist ?? albumKey?.split('\0')[0] ?? 'Biblioteca'
  return <>
    <header className="page-header">
      <div>{detail && <Link className="back-link" to={artist ? '/biblioteca?filtro=Artistas' : '/biblioteca?filtro=%C3%81lbuns'}><ArrowLeft size={17} /> Biblioteca</Link>}<h1>{title || 'Sem álbum'}</h1></div>
      {!detail && <button className="button primary" onClick={onImport}><Upload size={18} /> Importar arquivos</button>}
    </header>
    {!detail && <div className="library-tools">
      <div className="filter-bar" aria-label="Filtrar biblioteca">
        {filters.map(item => <button key={item} className={`chip ${item === filter ? 'selected' : ''}`} aria-pressed={item === filter}
          onClick={() => setParams(item === 'Músicas' ? {} : { filtro: item satisfies Filter })}>{item}</button>)}
      </div>
      <button className="icon-button muted" onClick={() => setOrder(order === 'recent' ? 'title' : 'recent')}
        title={order === 'recent' ? 'Ordenar por título' : 'Ordenar por data de importação'} aria-label={order === 'recent' ? 'Ordenar por título' : 'Ordenar por data de importação'}><ArrowDownUp size={19} /></button>
    </div>}
    {detail && playable.length > 0 && <div className="inline-actions">
      <button className="button primary" onClick={() => player.start(playable[0], playable)}><Play fill="currentColor" size={16} /> Tocar</button>
      <button className="button secondary" onClick={() => player.startShuffled(playable)}><Shuffle size={17} /> Aleatório</button>
    </div>}
    {!detail && filter === 'Playlists' ? <section className="section">
      <div className="section-heading"><h2>Suas playlists</h2><button className="button secondary" onClick={() => editPlaylist()}><Plus size={19} /> Nova playlist</button></div>
      {data.playlists.length ? <div className="playlist-grid">
        {data.playlists.map(list => <Link className="playlist-link" to={`/playlist/${list.id}`} key={list.id}>
          <ListMusic size={24} /><span><strong>{list.name}</strong><small>{data.entries.filter(entry => entry.playlistId === list.id).length} faixas</small></span>
        </Link>)}
      </div> : <Empty title="Nenhuma playlist" />}
    </section> : !data.tracks.length && filter !== 'Baixadas' ? <Empty title="Sua biblioteca está vazia" icon={<LibraryBig size={28} />}>
      <p>Importe arquivos de áudio para encontrá-los aqui.</p><button className="button secondary" onClick={onImport}><Upload size={17} /> Importar arquivos</button>
    </Empty> : !detail && filter === 'Álbuns' ? <section className="section">
      <h2>Álbuns</h2><div className="collection-grid">{[...groupBy(track => `${track.album}\0${track.artist}`)].map(([key, items]) => <CollectionTile
        key={key} title={items[0].album || 'Sem álbum'} subtitle={items[0].artist} track={localTrack(items[0])} action={() => setParams({ album: key })} />)}</div>
    </section> : !detail && filter === 'Artistas' ? <section className="section">
      <h2>Artistas</h2><div className="playlist-grid">{[...groupBy(track => track.artist)].map(([name, items]) => <button className="playlist-link" key={name} onClick={() => setParams({ artista: name })}>
        <UserRound size={23} /><span><strong>{name}</strong><small>{items.length} faixas</small></span>
      </button>)}</div>
    </section> : <section className="section">
      {!detail && <h2>{filter === 'Favoritos' || filter === 'Baixadas' ? filter : 'Faixas'}</h2>}
      {playable.length ? <TrackList tracks={playable} active={active} onPlay={track => player.start(track, playable)} onMore={more} />
        : <Empty title={filter === 'Baixadas' ? 'Nenhuma faixa baixada' : filter === 'Favoritos' ? 'Nenhum favorito' : 'Nenhuma faixa aqui'}
          icon={filter === 'Favoritos' ? <Heart size={29} /> : <Music2 size={28} />}>
          {filter === 'Baixadas' && <Link className="button secondary" to="/descobrir">Explorar faixas para baixar</Link>}
        </Empty>}
    </section>}
  </>
}

export function PlaylistPage({ data, current, more, playlistActions }: LibraryProps) {
  const { id } = useParams()
  const playlist = data.playlists.find(item => item.id === id)
  if (!playlist) return <Empty title="Playlist indisponível"><Link className="button secondary" to="/biblioteca?filtro=Playlists">Voltar às playlists</Link></Empty>
  const tracks = playlistTracks(data, playlist.id)
  return <>
    <header className="page-header"><div><Link className="back-link" to="/biblioteca?filtro=Playlists"><ArrowLeft size={17} /> Playlists</Link><h1>{playlist.name}</h1></div>
      <button className="icon-button secondary" aria-label="Opções da playlist" onClick={() => playlistActions(playlist)}><MoreHorizontal size={23} /></button>
    </header>
    <div className="inline-actions">
      <button className="button primary" disabled={!tracks.length} onClick={() => player.start(tracks[0], tracks)}><Play size={17} fill="currentColor" /> Tocar</button>
      <button className="button secondary" disabled={!tracks.length} onClick={() => player.startShuffled(tracks)}><Shuffle size={17} /> Aleatório</button>
    </div>
    <section className="section">
      {tracks.length ? <TrackList tracks={tracks} active={current?.id} onPlay={track => player.start(track, tracks)} onMore={track => more(track, playlist.id)} />
        : <Empty title="Sua playlist está vazia"><p>Abra as opções de uma faixa na Biblioteca para adicioná-la.</p><Link className="button secondary" to="/biblioteca">Abrir Biblioteca</Link></Empty>}
    </section>
  </>
}
