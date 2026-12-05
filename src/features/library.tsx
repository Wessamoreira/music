import { useMemo, useState } from 'react'
import { ArrowDownUp, ArrowLeft, Heart, LibraryBig, ListMusic, MoreHorizontal, Music2, Play, Plus, Shuffle, Upload, UserRound } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import type { LibraryData } from '../app/hooks'
import { player, type Playable } from '../core/audio/player'
import { artistKey } from '../core/music'
import type { YouTubeClip } from '../core/providers/youtube'
import type { Playlist, Track } from '../core/storage/db'
import { CollectionTile, Empty, TrackList } from '../design/components'
import { ArtistPage } from './artist'

type LibraryProps = {
  data: LibraryData
  current?: Playable
  onImport: () => void
  more: (track: Playable, playlist?: string) => void
  editPlaylist: (playlist?: Playlist) => void
  playlistActions: (playlist: Playlist) => void
}

function playlistTracks(data: LibraryData, id: string) {
  const byId = new Map(data.tracks.map(track => [track.id, track]))
  return data.entries.filter(entry => entry.playlistId === id).sort((a, b) => a.order - b.order).flatMap(entry => {
    const track = byId.get(entry.trackId)
    return track ? [track] : []
  })
}

const filters = ['Músicas', 'Offline', 'Álbuns', 'Artistas', 'Playlists', 'Favoritos'] as const
type Filter = typeof filters[number]

export function LibraryPage({ data, current, onImport, more, editPlaylist, online, onOpenClip }: LibraryProps & {
  online: boolean
  onOpenClip: (clip: YouTubeClip) => void
}) {
  const [params, setParams] = useSearchParams()
  const [order, setOrder] = useState<'recent' | 'title'>('recent')
  const artist = params.get('artista')?.trim().slice(0, 250)
  const albumKey = params.get('album')
  const rawFilter = params.get('filtro')
  const filter = rawFilter === 'Baixadas' ? 'Offline' : filters.find(item => item === rawFilter) ?? 'Músicas'
  const active = current?.id
  const sorted = useMemo(() => order === 'recent' ? data.tracks : [...data.tracks].sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')), [data.tracks, order])
  const favoriteIds = new Set(data.favorites.map(favorite => favorite.trackId))
  const playable = sorted.filter(track => {
    if (albumKey !== null) return `${track.album}\0${track.artist}` === albumKey
    if (filter === 'Offline') return !track.missingMedia
    return filter !== 'Favoritos' || favoriteIds.has(track.id)
  })
  const available = playable.filter(track => !track.missingMedia)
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
  if (artist) return <ArtistPage key={artistKey(artist)} name={artist} data={data} current={current} more={more}
    onImport={onImport} online={online} onOpenClip={onOpenClip} />
  const detail = albumKey !== null
  const title = albumKey?.split('\0')[0] ?? 'Biblioteca'
  return <>
    <header className="page-header">
      <div>{detail && <Link className="back-link" to="/biblioteca?filtro=%C3%81lbuns"><ArrowLeft size={17} /> Biblioteca</Link>}<h1>{title || 'Sem álbum'}</h1></div>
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
    {detail && available.length > 0 && <div className="inline-actions">
      <button className="button primary" onClick={() => player.start(available[0], available)}><Play fill="currentColor" size={16} /> Tocar</button>
      <button className="button secondary" onClick={() => player.startShuffled(available)}><Shuffle size={17} /> Aleatório</button>
    </div>}
    {!detail && filter === 'Playlists' ? <section className="section">
      <div className="section-heading"><h2>Suas playlists</h2><button className="button secondary" onClick={() => editPlaylist()}><Plus size={19} /> Nova playlist</button></div>
      {data.playlists.length ? <div className="playlist-grid">
        {data.playlists.map(list => <Link className="playlist-link" to={`/playlist/${list.id}`} key={list.id}>
          <ListMusic size={24} /><span><strong>{list.name}</strong><small>{data.entries.filter(entry => entry.playlistId === list.id).length} faixas</small></span>
        </Link>)}
      </div> : <Empty title="Nenhuma playlist" />}
    </section> : !data.tracks.length && filter !== 'Offline' ? <Empty title="Sua biblioteca está vazia" icon={<LibraryBig size={28} />}>
      <p>Importe arquivos de áudio para encontrá-los aqui.</p><button className="button secondary" onClick={onImport}><Upload size={17} /> Importar arquivos</button>
    </Empty> : !detail && filter === 'Álbuns' ? <section className="section">
      <h2>Álbuns</h2><div className="collection-grid">{[...groupBy(track => `${track.album}\0${track.artist}`)].map(([key, items]) => <CollectionTile
        key={key} title={items[0].album || 'Sem álbum'} subtitle={items[0].artist} track={items[0]} action={() => setParams({ album: key })} />)}</div>
    </section> : !detail && filter === 'Artistas' ? <section className="section">
      <h2>Artistas</h2><div className="playlist-grid">{[...groupBy(track => track.artist)].map(([name, items]) => <button className="playlist-link" key={name} onClick={() => setParams({ artista: name })}>
        <UserRound size={23} /><span><strong>{name}</strong><small>{items.length} faixas</small></span>
      </button>)}</div>
    </section> : <section className="section">
      {!detail && <h2>{filter === 'Favoritos' || filter === 'Offline' ? filter : 'Faixas'}</h2>}
      {playable.length ? <TrackList tracks={playable} active={active} onPlay={track => player.start(track, playable)} onMore={more} />
        : <Empty title={filter === 'Offline' ? 'Nenhuma faixa salva offline' : filter === 'Favoritos' ? 'Nenhum favorito' : 'Nenhuma faixa aqui'}
          icon={filter === 'Favoritos' ? <Heart size={29} /> : <Music2 size={28} />}>
          {filter === 'Offline' && <button className="button secondary" onClick={onImport}><Upload size={17} /> Importar arquivos</button>}
        </Empty>}
    </section>}
  </>
}

export function PlaylistPage({ data, current, more, playlistActions }: LibraryProps) {
  const { id } = useParams()
  const playlist = data.playlists.find(item => item.id === id)
  if (!playlist) return <Empty title="Playlist indisponível"><Link className="button secondary" to="/biblioteca?filtro=Playlists">Voltar às playlists</Link></Empty>
  const tracks = playlistTracks(data, playlist.id)
  const available = tracks.filter(track => !track.missingMedia)
  return <>
    <header className="page-header"><div><Link className="back-link" to="/biblioteca?filtro=Playlists"><ArrowLeft size={17} /> Playlists</Link><h1>{playlist.name}</h1></div>
      <button className="icon-button secondary" aria-label="Opções da playlist" onClick={() => playlistActions(playlist)}><MoreHorizontal size={23} /></button>
    </header>
    <div className="inline-actions">
      <button className="button primary" disabled={!available.length} onClick={() => player.start(available[0], available)}><Play size={17} fill="currentColor" /> Tocar</button>
      <button className="button secondary" disabled={!available.length} onClick={() => player.startShuffled(available)}><Shuffle size={17} /> Aleatório</button>
    </div>
    <section className="section">
      {tracks.length ? <TrackList tracks={tracks} active={current?.id} onPlay={track => player.start(track, tracks)} onMore={track => more(track, playlist.id)} />
        : <Empty title="Sua playlist está vazia"><p>Abra as opções de uma faixa na Biblioteca para adicioná-la.</p><Link className="button secondary" to="/biblioteca">Abrir Biblioteca</Link></Empty>}
    </section>
  </>
}
