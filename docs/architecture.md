# Arquitetura e system design

## Visão geral

```mermaid
flowchart LR
    Browser[ navegador ] -->|HTML, Server Actions| Vercel[Vercel Next.js · gru1]
    Browser -->|upload autenticado| Storage[Supabase Storage · privado]
    Vercel -->|SSR Auth + consultas/RPC| Auth[Supabase Auth]
    Vercel -->|PostgREST/SQL com sessão| DB[(PostgreSQL · sa-east-1)]
    Vercel -->|URL assinada curta| Storage
    DB --> RLS[Policies RLS por condomínio e papel]
```

O app é um monólito modular Next.js. Server Components consultam os dados com a sessão Supabase do usuário. Server Actions implementam mutações autenticadas, com validação de entrada e nova verificação de papel. A camada Proxy renova os cookies de autenticação; ela não substitui autorização no layout, nas ações, no banco ou no Storage.

O frontend envia arquivos diretamente ao bucket privado por meio do cliente Supabase no navegador. A política do Storage limita upload e remoção à administração autenticada do condomínio. O servidor associa o caminho à publicação após validar metadados. Para baixar, uma rota verifica o vínculo e a visibilidade do metadado e cria um link assinado com validade de 120 segundos.

Não há API pública externa nem chave `service_role` no app. A Data API recebe somente privilégios concedidos explicitamente e aplica RLS como segunda barreira.

## Componentes

| Componente | Responsabilidade |
| --- | --- |
| Next.js App Router | Rotas, renderização no servidor e Server Actions. |
| `src/proxy.ts` | Atualizar a sessão Supabase em requisições web. |
| `src/lib/tenant.ts` | Exigir usuário autenticado, condomínio ativo e membership ativo. |
| `src/lib/platform.ts` | Proteger o painel global com uma verificação de papel separada dos vínculos condominiais. |
| Server Actions | Validar formulário, conferir papel no condomínio, gravar e invalidar rotas afetadas. |
| Supabase Auth | Senha, confirmação de e-mail, sessão e recuperação de senha. |
| PostgreSQL | Dados transacionais, autorização RLS, índices e unicidade das reservas ativas por espaço e dia. |
| Supabase Storage | Anexos privados com controle de acesso por pasta, associação e visibilidade. |
| Vercel | App, renderização e funções na região `gru1`; conteúdo estático via CDN. |

## Isolamento multi-condomínio

`condominiums` é a raiz do tenant. Todas as tabelas operacionais têm `condominium_id`. `memberships` associa usuário e condomínio com estado e papel; `unit_memberships` associa membro e unidade, mantendo a possibilidade de múltiplos moradores por unidade.

As funções auxiliares `private.is_condominium_member()` e `private.is_condominium_admin()` centralizam verificações RLS. As funções públicas de aprovação e troca de papel usam `SECURITY DEFINER`, têm `search_path` vazio, conferem `auth.uid()` e papel administrativo dentro do corpo e são executáveis somente por `authenticated`. A administração não pode remover o último administrador ativo.

O papel global vive fora de `memberships`: `private.platform_admin_allowlist` guarda o e-mail autorizado e `public.platform_admins` associa esse e-mail à conta Auth após o cadastro. A confirmação do e-mail é obrigatória para a verificação global. Senhas e chaves privilegiadas não são gravadas no código.

O painel `/plataforma` usa RPCs protegidas para listar métricas agregadas, cadastrar e suspender condomínios e indicar seu primeiro administrador. O convite fica em tabela sem acesso direto pela Data API, expira em 30 dias e é enviado por e-mail por uma função Edge que exige JWT e confirma o papel global. O primeiro administrador abre o link enviado, define nome e senha e recebe uma membership administrativa sem unidade. A conta da plataforma recebe apenas métricas e estado de onboarding, sem acesso aos documentos e operações privadas dos moradores.

## Modelo de dados

```mermaid
erDiagram
    PLATFORM_ADMINS ||--o{ CONDOMINIUM_ADMIN_INVITES : issues
    CONDOMINIUMS ||--o{ CONDOMINIUM_ADMIN_INVITES : onboards
    CONDOMINIUMS ||--o{ UNIT_INVITATIONS : invites
    CONDOMINIUMS ||--o{ UNITS : contains
    CONDOMINIUMS ||--o{ MEMBERSHIPS : authorizes
    PROFILES ||--o{ MEMBERSHIPS : identity
    MEMBERSHIPS ||--o{ UNIT_MEMBERSHIPS : occupies
    UNITS ||--o{ UNIT_MEMBERSHIPS : links
    CONDOMINIUMS ||--o{ RESERVABLE_SPACES : offers
    RESERVABLE_SPACES ||--o{ RESERVATIONS : booked
    CONDOMINIUMS ||--o{ FINANCIAL_REPORTS : publishes
    CONDOMINIUMS ||--o{ ANNOUNCEMENTS : publishes
    CONDOMINIUMS ||--o{ MEETING_MINUTES : records
    CONDOMINIUMS ||--o{ VOTE_HISTORY : records
    CONDOMINIUMS ||--o{ DOCUMENTS : stores
    CONDOMINIUMS ||--o{ FILE_ASSETS : owns
```

