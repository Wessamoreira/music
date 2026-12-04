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
- A busca encontra correspondências próximas na biblioteca e consulta Audius e Wikimedia Commons após uma pausa na digitação. O áudio toca no player do Acervo. Use **Descobrir → Para baixar e ouvir offline**, escolha um gênero e toque no botão de download de uma gravação livre.
- O Acervo salva os bytes originais de gravações elegíveis do Wikimedia Commons em **Biblioteca → Baixadas**. A licença e os créditos acompanham a faixa no player, nas opções da biblioteca e no backup. O download aceita até 64 MiB por arquivo nesta versão.

## Prova das fontes oficiais

| Fonte | Evidência e integração atual |
|---|---|
| Audius | Busca, tendências da semana e lançamentos responderam sem credencial, com CORS na origem de teste. Dois streams públicos retornaram MP3 e HTTP 206 por Range. O app toca apenas resultados que a API declara reproduzíveis e acessíveis, atribui a fonte e usa o stream oficial. Metadados e fila do Audius permanecem em memória durante a sessão. [Documentação do Audius](https://docs.audius.co/api/), [termos da API](https://audius.co/documents/ApiTerms.pdf). |
| Wikimedia Commons | A consulta e os arquivos originais OGG e FLAC responderam com CORS. A busca aceita formatos compatíveis com o navegador, com licença explícita CC0, CC BY ou CC BY-SA. A cópia mantém o arquivo original. [Reutilização e licenças](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia). |

O Audius oferece reprodução online. O modo offline usa arquivos pessoais importados e gravações de licença aberta. A disponibilidade de faixas comerciais depende de autorização da fonte para tocar e guardar os arquivos. A qualidade é a do arquivo original, e os formatos disponíveis variam por navegador e aparelho.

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

A busca local tem teste de troca de letras. O teste ao vivo de download usa uma gravação real com licença CC BY-SA, verifica os créditos e toca o arquivo depois de recarregar o app sem internet. Uma verificação adicional no Chrome em tela de celular cobriu o mesmo fluxo com um original FLAC do catálogo.

O aceite em iPhone e Android físicos ainda precisa cobrir instalação, tela bloqueada, Bluetooth, chamadas, retomada e backups próximos do limite. Também ficam para validação o comportamento com bibliotecas de 10 mil faixas e o desempenho em aparelhos de entrada.
