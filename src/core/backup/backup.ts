import { BlobReader, BlobWriter, TextReader, TextWriter, ZipReader, ZipWriter, type Entry } from '@zip.js/zip.js'
import { db, type Favorite, type MusicProfile, type PlayEvent, type Playlist, type PlaylistEntry, type Theme, type Track, withLibraryWrite } from '../storage/db'
import { audioTypes } from '../storage/library'
import { chooseMediaBackend, discardStagedMedia, getMedia, stageMedia } from '../storage/media'
import { inspect } from '../../workers/inspect'
import { readCommonsCredit } from '../providers/commons-credit'
import { artistKey, isMusicStyle } from '../music'

const maximumMedia = 128 * 1024 * 1024
const maximumMetadata = 8 * 1024 * 1024
const maximumArchive = maximumMedia + maximumMetadata + 16 * 1024 * 1024
const maximumEntries = 20_000
const idPattern = /^[a-f0-9-]{36}$/i
const hashPattern = /^[a-f0-9]{64}$/i

type BackupTrack = Omit<Track, 'backend'> & { media: boolean }
interface BackupData {
  tracks: BackupTrack[]
  playlists: Playlist[]
  entries: PlaylistEntry[]
  favorites: Favorite[]
  history: PlayEvent[]
  theme: Theme
  profile?: MusicProfile
}
type ZipFile = Extract<Entry, { directory: false }>
type Progress = (status: string) => void

export async function exportBackup(complete: boolean, progress: Progress, signal?: AbortSignal) {
  const data = await db.transaction('r', [db.tracks, db.playlists, db.entries, db.favorites, db.history, db.preferences, db.profiles], async () => ({
    tracks: await db.tracks.toArray(),
    playlists: await db.playlists.toArray(),
    entries: await db.entries.toArray(),
    favorites: await db.favorites.toArray(),
    history: await db.history.toArray(),
    theme: (await db.preferences.get('theme'))?.value ?? 'system',
    profile: await db.profiles.get('music'),
  }))
  if (complete && data.tracks.reduce((total, track) => total + track.bytes, 0) > maximumMedia) {
    throw new Error('O backup completo desta versão aceita até 128 MiB de áudio. Exporte os dados da biblioteca ou reduza o tamanho da coleção.')
  }
  if (data.tracks.length * 2 + 2 > maximumEntries) throw new Error('A biblioteca é grande demais para este formato de exportação.')
  const writer = new ZipWriter(new BlobWriter('application/zip'), { useWebWorkers: false, level: 0 })
  const tracks: BackupTrack[] = []
  let artworkBytes = 0
  try {
    for (const track of data.tracks) {
      signal?.throwIfAborted()
      const { backend: _backend, ...portable } = track
      progress(`Preparando ${tracks.length + 1} de ${data.tracks.length} faixas…`)
      let media = false
      if (complete) {
        const blob = await getMedia(track).catch(() => undefined)
        if (blob) {
          if (blob.size !== track.bytes) throw new Error(`A cópia local de “${track.title}” está incompleta.`)
          await writer.add(`media/${track.id}.${track.extension}`, new BlobReader(blob), { signal })
          media = true
        }
        const artwork = await db.artwork.get(track.id)
        if (artwork?.blob.type === 'image/webp' && artwork.blob.size <= 512 * 1024) {
          artworkBytes += artwork.blob.size
          if (artworkBytes > 15 * 1024 * 1024) throw new Error('As capas somam mais de 15 MiB. Exporte somente os dados da biblioteca.')
          await writer.add(`artwork/${track.id}.webp`, new BlobReader(artwork.blob), { signal })
        }
      }
      tracks.push({ ...portable, media })
    }
    signal?.throwIfAborted()
    const metadata = JSON.stringify({ ...data, tracks } satisfies BackupData)
    if (new Blob([metadata]).size > maximumMetadata) throw new Error('O índice do backup ultrapassou o limite de tamanho.')
    await writer.add('manifest.json', new TextReader(JSON.stringify({
      formatVersion: 1, createdAt: new Date().toISOString(), tracks: tracks.length, audio: tracks.filter(track => track.media).length,
    })))
    await writer.add('metadata.json', new TextReader(metadata), { signal })
    return { blob: await writer.close(), missing: complete ? tracks.filter(track => !track.media).length : 0 }
  } catch (error) {
    await writer.close().catch(() => {})
    throw error
  }
}

function jsonObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Metadados de backup inválidos.')
  return value as Record<string, unknown>
}

function jsonText(value: string) {
  try { return JSON.parse(value) as unknown } catch { throw new Error('O ZIP contém metadados inválidos.') }
}

