# Plano técnico e visual da PWA musical

Versão para aprovação, 3 de dezembro de 2026. Complementa o [plano mestre](./PLANO-MESTRE.md) com decisões de design, arquitetura revisada e aceite por fase. A implementação começa após autorização explícita.

A revisão de 4 de dezembro detalha [Início personalizado, discografias e experiência de áudio](#início-personalizado-discografias-e-experiência-de-áudio).

## Produto e escopo

Uma biblioteca de música pessoal para importar arquivos próprios ou autorizados, organizar a coleção e ouvir no celular mesmo em modo avião. A PWA será estática, instalável a partir do navegador, com interface em português brasileiro e publicação em uma origem HTTPS estável no Netlify. Toda a biblioteca fica no dispositivo. A transferência entre dispositivos acontece por exportação e restauração de arquivo, sem conta, servidor, analytics ou sincronização externa.

- **Primeira versão.** Importação, busca, biblioteca por músicas, artistas e álbuns, favoritos, playlists, histórico, player persistente, fila, repetição, aleatório, retomada, instalação, gerenciamento de espaço, backup completo e leve.
- **Após a primeira versão.** Avaliar um catálogo licenciado ou links diretos autorizados, mediante aprovação e prova com faixas reais. Downloads, progresso e controles de remoção entram com a fonte que oferecer essa capacidade. O YouTube, se aprovado, fica em um link ou player oficial visível, separado da fila de áudio local. [Jamendo Tracks](https://developer.jamendo.com/v3.0/tracks), [políticas da API do YouTube](https://developers.google.com/youtube/terms/developer-policies/).
- **Acabamento avançado.** Avaliar equalização, normalização, timer e crossfade depois de medir estabilidade, consumo de bateria e compatibilidade. O timer só atua enquanto a página puder executar.

## Direção de design das Apple Human Interface Guidelines

Capas em destaque, tipografia de sistema e controles previsíveis. O Início usa uma única faixa em destaque e listas editoriais. O player dá prioridade à capa, ao título e ao botão de reprodução. A camada de navegação pode ter translucidez discreta, com opção opaca quando o contraste ou a fluidez pedirem. A identidade gráfica e os ícones são próprios do projeto, com Lucide para ações comuns. [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/), [materiais](https://developer.apple.com/design/human-interface-guidelines/materials), [Apple Music](https://www.apple.com/apple-music/).

### Pranchas de inspiração

![Prancha escura com Início, Biblioteca e Tocando agora](./CONCEITO-VISUAL.png)

![Prancha clara com Buscar, Fila e Ajustes](./CONCEITO-VISUAL-CLARO.png)

As duas pranchas usam títulos, artistas e capas fictícios para avaliação visual. O rosa é provisório. Na implementação, o botão rosa do tema escuro usa texto escuro, Aparência agrupa a seleção de tema em Ajustes e Backup usa um ícone de arquivo local. Os controles completos do player e da fila seguem o mapa de telas abaixo.

### Tokens e regras de uso

| Token | Escuro | Claro | Aplicação |
|---|---|---|---|
| Fundo | `#08080A` | `#F7F7FA` | Tela e margem ao redor do conteúdo |
| Superfície | `#16161A` | `#FFFFFF` | Mini-player, diálogos e seções agrupadas |
| Superfície elevada | `#25252B` | `#EDEDF2` | Pressionado, selecionado e preenchimento de controles |
| Texto principal | `#FAFAFC` | `#141418` | Títulos, nomes e ações |
| Texto secundário | `#AEAEB8` | `#5C5C66` | Artista, álbum, duração e descrição |
| Acento | `#FA365E` | `#C81946` | Progresso, ícones ativos e botão de importação |
| Texto sobre acento | `#08080A` | `#FFFFFF` | Rótulo do botão preenchido |
| Foco | `#AFC9FF` | `#244CAD` | Contorno visível com espaçamento do controle |

- **Tipografia.** `system-ui`. Títulos 28–34 px em semibold, seções 22 px, corpo 16 px, texto secundário 14 px e rótulos compactos a partir de 12 px. Tamanhos em `rem`, números tabulares para tempos e largura adaptável para títulos longos.
- **Geometria.** Espaçamento em múltiplos de 4 px, margem lateral de 16 px no celular, raios de 12, 16, 20 e 28 px, alvo interativo de 44 × 44 px e controle central de 64 px. O zoom e a ampliação de texto permitem reorganizar e rolar o conteúdo. Usar áreas seguras do aparelho e reservar espaço para mini-player e barra inferior. A partir de 1024 px, usar menu lateral e player inferior. Entre 600 e 1023 px, ajustar as colunas conforme a largura útil. Validar a partir de 320 px.
- **Contraste.** Texto comum com razão mínima de 4,5:1. Usar pelo menos 3:1 nos limites visuais necessários de controles. Nos tokens sólidos, `#08080A` sobre `#FA365E` dá 5,48:1 e branco sobre `#C81946` dá 5,70:1. O par `#FAFAFC` sobre `#FA365E` dá 3,50:1. Testar estados e composições reais, incluindo capas claras e superfícies translúcidas. A cor adaptativa pode tingir apenas o fundo do player, com luminância limitada e retorno ao fundo neutro. [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [acessibilidade nas HIG](https://developer.apple.com/design/human-interface-guidelines/accessibility).
- **Movimento.** Feedback em 100–180 ms, troca de superfície em 180–260 ms e expansão da capa em 280–420 ms. O toque na capa do mini-player amplia o player enquanto o áudio segue. Fechar por botão e, quando habilitado, por gesto fora do slider. Respeitar `prefers-reduced-motion` com troca imediata ou breve mudança de opacidade. Preservar e devolver o foco ao abrir e fechar sobreposições. [Movimento nas HIG](https://developer.apple.com/design/human-interface-guidelines/motion).
- **Componentes.** AppShell, navegação, mini-player, capa, linha de faixa, bloco de álbum, filtros, campo de busca, slider, painel de fila, diálogo, progresso, estado vazio, mensagem de erro e medidor de armazenamento. Cada controle cobre foco, pressão, carregamento, inatividade e erro quando aplicáveis. Ícones interativos têm nome acessível, estados incluem texto ou forma, e ações destrutivas recebem confirmação. Usar VoiceOver, TalkBack e teclado como parte do aceite.

## Telas e fluxos

| Tela | Estrutura e ações | Estados que precisam de desenho |
|---|---|---|
| Início | Continuar ouvindo, recentes, favoritos e playlists da própria biblioteca. Mini-player sobre as quatro abas. | Sem músicas, mostrar “Importar arquivos”. Sem histórico, mostrar apenas as seções com conteúdo. |
| Buscar | Campo fixo na área de conteúdo, busca local por título, artista e álbum, insensível a caixa e acento, com resultados agrupados. | Campo vazio, nenhum resultado com opção de limpar, carregamento somente se houver trabalho pendente. |
| Biblioteca | Importar arquivos, filtros de músicas, álbuns, artistas, playlists e favoritos, e ordenação. Linha com capa, título, artista, duração e menu. | Sem arquivos, importação em andamento, duplicatas, formato não reproduzível, falta de espaço e arquivo local ausente. |
| Álbum, artista e playlist | Capa ou título, ações Tocar e Aleatório e lista ordenada. Na playlist, criar, renomear, mover, adicionar e remover faixas. | Playlist vazia, item ausente e confirmação de exclusão da playlist, preservando os arquivos de áudio. |
| Tocando agora | Fechar, capa quadrada, título, artista, favorito, tempos, slider, anterior, play/pause, próxima, aleatório, repetição e fila. | Pausado, carregando, buffering, falha reproduzível e progresso indisponível. Fechar devolve o foco ao mini-player. |
| Fila | Faixa atual, A seguir, histórico de sessão quando houver, mover e remover. Ações “Mover para cima” e “Mover para baixo” como alternativa a arrastar. | Fila vazia, fim da reprodução e erro ou ausência de uma faixa com ação contextual. |
| Ajustes | Aparência em Sistema/Claro/Escuro, armazenamento, backup, restauração, instalação, privacidade, versão e licenças. | Espaço estimado, persistência concedida ou indisponível, atualização adiada e exportação/restauração em andamento. |
| Cópias locais | No MVP, gerenciamento em Biblioteca e Ajustes. Com catálogo aprovado, adicionar Baixadas, progresso real, cancelar, repetir e remover a cópia preservando referências quando houver fonte remota válida. | Sem conexão, licença indisponível, total desconhecido com progresso indeterminado, falha, cancelamento e quota excedida. |

- **Importar.** Selecionar um ou mais arquivos → validar e calcular espaço → ler tags e capa → gravar e verificar a cópia → publicar na biblioteca → informar importados, duplicados e falhas com ação para tentar novamente. Faixas sem tags usam o nome do arquivo e o rótulo “Artista desconhecido”.
- **Ouvir offline.** Depois de importar e preparar o app para uso offline, abrir em modo avião → buscar ou abrir a biblioteca → tocar → navegar mantendo áudio e posição. Mostrar indisponibilidade somente nas ações que dependem da internet.
- **Trocar de aparelho.** Exportar backup → salvar em Arquivos ou em destino escolhido pelo usuário → instalar a PWA no outro aparelho → abrir o ZIP → prévia de conteúdo e espaço → mesclar ou substituir → conferir músicas e playlists. Um backup leve deixa explícito quais faixas ainda precisam dos arquivos de áudio.

## Arquitetura proposta

| Camada | Escolha para a primeira versão |
|---|---|
| Interface | React, TypeScript strict, Vite, React Router, tokens CSS e Lucide. Usar CSS e componentes nativos para layout, transições simples e ações básicas. Tailwind e Zustand entram apenas se a implementação demonstrar custo recorrente que justifique a dependência. [Vite](https://vite.dev/guide/), [React Router](https://reactrouter.com/start/declarative/installation), [Lucide](https://lucide.dev/guide/packages/lucide-react). |
| Diálogos e movimento | Radix Dialog para sobreposições quando necessário. O repositório do Vaul se declara sem manutenção. Avaliar Motion na expansão compartilhada da capa após medir a solução simples. [Radix Dialog](https://www.radix-ui.com/primitives/docs/components/dialog), [Vaul](https://github.com/emilkowalski/vaul), [Motion](https://motion.dev/docs/react-layout-animations). |
| Dados e arquivos | Dexie local para metadados, relações, configurações e diário de operações. OPFS guarda o áudio original, com fallback para blobs em IndexedDB quando OPFS estiver indisponível. Capas redimensionadas com limites de bytes e pixels. [Dexie](https://dexie.org/docs/API-Reference), [OPFS](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system). |
| Processamento | `music-metadata` no navegador para tags e capas, com trabalho pesado em Worker. Adotar TanStack Virtual quando medições de bibliotecas grandes justificarem. `zip.js` para backup, com streaming sujeito ao mecanismo que grava o arquivo no dispositivo. [music-metadata](https://github.com/Borewit/music-metadata), [TanStack Virtual](https://tanstack.com/virtual/latest/docs/introduction), [zip.js](https://gildas-lormeau.github.io/zip.js/). |
| Instalação e hospedagem | Vite PWA com Workbox `injectManifest`, manifesto standalone, ícones próprios e cache versionado só da interface e de recursos descartáveis. Netlify serve `dist` via HTTPS com rewrite SPA. Ativar atualizações em momento seguro. [Vite PWA](https://vite-pwa-org.netlify.app/guide/inject-manifest), [Netlify](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/). |

As versões serão fixadas na fundação com lockfile, Node LTS compatível no desenvolvimento e no Netlify, conferência de licenças e dependências transitivas, além de `npm ci`, build e smoke test em conjunto. Na revisão documental, o registro reportou React `19.3.1`, Vite `8.4.1` e TypeScript `7.0.2`. Esses números são referências de consulta, ainda sujeitos a checagem dos pares e do build. [React no npm](https://registry.npmjs.org/react/latest), [Vite no npm](https://registry.npmjs.org/vite/latest), [TypeScript no npm](https://registry.npmjs.org/typescript/latest), [Node no Netlify](https://docs.netlify.com/build/configure-builds/manage-dependencies/).

```text
src/
  app/                  shell, rotas, tema, instalação e atualização
  design/               tokens, componentes e movimento
  features/             início, busca, biblioteca, playlists, player, ajustes
  core/
    audio/              engine, fila, retomada e Media Session
    storage/            Dexie, adapters, quota, diário e migrações
    providers/          arquivos locais e contratos de capacidades das fontes
    backup/             formato, validação, exportação e restauração
  workers/              tarefas pesadas de importação e backup
  sw.ts                 precache e fallback de navegação
tests/                  unidade, integração, fluxos e fixtures autorizadas
```

### Integridade da biblioteca

`Track` referencia `Media`, que registra backend, tamanho, hash e status. Dexie guarda playlists e entradas ordenadas, favoritos, histórico, ajustes, fotografia da fila e posição, além de jobs de importação, backup e downloads quando disponíveis. A UI consulta repositórios. O áudio e o índice são publicados juntos do ponto de vista do usuário.

Registrar a operação antes de gravar. Escrever em área temporária, validar, fechar a escrita e só então publicar os registros em uma transação Dexie. Em reinício, reconciliar diário, arquivo e referências, com limpeza segura de sobras. Quando houver várias abas, coordenar gravações com lock quando suportado e reservar lease renovável em IndexedDB nos fluxos que exigem exclusividade no fallback. Verificar a propriedade da operação no commit. Uma gravação OPFS e uma transação IndexedDB têm ciclos de vida próprios. [Dexie](https://dexie.org/docs/API-Reference), [OPFS](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system).

Usar `estimate()` como estimativa e verificar o retorno de `persist()`. Tratar falta de espaço no ponto de gravação, mantendo a biblioteca existente. Mudança de origem, limpeza do navegador e migração de dispositivo pedem backup externo. Mil faixas de quatro minutos a 320 kbps ocupam cerca de 9,6 GB decimais, antes das capas, metadados e espaço temporário. [Storage Standard](https://storage.spec.whatwg.org/), [política de armazenamento do WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/).

### Reprodução

Um `HTMLAudioElement` montado acima das rotas mantém a reprodução. Seus eventos governam play, pause, buffering, fim, posição e erro. Resolver arquivos por URL de Blob, liberar URLs fora de uso e ignorar resultados atrasados após troca de faixa. Guardar posição a cada 5–10 segundos e em eventos relevantes. Reabrir com a faixa e a posição restauradas no estado pausado. Tratar rejeição de `play()` e exigir uma ação explícita quando o navegador bloquear o início. [HTMLMediaElement.play()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play).

A fila tem histórico do aleatório, ordem determinística para testes e repetição desligada, da faixa ou da coleção. Anterior reinicia depois de três segundos ou volta à faixa anterior. Próxima preserva o estado pausado, salvo comando explícito de reprodução. A UI tenta integrar metadados, posição e controles da Media Session detectando ações disponíveis. Reproduzir os arquivos originais com os formatos que os aparelhos validarem. [Media Session](https://developer.mozilla.org/en-US/docs/Web/API/Media_Session_API), [guia de Media Session do Chrome](https://developer.chrome.com/blog/media-session).

### Backup e fontes de áudio

O ZIP tem versão de formato, manifesto com tamanhos e checksums, metadados, mídia e capas. Exportar completos ou somente metadados, avisar que o arquivo é legível e mostrar limite e progresso antes de começar. Usar escrita em fluxo onde o navegador oferecer um destino compatível. Validar o tamanho seguro do fallback em iPhone e Android e oferecer partes ou backup leve quando um arquivo único excedê-lo.

Na restauração, validar schema, nomes de arquivos, quantidade, tamanho descompactado, tipo, versão e hash antes de ativar a biblioteca preparada. Rejeitar caminhos que saiam da estrutura prevista, entradas duplicadas e expansão acima do limite. Preparar cópias sem apagar dados ativos, publicar por transação e limpar arquivos antigos após o commit. Mesclar deduplica faixas preservando vínculos. Substituir apresenta prévia e confirmação. Cancelamento, quota ou arquivo inválido deixam a biblioteca anterior acessível. [zip.js](https://gildas-lormeau.github.io/zip.js/).

O provedor local é o único necessário no MVP. Para cada fonte futura, registrar origem, licença, atribuição e capacidades efetivas de tocar, buscar posição, salvar e exportar. A habilitação exige reprodução autorizada, licença de armazenamento e exportação quando aplicável, CORS nas operações que leem ou salvam bytes e credenciais próprias para uso público. O build continua sem credenciais secretas. O campo `audiodownload_allowed` do Jamendo indica autorização por faixa na API. Download e exportação ainda passam pela verificação das condições da fonte. [Jamendo Tracks](https://developer.jamendo.com/v3.0/tracks), [políticas do YouTube](https://developers.google.com/youtube/terms/developer-policies/).

## Plataformas e riscos

| Situação | Comportamento previsto e prova de aceite |
|---|---|
| iPhone com Safari | Guiar por Compartilhar → Adicionar à Tela de Início → Abrir como App da Web, quando oferecido. Testar Safari e versão instalada, inclusive se uma biblioteca já importada no Safari aparece na instalação. Indicar exportar/restaurar se os contextos não compartilharem dados. [Suporte Apple](https://support.apple.com/en-lamr/guide/iphone/iphea86e5236/ios). |
| Android com Chrome | Oferecer instalação quando o navegador disponibilizar o prompt e instruções pelo menu nas demais situações. Verificar o app aberto pelo ícone e um segundo Android intermediário ou de entrada. [Ajuda do Chrome para Android](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid). |
| Tela bloqueada, Bluetooth e interrupções | Testar controles, retomada, troca de faixa, pausa prolongada, troca de saída de áudio e chamada, registrando versão do sistema e do navegador. Encerramento e suspensão pelo sistema podem interromper a reprodução. O suporte divulgado vem da matriz real de aparelhos. |
| Quota, arquivo ausente e exportação grande | Comunicar o resultado específico e preservar a biblioteca. Medir persistência, queda de processo, pouco espaço e memória, incluindo restauração em outro dispositivo. O fallback IndexedDB cobre indisponibilidade da API OPFS e continua sujeito à quota da origem. |
| Cache e atualização | Precache de recursos essenciais, navegação offline e manutenção dos arquivos locais. A atualização espera o fim da reprodução ou operação em andamento, ou uma ação explícita do usuário. Cobrir migração de schema e recuperação em release incompatível. |
| Compatibilidade de áudio e listas grandes | Testar MP3, AAC, WAV, FLAC e Opus em combinações reais de codec e contêiner, além de arquivos inválidos. Medir interação com 1 mil e 10 mil faixas catalogadas. Registrar versões, RAM, bateria e memória em importação e exportação. |

## Fases de execução e critérios de aceite

| Fase | Entrega | Critério para avançar |
|---|---|---|
| 0. Design e decisão | Pranchas, sistema visual, mapa de telas, arquitetura e matriz de riscos. | Aprovação do padrão visual e do escopo. Nome e marca podem ficar provisórios durante a prova técnica. |
| 1. Fundação e prova técnica | Depois da autorização, estabelecer build estático e PWA. Provar importação OPFS/IndexedDB, reprodução local e exportação/restauração pequena em iPhone e Android. | Build reproduzível, instalação pelo navegador, arquivo tocando após recarga e em modo avião, e restauração pequena com hash igual. Anotar limites encontrados antes de dimensionar o restante. |
| 2. Player e biblioteca | Fluxos de importação e busca, playlists, favoritos, histórico, fila, retomada e integração Media Session. | Troca de abas preserva áudio e posição. Busca sem acentos, alterações de playlist, aleatório, repetição, formato inválido, cliques concorrentes e recuperação de faixa ausente passam nos testes. Controles do sistema avaliados em celulares reais. |
| 3. Resiliência e backup | Diário, cancelamento, erros de quota, restauro completo e leve, segurança local e atualização. | Falha entre cópia e commit, recarga, quota, ZIP truncado/incompatível e cancelamento preservam a biblioteca. Exportar e restaurar em outro aparelho mantém hashes, playlists e favoritos. |
| 4. Acabamento e validação | Temas, acessibilidade, responsividade, movimento, desempenho e testes da versão local. | Teclado, VoiceOver, TalkBack e axe. Medir LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1 e animações perto de 60 FPS no aparelho intermediário. Lighthouse mobile ≥ 90 e JS inicial gzip ≤ 250 KB são metas de avaliação. Registrar métricas, tamanhos, aparelhos e exceções. |
| 5. Publicação | Distribuição estática no Netlify na origem escolhida. | Fazer smoke test em HTTPS, rota direta e offline após instalação, testar atualização com biblioteca existente, conferir cabeçalhos e política de cache, verificar limites do plano e registrar limitações de plataforma. [Planos do Netlify](https://www.netlify.com/pricing/). |
| 6. Catálogo opcional | Somente após aprovação, integrar a fonte licenciada escolhida. | Confirmar permissões, CORS e credenciais públicas com faixas reais. Downloads devem respeitar cada licença, e falhas da origem online devem preservar o funcionamento da biblioteca local. |

Vitest cobre regras puras de fila, busca, schema, dedupe e conflitos. Testes de integração cobrem adaptadores, migração, quota e diário. Playwright cobre navegação, importação, reprodução, atualização e offline em Chromium, WebKit e Firefox. Os resultados de WebKit automatizado e de emulação complementam os testes de instalação e áudio em iPhone físico. [Navegadores do Playwright](https://playwright.dev/docs/browsers).

## Revisão da skill UI/UX Pro Max

O repositório público usa licença MIT e documenta suporte ao Codex. O script de busca consulta dados de design por Python. O instalador oferece caminho por GitHub e por templates, com destinos no projeto ou globais conforme a configuração. A revisão foi estática do README, licença, ponto de entrada da busca e comando de instalação. Para este projeto, a referência visual é o HIG e o sistema de design fica registrado neste plano. A skill é opcional e não foi instalada ou executada. [Repositório e README](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), [licença](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/LICENSE), [script de busca](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/src/ui-ux-pro-max/scripts/search.py), [instalador](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/cli/src/commands/init.ts).

## Decisões para aprovação

Validar a direção Apple HIG, os dois temas, o rosa provisório e o escopo da primeira versão. O nome, o ícone final, os modelos e versões mínimas de iPhone e Android, o limite seguro de backup e a origem de produção ficam pendentes. Compatibilidade, desempenho e áudio em tela bloqueada dependem da execução da matriz em aparelhos reais.

## Início personalizado, discografias e experiência de áudio

O Acervo deve abrir com música para escolher, começar a tocar em um toque quando a faixa estiver disponível e manter o áudio enquanto a pessoa navega. O acabamento segue os princípios de espaçamento, hierarquia e acessibilidade das Apple Human Interface Guidelines. A reprodução usa ações familiares de apps de música, como mini-player, fila, favoritos, playlists e acesso offline, com a identidade visual do Acervo. [Apple HIG sobre layout](https://developer.apple.com/design/human-interface-guidelines/layout), [referência de reprodução do Spotify](https://support.spotify.com/br-pt/article/now-playing/).

### O que o projeto já tem

O Acervo já importa áudio e capas embutidas, toca arquivos offline e tem mini-player, busca aproximada, favoritos, playlists, fila e backup. A busca conecta a biblioteca a uma seleção pequena de clipes. O histórico registra a escuta mais recente de cada faixa. Para mostrar **Suas mais ouvidas**, será necessário passar a contar reproduções qualificadas a partir da atualização. O gênero também precisa ser incorporado à leitura dos metadados de áudio. [Implementação e testes atuais](./README.md).

### Telas e direção visual

| Tela | Como fica no celular |
|---|---|
| Início | Título amplo, seletor **Para você · Sertanejo · Modão · Funk**, uma capa em destaque com ação contextual e uma sequência curta de sugestões. **Continuar ouvindo** e **Suas mais ouvidas** entram conforme houver atividade. **Artistas que você segue** leva à discografia em um toque. |
| Buscar | Campo fixo no topo da tela e filtros **Músicas · Artistas · Álbuns**. Ao digitar `enriqeu julaino`, o resultado principal leva à página de Henrique & Juliano. As músicas disponíveis para tocar têm ação direta e menu `⋯`. |
| Artista | Imagem autorizada, nome, botão **Seguir** e, quando houver áudio disponível, **Tocar**. Abaixo vêm **Músicas**, **Álbuns**, **Singles e EPs** e **Participações**, com o lançamento mais recente em destaque quando a data for conhecida. Cada lista carrega as páginas restantes sob demanda. |
| Tocando agora | Capa quadrada grande, título, artista, favorito e progresso. Controles principais na parte inferior. O menu agrupa **Adicionar à playlist**, **Tocar a seguir** e **Baixar** quando autorizado. **Ver clipe** fica nesse menu para as faixas que tenham vídeo associado. |
| Biblioteca | Atalhos para **Favoritas**, **Playlists**, **Artistas**, **Álbuns** e **Offline**. Tocar em uma faixa disponível começa o áudio. Abrir a playlist permite reproduzir, reordenar e retirar faixas. |

```text
Início
Para você   Sertanejo   Modão   Funk

[ Capa quadrada do destaque ]
Título da faixa ou do álbum
Artista                     [ Tocar ]

Dos artistas que você segue
[ Capa ]        [ Capa ]        Ver tudo

Suas mais ouvidas
[Capa] Título · Artista           ⋯

[Capa] Faixa atual          Pausar  Próxima
Início      Buscar      Biblioteca      Ajustes
```

O wireframe mostra a ordem dos elementos. A ação do destaque segue a disponibilidade da faixa. As [pranchas escura](./CONCEITO-VISUAL.png) e [clara](./CONCEITO-VISUAL-CLARO.png) dão a referência de proporções, tipografia e encaixe do mini-player. Os exemplos das pranchas são ilustrativos. Na interface publicada, as capas vêm dos arquivos importados ou de fontes com permissão de exibição.

Manter texto em alto contraste, fundos predominantemente sólidos e um acento rosa discreto. Usar translucidez leve na navegação, com alternativa opaca. Padronizar os recortes quadrados e reservar o espaço antes de cada imagem carregar para evitar que a tela pule. Em listas, usar miniaturas menores. No player, aproveitar a resolução disponível sem degradação artificial. Quando faltar capa, usar um fundo neutro do Acervo. Projetar alvos de toque de pelo menos 44 × 44 CSS px, estados selecionados reconhecíveis sem depender da cor e suporte a texto ampliado, VoiceOver, TalkBack e movimento reduzido. [Apple HIG sobre acessibilidade](https://developer.apple.com/design/human-interface-guidelines/accessibility), [Apple HIG sobre navegação por abas](https://developer.apple.com/design/human-interface-guidelines/tab-bars).

### Como os estilos e os artistas mudam o Início

1. **Primeira abertura.** Oferecer a escolha de um ou mais estilos entre **Sertanejo**, **Modão** e **Funk**, seguida de uma seleção opcional de artistas para seguir. A lista inicial de artistas usa os estilos marcados e o catálogo verificado. As duas escolhas podem ser puladas e ficam no celular quando feitas. Tocar em um estilo no Início filtra a tela naquele momento. Em **Ajustes → Preferências musicais**, a pessoa pode editar os estilos que alimentam **Para você**.
2. **Com pouco histórico.** Usar os estilos escolhidos, os artistas seguidos e o conteúdo confirmado que estiver disponível. Tratar Modão como preferência própria, associada a gêneros confirmados como sertanejo raiz e moda de viola. Uma faixa pode pertencer a mais de um estilo. Arquivos sem gênero ficam disponíveis na biblioteca e podem receber uma classificação manual.
3. **Com histórico.** Contar uma escuta por sessão quando a pessoa ouvir pelo menos 30 segundos reais ou metade da faixa, o que acontecer primeiro. Pausar, retomar ou arrastar a barra de progresso preserva a mesma sessão. Uma repetição só conta outra vez se repetir o tempo mínimo de escuta. **Suas mais ouvidas** usa contagens locais. **Para você** dá prioridade a artistas seguidos, afinidade com os gêneros e escutas recentes, com variedade entre artistas. **Novidades** usa a data de lançamento informada pela fonte e uma janela inicial de 30 dias. Uma reedição identificada aparece como tal.
4. **Controle de quem escuta.** Seguir ou deixar de seguir um artista altera as sugestões. Favoritar salva a faixa na coleção. Em **Ajustes**, a pessoa pode limpar o histórico usado nas recomendações. Ao mudar de estilo durante uma música, o Início muda e a fila segue tocando.

Exibir **Em alta** somente se a fonte fornecer ranking real, com o nome da fonte e o período. Quando não houver novidades confirmadas, mostrar **Dos artistas que você segue** ou uma seleção dos gêneros escolhidos. Em modo avião, priorizar a biblioteca salva e as sugestões que podem tocar. A personalização funciona localmente, sem IA paga, login obrigatório ou envio de histórico.

### Discografia, capas e disponibilidade

A busca por artista deve listar todos os álbuns, singles, EPs e participações que a fonte consultada retornar para aquele artista e território. A busca abre a página do artista pelo identificador do catálogo. O app precisa seguir a paginação até o fim e oferecer **Carregar mais** quando restarem páginas. A cobertura depende da fonte e do país. A tela informa a origem e preserva diferenças entre versão de estúdio, ao vivo, remix e regravação.

Para associar a biblioteca a um lançamento, usar o identificador da gravação ou o **ISRC** quando disponível. Usar também título, créditos e duração para confirmar casos ambíguos. Compilações e relançamentos da mesma gravação podem compartilhar um resultado na busca, mantendo a ficha de cada lançamento. Uma capa nova só entra quando a edição estiver identificada e a fonte permitir o uso. Miniaturas de clipe ficam na visualização de vídeo.

| O que foi encontrado | O que a pessoa vê e pode fazer |
|---|---|
| Áudio já salvo no aparelho | **Tocar**, **Disponível offline**, favorito, fila e playlist. A capa embutida ou escolhida pela pessoa acompanha a faixa. |
| Áudio integral com streaming autorizado | **Tocar**. Mostrar **Baixar** somente com permissão da fonte para armazenamento e após validar a gravação local. Capa exibida conforme a autorização da fonte. |
| Lançamento com ficha e capa autorizada | Título, artista, data e ação **Ver lançamento** ou **Importar áudio**. O app mostra que o áudio está indisponível no Acervo. |
| Vídeo oficial associado | Ação secundária **Ver clipe**, com player oficial visível e conexão à internet. |

**Fontes a validar.** O Palco MP3 documenta downloads autorizados faixa a faixa e lista Henrique & Juliano e outras novidades de sertanejo. Isso permite avaliar a importação manual. Qualquer integração direta dependerá de uma interface oficial e dos termos aplicáveis. O MusicBrainz pode ajudar a identificar artistas, gravações e lançamentos. A consulta direta por Henrique & Juliano, Tião Carreiro & Pardinho e MC Hariel retornou falhas de conexão neste ambiente, então a cobertura e a disponibilidade ainda precisam de comprovação. Os metadados e as imagens têm condições próprias. [Henrique & Juliano no Palco MP3](https://www.palcomp3.com.br/henriqueejulianooficial/), [downloads do Palco MP3](https://www.palcomp3.com.br/blog/baixar-musicas-do-palco-mp3-no-celular/), [API do MusicBrainz](https://musicbrainz.org/doc/MusicBrainz_API), [licenças dos dados do MusicBrainz](https://musicbrainz.org/doc/About/Data_License).

O Apple MusicKit é uma opção futura de áudio online. A API expõe artistas, álbuns, faixas e capas do catálogo, e o player web usa a assinatura do usuário. Essa opção exigiria mudança no requisito de assinatura e uma decisão sobre credenciais de desenvolvedor. As condições do MusicKit restringem download e uso da arte. Para a fase atual, o player continua usando arquivos locais e a seleção de novidades pode começar com um índice estático e versionado de fontes verificadas. [MusicKit](https://developer.apple.com/musickit/), [catálogo e relacionamentos](https://developer.apple.com/documentation/applemusicapi/handling-resource-representation-and-relationships), [termos do programa de desenvolvedores da Apple](https://developer.apple.com/support/downloads/terms/apple-developer-program/Apple-Developer-Program-License-Agreement-Portuguese-Brazil.pdf#page=36), [políticas do YouTube](https://developers.google.com/youtube/terms/developer-policies).

### Ordem de execução e aceite

| Etapa | Entrega | Como validar |
|---|---|---|
| 1. Design e player | Refinar Início, busca, página de artista e Tocando agora com os componentes do Acervo. Aproximar as ações de faixa do polegar e acrescentar o atalho de playlist no player. | Em 320, 390 e 430 CSS px, confirmar títulos longos, contraste, alvos de toque, áreas seguras e temas. Navegar com áudio ativo e abrir a capa sem reiniciar a música. |
| 2. Perfil local | Gêneros, artistas seguidos, contagem de escutas e sugestões para o Início. Migrar a biblioteca e os backups com os novos dados opcionais. | Selecionar Sertanejo e Modão, alternar para Funk e reabrir o app. Conferir persistência, recomendações coerentes e contagem correta após pausa, avanço manual e repetição. Restaurar um ZIP antigo e outro com o perfil novo. |
| 3. Discografia e capas | Provar cobertura antes de integrar a fonte. Comparar uma amostra inicial de 30 faixas, dez por estilo, entre clássicos, lançamentos recentes, versões ao vivo e participações. Começar com Henrique & Juliano, Jorge & Mateus, Tião Carreiro & Pardinho, Milionário & José Rico, MC Hariel e MC PH. | Registrar por faixa o título encontrado, a fonte, data, capa correspondente, áudio integral, download autorizado e disponibilidade no Brasil. Validar paginação, artistas homônimos, capas ausentes, versões diferentes e indisponibilidade da fonte. A cobertura observada decide o que entra na primeira publicação. |
| 4. Validação no celular | Testar o fluxo completo na PWA instalada e publicar na mesma origem se o aceite passar. | No iPhone e no Android reais, buscar um artista com erro de digitação, abrir a discografia, tocar uma faixa disponível, favoritar, adicionar a uma playlist, reabrir o app e tocar uma faixa salva em modo avião. Conferir Bluetooth, tela bloqueada e atualização sem perda da biblioteca. Registrar o que cada aparelho suportou. |

As mudanças propostas reaproveitam React, TypeScript, Vite, o player persistente, Dexie e OPFS com fallback IndexedDB. Os áudios continuam no dispositivo. O índice estático pode publicar os metadados cuja origem permitir. Uma integração só entra se funcionar nas condições de uso e na arquitetura estática do projeto, inclusive na origem publicada. A entrega deste documento cobre o planejamento das telas, do catálogo e dos testes de aceite.

## Prompts das pranchas

Imagens geradas com a ferramenta integrada ImageGen. A prancha escura serviu de referência visual para a clara.

### Tema escuro

Use case: ui-mockup. Prancha horizontal de alta fidelidade para aprovação do design de um player musical pessoal, com três telas mobile de frente, lado a lado, todas por inteiro, escala uniforme e margens amplas, fundo editorial cinza quente uniforme. Exibir três telas em tema escuro: “Início”, “Biblioteca” e player “Tocando agora”. Interface original de produto musical contemporâneo: base #08080A, superfícies #16161A, texto #FAFAFC e acento #FA365E em pequenos indicadores. Tipografia system-ui com títulos semibold e hierarquia forte. Na tela Início, uma faixa em destaque no bloco “Continuar ouvindo” e três itens em lista em “Recentes”. Na Biblioteca, botão “Importar arquivos”, filtros simples e lista de faixas com miniaturas e divisórias sutis. Nessas duas telas, mesmo mini-player com o nome “Horizonte”, play/pause e próxima, sobre navegação inferior discreta de quatro itens com texto “Início”, “Buscar”, “Biblioteca”, “Ajustes”. Na terceira tela, grande capa quadrada com arte autoral fotorrealista abstrata, dunas em noite violeta e rosa, arquivo de exemplo “Horizonte”, artista fictício “Maré Baixa”, timings simples 1:24 e 4:03, barra de progresso, controle central circular branco, anterior e seguinte, e atalhos de fila e favorito. Usar essa mesma capa no mini-player e no destaque. Capas de apoio originais inspiradas em fotografia analógica e texturas naturais, sem texto na arte. Contraste forte, fundos sólidos, translucidez sutil apenas na navegação, espaçamento editorial, controles com área de toque generosa. Referência de princípios: hierarquia e movimento intencional das Apple Human Interface Guidelines. Desenvolva identidade própria, sem copiar telas, layouts específicos, marca, ícones proprietários ou elementos de hardware da Apple e Spotify. Sem logotipos, molduras de iPhone, ilha dinâmica, dashboards, ondas de áudio, marcas d’água, títulos decorativos ou texto fora das telas. Composição horizontal premium para inspeção em documento, sem perspectiva e sem reflexo que comprometa leitura.

### Tema claro

Use case: ui-mockup. Crie a segunda prancha horizontal de alta fidelidade da mesma família visual do player musical pessoal mostrado na prancha anterior, mantendo sua tipografia de sistema, proporções, iconografia linear, estrutura de telas e marca ausente. Use a imagem anterior apenas como referência de consistência visual. Três telas mobile claras sem perspectiva, lado a lado, inteiras, mesmas dimensões, escala e alinhamento, backdrop cinza quente muito claro. Visual editorial profissional, altamente legível. Estilo inspirado em princípios de hierarquia, conteúdo em primeiro plano e agrupamento das Apple Human Interface Guidelines, com identidade própria e sem reproduzir telas ou marcas. Paleta: fundo #F7F7FA, superfícies #FFFFFF, texto #141418, secundário #5C5C66, rosa #C81946 para destaque pontual. Evite sombra pesada, hardware, celular físico, vidro excessivo, cards decorativos, badges, texto fora das telas e marcas d’água. Primeira tela “Buscar”: campo com lupa e texto “Música, artista ou álbum”, lista curta com miniaturas, títulos “Horizonte”, “Mar Aberto” e “Neblina”. Segunda tela “Fila”: mostra faixa atual “Horizonte” de “Maré Baixa”, com capa quadrada de dunas violetas à noite; seção “A seguir” com as três faixas “Mar Aberto”, “Neblina” e “Pedra e Vento”, ícones de reordenação na direita e separadores finos. Fila em tela cheia, com botão discreto de fechar, sem barra de navegação. Terceira tela “Ajustes”: controles em linhas agrupadas com muito respiro, rótulos concisos “Aparência”, “Tema do sistema”, “Armazenamento”, “Backup e restauração” e “Instalar aplicativo”; sem quantidades fictícias de armazenamento. Buscar e Ajustes mostram o mini-player Horizonte com capa, pausa e próxima, e os mesmos quatro itens da navegação “Início”, “Buscar”, “Biblioteca”, “Ajustes”. Arte de capas autorais e fotográficas compatíveis com a prancha anterior. Use português brasileiro, mantenha todos os rótulos legíveis, texto nítido, boas margens internas e nenhuma assinatura ou logotipo.
