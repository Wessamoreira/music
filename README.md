# Acervo

Player musical pessoal em português brasileiro com importação e reprodução offline, biblioteca local e uma seleção de clipes. Acervo é o nome provisório. O visual usa as duas pranchas do [plano técnico e visual](./PLANO-PWA-MUSICAL.md), com temas claro, escuro e do sistema.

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
- Gravações já salvas de versões anteriores continuam em **Biblioteca → Baixadas**. Seus créditos acompanham a faixa no player, nas opções da biblioteca e no backup.

## Clipes do YouTube

- **Buscar** encontra correspondências na biblioteca e na seleção do Acervo, que inclui Henrique & Juliano. Para um vídeo fora da seleção, cole seu link na tela **Clipes**. A busca na seleção funciona sem chave de API.
- A prévia mostra a capa fornecida pelo YouTube. **Ver clipe** abre o player oficial dentro do Acervo quando o vídeo permite incorporação. Voltar à capa encerra o player de vídeo. Uma faixa importada com título e artista correspondentes também oferece **Ver clipe** em **Tocando agora**.
- O YouTube exige conexão para essa reprodução e restringe o download e a extração de áudio pelo Acervo. Para ouvir offline, importe um arquivo de áudio que você pode armazenar. A qualidade e os formatos disponíveis variam conforme o arquivo, o navegador e o aparelho. [Documentação do player](https://developers.google.com/youtube/iframe_api_reference), [políticas do YouTube](https://developers.google.com/youtube/terms/developer-policies).

## Verificar

Os cenários Playwright usam áudio gerado exclusivamente para testes. No Windows, rodam com o Chrome instalado. Em outros ambientes, instale um navegador suportado pelo Playwright ou indique o canal com `ACERVO_BROWSER_CHANNEL`.

```powershell
npm.cmd run build
npm.cmd test
```

Os testes cobrem reprodução offline após recarga, restauração ZIP em outro perfil, fallback IndexedDB, busca com erros de digitação, validação de links e troca entre a capa e o clipe. Os cenários de clipes substituem a resposta do iframe para verificar a integração do Acervo de modo independente da disponibilidade do YouTube. A auditoria e o lockfile incluem um override de build para versões corrigidas de `glob` e `minimatch` na cadeia do Workbox.

O aceite em iPhone e Android físicos ainda precisa cobrir instalação, tela bloqueada, Bluetooth, chamadas, retomada e backups próximos do limite. Também ficam para validação o comportamento com bibliotecas de 10 mil faixas e o desempenho em aparelhos de entrada.