function list(value: unknown) {
  if (!Array.isArray(value) || value.length > maximumEntries) throw new Error('Uma lista do backup está fora do limite.')
  return value.map(jsonObject)
}

function text(value: unknown, maximum = 250) {
  if (typeof value !== 'string' || value.length > maximum || /[\u0000-\u001f\u007f]/.test(value)) throw new Error('Texto inválido no backup.')
  return value
}

function id(value: unknown) {
  const result = text(value, 36)
  if (!idPattern.test(result)) throw new Error('Identificador inválido no backup.')
  return result
}

function positive(value: unknown, maximum = Number.MAX_SAFE_INTEGER) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > maximum) throw new Error('Número inválido no backup.')
  return value
}

function optionalIndex(value: unknown) {
  if (value === undefined) return
  const index = positive(value)
  if (!Number.isSafeInteger(index) || index < 1) throw new Error('Número de faixa ou disco inválido no backup.')
  return index
}

function parseStyles(value: unknown) {
  if (!Array.isArray(value) || value.length > 3 || !value.every(isMusicStyle)) throw new Error('Estilos musicais inválidos no backup.')
  return [...new Set(value)]
}

function parseProfile(value: unknown): MusicProfile | undefined {
  if (value === undefined) return
  const item = jsonObject(value)
  if (!Array.isArray(item.artists) || item.artists.length > maximumEntries) throw new Error('Artistas seguidos inválidos no backup.')
  const artists = item.artists.map(name => text(name).trim())
  if (artists.some(name => !artistKey(name))) throw new Error('Artistas seguidos inválidos no backup.')
  return { id: 'music', styles: parseStyles(item.styles), artists: [...new Map(artists.map(name => [artistKey(name), name])).values()] }
}

function parseBackup(value: unknown): BackupData {
  const data = jsonObject(value)
  const tracks = list(data.tracks).map(track => {
    const extension = text(track.extension, 8)
    if (!Object.hasOwn(audioTypes, extension) || audioTypes[extension] !== track.mime) throw new Error('Formato de áudio inválido no backup.')
    const hash = text(track.hash, 64)
    if (!hashPattern.test(hash) || typeof track.media !== 'boolean') throw new Error('Uma faixa está incompleta no manifesto.')
    const credit = readCommonsCredit(track.credit)
    if (track.credit !== undefined && !credit) throw new Error('Uma faixa tem créditos ou licença inválidos no backup.')
    return {
      id: id(track.id), title: text(track.title), artist: text(track.artist), album: text(track.album),
      albumArtist: track.albumArtist === undefined ? undefined : text(track.albumArtist),
      trackNumber: optionalIndex(track.trackNumber),
      discNumber: optionalIndex(track.discNumber),
      fileName: track.fileName === undefined ? undefined : text(track.fileName),
      isrc: track.isrc === undefined ? undefined : text(track.isrc),
      styles: track.styles === undefined ? undefined : parseStyles(track.styles),
      duration: track.duration === undefined ? undefined : positive(track.duration),
      bitrate: track.bitrate === undefined ? undefined : positive(track.bitrate),
      media: track.media, extension, hash, mime: audioTypes[extension],
      bytes: positive(track.bytes), addedAt: positive(track.addedAt), credit,
    }
  })
  const playlists = list(data.playlists).map(item => ({ id: id(item.id), name: text(item.name), updatedAt: positive(item.updatedAt) }))
  const entries = list(data.entries).map(item => ({ trackId: id(item.trackId), playlistId: id(item.playlistId), order: positive(item.order) }))
  const favorites = list(data.favorites).map(item => ({ trackId: id(item.trackId), createdAt: positive(item.createdAt) }))
  const history = list(data.history).map(item => {
    const count = item.count === undefined ? undefined : positive(item.count)
    if (count !== undefined && !Number.isSafeInteger(count)) throw new Error('Contagem de escutas inválida no backup.')
    return { trackId: id(item.trackId), playedAt: positive(item.playedAt), count }
  })
  const trackIds = new Set(tracks.map(track => track.id))
  const playlistIds = new Set(playlists.map(playlist => playlist.id))
  if (trackIds.size !== tracks.length || playlistIds.size !== playlists.length || new Set(tracks.map(track => track.hash)).size !== tracks.length) {
    throw new Error('O backup contém identificadores duplicados.')
  }
  if ([...entries, ...favorites, ...history].some(item => !trackIds.has(item.trackId)) ||
      entries.some(item => !playlistIds.has(item.playlistId))) throw new Error('O backup contém referências inválidas.')
  if (data.theme !== 'dark' && data.theme !== 'light' && data.theme !== 'system') throw new Error('Tema inválido no backup.')
  return { tracks, playlists, entries, favorites, history, theme: data.theme, profile: parseProfile(data.profile) }
}

