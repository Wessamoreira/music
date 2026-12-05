import Dexie, { type Table } from 'dexie'
import type { CommonsCredit } from '../providers/commons-credit'
import type { MusicStyle } from '../music'

export interface Track {
  id: string
  title: string
  artist: string
  album: string
  albumArtist?: string
  trackNumber?: number
  discNumber?: number
  fileName?: string
  isrc?: string
  styles?: MusicStyle[]
  duration?: number
  bitrate?: number
  hash: string
  bytes: number
  mime: string
  extension: string
  addedAt: number
  backend: 'opfs' | 'indexeddb'
  credit?: CommonsCredit
  missingMedia?: boolean
}

export interface Playlist { id: string; name: string; updatedAt: number }
export interface PlaylistEntry { playlistId: string; trackId: string; order: number }
export interface Favorite { trackId: string; createdAt: number }
export interface PlayEvent { trackId: string; playedAt: number; count?: number }
export interface MusicProfile { id: 'music'; styles: MusicStyle[]; artists: string[] }
export type Theme = 'system' | 'dark' | 'light'
export type Repeat = 'off' | 'all' | 'one'

export interface PlaybackSnapshot {
  id: 'player'
  trackId: string
  queue: string[]
  order: string[]
  position: number
  shuffled: boolean
  repeat: Repeat
}

class LibraryDatabase extends Dexie {
  tracks!: Table<Track, string>
  audio!: Table<{ id: string; blob: Blob }, string>
  artwork!: Table<{ id: string; blob: Blob }, string>
  favorites!: Table<Favorite, string>
  playlists!: Table<Playlist, string>
  entries!: Table<PlaylistEntry, [string, string]>
  history!: Table<PlayEvent, string>
  preferences!: Table<{ id: 'theme'; value: Theme }, string>
  profiles!: Table<MusicProfile, string>
  playback!: Table<PlaybackSnapshot, string>
  journal!: Table<{ id: string; phase: 'write' | 'remove'; createdAt: number }, string>
  locks!: Table<{ id: string; owner: string; expires: number }, string>

  constructor() {
    super('acervo-library')
    this.version(1).stores({
      tracks: 'id,&hash,addedAt', audio: 'id', artwork: 'id',
      favorites: 'trackId,createdAt', playlists: 'id,updatedAt',
      entries: '[playlistId+trackId],playlistId,trackId',
      history: 'trackId,playedAt', preferences: 'id', playback: 'id',
      journal: 'id', locks: 'id',
    })
    this.version(2).stores({ profiles: 'id' })
  }
}

export const db = new LibraryDatabase()

const lockDuration = 120_000

export async function withLibraryWrite<T>(action: (assertOwner: () => Promise<void>) => Promise<T>): Promise<T> {
  if (navigator.locks) {
    return navigator.locks.request('acervo-library-write', () => action(async () => {}))
  }

  const owner = crypto.randomUUID()
  const id = 'library'
  await db.transaction('rw', db.locks, async () => {
    const current = await db.locks.get(id)
    if (current && current.expires > Date.now()) {
      throw new Error('Outra aba está alterando a biblioteca. Tente novamente em instantes.')
    }
    await db.locks.put({ id, owner, expires: Date.now() + lockDuration })
  })

  const assertOwner = async () => {
    const current = await db.locks.get(id)
    if (current?.owner !== owner || current.expires <= Date.now()) {
      throw new Error('A operação foi interrompida. Tente novamente.')
    }
  }
  const renew = window.setInterval(() => {
    void db.transaction('rw', db.locks, async () => {
      await assertOwner()
      await db.locks.update(id, { expires: Date.now() + lockDuration })
    }).catch(() => {})
  }, 20_000)

  try {
    return await action(assertOwner)
  } finally {
    window.clearInterval(renew)
    await db.transaction('rw', db.locks, async () => {
      if ((await db.locks.get(id))?.owner === owner) await db.locks.delete(id)
    }).catch(() => {})
  }
}
