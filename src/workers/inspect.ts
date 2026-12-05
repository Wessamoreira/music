export interface Inspection {
  hash: string
  title?: string
  artist?: string
  album?: string
  albumArtist?: string
  trackNumber?: number
  discNumber?: number
  isrc?: string
  genres?: string[]
  duration?: number
  bitrate?: number
  artwork?: Blob
}

export function inspect(blob: Blob, metadata = true, signal?: AbortSignal): Promise<Inspection> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    const worker = new Worker(new URL('./inspect.worker.ts', import.meta.url), { type: 'module' })
    const finish = () => {
      signal?.removeEventListener('abort', abort)
      worker.terminate()
    }
    const abort = () => {
      finish()
      reject(signal?.reason)
    }
    signal?.addEventListener('abort', abort, { once: true })
    worker.onerror = () => {
      finish()
      reject(new Error('O navegador não conseguiu verificar esse arquivo.'))
    }
    worker.onmessage = (event: MessageEvent<{ result?: Inspection; error?: string }>) => {
      finish()
      if (event.data.result) resolve(event.data.result)
      else reject(new Error(event.data.error || 'Arquivo inválido.'))
    }
    worker.postMessage({ blob, metadata })
  })
}
