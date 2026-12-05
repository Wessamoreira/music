import { db } from './db'
import { cleanText } from './library'

export async function createPlaylist(name: string, trackIds: readonly string[] = []) {
  const cleaned = cleanText(name, '')
  if (!cleaned) throw new Error('Digite um nome para a playlist.')
  const id = crypto.randomUUID()
  const ids = [...new Set(trackIds)]
  await db.transaction('rw', db.playlists, db.entries, db.tracks, async () => {
    if (ids.length && (await db.tracks.bulkGet(ids)).some(track => !track)) {
      throw new Error('Uma das faixas saiu da biblioteca. Abra a coleção e tente novamente.')
    }
    await db.playlists.add({ id, name: cleaned, updatedAt: Date.now() })
    if (ids.length) await db.entries.bulkAdd(ids.map((trackId, order) => ({ trackId, playlistId: id, order })))
  })
  return id
}

export async function renamePlaylist(id: string, name: string) {
  const cleaned = cleanText(name, '')
  if (!cleaned) throw new Error('Digite um nome para a playlist.')
  await db.playlists.update(id, { name: cleaned, updatedAt: Date.now() })
}

export async function deletePlaylist(id: string) {
  await db.transaction('rw', db.playlists, db.entries, async () => {
    await db.entries.where('playlistId').equals(id).delete()
    await db.playlists.delete(id)
  })
}

export async function addToPlaylist(playlistId: string, trackId: string) {
  await db.transaction('rw', db.playlists, db.entries, db.tracks, async () => {
    if (!(await db.tracks.get(trackId)) || !(await db.playlists.get(playlistId))) {
      throw new Error('A faixa ou a playlist não está disponível.')
    }
    if (await db.entries.get([playlistId, trackId])) return
    const order = (await db.entries.where('playlistId').equals(playlistId).toArray())
      .reduce((highest, entry) => Math.max(highest, entry.order + 1), 0)
    await db.entries.add({ playlistId, trackId, order })
    await db.playlists.update(playlistId, { updatedAt: Date.now() })
  })
}

export async function changePlaylistOrder(playlistId: string, trackId: string, direction: number) {
  await db.transaction('rw', db.playlists, db.entries, async () => {
    const entries = (await db.entries.where('playlistId').equals(playlistId).toArray()).sort((a, b) => a.order - b.order)
    const index = entries.findIndex(entry => entry.trackId === trackId)
    const target = entries[index + direction]
    if (index < 0 || !target) return
    const current = entries[index]
    await db.entries.bulkPut([{ ...current, order: target.order }, { ...target, order: current.order }])
    await db.playlists.update(playlistId, { updatedAt: Date.now() })
  })
}
