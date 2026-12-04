import { matchScore, searchWords } from '../search'

export interface YouTubeClip {
  id: string
  title: string
  artist?: string
  highResolution?: boolean
}

export const youtubeClips: readonly YouTubeClip[] = [
  { id: '3IUpXaFsW64', title: 'O Céu Explica Tudo', artist: 'Henrique & Juliano', highResolution: true },
  { id: 'PnAMEe0GGG8', title: 'Vidinha de Balada', artist: 'Henrique & Juliano' },
  { id: 'eCyMh-mZ1B0', title: 'Infiel', artist: 'Marília Mendonça', highResolution: true },
  { id: 'vZcjAmfkemk', title: 'Sosseguei', artist: 'Jorge & Mateus', highResolution: true },
  { id: '2QTCKfVN1ZE', title: 'Eu Sei de Cor', artist: 'Marília Mendonça', highResolution: true },
]

const youtubeHosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'])
const videoIdPattern = /^[a-zA-Z0-9_-]{11}$/

export function clipFromUrl(value: string): YouTubeClip | undefined {
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return
    let id: string | null | undefined
    if (url.hostname === 'youtu.be') id = url.pathname.match(/^\/([^/]+)\/?$/)?.[1]
    else if (youtubeHosts.has(url.hostname)) {
      id = url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:shorts|live)\/([^/]+)\/?$/)?.[1]
    }
    if (id && videoIdPattern.test(id)) return youtubeClips.find(clip => clip.id === id) ?? { id, title: 'Vídeo do YouTube' }
  } catch {
    return
  }
}

export function clipImage(clip: YouTubeClip, original = true) {
  const image = original && clip.highResolution ? 'maxresdefault' : 'mqdefault'
  return `https://i.ytimg.com/vi/${clip.id}/${image}.jpg`
}

export function clipPlayer(clip: YouTubeClip) {
  return `https://www.youtube-nocookie.com/embed/${clip.id}?playsinline=1`
}

export function findClips(query: string[]) {
  return youtubeClips.map(clip => ({
    clip, score: matchScore(query, searchWords(`${clip.title} ${clip.artist ?? ''}`), true),
  })).filter(result => result.score > 0).sort((a, b) => b.score - a.score).map(result => result.clip)
}

function versionless(title: string) {
  return title.replace(/\s*\(ao vivo[^)]*\)\s*$/i, '')
}

export function matchTrackClip(title: string, artist: string) {
  const titleKey = searchWords(versionless(title)).join(' ')
  const artistKey = searchWords(artist).join(' ')
  return youtubeClips.find(clip => searchWords(clip.title).join(' ') === titleKey && searchWords(clip.artist ?? '').join(' ') === artistKey)
}
