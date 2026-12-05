import { ArrowUpRight, Film, ListMusic, Play, Upload, UserRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { LibraryData } from '../app/hooks'
import { player, type Playable } from '../core/audio/player'
import { artistKey, artistUrl, musicStyles, type MusicStyle } from '../core/music'
import { youtubeClips } from '../core/providers/youtube'
import { Artwork, Empty, TrackList } from '../design/components'
import { MusicPreferences } from './music-profile'

export function Home({ data, current, onImport, more }: {
  data: LibraryData
  current?: Playable
  onImport: () => void
  more: (track: Playable) => void
}) {
  const [style, setStyle] = useState<MusicStyle>()
  const { profile, favorites, history, tracks } = data
  const ready = useMemo(() => tracks.filter(track => !track.missingMedia), [tracks])
  const following = new Set(profile?.artists.map(artistKey))
  const favoriteIds = new Set(favorites.map(favorite => favorite.trackId))
  const historyById = new Map(history.map(event => [event.trackId, event]))
  const matching = style ? ready.filter(track => track.styles?.includes(style)) : ready
  const matchingById = new Map(matching.map(track => [track.id, track]))
  const recent = history.flatMap(event => matchingById.get(event.trackId) ?? []).slice(0, 5)
  const resume = current ? matchingById.get(current.id) ?? recent[0] : recent[0]
  const recentCutoff = Date.now() - 30 * 86_400_000
  const forYou = matching.map(track => {
    const event = historyById.get(track.id)
    const affinity = track.styles?.some(tag => profile?.styles.includes(tag))
    const recentlyPlayed = (event?.playedAt ?? 0) > recentCutoff
    const score = 5 * Number(following.has(artistKey(track.artist))) + 4 * Number(!!affinity)
      + 2 * Number(favoriteIds.has(track.id)) + Number(recentlyPlayed) + Math.min(event?.count ?? 0, 3)
    return { track, score }
  }).sort((a, b) => b.score - a.score).map(item => item.track)
  const featured = forYou.find(track => track.id !== resume?.id) ?? forYou[0]
  const featureIsCurrent = !!featured && featured.id === current?.id
  const seen = new Set(featured ? [artistKey(featured.artist)] : [])
  const otherTracks = forYou.filter(track => track.id !== featured?.id && track.id !== resume?.id)
  const variedTracks = otherTracks.filter(track => {
    const key = artistKey(track.artist)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const variedIds = new Set(variedTracks.map(track => track.id))
  const suggestions = [...variedTracks, ...otherTracks.filter(track => !variedIds.has(track.id))].slice(0, 6)
  const mostPlayed = matching.filter(track => (historyById.get(track.id)?.count ?? 0) > 0).sort((a, b) =>
    (historyById.get(b.id)?.count ?? 0) - (historyById.get(a.id)?.count ?? 0)
    || (historyById.get(b.id)?.playedAt ?? 0) - (historyById.get(a.id)?.playedAt ?? 0))
  const followed = (profile?.artists ?? []).flatMap(name => {
    const key = artistKey(name)
    const track = matching.find(item => artistKey(item.artist) === key)
    const hasClips = youtubeClips.some(clip => clip.artist && artistKey(clip.artist) === key)
    return (!style || track || (style === 'Sertanejo' && hasClips)) ? [{ name, track }] : []
  }).slice(0, 8)

  function artistChoices(styles: MusicStyle[]) {
    const names = tracks.filter(track => track.styles?.some(tag => styles.includes(tag))).map(track => track.artist)
    if (styles.includes('Sertanejo')) {
      names.push(...youtubeClips.flatMap(clip => clip.artist ?? []))
    }
    return [...new Map(names.map(name => [artistKey(name), name])).values()].filter(name => name !== 'Artista desconhecido').slice(0, 8)
  }

  return <>
    <header className="page-header home-header">
      <h1>Início</h1>
      {ready.length > 0 && <button className="button secondary" onClick={onImport}><Upload size={17} /> Importar</button>}
    </header>
    <div className="filter-bar home-filters" role="group" aria-label="Filtrar sugestões">
      <button className={`chip ${!style ? 'selected' : ''}`} aria-pressed={!style} onClick={() => setStyle(undefined)}>Para você</button>
      {musicStyles.map(item => <button key={item} className={`chip ${item === style ? 'selected' : ''}`}
        aria-pressed={item === style} onClick={() => setStyle(item)}>{item}</button>)}
    </div>
    {featured ? <section className="music-feature" aria-label="Faixa em destaque">
      <Artwork track={featured} className="music-feature-art" />
      <div className="music-feature-copy">
        <h2>{featured.title}</h2>
        <Link to={artistUrl(featured.artist)}>{featured.artist}</Link>
        <button className="button primary" aria-label={`${featureIsCurrent ? 'Continuar' : 'Tocar'} ${featured.title}`}
          onClick={() => featureIsCurrent ? player.play() : player.start(featured, forYou)}>
          <Play size={17} fill="currentColor" /> {featureIsCurrent ? 'Continuar' : 'Tocar'}
        </button>
      </div>
    </section> : !style ? <section className="intro-hero">
      <div className="intro-content">
        <h2>Sua música.<br /> Seu acervo.</h2>
        <p>Importe seus arquivos para montar a biblioteca e ouvir offline.</p>
        <button className="button primary" onClick={onImport}><Upload size={19} /> Importar arquivos</button>
      </div>
      <div className="hero-art" aria-hidden="true"><span className="record"><span className="record-label"><span /></span></span></div>
    </section> : <Empty title={`Nenhuma faixa de ${style} no aparelho`}>
      <p>Importe suas músicas ou ajuste o estilo nas opções de uma faixa da biblioteca.</p>
      <button className="button secondary" onClick={onImport}><Upload size={17} /> Importar arquivos</button>
    </Empty>}

    {!profile && <section className="taste-setup section">
      <h2>O que você gosta de ouvir?</h2>
      <MusicPreferences initial={[]} artists={artistChoices} setup />
    </section>}

    {resume && resume.id !== featured?.id && <section className="section">
      <h2>Continuar ouvindo</h2>
      <div className="resume">
        <Artwork track={resume} />
        <div><strong>{resume.title}</strong><span>{resume.artist}</span></div>
        <button className="round-play" aria-label={`Continuar ${resume.title}`}
          onClick={() => current?.id === resume.id ? player.play() : player.start(resume, forYou)}><Play fill="currentColor" size={22} /></button>
      </div>
    </section>}
    {followed.length > 0 && <section className="section">
      <h2>Artistas que você segue</h2>
      <div className="music-artists">{followed.map(({ name, track }) => <Link key={name} to={artistUrl(name)}>
        {track ? <Artwork track={track} /> : <span className="artist-placeholder" aria-hidden="true"><UserRound size={26} /></span>}
        <strong>{name}</strong>
      </Link>)}</div>
    </section>}
    {suggestions.length > 0 && <section className="section">
      <h2>{style ? `Mais de ${style}` : 'Para ouvir agora'}</h2>
      <div className="music-suggestions">{suggestions.map(track => <button className="music-tile" key={track.id}
        aria-label={`Tocar ${track.title}, de ${track.artist}`} onClick={() => player.start(track, forYou)}>
        <Artwork track={track} /><strong>{track.title}</strong><span>{track.artist}</span>
      </button>)}</div>
    </section>}
    {mostPlayed.length > 0 && <section className="section">
      <h2>Suas mais ouvidas</h2>
      <TrackList tracks={mostPlayed.slice(0, 8)} active={current?.id} onPlay={track => player.start(track, mostPlayed)} onMore={more} />
    </section>}
    {!mostPlayed.length && recent.some(track => track.id !== featured?.id && track.id !== resume?.id) && <section className="section">
      <h2>Recentes</h2>
      <TrackList tracks={recent.filter(track => track.id !== featured?.id && track.id !== resume?.id)}
        active={current?.id} onPlay={track => player.start(track, recent)} onMore={more} />
    </section>}
    {!style && data.playlists.length > 0 && <section className="section">
      <div className="section-heading"><h2>Suas playlists</h2><Link to="/biblioteca?filtro=Playlists">Ver playlists</Link></div>
      <div className="playlist-grid">{data.playlists.slice(0, 6).map(list => <Link className="playlist-link" key={list.id} to={`/playlist/${list.id}`}>
        <ListMusic size={20} /><span>{list.name}</span>
      </Link>)}</div>
    </section>}
    {!style && <div className="home-discover">
      <Link className="button quiet" to="/clipes"><Film size={17} /> Clipes <ArrowUpRight size={15} /></Link>
    </div>}
  </>
}
