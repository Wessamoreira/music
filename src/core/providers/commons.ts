import { commonsLicenses, readCommonsCredit, type CommonsCredit, type CommonsLicense } from './commons-credit'

export const commonsAudioTypes = { mp3: 'audio/mpeg', flac: 'audio/flac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg' } as const
type CommonsExtension = keyof typeof commonsAudioTypes
export const maxCommonsDownload = 64 * 1024 * 1024

export interface CommonsTrack {
  id: string
  source: 'commons'
  title: string
  artist: string
  streamUrl: string
  bytes: number
  extension: CommonsExtension
  duration?: number
  credit: CommonsCredit
}

interface CommonsPage {
  pageid?: unknown
  title?: unknown
  index?: number
  imageinfo?: Array<{
    url?: unknown
    mime?: unknown
    size?: unknown
    extmetadata?: Record<string, { value?: unknown }>
  }>
}

function metadataText(value: unknown) {
  if (typeof value !== 'string' || value.length > 20_000) return ''
  const template = document.createElement('template')
  template.innerHTML = value
  return (template.content.textContent || '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 250)
}

function licenseId(value: unknown): CommonsLicense | undefined {
  if (typeof value !== 'string') return
  try {
    const url = new URL(value)
    if (!['https:', 'http:'].includes(url.protocol) || url.hostname !== 'creativecommons.org' || url.port || url.username || url.password) return
    const canonical = 'https://creativecommons.org' + url.pathname.replace(/\/?$/, '/')
    return (Object.keys(commonsLicenses) as CommonsLicense[]).find(id => commonsLicenses[id] === canonical)
  } catch {
    return
  }
}

export function commonsAudioUrl(value: unknown) {
  if (typeof value !== 'string') return
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.hostname !== 'upload.wikimedia.org' || url.username ||
        url.password || url.port || !/^\/wikipedia\/commons\/[a-f0-9]\/[a-f0-9]{2}\/[^/]+$/i.test(url.pathname)) return
    url.search = ''
    url.hash = ''
    return url
  } catch {
    return
  }
}

function mapTrack(page: CommonsPage, audio: HTMLAudioElement): CommonsTrack | undefined {
  const file = page?.imageinfo?.[0]
  if (!file || typeof file.mime !== 'string' || !(file.mime.startsWith('audio/') || file.mime === 'application/ogg') ||
      typeof file.size !== 'number' || !Number.isSafeInteger(file.size) || file.size < 1) return
  const streamUrl = commonsAudioUrl(file.url)
  if (!streamUrl) return
  const extension = streamUrl.pathname.split('.').at(-1)?.toLowerCase() as CommonsExtension
  if (!Object.hasOwn(commonsAudioTypes, extension) || !audio.canPlayType(commonsAudioTypes[extension])) return
  const license = licenseId(file.extmetadata?.LicenseUrl?.value)
  if (!license) return
  const fallbackTitle = typeof page.title === 'string' ? page.title.replace(/^File:/i, '').replace(/\.[^.]+$/, '') : ''
  const title = metadataText(file.extmetadata?.ObjectName?.value) || metadataText(fallbackTitle)
  const author = metadataText(file.extmetadata?.Artist?.value) || (license === 'CC0 1.0' ? 'Autor não identificado' : '')
  const credit = readCommonsCredit({ pageId: page.pageid, title, author, license })
  if (!credit) return
  return { id: `commons:${credit.pageId}`, source: 'commons', title, artist: author, streamUrl: streamUrl.href, bytes: file.size, extension, credit }
}

export async function searchCommons(term: string, signal: AbortSignal): Promise<CommonsTrack[]> {
  const url = new URL('https://commons.wikimedia.org/w/api.php')
  url.search = new URLSearchParams({
    action: 'query', generator: 'search', gsrnamespace: '6', gsrsearch: `filetype:audio ${term}`,
    gsrlimit: '24', prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata',
    iiextmetadatafilter: 'LicenseUrl|Artist|ObjectName', format: 'json', formatversion: '2', origin: '*',
  }).toString()
  const response = await fetch(url, {
    signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
    headers: { 'Api-User-Agent': 'Acervo/0.1 (https://github.com/Wessamoreira/music)' },
  })
  if (!response.ok) throw new Error('O catálogo de faixas livres está indisponível agora.')
  const data: { error?: unknown; query?: { pages?: CommonsPage[] } } = await response.json()
  if (data.error) throw new Error('Não foi possível consultar o catálogo de faixas livres.')
  const audio = document.createElement('audio')
  return (data.query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).flatMap(page => mapTrack(page, audio) ?? [])
}
