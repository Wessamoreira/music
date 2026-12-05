import { ArrowLeft, ListPlus, Play, Shuffle } from 'lucide-react'
import { Link } from 'react-router'
import { albumOrder, type Album } from '../core/albums'
import { player, type Playable } from '../core/audio/player'
import { artistUrl } from '../core/music'
import { Artwork, Empty, TrackList } from '../design/components'

export function AlbumPage({ album, current, more, saveAsPlaylist }: {
  album?: Album
  current?: Playable
  more: (track: Playable) => void
  saveAsPlaylist: (title: string, tracks: Playable[]) => void
}) {
  if (!album) return <Empty title="Álbum indisponível na biblioteca">
    <Link className="button secondary" to="/biblioteca?filtro=%C3%81lbuns">Voltar aos álbuns</Link>
  </Empty>
  const tracks = albumOrder(album.tracks)
  const available = tracks.filter(track => !track.missingMedia)
  return <>
    <Link className="back-link artist-back" to="/biblioteca?filtro=%C3%81lbuns"><ArrowLeft size={17} /> Álbuns</Link>
    <header className="artist-hero album-hero">
      <Artwork track={tracks[0]} />
      <div>
        <h1>{album.title}</h1>
        <Link className="album-artist" to={artistUrl(album.artist)}>{album.artist}</Link>
        <p>{tracks.length === 1 ? '1 faixa' : `${tracks.length} faixas`} na biblioteca</p>
      </div>
    </header>
    <div className="inline-actions album-actions">
      {available.length > 0 && <>
        <button className="button primary" onClick={() => player.start(available[0], available)}><Play size={17} fill="currentColor" /> Tocar álbum</button>
        <button className="button secondary" aria-label="Tocar álbum no aleatório" onClick={() => player.startShuffled(available)}><Shuffle size={18} /></button>
      </>}
      <button className="button secondary" onClick={() => saveAsPlaylist(album.title, tracks)}><ListPlus size={19} /> Salvar álbum como playlist</button>
    </div>
    <section className="section">
      <h2>Músicas</h2>
      <TrackList tracks={tracks} active={current?.id} onPlay={track => player.start(track, available)} onMore={more} />
    </section>
  </>
}
