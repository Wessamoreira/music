interface StoreItem {
  wrapperType?: unknown
  kind?: unknown
  artistId?: unknown
  artistName?: unknown
  artistLinkUrl?: unknown
  artistViewUrl?: unknown
  collectionId?: unknown
  collectionName?: unknown
  collectionViewUrl?: unknown
  trackId?: unknown
  trackName?: unknown
  trackTimeMillis?: unknown
  trackViewUrl?: unknown
}

export interface StoreArtist {
  id: number
  name: string
  url: string
}

export interface StoreAlbum {
  id: number
  title: string
  artist: string
  url: string
}

export interface StoreResult extends StoreAlbum {
  album?: string
  duration?: number
}

export interface StoreSearch {
  artists: StoreArtist[]
  albums: StoreAlbum[]
  tracks: StoreResult[]
}

function storeUrl(value: unknown) {
  if (typeof value !== 'string') return
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && ['music.apple.com', 'itunes.apple.com'].includes(url.hostname) &&
        !url.username && !url.password && !url.port) return url.href
  } catch {
    return
  }
}

function storeText(value: unknown) {
  return typeof value === 'string' ? value.trim().slice(0, 250) : ''
}

export async function searchItunes(term: string, signal: AbortSignal): Promise<StoreSearch> {
  const url = new URL('https://itunes.apple.com/search')
  url.search = new URLSearchParams({
    term, country: 'BR', media: 'music', entity: 'musicArtist,song,album', limit: '24',
  }).toString()
  const response = await fetch(url, { signal, cache: 'no-store', referrerPolicy: 'no-referrer' })
  if (response.status === 429) throw new Error('O catálogo da Apple limitou as consultas. Tente novamente em instantes.')
  if (!response.ok) throw new Error('O catálogo da Apple está indisponível agora.')
  const payload: { results?: StoreItem[] } = await response.json()
  if (!Array.isArray(payload.results)) throw new Error('O catálogo da Apple retornou uma resposta inesperada.')

  const artists = new Map<number, StoreArtist>()
  const albums = new Map<number, StoreAlbum>()
  const tracks = new Map<number, StoreResult>()
  for (const item of payload.results) {
    const artist = storeText(item?.artistName)
    if (!artist) continue

    const artistUrl = storeUrl(item.artistLinkUrl) ?? storeUrl(item.artistViewUrl)
    if (typeof item.artistId === 'number' && artistUrl && (item.wrapperType === 'artist' || !artists.has(item.artistId))) {
      artists.set(item.artistId, { id: item.artistId, name: artist, url: artistUrl })
    }

    const album = storeText(item.collectionName)
    const albumUrl = storeUrl(item.collectionViewUrl)
    if (typeof item.collectionId === 'number' && album && albumUrl && (item.wrapperType === 'collection' || !albums.has(item.collectionId))) {
      albums.set(item.collectionId, { id: item.collectionId, title: album, artist, url: albumUrl })
    }

    const title = storeText(item.trackName)
    const trackUrl = storeUrl(item.trackViewUrl)
    if (item.kind === 'song' && typeof item.trackId === 'number' && title && trackUrl) {
      tracks.set(item.trackId, {
        id: item.trackId, title, artist, album: album || undefined, url: trackUrl,
        duration: typeof item.trackTimeMillis === 'number' ? item.trackTimeMillis / 1000 : undefined,
      })
    }
  }

  return { artists: [...artists.values()], albums: [...albums.values()], tracks: [...tracks.values()] }
}
