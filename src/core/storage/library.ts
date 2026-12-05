import { db, type Track, withLibraryWrite } from './db'
import { chooseMediaBackend, discardStagedMedia, getMedia, stageMedia } from './media'
import { inspect } from '../../workers/inspect'
import { stylesFromTags } from '../music'

export const audioTypes: Record<string, string> = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac',
  wav: 'audio/wav', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/ogg', webm: 'audio/webm',
}

export const formatError = (error: unknown) => {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return 'Sem espaço suficiente no armazenamento deste navegador.'
  }
  if (error instanceof Error) return error.message
  return 'Não foi possível concluir a operação.'
}

export function cleanText(text: string | undefined, fallback: string) {
  return (text || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 250) || fallback
}

function positiveInteger(value: number | undefined) {
  return value !== undefined && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

function audioOnlyMetadata(media: Blob, signal?: AbortSignal) {
  return new Promise<number | undefined>((resolve, reject) => {
    signal?.throwIfAborted()
    const audio = document.createElement('audio')
    const url = URL.createObjectURL(media)
    const timeout = window.setTimeout(() => finish(new Error('Não foi possível ler o áudio a tempo.')), 12_000)
    function finish(error?: unknown) {
      const duration = Number.isFinite(audio.duration) ? audio.duration : undefined
      window.clearTimeout(timeout)
      signal?.removeEventListener('abort', abort)
      audio.onloadedmetadata = null
      audio.onerror = null
      audio.removeAttribute('src')
      audio.load()
      URL.revokeObjectURL(url)
      if (error) reject(error)
      else resolve(duration)
    }
    function abort() { finish(signal?.reason ?? new DOMException('Cancelado', 'AbortError')) }
    signal?.addEventListener('abort', abort, { once: true })
    audio.onloadedmetadata = () => finish()
    audio.onerror = () => finish(new Error('Este arquivo está inválido ou usa um formato que o navegador não toca.'))
    audio.preload = 'metadata'
    audio.src = url
  })
}

export async function importTrack(file: File, signal?: AbortSignal): Promise<'added' | 'duplicate'> {
  const extension = file.name.split('.').at(-1)?.toLowerCase() || ''
  const mime = audioTypes[extension]
  if (!Object.hasOwn(audioTypes, extension) || !file.size) throw new Error('Selecione um arquivo de áudio válido.')
  if (file.type.startsWith('video/') || file.type.startsWith('image/')) throw new Error('Escolha um arquivo de áudio.')
  const blob = file.slice(0, file.size, mime)
  const details = await inspect(blob, true, signal)
  const detectedStyles = stylesFromTags(details.genres ?? [])
  const albumMetadata = {
    albumArtist: cleanText(details.albumArtist, '') || undefined,
    trackNumber: positiveInteger(details.trackNumber),
    discNumber: positiveInteger(details.discNumber),
    fileName: cleanText(file.name, '') || undefined,
  }
  signal?.throwIfAborted()

  return withLibraryWrite(async (assertOwner) => {
    const existing = await db.tracks.where('hash').equals(details.hash).first()
    if (existing && await getMedia(existing).catch(() => null)) {
      signal?.throwIfAborted()
      if ((!existing.styles && detectedStyles.length) ||
          Object.entries(albumMetadata).some(([key, value]) => value !== undefined && existing[key as keyof typeof albumMetadata] === undefined)) {
        await db.transaction('rw', db.tracks, db.locks, async () => {
          await assertOwner()
          const stored = await db.tracks.get(existing.id)
          if (!stored) return
          await db.tracks.update(existing.id, {
            albumArtist: stored.albumArtist ?? albumMetadata.albumArtist,
            trackNumber: stored.trackNumber ?? albumMetadata.trackNumber,
            discNumber: stored.discNumber ?? albumMetadata.discNumber,
            fileName: stored.fileName ?? albumMetadata.fileName,
            styles: stored.styles ?? (detectedStyles.length ? detectedStyles : undefined),
          })
        })
      }
      return 'duplicate'
    }
    const duration = await audioOnlyMetadata(blob, signal)
    const backend = await chooseMediaBackend()
    const id = crypto.randomUUID()
    const track: Track = {
      id, backend, hash: details.hash, mime, extension, duration: duration ?? details.duration,
      artist: existing?.credit?.author ?? cleanText(details.artist, 'Artista desconhecido'),
      title: existing?.credit?.title ?? cleanText(details.title, cleanText(file.name.replace(/\.[^.]+$/, ''), 'Faixa sem título')),
      album: cleanText(details.album, ''),
      ...albumMetadata,
      isrc: cleanText(details.isrc, '') || undefined,
      styles: existing?.styles ?? (detectedStyles.length ? detectedStyles : undefined),
      bitrate: details.bitrate,
      bytes: blob.size, addedAt: Date.now(),
      credit: existing?.credit,
    }
    try {
      if (backend === 'opfs') {
        await assertOwner()
        await stageMedia(id, blob, signal)
      }
      signal?.throwIfAborted()
      await db.transaction('rw', [db.tracks, db.audio, db.artwork, db.entries, db.favorites, db.history, db.playback, db.journal, db.locks], async () => {
        await assertOwner()
        if (existing) {
          if (existing.backend === 'opfs') await db.journal.put({ id: existing.id, phase: 'remove', createdAt: Date.now() })
          await db.tracks.delete(existing.id)
          await db.audio.delete(existing.id)
          await db.artwork.delete(existing.id)
          const references = await db.entries.where('trackId').equals(existing.id).toArray()
          for (const entry of references) {
            await db.entries.delete([entry.playlistId, existing.id])
            await db.entries.put({ ...entry, trackId: id })
          }
          const favorite = await db.favorites.get(existing.id)
          if (favorite) {
            await db.favorites.delete(existing.id)
            await db.favorites.put({ ...favorite, trackId: id })
          }
          const played = await db.history.get(existing.id)
          if (played) {
            await db.history.delete(existing.id)
            await db.history.put({ ...played, trackId: id })
          }
          const snapshot = await db.playback.get('player')
          if (snapshot) {
            const remap = (trackId: string) => trackId === existing.id ? id : trackId
            await db.playback.put({ ...snapshot, trackId: remap(snapshot.trackId), queue: snapshot.queue.map(remap), order: snapshot.order.map(remap) })
          }
        }
        if (backend === 'indexeddb') await db.audio.add({ id, blob })
        if (details.artwork) await db.artwork.put({ id, blob: details.artwork })
        await db.tracks.add(track)
        await db.journal.delete(id)
      })
    } catch (error) {
      if (backend === 'opfs') await discardStagedMedia(id).catch(() => {})
      throw error
    }
    if (existing?.backend === 'opfs') await discardStagedMedia(existing.id).catch(() => {})
    return 'added'
  })
}

export async function removeTrack(id: string) {
  await withLibraryWrite(async (assertOwner) => {
    const track = await db.tracks.get(id)
    if (!track) return
    await db.transaction('rw', [db.tracks, db.audio, db.artwork, db.favorites, db.entries, db.history, db.playback, db.journal, db.locks], async () => {
      await assertOwner()
      if (track.backend === 'opfs') await db.journal.put({ id, phase: 'remove', createdAt: Date.now() })
      await db.tracks.delete(id)
      await db.audio.delete(id)
      await db.artwork.delete(id)
      await db.favorites.delete(id)
      await db.entries.where('trackId').equals(id).delete()
      await db.history.delete(id)
      const snapshot = await db.playback.get('player')
      if (snapshot?.trackId === id) await db.playback.delete('player')
      else if (snapshot) await db.playback.put({ ...snapshot, queue: snapshot.queue.filter(item => item !== id), order: snapshot.order.filter(item => item !== id) })
    })
    if (track.backend === 'opfs') await discardStagedMedia(id).catch(() => {})
  })
}

export async function toggleFavorite(trackId: string) {
  await db.transaction('rw', db.favorites, db.tracks, async () => {
    if (await db.favorites.get(trackId)) await db.favorites.delete(trackId)
    else if (await db.tracks.get(trackId)) await db.favorites.add({ trackId, createdAt: Date.now() })
  })
}
