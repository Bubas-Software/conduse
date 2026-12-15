# Resultado da rodada de homologação — Conduse

- **Data:** 2026-12-07
- **Branch:** `alfred/conduse-homologacao`
- **Ambiente:** projeto Supabase de homologação autorizado para uso com dados fictícios.
- **Escopo:** revisão local de reservas e cadastro por convite, leitura de metadados de constraints/RLS e correção defensiva no checkout local. Sem gravações no banco, sem alterações remotas de schema/configuração, sem envio de e-mails, sem deploy ou push.

## Verificações concluídas

- `npm test`: 4 testes aprovados, 0 falhas. Cobrem datas malformadas/impossíveis, anos bissextos, datas passadas e virada do dia em `America/Sao_Paulo`.
- A ação de criação valida título, UUID do espaço, data válida e hoje/futuro; seleciona apenas espaço ativo pertencente ao condomínio atual; a identidade `created_by` vem da sessão autenticada.
- Atualização/cancelamento são escopados ao condomínio na consulta e dependem também das políticas RLS para permitir proprietário ou administrador.
- Metadados remotos confirmam índice único parcial `reservations_active_space_day_uq` em `(reservable_space_id, reserved_on)` para reservas ativas, bloqueando duas reservas ativas do mesmo espaço no mesmo dia.
- Constraint remota exige que `starts_at`/`ends_at` correspondam ao dia reservado em `America/Sao_Paulo`; há também validação de intervalo, tamanho do título, estados permitidos e FK composta espaço+condomínio.
- Políticas RLS observadas nas tabelas de reserva/espaços limitam acesso ao membro do condomínio correspondente; inserts exigem identidade igual a `auth.uid()` e associação ao condomínio.

## Pendente / limitação

- Não havia conta de teste fictícia autenticável disponível para testar pelo fluxo normal de login. Não criei usuários nem tentei contornar autenticação. Portanto, não executei criação/edição/cancelamento ponta a ponta nem a colisão de duas sessões concorrentes. A verificação da regra de conflito foi feita pela constraint/índice implantados e pelo código, não por tentativa de gravação.
- Para concluir esses cenários, fornecer/criar duas contas fictícias controladas (um administrador e um morador; idealmente em dois condomínios fictícios) e autorizar o envio de e-mail apenas a caixas de teste, se os fluxos de convite/recuperação precisarem ser validados.

## Observação de privacidade para decisão

A política RLS `reservations_member_read` permite que membros autenticados leiam reservas do próprio condomínio. A tela de calendário filtra reservas ativas e exibe o nome do perfil e a unidade do autor junto à reserva. Isso pode ser intencional para a agenda comum, mas significa visibilidade entre moradores de nome/unidade/título da reserva. Confirmar se esse nível de visibilidade é desejado antes de produção.

## Bloqueio de segurança — cadastro por convite

**Correção local das contas existentes.** O código anterior podia redefinir a senha e marcar como confirmada uma conta pendente sem comprovar acesso à caixa de e-mail. No candidato local, o código resolve o convite com uma consulta somente leitura. O cadastro só pode criar conta nova: uma conta existente, mesmo pendente de confirmação, deve entrar ou recuperar a senha pela via normal. Ao reabrir o convite com a sessão autenticada, ela pode solicitar o vínculo. A RPC anterior não é mais chamada pela Edge Function local; a versão remota não foi modificada.

**Confirmação por e-mail aprovada e implementada localmente.** O cadastro usa a API padrão do Supabase Auth por e-mail e senha, com PKCE. O convite só identifica o condomínio e a unidade: não serve para confirmar o endereço. O callback fixo `/auth/confirmar-morador` troca o código no servidor, não aceita destino externo nem substitui uma sessão já aberta. O endereço deve ser confirmado no mesmo navegador. Contas existentes continuam entrando ou recuperando a senha pelo fluxo normal.

O pedido de vínculo continua como pendente; o callback não o aprova. A migração local impede que a administração ative um pedido de morador antes da confirmação do e-mail. A mesma migração revoga a permissão da RPC administrativa legada, e a Edge Function legada devolve 410 no candidato local. O aplicativo, a migração e a desativação do endpoint legado devem ser tratados juntos na liberação. Nenhuma dessas mudanças foi aplicada ao Supabase hospedado.

`npm test` (11/11), `npm run lint` e `npm run typecheck` passaram. Os testes com mocks cobrem cadastro sem sessão inicial, conta existente, sessão inesperada, conta já conectada e callback válido/inválido. Em PostgreSQL em memória (PGlite), com esquema mínimo e dados fictícios, a migração bloqueou aprovação antes da confirmação, manteve o pedido pendente após confirmação, permitiu a aprovação depois e revogou a permissão da RPC legada. Não foi feita tentativa de reprodução da falha anterior.

**Ainda bloqueia produção:** validar o primeiro cadastro ponta a ponta com conta fictícia, visualizar o vínculo pendente e aprovar como administrador. Em Supabase local isolado, o Mailpit permite testar confirmação e callback sem enviar e-mail real. Para validar a entrega SMTP hospedada, usar um app isolado de homologação na origem autorizada, com callback exato `<origem>/auth/confirmar-morador` e caixa de teste previamente autorizada. A API padrão de Auth dispensa uma Edge Function de envio ou token separada. A configuração hospedada de confirmação de e-mail, SMTP personalizado e template com `ConfirmationURL` foi conferida em leitura; isso não valida a entrega ou o callback novo.

## Não executado

