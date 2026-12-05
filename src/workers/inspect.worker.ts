/// <reference lib="webworker" />
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { parseBlob } from 'music-metadata'
import type { Inspection } from './inspect'

const scope = self as unknown as DedicatedWorkerGlobalScope

async function thumbnail(data: Uint8Array<ArrayBuffer>, format: string) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(format) || data.byteLength > 8_000_000) return
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined') return
  const bitmap = await createImageBitmap(new Blob([data], { type: format }))
  try {
    const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height))
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)))
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 })
  } finally {
    bitmap.close()
  }
}

scope.onmessage = async (event: MessageEvent<{ blob: Blob; metadata: boolean }>) => {
  const { blob, metadata } = event.data
  try {
    const hash = sha256.create()
    for (let offset = 0; offset < blob.size; offset += 2 ** 20) {
      hash.update(new Uint8Array(await blob.slice(offset, offset + 2 ** 20).arrayBuffer()))
    }
    const result: Inspection = { hash: bytesToHex(hash.digest()) }
    if (metadata) {
      const tags = await parseBlob(blob, { duration: true })
      result.title = tags.common.title
      result.artist = tags.common.artist
      result.album = tags.common.album
      result.albumArtist = tags.common.albumArtist
      result.trackNumber = tags.common.trackNumber
      result.discNumber = tags.common.discNumber
      result.isrc = tags.common.isrcs?.[0]
      result.genres = tags.common.genres
      result.duration = tags.format.duration
      result.bitrate = tags.format.bitrate
      const picture = tags.common.picture?.[0]
      if (picture) result.artwork = await thumbnail(Uint8Array.from(picture.data), picture.format).catch(() => undefined)
    }
    scope.postMessage({ result })
  } catch {
    scope.postMessage({ error: 'Não foi possível verificar esse arquivo de áudio.' })
  }
}
