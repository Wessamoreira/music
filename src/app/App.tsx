import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router'
import { Compass, Heart, House, LibraryBig, ListEnd, ListMusic, Pencil, Plus, Search, Settings2, Trash2, Upload, WifiOff } from 'lucide-react'
import { db, type Playlist } from '../core/storage/db'
import { audioTypes, formatError, importTrack, removeTrack, toggleFavorite } from '../core/storage/library'
import { saveCommonsTrack } from '../core/storage/downloads'
import type { CommonsTrack } from '../core/providers/commons'
import { addToPlaylist, changePlaylistOrder, createPlaylist, deletePlaylist, renamePlaylist } from '../core/storage/playlists'
import { repairJournal } from '../core/storage/media'
import { localTrack, player, type Playable } from '../core/audio/player'
import { Artwork, Brand, Credit, Dialog, DownloadProgress, type DownloadControls } from '../design/components'
import { DiscoverPage } from '../features/catalog'
import { SearchPage } from '../features/search'
import { Home, LibraryPage, PlaylistPage } from '../features/library'
import { MiniPlayer, PlayerDialog } from '../features/now-playing'
import { Settings, useInstallation } from '../features/settings'
import { useLibrary, useOnline } from './hooks'

const navItems = [
  { to: '/', label: 'Início', icon: House },
  { to: '/buscar', label: 'Buscar', icon: Search },
  { to: '/biblioteca', label: 'Biblioteca', icon: LibraryBig },
  { to: '/descobrir', label: 'Descobrir', icon: Compass },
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
  const [activeDownload, setActiveDownload] = useState<DownloadControls['active']>()
  const [importReport, setImportReport] = useState<{ total: number; processed: number; added: number; duplicates: number; failures: string[]; cancelled?: boolean }>()
  const [trackMenu, setTrackMenu] = useState<{ track: Playable; playlist?: string }>()
  const [trackDelete, setTrackDelete] = useState<Playable>()
  const [playlistMenu, setPlaylistMenu] = useState<Playlist>()
  const [playlistForm, setPlaylistForm] = useState<{ playlist?: Playlist }>()
  const [playlistDelete, setPlaylistDelete] = useState<Playlist>()
  const [playlistTarget, setPlaylistTarget] = useState('')
  const [playlistName, setPlaylistName] = useState('')
  const [saving, setSaving] = useState(false)
  const [restoreId, setRestoreId] = useState<string>()
  const importInput = useRef<HTMLInputElement>(null)
  const importJob = useRef<AbortController>(undefined)
  const downloadJob = useRef<AbortController>(undefined)
  const noticeTimer = useRef<number>(undefined)
  const main = useRef<HTMLElement>(null)
  const previousRoute = useRef(location.pathname)
  const { needRefresh: [needsUpdate], updateServiceWorker } = useRegisterSW()
  const tracks = useMemo(() => data.tracks.map(localTrack), [data.tracks])
  const saved = useMemo(() => new Map(tracks.flatMap(track => track.credit && !track.missingMedia ? [[track.credit.pageId, track] as const] : [])), [tracks])
  const favorites = new Set(data.favorites.map(item => item.trackId))
  const artists = useMemo(() => {
    const byId = new Map(data.tracks.map(track => [track.id, track.artist]))
    const recent = [...data.favorites, ...data.history].flatMap(entry => byId.get(entry.trackId) ?? [])
    return [...new Set(recent)].filter(artist => artist !== 'Artista desconhecido').slice(0, 6)
  }, [data.favorites, data.history, data.tracks])

  useEffect(() => {
    void repairJournal().catch(() => {})
    void player.restore().then(() => {
      if (player.getState().current?.source === 'local') setRestoreId(player.getState().current?.id)
    }).catch(() => {})
    return () => {
      importJob.current?.abort()
      downloadJob.current?.abort()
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
    if (previousRoute.current === location.pathname) return
    previousRoute.current = location.pathname
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [location.pathname])

  useEffect(() => {
    if (status !== 'ready' || current?.source !== 'local') return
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

  async function download(track: CommonsTrack) {
    if (busy || downloadJob.current || saved.has(track.credit.pageId)) return
    if (!online) return notify('Conecte-se à internet para baixar esta faixa.')
    const job = new AbortController()
    downloadJob.current = job
    setBusy(true)
    setActiveDownload({ track, received: 0 })
    if (navigator.storage?.persist) void navigator.storage.persist().catch(() => {})
    let lastUpdate = 0
    try {
      await saveCommonsTrack(track, job.signal, received => {
        if (received === track.bytes || Date.now() - lastUpdate >= 120) {
          lastUpdate = Date.now()
          setActiveDownload({ track, received })
        }
      })
      notify('Faixa disponível offline em Biblioteca → Baixadas.')
    } catch (error) {
      notify(job.signal.aborted ? 'Download cancelado.' : error instanceof TypeError
        ? 'Não foi possível baixar o áudio. Confira a conexão e tente novamente.' : formatError(error))
    } finally {
      downloadJob.current = undefined
      setActiveDownload(undefined)
      setBusy(false)
    }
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
    setTrackMenu({ track, playlist })
  }

  function editPlaylist(playlist?: Playlist) {
    setPlaylistMenu(undefined)
    setPlaylistName(playlist?.name ?? '')
    setPlaylistForm({ playlist })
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
    void action(async () => {
      if (playlistForm?.playlist) await renamePlaylist(playlistForm.playlist.id, playlistName)
      else navigate('/playlist/' + await createPlaylist(playlistName))
      setPlaylistForm(undefined)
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
    data, current, recentLocal: tracks.find(track => track.id === restoreId), onImport, more, editPlaylist,
    playlistActions: setPlaylistMenu,
  }
  const mobileNav = navItems.filter(item => item.to !== '/descobrir')
  const busyImport = !!importJob.current
  const downloads: DownloadControls = { saved, busy, active: activeDownload, save: track => void download(track), cancel: () => downloadJob.current?.abort() }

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
    <div className="mobile-header"><Link to="/" className="brand-link" aria-label="Acervo, Início"><Brand /></Link><Link className="icon-button" to="/descobrir" aria-label="Descobrir" title="Descobrir"><Compass size={23} /></Link></div>
    <main ref={main} id="conteudo" tabIndex={-1} className="content">
      {!online && <div className="offline-notice" role="status"><WifiOff size={17} /> Offline. Sua biblioteca está disponível.</div>}
      {status === 'loading' && <p role="status" className="loading-app">Abrindo a biblioteca…</p>}
      {status === 'error' && <p className="message" role="alert">O navegador não abriu a biblioteca local. Verifique se ele permite armazenamento neste site e tente reabrir.</p>}
      <DownloadProgress downloads={downloads} />
      {status === 'ready' && <Routes>
        <Route path="/" element={<Home {...props} />} />
        <Route path="/buscar" element={<SearchPage tracks={tracks} current={current?.id} more={more} online={online} downloads={downloads} onImport={onImport} />} />
        <Route path="/biblioteca" element={<LibraryPage {...props} />} />
        <Route path="/playlist/:id" element={<PlaylistPage {...props} />} />
        <Route path="/descobrir" element={<DiscoverPage online={online} current={current?.id} artists={artists} />} />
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
    {opening && current && <PlayerDialog close={() => setOpening(false)} favoriteIds={favorites} notify={notify} downloads={downloads} />}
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
      {trackMenu.track.source === 'local' && trackMenu.track.credit && <Credit credit={trackMenu.track.credit} />}
      <div className="menu-actions">
        <button onClick={() => void action(async () => { await toggleFavorite(trackMenu.track.id); setTrackMenu(undefined) })}><Heart size={20} /> {favorites.has(trackMenu.track.id) ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}</button>
        <button onClick={() => { player.addToQueue(trackMenu.track); setTrackMenu(undefined); notify('Faixa disponível na fila.') }}><ListEnd size={20} /> Adicionar à fila</button>
        {trackMenu.playlist && <>
          <button onClick={() => void action(() => changePlaylistOrder(trackMenu.playlist!, trackMenu.track.id, -1))}><ListMusic size={20} /> Mover para cima na playlist</button>
          <button onClick={() => void action(() => changePlaylistOrder(trackMenu.playlist!, trackMenu.track.id, 1))}><ListMusic size={20} /> Mover para baixo na playlist</button>
          <button onClick={() => void action(async () => { await db.entries.delete([trackMenu.playlist!, trackMenu.track.id]); setTrackMenu(undefined) }, 'Faixa retirada da playlist.')}><ListMusic size={20} /> Retirar da playlist</button>
        </>}
        <button className="danger-text" onClick={() => { setTrackDelete(trackMenu.track); setTrackMenu(undefined) }}><Trash2 size={19} /> Excluir da biblioteca</button>
      </div>
      {!!data.playlists.length && <form className="playlist-picker" onSubmit={event => {
        event.preventDefault()
        void action(async () => { await addToPlaylist(playlistTarget, trackMenu.track.id); setTrackMenu(undefined) }, 'Faixa na playlist.')
      }}><label>Adicionar à playlist<select value={playlistTarget} onChange={event => setPlaylistTarget(event.target.value)} required>
        <option value="" disabled>Escolher playlist</option>{data.playlists.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select></label><button className="button secondary" disabled={!playlistTarget || saving}>Adicionar</button></form>}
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
    {playlistForm && <Dialog title={playlistForm.playlist ? 'Renomear playlist' : 'Nova playlist'} close={() => { if (!saving) setPlaylistForm(undefined) }}>
      <h2>{playlistForm.playlist ? 'Renomear playlist' : 'Nova playlist'}</h2>
      <form onSubmit={savePlaylist}><label className="field">Nome da playlist<input autoFocus maxLength={100} value={playlistName} onChange={event => setPlaylistName(event.target.value)} required /></label>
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
