import { useState } from 'react'
import { musicStyles, type MusicStyle } from '../core/music'
import { saveMusicStyles } from '../core/storage/profile'

export function StyleChoices({ value, change }: {
  value: MusicStyle[]
  change: (styles: MusicStyle[]) => void
}) {
  return <div className="filter-bar" role="group" aria-label="Estilos favoritos">
    {musicStyles.map(style => <button type="button" className={`chip ${value.includes(style) ? 'selected' : ''}`}
      key={style} aria-pressed={value.includes(style)}
      onClick={() => change(value.includes(style) ? value.filter(item => item !== style) : [...value, style])}>{style}</button>)}
  </div>
}

export function MusicPreferences({ initial, artists, saved, setup }: {
  initial: MusicStyle[]
  artists?: (styles: MusicStyle[]) => string[]
  saved?: () => void
  setup?: boolean
}) {
  const [styles, setStyles] = useState(initial)
  const [follow, setFollow] = useState<string[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const names = artists?.(styles) ?? []

  async function save(skip = false) {
    setPending(true)
    setError('')
    try {
      await saveMusicStyles(skip ? [] : styles, skip ? [] : follow.filter(name => names.includes(name)))
      saved?.()
    } catch {
      setError('Não foi possível salvar suas preferências.')
    } finally {
      setPending(false)
    }
  }

  return <>
    <StyleChoices value={styles} change={setStyles} />
    {names.length > 0 && <div className="taste-artists">
      <p>Artistas para seguir</p>
      <div className="filter-bar" role="group" aria-label="Artistas para seguir">
        {names.map(name => <button className={`chip ${follow.includes(name) ? 'selected' : ''}`} type="button" key={name}
          aria-pressed={follow.includes(name)} onClick={() => setFollow(previous => previous.includes(name)
            ? previous.filter(artist => artist !== name) : [...previous, name])}>{name}</button>)}
      </div>
    </div>}
    {error && <p className="message" role="alert">{error}</p>}
    <div className="inline-actions">
      <button className="button secondary" disabled={pending || (setup && !styles.length)} onClick={() => void save()}>{setup ? 'Salvar preferências' : 'Salvar estilos'}</button>
      {setup && <button className="button quiet" disabled={pending} onClick={() => void save(true)}>Pular</button>}
    </div>
  </>
}
