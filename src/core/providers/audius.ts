export interface AudiusTrack {
  id: string
  source: 'audius'
  title: string
  artist: string
  duration?: number
  artwork?: string
  url: string
  streamUrl?: string
}

export const audiusTerms = 'https://audius.co/documents/ApiTerms.pdf'
export const audiusPrivacy = 'https://audius.co/legal/privacy-policy'
const api = 'https://api.audius.co/v1'

interface AudiusResponse {
  id?: unknown
  title?: unknown
  duration?: unknown
  artwork?: { '150x150'?: unknown; '480x480'?: unknown }
  user?: { name?: unknown }
  permalink?: unknown
  is_streamable?: unknown
  access?: { stream?: unknown }
  stream_conditions?: unknown
  is_stream_gated?: unknown
}

function httpsUrl(value: unknown) {
  if (typeof value !== 'string') return
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch {
    return
  }
}

function mapTrack(item: AudiusResponse): AudiusTrack | undefined {
  if (typeof item.id !== 'string' || !/^[a-z0-9]+$/i.test(item.id)) return
  if (typeof item.title !== 'string' || typeof item.user?.name !== 'string') return
  if (typeof item.permalink !== 'string' || !/^\/[a-z0-9_-]+\/[a-z0-9_-]+\/?$/i.test(item.permalink)) return
  const publicStream = item.is_streamable === true && item.access?.stream === true && item.is_stream_gated !== true && !item.stream_conditions
  return {
    id: 'audius:' + item.id,
    source: 'audius',
    title: item.title.slice(0, 250),
    artist: item.user.name.slice(0, 250),
    duration: typeof item.duration === 'number' ? item.duration : undefined,
    artwork: httpsUrl(item.artwork?.['480x480']) ?? httpsUrl(item.artwork?.['150x150']),
    url: 'https://audius.co' + item.permalink,
    streamUrl: publicStream ? api + '/tracks/' + item.id + '/stream' : undefined,
  }
}

export async function listAudius(section: 'search' | 'latest' | 'trending', signal: AbortSignal, term?: string) {
  if (!navigator.onLine) throw new Error('Conecte-se à internet para consultar o Audius.')
  const url = new URL(api + '/tracks/' + section)
  url.searchParams.set('limit', section === 'search' ? '15' : '8')
  if (term) url.searchParams.set('query', term)
  if (section === 'trending') url.searchParams.set('time', 'week')
  const response = await fetch(url, { signal, cache: 'no-store', referrerPolicy: 'no-referrer' })
  if (response.status === 429) throw new Error('O Audius limitou as consultas. Tente novamente em instantes.')
  if (!response.ok) throw new Error('O Audius está indisponível agora.')
  const payload: { data?: AudiusResponse[] } = await response.json()
  if (!Array.isArray(payload.data)) throw new Error('O Audius retornou uma resposta inesperada.')
  return payload.data.flatMap(item => {
    const track = item && typeof item === 'object' ? mapTrack(item) : undefined
    return track ? [track] : []
  })
}
