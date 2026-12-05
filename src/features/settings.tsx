import { useEffect, useRef, useState } from 'react'
import { Archive, Download, HardDrive, Music2, Share2, ShieldCheck, Sun, Upload } from 'lucide-react'
import type { LibraryData } from '../app/hooks'
import { player } from '../core/audio/player'
import { db, type Theme } from '../core/storage/db'
import { formatError } from '../core/storage/library'
import { Dialog, formatBytes } from '../design/components'
import { MusicPreferences } from './music-profile'

interface InstallEvent extends Event {
  prompt(): Promise<unknown>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function useInstallation() {
  const [prompt, setPrompt] = useState<InstallEvent>()
  const [installed, setInstalled] = useState(() =>
    matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)
  useEffect(() => {
    const before = (event: Event) => { event.preventDefault(); setPrompt(event as InstallEvent) }
    const after = () => { setPrompt(undefined); setInstalled(true) }
    window.addEventListener('beforeinstallprompt', before)
    window.addEventListener('appinstalled', after)
    return () => {
      window.removeEventListener('beforeinstallprompt', before)
      window.removeEventListener('appinstalled', after)
    }
  }, [])
  return {
    installed,
    async run() {
      if (!prompt) return false
      await prompt.prompt()
      await prompt.userChoice
      setPrompt(undefined)
      return true
    },
  }
}

export function Settings({ data, installation, busy, onBusy, notify, needsUpdate, update }: {
  data: LibraryData
  installation: ReturnType<typeof useInstallation>
  busy: boolean
  onBusy: (busy: boolean) => void
  notify: (message: string) => void
  needsUpdate: boolean
  update: () => void
}) {
  const [quota, setQuota] = useState<StorageEstimate>()
  const [persistent, setPersistent] = useState<boolean>()
  const [installHelp, setInstallHelp] = useState(false)
  const [backupDialog, setBackupDialog] = useState(false)
  const [confirmHistory, setConfirmHistory] = useState(false)
  const [clearingHistory, setClearingHistory] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [preview, setPreview] = useState<{ file: File; tracks: number; playlists: number; audio: number; audioBytes: number }>()
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [replace, setReplace] = useState(false)
  const [prepared, setPrepared] = useState<{ url: string; name: string }>()
  const input = useRef<HTMLInputElement>(null)
  const job = useRef<AbortController>(undefined)
  const mounted = useRef(false)
  const archiveUrl = useRef<string>(undefined)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      job.current?.abort()
      if (archiveUrl.current) URL.revokeObjectURL(archiveUrl.current)
    }
  }, [])

  useEffect(() => {
    void navigator.storage?.estimate?.().then(setQuota).catch(() => {})
    void navigator.storage?.persisted?.().then(setPersistent).catch(() => {})
  }, [data.tracks.length, busy])

  async function operate(action: (signal: AbortSignal) => Promise<void>) {
    if (busy || job.current) return
    const controller = new AbortController()
    job.current = controller
    onBusy(true)
    setError('')
    try {
      await action(controller.signal)
    } catch (cause) {
      if (!controller.signal.aborted) setError(formatError(cause))
      else if (mounted.current) setProgress('Operação cancelada.')
    } finally {
      job.current = undefined
      onBusy(false)
      if (mounted.current && !controller.signal.aborted) setProgress('')
    }
  }

  function exportZip(complete: boolean) {
    setPrepared(undefined)
    if (archiveUrl.current) {
      URL.revokeObjectURL(archiveUrl.current)
      archiveUrl.current = undefined
    }
    void operate(async signal => {
      setProgress('Preparando backup…')
      const { exportBackup } = await import('../core/backup/backup')
      const { blob, missing } = await exportBackup(complete, setProgress, signal)
      signal.throwIfAborted()
      archiveUrl.current = URL.createObjectURL(blob)
      setPrepared({ url: archiveUrl.current, name: `Acervo-${complete ? 'completo' : 'biblioteca'}-${new Date().toISOString().slice(0, 10)}.zip` })
      if (missing) notify(`Backup pronto. ${missing} faixa(s) estavam sem arquivo local.`)
    })
  }

  function readZip(file: File) {
    setReplace(false)
    void operate(async signal => {
      setProgress('Lendo o índice do backup…')
      const { previewBackup } = await import('../core/backup/backup')
      const snapshot = await previewBackup(file)
      signal.throwIfAborted()
      setPreview({ file, ...snapshot })
    })
  }

  function restore() {
    if (!preview) return
    void operate(async signal => {
      const { restoreBackup } = await import('../core/backup/backup')
      await restoreBackup(preview.file, replace, setProgress, signal)
      if (replace) player.stop()
      setPreview(undefined)
      notify('Biblioteca restaurada com sucesso.')
    })
  }

  const bytes = data.tracks.reduce((sum, track) => sum + track.bytes, 0)
  return <>
    <header className="page-header"><h1>Ajustes</h1></header>
    <section className="settings-group">
      <h2><Sun size={22} /> Aparência</h2>
      <label className="setting-row"><span>Tema</span><select value={data.theme} onChange={event => {
        void db.preferences.put({ id: 'theme', value: event.target.value as Theme }).catch(() => notify('Não foi possível salvar o tema.'))
      }}><option value="system">Do sistema</option><option value="dark">Escuro</option><option value="light">Claro</option></select></label>
    </section>
    <section className="settings-group">
      <h2><Music2 size={22} /> Preferências musicais</h2>
      <MusicPreferences key={data.profile?.styles.join(',') ?? ''} initial={data.profile?.styles ?? []} saved={() => notify('Estilos atualizados.')} />
      {data.history.length > 0 && <button className="button quiet" onClick={() => { setConfirmHistory(true); setHistoryError('') }}>Limpar histórico de escuta</button>}
    </section>
    <section className="settings-group">
      <h2><HardDrive size={22} /> Armazenamento</h2>
      <div className="setting-row"><span>Áudio catalogado</span><strong>{formatBytes(bytes)}</strong></div>
      {quota?.quota && typeof quota.usage === 'number' ? <>
        <div className="setting-row"><span>Uso estimado da origem</span><strong>{formatBytes(quota.usage)} / {formatBytes(quota.quota)}</strong></div>
        <progress className="storage-progress" max={quota.quota} value={Math.min(quota.usage, quota.quota)} aria-label="Uso estimado do armazenamento" />
      </> : <p className="muted">Estimativa de espaço indisponível neste navegador.</p>}
      <div className="setting-row"><span>Armazenamento persistente</span>
        {persistent ? <strong>Ativo</strong> : <button className="button secondary" onClick={() => {
          void (async () => {
            const granted = await navigator.storage?.persist?.()
            setPersistent(granted)
            if (!granted) notify('O navegador não concedeu armazenamento persistente.')
          })().catch(() => notify('Não foi possível solicitar armazenamento persistente.'))
        }}>Solicitar</button>}
      </div>
    </section>
    <section className="settings-group">
      <h2><Archive size={22} /> Backup e restauração</h2>
      <p>Guarde uma cópia fora do aplicativo. O backup completo aceita até 128 MiB de áudio nesta versão.</p>
      <div className="inline-actions">
        <button className="button secondary" onClick={() => { setError(''); setProgress(''); setBackupDialog(true) }} disabled={busy}><Download size={17} /> Exportar backup</button>
        <button className="button secondary" onClick={() => { setProgress(''); input.current?.click() }} disabled={busy}><Upload size={17} /> Restaurar ZIP</button>
        <input type="file" ref={input} hidden accept=".zip,application/zip" onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) readZip(file)
        }} />
      </div>
      {!backupDialog && !preview && progress && <p role="status" className="muted">{progress}</p>}
      {!backupDialog && !preview && error && <p role="alert" className="message">{error}</p>}
    </section>
    <section className="settings-group">
      <h2><Share2 size={21} /> Instalação</h2>
      {installation.installed ? <p>O Acervo está aberto como aplicativo.</p> : <button className="button secondary" onClick={() => {
        void installation.run().then(used => { if (!used) setInstallHelp(true) }).catch(() => setInstallHelp(true))
      }}>Instalar aplicativo</button>}
      {needsUpdate && <button className="button secondary" onClick={update}>Atualizar aplicativo</button>}
    </section>
    <section className="settings-group">
      <h2><ShieldCheck size={22} /> Privacidade e versão</h2>
      <p>Sua biblioteca e seu histórico ficam no dispositivo. As capas dos clipes vêm do YouTube. O player do YouTube é carregado quando você abre o vídeo.</p>
      <p className="muted">Acervo 0.1.0</p>
    </section>
    {confirmHistory && <Dialog title="Limpar histórico de escuta" close={() => { if (!clearingHistory) setConfirmHistory(false) }}>
      <h2>Limpar histórico?</h2>
      <p>As músicas recentes e o ranking de escutas vão recomeçar neste aparelho.</p>
      {historyError && <p className="message" role="alert">{historyError}</p>}
      <div className="inline-actions">
        <button className="button danger" disabled={clearingHistory} onClick={() => {
          setClearingHistory(true)
          void db.history.clear().then(() => {
            setConfirmHistory(false)
            notify('Histórico limpo.')
          }).catch(() => setHistoryError('Não foi possível limpar o histórico.')).finally(() => setClearingHistory(false))
        }}>Limpar histórico</button>
        <button className="button quiet" disabled={clearingHistory} onClick={() => setConfirmHistory(false)}>Cancelar</button>
      </div>
    </Dialog>}
    {installHelp && <Dialog title="Instalar aplicativo" close={() => setInstallHelp(false)}>
      <h2>Instalar aplicativo</h2>
      <p>No Safari do iPhone, abra Compartilhar e escolha “Adicionar à Tela de Início”. Ative “Abrir como App da Web” quando aparecer.</p>
      <p>No Chrome do Android, use o menu e selecione “Instalar aplicativo” ou a opção de adicionar à tela inicial.</p>
      <button className="button primary" onClick={() => setInstallHelp(false)}>Concluir</button>
    </Dialog>}
    {backupDialog && <Dialog title="Exportar backup" close={() => { if (!busy) setBackupDialog(false) }}>
      <h2>Exportar backup</h2><p>O ZIP pode ser lido por quem tiver acesso ao arquivo.</p>
      <div className="inline-actions">
        <button className="button secondary" disabled={busy} onClick={() => exportZip(true)}>Completo com áudio</button>
        <button className="button secondary" disabled={busy} onClick={() => exportZip(false)}>Somente biblioteca</button>
      </div>
      {progress && <p role="status">{progress}</p>}
      {error && <p role="alert" className="message">{error}</p>}
      {prepared && <a className="button primary" download={prepared.name} href={prepared.url}><Download size={17} /> Salvar ZIP</a>}
      <button className="button quiet" onClick={() => busy ? job.current?.abort() : setBackupDialog(false)}>{busy ? 'Cancelar' : 'Fechar'}</button>
    </Dialog>}
    {preview && <Dialog title="Restaurar backup" close={() => { if (!busy) setPreview(undefined) }}>
      <h2>Restaurar backup</h2>
      <p>{preview.tracks} faixa(s), {preview.playlists} playlist(s) e {preview.audio} arquivo(s) de áudio ({formatBytes(preview.audioBytes)}).</p>
      {preview.audio < preview.tracks && <p>Importe os arquivos ausentes após restaurar para ouvir essas faixas.</p>}
      <label className="check-row"><input type="checkbox" checked={replace} disabled={busy} onChange={event => setReplace(event.target.checked)} /> Substituir minha biblioteca atual</label>
      {replace && <p className="message">A biblioteca atual será substituída depois que o backup for validado.</p>}
      {progress && <p role="status">{progress}</p>}
      {error && <p role="alert" className="message">{error}</p>}
      <div className="inline-actions">
        <button className={`button ${replace ? 'danger' : 'primary'}`} disabled={busy} onClick={restore}>{replace ? 'Restaurar e substituir' : 'Restaurar e mesclar'}</button>
        <button className="button quiet" onClick={() => busy ? job.current?.abort() : setPreview(undefined)}>Cancelar</button>
      </div>
    </Dialog>}
  </>
}
