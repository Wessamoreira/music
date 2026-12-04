# Acervo

Player musical pessoal em português brasileiro com importação e reprodução offline, biblioteca local e descoberta online. Acervo é o nome provisório. O visual usa as duas pranchas do [plano técnico e visual](./PLANO-PWA-MUSICAL.md), com temas claro, escuro e do sistema.

## Executar

Requer Node.js 24. No PowerShell do Windows, use `npm.cmd` para executar o npm sem depender da política de scripts.

```powershell
npm.cmd ci
npm.cmd run dev
```

O Vite imprime o endereço local. Para experimentar o service worker, instale e teste a versão de produção.

```powershell
npm.cmd run build
npm.cmd run preview
```

O Netlify usa o build estático em `dist` e as regras de `netlify.toml`. A instalação e o armazenamento da PWA ficam vinculados à origem HTTPS. Exporte um backup antes de trocar de origem ou limpar os dados do navegador.

A [prévia no GitHub Pages](https://wessamoreira.github.io/music/) é construída automaticamente a partir da branch `main`. Abra o endereço no Chrome do Android ou no Safari do iPhone. Use a opção de instalar do navegador para adicionar o Acervo à tela inicial.

## Biblioteca, áudio e backup

- A biblioteca usa Dexie/IndexedDB. O áudio é gravado em OPFS quando a escrita está disponível e em IndexedDB no fallback. Um diário registra operações entre o arquivo e os metadados. O service worker guarda o shell para uso offline.
- O player usa um único elemento de áudio. Ele mantém a reprodução enquanto a pessoa muda de tela e restaura a última posição em pausa quando o app reabre. A Media Session integra ações e metadados nos navegadores compatíveis.
- Em Ajustes, exporte um ZIP completo ou somente a biblioteca. Esta versão aceita até 128 MiB de áudio e 15 MiB de capas num backup completo. A restauração verifica o índice e o SHA-256 dos arquivos antes de publicar as mudanças. No modo mesclar, o índice deduplica pelo hash e preserva playlists reinseridas por ID.
- A interface inclui importação de vários arquivos, busca sem acentos, navegação por artista e álbum, favoritos, histórico, playlists, repetição, aleatório e fila ordenável por botões.
- A busca encontra correspondências próximas na biblioteca e consulta Audius e o catálogo brasileiro da Apple após uma pausa na digitação. Os resultados têm filtros por músicas, artistas e álbuns. A faixa pública do Audius abre no player, e o item do catálogo da Apple abre no Apple Music.

## Prova das fontes oficiais

| Fonte | Evidência e integração atual |
|---|---|
| Audius | Busca, tendências da semana e lançamentos responderam sem credencial, com CORS na origem de teste. Dois streams públicos retornaram MP3 e HTTP 206 por Range. O app toca apenas resultados que a API declara reproduzíveis e acessíveis, atribui a fonte e usa o stream oficial. Metadados e fila do Audius permanecem em memória durante a sessão. [Documentação do Audius](https://docs.audius.co/api/), [termos da API](https://audius.co/documents/ApiTerms.pdf). |
| iTunes Search API | A busca real com país BR respondeu com CORS e links do Apple Music. A interface exibe títulos, artistas, álbuns e links oficiais. Capas promocionais e prévias ficam fora da integração. [Documentação da Apple](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/index.html). |
| Apple Music Top 100 Brasil | A consulta ao feed retornou dados em HTTP, sem cabeçalho de permissão CORS observado. Descobrir oferece o link da playlist oficial. [Top 100 Brasil](https://music.apple.com/br/playlist/top-100-brasil/pl.11ac7cc7d09741c5822e8c66e5c7edbb). |
| YouTube e Spotify | A busca apresenta atalhos com o termo, que abrem diretamente no serviço escolhido. A API de busca do YouTube usa credencial de projeto. O modo de desenvolvimento do Spotify exige Premium do proprietário e o SDK de reprodução exige token Premium. [YouTube Data API](https://developers.google.com/youtube/v3/guides/authentication), [Spotify Dev Mode](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide), [Spotify Web Playback SDK](https://developer.spotify.com/documentation/web-playback-sdk/reference). |

O download de streaming do Audius e a exportação de áudio desse catálogo exigem validação específica das permissões de cópia. A qualidade da fonte fica registrada em formato e bitrate quando os metadados do arquivo local estão disponíveis. Cobertura de catálogo, compatibilidade de codecs e controles do sistema variam por fonte e aparelho.

## Verificar

Os cenários Playwright usam áudio gerado exclusivamente para testes. No Windows, rodam com o Chrome instalado. Em outros ambientes, instale um navegador suportado pelo Playwright ou indique o canal com `ACERVO_BROWSER_CHANNEL`.

```powershell
npm.cmd run build
npm.cmd test
$env:ACERVO_TEST_LIVE = '1'
npm.cmd test
```

O teste ao vivo consulta os catálogos oficiais e requer internet. A auditoria e o lockfile incluem um override de build para versões corrigidas de `glob` e `minimatch` na cadeia do Workbox. O service worker e as rotas offline fazem parte do teste da versão de produção.

Em 03/12/2026, o build passou e o Chrome 158 no Windows passou nos quatro cenários, incluindo reprodução offline após recarga, restauração ZIP em outro perfil, fallback IndexedDB e consulta real aos catálogos com reprodução no Audius. A auditoria npm encontrou zero vulnerabilidades conhecidas para este lockfile.

A revisão da busca foi validada com o catálogo ao vivo no Chrome em viewport de celular. O cenário digita “enriqeu julaino”, confirma Henrique & Juliano como melhor resultado e verifica os filtros de artistas e álbuns. A busca local também tem teste de troca de letras.

O aceite em iPhone e Android físicos ainda precisa cobrir instalação, tela bloqueada, Bluetooth, chamadas, retomada e backups próximos do limite. Também ficam para validação o comportamento com bibliotecas de 10 mil faixas e o desempenho em aparelhos de entrada.
