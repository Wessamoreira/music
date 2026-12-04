import { commonsAudioTypes, commonsAudioUrl, maxCommonsDownload, type CommonsTrack } from '../providers/commons'
import { readCommonsCredit } from '../providers/commons-credit'
import { importTrack } from './library'

export async function saveCommonsTrack(track: CommonsTrack, signal: AbortSignal, progress: (received: number) => void) {
  const url = commonsAudioUrl(track.streamUrl)
  const credit = readCommonsCredit(track.credit)
  const mime = commonsAudioTypes[track.extension]
  if (!url || !credit || !mime || track.id !== `commons:${credit.pageId}`) throw new Error('A origem ou a licença do arquivo não pôde ser confirmada.')
  if (track.bytes > maxCommonsDownload) throw new Error('O arquivo original excede o limite de 64 MiB para baixar no app.')
  const response = await fetch(url, { signal, redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' })
  if (response.status !== 200 || !response.body) throw new Error('O arquivo de áudio está indisponível. Tente novamente.')
  const reader = response.body.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let received = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      received += value.byteLength
      if (received > track.bytes || received > maxCommonsDownload) throw new Error('O tamanho do arquivo mudou. Busque a faixa novamente.')
      chunks.push(new Uint8Array(value))
      progress(received)
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
  signal.throwIfAborted()
  if (received !== track.bytes) throw new Error('O áudio chegou incompleto. Tente baixar de novo.')
  const file = new File(chunks, `${credit.title}.${track.extension}`, { type: mime })
  return importTrack(file, signal, credit)
}