Nenhum dado real consultado; nenhum fixture persistido; nenhum SQL de escrita; nenhuma alteração de banco, auth, Edge Functions remotas, chaves, arquivos `.env`, produção ou Git remoto.

## Atualização de 15/12/2026 — validação ponta a ponta na nuvem

Candidato testado: `d78d7b6` (mesmo código desta atualização documental). A cópia isolada executou o Next.js em Linux com PostgreSQL 17.12, Supabase Auth, PostgREST, Chromium e um capturador SMTP local. As 14 migrações da aplicação foram aplicadas a um banco descartável. A conta administrativa foi preparada como fixture; o cadastro do morador passou pelo formulário real. A configuração de Storage foi representada apenas pelo esquema necessário às migrações, sem um servidor de arquivos.

| Cenário | Resultado |
| --- | --- |
| Instalação limpa, testes, lint, tipos e build | Aprovado; 11 testes automatizados |
| Visitante sem sessão acessa reservas | Redirecionado ao login |
| Cadastro de morador por convite | Vínculo pendente e mensagem de confirmação capturada localmente |
| Administração tenta aprovar antes do e-mail | Bloqueada, com mensagem explicativa |
| Morador confirma pelo link no mesmo navegador | E-mail confirmado; vínculo continua pendente até avaliação |
| Administração aprova após confirmar | Vínculo ativo e reservas disponíveis ao morador |
| Morador abre a rota de reservas de outro condomínio | A tela reservada ao outro condomínio não abre |
| Cria, edita e cancela sua reserva | Todas as mudanças confirmadas no banco isolado |
| Duas sessões tentam o mesmo espaço/dia | Uma reserva ativa; a outra sessão recebe aviso de conflito |

Não foi usado e-mail pessoal nem enviado e-mail externo. O banco hospedado não foi modificado. Antes de publicar, ainda falta validar o SMTP e os redirects na origem de homologação, além da recuperação de senha, do primeiro convite administrativo e de documentos privados no Storage real. O aplicativo, a migração e a desativação da função legada devem ser liberados juntos.

### Segunda rodada de 15/12 — recuperação, administrador e privacidade

- **Recuperação de senha:** no ambiente isolado, o Auth confirmou o código, mas o callback redirecionava para um host diferente e o navegador não enviava o cookie de sessão. O callback passou a usar a origem oficial de `NEXT_PUBLIC_SITE_URL`. Novo teste no Chromium confirmou a troca, rejeitou a senha antiga e aceitou a nova.
- **Primeiro administrador de um condomínio:** uma conta de administração da plataforma já provisionada abriu o convite no banco isolado. O código da Edge Function foi executado em um adaptador local; o Supabase Auth enviou ao capturador SMTP. O convidado seguiu o link, definiu a senha e abriu a página administrativa do condomínio correto. O ambiente Edge hospedado e o cadastro inicial do administrador global não foram testados nessa rodada.
- **Documentos:** teste do PostgreSQL confirmou que o morador viu apenas o arquivo compartilhado com seu condomínio. Visitante e moradores sem permissão não leram os demais. O download real via Storage e a expiração da URL assinada não foram testados.
- **Ambiente hospedado, só leitura:** o bucket `condominium-files` está privado, com limite de 15 MiB. A Edge Function legada `resident-signup` ainda está ativa e a migração de confirmação ainda não está aplicada no projeto reativado. O código, o banco e a Edge Function precisam ser atualizados em conjunto antes de receber pessoas reais. Nenhuma alteração hospedada foi feita.
- **Regressão:** 11 testes, lint, tipos e build passaram novamente após a correção do callback.

### Rodada da equipe para o primeiro piloto — 15/12/2026

- **Admin global inicial:** restaurado o provisionamento por convite administrativo do Supabase Auth para um endereço na lista privada. O formulário público continua fechado. A integração verificou que o papel global não está disponível antes da confirmação e que o administrador entrou pela UI depois de aceitar e definir a senha.
- **Diretório:** removida a leitura anônima de condomínios; a conta autenticada só lista condomínios em que tem vínculo. Quem chega sem vínculo recebe instruções genéricas; convite válido continua sendo a referência do condomínio.
- **Agenda:** o banco só disponibiliza dados completos ao autor e à administração. Outros moradores ativos recebem apenas data e espaço ocupado. Validação no banco e no navegador confirmou que motivo e ações da reserva alheia não aparecem; a consulta não retorna ocupação para quem não pertence ao condomínio.
- **Regressão:** 14 testes automatizados, lint, tipos e build passaram. A [matriz do primeiro piloto](piloto.md) distingue resultados de teste isolado e critérios hospedados ainda não verificados.
- **QA em tela pequena e desktop:** 375 px e 1280 px com marca e título principal visíveis; convite inválido dá orientação, visitante não recebe falso aviso de solicitação enviada, e a tela de acesso usa a situação real da conta.

### Controles de escopo e anexos — 15/12/2026

- **Privacidade de documentos:** arquivo de documento herda a regra do registro de origem, mesmo quando o metadado do anexo está desatualizado. O PostgreSQL confirmou compartilhamento → somente administração → compartilhamento e bloqueio para anexo órfão. Links assinados já emitidos podem durar até a expiração; o download pelo Storage real permanece pendente.
- **Modo só reservas:** testado no app e PostgreSQL descartáveis. A conta entrou normalmente e abriu o calendário. Os cinco módulos e a rota de arquivo retornaram 404, e as políticas impediram leitura dos documentos e arquivos. A configuração está desligada por padrão, e o script de banco requer aplicação explícita em ambiente dedicado.
