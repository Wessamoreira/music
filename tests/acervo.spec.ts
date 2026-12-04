import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

function wave(name: string, frequency: number) {
  const sampleRate = 8_000
  const samples = 20 * sampleRate
  const buffer = Buffer.alloc(44 + samples * 2)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(buffer.byteLength - 8, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(sampleRate, 24)
  buffer.writeUInt32LE(sampleRate * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(samples * 2, 40)
  for (let index = 0; index < samples; index++) {
    buffer.writeInt16LE(Math.round(500 * Math.sin(2 * Math.PI * frequency * index / sampleRate)), 44 + index * 2)
  }
  return { name: name + '.wav', mimeType: 'audio/wav', buffer }
}

async function navigate(page: Page, label: string) {
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: label, exact: true }).click()
}

async function importFiles(page: Page, files: ReturnType<typeof wave>[], count: number, duplicates = 0) {
  await page.getByLabel('Arquivos de áudio').setInputFiles(files)
  const dialog = page.getByRole('dialog', { name: 'Importação de áudio' })
  await expect(dialog.getByText(`${count} importado(s) · ${duplicates} duplicado(s) · 0 falha(s)`)).toBeVisible()
  await dialog.getByRole('button', { name: 'Abrir Biblioteca' }).click()
}

test('importa, deduplica, busca e toca depois de recarregar sem rede', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Início', exact: true })).toBeVisible()
  const sample = wave('Céu Aberto', 220)
  await importFiles(page, [sample, wave('Segunda faixa', 330)], 2)
  await importFiles(page, [sample], 0, 1)
  await navigate(page, 'Buscar')
  await page.getByRole('searchbox').fill('ceu abetro')
  await page.getByRole('button', { name: 'Reproduzir Céu Aberto', exact: true }).click()
  await expect.poll(() => page.locator('audio').evaluate(audio => (audio as HTMLAudioElement).currentTime)).toBeGreaterThan(.15)
  await navigate(page, 'Biblioteca')
  await expect.poll(() => page.locator('audio').evaluate(audio => (audio as HTMLAudioElement).currentTime)).toBeGreaterThan(.4)
  await page.getByRole('button', { name: 'Abrir Tocando agora' }).click()
  await expect(page.getByRole('dialog', { name: 'Tocando agora' })).toBeVisible()
  await page.getByRole('button', { name: 'Adicionar aos favoritos' }).click()
  await page.getByRole('button', { name: 'Minimizar player' }).click()
  await page.getByRole('button', { name: 'Pausar', exact: true }).click()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('Offline. Sua biblioteca está disponível.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reproduzir Céu Aberto', exact: true })).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Mini-player' }).getByRole('button', { name: 'Reproduzir', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Favoritos', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Reproduzir Céu Aberto', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reproduzir Segunda faixa', exact: true })).toHaveCount(0)
  await page.getByRole('complementary', { name: 'Mini-player' }).getByRole('button', { name: 'Reproduzir', exact: true }).click()
  await expect.poll(() => page.locator('audio').evaluate(audio => (audio as HTMLAudioElement).paused)).toBe(false)
})

test('preserva áudio e playlist em uma restauração ZIP de outro perfil', async ({ page, browser }, info) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Início', exact: true })).toBeVisible()
  await importFiles(page, [wave('Manhã', 400)], 1)
  await page.getByRole('button', { name: 'Playlists', exact: true }).click()
  await page.getByRole('button', { name: 'Nova playlist' }).click()
  await page.getByLabel('Nome da playlist').fill('De manhã')
  await page.getByRole('button', { name: 'Salvar playlist' }).click()
  await expect(page.getByRole('heading', { name: 'De manhã' })).toBeVisible()
  await navigate(page, 'Biblioteca')
  await page.getByRole('button', { name: 'Opções de Manhã' }).click()
  await page.getByLabel('Adicionar à playlist').selectOption({ label: 'De manhã' })
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click()
  await expect(page.getByText('Faixa na playlist.')).toBeVisible()
  await navigate(page, 'Ajustes')
  await page.getByRole('button', { name: 'Exportar backup' }).click()
  await page.getByRole('button', { name: 'Completo com áudio' }).click()
  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Salvar ZIP' }).click()
  const download = await downloadEvent
  const file = info.outputPath('acervo.zip')
  await download.saveAs(file)
  expect((await readFile(file)).subarray(0, 2).toString('ascii')).toBe('PK')

  const restored = await browser.newContext({ baseURL: page.url() })
  try {
    const device = await restored.newPage()
    await device.goto('/ajustes')
    await expect(device.getByRole('heading', { name: 'Ajustes', exact: true })).toBeVisible()
    await device.locator('input[accept*=".zip"]').setInputFiles(file)
    const preview = device.getByRole('dialog', { name: 'Restaurar backup' })
    await expect(preview.getByText(/1 faixa\(s\), 1 playlist\(s\) e 1 arquivo/)).toBeVisible()
    await preview.getByRole('button', { name: 'Restaurar e mesclar' }).click()
    await expect(device.getByText('Biblioteca restaurada com sucesso.')).toBeVisible()
    await device.locator('input[accept*=".zip"]').setInputFiles(file)
    await preview.getByRole('button', { name: 'Restaurar e mesclar' }).click()
    await expect(preview).not.toBeVisible()
    await expect(device.locator('.sidebar-playlists').getByRole('link', { name: 'De manhã' })).toHaveCount(1)
    await device.locator('input[accept*=".zip"]').setInputFiles({
      name: 'incompleto.zip', mimeType: 'application/zip', buffer: (await readFile(file)).subarray(0, 80),
    })
    await expect(device.getByRole('alert')).toBeVisible()
    await device.locator('.sidebar-playlists').getByRole('link', { name: 'De manhã' }).click()
    await device.getByRole('button', { name: 'Reproduzir Manhã', exact: true }).click()
    await expect.poll(() => device.locator('audio').evaluate(audio => (audio as HTMLAudioElement).currentTime)).toBeGreaterThan(.2)
  } finally {
    await restored.close()
  }
})

