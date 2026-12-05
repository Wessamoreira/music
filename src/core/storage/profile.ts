import { artistKey, type MusicStyle } from '../music'
import { db, type MusicProfile } from './db'

const emptyProfile: MusicProfile = { id: 'music', styles: [], artists: [] }

export async function saveMusicStyles(styles: MusicStyle[], follow: string[] = []) {
  await db.transaction('rw', db.profiles, async () => {
    const profile = await db.profiles.get('music') ?? emptyProfile
    const artists = [...new Map([...profile.artists, ...follow].map(name => [artistKey(name), name])).values()]
    await db.profiles.put({ ...profile, artists, styles })
  })
}

export async function toggleArtist(name: string) {
  await db.transaction('rw', db.profiles, async () => {
    const profile = await db.profiles.get('music') ?? emptyProfile
    const key = artistKey(name)
    const artists = profile.artists.filter(artist => artistKey(artist) !== key)
    if (artists.length === profile.artists.length) artists.push(name)
    await db.profiles.put({ ...profile, artists })
  })
}
