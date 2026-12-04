# Instruções permanentes ao Codex — PWA musical local-first

Leia `PLANO-MESTRE.md` integralmente antes de qualquer implementação. Este projeto é um player musical pessoal, instalável, em português brasileiro, com design original inspirado nas Human Interface Guidelines da Apple. O usuário quer primeiro um planejamento e só autorizará desenvolvimento em uma etapa posterior.

## Regras inegociáveis
- Aplicação estática React + TypeScript + Vite, publicável no Netlify. Sem backend, funções serverless, login obrigatório, banco remoto, analytics ou sincronização externa.
- A biblioteca pertence ao usuário. IndexedDB via Dexie somente local; áudio em OPFS com fallback IndexedDB. Cache Storage só para shell e recursos descartáveis. Não simule persistência e não confunda cache com backup.
- Não extrair áudio do YouTube, contornar restrições, usar proxies não autorizados ou apresentar vídeos como downloads. Links/embeds oficiais somente visíveis, se integração opcional for aprovada; fontes de áudio precisam autorizar reprodução e armazenamento.
- Não expor segredos no bundle. Se uma integração requer segredo de servidor ou não permite CORS, não a habilite nesta arquitetura. Não contornar CORS.
- HTMLAudioElement persistente é a fonte de verdade da reprodução; Media Session quando suportada. Web Audio opcional, nunca dependência para tocar música. Não prometer reprodução com app encerrado, downloads em segundo plano universais, lossless ou recursos nativos sem testes reais.
- Visual premium, sem copiar marca/ícones da Apple ou Spotify. Design tokens, componentes consistentes, safe areas, acessibilidade e reduced motion. Não gerar dashboards, cards excessivos ou vidro em todo lugar.
- Não adicionar dependências redundantes. Conferir versões estáveis compatíveis, licenças, documentação e fixar lockfile. Não instalar skills de terceiros sem revisar origem, scripts e permissões.
- Não iniciar implementação sem autorização. Antes dela entregar plano de fases, protótipos/estrutura das telas, arquitetura, riscos e critérios de aceite.
- Depois de autorizado: executar por fases; registrar decisões e testes; não afirmar aprovação de testes não executados. Testar em aparelhos reais iOS e Android antes de prometer áudio em tela bloqueada.
- Não usar dados simulados como se fossem reais. Falhas, fontes indisponíveis, ausência de conexão ou quota excedida precisam ter UX explícita.
