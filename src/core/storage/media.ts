import { db, type Track, withLibraryWrite } from './db'

async function mediaFolder(create = true) {
  if (!navigator.storage?.getDirectory) throw new DOMException('OPFS indisponível', 'NotSupportedError')
  const root = await navigator.storage.getDirectory()
  return root.getDirectoryHandle('audio-v1', { create })
}

export async function getMedia(track: Track): Promise<Blob> {
  if (track.backend === 'indexeddb') {
    const item = await db.audio.get(track.id)
    if (item) return item.blob
    throw new Error('O arquivo local está ausente. Importe a faixa novamente.')
  }
  try {
    const folder = await mediaFolder(false)
    const handle = await folder.getFileHandle(track.id)
    const file = await handle.getFile()
    return file.type === track.mime ? file : file.slice(0, file.size, track.mime)
  } catch {
    throw new Error('O arquivo local está ausente ou inacessível. Importe a faixa novamente.')
  }
}

export async function chooseMediaBackend(): Promise<Track['backend']> {
  if (typeof FileSystemFileHandle === 'undefined' || typeof FileSystemFileHandle.prototype.createWritable !== 'function') {
    return 'indexeddb'
  }
  try {
    await mediaFolder()
    return 'opfs'
  } catch (error) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') throw error
    return 'indexeddb'
  }
}

export async function stageMedia(id: string, source: Blob, signal?: AbortSignal) {
  await db.journal.add({ id, phase: 'write', createdAt: Date.now() })
  const folder = await mediaFolder()
  const handle = await folder.getFileHandle(id, { create: true })
  const writer = await handle.createWritable()
  await source.stream().pipeTo(writer, { signal })
  if ((await handle.getFile()).size !== source.size) throw new Error('A cópia de áudio ficou incompleta.')
}

export async function discardStagedMedia(id: string) {
  try {
    const folder = await mediaFolder(false)
    await folder.removeEntry(id)
  } catch (error) {
    if (!(error instanceof DOMException) || error.name !== 'NotFoundError') throw error
  }
  await db.journal.delete(id)
}

export async function repairJournal() {
  await withLibraryWrite(async (assertOwner) => {
    const unfinished = await db.journal.toArray()
    for (const item of unfinished) {
      await assertOwner()
      if (navigator.locks || item.createdAt < Date.now() - 86_400_000) {
        const track = await db.tracks.get(item.id)
        if (item.phase === 'write' && track?.backend === 'opfs') await db.journal.delete(item.id)
        else if (!track || track.backend !== 'opfs') await discardStagedMedia(item.id).catch(() => {})
      }
    }
  })
}