test('usa fallback IndexedDB, tema claro e dimensões móveis', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    Object.defineProperty(StorageManager.prototype, 'getDirectory', { value: undefined, configurable: true })
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Início', exact: true })).toBeVisible()
  await importFiles(page, [wave('Modo local', 320)], 1)
  await page.reload()
  await page.getByRole('button', { name: 'Reproduzir Modo local', exact: true }).click()
  await expect.poll(() => page.locator('audio').evaluate(audio => (audio as HTMLAudioElement).currentTime)).toBeGreaterThan(.1)
  await navigate(page, 'Ajustes')
  await page.getByRole('combobox', { name: 'Tema' }).selectOption('light')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.setViewportSize({ width: 320, height: 720 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('consulta o Audius e inicia áudio público pelo catálogo oficial', async ({ page }) => {
  test.skip(process.env.ACERVO_TEST_LIVE !== '1', 'Teste depende da disponibilidade do catálogo externo.')
  await page.goto('/buscar')
  await page.getByRole('searchbox').fill('deadmau5')
  await page.getByRole('button', { name: 'Buscar online' }).click()
  await expect(page.getByRole('heading', { name: 'No Audius' })).toBeVisible()
  const audiusTrack = page.locator('.track-row').filter({ hasText: 'Audius' }).getByRole('button', { name: /^Reproduzir / }).first()
  await expect(audiusTrack).toBeVisible({ timeout: 16_000 })
  await audiusTrack.click()
  await expect.poll(() => page.locator('audio').evaluate(audio => (audio as HTMLAudioElement).currentTime), { timeout: 20_000 }).toBeGreaterThan(.2)
  await navigate(page, 'Descobrir')
  await expect(page.getByRole('heading', { name: 'Lançamentos no Audius' })).toBeVisible()
})

test('toca, baixa o original licenciado e toca offline em tela de celular', async ({ page, context }) => {
  test.skip(process.env.ACERVO_TEST_LIVE !== '1', 'Teste depende da disponibilidade do catálogo externo.')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/buscar?termo=Samba%20Rock%20Samba&filtro=baixar')
  await expect(page.getByRole('heading', { name: 'Faixas livres' })).toBeVisible({ timeout: 16_000 })
  await expect(page.getByRole('link', { name: /Buscar no (YouTube|Spotify|Apple Music)/ })).toHaveCount(0)
  const play = page.getByRole('button', { name: 'Reproduzir Samba Rock Samba', exact: true })
  await play.click()
  await expect.poll(() => page.locator('audio').evaluate(audio => (audio as HTMLAudioElement).currentTime)).toBeGreaterThan(.2)
  await page.getByRole('button', { name: 'Baixar Samba Rock Samba', exact: true }).click()
  await expect(page.getByText('Faixa disponível offline em Biblioteca → Baixadas.')).toBeVisible({ timeout: 30_000 })
  await navigate(page, 'Biblioteca')
  await page.getByRole('button', { name: 'Baixadas', exact: true }).click()
  await expect(play).toBeVisible()
  await page.getByRole('button', { name: 'Opções de Samba Rock Samba', exact: true }).click()
  await expect(page.getByRole('link', { name: 'CC BY-SA 4.0' })).toBeVisible()
  await page.getByRole('button', { name: 'Fechar', exact: true }).click()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await play.click()
  await expect.poll(() => page.locator('audio').evaluate(audio => (audio as HTMLAudioElement).currentTime)).toBeGreaterThan(.2)
  await expect(page.locator('audio')).toHaveAttribute('src', /^blob:/)
})