async function readArchive(file: File) {
  if (!file.size || file.size > maximumArchive) throw new Error('Selecione um backup ZIP de até 152 MiB.')
  const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false })
  try {
    const files = new Map<string, ZipFile>()
    const entries = await reader.getEntries()
    if (entries.length > maximumEntries) throw new Error('O ZIP tem entradas acima do limite.')
    let uncompressed = 0
    for (const entry of entries) {
      if (entry.directory || entry.encrypted || files.has(entry.filename)) throw new Error('O ZIP contém uma entrada não permitida.')
      if (!/^(manifest\.json|metadata\.json|media\/[a-f0-9-]{36}\.[a-z0-9]{1,8}|artwork\/[a-f0-9-]{36}\.webp)$/i.test(entry.filename)) {
        throw new Error('O ZIP contém um caminho inválido.')
      }
      uncompressed += entry.uncompressedSize
      if (uncompressed > maximumArchive || !Number.isSafeInteger(uncompressed)) throw new Error('O conteúdo descompactado excede o limite.')
      files.set(entry.filename, entry)
    }
    const manifestFile = files.get('manifest.json')
    const metadataFile = files.get('metadata.json')
    if (!manifestFile || !metadataFile || manifestFile.uncompressedSize > 64 * 1024 || metadataFile.uncompressedSize > maximumMetadata) {
      throw new Error('O ZIP não contém um manifesto e um índice válidos.')
    }
    const manifest = jsonObject(jsonText(await manifestFile.getData(new TextWriter(), { checkSignature: true })))
    if (manifest.formatVersion !== 1) throw new Error('Esta versão de backup não é compatível.')
    const data = parseBackup(jsonText(await metadataFile.getData(new TextWriter(), { checkSignature: true })))
    if (manifest.tracks !== data.tracks.length || manifest.audio !== data.tracks.filter(track => track.media).length) throw new Error('As contagens do backup não conferem.')
    const allowed = new Set(['manifest.json', 'metadata.json'])
    let audioBytes = 0
    for (const track of data.tracks) {
      const artwork = `artwork/${track.id}.webp`
      if (files.has(artwork)) {
        allowed.add(artwork)
        if (files.get(artwork)!.uncompressedSize > 512 * 1024) throw new Error('O backup contém uma capa grande demais.')
      }
      if (!track.media) continue
      const name = `media/${track.id}.${track.extension}`
      allowed.add(name)
      if (files.get(name)?.uncompressedSize !== track.bytes || track.bytes <= 0) throw new Error('O áudio do backup está incompleto.')
      audioBytes += track.bytes
    }
    if (audioBytes > maximumMedia || allowed.size !== files.size) throw new Error('O backup contém arquivos extras ou acima do limite.')
    return { reader, data, files, audioBytes }
  } catch (error) {
    await reader.close().catch(() => {})
    throw error
  }
}

export async function previewBackup(file: File) {
  const { reader, data, audioBytes } = await readArchive(file)
  await reader.close()
  return { tracks: data.tracks.length, playlists: data.playlists.length, audio: data.tracks.filter(track => track.media).length, audioBytes }
}