Principais tabelas:

- Administração global: `platform_admins`, lista privada de e-mails autorizados e `condominium_admin_invites`.
- Identidade e autorização local: `condominiums`, `profiles`, `memberships`, `units`, `unit_memberships`.
- Convites de moradores: a tabela privada de nome legado `private.unit_invitations` guarda o token do condomínio, a validade e o estado de revogação. O link atual não é associado a uma unidade e a tabela não concede acesso direto pela Data API.
- Agenda: `reservable_spaces`, `reservations`.
- Conteúdo: `financial_reports`, `announcements`, `meeting_minutes`, `vote_history`, `documents`.
- Arquivos: `file_assets` registra associação, autor, tipo, tamanho e visibilidade; o objeto real reside no bucket `condominium-files`.

As publicações mantêm autor e timestamps. Índices atendem filtros por condomínio, status, período, autor e chaves estrangeiras. O índice único parcial `reservations_active_space_day_uq` impede mais de uma reserva ativa para o mesmo espaço e data, inclusive sob concorrência.

## Fluxos de acesso

1. **Administração da plataforma:** não há formulário público de cadastro global. A conta allowlisted é provisionada pelo responsável e entra pela tela normal de login; as rotas de onboarding global redirecionam ao login.
2. **Onboarding do condomínio:** a administração global informa nome, identificador do link e e-mail do primeiro administrador. Uma RPC cria o condomínio e o convite pendente sem exigir unidade; a função Edge valida JWT e papel global e envia o convite pelo Supabase Auth.
3. **Primeiro administrador local:** o destinatário abre o link enviado ao e-mail, confirma o endereço, informa nome e senha e recebe uma membership ativa de administrador sem unidade.
4. **Convite de moradores:** o administrador local gera um link reutilizável para o condomínio, sem cadastrar unidades antes. A substituição do link revoga o anterior.
5. **Cadastro e aprovação:** o morador novo informa nome, e-mail, senha e unidade. O Supabase Auth valida o e-mail por confirmação PKCE no mesmo navegador. O vínculo permanece pendente e só pode ser aprovado depois dessa confirmação. Quem já tem conta entra para solicitar outro vínculo pelo mesmo link. Ao aprovar, o administrador confere os dados e cria ou reutiliza a unidade. O cadastro do morador não concede papel administrativo.
6. **Login e escolha:** Auth valida somente e-mail e senha. Administradores da plataforma vão para `/plataforma`; usuários com mais de um vínculo condominial escolhem em `/condominios`; um vínculo único abre seu condomínio.
7. **Recuperação:** Auth envia um link ao callback do app; o callback troca o código por sessão e direciona à criação de senha. A origem do callback precisa estar permitida nas configurações Auth hospedadas.
8. **Reserva e anexo:** o morador escolhe dia, espaço e motivo. A reserva ocupa o dia inteiro e o banco rejeita uma segunda reserva ativa para o mesmo espaço e data. Os horários e a capacidade são configurações do espaço, não campos da reserva. Anexos passam por RLS e downloads usam URL curta.

## Desempenho, disponibilidade e operação

- Renderizar dados na região `gru1`, próxima ao projeto `sa-east-1`; arquivos estáticos são distribuídos pela CDN Vercel.
- Evitar hidratação para leitura estática; componentes client ficam restritos a formulários, menu móvel e upload de arquivos.
- Calendário consulta o mês informado; listas limitam resultados e ordenam por índices. Requisições autenticadas não usam cache público.
- O componente Vercel Speed Insights no layout raiz coleta Web Vitals das rotas após o deploy na Vercel; acompanhar LCP, INP e CLS junto aos logs de função. Fazer revisão dos advisors Supabase após carga real e após novas migrações.
- Validar a entrega pelo SMTP próprio, as URLs de callback do Auth e a origem configurada no segredo Edge `CONDUSE_APP_URL` no ambiente hospedado antes de ampliar o piloto; revisar variáveis de ambiente, backups, limites do plano, RLS e objetos privados.

## Decisões e limites

- Um único app Next.js mantém a primeira versão simples de operar; não há necessidade de microsserviços para o volume inicial.
- Votação é apenas histórico. Prestação de contas é um relatório publicado, não sistema contábil.
- SMTP de produção, URL de callback hospedada, origem Edge de produção, variáveis Vercel e provisionamento controlado da conta global dependem de configuração operacional do responsável pelo lançamento.
