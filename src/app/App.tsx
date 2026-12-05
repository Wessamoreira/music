import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router'
import { Film, Heart, House, LibraryBig, ListEnd, ListMusic, ListStart, Pencil, Plus, Search, Settings2, Tag, Trash2, Upload, WifiOff } from 'lucide-react'
import { db, type Playlist } from '../core/storage/db'
import { audioTypes, formatError, importTrack, removeTrack, toggleFavorite } from '../core/storage/library'
import { matchTrackClip, type YouTubeClip } from '../core/providers/youtube'
import type { MusicStyle } from '../core/music'
import { addToPlaylist, changePlaylistOrder, createPlaylist, deletePlaylist, renamePlaylist } from '../core/storage/playlists'
import { repairJournal } from '../core/storage/media'
import { player, type Playable } from '../core/audio/player'
import { Artwork, Brand, Credit, Dialog } from '../design/components'
import { ClipDialog, ClipsPage } from '../features/clips'
import { SearchPage } from '../features/search'
import { Home } from '../features/home'
import { LibraryPage, PlaylistPage } from '../features/library'
import { StyleChoices } from '../features/music-profile'
import { MiniPlayer, PlayerDialog } from '../features/now-playing'
import { Settings, useInstallation } from '../features/settings'
import { useLibrary, useOnline } from './hooks'

const navItems = [
  { to: '/', label: 'Início', icon: House },
  { to: '/buscar', label: 'Buscar', icon: Search },
  { to: '/biblioteca', label: 'Biblioteca', icon: LibraryBig },
  { to: '/clipes', label: 'Clipes', icon: Film },
  { to: '/ajustes', label: 'Ajustes', icon: Settings2 },
]