export async function restoreBackup(file: File, replace: boolean, progress: Progress, signal?: AbortSignal) {
  const { reader, data, files } = await readArchive(file)
  try {
    await withLibraryWrite(async (assertOwner) => {
      const backend = await chooseMediaBackend()
      const currentTracks = await db.tracks.toArray()
      const existing = new Map((replace ? [] : currentTracks).map(track => [track.hash, track]))
      const oldPlaylists = new Map((replace ? [] : await db.playlists.toArray()).map(playlist => [playlist.id, playlist]))
      const nextTracks: Track[] = []
      const nextAudio: { id: string; blob: Blob }[] = []
      const nextArtwork: { id: string; blob: Blob }[] = []
      const stagedIds: string[] = []
      const remap = new Map<string, string>()
      try {
        for (const [index, track] of data.tracks.entries()) {
          signal?.throwIfAborted()
          progress(`Verificando ${index + 1} de ${data.tracks.length} faixas…`)
          const match = existing.get(track.hash)
          const alreadyHasMedia = match ? !!await getMedia(match).catch(() => null) : false
          const newId = match?.id ?? crypto.randomUUID()
          const { media, ...metadata } = track
          const albumMetadata = {
            albumArtist: match?.albumArtist ?? track.albumArtist,
            trackNumber: match?.trackNumber ?? track.trackNumber,
            discNumber: match?.discNumber ?? track.discNumber,
            fileName: match?.fileName ?? track.fileName,
          }
          remap.set(track.id, newId)
          if (!match) nextTracks.push({ ...metadata, id: newId, backend: media ? backend : 'indexeddb', missingMedia: !media })
          else if ((!media || alreadyHasMedia) && ((!match.credit && track.credit) || (!match.styles && track.styles)
            || albumMetadata.albumArtist !== match.albumArtist || albumMetadata.trackNumber !== match.trackNumber
            || albumMetadata.discNumber !== match.discNumber || albumMetadata.fileName !== match.fileName)) {
            nextTracks.push({ ...match, ...albumMetadata, credit: match.credit ?? track.credit, styles: match.styles ?? track.styles })
          }
          if (media) {
            const entry = files.get(`media/${track.id}.${track.extension}`)!
            const blob = await entry.getData(new BlobWriter(track.mime), { checkSignature: true, signal })
            if (blob.size !== track.bytes || (await inspect(blob, false, signal)).hash !== track.hash) throw new Error(`O áudio de “${track.title}” não passou pela verificação.`)
            if (!alreadyHasMedia) {
              if (match) nextTracks.push({ ...match, ...albumMetadata, backend, missingMedia: false, credit: match.credit ?? track.credit, styles: match.styles ?? track.styles })
              if (backend === 'opfs') {
                await assertOwner()
                stagedIds.push(newId)
                await stageMedia(newId, blob, signal)
              } else nextAudio.push({ id: newId, blob })
            }
          }
          const artwork = files.get(`artwork/${track.id}.webp`)
          if (artwork && !alreadyHasMedia) {
            const blob = await artwork.getData(new BlobWriter('image/webp'), { checkSignature: true, signal })
            const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
            const bytes = new TextDecoder('ascii').decode(header)
            if (bytes.startsWith('RIFF') && bytes.slice(8, 12) === 'WEBP') nextArtwork.push({ id: newId, blob })
          }
        }
        signal?.throwIfAborted()
        await db.transaction('rw', [db.tracks, db.audio, db.artwork, db.playlists, db.entries, db.favorites, db.history, db.preferences, db.profiles, db.playback, db.journal, db.locks], async () => {
          await assertOwner()
          if (replace) {
            for (const track of currentTracks) {
              if (track.backend === 'opfs') await db.journal.put({ id: track.id, phase: 'remove', createdAt: Date.now() })
            }
            await Promise.all([db.tracks.clear(), db.audio.clear(), db.artwork.clear(), db.playlists.clear(), db.entries.clear(), db.favorites.clear(), db.history.clear(), db.playback.clear()])
          }
          await db.tracks.bulkPut(nextTracks)
          await db.audio.bulkPut(nextAudio)
          await db.artwork.bulkPut(nextArtwork)
          await db.playlists.bulkPut(data.playlists.filter(item => !oldPlaylists.has(item.id)))
          for (const item of data.playlists) {
            const previous = await db.entries.where('playlistId').equals(item.id).toArray()
            const ids = new Set(previous.map(entry => entry.trackId))
            let order = previous.reduce((max, entry) => Math.max(max, entry.order + 1), 0)
            const imported = data.entries.filter(entry => entry.playlistId === item.id).sort((first, second) => first.order - second.order)
            await db.entries.bulkPut(imported.flatMap(entry => {
              const trackId = remap.get(entry.trackId)!
              if (ids.has(trackId)) return []
              ids.add(trackId)
              return [{ playlistId: item.id, trackId, order: order++ }]
            }))
          }
          await db.favorites.bulkPut(data.favorites.map(item => ({ ...item, trackId: remap.get(item.trackId)! })))
          for (const item of data.history) {
            const trackId = remap.get(item.trackId)!
            const old = await db.history.get(trackId)
            await db.history.put({ trackId, playedAt: Math.max(old?.playedAt ?? 0, item.playedAt), count: Math.max(old?.count ?? 0, item.count ?? 0) })
          }
          if (replace || !(await db.preferences.get('theme'))) await db.preferences.put({ id: 'theme', value: data.theme })
          if (data.profile) {
            const previous = replace ? undefined : await db.profiles.get('music')
            const styles = [...new Set([...(previous?.styles ?? []), ...data.profile.styles])]
            const artists = [...new Map([...data.profile.artists, ...(previous?.artists ?? [])].map(name => [artistKey(name), name])).values()]
            await db.profiles.put({ id: 'music', styles, artists })
          }
          await db.journal.bulkDelete(stagedIds)
        })
      } catch (error) {
        const stillOwner = await assertOwner().then(() => true, () => false)
        if (stillOwner) {
          for (const id of stagedIds) await discardStagedMedia(id).catch(() => {})
        }
        throw error
      }
      if (replace) {
        for (const track of currentTracks) if (track.backend === 'opfs') await discardStagedMedia(track.id).catch(() => {})
      }
    })
  } finally {
    await reader.close().catch(() => {})
  }
}
