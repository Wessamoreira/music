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
- **Biblioteca → Offline** mostra as faixas importadas e as gravações já salvas de versões anteriores. Os créditos destas gravações acompanham a faixa nas opções, no player e no backup.

## Início e preferências

- Selecione **Sertanejo**, **Modão** ou **Funk** no Início. Em **Ajustes → Preferências musicais**, escolha os estilos usados nas sugestões de **Para você**. O Acervo usa os gêneros embutidos nos arquivos e permite editar a classificação nas opções da faixa. Seguir um artista adiciona seu atalho ao Início.
- Buscar por um artista abre suas músicas e álbuns da biblioteca, além dos clipes associados da seleção. O player de áudio mostra a capa do arquivo quando disponível. O menu **Opções da faixa** permite criar uma playlist com a faixa atual ou adicioná-la a uma que já existe.
- **Buscar** encontra músicas, artistas, álbuns e nomes de arquivos importados. O filtro **Offline** lista os áudios já salvos neste aparelho. Ao abrir um álbum, **Salvar álbum como playlist** usa as faixas que estão na biblioteca, na ordem dos discos e faixas informados nos arquivos. A playlist referencia os áudios existentes.
- **Suas mais ouvidas** é calculado no aparelho. Uma reprodução conta ao atingir 30 segundos de áudio ouvido ou metade da duração, o que for menor. O histórico antigo conserva as datas das escutas. Backups exportam estilos, artistas seguidos e as novas contagens. Ao mesclar cópias, vale a maior contagem por faixa para evitar duplicação ao restaurar o mesmo ZIP.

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

Os testes cobrem reprodução offline após recarga, restauração ZIP com preferências em outro perfil, fallback IndexedDB, busca com erros de digitação e pelo nome original do arquivo, conversão de álbum em playlist na ordem das faixas, alternância de capa e clipe, personalização e contagem de escutas sem crédito por avançar a faixa manualmente. Os cenários de clipes substituem a resposta do iframe para verificar a integração do Acervo de modo independente da disponibilidade do YouTube. Uma verificação adicional no Chrome em largura de celular atualizou uma biblioteca criada na versão anterior e tocou uma faixa que já estava marcada como favorita. A auditoria e o lockfile incluem um override de build para versões corrigidas de `glob` e `minimatch` na cadeia do Workbox.

O catálogo de lançamentos permanece na etapa de validação. Os perfis públicos de alguns artistas no MusicBrainz oferecem discografias e dados de gravação, com cobertura a medir. A consulta de áudio ao Jamendo retornou aplicação de demonstração suspensa. O Palco MP3 permite baixar no site as faixas autorizadas pelos artistas e restringe extração automatizada e incorporação. [MusicBrainz](https://musicbrainz.org/doc/MusicBrainz_API), [retornos da API do Jamendo](https://developer.jamendo.com/v3.0/response-codes), [termos do Palco MP3](https://www.palcomp3.com.br/aviso_legal.htm).

O aceite em iPhone e Android físicos ainda precisa cobrir instalação, tela bloqueada, Bluetooth, chamadas, retomada e backups próximos do limite. Também ficam para validação o comportamento com bibliotecas de 10 mil faixas e o desempenho em aparelhos de entrada.
