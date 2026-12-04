interface StoreTrack {
  trackId?: unknown
  trackName?: unknown
  artistName?: unknown
  collectionName?: unknown
  trackTimeMillis?: unknown
  trackViewUrl?: unknown
}

export interface StoreResult {
  id: number
  title: string
  artist: string
  album?: string
  duration?: number
  url: string
}

export async function searchItunes(term: string, signal: AbortSignal): Promise<StoreResult[]> {
  const url = new URL('https://itunes.apple.com/search')
  url.search = new URLSearchParams({ term, country: 'BR', media: 'music', entity: 'song', limit: '12' }).toString()
  const response = await fetch(url, { signal, cache: 'no-store', referrerPolicy: 'no-referrer' })
  if (!response.ok) throw new Error('O catálogo da Apple está indisponível agora.')
  const payload: { results?: StoreTrack[] } = await response.json()
  if (!Array.isArray(payload.results)) throw new Error('O catálogo da Apple retornou uma resposta inesperada.')
  return payload.results.flatMap(track => {
    if (typeof track?.trackId !== 'number' || typeof track.trackName !== 'string' ||
        typeof track.artistName !== 'string' || typeof track.trackViewUrl !== 'string') return []
    try {
      const url = new URL(track.trackViewUrl)
      if (url.protocol !== 'https:' || !['music.apple.com', 'itunes.apple.com'].includes(url.hostname) ||
          url.username || url.password || url.port) return []
      return [{
        id: track.trackId, title: track.trackName.slice(0, 250), artist: track.artistName.slice(0, 250),
        album: typeof track.collectionName === 'string' ? track.collectionName.slice(0, 250) : undefined,
        duration: typeof track.trackTimeMillis === 'number' ? track.trackTimeMillis / 1000 : undefined,
        url: url.href,
      }]
    } catch {
      return []
    }
  })
}
