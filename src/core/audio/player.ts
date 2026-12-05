import { db, type Repeat, type Track } from '../storage/db'
import { getMedia } from '../storage/media'

export type Playable = Track

type Status = 'idle' | 'loading' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error'
interface PlayerState {
  current?: Playable
  queue: Playable[]
  order: Playable[]
  status: Status
  position: number
  duration: number
  shuffled: boolean
  repeat: Repeat
  error?: string
}

const initial: PlayerState = { queue: [], order: [], status: 'idle', position: 0, duration: 0, shuffled: false, repeat: 'off' }

function shuffle<T>(entries: T[]) {
  const order = [...entries]
  for (let index = order.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1))
    ;[order[index], order[other]] = [order[other], order[index]]
  }
  return order
}

class AudioEngine {
  private state: PlayerState = initial
  private listeners = new Set<() => void>()
  private audio = document.createElement('audio')
  private requestId = 0
  private objectUrl?: string
  private artworkUrl?: string
  private pendingSeek?: number
  private wantsPlay = false
  private lastSave = 0
  private listenedSeconds = 0
  private counted = false
  private listeningSample?: { position: number; time: number }
  private channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('acervo-playback') : undefined

  constructor() {
    this.audio.preload = 'metadata'
    this.audio.hidden = true
    document.body.append(this.audio)
    this.audio.addEventListener('playing', () => {
      if (this.audio.paused || !this.state.current) return
      this.set({ status: 'playing', error: undefined })
      this.channel?.postMessage('playing')
      this.startListening()
      this.recordListening(this.state.current.id, false)
      this.save()
    })
    this.audio.addEventListener('pause', () => {
      if (!this.audio.paused || this.audio.ended || !this.state.current || ['loading', 'error', 'ended'].includes(this.state.status)) return
      this.sampleListening()
      this.listeningSample = undefined
      this.set({ status: 'paused' })
      this.save()
    })
    this.audio.addEventListener('waiting', () => {
      if (!this.audio.paused && this.state.current) {
        this.sampleListening()
        this.listeningSample = undefined
        this.set({ status: 'buffering' })
      }
    })
    this.audio.addEventListener('loadedmetadata', () => {
      if (this.audio.readyState < 1) return
      this.updateTime()
      if (this.pendingSeek) this.seek(this.pendingSeek)
      this.pendingSeek = undefined
    })
    this.audio.addEventListener('durationchange', () => this.updateTime())
    this.audio.addEventListener('timeupdate', () => {
      this.updateTime()
      if (!this.audio.paused) this.sampleListening()
      if (Date.now() - this.lastSave > 5_000) this.save()
    })
    this.audio.addEventListener('seeking', () => { this.listeningSample = undefined })
    this.audio.addEventListener('seeked', () => {
      this.updateTime()
      if (!this.audio.paused && this.state.status === 'playing') this.startListening()
      this.save()
    })
    this.audio.addEventListener('error', () => {
      if (!this.state.current || !this.audio.error || !this.audio.getAttribute('src')) return
      this.set({ status: 'error', error: 'O navegador não conseguiu reproduzir este arquivo de áudio.' })
    })
    this.audio.addEventListener('ended', () => {
      if (!this.audio.ended) return
      this.sampleListening()
      this.resetListening()
      if (this.state.repeat === 'one') {
        this.seek(0)
        void this.tryPlay()
      } else {
        this.set({ status: 'ended' })
        this.save()
        this.next(true)
      }
    })
    this.channel?.addEventListener('message', () => {
      if (!this.audio.paused || this.state.status === 'loading') this.pause()
    })
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.save()
    })
    window.addEventListener('pagehide', () => this.save())
    this.registerSystemControls()
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  getState = () => this.state

  private resetListening() {
    this.listenedSeconds = 0
    this.counted = false
    this.listeningSample = undefined
  }

  private startListening() {
    this.listeningSample = { position: this.audio.currentTime, time: performance.now() }
  }

  private sampleListening() {
    const previous = this.listeningSample
    const track = this.state.current
    if (!previous || !track || this.counted || this.audio.seeking) return
    this.startListening()
    const elapsed = (performance.now() - previous.time) / 1000
    const progress = (this.audio.currentTime - previous.position) / this.audio.playbackRate
    if (progress > 0 && progress <= elapsed + .4) this.listenedSeconds += Math.min(progress, elapsed + .04)
    const duration = this.audio.duration
    if (Number.isFinite(duration) && duration > 0 && this.listenedSeconds >= Math.min(30, duration / 2)) {
      this.counted = true
      this.recordListening(track.id, true)
    }
  }

  private recordListening(trackId: string, qualified: boolean) {
    void db.transaction('rw', db.history, db.tracks, async () => {
      if (!(await db.tracks.get(trackId))) return
      const previous = await db.history.get(trackId)
      const count = (previous?.count ?? 0) + Number(qualified)
      await db.history.put({ trackId, playedAt: Date.now(), count })
    }).catch(() => {})
  }

  private set(next: Partial<PlayerState>) {
    this.state = { ...this.state, ...next }
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = !this.state.current ? 'none' : this.audio.paused ? 'paused' : 'playing'
    }
    this.listeners.forEach(listener => listener())
  }

  private updateTime() {
    if (!this.state.current || this.audio.readyState < 1) return
    const duration = Number.isFinite(this.audio.duration) ? this.audio.duration : this.state.duration
    const position = this.audio.currentTime
    this.set({ position, duration })
    this.updateSystemPosition(position, duration)
  }

  private updateSystemPosition(position: number, duration: number) {
    if ('mediaSession' in navigator && navigator.mediaSession.setPositionState && duration > 0) {
      try {
        navigator.mediaSession.setPositionState({ position: Math.min(position, duration), duration, playbackRate: this.audio.playbackRate })
      } catch {
        // Support for position updates depends on the browser.
      }
    }
  }

  async restore() {
    const change = this.requestId
    const saved = await db.playback.get('player')
    if (!saved) return
    const tracks = await db.tracks.bulkGet(saved.queue)
    if (change !== this.requestId) return
    const queue = tracks.filter(track => track !== undefined)
    const current = queue.find(track => track.id === saved.trackId)
    if (!current) return
    const order = saved.order.flatMap(id => queue.find(item => item.id === id) ?? [])
    this.set({ repeat: saved.repeat, shuffled: saved.shuffled, queue, order: order.length ? order : queue })
    await this.select(current, false, saved.position)
  }

  start(track: Playable, context: Playable[] = [track]) {
    const queue = [...new Map(context.filter(item => !item.missingMedia).map(item => [item.id, item])).values()]
    if (!queue.some(item => item.id === track.id)) queue.unshift(track)
    const order = this.state.shuffled ? [track, ...shuffle(queue.filter(item => item.id !== track.id))] : queue
    this.set({ queue, order })
    void this.select(track, true)
  }

  startShuffled(context: Playable[]) {
    const queue = context.filter(track => !track.missingMedia)
    if (!queue.length) return
    const order = shuffle(queue)
    this.set({ queue, order, shuffled: true })
    void this.select(order[0], true)
  }

  private async select(track: Playable, autoplay: boolean, position = 0) {
    const request = ++this.requestId
    this.wantsPlay = autoplay
    this.clearSource()
    this.resetListening()
    this.pendingSeek = position
    this.set({ current: track, position, duration: track.duration ?? 0, status: 'loading', error: undefined })
    void this.setSystemMetadata(track, request)
    try {
      const blob = await getMedia(track)
      if (request !== this.requestId) return
      this.objectUrl = URL.createObjectURL(blob)
      this.audio.src = this.objectUrl
      if (this.wantsPlay) await this.tryPlay(request)
      else this.set({ status: 'paused' })
      if (request === this.requestId) this.save()
    } catch (error) {
      if (request === this.requestId) this.set({ status: 'error', error: error instanceof Error ? error.message : 'Falha ao abrir a faixa.' })
    }
  }

  private clearSource() {
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl)
    this.objectUrl = undefined
  }

  private async tryPlay(request = this.requestId) {
    try {
      await this.audio.play()
    } catch (error) {
      if (request !== this.requestId || !this.wantsPlay || (error instanceof DOMException && error.name === 'AbortError')) return
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        this.set({ status: 'paused', error: 'Toque em Reproduzir para iniciar o áudio.' })
      } else {
        this.set({ status: 'error', error: 'Não foi possível reproduzir a faixa. Tente novamente.' })
      }
    }
  }

  play = () => {
    const { current, status } = this.state
    if (!current) return
    this.wantsPlay = true
    if (status === 'loading' && !this.audio.getAttribute('src')) return
    if (status === 'error' || !this.audio.getAttribute('src')) void this.select(current, true, this.state.position)
    else void this.tryPlay()
  }

  pause = () => {
    this.wantsPlay = false
    this.audio.pause()
    if (this.state.status === 'loading') this.set({ status: 'paused' })
    this.save()
  }

  toggle = () => {
    if (!this.audio.paused || (this.state.status === 'loading' && this.wantsPlay)) this.pause()
    else this.play()
  }

  seek = (position: number) => {
    if (!this.state.duration || !Number.isFinite(position)) return
    const bounded = Math.max(0, Math.min(position, this.state.duration))
    if (this.audio.readyState < 1) {
      this.pendingSeek = bounded
      this.set({ position: bounded })
    } else {
      this.listeningSample = undefined
      this.audio.currentTime = bounded
      this.updateTime()
    }
  }

  next = (automatic = false) => {
    const { order, current, repeat } = this.state
    const index = order.findIndex(track => track.id === current?.id)
    const next = order[index + 1] ?? (repeat === 'all' ? order[0] : undefined)
    if (next) void this.select(next, automatic || this.wantsPlay && this.state.status !== 'error')
  }

  previous = () => {
    if (this.state.position > 3) {
      this.seek(0)
      return
    }
    const { order, current } = this.state
    const previous = order[order.findIndex(track => track.id === current?.id) - 1]
    if (previous) void this.select(previous, this.wantsPlay && this.state.status !== 'error')
    else this.seek(0)
  }

  toggleShuffle = () => {
    const { queue, order, current, shuffled } = this.state
    const prefix = order.slice(0, order.findIndex(track => track.id === current?.id) + 1)
    const available = queue.filter(track => !prefix.some(played => played.id === track.id))
    this.set({ shuffled: !shuffled, order: [...prefix, ...(shuffled ? available : shuffle(available))] })
    this.save()
  }

  cycleRepeat = () => {
    const modes: Repeat[] = ['off', 'all', 'one']
    this.set({ repeat: modes[(modes.indexOf(this.state.repeat) + 1) % modes.length] })
    this.save()
  }

  moveUpcoming(id: string, delta: number) {
    const order = [...this.state.order]
    const active = order.findIndex(track => track.id === this.state.current?.id)
    const position = order.findIndex(track => track.id === id)
    const target = position + delta
    if (position <= active || target <= active || target >= order.length) return
    const [track] = order.splice(position, 1)
    order.splice(target, 0, track)
    this.set({ order, queue: this.state.shuffled ? this.state.queue : order })
    this.save()
  }

  addToQueue(track: Playable, playNext = false) {
    const { queue, order, current, shuffled } = this.state
    const existing = order.findIndex(item => item.id === track.id)
    const active = order.findIndex(item => item.id === current?.id)
    if (existing >= 0 && (!playNext || existing <= active)) return
    if (!current) {
      this.set({ queue: [track], order: [track] })
      void this.select(track, false)
    } else {
      const nextOrder = order.filter(item => item.id !== track.id)
      nextOrder.splice(playNext ? active + 1 : nextOrder.length, 0, track)
      let nextQueue = nextOrder
      if (shuffled) nextQueue = existing >= 0 ? queue : [...queue, track]
      this.set({ order: nextOrder, queue: nextQueue })
    }
    this.save()
  }

  remove(id: string) {
    const queue = this.state.queue.filter(item => item.id !== id)
    const order = this.state.order.filter(item => item.id !== id)
    if (this.state.current?.id === id) {
      this.stop()
      return
    }
    this.set({ queue, order })
    this.save()
  }

  stop() {
    this.requestId++
    this.wantsPlay = false
    this.set(initial)
    this.set({ current: undefined, error: undefined })
    this.clearSource()
    this.resetListening()
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = null
      try { navigator.mediaSession.setPositionState?.() } catch { /* optional */ }
    }
    if (this.artworkUrl) URL.revokeObjectURL(this.artworkUrl)
    this.artworkUrl = undefined
  }

  private save() {
    const { current, queue, order, repeat, shuffled, position } = this.state
    if (!current) return
    this.lastSave = Date.now()
    void db.transaction('rw', db.playback, db.tracks, async () => {
      if (!(await db.tracks.get(current.id))) return
      await db.playback.put({
        id: 'player', trackId: current.id, position, repeat, shuffled,
        queue: queue.map(track => track.id),
        order: order.map(track => track.id),
      })
    }).catch(() => {})
  }

  private async setSystemMetadata(track: Playable, request: number) {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return
    if (this.artworkUrl) URL.revokeObjectURL(this.artworkUrl)
    this.artworkUrl = undefined
    const cover = await db.artwork.get(track.id).catch(() => undefined)
    if (request !== this.requestId) return
    if (cover) this.artworkUrl = URL.createObjectURL(cover.blob)
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title, artist: track.artist,
        album: track.album,
        artwork: this.artworkUrl ? [{ src: this.artworkUrl }] : [],
      })
      navigator.mediaSession.setPositionState?.()
    } catch {
      // Media Session is an enhancement and does not control playback.
    }
  }

  private registerSystemControls() {
    if (!('mediaSession' in navigator)) return
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', this.play], ['pause', this.pause], ['nexttrack', () => this.next()],
      ['previoustrack', this.previous], ['seekto', event => this.seek(event.seekTime ?? this.state.position)],
      ['seekbackward', event => this.seek(this.state.position - (event.seekOffset ?? 10))],
      ['seekforward', event => this.seek(this.state.position + (event.seekOffset ?? 10))],
    ]
    for (const [action, handler] of handlers) {
      try { navigator.mediaSession.setActionHandler(action, handler) } catch { /* optional action */ }
    }
  }
}

export const player = new AudioEngine()
