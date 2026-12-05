import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { db, type Favorite, type MusicProfile, type PlayEvent, type Playlist, type PlaylistEntry, type Theme, type Track } from '../core/storage/db'

export interface LibraryData {
  tracks: Track[]
  favorites: Favorite[]
  history: PlayEvent[]
  playlists: Playlist[]
  entries: PlaylistEntry[]
  theme: Theme
  profile?: MusicProfile
}

export function useLibrary() {
  const [data, setData] = useState<LibraryData>({
    tracks: [], favorites: [], history: [], playlists: [], entries: [], theme: 'system',
  })
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  useEffect(() => {
    const subscription = liveQuery(() => db.transaction('r', [db.tracks, db.favorites, db.history, db.playlists, db.entries, db.preferences, db.profiles], async () => ({
      tracks: await db.tracks.orderBy('addedAt').reverse().toArray(),
      favorites: await db.favorites.orderBy('createdAt').reverse().toArray(),
      history: await db.history.orderBy('playedAt').reverse().toArray(),
      playlists: await db.playlists.orderBy('updatedAt').reverse().toArray(),
      entries: await db.entries.toArray(),
      theme: (await db.preferences.get('theme'))?.value ?? 'system',
      profile: await db.profiles.get('music'),
    }))).subscribe({
      next(value) { setData(value); setStatus('ready') },
      error() { setStatus('error') },
    })
    return () => subscription.unsubscribe()
  }, [])
  return { data, status }
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}