export function App() {
  const { data, status } = useLibrary()
  const online = useOnline()
  const installation = useInstallation()
  const navigate = useNavigate()
  const location = useLocation()
  const current = useSyncExternalStore(player.subscribe, () => player.getState().current)
  const [opening, setOpening] = useState(false)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [clip, setClip] = useState<{ item: YouTubeClip; startInVideo?: boolean }>()
  const [importReport, setImportReport] = useState<{ total: number; processed: number; added: number; duplicates: number; failures: string[]; cancelled?: boolean }>()
  const [trackMenu, setTrackMenu] = useState<{ track: Playable; playlist?: string }>()
  const [trackDelete, setTrackDelete] = useState<Playable>()
  const [playlistMenu, setPlaylistMenu] = useState<Playlist>()
  const [playlistForm, setPlaylistForm] = useState<{ playlist?: Playlist; trackIds?: string[]; album?: string }>()
  const [playlistDelete, setPlaylistDelete] = useState<Playlist>()
  const [playlistTarget, setPlaylistTarget] = useState('')
  const [playlistName, setPlaylistName] = useState('')
  const [playlistError, setPlaylistError] = useState('')
  const [saving, setSaving] = useState(false)
  const [trackStyles, setTrackStyles] = useState<MusicStyle[]>()
  const importInput = useRef<HTMLInputElement>(null)
  const importJob = useRef<AbortController>(undefined)
  const noticeTimer = useRef<number>(undefined)
  const main = useRef<HTMLElement>(null)
  const detailParams = new URLSearchParams(location.search)
  const contentRoute = location.pathname + (detailParams.get('artista') ?? detailParams.get('album') ?? '')
  const previousRoute = useRef(contentRoute)
  const { needRefresh: [needsUpdate], updateServiceWorker } = useRegisterSW()
  const tracks = data.tracks
  const favorites = new Set(data.favorites.map(item => item.trackId))
  const menuClip = trackMenu && online ? matchTrackClip(trackMenu.track.title, trackMenu.track.artist) : undefined
  const playlistDialogTitle = playlistForm?.album ? 'Salvar álbum como playlist' : playlistForm?.playlist ? 'Renomear playlist' : 'Nova playlist'
  const playlistTrackCount = playlistForm?.trackIds?.length ?? 0

  useEffect(() => {
    void repairJournal().catch(() => {})
    void player.restore().catch(() => {})
    return () => {
      importJob.current?.abort()
      window.clearTimeout(noticeTimer.current)
    }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = data.theme
    const scheme = matchMedia('(prefers-color-scheme: light)')
    const update = () => document.querySelector('meta[name="theme-color"]')?.setAttribute('content',
      data.theme === 'light' || data.theme === 'system' && scheme.matches ? '#f7f7fa' : '#08080a')
    update()
    scheme.addEventListener('change', update)
    return () => scheme.removeEventListener('change', update)
  }, [data.theme])

  useEffect(() => {
    if (previousRoute.current === contentRoute) return
    previousRoute.current = contentRoute
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [contentRoute])

  useEffect(() => {
    if (status !== 'ready' || !current) return
    if (!data.tracks.some(track => track.id === current.id)) {
      void db.tracks.get(current.id).then(available => {
        if (!available && player.getState().current?.id === current.id) {
          player.stop()
          setOpening(false)
        }
      }).catch(() => {})
    }
  }, [current, data.tracks, status])

  function notify(message: string) {
    window.clearTimeout(noticeTimer.current)
    setNotice(message)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 6500)
  }

  function onImport() {
    if (importJob.current) return
    if (busy) return notify('Aguarde a operação em andamento.')
    importInput.current?.click()
  }

  async function importFiles(files: File[]) {
    if (!files.length || busy || importJob.current) return
    const job = new AbortController()
    importJob.current = job
    setBusy(true)
    let report = { total: files.length, processed: 0, added: 0, duplicates: 0, failures: [] as string[] }
    setImportReport(report)
    if (navigator.storage?.persist) void navigator.storage.persist().catch(() => {})
    try {
      for (const file of files) {
        if (job.signal.aborted) break
        let result: 'added' | 'duplicate' | undefined
        let failure: string | undefined
        try {
          result = await importTrack(file, job.signal)
        } catch (cause) {
          if (job.signal.aborted) break
          failure = file.name + ' — ' + formatError(cause)
        }
        report = {
          ...report, processed: report.processed + 1,
          added: report.added + Number(result === 'added'),
          duplicates: report.duplicates + Number(result === 'duplicate'),
          failures: failure ? [...report.failures, failure] : report.failures,
        }
        setImportReport(report)
      }
    } finally {
      setBusy(false)
      importJob.current = undefined
      if (job.signal.aborted) setImportReport({ ...report, cancelled: true })
    }
  }

  function more(track: Playable, playlist?: string) {
    setPlaylistTarget('')
    setTrackStyles(undefined)
    setTrackMenu({ track: tracks.find(item => item.id === track.id) ?? track, playlist })
  }

  function editPlaylist(playlist?: Playlist) {
    setPlaylistMenu(undefined)
    setPlaylistName(playlist?.name ?? '')
    setPlaylistError('')
    setPlaylistForm({ playlist })
  }

  function saveAlbumAsPlaylist(title: string, tracks: Playable[]) {
    setPlaylistName(title.slice(0, 100))
    setPlaylistError('')
    setPlaylistForm({ album: title, trackIds: tracks.map(track => track.id) })
  }

  async function action(run: () => Promise<unknown>, success?: string) {
    if (saving) return
    setSaving(true)
    try {
      await run()
      if (success) notify(success)
    } catch (error) {
      notify(formatError(error))
    } finally {
      setSaving(false)
    }
  }

  function savePlaylist(event: FormEvent) {
    event.preventDefault()
    setPlaylistError('')
    void action(async () => {
      try {
        if (playlistForm?.playlist) await renamePlaylist(playlistForm.playlist.id, playlistName)
        else {
          const id = await createPlaylist(playlistName, playlistForm?.trackIds)
          if (playlistForm?.album) {
            notify('Álbum salvo como playlist.')
            navigate('/playlist/' + id)
          } else if (playlistForm?.trackIds?.length) notify('Faixa adicionada à nova playlist.')
          else navigate('/playlist/' + id)
        }
        setPlaylistForm(undefined)
      } catch (error) {
        setPlaylistError(formatError(error))
      }
    })
  }

  function update() {
    if (busy || ['playing', 'buffering', 'loading'].includes(player.getState().status)) {
      notify('Pause a música e aguarde as operações para atualizar.')
      return
    }
    void updateServiceWorker(true).catch(() => notify('Não foi possível atualizar agora.'))
  }

  const props = {
    data, current, onImport, more, editPlaylist,
    playlistActions: setPlaylistMenu,
  }
  const mobileNav = navItems.filter(item => item.to !== '/clipes')
  const busyImport = !!importJob.current

  return <div className={`app ${current ? 'has-player' : ''}`}>
    <a className="skip-link" href="#conteudo" onClick={event => {
      if (!main.current) return
      event.preventDefault()
      main.current.focus()
    }}>Ir ao conteúdo</a>
    <aside className="sidebar">
      <Link to="/" className="brand-link" aria-label="Acervo, Início"><Brand /></Link>
      <nav aria-label="Navegação principal">{navItems.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'}><Icon size={20} strokeWidth={1.9} /><span>{label}</span></NavLink>)}</nav>
      {!!data.playlists.length && <div className="sidebar-playlists">
        <div><span>Playlists</span><button className="icon-button" aria-label="Criar playlist" onClick={() => editPlaylist()}><Plus size={19} /></button></div>
        {data.playlists.slice(0, 8).map(playlist => <NavLink key={playlist.id} to={`/playlist/${playlist.id}`}><ListMusic size={17} /> <span>{playlist.name}</span></NavLink>)}
      </div>}
      <div className="sidebar-foot"><button className="button secondary" onClick={onImport}><Upload size={17} /> Importar arquivos</button></div>
    </aside>
    <div className="mobile-header"><Link to="/" className="brand-link" aria-label="Acervo, Início"><Brand /></Link><NavLink className="icon-button" to="/clipes" aria-label="Clipes" title="Clipes"><Film size={23} /></NavLink></div>
    <main ref={main} id="conteudo" tabIndex={-1} className="content">
      {!online && <div className="offline-notice" role="status"><WifiOff size={17} /> Offline. Sua biblioteca está disponível.</div>}
      {status === 'loading' && <p role="status" className="loading-app">Abrindo a biblioteca…</p>}
      {status === 'error' && <p className="message" role="alert">O navegador não abriu a biblioteca local. Verifique se ele permite armazenamento neste site e tente reabrir.</p>}
      {status === 'ready' && <Routes>
        <Route path="/" element={<Home {...props} />} />
        <Route path="/buscar" element={<SearchPage tracks={tracks} current={current?.id} more={more} online={online} onOpenClip={item => setClip({ item })} onImport={onImport} />} />
        <Route path="/biblioteca" element={<LibraryPage {...props} online={online} onOpenClip={item => setClip({ item })} saveAlbumAsPlaylist={saveAlbumAsPlaylist} />} />
        <Route path="/playlist/:id" element={<PlaylistPage {...props} />} />
        <Route path="/clipes" element={<ClipsPage online={online} onOpen={item => setClip({ item })} />} />
        <Route path="/descobrir" element={<Navigate to="/clipes" replace />} />
        <Route path="/ajustes" element={<Settings data={data} installation={installation} busy={busy} onBusy={setBusy} notify={notify} needsUpdate={needsUpdate} update={update} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>}
    </main>
    <div className="docked">
      <MiniPlayer show={() => setOpening(true)} />
      <nav className="mobile-nav" aria-label="Navegação principal">{mobileNav.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'}><Icon size={22} strokeWidth={1.9} /><span>{label}</span></NavLink>)}</nav>
    </div>
    {notice && <div className="toast" role="status">{notice}</div>}
    <input hidden type="file" multiple ref={importInput} aria-label="Arquivos de áudio" accept={Object.keys(audioTypes).map(ext => '.' + ext).join(',')} onChange={event => {
      const files = Array.from(event.currentTarget.files ?? [])
      event.currentTarget.value = ''
      void importFiles(files)
    }} />
    {opening && current && !clip && !trackMenu && !trackDelete && !playlistForm &&
      <PlayerDialog close={() => setOpening(false)} favoriteIds={favorites} notify={notify} more={more} />}
    {clip && <ClipDialog key={clip.item.id} clip={clip.item} online={online} startInVideo={clip.startInVideo} close={() => setClip(undefined)} />}
    {importReport && <Dialog title="Importação de áudio" close={() => { if (!busyImport) setImportReport(undefined) }}>
      <h2>{busyImport ? 'Importando áudio' : 'Importação de áudio'}</h2>
      <progress aria-label="Arquivos processados" value={importReport.processed} max={importReport.total} />
      <p role="status">{importReport.processed} de {importReport.total} arquivos processados.</p>
      <p>{importReport.added} importado(s) · {importReport.duplicates} duplicado(s) · {importReport.failures.length} falha(s)</p>
      {importReport.cancelled && <p>Importação cancelada. As faixas já gravadas foram mantidas.</p>}
      {!!importReport.failures.length && <ul className="failure-list">{importReport.failures.map((failure, index) => <li key={index}>{failure}</li>)}</ul>}
      <div className="inline-actions">
        {busyImport ? <button className="button secondary" onClick={() => importJob.current?.abort()}>Cancelar importação</button> : <>
          <button className="button primary" onClick={() => { setImportReport(undefined); navigate('/biblioteca') }}>Abrir Biblioteca</button>
          <button className="button quiet" onClick={() => setImportReport(undefined)}>Fechar</button>
        </>}
      </div>
    </Dialog>}
    {trackMenu && <Dialog title="Opções da faixa" close={() => setTrackMenu(undefined)}>
      <div className="dialog-track"><Artwork track={trackMenu.track} /><div><h2>{trackMenu.track.title}</h2><p>{trackMenu.track.artist}</p></div></div>
      {trackMenu.track.credit && <Credit credit={trackMenu.track.credit} />}
      <div className="menu-actions">
        <button onClick={() => void action(async () => { await toggleFavorite(trackMenu.track.id); setTrackMenu(undefined) })}><Heart size={20} /> {favorites.has(trackMenu.track.id) ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}</button>
        {!trackMenu.track.missingMedia && trackMenu.track.id !== current?.id && <>
          <button onClick={() => { player.addToQueue(trackMenu.track, true); setTrackMenu(undefined); notify('Faixa disponível na fila.') }}><ListStart size={20} /> Tocar a seguir</button>
          <button onClick={() => { player.addToQueue(trackMenu.track); setTrackMenu(undefined); notify('Faixa disponível na fila.') }}><ListEnd size={20} /> Adicionar à fila</button>
        </>}
        {menuClip && <button onClick={() => {
          setTrackMenu(undefined)
          setClip({ item: menuClip, startInVideo: opening })
        }}><Film size={20} /> Ver clipe</button>}
        <button aria-expanded={!!trackStyles} onClick={() => setTrackStyles(trackStyles ? undefined : trackMenu.track.styles ?? [])}>
          <Tag size={19} /> Editar estilos
        </button>
        {trackMenu.playlist && <>
          <button onClick={() => void action(() => changePlaylistOrder(trackMenu.playlist!, trackMenu.track.id, -1))}><ListMusic size={20} /> Mover para cima na playlist</button>
          <button onClick={() => void action(() => changePlaylistOrder(trackMenu.playlist!, trackMenu.track.id, 1))}><ListMusic size={20} /> Mover para baixo na playlist</button>
          <button onClick={() => void action(async () => { await db.entries.delete([trackMenu.playlist!, trackMenu.track.id]); setTrackMenu(undefined) }, 'Faixa retirada da playlist.')}><ListMusic size={20} /> Retirar da playlist</button>
        </>}
        <button className="danger-text" onClick={() => { setTrackDelete(trackMenu.track); setTrackMenu(undefined) }}><Trash2 size={19} /> Excluir da biblioteca</button>
      </div>
      {trackStyles && <div className="track-style-editor">
        <StyleChoices value={trackStyles} change={setTrackStyles} />
        <button className="button secondary" disabled={saving} onClick={() => void action(async () => {
          if (!(await db.tracks.update(trackMenu.track.id, { styles: trackStyles }))) throw new Error('A faixa não está disponível.')
          setTrackMenu(undefined)
        }, 'Estilos da faixa atualizados.')}>Salvar estilos da faixa</button>
      </div>}
      {!!data.playlists.length && <form className="playlist-picker" onSubmit={event => {
        event.preventDefault()
        void action(async () => { await addToPlaylist(playlistTarget, trackMenu.track.id); setTrackMenu(undefined) }, 'Faixa na playlist.')
      }}><label>Adicionar à playlist<select value={playlistTarget} onChange={event => setPlaylistTarget(event.target.value)} required>
        <option value="" disabled>Escolher playlist</option>{data.playlists.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select></label><button className="button secondary" disabled={!playlistTarget || saving}>Adicionar</button></form>}
      <button className="button secondary" onClick={() => {
        setPlaylistForm({ trackIds: [trackMenu.track.id] })
        setPlaylistName('')
        setPlaylistError('')
        setTrackMenu(undefined)
      }}><Plus size={17} /> Nova playlist</button>
      <button className="button quiet" onClick={() => setTrackMenu(undefined)}>Fechar</button>
    </Dialog>}
    {trackDelete && <Dialog title="Excluir faixa" close={() => { if (!saving) setTrackDelete(undefined) }}>
      <h2>Excluir faixa?</h2><p>“{trackDelete.title}” sairá da biblioteca, das playlists e dos favoritos deste dispositivo.</p>
      <div className="inline-actions">
        <button className="button danger" disabled={busy || saving} onClick={() => void action(async () => {
          await removeTrack(trackDelete.id)
          player.remove(trackDelete.id)
          setOpening(false)
          setTrackDelete(undefined)
        }, 'Faixa excluída.')}>Excluir faixa</button>
        <button className="button quiet" disabled={saving} onClick={() => setTrackDelete(undefined)}>Cancelar</button>
      </div>
    </Dialog>}
    {playlistMenu && <Dialog title="Opções da playlist" close={() => setPlaylistMenu(undefined)}>
      <h2>{playlistMenu.name}</h2>
      <div className="menu-actions">
        <button onClick={() => editPlaylist(playlistMenu)}><Pencil size={19} /> Renomear playlist</button>
        <button className="danger-text" onClick={() => { setPlaylistDelete(playlistMenu); setPlaylistMenu(undefined) }}><Trash2 size={19} /> Excluir playlist</button>
      </div>
      <button className="button quiet" onClick={() => setPlaylistMenu(undefined)}>Fechar</button>
    </Dialog>}
    {playlistForm && <Dialog title={playlistDialogTitle} close={() => { if (!saving) setPlaylistForm(undefined) }}>
      <h2>{playlistDialogTitle}</h2>
      {playlistForm.album && <p>{playlistTrackCount === 1 ? '1 faixa' : `${playlistTrackCount} faixas`} de “{playlistForm.album}” na sua biblioteca.</p>}
      <form onSubmit={savePlaylist}><label className="field">Nome da playlist<input autoFocus maxLength={100} value={playlistName} onChange={event => setPlaylistName(event.target.value)} required /></label>
        {playlistError && <p className="message" role="alert">{playlistError}</p>}
        <div className="inline-actions"><button className="button primary" disabled={!playlistName.trim() || saving}>Salvar playlist</button><button className="button quiet" type="button" disabled={saving} onClick={() => setPlaylistForm(undefined)}>Cancelar</button></div>
      </form>
    </Dialog>}
    {playlistDelete && <Dialog title="Excluir playlist" close={() => { if (!saving) setPlaylistDelete(undefined) }}>
      <h2>Excluir playlist?</h2><p>“{playlistDelete.name}” será removida. As faixas continuam na biblioteca.</p>
      <div className="inline-actions"><button className="button danger" disabled={saving} onClick={() => void action(async () => {
        await deletePlaylist(playlistDelete.id)
        setPlaylistDelete(undefined)
        navigate('/biblioteca?filtro=Playlists')
      }, 'Playlist excluída.')}>Excluir playlist</button><button className="button quiet" disabled={saving} onClick={() => setPlaylistDelete(undefined)}>Cancelar</button></div>
    </Dialog>}
  </div>
}
