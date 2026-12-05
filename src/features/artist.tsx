import { ArrowLeft, Check, Play, Plus, Upload, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { LibraryData } from '../app/hooks'
import { albumArtist, albumUrl, groupAlbums } from '../core/albums'
import { player, type Playable } from '../core/audio/player'
import { artistKey } from '../core/music'
import { youtubeClips, type YouTubeClip } from '../core/providers/youtube'
import { toggleArtist } from '../core/storage/profile'
import { Artwork, CollectionTile, Empty, TrackList } from '../design/components'
import { ClipGrid } from './clips'

export function ArtistPage({ name, data, current, more, onImport, online, onOpenClip }: {
  name: string
  data: LibraryData
  current?: Playable
  more: (track: Playable) => void
  onImport: () => void
  online: boolean
  onOpenClip: (clip: YouTubeClip) => void
}) {
  const [limit, setLimit] = useState(20)
  const [albumLimit, setAlbumLimit] = useState(12)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const key = artistKey(name)
  const tracks = data.tracks.filter(track => artistKey(track.artist) === key || artistKey(albumArtist(track)) === key)
  const playable = tracks.filter(track => !track.missingMedia)
  const clips = youtubeClips.filter(clip => clip.artist && artistKey(clip.artist) === key)
  const followed = !!data.profile?.artists.some(artist => artistKey(artist) === key)
  const displayName = tracks.find(track => artistKey(track.artist) === key)?.artist
    ?? tracks.find(track => track.albumArtist && artistKey(track.albumArtist) === key)?.albumArtist
    ?? clips[0]?.artist ?? name
  const albums = [...groupAlbums(tracks).values()]

  async function follow() {
    setSaving(true)
    setError('')
    try { await toggleArtist(displayName) }
    catch { setError('Não foi possível atualizar o artista seguido.') }
    finally { setSaving(false) }
  }

  return <>
    <Link className="back-link artist-back" to="/biblioteca?filtro=Artistas"><ArrowLeft size={17} /> Biblioteca</Link>
    <header className="artist-hero">
      {tracks.length ? <Artwork track={tracks[0]} /> : <span className="artist-placeholder" aria-hidden="true"><UserRound size={40} /></span>}
      <div>
        <h1>{displayName}</h1>
        <div className="inline-actions">
          {playable.length > 0 && <button className="button primary" onClick={() => player.start(playable[0], playable)}><Play size={17} fill="currentColor" /> Tocar</button>}
          {(tracks.length > 0 || clips.length > 0 || followed) && displayName !== 'Artista desconhecido' &&
            <button className="button secondary" disabled={saving} aria-pressed={followed} onClick={() => void follow()}>
              {followed ? <Check size={17} /> : <Plus size={17} />} {followed ? 'Seguindo' : 'Seguir'}
            </button>}
        </div>
      </div>
    </header>
    {error && <p className="message" role="alert">{error}</p>}
    {albums.length > 0 && <section className="section">
      <h2>Álbuns e singles na biblioteca</h2>
      <div className="collection-grid">{albums.slice(0, albumLimit).map(album => <CollectionTile
        key={album.key} title={album.title} subtitle={album.artist} track={album.tracks[0]} to={albumUrl(album.key)} />)}</div>
      {albumLimit < albums.length && <button className="button secondary section-more" onClick={() => setAlbumLimit(value => value + 12)}>Carregar mais álbuns</button>}
    </section>}
    {tracks.length ? <section className="section">
      <h2>Músicas na biblioteca</h2>
      <TrackList tracks={tracks.slice(0, limit)} active={current?.id} onPlay={track => player.start(track, playable)} onMore={more} />
      {limit < tracks.length && <button className="button secondary section-more" onClick={() => setLimit(value => value + 20)}>Carregar mais músicas</button>}
    </section> : <Empty title="Áudio indisponível na biblioteca">
      <button className="button secondary" onClick={onImport}><Upload size={17} /> Importar arquivos</button>
    </Empty>}
    {online && clips.length > 0 && <section className="section">
      <div className="section-heading"><h2>Clipes da seleção</h2><span className="clip-platform">YouTube</span></div>
      <ClipGrid clips={clips} onOpen={onOpenClip} />
    </section>}
  </>
}
