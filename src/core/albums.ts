import { artistKey } from './music'
import { searchKey } from './search'
import type { Track } from './storage/db'

export interface Album {
  key: string
  title: string
  artist: string
  tracks: Track[]
}

export function albumArtist(track: Track) {
  return track.albumArtist || track.artist
}

function albumKey(title: string, artist: string) {
  return `${searchKey(title)}\0${artistKey(artist)}`
}

export function albumUrl(key: string) {
  return '/biblioteca?' + new URLSearchParams({ album: key })
}

export function groupAlbums(tracks: readonly Track[]) {
  const albums = new Map<string, Album>()
  for (const track of tracks) {
    if (!track.album) continue
    const artist = albumArtist(track)
    const key = albumKey(track.album, artist)
    const group = albums.get(key)
    if (group) group.tracks.push(track)
    else albums.set(key, { key, title: track.album, artist, tracks: [track] })
  }
  return albums
}

export function findAlbum(tracks: readonly Track[], key: string) {
  const [title, artist] = key.split('\0')
  if (artist === undefined) return
  const normalized = albumKey(title, artist)
  const albums = groupAlbums(tracks)
  const direct = albums.get(normalized)
  if (direct) return direct
  const legacy = tracks.find(track => albumKey(track.album, track.artist) === normalized)
  if (legacy) return albums.get(albumKey(legacy.album, albumArtist(legacy)))
}

const byName = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

export function albumOrder(tracks: readonly Track[]) {
  return [...tracks].sort((first, second) =>
    (first.discNumber ?? 1) - (second.discNumber ?? 1) ||
    (first.trackNumber ?? Number.MAX_SAFE_INTEGER) - (second.trackNumber ?? Number.MAX_SAFE_INTEGER) ||
    byName.compare(first.fileName ?? first.title, second.fileName ?? second.title) ||
    byName.compare(first.title, second.title))
}
